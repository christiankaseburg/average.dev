import type {
  CropRegion,
  MonitorInfo,
  PipState,
  PlatformInfo,
  SettingsPatch,
  WindowInfo,
  WindowPreview,
} from '../generated/average.dev/apps/pip-desktop/internal/pip/index.js';

export const PIP_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;

export type PipCorner = (typeof PIP_CORNERS)[number];
export type SnapCorner = 'none' | PipCorner;

export type CropBox = Pick<CropRegion, 'x' | 'y' | 'width' | 'height'>;

export const PIP_EVENT_STATE_CHANGED = 'pip:state-changed';

export interface PipClient {
  getPlatformInfo(): Promise<PlatformInfo>;
  requestScreenCapturePermission(): Promise<PlatformInfo>;
  openScreenCaptureSettings(): Promise<void>;
  listWindows(): Promise<WindowInfo[]>;
  listMonitors(): Promise<MonitorInfo[]>;
  getState(): Promise<PipState>;
  createPin(windowId: number): Promise<PipState>;
  deletePin(pinId: string): Promise<PipState>;
  focusPin(pinId: string): Promise<PipState>;
  setHighlightedPin(pinId: string): Promise<void>;
  clearSelection(): Promise<PipState>;
  setCardVisible(pinId: string, visible: boolean): Promise<PipState>;
  setOpacity(opacity: number): Promise<PipState>;
  setClickThrough(enabled: boolean): Promise<PipState>;
  toggleClickThrough(): Promise<PipState>;
  snapToCorner(pinId: string, corner: SnapCorner): Promise<PipState>;
  movePin(pinId: string, x: number, y: number, snap?: boolean): Promise<PipState>;
  resizePin(pinId: string, width: number, height: number): Promise<PipState>;
  capturePreview(pinId: string): Promise<WindowPreview>;
  setCropRegion(pinId: string, crop: CropBox): Promise<PipState>;
  clearCropRegion(pinId: string): Promise<PipState>;
  updateSettings(patch: Partial<SettingsPatch>): Promise<PipState>;
  setPaddingGuideVisible(visible: boolean): Promise<void>;
  onStateChanged(listener: (state: PipState) => void): () => void;
}
