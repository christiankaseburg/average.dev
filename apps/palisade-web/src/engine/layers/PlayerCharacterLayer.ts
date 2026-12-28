import * as THREE from 'three';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  PLAYER_BOX_CONFIG,
  getAssetDefinition,
  normalizeYaw,
  resolveSlotMaterialColors,
  type ModelInstanceOverrides,
  type PlayerAction,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import {
  applyModelOverrides,
  serializeModelOverrides,
} from '../../assets/modelOverrides';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { getSavedCharacterOverrides } from '../../preferences/characterPreferencesStore';
import { ModelAnimationController } from '../animation/ModelAnimationController';
import type {
  RenderPlayerCharacter,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

interface PlayerCharacterEntry {
  overridesSignature: string;
  group: THREE.Group;
  modelInstance: InstantiatedModelAsset;
  animationController: ModelAnimationController;
  ringMaterial: THREE.MeshBasicMaterial | null;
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
  instantiateAsset?: (
    key: string,
    overrides?: ModelInstanceOverrides
  ) => InstantiatedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
  getLocalCharacterOverrides?: () => ModelInstanceOverrides;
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
 * Renders every active player using the base character model (`character_base`)
 * with saved local character preferences and any per-player semantic overrides
 * (`skinTone`, `subligaculumColor`) resolved into `ModelInstanceOverrides`
 * at instantiation time.
 */
export class PlayerCharacterLayer implements SceneLayer {
  readonly id = 'player-characters';
  readonly subscribedStates = ['players'] as const;

  private readonly assetKey: string;
  private readonly instantiateAsset: (
    key: string,
    overrides?: ModelInstanceOverrides
  ) => InstantiatedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;
  private readonly getLocalCharacterOverrides: () => ModelInstanceOverrides;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private sharedRingGeometry: THREE.RingGeometry | null = null;
  private unsubscribeAssets: (() => void) | null = null;
  private readonly entries = new Map<string, PlayerCharacterEntry>();

  constructor(options: PlayerCharacterLayerOptions = {}) {
    this.assetKey = options.assetKey ?? DEFAULT_CHARACTER_ASSET_KEY;
    this.instantiateAsset =
      options.instantiateAsset ??
      ((key, overrides) => assetManager.instantiateAsset(key, overrides));
    this.subscribeAssetChanges =
      options.subscribeAssetChanges ?? ((listener) => assetManager.subscribe(listener));
    this.getLocalCharacterOverrides =
      options.getLocalCharacterOverrides ?? getSavedCharacterOverrides;
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'PlayerCharacterLayer';
    this.root = root;

    this.sharedRingGeometry = new THREE.RingGeometry(0.36, 0.48, 24);
    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      // Asset cache updated; pending players will be instantiated on next sync/tick.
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
    this.sharedRingGeometry = null;
    this.root = null;
    this.scene = null;
  }

  private resolveOverrides(player: RenderPlayerCharacter): ModelInstanceOverrides {
    const baseColors = player.isLocal
      ? this.getLocalCharacterOverrides().materialColors
      : undefined;
    const materialColors = resolveSlotMaterialColors(
      getAssetDefinition(this.assetKey),
      {
        skin: player.skinTone,
        subligaculum: player.subligaculumColor,
      },
      baseColors
    );
    return { materialColors };
  }

  private syncPlayers(dtSeconds: number, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    const activeIds = new Set<string>();
    for (const player of state.players) {
      activeIds.add(player.sessionId);
      const overrides = this.resolveOverrides(player);
      const existing = this.entries.get(player.sessionId);

      if (existing) {
        this.syncEntry(existing, player, overrides, dtSeconds);
        continue;
      }

      const instance = this.instantiateAsset(this.assetKey, overrides);
      if (instance) {
        this.entries.set(
          player.sessionId,
          this.createModelEntry(player, overrides, instance)
        );
      }
    }

    for (const [sessionId, entry] of this.entries) {
      if (!activeIds.has(sessionId)) {
        this.removeEntry(sessionId, entry);
      }
    }
  }

  private createModelEntry(
    player: RenderPlayerCharacter,
    overrides: ModelInstanceOverrides,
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
      overridesSignature: serializeModelOverrides(overrides),
      group,
      modelInstance: instance,
      animationController,
      ringMaterial,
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

  private syncEntry(
    entry: PlayerCharacterEntry,
    player: RenderPlayerCharacter,
    overrides: ModelInstanceOverrides,
    dtSeconds: number
  ): void {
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

    const nextOverridesSig = serializeModelOverrides(overrides);
    if (nextOverridesSig !== entry.overridesSignature) {
      applyModelOverrides(entry.modelInstance.root, overrides);
      entry.overridesSignature = nextOverridesSig;
    }

    const nextAction: PlayerAction = player.action ?? 'idle';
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
  }

  private removeEntry(sessionId: string, entry: PlayerCharacterEntry): void {
    this.root?.remove(entry.group);
    entry.animationController.dispose();
    entry.modelInstance.dispose();
    entry.ringMaterial?.dispose();
    this.entries.delete(sessionId);
  }
}
