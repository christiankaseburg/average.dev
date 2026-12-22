import { describe, expect, it } from 'vitest';
import { createBody, deriveAnim, hazardHitsBody, hazardPushOrigin, isKnocked, knockDown } from './body';
import { createBox, createCylinder, type Collider } from './colliders';
import { resolvePush } from './push';
import { separateBodies } from './separation';
import { sanitizeInput, stepPlayer } from './step';
import { JUMP_VELOCITY, PLAYER_RADIUS, RUN_SPEED } from './constants';

const DT = 1 / 30;

function simulate(
  body: ReturnType<typeof createBody>,
  world: Collider[],
  seconds: number,
  input = { moveX: 0, moveZ: 0, jump: false },
  startNow = 0
): number {
  let now = startNow;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    stepPlayer(body, input, world, DT, now);
    now += DT;
  }
  return now;
}

describe('stepPlayer', () => {
  const floor = createBox('floor', 0, -0.5, 0, 20, 1, 20);

  it('lands on a floor and becomes grounded', () => {
    const body = createBody(0, 3, 0);
    simulate(body, [floor], 1);
    expect(body.grounded).toBe(true);
    expect(body.y).toBeCloseTo(0, 5);
  });

  it('falls forever when there is no collider', () => {
    const body = createBody(0, 0, 0);
    simulate(body, [], 1);
    expect(body.y).toBeLessThan(-5);
    expect(body.grounded).toBe(false);
  });

  it('only jumps while grounded', () => {
    const body = createBody(0, 0, 0);
    simulate(body, [floor], 0.5);
    stepPlayer(body, { moveX: 0, moveZ: 0, jump: true }, [floor], DT, 1);
    expect(body.vy).toBeGreaterThan(JUMP_VELOCITY - 1);
    const airborne = body.vy;
    stepPlayer(body, { moveX: 0, moveZ: 0, jump: true }, [floor], DT, 1.1);
    expect(body.vy).toBeLessThan(airborne);
  });

  it('accelerates up to run speed and faces the move direction', () => {
    const body = createBody(0, 0, 0);
    simulate(body, [floor], 1, { moveX: 1, moveZ: 0, jump: false });
    expect(Math.hypot(body.vx, body.vz)).toBeCloseTo(RUN_SPEED, 1);
    expect(body.faceY).toBeCloseTo(Math.PI / 2, 5);
  });

  it('is blocked by tall boxes but steps over tiny ones', () => {
    const wall = createBox('wall', 3, 1, 0, 1, 2, 10);
    const body = createBody(0, 0, 0);
    simulate(body, [floor, wall], 2, { moveX: 1, moveZ: 0, jump: false });
    expect(body.x).toBeLessThanOrEqual(3 - 0.5 - PLAYER_RADIUS + 0.01);

    const curb = createBox('curb', 3, 0.1, 0, 1, 0.2, 10);
    const body2 = createBody(0, 0, 0);
    simulate(body2, [floor, curb], 2, { moveX: 1, moveZ: 0, jump: false });
    expect(body2.x).toBeGreaterThan(4);
  });

  it('ignores inactive colliders', () => {
    const tile = createBox('tile', 0, -0.25, 0, 2, 0.5, 2);
    const body = createBody(0, 0, 0);
    simulate(body, [tile], 0.3);
    expect(body.grounded).toBe(true);
    tile.active = false;
    simulate(body, [tile], 1);
    expect(body.y).toBeLessThan(-2);
  });

  it('bumpers block and bounce players', () => {
    const bumper = createCylinder('b', 3, 0, 1, 0, 2);
    const body = createBody(0, 0, 0);
    simulate(body, [floor, bumper], 2, { moveX: 1, moveZ: 0, jump: false });
    expect(body.x).toBeLessThanOrEqual(3 - 1 - PLAYER_RADIUS + 0.05);
  });

  it('knocked players cannot steer', () => {
    const body = createBody(0, 0, 0);
    const now = simulate(body, [floor], 0.5);
    knockDown(body, now, 1, 0);
    expect(deriveAnim(body, now)).toBe('knocked');
    stepPlayer(body, { moveX: 0, moveZ: 1, jump: false }, [floor], DT, now);
    expect(body.vz).toBeCloseTo(0, 1);
    expect(body.vx).toBeLessThan(0);
  });
});

describe('fresh bodies', () => {
  it('can steer and are not knocked at simulation start', () => {
    const body = createBody(0, 0, 0);
    expect(isKnocked(body, 0)).toBe(false);
    expect(deriveAnim(body, 0)).toBe('fall');
  });
});

