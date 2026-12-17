import type { PipCorner } from '@average.dev/pip-client';

export type ControlsTab = 'quick' | 'behavior';

export const OPACITY_PRESETS: readonly number[] = [0.25, 0.5, 0.75, 1.0];

export const HOTKEY_OPTIONS: readonly string[] = [
  'Alt+Shift+T',
  'Ctrl+Shift+L',
  'Ctrl+Alt+H',
  'Alt+Shift+X',
];

export const CORNER_LABELS: Record<PipCorner, string> = {
  'top-left': 'Top Left',
  'top-right': 'Top Right',
  'bottom-left': 'Bottom Left',
  'bottom-right': 'Bottom Right',
};
