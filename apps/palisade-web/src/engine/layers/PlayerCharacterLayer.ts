import * as THREE from 'three';
import {
  BUILD_GEAR_SLOT_IDS,
  DEFAULT_CHARACTER_ASSET_KEY,
  PLAYER_BOX_CONFIG,
  PLAYER_MOVEMENT_CONFIG,
  getAssetDefinition,
  getCombatAttackStep,
  getCombatWeaponProfile,
  resolveSlotMaterialColors,
  resolveWeaponDefinition,
  type BuildGearLoadout,
  type BuildGearSlotId,
  type CombatAttackStep,
  type ModelInstanceOverrides,
  type PlayerAction,
  type Vec3,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import {
  applyModelOverrides,
  serializeModelOverrides,
} from '../../assets/modelOverrides';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { ModelAnimationController } from '../animation/ModelAnimationController';
import { CharacterEquipmentController } from '../character/CharacterEquipmentController';
import { dampAngle, findRigNode } from '../utils/threeUtils';
import type { EngineEvent } from '../core/EngineActions';
import type { RenderPoseRegistry } from '../core/RenderPoseRegistry';
import type {
  RenderPlayerCharacter,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

interface PlayerCharacterEntry {
  overridesSignature: string;
  cachedSkinTone: string | undefined;
  cachedSubligaculumColor: string | undefined;
  cachedHairColor: string | undefined;
  cachedEquipmentSig: string;
  cachedDesiredEquipment: Partial<Record<'hair' | 'facialHair' | BuildGearSlotId, string | null>>;
  cachedLocalPrefsRef: unknown;
  cachedRingColor: string;
  cachedRingIsLocal: boolean;
  ownedEmissiveMaterials: THREE.MeshStandardMaterial[];
  group: THREE.Group;
  modelInstance: InstantiatedModelAsset;
  equipmentController: CharacterEquipmentController;
  animationController: ModelAnimationController;
  ringMesh: THREE.Mesh | null;
  ringMaterial: THREE.MeshBasicMaterial | null;
  contactShadowMesh: THREE.Mesh | null;
  contactShadowMaterial: THREE.MeshBasicMaterial | null;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentRotationY: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotationY: number;
  action: PlayerAction;
  weaponStyle: WeaponStyle;
  weaponId: WeaponId;
  equippedWeaponSynced: boolean;
  cachedHairAssetKey: string | null;
  cachedFacialHairAssetKey: string | null;
  equippedCosmeticsSynced: boolean;
  activeAttackStyle: WeaponStyle | null;
  activeComboStep: 1 | 2 | null;
  bufferedCombo: boolean;
  activeSkillRemainingSeconds: number;
  activeSkillTotalSeconds: number;
  wasCastingGlow: boolean;
  footstepCooldown: number;
  wasAirborne: boolean;
  hitFlashSeconds: number;
  wasHitFlashing: boolean;
  downedBlend: number;
}

export interface LocalCharacterCosmetics {
  readonly hairAssetKey: string | null;
  readonly facialHairAssetKey: string | null;
}

export interface PlayerCharacterLayerOptions {
  assetKey?: string;
  instantiateAsset?: (
    key: string,
    overrides?: ModelInstanceOverrides
  ) => InstantiatedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
  getLocalCharacterOverrides?: () => ModelInstanceOverrides;
  getLocalCharacterCosmetics?: () => LocalCharacterCosmetics;
  getLocalOverridesVersion?: () => unknown;
}

const REMOTE_INTERPOLATION_SPEED = 15;
const LOCAL_ROTATION_SPEED = 36;
const CLIP_FADE_SECONDS = 0.12;
const IDLE_RETURN_FADE_SECONDS = 0.22;
const MOVE_RETURN_FADE_SECONDS = 0.2;
const LAYER_TRANSITION_SECONDS = 0.08;
const FOOTSTEP_INTERVAL_SECONDS = 0.34;

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext?.('2d') ?? null;
  if (!ctx) {
    return null;
  }
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(18, 22, 30, 0.52)');
  grad.addColorStop(0.55, 'rgba(18, 22, 30, 0.24)');
  grad.addColorStop(1, 'rgba(18, 22, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function collectOwnedEmissiveMaterials(
  root: THREE.Object3D
): THREE.MeshStandardMaterial[] {
  const out: THREE.MeshStandardMaterial[] = [];
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) {
      return;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (
        seen.has(mat) ||
        mat.userData?.palisadeOwnedOverrideMaterial !== true ||
        !(mat instanceof THREE.MeshStandardMaterial)
      ) {
        continue;
      }
      seen.add(mat);
      out.push(mat);
    }
  });
  return out;
}

function mapActionToClips(action: PlayerAction): readonly string[] {
  switch (action) {
    case 'move':
      return ['Run', 'Walk', 'Move'];
    case 'attack':
      return ['Attack_Punch_1', 'Attack'];
    case 'idle':
    default:
      return ['Idle'];
  }
}

function computeWalkTimeScale(vx: number, vz: number): number {
  const speedRatio = Math.hypot(vx, vz) / PLAYER_MOVEMENT_CONFIG.moveSpeed;
  return Math.max(0.7, Math.min(1.3, speedRatio * 1.65));
}

