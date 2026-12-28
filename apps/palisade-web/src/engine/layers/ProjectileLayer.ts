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

interface ProjectileVisualEntry {
  id: string;
  definitionId: string;
  group: THREE.Group;
  coreMaterial: THREE.MeshStandardMaterial;
  haloMaterial: THREE.MeshBasicMaterial | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinSpeedRadPerSec: number;
  gravity: number;
}

interface BurstEffectEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  ageSeconds: number;
  durationSeconds: number;
  maxScale: number;
}

const FORWARD_Z = new THREE.Vector3(0, 0, 1);

/**
 * Domain-agnostic 3D projectile renderer driven strictly by ProjectileDefinition.visual.
 * Zero knowledge of bows, mages, or weapon classes — renders any bolt, orb, or shard.
 */
export class ProjectileLayer implements SceneLayer {
  readonly id = 'projectiles';
  readonly subscribedStates = ['projectiles'] as const;
  readonly subscribedEvents = ['evt:combat:hit'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly entries = new Map<string, ProjectileVisualEntry>();
  private readonly bursts: BurstEffectEntry[] = [];
  private sharedBoltGeo: THREE.BufferGeometry | null = null;
  private sharedOrbGeo: THREE.BufferGeometry | null = null;
  private sharedHaloGeo: THREE.BufferGeometry | null = null;
  private sharedShardGeo: THREE.BufferGeometry | null = null;
  private sharedBurstGeo: THREE.BufferGeometry | null = null;
  private readonly tempDir = new THREE.Vector3();

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'ProjectileLayer';
    this.root = root;
    scene.add(root);

    this.sharedBoltGeo = new THREE.CylinderGeometry(0.025, 0.035, 0.65, 6);
    this.sharedBoltGeo.rotateX(Math.PI / 2);
    this.sharedOrbGeo = new THREE.IcosahedronGeometry(0.18, 1);
    this.sharedHaloGeo = new THREE.SphereGeometry(0.28, 10, 8);
    this.sharedShardGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.sharedShardGeo.scale(0.65, 0.65, 1.9);
    this.sharedBurstGeo = new THREE.SphereGeometry(0.22, 10, 8);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.syncSnapshots(state.projectiles ?? []);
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
    this.syncSnapshots(state.projectiles ?? []);

    for (const entry of this.entries.values()) {
      if (dtSeconds > 0) {
        entry.vy -= entry.gravity * dtSeconds;
        entry.x += entry.vx * dtSeconds;
        entry.y += entry.vy * dtSeconds;
        entry.z += entry.vz * dtSeconds;
      }
      entry.group.position.set(entry.x, entry.y, entry.z);
      const speed = Math.hypot(entry.vx, entry.vy, entry.vz);
      if (speed > 0.01) {
        this.tempDir.set(entry.vx / speed, entry.vy / speed, entry.vz / speed);
        entry.group.quaternion.setFromUnitVectors(FORWARD_Z, this.tempDir);
      }
      if (entry.spinSpeedRadPerSec > 0 && entry.group.children[0]) {
        entry.group.children[0].rotation.z += entry.spinSpeedRadPerSec * dtSeconds;
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const burst = this.bursts[i];
      burst.ageSeconds += dtSeconds;
      const t = Math.min(1, burst.ageSeconds / burst.durationSeconds);
      const scale = 0.5 + t * burst.maxScale;
      burst.mesh.scale.setScalar(scale);
      burst.material.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        this.root?.remove(burst.mesh);
        burst.material.dispose();
        this.bursts.splice(i, 1);
      }
    }
  }

  getActiveCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      this.removeEntry(entry);
    }
    for (const burst of this.bursts) {
      this.root?.remove(burst.mesh);
      burst.material.dispose();
    }
    this.bursts.length = 0;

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

  private syncSnapshots(snapshots: readonly ProjectileSnapshot[]): void {
    if (!this.root) {
      return;
    }
    const activeIds = new Set<string>();
    for (const snap of snapshots) {
      activeIds.add(snap.id);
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

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  private createEntry(
    snap: ProjectileSnapshot,
    def: ProjectileDefinition
  ): ProjectileVisualEntry {
    const group = new THREE.Group();
    group.name = `Projectile_${snap.id}`;

    let coreGeo: THREE.BufferGeometry;
    if (def.visual.meshPreset === 'orb') {
      coreGeo = this.sharedOrbGeo ?? new THREE.IcosahedronGeometry(0.18, 1);
    } else if (def.visual.meshPreset === 'shard') {
      coreGeo = this.sharedShardGeo ?? new THREE.OctahedronGeometry(0.16, 0);
    } else {
      coreGeo = this.sharedBoltGeo ?? new THREE.CylinderGeometry(0.025, 0.035, 0.65, 6);
    }

    const coreMaterial = new THREE.MeshStandardMaterial({
      color: def.visual.primaryColor,
      emissive: def.visual.emissiveColor,
      emissiveIntensity: def.visual.meshPreset === 'bolt' ? 0.35 : 0.95,
      flatShading: true,
      roughness: 0.35,
      metalness: 0.15,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMaterial);
    coreMesh.scale.setScalar(def.visual.scale);
    group.add(coreMesh);

    let haloMaterial: THREE.MeshBasicMaterial | null = null;
    if (def.visual.meshPreset !== 'bolt' && this.sharedHaloGeo) {
      haloMaterial = new THREE.MeshBasicMaterial({
        color: def.visual.emissiveColor,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(this.sharedHaloGeo, haloMaterial);
      halo.scale.setScalar(def.visual.scale);
      group.add(halo);
    }

    group.position.set(snap.x, snap.y, snap.z);
    this.root?.add(group);

    return {
      id: snap.id,
      definitionId: snap.definitionId,
      group,
      coreMaterial,
      haloMaterial,
      x: snap.x,
      y: snap.y,
      z: snap.z,
      vx: snap.vx,
      vy: snap.vy,
      vz: snap.vz,
      spinSpeedRadPerSec: def.visual.spinSpeedRadPerSec,
      gravity: def.physics.gravityMetersPerSec2,
    };
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    color: string,
    maxScale: number
  ): void {
    if (!this.root || !this.sharedBurstGeo) {
      return;
    }
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedBurstGeo, material);
    mesh.position.set(x, y, z);
    this.root.add(mesh);
    this.bursts.push({
      mesh,
      material,
      ageSeconds: 0,
      durationSeconds: 0.28,
      maxScale,
    });
  }

  private removeEntry(entry: ProjectileVisualEntry): void {
    this.root?.remove(entry.group);
    entry.coreMaterial.dispose();
    entry.haloMaterial?.dispose();
  }
}
