import type { PlayerInputPayload } from '@average.dev/palisade-shared';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import type { CameraModeCapabilities, CameraModeId } from '../engine/camera/CameraMode';
import { FreeOrbitCameraMode } from '../engine/camera/FreeOrbitCameraMode';
import { ThirdPersonCameraMode } from '../engine/camera/ThirdPersonCameraMode';
import { ThreeQuarterCameraMode } from '../engine/camera/ThreeQuarterCameraMode';
import type {
  EngineAction,
  EngineUiSnapshot,
  LocalSimulationMode,
} from '../engine/core/EngineActions';
import type { PalisadeEngine } from '../engine/core/PalisadeEngine';
import type { WorldRenderState } from '../engine/core/SceneLayer';
import { getUserSettings } from '../preferences/userSettingsStore';

function getFallbackCapabilities(mode: CameraModeId): CameraModeCapabilities {
  switch (mode) {
    case 'third-person':
      return new ThirdPersonCameraMode().capabilities;
    case 'free-orbit':
      return new FreeOrbitCameraMode().capabilities;
    case 'three-quarter':
    default:
      return new ThreeQuarterCameraMode().capabilities;
  }
}

export interface UsePalisadeViewportControllerOptions {
  initialCameraMode?: CameraModeId;
  localSimulationMode?: LocalSimulationMode;
}

export interface PalisadeViewportController {
  readonly engine: PalisadeEngine | null;
  readonly engineRef: RefObject<PalisadeEngine | null>;
  readonly uiSnapshot: EngineUiSnapshot;
  dispatch: (action: EngineAction) => void;
  attachEngine: (engine: PalisadeEngine | null) => void;
  getInitialEngineState: () => WorldRenderState;
  getInitialCameraMode: () => CameraModeId;
  getInitialSimulationMode: () => LocalSimulationMode;
  recordSentInput: (
    input: PlayerInputPayload,
    dtSeconds?: number,
    nowMs?: number
  ) => void;
}

/**
 * Coordinates a PalisadeEngine instance with React without prop-drilling engine state
 * through page views or relying on sync useEffects inside PalisadeCanvas.
 */
