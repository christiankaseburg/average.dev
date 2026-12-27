import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  PLAYGROUND_STRUCTURES,
  assignPlayerColor,
  computePlayerSpawnPosition,
  getStructureDefinition,
  hasStructureOverlap,
  isPlacementWithinMap,
  snapWorldToGrid,
  type StructureFootprintRef,
  type StructurePlacementInput,
  type StructureSnapshot,
  type StudioToolDefinition,
  type StudioToolId,
} from '@average.dev/palisade-shared';
import { useBuildMode } from '../../../components/builder/useBuildMode';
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
  structures: StructureSnapshot[];
  nextStructureSeq: number;
}

type DevStudioAction =
  | { type: 'TOOL_SELECTED'; payload: StudioToolId }
  | { type: 'CAMERA_RESET_REQUESTED' }
  | { type: 'CAMERA_MODE_CHANGED'; payload: CameraModeId }
  | { type: 'STRUCTURES_PLACED'; payload: StructurePlacementInput[] }
  | { type: 'STRUCTURES_CLEARED' }
  | { type: 'NAV_OPENED' }
  | { type: 'NAV_CLOSED' }
  | { type: 'NAV_TOGGLED' };

function applyLocalPlacements(
  state: DevStudioState,
  placements: StructurePlacementInput[]
): DevStudioState {
  const existing: StructureFootprintRef[] = state.structures.map((s) => ({
    structureId: s.structureId,
    x: s.x,
    z: s.z,
    rotationY: s.rotationY,
  }));
  const added: StructureSnapshot[] = [];
  let seq = state.nextStructureSeq;
  const now = Date.now();

  for (const item of placements) {
    const def = getStructureDefinition(item.structureId);
    if (!def) {
      continue;
    }
    const snapped = snapWorldToGrid(def, item.x, item.z, item.rotationY);
    if (!isPlacementWithinMap(def, snapped.x, snapped.z, snapped.rotationY)) {
      continue;
    }
    if (hasStructureOverlap(def, snapped.x, snapped.z, snapped.rotationY, existing)) {
      continue;
    }

    seq += 1;
    const next: StructureSnapshot = {
      id: `playground_struct_${seq}`,
      structureId: def.id,
      x: snapped.x,
      y: 0,
      z: snapped.z,
      rotationY: snapped.rotationY,
      ownerSessionId: 'playground-0',
      createdAt: now,
    };
    added.push(next);
    existing.push(next);
  }

  if (added.length === 0) {
    return state;
  }
  return {
    ...state,
    structures: [...state.structures, ...added],
    nextStructureSeq: seq,
  };
}

function devStudioReducer(state: DevStudioState, action: DevStudioAction): DevStudioState {
  switch (action.type) {
    case 'TOOL_SELECTED':
      return { ...state, activeTool: action.payload, isNavOpen: false };
    case 'CAMERA_RESET_REQUESTED':
      return { ...state, resetCameraSeq: state.resetCameraSeq + 1 };
    case 'CAMERA_MODE_CHANGED':
      return { ...state, cameraMode: action.payload };
    case 'STRUCTURES_PLACED':
      return applyLocalPlacements(state, action.payload);
    case 'STRUCTURES_CLEARED':
      return { ...state, structures: [] };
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
    structures: [],
    nextStructureSeq: 0,
  });
  const [engineInstance, setEngineInstance] = useState<PalisadeEngine | null>(null);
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
    setEngineInstance(engine);
  }, []);

  const handlePlaceStructures = useCallback((placements: StructurePlacementInput[]) => {
    dispatch({ type: 'STRUCTURES_PLACED', payload: placements });
  }, []);

  const clearStructures = useCallback(() => {
    dispatch({ type: 'STRUCTURES_CLEARED' });
  }, []);

  const buildMode = useBuildMode({
    catalog: PLAYGROUND_STRUCTURES,
    structures: state.structures,
    engine: engineInstance,
    onPlaceStructures: handlePlaceStructures,
  });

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
    structures: state.structures,
    buildCatalog: PLAYGROUND_STRUCTURES,
    buildMode,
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
    clearStructures,
    openNav,
    closeNav,
    toggleNav,
  };
}
