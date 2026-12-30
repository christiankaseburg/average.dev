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
      fpsLimit: '30',
      shadowsEnabled: false,
      defaultCameraMode: 'third-person',
      showControlHints: false,
    });

    expect(updated.masterVolume).toBe(100);
    expect(updated.musicVolume).toBe(0);
    expect(updated.graphicsQuality).toBe('low');
    expect(updated.resolutionScale).toBe('70');
    expect(updated.fpsLimit).toBe('30');
    expect(updated.shadowsEnabled).toBe(false);
    expect(updated.defaultCameraMode).toBe('third-person');
    expect(updated.showControlHints).toBe(false);
    expect(notifications).toBe(1);

    const stored = JSON.parse(
      window.localStorage.getItem(USER_SETTINGS_STORAGE_KEY) || '{}'
    );
    expect(stored.graphicsQuality).toBe('low');
    expect(stored.fpsLimit).toBe('30');
    expect(stored.shadowsEnabled).toBe(false);

    const uncapped = updateUserSettings({ fpsLimit: 'uncapped' });
    expect(uncapped.fpsLimit).toBe('uncapped');

    const sanitizedInvalid = updateUserSettings({
      fpsLimit: '144' as unknown as '60',
    });
    expect(sanitizedInvalid.fpsLimit).toBe('60');

    resetUserSettings();
    expect(getUserSettings()).toEqual(DEFAULT_USER_SETTINGS);
    expect(DEFAULT_USER_SETTINGS.fpsLimit).toBe('60');
    expect(DEFAULT_USER_SETTINGS.scoreboardInputMode).toBe('hold');

    const toggleMode = updateUserSettings({ scoreboardInputMode: 'toggle' });
    expect(toggleMode.scoreboardInputMode).toBe('toggle');
    expect(
      JSON.parse(window.localStorage.getItem(USER_SETTINGS_STORAGE_KEY) || '{}')
        .scoreboardInputMode
    ).toBe('toggle');
    const invalidMode = updateUserSettings({
      scoreboardInputMode: 'invalid' as unknown as 'hold',
    });
    expect(invalidMode.scoreboardInputMode).toBe('hold');
    unsubscribe();
  });

  it('migrates legacy stored settings with vsync safely to default fpsLimit', async () => {
    window.localStorage.setItem(
      USER_SETTINGS_STORAGE_KEY,
      JSON.stringify({ vsync: false, graphicsQuality: 'medium' })
    );
    const { vi } = await import('vitest');
    vi.resetModules();
    const freshStore = await import('./userSettingsStore');
    expect(freshStore.getUserSettings().graphicsQuality).toBe('medium');
    expect(freshStore.getUserSettings().fpsLimit).toBe('60');
    expect('vsync' in freshStore.getUserSettings()).toBe(false);
  });
});
