import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from './GameEngine';
import type { SceneLayer, WorldRenderState, WorldStateKey } from './SceneLayer';

function createStubRenderer(canvas = document.createElement('canvas')): THREE.WebGLRenderer {
  return {
    domElement: canvas,
    shadowMap: { enabled: false, type: 0 },
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  } as unknown as THREE.WebGLRenderer;
}

function createSpyLayer(
  id: string,
  options: {
    subscribedStates?: readonly WorldStateKey[];
    subscribedEvents?: SceneLayer['subscribedEvents'];
    withTick?: boolean;
    pickStructure?: SceneLayer['pickStructure'];
  } = {}
) {
  const init = vi.fn();
  const onStateChange = vi.fn();
  const onEvent = vi.fn();
  const onTick = options.withTick ? vi.fn() : undefined;
  const dispose = vi.fn();
  const layer: SceneLayer = {
    id,
    subscribedStates: options.subscribedStates,
    subscribedEvents: options.subscribedEvents,
    init,
    onStateChange,
    onEvent,
    ...(onTick ? { onTick } : {}),
    ...(options.pickStructure ? { pickStructure: options.pickStructure } : {}),
    dispose,
  };
  return { layer, init, onStateChange, onEvent, onTick, dispose };
}

describe('GameEngine', () => {
  it('initializes, routes state/events by subscription, ticks only opt-in layers, and disposes in reverse order', () => {
    const container = document.createElement('div');
    const disposeOrder: string[] = [];

    const playerSpy = createSpyLayer('players', {
      subscribedStates: ['players'],
      subscribedEvents: [],
      withTick: true,
    });
    const structureSpy = createSpyLayer('structures', {
      subscribedStates: ['structures'],
      subscribedEvents: ['evt:build:rejected'],
    });
    const staticSpy = createSpyLayer('static', {
      subscribedStates: [],
    });

    playerSpy.dispose.mockImplementation(() => disposeOrder.push('players'));
    structureSpy.dispose.mockImplementation(() => disposeOrder.push('structures'));
    staticSpy.dispose.mockImplementation(() => disposeOrder.push('static'));

    const engine = new GameEngine({
      container,
      layers: [playerSpy.layer, structureSpy.layer, staticSpy.layer],
      enableControls: false,
      rendererFactory: () => createStubRenderer(),
    });

    expect(engine.getLayerIds()).toEqual(['players', 'structures', 'static']);
    expect(playerSpy.init).toHaveBeenCalledTimes(1);
    expect(structureSpy.init).toHaveBeenCalledTimes(1);
    expect(staticSpy.init).toHaveBeenCalledTimes(1);

    // Clear initial addLayer notifications
    playerSpy.onStateChange.mockClear();
    structureSpy.onStateChange.mockClear();
    staticSpy.onStateChange.mockClear();

    // Players dispatch notifies ONLY playerSpy
    const players = [
      { sessionId: 'p1', name: 'Alice', color: '#2F855A', x: 0, y: 0.5, z: 0 },
    ];
    engine.dispatch({ type: 'world/playersSynced', players });
    expect(playerSpy.onStateChange).toHaveBeenCalledTimes(1);
    expect(structureSpy.onStateChange).not.toHaveBeenCalled();
    expect(staticSpy.onStateChange).not.toHaveBeenCalled();

    // Structures dispatch notifies ONLY structureSpy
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
    engine.dispatch({ type: 'world/structuresSynced', structures });
    expect(structureSpy.onStateChange).toHaveBeenCalledTimes(1);
    expect(playerSpy.onStateChange).toHaveBeenCalledTimes(1);

    // Event dispatch notifies ONLY subscribed layers
    engine.dispatch({
      type: 'event/emitted',
      event: {
        type: 'evt:build:rejected',
        payload: { reason: 'not_owner', message: 'Denied', structureId: 's1' },
      },
    });
    expect(structureSpy.onEvent).toHaveBeenCalledTimes(1);
    expect(playerSpy.onEvent).not.toHaveBeenCalled();

    // renderFrame ticks ONLY layers defining onTick()
    engine.renderFrame(0.016);
    expect(playerSpy.onTick).toHaveBeenCalledTimes(1);
    expect(structureSpy.onStateChange).toHaveBeenCalledTimes(1);
    expect(staticSpy.onStateChange).not.toHaveBeenCalled();

    engine.dispose();
    expect(disposeOrder).toEqual(['static', 'structures', 'players']);
    expect(engine.getLayerIds()).toEqual([]);
  });

  it('rejects duplicate layer ids', () => {
    const container = document.createElement('div');
    const engine = new GameEngine({
      container,
      layers: [createSpyLayer('dup').layer],
      enableControls: false,
      rendererFactory: () => createStubRenderer(),
    });

    expect(() => engine.addLayer(createSpyLayer('dup').layer)).toThrow(/already registered/);
    engine.dispose();
  });

  it('notifies UI subscribers with referentially stable snapshots when camera mode changes', () => {
    const container = document.createElement('div');
    const engine = new GameEngine({
      container,
      enableControls: false,
      rendererFactory: () => createStubRenderer(),
    });

    const listener = vi.fn();
    const unsubscribe = engine.subscribeUi(listener);
    const snap1 = engine.getUiSnapshot();
    expect(snap1.cameraMode).toBe('three-quarter');
    expect(snap1.cameraCapabilities.showCrosshair).toBe(false);

    // Same mode does not emit or allocate a new snapshot
    engine.dispatch({ type: 'camera/modeSet', mode: 'three-quarter' });
    expect(listener).not.toHaveBeenCalled();
    expect(engine.getUiSnapshot()).toBe(snap1);

    // Switching mode emits once and updates snapshot capabilities
    engine.dispatch({ type: 'camera/modeSet', mode: 'third-person' });
    expect(listener).toHaveBeenCalledTimes(1);
    const snap2 = engine.getUiSnapshot();
    expect(snap2).not.toBe(snap1);
    expect(snap2.cameraMode).toBe('third-person');
    expect(snap2.cameraCapabilities.showCrosshair).toBe(true);

    unsubscribe();
    engine.dispatch({ type: 'camera/modeSet', mode: 'free-orbit' });
    expect(listener).toHaveBeenCalledTimes(1);
    engine.dispose();
  });

  it('switches camera modes and steps local player movement during renderFrame', () => {
    const container = document.createElement('div');
    const spy = createSpyLayer('spy', { subscribedStates: ['players'], withTick: true });
    let keys = { forward: true, backward: false, left: false, right: false };

    const engine = new GameEngine({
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
      rendererFactory: () => createStubRenderer(),
    });

    expect(engine.getCameraMode()).toBe('three-quarter');
    const yawBefore = engine.getCameraYaw();

    engine.renderFrame(0.2);
    const afterForward = spy.onTick!.mock.calls.at(-1)?.[1] as WorldRenderState;
    expect(Math.hypot(afterForward.players[0].x, afterForward.players[0].z)).toBeGreaterThan(0.5);
    expect(afterForward.players[0].action).toBe('move');

    keys = { forward: false, backward: false, left: false, right: true };
    engine.renderFrame(0.2);
    const afterRight = spy.onTick!.mock.calls.at(-1)?.[1] as WorldRenderState;
    const expectedThirdPersonYaw = Math.atan2(
      Math.sin((afterRight.players[0].rotationY ?? 0) + Math.PI),
      Math.cos((afterRight.players[0].rotationY ?? 0) + Math.PI)
    );

    engine.dispatch({ type: 'camera/modeSet', mode: 'third-person' });
    expect(engine.getCameraMode()).toBe('third-person');
    expect(engine.getCameraYaw()).toBeCloseTo(expectedThirdPersonYaw, 4);
    expect(engine.getCameraYaw()).not.toBeCloseTo(yawBefore, 2);
    expect(engine.getCameraMovementContext().facingYawOverride).toBeCloseTo(
      afterRight.players[0].rotationY ?? 0,
      4
    );

    // Strafing right in OTS moves sideways while keeping character facing camera downrange
    const xBeforeStrafe = afterRight.players[0].x;
    const zBeforeStrafe = afterRight.players[0].z;
    const aimBeforeStrafe = engine.getCameraMovementContext().facingYawOverride ?? 0;
    keys = { forward: false, backward: false, left: false, right: true };
    engine.renderFrame(0.2);
    const afterStrafe = spy.onTick!.mock.calls.at(-1)?.[1] as WorldRenderState;
    expect(
      Math.hypot(afterStrafe.players[0].x - xBeforeStrafe, afterStrafe.players[0].z - zBeforeStrafe)
    ).toBeGreaterThan(0.5);
    expect(afterStrafe.players[0].rotationY).toBeCloseTo(aimBeforeStrafe, 4);

    engine.dispatch({ type: 'camera/modeSet', mode: 'three-quarter' });
    expect(engine.getCameraMovementContext().facingYawOverride).toBeUndefined();

    engine.dispose();
  });

  it('preserves structure slices across player updates, raycasts ground, and picks structures', () => {
    const container = document.createElement('div');
    const pickSpy = vi.fn(() => 'struct_42');
    const spy = createSpyLayer('spy', { pickStructure: pickSpy });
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

    const engine = new GameEngine({
      container,
      layers: [spy.layer],
      enableControls: false,
      rendererFactory: () => createStubRenderer(canvas),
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
    engine.dispatch({ type: 'world/structuresSynced', structures });
    engine.dispatch({
      type: 'build/previewUpdated',
      preview: { active: true, structure: null, placements: [] },
    });

    // Player-only update must retain structures and buildPreview
    engine.dispatch({
      type: 'world/playersSynced',
      players: [{ sessionId: 'p1', name: 'Alice', color: '#2F855A', x: 1, y: 0.5, z: 1 }],
    });
    const merged = spy.onStateChange.mock.calls.at(-1)?.[1] as WorldRenderState;
    expect(merged.structures).toEqual(structures);
    expect(merged.buildPreview?.active).toBe(true);

    // Ground raycast and structure picking share screen-to-ray conversion
    const groundPoint = engine.screenToGroundPoint(400, 300);
    expect(groundPoint).not.toBeNull();
    expect(Number.isFinite(groundPoint?.x)).toBe(true);
    expect(Number.isFinite(groundPoint?.z)).toBe(true);

    expect(engine.screenToStructureId(400, 300)).toBe('struct_42');
    expect(pickSpy).toHaveBeenCalledTimes(1);

    expect(engine.getCanvasElement()).toBe(canvas);
    expect(engine.getContainerElement()).toBe(container);
    engine.dispose();
  });

  it('emits authoritative comboStep and buffered flag across continuous tryTriggerLocalAttack cycles', () => {
    const container = document.createElement('div');
    const playerSpy = createSpyLayer('players', {
      subscribedStates: ['players'],
      subscribedEvents: ['evt:player:attack'],
    });
    const engine = new GameEngine({
      container,
      layers: [playerSpy.layer],
      enableControls: false,
      localSimulationMode: 'local',
      rendererFactory: () => createStubRenderer(),
    });
    engine.setMovementInputProvider(() => ({
      forward: false,
      backward: false,
      left: false,
      right: false,
    }));
    engine.dispatch({
      type: 'world/playersSynced',
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0,
          y: 0.5,
          z: 0,
          weaponStyle: 'sword',
          isLocal: true,
        },
      ],
    });

    const emitted: Array<{ comboStep?: 1 | 2; buffered?: boolean }> = [];
    playerSpy.onEvent.mockImplementation((ev: { comboStep?: 1 | 2; buffered?: boolean }) => {
      emitted.push({ comboStep: ev.comboStep, buffered: ev.buffered });
    });

    for (let i = 0; i < 200 && emitted.length < 3; i += 1) {
      engine.renderFrame(1 / 60);
      engine.tryTriggerLocalAttack('local', 'sword', 0);
    }

    expect(emitted).toEqual([
      { comboStep: 1, buffered: false },
      { comboStep: 2, buffered: true },
      { comboStep: 1, buffered: false },
    ]);
    engine.dispose();
  });

  it('syncs structure, alive player, and alive NPC colliders into local prediction and lets downed actors pass', () => {
    const container = document.createElement('div');
    const engine = new GameEngine({
      container,
      layers: [],
      enableControls: false,
      localSimulationMode: 'local',
      rendererFactory: () => createStubRenderer(),
    });
    // Force zero cameraYaw so WASD backward moves strictly along world +Z
    vi.spyOn(engine, 'getCameraMovementContext').mockReturnValue({ cameraYaw: 0 });
    const camRig = (
      engine as unknown as {
        cameraRig: { getMovementContext: () => { cameraYaw: number } };
      }
    ).cameraRig;
    vi.spyOn(camRig, 'getMovementContext').mockReturnValue({ cameraYaw: 0 });

    engine.dispatch({
      type: 'world/playersSynced',
      players: [
        {
          sessionId: 'local',
          name: 'Alice',
          color: '#2F855A',
          x: 0.5,
          y: 0.5,
          z: 0,
          isLocal: true,
        },
        {
          sessionId: 'remote',
          name: 'Bob',
          color: '#2B6CB0',
          x: 2.0,
          y: 0.5,
          z: 0,
          alive: true,
        },
      ],
    });
    engine.dispatch({
      type: 'world/structuresSynced',
      structures: [
        {
          id: 'wall-left',
          structureId: 'wood_wall',
          x: -0.5,
          y: 0,
          z: 1.5,
          rotationY: 0,
          ownerSessionId: 'local',
          createdAt: 0,
        },
        {
          id: 'wall-right',
          structureId: 'wood_wall',
          x: 1.5,
          y: 0,
          z: 1.5,
          rotationY: 0,
          ownerSessionId: 'local',
          createdAt: 0,
        },
      ],
    });
    expect(engine.getStructureColliders().length).toBe(2);

    // Move straight south through the 1-cell doorway between wall-left and wall-right
    engine.setMovementInputProvider(() => ({
      forward: false,
      backward: true,
      left: false,
      right: false,
    }));
    for (let i = 0; i < 6; i += 1) {
      engine.renderFrame(0.05);
    }
    expect(engine.getLocalPlayerPosition()?.z).toBeCloseTo(1.8, 2);

    // Sync alive NPC directly ahead at (0.5, 2.7); player stops before walking through it
    engine.dispatch({
      type: 'world/npcsSynced',
      npcs: [
        {
          id: 'dummy-1',
          name: 'Dummy',
          kind: 'training_dummy',
          x: 0.5,
          y: 0.5,
          z: 2.7,
          rotationY: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
        },
      ],
    });
    for (let i = 0; i < 10; i += 1) {
      engine.renderFrame(0.05);
    }
    expect(engine.getLocalPlayerPosition()?.z).toBeLessThanOrEqual(1.91);

    // Down the NPC -> player walks right past it
    engine.dispatch({
      type: 'world/npcsSynced',
      npcs: [
        {
          id: 'dummy-1',
          name: 'Dummy',
          kind: 'training_dummy',
          x: 0.5,
          y: 0.5,
          z: 2.7,
          rotationY: 0,
          hp: 0,
          maxHp: 100,
          alive: false,
        },
      ],
    });
    for (let i = 0; i < 10; i += 1) {
      engine.renderFrame(0.05);
    }
    expect(engine.getLocalPlayerPosition()?.z).toBeGreaterThan(3.5);
    engine.dispose();
  });

  it('handles world/mapSynced, updates active map collision, and returns renderer debug stats', () => {
    const container = document.createElement('div');
    const stubRenderer = {
      domElement: document.createElement('canvas'),
      shadowMap: { enabled: false, type: 0 },
      info: {
        render: { calls: 17, triangles: 4321, lines: 8, points: 0 },
        memory: { geometries: 12, textures: 5 },
        programs: [{}, {}],
      },
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
    } as unknown as THREE.WebGLRenderer;

    const engine = new GameEngine({
      container,
      enableControls: false,
      localSimulationMode: 'local',
      rendererFactory: () => stubRenderer,
    });

    expect(engine.getActiveMapId()).toBe('uv_playground');
    engine.dispatch({ type: 'world/mapSynced', mapId: 'greek_wilderness' });
    expect(engine.getActiveMapId()).toBe('greek_wilderness');
    expect(engine.getMapCollision().mapSize).toBe(80);
    expect(engine.getMapCollision().movementCircles.length).toBeGreaterThan(20);

    engine.renderFrame(0.016);
    const stats = engine.getDebugStats();
    expect(stats.mapId).toBe('greek_wilderness');
    expect(stats.mapSize).toBe(80);
    expect(stats.drawCalls).toBe(17);
    expect(stats.triangles).toBe(4321);
    expect(stats.geometries).toBe(12);
    expect(stats.textures).toBe(5);
    expect(stats.programs).toBe(2);

    const minimap = engine.getMinimapSnapshot();
    expect(minimap.mapId).toBe('greek_wilderness');
    expect(minimap.mapName).toBe('Greek Wilderness');
    expect(minimap.mapSize).toBe(80);
    expect(minimap.resources.length).toBeGreaterThan(0);

    engine.dispose();
  });

  it('locks movement and attacks via controls/lockSet without suspending camera orbit', () => {
    const container = document.createElement('div');
    let keys = { forward: false, backward: false, left: false, right: true, jump: false };
    const engine = new GameEngine({
      container,
      layers: [],
      enableControls: false,
      localSimulationMode: 'networked',
      initialState: {
        players: [
          {
            sessionId: 'local-1',
            name: 'Fighter',
            color: '#fff',
            x: -4.8,
            y: 0.5,
            z: 0,
            isLocal: true,
          },
        ],
      },
      movementInputProvider: () => keys,
      rendererFactory: () => createStubRenderer(),
    });

    engine.dispatch({
      type: 'controls/lockSet',
      reason: 'duel_countdown',
      locked: true,
      scopes: ['movement', 'actions'],
    });
    expect(engine.isControlsMovementLocked()).toBe(true);
    expect(engine.isControlsActionsLocked()).toBe(true);
    expect(engine.tryTriggerLocalAttack('local-1', 'sword', 0)).toBeNull();

    engine.renderFrame(0.2);
    expect(engine.getLocalPlayerPosition()?.x).toBeCloseTo(-4.8, 4);

    engine.dispatch({
      type: 'controls/lockSet',
      reason: 'duel_countdown',
      locked: false,
    });
    expect(engine.isControlsMovementLocked()).toBe(false);
    expect(engine.isControlsActionsLocked()).toBe(false);

    keys = { forward: false, backward: false, left: false, right: true, jump: false };
    engine.renderFrame(0.2);
    expect(engine.getLocalPlayerPosition()!.x).toBeGreaterThan(-4.8);
    expect(engine.tryTriggerLocalAttack('local-1', 'sword', 0)).not.toBeNull();

    engine.dispose();
  });

  it('applies fpsLimit, DPR caps, shadow map type, and shadow map size via applyGraphicsSettings', () => {
    const container = document.createElement('div');
    const stubRenderer = createStubRenderer();
    const onGraphicsSettingsChanged = vi.fn();
    const envLayer: SceneLayer = {
      id: 'environment',
      init: vi.fn(),
      dispose: vi.fn(),
      onGraphicsSettingsChanged,
    };

    const origDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as typeof window.matchMedia;

    try {
      const engine = new GameEngine({
        container,
        layers: [envLayer],
        enableControls: false,
        rendererFactory: () => stubRenderer,
      });

      engine.applyGraphicsSettings({
        graphicsQuality: 'high',
        resolutionScale: '100',
        shadowsEnabled: true,
        fpsLimit: '60',
      });
      expect(engine.getMaxFps()).toBe(60);
      expect(stubRenderer.setPixelRatio).toHaveBeenLastCalledWith(1.5);
      expect(stubRenderer.shadowMap.type).toBe(THREE.PCFSoftShadowMap);
      expect(onGraphicsSettingsChanged).toHaveBeenLastCalledWith(
        expect.objectContaining({ shadowsEnabled: true, shadowMapSize: 2048 })
      );

      engine.applyGraphicsSettings({
        graphicsQuality: 'medium',
        resolutionScale: '100',
        shadowsEnabled: true,
        fpsLimit: '30',
      });
      expect(engine.getMaxFps()).toBe(30);
      expect(stubRenderer.setPixelRatio).toHaveBeenLastCalledWith(1.25);
      expect(stubRenderer.shadowMap.type).toBe(THREE.PCFShadowMap);
      expect(onGraphicsSettingsChanged).toHaveBeenLastCalledWith(
        expect.objectContaining({ shadowsEnabled: true, shadowMapSize: 1024 })
      );

      engine.applyGraphicsSettings({
        graphicsQuality: 'low',
        resolutionScale: '100',
        shadowsEnabled: false,
        fpsLimit: 'uncapped',
      });
      expect(engine.getMaxFps()).toBeNull();
      expect(stubRenderer.setPixelRatio).toHaveBeenLastCalledWith(1.0);
      expect(stubRenderer.shadowMap.type).toBe(THREE.PCFShadowMap);
      expect(onGraphicsSettingsChanged).toHaveBeenLastCalledWith(
        expect.objectContaining({ shadowsEnabled: false, shadowMapSize: 512 })
      );

      engine.dispose();
    } finally {
      window.matchMedia = origMatchMedia;
      if (origDpr) {
        Object.defineProperty(window, 'devicePixelRatio', origDpr);
      }
    }
  });

  it('paces requestAnimationFrame loop to maxFps and skips rendering while document is hidden', () => {
    const container = document.createElement('div');
    const stubRenderer = createStubRenderer();
    let rafCallback: FrameRequestCallback | null = null;
    const nowMs = 0;
    let hidden = false;

    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    const origNow = performance.now.bind(performance);
    const origHidden = Object.getOwnPropertyDescriptor(document, 'hidden');

    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb;
      return 1;
    });
    window.cancelAnimationFrame = vi.fn();
    performance.now = () => nowMs;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

    try {
      const engine = new GameEngine({
        container,
        enableControls: false,
        rendererFactory: () => stubRenderer,
      });

      engine.start();
      expect(stubRenderer.render).toHaveBeenCalledTimes(0);

      // 120Hz ticks with default 60 FPS cap: only ~16.6ms and ~33.2ms render
      rafCallback?.(8.3);
      expect(stubRenderer.render).toHaveBeenCalledTimes(0);
      rafCallback?.(16.6);
      expect(stubRenderer.render).toHaveBeenCalledTimes(1);
      rafCallback?.(24.9);
      expect(stubRenderer.render).toHaveBeenCalledTimes(1);
      rafCallback?.(33.2);
      expect(stubRenderer.render).toHaveBeenCalledTimes(2);

      // Uncapped renders every tick
      engine.applyGraphicsSettings({
        graphicsQuality: 'high',
        resolutionScale: '100',
        shadowsEnabled: true,
        fpsLimit: 'uncapped',
      });
      rafCallback?.(41.5);
      expect(stubRenderer.render).toHaveBeenCalledTimes(3);

      // Hidden tab skips rendering
      hidden = true;
      rafCallback?.(49.8);
      expect(stubRenderer.render).toHaveBeenCalledTimes(3);

      engine.dispose();
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
      performance.now = origNow;
      if (origHidden) {
        Object.defineProperty(document, 'hidden', origHidden);
      }
    }
  });

  it('resolves player socket world position through RenderPoseRegistry without layer casts', () => {
    const container = document.createElement('div');
    const stubRenderer = createStubRenderer();
    const getSocketWorldPosition = vi.fn().mockReturnValue({ x: 1.2, y: 1.4, z: 0.3 });
    const mockPlayerLayer: SceneLayer = {
      id: 'player-characters',
      init: ({ poses }) => {
        poses?.registerPlayerPoseProvider({
          getVisualPosition: () => null,
          getSocketWorldPosition,
        });
      },
      dispose: vi.fn(),
    };

    const engine = new GameEngine({
      container,
      enableControls: false,
      rendererFactory: () => stubRenderer,
      layers: [mockPlayerLayer],
    });

    const pos = engine.getPlayerSocketWorldPosition('p1', 'HandSocket.R');
    expect(getSocketWorldPosition).toHaveBeenCalledWith('p1', 'HandSocket.R');
    expect(pos).toEqual({ x: 1.2, y: 1.4, z: 0.3 });

    engine.dispose();
    expect(engine.getPlayerSocketWorldPosition('p1', 'HandSocket.R')).toBeNull();
  });
});
