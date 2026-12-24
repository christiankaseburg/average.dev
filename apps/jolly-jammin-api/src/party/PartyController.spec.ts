import { describe, expect, it } from 'vitest';
import {
  CANDY_CANE_DASH,
  CANDY_SWEEPERS,
  DEFAULT_DOWNHILL_SLOPE_ID,
  DEFAULT_FEAST_MAP_ID,
  FROSTY_TILES,
  RACE,
  SIM_DT,
  TIMINGS,
  buildDownhillTrack,
  getDownhillSlope,
  getFeastMap,
  pointAtDownhill,
  sweeperBalls,
  type GameEvent,
} from '@average.dev/jolly-jammin-shared';
import { PartyController, type PartyDeps } from './PartyController';
import { PartyState } from '../rooms/schema/PartyState';

interface Harness {
  controller: PartyController;
  state: PartyState;
  events: GameEvent[];
  errors: { sessionId: string; message: string }[];
  kicked: { sessionId: string; reason: string }[];
  disbanded: { count: number };
}

function makeHarness(): Harness {
  const state = new PartyState();
  state.lobbyName = 'Test Party';
  const events: GameEvent[] = [];
  const errors: Harness['errors'] = [];
  const kicked: Harness['kicked'] = [];
  const disbanded = { count: 0 };
  const deps: PartyDeps = {
    emit: (event) => events.push(event),
    sendError: (sessionId, message) => errors.push({ sessionId, message }),
    kick: (sessionId, reason) => kicked.push({ sessionId, reason }),
    disband: () => {
      disbanded.count += 1;
    },
    onChange: () => undefined,
  };
  return { controller: new PartyController(state, deps, 1234), state, events, errors, kicked, disbanded };
}

function tickFor(h: Harness, seconds: number): void {
  const steps = Math.ceil(seconds / SIM_DT);
  for (let i = 0; i < steps; i += 1) h.controller.tick(SIM_DT);
}

function tickUntil(h: Harness, predicate: () => boolean, maxSeconds = 600): void {
  const steps = Math.ceil(maxSeconds / SIM_DT);
  for (let i = 0; i < steps && !predicate(); i += 1) h.controller.tick(SIM_DT);
  expect(predicate()).toBe(true);
}

function readyUp(h: Harness, ids: string[]): void {
  const characters = ['gingerbread', 'snowman', 'santa', 'grumpy'];
  ids.forEach((id, i) => {
    h.controller.selectCharacter(id, characters[i]);
    h.controller.setReady(id, true);
  });
}

function twoPlayers(): Harness & { a: string; b: string } {
  const h = makeHarness();
  h.controller.addPlayer('a', 'Alice');
  h.controller.addPlayer('b', 'Bob');
  return { ...h, a: 'a', b: 'b' };
}

function startAndGoLive(h: Harness, leaderId: string, ids: string[]): void {
  readyUp(h, ids);
  h.controller.startParty(leaderId);
  expect(h.state.phase).toBe('loading');
  ids.forEach((id) => h.controller.assetsLoaded(id));
  tickUntil(h, () => h.state.phase === 'playing', 10);
}

