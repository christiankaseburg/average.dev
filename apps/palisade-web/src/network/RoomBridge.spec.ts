import type { Room } from '@colyseus/sdk';
import { describe, expect, it, vi } from 'vitest';
import { RoomBridge, buildRosterSignature, type RawPalisadeState } from './RoomBridge';

function makeRoom(state: RawPalisadeState, sessionId = 'p1'): Room {
  return { sessionId, state } as unknown as Room;
}

describe('RoomBridge', () => {
  it('excludes ping jitter from roster signatures while notifying leaf ping and wave micro-stores', () => {
    const bridge = new RoomBridge();
    const dispatchViewport = vi.fn();
    const onRosterSynced = vi.fn();
    const onStructuresSynced = vi.fn();
    const onResourcesSynced = vi.fn();
    const onWavePhaseChanged = vi.fn();
    const callbacks = {
      dispatchViewport,
      onRosterSynced,
      onStructuresSynced,
      onResourcesSynced,
      onWavePhaseChanged,
    };

    const state: RawPalisadeState = {
      gameName: 'Outpost',
      hostSessionId: 'p1',
      mapId: 'greek_wilderness',
      gameMode: 'survivor',
      phase: 'playing',
      roundNumber: 1,
      survivor: {
        waveNumber: 1,
        wavePhase: 'prep',
        waveTimerSeconds: 15,
        enemiesRemaining: 0,
        baseHp: 500,
        baseMaxHp: 500,
      },
      players: [
        {
          sessionId: 'p1',
          name: 'Alice',
          color: '#2F855A',
          buildType: 'regular',
          weaponId: 'weapon_bow_fire',
          hp: 100,
          maxHp: 100,
          alive: true,
          ready: true,
          hasChosenBuild: true,
          pingMs: 32,
          joinOrder: 0,
        },
      ],
    };

    const waveListener = vi.fn();
    const pingListener = vi.fn();
    const unsubWave = bridge.subscribeWave(waveListener);
    const unsubPing = bridge.subscribePing(pingListener);

    bridge.sync(makeRoom(state), true, callbacks);
    expect(onRosterSynced).toHaveBeenCalledTimes(1);
    expect(waveListener).toHaveBeenCalledTimes(1);
    expect(pingListener).toHaveBeenCalledTimes(1);
    expect(bridge.getPingSnapshot().pingMs).toBe(32);
    expect(bridge.getWaveSnapshot().waveTimerSeconds).toBe(15);

    // Ping jitter + 1s wave countdown tick should NOT trigger onRosterSynced or onWavePhaseChanged
    onRosterSynced.mockClear();
    onWavePhaseChanged.mockClear();
    waveListener.mockClear();
    pingListener.mockClear();

    (state.players as Array<Record<string, unknown>>)[0].pingMs = 140;
    state.survivor!.waveTimerSeconds = 14;
    bridge.sync(makeRoom(state), false, callbacks);

    expect(onRosterSynced).not.toHaveBeenCalled();
    expect(onWavePhaseChanged).not.toHaveBeenCalled();
    expect(waveListener).toHaveBeenCalledTimes(1);
    expect(pingListener).toHaveBeenCalledTimes(1);
    expect(bridge.getPingSnapshot().connectionQuality).toBe('fair');
    expect(bridge.getWaveSnapshot().waveTimerSeconds).toBe(14);

    // Snapshot references remain stable when unchanged
    const waveSnapA = bridge.getWaveSnapshot();
    const pingSnapA = bridge.getPingSnapshot();
    bridge.sync(makeRoom(state), false, callbacks);
    expect(bridge.getWaveSnapshot()).toBe(waveSnapA);
    expect(bridge.getPingSnapshot()).toBe(pingSnapA);

    unsubWave();
    unsubPing();
  });

  it('produces identical roster signatures regardless of pingMs changes', () => {
    const base = {
      sessionId: 'p1',
      name: 'Alice',
      color: '#2F855A',
      x: 0,
      y: 0.5,
      z: 0,
      rotationY: 0,
      vx: 0,
      vz: 0,
      action: 'idle' as const,
      weaponStyle: 'unarmed' as const,
      weaponId: 'weapon_unarmed' as const,
      hp: 100,
      maxHp: 100,
      alive: true,
      buildType: 'regular' as const,
      ready: false,
      hasChosenBuild: false,
      pingMs: 20,
      connectionQuality: 'good' as const,
      lastInputSeq: 0,
      joinOrder: 0,
      connected: true,
    };
    const sig1 = buildRosterSignature('Game', 'lobby', 'p1', 'map', 'survivor', [base]);
    const sig2 = buildRosterSignature('Game', 'lobby', 'p1', 'map', 'survivor', [
      { ...base, pingMs: 250, connectionQuality: 'poor' },
    ]);
    expect(sig1).toBe(sig2);
  });
});
