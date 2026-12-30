import { useSyncExternalStore } from 'react';
import {
  DEFAULT_BUILD_APPEARANCE,
  DEFAULT_FALLBACK_REGULAR_BUILD,
  EMPTY_BUILD_GEAR,
  STARTER_INVENTORY_ITEM_IDS,
  createStarterBuilds,
  getInventoryItem,
  sanitizePlayerBuildPayload,
  type CharacterBuildType,
  type PlayerBuild,
} from '@average.dev/palisade-shared';
import {
  localStorageBuildAdapter,
  type BuildStorageAdapter,
  type PersistedAccountProfile,
} from './buildStorageAdapter';
import {
  getCharacterPreferences,
  getSavedCharacterMaterialColors,
  setSavedFacialHairAssetKey,
  setSavedHairAssetKey,
  setSavedMaterialSlotColor,
} from './characterPreferencesStore';

export interface AccountBuildsSnapshot {
  readonly defaultBuildId: string;
  readonly builds: readonly PlayerBuild[];
  readonly inventoryIds: readonly string[];
}

const listeners = new Set<() => void>();
let activeAdapter: BuildStorageAdapter = localStorageBuildAdapter;

function sanitizeStoredBuild(raw: unknown): PlayerBuild | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as Partial<PlayerBuild>;
  if (typeof record.id !== 'string' || !record.id.trim()) {
    return null;
  }
  const payload = sanitizePlayerBuildPayload(record);
  return {
    id: record.id.trim(),
    ...payload,
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
  };
}

function mergeWithStarterInventory(ids: readonly string[]): string[] {
  const unique = new Set<string>(STARTER_INVENTORY_ITEM_IDS);
  for (const id of ids) {
    if (typeof id === 'string' && getInventoryItem(id)) {
      unique.add(id);
    }
  }
  return Array.from(unique);
}

function createInitialProfile(): PersistedAccountProfile {
  const starters = createStarterBuilds();
  const legacyPrefs = getCharacterPreferences();
  const legacyColors = getSavedCharacterMaterialColors();

  // Preserve any existing single-character customization into the first starter build.
  const first = starters[0];
  if (
    first &&
    (Object.keys(legacyPrefs.materialColors).length > 0 ||
      legacyPrefs.hairAssetKey !== null ||
      legacyPrefs.facialHairAssetKey !== null)
  ) {
    starters[0] = {
      ...first,
      appearance: {
        skinTone: legacyColors.Character_Skin ?? DEFAULT_BUILD_APPEARANCE.skinTone,
        clothColor: legacyColors.Character_Cloth ?? DEFAULT_BUILD_APPEARANCE.clothColor,
        hairColor: legacyColors.Character_Hair ?? DEFAULT_BUILD_APPEARANCE.hairColor,
        hairAssetKey: legacyPrefs.hairAssetKey,
        facialHairAssetKey: legacyPrefs.facialHairAssetKey,
      },
    };
  }

  return {
    version: 1,
    defaultBuildId: starters[0]?.id ?? DEFAULT_FALLBACK_REGULAR_BUILD.id,
    builds: starters,
    inventoryIds: [...STARTER_INVENTORY_ITEM_IDS],
  };
}

function loadOrSeedProfile(adapter: BuildStorageAdapter): AccountBuildsSnapshot {
  const loaded = adapter.load();
  if (loaded) {
    const validBuilds = loaded.builds
      .map((entry) => sanitizeStoredBuild(entry))
      .filter((entry): entry is PlayerBuild => entry !== null);
    if (validBuilds.length > 0) {
      const defaultBuildId = validBuilds.some((b) => b.id === loaded.defaultBuildId)
        ? loaded.defaultBuildId
        : validBuilds[0].id;
      return {
        defaultBuildId,
        builds: validBuilds,
        inventoryIds: mergeWithStarterInventory(loaded.inventoryIds),
      };
    }
  }

  const seeded = createInitialProfile();
  adapter.save(seeded);
  return {
    defaultBuildId: seeded.defaultBuildId,
    builds: seeded.builds,
    inventoryIds: seeded.inventoryIds,
  };
}

let currentSnapshot: AccountBuildsSnapshot = loadOrSeedProfile(activeAdapter);

function syncLegacyPreferencesFromBuild(build: PlayerBuild): void {
  setSavedMaterialSlotColor(['Character_Skin'], build.appearance.skinTone);
  setSavedMaterialSlotColor(['Character_Cloth'], build.appearance.clothColor);
  setSavedMaterialSlotColor(['Character_Hair'], build.appearance.hairColor);
  setSavedHairAssetKey(build.appearance.hairAssetKey);
  setSavedFacialHairAssetKey(build.appearance.facialHairAssetKey);
}

