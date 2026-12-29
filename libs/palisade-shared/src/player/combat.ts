import type { AttackComboStep, CharacterClipName } from '../assets';

export type CharacterBuildType = 'regular' | 'mage';

export type ConnectionQuality = 'good' | 'fair' | 'poor';

export type WeaponStyle = 'unarmed' | 'sword' | 'bow' | 'mage_hand';

export type CombatActionPhase = 'idle' | 'windup' | 'hold' | 'active' | 'recovery';

export type CombatBodyLayer = 'upper' | 'full';

export type ProjectileSpawnSocket = 'HandSocket.R' | 'HandSocket.L' | 'BowArrowRest';

export interface MeleeDeliverySpec {
  readonly kind: 'melee';
  readonly damage: number;
  readonly rangeMeters: number;
  readonly halfArcCos: number;
  readonly releaseOffsetSeconds: number;
  readonly knockbackSpeed?: number;
}

export interface ProjectileDeliverySpec {
  readonly kind: 'projectile';
  readonly defaultProjectileId: string;
  readonly allowedProjectileIds: readonly string[];
  readonly releaseOffsetSeconds: number;
  readonly spawnSocket: ProjectileSpawnSocket;
}

export type AttackDeliverySpec = MeleeDeliverySpec | ProjectileDeliverySpec;

export interface CharacterBuildProfile {
  readonly buildType: CharacterBuildType;
  readonly label: string;
  readonly description: string;
  readonly allowedWeaponStyles: readonly WeaponStyle[];
  readonly defaultWeaponStyle: WeaponStyle;
}

export const CHARACTER_BUILD_TYPES: readonly CharacterBuildType[] = ['regular', 'mage'];

export const CHARACTER_BUILD_PROFILES: Readonly<
  Record<CharacterBuildType, CharacterBuildProfile>
> = {
  regular: {
    buildType: 'regular',
    label: 'Regular',
    description: 'Melee weapons (fists, sword) & bows including the Ember Recurve Bow.',
    allowedWeaponStyles: ['unarmed', 'sword', 'bow'],
    defaultWeaponStyle: 'unarmed',
  },
  mage: {
    buildType: 'mage',
    label: 'Mage',
    description: 'Bare-handed 2-hit arcane orb casting combo.',
    allowedWeaponStyles: ['mage_hand'],
    defaultWeaponStyle: 'mage_hand',
  },
};

export interface CombatAttackStep {
  readonly step: 1 | 2;
  readonly clipName: CharacterClipName;
  /** Exact baked duration of the animation clip at 1.0x timeScale. */
  readonly clipDurationSeconds: number;
  readonly timeScale: number;
  /** Multiplier applied to base moveSpeed during windup/active frames (0..1). */
  readonly moveSpeedMultiplier: number;
  /** Normalized progress (0..1) where movement returns to 1.0x and run-cancel opens. */
  readonly moveCancelProgress: number;
  /** Normalized progress (0..1) where the next attack cycle is permitted (anti-spam). */
  readonly attackReadyProgress?: number;
  /** Normalized progress (0..1) where a buffered combo hit cross-fades in. */
  readonly comboCancelProgress?: number;
  /** Earliest normalized progress (0..1) where clicking buffers the next combo hit. */
  readonly comboBufferMinProgress: number;
  readonly fadeInSeconds: number;
  readonly crossFadeSeconds: number;
  /** Whether moving attacks play only on upper body bones (allowing lower body walk). */
  readonly bodyLayerWhenMoving: CombatBodyLayer;
  /** Whether this step supports a sustained hold/charge stance (e.g. future drawn bow). */
  readonly supportsHoldPhase: boolean;
  /** Authoritative hit or projectile delivery descriptor resolved on strike/release frame. */
  readonly delivery: AttackDeliverySpec;
}

export interface CombatWeaponProfile {
  readonly style: WeaponStyle;
  readonly label: string;
  readonly mainHandAssetKey: string | null;
  readonly offHandAssetKey: string | null;
  readonly steps: readonly CombatAttackStep[];
}

