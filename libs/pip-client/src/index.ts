export {
  CropRegion,
  MonitorInfo,
  OverlayRect,
  PinnedCard,
  PipSettings,
  PipState,
  PlatformInfo,
  RequirementStatus,
  SettingsPatch,
  WindowInfo,
  WindowPreview,
} from './generated/average.dev/apps/pip-desktop/internal/pip/index.js';

export { PIP_CORNERS, PIP_EVENT_STATE_CHANGED } from './client/types';
export type { CropBox, PipClient, PipCorner, SnapCorner } from './client/types';
export { PipRuntimeError, getHostOS, isWailsRuntime, type HostOS } from './client/runtime';
export { createWailsPipClient, pipClient } from './client/wailsPipClient';
export {
  closeAppWindow,
  isAppWindowMaximised,
  minimiseAppWindow,
  toggleMaximiseAppWindow,
} from './client/windowChrome';
