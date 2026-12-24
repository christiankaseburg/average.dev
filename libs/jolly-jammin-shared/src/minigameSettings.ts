import { isMinigameId, type MinigameId } from './minigames';

export type FrostyDropSpeedId = 'slow' | 'normal' | 'fast' | 'chaos';
export type GameSettingsValues = Record<string, string>;

export interface MinigameSettingOption {
  value: string;
  label: string;
  hint?: string;
}

export interface MinigameSettingDef {
  key: string;
  label: string;
  description?: string;
  defaultValue: string;
  options: readonly MinigameSettingOption[];
}

/**
 * Declarative per-minigame settings registry.
 * Add a setting entry here and the lobby UI, validation, and Colyseus sync pick it up automatically.
 */
export const MINIGAME_SETTINGS_REGISTRY: Readonly<
  Partial<Record<MinigameId, readonly MinigameSettingDef[]>>
> = {
  frosty_tiles: [
    {
      key: 'dropSpeed',
      label: 'Tile fall speed',
      defaultValue: 'normal',
      options: [
        { value: 'slow', label: 'Slow', hint: 'Relaxed pace' },
        { value: 'normal', label: 'Normal', hint: 'Classic pace' },
        { value: 'fast', label: 'Fast', hint: 'Brisk & snappy' },
        { value: 'chaos', label: 'Chaos', hint: 'Rapid drops!' },
      ],
    },
  ],
};

/** Composite map key stored in Colyseus `PartyState.gameSettings` (`"<minigameId>:<key>"`). */
export function gameSettingCompositeKey(minigameId: MinigameId, key: string): string {
  return `${minigameId}:${key}`;
}

export function getMinigameSettingDefs(minigameId: MinigameId): readonly MinigameSettingDef[] {
  return MINIGAME_SETTINGS_REGISTRY[minigameId] ?? [];
}

export function findMinigameSettingDef(
  minigameId: unknown,
  key: unknown,
): MinigameSettingDef | null {
  if (!isMinigameId(minigameId) || typeof key !== 'string') return null;
  return getMinigameSettingDefs(minigameId).find((def) => def.key === key) ?? null;
}

export function isValidMinigameSetting(
  minigameId: unknown,
  key: unknown,
  value: unknown,
): value is string {
  if (typeof value !== 'string') return false;
  const def = findMinigameSettingDef(minigameId, key);
  return def !== null && def.options.some((opt) => opt.value === value);
}

/** Returns the stored value if valid for that minigame setting, otherwise its declared default. */
export function resolveGameSetting(
  values: Readonly<Record<string, string>> | undefined,
  minigameId: MinigameId,
  key: string,
): string {
  const def = findMinigameSettingDef(minigameId, key);
  if (!def) return '';
  const stored = values?.[gameSettingCompositeKey(minigameId, key)];
  if (stored !== undefined && def.options.some((opt) => opt.value === stored)) {
    return stored;
  }
  return def.defaultValue;
}

/** Strips unknown or invalid keys from a raw composite-key map. */
export function normalizeGameSettings(
  raw: Readonly<Record<string, string>> | undefined,
): GameSettingsValues {
  const out: GameSettingsValues = {};
  if (!raw) return out;
  for (const [compositeKey, value] of Object.entries(raw)) {
    const sep = compositeKey.indexOf(':');
    if (sep <= 0) continue;
    const minigameId = compositeKey.slice(0, sep);
    const key = compositeKey.slice(sep + 1);
    if (isValidMinigameSetting(minigameId, key, value)) {
      out[compositeKey] = value;
    }
  }
  return out;
}