export interface CombatSlowdownState {
  activeStyle: WeaponStyle;
  activeStep: 1 | 2 | null;
  elapsedSeconds: number;
  attackCooldownRemainingSeconds: number;
  bufferedNext: boolean;
  phase: CombatActionPhase;
}

export interface TriggerCombatAttackOptions {
  readonly bufferToleranceProgress?: number;
  readonly cooldownToleranceSeconds?: number;
}

export const WEAPON_STYLES: readonly WeaponStyle[] = [
  'unarmed',
  'sword',
  'bow',
  'mage_hand',
];

export const COMBAT_WEAPON_PROFILES: Readonly<Record<WeaponStyle, CombatWeaponProfile>> = {
  unarmed: {
    style: 'unarmed',
    label: 'Unarmed',
    mainHandAssetKey: null,
    offHandAssetKey: null,
    steps: [
      {
        step: 1,
        clipName: 'Attack_Punch_1',
        clipDurationSeconds: 0.73,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.48,
        moveCancelProgress: 0.74,
        attackReadyProgress: 0.88,
        comboCancelProgress: 0.54,
        comboBufferMinProgress: 0.12,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.09,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'melee',
          damage: 10,
          rangeMeters: 1.8,
          halfArcCos: 0.5,
          releaseOffsetSeconds: 0.16,
          knockbackSpeed: 1.6,
        },
      },
      {
        step: 2,
        clipName: 'Attack_Punch_2',
        clipDurationSeconds: 0.8,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.45,
        moveCancelProgress: 0.78,
        attackReadyProgress: 0.88,
        comboCancelProgress: 0.85,
        comboBufferMinProgress: 0.12,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.12,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'melee',
          damage: 14,
          rangeMeters: 1.9,
          halfArcCos: 0.5,
          releaseOffsetSeconds: 0.18,
          knockbackSpeed: 2.2,
        },
      },
    ],
  },
  sword: {
    style: 'sword',
    label: 'Sword',
    mainHandAssetKey: 'weapon_sword_iron',
    offHandAssetKey: null,
    steps: [
      {
        step: 1,
        clipName: 'Attack_Sword_1',
        clipDurationSeconds: 1.2,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.46,
        moveCancelProgress: 0.64,
        attackReadyProgress: 0.78,
        comboCancelProgress: 0.53,
        comboBufferMinProgress: 0.14,
        fadeInSeconds: 0.12,
        crossFadeSeconds: 0.12,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'melee',
          damage: 22,
          rangeMeters: 2.35,
          halfArcCos: 0.3,
          releaseOffsetSeconds: 0.3,
          knockbackSpeed: 2.8,
        },
      },
      {
        step: 2,
        clipName: 'Attack_Sword_2',
        clipDurationSeconds: 0.97,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.42,
        moveCancelProgress: 0.62,
        attackReadyProgress: 0.74,
        comboCancelProgress: 0.74,
        comboBufferMinProgress: 0.14,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.12,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'melee',
          damage: 28,
          rangeMeters: 2.45,
          halfArcCos: 0.28,
          releaseOffsetSeconds: 0.24,
          knockbackSpeed: 3.4,
        },
      },
    ],
  },
  bow: {
    style: 'bow',
    label: 'Bow',
    mainHandAssetKey: null,
    offHandAssetKey: 'weapon_bow_wood',
    steps: [
      {
        step: 1,
        clipName: 'Attack_Bow_Shot',
        clipDurationSeconds: 0.87,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.5,
        moveCancelProgress: 0.8,
        comboBufferMinProgress: 0.65,
        fadeInSeconds: 0.09,
        crossFadeSeconds: 0.12,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'projectile',
          defaultProjectileId: 'wood_arrow',
          allowedProjectileIds: ['wood_arrow', 'fire_arrow'],
          releaseOffsetSeconds: 0.5,
          spawnSocket: 'BowArrowRest',
        },
      },
    ],
  },
  mage_hand: {
    style: 'mage_hand',
    label: 'Mage Hands',
    mainHandAssetKey: null,
    offHandAssetKey: null,
    steps: [
      {
        step: 1,
        clipName: 'Attack_Mage_1',
        clipDurationSeconds: 0.9,
        timeScale: 1.2,
        moveSpeedMultiplier: 0.52,
        moveCancelProgress: 0.78,
        attackReadyProgress: 0.9,
        comboCancelProgress: 0.58,
        comboBufferMinProgress: 0.14,
        fadeInSeconds: 0.1,
        crossFadeSeconds: 0.1,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'projectile',
          defaultProjectileId: 'arcane_orb',
          allowedProjectileIds: ['arcane_orb'],
          releaseOffsetSeconds: 0.38,
          spawnSocket: 'HandSocket.R',
        },
      },
      {
        step: 2,
        clipName: 'Attack_Mage_2',
        clipDurationSeconds: 0.73,
        timeScale: 1.2,
        moveSpeedMultiplier: 0.5,
        moveCancelProgress: 0.78,
        attackReadyProgress: 0.9,
        comboCancelProgress: 0.86,
        comboBufferMinProgress: 0.14,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.12,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
        delivery: {
          kind: 'projectile',
          defaultProjectileId: 'arcane_orb',
          allowedProjectileIds: ['arcane_orb'],
          releaseOffsetSeconds: 0.32,
          spawnSocket: 'HandSocket.L',
        },
      },
    ],
  },
};