export function usePalisadeViewportController(
  options: UsePalisadeViewportControllerOptions = {}
): PalisadeViewportController {
  const initialCameraMode =
    options.initialCameraMode ?? getUserSettings().defaultCameraMode;
  const initialSimulationMode = options.localSimulationMode ?? 'none';

  const [engine, setEngine] = useState<PalisadeEngine | null>(null);
  const engineRef = useRef<PalisadeEngine | null>(null);
  const bufferedStateRef = useRef<WorldRenderState>({ players: [] });
  const bufferedCameraModeRef = useRef<CameraModeId>(initialCameraMode);
  const bufferedSimulationModeRef = useRef<LocalSimulationMode>(initialSimulationMode);
  const bufferedBuildInputActiveRef = useRef<boolean>(false);
  const uiUnsubscribeRef = useRef<(() => void) | null>(null);
  const uiListenersRef = useRef(new Set<() => void>());
  const fallbackSnapshotRef = useRef<EngineUiSnapshot | null>(null);

  if (!fallbackSnapshotRef.current) {
    fallbackSnapshotRef.current = {
      cameraMode: initialCameraMode,
      isPointerLocked: false,
      cameraCapabilities: getFallbackCapabilities(initialCameraMode),
    };
  }

  const notifyUiListeners = useCallback((): void => {
    for (const listener of uiListenersRef.current) {
      listener();
    }
  }, []);

  const subscribeUi = useCallback((listener: () => void): (() => void) => {
    uiListenersRef.current.add(listener);
    return () => {
      uiListenersRef.current.delete(listener);
    };
  }, []);

  const getUiSnapshot = useCallback((): EngineUiSnapshot => {
    if (engineRef.current) {
      return engineRef.current.getUiSnapshot();
    }
    return fallbackSnapshotRef.current as EngineUiSnapshot;
  }, []);

  const uiSnapshot = useSyncExternalStore(subscribeUi, getUiSnapshot, getUiSnapshot);

  const attachEngine = useCallback(
    (nextEngine: PalisadeEngine | null): void => {
      uiUnsubscribeRef.current?.();
      uiUnsubscribeRef.current = null;
      engineRef.current = nextEngine;

      if (nextEngine) {
        if (bufferedBuildInputActiveRef.current) {
          nextEngine.dispatch({
            type: 'build/inputModeChanged',
            active: true,
          });
        }
        uiUnsubscribeRef.current = nextEngine.subscribeUi(notifyUiListeners);
      }

      setEngine(nextEngine);
      notifyUiListeners();
    },
    [notifyUiListeners]
  );

  const dispatch = useCallback(
    (action: EngineAction): void => {
      switch (action.type) {
        case 'world/playersSynced':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            players: action.players,
          };
          break;
        case 'world/mapSynced':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            mapId: action.mapId,
            ...(action.resources !== undefined ? { resources: action.resources } : {}),
          };
          break;
        case 'world/resourcesSynced':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            resources: action.resources,
          };
          break;
        case 'debug/optionsUpdated':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            ...(action.showBuildGrid !== undefined
              ? { showBuildGrid: action.showBuildGrid }
              : {}),
            ...(action.showCollisionDebug !== undefined
              ? { showCollisionDebug: action.showCollisionDebug }
              : {}),
          };
          break;
        case 'world/structuresSynced':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            structures: action.structures,
          };
          break;
        case 'build/previewUpdated':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            buildPreview: action.preview,
          };
          break;
        case 'build/structureSelected':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            selectedStructureId: action.structureId,
          };
          break;
        case 'build/structureHovered':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            hoveredStructureId: action.structureId,
          };
          break;
        case 'build/inputModeChanged':
          bufferedBuildInputActiveRef.current = action.active;
          break;
        case 'camera/modeSet':
          bufferedCameraModeRef.current = action.mode;
          if (!engineRef.current) {
            fallbackSnapshotRef.current = {
              cameraMode: action.mode,
              isPointerLocked: false,
              cameraCapabilities: getFallbackCapabilities(action.mode),
            };
            notifyUiListeners();
          }
          break;
        case 'simulation/modeSet':
          bufferedSimulationModeRef.current = action.mode;
          break;
        case 'camera/reset':
        case 'event/emitted':
          break;
      }

      engineRef.current?.dispatch(action);
    },
    [notifyUiListeners]
  );

  const getInitialEngineState = useCallback((): WorldRenderState => {
    return { ...bufferedStateRef.current };
  }, []);

  const getInitialCameraMode = useCallback((): CameraModeId => {
    return bufferedCameraModeRef.current;
  }, []);

  const getInitialSimulationMode = useCallback((): LocalSimulationMode => {
    return bufferedSimulationModeRef.current;
  }, []);

  const recordSentInput = useCallback(
    (input: PlayerInputPayload, dtSeconds?: number, nowMs?: number): void => {
      engineRef.current?.recordSentInput(input, dtSeconds, nowMs);
    },
    []
  );

  return useMemo(
    () => ({
      engine,
      engineRef,
      uiSnapshot,
      dispatch,
      attachEngine,
      getInitialEngineState,
      getInitialCameraMode,
      getInitialSimulationMode,
      recordSentInput,
    }),
    [
      attachEngine,
      dispatch,
      engine,
      getInitialCameraMode,
      getInitialEngineState,
      getInitialSimulationMode,
      recordSentInput,
      uiSnapshot,
    ]
  );
}

const PalisadeViewportContext = createContext<PalisadeViewportController | null>(null);

export interface PalisadeViewportProviderProps {
  controller: PalisadeViewportController;
  children: ReactNode;
}

export function PalisadeViewportProvider({
  controller,
  children,
}: PalisadeViewportProviderProps) {
  return (
    <PalisadeViewportContext.Provider value={controller}>
      {children}
    </PalisadeViewportContext.Provider>
  );
}

export function usePalisadeViewport(): PalisadeViewportController {
  const ctx = useContext(PalisadeViewportContext);
  if (!ctx) {
    throw new Error('usePalisadeViewport must be used inside PalisadeViewportProvider');
  }
  return ctx;
}

export function useOptionalPalisadeViewport(): PalisadeViewportController | null {
  return useContext(PalisadeViewportContext);
}
