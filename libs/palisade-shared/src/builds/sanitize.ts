import {
  DEFAULT_CHARACTER_HAIR_COLOR,
  DEFAULT_CHARACTER_SKIN_COLOR,
  DEFAULT_SUBLIGACULUM_COLOR,
  getAssetDefinition,
} from '../assets/catalog';
import { getAllowedWeaponIdsForClass, getClassProfile } from '../combat/classes';
import { sanitizeSkillIdForClass } from '../combat/skills';
import { isWeaponId } from '../combat/weapons';
import type { WeaponId } from '../combat/types';
import { isCharacterBuildType, type CharacterBuildType } from '../player/combat';
import { DEFAULT_FALLBACK_REGULAR_BUILD } from './defaults';
import {
  BUILD_GEAR_SLOT_IDS,
  type BuildAppearance,
  type BuildGearLoadout,
  type BuildGearSlotId,
  type PlayerBuildPayload,
} from './types';

export const MAX_BUILD_NAME_LENGTH = 28;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const trimmed = raw.trim();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function sanitizeBuildName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_BUILD_NAME_LENGTH);
  return cleaned || fallback;
}

function sanitizeSlotAssetKey(raw: unknown, expectedSlot: string): string | null {
  if (typeof raw !== 'string' || !raw.trim()) {
    return null;
  }
  const def = getAssetDefinition(raw.trim());
  if (!def || def.equipment?.slot !== expectedSlot) {
    return null;
  }
  return def.key;
}

export function sanitizeBuildAppearance(raw: unknown): BuildAppearance {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    skinTone: sanitizeHexColor(record.skinTone, DEFAULT_CHARACTER_SKIN_COLOR),
    clothColor: sanitizeHexColor(record.clothColor, DEFAULT_SUBLIGACULUM_COLOR),
    hairColor: sanitizeHexColor(record.hairColor, DEFAULT_CHARACTER_HAIR_COLOR),
    hairAssetKey: sanitizeSlotAssetKey(record.hairAssetKey, 'hair'),
    facialHairAssetKey: sanitizeSlotAssetKey(record.facialHairAssetKey, 'facialHair'),
  };
}

export function sanitizeBuildGear(raw: unknown): BuildGearLoadout {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<BuildGearSlotId, string | null> = {
    helm: null,
    body: null,
    legs: null,
    boots: null,
    gloves: null,
    belt: null,
    cape: null,
  };
  for (const slot of BUILD_GEAR_SLOT_IDS) {
    out[slot] = sanitizeSlotAssetKey(record[slot], slot);
  }
  return out;
}

export function sanitizeBuildWeaponIds(
  classType: CharacterBuildType,
  rawWeaponIds: unknown
): WeaponId[] {
  const profile = getClassProfile(classType);
  const allowedSet = new Set<WeaponId>(getAllowedWeaponIdsForClass(classType));
  const result: WeaponId[] = [profile.defaultWeaponId];

  if (Array.isArray(rawWeaponIds)) {
    for (const candidate of rawWeaponIds) {
      if (isWeaponId(candidate) && allowedSet.has(candidate) && !result.includes(candidate)) {
        result.push(candidate);
      }
    }
  } else {
    return [...getAllowedWeaponIdsForClass(classType)];
  }

  return result;
}

/**
 * Authoritatively sanitizes any incoming build payload against shared catalogs,
 * falling back cleanly to valid defaults when fields are missing or invalid.
 */
export function sanitizePlayerBuildPayload(
  raw: unknown,
  fallbackClass: CharacterBuildType = 'regular'
): PlayerBuildPayload {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const classType: CharacterBuildType = isCharacterBuildType(record.classType)
    ? record.classType
    : fallbackClass;
  const fallbackName =
    classType === 'mage' ? 'Arcane Mage' : DEFAULT_FALLBACK_REGULAR_BUILD.name;

  return {
    name: sanitizeBuildName(record.name, fallbackName),
    classType,
    appearance: sanitizeBuildAppearance(record.appearance),
    gear: sanitizeBuildGear(record.gear),
    weaponIds: sanitizeBuildWeaponIds(classType, record.weaponIds),
    specialSkillId: sanitizeSkillIdForClass(classType, record.specialSkillId),
  };
}

export function serializeWeaponIdsCsv(weaponIds: readonly WeaponId[]): string {
  return weaponIds.join(',');
}

export function parseWeaponIdsCsv(
  csv: string | undefined,
  classType: CharacterBuildType
): WeaponId[] {
  if (!csv || !csv.trim()) {
    return [...getAllowedWeaponIdsForClass(classType)];
  }
  const tokens = csv
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return sanitizeBuildWeaponIds(classType, tokens);
}