export const UNARMED_PUNCH_COMBO: readonly AttackComboStep[] =
  COMBAT_WEAPON_PROFILES.unarmed.steps.map((step) => ({
    clipName: step.clipName,
    comboCancelProgress: step.comboCancelProgress ?? step.moveCancelProgress,
    crossFadeSeconds: step.crossFadeSeconds,
  }));

export const SWORD_COMBO: readonly AttackComboStep[] =
  COMBAT_WEAPON_PROFILES.sword.steps.map((step) => ({
    clipName: step.clipName,
    comboCancelProgress: step.comboCancelProgress ?? step.moveCancelProgress,
    crossFadeSeconds: step.crossFadeSeconds,
  }));

export const BOW_SHOT_CHAIN: readonly AttackComboStep[] =
  COMBAT_WEAPON_PROFILES.bow.steps.map((step) => ({
    clipName: step.clipName,
    comboCancelProgress: step.comboCancelProgress ?? step.moveCancelProgress,
    crossFadeSeconds: step.crossFadeSeconds,
  }));

export function isCharacterBuildType(value: unknown): value is CharacterBuildType {
  return value === 'regular' || value === 'mage';
}

export function isConnectionQuality(value: unknown): value is ConnectionQuality {
  return value === 'good' || value === 'fair' || value === 'poor';
}

export function classifyConnectionQuality(
  rttMs: number,
  stalled = false
): ConnectionQuality {
  if (stalled || !Number.isFinite(rttMs) || rttMs > 180) {
    return 'poor';
  }
  if (rttMs >= 80) {
    return 'fair';
  }
  return 'good';
}

export function isWeaponStyle(value: unknown): value is WeaponStyle {
  return (
    value === 'unarmed' ||
    value === 'sword' ||
    value === 'bow' ||
    value === 'mage_hand'
  );
}

export function getAllowedWeaponStyles(buildType: CharacterBuildType): readonly WeaponStyle[] {
  return CHARACTER_BUILD_PROFILES[buildType].allowedWeaponStyles;
}

export function sanitizeWeaponStyleForBuild(
  buildType: CharacterBuildType,
  requestedStyle: unknown
): WeaponStyle {
  const profile = CHARACTER_BUILD_PROFILES[buildType];
  if (isWeaponStyle(requestedStyle) && profile.allowedWeaponStyles.includes(requestedStyle)) {
    return requestedStyle;
  }
  return profile.defaultWeaponStyle;
}

