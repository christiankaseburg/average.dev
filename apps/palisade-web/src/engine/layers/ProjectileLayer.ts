import * as THREE from 'three';
import {
  getProjectileDefinition,
  type ProjectileDefinition,
  type ProjectileSnapshot,
  type ProjectileTrailPreset,
} from '@average.dev/palisade-shared';
import type { EngineEvent } from '../core/EngineActions';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

type MeshPreset = 'bolt' | 'orb' | 'shard';

interface ProjectileVisualEntry {
  id: string;
  meshPreset: MeshPreset;
  trailPreset: ProjectileTrailPreset;
  scale: number;
  hasHalo: boolean;
  coreColor: THREE.Color;
  haloColor: THREE.Color;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinAngle: number;
  spinSpeedRadPerSec: number;
  gravity: number;
  sparkTimer: number;
}

interface BurstEffectEntry {
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  ageSeconds: number;
  durationSeconds: number;
  maxScale: number;
}

interface SparkEntry {
  x: number;
  y: number;
  z: number;
  vy: number;
  color: THREE.Color;
  ageSeconds: number;
  durationSeconds: number;
}

interface CachedPalette {
  core: THREE.Color;
  halo: THREE.Color;
}

const MAX_PROJECTILES = 256;
const MAX_BURSTS = 128;
const MAX_SPARKS = 256;
const SPARK_SPAWN_INTERVAL = 0.032;
const FORWARD_Z = new THREE.Vector3(0, 0, 1);

function mergeSimpleGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    positions.set(g.attributes.position.array as Float32Array, offset);
    normals.set(g.attributes.normal.array as Float32Array, offset);
    offset += g.attributes.position.count * 3;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Builds a single merged low-poly arrow silhouette (shaft + cone tip + crossed fletching)
 * oriented along +Z for single-draw-call instanced rendering.
 */
function createArrowGeometry(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.014, 0.018, 0.62, 5);
  shaft.rotateX(Math.PI / 2);

  const tip = new THREE.ConeGeometry(0.042, 0.14, 5);
  tip.rotateX(Math.PI / 2);
  tip.translate(0, 0, 0.36);

  const fletchA = new THREE.BoxGeometry(0.095, 0.008, 0.13);
  fletchA.translate(0, 0, -0.25);

  const fletchB = new THREE.BoxGeometry(0.008, 0.095, 0.13);
  fletchB.translate(0, 0, -0.25);

  return mergeSimpleGeometries([shaft, tip, fletchA, fletchB]);
}

/**
 * Domain-agnostic instanced 3D projectile renderer driven strictly by ProjectileDefinition.visual.
 * Renders bolts/arrows, orbs, shards, halos, streaks, trailing sparks, and impact bursts
 * in 7 constant draw calls total.
 */
