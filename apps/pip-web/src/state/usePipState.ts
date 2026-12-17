import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type {
  CropBox,
  PipClient,
  PipState,
  SettingsPatch,
  SnapCorner,
  WindowPreview,
} from '@average.dev/pip-client';
import { usePipClient } from '../context/PipClientContext';
import { filterWindows, pipReducer, toErrorMessage } from './pipReducer';
import { initialPipViewState, type UsePipStateResult } from './pipState.types';

/**
 * Coordinates Picture-in-Picture backend calls, platform checks, real-time state events, and search state.
 */
export function usePipState(clientOverride?: PipClient): UsePipStateResult {
  const contextClient = usePipClient();
  const client = clientOverride ?? contextClient;
  const [state, dispatch] = useReducer(pipReducer, initialPipViewState);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    dispatch({ type: 'LOAD_STARTED' });

    client
      .getPlatformInfo()
      .then(async (platformInfo) => {
        if (!isMountedRef.current) {
          return;
        }
        if (!platformInfo.isSupported) {
          dispatch({
            type: 'LOAD_SUCCEEDED',
            payload: { platformInfo, windows: [], monitors: [], pipState: null },
          });
          return;
        }
        const [windows, current, monitors] = await Promise.all([
          client.listWindows(),
          client.getState(),
          client.listMonitors(),
        ]);
        if (!isMountedRef.current) {
          return;
        }
        dispatch({
          type: 'LOAD_SUCCEEDED',
          payload: { platformInfo, windows, monitors, pipState: current },
        });
      })
      .catch((err: unknown) => {
        if (isMountedRef.current) {
          dispatch({ type: 'ERROR_SET', payload: toErrorMessage(err) });
        }
      });

    const unsubscribe = client.onStateChanged((nextState: PipState) => {
      if (isMountedRef.current) {
        dispatch({ type: 'PIP_STATE_UPDATED', payload: nextState });
      }
    });

    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, [client]);

  const runMutation = useCallback(async (task: () => Promise<PipState>) => {
    try {
      const nextState = await task();
      if (isMountedRef.current) {
        dispatch({ type: 'PIP_STATE_UPDATED', payload: nextState });
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        dispatch({ type: 'ERROR_SET', payload: toErrorMessage(err) });
      }
    }
  }, []);

  const refreshWindows = useCallback(async () => {
    dispatch({ type: 'REFRESH_STARTED' });
    try {
      const [platformInfo, windows, monitors] = await Promise.all([
        client.getPlatformInfo(),
        client.listWindows(),
        client.listMonitors(),
      ]);
      if (isMountedRef.current) {
        dispatch({ type: 'PLATFORM_INFO_UPDATED', payload: platformInfo });
        dispatch({ type: 'WINDOWS_UPDATED', payload: { windows, monitors } });
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        dispatch({ type: 'ERROR_SET', payload: toErrorMessage(err) });
      }
    }
  }, [client]);

  const requestScreenCapturePermission = useCallback(async () => {
    try {
      const updated = await client.requestScreenCapturePermission();
      if (!isMountedRef.current) {
        return;
      }
      dispatch({ type: 'PLATFORM_INFO_UPDATED', payload: updated });
      if (updated.hasScreenCaptureConsent) {
        await refreshWindows();
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        dispatch({ type: 'ERROR_SET', payload: toErrorMessage(err) });
      }
    }
  }, [client, refreshWindows]);

  const openScreenCaptureSettings = useCallback(async () => {
    try {
      await client.openScreenCaptureSettings();
    } catch (err: unknown) {
      if (isMountedRef.current) {
        dispatch({ type: 'ERROR_SET', payload: toErrorMessage(err) });
      }
    }
  }, [client]);

  const setSearchQuery = useCallback((query: string) => {
    dispatch({ type: 'SEARCH_CHANGED', payload: query });
  }, []);

  const createPin = useCallback(
    (windowId: number) => runMutation(() => client.createPin(windowId)),
    [client, runMutation],
  );

  const deletePin = useCallback(
    (pinId: string) => runMutation(() => client.deletePin(pinId)),
    [client, runMutation],
  );

  const focusPin = useCallback(
    (pinId: string) => runMutation(() => client.focusPin(pinId)),
    [client, runMutation],
  );

  const setHighlightedPin = useCallback(
    (pinId: string) => {
      dispatch({ type: 'HIGHLIGHTED_PIN_CHANGED', payload: pinId });
      void client.setHighlightedPin(pinId).catch(() => {
        // Highlighting native border is best-effort visual feedback; ignore transient errors.
      });
    },
    [client],
  );

  const clearSelection = useCallback(
    () => runMutation(() => client.clearSelection()),
    [client, runMutation],
  );

  const setCardVisible = useCallback(
    (pinId: string, visible: boolean) => runMutation(() => client.setCardVisible(pinId, visible)),
    [client, runMutation],
  );

  const setOpacity = useCallback(
    (opacity: number) => runMutation(() => client.setOpacity(opacity)),
    [client, runMutation],
  );

  const toggleClickThrough = useCallback(
    () => runMutation(() => client.toggleClickThrough()),
    [client, runMutation],
  );

  const snapToCorner = useCallback(
    (pinId: string, corner: SnapCorner) => runMutation(() => client.snapToCorner(pinId, corner)),
    [client, runMutation],
  );

  const movePin = useCallback(
    (pinId: string, x: number, y: number, snap = true) =>
      runMutation(() => client.movePin(pinId, x, y, snap)),
    [client, runMutation],
  );

  const resizePin = useCallback(
    (pinId: string, width: number, height: number) =>
      runMutation(() => client.resizePin(pinId, width, height)),
    [client, runMutation],
  );

  const capturePreview = useCallback(
    async (pinId: string): Promise<WindowPreview | null> => {
      try {
        return await client.capturePreview(pinId);
      } catch (err: unknown) {
        if (isMountedRef.current) {
          dispatch({ type: 'ERROR_SET', payload: toErrorMessage(err) });
        }
        return null;
      }
    },
    [client],
  );

  const setCropRegion = useCallback(
    (pinId: string, crop: CropBox) => runMutation(() => client.setCropRegion(pinId, crop)),
    [client, runMutation],
  );

  const clearCropRegion = useCallback(
    (pinId: string) => runMutation(() => client.clearCropRegion(pinId)),
    [client, runMutation],
  );

  const updateSettings = useCallback(
    (patch: Partial<SettingsPatch>) => runMutation(() => client.updateSettings(patch)),
    [client, runMutation],
  );

  const setPaddingGuideVisible = useCallback(
    async (visible: boolean) => {
      try {
        await client.setPaddingGuideVisible(visible);
      } catch {
        // Guide overlay visibility is best-effort visual feedback; ignore transient errors.
      }
    },
    [client],
  );

  const clearError = useCallback(() => {
    dispatch({ type: 'ERROR_CLEARED' });
  }, []);

  const filteredWindows = useMemo(
    () => filterWindows(state.windows, state.searchQuery),
    [state.windows, state.searchQuery],
  );

  return {
    state,
    filteredWindows,
    refreshWindows,
    requestScreenCapturePermission,
    openScreenCaptureSettings,
    setSearchQuery,
    createPin,
    deletePin,
    focusPin,
    setHighlightedPin,
    clearSelection,
    setCardVisible,
    setOpacity,
    toggleClickThrough,
    snapToCorner,
    movePin,
    resizePin,
    capturePreview,
    setCropRegion,
    clearCropRegion,
    updateSettings,
    setPaddingGuideVisible,
    clearError,
  };
}
