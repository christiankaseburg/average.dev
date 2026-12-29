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
  name: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isBoss?: boolean;
  isCenterBase?: boolean;
}

interface HealthBarEntry {
  id: string;
  group: THREE.Group;
  trailMesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  labelTexture: THREE.CanvasTexture | null;
  labelKey: string;
  trailRatio: number;
}

interface FloatingDamageEntry {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  ageSeconds: number;
  durationSeconds: number;
  startY: number;
}

const BAR_WIDTH = 1.02;
const BAR_HEIGHT = 0.125;
const BAR_OFFSET_Y = 1.62;
const HP_GOOD_COLOR = '#22c55e';
const HP_FAIR_COLOR = '#f59e0b';
const HP_LOW_COLOR = '#ef4444';

function getHpColor(ratio: number): string {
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
 * Renders crisp, z-fighting-free camera-facing health bars above OTHER players and NPCs.
 * Uses 3 unlit flat planes stepped strictly along billboard local +Z (no depth overlap).
 */
export class OverheadHealthBarLayer implements SceneLayer {
  readonly id = 'overhead-health-bars';
  readonly subscribedStates = ['players', 'npcs', 'structures'] as const;
  readonly subscribedEvents = ['evt:combat:hit', 'evt:structure:hit'] as const;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private root: THREE.Group | null = null;
  private readonly getPlayerVisualPosition?: (sessionId: string) => Vec3 | null;
  private readonly getNpcVisualPosition?: (npcId: string) => Vec3 | null;
  private readonly entries = new Map<string, HealthBarEntry>();
  private readonly floatingNumbers: FloatingDamageEntry[] = [];
  private bgGeo: THREE.PlaneGeometry | null = null;
  private fillGeo: THREE.PlaneGeometry | null = null;
  private bgMat: THREE.MeshBasicMaterial | null = null;
  private trailMat: THREE.MeshBasicMaterial | null = null;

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
    scene.add(root);

    this.bgGeo = new THREE.PlaneGeometry(BAR_WIDTH + 0.06, BAR_HEIGHT + 0.055);
    this.fillGeo = new THREE.PlaneGeometry(BAR_WIDTH, BAR_HEIGHT);
    this.fillGeo.translate(BAR_WIDTH / 2, 0, 0); // Anchor left edge at x = 0 for clean scaleX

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
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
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
    const texture = createTextTexture(`-${damage}`, color, 42, false);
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
      texture,
      ageSeconds: 0,
      durationSeconds: 0.75,
      startY,
    });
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
        pop.texture.dispose();
        this.floatingNumbers.splice(i, 1);
      }
    }
  }

  getBarCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      this.removeEntry(entry);
    }
    this.entries.clear();
    for (const pop of this.floatingNumbers) {
      this.root?.remove(pop.sprite);
      pop.material.dispose();
      pop.texture.dispose();
    }
    this.floatingNumbers.length = 0;

    this.bgGeo?.dispose();
    this.fillGeo?.dispose();
    this.bgMat?.dispose();
    this.trailMat?.dispose();
    this.bgGeo = null;
    this.fillGeo = null;
    this.bgMat = null;
    this.trailMat = null;

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.camera = null;
    this.scene = null;
  }

  private collectTargets(state: WorldRenderState): HealthBarTarget[] {
    const out: HealthBarTarget[] = [];
    for (const player of state.players) {
      if (player.isLocal) {
        continue;
      }
      const visual = this.getPlayerVisualPosition?.(player.sessionId);
      out.push({
        id: player.sessionId,
        name: player.name,
        x: visual?.x ?? player.x,
        y: (visual?.y ?? player.y) + BAR_OFFSET_Y,
        z: visual?.z ?? player.z,
        hp: player.hp ?? 100,
        maxHp: Math.max(1, player.maxHp ?? 100),
        alive: player.alive !== false,
      });
    }
    for (const npc of state.npcs ?? []) {
      if (npc.role === 'defender' && npc.hp >= npc.maxHp) {
        continue;
      }
      const arch = npc.archetypeId ? getNpcArchetype(npc.archetypeId) : undefined;
      const height = arch?.hitHeight ?? 1.7;
      const visual = this.getNpcVisualPosition?.(npc.id);
      out.push({
        id: npc.id,
        name: npc.name,
        x: visual?.x ?? npc.x,
        y: (visual?.y ?? npc.y) - 0.5 + height + 0.45,
        z: visual?.z ?? npc.z,
        hp: npc.hp,
        maxHp: Math.max(1, npc.maxHp),
        alive: npc.alive,
        isBoss: npc.isBoss,
      });
    }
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
      out.push({
        id: `struct_${structure.id}`,
        name: def?.name ?? structure.structureId,
        x: structure.x,
        y: (def?.dimensions.height ?? 2.0) + 0.48,
        z: structure.z,
        hp,
        maxHp,
        alive: hp > 0,
        isCenterBase,
      });
    }
    return out;
  }

  private syncTargets(state: WorldRenderState, dtSeconds: number): void {
    if (!this.root || !this.bgGeo || !this.fillGeo || !this.bgMat || !this.trailMat) {
      return;
    }

    const targets = this.collectTargets(state);
    const activeIds = new Set<string>();

    for (const target of targets) {
      activeIds.add(target.id);
      let entry = this.entries.get(target.id);
      if (!entry) {
        entry = this.createEntry(target);
        this.entries.set(target.id, entry);
      }

      const ratio = Math.max(0, Math.min(1, target.hp / target.maxHp));
      if (ratio >= entry.trailRatio) {
        entry.trailRatio = ratio;
      } else if (dtSeconds > 0) {
        entry.trailRatio += (ratio - entry.trailRatio) * Math.min(1, dtSeconds * 4.5);
      }

      entry.fillMesh.scale.x = Math.max(0.001, ratio);
      entry.fillMesh.visible = ratio > 0;
      entry.fillMat.color.set(getHpColor(ratio));
      entry.trailMesh.scale.x = Math.max(0.001, entry.trailRatio);
      entry.trailMesh.visible = entry.trailRatio > ratio + 0.005;

      const scale = target.isBoss || target.isCenterBase ? 1.45 : 1.0;
      entry.group.scale.setScalar(scale);
      const labelKey = `${target.name}|${Math.round(target.hp)}|${target.alive}|${target.isBoss ? 1 : 0}|${target.isCenterBase ? 1 : 0}`;
      if (labelKey !== entry.labelKey) {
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
          entry.labelTexture?.dispose();
          entry.labelTexture = nextTex;
          entry.labelMat.map = nextTex;
          entry.labelMat.needsUpdate = true;
        }
        entry.labelKey = labelKey;
      }

      entry.group.position.set(target.x, target.y, target.z);
      if (this.camera) {
        entry.group.quaternion.copy(this.camera.quaternion);
      }
    }

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  private createEntry(target: HealthBarTarget): HealthBarEntry {
    const group = new THREE.Group();
    group.name = `HealthBar_${target.id}`;

    const bgMesh = new THREE.Mesh(this.bgGeo!, this.bgMat!);
    bgMesh.position.z = 0;

    const trailMesh = new THREE.Mesh(this.fillGeo!, this.trailMat!);
    trailMesh.position.set(-BAR_WIDTH / 2, 0, 0.004);

    const fillMat = new THREE.MeshBasicMaterial({
      color: HP_GOOD_COLOR,
      depthTest: true,
    });
    const fillMesh = new THREE.Mesh(this.fillGeo!, fillMat);
    fillMesh.position.set(-BAR_WIDTH / 2, 0, 0.008);

    const labelMat = new THREE.SpriteMaterial({
      transparent: true,
      depthTest: true,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, 0.24, 0.01);
    labelSprite.scale.set(2.45, 0.31, 1);

    group.add(bgMesh, trailMesh, fillMesh, labelSprite);
    this.root?.add(group);

    return {
      id: target.id,
      group,
      trailMesh,
      fillMesh,
      fillMat,
      labelSprite,
      labelMat,
      labelTexture: null,
      labelKey: '',
      trailRatio: Math.max(0, Math.min(1, target.hp / target.maxHp)),
    };
  }

  private removeEntry(entry: HealthBarEntry): void {
    this.root?.remove(entry.group);
    entry.fillMat.dispose();
    entry.labelMat.dispose();
    entry.labelTexture?.dispose();
  }
}
