import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';
import {
  GAME_CONSTANTS,
  createDefaultLoadout,
  type MatchPhase,
  type PlayerAction,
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
  @type('boolean') isAlive = true;
  @type('string') weapon: WeaponType = 'unarmed';
  @type('string') action: PlayerAction = 'idle';
  @type('boolean') isHost = false;
  @type(EquipmentState) equipment = new EquipmentState();
}

export class ChatMessageState extends Schema {
  @type('string') id = '';
  @type('string') senderSessionId = '';
  @type('string') senderName = '';
  @type('string') text = '';
  @type('float64') timestamp = 0;
}

export class BattleRoyaleState extends Schema {
  @type('string') lobbyName = 'Barrowfolk Arena';
  @type('string') phase: MatchPhase = 'lobby';
  @type('string') hostSessionId = '';
  @type('string') winnerSessionId = '';
  @type('uint8') maxPlayers: number = GAME_CONSTANTS.MAX_PLAYERS_DEFAULT;
  @type('float32') arenaSize: number = GAME_CONSTANTS.ARENA_SIZE;
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type([ChatMessageState]) messages = new ArraySchema<ChatMessageState>();
}
