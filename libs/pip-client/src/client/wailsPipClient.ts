import { Events } from '@wailsio/runtime';
import {
  CropRegion,
  PipState,
  Service as PipServiceBindings,
  SettingsPatch,
  type MonitorInfo,
  type PlatformInfo,
  type WindowInfo,
  type WindowPreview,
} from '../generated/average.dev/apps/pip-desktop/internal/pip/index.js';
import { assertWailsRuntime, isWailsRuntime } from './runtime';
import { PIP_EVENT_STATE_CHANGED, type CropBox, type PipClient, type SnapCorner } from './types';

async function invokeWails<T>(operation: () => Promise<T>): Promise<T> {
  assertWailsRuntime();
  return operation();
}

/**
 * Creates the live PipClient backed by Wails v3 generated Go service bindings.
 */
export function createWailsPipClient(): PipClient {
  return {
    getPlatformInfo: (): Promise<PlatformInfo> =>
      invokeWails(() => PipServiceBindings.GetPlatformInfo()),
    requestScreenCapturePermission: (): Promise<PlatformInfo> =>
      invokeWails(() => PipServiceBindings.RequestScreenCapturePermission()),
    openScreenCaptureSettings: (): Promise<void> =>
      invokeWails(() => PipServiceBindings.OpenScreenCaptureSettings()),
    listWindows: (): Promise<WindowInfo[]> => invokeWails(() => PipServiceBindings.ListWindows()),
    listMonitors: (): Promise<MonitorInfo[]> => invokeWails(() => PipServiceBindings.ListMonitors()),
    getState: (): Promise<PipState> => invokeWails(() => PipServiceBindings.GetState()),
    createPin: (windowId: number): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.CreatePin(windowId)),
    deletePin: (pinId: string): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.DeletePin(pinId)),
    focusPin: (pinId: string): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.FocusPin(pinId)),
    setHighlightedPin: (pinId: string): Promise<void> =>
      invokeWails(() => PipServiceBindings.SetHighlightedPin(pinId)),
    clearSelection: (): Promise<PipState> => invokeWails(() => PipServiceBindings.ClearSelection()),
    setCardVisible: (pinId: string, visible: boolean): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.SetCardVisible(pinId, visible)),
    setOpacity: (opacity: number): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.SetOpacity(opacity)),
    setClickThrough: (enabled: boolean): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.SetClickThrough(enabled)),
    toggleClickThrough: (): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.ToggleClickThrough()),
    snapToCorner: (pinId: string, corner: SnapCorner): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.SnapToCorner(pinId, corner)),
    movePin: (pinId: string, x: number, y: number, snap = true): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.MovePin(pinId, x, y, snap)),
    resizePin: (pinId: string, width: number, height: number): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.ResizePin(pinId, width, height)),
    capturePreview: (pinId: string): Promise<WindowPreview> =>
      invokeWails(() => PipServiceBindings.CapturePreview(pinId)),
    setCropRegion: (pinId: string, crop: CropBox): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.SetCropRegion(pinId, new CropRegion(crop))),
    clearCropRegion: (pinId: string): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.ClearCropRegion(pinId)),
    updateSettings: (patch: Partial<SettingsPatch>): Promise<PipState> =>
      invokeWails(() => PipServiceBindings.UpdateSettings(new SettingsPatch(patch))),
    setPaddingGuideVisible: (visible: boolean): Promise<void> =>
      invokeWails(() => PipServiceBindings.SetPaddingGuideVisible(visible)),
    onStateChanged: (listener: (state: PipState) => void): (() => void) => {
      if (!isWailsRuntime()) {
        return () => undefined;
      }
      return Events.On(PIP_EVENT_STATE_CHANGED, (event) => {
        const payload = Array.isArray(event.data) ? event.data[0] : event.data;
        if (payload !== undefined && payload !== null) {
          listener(PipState.createFrom(payload));
        }
      });
    },
  };
}

export const pipClient: PipClient = createWailsPipClient();
