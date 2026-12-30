import * as THREE from 'three';
import {
  getNpcArchetype,
  getStructureDefinition,
  type Vec3,
} from '@average.dev/palisade-shared';
import type { EngineEvent } from '../core/EngineActions';
import type { RenderPoseRegistry } from '../core/RenderPoseRegistry';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import { CanvasLabelTextureCache } from '../utils/canvasLabelFactory';

interface HealthBarTarget {
  id: string;
  kind: 'player' | 'npc' | 'structure';
  name: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isBoss: boolean;
  isCenterBase: boolean;
  showLabel: boolean;
}

interface HealthBarState {
  id: string;
  trailRatio: number;
  labelSprite: THREE.Sprite | null;
  labelMat: THREE.SpriteMaterial | null;
  labelKey: string;
}

interface FloatingDamageEntry {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  active: boolean;
  ageSeconds: number;
  durationSeconds: number;
  startY: number;
}

const MAX_HEALTH_BARS = 256;
const MAX_DAMAGE_TEXTURES = 64;
const MAX_NAMEPLATE_TEXTURES = 64;
const BAR_WIDTH = 1.02;
const BAR_HEIGHT = 0.125;
const BAR_OFFSET_Y = 1.62;
const HP_GOOD_COLOR = new THREE.Color('#22c55e');
const HP_FAIR_COLOR = new THREE.Color('#f59e0b');
const HP_LOW_COLOR = new THREE.Color('#ef4444');

function resolveHpColor(ratio: number): THREE.Color {
  if (ratio > 0.6) {
    return HP_GOOD_COLOR;
  }
  if (ratio > 0.25) {
    return HP_FAIR_COLOR;
  }
  return HP_LOW_COLOR;
}

export interface OverheadHealthBarLayerOptions {
  getPlayerVisualPosition?: (sessionId: string) => Vec3 | null;
  getNpcVisualPosition?: (npcId: string) => Vec3 | null;
}

/**
 * Renders crisp, z-fighting-free camera-facing health bars above OTHER players, NPCs,
 * the center Keep, and damaged structures:
 * - Background/trail/fill quads are batched into 3 `THREE.InstancedMesh` draws total.
 * - Static nameplate textures are LRU-cached and never regenerated when HP changes.
 * - Floating damage sprites are pooled and recycled with zero per-hit allocations.
 * - Idle frames (`renderCount === 0` twice) skip GPU buffer uploads entirely.
 */
export class OverheadHealthBarLayer implements SceneLayer {
  readonly id = 'overhead-health-bars';
  readonly subscribedStates = [
    'players',
    'npcs',
    'structures',
    'hoveredStructureId',
    'selectedStructureId',
  ] as const;
  readonly subscribedEvents = ['evt:combat:hit', 'evt:structure:hit'] as const;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private root: THREE.Group | null = null;
  private poses: RenderPoseRegistry | undefined;
  private readonly getPlayerVisualPosition?: (sessionId: string) => Vec3 | null;
  private readonly getNpcVisualPosition?: (npcId: string) => Vec3 | null;

  private readonly barStates = new Map<string, HealthBarState>();
  private readonly floatingPool: FloatingDamageEntry[] = [];
  private readonly damageTextureCache = new CanvasLabelTextureCache(MAX_DAMAGE_TEXTURES);
  private readonly nameplateTextureCache = new CanvasLabelTextureCache(MAX_NAMEPLATE_TEXTURES);
  private readonly activeIds = new Set<string>();
  private readonly targetsScratch: HealthBarTarget[] = [];
  private cachedStructureTargets: HealthBarTarget[] = [];
  private lastRenderCount = 0;

  private bgGeo: THREE.PlaneGeometry | null = null;
  private fillGeo: THREE.PlaneGeometry | null = null;
  private bgMat: THREE.MeshBasicMaterial | null = null;
  private trailMat: THREE.MeshBasicMaterial | null = null;
  private fillMat: THREE.MeshBasicMaterial | null = null;
  private bgInstanced: THREE.InstancedMesh | null = null;
  private trailInstanced: THREE.InstancedMesh | null = null;
  private fillInstanced: THREE.InstancedMesh | null = null;

  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchOffset = new THREE.Vector3();
  private readonly scratchMat4 = new THREE.Matrix4();

