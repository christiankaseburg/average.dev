import { describe, expect, it } from 'vitest';
import {
  ITEMS,
  SIM_DT,
  buildTrack,
  getSleighTrack,
  DEFAULT_SLEIGH_TRACK_ID,
  pointAt,
  type GameEvent,
  type ItemId,
  type SleighBody,
} from '@average.dev/goofy-goofer-shared';
import { PartyController, type PartyDeps } from '../../party/PartyController';
import { PartyState } from '../../rooms/schema/PartyState';
import type { SleighRaceMinigame } from './SleighRaceMinigame';

const def = getSleighTrack(DEFAULT_SLEIGH_TRACK_ID);
const track = buildTrack(def);

interface Harness {
  controller: PartyController;
  state: PartyState;
  events: GameEvent[];
}

function startRace(ids: string[]): Harness {
  const state = new PartyState();
  state.lobbyName = 'Race';
  const events: GameEvent[] = [];
  const deps: PartyDeps = {
    emit: (event) => events.push(event),
    sendError: () => undefined,
    kick: () => undefined,
    disband: () => undefined,
    onChange: () => undefined,
  };
  const controller = new PartyController(state, deps, 99);
  const characters = ['gingerbread', 'snowman', 'santa', 'grumpy'];
  ids.forEach((id) => controller.addPlayer(id, id.toUpperCase()));
  controller.setMode(ids[0], { kind: 'single', minigameId: 'sleigh_race' });
  ids.forEach((id, i) => {
    controller.selectCharacter(id, characters[i]);
    controller.setReady(id, true);
  });
  controller.startParty(ids[0]);
  ids.forEach((id) => controller.assetsLoaded(id));
  const h = { controller, state, events };
  for (let i = 0; i < 600 && state.phase !== 'playing'; i += 1) controller.tick(SIM_DT);
  expect(state.phase).toBe('playing');
  return h;
}

function tick(h: Harness, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / SIM_DT); i += 1) h.controller.tick(SIM_DT);
}

function minigameOf(h: Harness): SleighRaceMinigame {
  return (h.controller as unknown as { minigame: SleighRaceMinigame }).minigame;
}

function bodyOf(h: Harness, id: string): SleighBody {
  const body = h.controller.sim.bodies.get(id) as SleighBody | undefined;
  if (!body) throw new Error(`missing body ${id}`);
  return body;
}

function teleportToS(h: Harness, id: string, s: number, lateral = 0): void {
  const body = bodyOf(h, id);
  const p = pointAt(track, s, lateral);
  body.x = p.x;
  body.z = p.z;
  body.faceY = p.heading;
  body.vx = 0;
  body.vz = 0;
  body.speed = 0;
  body.trackIndex = -1;
}

function press(h: Harness, id: string, seq: number): void {
  h.controller.handleInput(id, { seq, moveX: 0, moveZ: 0, jump: false, push: true });
  tick(h, SIM_DT * 2);
  h.controller.handleInput(id, { seq: seq + 1, moveX: 0, moveZ: 0, jump: false, push: false });
}

function give(h: Harness, id: string, item: ItemId): void {
  minigameOf(h).grantItem(id, item);
}

