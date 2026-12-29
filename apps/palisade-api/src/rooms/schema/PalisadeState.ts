import { MapSchema, Schema, type } from '@colyseus/schema';
import {
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  MAP_GAME_LIMITS,
  PLAYER_MAX_HP,
  type CharacterBuildType,
  type ConnectionQuality,
  type GameModeId,
  type NpcAction,
  type NpcRole,
  type PlayerAction,
  type ResourceType,
  type RoomPhase,
  type WavePhase,
  type WeaponStyle,
} from '@average.dev/palisade-shared';

export class PlayerSchema extends Schema {
  @type('string') sessionId = '';
  @type('string') name = '';
  @type('string') color = '';
  @type('float32') x = 0;
  @type('float32') y = 0.5;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('float32') vx = 0;
  @type('float32') vz = 0;
  @type('string') action: PlayerAction = 'idle';
  @type('string') weaponStyle: WeaponStyle = 'unarmed';
  @type('uint8') hp = PLAYER_MAX_HP;
  @type('uint8') maxHp = PLAYER_MAX_HP;
  @type('boolean') alive = true;
  @type('string') buildType: CharacterBuildType = 'regular';
  @type('boolean') ready = false;
  @type('boolean') hasChosenBuild = false;
  @type('string') selectedProjectileId = 'wood_arrow';
  @type('uint16') pingMs = 0;
  @type('string') connectionQuality: ConnectionQuality = 'good';
  @type('uint32') lastInputSeq = 0;
  @type('uint16') joinOrder = 0;
  @type('boolean') connected = true;
}

export class StructureSchema extends Schema {
  @type('string') id = '';
  @type('string') structureId = '';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('string') ownerSessionId = '';
  @type('float64') createdAt = 0;
  @type('uint16') hp = 0;
  @type('uint16') maxHp = 0;
  @type('string') interactionState = '';
}

export class ProjectileSchema extends Schema {
  @type('string') id = '';
  @type('string') definitionId = '';
  @type('string') ownerId = '';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') vx = 0;
  @type('float32') vy = 0;
  @type('float32') vz = 0;
  @type('float64') createdAtMs = 0;
}

export class NpcSchema extends Schema {
  @type('string') id = '';
  @type('string') name = '';
  @type('string') kind: 'training_dummy' | 'npc' = 'npc';
  @type('string') archetypeId = 'training_dummy';
  @type('string') role: NpcRole = 'dummy';
  @type('string') action: NpcAction = 'idle';
  @type('string') targetId = '';
  @type('boolean') isBoss = false;
  @type('float32') x = 0;
  @type('float32') y = 0.5;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('uint16') hp = PLAYER_MAX_HP;
  @type('uint16') maxHp = PLAYER_MAX_HP;
  @type('boolean') alive = true;
}

export class ResourceNodeSchema extends Schema {
  @type('string') id = '';
  @type('string') resourceType: ResourceType = 'wood';
  @type('string') objectId = '';
  @type('float32') x = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('float32') scale = 1;
  @type('uint16') remaining = 0;
  @type('uint16') maxAmount = 0;
}

/**
 * Authoritative room state synced via Colyseus deltas.
 */
export class PalisadeState extends Schema {
  @type('string') gameName = '';
  @type('string') hostSessionId = '';
  @type('string') mapId = DEFAULT_GAME_MAP_ID;
  @type('string') gameMode: GameModeId = DEFAULT_GAME_MODE;
  @type('uint16') mapSize: number = MAP_GAME_LIMITS.defaultSurvivorMapSize;
  @type('string') phase: RoomPhase = 'lobby';
  @type('uint16') roundNumber = 1;
  @type('uint16') waveNumber = 0;
  @type('string') wavePhase: WavePhase = 'idle';
  @type('float32') waveTimerSeconds = 0;
  @type('uint16') enemiesRemaining = 0;
  @type('uint16') baseHp = 0;
  @type('uint16') baseMaxHp = 0;
  @type('float64') createdAt = 0;
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type({ map: StructureSchema }) structures = new MapSchema<StructureSchema>();
  @type({ map: ResourceNodeSchema }) resources = new MapSchema<ResourceNodeSchema>();
  @type({ map: ProjectileSchema }) projectiles = new MapSchema<ProjectileSchema>();
  @type({ map: NpcSchema }) npcs = new MapSchema<NpcSchema>();
}
