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
import { GameState, PlayerSchema } from '../schema/GameState';
import { BuildingController } from './BuildingController';
import type { RoomRuntimeContext } from './types';

function makeMockClient(sessionId: string): Client & { send: ReturnType<typeof vi.fn> } {
  return { sessionId, send: vi.fn() } as unknown as Client & { send: ReturnType<typeof vi.fn> };
}

function setupHarness(allowBuilding = true, allowStructureRemoval = true) {
  const state = new GameState();
  const alice = new PlayerSchema();
  alice.sessionId = 'alice';
  alice.name = 'Alice';
  state.players.set('alice', alice);

  const bob = new PlayerSchema();
  bob.sessionId = 'bob';
  bob.name = 'Bob';
  state.players.set('bob', bob);

  const map = getDefaultGameMapDefinition();
  const collisionIndex = new WorldCollisionIndex(map, [], getCoreStructureDefinition);
  const markSpy = vi.spyOn(collisionIndex, 'markStructuresDirty');
  const sendEvent = vi.fn();
  const broadcastEvent = vi.fn();
  const onStructurePlaced = vi.fn();
  const onStructureRemoved = vi.fn();

  const modeHandler: GameModeHandler = {
    modeId: 'sandbox',
    capabilities: {
      ...getGameModeCapabilities('sandbox'),
      allowBuilding,
      allowStructureRemoval,
    },
    onRoomCreate: () => undefined,
    onMatchStart: () => undefined,
    onMatchReset: () => undefined,
    step: () => undefined,
    onStructurePlaced,
    onStructureRemoved,
  };

  const modeContext = {} as GameModeContext;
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
    getModeContext: () => modeContext,
    getCollisionIndex: () => collisionIndex,
    getSimTimeMs: () => 0,
    sendEvent,
    broadcastEvent,
    broadcastSystemMessage: vi.fn(),
    refreshMetadata: vi.fn(),
    disconnectRoom: vi.fn().mockResolvedValue(undefined),
    rebuildMapCollision: vi.fn(),
    syncMapResources: vi.fn(),
    computePlayerSpawn: () => ({ x: 0, y: 0.5, z: 0 }),
    getPlayerSpawnMinRadius: () => 0,
  };

  const controller = new BuildingController(runtime);
  collisionIndex.setStructureSource(
    () => controller.collectStructureSnapshots(),
    getCoreStructureDefinition
  );

  return {
    state,
    controller,
    collisionIndex,
    markSpy,
    sendEvent,
    broadcastEvent,
    onStructurePlaced,
    onStructureRemoved,
  };
}

describe('BuildingController', () => {
  it('enforces capability flags and only invalidates collision index on topology changes', () => {
    const disabled = setupHarness(false, false);
    const aliceClient = makeMockClient('alice');
    disabled.controller.handlePlaceStructures(aliceClient, {
      placements: [{ structureId: 'wood_wall', x: 2.5, z: 2.5, rotationY: 0 }],
    });
    expect(disabled.state.structures.size).toBe(0);
    expect(disabled.sendEvent).toHaveBeenCalledWith(
      aliceClient,
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'disallowed_structure' })
    );

    const h = setupHarness(true, true);
    h.controller.handlePlaceStructures(aliceClient, {
      placements: [{ structureId: 'wood_wall', x: 2.5, z: 2.5, rotationY: 0 }],
    });
    expect(h.state.structures.size).toBe(1);
    expect(h.onStructurePlaced).toHaveBeenCalledTimes(1);
    expect(h.markSpy).toHaveBeenCalledTimes(1);

    const [id] = Array.from(h.state.structures.keys());
    const snap1 = h.controller.collectStructureSnapshots();
    expect(h.controller.collectStructureSnapshots()).toBe(snap1);

    // Non-lethal damage must NOT invalidate collision index
    h.markSpy.mockClear();
    const destroyed = h.controller.damageStructure(id, 10, 'attacker');
    expect(destroyed).toBe(false);
    expect(h.markSpy).not.toHaveBeenCalled();
    expect(h.broadcastEvent).toHaveBeenCalledWith(
      SERVER_EVENTS.STRUCTURE_HIT,
      expect.objectContaining({ structureId: id, damage: 10 })
    );

    // Lethal damage invalidates collision index and notifies modeHandler
    const killed = h.controller.damageStructure(id, 9999, 'attacker');
    expect(killed).toBe(true);
    expect(h.state.structures.size).toBe(0);
    expect(h.markSpy).toHaveBeenCalledTimes(1);
    expect(h.onStructureRemoved).toHaveBeenCalledTimes(1);
    expect(h.broadcastEvent).toHaveBeenCalledWith(
      SERVER_EVENTS.STRUCTURE_DESTROYED,
      expect.objectContaining({ structureId: id })
    );
  });

  it('rejects removal by non-owner and protects center base', () => {
    const h = setupHarness(true, true);
    const aliceClient = makeMockClient('alice');
    const bobClient = makeMockClient('bob');

    h.controller.handlePlaceStructures(aliceClient, {
      placements: [{ structureId: 'wood_wall', x: 2.5, z: 2.5, rotationY: 0 }],
    });
    const wallId = Array.from(h.state.structures.keys())[0];

    h.controller.handleRemoveStructure(bobClient, { structureId: wallId });
    expect(h.state.structures.has(wallId)).toBe(true);
    expect(h.sendEvent).toHaveBeenCalledWith(
      bobClient,
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'not_owner' })
    );

    const keep = h.controller.spawnStructure({
      structureId: 'medieval_keep',
      x: 0.5,
      z: 0.5,
      ownerSessionId: 'alice',
    });
    if (!keep) {
      throw new Error('Expected medieval_keep to spawn');
    }
    h.controller.handleRemoveStructure(aliceClient, { structureId: keep.id });
    expect(h.state.structures.has(keep.id)).toBe(true);
  });
});
