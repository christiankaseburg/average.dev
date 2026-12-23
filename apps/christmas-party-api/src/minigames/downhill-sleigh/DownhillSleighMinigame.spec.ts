import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DOWNHILL_SLOPE_ID,
  SIM_DT,
  buildDownhillTrack,
  getDownhillSlope,
  pointAtDownhill,
  type DownhillBody,
  type GameEvent,
  type ItemId,
} from '@average.dev/christmas-party-shared';
import { PartyController, type PartyDeps } from '../../party/PartyController';
import { PartyState } from '../../rooms/schema/PartyState';
import type { DownhillSleighMinigame } from './DownhillSleighMinigame';

const def = getDownhillSlope(DEFAULT_DOWNHILL_SLOPE_ID);
const track = buildDownhillTrack(def);

interface Harness {
  controller: PartyController;
  state: PartyState;
  events: GameEvent[];
}

function startDownhill(ids: string[]): Harness {
  const state = new PartyState();
  state.lobbyName = 'Downhill';
  const events: GameEvent[] = [];
  const deps: PartyDeps = {
    emit: (event) => events.push(event),
    sendError: () => undefined,
    kick: () => undefined,
    disband: () => undefined,
    onChange: () => undefined,
  };
  const controller = new PartyController(state, deps, 42);
  const characters = ['scrooge', 'santa', 'snowman', 'gingerbread'];
  ids.forEach((id) => controller.addPlayer(id, id.toUpperCase()));
  controller.setMode(ids[0], { kind: 'single', minigameId: 'downhill_sleigh' });
  ids.forEach((id, i) => {
    controller.selectCharacter(id, characters[i]);
    controller.setReady(id, true);
  });
  controller.startParty(ids[0]);
  ids.forEach((id) => controller.assetsLoaded(id));
  for (let i = 0; i < 600 && state.phase !== 'playing'; i += 1) controller.tick(SIM_DT);
  expect(state.phase).toBe('playing');
  return { controller, state, events };
}

function tick(h: Harness, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / SIM_DT); i += 1) h.controller.tick(SIM_DT);
}

function minigameOf(h: Harness): DownhillSleighMinigame {
  return (h.controller as unknown as { minigame: DownhillSleighMinigame }).minigame;
}

function bodyOf(h: Harness, id: string): DownhillBody {
  const body = h.controller.sim.bodies.get(id) as DownhillBody | undefined;
  if (!body) throw new Error(`missing body ${id}`);
  return body;
}

function press(h: Harness, id: string, seq: number): void {
  h.controller.handleInput(id, { seq, moveX: 0, moveZ: 0, jump: false, push: true });
  tick(h, SIM_DT * 2);
  h.controller.handleInput(id, { seq: seq + 1, moveX: 0, moveZ: 0, jump: false, push: false });
}

function give(h: Harness, id: string, item: ItemId): void {
  minigameOf(h).grantItem(id, item);
}

describe('downhill sleigh server', () => {
  it('spawns item boxes, moving hazards, and sled racers at the summit', () => {
    const h = startDownhill(['a', 'b']);
    const boxes = [...h.state.entities.values()].filter((e) => e.kind === 'item_box');
    const hazards = [...h.state.entities.values()].filter((e) => e.kind === 'moving_hazard');
    expect(boxes.length).toBe(16);
    expect(hazards.length).toBe(def.movingHazards.length);
    expect(bodyOf(h, 'a').y).toBeGreaterThan(55);
  });

  it('auto-descends downhill and updates progress and places', () => {
    const h = startDownhill(['a', 'b']);
    h.controller.handleInput('a', { seq: 1, moveX: 0, moveZ: -1, jump: false, push: false });
    h.controller.handleInput('b', { seq: 1, moveX: 0, moveZ: 1, jump: false, push: false });
    tick(h, 2);
    expect(h.state.players.get('a')?.progress ?? 0).toBeGreaterThan(h.state.players.get('b')?.progress ?? 0);
    expect(h.state.players.get('a')?.racer.place).toBe(1);
    expect(h.state.players.get('b')?.racer.place).toBe(2);
  });

  it('grants power-ups and allows shield to block a moving hazard', () => {
    const h = startDownhill(['a']);
    give(h, 'a', 'frosty_shield');
    press(h, 'a', 1);
    expect(h.state.players.get('a')?.racer.shieldLeft).toBeGreaterThan(0);
    const haz = [...h.state.entities.values()].find((e) => e.kind === 'moving_hazard');
    if (!haz) throw new Error('missing hazard');
    const body = bodyOf(h, 'a');
    body.x = haz.x;
    body.y = haz.y;
    body.z = haz.z;
    body.trackIndex = -1;
    tick(h, 0.1);
    expect(h.events.some((e) => e.type === 'shield_block' && e.sessionId === 'a')).toBe(true);
    expect(h.events.some((e) => e.type === 'spinout' && e.sessionId === 'a')).toBe(false);
  });

  it('finishes racers at the bottom while keeping them active for celebration', () => {
    const h = startDownhill(['a']);
    const end = pointAtDownhill(track, track.finishS + 2, 0);
    const body = bodyOf(h, 'a');
    body.x = end.x;
    body.y = end.y;
    body.z = end.z;
    body.faceY = end.heading;
    body.trackIndex = -1;
    tick(h, 0.2);
    expect(h.events.some((e) => e.type === 'finish' && e.sessionId === 'a')).toBe(true);
    expect(h.state.players.get('a')?.active).toBe(true);
    expect(h.state.players.get('a')?.progress).toBe(1);
    expect(h.state.players.get('a')?.anim).toBe('celebrate');
    expect(h.state.phase).toBe('round_results');
    expect([...h.state.lastPlacements][0]).toBe('a:1:4');
  });
});
