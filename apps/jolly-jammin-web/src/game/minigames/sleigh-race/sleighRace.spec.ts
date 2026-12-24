import { describe, expect, it } from 'vitest';
import { SLEIGH, projectOnTrack } from '@average.dev/jolly-jammin-shared';
import { clipSpecFor, resolveClipName } from '../../core/avatars/AnimationController';
import { CHASE_CONFIG, createCameraPlan, lerpAngle, planChase } from '../../core/cameraMath';
import { DECOR_ASSET, layoutDecor } from './decorLayout';
import { getSleighTrackBundle } from './sleighWorld';
import { buildCheckerStrip, buildRibbon, trackProfiles } from './trackGeometry';
import {
  createDriftSparkMaterial,
  createRailGlowMaterial,
  driftChargeRatio,
  driftStageFor,
} from './effects/driftShaders';
import {
  driftEntryHop,
  driftVisualYaw,
  gallopTimeScale,
  hopHeight,
  leanFromYawRate,
  reindeerStateFor,
  smoothTo,
  spinAngle,
} from './vehicle/sleighVisualState';

const { def, built } = getSleighTrackBundle();

describe('sleighVisualState', () => {
  it('leans into turns (left turn → negative roll about +Z) and clamps', () => {
    expect(leanFromYawRate(2)).toBeLessThan(0);
    expect(leanFromYawRate(-2)).toBeGreaterThan(0);
    expect(Math.abs(leanFromYawRate(100))).toBeLessThanOrEqual(0.3);
    expect(Math.abs(leanFromYawRate(0))).toBe(0);
  });

  it('scales the gallop with speed', () => {
    expect(gallopTimeScale(0)).toBeCloseTo(0.6);
    expect(gallopTimeScale(SLEIGH.topSpeed)).toBeGreaterThan(gallopTimeScale(5));
    expect(gallopTimeScale(500)).toBeLessThanOrEqual(2.2);
  });

  it('spins two full turns during a spin-out and settles at 0', () => {
    expect(spinAngle(0)).toBe(0);
    expect(spinAngle(SLEIGH.spinSeconds)).toBeCloseTo(0, 5);
    expect(spinAngle(0.0001)).toBeCloseTo(Math.PI * 4, 1);
    expect(spinAngle(SLEIGH.spinSeconds / 2)).toBeGreaterThan(spinAngle(SLEIGH.spinSeconds * 0.9));
  });

  it('hops only while drifting and computes Mario-Kart entry hop + slip yaw', () => {
    expect(hopHeight(0, 1)).toBe(0);
    expect(hopHeight(1, 1)).toBeGreaterThan(0);
    expect(driftEntryHop(-0.1)).toBe(0);
    expect(driftEntryHop(0.09)).toBeGreaterThan(0.1);
    expect(driftEntryHop(0.2)).toBe(0);
    expect(driftVisualYaw(0)).toBe(0);
    expect(driftVisualYaw(1)).toBeLessThan(0);
    expect(driftVisualYaw(-1)).toBeGreaterThan(0);
  });

  it('maps drift charge into yellow -> orange -> blue stages and creates rail/spark shaders', () => {
    expect(driftChargeRatio(0, 1)).toBe(0);
    expect(driftStageFor(0, 1)).toBe('none');
    expect(driftStageFor(1, SLEIGH.driftChargeSeconds * 0.2)).toBe('yellow');
    expect(driftStageFor(1, SLEIGH.driftChargeSeconds * 0.65)).toBe('orange');
    expect(driftStageFor(1, SLEIGH.driftChargeSeconds)).toBe('blue');
    expect(driftChargeRatio(1, SLEIGH.driftChargeSeconds)).toBeCloseTo(1, 4);

    const spark = createDriftSparkMaterial();
    const rail = createRailGlowMaterial();
    expect(spark.uniforms.uCharge.value).toBe(0);
    expect(rail.uniforms.uIntensity.value).toBe(0);
    spark.dispose();
    rail.dispose();
  });

  it('smooths toward the target without overshooting', () => {
    expect(smoothTo(0, 1, 0.1, 10)).toBeGreaterThan(0);
    expect(smoothTo(0, 1, 100, 10)).toBeLessThanOrEqual(1);
    expect(smoothTo(0.5, 1, 0, 10)).toBe(0.5);
  });

  it('chooses reindeer clips from the server anim', () => {
    expect(reindeerStateFor('knocked', 10)).toBe('Dizzy');
    expect(reindeerStateFor('celebrate', 0)).toBe('Cheer');
    expect(reindeerStateFor('run', 8)).toBe('Gallop');
    expect(reindeerStateFor('idle', 0)).toBe('Idle');
  });
});

