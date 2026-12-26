import type * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PalisadeEngine } from './PalisadeEngine';
import type { SceneLayer, WorldRenderState } from './SceneLayer';

function createStubRenderer(): THREE.WebGLRenderer {
  const canvas = document.createElement('canvas');
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: 0 },
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  } as unknown as THREE.WebGLRenderer;
}

function createSpyLayer(id: string): {
  layer: SceneLayer;
  init: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
} {
  const init = vi.fn();
  const update = vi.fn();
  const dispose = vi.fn();
  return {
    layer: { id, init, update, dispose },
    init,
    update,
    dispose,
  };
}

describe('PalisadeEngine', () => {
  it('initializes, updates, and disposes layers in order', () => {
    const container = document.createElement('div');
    const disposeOrder: string[] = [];

    const first = createSpyLayer('first');
    const second = createSpyLayer('second');
    first.dispose.mockImplementation(() => disposeOrder.push('first'));
    second.dispose.mockImplementation(() => disposeOrder.push('second'));

    const engine = new PalisadeEngine({
      container,
      layers: [first.layer, second.layer],
      enableControls: false,
      rendererFactory: createStubRenderer,
    });

    expect(engine.getLayerIds()).toEqual(['first', 'second']);
    expect(first.init).toHaveBeenCalledTimes(1);
    expect(second.init).toHaveBeenCalledTimes(1);

    const nextState: WorldRenderState = {
      players: [
        { sessionId: 'p1', name: 'Alice', color: '#2F855A', x: 0, y: 0.5, z: 0 },
      ],
    };
    engine.setWorldState(nextState);
    expect(first.update).toHaveBeenLastCalledWith(0, nextState);
    expect(second.update).toHaveBeenLastCalledWith(0, nextState);

    engine.dispose();
    expect(disposeOrder).toEqual(['second', 'first']);
    expect(engine.getLayerIds()).toEqual([]);
  });

  it('rejects duplicate layer ids', () => {
    const container = document.createElement('div');
    const engine = new PalisadeEngine({
      container,
      layers: [createSpyLayer('dup').layer],
      enableControls: false,
      rendererFactory: createStubRenderer,
    });

    expect(() => engine.addLayer(createSpyLayer('dup').layer)).toThrow(/already registered/);
    engine.dispose();
  });
});
