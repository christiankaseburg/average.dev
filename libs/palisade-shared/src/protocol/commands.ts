import type {
  PlaceStructuresPayload,
  RemoveStructurePayload,
  RemoveStructuresBatchPayload,
  UpgradeStructuresPayload,
} from '../building';
import type { PlayerBuildPayload } from '../builds/types';
import type { ChatSendPayload } from '../chat';
import type { SkillId, WeaponId } from '../combat';
import type { InteractableKind } from '../interactions';
import type { GameModeId } from '../maps/types';
import type { CharacterBuildType, PlayerInputPayload, WeaponStyle } from '../player';

export interface PlayerAttackPayload {
  comboStep?: 1 | 2;
  weaponId?: WeaponId;
  weaponStyle?: WeaponStyle;
  aimYaw?: number;
  aimPitch?: number;
}

export interface PlayerWeaponPayload {
  weaponId: WeaponId;
}

export interface PlayerSkillPayload {
  skillId: SkillId;
  aimYaw?: number;
  aimPitch?: number;
  targetX?: number;
  targetZ?: number;
}

export interface LobbyReadyPayload {
  buildType: CharacterBuildType;
  ready: boolean;
  build?: PlayerBuildPayload;
}

export interface LobbyTargetPayload {
  targetSessionId: string;
}

export interface LobbyUpdateSettingsPayload {
  mapId?: string;
  gameMode?: GameModeId;
  gameName?: string;
}

export interface PlayerPongPayload {
  seq: number;
}

export interface ObjectInteractPayload {
  objectId: string;
  kind: InteractableKind;
}

/**
 * Client-to-server directional commands validated and executed authoritatively by PalisadeRoom.
 */
export const CLIENT_COMMANDS = {
  PLAYER_INPUT: 'cmd:player:input',
  PLAYER_ATTACK: 'cmd:player:attack',
  PLAYER_WEAPON: 'cmd:player:weapon',
  PLAYER_SKILL: 'cmd:player:skill',
  PLAYER_RESPAWN: 'cmd:player:respawn',
  PLAYER_PONG: 'cmd:player:pong',
  LOBBY_READY: 'cmd:lobby:ready',
  LOBBY_START: 'cmd:lobby:start',
  LOBBY_TRANSFER_LEADER: 'cmd:lobby:transfer_leader',
  LOBBY_KICK: 'cmd:lobby:kick',
  LOBBY_UPDATE_SETTINGS: 'cmd:lobby:update_settings',
  LOBBY_DISBAND: 'cmd:lobby:disband',
  LOBBY_END_GAME: 'cmd:lobby:end_game',
  LOBBY_RESET_ROUND: 'cmd:lobby:reset_round',
  BUILD_PLACE: 'cmd:build:place',
  BUILD_REMOVE: 'cmd:build:remove',
  BUILD_REMOVE_BATCH: 'cmd:build:remove_batch',
  BUILD_UPGRADE: 'cmd:build:upgrade',
  OBJECT_INTERACT: 'cmd:object:interact',
  WAVE_START_EARLY: 'cmd:wave:start_early',
  CHAT_SEND: 'cmd:chat:send',
} as const;

export type ClientCommandName = (typeof CLIENT_COMMANDS)[keyof typeof CLIENT_COMMANDS];

export interface ClientCommandPayloads {
  [CLIENT_COMMANDS.PLAYER_INPUT]: PlayerInputPayload;
  [CLIENT_COMMANDS.PLAYER_ATTACK]: PlayerAttackPayload;
  [CLIENT_COMMANDS.PLAYER_WEAPON]: PlayerWeaponPayload;
  [CLIENT_COMMANDS.PLAYER_SKILL]: PlayerSkillPayload;
  [CLIENT_COMMANDS.PLAYER_RESPAWN]: Record<string, never>;
  [CLIENT_COMMANDS.PLAYER_PONG]: PlayerPongPayload;
  [CLIENT_COMMANDS.LOBBY_READY]: LobbyReadyPayload;
  [CLIENT_COMMANDS.LOBBY_START]: Record<string, never>;
  [CLIENT_COMMANDS.LOBBY_TRANSFER_LEADER]: LobbyTargetPayload;
  [CLIENT_COMMANDS.LOBBY_KICK]: LobbyTargetPayload;
  [CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS]: LobbyUpdateSettingsPayload;
  [CLIENT_COMMANDS.LOBBY_DISBAND]: Record<string, never>;
  [CLIENT_COMMANDS.LOBBY_END_GAME]: Record<string, never>;
  [CLIENT_COMMANDS.LOBBY_RESET_ROUND]: Record<string, never>;
  [CLIENT_COMMANDS.BUILD_PLACE]: PlaceStructuresPayload;
  [CLIENT_COMMANDS.BUILD_REMOVE]: RemoveStructurePayload;
  [CLIENT_COMMANDS.BUILD_REMOVE_BATCH]: RemoveStructuresBatchPayload;
  [CLIENT_COMMANDS.BUILD_UPGRADE]: UpgradeStructuresPayload;
  [CLIENT_COMMANDS.OBJECT_INTERACT]: ObjectInteractPayload;
  [CLIENT_COMMANDS.WAVE_START_EARLY]: Record<string, never>;
  [CLIENT_COMMANDS.CHAT_SEND]: ChatSendPayload;
}
