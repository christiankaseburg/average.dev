import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  MATCH_PRELOAD_ASSET_KEYS,
  PLAYGROUND_STRUCTURES,
  applyValidatedPlacements,
  assignPlayerColor,
  computePlayerSpawnPosition,
  getStructureDefinition,
  type StructurePlacementInput,
  type StructureSnapshot,
  type StudioToolDefinition,
  type StudioToolId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../../assets/AssetManager';
import { useBuildMode } from '../../../components/builder/useBuildMode';
import { useAttackInput } from '../../../components/combat/useAttackInput';
import { usePalisadeViewportController } from '../../../context/PalisadeViewportContext';
import type { CameraModeId } from '../../../engine/camera/CameraMode';
import type { RenderPlayerCharacter } from '../../../engine/core/SceneLayer';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../engine/input/KeyboardMovementInput';

export const STUDIO_TOOLS: readonly StudioToolDefinition[] = [
  {
    id: 'playground',
    name: 'Playground',
    description: 'Client-side Blender UV editor map with local player previews.',
    badge: 'Client-side',
  },
  {
    id: 'character-viewer',
    name: 'Character Viewer',
    description: 'Inspect character models and preview Idle, Move, and Attack animations.',
    badge: 'Models',
  },
  {
    id: 'structure-viewer',
    name: 'Structure Viewer',
    description: 'Inspect all buildable structures, 3D models, and modular wall shapes.',
    badge: 'Structures',
  },
];

interface DevStudioState {
  activeTool: StudioToolId;
  isNavOpen: boolean;
  structures: StructureSnapshot[];
  nextStructureSeq: number;
}

type DevStudioAction =
  | { type: 'TOOL_SELECTED'; payload: StudioToolId }
  | { type: 'STRUCTURES_PLACED'; payload: StructurePlacementInput[] }
  | { type: 'STRUCTURE_REMOVED'; payload: string }
  | { type: 'STRUCTURES_CLEARED' }
  | { type: 'NAV_OPENED' }
  | { type: 'NAV_CLOSED' }
  | { type: 'NAV_TOGGLED' };

function applyLocalPlacements(
  state: DevStudioState,
  placements: StructurePlacementInput[]
): DevStudioState {
  const { accepted } = applyValidatedPlacements(
    placements,
    state.structures,
    getStructureDefinition
  );
  if (accepted.length === 0) {
    return state;
  }

  let seq = state.nextStructureSeq;
  const now = Date.now();
  const added: StructureSnapshot[] = accepted.map((item) => {
    seq += 1;
    return {
      id: `playground_struct_${seq}`,
      structureId: item.structureId,
      x: item.x,
      y: 0,
      z: item.z,
      rotationY: item.rotationY,
      ownerSessionId: 'playground-0',
      createdAt: now,
    };
  });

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
    case 'STRUCTURES_PLACED':
      return applyLocalPlacements(state, action.payload);
    case 'STRUCTURE_REMOVED':
      return {
        ...state,
        structures: state.structures.filter((item) => item.id !== action.payload),
      };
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
  const viewport = usePalisadeViewportController({ localSimulationMode: 'local' });
  const { dispatch: dispatchViewport } = viewport;
  const [state, dispatch] = useReducer(devStudioReducer, {
    activeTool: initialTool,
    isNavOpen: false,
    structures: [],
    nextStructureSeq: 0,
  });
  const movementInputRef = useRef<KeyboardMovementInput | null>(null);
  const [weaponStyle, setWeaponStyle] = useState<WeaponStyle>('unarmed');

  useEffect(() => {
    void assetManager.preload(MATCH_PRELOAD_ASSET_KEYS);
  }, []);

  useEffect(() => {
    dispatch({ type: 'TOOL_SELECTED', payload: initialTool });
  }, [initialTool]);

  useEffect(() => {
    const tracker = new KeyboardMovementInput();
    movementInputRef.current = tracker;
    return () => {
      tracker.dispose();
      movementInputRef.current = null;
    };
  }, []);

  const previewPlayers = useMemo<RenderPlayerCharacter[]>(() => {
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
        weaponStyle,
        isLocal: true,
      },
    ];
  }, [weaponStyle]);

  useEffect(() => {
    dispatchViewport({ type: 'world/playersSynced', players: previewPlayers });
  }, [dispatchViewport, previewPlayers]);

  useEffect(() => {
    dispatchViewport({ type: 'world/structuresSynced', structures: state.structures });
  }, [dispatchViewport, state.structures]);

  const getMovementInput = useCallback((): MovementKeyState | null => {
    return movementInputRef.current?.getState() ?? null;
  }, []);

  const selectTool = useCallback((toolId: StudioToolId) => {
    dispatch({ type: 'TOOL_SELECTED', payload: toolId });
  }, []);

  const resetCamera = useCallback(() => {
    dispatchViewport({ type: 'camera/reset' });
  }, [dispatchViewport]);

  const changeCameraMode = useCallback(
    (mode: CameraModeId) => {
      // Switch synchronously inside the click gesture so OTS can acquire Pointer Lock.
      dispatchViewport({ type: 'camera/modeSet', mode });
    },
    [dispatchViewport]
  );

  const handlePlaceStructures = useCallback((placements: StructurePlacementInput[]) => {
    dispatch({ type: 'STRUCTURES_PLACED', payload: placements });
  }, []);

  const removeStructure = useCallback((structureId: string) => {
    dispatch({ type: 'STRUCTURE_REMOVED', payload: structureId });
  }, []);

  const clearStructures = useCallback(() => {
    dispatch({ type: 'STRUCTURES_CLEARED' });
  }, []);

  const buildMode = useBuildMode({
    catalog: PLAYGROUND_STRUCTURES,
    structures: state.structures,
    engine: viewport.engine,
    localSessionId: 'playground-0',
    enabled: state.activeTool === 'playground',
    onPlaceStructures: handlePlaceStructures,
    onRemoveStructure: removeStructure,
  });

  useAttackInput({
    engine: viewport.engine,
    localSessionId: 'playground-0',
    weaponStyle,
    enabled: state.activeTool === 'playground',
    isBuildMode: buildMode.isBuildMode,
  });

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
    placedCount: state.structures.length,
    buildCatalog: PLAYGROUND_STRUCTURES,
    buildMode,
    weaponStyle,
    setWeaponStyle,
    viewport,
    isNavOpen: state.isNavOpen,
    getMovementInput,
    selectTool,
    resetCamera,
    changeCameraMode,
    removeStructure,
    clearStructures,
    openNav,
    closeNav,
    toggleNav,
  };
}
