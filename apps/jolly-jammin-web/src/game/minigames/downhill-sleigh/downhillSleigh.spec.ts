import { describe, expect, it } from 'vitest';
import { pointAtDownhill, projectOnDownhill } from '@average.dev/jolly-jammin-shared';
import { downhillPitchFor, tuckRiderTransform } from './DownhillSledVehicle';
import { buildDownhillCheckerStrip, buildDownhillRibbon, downhillProfiles } from './downhillTrackGeometry';
import { getDownhillTrackBundle } from './downhillWorld';

const { def, built } = getDownhillTrackBundle();

describe('downhillTrackGeometry', () => {
  it('builds descending open ribbons without wraparound', () => {
    const p = downhillProfiles(def.width, def.shoulder);
    const road = buildDownhillRibbon(built, p.road, () => '#ffffff');
    const pos = road.getAttribute('position');
    expect(pos.count).toBeGreaterThan(200);
    for (let i = 0; i < pos.count; i += 30) {
      const proj = projectOnDownhill(built, pos.getX(i), pos.getZ(i));
      expect(Math.abs(proj.lateral)).toBeLessThanOrEqual(def.width / 2 + 0.5);
    }
    expect(pos.getY(0)).toBeGreaterThan(pos.getY(pos.count - 1));
    expect(buildDownhillCheckerStrip(built, built.finishS).getAttribute('position').count).toBe(16 * 2 * 6);
  });

  it('aligns finish_arch directly with built.finishS and the finish checker strip centre', () => {
    const archEntry = def.decor.find((d) => d.kind === 'finish_arch');
    expect(archEntry).toBeDefined();
    expect(archEntry && 's' in archEntry ? archEntry.s : undefined).toBeUndefined();

    const archPoint = pointAtDownhill(built, built.finishS, 0);
    const strip = buildDownhillCheckerStrip(built, built.finishS);
    const pos = strip.getAttribute('position');
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < pos.count; i += 1) {
      cx += pos.getX(i);
      cz += pos.getZ(i);
    }
    cx /= pos.count;
    cz /= pos.count;
    expect(cx).toBeCloseTo(archPoint.x, 1);
    expect(cz).toBeCloseTo(archPoint.z, 1);
  });
});

describe('downhillPitchFor', () => {
  it('tilts nose downhill on a negative slope and noses up while jumping', () => {
    const groundedPitch = downhillPitchFor(-0.15, true, 'run');
    expect(groundedPitch).toBeGreaterThan(0);
    expect(downhillPitchFor(-0.15, false, 'jump')).toBeLessThan(groundedPitch);
    expect(downhillPitchFor(-0.15, false, 'fall')).toBeGreaterThan(groundedPitch);
  });
});

describe('tuckRiderTransform', () => {
  it('is identity when not tucking and ducks forward with aero squash when tucked', () => {
    expect(tuckRiderTransform(0)).toEqual({
      offsetY: 0,
      pitchX: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
    });
    const tucked = tuckRiderTransform(1);
    expect(tucked.offsetY).toBeLessThan(-0.15);
    expect(tucked.pitchX).toBeGreaterThan(0.4);
    expect(tucked.scaleY).toBeLessThan(1);
    expect(tucked.scaleZ).toBeGreaterThan(1);
  });
});
