import { describe, expect, it } from 'vitest';
import { CropRegion, WindowPreview } from '@average.dev/pip-client';
import { applyCropDrag, computeCropReadout, FULL_CROP, toDraftCrop } from './cropMath';

describe('cropMath', () => {
  it('normalizes draft crops from null or out-of-bounds CropRegion values', () => {
    expect(toDraftCrop(null)).toEqual(FULL_CROP);
    const clamped = toDraftCrop(new CropRegion({ x: -0.2, y: 0.9, width: 0.8, height: 0.5 }));
    expect(clamped.x).toBe(0);
    expect(clamped.y).toBe(0.9);
    expect(clamped.width).toBe(0.8);
    expect(clamped.height).toBeCloseTo(0.1);
  });

  it('resizes and moves within normalized bounds without inverting edges', () => {
    const resized = applyCropDrag({ x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, 'se', 0.2, -0.1);
    expect(resized.width).toBeCloseTo(0.7);
    expect(resized.height).toBeCloseTo(0.4);

    const moved = applyCropDrag({ x: 0.2, y: 0.2, width: 0.4, height: 0.4 }, 'move', 0.8, 0.8);
    expect(moved.x).toBeCloseTo(0.6);
    expect(moved.y).toBeCloseTo(0.6);
  });

  it('formats pixel and percentage dimension readouts', () => {
    const preview = new WindowPreview({ windowId: 1, imageUrl: '', width: 1000, height: 500 });
    expect(computeCropReadout({ x: 0, y: 0, width: 0.5, height: 0.4 }, preview)).toBe(
      '500×200px · 50%×40%',
    );
    expect(computeCropReadout({ x: 0, y: 0, width: 0.5, height: 0.4 }, null)).toBe('— · 50%×40%');
  });
});
