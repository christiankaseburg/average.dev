import { describe, expect, it, vi } from 'vitest';
import {
  PLAYER_BOX_CONFIG,
  PLAYER_MAX_HP,
  getMapDefinition,
  type Vec3,
} from '@average.dev/palisade-shared';
import {
  DUEL_BOUT_DURATION_SECONDS,
  DUEL_BOUT_END_SECONDS,
  DUEL_COUNTDOWN_SECONDS,
  DUEL_SPAWN_OFFSET_X,
  DuelMode,
} from './DuelMode';
import type { GameModeContext } from './GameModeHandler';
import { GameState, PlayerSchema } from '../rooms/schema/GameState';

function makePlayer(sessionId: string, name: string, joinOrder: number): PlayerSchema {
  const p = new PlayerSchema();
  p.sessionId = sessionId;
  p.name = name;
  p.joinOrder = joinOrder;
  p.hasChosenBuild = true;
  p.ready = true;
  p.alive = true;
  p.hp = PLAYER_MAX_HP;
  p.maxHp = PLAYER_MAX_HP;
  p.y = PLAYER_BOX_CONFIG.yOffset;
  return p;
}

function createDuelContext() {
  const state = new GameState();
  state.gameMode = 'duel';
  state.phase = 'playing';
  state.mapId = 'duel_arena_sky_ruins';
  const map = getMapDefinition('duel_arena_sky_ruins')!;
  const messages: string[] = [];

  const ctx: GameModeContext = {
    state,
    map,
    syncMapResources: vi.fn(),
    broadcastSystemMessage: (text) => messages.push(text),
    broadcastEvent: vi.fn(),
    spawnStructure: () => null,
    damageStructure: () => false,
    spawnNpc: () => null,
    removeNpc: vi.fn(),
    spawnProjectile: vi.fn(),
    damagePlayer: vi.fn(),
    resetFighterForBout: (sessionId: string, spawn: Vec3, rotationY: number) => {
      const p = state.players.get(sessionId);
      if (!p) return;
      p.x = spawn.x;
      p.y = spawn.y;
      p.z = spawn.z;
      p.rotationY = rotationY;
      p.hp = p.maxHp;
      p.alive = true;
      p.spectating = false;
      p.action = 'idle';
    },
    setPlayerSpectating: (sessionId: string, spectating: boolean) => {
      const p = state.players.get(sessionId);
      if (p) p.spectating = spectating;
    },
    clearCombatTransientState: vi.fn(),
    getStructureColliders: () => [],
    getMapCollision: () => ({
      movementBoxes: [],
      movementCircles: [],
      projectileBoxes: [],
      buildBlockerRanges: [],
    }),
    collectStructureSnapshots: () => [],
  };

  return { state, ctx, messages };
}

