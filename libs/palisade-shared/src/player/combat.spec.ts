import { describe, expect, it } from 'vitest';
import {
  COMBAT_WEAPON_PROFILES,
  createCombatSlowdownState,
  getAttackEffectiveDurationSeconds,
  getAttackSlowdownDurationSeconds,
  getCombatMoveSpeedMultiplier,
  isWeaponStyle,
  stepCombatSlowdown,
  triggerCombatAttack,
} from './combat';

describe('palisade-shared combat slowdown profiles', () => {
  it('validates weapon styles and defines unarmed, sword, and bow profiles without sticky bow hold', () => {
    expect(isWeaponStyle('unarmed')).toBe(true);
    expect(isWeaponStyle('sword')).toBe(true);
    expect(isWeaponStyle('bow')).toBe(true);
    expect(isWeaponStyle('axe')).toBe(false);

    expect(COMBAT_WEAPON_PROFILES.unarmed.steps.length).toBe(2);
    expect(COMBAT_WEAPON_PROFILES.sword.steps.length).toBe(2);
    expect(COMBAT_WEAPON_PROFILES.sword.mainHandAssetKey).toBe('weapon_sword_iron');
    expect(COMBAT_WEAPON_PROFILES.bow.steps.length).toBe(1);
    expect(COMBAT_WEAPON_PROFILES.bow.offHandAssetKey).toBe('weapon_bow_wood');
    expect(COMBAT_WEAPON_PROFILES.bow.steps[0].supportsHoldPhase).toBe(false);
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
});
