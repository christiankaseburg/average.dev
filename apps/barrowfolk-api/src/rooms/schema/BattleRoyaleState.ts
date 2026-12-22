import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';
import {
  DEFAULT_GAME_TYPE,
  GAME_CONSTANTS,
  createDefaultLoadout,
  type ArenaItemKind,
  type GameType,
  type MatchPhase,
  type NpcAction,
  type NpcTargetKind,
  type NpcType,
  type PickupVisualType,
  type PlayerAction,
  type ProjectileKind,
  type ResourceType,
  type WavePhase,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

export class EquipmentState extends Schema {
  @type('boolean') quiver = false;
  @type('boolean') helm = false;
  @type('boolean') cape = false;
  @type('boolean') bodyArmor = false;
  @type('boolean') legArmor = false;
  @type('boolean') shirt = true;
  @type('boolean') pants = true;
  @type('boolean') shoes = true;
  @type('boolean') belt = true;

  applyDefaults(): void {
    const defaults = createDefaultLoadout();
    this.quiver = defaults.quiver;
    this.helm = defaults.helm;
    this.cape = defaults.cape;
    this.bodyArmor = defaults.bodyArmor;
    this.legArmor = defaults.legArmor;
    this.shirt = defaults.shirt;
    this.pants = defaults.pants;
    this.shoes = defaults.shoes;
    this.belt = defaults.belt;
  }
}

export class InventoryItemState extends Schema {
  @type('string') id = '';
  @type('string') kind: ArenaItemKind = 'weapon';
  @type('string') label = '';
  @type('string') weapon = '';
  @type('string') slot = '';
  @type('string') visualType: PickupVisualType = 'model';
}

export class ArenaItemState extends Schema {
  @type('string') id = '';
  @type('string') kind: ArenaItemKind = 'weapon';
  @type('string') label = '';
  @type('string') weapon = '';
  @type('string') slot = '';
  @type('string') visualType: PickupVisualType = 'model';
  @type('float32') x = 0;
  @type('float32') z = 0;
}

export class ProjectileState extends Schema {
  @type('string') id = '';
  @type('string') ownerSessionId = '';
  @type('string') kind: ProjectileKind = 'arrow';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
}

export class PlayerResourceState extends Schema {
  @type('uint16') wood = 0;
  @type('uint16') stone = 0;

  reset(): void {
    this.wood = 0;
    this.stone = 0;
  }
}

export class ResourceNodeState extends Schema {
  @type('string') id = '';
  @type('string') resourceType: ResourceType = 'wood';
  @type('string') label = '';
  @type('float32') x = 0;
  @type('float32') z = 0;
  @type('uint16') remaining = 0;
  @type('uint16') maxAmount = 0;
}

export class NpcState extends Schema {
  @type('string') id = '';
  @type('string') npcType: NpcType = 'harpy_creep';
  @type('string') label = 'Harpy Creep';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('uint16') health = 65;
  @type('uint16') maxHealth = 65;
  @type('boolean') isAlive = true;
  @type('string') action: NpcAction = 'idle';
  @type('uint32') attackSeq = 0;
  @type('string') targetKind: NpcTargetKind = 'none';
}

export class PlayerState extends Schema {
  @type('string') sessionId = '';
  @type('string') name = 'Wanderer';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') vy = 0;
  @type('float32') rotationY = 0;
  @type('uint8') health: number = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
  @type('uint8') maxHealth: number = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
  @type('uint8') kills = 0;
  @type('boolean') isAlive = true;
  @type('string') weapon: WeaponType = 'unarmed';
  @type('string') action: PlayerAction = 'idle';
  @type('uint32') attackSeq = 0;
  @type('boolean') isHost = false;
  @type('boolean') isReady = false;
  @type('boolean') assetsLoaded = false;
  @type(EquipmentState) equipment = new EquipmentState();
  @type([InventoryItemState]) inventory = new ArraySchema<InventoryItemState>();
  @type(PlayerResourceState) resources = new PlayerResourceState();
}

export class ChatMessageState extends Schema {
  @type('string') id = '';
  @type('string') senderSessionId = '';
  @type('string') senderName = '';
  @type('string') text = '';
  @type('float64') timestamp = 0;
}

export class PlacedStructureState extends Schema {
  @type('string') id = '';
  @type('string') buildableId = '';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('string') ownerSessionId = '';
  @type('float64') createdAt = 0;
  @type('uint16') health = 100;
  @type('uint16') maxHealth = 100;
}

export class BattleRoyaleState extends Schema {
  @type('string') lobbyName = 'Barrowfolk Arena';
  @type('string') gameType: GameType = DEFAULT_GAME_TYPE;
  @type('string') phase: MatchPhase = 'lobby';
  @type('uint8') countdownSeconds = 0;
  @type('uint16') waveNumber = 0;
  @type('string') wavePhase: WavePhase = 'prep';
  @type('uint16') waveTimerSeconds = 0;
  @type('uint16') zombiesRemaining = 0;
  @type('string') hostSessionId = '';
  @type('string') winnerSessionId = '';
  @type('uint8') maxPlayers: number = GAME_CONSTANTS.MAX_PLAYERS_DEFAULT;
  @type('float32') arenaSize: number = GAME_CONSTANTS.ARENA_SIZE;
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: ArenaItemState }) items = new MapSchema<ArenaItemState>();
  @type({ map: ProjectileState }) projectiles = new MapSchema<ProjectileState>();
  @type({ map: PlacedStructureState }) structures = new MapSchema<PlacedStructureState>();
  @type({ map: ResourceNodeState }) resourceNodes = new MapSchema<ResourceNodeState>();
  @type({ map: NpcState }) npcs = new MapSchema<NpcState>();
  @type([ChatMessageState]) messages = new ArraySchema<ChatMessageState>();
}
