import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEAST_MAP_ID,
  FEAST_CONFIG,
  SIM_DT,
  getFeastMap,
  type FeastBody,
  type GameEvent,
} from '@average.dev/christmas-party-shared';
import { PartyController, type PartyDeps } from '../../party/PartyController';
import { PartyState, type EntityState } from '../../rooms/schema/PartyState';

interface Harness {
  controller: PartyController;
  state: PartyState;
  events: GameEvent[];
}

function startFeast(ids: string[]): Harness {
  const state = new PartyState();
  state.lobbyName = 'Feast Test';
  const events: GameEvent[] = [];
  const deps: PartyDeps = {
    emit: (e) => events.push(e),
    sendError: () => undefined,
    kick: () => undefined,
    disband: () => undefined,
    onChange: () => undefined,
  };
  const controller = new PartyController(state, deps, 42);
  const chars = ['gingerbread', 'snowman', 'santa', 'grumpy'];
  ids.forEach((id, i) => {
    controller.addPlayer(id, `P${i + 1}`);
    controller.selectCharacter(id, chars[i]);
  });
  controller.setMode(ids[0], { kind: 'single', minigameId: 'feast_square' });
  ids.forEach((id) => controller.setReady(id, true));
  controller.startParty(ids[0]);
  ids.forEach((id) => controller.assetsLoaded(id));
  for (let i = 0; i < 150 && state.phase !== 'playing'; i += 1) controller.tick(SIM_DT);
  expect(state.phase).toBe('playing');
  return { controller, state, events };
}

function tickFor(h: Harness, seconds: number): void {
  const steps = Math.ceil(seconds / SIM_DT);
  for (let i = 0; i < steps; i += 1) h.controller.tick(SIM_DT);
}

function findEntity(h: Harness, kind: string): EntityState | undefined {
  let found: EntityState | undefined;
  h.state.entities.forEach((e) => {
    if (!found && e.kind === kind && e.state === 'ready') found = e;
  });
  return found;
}

