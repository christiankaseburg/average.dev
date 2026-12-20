import { useCallback, useMemo, useState } from 'react';
import {
  THUMBNAIL_ITEM_ENTRIES,
  formatAllProfilesExport,
  formatSingleProfileExport,
  getThumbnailDisplayProfile,
  type ThumbnailDisplayProfile,
} from '../components/arena/character/itemThumbnails';

export type ItemStudioExportMode = 'selected' | 'all';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createInitialProfiles(): Record<string, ThumbnailDisplayProfile> {
  const map: Record<string, ThumbnailDisplayProfile> = {};
  for (const entry of THUMBNAIL_ITEM_ENTRIES) {
    map[entry.key] = getThumbnailDisplayProfile(entry.key);
  }
  return map;
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

export interface UseItemStudioResult {
  selectedKey: string;
  profiles: Record<string, ThumbnailDisplayProfile>;
  activeProfile: ThumbnailDisplayProfile;
  exportMode: ItemStudioExportMode;
  exportSnippet: string;
  selectItem: (key: string) => void;
  updateRotation: (axis: 0 | 1 | 2, radians: number) => void;
  updateZoom: (zoom: number) => void;
  nudgeRotation: (dxRad: number, dyRad: number) => void;
  resetSelected: () => void;
  resetAll: () => void;
  setExportMode: (mode: ItemStudioExportMode) => void;
  isModified: (key: string) => boolean;
}

export function useItemStudio(): UseItemStudioResult {
  const [selectedKey, setSelectedKey] = useState<string>(
    THUMBNAIL_ITEM_ENTRIES[0]?.key ?? 'sword'
  );
  const [profiles, setProfiles] = useState<Record<string, ThumbnailDisplayProfile>>(
    createInitialProfiles
  );
  const [exportMode, setExportMode] = useState<ItemStudioExportMode>('selected');

  const activeProfile =
    profiles[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);

  const updateRotation = useCallback(
    (axis: 0 | 1 | 2, radians: number): void => {
      const clamped = clamp(radians, -Math.PI, Math.PI);
      setProfiles((prev) => {
        const current = prev[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);
        const nextRot: [number, number, number] = [
          current.rotation[0],
          current.rotation[1],
          current.rotation[2],
        ];
        nextRot[axis] = Number(clamped.toFixed(2));
        return {
          ...prev,
          [selectedKey]: { ...current, rotation: nextRot },
        };
      });
    },
    [selectedKey]
  );

  const nudgeRotation = useCallback(
    (dxRad: number, dyRad: number): void => {
      setProfiles((prev) => {
        const current = prev[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);
        const wrap = (v: number): number => {
          let next = v;
          while (next > Math.PI) next -= Math.PI * 2;
          while (next < -Math.PI) next += Math.PI * 2;
          return Number(next.toFixed(2));
        };
        return {
          ...prev,
          [selectedKey]: {
            ...current,
            rotation: [
              wrap(current.rotation[0] + dxRad),
              wrap(current.rotation[1] + dyRad),
              current.rotation[2],
            ],
          },
        };
      });
    },
    [selectedKey]
  );

  const updateZoom = useCallback(
    (zoom: number): void => {
      const clamped = Number(clamp(zoom, 0.4, 2.5).toFixed(2));
      setProfiles((prev) => {
        const current = prev[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);
        return {
          ...prev,
          [selectedKey]: { ...current, zoom: clamped },
        };
      });
    },
    [selectedKey]
  );

  const resetSelected = useCallback((): void => {
    setProfiles((prev) => ({
      ...prev,
      [selectedKey]: getThumbnailDisplayProfile(selectedKey),
    }));
  }, [selectedKey]);

  const resetAll = useCallback((): void => {
    setProfiles(createInitialProfiles());
  }, []);

  const isModified = useCallback(
    (key: string): boolean => {
      const current = profiles[key];
      const base = getThumbnailDisplayProfile(key);
      if (!current) return false;
      return (
        round2(current.zoom) !== round2(base.zoom) ||
        round2(current.rotation[0]) !== round2(base.rotation[0]) ||
        round2(current.rotation[1]) !== round2(base.rotation[1]) ||
        round2(current.rotation[2]) !== round2(base.rotation[2])
      );
    },
    [profiles]
  );

  const exportSnippet = useMemo(
    () =>
      exportMode === 'selected'
        ? formatSingleProfileExport(selectedKey, activeProfile)
        : formatAllProfilesExport(profiles),
    [exportMode, selectedKey, activeProfile, profiles]
  );

  return {
    selectedKey,
    profiles,
    activeProfile,
    exportMode,
    exportSnippet,
    selectItem: setSelectedKey,
    updateRotation,
    updateZoom,
    nudgeRotation,
    resetSelected,
    resetAll,
    setExportMode,
    isModified,
  };
}
