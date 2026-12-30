import type { ChatMessageEventPayload } from '../chat';
import type {
  CombatHitEventPayload,
  SkillCastPolicy,
  SkillId,
  WeaponId,
} from '../combat';
import type { InteractableKind } from '../interactions';
import type { WeaponStyle } from '../player';

/**
 * Server-to-client transient directional events (not persisted in Colyseus Schema state).
 */
export const SERVER_EVENTS = {
  BUILD_REJECTED: 'evt:build:rejected',
  CHAT_MESSAGE: 'evt:chat:message',
  PLAYER_ATTACK: 'evt:player:attack',
  PLAYER_SKILL_CAST: 'evt:player:skill_cast',
  PLAYER_SKILL_LAUNCH: 'evt:player:skill_launch',
  PLAYER_SKILL_IMPACT: 'evt:player:skill_impact',
  COMBAT_HIT: 'evt:combat:hit',
  COMBAT_ELIMINATED: 'evt:combat:eliminated',
  COMBAT_RESPAWN: 'evt:combat:respawn',
  LOBBY_KICKED: 'evt:lobby:kicked',
  LOBBY_DISBANDED: 'evt:lobby:disbanded',
  PLAYER_PING: 'evt:player:ping',
  NPC_ATTACK: 'evt:npc:attack',
  NPC_SPECIAL_ATTACK: 'evt:npc:special_attack',
  NPC_BUFF_PULSE: 'evt:npc:buff_pulse',
  NPC_HAZARD_ZONE: 'evt:npc:hazard_zone',
  PROJECTILE_IMPACT: 'evt:projectile:impact',
  STRUCTURE_HIT: 'evt:structure:hit',
  STRUCTURE_DESTROYED: 'evt:structure:destroyed',
  STRUCTURE_UPGRADED: 'evt:structure:upgraded',
  STRUCTURE_ATTACK: 'evt:structure:attack',
  TD_SECTOR_ELIMINATED: 'evt:td:sector_eliminated',
  OBJECT_INTERACTED: 'evt:object:interacted',
} as const;

export type ServerEventName = (typeof SERVER_EVENTS)[keyof typeof SERVER_EVENTS];

export type BuildRejectionReason =
  | 'invalid_payload'
  | 'unknown_structure'
  | 'disallowed_structure'
  | 'out_of_bounds'
  | 'overlap'
  | 'blocked_by_map'
  | 'structure_limit'
  | 'not_found'
  | 'not_owner'
  | 'insufficient_gold'
  | 'outside_sector'
  | 'not_upgradeable'
  | 'max_tier';

export interface BuildRejectedEventPayload {
  reason: BuildRejectionReason;
  message: string;
  structureId?: string;
}

export interface PlayerAttackEventPayload {
  sessionId: string;
  comboStep: 1 | 2;
  buffered?: boolean;
  weaponStyle: WeaponStyle;
  weaponId?: WeaponId;
  aimYaw?: number;
  timestamp: number;
}

export interface PlayerSkillCastEventPayload {
  sessionId: string;
  skillId: SkillId;
  clipName: string;
  effectId: string;
  originX: number;
  originY: number;
  originZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  aimYaw: number;
  launchOffsetSeconds: number;
  castDurationSeconds: number;
  castPolicy: SkillCastPolicy;
  impactRadiusMeters: number;
  cooldownSeconds: number;
  colorPrimary: string;
  colorSecondary: string;
}

export interface PlayerSkillLaunchEventPayload {
  sessionId: string;
  skillId: SkillId;
  originX: number;
  originY: number;
  originZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  aimYaw: number;
  speedMetersPerSec: number;
}

export interface PlayerSkillImpactEventPayload {
  sessionId: string;
  skillId: SkillId;
  effectId: string;
  hitX: number;
  hitY: number;
  hitZ: number;
  radiusMeters: number;
  colorPrimary: string;
  colorSecondary: string;
}

export interface CombatEliminatedEventPayload {
  targetId: string;
  attackerId: string;
  targetName: string;
  attackerName: string;
}

export interface CombatRespawnEventPayload {
  sessionId: string;
  x: number;
  y: number;
  z: number;
}

export interface LobbyKickedEventPayload {
  reason: string;
  kickedByName: string;
}

export interface LobbyDisbandedEventPayload {
  disbandedByName: string;
}

export interface PlayerPingEventPayload {
  seq: number;
}

export interface NpcAttackEventPayload {
  npcId: string;
  archetypeId: string;
  targetId: string;
  aimYaw: number;
  clipName: string;
  x?: number;
  y?: number;
  z?: number;
  effectId?: string;
  radiusMeters?: number;
  durationSeconds?: number;
  colorPrimary?: string;
  colorSecondary?: string;
}

