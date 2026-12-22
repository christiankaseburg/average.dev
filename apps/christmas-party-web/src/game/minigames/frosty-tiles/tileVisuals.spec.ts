import { describe, expect, it } from 'vitest';
import { FROSTY_TILES, createFrostyColliders } from '@average.dev/christmas-party-shared';
import { TransformBuffer } from '../../../state/transformBuffer';
import { createTileVisual, isTileSolid, tileBaseColor, tileVisual } from './tileVisuals';
import { createFrostyWorld } from './frostyWorld';

describe('tile visual state mapping', () => {
  it('is solid until falling', () => {
    expect(isTileSolid('idle')).toBe(true);
    expect(isTileSolid('shaking')).toBe(true);
    expect(isTileSolid('falling')).toBe(false);
    expect(isTileSolid('gone')).toBe(false);
    expect(isTileSolid('')).toBe(true);
  });

  it('idle has no offset; shaking jitters and flashes more over time', () => {
    const v = createTileVisual();
    tileVisual(v, 'idle', 0, 5, 1);
    expect(v).toEqual(createTileVisual());

    tileVisual(v, 'shaking', 0.05, 1.234, 3);
    const early = Math.hypot(v.dx, v.dz);
    expect(v.scale).toBe(1);
    let maxLate = 0;
    for (let t = 0; t < 1; t += 0.01) {
      tileVisual(v, 'shaking', FROSTY_TILES.shakeSeconds, t, 3);
      maxLate = Math.max(maxLate, Math.hypot(v.dx, v.dz));
    }
    expect(maxLate).toBeGreaterThan(early);
    expect(v.tint).toBeGreaterThan(0);
  });

  it('falling drops and shrinks away, gone is hidden', () => {
    const v = createTileVisual();
    tileVisual(v, 'falling', 0.4, 0, 2);
    expect(v.dy).toBeLessThan(-0.5);
    expect(v.scale).toBe(1);
    tileVisual(v, 'falling', FROSTY_TILES.fallSeconds, 0, 2);
    expect(v.dy).toBeLessThan(-3);
    expect(v.scale).toBeCloseTo(0, 5);
    tileVisual(v, 'gone', 5, 0, 2);
    expect(v.scale).toBe(0);
  });

  it('alternates two wrapping-paper colors', () => {
    expect(tileBaseColor(0, 0)).not.toBe(tileBaseColor(0, 1));
    expect(tileBaseColor(0, 0)).toBe(tileBaseColor(1, 1));
  });
});

describe('frosty client world', () => {
  it('uses the shared colliders and deactivates tiles that are falling or gone', () => {
    const world = createFrostyWorld();
    expect(world.colliders).toHaveLength(createFrostyColliders().length);
    const transforms = new TransformBuffer();
    const base = { x: 0, y: 0, z: 0, rotY: 0, vx: 0, vz: 0, anim: '' as const, lastInputSeq: 0, active: true };
    transforms.push('e:tile_0_0', { ...base, t: 1, state: 'falling', stateTimer: 0.1 });
    transforms.push('e:tile_0_1', { ...base, t: 1, state: 'shaking', stateTimer: 0.5 });
    transforms.push('e:tile_0_2', { ...base, t: 1, state: 'gone', stateTimer: 3 });
    world.sync(transforms);
    const byId = new Map(world.colliders.map((c) => [c.id, c]));
    expect(byId.get('tile_0_0')?.active).toBe(false);
    expect(byId.get('tile_0_1')?.active).toBe(true);
    expect(byId.get('tile_0_2')?.active).toBe(false);
    expect(byId.get('tile_5_5')?.active).toBe(true);

    // A tile that returns to idle (new round) becomes solid again.
    transforms.push('e:tile_0_0', { ...base, t: 2, state: 'idle', stateTimer: 0 });
    world.sync(transforms);
    expect(byId.get('tile_0_0')?.active).toBe(true);
  });
});
