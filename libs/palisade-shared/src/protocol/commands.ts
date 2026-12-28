import type { PlaceStructuresPayload, RemoveStructurePayload } from '../building';
import type { ChatSendPayload } from '../chat';
import type { PlayerInputPayload, WeaponStyle } from '../player';

export interface PlayerAttackPayload {
  comboStep?: 1 | 2;
  weaponStyle?: WeaponStyle;
}

export interface PlayerWeaponPayload {
  weaponStyle: WeaponStyle;
}

/**
 * Client-to-server directional commands validated and executed authoritatively by PalisadeRoom.
 */
export const CLIENT_COMMANDS = {
  PLAYER_INPUT: 'cmd:player:input',
  PLAYER_ATTACK: 'cmd:player:attack',
  PLAYER_WEAPON: 'cmd:player:weapon',
  BUILD_PLACE: 'cmd:build:place',
  BUILD_REMOVE: 'cmd:build:remove',
  CHAT_SEND: 'cmd:chat:send',
} as const;

export type ClientCommandName = (typeof CLIENT_COMMANDS)[keyof typeof CLIENT_COMMANDS];

export interface ClientCommandPayloads {
  [CLIENT_COMMANDS.PLAYER_INPUT]: PlayerInputPayload;
  [CLIENT_COMMANDS.PLAYER_ATTACK]: PlayerAttackPayload;
  [CLIENT_COMMANDS.PLAYER_WEAPON]: PlayerWeaponPayload;
  [CLIENT_COMMANDS.BUILD_PLACE]: PlaceStructuresPayload;
  [CLIENT_COMMANDS.BUILD_REMOVE]: RemoveStructurePayload;
  [CLIENT_COMMANDS.CHAT_SEND]: ChatSendPayload;
}
