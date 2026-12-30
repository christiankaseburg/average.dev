import duelArenaShatteredSanctumJson from './data/duel_arena_shattered_sanctum.map.json';
import duelArenaSkyRuinsJson from './data/duel_arena_sky_ruins.map.json';
import greekWildernessJson from './data/greek_wilderness.map.json';
import quadrantCitadelJson from './data/quadrant_citadel.map.json';
import uvPlaygroundJson from './data/uv_playground.map.json';
import { DEFAULT_GAME_MAP_ID, PLAYGROUND_DEFAULT_MAP_ID } from './limits';
import { getMapObjectDefinition } from './objectCatalog';
import type { GameModeId } from '../world';
import type { MapDefinition, MapSummary, ResourceNodeSnapshot } from './types';

const UV_PLAYGROUND_MAP = uvPlaygroundJson as unknown as MapDefinition;
const GREEK_WILDERNESS_MAP = greekWildernessJson as unknown as MapDefinition;
const QUADRANT_CITADEL_MAP = quadrantCitadelJson as unknown as MapDefinition;
const DUEL_ARENA_SKY_RUINS_MAP = duelArenaSkyRuinsJson as unknown as MapDefinition;
const DUEL_ARENA_SHATTERED_SANCTUM_MAP =
  duelArenaShatteredSanctumJson as unknown as MapDefinition;

export const MAP_CATALOG: readonly MapDefinition[] = [
  GREEK_WILDERNESS_MAP,
  QUADRANT_CITADEL_MAP,
  DUEL_ARENA_SKY_RUINS_MAP,
  DUEL_ARENA_SHATTERED_SANCTUM_MAP,
  UV_PLAYGROUND_MAP,
];

export const PLAYABLE_GAME_MAPS: readonly MapDefinition[] = MAP_CATALOG.filter(
  (map) =>
    map.supportedModes.includes('survivor') ||
    map.supportedModes.includes('duel') ||
    map.supportedModes.includes('tower_defense')
);

export function getMapsForGameMode(modeId: GameModeId): readonly MapDefinition[] {
  return MAP_CATALOG.filter((map) => map.supportedModes.includes(modeId));
}

export const MAP_REGISTRY: Readonly<Record<string, MapDefinition>> = Object.fromEntries(
  MAP_CATALOG.map((map) => [map.id, map])
);

export function getMapDefinition(id: string | undefined): MapDefinition | undefined {
  if (!id || !Object.prototype.hasOwnProperty.call(MAP_REGISTRY, id)) {
    return undefined;
  }
  return MAP_REGISTRY[id];
}

export function getDefaultGameMapDefinition(): MapDefinition {
  return MAP_REGISTRY[DEFAULT_GAME_MAP_ID] ?? GREEK_WILDERNESS_MAP;
}

export function getPlaygroundDefaultMapDefinition(): MapDefinition {
  return MAP_REGISTRY[PLAYGROUND_DEFAULT_MAP_ID] ?? UV_PLAYGROUND_MAP;
}

export function isKnownMapId(id: unknown): id is string {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(MAP_REGISTRY, id);
}

/**
 * Computes deduplicated asset keys required to render every prop, resource node,
 * and depleted resource visual variant referenced by a map.
 */
export function getRequiredMapAssetKeys(map: MapDefinition): string[] {
  const keys = new Set<string>();
  if (map.ground.islandAssetKey) {
    keys.add(map.ground.islandAssetKey);
  }
  if (map.ground.floatingRocks?.assetKey) {
    keys.add(map.ground.floatingRocks.assetKey);
  }
  for (const prop of map.props) {
    const def = getMapObjectDefinition(prop.objectId);
    if (def) {
      keys.add(def.assetKey);
    }
  }
  for (const res of map.resources) {
    const def = getMapObjectDefinition(res.objectId);
    if (!def) {
      continue;
    }
    keys.add(def.assetKey);
    if (def.depletedObjectId) {
      const depletedDef = getMapObjectDefinition(def.depletedObjectId);
      if (depletedDef) {
        keys.add(depletedDef.assetKey);
      }
    }
  }
  return Array.from(keys);
}

export function createInitialResourceSnapshots(map: MapDefinition): ResourceNodeSnapshot[] {
  return map.resources.map((res) => ({
    id: res.id,
    resourceType: res.resourceType,
    objectId: res.objectId,
    x: res.x,
    z: res.z,
    rotationY: res.rotationY,
    scale: res.scale,
    remaining: res.maxAmount,
    maxAmount: res.maxAmount,
  }));
}

export function toMapSummary(map: MapDefinition): MapSummary {
  return {
    id: map.id,
    name: map.name,
    description: map.description,
    theme: map.theme,
    playableSize: map.playableSize,
    maxPlayers: map.maxPlayers,
    recommendedMaxNpcs: map.recommendedMaxNpcs,
    supportedModes: map.supportedModes,
    defaultGameMode: map.defaultGameMode,
  };
}
