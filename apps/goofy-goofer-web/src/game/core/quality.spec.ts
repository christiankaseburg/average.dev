import { describe, expect, it } from 'vitest';
import { QUALITY_PROFILES, getQualityProfile, resolveQualityTier, type DeviceInfo } from './quality';

const desktop: DeviceInfo = { coarsePointer: false, smallScreen: false, cores: 12 };

describe('quality tiers', () => {
  it('respects an explicit setting', () => {
    expect(resolveQualityTier('low', desktop)).toBe('low');
    expect(resolveQualityTier('high', { coarsePointer: true, smallScreen: true, cores: 2 })).toBe('high');
  });

  it('auto: high on strong desktops', () => {
    expect(resolveQualityTier('auto', desktop)).toBe('high');
    expect(resolveQualityTier('auto', { ...desktop, cores: undefined })).toBe('high');
  });

  it('auto: low on coarse pointers, small screens and <= 4 cores', () => {
    expect(resolveQualityTier('auto', { ...desktop, coarsePointer: true })).toBe('low');
    expect(resolveQualityTier('auto', { ...desktop, smallScreen: true })).toBe('low');
    expect(resolveQualityTier('auto', { ...desktop, cores: 4 })).toBe('low');
    expect(resolveQualityTier('auto', { ...desktop, cores: 8 })).toBe('high');
  });

  it('profiles cap DPR, disable shadows/AA on low', () => {
    expect(QUALITY_PROFILES.low.dprMax).toBe(1.5);
    expect(QUALITY_PROFILES.low.shadows).toBe(false);
    expect(QUALITY_PROFILES.low.antialias).toBe(false);
    expect(QUALITY_PROFILES.high.dprMax).toBe(2);
    expect(QUALITY_PROFILES.high.shadows).toBe(true);
    expect(getQualityProfile('auto', { ...desktop, coarsePointer: true }).tier).toBe('low');
  });
});