describe('FeastSquareMinigame', () => {
  it('scatters items organically, places golden star clear of center tree, and gates Tier 2', () => {
    const h = startFeast(['a', 'b']);
    const map = getFeastMap(DEFAULT_FEAST_MAP_ID);
    const tree = map.obstacles[0];
    expect(h.state.entities.size).toBeGreaterThan(50);

    const star = findEntity(h, 'golden_star');
    expect(star).toBeDefined();
    if (star) {
      expect(Math.hypot(star.x - tree.x, star.z - tree.z)).toBeGreaterThan(tree.radius + 1);
    }

    const bodyA = h.controller.sim.bodies.get('a') as FeastBody;
    const tier2 = findEntity(h, 'cocoa_mug');
    const tier1 = findEntity(h, 'peppermint');
    expect(tier2).toBeDefined();
    expect(tier1).toBeDefined();

    if (tier2) {
      bodyA.x = tier2.x;
      bodyA.z = tier2.z;
    }
    tickFor(h, 0.2);
    expect(h.state.players.get('a')?.feast.score).toBe(0);

    if (tier1) {
      bodyA.x = tier1.x;
      bodyA.z = tier1.z;
    }
    tickFor(h, 0.2);
    expect(h.state.players.get('a')?.feast.score).toBeGreaterThanOrEqual(1);
    expect(h.events.some((e) => e.type === 'feast_eat_item')).toBe(true);
  });

  it('keeps the consumable golden star edible and grants the star buff', () => {
    const h = startFeast(['a']);
    const bodyA = h.controller.sim.bodies.get('a') as FeastBody;
    const star = findEntity(h, 'golden_star');
    expect(star).toBeDefined();
    if (star) {
      bodyA.x = star.x;
      bodyA.z = star.z;
    }
    tickFor(h, 0.15);
    expect(h.events.some((e) => e.type === 'feast_star_buff' && e.sessionId === 'a')).toBe(true);
    expect(h.state.players.get('a')?.feast.buffLeft ?? 0).toBeGreaterThan(0);
  });

  it('blocks players with the giant center Christmas tree collider', () => {
    const h = startFeast(['a']);
    const tree = getFeastMap(DEFAULT_FEAST_MAP_ID).obstacles[0];
    const bodyA = h.controller.sim.bodies.get('a') as FeastBody;
    bodyA.x = -6;
    bodyA.z = 0;
    h.controller.handleInput('a', { seq: 1, moveX: 1, moveZ: 0, jump: false, push: false });
    tickFor(h, 2);
    expect(Math.hypot(bodyA.x - tree.x, bodyA.z - tree.z)).toBeGreaterThanOrEqual(tree.radius);
  });

  it('triggers Sugar Dash on action press and emits feast_dash', () => {
    const h = startFeast(['a']);
    h.controller.handleInput('a', { seq: 1, moveX: 1, moveZ: 0, jump: false, push: true });
    tickFor(h, SIM_DT * 2);
    expect(h.events.some((e) => e.type === 'feast_dash' && e.sessionId === 'a')).toBe(true);
    expect(h.state.players.get('a')?.feast.dashCooldownLeft ?? 0).toBeGreaterThan(0);
  });

  it('emits feast_tier_up and allows eating Tier 2 once score reaches 8', () => {
    const h = startFeast(['a']);
    const bodyA = h.controller.sim.bodies.get('a') as FeastBody;
    bodyA.feastScore = 7;

    const tier1 = findEntity(h, 'peppermint');
    if (tier1) {
      bodyA.x = tier1.x;
      bodyA.z = tier1.z;
    }
    tickFor(h, 0.15);
    expect(h.state.players.get('a')?.feast.tier).toBe(2);
    expect(h.events.some((e) => e.type === 'feast_tier_up' && e.tier === 2)).toBe(true);

    const tier2 = findEntity(h, 'cocoa_mug');
    if (tier2) {
      bodyA.x = tier2.x;
      bodyA.z = tier2.z;
    }
    tickFor(h, 0.15);
    expect(h.state.players.get('a')?.feast.score).toBeGreaterThanOrEqual(12);
  });

  it('allows big players to eat smaller players after the grace period and ends the round', () => {
    const h = startFeast(['a', 'b']);
    const bodyA = h.controller.sim.bodies.get('a') as FeastBody;
    const bodyB = h.controller.sim.bodies.get('b') as FeastBody;
    bodyA.feastScore = 20;
    bodyB.feastScore = 2;
    bodyA.x = 6;
    bodyA.z = 6;
    bodyB.x = 6.5;
    bodyB.z = 6;

    tickFor(h, 0.5);
    expect(h.state.players.get('b')?.active).toBe(true);

    tickFor(h, FEAST_CONFIG.pvpGraceSeconds);
    bodyA.x = bodyB.x;
    bodyA.z = bodyB.z;
    tickFor(h, 0.5);

    expect(h.events.some((e) => e.type === 'feast_eat_player' && e.eaterId === 'a' && e.victimId === 'b')).toBe(true);
    expect(h.state.players.get('b')?.active).toBe(false);
    expect(h.state.phase).toBe('round_results');
    expect([...h.state.lastPlacements][0]).toBe('a:1:4');
    expect([...h.state.lastPlacements][1]).toBe('b:2:3');
  });

  it('runs solo mode until the match duration timer expires and freezes while paused', () => {
    const h = startFeast(['a']);
    const map = getFeastMap(DEFAULT_FEAST_MAP_ID);
    tickFor(h, 1);
    const before = h.state.roundElapsed;
    h.controller.pause('a');
    tickFor(h, 2);
    expect(h.state.roundElapsed).toBe(before);
    h.controller.resume('a');
    tickFor(h, 4);
    expect(h.state.phase).toBe('playing');

    tickFor(h, map.matchDurationSeconds + 1);
    expect(h.state.phase).toBe('round_results');
  });
});
