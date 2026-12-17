import { describe, expect, it } from 'vitest';
import { PinnedCard, PipState, PlatformInfo, WindowInfo } from '@average.dev/pip-client';
import { filterWindows, pipReducer, toErrorMessage } from './pipReducer';
import { initialPipViewState } from './pipState.types';

describe('pipReducer', () => {
  it('transitions loading, refresh, search, and error states cleanly', () => {
    const platformInfo = new PlatformInfo({ os: 'darwin', isSupported: true });
    const windows = [new WindowInfo({ windowId: 1, title: 'Editor', processName: 'Code' })];
    const pipState = new PipState({
      focusedPinId: 'pin-1',
      pinnedCards: [
        new PinnedCard({
          id: 'pin-1',
          targetWindow: windows[0],
          cardVisible: true,
          activeCorner: 'top-left',
        }),
      ],
    });

    const loaded = pipReducer(initialPipViewState, {
      type: 'LOAD_SUCCEEDED',
      payload: { platformInfo, windows, monitors: [], pipState },
    });
    expect(loaded.isLoading).toBe(false);
    expect(loaded.platformInfo).toBe(platformInfo);
    expect(loaded.windows).toEqual(windows);
    expect(loaded.pipState).toBe(pipState);

    const refreshing = pipReducer(loaded, { type: 'REFRESH_STARTED' });
    expect(refreshing.isRefreshing).toBe(true);

    const errored = pipReducer(refreshing, { type: 'ERROR_SET', payload: 'Boom' });
    expect(errored.isRefreshing).toBe(false);
    expect(errored.error).toBe('Boom');

    const cleared = pipReducer(errored, { type: 'ERROR_CLEARED' });
    expect(cleared.error).toBeNull();
  });

  it('filters windows by title or process name and normalizes unknown errors', () => {
    const windows = [
      new WindowInfo({ windowId: 1, title: 'RuneLite - Zezima', processName: 'RuneLite.exe' }),
      new WindowInfo({ windowId: 2, title: 'Discord', processName: 'Discord.exe' }),
    ];

    expect(filterWindows(windows, '')).toHaveLength(2);
    expect(filterWindows(windows, 'runelite')).toHaveLength(1);
    expect(filterWindows(windows, 'discord.exe')).toHaveLength(1);

    expect(toErrorMessage(new Error('IPC offline'))).toBe('IPC offline');
    expect(toErrorMessage('raw string')).toBe('Unexpected Picture-in-Picture communication error');
  });
});