describe('seated character clips', () => {
  it('maps driving, spin-out and celebration to the Sit clips with Idle as fallback', () => {
    expect(clipSpecFor('run', true).name).toBe('Sit');
    expect(clipSpecFor('knocked', true).name).toBe('SitSpin');
    expect(clipSpecFor('celebrate', true).name).toBe('SitCheer');
    expect(clipSpecFor('run', false).name).toBe('Run');
    expect(resolveClipName(clipSpecFor('run', true), new Set(['Idle']))).toBe('Idle');
  });
});

describe('planChase', () => {
  it('puts the camera behind the sleigh and looks ahead, widening the FOV when boosting', () => {
    const plan = createCameraPlan();
    planChase(10, 0, 20, Math.PI, 0, 0, 1.6, plan);
    // Heading π means forward is -Z, so the camera sits at +Z.
    expect(plan.pz).toBeGreaterThan(20);
    expect(plan.lz).toBeLessThan(20);
    expect(plan.py).toBeCloseTo(CHASE_CONFIG.height);
    const base = plan.fov;
    planChase(10, 0, 20, Math.PI, 1, 1, 1.6, plan);
    expect(plan.fov).toBeGreaterThan(base);
  });

  it('lerps angles along the shortest arc', () => {
    expect(lerpAngle(3, -3, 0.5)).toBeGreaterThan(3);
    expect(lerpAngle(0, 1, 1)).toBeCloseTo(1);
  });
});

describe('track geometry', () => {
  it('builds ribbons whose vertices lie within the expected corridor', () => {
    const profiles = trackProfiles(def.width, def.shoulder);
    const road = buildRibbon(built, profiles.road, () => '#ffffff');
    const position = road.getAttribute('position');
    expect(position.count).toBeGreaterThan(300);
    for (let i = 0; i < position.count; i += 25) {
      const proj = projectOnTrack(built, position.getX(i), position.getZ(i));
      expect(Math.abs(proj.lateral)).toBeLessThanOrEqual(def.width / 2 + 0.5);
    }
    const bank = buildRibbon(built, profiles.bankLeft, () => '#ffffff');
    expect(bank.getAttribute('color').count).toBe(bank.getAttribute('position').count);
    expect(buildCheckerStrip(built, 0).getAttribute('position').count).toBe(14 * 2 * 6);
  });
});

describe('decor layout', () => {
  const layout = layoutDecor(def, built);

  it('is deterministic and keeps scenery off the drivable surface', () => {
    expect(layoutDecor(def, built)).toEqual(layout);
    for (const transforms of Object.values(layout.props)) {
      for (const t of transforms) {
        const proj = projectOnTrack(built, t.x, t.z);
        expect(Math.abs(proj.lateral)).toBeGreaterThan(def.width / 2 + def.shoulder);
      }
    }
  });

  it('places the start gate on the line and the lake beside the road', () => {
    expect(layout.gate).not.toBeNull();
    expect(layout.lake).not.toBeNull();
    if (layout.gate) expect(projectOnTrack(built, layout.gate.x, layout.gate.z).dist).toBeLessThan(0.5);
    expect(layout.props[DECOR_ASSET.house].length).toBeGreaterThan(4);
    expect(layout.props[DECOR_ASSET.tree].length).toBeGreaterThan(40);
  });
});
