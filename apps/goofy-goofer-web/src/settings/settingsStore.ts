import { useSyncExternalStore } from 'react';
import { isSeasonId, type SeasonSetting } from '../season/season';

export type QualitySetting = 'auto' | 'low' | 'high';
export type TouchSetting = 'auto' | 'on' | 'off';

export interface Settings {
  playerName: string;
  /** 0..1 */
  sfxVolume: number;
  /** 0..1 */
  musicVolume: number;
  quality: QualitySetting;
  touchControls: TouchSetting;
  seasonPreview: SeasonSetting;
}

const STORAGE_KEY = 'goofy-goofer:settings';

export const DEFAULT_SETTINGS: Settings = {
  playerName: '',
  sfxVolume: 0.8,
  musicVolume: 0.5,
  quality: 'auto',
  touchControls: 'auto',
  seasonPreview: 'auto',
};

function clamp01(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

export function sanitizeSettings(raw: Partial<Settings> | null | undefined): Settings {
  const r = raw ?? {};
  return {
    playerName: typeof r.playerName === 'string' ? r.playerName.slice(0, 16) : DEFAULT_SETTINGS.playerName,
    sfxVolume: clamp01(r.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    musicVolume: clamp01(r.musicVolume, DEFAULT_SETTINGS.musicVolume),
    quality: r.quality === 'low' || r.quality === 'high' ? r.quality : 'auto',
    touchControls: r.touchControls === 'on' || r.touchControls === 'off' ? r.touchControls : 'auto',
    seasonPreview: isSeasonId(r.seasonPreview) ? r.seasonPreview : 'auto',
  };
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return sanitizeSettings(raw ? (JSON.parse(raw) as Partial<Settings>) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

type Listener = () => void;

class SettingsStore {
  private value: Settings = load();
  private readonly listeners = new Set<Listener>();

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): Settings => this.value;

  update(patch: Partial<Settings>): void {
    this.value = sanitizeSettings({ ...this.value, ...patch });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.value));
    } catch {
      /* storage unavailable */
    }
    this.listeners.forEach((l) => l());
  }
}

export const settingsStore = new SettingsStore();

export function useSettings(): Settings {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.get, settingsStore.get);
}