export function getAllowedProjectileIdsForStyle(style: WeaponStyle): readonly string[] {
  const step = getCombatAttackStep(style, 1);
  return step.delivery.kind === 'projectile' ? step.delivery.allowedProjectileIds : [];
}

export function getDefaultProjectileIdForStyle(style: WeaponStyle): string {
  const step = getCombatAttackStep(style, 1);
  return step.delivery.kind === 'projectile' ? step.delivery.defaultProjectileId : '';
}

export function sanitizeProjectileIdForStyle(
  style: WeaponStyle,
  requestedId: unknown
): string {
  const allowed = getAllowedProjectileIdsForStyle(style);
  if (allowed.length === 0) {
    return '';
  }
  if (typeof requestedId === 'string' && allowed.includes(requestedId)) {
    return requestedId;
  }
  return allowed[0];
}

export function getCombatWeaponProfile(style?: WeaponStyle): CombatWeaponProfile {
  return COMBAT_WEAPON_PROFILES[isWeaponStyle(style) ? style : 'unarmed'];
}

export function getCombatAttackStep(
  style: WeaponStyle,
  comboStep: 1 | 2 = 1
): CombatAttackStep {
  const profile = getCombatWeaponProfile(style);
  return profile.steps.find((step) => step.step === comboStep) ?? profile.steps[0];
}

export function getAttackEffectiveDurationSeconds(step: CombatAttackStep): number {
  const safeScale = step.timeScale > 0 ? step.timeScale : 1;
  return step.clipDurationSeconds / safeScale;
}

export function getAttackSlowdownDurationSeconds(step: CombatAttackStep): number {
  return getAttackEffectiveDurationSeconds(step) * step.moveCancelProgress;
}

export function createCombatSlowdownState(
  initialStyle: WeaponStyle = 'unarmed'
): CombatSlowdownState {
  return {
    activeStyle: initialStyle,
    activeStep: null,
    elapsedSeconds: 0,
    attackCooldownRemainingSeconds: 0,
    bufferedNext: false,
    phase: 'idle',
  };
}

export function resetCombatSlowdownState(state: CombatSlowdownState): void {
  state.activeStep = null;
  state.elapsedSeconds = 0;
  state.attackCooldownRemainingSeconds = 0;
  state.bufferedNext = false;
  state.phase = 'idle';
}

function startStep(
  state: CombatSlowdownState,
  style: WeaponStyle,
  stepNumber: 1 | 2
): 1 | 2 {
  const resolved = getCombatAttackStep(style, stepNumber);
  const readyProgress =
    resolved.attackReadyProgress ?? (getCombatWeaponProfile(style).steps.length > 1 ? 0.94 : 0.96);
  state.activeStyle = style;
  state.activeStep = resolved.step;
  state.elapsedSeconds = 0;
  state.attackCooldownRemainingSeconds =
    getAttackEffectiveDurationSeconds(resolved) * readyProgress;
  state.bufferedNext = false;
  state.phase = 'windup';
  return resolved.step;
}

/**
 * Returns how many seconds remain before a buffered Step 2 combo clip begins.
 */
export function getBufferedComboStartDelaySeconds(
  state: Readonly<CombatSlowdownState>
): number {
  if (state.activeStep !== 1 || !state.bufferedNext) {
    return 0;
  }
  const step1 = getCombatAttackStep(state.activeStyle, 1);
  if (step1.comboCancelProgress === undefined) {
    return 0;
  }
  const effectiveDuration = getAttackEffectiveDurationSeconds(step1);
  return Math.max(0, effectiveDuration * step1.comboCancelProgress - state.elapsedSeconds);
}

/**
 * Triggers or buffers an attack on a deterministic CombatSlowdownState shared by
 * both client prediction and authoritative server simulation.
 * Strictly gates attack cadence so spam-clicking never exceeds animation speed.
 */
