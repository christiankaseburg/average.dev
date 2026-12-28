import { useSyncExternalStore } from 'react';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  getAssetDefinition,
  getDefaultMaterialColors,
  isKnownAssetKey,
  type ModelInstanceOverrides,
} from '@average.dev/palisade-shared';

const STORAGE_KEY = 'palisade.characterPreferences';
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export interface CharacterPreferences {
  readonly materialColors: Readonly<Record<string, string>>;
  readonly hairAssetKey: string | null;
  readonly facialHairAssetKey: string | null;
}

const EMPTY_PREFERENCES: CharacterPreferences = {
  materialColors: {},
  hairAssetKey: null,
  facialHairAssetKey: null,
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

function sanitizeOptionalAssetKey(raw: unknown): string | null {
  return isKnownAssetKey(raw) ? raw : null;
}

function sanitizeStoredPreferences(raw: unknown): CharacterPreferences {
  if (typeof raw !== 'object' || raw === null) {
    return EMPTY_PREFERENCES;
  }
  const record = raw as Record<string, unknown>;
  const hairAssetKey = sanitizeOptionalAssetKey(record.hairAssetKey);
  const facialHairAssetKey = sanitizeOptionalAssetKey(record.facialHairAssetKey);

  // Support legacy { materialColorsByAsset: { character_base: ... } } payloads gracefully.
  const directColors = sanitizeColorRecord(record.materialColors);
  if (Object.keys(directColors).length > 0 || hairAssetKey || facialHairAssetKey) {
    return {
      materialColors: directColors,
      hairAssetKey,
      facialHairAssetKey,
    };
  }
  const byAsset = record.materialColorsByAsset;
  if (typeof byAsset === 'object' && byAsset !== null) {
    const baseColors = sanitizeColorRecord(
      (byAsset as Record<string, unknown>)[DEFAULT_CHARACTER_ASSET_KEY]
    );
    if (Object.keys(baseColors).length > 0) {
      return {
        materialColors: baseColors,
        hairAssetKey: null,
        facialHairAssetKey: null,
      };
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
  persistAndNotify({ ...currentPreferences, materialColors: updated });
}

export function setSavedHairAssetKey(hairAssetKey: string | null): void {
  const sanitized = hairAssetKey ? sanitizeOptionalAssetKey(hairAssetKey) : null;
  if (currentPreferences.hairAssetKey === sanitized) {
    return;
  }
  persistAndNotify({ ...currentPreferences, hairAssetKey: sanitized });
}

export function setSavedFacialHairAssetKey(facialHairAssetKey: string | null): void {
  const sanitized = facialHairAssetKey
    ? sanitizeOptionalAssetKey(facialHairAssetKey)
    : null;
  if (currentPreferences.facialHairAssetKey === sanitized) {
    return;
  }
  persistAndNotify({ ...currentPreferences, facialHairAssetKey: sanitized });
}

export function resetSavedCharacterPreferences(): void {
  if (
    Object.keys(currentPreferences.materialColors).length === 0 &&
    currentPreferences.hairAssetKey === null &&
    currentPreferences.facialHairAssetKey === null
  ) {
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