describe('lobby rules', () => {
  it('makes the first player leader and migrates leadership by join order', () => {
    const h = makeHarness();
    h.controller.addPlayer('a', 'Alice');
    h.controller.addPlayer('b', 'Bob');
    h.controller.addPlayer('c', 'Cara');
    expect(h.state.players.get('a')?.isLeader).toBe(true);
    expect(h.state.players.get('b')?.isLeader).toBe(false);
    h.controller.removePlayer('a');
    expect(h.state.players.get('b')?.isLeader).toBe(true);
    expect(h.state.players.get('c')?.isLeader).toBe(false);
  });

  it('sanitizes names', () => {
    const h = makeHarness();
    const p = h.controller.addPlayer('a', '   ');
    expect(p.name).toBe('Player 1');
    const q = h.controller.addPlayer('b', 'x'.repeat(40));
    expect(q.name).toHaveLength(16);
  });

  it('keeps characters unique and un-readies when changing', () => {
    const h = twoPlayers();
    h.controller.selectCharacter('a', 'santa');
    h.controller.setReady('a', true);
    expect(h.state.players.get('a')?.isReady).toBe(true);

    h.controller.selectCharacter('b', 'santa');
    expect(h.state.players.get('b')?.characterId).toBe('');
    expect(h.errors.at(-1)?.message).toContain('Alice');

    h.controller.selectCharacter('a', 'snowman');
    expect(h.state.players.get('a')?.isReady).toBe(false);
    h.controller.selectCharacter('b', 'santa');
    expect(h.state.players.get('b')?.characterId).toBe('santa');
  });

  it('rejects unknown characters and ready without a character', () => {
    const h = twoPlayers();
    h.controller.selectCharacter('a', 'dragon');
    expect(h.state.players.get('a')?.characterId).toBe('');
    h.controller.setReady('a', true);
    expect(h.state.players.get('a')?.isReady).toBe(false);
    expect(h.errors).toHaveLength(2);
  });

  it('restricts leader-only actions', () => {
    const h = twoPlayers();
    h.controller.setMode('b', { kind: 'single', minigameId: 'frosty_tiles' });
    expect(h.state.modeKind).toBe('tournament');
    h.controller.kickPlayer('b', 'a');
    h.controller.disbandParty('b');
    expect(h.kicked).toHaveLength(0);
    expect(h.disbanded.count).toBe(0);
    h.controller.setMode('a', { kind: 'single', minigameId: 'candy_cane_dash' });
    expect(h.state.modeKind).toBe('single');
    expect(h.state.singleMinigameId).toBe('candy_cane_dash');
    h.controller.kickPlayer('a', 'b');
    expect(h.kicked).toEqual([{ sessionId: 'b', reason: expect.any(String) }]);
    expect(h.state.players.has('b')).toBe(false);
    h.controller.disbandParty('a');
    expect(h.disbanded.count).toBe(1);
  });

  it('removes disconnected players immediately when kicked', () => {
    const h = twoPlayers();
    h.controller.markDisconnected('b');
    expect(h.state.players.get('b')?.connected).toBe(false);
    h.controller.kickPlayer('a', 'b');
    expect(h.kicked).toEqual([{ sessionId: 'b', reason: expect.any(String) }]);
    expect(h.state.players.has('b')).toBe(false);
  });

  it('cannot kick yourself', () => {
    const h = twoPlayers();
    h.controller.kickPlayer('a', 'a');
    expect(h.kicked).toHaveLength(0);
  });

  it('transfers leadership to a connected player in the lobby', () => {
    let changes = 0;
    const state = new PartyState();
    const errors: { sessionId: string; message: string }[] = [];
    const controller = new PartyController(state, {
      emit: () => undefined,
      sendError: (sessionId, message) => errors.push({ sessionId, message }),
      kick: () => undefined,
      disband: () => undefined,
      onChange: () => {
        changes += 1;
      },
    });
    controller.addPlayer('a', 'Alice');
    controller.addPlayer('b', 'Bob');
    const before = changes;

    controller.transferLeader('b', 'a');
    expect(state.players.get('a')?.isLeader).toBe(true);
    expect(errors.at(-1)?.message).toMatch(/leader/i);

    controller.transferLeader('a', 'a');
    expect(state.players.get('a')?.isLeader).toBe(true);

    controller.transferLeader('a', 'missing');
    expect(state.players.get('a')?.isLeader).toBe(true);

    controller.markDisconnected('b');
    controller.transferLeader('a', 'b');
    expect(state.players.get('a')?.isLeader).toBe(true);
    expect(errors.at(-1)?.message).toMatch(/reconnecting/i);

    controller.markReconnected('b');
    controller.transferLeader('a', 'b');
    expect(state.players.get('a')?.isLeader).toBe(false);
    expect(state.players.get('b')?.isLeader).toBe(true);
    expect(changes).toBeGreaterThan(before);
  });

  it('refuses leadership transfer outside the lobby', () => {
    const h = twoPlayers();
    startAndGoLive(h, 'a', ['a', 'b']);
    h.controller.transferLeader('a', 'b');
    expect(h.state.players.get('a')?.isLeader).toBe(true);
    expect(h.state.players.get('b')?.isLeader).toBe(false);
    expect(h.errors.at(-1)?.message).toMatch(/lobby/i);
  });

  it('gates starting on characters and ready flags', () => {
    const h = twoPlayers();
    h.controller.startParty('a');
    expect(h.state.phase).toBe('lobby');
    expect(h.errors.at(-1)?.message).toMatch(/character/i);
    h.controller.selectCharacter('a', 'santa');
    h.controller.selectCharacter('b', 'snowman');
    h.controller.setReady('a', true);
    h.controller.startParty('a');
    expect(h.errors.at(-1)?.message).toMatch(/ready/i);
    h.controller.setReady('b', true);
    h.controller.startParty('b');
    expect(h.state.phase).toBe('lobby');
    h.controller.startParty('a');
    expect(h.state.phase).toBe('loading');
  });

  it('refuses joins outside the lobby or when full', () => {
    const h = makeHarness();
    for (let i = 0; i < 4; i += 1) h.controller.addPlayer(`p${i}`, `P${i}`);
    expect(h.controller.canJoin()).toBe(false);
  });
});

