import * as THREE from 'three';
import {
  getNpcArchetype,
  getStructureDefinition,
  type Vec3,
} from '@average.dev/palisade-shared';
import type { EngineEvent } from '../core/EngineActions';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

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
  isBoss?: boolean;
  isCenterBase?: boolean;
  showLabel: boolean;
}

interface HealthBarState {
  id: string;
  trailRatio: number;
  labelSprite: THREE.Sprite | null;
  labelMat: THREE.SpriteMaterial | null;
  labelTexture: THREE.CanvasTexture | null;
  labelKey: string;
}

interface FloatingDamageEntry {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  ageSeconds: number;
  durationSeconds: number;
  startY: number;
}

const MAX_HEALTH_BARS = 256;
const MAX_DAMAGE_TEXTURES = 64;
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

function createTextTexture(
  text: string,
  color: string,
  fontSize = 36,
  withPill = false
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
  if (withPill) {
    const measured = Math.min(canvas.width - 28, Math.ceil(ctx.measureText(text).width) + 40);
    const pillX = Math.round((canvas.width - measured) / 2);
    ctx.fillStyle = 'rgba(20, 22, 26, 0.84)';
    ctx.beginPath();
    ctx.roundRect(pillX, 10, measured, canvas.height - 20, 18);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
  ctx.fillText(text, canvas.width / 2 + 2, canvas.height / 2 + 2);
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export interface OverheadHealthBarLayerOptions {
  getPlayerVisualPosition?: (sessionId: string) => Vec3 | null;
  getNpcVisualPosition?: (npcId: string) => Vec3 | null;
}

/**
 * Renders crisp, z-fighting-free camera-facing health bars above OTHER players, NPCs,
 * the center Keep, and damaged structures.
 * - All background/trail/fill quads are batched into 3 `THREE.InstancedMesh` draws total.
 * - Text `Name · HP/MaxHP` labels are gated to remote players, bosses, the Keep, and
 *   hovered/selected structures (zero `CanvasTexture` overhead on regular mobs/walls).
 * - Floating damage popup textures are cached and reused across repeated damage values.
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
  private readonly getPlayerVisualPosition?: (sessionId: string) => Vec3 | null;
  private readonly getNpcVisualPosition?: (npcId: string) => Vec3 | null;

  private readonly barStates = new Map<string, HealthBarState>();
  private readonly floatingNumbers: FloatingDamageEntry[] = [];
  private readonly damageTextureCache = new Map<string, THREE.CanvasTexture>();
  private readonly activeIds = new Set<string>();
  private readonly targetsScratch: HealthBarTarget[] = [];
  private cachedStructureTargets: HealthBarTarget[] = [];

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

  init({ scene, camera }: SceneContext): void {
    this.scene = scene;
    this.camera = camera;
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

    for (let i = this.floatingNumbers.length - 1; i >= 0; i -= 1) {
      const pop = this.floatingNumbers[i];
      pop.ageSeconds += dtSeconds;
      const t = Math.min(1, pop.ageSeconds / pop.durationSeconds);
      pop.sprite.position.y = pop.startY + t * 0.85;
      pop.material.opacity = 1 - t * t;
      if (t >= 1) {
        this.root?.remove(pop.sprite);
        pop.material.dispose();
        this.floatingNumbers.splice(i, 1);
      }
    }
  }

  getBarCount(): number {
    return this.barStates.size;
  }

  dispose(): void {
    for (const bar of this.barStates.values()) {
      this.disposeBarLabel(bar);
    }
    this.barStates.clear();
    this.cachedStructureTargets = [];
    this.targetsScratch.length = 0;

    for (const pop of this.floatingNumbers) {
      this.root?.remove(pop.sprite);
      pop.material.dispose();
    }
    this.floatingNumbers.length = 0;

    for (const tex of this.damageTextureCache.values()) {
      tex.dispose();
    }
    this.damageTextureCache.clear();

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
    this.root = null;
    this.camera = null;
    this.scene = null;
  }

  private getOrCreateDamageTexture(
    damage: number,
    color: string
  ): THREE.CanvasTexture | null {
    const key = `${damage}|${color}`;
    const existing = this.damageTextureCache.get(key);
    if (existing) {
      return existing;
    }
    const texture = createTextTexture(`-${damage}`, color, 42, false);
    if (!texture) {
      return null;
    }
    if (this.damageTextureCache.size >= MAX_DAMAGE_TEXTURES) {
      const oldestKey = this.damageTextureCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.damageTextureCache.get(oldestKey)?.dispose();
        this.damageTextureCache.delete(oldestKey);
      }
    }
    this.damageTextureCache.set(key, texture);
    return texture;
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
    const texture = this.getOrCreateDamageTexture(damage, color);
    if (!texture) {
      return;
    }
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, startY, z);
    sprite.scale.set(1.9, 0.28, 1);
    this.root.add(sprite);
    this.floatingNumbers.push({
      sprite,
      material,
      ageSeconds: 0,
      durationSeconds: 0.75,
      startY,
    });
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
        isCenterBase,
        showLabel: isCenterBase || isHighlighted,
      });
    }
    this.cachedStructureTargets = next;
  }

  private collectTargets(state: WorldRenderState): HealthBarTarget[] {
    const out = this.targetsScratch;
    out.length = 0;

    for (const player of state.players) {
      if (player.isLocal) {
        continue;
      }
      const visual = this.getPlayerVisualPosition?.(player.sessionId);
      out.push({
        id: player.sessionId,
        kind: 'player',
        name: player.name,
        x: visual?.x ?? player.x,
        y: (visual?.y ?? player.y) + BAR_OFFSET_Y,
        z: visual?.z ?? player.z,
        hp: player.hp ?? 100,
        maxHp: Math.max(1, player.maxHp ?? 100),
        alive: player.alive !== false,
        showLabel: true,
      });
    }

    for (const npc of state.npcs ?? []) {
      if (npc.role === 'defender' && npc.hp >= npc.maxHp) {
        continue;
      }
      const arch = npc.archetypeId ? getNpcArchetype(npc.archetypeId) : undefined;
      const height = arch?.hitHeight ?? 1.7;
      const visual = this.getNpcVisualPosition?.(npc.id);
      const isBoss = Boolean(npc.isBoss);
      out.push({
        id: npc.id,
        kind: 'npc',
        name: npc.name,
        x: visual?.x ?? npc.x,
        y: (visual?.y ?? npc.y) - 0.5 + height + 0.45,
        z: visual?.z ?? npc.z,
        hp: npc.hp,
        maxHp: Math.max(1, npc.maxHp),
        alive: npc.alive,
        isBoss,
        showLabel: isBoss,
      });
    }

    for (const structTarget of this.cachedStructureTargets) {
      out.push(structTarget);
    }

    return out;
  }

  private disposeBarLabel(bar: HealthBarState): void {
    if (bar.labelSprite) {
      this.root?.remove(bar.labelSprite);
      bar.labelSprite = null;
    }
    bar.labelMat?.dispose();
    bar.labelMat = null;
    bar.labelTexture?.dispose();
    bar.labelTexture = null;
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

    const targets = this.collectTargets(state);
    this.activeIds.clear();

    if (this.camera) {
      this.scratchQuat.copy(this.camera.quaternion);
    } else {
      this.scratchQuat.identity();
    }

    const renderCount = Math.min(targets.length, MAX_HEALTH_BARS);
    for (let i = 0; i < renderCount; i += 1) {
      const target = targets[i];
      this.activeIds.add(target.id);

      let bar = this.barStates.get(target.id);
      const ratio = Math.max(0, Math.min(1, target.hp / target.maxHp));
      if (!bar) {
        bar = {
          id: target.id,
          trailRatio: ratio,
          labelSprite: null,
          labelMat: null,
          labelTexture: null,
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
    this.bgInstanced.instanceMatrix.needsUpdate = true;
    this.trailInstanced.instanceMatrix.needsUpdate = true;
    this.fillInstanced.instanceMatrix.needsUpdate = true;
    if (this.fillInstanced.instanceColor) {
      this.fillInstanced.instanceColor.needsUpdate = true;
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

    const labelKey = `${target.name}|${Math.round(target.hp)}|${target.alive}|${target.isBoss ? 1 : 0}|${target.isCenterBase ? 1 : 0}`;
    if (labelKey !== bar.labelKey) {
      const prefix = target.isBoss ? '★ ' : '';
      const text = target.alive
        ? `${prefix}${target.name} · ${Math.round(target.hp)}/${Math.round(target.maxHp)}`
        : `${target.name} (Downed)`;
      const labelColor = !target.alive
        ? '#fca5a5'
        : target.isBoss || target.isCenterBase
          ? '#fbbf24'
          : '#f4efe6';
      const nextTex = createTextTexture(text, labelColor, 26, true);
      if (nextTex) {
        bar.labelTexture?.dispose();
        bar.labelTexture = nextTex;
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