function playActionClip(
  controller: ModelAnimationController,
  action: PlayerAction,
  fadeSeconds: number
): boolean {
  const candidates = mapActionToClips(action);
  const loop = action !== 'attack';
  for (const clipName of candidates) {
    if (controller.hasClip(clipName)) {
      return controller.play(clipName, {
        loop,
        fadeSeconds,
        timeScale: 1,
      });
    }
  }
  return controller.play('Idle', { loop: true, fadeSeconds, timeScale: 1 });
}

function playCombatStepClip(
  controller: ModelAnimationController,
  step: CombatAttackStep,
  fadeSeconds: number,
  options: { isMoving: boolean; walkTimeScale: number }
): boolean {
  const clipName = controller.hasClip(step.clipName)
    ? step.clipName
    : controller.hasClip('Attack_Punch_1')
      ? 'Attack_Punch_1'
      : 'Attack';
  if (!controller.hasClip(clipName)) {
    return false;
  }

  if (options.isMoving && step.bodyLayerWhenMoving === 'upper') {
    const lowerClip = controller.hasClip('Walk') ? 'Walk' : 'Idle';
    return controller.playLayered(lowerClip, clipName, {
      fadeSeconds,
      lowerTimeScale: lowerClip === 'Walk' ? options.walkTimeScale : 1,
      upperTimeScale: step.timeScale,
      forceRestartUpper: true,
    });
  }

  return controller.play(clipName, {
    loop: false,
    fadeSeconds,
    forceRestart: true,
    timeScale: step.timeScale,
  });
}

/**
 * Renders every active player using the base character model (`character_base`)
 * with saved local character preferences, live modular weapon equipping, smooth
 * locomotion blending, and bone-masked upper/lower combat animation layering.
 */
export class PlayerCharacterLayer implements SceneLayer {
  readonly id = 'player-characters';
  readonly subscribedStates = ['players'] as const;
  readonly subscribedEvents = [
    'evt:player:attack',
    'evt:player:skill_cast',
    'evt:player:skill_launch',
    'evt:combat:hit',
  ] as const;

  private readonly assetKey: string;
  private readonly instantiateAsset: (
    key: string,
    overrides?: ModelInstanceOverrides
  ) => InstantiatedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;
  private readonly getLocalCharacterOverrides: () => ModelInstanceOverrides;
  private readonly getLocalCharacterCosmetics: (() => LocalCharacterCosmetics) | null;
  private readonly getLocalOverridesVersion: () => unknown;
  private readonly hasCustomLocalOverrides: boolean;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private poses: RenderPoseRegistry | undefined;
  private emitEvent: ((event: EngineEvent) => void) | undefined;
  private sharedRingGeometry: THREE.RingGeometry | null = null;
  private sharedContactShadowGeo: THREE.CircleGeometry | null = null;
  private sharedContactShadowTex: THREE.CanvasTexture | null = null;
  private unsubscribeAssets: (() => void) | null = null;
  private readonly entries = new Map<string, PlayerCharacterEntry>();
  private readonly activeIds = new Set<string>();

  constructor(options: PlayerCharacterLayerOptions = {}) {
    this.assetKey = options.assetKey ?? DEFAULT_CHARACTER_ASSET_KEY;
    this.instantiateAsset =
      options.instantiateAsset ??
      ((key, overrides) => assetManager.instantiateAsset(key, overrides));
    this.subscribeAssetChanges =
      options.subscribeAssetChanges ?? ((listener) => assetManager.subscribe(listener));
    this.hasCustomLocalOverrides =
      Boolean(options.getLocalCharacterOverrides) && !options.getLocalOverridesVersion;
    this.getLocalCharacterOverrides =
      options.getLocalCharacterOverrides ?? (() => ({}));
    this.getLocalCharacterCosmetics = options.getLocalCharacterCosmetics ?? null;
    this.getLocalOverridesVersion =
      options.getLocalOverridesVersion ?? (() => null);
  }

