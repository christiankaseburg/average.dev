export type CameraPerspective = 'isometric' | 'arpg' | 'ots';

export const CAMERA_PERSPECTIVES: readonly CameraPerspective[] = [
  'isometric',
  'arpg',
  'ots',
] as const;

export const DEFAULT_CAMERA_PERSPECTIVE: CameraPerspective = 'isometric';

export const PERSPECTIVE_STORAGE_KEY = 'barrowfolk_camera_perspective';

export const DEFAULT_ISOMETRIC_CAMERA_YAW = Math.PI / 4;
export const DEFAULT_ISOMETRIC_DISTANCE = 22;
export const MIN_ISOMETRIC_DISTANCE = 11;
export const MAX_ISOMETRIC_DISTANCE = 36;
export const ISOMETRIC_ELEVATION_RAD = 0.91; // ~52 deg top-down isometric pitch

export interface PerspectiveMeta {
  id: CameraPerspective;
  label: string;
  shortLabel: string;
  fov: number;
  allowOrbit: boolean;
}

export const PERSPECTIVE_CONFIG: Readonly<Record<CameraPerspective, PerspectiveMeta>> = {
  isometric: {
    id: 'isometric',
    label: 'Isometric',
    shortLabel: 'Iso',
    fov: 32,
    allowOrbit: true,
  },
  arpg: {
    id: 'arpg',
    label: '3/4 ARPG',
    shortLabel: '3/4',
    fov: 36,
    allowOrbit: false,
  },
  ots: {
    id: 'ots',
    label: 'Over-Shoulder',
    shortLabel: 'OTS',
    fov: 56,
    allowOrbit: true,
  },
};

export const ARPG_CAMERA_PARAMS = {
  lockedYaw: DEFAULT_ISOMETRIC_CAMERA_YAW,
  pitchRad: 0.82, // ~47 deg 3/4 ARPG pitch
  defaultDistance: 19,
  minDistance: 13,
  maxDistance: 28,
} as const;

export const OTS_CAMERA_PARAMS = {
  fov: 56,
  adsFov: 44,
  defaultDistance: 4.4,
  adsDistance: 3.1,
  minDistance: 1.15,
  shoulderOffset: 0.65,
  shoulderHeight: 1.48,
  minPitchRad: -0.35,
  maxPitchRad: 0.72,
  defaultPitchRad: 0.14,
  lookAheadDistance: 24,
  minCameraY: 0.45,
} as const;

export function isCameraPerspective(value: unknown): value is CameraPerspective {
  return value === 'isometric' || value === 'arpg' || value === 'ots';
}

export function cyclePerspective(current: CameraPerspective): CameraPerspective {
  const index = CAMERA_PERSPECTIVES.indexOf(current);
  if (index === -1) return DEFAULT_CAMERA_PERSPECTIVE;
  return CAMERA_PERSPECTIVES[(index + 1) % CAMERA_PERSPECTIVES.length];
}

export function loadSavedPerspective(): CameraPerspective {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_CAMERA_PERSPECTIVE;
    }
    const raw = window.localStorage.getItem(PERSPECTIVE_STORAGE_KEY);
    return isCameraPerspective(raw) ? raw : DEFAULT_CAMERA_PERSPECTIVE;
  } catch {
    return DEFAULT_CAMERA_PERSPECTIVE;
  }
}

export function savePerspective(perspective: CameraPerspective): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PERSPECTIVE_STORAGE_KEY, perspective);
  } catch {
    // Ignore storage quota or privacy-mode failures.
  }
}
