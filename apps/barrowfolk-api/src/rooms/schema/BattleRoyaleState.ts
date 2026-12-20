import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';
import {
  GAME_CONSTANTS,
  createDefaultLoadout,
  type ArenaItemKind,
  type MatchPhase,
  type PickupVisualType,
  type PlayerAction,
  type ProjectileKind,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

export class EquipmentState extends Schema {
  @type('boolean') hood = false;
  @type('boolean') shirt = true;
  @type('boolean') pants = true;
  @type('boolean') shoes = true;
  @type('boolean') belt = true;
  @type('boolean') shoulderArmor = false;
  @type('boolean') armArmor = false;
  @type('boolean') armGuard = false;
  @type('boolean') kneeGuard = false;
  @type('boolean') shinCloth = false;

  applyDefaults(): void {
    const defaults = createDefaultLoadout();
    this.hood = defaults.hood;
    this.shirt = defaults.shirt;
    this.pants = defaults.pants;
    this.shoes = defaults.shoes;
    this.belt = defaults.belt;
    this.shoulderArmor = defaults.shoulderArmor;
    this.armArmor = defaults.armArmor;
    this.armGuard = defaults.armGuard;
    this.kneeGuard = defaults.kneeGuard;
    this.shinCloth = defaults.shinCloth;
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
}

export class BattleRoyaleState extends Schema {
  @type('string') lobbyName = 'Barrowfolk Arena';
  @type('string') phase: MatchPhase = 'lobby';
  @type('uint8') countdownSeconds = 0;
  @type('string') hostSessionId = '';
  @type('string') winnerSessionId = '';
  @type('uint8') maxPlayers: number = GAME_CONSTANTS.MAX_PLAYERS_DEFAULT;
  @type('float32') arenaSize: number = GAME_CONSTANTS.ARENA_SIZE;
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: ArenaItemState }) items = new MapSchema<ArenaItemState>();
  @type({ map: ProjectileState }) projectiles = new MapSchema<ProjectileState>();
  @type({ map: PlacedStructureState }) structures = new MapSchema<PlacedStructureState>();
  @type([ChatMessageState]) messages = new ArraySchema<ChatMessageState>();
}
