import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FloatingRocksSystem } from './FloatingRocksSystem';

describe('FloatingRocksSystem', () => {
  it('builds a single GPU-instanced batch with orbit/tumble/bob attributes and updates cleanly', () => {
    const system = new FloatingRocksSystem({
      count: 24,
      minRadius: 13.5,
      maxRadius: 32,
      minY: -8,
      maxY: 3.5,
      rockColorHex: '#8f8576',
      distanceShadowTint: '#4f6d94',
      distanceShadowStrength: 0.65,
    });

    expect(system.rockCount).toBe(24);
    const batch = system.group.children[0] as THREE.InstancedMesh;
    expect(batch).toBeInstanceOf(THREE.InstancedMesh);
    expect(batch.count).toBe(24);
    expect(batch.geometry.getAttribute('aOrbit')).toBeDefined();
    expect(batch.geometry.getAttribute('aTumble')).toBeDefined();
    expect(batch.geometry.getAttribute('aBob')).toBeDefined();

    const disposeSpy = vi.spyOn(batch, 'dispose');
    system.update(0.5);
    system.dispose();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });
});