describe('round flow', () => {
  it('goes loading → countdown → playing and waits for assets', () => {
    const h = twoPlayers();
    readyUp(h, ['a', 'b']);
    h.controller.startParty('a');
    expect(h.state.phase).toBe('loading');
    h.controller.assetsLoaded('a');
    tickFor(h, 1);
    expect(h.state.phase).toBe('loading');
    h.controller.assetsLoaded('b');
    tickFor(h, SIM_DT * 2);
    expect(h.state.phase).toBe('countdown');
    expect(h.state.players.get('a')?.active).toBe(true);
    tickUntil(h, () => h.state.phase === 'playing', TIMINGS.countdownSeconds + 1);
    expect(h.events.some((e) => e.type === 'go')).toBe(true);
    expect(h.events.filter((e) => e.type === 'countdown').map((e) => (e as { value: number }).value)).toEqual([3, 2, 1]);
  });

  it('times out the loading barrier', () => {
    const h = twoPlayers();
    readyUp(h, ['a', 'b']);
    h.controller.startParty('a');
    tickUntil(h, () => h.state.phase === 'countdown', TIMINGS.loadingTimeoutSeconds + 1);
  });

  it('end game sends everyone back to the lobby and is leader-only', () => {
    const h = twoPlayers();
    startAndGoLive(h, 'a', ['a', 'b']);
    h.controller.endGame('b');
    expect(h.state.phase).toBe('playing');
    expect(h.errors.at(-1)?.message).toMatch(/leader/i);
    h.controller.endGame('a');
    expect(h.state.phase).toBe('lobby');
    expect(h.state.players.get('a')?.isReady).toBe(false);
    expect(h.state.players.get('a')?.characterId).toBe('gingerbread');
    expect(h.state.entities.size).toBe(0);
  });

  it('ignores input outside the playing phase', () => {
    const h = twoPlayers();
    h.controller.handleInput('a', { seq: 1, moveX: 1, moveZ: 0, jump: false, push: false });
    expect(h.state.players.get('a')?.lastInputSeq).toBe(0);
  });
});

