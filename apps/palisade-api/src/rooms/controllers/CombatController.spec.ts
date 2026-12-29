import type { Client } from 'colyseus';
import { describe, expect, it, vi } from 'vitest';
import {
  SERVER_EVENTS,
  WorldCollisionIndex,
  getCoreStructureDefinition,
  getDefaultGameMapDefinition,
  getGameModeCapabilities,
} from '@average.dev/palisade-shared';
import type { GameModeContext, GameModeHandler } from '../../modes';
import { GameState, NpcSchema, PlayerSchema } from '../schema/GameState';
import { BuildingController } from './BuildingController';
import { CombatController } from './CombatController';
import type { RoomRuntimeContext } from './types';

function makeMockClient(sessionId: string): Client {
  return { sessionId, send: vi.fn() } as unknown as Client;
}

describe('CombatController', () => {
  it('writes projectile launch state once, simulates hits via spatial grid, and broadcasts damage', () => {
    const state = new GameState();
    state.phase = 'playing';

    const shooter = new PlayerSchema();
    shooter.sessionId = 'alice';
    shooter.name = 'Alice';
    shooter.buildType = 'regular';
    shooter.weaponStyle = 'bow';
    shooter.weaponId = 'weapon_bow_wood';
    shooter.x = 0;
    shooter.y = 0.5;
    shooter.z = 0;
    shooter.alive = true;
    shooter.hp = 100;
    shooter.maxHp = 100;
    state.players.set('alice', shooter);

    const npc = new NpcSchema();
    npc.id = 'npc_1';
    npc.name = 'Goblin';
    npc.archetypeId = 'npc_raider_goblin';
    npc.role = 'attacker';
    npc.x = 0;
    npc.y = 0.5;
    npc.z = 6;
    npc.hp = 60;
    npc.maxHp = 60;
    npc.alive = true;
    state.npcs.set(npc.id, npc);

    const map = getDefaultGameMapDefinition();
    const collisionIndex = new WorldCollisionIndex(map, [], getCoreStructureDefinition);
    const broadcastEvent = vi.fn();
    const onNpcKilled = vi.fn();
    let simTimeMs = 0;

    const modeHandler: GameModeHandler = {
      modeId: 'survivor',
      capabilities: getGameModeCapabilities('survivor'),
      onRoomCreate: () => undefined,
      onMatchStart: () => undefined,
      onMatchReset: () => undefined,
      step: () => undefined,
      onNpcKilled,
    };

    const runtime: RoomRuntimeContext = {
      get state() {
        return state;
      },
      getClients: () => [],
      getActiveMap: () => map,
      setActiveMap: () => undefined,
      setMaxClients: () => undefined,
      getModeHandler: () => modeHandler,
      setModeHandler: () => undefined,
      getModeContext: () => ({} as GameModeContext),
      getCollisionIndex: () => collisionIndex,
      getSimTimeMs: () => simTimeMs,
      sendEvent: vi.fn(),
      broadcastEvent,
      broadcastSystemMessage: vi.fn(),
      refreshMetadata: vi.fn(),
      disconnectRoom: vi.fn().mockResolvedValue(undefined),
      rebuildMapCollision: vi.fn(),
      syncMapResources: vi.fn(),
      computePlayerSpawn: () => ({ x: 0, y: 0.5, z: 0 }),
      getPlayerSpawnMinRadius: () => 0,
    };

    const building = new BuildingController(runtime);
    const combat = new CombatController(runtime, building);
    combat.initPlayer('alice', 'bow');

    combat.handlePlayerAttack(makeMockClient('alice'), {
      weaponId: 'weapon_bow_wood',
      weaponStyle: 'bow',
      aimYaw: 0,
      aimPitch: 0.05,
    });

    expect(broadcastEvent).toHaveBeenCalledWith(
      SERVER_EVENTS.PLAYER_ATTACK,
      expect.objectContaining({
        sessionId: 'alice',
        weaponId: 'weapon_bow_wood',
        weaponStyle: 'bow',
      })
    );

    // Step through release + flight
    for (let i = 0; i < 20; i += 1) {
      simTimeMs += 50;
      combat.step(0.05, simTimeMs);
    }

    expect(npc.hp).toBeLessThan(60);
    expect(broadcastEvent).toHaveBeenCalledWith(
      SERVER_EVENTS.COMBAT_HIT,
      expect.objectContaining({ attackerId: 'alice', targetId: 'npc_1', targetKind: 'npc' })
    );
    expect(state.projectiles.size).toBe(0);
  });
});
