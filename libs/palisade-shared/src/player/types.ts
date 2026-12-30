import type { BuildAppearance, BuildGearLoadout } from '../builds/types';
import type { SkillId } from '../combat/skills';
import type { WeaponId } from '../combat/types';
import type { CharacterBuildType, ConnectionQuality, WeaponStyle } from './combat';

export type PlayerAction = 'idle' | 'move' | 'attack' | 'downed';

export interface PlayerInputPayload {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  /** Optional normalized analog strafe axis (-1 left .. +1 right) for touch controls. */
  moveX?: number;
  /** Optional normalized analog forward axis (-1 backward .. +1 forward) for touch controls. */
  moveZ?: number;
  /** Optional jump trigger flag (Spacebar or mobile Jump button). */
  jump?: boolean;
  cameraYaw: number;
  // [CAMERA_VIEW: third-person]
  aimRotationY?: number;
  aimYaw?: number;
  aimPitch?: number;
  aimTargetX?: number;
  aimTargetZ?: number;
  seq?: number;
}

export interface PlayerBoxSnapshot {
  sessionId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  vx: number;
  vz: number;
  action: PlayerAction;
  weaponStyle?: WeaponStyle;
  hp: number;
  maxHp: number;
  alive: boolean;
  spectating?: boolean;
  buildType: CharacterBuildType;
  buildName?: string;
  appearance?: BuildAppearance;
  gear?: BuildGearLoadout;
  loadoutWeaponIds?: readonly WeaponId[];
  specialSkillId?: SkillId | null;
  ready: boolean;
  hasChosenBuild: boolean;
  weaponId?: WeaponId;
  pingMs: number;
  connectionQuality: ConnectionQuality;
  lastInputSeq: number;
  joinOrder: number;
  connected: boolean;
}
