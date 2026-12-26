import { useCallback, useMemo, useReducer } from 'react';
import {
  assignPlayerColor,
  computePlayerSpawnPosition,
  type StudioToolDefinition,
  type StudioToolId,
} from '@average.dev/palisade-shared';
import type { RenderPlayerBox } from '../../../engine/core/SceneLayer';

export const STUDIO_TOOLS: readonly StudioToolDefinition[] = [
  {
    id: 'playground',
    name: 'Playground',
    description: 'Client-side Blender UV editor map with local box player previews.',
    badge: 'Client-side',
  },
];

interface DevStudioState {
  activeTool: StudioToolId;
  resetCameraSeq: number;
  isNavOpen: boolean;
}

type DevStudioAction =
  | { type: 'TOOL_SELECTED'; payload: StudioToolId }
  | { type: 'CAMERA_RESET_REQUESTED' }
  | { type: 'NAV_OPENED' }
  | { type: 'NAV_CLOSED' }
  | { type: 'NAV_TOGGLED' };

function devStudioReducer(state: DevStudioState, action: DevStudioAction): DevStudioState {
  switch (action.type) {
    case 'TOOL_SELECTED':
      return { ...state, activeTool: action.payload, isNavOpen: false };
    case 'CAMERA_RESET_REQUESTED':
      return { ...state, resetCameraSeq: state.resetCameraSeq + 1 };
    case 'NAV_OPENED':
      return { ...state, isNavOpen: true };
    case 'NAV_CLOSED':
      return { ...state, isNavOpen: false };
    case 'NAV_TOGGLED':
      return { ...state, isNavOpen: !state.isNavOpen };
    default:
      return state;
  }
}

export function useDevStudio(initialTool: StudioToolId = 'playground') {
  const [state, dispatch] = useReducer(devStudioReducer, {
    activeTool: initialTool,
    resetCameraSeq: 0,
    isNavOpen: false,
  });

  const previewPlayers = useMemo<RenderPlayerBox[]>(() => {
    const spawn = computePlayerSpawnPosition(0);
    return [
      {
        sessionId: 'playground-0',
        name: 'Local Player',
        color: assignPlayerColor(0),
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        isLocal: true,
      },
    ];
  }, []);

  const selectTool = useCallback((toolId: StudioToolId) => {
    dispatch({ type: 'TOOL_SELECTED', payload: toolId });
  }, []);

  const resetCamera = useCallback(() => {
    dispatch({ type: 'CAMERA_RESET_REQUESTED' });
  }, []);

  const openNav = useCallback(() => {
    dispatch({ type: 'NAV_OPENED' });
  }, []);

  const closeNav = useCallback(() => {
    dispatch({ type: 'NAV_CLOSED' });
  }, []);

  const toggleNav = useCallback(() => {
    dispatch({ type: 'NAV_TOGGLED' });
  }, []);

  return {
    tools: STUDIO_TOOLS,
    activeTool: state.activeTool,
    previewPlayers,
    resetCameraSeq: state.resetCameraSeq,
    isNavOpen: state.isNavOpen,
    selectTool,
    resetCamera,
    openNav,
    closeNav,
    toggleNav,
  };
}
