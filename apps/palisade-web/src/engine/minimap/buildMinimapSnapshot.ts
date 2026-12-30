import {
  createInitialResourceSnapshots,
  getStructureDefinition,
  type MapDefinition,
} from '@average.dev/palisade-shared';
import type { CameraModeId } from '../camera/CameraMode';
import type { WorldRenderState } from '../core/SceneLayer';
import type { MinimapSnapshot } from './MinimapTypes';

/**
 * Builds a lightweight 2D minimap snapshot from the active render world state.
 */
export function buildMinimapSnapshot(
  state: WorldRenderState,
  activeMap: MapDefinition,
  cameraYaw: number,
  cameraMode?: CameraModeId
): MinimapSnapshot {
  const resources =
    activeMap.resources.length === 0
      ? []
      : state.resources
        ? state.resources.filter((r) => activeMap.resources.some((m) => m.id === r.id))
        : createInitialResourceSnapshots(activeMap);

  return {
    mapId: activeMap.id,
    mapName: activeMap.name,
    mapSize: activeMap.playableSize,
    cameraYaw,
    cameraMode,
    players: state.players.map((p) => ({
      sessionId: p.sessionId,
      x: p.x,
      z: p.z,
      rotationY: p.rotationY ?? 0,
      color: p.color,
      alive: p.alive !== false && p.action !== 'downed',
      isLocal: Boolean(p.isLocal),
    })),
    npcs: (state.npcs ?? []).map((n) => ({
      id: n.id,
      x: n.x,
      z: n.z,
      alive: n.alive,
      role: n.role,
      isBoss: n.isBoss,
    })),
    structures: (state.structures ?? []).map((s) => {
      const def = getStructureDefinition(s.structureId);
      return {
        id: s.id,
        x: s.x,
        z: s.z,
        rotationY: s.rotationY,
        widthCells: def?.gridFootprint.widthCells ?? 1,
        depthCells: def?.gridFootprint.depthCells ?? 1,
        isCenterBase: Boolean(def?.isCenterBase),
      };
    }),
    resources: resources.map((r) => ({
      id: r.id,
      resourceType: r.resourceType,
      x: r.x,
      z: r.z,
      depleted: r.remaining <= 0,
    })),
  };
}
