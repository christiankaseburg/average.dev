import * as THREE from 'three';
import { PLAYER_BOX_CONFIG } from '@average.dev/palisade-shared';
import type {
  RenderPlayerBox,
  SceneContext,
  SceneLayer,
  WorldRenderState,
} from '../core/SceneLayer';

interface PlayerBoxEntry {
  group: THREE.Group;
  bodyMaterial: THREE.MeshStandardMaterial;
  edgeMaterial: THREE.LineBasicMaterial;
}

/**
 * Renders every active player as a grounded colored low-poly box with crisp edge lines.
 * Diffs WorldRenderState.players by sessionId so meshes are reused and disposed cleanly.
 */
export class PlayerBoxLayer implements SceneLayer {
  readonly id = 'player-boxes';

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private sharedGeometry: THREE.BoxGeometry | null = null;
  private sharedEdgesGeometry: THREE.EdgesGeometry | null = null;
  private readonly entries = new Map<string, PlayerBoxEntry>();

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'PlayerBoxLayer';
    this.root = root;

    this.sharedGeometry = new THREE.BoxGeometry(
      PLAYER_BOX_CONFIG.width,
      PLAYER_BOX_CONFIG.height,
      PLAYER_BOX_CONFIG.depth
    );
    this.sharedEdgesGeometry = new THREE.EdgesGeometry(this.sharedGeometry);

    scene.add(root);
  }

  update(_dtSeconds: number, state: WorldRenderState): void {
    if (!this.root || !this.sharedGeometry || !this.sharedEdgesGeometry) {
      return;
    }

    const activeIds = new Set<string>();
    for (const player of state.players) {
      activeIds.add(player.sessionId);
      const existing = this.entries.get(player.sessionId);
      if (existing) {
        this.syncEntry(existing, player);
      } else {
        this.entries.set(player.sessionId, this.createEntry(player));
      }
    }

    for (const [sessionId, entry] of this.entries) {
      if (!activeIds.has(sessionId)) {
        this.removeEntry(sessionId, entry);
      }
    }
  }

  getPlayerCount(): number {
    return this.entries.size;
  }

  dispose(): void {
    for (const [sessionId, entry] of this.entries) {
      this.removeEntry(sessionId, entry);
    }
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.sharedGeometry?.dispose();
    this.sharedEdgesGeometry?.dispose();
    this.sharedGeometry = null;
    this.sharedEdgesGeometry = null;
    this.root = null;
    this.scene = null;
  }

  private createEntry(player: RenderPlayerBox): PlayerBoxEntry {
    const group = new THREE.Group();
    group.name = `PlayerBox_${player.sessionId}`;

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: player.color,
      roughness: 0.6,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(this.sharedGeometry!, bodyMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: player.isLocal ? '#f4efe6' : '#111514',
    });
    const edges = new THREE.LineSegments(this.sharedEdgesGeometry!, edgeMaterial);
    edges.scale.setScalar(1.005);
    group.add(edges);

    group.position.set(player.x, player.y, player.z);
    this.root!.add(group);

    return { group, bodyMaterial, edgeMaterial };
  }

  private syncEntry(entry: PlayerBoxEntry, player: RenderPlayerBox): void {
    entry.group.position.set(player.x, player.y, player.z);
    entry.bodyMaterial.color.set(player.color);
    entry.edgeMaterial.color.set(player.isLocal ? '#f4efe6' : '#111514');
  }

  private removeEntry(sessionId: string, entry: PlayerBoxEntry): void {
    this.root?.remove(entry.group);
    entry.bodyMaterial.dispose();
    entry.edgeMaterial.dispose();
    this.entries.delete(sessionId);
  }
}
