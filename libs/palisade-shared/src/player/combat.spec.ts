import { describe, expect, it } from 'vitest';
import {
  CHARACTER_BUILD_PROFILES,
  COMBAT_WEAPON_PROFILES,
  classifyConnectionQuality,
  createCombatSlowdownState,
  getAllowedProjectileIdsForStyle,
  getAllowedWeaponStyles,
  getAttackEffectiveDurationSeconds,
  getAttackSlowdownDurationSeconds,
  getCombatMoveSpeedMultiplier,
  isCharacterBuildType,
  isWeaponStyle,
  sanitizeProjectileIdForStyle,
  sanitizeWeaponStyleForBuild,
  stepCombatSlowdown,
  triggerCombatAttack,
} from './combat';

describe('palisade-shared combat slowdown profiles', () => {
  it('validates weapon styles and defines unarmed, sword, and bow profiles without sticky bow hold', () => {
    expect(isWeaponStyle('unarmed')).toBe(true);
    expect(isWeaponStyle('sword')).toBe(true);
    expect(isWeaponStyle('bow')).toBe(true);
    expect(isWeaponStyle('mage_hand')).toBe(true);
    expect(isWeaponStyle('axe')).toBe(false);
    expect(isCharacterBuildType('regular')).toBe(true);
    expect(isCharacterBuildType('mage')).toBe(true);
    expect(isCharacterBuildType('rogue')).toBe(false);

    expect(COMBAT_WEAPON_PROFILES.unarmed.steps.length).toBe(2);
    expect(COMBAT_WEAPON_PROFILES.sword.steps.length).toBe(2);
    expect(COMBAT_WEAPON_PROFILES.sword.mainHandAssetKey).toBe('weapon_sword_iron');
    expect(COMBAT_WEAPON_PROFILES.bow.steps.length).toBe(1);
    expect(COMBAT_WEAPON_PROFILES.bow.offHandAssetKey).toBe('weapon_bow_wood');
    expect(COMBAT_WEAPON_PROFILES.bow.steps[0].supportsHoldPhase).toBe(false);
    expect(COMBAT_WEAPON_PROFILES.mage_hand.steps.length).toBe(2);
    expect(COMBAT_WEAPON_PROFILES.mage_hand.steps[0].delivery.kind).toBe('projectile');
    expect(COMBAT_WEAPON_PROFILES.mage_hand.steps[1].delivery.kind).toBe('projectile');
  });

  it('slows movement during attack windup/active frames and restores 1.0x at move cancel', () => {
    const state = createCombatSlowdownState('unarmed');
    expect(stepCombatSlowdown(state, 0.1)).toBe(1);
    expect(state.phase).toBe('idle');

    expect(triggerCombatAttack(state, 'unarmed')).toBe(1);
    const step1 = COMBAT_WEAPON_PROFILES.unarmed.steps[0];
    expect(getCombatMoveSpeedMultiplier(state)).toBe(step1.moveSpeedMultiplier);

    const slowdownDur = getAttackSlowdownDurationSeconds(step1);
    // Mid-attack stays slowed
    expect(stepCombatSlowdown(state, slowdownDur * 0.5)).toBe(step1.moveSpeedMultiplier);
    expect(state.phase).toBe('active');

    // Past moveCancelProgress restores 1.0x and clears active attack
    expect(stepCombatSlowdown(state, slowdownDur * 0.6)).toBe(1);
    expect(state.activeStep).toBeNull();
    expect(state.phase).toBe('idle');
  });

  it('chains slowdown seamlessly across a buffered 1 -> 2 sword combo', () => {
    const state = createCombatSlowdownState('sword');
    const step1 = COMBAT_WEAPON_PROFILES.sword.steps[0];
    const step2 = COMBAT_WEAPON_PROFILES.sword.steps[1];

    expect(triggerCombatAttack(state, 'sword')).toBe(1);
    // Too early to buffer
    expect(triggerCombatAttack(state, 'sword')).toBeNull();

    // Advance past bufferMin and buffer hit 2
    const step1Dur = getAttackEffectiveDurationSeconds(step1);
    stepCombatSlowdown(state, step1Dur * (step1.comboBufferMinProgress + 0.05));
    expect(triggerCombatAttack(state, 'sword')).toBe(2);
    expect(state.bufferedNext).toBe(true);

    // Advance past comboCancelProgress -> transitions directly into step 2 slowdown
    const mult = stepCombatSlowdown(state, step1Dur * 0.5);
    expect(state.activeStep).toBe(2);
    expect(mult).toBe(step2.moveSpeedMultiplier);

    // Finish step 2 -> returns to 1.0x
    expect(stepCombatSlowdown(state, getAttackSlowdownDurationSeconds(step2) + 0.05)).toBe(1);
    expect(state.activeStep).toBeNull();
  });

  it('treats bow as a single-click shot that does not buffer a 2nd step or linger in hold', () => {
    const state = createCombatSlowdownState('bow');
    const shot = COMBAT_WEAPON_PROFILES.bow.steps[0];

    expect(triggerCombatAttack(state, 'bow')).toBe(1);
    expect(stepCombatSlowdown(state, 0.2)).toBe(shot.moveSpeedMultiplier);
    expect(triggerCombatAttack(state, 'bow')).toBeNull();
    expect(triggerCombatAttack(state, 'bow', 2)).toBeNull();

    expect(stepCombatSlowdown(state, getAttackSlowdownDurationSeconds(shot) + 0.05)).toBe(1);
    expect(state.phase).toBe('idle');
  });

  it('enforces build-specific weapon styles, projectile presets, and 3-level connection quality', () => {
    expect(CHARACTER_BUILD_PROFILES.regular.defaultWeaponStyle).toBe('unarmed');
    expect(getAllowedWeaponStyles('regular')).toEqual(['unarmed', 'sword', 'bow']);
    expect(getAllowedWeaponStyles('mage')).toEqual(['mage_hand']);

    expect(sanitizeWeaponStyleForBuild('mage', 'sword')).toBe('mage_hand');
    expect(sanitizeWeaponStyleForBuild('mage', 'bow')).toBe('mage_hand');
    expect(sanitizeWeaponStyleForBuild('regular', 'mage_hand')).toBe('unarmed');
    expect(sanitizeWeaponStyleForBuild('regular', 'bow')).toBe('bow');

    expect(getAllowedProjectileIdsForStyle('bow')).toEqual(['wood_arrow', 'fire_arrow']);
    expect(getAllowedProjectileIdsForStyle('mage_hand')).toEqual(['arcane_orb']);
    expect(sanitizeProjectileIdForStyle('bow', 'fire_arrow')).toBe('fire_arrow');
    expect(sanitizeProjectileIdForStyle('bow', 'arcane_orb')).toBe('wood_arrow');
    expect(sanitizeProjectileIdForStyle('mage_hand', 'fire_arrow')).toBe('arcane_orb');
    expect(sanitizeProjectileIdForStyle('sword', 'wood_arrow')).toBe('');

    expect(classifyConnectionQuality(42)).toBe('good');
    expect(classifyConnectionQuality(120)).toBe('fair');
    expect(classifyConnectionQuality(240)).toBe('poor');
    expect(classifyConnectionQuality(25, true)).toBe('poor');
  });

  it('prevents spam-clicking from firing faster than animation speed or double-buffering step 2', () => {
    const bowState = createCombatSlowdownState('bow');
    const bowStep = COMBAT_WEAPON_PROFILES.bow.steps[0];
    const bowDur = getAttackEffectiveDurationSeconds(bowStep);

    expect(triggerCombatAttack(bowState, 'bow')).toBe(1);
    // Spam immediately during bow shot
    expect(triggerCombatAttack(bowState, 'bow')).toBeNull();
    // Unlock movement at moveCancelProgress, cooldown must STILL block spam
    stepCombatSlowdown(bowState, bowDur * bowStep.moveCancelProgress + 0.01);
    expect(bowState.activeStep).toBeNull();
    expect(bowState.attackCooldownRemainingSeconds).toBeGreaterThan(0);
    expect(triggerCombatAttack(bowState, 'bow')).toBeNull();

    // Advance past full attackReadyProgress -> allowed to fire again
    stepCombatSlowdown(bowState, bowDur * 0.25);
    expect(triggerCombatAttack(bowState, 'bow')).toBe(1);

    // Mage 2-hit combo: spam buffers step 2 at most ONCE, rejects extra spam
    const mageState = createCombatSlowdownState('mage_hand');
    const mage1 = COMBAT_WEAPON_PROFILES.mage_hand.steps[0];
    const mage1Dur = getAttackEffectiveDurationSeconds(mage1);
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBe(1);
    stepCombatSlowdown(mageState, mage1Dur * (mage1.comboBufferMinProgress + 0.05));
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBe(2);
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBeNull();
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBeNull();

    // Transitions into step 2 -> spam rejected during step 2 AND right after moveCancel
    stepCombatSlowdown(mageState, mage1Dur * 0.5);
    expect(mageState.activeStep).toBe(2);
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBeNull();
    const mage2 = COMBAT_WEAPON_PROFILES.mage_hand.steps[1];
    const mage2Dur = getAttackEffectiveDurationSeconds(mage2);
    stepCombatSlowdown(mageState, mage2Dur * mage2.moveCancelProgress + 0.01);
    expect(mageState.activeStep).toBeNull();
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBeNull();
    stepCombatSlowdown(mageState, mage2Dur * 0.25);
    expect(triggerCombatAttack(mageState, 'mage_hand')).toBe(1);
  });

  it('supports continuous hold-loop 1 -> 2 -> 1 -> 2 repeat cycles and jitter tolerance', () => {
    for (const style of ['sword', 'unarmed', 'mage_hand'] as const) {
      const state = createCombatSlowdownState(style);
      const triggered: Array<1 | 2> = [];
      for (let frame = 0; frame < 260 && triggered.length < 4; frame += 1) {
        stepCombatSlowdown(state, 1 / 60);
        const res = triggerCombatAttack(state, style);
        if (res !== null) {
          triggered.push(res);
        }
      }
      expect(triggered).toEqual([1, 2, 1, 2]);
    }

    const bowState = createCombatSlowdownState('bow');
    const bowTriggered: Array<1 | 2> = [];
    for (let frame = 0; frame < 180 && bowTriggered.length < 3; frame += 1) {
      stepCombatSlowdown(bowState, 1 / 60);
      const res = triggerCombatAttack(bowState, 'bow');
      if (res !== null) {
        bowTriggered.push(res);
      }
    }
    expect(bowTriggered).toEqual([1, 1, 1]);

    // Server tick jitter tolerance accepts slightly early buffer & cooldown packets
    const jitterState = createCombatSlowdownState('sword');
    const step1 = COMBAT_WEAPON_PROFILES.sword.steps[0];
    const step1Dur = getAttackEffectiveDurationSeconds(step1);
    expect(triggerCombatAttack(jitterState, 'sword')).toBe(1);
    stepCombatSlowdown(jitterState, step1Dur * (step1.comboBufferMinProgress - 0.04));
    expect(triggerCombatAttack(jitterState, 'sword')).toBeNull();
    expect(
      triggerCombatAttack(jitterState, 'sword', undefined, {
        bufferToleranceProgress: 0.06,
      })
    ).toBe(2);

    const step2 = COMBAT_WEAPON_PROFILES.sword.steps[1];
    const step2Dur = getAttackEffectiveDurationSeconds(step2);
    stepCombatSlowdown(jitterState, step1Dur * 0.6);
    expect(jitterState.activeStep).toBe(2);
    stepCombatSlowdown(jitterState, step2Dur * (step2.attackReadyProgress ?? 0.74) - 0.03);
    expect(triggerCombatAttack(jitterState, 'sword')).toBeNull();
    expect(
      triggerCombatAttack(jitterState, 'sword', undefined, {
        cooldownToleranceSeconds: 0.055,
      })
    ).toBe(1);
  });
});
