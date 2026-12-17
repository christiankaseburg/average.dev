import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CropRegion,
  MonitorInfo,
  OverlayRect,
  PinnedCard,
  PipState,
  PlatformInfo,
  RequirementStatus,
  SettingsPatch,
  WindowInfo,
  WindowPreview,
} from '../generated/average.dev/apps/pip-desktop/internal/pip/index.js';
import { PipRuntimeError, getHostOS, isWailsRuntime } from './runtime';
import { PIP_EVENT_STATE_CHANGED } from './types';
import { createWailsPipClient } from './wailsPipClient';

const mockEventsOn = vi.hoisted(() => vi.fn());
const mockService = vi.hoisted(() => ({
  GetPlatformInfo: vi.fn(),
  RequestScreenCapturePermission: vi.fn(),
  OpenScreenCaptureSettings: vi.fn(),
  ListWindows: vi.fn(),
  ListMonitors: vi.fn(),
  GetState: vi.fn(),
  CreatePin: vi.fn(),
  DeletePin: vi.fn(),
  FocusPin: vi.fn(),
  SetHighlightedPin: vi.fn(),
  ClearSelection: vi.fn(),
  SetCardVisible: vi.fn(),
  SetOpacity: vi.fn(),
  SetClickThrough: vi.fn(),
  ToggleClickThrough: vi.fn(),
  SnapToCorner: vi.fn(),
  MovePin: vi.fn(),
  ResizePin: vi.fn(),
  CapturePreview: vi.fn(),
  SetCropRegion: vi.fn(),
  ClearCropRegion: vi.fn(),
  UpdateSettings: vi.fn(),
  SetPaddingGuideVisible: vi.fn(),
}));

vi.mock('@wailsio/runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@wailsio/runtime')>();
  return {
    ...actual,
    Events: {
      ...actual.Events,
      On: mockEventsOn,
    },
  };
});

vi.mock('../generated/average.dev/apps/pip-desktop/internal/pip/index.js', async () => {
  const actual = await vi.importActual<
    typeof import('../generated/average.dev/apps/pip-desktop/internal/pip/index.js')
  >('../generated/average.dev/apps/pip-desktop/internal/pip/index.js');

  return {
    ...actual,
    Service: mockService,
  };
});

interface MutableWailsWindow {
  _wails?: { environment?: { OS?: string } };
  chrome?: { webview?: { postMessage?: () => void } };
  webkit?: { messageHandlers?: { external?: { postMessage?: () => void } } };
}

function setWailsHost(
  mode: 'none' | 'wails-windows' | 'wails-darwin' | 'webview2' | 'wkwebview',
): void {
  const win = window as unknown as MutableWailsWindow;
  delete win._wails;
  delete win.chrome;
  delete win.webkit;

  if (mode === 'wails-windows') {
    win._wails = { environment: { OS: 'windows' } };
  } else if (mode === 'wails-darwin') {
    win._wails = { environment: { OS: 'darwin' } };
  } else if (mode === 'webview2') {
    win.chrome = { webview: { postMessage: () => undefined } };
  } else if (mode === 'wkwebview') {
    win.webkit = { messageHandlers: { external: { postMessage: () => undefined } } };
  }
}

