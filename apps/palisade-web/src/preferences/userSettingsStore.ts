import { useSyncExternalStore } from 'react';
import type { CameraModeId } from '../engine/camera/CameraMode';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ResolutionScaleOption = '100' | '85' | '70';
export type FpsLimitOption = '30' | '60' | 'uncapped';
export type ScoreboardInputMode = 'hold' | 'toggle';

export interface UserSettings {
  readonly masterVolume: number;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly graphicsQuality: GraphicsQuality;
  readonly resolutionScale: ResolutionScaleOption;
  readonly fpsLimit: FpsLimitOption;
  readonly fullscreen: boolean;
  readonly shadowsEnabled: boolean;
  readonly bloomEnabled: boolean;
  readonly defaultCameraMode: CameraModeId;
  readonly showControlHints: boolean;
  readonly scoreboardInputMode: ScoreboardInputMode;
}

export const USER_SETTINGS_STORAGE_KEY = 'palisade.userSettings';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  masterVolume: 100,
  musicVolume: 80,
  sfxVolume: 90,
  graphicsQuality: 'high',
  resolutionScale: '100',
  fpsLimit: '60',
  fullscreen: false,
  shadowsEnabled: true,
  bloomEnabled: true,
  defaultCameraMode: 'three-quarter',
  showControlHints: true,
  scoreboardInputMode: 'hold',
};

const listeners = new Set<() => void>();

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function sanitizeQuality(value: unknown): GraphicsQuality {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value;
  }
  return DEFAULT_USER_SETTINGS.graphicsQuality;
}

function sanitizeResolutionScale(value: unknown): ResolutionScaleOption {
  if (value === '100' || value === '85' || value === '70') {
    return value;
  }
  return DEFAULT_USER_SETTINGS.resolutionScale;
}

function sanitizeFpsLimit(value: unknown): FpsLimitOption {
  if (value === '30' || value === '60' || value === 'uncapped') {
    return value;
  }
  return DEFAULT_USER_SETTINGS.fpsLimit;
}

function sanitizeCameraMode(value: unknown): CameraModeId {
  if (value === 'three-quarter' || value === 'third-person' || value === 'free-orbit') {
    return value;
  }
  return DEFAULT_USER_SETTINGS.defaultCameraMode;
}

function sanitizeScoreboardInputMode(value: unknown): ScoreboardInputMode {
  if (value === 'hold' || value === 'toggle') {
    return value;
  }
  return DEFAULT_USER_SETTINGS.scoreboardInputMode;
}

function sanitizeSettings(raw: unknown): UserSettings {
  if (typeof raw !== 'object' || raw === null) {
    return DEFAULT_USER_SETTINGS;
  }
  const record = raw as Record<string, unknown>;
  return {
    masterVolume: clampVolume(record.masterVolume, DEFAULT_USER_SETTINGS.masterVolume),
    musicVolume: clampVolume(record.musicVolume, DEFAULT_USER_SETTINGS.musicVolume),
    sfxVolume: clampVolume(record.sfxVolume, DEFAULT_USER_SETTINGS.sfxVolume),
    graphicsQuality: sanitizeQuality(record.graphicsQuality),
    resolutionScale: sanitizeResolutionScale(record.resolutionScale),
    fpsLimit: sanitizeFpsLimit(record.fpsLimit),
    fullscreen:
      typeof record.fullscreen === 'boolean'
        ? record.fullscreen
        : DEFAULT_USER_SETTINGS.fullscreen,
    shadowsEnabled:
      typeof record.shadowsEnabled === 'boolean'
        ? record.shadowsEnabled
        : DEFAULT_USER_SETTINGS.shadowsEnabled,
    bloomEnabled:
      typeof record.bloomEnabled === 'boolean'
        ? record.bloomEnabled
        : DEFAULT_USER_SETTINGS.bloomEnabled,
    defaultCameraMode: sanitizeCameraMode(record.defaultCameraMode),
    showControlHints:
      typeof record.showControlHints === 'boolean'
        ? record.showControlHints
        : DEFAULT_USER_SETTINGS.showControlHints,
    scoreboardInputMode: sanitizeScoreboardInputMode(record.scoreboardInputMode),
  };
}

function readPersistedSettings(): UserSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_USER_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(USER_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_USER_SETTINGS;
    }
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

let currentSettings: UserSettings = readPersistedSettings();

function persistAndNotify(next: UserSettings): void {
  currentSettings = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(USER_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors.
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeUserSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getUserSettings(): UserSettings {
  return currentSettings;
}

export function updateUserSettings(partial: Partial<UserSettings>): UserSettings {
  const next = sanitizeSettings({ ...currentSettings, ...partial });
  persistAndNotify(next);
  return next;
}

export function resetUserSettings(): UserSettings {
  persistAndNotify(DEFAULT_USER_SETTINGS);
  return DEFAULT_USER_SETTINGS;
}

export function useUserSettings(): UserSettings {
  return useSyncExternalStore(
    subscribeUserSettings,
    getUserSettings,
    () => DEFAULT_USER_SETTINGS
  );
}
