import { describe, expect, it } from 'vitest';
import { CanvasLabelTextureCache } from './canvasLabelFactory';

describe('CanvasLabelTextureCache', () => {
  it('handles environments without 2D canvas gracefully and disposes cleanly', () => {
    const cache = new CanvasLabelTextureCache(2);
    expect(cache.size).toBe(0);
    // In jsdom without canvas package, returns null safely without throwing
    cache.getOrCreate('k1', 'Hero', '#ffffff', 24, true);
    cache.dispose();
    expect(cache.size).toBe(0);
  });
});