  constructor(options: OverheadHealthBarLayerOptions = {}) {
    this.getPlayerVisualPosition = options.getPlayerVisualPosition;
    this.getNpcVisualPosition = options.getNpcVisualPosition;
  }

  init({ scene, camera, poses }: SceneContext): void {
    this.scene = scene;
    this.camera = camera;
    this.poses = poses;
    const root = new THREE.Group();
    root.name = 'OverheadHealthBarLayer';
    this.root = root;

    this.bgGeo = new THREE.PlaneGeometry(BAR_WIDTH + 0.06, BAR_HEIGHT + 0.055);
    this.fillGeo = new THREE.PlaneGeometry(BAR_WIDTH, BAR_HEIGHT);
    this.fillGeo.translate(BAR_WIDTH / 2, 0, 0);

    this.bgMat = new THREE.MeshBasicMaterial({
      color: '#141619',
      transparent: true,
      opacity: 0.9,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.trailMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.85,
      depthTest: true,
    });
    this.fillMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      depthTest: true,
    });

    this.bgInstanced = new THREE.InstancedMesh(this.bgGeo, this.bgMat, MAX_HEALTH_BARS);
    this.bgInstanced.name = 'HealthBarBatch_Bg';
    this.bgInstanced.frustumCulled = false;
    this.bgInstanced.count = 0;

    this.trailInstanced = new THREE.InstancedMesh(
      this.fillGeo,
      this.trailMat,
      MAX_HEALTH_BARS
    );
    this.trailInstanced.name = 'HealthBarBatch_Trail';
    this.trailInstanced.frustumCulled = false;
    this.trailInstanced.count = 0;

    this.fillInstanced = new THREE.InstancedMesh(
      this.fillGeo,
      this.fillMat,
      MAX_HEALTH_BARS
    );
    this.fillInstanced.name = 'HealthBarBatch_Fill';
    this.fillInstanced.frustumCulled = false;
    this.fillInstanced.count = 0;

    root.add(this.bgInstanced, this.trailInstanced, this.fillInstanced);
    scene.add(root);
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (
      changed.has('structures') ||
      changed.has('hoveredStructureId') ||
      changed.has('selectedStructureId')
    ) {
      this.rebuildCachedStructureTargets(state);
    }
    this.syncTargets(state, 0);
  }

  onEvent(event: EngineEvent): void {
    if (!this.root) {
      return;
    }
    if (event.type === 'evt:combat:hit') {
      this.spawnFloatingDamage(
        event.payload.damage,
        event.payload.hitX,
        event.payload.hitY + 0.75,
        event.payload.hitZ,
        '#fca5a5'
      );
      return;
    }
    if (event.type === 'evt:structure:hit') {
      this.spawnFloatingDamage(
        event.payload.damage,
        event.payload.x,
        event.payload.y + 1.35,
        event.payload.z,
        '#fde68a'
      );
    }
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    this.syncTargets(state, dtSeconds);

    for (let i = 0; i < this.floatingPool.length; i += 1) {
      const pop = this.floatingPool[i];
      if (!pop.active) {
        continue;
      }
      pop.ageSeconds += dtSeconds;
      const t = Math.min(1, pop.ageSeconds / pop.durationSeconds);
      pop.sprite.position.y = pop.startY + t * 0.85;
      pop.material.opacity = 1 - t * t;
      if (t >= 1) {
        pop.active = false;
        pop.sprite.visible = false;
      }
    }
  }

  getBarCount(): number {
    return this.barStates.size;
  }

  getFloatingPoolSize(): number {
    return this.floatingPool.length;
  }

  dispose(): void {
    for (const bar of this.barStates.values()) {
      this.disposeBarLabel(bar);
    }
    this.barStates.clear();
    this.cachedStructureTargets = [];
    this.targetsScratch.length = 0;
    this.lastRenderCount = 0;

    for (const pop of this.floatingPool) {
      this.root?.remove(pop.sprite);
      pop.material.dispose();
    }
    this.floatingPool.length = 0;

    this.damageTextureCache.dispose();
    this.nameplateTextureCache.dispose();

    this.bgInstanced?.dispose();
    this.trailInstanced?.dispose();
    this.fillInstanced?.dispose();
    this.bgInstanced = null;
    this.trailInstanced = null;
    this.fillInstanced = null;

    this.bgGeo?.dispose();
    this.fillGeo?.dispose();
    this.bgMat?.dispose();
    this.trailMat?.dispose();
    this.fillMat?.dispose();
    this.bgGeo = null;
    this.fillGeo = null;
    this.bgMat = null;
    this.trailMat = null;
    this.fillMat = null;

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.poses = undefined;
    this.root = null;
    this.camera = null;
    this.scene = null;
  }

  private spawnFloatingDamage(
    damage: number,
    x: number,
    startY: number,
    z: number,
    color: string
  ): void {
    if (!this.root) {
      return;
    }
    const texture = this.damageTextureCache.getOrCreate(
      `${damage}|${color}`,
      `-${damage}`,
      color,
      42,
      false
    );
    if (!texture) {
      return;
    }

    let entry: FloatingDamageEntry | undefined;
    for (let i = 0; i < this.floatingPool.length; i += 1) {
      if (!this.floatingPool[i].active) {
        entry = this.floatingPool[i];
        break;
      }
    }

    if (!entry) {
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(1.9, 0.28, 1);
      this.root.add(sprite);
      entry = {
        sprite,
        material,
        active: true,
        ageSeconds: 0,
        durationSeconds: 0.75,
        startY,
      };
      this.floatingPool.push(entry);
    } else {
      if (entry.material.map !== texture) {
        entry.material.map = texture;
        entry.material.needsUpdate = true;
      }
      entry.material.opacity = 1;
      entry.active = true;
      entry.ageSeconds = 0;
      entry.startY = startY;
      entry.sprite.visible = true;
    }

    entry.sprite.position.set(x, startY, z);
  }

  private writeTargetSlot(
    index: number,
    id: string,
    kind: 'player' | 'npc' | 'structure',
    name: string,
    x: number,
    y: number,
    z: number,
    hp: number,
    maxHp: number,
    alive: boolean,
    isBoss: boolean,
    isCenterBase: boolean,
    showLabel: boolean
  ): void {
    let slot = this.targetsScratch[index];
    if (!slot) {
      slot = {
        id,
        kind,
        name,
        x,
        y,
        z,
        hp,
        maxHp,
        alive,
        isBoss,
        isCenterBase,
        showLabel,
      };
      this.targetsScratch[index] = slot;
      return;
    }
    slot.id = id;
    slot.kind = kind;
    slot.name = name;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.hp = hp;
    slot.maxHp = maxHp;
    slot.alive = alive;
    slot.isBoss = isBoss;
    slot.isCenterBase = isCenterBase;
    slot.showLabel = showLabel;
  }

  private rebuildCachedStructureTargets(state: WorldRenderState): void {
    const next: HealthBarTarget[] = [];
    const hoveredId = state.hoveredStructureId ?? null;
    const selectedId = state.selectedStructureId ?? null;
    for (const structure of state.structures ?? []) {
      const def = getStructureDefinition(structure.structureId);
      const maxHp = structure.maxHp ?? def?.maxHp ?? 0;
      const hp = structure.hp ?? maxHp;
      if (maxHp <= 0) {
        continue;
      }
      const isCenterBase = Boolean(def?.isCenterBase);
      if (!isCenterBase && hp >= maxHp) {
        continue;
      }
      const isHighlighted = structure.id === hoveredId || structure.id === selectedId;
      next.push({
        id: `struct_${structure.id}`,
        kind: 'structure',
        name: def?.name ?? structure.structureId,
        x: structure.x,
        y: (def?.dimensions.height ?? 2.0) + 0.48,
        z: structure.z,
        hp,
        maxHp,
        alive: hp > 0,
        isBoss: false,
        isCenterBase,
        showLabel: isCenterBase || isHighlighted,
      });
    }
    this.cachedStructureTargets = next;
  }

  private collectTargetCount(state: WorldRenderState): number {
    let count = 0;

    for (let i = 0; i < state.players.length; i += 1) {
      const player = state.players[i];
      if (player.isLocal || player.spectating) {
        continue;
      }
      const visual =
        this.getPlayerVisualPosition?.(player.sessionId) ??
        this.poses?.getPlayerVisualPosition(player.sessionId);
      this.writeTargetSlot(
        count,
        player.sessionId,
        'player',
        player.name,
        visual?.x ?? player.x,
        (visual?.y ?? player.y) + BAR_OFFSET_Y,
        visual?.z ?? player.z,
        player.hp ?? 100,
        Math.max(1, player.maxHp ?? 100),
        player.alive !== false,
        false,
        false,
        true
      );
      count += 1;
    }

    const npcs = state.npcs ?? [];
    for (let i = 0; i < npcs.length; i += 1) {
      const npc = npcs[i];
      if (npc.role === 'defender' && npc.hp >= npc.maxHp) {
        continue;
      }
      const arch = npc.archetypeId ? getNpcArchetype(npc.archetypeId) : undefined;
      const height = arch?.hitHeight ?? 1.7;
      const visual =
        this.getNpcVisualPosition?.(npc.id) ??
        this.poses?.getNpcVisualPosition(npc.id);
      const isBoss = Boolean(npc.isBoss);
      this.writeTargetSlot(
        count,
        npc.id,
        'npc',
        npc.name,
        visual?.x ?? npc.x,
        (visual?.y ?? npc.y) - 0.5 + height + 0.45,
        visual?.z ?? npc.z,
        npc.hp,
        Math.max(1, npc.maxHp),
        npc.alive,
        isBoss,
        false,
        isBoss
      );
      count += 1;
    }

    for (let i = 0; i < this.cachedStructureTargets.length; i += 1) {
      const st = this.cachedStructureTargets[i];
      this.writeTargetSlot(
        count,
        st.id,
        st.kind,
        st.name,
        st.x,
        st.y,
        st.z,
        st.hp,
        st.maxHp,
        st.alive,
        st.isBoss,
        st.isCenterBase,
        st.showLabel
      );
      count += 1;
    }

    return count;
  }

  private disposeBarLabel(bar: HealthBarState): void {
    if (bar.labelSprite) {
      this.root?.remove(bar.labelSprite);
      bar.labelSprite = null;
    }
    // Nameplate textures are shared inside nameplateTextureCache and disposed together in dispose().
    bar.labelMat?.dispose();
    bar.labelMat = null;
    bar.labelKey = '';
  }

  private syncTargets(state: WorldRenderState, dtSeconds: number): void {
    if (
      !this.root ||
      !this.bgInstanced ||
      !this.trailInstanced ||
      !this.fillInstanced
    ) {
      return;
    }

    const totalTargets = this.collectTargetCount(state);
    const renderCount = Math.min(totalTargets, MAX_HEALTH_BARS);

    if (renderCount === 0 && this.lastRenderCount === 0) {
      return;
    }

    this.activeIds.clear();

    if (this.camera) {
      this.scratchQuat.copy(this.camera.quaternion);
    } else {
      this.scratchQuat.identity();
    }

    for (let i = 0; i < renderCount; i += 1) {
      const target = this.targetsScratch[i];
      this.activeIds.add(target.id);

      let bar = this.barStates.get(target.id);
      const ratio = Math.max(0, Math.min(1, target.hp / target.maxHp));
      if (!bar) {
        bar = {
          id: target.id,
          trailRatio: ratio,
          labelSprite: null,
          labelMat: null,
          labelKey: '',
        };
        this.barStates.set(target.id, bar);
      }

      if (ratio >= bar.trailRatio) {
        bar.trailRatio = ratio;
      } else if (dtSeconds > 0) {
        bar.trailRatio += (ratio - bar.trailRatio) * Math.min(1, dtSeconds * 4.5);
      }

      const barScale = target.isBoss || target.isCenterBase ? 1.45 : 1.0;

      // Background quad
      this.scratchPos.set(target.x, target.y, target.z);
      this.scratchScale.set(barScale, barScale, barScale);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.bgInstanced.setMatrixAt(i, this.scratchMat4);

      // Trail quad (anchored left edge at -BAR_WIDTH / 2)
      const showTrail = bar.trailRatio > ratio + 0.005;
      if (showTrail) {
        this.scratchOffset
          .set((-BAR_WIDTH / 2) * barScale, 0, 0.004 * barScale)
          .applyQuaternion(this.scratchQuat);
        this.scratchPos.set(
          target.x + this.scratchOffset.x,
          target.y + this.scratchOffset.y,
          target.z + this.scratchOffset.z
        );
        this.scratchScale.set(bar.trailRatio * barScale, barScale, barScale);
      } else {
        this.scratchScale.set(0, 0, 0);
      }
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.trailInstanced.setMatrixAt(i, this.scratchMat4);

      // HP Fill quad
      if (ratio > 0) {
        this.scratchOffset
          .set((-BAR_WIDTH / 2) * barScale, 0, 0.008 * barScale)
          .applyQuaternion(this.scratchQuat);
        this.scratchPos.set(
          target.x + this.scratchOffset.x,
          target.y + this.scratchOffset.y,
          target.z + this.scratchOffset.z
        );
        this.scratchScale.set(ratio * barScale, barScale, barScale);
      } else {
        this.scratchScale.set(0, 0, 0);
      }
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.fillInstanced.setMatrixAt(i, this.scratchMat4);
      this.fillInstanced.setColorAt(i, resolveHpColor(ratio));

      if (target.showLabel) {
        this.syncBarLabel(bar, target, barScale);
      } else if (bar.labelSprite) {
        this.disposeBarLabel(bar);
      }
    }

    this.bgInstanced.count = renderCount;
    this.trailInstanced.count = renderCount;
    this.fillInstanced.count = renderCount;
    this.lastRenderCount = renderCount;
    if (renderCount > 0) {
      this.bgInstanced.instanceMatrix.needsUpdate = true;
      this.trailInstanced.instanceMatrix.needsUpdate = true;
      this.fillInstanced.instanceMatrix.needsUpdate = true;
      if (this.fillInstanced.instanceColor) {
        this.fillInstanced.instanceColor.needsUpdate = true;
      }
    }

    for (const [id, bar] of this.barStates) {
      if (!this.activeIds.has(id)) {
        this.disposeBarLabel(bar);
        this.barStates.delete(id);
      }
    }
  }

  private syncBarLabel(
    bar: HealthBarState,
    target: HealthBarTarget,
    barScale: number
  ): void {
    if (!this.root) {
      return;
    }
    if (!bar.labelSprite || !bar.labelMat) {
      const labelMat = new THREE.SpriteMaterial({
        transparent: true,
        depthTest: true,
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.name = `HealthBarLabel_${target.id}`;
      bar.labelMat = labelMat;
      bar.labelSprite = labelSprite;
      this.root.add(labelSprite);
    }

    // Static nameplate keyed without live HP so damage hits never regenerate CanvasTextures.
    const labelKey = `${target.name}|${target.alive ? 1 : 0}|${target.isBoss ? 1 : 0}|${target.isCenterBase ? 1 : 0}`;
    if (labelKey !== bar.labelKey) {
      const prefix = target.isBoss ? '★ ' : '';
      const text = target.alive ? `${prefix}${target.name}` : `${target.name} (Downed)`;
      const labelColor = !target.alive
        ? '#fca5a5'
        : target.isBoss || target.isCenterBase
          ? '#fbbf24'
          : '#f4efe6';
      const nextTex = this.nameplateTextureCache.getOrCreate(
        labelKey,
        text,
        labelColor,
        26,
        true
      );
      if (nextTex && bar.labelMat.map !== nextTex) {
        bar.labelMat.map = nextTex;
        bar.labelMat.needsUpdate = true;
      }
      bar.labelKey = labelKey;
    }

    this.scratchOffset
      .set(0, 0.24 * barScale, 0.01 * barScale)
      .applyQuaternion(this.scratchQuat);
    bar.labelSprite.position.set(
      target.x + this.scratchOffset.x,
      target.y + this.scratchOffset.y,
      target.z + this.scratchOffset.z
    );
    bar.labelSprite.scale.set(2.45 * barScale, 0.31 * barScale, 1);
  }
}
