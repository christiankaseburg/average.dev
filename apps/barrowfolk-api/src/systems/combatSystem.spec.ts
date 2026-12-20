import { describe, expect, it } from 'vitest';
import {
  COMBAT_CONSTANTS,
  WEAPON_DEFINITIONS,
  createDefaultLoadout,
} from '@average.dev/barrowfolk-shared';
import {
  createProjectile,
  findItemInPickupRange,
  generateArenaItems,
  resolveAttackHit,
  stepProjectile,
  type CombatPlayer,
} from './combatSystem';

function makeCombatPlayer(overrides: Partial<CombatPlayer> = {}): CombatPlayer {
  return {
    sessionId: 'p-1',
    name: 'Alden',
    x: 0,
    z: 0,
    rotationY: 0,
    health: 100,
    isAlive: true,
    kills: 0,
    weapon: 'sword',
    action: 'idle',
    equipment: createDefaultLoadout(),
    ...overrides,
  };
}

describe('combatSystem', () => {
  it('generates balanced model weapon and armor pickups inside arena bounds', () => {
    const items = generateArenaItems(60);
    expect(items.length).toBe(12);
    expect(items.every((i) => i.visualType === 'model')).toBe(true);
    expect(items.some((i) => i.weapon === 'sword')).toBe(true);
    expect(items.some((i) => i.weapon === 'bow')).toBe(true);
    expect(items.some((i) => i.kind === 'armor' && i.slot === 'shoulderArmor')).toBe(true);
    for (const item of items) {
      expect(Math.abs(item.x)).toBeLessThan(30);
      expect(Math.abs(item.z)).toBeLessThan(30);
    }
  });

  it('finds the closest item within pickup radius for living players', () => {
    const items = [
      { id: 'far', kind: 'weapon' as const, label: 'Bow', weapon: 'bow' as const, visualType: 'model' as const, x: 5, z: 0 },
      { id: 'near', kind: 'weapon' as const, label: 'Sword', weapon: 'sword' as const, visualType: 'orb' as const, x: 1, z: 0 },
    ];

    expect(findItemInPickupRange({ x: 0, z: 0, isAlive: true }, items)?.id).toBe('near');
    expect(findItemInPickupRange({ x: 0, z: 0, isAlive: false }, items)).toBeNull();
  });

  it('hits targets in the melee front cone and misses targets behind', () => {
    const attacker = makeCombatPlayer({ sessionId: 'a', x: 0, z: 0, rotationY: 0 });
    const inFront = makeCombatPlayer({ sessionId: 'b', name: 'Rowan', x: 0, z: 2 });
    const behind = makeCombatPlayer({ sessionId: 'c', name: 'Mira', x: 0, z: -2 });

    const hit = resolveAttackHit(attacker, [attacker, inFront, behind], 'sword');
    expect(hit).toEqual({
      targetSessionId: 'b',
      targetName: 'Rowan',
      damage: COMBAT_CONSTANTS.SWORD_DAMAGE,
      eliminated: false,
    });
    expect(inFront.health).toBe(100 - COMBAT_CONSTANTS.SWORD_DAMAGE);
    expect(behind.health).toBe(100);
  });

  it('reduces damage based on equipped armor and eliminates at 0 HP', () => {
    const armoredEquip = createDefaultLoadout();
    armoredEquip.hood = true;
    armoredEquip.shoulderArmor = true;

    const attacker = makeCombatPlayer({ sessionId: 'a', x: 0, z: 0, rotationY: 0 });
    const target = makeCombatPlayer({
      sessionId: 'b',
      name: 'Rowan',
      x: 0,
      z: 1.5,
      health: 20,
      equipment: armoredEquip,
    });

    const hit = resolveAttackHit(attacker, [attacker, target], 'sword');
    const expectedDamage = Math.round(
      COMBAT_CONSTANTS.SWORD_DAMAGE *
        (1 - 2 * COMBAT_CONSTANTS.ARMOR_DAMAGE_REDUCTION_PER_PIECE)
    );
    expect(hit?.damage).toBe(expectedDamage);
    expect(hit?.eliminated).toBe(true);
    expect(target.isAlive).toBe(false);
    expect(target.action).toBe('death');
    expect(attacker.kills).toBe(1);
  });

  it('spawns and advances an arrow projectile that damages an opponent on impact', () => {
    const archer = makeCombatPlayer({
      sessionId: 'a',
      x: 0,
      z: 0,
      rotationY: Math.PI / 2,
      weapon: 'bow',
    });
    const target = makeCombatPlayer({ sessionId: 'b', name: 'Rowan', x: 6, z: 0 });

    const arrow = createProjectile('proj-1', archer, WEAPON_DEFINITIONS.bow);
    expect(arrow).not.toBeNull();
    if (!arrow) return;

    const mid = stepProjectile(arrow, 0.1, 60, [archer, target]);
    expect(mid.expired).toBe(false);
    expect(mid.hit).toBeNull();

    const impact = stepProjectile(arrow, 0.1, 60, [archer, target]);
    expect(impact.expired).toBe(true);
    expect(impact.hit?.damage).toBe(COMBAT_CONSTANTS.BOW_DAMAGE);
    expect(target.health).toBe(100 - COMBAT_CONSTANTS.BOW_DAMAGE);
  });

  it('scales projectile speed by bow charge ratio', () => {
    const archer = makeCombatPlayer({
      sessionId: 'a',
      x: 0,
      z: 0,
      rotationY: Math.PI / 2,
      weapon: 'bow',
    });

    const quickArrow = createProjectile('q', archer, WEAPON_DEFINITIONS.bow, 0);
    const fullArrow = createProjectile('f', archer, WEAPON_DEFINITIONS.bow, 1);

    expect(quickArrow?.vx).toBeCloseTo(COMBAT_CONSTANTS.BOW_MIN_ARROW_SPEED);
    expect(fullArrow?.vx).toBeCloseTo(COMBAT_CONSTANTS.BOW_MAX_ARROW_SPEED);
    expect((fullArrow?.vx ?? 0) > (quickArrow?.vx ?? 0)).toBe(true);
  });

  it('expires projectiles that leave arena bounds', () => {
    const archer = makeCombatPlayer({
      sessionId: 'a',
      x: 18,
      z: 0,
      rotationY: Math.PI / 2,
      weapon: 'bow',
    });
    const arrow = createProjectile('proj-2', archer, WEAPON_DEFINITIONS.bow);
    expect(arrow).not.toBeNull();
    if (!arrow) return;

    const out = stepProjectile(arrow, 0.2, 40, [archer]);
    expect(out.expired).toBe(true);
    expect(out.hit).toBeNull();
  });

  it('stops arrows on blocking stone pillars before hitting a target behind them', () => {
    const archer = makeCombatPlayer({
      sessionId: 'a',
      x: 0,
      z: 0,
      rotationY: Math.PI / 2,
      weapon: 'bow',
    });
    const behindPillar = makeCombatPlayer({
      sessionId: 'b',
      name: 'Rowan',
      x: 6,
      z: 0,
    });
    const pillar = {
      id: 'p-1',
      buildableId: 'stone_pillar',
      x: 3.5,
      y: 0,
      z: 0,
      rotationY: 0,
      ownerSessionId: 'a',
      createdAt: 1000,
    };

    const arrow = createProjectile('proj-3', archer, WEAPON_DEFINITIONS.bow);
    expect(arrow).not.toBeNull();
    if (!arrow) return;

    const result = stepProjectile(arrow, 0.2, 60, [archer, behindPillar], [pillar]);
    expect(result.expired).toBe(true);
    expect(result.hit).toBeNull();
    expect(behindPillar.health).toBe(100);
  });
});
