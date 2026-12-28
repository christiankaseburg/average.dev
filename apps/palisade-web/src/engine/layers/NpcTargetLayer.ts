import * as THREE from 'three';
import type { NpcCombatSnapshot } from '@average.dev/palisade-shared';
import type { EngineEvent } from '../core/EngineActions';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

interface NpcVisualEntry {
  id: string;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  hitFlashSeconds: number;
  wobbleSeconds: number;
  downedBlend: number;
}

/**
 * Renders low-poly medieval training dummies & future NPCs with crisp hit recoil
 * and downed/slumped feedback when HP reaches 0.
 */
export class NpcTargetLayer implements SceneLayer {
  readonly id = 'npcs';
  readonly subscribedStates = ['npcs'] as const;
  readonly subscribedEvents = ['evt:combat:hit'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly entries = new Map<string, NpcVisualEntry>();
  private readonly sharedGeos: THREE.BufferGeometry[] = [];

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'NpcTargetLayer';
    this.root = root;
    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.syncNpcs(state.npcs ?? [], 0);
  }

  onEvent(event: EngineEvent): void {
    if (event.type !== 'evt:combat:hit') {
      return;
    }
    const entry = this.entries.get(event.payload.targetId);
    if (!entry) {
      return;
    }
    entry.hitFlashSeconds = 0.16;
    entry.wobbleSeconds = 0.3;
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    this.syncNpcs(state.npcs ?? [], dtSeconds);
  }

  getNpcCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      this.removeEntry(entry);
    }
    this.entries.clear();
    for (const geo of this.sharedGeos) {
      geo.dispose();
    }
    this.sharedGeos.length = 0;

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
  }

  private ensureSharedGeos(): THREE.BufferGeometry[] {
    if (this.sharedGeos.length > 0) {
      return this.sharedGeos;
    }
    const base = new THREE.CylinderGeometry(0.42, 0.48, 0.14, 8);
    const post = new THREE.CylinderGeometry(0.08, 0.1, 1.5, 6);
    const torso = new THREE.CylinderGeometry(0.28, 0.24, 0.68, 7);
    const arms = new THREE.BoxGeometry(0.95, 0.12, 0.12);
    const head = new THREE.DodecahedronGeometry(0.22, 0);
    this.sharedGeos.push(base, post, torso, arms, head);
    return this.sharedGeos;
  }

  private syncNpcs(npcs: readonly NpcCombatSnapshot[], dtSeconds: number): void {
    if (!this.root) {
      return;
    }
    const activeIds = new Set<string>();
    for (const npc of npcs) {
      activeIds.add(npc.id);
      let entry = this.entries.get(npc.id);
      if (!entry) {
        entry = this.createDummyEntry(npc);
        this.entries.set(npc.id, entry);
      }

      entry.group.position.set(npc.x, npc.y - 0.5, npc.z);
      entry.group.rotation.y = npc.rotationY;

      if (dtSeconds > 0) {
        if (entry.hitFlashSeconds > 0) {
          entry.hitFlashSeconds = Math.max(0, entry.hitFlashSeconds - dtSeconds);
        }
        if (entry.wobbleSeconds > 0) {
          entry.wobbleSeconds = Math.max(0, entry.wobbleSeconds - dtSeconds);
        }
      }

      const flashIntensity = entry.hitFlashSeconds / 0.16;
      for (const mat of entry.materials) {
        mat.emissive.setRGB(0.8 * flashIntensity, 0.12 * flashIntensity, 0.12 * flashIntensity);
      }

      const targetDown = npc.alive ? 0 : 1;
      const alpha = dtSeconds > 0 ? Math.min(1, dtSeconds * 9) : 1;
      entry.downedBlend += (targetDown - entry.downedBlend) * alpha;
      const wobble =
        entry.wobbleSeconds > 0
          ? Math.sin((entry.wobbleSeconds / 0.3) * Math.PI * 3) * 0.22 * (entry.wobbleSeconds / 0.3)
          : 0;
      entry.bodyGroup.rotation.x = -entry.downedBlend * (Math.PI / 2 - 0.15) + wobble;
    }

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  private createDummyEntry(npc: NpcCombatSnapshot): NpcVisualEntry {
    const [baseGeo, postGeo, torsoGeo, armsGeo, headGeo] = this.ensureSharedGeos();
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#7c5333',
      flatShading: true,
      roughness: 0.85,
    });
    const burlapMat = new THREE.MeshStandardMaterial({
      color: '#c4a47c',
      flatShading: true,
      roughness: 0.9,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#8f2d2d',
      flatShading: true,
      roughness: 0.75,
    });

    const group = new THREE.Group();
    group.name = `NpcDummy_${npc.id}`;

    const base = new THREE.Mesh(baseGeo, woodMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.12;
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.y = 0.75;
    post.castShadow = true;
    const torso = new THREE.Mesh(torsoGeo, burlapMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    const arms = new THREE.Mesh(armsGeo, woodMat);
    arms.position.y = 1.15;
    arms.castShadow = true;
    const head = new THREE.Mesh(headGeo, accentMat);
    head.position.y = 1.48;
    head.castShadow = true;

    bodyGroup.add(post, torso, arms, head);
    group.add(bodyGroup);
    this.root?.add(group);

    return {
      id: npc.id,
      group,
      bodyGroup,
      materials: [woodMat, burlapMat, accentMat],
      hitFlashSeconds: 0,
      wobbleSeconds: 0,
      downedBlend: npc.alive ? 0 : 1,
    };
  }

  private removeEntry(entry: NpcVisualEntry): void {
    this.root?.remove(entry.group);
    for (const mat of entry.materials) {
      mat.dispose();
    }
  }
}
