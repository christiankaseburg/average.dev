import { MAP_GAME_LIMITS } from './limits';
import { getMapObjectDefinition } from './objectCatalog';
import { isGameModeId, type MapDefinition, type MapValidationResult } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateGroundSpec(raw: unknown, playableSize: number, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push('ground must be an object.');
    return;
  }
  const kind = raw.kind;
  if (kind !== 'uv_grid' && kind !== 'painted_terrain' && kind !== 'floating_island') {
    errors.push('ground.kind must be "uv_grid", "painted_terrain", or "floating_island".');
    return;
  }
  if (!isFiniteNumber(raw.outerMargin) || raw.outerMargin < 0 || raw.outerMargin > MAP_GAME_LIMITS.maxVisualOuterMargin) {
    errors.push(`ground.outerMargin must be between 0 and ${MAP_GAME_LIMITS.maxVisualOuterMargin}.`);
  }
  if (kind === 'floating_island') {
    if (typeof raw.islandAssetKey !== 'string' || raw.islandAssetKey.trim().length === 0) {
      errors.push('ground.islandAssetKey must be a non-empty string for floating_island maps.');
    }
    return;
  }
  if (kind !== 'painted_terrain') {
    return;
  }
  const cellSize = raw.terrainCellSize;
  if (!isFiniteNumber(cellSize) || cellSize <= 0 || playableSize % cellSize !== 0) {
    errors.push('ground.terrainCellSize must evenly divide playableSize.');
    return;
  }
  const expectedDim = playableSize / cellSize;
  if (!Array.isArray(raw.rows) || raw.rows.length !== expectedDim) {
    errors.push(`ground.rows must contain exactly ${expectedDim} rows.`);
    return;
  }
  if (!isRecord(raw.palette) || Object.keys(raw.palette).length === 0) {
    errors.push('ground.palette must define at least one terrain brush entry.');
    return;
  }
  const palette = raw.palette;
  for (let r = 0; r < raw.rows.length; r += 1) {
    const row = raw.rows[r];
    if (typeof row !== 'string' || row.length !== expectedDim) {
      errors.push(`ground.rows[${r}] must be a string of length ${expectedDim}.`);
      return;
    }
    for (let c = 0; c < row.length; c += 1) {
      if (!Object.prototype.hasOwnProperty.call(palette, row[c])) {
        errors.push(`ground.rows[${r}][${c}] references unknown palette key "${row[c]}".`);
        return;
      }
    }
  }
}

function validateMapEntities(
  props: unknown,
  resources: unknown,
  errors: string[]
): void {
  if (!Array.isArray(props)) {
    errors.push('props must be an array.');
    return;
  }
  if (!Array.isArray(resources)) {
    errors.push('resources must be an array.');
    return;
  }
  if (props.length + resources.length > MAP_GAME_LIMITS.maxInstancedMapProps) {
    errors.push(
      `Combined props (${props.length}) + resources (${resources.length}) exceeds maxInstancedMapProps (${MAP_GAME_LIMITS.maxInstancedMapProps}).`
    );
  }
  for (let i = 0; i < props.length; i += 1) {
    const entry = props[i];
    if (!isRecord(entry) || typeof entry.objectId !== 'string' || !getMapObjectDefinition(entry.objectId)) {
      errors.push(`props[${i}].objectId is missing or unknown.`);
      break;
    }
    if (!isFiniteNumber(entry.x) || !isFiniteNumber(entry.z) || !isFiniteNumber(entry.scale) || entry.scale <= 0) {
      errors.push(`props[${i}] has invalid transform coordinates or scale.`);
      break;
    }
  }
  for (let i = 0; i < resources.length; i += 1) {
    const entry = resources[i];
    if (!isRecord(entry) || typeof entry.objectId !== 'string' || !getMapObjectDefinition(entry.objectId)) {
      errors.push(`resources[${i}].objectId is missing or unknown.`);
      break;
    }
    if (entry.resourceType !== 'wood' && entry.resourceType !== 'stone') {
      errors.push(`resources[${i}].resourceType must be "wood" or "stone".`);
      break;
    }
    if (!isFiniteNumber(entry.maxAmount) || entry.maxAmount <= 0) {
      errors.push(`resources[${i}].maxAmount must be a positive number.`);
      break;
    }
  }
}

