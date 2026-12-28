import type { CharacterClipName } from '../assets/types';

export type WeaponStyle = 'unarmed' | 'sword' | 'bow';

export type CombatActionPhase = 'idle' | 'windup' | 'hold' | 'active' | 'recovery';

export type CombatBodyLayer = 'upper' | 'full';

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
  bufferedNext: boolean;
  phase: CombatActionPhase;
}

export const WEAPON_STYLES: readonly WeaponStyle[] = ['unarmed', 'sword', 'bow'];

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
        comboCancelProgress: 0.54,
        comboBufferMinProgress: 0.12,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.09,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
      },
      {
        step: 2,
        clipName: 'Attack_Punch_2',
        clipDurationSeconds: 0.8,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.45,
        moveCancelProgress: 0.78,
        comboCancelProgress: 0.85,
        comboBufferMinProgress: 0.12,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.12,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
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
        clipDurationSeconds: 0.9,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.46,
        moveCancelProgress: 0.72,
        comboCancelProgress: 0.65,
        comboBufferMinProgress: 0.14,
        fadeInSeconds: 0.1,
        crossFadeSeconds: 0.1,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
      },
      {
        step: 2,
        clipName: 'Attack_Sword_2',
        clipDurationSeconds: 0.83,
        timeScale: 1.15,
        moveSpeedMultiplier: 0.42,
        moveCancelProgress: 0.7,
        comboCancelProgress: 0.88,
        comboBufferMinProgress: 0.14,
        fadeInSeconds: 0.08,
        crossFadeSeconds: 0.14,
        bodyLayerWhenMoving: 'upper',
        supportsHoldPhase: false,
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
      },
    ],
  },
};

export function isWeaponStyle(value: unknown): value is WeaponStyle {
  return value === 'unarmed' || value === 'sword' || value === 'bow';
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
    bufferedNext: false,
    phase: 'idle',
  };
}

export function resetCombatSlowdownState(state: CombatSlowdownState): void {
  state.activeStep = null;
  state.elapsedSeconds = 0;
  state.bufferedNext = false;
  state.phase = 'idle';
}

function startStep(
  state: CombatSlowdownState,
  style: WeaponStyle,
  stepNumber: 1 | 2
): 1 | 2 {
  const resolved = getCombatAttackStep(style, stepNumber);
  state.activeStyle = style;
  state.activeStep = resolved.step;
  state.elapsedSeconds = 0;
  state.bufferedNext = false;
  state.phase = 'windup';
  return resolved.step;
}

/**
 * Triggers or buffers an attack on a deterministic CombatSlowdownState shared by
 * both client prediction and authoritative server simulation.
 */
export function triggerCombatAttack(
  state: CombatSlowdownState,
  style: WeaponStyle,
  explicitComboStep?: 1 | 2
): 1 | 2 | null {
  const profile = getCombatWeaponProfile(style);
  if (explicitComboStep === 2 && profile.steps.length > 1) {
    return startStep(state, style, 2);
  }

  if (state.activeStep === null) {
    return startStep(state, style, 1);
  }

  if (state.activeStyle !== style || profile.steps.length < 2 || state.activeStep !== 1) {
    return null;
  }

  const currentStep = getCombatAttackStep(state.activeStyle, state.activeStep);
  const effectiveDuration = getAttackEffectiveDurationSeconds(currentStep);
  const progress = effectiveDuration > 0 ? state.elapsedSeconds / effectiveDuration : 1;
  if (progress >= currentStep.comboBufferMinProgress) {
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
 */
export function stepCombatSlowdown(
  state: CombatSlowdownState,
  dtSeconds: number
): number {
  if (state.activeStep === null) {
    state.phase = 'idle';
    return 1;
  }

  if (dtSeconds > 0 && Number.isFinite(dtSeconds)) {
    state.elapsedSeconds += dtSeconds;
  }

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
    resetCombatSlowdownState(state);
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