describe('sleigh race server', () => {
  it('sets up a grid on the track with item boxes', () => {
    const h = startRace(['a', 'b']);
    expect(h.state.entities.size).toBeGreaterThanOrEqual(16);
    for (const id of ['a', 'b']) {
      const body = bodyOf(h, id);
      expect(body.speed).toBe(0);
      expect(h.state.players.get(id)?.racer.lap).toBe(0);
    }
  });

  it('auto-accelerates forward without gas and assigns live places', () => {
    const h = startRace(['a', 'b']);
    h.controller.handleInput('b', { seq: 1, moveX: 0, moveZ: 1, jump: false, push: false });
    tick(h, 3);
    expect(bodyOf(h, 'a').speed).toBeGreaterThan(8);
    expect(bodyOf(h, 'b').speed).toBeLessThan(bodyOf(h, 'a').speed);
    expect(h.state.players.get('a')?.racer.place).toBe(1);
    expect(h.state.players.get('b')?.racer.place).toBe(2);
    expect(h.state.players.get('a')?.racer.lap).toBe(1);
  });

  it('turns a present pickup into an item after the roulette', () => {
    const h = startRace(['a']);
    const box = [...h.state.entities.values()].find((e) => e.kind === 'item_box');
    if (!box) throw new Error('no box');
    const body = bodyOf(h, 'a');
    body.x = box.x;
    body.z = box.z;
    body.trackIndex = -1;
    tick(h, 0.2);
    expect(h.state.players.get('a')?.racer.item).toBe('rolling');
    expect(box.state).toBe('hidden');
    tick(h, ITEMS.rollSeconds + 0.3);
    expect(h.events.some((e) => e.type === 'item_pickup')).toBe(true);
    expect(h.events.some((e) => e.type === 'item_ready')).toBe(true);
    expect(h.state.players.get('a')?.racer.item).not.toBe('rolling');
    expect(h.state.players.get('a')?.racer.item).not.toBe('');
    tick(h, ITEMS.boxRespawnSeconds + 0.5);
    expect(box.state).toBe('ready');
  });

  it('boosts the racer with a candy turbo', () => {
    const h = startRace(['a']);
    give(h, 'a', 'candy_turbo');
    press(h, 'a', 1);
    expect(h.events.some((e) => e.type === 'boost' && e.kind === 'turbo')).toBe(true);
    expect(h.state.players.get('a')?.racer.boostLeft).toBeGreaterThan(0);
    expect(h.state.players.get('a')?.racer.item).toBe('');
  });

  it('keeps triple turbo charges until all three are used', () => {
    const h = startRace(['a']);
    give(h, 'a', 'triple_turbo');
    expect(h.state.players.get('a')?.racer.itemCharges ?? 0).toBeLessThanOrEqual(3);
    press(h, 'a', 1);
    expect(h.state.players.get('a')?.racer.item).toBe('triple_turbo');
    expect(h.state.players.get('a')?.racer.itemCharges).toBe(2);
    press(h, 'a', 3);
    press(h, 'a', 5);
    expect(h.state.players.get('a')?.racer.item).toBe('');
  });

  it('a dropped present trap spins out the rival who hits it', () => {
    const h = startRace(['a', 'b']);
    teleportToS(h, 'a', 100);
    teleportToS(h, 'b', 160);
    give(h, 'a', 'present_trap');
    press(h, 'a', 1);
    const trap = [...h.state.entities.values()].find((e) => e.kind === 'trap');
    expect(trap).toBeDefined();
    if (!trap) return;
    const b = bodyOf(h, 'b');
    b.x = trap.x;
    b.z = trap.z;
    b.trackIndex = -1;
    tick(h, 0.2);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'b' && e.source === 'trap')).toBe(true);
    expect(h.state.players.get('b')?.racer.spinLeft).toBeGreaterThan(0);
    expect(h.state.players.get('b')?.anim).toBe('knocked');
    expect([...h.state.entities.values()].some((e) => e.kind === 'trap')).toBe(false);
  });

  it('a snowball flies down the track and spins out the first racer it hits', () => {
    const h = startRace(['a', 'b']);
    teleportToS(h, 'a', 100);
    teleportToS(h, 'b', 112);
    give(h, 'a', 'snowball');
    press(h, 'a', 1);
    expect([...h.state.entities.values()].some((e) => e.kind === 'snowball')).toBe(true);
    tick(h, 1);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'b' && e.source === 'snowball')).toBe(true);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'a')).toBe(false);
  });

  it('a frosty shield blocks one hit and then wears off', () => {
    const h = startRace(['a', 'b']);
    teleportToS(h, 'a', 100);
    teleportToS(h, 'b', 160);
    give(h, 'b', 'frosty_shield');
    press(h, 'b', 1);
    expect(h.state.players.get('b')?.racer.shieldLeft).toBeGreaterThan(0);
    give(h, 'a', 'present_trap');
    press(h, 'a', 1);
    const trap = [...h.state.entities.values()].find((e) => e.kind === 'trap');
    if (!trap) throw new Error('no trap');
    const b = bodyOf(h, 'b');
    b.x = trap.x;
    b.z = trap.z;
    b.trackIndex = -1;
    tick(h, 0.2);
    expect(h.events.some((e) => e.type === 'shield_block' && e.sessionId === 'b')).toBe(true);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'b')).toBe(false);
    expect(h.state.players.get('b')?.racer.shieldLeft).toBe(0);
  });

  it('the golden bell makes you faster and bumps rivals', () => {
    const h = startRace(['a', 'b']);
    teleportToS(h, 'a', 100);
    teleportToS(h, 'b', 100, 1.5);
    give(h, 'a', 'golden_bell');
    press(h, 'a', 1);
    expect(h.state.players.get('a')?.racer.bellLeft).toBeGreaterThan(0);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'b' && e.source === 'bell')).toBe(true);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'a')).toBe(false);
  });

  it('counts laps, announces the final lap, then finishes and ends the round', () => {
    const h = startRace(['a']);
    const sectorCentres = [0.125, 0.375, 0.625, 0.875].map((f) => f * track.length);
    const visit = (s: number): void => {
      teleportToS(h, 'a', s);
      tick(h, 0.1);
    };
    for (let lap = 0; lap < def.laps; lap += 1) sectorCentres.forEach(visit);
    expect(h.events.filter((e) => e.type === 'lap').map((e) => (e as { lap: number }).lap)).toEqual([2, 3]);
    expect(h.events.some((e) => e.type === 'lap' && e.final)).toBe(true);
    expect(h.state.players.get('a')?.racer.lap).toBe(def.laps);
    visit(sectorCentres[0]);
    expect(h.events.some((e) => e.type === 'finish')).toBe(true);
    expect(h.state.players.get('a')?.progress).toBe(1);
    expect(h.state.players.get('a')?.active).toBe(true);
    for (let i = 0; i < 400 && h.state.phase === 'playing'; i += 1) tick(h, 0.1);
    expect(h.state.phase).toBe('round_results');
    expect([...h.state.lastPlacements][0]).toBe('a:1:4');
  });

  it('removes a leaving racer and their traps', () => {
    const h = startRace(['a', 'b']);
    teleportToS(h, 'a', 100);
    give(h, 'a', 'present_trap');
    press(h, 'a', 1);
    expect([...h.state.entities.values()].some((e) => e.kind === 'trap')).toBe(true);
    h.controller.removePlayer('a');
    tick(h, 0.1);
    expect([...h.state.entities.values()].some((e) => e.kind === 'trap')).toBe(false);
  });
});