describe('wailsPipClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setWailsHost('none');
  });

  afterEach(() => {
    setWailsHost('none');
  });

  it('detects Wails desktop runtime markers across Windows WebView2 and macOS WKWebView', () => {
    expect(isWailsRuntime()).toBe(false);
    expect(getHostOS()).toBe('unknown');

    setWailsHost('wails-windows');
    expect(isWailsRuntime()).toBe(true);
    expect(getHostOS()).toBe('windows');

    setWailsHost('wails-darwin');
    expect(isWailsRuntime()).toBe(true);
    expect(getHostOS()).toBe('darwin');

    setWailsHost('webview2');
    expect(isWailsRuntime()).toBe(true);

    setWailsHost('wkwebview');
    expect(isWailsRuntime()).toBe(true);
  });

  it('fails fast with PipRuntimeError when RPC methods are called outside Wails', async () => {
    const client = createWailsPipClient();
    await expect(client.getPlatformInfo()).rejects.toBeInstanceOf(PipRuntimeError);
    await expect(client.listWindows()).rejects.toBeInstanceOf(PipRuntimeError);
    await expect(client.getState()).rejects.toBeInstanceOf(PipRuntimeError);
    expect(mockService.ListWindows).not.toHaveBeenCalled();

    const unsubscribe = client.onStateChanged(vi.fn());
    expect(typeof unsubscribe).toBe('function');
    expect(mockEventsOn).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('delegates RPC calls to Wails Service bindings and wraps DTO arguments', async () => {
    setWailsHost('wails-darwin');
    const samplePlatform = new PlatformInfo({
      os: 'darwin',
      osVersion: 'macOS 14.6.1',
      isSupported: true,
      requiresScreenCaptureConsent: true,
      hasScreenCaptureConsent: true,
      requirements: [
        new RequirementStatus({
          id: 'os-version',
          satisfied: true,
          blocking: true,
        }),
      ],
    });
    const sampleState = new PipState({
      focusedPinId: 'pin-1',
      pinnedCards: [
        new PinnedCard({
          id: 'pin-1',
          targetWindow: new WindowInfo({ windowId: 42, title: 'Editor', processName: 'Code' }),
          cardVisible: true,
          activeCorner: 'top-right',
        }),
      ],
    });
    const sampleWindows = [new WindowInfo({ windowId: 42, title: 'Editor', processName: 'Code' })];
    const sampleMonitors = [
      new MonitorInfo({
        deviceName: 'Built-in Retina Display',
        bounds: new OverlayRect({ x: 0, y: 0, width: 1728, height: 1117 }),
        isPrimary: true,
      }),
    ];
    const samplePreview = new WindowPreview({
      windowId: 42,
      imageUrl: 'data:image/jpeg;base64,abc',
    });

    mockService.GetPlatformInfo.mockResolvedValue(samplePlatform);
    mockService.RequestScreenCapturePermission.mockResolvedValue(samplePlatform);
    mockService.OpenScreenCaptureSettings.mockResolvedValue(undefined);
    mockService.ListWindows.mockResolvedValue(sampleWindows);
    mockService.ListMonitors.mockResolvedValue(sampleMonitors);
    mockService.GetState.mockResolvedValue(sampleState);
    mockService.CreatePin.mockResolvedValue(sampleState);
    mockService.DeletePin.mockResolvedValue(sampleState);
    mockService.FocusPin.mockResolvedValue(sampleState);
    mockService.SetHighlightedPin.mockResolvedValue(undefined);
    mockService.ClearSelection.mockResolvedValue(sampleState);
    mockService.SetCardVisible.mockResolvedValue(sampleState);
    mockService.SetOpacity.mockResolvedValue(sampleState);
    mockService.SetClickThrough.mockResolvedValue(sampleState);
    mockService.ToggleClickThrough.mockResolvedValue(sampleState);
    mockService.SnapToCorner.mockResolvedValue(sampleState);
    mockService.MovePin.mockResolvedValue(sampleState);
    mockService.ResizePin.mockResolvedValue(sampleState);
    mockService.CapturePreview.mockResolvedValue(samplePreview);
    mockService.SetCropRegion.mockResolvedValue(sampleState);
    mockService.ClearCropRegion.mockResolvedValue(sampleState);
    mockService.UpdateSettings.mockResolvedValue(sampleState);
    mockService.SetPaddingGuideVisible.mockResolvedValue(undefined);

    const client = createWailsPipClient();

    expect(await client.getPlatformInfo()).toBe(samplePlatform);
    expect(await client.requestScreenCapturePermission()).toBe(samplePlatform);
    await client.openScreenCaptureSettings();
    expect(mockService.OpenScreenCaptureSettings).toHaveBeenCalledTimes(1);

    expect(await client.listWindows()).toBe(sampleWindows);
    expect(await client.listMonitors()).toBe(sampleMonitors);
    expect(await client.getState()).toBe(sampleState);
    expect(await client.createPin(42)).toBe(sampleState);
    expect(mockService.CreatePin).toHaveBeenCalledWith(42);

    await client.deletePin('pin-1');
    expect(mockService.DeletePin).toHaveBeenCalledWith('pin-1');

    await client.focusPin('pin-1');
    expect(mockService.FocusPin).toHaveBeenCalledWith('pin-1');

    await client.setHighlightedPin('pin-1');
    expect(mockService.SetHighlightedPin).toHaveBeenCalledWith('pin-1');

    await client.clearSelection();
    await client.setCardVisible('pin-1', false);
    expect(mockService.SetCardVisible).toHaveBeenCalledWith('pin-1', false);

    await client.setOpacity(0.6);
    await client.setClickThrough(true);
    await client.toggleClickThrough();
    await client.snapToCorner('pin-1', 'bottom-left');
    expect(mockService.SnapToCorner).toHaveBeenCalledWith('pin-1', 'bottom-left');

    await client.movePin('pin-1', 320, 180);
    expect(mockService.MovePin).toHaveBeenCalledWith('pin-1', 320, 180, true);

    await client.movePin('pin-1', 350, 200, false);
    expect(mockService.MovePin).toHaveBeenCalledWith('pin-1', 350, 200, false);

    await client.resizePin('pin-1', 480, 270);
    expect(mockService.ResizePin).toHaveBeenCalledWith('pin-1', 480, 270);

    expect(await client.capturePreview('pin-1')).toBe(samplePreview);
    expect(mockService.CapturePreview).toHaveBeenCalledWith('pin-1');

    await client.setCropRegion('pin-1', { x: 0.1, y: 0.2, width: 0.5, height: 0.5 });
    expect(mockService.SetCropRegion).toHaveBeenCalledWith('pin-1', expect.any(CropRegion));
    const cropArg = mockService.SetCropRegion.mock.calls[0][1];
    expect(cropArg).toBeInstanceOf(CropRegion);
    expect(cropArg).toMatchObject({ x: 0.1, y: 0.2, width: 0.5, height: 0.5 });

    await client.clearCropRegion('pin-1');
    expect(mockService.ClearCropRegion).toHaveBeenCalledWith('pin-1');

    await client.updateSettings({ opacity: 0.8, snapEnabled: false });
    const patchArg = mockService.UpdateSettings.mock.calls[0][0];
    expect(patchArg).toBeInstanceOf(SettingsPatch);
    expect(patchArg).toMatchObject({ opacity: 0.8, snapEnabled: false });

    await client.setPaddingGuideVisible(true);
    expect(mockService.SetPaddingGuideVisible).toHaveBeenCalledWith(true);
    await client.setPaddingGuideVisible(false);
    expect(mockService.SetPaddingGuideVisible).toHaveBeenCalledWith(false);
  });

  it('subscribes to Wails state events, normalizes array and scalar payloads, and unsubscribes', () => {
    setWailsHost('wails-windows');
    const unsubscribeSpy = vi.fn();
    let capturedHandler: ((event: { data: unknown }) => void) | undefined;

    mockEventsOn.mockImplementation(
      (_name: string, handler: (event: { data: unknown }) => void) => {
        capturedHandler = handler;
        return unsubscribeSpy;
      },
    );

    const client = createWailsPipClient();
    const listener = vi.fn();
    const unsubscribe = client.onStateChanged(listener);

    expect(mockEventsOn).toHaveBeenCalledWith(PIP_EVENT_STATE_CHANGED, expect.any(Function));

    capturedHandler?.({
      data: [
        {
          focusedPinId: 'pin-1',
          pinnedCards: [{ id: 'pin-1', cardVisible: true, activeCorner: 'bottom-left' }],
        },
      ],
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toBeInstanceOf(PipState);
    expect(listener.mock.calls[0][0].pinnedCards[0].activeCorner).toBe('bottom-left');

    capturedHandler?.({
      data: {
        focusedPinId: 'pin-2',
        pinnedCards: [{ id: 'pin-2', cardVisible: false, activeCorner: 'top-left' }],
      },
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls[1][0]).toBeInstanceOf(PipState);
    expect(listener.mock.calls[1][0].pinnedCards[0].activeCorner).toBe('top-left');

    capturedHandler?.({ data: null });
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });
});
