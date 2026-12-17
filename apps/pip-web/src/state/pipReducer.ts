import type { WindowInfo } from '@average.dev/pip-client';
import type { PipAction, PipViewState } from './pipState.types';

/**
 * Pure state reducer for the Picture-in-Picture control dashboard.
 */
export function pipReducer(state: PipViewState, action: PipAction): PipViewState {
  switch (action.type) {
    case 'LOAD_STARTED':
      return { ...state, isLoading: true, error: null };
    case 'LOAD_SUCCEEDED':
      return {
        ...state,
        platformInfo: action.payload.platformInfo,
        windows: action.payload.windows,
        monitors: action.payload.monitors,
        pipState: action.payload.pipState,
        isLoading: false,
        isRefreshing: false,
        error: null,
      };
    case 'PLATFORM_INFO_UPDATED':
      return {
        ...state,
        platformInfo: action.payload,
      };
    case 'REFRESH_STARTED':
      return { ...state, isRefreshing: true, error: null };
    case 'WINDOWS_UPDATED':
      return {
        ...state,
        windows: action.payload.windows,
        monitors: action.payload.monitors,
        isRefreshing: false,
      };
    case 'PIP_STATE_UPDATED':
      return { ...state, pipState: action.payload, error: null };
    case 'HIGHLIGHTED_PIN_CHANGED':
      return { ...state, highlightedPinId: action.payload };
    case 'SEARCH_CHANGED':
      return { ...state, searchQuery: action.payload };
    case 'ERROR_SET':
      return { ...state, isLoading: false, isRefreshing: false, error: action.payload };
    case 'ERROR_CLEARED':
      return { ...state, error: null };
    default:
      return state;
  }
}

/**
 * Filters desktop windows by case-insensitive title or process name match.
 */
export function filterWindows(windows: readonly WindowInfo[], searchQuery: string): WindowInfo[] {
  const query = searchQuery.trim().toLowerCase();
  if (!query) {
    return [...windows];
  }
  return windows.filter((win) => {
    const titleMatch = win.title.toLowerCase().includes(query);
    const procMatch = win.processName.toLowerCase().includes(query);
    return titleMatch || procMatch;
  });
}

/**
 * Converts an unknown thrown value into a user-facing error message.
 */
export function toErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Unexpected Picture-in-Picture communication error';
}
