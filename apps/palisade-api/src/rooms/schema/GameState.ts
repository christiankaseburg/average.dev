import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';
import {
  DEFAULT_CHARACTER_HAIR_COLOR,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  DEFAULT_SUBLIGACULUM_COLOR,
  PLAYER_MAX_HP,
  type CharacterBuildType,
  type DuelPhase,
  type DuelWinReason,
  type GameModeId,
  type NpcAction,
  type NpcRole,
  type PlayerAction,
  type ResourceType,
  type RoomPhase,
  type WavePhase,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';

/**
 * Nested mode-scoped state for Survivor Wave Defense.
 * Keeps wave fields isolated from non-wave modes (Sandbox, future Duel).
 */
export class SurvivorModeState extends Schema {
  @type('uint16') waveNumber = 0;
  @type('string') wavePhase: WavePhase = 'idle';
  @type('uint16') waveTimerSeconds = 0;
  @type('uint16') enemiesRemaining = 0;
  @type('uint16') baseHp = 0;
  @type('uint16') baseMaxHp = 0;
}

export class DuelPlayerStatsSchema extends Schema {
  @type('string') sessionId = '';
  @type('string') name = '';
  @type('uint16') wins = 0;
  @type('uint16') losses = 0;
  @type('uint16') streak = 0;
  @type('uint16') bestStreak = 0;
  @type('uint16') ringOuts = 0;
}

/**
 * Nested mode-scoped state for King of the Hill Duel mode.
 */
export class DuelModeState extends Schema {
  @type('string') duelPhase: DuelPhase = 'idle';
  @type('string') kingSessionId = '';
  @type('string') challengerSessionId = '';
  @type(['string']) queueOrder = new ArraySchema<string>();
  @type('uint16') boutNumber = 0;
  @type('uint16') phaseTimerSeconds = 0;
  @type('uint32') matchElapsedSeconds = 0;
  @type('string') lastWinnerSessionId = '';
  @type('string') lastWinReason: DuelWinReason = '';
  @type({ map: DuelPlayerStatsSchema }) stats = new MapSchema<DuelPlayerStatsSchema>();
}

/**
 * Nested mode-scoped player telemetry and economy state for Tower Defense.
 */
export class TowerDefensePlayerSchema extends Schema {
  @type('string') sessionId = '';
  @type('string') name = '';
  @type('string') color = '';
  @type('int8') sectorIndex = -1;
  @type('uint32') gold = 0;
  @type('uint32') totalGoldEarned = 0;
  @type('uint16') kills = 0;
  @type('uint16') structuresBuilt = 0;
  @type('uint16') baseHp = 0;
  @type('uint16') baseMaxHp = 0;
  @type('boolean') eliminated = false;
  @type('uint16') eliminatedWave = 0;
  @type('string') eliminatedReason = '';
}

/**
 * Nested mode-scoped state for up to 4-player symmetrical Tower Defense.
 */
export class TowerDefenseModeState extends Schema {
  @type('uint16') waveNumber = 0;
  @type('string') wavePhase: WavePhase = 'idle';
  @type('uint16') waveTimerSeconds = 0;
  @type('uint16') enemiesRemaining = 0;
  @type('uint32') matchElapsedSeconds = 0;
  @type('string') winnerSessionId = '';
  @type('string') winnerName = '';
  @type('boolean') spawnGateOpen = false;
  @type({ map: TowerDefensePlayerSchema }) players =
    new MapSchema<TowerDefensePlayerSchema>();
}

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
  @type('string') weaponId: WeaponId = 'weapon_unarmed';
  @type('uint16') hp = PLAYER_MAX_HP;
  @type('uint16') maxHp = PLAYER_MAX_HP;
  @type('boolean') alive = true;
  @type('boolean') spectating = false;
  @type('string') buildType: CharacterBuildType = 'regular';
  @type('string') buildName = 'Default Warrior';
  @type('string') skinTone = DEFAULT_CHARACTER_SKIN_COLOR;
  @type('string') clothColor = DEFAULT_SUBLIGACULUM_COLOR;
  @type('string') hairColor = DEFAULT_CHARACTER_HAIR_COLOR;
  @type('string') hairAssetKey = '';
  @type('string') facialHairAssetKey = '';
  @type('string') helmAssetKey = '';
  @type('string') bodyAssetKey = '';
  @type('string') legsAssetKey = '';
  @type('string') bootsAssetKey = '';
  @type('string') glovesAssetKey = '';
  @type('string') beltAssetKey = '';
  @type('string') capeAssetKey = '';
  @type('string') loadoutWeaponsCsv = '';
  @type('string') specialSkillId = '';
  @type('boolean') ready = false;
  @type('boolean') hasChosenBuild = false;
  @type('uint16') pingMs = 0;
  @type('uint32') lastInputSeq = 0;
  @type('uint16') joinOrder = 0;
  @type('boolean') connected = true;
}

export class StructureSchema extends Schema {
  @type('string') id = '';
  @type('string') structureId = '';
  @type('float32') x = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('string') ownerSessionId = '';
  @type('float64') createdAt = 0;
  @type('uint16') hp = 0;
  @type('uint16') maxHp = 0;
  @type('string') interactionState = '';
  @type('int8') sectorIndex = -1;
  @type('string') accentColor = '';
}

/**
 * Launch-only projectile snapshot: server inserts once on spawn and deletes on impact/expiry.
 * Clients extrapolate ballistic motion locally without 20 Hz coordinate patches.
 */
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
  @type('string') archetypeId = 'training_dummy';
  @type('string') role: NpcRole = 'dummy';
  @type('string') action: NpcAction = 'idle';
  @type('float32') x = 0;
  @type('float32') y = 0.5;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('uint16') hp = PLAYER_MAX_HP;
  @type('uint16') maxHp = PLAYER_MAX_HP;
  @type('boolean') alive = true;
  @type('int8') sectorIndex = -1;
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
export class GameState extends Schema {
  @type('string') gameName = '';
  @type('string') hostSessionId = '';
  @type('string') mapId = DEFAULT_GAME_MAP_ID;
  @type('string') gameMode: GameModeId = DEFAULT_GAME_MODE;
  @type('string') phase: RoomPhase = 'lobby';
  @type('uint16') roundNumber = 1;
  @type(SurvivorModeState) survivor = new SurvivorModeState();
  @type(DuelModeState) duel = new DuelModeState();
  @type(TowerDefenseModeState) towerDefense = new TowerDefenseModeState();
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type({ map: StructureSchema }) structures = new MapSchema<StructureSchema>();
  @type({ map: ResourceNodeSchema }) resources = new MapSchema<ResourceNodeSchema>();
  @type({ map: ProjectileSchema }) projectiles = new MapSchema<ProjectileSchema>();
  @type({ map: NpcSchema }) npcs = new MapSchema<NpcSchema>();
}