describe('DuelMode', () => {
  it('starts party leader vs next player facing each other and spectates the queue', () => {
    const mode = new DuelMode();
    const { state, ctx } = createDuelContext();
    const p1 = makePlayer('p1', 'Leader', 0);
    const p2 = makePlayer('p2', 'GuestA', 1);
    const p3 = makePlayer('p3', 'GuestB', 2);
    state.players.set(p2.sessionId, p2);
    state.players.set(p1.sessionId, p1);
    state.players.set(p3.sessionId, p3);
    state.hostSessionId = 'p1';

    mode.onArenaReady(ctx);

    expect(state.duel.duelPhase).toBe('countdown');
    expect(state.duel.boutNumber).toBe(1);
    expect(state.duel.kingSessionId).toBe('p1');
    expect(state.duel.challengerSessionId).toBe('p2');
    expect(Array.from(state.duel.queueOrder)).toEqual(['p3']);
    expect(p1.x).toBeCloseTo(-DUEL_SPAWN_OFFSET_X);
    expect(p1.rotationY).toBeCloseTo(Math.PI / 2);
    expect(p2.x).toBeCloseTo(DUEL_SPAWN_OFFSET_X);
    expect(p2.rotationY).toBeCloseTo(-Math.PI / 2);
    expect(p1.spectating).toBe(false);
    expect(p2.spectating).toBe(false);
    expect(p3.spectating).toBe(true);
    expect(mode.canPlayerMove(ctx, 'p1')).toBe(false);
    expect(mode.canPlayerAttack(ctx, 'p1')).toBe(false);

    // Countdown expires -> fighting
    mode.step(ctx, DUEL_COUNTDOWN_SECONDS + 0.05, 3000);
    expect(state.duel.duelPhase).toBe('fighting');
    expect(state.duel.phaseTimerSeconds).toBe(DUEL_BOUT_DURATION_SECONDS);
    expect(mode.canPlayerMove(ctx, 'p1')).toBe(true);
    expect(mode.canPlayerAttack(ctx, 'p1')).toBe(true);
    expect(mode.canPlayerAttack(ctx, 'p3')).toBe(false);
  });

  it('rotates winner as King, moves loser to back of queue, and restores 100% HP each bout', () => {
    const mode = new DuelMode();
    const { state, ctx } = createDuelContext();
    const p1 = makePlayer('p1', 'Alice', 0);
    const p2 = makePlayer('p2', 'Bob', 1);
    const p3 = makePlayer('p3', 'Carol', 2);
    state.players.set('p1', p1);
    state.players.set('p2', p2);
    state.players.set('p3', p3);
    state.hostSessionId = 'p1';

    mode.onArenaReady(ctx);
    mode.step(ctx, DUEL_COUNTDOWN_SECONDS + 0.1, 3100);

    // Bob takes damage and Alice wins by ring-out
    p2.hp = 40;
    p1.y = ctx.map.voidFall!.killY - 1;
    mode.onPlayerEliminated(ctx, 'p1', 'p2');

    expect(state.duel.duelPhase).toBe('bout_end');
    expect(state.duel.lastWinnerSessionId).toBe('p2');
    expect(state.duel.lastWinReason).toBe('ring_out');
    expect(state.duel.kingSessionId).toBe('p2');
    expect(Array.from(state.duel.queueOrder)).toEqual(['p3', 'p1']);
    expect(state.duel.stats.get('p2')!.wins).toBe(1);
    expect(state.duel.stats.get('p2')!.ringOuts).toBe(1);
    expect(state.duel.stats.get('p1')!.losses).toBe(1);

    // Advance past bout_end -> Bout #2 Bob vs Carol with full HP restored
    mode.step(ctx, DUEL_BOUT_END_SECONDS + 0.1, 7000);
    expect(state.duel.duelPhase).toBe('countdown');
    expect(state.duel.boutNumber).toBe(2);
    expect(state.duel.kingSessionId).toBe('p2');
    expect(state.duel.challengerSessionId).toBe('p3');
    expect(Array.from(state.duel.queueOrder)).toEqual(['p1']);
    expect(p2.hp).toBe(PLAYER_MAX_HP);
    expect(p3.hp).toBe(PLAYER_MAX_HP);
    expect(p1.spectating).toBe(true);
  });

  it('handles timeout tie-breaker favoring King and solo free-roam until challenger joins', () => {
    const mode = new DuelMode();
    const { state, ctx } = createDuelContext();
    const p1 = makePlayer('p1', 'Solo', 0);
    state.players.set('p1', p1);
    state.hostSessionId = 'p1';

    mode.onArenaReady(ctx);
    expect(state.duel.duelPhase).toBe('waiting_for_challenger');
    expect(mode.canPlayerMove(ctx, 'p1')).toBe(true);
    expect(mode.canPlayerAttack(ctx, 'p1')).toBe(true);

    // Solo player falls off arena -> respawned in free-roam
    p1.hp = 0;
    p1.alive = false;
    mode.onPlayerEliminated(ctx, 'p1', 'void');
    expect(p1.alive).toBe(true);
    expect(p1.hp).toBe(PLAYER_MAX_HP);
    expect(state.duel.duelPhase).toBe('waiting_for_challenger');

    // Challenger arrives -> auto-starts bout
    const p2 = makePlayer('p2', 'Rival', 1);
    state.players.set('p2', p2);
    mode.onPlayerReadyInMatch(ctx, p2);
    expect(state.duel.duelPhase).toBe('countdown');
    expect(state.duel.boutNumber).toBe(1);

    // Advance to fighting, keep HP tied -> timeout awards King
    mode.step(ctx, DUEL_COUNTDOWN_SECONDS + 0.1, 3100);
    p1.hp = 55;
    p2.hp = 55;
    mode.step(ctx, DUEL_BOUT_DURATION_SECONDS + 0.1, 95000);
    expect(state.duel.duelPhase).toBe('bout_end');
    expect(state.duel.lastWinnerSessionId).toBe('p1');
    expect(state.duel.lastWinReason).toBe('timeout');

    // Rival leaves -> after bout_end, Solo returns to free-roam
    state.players.delete('p2');
    mode.onPlayerLeave(ctx, 'p2');
    mode.step(ctx, DUEL_BOUT_END_SECONDS + 0.1, 100000);
    expect(state.duel.duelPhase).toBe('waiting_for_challenger');
    expect(state.duel.kingSessionId).toBe('p1');
  });

  it('awards forfeit win when an active fighter disconnects', () => {
    const mode = new DuelMode();
    const { state, ctx } = createDuelContext();
    const p1 = makePlayer('p1', 'King', 0);
    const p2 = makePlayer('p2', 'Challenger', 1);
    state.players.set('p1', p1);
    state.players.set('p2', p2);
    state.hostSessionId = 'p1';

    mode.onArenaReady(ctx);
    mode.step(ctx, DUEL_COUNTDOWN_SECONDS + 0.1, 3100);

    state.players.delete('p1');
    mode.onPlayerLeave(ctx, 'p1');
    expect(state.duel.duelPhase).toBe('bout_end');
    expect(state.duel.lastWinnerSessionId).toBe('p2');
    expect(state.duel.lastWinReason).toBe('forfeit');
  });
});
