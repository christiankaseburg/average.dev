import type { PlayerBuild } from '@average.dev/palisade-shared';

export const ACCOUNT_BUILDS_STORAGE_KEY = 'palisade.accountBuilds.v1';

export interface PersistedAccountProfile {
  readonly version: 1;
  readonly defaultBuildId: string;
  readonly builds: readonly PlayerBuild[];
  readonly inventoryIds: readonly string[];
}

/**
 * Storage boundary for account builds and shared inventory.
 * Uses localStorage today; can be swapped for an HTTP/API adapter later
 * without changing UI or store consumers.
 */
export interface BuildStorageAdapter {
  load(): PersistedAccountProfile | null;
  save(profile: PersistedAccountProfile): void;
}

export const localStorageBuildAdapter: BuildStorageAdapter = {
  load(): PersistedAccountProfile | null {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(ACCOUNT_BUILDS_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<PersistedAccountProfile>;
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        parsed.version !== 1 ||
        !Array.isArray(parsed.builds) ||
        !Array.isArray(parsed.inventoryIds)
      ) {
        return null;
      }
      return parsed as PersistedAccountProfile;
    } catch {
      return null;
    }
  },

  save(profile: PersistedAccountProfile): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(ACCOUNT_BUILDS_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  },
};
