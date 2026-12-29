import * as THREE from 'three';
import {
  getProjectileDefinition,
  type ProjectileDefinition,
  type ProjectileSnapshot,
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

const MAX_PROJECTILES = 256;
const MAX_BURSTS = 128;
const FORWARD_Z = new THREE.Vector3(0, 0, 1);

/**
 * Domain-agnostic instanced 3D projectile renderer driven strictly by ProjectileDefinition.visual.
 * Renders up to 256 bolts/orbs/shards/halos and 128 impact bursts in 5 constant draw calls total.
 */
export class ProjectileLayer implements SceneLayer {
  readonly id = 'projectiles';
  readonly subscribedStates = ['projectiles'] as const;
  readonly subscribedEvents = ['evt:combat:hit'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly entries = new Map<string, ProjectileVisualEntry>();
  private readonly activeIds = new Set<string>();
  private readonly bursts: BurstEffectEntry[] = [];
  private lastProjectilesRef: readonly ProjectileSnapshot[] | undefined;

  private sharedBoltGeo: THREE.BufferGeometry | null = null;
  private sharedOrbGeo: THREE.BufferGeometry | null = null;
  private sharedHaloGeo: THREE.BufferGeometry | null = null;
  private sharedShardGeo: THREE.BufferGeometry | null = null;
  private sharedBurstGeo: THREE.BufferGeometry | null = null;

  private boltMat: THREE.MeshStandardMaterial | null = null;
  private orbMat: THREE.MeshBasicMaterial | null = null;
  private shardMat: THREE.MeshBasicMaterial | null = null;
  private haloMat: THREE.MeshBasicMaterial | null = null;
  private burstMat: THREE.MeshBasicMaterial | null = null;

  private boltBatch: THREE.InstancedMesh | null = null;
  private orbBatch: THREE.InstancedMesh | null = null;
  private shardBatch: THREE.InstancedMesh | null = null;
  private haloBatch: THREE.InstancedMesh | null = null;
  private burstBatch: THREE.InstancedMesh | null = null;

  private readonly tempDir = new THREE.Vector3();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempSpinQuat = new THREE.Quaternion();
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempColor = new THREE.Color();

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'ProjectileLayer';
    this.root = root;

    this.sharedBoltGeo = new THREE.CylinderGeometry(0.025, 0.035, 0.65, 6);
    this.sharedBoltGeo.rotateX(Math.PI / 2);
    this.sharedOrbGeo = new THREE.IcosahedronGeometry(0.18, 1);
    this.sharedHaloGeo = new THREE.SphereGeometry(0.28, 10, 8);
    this.sharedShardGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.sharedShardGeo.scale(0.65, 0.65, 1.9);
    this.sharedBurstGeo = new THREE.SphereGeometry(0.22, 10, 8);

    this.boltMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      flatShading: true,
      roughness: 0.35,
      metalness: 0.15,
    });
    this.orbMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.shardMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.burstMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.boltBatch = this.createBatch('ProjectileBatch_Bolt', this.sharedBoltGeo, this.boltMat, MAX_PROJECTILES);
    this.orbBatch = this.createBatch('ProjectileBatch_Orb', this.sharedOrbGeo, this.orbMat, MAX_PROJECTILES);
    this.shardBatch = this.createBatch('ProjectileBatch_Shard', this.sharedShardGeo, this.shardMat, MAX_PROJECTILES);
    this.haloBatch = this.createBatch('ProjectileBatch_Halo', this.sharedHaloGeo, this.haloMat, MAX_PROJECTILES);
    this.burstBatch = this.createBatch('ProjectileBatch_Burst', this.sharedBurstGeo, this.burstMat, MAX_BURSTS);

    root.add(this.boltBatch, this.orbBatch, this.shardBatch, this.haloBatch, this.burstBatch);
    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.lastProjectilesRef = state.projectiles;
    this.syncSnapshots(state.projectiles ?? []);
    this.writeProjectileBatches();
  }

  onEvent(event: EngineEvent): void {
    if (event.type !== 'evt:combat:hit') {
      return;
    }
    const def = event.payload.projectileDefinitionId
      ? getProjectileDefinition(event.payload.projectileDefinitionId)
      : undefined;
    const color = def?.visual.emissiveColor ?? '#fde047';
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
  }

  getActiveCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    this.entries.clear();
    this.activeIds.clear();
    this.bursts.length = 0;
    this.lastProjectilesRef = undefined;

    this.boltBatch?.dispose();
    this.orbBatch?.dispose();
    this.shardBatch?.dispose();
    this.haloBatch?.dispose();
    this.burstBatch?.dispose();
    this.boltBatch = null;
    this.orbBatch = null;
    this.shardBatch = null;
    this.haloBatch = null;
    this.burstBatch = null;

    this.boltMat?.dispose();
    this.orbMat?.dispose();
    this.shardMat?.dispose();
    this.haloMat?.dispose();
    this.burstMat?.dispose();
    this.boltMat = null;
    this.orbMat = null;
    this.shardMat = null;
    this.haloMat = null;
    this.burstMat = null;

    this.sharedBoltGeo?.dispose();
    this.sharedOrbGeo?.dispose();
    this.sharedHaloGeo?.dispose();
    this.sharedShardGeo?.dispose();
    this.sharedBurstGeo?.dispose();
    this.sharedBoltGeo = null;
    this.sharedOrbGeo = null;
    this.sharedHaloGeo = null;
    this.sharedShardGeo = null;
    this.sharedBurstGeo = null;

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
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
      const existing = this.entries.get(snap.id);
      if (existing) {
        existing.x = snap.x;
        existing.y = snap.y;
        existing.z = snap.z;
        existing.vx = snap.vx;
        existing.vy = snap.vy;
        existing.vz = snap.vz;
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
    return {
      id: snap.id,
      meshPreset,
      scale: def.visual.scale,
      hasHalo: meshPreset !== 'bolt',
      coreColor: new THREE.Color(def.visual.primaryColor),
      haloColor: new THREE.Color(def.visual.emissiveColor),
      x: snap.x,
      y: snap.y,
      z: snap.z,
      vx: snap.vx,
      vy: snap.vy,
      vz: snap.vz,
      spinAngle: 0,
      spinSpeedRadPerSec: def.visual.spinSpeedRadPerSec,
      gravity: def.physics.gravityMetersPerSec2,
    };
  }

  private writeProjectileBatches(): void {
    if (!this.boltBatch || !this.orbBatch || !this.shardBatch || !this.haloBatch) {
      return;
    }

    let boltCount = 0;
    let orbCount = 0;
    let shardCount = 0;
    let haloCount = 0;

    for (const entry of this.entries.values()) {
      this.tempPos.set(entry.x, entry.y, entry.z);
      const speed = Math.hypot(entry.vx, entry.vy, entry.vz);
      if (speed > 0.01) {
        this.tempDir.set(entry.vx / speed, entry.vy / speed, entry.vz / speed);
        this.tempQuat.setFromUnitVectors(FORWARD_Z, this.tempDir);
      } else {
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
    }

    this.flushBatch(this.boltBatch, boltCount);
    this.flushBatch(this.orbBatch, orbCount);
    this.flushBatch(this.shardBatch, shardCount);
    this.flushBatch(this.haloBatch, haloCount);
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
    color: string,
    maxScale: number
  ): void {
    if (this.bursts.length >= MAX_BURSTS) {
      this.bursts.shift();
    }
    this.bursts.push({
      x,
      y,
      z,
      color: new THREE.Color(color),
      ageSeconds: 0,
      durationSeconds: 0.28,
      maxScale,
    });
  }
}
