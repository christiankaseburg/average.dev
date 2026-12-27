import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  assignPlayerColor,
  computePlayerSpawnPosition,
  type StudioToolDefinition,
  type StudioToolId,
} from '@average.dev/palisade-shared';
import type { CameraModeId } from '../../../engine/camera/CameraMode';
import type { PalisadeEngine } from '../../../engine/core/PalisadeEngine';
import type { RenderPlayerBox } from '../../../engine/core/SceneLayer';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../engine/input/KeyboardMovementInput';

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
  cameraMode: CameraModeId;
}

type DevStudioAction =
  | { type: 'TOOL_SELECTED'; payload: StudioToolId }
  | { type: 'CAMERA_RESET_REQUESTED' }
  | { type: 'CAMERA_MODE_CHANGED'; payload: CameraModeId }
  | { type: 'NAV_OPENED' }
  | { type: 'NAV_CLOSED' }
  | { type: 'NAV_TOGGLED' };

function devStudioReducer(state: DevStudioState, action: DevStudioAction): DevStudioState {
  switch (action.type) {
    case 'TOOL_SELECTED':
      return { ...state, activeTool: action.payload, isNavOpen: false };
    case 'CAMERA_RESET_REQUESTED':
      return { ...state, resetCameraSeq: state.resetCameraSeq + 1 };
    case 'CAMERA_MODE_CHANGED':
      return { ...state, cameraMode: action.payload };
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
    cameraMode: 'three-quarter',
  });
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const engineRef = useRef<PalisadeEngine | null>(null);
  const movementInputRef = useRef<KeyboardMovementInput | null>(null);

  useEffect(() => {
    const tracker = new KeyboardMovementInput();
    movementInputRef.current = tracker;
    return () => {
      tracker.dispose();
      movementInputRef.current = null;
    };
  }, []);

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
        rotationY: 0,
        action: 'idle',
        isLocal: true,
      },
    ];
  }, []);

  const getMovementInput = useCallback((): MovementKeyState | null => {
    return movementInputRef.current?.getState() ?? null;
  }, []);

  const selectTool = useCallback((toolId: StudioToolId) => {
    dispatch({ type: 'TOOL_SELECTED', payload: toolId });
  }, []);

  const resetCamera = useCallback(() => {
    dispatch({ type: 'CAMERA_RESET_REQUESTED' });
  }, []);

  const changeCameraMode = useCallback((mode: CameraModeId) => {
    // Switch synchronously inside the click gesture so OTS can acquire Pointer Lock.
    engineRef.current?.setCameraMode(mode);
    if (mode !== 'third-person') {
      setIsPointerLocked(false);
    }
    dispatch({ type: 'CAMERA_MODE_CHANGED', payload: mode });
  }, []);

  const handleEngineReady = useCallback((engine: PalisadeEngine | null) => {
    engineRef.current = engine;
  }, []);

  const handlePointerLockChange = useCallback((locked: boolean) => {
    setIsPointerLocked(locked);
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
    cameraMode: state.cameraMode,
    isPointerLocked,
    isNavOpen: state.isNavOpen,
    getMovementInput,
    handleEngineReady,
    handlePointerLockChange,
    selectTool,
    resetCamera,
    changeCameraMode,
    openNav,
    closeNav,
    toggleNav,
  };
}
