import { describe, expect, it } from 'vitest';
import {
  PALISADE_SCALE_ANCHORS,
  SCALE_ARCHETYPES,
  computeHeroHeightRatio,
  getScaleArchetype,
  type ScaleArchetypeId,
} from './scaleStandards';

describe('scaleStandards', () => {
  it('maintains coherent hero-to-fence-to-tower invariants', () => {
    expect(PALISADE_SCALE_ANCHORS.heroHeightMeters).toBe(1.7);
    expect(PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters).toBe(1.9);
    expect(PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters).toBeGreaterThan(
      PALISADE_SCALE_ANCHORS.heroHeightMeters
    );
    expect(PALISADE_SCALE_ANCHORS.towerDeckTargetHeightMeters).toBeGreaterThan(
      PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters
    );
    expect(PALISADE_SCALE_ANCHORS.doorOpeningMinHeightMeters).toBeGreaterThan(
      PALISADE_SCALE_ANCHORS.heroHeightMeters
    );
  });

  it('defines valid min <= max ranges for every scale archetype', () => {
    const ids = Object.keys(SCALE_ARCHETYPES) as ScaleArchetypeId[];
    expect(ids.length).toBeGreaterThanOrEqual(13);

    for (const id of ids) {
      const spec = getScaleArchetype(id);
      expect(spec.id).toBe(id);
      expect(spec.driverTargetMeters.min).toBeGreaterThan(0);
      expect(spec.driverTargetMeters.max).toBeGreaterThanOrEqual(
        spec.driverTargetMeters.min
      );
      expect(spec.totalHeightMeters.min).toBeGreaterThan(0);
      expect(spec.totalHeightMeters.max).toBeGreaterThanOrEqual(
        spec.totalHeightMeters.min
      );
    }
  });

  it('computes hero height ratios safely', () => {
    expect(computeHeroHeightRatio(1.7)).toBeCloseTo(1.0, 5);
    expect(computeHeroHeightRatio(1.9)).toBeCloseTo(1.9 / 1.7, 5);
    expect(computeHeroHeightRatio(5.52)).toBeCloseTo(5.52 / 1.7, 5);
    expect(computeHeroHeightRatio(0)).toBe(0);
    expect(computeHeroHeightRatio(-2)).toBe(0);
    expect(computeHeroHeightRatio(Number.NaN)).toBe(0);
  });
});