export interface NpcSpecialAttackEventPayload {
  npcId: string;
  archetypeId: string;
  effectId: string;
  clipName: string;
  x: number;
  y: number;
  z: number;
  radiusMeters: number;
  windupSeconds: number;
  durationSeconds: number;
  aimYaw: number;
  colorPrimary: string;
  colorSecondary: string;
}

export interface ProjectileImpactEventPayload {
  projectileId: string;
  definitionId: string;
  surface: 'structure' | 'ground';
  hitX: number;
  hitY: number;
  hitZ: number;
}

export interface StructureHitEventPayload {
  structureId: string;
  attackerId: string;
  damage: number;
  remainingHp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
}

export interface StructureDestroyedEventPayload {
  structureId: string;
  structureTypeId: string;
  x: number;
  y: number;
  z: number;
  isCenterBase: boolean;
}

export interface StructureUpgradedEventPayload {
  structureId: string;
  previousTypeId: string;
  nextTypeId: string;
  x: number;
  y: number;
  z: number;
  ownerSessionId: string;
}

export interface StructureAttackEventPayload {
  structureId: string;
  structureTypeId: string;
  targetId: string;
  aimYaw: number;
  x: number;
  y: number;
  z: number;
  muzzleHeightMeters: number;
  muzzleX?: number;
  muzzleZ?: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  fireVfxId?: string;
}

export interface NpcBuffPulseEventPayload {
  npcId: string;
  effectId: string;
  x: number;
  y: number;
  z: number;
  radiusMeters: number;
  durationSeconds: number;
}

export interface NpcHazardZoneEventPayload {
  zoneId: string;
  effectId: string;
  x: number;
  y: number;
  z: number;
  radiusMeters: number;
  durationSeconds: number;
}

export interface TdSectorEliminatedEventPayload {
  sessionId: string;
  playerName: string;
  sectorIndex: number;
  waveNumber: number;
  reason: 'player_died' | 'base_destroyed';
}

export interface ObjectInteractedEventPayload {
  objectId: string;
  kind: InteractableKind;
  interactionState: string;
  actorSessionId: string;
}

export interface ServerEventPayloads {
  [SERVER_EVENTS.BUILD_REJECTED]: BuildRejectedEventPayload;
  [SERVER_EVENTS.CHAT_MESSAGE]: ChatMessageEventPayload;
  [SERVER_EVENTS.PLAYER_ATTACK]: PlayerAttackEventPayload;
  [SERVER_EVENTS.PLAYER_SKILL_CAST]: PlayerSkillCastEventPayload;
  [SERVER_EVENTS.PLAYER_SKILL_LAUNCH]: PlayerSkillLaunchEventPayload;
  [SERVER_EVENTS.PLAYER_SKILL_IMPACT]: PlayerSkillImpactEventPayload;
  [SERVER_EVENTS.COMBAT_HIT]: CombatHitEventPayload;
  [SERVER_EVENTS.COMBAT_ELIMINATED]: CombatEliminatedEventPayload;
  [SERVER_EVENTS.COMBAT_RESPAWN]: CombatRespawnEventPayload;
  [SERVER_EVENTS.LOBBY_KICKED]: LobbyKickedEventPayload;
  [SERVER_EVENTS.LOBBY_DISBANDED]: LobbyDisbandedEventPayload;
  [SERVER_EVENTS.PLAYER_PING]: PlayerPingEventPayload;
  [SERVER_EVENTS.NPC_ATTACK]: NpcAttackEventPayload;
  [SERVER_EVENTS.NPC_SPECIAL_ATTACK]: NpcSpecialAttackEventPayload;
  [SERVER_EVENTS.NPC_BUFF_PULSE]: NpcBuffPulseEventPayload;
  [SERVER_EVENTS.NPC_HAZARD_ZONE]: NpcHazardZoneEventPayload;
  [SERVER_EVENTS.PROJECTILE_IMPACT]: ProjectileImpactEventPayload;
  [SERVER_EVENTS.STRUCTURE_HIT]: StructureHitEventPayload;
  [SERVER_EVENTS.STRUCTURE_DESTROYED]: StructureDestroyedEventPayload;
  [SERVER_EVENTS.STRUCTURE_UPGRADED]: StructureUpgradedEventPayload;
  [SERVER_EVENTS.STRUCTURE_ATTACK]: StructureAttackEventPayload;
  [SERVER_EVENTS.TD_SECTOR_ELIMINATED]: TdSectorEliminatedEventPayload;
  [SERVER_EVENTS.OBJECT_INTERACTED]: ObjectInteractedEventPayload;
}