/**
 * Validates an untrusted MapDefinition JSON object against schema rules and MAP_GAME_LIMITS.
 * Used for unit tests and future Map Builder imports.
 */
export function validateMapDefinition(raw: unknown): MapValidationResult {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return { valid: false, errors: ['Map definition must be an object.'] };
  }
  if (raw.version !== 1) {
    errors.push('version must equal 1.');
  }
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    errors.push('id must be a non-empty string.');
  }
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
    errors.push('name must be a non-empty string.');
  }

  const playableSize = raw.playableSize;
  if (
    !isFiniteNumber(playableSize) ||
    !Number.isInteger(playableSize) ||
    playableSize % 2 !== 0 ||
    playableSize < MAP_GAME_LIMITS.minMapSize ||
    playableSize > MAP_GAME_LIMITS.maxMapSize
  ) {
    errors.push(
      `playableSize must be an even integer between ${MAP_GAME_LIMITS.minMapSize} and ${MAP_GAME_LIMITS.maxMapSize}.`
    );
  }

  if (
    !isFiniteNumber(raw.maxPlayers) ||
    raw.maxPlayers < 1 ||
    raw.maxPlayers > MAP_GAME_LIMITS.hardMaxPlayers
  ) {
    errors.push(`maxPlayers must be between 1 and ${MAP_GAME_LIMITS.hardMaxPlayers}.`);
  }

  if (
    !isFiniteNumber(raw.recommendedMaxNpcs) ||
    raw.recommendedMaxNpcs < 0 ||
    raw.recommendedMaxNpcs > MAP_GAME_LIMITS.hardMaxActiveNpcs
  ) {
    errors.push(`recommendedMaxNpcs must be between 0 and ${MAP_GAME_LIMITS.hardMaxActiveNpcs}.`);
  }

  if (!Array.isArray(raw.supportedModes) || raw.supportedModes.length === 0 || !raw.supportedModes.every(isGameModeId)) {
    errors.push('supportedModes must be a non-empty array of valid GameModeId values.');
  }
  if (!isGameModeId(raw.defaultGameMode)) {
    errors.push('defaultGameMode must be a valid GameModeId.');
  }

  if (isFiniteNumber(playableSize)) {
    validateGroundSpec(raw.ground, playableSize, errors);
  }
  validateMapEntities(raw.props, raw.resources, errors);
  if (raw.sectors !== undefined) {
    if (!Array.isArray(raw.sectors) || raw.sectors.length === 0) {
      errors.push('sectors must be a non-empty array when provided.');
    } else {
      for (let i = 0; i < raw.sectors.length; i += 1) {
        const s = raw.sectors[i];
        if (
          !isRecord(s) ||
          !isFiniteNumber(s.sectorIndex) ||
          !isRecord(s.playableBounds) ||
          !isRecord(s.buildBounds) ||
          !isRecord(s.playerSpawn) ||
          !isRecord(s.objectivePos) ||
          !isRecord(s.spawnGatewayPos) ||
          !isRecord(s.monsterSpawnPos)
        ) {
          errors.push(`sectors[${i}] is missing required bounds or spawn fields.`);
          break;
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Parses and validates a JSON string containing a v1 MapDefinition.
 */
export function parseMapDefinitionJson(jsonText: string): MapDefinition {
  const parsed: unknown = JSON.parse(jsonText);
  const result = validateMapDefinition(parsed);
  if (!result.valid) {
    throw new Error(`Invalid map definition: ${result.errors.join(' ')}`);
  }
  return parsed as MapDefinition;
}
