import { describe, expect, it } from 'vitest';
import { CloudVoidBackdrop } from './CloudVoidBackdrop';

describe('CloudVoidBackdrop', () => {
  it('constructs sky dome, 3 cloud strata, and 3D cloud puffs, ticks, and disposes cleanly', () => {
    const backdrop = new CloudVoidBackdrop([22, 32, 18]);

    expect(backdrop.group.name).toBe('CloudVoidBackdrop');
    expect(backdrop.group.getObjectByName('CloudVoidSkyDome')).toBeDefined();
    expect(backdrop.group.getObjectByName('CloudVoidStratum_0')).toBeDefined();
    expect(backdrop.group.getObjectByName('CloudVoidStratum_1')).toBeDefined();
    expect(backdrop.group.getObjectByName('CloudVoidStratum_2')).toBeDefined();
    expect(backdrop.group.getObjectByName('CloudVoidPuffs')).toBeDefined();

    expect(() => backdrop.update(0.016)).not.toThrow();
    expect(() => backdrop.update(0.5)).not.toThrow();
    expect(() => backdrop.dispose()).not.toThrow();
  });
});
