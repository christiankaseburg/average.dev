import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_SETTINGS,
  getUserSettings,
  resetUserSettings,
} from '../../../preferences/userSettingsStore';
import { useSettings } from './useSettings';

const setThemePreferenceMock = vi.fn();

vi.mock('../../../context/ThemeContext', () => ({
  useThemePreference: () => ({
    preference: 'dark',
    resolvedTheme: 'dark',
    setPreference: setThemePreferenceMock,
    toggleTheme: vi.fn(),
  }),
}));

describe('useSettings', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetUserSettings();
    vi.clearAllMocks();
  });

  it('updates draft, applies settings, and resets defaults', async () => {
    const { result } = renderHook(() => useSettings());

    act(() => {
      result.current.updateDraft('graphicsQuality', 'low');
      result.current.updateDraft('shadowsEnabled', false);
      result.current.setDraftTheme('light');
    });

    await act(async () => {
      await result.current.handleApply();
    });

    expect(getUserSettings().graphicsQuality).toBe('low');
    expect(getUserSettings().shadowsEnabled).toBe(false);
    expect(setThemePreferenceMock).toHaveBeenCalledWith('light');
    expect(result.current.statusMessage).toBe('Settings applied');

    act(() => {
      result.current.handleResetDefaults();
    });

    expect(getUserSettings()).toEqual(DEFAULT_USER_SETTINGS);
    expect(setThemePreferenceMock).toHaveBeenCalledWith('system');
    expect(result.current.statusMessage).toBe('Defaults restored');
  });
});