import type {
  CropBox,
  MonitorInfo,
  PipState,
  PlatformInfo,
  SettingsPatch,
  SnapCorner,
  WindowInfo,
  WindowPreview,
} from '@average.dev/pip-client';

export interface PipViewState {
  platformInfo: PlatformInfo | null;
  windows: WindowInfo[];
  monitors: MonitorInfo[];
  pipState: PipState | null;
  highlightedPinId: string;
  searchQuery: string;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
}

export type PipAction =
  | { type: 'LOAD_STARTED' }
  | {
      type: 'LOAD_SUCCEEDED';
      payload: {
        platformInfo: PlatformInfo;
        windows: WindowInfo[];
        monitors: MonitorInfo[];
        pipState: PipState | null;
      };
    }
  | { type: 'PLATFORM_INFO_UPDATED'; payload: PlatformInfo }
  | { type: 'REFRESH_STARTED' }
  | { type: 'WINDOWS_UPDATED'; payload: { windows: WindowInfo[]; monitors: MonitorInfo[] } }
  | { type: 'PIP_STATE_UPDATED'; payload: PipState }
  | { type: 'HIGHLIGHTED_PIN_CHANGED'; payload: string }
  | { type: 'SEARCH_CHANGED'; payload: string }
  | { type: 'ERROR_SET'; payload: string }
  | { type: 'ERROR_CLEARED' };

export const initialPipViewState: PipViewState = {
  platformInfo: null,
  windows: [],
  monitors: [],
  pipState: null,
  highlightedPinId: '',
  searchQuery: '',
  isLoading: true,
  isRefreshing: false,
  error: null,
};

export interface UsePipStateResult {
  state: PipViewState;
  filteredWindows: WindowInfo[];
  refreshWindows: () => Promise<void>;
  requestScreenCapturePermission: () => Promise<void>;
  openScreenCaptureSettings: () => Promise<void>;
  setSearchQuery: (query: string) => void;
  createPin: (windowId: number) => Promise<void>;
  deletePin: (pinId: string) => Promise<void>;
  focusPin: (pinId: string) => Promise<void>;
  setHighlightedPin: (pinId: string) => void;
  clearSelection: () => Promise<void>;
  setCardVisible: (pinId: string, visible: boolean) => Promise<void>;
  setOpacity: (opacity: number) => Promise<void>;
  toggleClickThrough: () => Promise<void>;
  snapToCorner: (pinId: string, corner: SnapCorner) => Promise<void>;
  movePin: (pinId: string, x: number, y: number, snap?: boolean) => Promise<void>;
  resizePin: (pinId: string, width: number, height: number) => Promise<void>;
  capturePreview: (pinId: string) => Promise<WindowPreview | null>;
  setCropRegion: (pinId: string, crop: CropBox) => Promise<void>;
  clearCropRegion: (pinId: string) => Promise<void>;
  updateSettings: (patch: Partial<SettingsPatch>) => Promise<void>;
  setPaddingGuideVisible: (visible: boolean) => Promise<void>;
  clearError: () => void;
}