export class ProjectileLayer implements SceneLayer {
  readonly id = 'projectiles';
  readonly subscribedStates = ['projectiles'] as const;
  readonly subscribedEvents = ['evt:combat:hit', 'evt:projectile:impact'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly entries = new Map<string, ProjectileVisualEntry>();
  private readonly activeIds = new Set<string>();
  private readonly bursts: BurstEffectEntry[] = [];
  private readonly sparks: SparkEntry[] = [];
  private readonly paletteCache = new Map<string, CachedPalette>();
  private lastProjectilesRef: readonly ProjectileSnapshot[] | undefined;

  private sharedBoltGeo: THREE.BufferGeometry | null = null;
  private sharedOrbGeo: THREE.BufferGeometry | null = null;
  private sharedHaloGeo: THREE.BufferGeometry | null = null;
  private sharedShardGeo: THREE.BufferGeometry | null = null;
  private sharedBurstGeo: THREE.BufferGeometry | null = null;
  private sharedTrailGeo: THREE.BufferGeometry | null = null;
  private sharedSparkGeo: THREE.BufferGeometry | null = null;

  private boltMat: THREE.MeshStandardMaterial | null = null;
  private orbMat: THREE.MeshBasicMaterial | null = null;
  private shardMat: THREE.MeshBasicMaterial | null = null;
  private haloMat: THREE.MeshBasicMaterial | null = null;
  private burstMat: THREE.MeshBasicMaterial | null = null;
  private trailMat: THREE.MeshBasicMaterial | null = null;
  private sparkMat: THREE.MeshBasicMaterial | null = null;

  private boltBatch: THREE.InstancedMesh | null = null;
  private orbBatch: THREE.InstancedMesh | null = null;
  private shardBatch: THREE.InstancedMesh | null = null;
  private haloBatch: THREE.InstancedMesh | null = null;
  private burstBatch: THREE.InstancedMesh | null = null;
  private trailBatch: THREE.InstancedMesh | null = null;
  private sparkBatch: THREE.InstancedMesh | null = null;

  private readonly tempDir = new THREE.Vector3();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempTrailPos = new THREE.Vector3();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempSpinQuat = new THREE.Quaternion();
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempColor = new THREE.Color();
  private readonly defaultHitColor = new THREE.Color('#fde047');
  private readonly defaultEnvColor = new THREE.Color('#cbd5e1');

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'ProjectileLayer';
    this.root = root;

    this.sharedBoltGeo = createArrowGeometry();
    this.sharedOrbGeo = new THREE.IcosahedronGeometry(0.18, 1);
    this.sharedHaloGeo = new THREE.SphereGeometry(0.28, 10, 8);
    this.sharedShardGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.sharedShardGeo.scale(0.65, 0.65, 1.9);
    this.sharedBurstGeo = new THREE.SphereGeometry(0.22, 10, 8);
    this.sharedTrailGeo = new THREE.BoxGeometry(0.05, 0.05, 0.9);
    this.sharedSparkGeo = new THREE.OctahedronGeometry(0.06, 0);

    this.boltMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      flatShading: true,
      roughness: 0.35,
      metalness: 0.15,
    });
    this.orbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.shardMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.burstMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.trailMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    this.boltBatch = this.createBatch('ProjectileBatch_Bolt', this.sharedBoltGeo, this.boltMat, MAX_PROJECTILES);
    this.orbBatch = this.createBatch('ProjectileBatch_Orb', this.sharedOrbGeo, this.orbMat, MAX_PROJECTILES);
    this.shardBatch = this.createBatch('ProjectileBatch_Shard', this.sharedShardGeo, this.shardMat, MAX_PROJECTILES);
    this.haloBatch = this.createBatch('ProjectileBatch_Halo', this.sharedHaloGeo, this.haloMat, MAX_PROJECTILES);
    this.burstBatch = this.createBatch('ProjectileBatch_Burst', this.sharedBurstGeo, this.burstMat, MAX_BURSTS);
    this.trailBatch = this.createBatch('ProjectileBatch_Trail', this.sharedTrailGeo, this.trailMat, MAX_PROJECTILES);
    this.sparkBatch = this.createBatch('ProjectileBatch_Spark', this.sharedSparkGeo, this.sparkMat, MAX_SPARKS);

    root.add(
      this.boltBatch,
      this.orbBatch,
      this.shardBatch,
      this.haloBatch,
      this.burstBatch,
      this.trailBatch,
      this.sparkBatch
    );
    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.lastProjectilesRef = state.projectiles;
    this.syncSnapshots(state.projectiles ?? []);
    this.writeProjectileBatches();
  }

  onEvent(event: EngineEvent): void {
    if (event.type === 'evt:projectile:impact') {
      const def = getProjectileDefinition(event.payload.definitionId);
      const color = def
        ? this.getCachedPalette(def).halo
        : this.defaultEnvColor;
      this.spawnBurst(
        event.payload.hitX,
        event.payload.hitY,
        event.payload.hitZ,
        color,
        def?.visual.impactPreset === 'burst_ring' ? 2.6 : 1.4
      );
      return;
    }
    if (event.type !== 'evt:combat:hit') {
      return;
    }
    const def = event.payload.projectileDefinitionId
      ? getProjectileDefinition(event.payload.projectileDefinitionId)
      : undefined;
    const color = def ? this.getCachedPalette(def).halo : this.defaultHitColor;
    this.spawnBurst(
      event.payload.hitX,
      event.payload.hitY,
      event.payload.hitZ,
      color,
      def?.visual.impactPreset === 'burst_ring' ? 3.2 : 1.9
    );
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    if (state.projectiles !== this.lastProjectilesRef) {
      this.lastProjectilesRef = state.projectiles;
      this.syncSnapshots(state.projectiles ?? []);
    }

    if (this.entries.size > 0 && dtSeconds > 0) {
      for (const entry of this.entries.values()) {
        entry.vy -= entry.gravity * dtSeconds;
        entry.x += entry.vx * dtSeconds;
        entry.y += entry.vy * dtSeconds;
        entry.z += entry.vz * dtSeconds;
        if (entry.spinSpeedRadPerSec > 0) {
          entry.spinAngle += entry.spinSpeedRadPerSec * dtSeconds;
        }
        if (entry.trailPreset === 'ember_sparks') {
          entry.sparkTimer += dtSeconds;
          if (entry.sparkTimer >= SPARK_SPAWN_INTERVAL) {
            entry.sparkTimer = 0;
            this.spawnSpark(entry.x, entry.y, entry.z, entry.haloColor);
          }
        }
      }
    }
    this.writeProjectileBatches();

    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const burst = this.bursts[i];
      burst.ageSeconds += dtSeconds;
      if (burst.ageSeconds >= burst.durationSeconds) {
        this.bursts.splice(i, 1);
      }
    }
    this.writeBurstBatch();

    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const spark = this.sparks[i];
      spark.ageSeconds += dtSeconds;
      spark.y += spark.vy * dtSeconds;
      if (spark.ageSeconds >= spark.durationSeconds) {
        this.sparks.splice(i, 1);
      }
    }
    this.writeSparkBatch();
  }

  getActiveCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    this.entries.clear();
    this.activeIds.clear();
    this.bursts.length = 0;
    this.sparks.length = 0;
    this.paletteCache.clear();
    this.lastProjectilesRef = undefined;

    this.boltBatch?.dispose();
    this.orbBatch?.dispose();
    this.shardBatch?.dispose();
    this.haloBatch?.dispose();
    this.burstBatch?.dispose();
    this.trailBatch?.dispose();
    this.sparkBatch?.dispose();
    this.boltBatch = null;
    this.orbBatch = null;
    this.shardBatch = null;
    this.haloBatch = null;
    this.burstBatch = null;
    this.trailBatch = null;
    this.sparkBatch = null;

    this.boltMat?.dispose();
    this.orbMat?.dispose();
    this.shardMat?.dispose();
    this.haloMat?.dispose();
    this.burstMat?.dispose();
    this.trailMat?.dispose();
    this.sparkMat?.dispose();
    this.boltMat = null;
    this.orbMat = null;
    this.shardMat = null;
    this.haloMat = null;
    this.burstMat = null;
    this.trailMat = null;
    this.sparkMat = null;

    this.sharedBoltGeo?.dispose();
    this.sharedOrbGeo?.dispose();
    this.sharedHaloGeo?.dispose();
    this.sharedShardGeo?.dispose();
    this.sharedBurstGeo?.dispose();
    this.sharedTrailGeo?.dispose();
    this.sharedSparkGeo?.dispose();
    this.sharedBoltGeo = null;
    this.sharedOrbGeo = null;
    this.sharedHaloGeo = null;
    this.sharedShardGeo = null;
    this.sharedBurstGeo = null;
    this.sharedTrailGeo = null;
    this.sharedSparkGeo = null;

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
  }

  private getCachedPalette(def: ProjectileDefinition): CachedPalette {
    let palette = this.paletteCache.get(def.id);
    if (!palette) {
      palette = {
        core: new THREE.Color(def.visual.primaryColor),
        halo: new THREE.Color(def.visual.emissiveColor),
      };
      this.paletteCache.set(def.id, palette);
    }
    return palette;
  }

  private createBatch(
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    maxCount: number
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  }

  private syncSnapshots(snapshots: readonly ProjectileSnapshot[]): void {
    this.activeIds.clear();
    for (const snap of snapshots) {
      this.activeIds.add(snap.id);
      if (this.entries.has(snap.id)) {
        // Launch-only sync: keep extrapolating existing projectiles client-side.
        continue;
      }
      const def = getProjectileDefinition(snap.definitionId);
      if (def) {
        this.entries.set(snap.id, this.createEntry(snap, def));
      }
    }

    for (const id of this.entries.keys()) {
      if (!this.activeIds.has(id)) {
        this.entries.delete(id);
      }
    }
  }

  private createEntry(
    snap: ProjectileSnapshot,
    def: ProjectileDefinition
  ): ProjectileVisualEntry {
    const meshPreset: MeshPreset =
      def.visual.meshPreset === 'orb'
        ? 'orb'
        : def.visual.meshPreset === 'shard'
          ? 'shard'
          : 'bolt';
    const palette = this.getCachedPalette(def);
    return {
      id: snap.id,
      meshPreset,
      trailPreset: def.visual.trailPreset,
      scale: def.visual.scale,
      hasHalo: def.visual.hasHalo ?? meshPreset !== 'bolt',
      coreColor: palette.core,
      haloColor: palette.halo,
      x: snap.x,
      y: snap.y,
      z: snap.z,
      vx: snap.vx,
      vy: snap.vy,
      vz: snap.vz,
      spinAngle: 0,
      spinSpeedRadPerSec: def.visual.spinSpeedRadPerSec,
      gravity: def.physics.gravityMetersPerSec2,
      sparkTimer: 0,
    };
  }

  private writeProjectileBatches(): void {
    if (
      !this.boltBatch ||
      !this.orbBatch ||
      !this.shardBatch ||
      !this.haloBatch ||
      !this.trailBatch
    ) {
      return;
    }

    let boltCount = 0;
    let orbCount = 0;
    let shardCount = 0;
    let haloCount = 0;
    let trailCount = 0;

    for (const entry of this.entries.values()) {
      this.tempPos.set(entry.x, entry.y, entry.z);
      const speed = Math.hypot(entry.vx, entry.vy, entry.vz);
      if (speed > 0.01) {
        this.tempDir.set(entry.vx / speed, entry.vy / speed, entry.vz / speed);
        this.tempQuat.setFromUnitVectors(FORWARD_Z, this.tempDir);
      } else {
        this.tempDir.copy(FORWARD_Z);
        this.tempQuat.identity();
      }
      if (entry.spinAngle !== 0) {
        this.tempSpinQuat.setFromAxisAngle(FORWARD_Z, entry.spinAngle);
        this.tempQuat.multiply(this.tempSpinQuat);
      }
      this.tempScale.setScalar(entry.scale);
      this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);

      if (entry.meshPreset === 'orb' && orbCount < MAX_PROJECTILES) {
        this.orbBatch.setMatrixAt(orbCount, this.tempMatrix);
        this.orbBatch.setColorAt(orbCount, entry.coreColor);
        orbCount += 1;
      } else if (entry.meshPreset === 'shard' && shardCount < MAX_PROJECTILES) {
        this.shardBatch.setMatrixAt(shardCount, this.tempMatrix);
        this.shardBatch.setColorAt(shardCount, entry.coreColor);
        shardCount += 1;
      } else if (entry.meshPreset === 'bolt' && boltCount < MAX_PROJECTILES) {
        this.boltBatch.setMatrixAt(boltCount, this.tempMatrix);
        this.boltBatch.setColorAt(boltCount, entry.coreColor);
        boltCount += 1;
      }

      if (entry.hasHalo && haloCount < MAX_PROJECTILES) {
        this.haloBatch.setMatrixAt(haloCount, this.tempMatrix);
        this.haloBatch.setColorAt(haloCount, entry.haloColor);
        haloCount += 1;
      }

      if (entry.trailPreset !== 'none' && trailCount < MAX_PROJECTILES) {
        this.tempTrailPos.copy(this.tempPos).addScaledVector(this.tempDir, -0.52 * entry.scale);
        this.tempQuat.setFromUnitVectors(FORWARD_Z, this.tempDir);
        const thickness = entry.trailPreset === 'ember_sparks' ? 1.15 : 0.7;
        this.tempScale.set(thickness * entry.scale, thickness * entry.scale, entry.scale);
        this.tempMatrix.compose(this.tempTrailPos, this.tempQuat, this.tempScale);
        this.trailBatch.setMatrixAt(trailCount, this.tempMatrix);
        this.trailBatch.setColorAt(trailCount, entry.haloColor);
        trailCount += 1;
      }
    }

    this.flushBatch(this.boltBatch, boltCount);
    this.flushBatch(this.orbBatch, orbCount);
    this.flushBatch(this.shardBatch, shardCount);
    this.flushBatch(this.haloBatch, haloCount);
    this.flushBatch(this.trailBatch, trailCount);
  }

  private writeBurstBatch(): void {
    if (!this.burstBatch) {
      return;
    }
    const count = Math.min(this.bursts.length, MAX_BURSTS);
    this.tempQuat.identity();
    for (let i = 0; i < count; i += 1) {
      const burst = this.bursts[i];
      const t = Math.min(1, burst.ageSeconds / burst.durationSeconds);
      const scale = 0.5 + t * burst.maxScale;
      const brightness = 1 - t;
      this.tempPos.set(burst.x, burst.y, burst.z);
      this.tempScale.setScalar(scale);
      this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
      this.tempColor.copy(burst.color).multiplyScalar(brightness);
      this.burstBatch.setMatrixAt(i, this.tempMatrix);
      this.burstBatch.setColorAt(i, this.tempColor);
    }
    this.flushBatch(this.burstBatch, count);
  }

  private writeSparkBatch(): void {
    if (!this.sparkBatch) {
      return;
    }
    const count = Math.min(this.sparks.length, MAX_SPARKS);
    this.tempQuat.identity();
    for (let i = 0; i < count; i += 1) {
      const spark = this.sparks[i];
      const t = Math.min(1, spark.ageSeconds / spark.durationSeconds);
      const scale = Math.max(0.15, 1 - t * 0.85);
      this.tempPos.set(spark.x, spark.y, spark.z);
      this.tempScale.setScalar(scale);
      this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
      this.tempColor.copy(spark.color).multiplyScalar(1 - t);
      this.sparkBatch.setMatrixAt(i, this.tempMatrix);
      this.sparkBatch.setColorAt(i, this.tempColor);
    }
    this.flushBatch(this.sparkBatch, count);
  }

  private flushBatch(batch: THREE.InstancedMesh, count: number): void {
    batch.count = count;
    if (count > 0) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) {
        batch.instanceColor.needsUpdate = true;
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    color: THREE.Color,
    maxScale: number
  ): void {
    if (this.bursts.length >= MAX_BURSTS) {
      this.bursts.shift();
    }
    this.bursts.push({
      x,
      y,
      z,
      color,
      ageSeconds: 0,
      durationSeconds: 0.28,
      maxScale,
    });
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    color: THREE.Color
  ): void {
    if (this.sparks.length >= MAX_SPARKS) {
      this.sparks.shift();
    }
    this.sparks.push({
      x: x + (Math.random() - 0.5) * 0.14,
      y: y + (Math.random() - 0.5) * 0.14,
      z: z + (Math.random() - 0.5) * 0.14,
      vy: 0.65 + Math.random() * 0.6,
      color,
      ageSeconds: 0,
      durationSeconds: 0.24,
    });
  }
}
