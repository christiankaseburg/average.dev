import * as THREE from 'three';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  PLAYER_BOX_CONFIG,
  normalizeYaw,
  type PlayerAction,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { ModelAnimationController } from '../animation/ModelAnimationController';
import type {
  RenderPlayerBox,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

interface PlayerCharacterEntry {
  kind: 'model' | 'box';
  group: THREE.Group;
  modelInstance: InstantiatedModelAsset | null;
  animationController: ModelAnimationController | null;
  ringMaterial: THREE.MeshBasicMaterial | null;
  bodyMaterial: THREE.MeshStandardMaterial | null;
  edgeMaterial: THREE.LineBasicMaterial | null;
  visorMaterial: THREE.MeshStandardMaterial | null;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentRotationY: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotationY: number;
  action: PlayerAction;
}

export interface PlayerCharacterLayerOptions {
  assetKey?: string;
  instantiateAsset?: (key: string) => InstantiatedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
}

const REMOTE_INTERPOLATION_SPEED = 15;
const LOCAL_ROTATION_SPEED = 24;
const CLIP_FADE_SECONDS = 0.14;

function dampAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeYaw(target - current);
  return current + diff * alpha;
}

function mapActionToClip(action: PlayerAction): string {
  switch (action) {
    case 'move':
      return 'Move';
    case 'attack':
      return 'Attack';
    case 'idle':
    default:
      return 'Idle';
  }
}

/**
 * Renders every active player as the rigged low-poly medieval character grounded at Y = 0
 * with smooth Idle/Move/Attack animation crossfades and a heraldic player color ring.
 * Falls back gracefully to the 1×1×1 colored box if the character asset is not loaded yet,
 * and upgrades fallback entries automatically once the asset finishes loading.
 */
export class PlayerCharacterLayer implements SceneLayer {
  readonly id = 'player-characters';
  readonly subscribedStates = ['players'] as const;

  private readonly assetKey: string;
  private readonly instantiateAsset: (key: string) => InstantiatedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private sharedRingGeometry: THREE.RingGeometry | null = null;
  private sharedBoxGeometry: THREE.BoxGeometry | null = null;
  private sharedEdgesGeometry: THREE.EdgesGeometry | null = null;
  private sharedVisorGeometry: THREE.BoxGeometry | null = null;
  private unsubscribeAssets: (() => void) | null = null;
  private assetRefreshNeeded = false;
  private readonly entries = new Map<string, PlayerCharacterEntry>();

