import { useSyncExternalStore } from 'react';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  getAssetDefinition,
  getDefaultMaterialColors,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';

const STORAGE_KEY = 'palisade.characterPreferences';
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export interface CharacterPreferences {
  readonly materialColors: Readonly<Record<string, string>>;
}

const EMPTY_PREFERENCES: CharacterPreferences = {
  materialColors: {},
};

const listeners = new Set<() => void>();

function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed.toUpperCase() : null;
}

function sanitizeColorRecord(raw: unknown): Record<string, string> {
  const cleaned: Record<string, string> = {};
  if (typeof raw !== 'object' || raw === null) {
    return cleaned;
  }
  for (const [matName, rawHex] of Object.entries(raw as Record<string, unknown>)) {
    const normalized = normalizeHex(rawHex);
    if (normalized) {
      cleaned[matName] = normalized;
    }
  }
  return cleaned;
}

function sanitizeStoredPreferences(raw: unknown): CharacterPreferences {
  if (typeof raw !== 'object' || raw === null) {
    return EMPTY_PREFERENCES;
  }
  const record = raw as Record<string, unknown>;
  // Support legacy { materialColorsByAsset: { character_base: ... } } payloads gracefully.
  const directColors = sanitizeColorRecord(record.materialColors);
  if (Object.keys(directColors).length > 0) {
    return { materialColors: directColors };
  }
  const byAsset = record.materialColorsByAsset;
  if (typeof byAsset === 'object' && byAsset !== null) {
    const baseColors = sanitizeColorRecord(
      (byAsset as Record<string, unknown>)[DEFAULT_CHARACTER_ASSET_KEY]
    );
    if (Object.keys(baseColors).length > 0) {
      return { materialColors: baseColors };
    }
  }
  return EMPTY_PREFERENCES;
}

function readPersistedPreferences(): CharacterPreferences {
  if (typeof window === 'undefined') {
    return EMPTY_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return EMPTY_PREFERENCES;
    }
    return sanitizeStoredPreferences(JSON.parse(raw));
  } catch {
    return EMPTY_PREFERENCES;
  }
}

let currentPreferences: CharacterPreferences = readPersistedPreferences();

function persistAndNotify(next: CharacterPreferences): void {
  currentPreferences = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota/access errors.
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeCharacterPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCharacterPreferences(): CharacterPreferences {
  return currentPreferences;
}

/**
 * Returns the resolved material color map for the base character, combining
 * catalog defaults with saved user overrides.
 */
export function getSavedCharacterMaterialColors(): Record<string, string> {
  const defaults = getDefaultMaterialColors(
    getAssetDefinition(DEFAULT_CHARACTER_ASSET_KEY)
  );
  return {
    ...defaults,
    ...currentPreferences.materialColors,
  };
}

/**
 * Returns generic ModelInstanceOverrides for the base character ready to pass
 * directly into AssetManager.instantiateAsset(DEFAULT_CHARACTER_ASSET_KEY, overrides).
 */
export function getSavedCharacterOverrides(): ModelInstanceOverrides {
  return {
    materialColors: getSavedCharacterMaterialColors(),
  };
}

export function setSavedMaterialSlotColor(
  materialNames: readonly string[],
  hex: string
): void {
  const normalized = normalizeHex(hex);
  if (!normalized || materialNames.length === 0) {
    return;
  }
  const updated: Record<string, string> = { ...currentPreferences.materialColors };
  let changed = false;
  for (const matName of materialNames) {
    if (updated[matName] !== normalized) {
      updated[matName] = normalized;
      changed = true;
    }
  }
  if (!changed) {
    return;
  }
  persistAndNotify({ materialColors: updated });
}

export function resetSavedCharacterPreferences(): void {
  if (Object.keys(currentPreferences.materialColors).length === 0) {
    return;
  }
  persistAndNotify(EMPTY_PREFERENCES);
}

/**
 * App-level hook exposing saved base character customization preferences.
 * Completely decoupled from Developer Studio tools.
 */
export function useCharacterPreferences(): CharacterPreferences {
  return useSyncExternalStore(
    subscribeCharacterPreferences,
    getCharacterPreferences,
    () => currentPreferences
  );
}