  init({ scene, poses, emitEvent }: SceneContext): void {
    this.scene = scene;
    this.poses = poses;
    this.emitEvent = emitEvent;
    this.poses?.registerPlayerPoseProvider(this);
    const root = new THREE.Group();
    root.name = 'PlayerCharacterLayer';
    this.root = root;

    this.sharedRingGeometry = new THREE.RingGeometry(0.36, 0.48, 24);
    this.sharedContactShadowGeo = new THREE.CircleGeometry(0.46, 20);
    this.sharedContactShadowTex = createContactShadowTexture();
    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      // Retry weapons, cosmetics, and gear once their assets finish preloading.
      for (const entry of this.entries.values()) {
        if (!entry.equippedWeaponSynced) {
          this.syncWeaponEquipment(entry, entry.weaponId);
        }
        if (!entry.equippedCosmeticsSynced) {
          const overrides = this.resolveOverrides({
            sessionId: '',
            name: '',
            color: entry.cachedRingColor,
            skinTone: entry.cachedSkinTone,
            subligaculumColor: entry.cachedSubligaculumColor,
            hairColor: entry.cachedHairColor,
            x: 0,
            y: 0,
            z: 0,
            isLocal: entry.cachedRingIsLocal,
          });
          this.syncDesiredEquipment(entry, entry.cachedDesiredEquipment, overrides);
        }
      }
    });

    scene.add(root);
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.syncPlayers(0, state);
  }

  onEvent(event: EngineEvent): void {
    if (event.type === 'evt:combat:hit') {
      const targetEntry = this.entries.get(event.payload.targetId);
      if (targetEntry) {
        targetEntry.hitFlashSeconds = 0.14;
        targetEntry.wasHitFlashing = true;
        this.applyHitFlash(targetEntry, 1);
      }
      return;
    }
    if (event.type === 'evt:player:skill_cast') {
      const entry = this.entries.get(event.payload.sessionId);
      if (!entry) {
        return;
      }
      entry.activeAttackStyle = null;
      entry.activeComboStep = null;
      entry.bufferedCombo = false;
      entry.equipmentController.updateBowDraw(0, false);
      entry.targetRotationY = event.payload.aimYaw;
      entry.currentRotationY = event.payload.aimYaw;
      const castDuration = Math.max(0.2, event.payload.castDurationSeconds);
      entry.activeSkillRemainingSeconds = castDuration;
      entry.activeSkillTotalSeconds = castDuration;
      entry.wasCastingGlow = true;
      if (entry.animationController.hasClip(event.payload.clipName)) {
        entry.animationController.play(event.payload.clipName, {
          loop: false,
          fadeSeconds: 0.14,
          forceRestart: true,
          timeScale: 1,
        });
      }
      return;
    }
    if (event.type === 'evt:player:skill_launch') {
      const entry = this.entries.get(event.payload.sessionId);
      if (entry) {
        entry.targetRotationY = event.payload.aimYaw;
        entry.currentRotationY = event.payload.aimYaw;
      }
      return;
    }
    if (event.type !== 'evt:player:attack') {
      return;
    }
    const entry = this.entries.get(event.sessionId);
    if (!entry) {
      return;
    }
    const weaponDef = resolveWeaponDefinition(
      event.weaponId ?? entry.weaponId,
      event.weaponStyle ?? entry.weaponStyle
    );
    const style = event.weaponStyle ?? weaponDef.style;
    const nextWeaponId =
      event.weaponId ??
      (style !== entry.weaponStyle ? resolveWeaponDefinition(undefined, style).id : entry.weaponId);
    if (nextWeaponId !== entry.weaponId || style !== entry.weaponStyle) {
      entry.weaponId = nextWeaponId;
      entry.weaponStyle = style;
      this.syncWeaponEquipment(entry, nextWeaponId);
    }
    this.triggerAttack(entry, style, event.comboStep, event.buffered);
  }

  getSocketWorldPosition(sessionId: string, socketName: string): Vec3 | null {
    const entry = this.entries.get(sessionId);
    if (!entry) {
      return null;
    }
    entry.group.updateMatrixWorld(true);
    const socket = findRigNode(entry.modelInstance.root, socketName);
    if (!socket) {
      return null;
    }
    const worldPos = new THREE.Vector3();
    socket.getWorldPosition(worldPos);
    return { x: worldPos.x, y: worldPos.y, z: worldPos.z };
  }

  getVisualPosition(sessionId: string): Vec3 | null {
    const entry = this.entries.get(sessionId);
    if (!entry) {
      return null;
    }
    return { x: entry.currentX, y: entry.currentY, z: entry.currentZ };
  }

  private applyHitFlash(entry: PlayerCharacterEntry, intensity: number): void {
    const mats = entry.ownedEmissiveMaterials;
    for (let i = 0; i < mats.length; i += 1) {
      mats[i].emissive.setRGB(0.85 * intensity, 0.12 * intensity, 0.12 * intensity);
    }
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
    this.sharedContactShadowGeo?.dispose();
    this.sharedContactShadowGeo = null;
    this.sharedContactShadowTex?.dispose();
    this.sharedContactShadowTex = null;
    this.emitEvent = undefined;
    this.poses?.registerPlayerPoseProvider(null);
    this.poses = undefined;
    this.root = null;
    this.scene = null;
  }

  private triggerAttack(
    entry: PlayerCharacterEntry,
    weaponStyle: WeaponStyle,
    explicitComboStep?: 1 | 2,
    buffered?: boolean
  ): void {
    const profile = getCombatWeaponProfile(weaponStyle);
    const isMoving = entry.action === 'move';
    const walkTimeScale = entry.animationController.isLayered() ? 1 : 0.9;
    const step1 = getCombatAttackStep(weaponStyle, 1);

    if (
      buffered &&
      profile.steps.length > 1 &&
      entry.activeComboStep === 1 &&
      entry.activeAttackStyle === weaponStyle
    ) {
      entry.bufferedCombo = true;
      return;
    }

    if (explicitComboStep === 2 && profile.steps.length > 1) {
      if (
        !buffered &&
        entry.activeComboStep === 1 &&
        entry.activeAttackStyle === weaponStyle &&
        entry.animationController.getActiveProgress() < (step1.comboCancelProgress ?? 0.55)
      ) {
        entry.bufferedCombo = true;
        return;
      }
      const step2 = getCombatAttackStep(weaponStyle, 2);
      if (
        playCombatStepClip(entry.animationController, step2, step2.crossFadeSeconds, {
          isMoving,
          walkTimeScale,
        })
      ) {
        entry.activeAttackStyle = weaponStyle;
        entry.activeComboStep = 2;
        entry.bufferedCombo = false;
      }
      return;
    }

    if (explicitComboStep === 1) {
      const fadeSeconds =
        entry.activeComboStep !== null ? step1.crossFadeSeconds : step1.fadeInSeconds;
      if (
        playCombatStepClip(entry.animationController, step1, fadeSeconds, {
          isMoving,
          walkTimeScale,
        })
      ) {
        entry.activeAttackStyle = weaponStyle;
        entry.activeComboStep = 1;
        entry.bufferedCombo = false;
      }
      return;
    }

    if (
      entry.activeComboStep === null ||
      entry.activeAttackStyle !== weaponStyle ||
      entry.activeComboStep === 2
    ) {
      const fadeSeconds =
        entry.activeComboStep === 2 ? step1.crossFadeSeconds : step1.fadeInSeconds;
      if (
        playCombatStepClip(entry.animationController, step1, fadeSeconds, {
          isMoving,
          walkTimeScale,
        })
      ) {
        entry.activeAttackStyle = weaponStyle;
        entry.activeComboStep = 1;
        entry.bufferedCombo = false;
      }
      return;
    }

    if (
      profile.steps.length > 1 &&
      entry.activeComboStep === 1 &&
      entry.animationController.getActiveProgress() >= step1.comboBufferMinProgress
    ) {
      entry.bufferedCombo = true;
    }
  }

  private syncWeaponEquipment(entry: PlayerCharacterEntry, weaponId: WeaponId): void {
    const weaponDef = resolveWeaponDefinition(weaponId, entry.weaponStyle);
    let allSynced = true;

    const mainKey = weaponDef.mainHandAssetKey;
    if (entry.equipmentController.getEquippedAssetKey('mainHand') !== mainKey) {
      if (!mainKey) {
        entry.equipmentController.setSlot('mainHand', null);
      } else {
        const instance = this.instantiateAsset(mainKey);
        if (instance) {
          entry.equipmentController.setSlot('mainHand', instance);
        } else {
          allSynced = false;
        }
      }
    }

    const offKey = weaponDef.offHandAssetKey;
    if (entry.equipmentController.getEquippedAssetKey('offHand') !== offKey) {
      if (!offKey) {
        entry.equipmentController.setSlot('offHand', null);
      } else {
        const instance = this.instantiateAsset(offKey);
        if (instance) {
          entry.equipmentController.setSlot('offHand', instance);
        } else {
          allSynced = false;
        }
      }
    }

    entry.equippedWeaponSynced = allSynced;
  }

  private resolveDesiredEquipment(
    player: RenderPlayerCharacter
  ): Partial<Record<'hair' | 'facialHair' | BuildGearSlotId, string | null>> {
    const useLocalCosmeticsFallback =
      player.isLocal &&
      player.hairAssetKey === undefined &&
      player.facialHairAssetKey === undefined &&
      this.getLocalCharacterCosmetics !== null;
    const localCosmetics = useLocalCosmeticsFallback
      ? this.getLocalCharacterCosmetics?.()
      : null;

    const desired: Partial<Record<'hair' | 'facialHair' | BuildGearSlotId, string | null>> = {
      hair:
        player.hairAssetKey !== undefined
          ? player.hairAssetKey
          : (localCosmetics?.hairAssetKey ?? null),
      facialHair:
        player.facialHairAssetKey !== undefined
          ? player.facialHairAssetKey
          : (localCosmetics?.facialHairAssetKey ?? null),
    };
    const gear: BuildGearLoadout | undefined = player.gear;
    for (const slot of BUILD_GEAR_SLOT_IDS) {
      desired[slot] = gear ? gear[slot] : null;
    }
    return desired;
  }

  private serializeEquipment(
    desired: Partial<Record<'hair' | 'facialHair' | BuildGearSlotId, string | null>>
  ): string {
    return `${desired.hair ?? ''}|${desired.facialHair ?? ''}|${BUILD_GEAR_SLOT_IDS.map((s) => desired[s] ?? '').join('|')}`;
  }

  private syncDesiredEquipment(
    entry: PlayerCharacterEntry,
    desired: Partial<Record<'hair' | 'facialHair' | BuildGearSlotId, string | null>>,
    overrides: ModelInstanceOverrides
  ): void {
    let allSynced = true;
    const slots: Array<'hair' | 'facialHair' | BuildGearSlotId> = [
      'hair',
      'facialHair',
      ...BUILD_GEAR_SLOT_IDS,
    ];

    for (const slot of slots) {
      const targetKey = desired[slot] ?? null;
      const currentKey = entry.equipmentController.getEquippedAssetKey(slot);
      if (currentKey === targetKey) {
        continue;
      }
      if (!targetKey) {
        entry.equipmentController.setSlot(slot, null);
        continue;
      }
      const instance = this.instantiateAsset(targetKey, overrides);
      if (instance) {
        entry.equipmentController.setSlot(slot, instance, overrides);
      } else {
        allSynced = false;
      }
    }

    entry.cachedDesiredEquipment = desired;
    entry.cachedHairAssetKey = desired.hair ?? null;
    entry.cachedFacialHairAssetKey = desired.facialHair ?? null;
    entry.equippedCosmeticsSynced = allSynced;
  }

  private resolveOverrides(player: RenderPlayerCharacter): ModelInstanceOverrides {
    const useLocalFallback =
      player.isLocal && !player.skinTone && !player.subligaculumColor && !player.hairColor;
    const baseColors = useLocalFallback
      ? this.getLocalCharacterOverrides().materialColors
      : undefined;
    const materialColors = resolveSlotMaterialColors(
      getAssetDefinition(this.assetKey),
      {
        skin: player.skinTone,
        subligaculum: player.subligaculumColor,
        hair: player.hairColor,
      },
      baseColors
    );
    return { materialColors };
  }

  private syncPlayers(dtSeconds: number, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    const activeIds = this.activeIds;
    activeIds.clear();
    const localPrefsVersion = this.getLocalOverridesVersion();
    for (const player of state.players) {
      activeIds.add(player.sessionId);
      const existing = this.entries.get(player.sessionId);

      if (existing) {
        this.syncEntry(existing, player, localPrefsVersion, dtSeconds);
        continue;
      }

      const overrides = this.resolveOverrides(player);
      const instance = this.instantiateAsset(this.assetKey, overrides);
      if (instance) {
        this.entries.set(
          player.sessionId,
          this.createModelEntry(player, overrides, localPrefsVersion, instance)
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
    localPrefsVersion: unknown,
    instance: InstantiatedModelAsset
  ): PlayerCharacterEntry {
    const group = new THREE.Group();
    group.name = `PlayerCharacter_${player.sessionId}`;

    // Offset child model downward so feet sit flush on Y = 0 while player.y remains 0.5.
    instance.root.position.set(0, -PLAYER_BOX_CONFIG.yOffset, 0);
    group.add(instance.root);

    let ringMesh: THREE.Mesh | null = null;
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
      ring.position.y = -player.y + 0.02;
      group.add(ring);
      ringMesh = ring;
    }

    let contactShadowMesh: THREE.Mesh | null = null;
    let contactShadowMaterial: THREE.MeshBasicMaterial | null = null;
    if (this.sharedContactShadowGeo) {
      contactShadowMaterial = new THREE.MeshBasicMaterial({
        ...(this.sharedContactShadowTex
          ? { map: this.sharedContactShadowTex, color: '#ffffff' }
          : { color: '#141821', opacity: 0.28 }),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const shadowDisc = new THREE.Mesh(
        this.sharedContactShadowGeo,
        contactShadowMaterial
      );
      shadowDisc.name = `PlayerContactShadow_${player.sessionId}`;
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = -player.y + 0.015;
      shadowDisc.renderOrder = 2;
      group.add(shadowDisc);
      contactShadowMesh = shadowDisc;
    }

    const equipmentController = new CharacterEquipmentController(
      instance.root,
      this.assetKey
    );
    const animationController = new ModelAnimationController(
      instance.root,
      instance.clips
    );
    const action: PlayerAction = player.action ?? 'idle';
    const weaponDef = resolveWeaponDefinition(player.weaponId, player.weaponStyle);
    const weaponStyle: WeaponStyle = weaponDef.style;
    const weaponId: WeaponId = weaponDef.id;
    playActionClip(animationController, action, 0);

    const rotationY = player.rotationY ?? 0;
    group.position.set(player.x, player.y, player.z);
    group.rotation.y = rotationY;
    this.root?.add(group);

    const initialDesiredEquipment = this.resolveDesiredEquipment(player);
    const entry: PlayerCharacterEntry = {
      overridesSignature: serializeModelOverrides(overrides),
      cachedSkinTone: player.skinTone,
      cachedSubligaculumColor: player.subligaculumColor,
      cachedHairColor: player.hairColor,
      cachedEquipmentSig: this.serializeEquipment(initialDesiredEquipment),
      cachedDesiredEquipment: initialDesiredEquipment,
      cachedLocalPrefsRef: player.isLocal ? localPrefsVersion : null,
      cachedRingColor: player.isLocal ? '#f4efe6' : player.color,
      cachedRingIsLocal: Boolean(player.isLocal),
      ownedEmissiveMaterials: collectOwnedEmissiveMaterials(instance.root),
      group,
      modelInstance: instance,
      equipmentController,
      animationController,
      ringMesh,
      ringMaterial,
      contactShadowMesh,
      contactShadowMaterial,
      currentX: player.x,
      currentY: player.y,
      currentZ: player.z,
      currentRotationY: rotationY,
      targetX: player.x,
      targetY: player.y,
      targetZ: player.z,
      targetRotationY: rotationY,
      action,
      weaponStyle,
      weaponId,
      equippedWeaponSynced: false,
      cachedHairAssetKey: null,
      cachedFacialHairAssetKey: null,
      equippedCosmeticsSynced: false,
      activeAttackStyle: null,
      activeComboStep: null,
      bufferedCombo: false,
      activeSkillRemainingSeconds: 0,
      activeSkillTotalSeconds: 0,
      wasCastingGlow: false,
      footstepCooldown: 0.12,
      wasAirborne: false,
      hitFlashSeconds: 0,
      wasHitFlashing: false,
      downedBlend: action === 'downed' ? 1 : 0,
    };
    this.syncWeaponEquipment(entry, weaponId);
    this.syncDesiredEquipment(entry, initialDesiredEquipment, overrides);
    return entry;
  }

  private syncEntry(
    entry: PlayerCharacterEntry,
    player: RenderPlayerCharacter,
    localPrefsVersion: unknown,
    dtSeconds: number
  ): void {
    const nextIsLocal = Boolean(player.isLocal);
    const nextRingColor = nextIsLocal ? '#f4efe6' : player.color;
    if (
      entry.ringMaterial &&
      (entry.cachedRingIsLocal !== nextIsLocal || entry.cachedRingColor !== nextRingColor)
    ) {
      entry.ringMaterial.color.set(nextRingColor);
      entry.ringMaterial.opacity = nextIsLocal ? 0.85 : 0.72;
      entry.cachedRingIsLocal = nextIsLocal;
      entry.cachedRingColor = nextRingColor;
    }

    entry.group.visible = !player.spectating;
    if (player.spectating) {
      return;
    }

    entry.targetX = player.x;
    entry.targetY = player.y;
    entry.targetZ = player.z;
    entry.targetRotationY = player.rotationY ?? entry.targetRotationY;

    if (player.isLocal) {
      entry.currentX = entry.targetX;
      entry.currentY = entry.targetY;
      entry.currentZ = entry.targetZ;
      entry.currentRotationY =
        dtSeconds > 0
          ? dampAngle(
              entry.currentRotationY,
              entry.targetRotationY,
              LOCAL_ROTATION_SPEED,
              dtSeconds
            )
          : entry.targetRotationY;
    } else if (dtSeconds > 0) {
      const alpha = 1 - Math.exp(-REMOTE_INTERPOLATION_SPEED * dtSeconds);
      entry.currentX += (entry.targetX - entry.currentX) * alpha;
      entry.currentY += (entry.targetY - entry.currentY) * alpha;
      entry.currentZ += (entry.targetZ - entry.currentZ) * alpha;
      entry.currentRotationY = dampAngle(
        entry.currentRotationY,
        entry.targetRotationY,
        REMOTE_INTERPOLATION_SPEED,
        dtSeconds
      );
    }

    entry.group.position.set(entry.currentX, entry.currentY, entry.currentZ);
    entry.group.rotation.y = entry.currentRotationY;
    if (entry.ringMesh) {
      // Keep the ground locator ring anchored on the terrain while the hero jumps.
      entry.ringMesh.position.y = -entry.currentY + 0.02;
      const airHeight = Math.max(0, entry.currentY - PLAYER_BOX_CONFIG.yOffset);
      const ringScale = Math.max(0.68, 1 - airHeight * 0.22);
      entry.ringMesh.scale.set(ringScale, ringScale, 1);
    }
    if (entry.contactShadowMesh && entry.contactShadowMaterial) {
      const airHeight = Math.max(0, entry.currentY - PLAYER_BOX_CONFIG.yOffset);
      const fellIntoVoid = entry.currentY < 0.12;
      entry.contactShadowMesh.visible = !fellIntoVoid;
      if (!fellIntoVoid) {
        entry.contactShadowMesh.position.y = -entry.currentY + 0.015;
        const shadowScale = Math.max(0.52, 1 - airHeight * 0.18);
        entry.contactShadowMesh.scale.set(shadowScale, shadowScale, 1);
        entry.contactShadowMaterial.opacity = Math.max(0, 1 - airHeight * 0.42);
      }
    }

    const desiredEquipment = this.resolveDesiredEquipment(player);
    const nextEquipmentSig = this.serializeEquipment(desiredEquipment);
    const prefsChanged =
      player.isLocal &&
      !player.skinTone &&
      (this.hasCustomLocalOverrides || entry.cachedLocalPrefsRef !== localPrefsVersion);
    if (
      prefsChanged ||
      entry.cachedSkinTone !== player.skinTone ||
      entry.cachedSubligaculumColor !== player.subligaculumColor ||
      entry.cachedHairColor !== player.hairColor ||
      entry.cachedEquipmentSig !== nextEquipmentSig
    ) {
      const overrides = this.resolveOverrides(player);
      const nextOverridesSig = serializeModelOverrides(overrides);
      if (nextOverridesSig !== entry.overridesSignature) {
        applyModelOverrides(entry.modelInstance.root, overrides);
        entry.equipmentController.applyOverrides(overrides);
        entry.ownedEmissiveMaterials = collectOwnedEmissiveMaterials(
          entry.modelInstance.root
        );
        entry.overridesSignature = nextOverridesSig;
      }
      if (!entry.equippedCosmeticsSynced || entry.cachedEquipmentSig !== nextEquipmentSig) {
        this.syncDesiredEquipment(entry, desiredEquipment, overrides);
        entry.cachedEquipmentSig = nextEquipmentSig;
      }
      entry.cachedSkinTone = player.skinTone;
      entry.cachedSubligaculumColor = player.subligaculumColor;
      entry.cachedHairColor = player.hairColor;
      entry.cachedLocalPrefsRef = player.isLocal ? localPrefsVersion : null;
    } else if (!entry.equippedCosmeticsSynced) {
      this.syncDesiredEquipment(entry, desiredEquipment, this.resolveOverrides(player));
    }

    const nextWeaponDef = resolveWeaponDefinition(player.weaponId, player.weaponStyle);
    if (
      nextWeaponDef.id !== entry.weaponId ||
      nextWeaponDef.style !== entry.weaponStyle ||
      !entry.equippedWeaponSynced
    ) {
      entry.weaponId = nextWeaponDef.id;
      entry.weaponStyle = nextWeaponDef.style;
      this.syncWeaponEquipment(entry, nextWeaponDef.id);
    }

    const nextAction: PlayerAction =
      player.alive === false ? 'downed' : (player.action ?? 'idle');
    if (dtSeconds > 0) {
      entry.animationController.update(dtSeconds);
      if (entry.hitFlashSeconds > 0 || entry.wasHitFlashing) {
        entry.hitFlashSeconds = Math.max(0, entry.hitFlashSeconds - dtSeconds);
        this.applyHitFlash(entry, entry.hitFlashSeconds / 0.14);
        entry.wasHitFlashing = entry.hitFlashSeconds > 0;
      } else if (entry.activeSkillRemainingSeconds > 0 || entry.wasCastingGlow) {
        // Warm golden-amber emissive aura feeding selective HDR Bloom during skill windup
        if (entry.activeSkillRemainingSeconds > 0 && entry.activeSkillTotalSeconds > 0) {
          const progress =
            1 - entry.activeSkillRemainingSeconds / entry.activeSkillTotalSeconds;
          const aura = Math.sin(Math.min(1, progress) * Math.PI) * 0.72;
          const mats = entry.ownedEmissiveMaterials;
          for (let i = 0; i < mats.length; i += 1) {
            mats[i].emissive.setRGB(1.15 * aura, 0.56 * aura, 0.16 * aura);
          }
          entry.wasCastingGlow = true;
        } else {
          const mats = entry.ownedEmissiveMaterials;
          for (let i = 0; i < mats.length; i += 1) {
            mats[i].emissive.setRGB(0, 0, 0);
          }
          entry.wasCastingGlow = false;
        }
      }
    }

    const downedTarget = nextAction === 'downed' ? 1 : 0;
    const isAirborne =
      nextAction !== 'downed' && entry.currentY > PLAYER_BOX_CONFIG.yOffset + 0.05;
    if (dtSeconds > 0 && nextAction !== 'downed' && this.emitEvent) {
      const groundLevel = entry.currentY >= 0.15 && entry.currentY <= PLAYER_BOX_CONFIG.yOffset + 0.12;
      if (entry.wasAirborne && groundLevel) {
        this.emitEvent({
          type: 'evt:player:footstep',
          payload: { x: entry.currentX, y: 0, z: entry.currentZ, intensity: 'land' },
        });
        entry.footstepCooldown = 0.18;
      } else if (
        nextAction === 'move' &&
        groundLevel &&
        entry.activeSkillRemainingSeconds <= 0
      ) {
        entry.footstepCooldown -= dtSeconds;
        if (entry.footstepCooldown <= 0) {
          this.emitEvent({
            type: 'evt:player:footstep',
            payload: { x: entry.currentX, y: 0, z: entry.currentZ, intensity: 'step' },
          });
          entry.footstepCooldown = FOOTSTEP_INTERVAL_SECONDS;
        }
      }
      entry.wasAirborne = entry.currentY > PLAYER_BOX_CONFIG.yOffset + 0.22;
    }
    if (entry.downedBlend !== downedTarget) {
      const blendAlpha = dtSeconds > 0 ? Math.min(1, dtSeconds * 8) : 1;
      entry.downedBlend += (downedTarget - entry.downedBlend) * blendAlpha;
      if (Math.abs(downedTarget - entry.downedBlend) < 0.01) {
        entry.downedBlend = downedTarget;
      }
      entry.modelInstance.root.rotation.x = -entry.downedBlend * (Math.PI / 2 - 0.08);
      entry.modelInstance.root.position.y =
        -PLAYER_BOX_CONFIG.yOffset + entry.downedBlend * 0.16;
    } else if (nextAction !== 'downed') {
      const airPitch = isAirborne
        ? Math.min(0.14, (entry.currentY - PLAYER_BOX_CONFIG.yOffset) * 0.12)
        : 0;
      entry.modelInstance.root.rotation.x = airPitch;
    }

    if (nextAction === 'downed') {
      entry.activeAttackStyle = null;
      entry.activeComboStep = null;
      entry.bufferedCombo = false;
      entry.activeSkillRemainingSeconds = 0;
      entry.equipmentController.updateBowDraw(0, false);
      if (entry.action !== 'downed') {
        entry.action = 'downed';
        playActionClip(entry.animationController, 'idle', CLIP_FADE_SECONDS);
      }
      return;
    }

    if (entry.activeSkillRemainingSeconds > 0) {
      if (dtSeconds > 0) {
        entry.activeSkillRemainingSeconds = Math.max(
          0,
          entry.activeSkillRemainingSeconds - dtSeconds
        );
      }
      if (entry.activeSkillRemainingSeconds > 0) {
        return;
      }
      entry.action = nextAction;
      playActionClip(entry.animationController, nextAction, IDLE_RETURN_FADE_SECONDS);
      return;
    }

    if (entry.activeComboStep !== null && entry.activeAttackStyle !== null) {
      this.syncActiveAttack(entry, player, nextAction);
      return;
    }

    entry.equipmentController.updateBowDraw(0, false);

    if (nextAction !== entry.action) {
      entry.action = nextAction;
      playActionClip(entry.animationController, nextAction, CLIP_FADE_SECONDS);
    }
  }

  private syncActiveAttack(
    entry: PlayerCharacterEntry,
    player: RenderPlayerCharacter,
    nextAction: PlayerAction
  ): void {
    const attackStyle = entry.activeAttackStyle as WeaponStyle;
    const profile = getCombatWeaponProfile(attackStyle);
    const activeStep = getCombatAttackStep(attackStyle, entry.activeComboStep ?? 1);
    const progress = entry.animationController.getActiveProgress();
    const stillPlaying = entry.animationController.getState().isPlaying;

    const vx = player.vx ?? 0;
    const vz = player.vz ?? 0;
    const speedRatio = Math.hypot(vx, vz) / PLAYER_MOVEMENT_CONFIG.moveSpeed;
    const isMovingNow = nextAction === 'move' || speedRatio > 0.05;
    const walkTimeScale = computeWalkTimeScale(vx, vz);

    if (
      entry.activeComboStep === 1 &&
      entry.bufferedCombo &&
      profile.steps.length > 1 &&
      activeStep.comboCancelProgress !== undefined &&
      progress >= activeStep.comboCancelProgress
    ) {
      const step2 = getCombatAttackStep(attackStyle, 2);
      entry.activeComboStep = 2;
      entry.bufferedCombo = false;
      entry.action = nextAction;
      playCombatStepClip(entry.animationController, step2, activeStep.crossFadeSeconds, {
        isMoving: isMovingNow,
        walkTimeScale,
      });
      return;
    }

    const allowMoveCancel =
      progress >= activeStep.moveCancelProgress &&
      isMovingNow &&
      !entry.bufferedCombo;
    const attackEnded =
      !stillPlaying || progress >= (isMovingNow ? 0.99 : 0.97);

    if (allowMoveCancel || attackEnded) {
      entry.activeAttackStyle = null;
      entry.activeComboStep = null;
      entry.bufferedCombo = false;
      entry.action = nextAction;
      entry.equipmentController.updateBowDraw(0, false);
      const returnFade = isMovingNow ? MOVE_RETURN_FADE_SECONDS : IDLE_RETURN_FADE_SECONDS;
      playActionClip(entry.animationController, nextAction, returnFade);
      return;
    }

    if (attackStyle === 'bow') {
      entry.equipmentController.updateBowDraw(progress, true);
    } else {
      entry.equipmentController.updateBowDraw(0, false);
    }

    // Keep lower-body walk/idle synchronized with actual slowed speed while upper body attacks.
    if (isMovingNow && activeStep.bodyLayerWhenMoving === 'upper') {
      const lowerClip = entry.animationController.hasClip('Walk') ? 'Walk' : 'Idle';
      if (!entry.animationController.isLayered()) {
        entry.animationController.promoteToLayered(lowerClip, {
          fadeSeconds: LAYER_TRANSITION_SECONDS,
          lowerTimeScale: lowerClip === 'Walk' ? walkTimeScale : 1,
        });
      } else {
        entry.animationController.updateLowerBody(lowerClip, {
          fadeSeconds: LAYER_TRANSITION_SECONDS,
          timeScale: lowerClip === 'Walk' ? walkTimeScale : 1,
        });
      }
    } else if (!isMovingNow && entry.animationController.isLayered()) {
      entry.animationController.updateLowerBody('Idle', {
        fadeSeconds: 0.1,
        timeScale: 1,
      });
    }
    entry.action = nextAction;
  }

  private removeEntry(sessionId: string, entry: PlayerCharacterEntry): void {
    this.root?.remove(entry.group);
    entry.equipmentController.dispose();
    entry.animationController.dispose();
    entry.modelInstance.dispose();
    entry.ringMaterial?.dispose();
    entry.contactShadowMaterial?.dispose();
    this.entries.delete(sessionId);
  }
}