  constructor(options: PlayerCharacterLayerOptions = {}) {
    this.assetKey = options.assetKey ?? DEFAULT_CHARACTER_ASSET_KEY;
    this.instantiateAsset =
      options.instantiateAsset ?? ((key) => assetManager.instantiateAsset(key));
    this.subscribeAssetChanges =
      options.subscribeAssetChanges ?? ((listener) => assetManager.subscribe(listener));
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'PlayerCharacterLayer';
    this.root = root;

    this.sharedRingGeometry = new THREE.RingGeometry(0.36, 0.48, 24);
    this.sharedBoxGeometry = new THREE.BoxGeometry(
      PLAYER_BOX_CONFIG.width,
      PLAYER_BOX_CONFIG.height,
      PLAYER_BOX_CONFIG.depth
    );
    this.sharedEdgesGeometry = new THREE.EdgesGeometry(this.sharedBoxGeometry);
    this.sharedVisorGeometry = new THREE.BoxGeometry(0.46, 0.16, 0.12);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      this.assetRefreshNeeded = true;
    });

    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.syncPlayers(0, state);
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    this.syncPlayers(dtSeconds, state);
  }

  getPlayerCount(): number {
    return this.entries.size;
  }

  getEntryKind(sessionId: string): 'model' | 'box' | null {
    return this.entries.get(sessionId)?.kind ?? null;
  }

  dispose(): void {
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;

    for (const [sessionId, entry] of this.entries) {
      this.removeEntry(sessionId, entry);
    }

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }

    this.sharedRingGeometry?.dispose();
    this.sharedBoxGeometry?.dispose();
    this.sharedEdgesGeometry?.dispose();
    this.sharedVisorGeometry?.dispose();
    this.sharedRingGeometry = null;
    this.sharedBoxGeometry = null;
    this.sharedEdgesGeometry = null;
    this.sharedVisorGeometry = null;
    this.root = null;
    this.scene = null;
  }

  private syncPlayers(dtSeconds: number, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    if (this.assetRefreshNeeded) {
      this.assetRefreshNeeded = false;
      this.upgradeFallbackEntries();
    }

    const activeIds = new Set<string>();
    for (const player of state.players) {
      activeIds.add(player.sessionId);
      const existing = this.entries.get(player.sessionId);
      if (existing) {
        this.syncEntry(existing, player, dtSeconds);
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

  private upgradeFallbackEntries(): void {
    const snapshots: Array<{ entry: PlayerCharacterEntry; sessionId: string }> = [];
    for (const [sessionId, entry] of this.entries) {
      if (entry.kind === 'box') {
        snapshots.push({ sessionId, entry });
      }
    }
    if (snapshots.length === 0) {
      return;
    }

    for (const { sessionId, entry } of snapshots) {
      const instance = this.instantiateAsset(this.assetKey);
      if (!instance) {
        return;
      }
      const prevState = {
        x: entry.currentX,
        y: entry.currentY,
        z: entry.currentZ,
        targetX: entry.targetX,
        targetY: entry.targetY,
        targetZ: entry.targetZ,
        rotationY: entry.currentRotationY,
        targetRotationY: entry.targetRotationY,
        color: entry.bodyMaterial ? `#${entry.bodyMaterial.color.getHexString()}` : '#2F855A',
        isLocal: entry.edgeMaterial?.color.getHexString() === 'f4efe6',
        action: entry.action,
      };
      this.removeEntry(sessionId, entry);
      const upgraded = this.createModelEntry(
        {
          sessionId,
          name: sessionId,
          color: prevState.color,
          x: prevState.x,
          y: prevState.y,
          z: prevState.z,
          rotationY: prevState.rotationY,
          action: prevState.action,
          isLocal: prevState.isLocal,
        },
        instance
      );
      upgraded.targetX = prevState.targetX;
      upgraded.targetY = prevState.targetY;
      upgraded.targetZ = prevState.targetZ;
      upgraded.targetRotationY = prevState.targetRotationY;
      this.entries.set(sessionId, upgraded);
    }
  }

  private createEntry(player: RenderPlayerBox): PlayerCharacterEntry {
    const instance = this.instantiateAsset(this.assetKey);
    if (instance) {
      return this.createModelEntry(player, instance);
    }
    return this.createBoxFallbackEntry(player);
  }

  private createModelEntry(
    player: RenderPlayerBox,
    instance: InstantiatedModelAsset
  ): PlayerCharacterEntry {
    const group = new THREE.Group();
    group.name = `PlayerCharacter_${player.sessionId}`;

    // Offset child model downward so feet sit flush on Y = 0 while player.y remains 0.5.
    instance.root.position.set(0, -PLAYER_BOX_CONFIG.yOffset, 0);
    group.add(instance.root);

    let ringMaterial: THREE.MeshBasicMaterial | null = null;
    if (this.sharedRingGeometry) {
      ringMaterial = new THREE.MeshBasicMaterial({
        color: player.isLocal ? '#f4efe6' : player.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: player.isLocal ? 0.85 : 0.72,
      });
      const ring = new THREE.Mesh(this.sharedRingGeometry, ringMaterial);
      ring.name = `PlayerRing_${player.sessionId}`;
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -PLAYER_BOX_CONFIG.yOffset + 0.02;
      group.add(ring);
    }

    const animationController = new ModelAnimationController(
      instance.root,
      instance.clips
    );
    const action: PlayerAction = player.action ?? 'idle';
    const desiredClip = mapActionToClip(action);
    const loop = action !== 'attack';
    if (!animationController.play(desiredClip, { loop, fadeSeconds: 0 })) {
      animationController.play('Idle', { loop: true, fadeSeconds: 0 });
    }

    const rotationY = player.rotationY ?? 0;
    group.position.set(player.x, player.y, player.z);
    group.rotation.y = rotationY;
    this.root?.add(group);

    return {
      kind: 'model',
      group,
      modelInstance: instance,
      animationController,
      ringMaterial,
      bodyMaterial: null,
      edgeMaterial: null,
      visorMaterial: null,
      currentX: player.x,
      currentY: player.y,
      currentZ: player.z,
      currentRotationY: rotationY,
      targetX: player.x,
      targetY: player.y,
      targetZ: player.z,
      targetRotationY: rotationY,
      action,
    };
  }

  private createBoxFallbackEntry(player: RenderPlayerBox): PlayerCharacterEntry {
    const group = new THREE.Group();
    group.name = `PlayerBox_${player.sessionId}`;

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: player.color,
      roughness: 0.6,
      metalness: 0.1,
    });
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: player.isLocal ? '#f4efe6' : '#111514',
    });
    const visorMaterial = new THREE.MeshStandardMaterial({
      color: player.isLocal ? '#f4efe6' : '#111514',
      roughness: 0.45,
      metalness: 0.15,
    });

    if (this.sharedBoxGeometry && this.sharedEdgesGeometry && this.sharedVisorGeometry) {
      const mesh = new THREE.Mesh(this.sharedBoxGeometry, bodyMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const edges = new THREE.LineSegments(this.sharedEdgesGeometry, edgeMaterial);
      edges.scale.setScalar(1.005);
      group.add(edges);

      const visor = new THREE.Mesh(this.sharedVisorGeometry, visorMaterial);
      visor.name = `PlayerVisor_${player.sessionId}`;
      visor.position.set(0, 0.2, PLAYER_BOX_CONFIG.depth / 2 + 0.01);
      visor.castShadow = true;
      group.add(visor);
    }

    const rotationY = player.rotationY ?? 0;
    group.position.set(player.x, player.y, player.z);
    group.rotation.y = rotationY;
    this.root?.add(group);

    return {
      kind: 'box',
      group,
      modelInstance: null,
      animationController: null,
      ringMaterial: null,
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
      action: player.action ?? 'idle',
    };
  }

  private syncEntry(
    entry: PlayerCharacterEntry,
    player: RenderPlayerBox,
    dtSeconds: number
  ): void {
    const accentColor = player.isLocal ? '#f4efe6' : '#111514';
    if (entry.bodyMaterial) {
      entry.bodyMaterial.color.set(player.color);
    }
    if (entry.edgeMaterial) {
      entry.edgeMaterial.color.set(accentColor);
    }
    if (entry.visorMaterial) {
      entry.visorMaterial.color.set(accentColor);
    }
    if (entry.ringMaterial) {
      entry.ringMaterial.color.set(player.isLocal ? '#f4efe6' : player.color);
      entry.ringMaterial.opacity = player.isLocal ? 0.85 : 0.72;
    }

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

    const nextAction: PlayerAction = player.action ?? 'idle';
    if (entry.animationController) {
      if (nextAction !== entry.action) {
        entry.action = nextAction;
        const clip = mapActionToClip(nextAction);
        entry.animationController.play(clip, {
          loop: nextAction !== 'attack',
          fadeSeconds: CLIP_FADE_SECONDS,
        });
      }
      if (dtSeconds > 0) {
        entry.animationController.update(dtSeconds);
      }
    } else {
      entry.action = nextAction;
    }
  }

  private removeEntry(sessionId: string, entry: PlayerCharacterEntry): void {
    this.root?.remove(entry.group);
    entry.animationController?.dispose();
    entry.modelInstance?.dispose();
    entry.ringMaterial?.dispose();
    entry.bodyMaterial?.dispose();
    entry.edgeMaterial?.dispose();
    entry.visorMaterial?.dispose();
    this.entries.delete(sessionId);
  }
}
