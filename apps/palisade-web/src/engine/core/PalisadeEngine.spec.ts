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

  it('switches camera modes and steps local player movement during renderFrame', () => {
    const container = document.createElement('div');
    const spy = createSpyLayer('spy');
    let keys = { forward: true, backward: false, left: false, right: false };

    const engine = new PalisadeEngine({
      container,
      layers: [spy.layer],
      enableControls: false,
      cameraMode: 'three-quarter',
      localSimulationMode: 'local',
      movementInputProvider: () => keys,
      initialState: {
        players: [
          {
            sessionId: 'local-1',
            name: 'Alice',
            color: '#2F855A',
            x: 0,
            y: 0.5,
            z: 0,
            rotationY: 0,
            isLocal: true,
          },
        ],
      },
      rendererFactory: createStubRenderer,
    });

    expect(engine.getCameraMode()).toBe('three-quarter');
    const yawBefore = engine.getCameraYaw();

    // Moving forward preserves alignment with the active 3/4 camera yaw
    engine.renderFrame(0.2);
    const afterForward = spy.update.mock.calls.at(-1)?.[1] as WorldRenderState;
    expect(Math.hypot(afterForward.players[0].x, afterForward.players[0].z)).toBeGreaterThan(0.5);
    expect(afterForward.players[0].action).toBe('move');

    // Moving right turns the player perpendicular to the 3/4 camera yaw
    keys = { forward: false, backward: false, left: false, right: true };
    engine.renderFrame(0.2);
    const afterRight = spy.update.mock.calls.at(-1)?.[1] as WorldRenderState;
    const expectedThirdPersonYaw = Math.atan2(
      Math.sin((afterRight.players[0].rotationY ?? 0) + Math.PI),
      Math.cos((afterRight.players[0].rotationY ?? 0) + Math.PI)
    );

    engine.setCameraMode('third-person');
    expect(engine.getCameraMode()).toBe('third-person');
    expect(engine.getCameraYaw()).toBeCloseTo(expectedThirdPersonYaw, 4);
    expect(engine.getCameraYaw()).not.toBeCloseTo(yawBefore, 2);
    expect(engine.getAimRotationY()).toBeCloseTo(afterRight.players[0].rotationY ?? 0, 4);

    // Strafing right in OTS moves sideways while keeping character facing camera downrange
    const xBeforeStrafe = afterRight.players[0].x;
    const zBeforeStrafe = afterRight.players[0].z;
    const aimBeforeStrafe = engine.getAimRotationY() ?? 0;
    keys = { forward: false, backward: false, left: false, right: true };
    engine.renderFrame(0.2);
    const afterStrafe = spy.update.mock.calls.at(-1)?.[1] as WorldRenderState;
    expect(
      Math.hypot(afterStrafe.players[0].x - xBeforeStrafe, afterStrafe.players[0].z - zBeforeStrafe)
    ).toBeGreaterThan(0.5);
    expect(afterStrafe.players[0].rotationY).toBeCloseTo(aimBeforeStrafe, 4);

    engine.setCameraMode('three-quarter');
    expect(engine.getAimRotationY()).toBeUndefined();

    engine.dispose();
  });

  it('preserves structures and build preview overrides across player state updates and raycasts ground', () => {
    const container = document.createElement('div');
    const spy = createSpyLayer('spy');
    const canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    const engine = new PalisadeEngine({
      container,
      layers: [spy.layer],
      enableControls: false,
      rendererFactory: () =>
        ({
          domElement: canvas,
          shadowMap: { enabled: false, type: 0 },
          setSize: vi.fn(),
          setPixelRatio: vi.fn(),
          render: vi.fn(),
          dispose: vi.fn(),
        }) as unknown as THREE.WebGLRenderer,
    });

    const structures = [
      {
        id: 's1',
        structureId: 'wall',
        x: 0.5,
        y: 0,
        z: 0.5,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 1,
      },
    ];
    engine.setStructures(structures);
    engine.setBuildPreview({ active: true, structure: null, placements: [] });

    // Player-only state patch must retain structures and buildPreview
    engine.setWorldState({
      players: [{ sessionId: 'p1', name: 'Alice', color: '#2F855A', x: 1, y: 0.5, z: 1 }],
    });
    const merged = spy.update.mock.calls.at(-1)?.[1] as WorldRenderState;
    expect(merged.structures).toEqual(structures);
    expect(merged.buildPreview?.active).toBe(true);

    // Center screen raycast hits the ground plane (Y = 0)
    const groundPoint = engine.screenToGroundPoint(400, 300);
    expect(groundPoint).not.toBeNull();
    if (!groundPoint) {
      throw new Error('Expected center screen raycast to intersect ground plane');
    }
    expect(Number.isFinite(groundPoint.x)).toBe(true);
    expect(Number.isFinite(groundPoint.z)).toBe(true);

    expect(engine.getCanvasElement()).toBe(canvas);
    expect(engine.getContainerElement()).toBe(container);
    engine.exitPointerLock();

    engine.dispose();
  });
});