describe('pause', () => {
  it('freezes the simulation for everyone and names the pauser', () => {
    const h = twoPlayers();
    startAndGoLive(h, 'a', ['a', 'b']);
    tickFor(h, 0.5);
    const before = h.state.roundElapsed;
    h.controller.pause('b');
    expect(h.state.pause.paused).toBe(true);
    expect(h.state.pause.pausedByName).toBe('Bob');
    tickFor(h, 2);
    expect(h.state.roundElapsed).toBe(before);
    h.controller.handleInput('a', { seq: 9, moveX: 1, moveZ: 0, jump: false, push: false });
    expect(h.state.players.get('a')?.lastInputSeq).not.toBe(9);
  });

  it('only the pauser or the leader can resume, with a 3-2-1', () => {
    const h = makeHarness();
    ['a', 'b', 'c'].forEach((id, i) => h.controller.addPlayer(id, `P${i}`));
    startAndGoLive(h, 'a', ['a', 'b', 'c']);
    h.controller.pause('b');
    h.controller.resume('c');
    expect(h.state.pause.resumeCountdown).toBe(0);
    h.controller.resume('b');
    expect(h.state.pause.resumeCountdown).toBeGreaterThan(0);
    const before = h.state.roundElapsed;
    tickFor(h, TIMINGS.resumeCountdownSeconds - 0.5);
    expect(h.state.pause.paused).toBe(true);
    expect(h.state.roundElapsed).toBe(before);
    tickFor(h, 1);
    expect(h.state.pause.paused).toBe(false);

    h.controller.pause('c');
    h.controller.resume('a'); // leader override
    expect(h.state.pause.resumeCountdown).toBeGreaterThan(0);
  });

  it('applies a cooldown per player and auto-resumes after the max duration', () => {
    const h = twoPlayers();
    startAndGoLive(h, 'a', ['a', 'b']);
    h.controller.pause('b');
    tickFor(h, TIMINGS.pauseMaxSeconds + 0.5);
    expect(h.state.pause.resumeCountdown).toBeGreaterThan(0);
    tickFor(h, TIMINGS.resumeCountdownSeconds + 0.5);
    expect(h.state.pause.paused).toBe(false);
    h.controller.pause('b');
    expect(h.state.pause.paused).toBe(false);
    expect(h.errors.at(-1)?.message).toMatch(/pause again/);
    h.controller.pause('a');
    expect(h.state.pause.paused).toBe(true);
  });

  it('is only allowed during countdown/playing and releases when the pauser leaves', () => {
    const h = twoPlayers();
    h.controller.pause('a');
    expect(h.state.pause.paused).toBe(false);
    startAndGoLive(h, 'a', ['a', 'b']);
    h.controller.pause('b');
    h.controller.removePlayer('b');
    expect(h.state.pause.resumeCountdown).toBeGreaterThan(0);
  });

  it('end game clears a pause', () => {
    const h = twoPlayers();
    startAndGoLive(h, 'a', ['a', 'b']);
    h.controller.pause('b');
    h.controller.endGame('a');
    expect(h.state.pause.paused).toBe(false);
    expect(h.state.phase).toBe('lobby');
  });
});

describe('frosty tiles', () => {
  function startFrosty(h: Harness & { a: string; b: string }): void {
    h.controller.setMode('a', { kind: 'single', minigameId: 'frosty_tiles' });
    startAndGoLive(h, 'a', ['a', 'b']);
  }

  it('shakes then drops random tiles and eventually removes colliders', () => {
    const h = twoPlayers();
    startFrosty(h);
    // Keep both players safe by never letting them move; tiles under them may drop, so just check tiles.
    tickFor(h, FROSTY_TILES.firstDropDelaySeconds + 0.2);
    expect(h.events.some((e) => e.type === 'tile_shake')).toBe(true);
    tickFor(h, FROSTY_TILES.shakeSeconds + 0.2);
    expect(h.events.some((e) => e.type === 'tile_fall')).toBe(true);
    const fallen = h.events.find((e) => e.type === 'tile_fall') as { entityId: string };
    expect(h.state.entities.get(fallen.entityId)?.state).toMatch(/falling|gone/);
    const collider = h.controller.sim.colliders.find((c) => c.id === fallen.entityId);
    expect(collider?.active).toBe(false);
  });

  it('eliminates a fallen player, awards placements and returns to the lobby (single mode)', () => {
    const h = twoPlayers();
    startFrosty(h);
    const body = h.controller.sim.bodies.get('b');
    expect(body).toBeDefined();
    if (body) body.x = 100;
    tickUntil(h, () => h.state.phase === 'round_results', 10);
    const placements = [...h.state.lastPlacements];
    expect(placements[0].startsWith('a:1:4')).toBe(true);
    expect(placements[1].startsWith('b:2:3')).toBe(true);
    expect(h.state.players.get('b')?.active).toBe(false);
    expect(h.events.some((e) => e.type === 'eliminated' && (e as { sessionId: string }).sessionId === 'b')).toBe(true);
    tickFor(h, TIMINGS.roundResultsSeconds + 0.5);
    expect(h.state.phase).toBe('round_results');
    h.controller.returnToLobby('a');
    expect(h.state.phase).toBe('lobby');
  });

  it('never drops the last tile', () => {
    const h = twoPlayers();
    startFrosty(h);
    // Pin both players safely above the void by cloning positions each tick on a protected island.
    for (let i = 0; i < Math.ceil(110 / SIM_DT); i += 1) {
      for (const id of ['a', 'b']) {
        const body = h.controller.sim.bodies.get(id);
        if (body) {
          body.x = 0;
          body.z = 0;
          body.y = Math.max(body.y, 0.5);
          body.vy = 0;
        }
      }
      h.controller.tick(SIM_DT);
      if (h.state.phase !== 'playing') break;
    }
    let remaining = 0;
    h.state.entities.forEach((e) => {
      if (e.state === 'idle') remaining += 1;
    });
    expect(remaining).toBe(1);
  });
});

