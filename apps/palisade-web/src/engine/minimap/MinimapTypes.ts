import type { NpcRole } from '@average.dev/palisade-shared';
import type { CameraModeId } from '../camera/CameraMode';

export interface MinimapPlayerMarker {
  sessionId: string;
  x: number;
  z: number;
  rotationY: number;
  color: string;
  alive: boolean;
  isLocal: boolean;
}

export interface MinimapNpcMarker {
  id: string;
  x: number;
  z: number;
  alive: boolean;
  role?: NpcRole;
  isBoss?: boolean;
}

export interface MinimapStructureMarker {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  widthCells: number;
  depthCells: number;
  isCenterBase?: boolean;
}

export interface MinimapResourceMarker {
  id: string;
  resourceType: 'wood' | 'stone';
  x: number;
  z: number;
  depleted: boolean;
}

/**
 * Lightweight 2D snapshot read at ~20Hz by the cached-canvas Minimap HUD.
 * Avoids React re-renders and adds zero WebGL draw calls.
 */
export interface MinimapSnapshot {
  mapId: string;
  mapName: string;
  mapSize: number;
  cameraYaw: number;
  cameraMode?: CameraModeId;
  players: MinimapPlayerMarker[];
  npcs: MinimapNpcMarker[];
  structures: MinimapStructureMarker[];
  resources: MinimapResourceMarker[];
}
