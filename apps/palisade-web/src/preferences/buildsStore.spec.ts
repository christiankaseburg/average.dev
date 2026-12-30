import { beforeEach, describe, expect, it } from 'vitest';
import type { BuildStorageAdapter, PersistedAccountProfile } from './buildStorageAdapter';
import {
  createNewBuild,
  deleteBuild,
  duplicateBuild,
  getAccountBuildsSnapshot,
  getDefaultBuild,
  hasInventoryItem,
  resetAccountBuildsForTests,
  saveBuild,
  setDefaultBuildId,
} from './buildsStore';
import { resetSavedCharacterPreferences, setSavedHairAssetKey } from './characterPreferencesStore';

function createMemoryAdapter(initial: PersistedAccountProfile | null = null): {
  adapter: BuildStorageAdapter;
  getSaved: () => PersistedAccountProfile | null;
} {
  let state = initial;
  return {
    adapter: {
      load: () => state,
      save: (profile) => {
        state = profile;
      },
    },
    getSaved: () => state,
  };
}

describe('buildsStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSavedCharacterPreferences();
  });

  it('seeds starter builds + shared inventory and migrates legacy hair preferences', () => {
    setSavedHairAssetKey('hair_topknot');
    const memory = createMemoryAdapter(null);
    resetAccountBuildsForTests(memory.adapter);

    const snapshot = getAccountBuildsSnapshot();
    expect(snapshot.builds.length).toBe(2);
    expect(snapshot.builds[0].appearance.hairAssetKey).toBe('hair_topknot');
    expect(hasInventoryItem('weapon_sword_iron')).toBe(true);
    expect(hasInventoryItem('weapon_bow_fire')).toBe(true);
    expect(hasInventoryItem('skill_inferno_ascension')).toBe(true);
    expect(memory.getSaved()?.defaultBuildId).toBe(snapshot.defaultBuildId);
  });

  it('supports CRUD, explicit save, default build switching, and prevents deleting last build', () => {
    const memory = createMemoryAdapter(null);
    resetAccountBuildsForTests(memory.adapter);

    const created = createNewBuild('Arena Duelist', 'regular');
    expect(getAccountBuildsSnapshot().builds.some((b) => b.id === created.id)).toBe(true);

    const updated = saveBuild({ ...created, name: 'Champion Duelist' });
    expect(updated.name).toBe('Champion Duelist');

    setDefaultBuildId(created.id);
    expect(getDefaultBuild().id).toBe(created.id);

    const copy = duplicateBuild(created.id);
    expect(copy).not.toBeNull();
    expect(copy?.name).toContain('Champion Duelist Copy');

    expect(deleteBuild(created.id)).toBe(true);
    expect(getDefaultBuild().id).not.toBe(created.id);

    // Delete until only one remains.
    while (getAccountBuildsSnapshot().builds.length > 1) {
      deleteBuild(getAccountBuildsSnapshot().builds[0].id);
    }
    expect(deleteBuild(getAccountBuildsSnapshot().builds[0].id)).toBe(false);
  });
});
