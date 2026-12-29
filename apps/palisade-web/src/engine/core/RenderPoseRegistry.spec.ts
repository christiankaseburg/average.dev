import { describe, expect, it } from 'vitest';
import { DefaultRenderPoseRegistry } from './RenderPoseRegistry';

describe('DefaultRenderPoseRegistry', () => {
  it('returns null when providers are unset and delegates once registered', () => {
    const registry = new DefaultRenderPoseRegistry();
    expect(registry.getPlayerVisualPosition('p1')).toBeNull();
    expect(registry.getPlayerSocketWorldPosition('p1', 'HandSocket.R')).toBeNull();
    expect(registry.getNpcVisualPosition('n1')).toBeNull();

    registry.registerPlayerPoseProvider({
      getVisualPosition: (id) => (id === 'p1' ? { x: 1, y: 2, z: 3 } : null),
      getSocketWorldPosition: (id, socket) =>
        id === 'p1' && socket === 'HandSocket.R' ? { x: 4, y: 5, z: 6 } : null,
    });
    registry.registerNpcPoseProvider({
      getVisualPosition: (id) => (id === 'n1' ? { x: 7, y: 8, z: 9 } : null),
    });

    expect(registry.getPlayerVisualPosition('p1')).toEqual({ x: 1, y: 2, z: 3 });
    expect(registry.getPlayerSocketWorldPosition('p1', 'HandSocket.R')).toEqual({
      x: 4,
      y: 5,
      z: 6,
    });
    expect(registry.getNpcVisualPosition('n1')).toEqual({ x: 7, y: 8, z: 9 });

    registry.registerPlayerPoseProvider(null);
    registry.registerNpcPoseProvider(null);
    expect(registry.getPlayerVisualPosition('p1')).toBeNull();
    expect(registry.getNpcVisualPosition('n1')).toBeNull();
  });
});
