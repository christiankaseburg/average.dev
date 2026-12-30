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
import type { GameEngine } from '../engine/core/GameEngine';
import type { ControlLockScope } from '../engine/input/ControlsLock';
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

export interface UseViewportControllerOptions {
  initialCameraMode?: CameraModeId;
  localSimulationMode?: LocalSimulationMode;
}

export interface ViewportActionsValue {
  readonly engineRef: RefObject<GameEngine | null>;
  dispatch: (action: EngineAction) => void;
  attachEngine: (engine: GameEngine | null) => void;
  getInitialEngineState: () => WorldRenderState;
  getInitialCameraMode: () => CameraModeId;
  getInitialSimulationMode: () => LocalSimulationMode;
  recordSentInput: (
    input: PlayerInputPayload,
    dtSeconds?: number,
    nowMs?: number
  ) => void;
}

export interface ViewportUiValue {
  readonly engine: GameEngine | null;
  readonly uiSnapshot: EngineUiSnapshot;
}

export interface ViewportController extends ViewportActionsValue, ViewportUiValue {}

/**
 * Coordinates a GameEngine instance with React without prop-drilling engine state
 * through page views or relying on sync useEffects inside GameCanvas.
 */
export function useViewportController(
  options: UseViewportControllerOptions = {}
): ViewportController {
  const initialCameraMode =
    options.initialCameraMode ?? getUserSettings().defaultCameraMode;
  const initialSimulationMode = options.localSimulationMode ?? 'none';

  const [engine, setEngine] = useState<GameEngine | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const bufferedStateRef = useRef<WorldRenderState>({ players: [] });
  const bufferedCameraModeRef = useRef<CameraModeId>(initialCameraMode);
  const bufferedSimulationModeRef = useRef<LocalSimulationMode>(initialSimulationMode);
  const bufferedBuildInputActiveRef = useRef<boolean>(false);
  const bufferedUiInputSuspendedRef = useRef<boolean>(false);
  const bufferedControlsLocksRef = useRef<
    Map<string, readonly ControlLockScope[] | undefined>
  >(new Map());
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
    (nextEngine: GameEngine | null): void => {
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
        if (bufferedUiInputSuspendedRef.current) {
          nextEngine.dispatch({
            type: 'ui/inputSuspendedSet',
            suspended: true,
          });
        }
        for (const [reason, scopes] of bufferedControlsLocksRef.current) {
          nextEngine.dispatch({
            type: 'controls/lockSet',
            reason,
            locked: true,
            scopes,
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
        case 'world/projectilesSynced':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            projectiles: action.projectiles,
          };
          break;
        case 'world/npcsSynced':
          bufferedStateRef.current = {
            ...bufferedStateRef.current,
            npcs: action.npcs,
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
        case 'ui/inputSuspendedSet':
          bufferedUiInputSuspendedRef.current = action.suspended;
          break;
        case 'controls/lockSet':
          if (action.locked) {
            bufferedControlsLocksRef.current.set(action.reason, action.scopes);
          } else {
            bufferedControlsLocksRef.current.delete(action.reason);
          }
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

const ViewportActionsContext = createContext<ViewportActionsValue | null>(null);
const ViewportUiContext = createContext<ViewportUiValue | null>(null);
const ViewportContext = createContext<ViewportController | null>(null);

export interface ViewportProviderProps {
  controller: ViewportController;
  children: ReactNode;
}

export function ViewportProvider({
  controller,
  children,
}: ViewportProviderProps) {
  const actionsValue = useMemo<ViewportActionsValue>(
    () => ({
      engineRef: controller.engineRef,
      dispatch: controller.dispatch,
      attachEngine: controller.attachEngine,
      getInitialEngineState: controller.getInitialEngineState,
      getInitialCameraMode: controller.getInitialCameraMode,
      getInitialSimulationMode: controller.getInitialSimulationMode,
      recordSentInput: controller.recordSentInput,
    }),
    [
      controller.attachEngine,
      controller.dispatch,
      controller.engineRef,
      controller.getInitialCameraMode,
      controller.getInitialEngineState,
      controller.getInitialSimulationMode,
      controller.recordSentInput,
    ]
  );

  const uiValue = useMemo<ViewportUiValue>(
    () => ({
      engine: controller.engine,
      uiSnapshot: controller.uiSnapshot,
    }),
    [controller.engine, controller.uiSnapshot]
  );

  return (
    <ViewportActionsContext.Provider value={actionsValue}>
      <ViewportUiContext.Provider value={uiValue}>
        <ViewportContext.Provider value={controller}>
          {children}
        </ViewportContext.Provider>
      </ViewportUiContext.Provider>
    </ViewportActionsContext.Provider>
  );
}

export function useViewportActions(): ViewportActionsValue {
  const ctx = useContext(ViewportActionsContext);
  if (!ctx) {
    throw new Error('useViewportActions must be used inside ViewportProvider');
  }
  return ctx;
}

export function useViewportUi(): ViewportUiValue {
  const ctx = useContext(ViewportUiContext);
  if (!ctx) {
    throw new Error('useViewportUi must be used inside ViewportProvider');
  }
  return ctx;
}

export function useViewport(): ViewportController {
  const ctx = useContext(ViewportContext);
  if (!ctx) {
    throw new Error('useViewport must be used inside ViewportProvider');
  }
  return ctx;
}

export function useOptionalViewport(): ViewportController | null {
  return useContext(ViewportContext);
}
