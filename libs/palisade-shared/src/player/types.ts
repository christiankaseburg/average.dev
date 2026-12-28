import type { WeaponStyle } from './combat';

export type PlayerAction = 'idle' | 'move' | 'attack';

export interface PlayerInputPayload {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  cameraYaw: number;
  // [CAMERA_VIEW: third-person]
  aimRotationY?: number;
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
  lastInputSeq: number;
  joinOrder: number;
  connected: boolean;
}
