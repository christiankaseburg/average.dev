import * as THREE from 'three';
import { PLAYER_BOX_CONFIG, normalizeYaw } from '@average.dev/palisade-shared';
import type {
  RenderPlayerBox,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

interface PlayerBoxEntry {
  group: THREE.Group;
  bodyMaterial: THREE.MeshStandardMaterial;
  edgeMaterial: THREE.LineBasicMaterial;
  visorMaterial: THREE.MeshStandardMaterial;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentRotationY: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotationY: number;
}

const REMOTE_INTERPOLATION_SPEED = 15;
const LOCAL_ROTATION_SPEED = 24;

function dampAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeYaw(target - current);
  return current + diff * alpha;
}

/**
 * Renders every active player as a grounded colored low-poly box with crisp edge lines
 * and a forward-facing visor along +Z so entity orientation is immediately legible.
 * Diffs WorldRenderState.players by sessionId and smoothly interpolates remote players.
 */
export class PlayerBoxLayer implements SceneLayer {
  readonly id = 'player-boxes';
  readonly subscribedStates = ['players'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private sharedGeometry: THREE.BoxGeometry | null = null;
  private sharedEdgesGeometry: THREE.EdgesGeometry | null = null;
  private sharedVisorGeometry: THREE.BoxGeometry | null = null;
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
    this.sharedVisorGeometry = new THREE.BoxGeometry(0.46, 0.16, 0.12);

    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.syncPlayers(0, state);
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    this.syncPlayers(dtSeconds, state);
  }

  private syncPlayers(dtSeconds: number, state: WorldRenderState): void {
    if (
      !this.root ||
      !this.sharedGeometry ||
      !this.sharedEdgesGeometry ||
      !this.sharedVisorGeometry
    ) {
      return;
    }

    const activeIds = new Set<string>();
    const resources = {
      root: this.root,
      geometry: this.sharedGeometry,
      edgesGeometry: this.sharedEdgesGeometry,
      visorGeometry: this.sharedVisorGeometry,
    };
    for (const player of state.players) {
      activeIds.add(player.sessionId);
      const existing = this.entries.get(player.sessionId);
      if (existing) {
        this.syncEntry(existing, player, dtSeconds);
      } else {
        this.entries.set(player.sessionId, this.createEntry(player, resources));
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
    this.sharedVisorGeometry?.dispose();
    this.sharedGeometry = null;
    this.sharedEdgesGeometry = null;
    this.sharedVisorGeometry = null;
    this.root = null;
    this.scene = null;
  }

  private createEntry(
    player: RenderPlayerBox,
    resources: {
      root: THREE.Group;
      geometry: THREE.BoxGeometry;
      edgesGeometry: THREE.EdgesGeometry;
      visorGeometry: THREE.BoxGeometry;
    }
  ): PlayerBoxEntry {
    const group = new THREE.Group();
    group.name = `PlayerBox_${player.sessionId}`;

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: player.color,
      roughness: 0.6,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(resources.geometry, bodyMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: player.isLocal ? '#f4efe6' : '#111514',
    });
    const edges = new THREE.LineSegments(resources.edgesGeometry, edgeMaterial);
    edges.scale.setScalar(1.005);
    group.add(edges);

    const visorMaterial = new THREE.MeshStandardMaterial({
      color: player.isLocal ? '#f4efe6' : '#111514',
      roughness: 0.45,
      metalness: 0.15,
    });
    const visor = new THREE.Mesh(resources.visorGeometry, visorMaterial);
    visor.name = `PlayerVisor_${player.sessionId}`;
    visor.position.set(0, 0.2, PLAYER_BOX_CONFIG.depth / 2 + 0.01);
    visor.castShadow = true;
    group.add(visor);

    const rotationY = player.rotationY ?? 0;
    group.position.set(player.x, player.y, player.z);
    group.rotation.y = rotationY;
    resources.root.add(group);

    return {
      group,
      bodyMaterial,
      edgeMaterial,
      visorMaterial,
      currentX: player.x,
      currentY: player.y,
      currentZ: player.z,
      currentRotationY: rotationY,
      targetX: player.x,
      targetY: player.y,
      targetZ: player.z,
      targetRotationY: rotationY,
    };
  }

  private syncEntry(entry: PlayerBoxEntry, player: RenderPlayerBox, dtSeconds: number): void {
    entry.bodyMaterial.color.set(player.color);
    const accentColor = player.isLocal ? '#f4efe6' : '#111514';
    entry.edgeMaterial.color.set(accentColor);
    entry.visorMaterial.color.set(accentColor);

    entry.targetX = player.x;
    entry.targetY = player.y;
    entry.targetZ = player.z;
    entry.targetRotationY = player.rotationY ?? entry.targetRotationY;

    if (player.isLocal) {
      entry.currentX = entry.targetX;
      entry.currentY = entry.targetY;
      entry.currentZ = entry.targetZ;
      const rotAlpha =
        dtSeconds > 0 ? 1 - Math.exp(-LOCAL_ROTATION_SPEED * dtSeconds) : 1;
      entry.currentRotationY = dampAngle(
        entry.currentRotationY,
        entry.targetRotationY,
        rotAlpha
      );
    } else if (dtSeconds > 0) {
      const alpha = 1 - Math.exp(-REMOTE_INTERPOLATION_SPEED * dtSeconds);
      entry.currentX += (entry.targetX - entry.currentX) * alpha;
      entry.currentY += (entry.targetY - entry.currentY) * alpha;
      entry.currentZ += (entry.targetZ - entry.currentZ) * alpha;
      entry.currentRotationY = dampAngle(
        entry.currentRotationY,
        entry.targetRotationY,
        alpha
      );
    }

    entry.group.position.set(entry.currentX, entry.currentY, entry.currentZ);
    entry.group.rotation.y = entry.currentRotationY;
  }

  private removeEntry(sessionId: string, entry: PlayerBoxEntry): void {
    this.root?.remove(entry.group);
    entry.bodyMaterial.dispose();
    entry.edgeMaterial.dispose();
    entry.visorMaterial.dispose();
    this.entries.delete(sessionId);
  }
}