describe('sanitizeInput', () => {
  it('clamps magnitude and strips NaN', () => {
    const s = sanitizeInput({ moveX: 10, moveZ: 10, jump: true });
    expect(Math.hypot(s.moveX, s.moveZ)).toBeCloseTo(1, 5);
    const bad = sanitizeInput({ moveX: NaN, moveZ: Infinity, jump: false });
    expect(bad.moveX).toBe(0);
    expect(bad.moveZ).toBe(0);
  });
});

describe('resolvePush', () => {
  it('hits targets in the forward cone and respects cooldown', () => {
    const attacker = { id: 'a', body: createBody(0, 0, 0, 0) }; // facing +Z
    const front = { id: 'f', body: createBody(0, 0, 1.2) };
    const behind = { id: 'b', body: createBody(0, 0, -1.2) };
    const first = resolvePush(attacker, [front, behind], 1, false);
    expect(first.performed).toBe(true);
    expect(first.hits).toEqual(['f']);
    expect(front.body.vz).toBeGreaterThan(5);
    expect(behind.body.vz).toBe(0);

    const second = resolvePush(attacker, [front, behind], 1.2, false);
    expect(second.performed).toBe(false);
    const third = resolvePush(attacker, [front, behind], 2, false);
    expect(third.performed).toBe(true);
  });

  it('does nothing when the attacker is disabled', () => {
    const attacker = { id: 'a', body: createBody() };
    const target = { id: 't', body: createBody(0, 0, 1) };
    expect(resolvePush(attacker, [target], 1, true).performed).toBe(false);
  });

  it('ignores out-of-range targets', () => {
    const attacker = { id: 'a', body: createBody(0, 0, 0, 0) };
    const far = { id: 'far', body: createBody(0, 0, 6) };
    expect(resolvePush(attacker, [far], 1, false).hits).toEqual([]);
  });
});

describe('arm and post hazards', () => {
  const arm = {
    kind: 'segment' as const,
    id: 'arm',
    x1: -4,
    z1: 0,
    x2: 4,
    z2: 0,
    y: 0.6,
    radius: 0.09,
  };
  const post = { kind: 'cylinder' as const, id: 'post', x: 0, z: 0, radius: 0.25, minY: 0, maxY: 1.5 };

  it('hits a player standing on the arm (not just at the balls)', () => {
    expect(hazardHitsBody(arm, createBody(2, 0, 0.2))).toBe(true);
    expect(hazardHitsBody(arm, createBody(2, 0, 1.0))).toBe(false);
  });

  it('lets a jumping player clear the arm', () => {
    expect(hazardHitsBody(arm, createBody(2, 1.0, 0))).toBe(false);
  });

  it('hits players against the centre post', () => {
    expect(hazardHitsBody(post, createBody(0.4, 0, 0))).toBe(true);
    expect(hazardHitsBody(post, createBody(1.0, 0, 0))).toBe(false);
  });

  it('pushes players away from the closest point of the arm', () => {
    const origin = hazardPushOrigin(arm, createBody(2, 0, 0.3));
    expect(origin.x).toBeCloseTo(2);
    expect(origin.z).toBeCloseTo(0);
  });
});

describe('hazardHitsBody + separation', () => {
  it('detects sphere and box hazards', () => {
    const body = createBody(0, 0, 0);
    expect(hazardHitsBody({ kind: 'sphere', id: 's', x: 0.5, y: 0.6, z: 0, radius: 0.5 }, body)).toBe(true);
    expect(hazardHitsBody({ kind: 'sphere', id: 's', x: 3, y: 0.6, z: 0, radius: 0.5 }, body)).toBe(false);
    expect(
      hazardHitsBody(
        { kind: 'box', id: 'b', minX: -1, maxX: 1, minY: 0, maxY: 1, minZ: -1, maxZ: 1 },
        body
      )
    ).toBe(true);
    const jumped = createBody(0, 1.5, 0);
    expect(
      hazardHitsBody(
        { kind: 'box', id: 'b', minX: -1, maxX: 1, minY: 0, maxY: 1, minZ: -1, maxZ: 1 },
        jumped
      )
    ).toBe(false);
  });

  it('separates overlapping players', () => {
    const a = createBody(0, 0, 0);
    const b = createBody(0.2, 0, 0);
    separateBodies([a, b]);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThanOrEqual(PLAYER_RADIUS * 2 - 1e-6);
  });
});
