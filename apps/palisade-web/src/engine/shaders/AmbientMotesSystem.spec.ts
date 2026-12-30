import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AmbientMotesSystem } from './AmbientMotesSystem';

describe('AmbientMotesSystem', () => {
  it('creates a single Points draw call and disposes geometry and shader material', () => {
    const motes = new AmbientMotesSystem({
      color: '#fff3cf',
      count: 64,
      radius: 15,
      minY: -1,
      maxY: 6,
      riseSpeed: 0.4,
    });
    expect(motes.count).toBe(64);
    expect(motes.points).toBeInstanceOf(THREE.Points);
    expect(motes.points.geometry.getAttribute('position').count).toBe(64);
    expect(motes.points.geometry.getAttribute('aSeed').count).toBe(64);

    const geoSpy = vi.spyOn(motes.points.geometry, 'dispose');
    const matSpy = vi.spyOn(motes.points.material as THREE.Material, 'dispose');
    motes.update(0.25);
    motes.dispose();
    expect(geoSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
  });
});