describe('candy cane dash', () => {
  function startCandy(): Harness {
    const h = makeHarness();
    h.controller.addPlayer('a', 'Alice');
    h.controller.setMode('a', { kind: 'single', minigameId: 'candy_cane_dash' });
    startAndGoLive(h, 'a', ['a']);
    return h;
  }

  it('knocks players down when a sweeper ball hits', () => {
    const h = startCandy();
    const body = h.controller.sim.bodies.get('a');
    expect(body).toBeDefined();
    if (!body) return;
    const cfg = CANDY_SWEEPERS[0];
    const [ball] = sweeperBalls(cfg, h.state.roundElapsed + SIM_DT);
    if (ball.kind === 'sphere') {
      body.x = ball.x;
      body.z = ball.z;
      body.y = 0;
    }
    tickFor(h, SIM_DT * 2);
    expect(h.events.some((e) => e.type === 'knockdown')).toBe(true);
    expect(h.state.players.get('a')?.anim).toMatch(/knocked|getup/);
  });

  it('knocks players down when they run into the sweeper arm or post, not only the balls', () => {
    const cfg = CANDY_SWEEPERS[0];
    for (const offset of [{ x: 0, z: 0.3 }, { x: 0, z: 0 }]) {
      const h = startCandy();
      const body = h.controller.sim.bodies.get('a');
      if (!body) throw new Error('missing body');
      // Midway along the arm (or at the pivot): nowhere near either ball.
      const t = h.state.roundElapsed + SIM_DT;
      const [ball] = sweeperBalls(cfg, t);
      if (ball.kind !== 'sphere') throw new Error('expected sphere');
      const half = offset.x === 0 && offset.z === 0 ? 0 : 0.5;
      body.x = cfg.x + (ball.x - cfg.x) * half;
      body.z = cfg.z + (ball.z - cfg.z) * half;
      body.y = 0;
      tickFor(h, SIM_DT * 2);
      expect(h.events.some((e) => e.type === 'knockdown')).toBe(true);
      expect(h.events.find((e) => e.type === 'knockdown')).toMatchObject({
        source: expect.stringMatching(/sweeper_1_(arm|post|ball_\d)/),
      });
    }
  });

  it('tracks checkpoints and respawns players who fall off', () => {
    const h = startCandy();
    const body = h.controller.sim.bodies.get('a');
    if (!body) throw new Error('missing body');
    body.x = 0;
    body.z = -46.5;
    body.y = 0.3;
    tickFor(h, 0.6);
    expect(h.events.some((e) => e.type === 'checkpoint' && (e as { index: number }).index === 1)).toBe(true);
    body.x = 20;
    body.y = 0;
    tickUntil(h, () => h.events.some((e) => e.type === 'respawn'), 6);
    expect(body.z).toBeCloseTo(-42, 0);
    expect(Math.abs(body.x)).toBeLessThan(1);
  });

  it('records finish order and ends the round', () => {
    const h = startCandy();
    const body = h.controller.sim.bodies.get('a');
    if (!body) throw new Error('missing body');
    body.x = 0;
    body.z = CANDY_CANE_DASH.finishZ - 1;
    body.y = 0.2;
    tickUntil(h, () => h.state.phase === 'round_results', 5);
    expect(h.events.some((e) => e.type === 'finish')).toBe(true);
    expect([...h.state.lastPlacements][0]).toBe('a:1:4');
    expect(h.state.players.get('a')?.progress).toBe(1);
  });
});