export function triggerCombatAttack(
  state: CombatSlowdownState,
  style: WeaponStyle,
  explicitComboStep?: 1 | 2,
  options?: TriggerCombatAttackOptions
): 1 | 2 | null {
  const cooldownTol = options?.cooldownToleranceSeconds ?? 0;
  const bufferTol = options?.bufferToleranceProgress ?? 0;
  const profile = getCombatWeaponProfile(style);
  if (explicitComboStep === 2 && profile.steps.length > 1) {
    if (state.activeStep === 2 || state.bufferedNext) {
      return null;
    }
    return startStep(state, style, 2);
  }

  if (state.activeStep === null) {
    if (state.attackCooldownRemainingSeconds > cooldownTol) {
      return null;
    }
    return startStep(state, style, 1);
  }

  if (
    state.activeStyle !== style ||
    profile.steps.length < 2 ||
    state.activeStep !== 1 ||
    state.bufferedNext
  ) {
    return null;
  }

  const currentStep = getCombatAttackStep(state.activeStyle, state.activeStep);
  const effectiveDuration = getAttackEffectiveDurationSeconds(currentStep);
  const progress = effectiveDuration > 0 ? state.elapsedSeconds / effectiveDuration : 1;
  if (progress + bufferTol >= currentStep.comboBufferMinProgress) {
    state.bufferedNext = true;
    return 2;
  }
  return null;
}

function resolveCombatPhase(
  progress: number,
  step: CombatAttackStep
): CombatActionPhase {
  if (progress < 0.25) {
    return 'windup';
  }
  if (progress < (step.comboCancelProgress ?? step.moveCancelProgress * 0.85)) {
    return 'active';
  }
  return 'recovery';
}

/**
 * Advances active attack timing and returns the deterministic moveSpeed multiplier
 * (`step.moveSpeedMultiplier` during windup/active, `1` once idle or recovered).
 * Movement unlocks at `moveCancelProgress` while `attackCooldownRemainingSeconds`
 * keeps counting down until the full attack cadence completes.
 */
export function stepCombatSlowdown(
  state: CombatSlowdownState,
  dtSeconds: number
): number {
  const safeDt = dtSeconds > 0 && Number.isFinite(dtSeconds) ? dtSeconds : 0;
  if (safeDt > 0 && state.attackCooldownRemainingSeconds > 0) {
    state.attackCooldownRemainingSeconds = Math.max(
      0,
      state.attackCooldownRemainingSeconds - safeDt
    );
  }

  if (state.activeStep === null) {
    state.phase = 'idle';
    return 1;
  }

  state.elapsedSeconds += safeDt;

  const profile = getCombatWeaponProfile(state.activeStyle);
  const step = getCombatAttackStep(state.activeStyle, state.activeStep);
  const effectiveDuration = getAttackEffectiveDurationSeconds(step);
  const progress = effectiveDuration > 0 ? state.elapsedSeconds / effectiveDuration : 1;

  if (
    state.activeStep === 1 &&
    state.bufferedNext &&
    profile.steps.length > 1 &&
    step.comboCancelProgress !== undefined &&
    progress >= step.comboCancelProgress
  ) {
    const nextStep = startStep(state, state.activeStyle, 2);
    return getCombatAttackStep(state.activeStyle, nextStep).moveSpeedMultiplier;
  }

  if (progress >= step.moveCancelProgress) {
    state.activeStep = null;
    state.elapsedSeconds = 0;
    state.bufferedNext = false;
    state.phase = 'idle';
    return 1;
  }

  state.phase = resolveCombatPhase(progress, step);
  return step.moveSpeedMultiplier;
}

export function getCombatMoveSpeedMultiplier(
  state: Readonly<CombatSlowdownState>
): number {
  if (state.activeStep === null) {
    return 1;
  }
  return getCombatAttackStep(state.activeStyle, state.activeStep).moveSpeedMultiplier;
}
