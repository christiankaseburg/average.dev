import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_USER_SETTINGS,
  USER_SETTINGS_STORAGE_KEY,
  getUserSettings,
  resetUserSettings,
  subscribeUserSettings,
  updateUserSettings,
} from './userSettingsStore';

describe('userSettingsStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetUserSettings();
  });

  it('persists and clamps updated user settings', () => {
    let notifications = 0;
    const unsubscribe = subscribeUserSettings(() => {
      notifications += 1;
    });

    const updated = updateUserSettings({
      masterVolume: 140,
      musicVolume: -12,
      graphicsQuality: 'low',
      resolutionScale: '70',
      shadowsEnabled: false,
      defaultCameraMode: 'third-person',
      showControlHints: false,
    });

    expect(updated.masterVolume).toBe(100);
    expect(updated.musicVolume).toBe(0);
    expect(updated.graphicsQuality).toBe('low');
    expect(updated.resolutionScale).toBe('70');
    expect(updated.shadowsEnabled).toBe(false);
    expect(updated.defaultCameraMode).toBe('third-person');
    expect(updated.showControlHints).toBe(false);
    expect(notifications).toBe(1);

    const stored = JSON.parse(
      window.localStorage.getItem(USER_SETTINGS_STORAGE_KEY) || '{}'
    );
    expect(stored.graphicsQuality).toBe('low');
    expect(stored.shadowsEnabled).toBe(false);

    resetUserSettings();
    expect(getUserSettings()).toEqual(DEFAULT_USER_SETTINGS);
    unsubscribe();
  });
});