function commitSnapshot(next: AccountBuildsSnapshot): void {
  currentSnapshot = next;
  activeAdapter.save({
    version: 1,
    defaultBuildId: next.defaultBuildId,
    builds: next.builds,
    inventoryIds: next.inventoryIds,
  });
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeAccountBuilds(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAccountBuildsSnapshot(): AccountBuildsSnapshot {
  return currentSnapshot;
}

export function useAccountBuilds(): AccountBuildsSnapshot {
  return useSyncExternalStore(
    subscribeAccountBuilds,
    getAccountBuildsSnapshot,
    () => currentSnapshot
  );
}

export function getDefaultBuild(): PlayerBuild {
  const found = currentSnapshot.builds.find(
    (build) => build.id === currentSnapshot.defaultBuildId
  );
  return found ?? currentSnapshot.builds[0] ?? DEFAULT_FALLBACK_REGULAR_BUILD;
}

export function getBuildByIdOrFallback(buildId: string | null | undefined): PlayerBuild {
  if (buildId) {
    const found = currentSnapshot.builds.find((build) => build.id === buildId);
    if (found) {
      return found;
    }
  }
  return getDefaultBuild();
}

export function hasInventoryItem(itemId: string): boolean {
  return currentSnapshot.inventoryIds.includes(itemId);
}

export function unlockInventoryItem(itemId: string): void {
  if (!getInventoryItem(itemId) || currentSnapshot.inventoryIds.includes(itemId)) {
    return;
  }
  commitSnapshot({
    ...currentSnapshot,
    inventoryIds: [...currentSnapshot.inventoryIds, itemId],
  });
}

export function setDefaultBuildId(buildId: string): void {
  const target = currentSnapshot.builds.find((build) => build.id === buildId);
  if (!target || currentSnapshot.defaultBuildId === buildId) {
    return;
  }
  syncLegacyPreferencesFromBuild(target);
  commitSnapshot({
    ...currentSnapshot,
    defaultBuildId: buildId,
  });
}

export function saveBuild(build: PlayerBuild): PlayerBuild {
  const cleanedPayload = sanitizePlayerBuildPayload(build, build.classType);
  const nextBuild: PlayerBuild = {
    id: build.id,
    ...cleanedPayload,
    updatedAt: Date.now(),
  };
  const exists = currentSnapshot.builds.some((entry) => entry.id === nextBuild.id);
  const builds = exists
    ? currentSnapshot.builds.map((entry) =>
        entry.id === nextBuild.id ? nextBuild : entry
      )
    : [...currentSnapshot.builds, nextBuild];
  const defaultBuildId =
    builds.length === 1 ? nextBuild.id : currentSnapshot.defaultBuildId;

  if (nextBuild.id === defaultBuildId) {
    syncLegacyPreferencesFromBuild(nextBuild);
  }
  commitSnapshot({
    ...currentSnapshot,
    defaultBuildId,
    builds,
  });
  return nextBuild;
}

function generateBuildId(): string {
  return `build-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createNewBuild(
  name?: string,
  classType: CharacterBuildType = 'regular'
): PlayerBuild {
  const nextIndex = currentSnapshot.builds.length + 1;
  const fallbackName =
    name?.trim() || (classType === 'mage' ? `Mage Build ${nextIndex}` : `Warrior Build ${nextIndex}`);
  const draft: PlayerBuild = {
    id: generateBuildId(),
    name: fallbackName,
    classType,
    appearance: { ...DEFAULT_BUILD_APPEARANCE },
    gear: { ...EMPTY_BUILD_GEAR },
    weaponIds:
      classType === 'mage'
        ? ['weapon_mage_hands']
        : ['weapon_unarmed', 'weapon_sword_iron', 'weapon_bow_wood'],
    specialSkillId:
      classType === 'mage' && hasInventoryItem('skill_inferno_ascension')
        ? 'skill_inferno_ascension'
        : null,
    updatedAt: Date.now(),
  };
  return saveBuild(draft);
}

export function duplicateBuild(buildId: string): PlayerBuild | null {
  const source = currentSnapshot.builds.find((entry) => entry.id === buildId);
  if (!source) {
    return null;
  }
  const copyName = `${source.name} Copy`.slice(0, 28);
  return saveBuild({
    ...source,
    id: generateBuildId(),
    name: copyName,
    updatedAt: Date.now(),
  });
}

export function deleteBuild(buildId: string): boolean {
  if (currentSnapshot.builds.length <= 1) {
    return false;
  }
  const nextBuilds = currentSnapshot.builds.filter((entry) => entry.id !== buildId);
  if (nextBuilds.length === currentSnapshot.builds.length) {
    return false;
  }
  const nextDefaultId =
    currentSnapshot.defaultBuildId === buildId
      ? nextBuilds[0].id
      : currentSnapshot.defaultBuildId;
  commitSnapshot({
    ...currentSnapshot,
    defaultBuildId: nextDefaultId,
    builds: nextBuilds,
  });
  return true;
}

/**
 * Replaces the storage adapter and reloads state (used by unit tests).
 */
export function resetAccountBuildsForTests(adapter?: BuildStorageAdapter): void {
  activeAdapter = adapter ?? localStorageBuildAdapter;
  currentSnapshot = loadOrSeedProfile(activeAdapter);
  for (const listener of listeners) {
    listener();
  }
}
