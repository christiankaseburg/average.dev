import type { QualitySetting } from '../../settings/settingsStore';

export type QualityTier = 'low' | 'high';

export interface QualityProfile {
  tier: QualityTier;
  /** Max device pixel ratio the canvas renders at. */
  dprMax: number;
  antialias: boolean;
  /** Real-time shadow maps (high only). Low uses a cheap blob shadow under each avatar. */
  shadows: boolean;
  shadowMapSize: number;
  snowCount: number;
  /** Capacity multiplier for pooled particle effects. */
  particleScale: number;
  marshmallows: number;
  decorScale: number;
}

export interface DeviceInfo {
  coarsePointer: boolean;
  smallScreen: boolean;
  cores: number | undefined;
}

export const QUALITY_PROFILES: Readonly<Record<QualityTier, QualityProfile>> = {
  low: {
    tier: 'low',
    dprMax: 1.5,
    antialias: false,
    shadows: false,
    shadowMapSize: 0,
    snowCount: 450,
    particleScale: 0.5,
    marshmallows: 18,
    decorScale: 0.6,
  },
  high: {
    tier: 'high',
    dprMax: 2,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    snowCount: 1400,
    particleScale: 1,
    marshmallows: 40,
    decorScale: 1,
  },
};

const SMALL_SCREEN_PX = 600;
const LOW_CORE_COUNT = 4;

export function detectDevice(): DeviceInfo {
  if (typeof window === 'undefined') {
    return { coarsePointer: false, smallScreen: false, cores: undefined };
  }
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const cores = typeof navigator === 'undefined' ? undefined : navigator.hardwareConcurrency;
  return {
    coarsePointer: coarse,
    smallScreen: Math.min(window.innerWidth, window.innerHeight) < SMALL_SCREEN_PX,
    cores,
  };
}

/** `auto` = low on touch devices, small screens or weak CPUs; otherwise high. */
export function resolveQualityTier(setting: QualitySetting, device: DeviceInfo): QualityTier {
  if (setting === 'low' || setting === 'high') return setting;
  const weakCpu = device.cores !== undefined && device.cores > 0 && device.cores <= LOW_CORE_COUNT;
  return device.coarsePointer || device.smallScreen || weakCpu ? 'low' : 'high';
}

export function getQualityProfile(setting: QualitySetting, device: DeviceInfo = detectDevice()): QualityProfile {
  return QUALITY_PROFILES[resolveQualityTier(setting, device)];
}
