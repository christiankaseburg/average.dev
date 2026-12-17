import type { HostOS, PipCorner } from '@average.dev/pip-client';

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

/**
 * Formats a canonical hotkey chord into OS-familiar modifier names for display.
 */
export function formatHotkeyLabel(chord: string, os: HostOS): string {
  if (os !== 'darwin') {
    return chord;
  }
  return chord
    .split('+')
    .map((part) => {
      const token = part.trim();
      switch (token.toLowerCase()) {
        case 'alt':
          return 'Option';
        case 'ctrl':
        case 'control':
          return 'Control';
        case 'win':
        case 'super':
          return 'Command';
        default:
          return token;
      }
    })
    .join('+');
}