describe('tournament', () => {
  it('plays every minigame, sums points and returns to the lobby', () => {
    const h = twoPlayers();
    readyUp(h, ['a', 'b']);
    h.controller.startParty('a');
    expect(h.state.roundCount).toBe(5);
    expect(h.state.currentMinigameId).toBe('frosty_tiles');

    // Round 1: b falls off, a wins.
    ['a', 'b'].forEach((id) => h.controller.assetsLoaded(id));
    tickUntil(h, () => h.state.phase === 'playing', 10);
    const b = h.controller.sim.bodies.get('b');
    if (b) b.x = 100;
    tickUntil(h, () => h.state.phase === 'round_results', 10);
    expect(h.state.scores.get('a')).toBe(4);
    expect(h.state.scores.get('b')).toBe(3);

    // Round 2 starts automatically.
    tickUntil(h, () => h.state.phase === 'loading', TIMINGS.roundResultsSeconds + 1);
    expect(h.state.currentMinigameId).toBe('candy_cane_dash');
    expect(h.state.roundIndex).toBe(1);
    ['a', 'b'].forEach((id) => h.controller.assetsLoaded(id));
    tickUntil(h, () => h.state.phase === 'playing', 10);
    const bodyA = h.controller.sim.bodies.get('a');
    const bodyB = h.controller.sim.bodies.get('b');
    if (bodyB) {
      bodyB.x = 0;
      bodyB.z = CANDY_CANE_DASH.finishZ - 1;
      bodyB.y = 0.2;
    }
    tickFor(h, 0.3);
    if (bodyA) {
      bodyA.x = 0;
      bodyA.z = CANDY_CANE_DASH.finishZ - 1;
      bodyA.y = 0.2;
    }
    tickUntil(h, () => h.state.phase === 'round_results', 5);
    expect(h.state.scores.get('b')).toBe(3 + 4);
    expect(h.state.scores.get('a')).toBe(4 + 3);

    // Round 3: nobody drives, so the grid order decides (a starts ahead of b) when the cap ends it.
    tickUntil(h, () => h.state.phase === 'loading', TIMINGS.roundResultsSeconds + 1);
    expect(h.state.currentMinigameId).toBe('sleigh_race');
    ['a', 'b'].forEach((id) => h.controller.assetsLoaded(id));
    tickUntil(h, () => h.state.phase === 'playing', 10);
    tickUntil(h, () => h.state.phase === 'round_results', RACE.matchCapSeconds + TIMINGS.roundResultsSeconds + 5);
    expect(h.state.scores.get('a')).toBe(4 + 3 + 4);
    expect(h.state.scores.get('b')).toBe(3 + 4 + 3);

    // Round 4: Downhill Sleigh (a finishes first, b finishes second).
    tickUntil(h, () => h.state.phase === 'loading', TIMINGS.roundResultsSeconds + 1);
    expect(h.state.currentMinigameId).toBe('downhill_sleigh');
    expect(h.state.roundIndex).toBe(3);
    ['a', 'b'].forEach((id) => h.controller.assetsLoaded(id));
    tickUntil(h, () => h.state.phase === 'playing', 10);
    const slopeTrack = buildDownhillTrack(getDownhillSlope(DEFAULT_DOWNHILL_SLOPE_ID));
    const finishPt = pointAtDownhill(slopeTrack, slopeTrack.finishS + 2, 0);
    const sledA = h.controller.sim.bodies.get('a') as { x: number; y: number; z: number; trackIndex: number } | undefined;
    const sledB = h.controller.sim.bodies.get('b') as { x: number; y: number; z: number; trackIndex: number } | undefined;
    if (sledA) {
      sledA.x = finishPt.x;
      sledA.y = finishPt.y;
      sledA.z = finishPt.z;
      sledA.trackIndex = -1;
    }
    tickFor(h, 0.2);
    if (sledB) {
      sledB.x = finishPt.x;
      sledB.y = finishPt.y;
      sledB.z = finishPt.z;
      sledB.trackIndex = -1;
    }
    tickUntil(h, () => h.state.phase === 'round_results', TIMINGS.roundResultsSeconds + 5);
    expect(h.state.scores.get('a')).toBe(4 + 3 + 4 + 4);
    expect(h.state.scores.get('b')).toBe(3 + 4 + 3 + 3);

    // Round 5: Feast Square (a eats more than b, timer expires).
    tickUntil(h, () => h.state.phase === 'loading', TIMINGS.roundResultsSeconds + 1);
    expect(h.state.currentMinigameId).toBe('feast_square');
    expect(h.state.roundIndex).toBe(4);
    ['a', 'b'].forEach((id) => h.controller.assetsLoaded(id));
    tickUntil(h, () => h.state.phase === 'playing', 10);
    const feastA = h.controller.sim.bodies.get('a') as { feastScore: number } | undefined;
    const feastB = h.controller.sim.bodies.get('b') as { feastScore: number } | undefined;
    if (feastA) feastA.feastScore = 25;
    if (feastB) feastB.feastScore = 10;
    const feastMap = getFeastMap(DEFAULT_FEAST_MAP_ID);
    tickUntil(h, () => h.state.phase === 'tournament_results', feastMap.matchDurationSeconds + TIMINGS.roundResultsSeconds + 5);
    expect(h.state.scores.get('a')).toBe(4 + 3 + 4 + 4 + 4);
    expect(h.state.scores.get('b')).toBe(3 + 4 + 3 + 3 + 3);
    h.controller.returnToLobby('a');
    expect(h.state.phase).toBe('lobby');
    expect(h.state.scores.size).toBe(0);
  }, 60_000);

  it('plays only the leader-selected minigames in a custom tournament', () => {
    const h = twoPlayers();
    h.controller.setMode(h.a, { kind: 'tournament', minigameIds: ['sleigh_race', 'frosty_tiles'] });
    expect([...h.state.tournamentMinigameIds]).toEqual(['frosty_tiles', 'sleigh_race']);
    // Empty playlist is rejected.
    h.controller.setMode(h.a, { kind: 'tournament', minigameIds: [] });
    expect(h.errors.at(-1)?.message).toMatch(/at least one game/i);
    expect([...h.state.tournamentMinigameIds]).toEqual(['frosty_tiles', 'sleigh_race']);

    startAndGoLive(h, h.a, [h.a, h.b]);
    expect(h.state.roundCount).toBe(2);
    expect(h.state.currentMinigameId).toBe('frosty_tiles');
  });

  it('holds single-game results when auto-retry is off, supports Try Again, and enforces >= 5s auto-loop', () => {
    const h = twoPlayers();
    h.controller.setMode(h.a, { kind: 'single', minigameId: 'frosty_tiles' });
    startAndGoLive(h, h.a, [h.a, h.b]);

    // Eliminate player b to end round immediately.
    const bodyB = h.controller.sim.bodies.get(h.b);
    if (bodyB) bodyB.y = FROSTY_TILES.killY - 2;
    tickUntil(h, () => h.state.phase === 'round_results', 5);
    expect(h.state.autoRetryEnabled).toBe(false);
    expect(h.state.phaseTimer).toBe(0);

    // Waiting longer than the old 7s timer keeps the winner screen open.
    tickFor(h, 10);
    expect(h.state.phase).toBe('round_results');

    // Non-leader cannot trigger tryAgain or setAutoRetry.
    h.controller.tryAgain(h.b);
    h.controller.setAutoRetry(h.b, { enabled: true, delaySeconds: 5 });
    expect(h.state.phase).toBe('round_results');

    // Leader tryAgain immediately restarts the same game.
    h.controller.tryAgain(h.a);
    expect(h.state.phase).toBe('loading');
    expect(h.state.currentMinigameId).toBe('frosty_tiles');

    // Finish again and turn on auto-retry with a value below 5s: server clamps to >= 5s.
    [h.a, h.b].forEach((id) => h.controller.assetsLoaded(id));
    tickUntil(h, () => h.state.phase === 'playing', 10);
    const bodyB2 = h.controller.sim.bodies.get(h.b);
    if (bodyB2) bodyB2.y = FROSTY_TILES.killY - 2;
    tickUntil(h, () => h.state.phase === 'round_results', 5);

    h.controller.setAutoRetry(h.a, { enabled: true, delaySeconds: 1 });
    expect(h.state.autoRetryEnabled).toBe(true);
    expect(h.state.autoRetryDelaySeconds).toBe(TIMINGS.minAutoRetrySeconds);
    expect(h.state.phaseTimer).toBe(TIMINGS.minAutoRetrySeconds);

    // After 4s it is still waiting; after 5s it loops back to loading the same game.
    tickFor(h, 4);
    expect(h.state.phase).toBe('round_results');
    tickFor(h, 2);
    expect(h.state.phase).toBe('loading');
    expect(h.state.currentMinigameId).toBe('frosty_tiles');
  });

  it('tracks green / yellow / red player connection health from pings and drops', () => {
    const h = twoPlayers();
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('healthy');
    h.controller.recordPing(h.a, 400);
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('slow');
    h.controller.recordPing(h.a, 45);
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('healthy');

    // Going stale transitions healthy -> slow -> reconnecting.
    tickFor(h, 5);
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('slow');
    tickFor(h, 4);
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('reconnecting');

    // Disconnect / reconnect immediately updates indicator.
    h.controller.markReconnected(h.a);
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('healthy');
    h.controller.markDisconnected(h.a);
    expect(h.state.players.get(h.a)?.connectionHealth).toBe('reconnecting');
  });

  it('validates leader-only game settings, un-readies players, and accelerates Frosty Tiles in chaos mode', () => {
    const h = twoPlayers();
    readyUp(h, [h.a, h.b]);
    expect(h.state.players.get(h.a)?.isReady).toBe(true);

    // Non-leader cannot change settings.
    h.controller.setGameSetting(h.b, { minigameId: 'frosty_tiles', key: 'dropSpeed', value: 'chaos' });
    expect(h.state.gameSettings.get('frosty_tiles:dropSpeed')).toBeUndefined();
    expect(h.errors.at(-1)?.message).toMatch(/leader/i);

    // Invalid option is rejected.
    h.controller.setGameSetting(h.a, { minigameId: 'frosty_tiles', key: 'dropSpeed', value: 'turbo' });
    expect(h.state.gameSettings.get('frosty_tiles:dropSpeed')).toBeUndefined();

    // Leader sets chaos -> stored & un-readies players.
    h.controller.setGameSetting(h.a, { minigameId: 'frosty_tiles', key: 'dropSpeed', value: 'chaos' });
    expect(h.state.gameSettings.get('frosty_tiles:dropSpeed')).toBe('chaos');
    expect(h.state.players.get(h.a)?.isReady).toBe(false);
    expect(h.state.players.get(h.b)?.isReady).toBe(false);

    // In chaos mode the first tile shakes around 0.8s and falls quickly (vs 3.0s delay in normal).
    h.controller.setMode(h.a, { kind: 'single', minigameId: 'frosty_tiles' });
    startAndGoLive(h, h.a, [h.a, h.b]);
    tickFor(h, 1.0);
    expect(h.events.some((e) => e.type === 'tile_shake')).toBe(true);
    tickFor(h, 0.8);
    expect(h.events.some((e) => e.type === 'tile_fall')).toBe(true);
  });
});
