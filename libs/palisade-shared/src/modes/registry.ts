import type { GameModeId } from '../world';
import type { GameModeCapabilities, GameModeDescriptor } from './types';

/**
 * Authoritative registry of game modes and their capability flags.
 * Both server enforcement (GameRoom) and client UI gating (HUD/lobby) read from here
 * instead of scattering `gameMode === 'survivor'` checks.
 */
export const GAME_MODE_REGISTRY: Readonly<Record<GameModeId, GameModeDescriptor>> = {
  survivor: {
    id: 'survivor',
    label: 'Survivor',
    shortDescription: 'Defend the Medieval Keep against escalating NPC waves.',
    minPlayers: 1,
    capabilities: {
      allowBuilding: true,
      allowStructureRemoval: true,
      allowPvp: false,
      allowPlayerRespawn: true,
      hasWaves: true,
      hasCenterBase: true,
      hasResources: true,
      requireClassSelection: true,
    },
  },
  sandbox: {
    id: 'sandbox',
    label: 'Sandbox',
    shortDescription: 'Open building and skirmish testing with PvP enabled.',
    minPlayers: 1,
    capabilities: {
      allowBuilding: true,
      allowStructureRemoval: true,
      allowPvp: true,
      allowPlayerRespawn: true,
      hasWaves: false,
      hasCenterBase: false,
      hasResources: true,
      requireClassSelection: true,
    },
  },
  duel: {
    id: 'duel',
    label: 'Duel',
    shortDescription: 'King of the Hill 1v1 bouts. Winner defends the crown against the next challenger.',
    minPlayers: 1,
    maxPlayersOverride: 8,
    capabilities: {
      allowBuilding: false,
      allowStructureRemoval: false,
      allowPvp: true,
      allowPlayerRespawn: false,
      hasWaves: false,
      hasCenterBase: false,
      hasResources: false,
      requireClassSelection: true,
    },
  },
};

export const GAME_MODES: readonly GameModeDescriptor[] = Object.values(GAME_MODE_REGISTRY);

export function getGameModeDescriptor(modeId: GameModeId): GameModeDescriptor {
  return GAME_MODE_REGISTRY[modeId];
}

export function getGameModeCapabilities(modeId: GameModeId): GameModeCapabilities {
  return GAME_MODE_REGISTRY[modeId].capabilities;
}
