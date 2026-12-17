import { Window } from '@wailsio/runtime';
import { isWailsRuntime } from './runtime';

/**
 * Minimizes the active Wails application window when running in the desktop runtime.
 */
export async function minimiseAppWindow(): Promise<void> {
  if (!isWailsRuntime()) {
    return;
  }
  await Window.Minimise();
}

/**
 * Toggles maximized/restored state of the active Wails application window and returns the resulting state.
 */
export async function toggleMaximiseAppWindow(): Promise<boolean> {
  if (!isWailsRuntime()) {
    return false;
  }
  await Window.ToggleMaximise();
  return Window.IsMaximised();
}

/**
 * Reports whether the active Wails application window is currently maximized.
 */
export async function isAppWindowMaximised(): Promise<boolean> {
  if (!isWailsRuntime()) {
    return false;
  }
  return Window.IsMaximised();
}

/**
 * Requests closing the active Wails application window (minimizes to tray per Go WindowClosing hook).
 */
export async function closeAppWindow(): Promise<void> {
  if (!isWailsRuntime()) {
    return;
  }
  await Window.Close();
}
