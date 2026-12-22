import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Room } from '@colyseus/sdk';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MESSAGE_TYPES,
  createDefaultLoadout,
  type MatchPhase,
} from '@average.dev/barrowfolk-shared';
import { DEFAULT_ISOMETRIC_CAMERA_YAW } from '../../components/arena/FollowCamera';
import {
  GameSessionProvider,
  useGameSession,
} from '../../context/GameSessionContext';
import { GameRoomPage } from './GameRoomPage';

vi.mock('../../components/arena/ArenaScene', () => ({
  ArenaScene: ({
    players,
    items,
    structures = [],
    isBuilderOpen = false,
    armedBuildableId = null,
    activeSpawnTarget = null,
    selectedStructureId = null,
    onBuilderConfirmPlace,
    onBuilderConfirmSpawn,
    onBuilderSelectStructure,
  }: {
    players: Array<{ sessionId: string }>;
    items: Array<{ id: string }>;
    structures?: Array<{ id: string }>;
    isBuilderOpen?: boolean;
    armedBuildableId?: string | null;
    activeSpawnTarget?: { kind: string; label: string } | null;
    selectedStructureId?: string | null;
    onBuilderConfirmPlace?: (x: number, z: number, rotationY: number) => void;
    onBuilderConfirmSpawn?: (x: number, z: number) => void;
    onBuilderSelectStructure?: (id: string | null) => void;
  }) => (
    <div
      data-testid="arena-scene"
      data-player-count={players.length}
      data-item-count={items.length}
      data-structure-count={structures.length}
      data-builder-open={String(isBuilderOpen)}
      data-armed-buildable={armedBuildableId ?? ''}
      data-armed-spawn={activeSpawnTarget?.label ?? ''}
      data-selected-structure={selectedStructureId ?? ''}
      onClick={() => {
        if (isBuilderOpen && activeSpawnTarget) {
          onBuilderConfirmSpawn?.(4, -2);
        } else if (isBuilderOpen && armedBuildableId) {
          onBuilderConfirmPlace?.(2, 4, 0);
        } else if (isBuilderOpen && structures.length > 0) {
          onBuilderSelectStructure?.(structures[0].id);
        }
      }}
    />
  ),
}));

vi.mock('../../hooks/useAssetPreloader', () => ({
  useAssetPreloader: () => ({
    status: 'ready',
    loadedCount: 7,
    totalCount: 7,
    progressPercent: 100,
    error: null,
    retry: vi.fn(),
  }),
}));

function createMockRoom(phase: MatchPhase, allReady = true) {
  const send = vi.fn();
  const leave = vi.fn().mockResolvedValue(undefined);

  const players = new Map([
    [
      's-1',
      {
        sessionId: 's-1',
        name: 'Alden',
        x: 4,
        y: 0,
        z: 2.5,
        isHost: true,
        isReady: allReady,
        assetsLoaded: true,
        health: 100,
        maxHealth: 100,
        kills: 0,
        isAlive: true,
        weapon: 'unarmed' as const,
        attackSeq: 0,
        equipment: createDefaultLoadout(),
        inventory: [
          {
            id: 'inv-sword',
            kind: 'weapon' as const,
            label: 'Sword',
            weapon: 'sword',
            slot: '',
            visualType: 'model',
          },
        ],
      },
    ],
    [
      's-2',
      {
        sessionId: 's-2',
        name: 'Rowan',
        isHost: false,
        isReady: allReady,
        assetsLoaded: true,
        health: 100,
        maxHealth: 100,
        kills: 0,
        isAlive: true,
        weapon: 'bow' as const,
        attackSeq: 0,
        equipment: createDefaultLoadout(),
        inventory: [],
      },
    ],
  ]);

  const items = new Map([
    [
      'item-1',
      {
        id: 'item-1',
        kind: 'weapon' as const,
        label: 'Bow',
        weapon: 'bow',
        slot: '',
        visualType: 'model',
        x: 4,
        z: 2,
      },
    ],
  ]);

  const state = {
    lobbyName: 'Iron Barrow',
    phase,
    countdownSeconds: phase === 'countdown' ? 3 : 0,
    hostSessionId: 's-1',
    winnerSessionId: '',
    maxPlayers: 8,
    arenaSize: 60,
        players,
    items,
    projectiles: new Map(),
    structures: new Map(),
    messages: [
      {
        id: 'sys-1',
        senderSessionId: 'system',
        senderName: 'System',
        text: 'Alden joined the lobby.',
        timestamp: 1700000000000,
      },
    ],
  };

  const onStateChange = Object.assign(
    (cb: (s: typeof state) => void) => {
      cb(state);
    },
    { remove: vi.fn() }
  );
  const onLeave = Object.assign(vi.fn(), { remove: vi.fn() });

  const room = {
    roomId: 'room-1',
    sessionId: 's-1',
    state,
    send,
    leave,
    onStateChange,
    onLeave,
  } as unknown as Room;

  return { room, send, leave };
}

function SeedRoom({ room }: { room: Room }) {
  const { dispatch } = useGameSession();
  useEffect(() => {
    dispatch({ type: 'ROOM_JOINED', payload: room });
  }, [dispatch, room]);
  return null;
}

describe('GameRoomPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the waiting lobby with ready-up status and chat before match starts', async () => {
    const { room, send } = createMockRoom('lobby', true);

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    expect(await screen.findByText('Waiting Room')).toBeTruthy();
    expect(screen.queryByTestId('arena-scene')).toBeNull();
    expect(screen.getByText(/Game assets preloaded \(7\/7\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /start match/i }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.START_MATCH);
  });

  it('mounts the 3D arena with a countdown overlay and blocks input during countdown', async () => {
    const { room, send } = createMockRoom('countdown', true);

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    expect(await screen.findByTestId('arena-scene')).toBeTruthy();
    expect(screen.getByTestId('match-countdown').textContent).toContain('3');

    send.mockClear();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    expect(send).not.toHaveBeenCalled();
  });

  it('renders 3D arena, inventory gear/backpack, attack controls, and leave flow during match', async () => {
    const { room, send, leave } = createMockRoom('playing', true);

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/" element={<div>Back at Lobbies</div>} />
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    const scene = await screen.findByTestId('arena-scene');
    expect(scene.getAttribute('data-player-count')).toBe('2');
    expect(scene.getAttribute('data-item-count')).toBe('1');
    expect(screen.getByText('HP 100 / 100')).toBeTruthy();

    // Attack key triggers ATTACK start/release while match active & inventory closed
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.ATTACK, { phase: 'start' });
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.ATTACK, { phase: 'release' });

    // Nearby pickup prompt shows and pressing E sends PICKUP_ITEM
    expect(screen.getByTestId('pickup-prompt')).toBeTruthy();
    expect(screen.getByText(/\[E\] Pick up Bow/i)).toBeTruthy();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.PICKUP_ITEM, {
      itemId: 'item-1',
    });

    // Open Inventory panel -> movement & attacks KEEP working!
    fireEvent.click(screen.getByRole('button', { name: /inventory \(1\)/i }));
    expect(await screen.findByTestId('inventory-drawer')).toBeTruthy();

    send.mockClear();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.PLAYER_INPUT, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
      cameraYaw: DEFAULT_ISOMETRIC_CAMERA_YAW,
    });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.ATTACK, { phase: 'start' });

    fireEvent.click(screen.getByTestId('inventory-item-inv-sword'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.EQUIP_FROM_INVENTORY, {
      itemId: 'inv-sword',
    });

    fireEvent.click(screen.getByRole('button', { name: /Drop Sword/i }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.DROP_ITEM, {
      source: 'inventory',
      itemId: 'inv-sword',
    });

    // Close inventory and leave match
    fireEvent.click(screen.getByRole('button', { name: /Close \[I\]/i }));
    fireEvent.click(screen.getByRole('button', { name: /leave match/i }));
    await waitFor(() => {
      expect(leave).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Back at Lobbies')).toBeTruthy();
    });
  });

  it('prompts [E] Loot near a fallen player, opens the loot panel, loots clothes, and closes on E/Escape', async () => {
    const { room, send } = createMockRoom('playing', true);
    const mutableState = room.state as {
      players: Map<string, Record<string, unknown>>;
      items: Map<string, Record<string, unknown>>;
    };
    mutableState.items.clear();
    const deadPlayer = mutableState.players.get('s-2');
    if (deadPlayer) {
      deadPlayer.isAlive = false;
      deadPlayer.health = 0;
      deadPlayer.x = 5;
      deadPlayer.z = 2.5;
    }

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    expect(await screen.findByTestId('loot-prompt')).toBeTruthy();
    expect(screen.getByTestId('loot-prompt').textContent).toContain('[E] Loot Rowan (5)');

    // Press E to open loot drawer
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    });
    expect(await screen.findByTestId('loot-player-drawer')).toBeTruthy();

    // Click Shirt to loot base clothes from the fallen player
    fireEvent.click(screen.getByTestId('loot-item-equipped-shirt'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.LOOT_PLAYER, {
      targetSessionId: 's-2',
      source: 'equipped',
      slot: 'shirt',
      autoEquip: true,
    });

    // Press E again to close drawer
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    });
    await waitFor(() => {
      expect(screen.queryByTestId('loot-player-drawer')).toBeNull();
    });

    // Re-open with prompt button and close with Escape
    fireEvent.click(screen.getByTestId('loot-prompt'));
    expect(await screen.findByTestId('loot-player-drawer')).toBeTruthy();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    });
    await waitFor(() => {
      expect(screen.queryByTestId('loot-player-drawer')).toBeNull();
    });
  });

  it('toggles builder sandbox drawer in playground, places fences, spawns NPCs, and runs quick actions', async () => {
    const { room, send } = createMockRoom('playing', true);
    (room.state as { gameType?: string }).gameType = 'playground';

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    const builderBtn = await screen.findByTestId('toggle-builder-btn');
    fireEvent.click(builderBtn);
    expect(await screen.findByTestId('builder-drawer')).toBeTruthy();

    fireEvent.click(screen.getByTestId('buildable-item-wood_fence'));
    expect(screen.getByTestId('arena-scene').getAttribute('data-armed-buildable')).toBe(
      'wood_fence'
    );

    fireEvent.click(screen.getByTestId('arena-scene'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.PLACE_STRUCTURE, {
      buildableId: 'wood_fence',
      x: 2,
      z: 4,
      rotationY: 0,
    });

    fireEvent.click(screen.getByTestId('spawn-npc-harpy_creep'));
    expect(screen.getByTestId('arena-scene').getAttribute('data-armed-spawn')).toBe(
      'Harpy Creep'
    );
    fireEvent.click(screen.getByTestId('arena-scene'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.SPAWN_PLAYGROUND_NPC, {
      npcType: 'harpy_creep',
      x: 4,
      z: -2,
    });

    fireEvent.click(screen.getByTestId('playground-action-replenish_resources'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.PLAYGROUND_ACTION, {
      action: 'replenish_resources',
    });
  });

  it('hides Builder controls and ignores [B] shortcut in battle_royale mode', async () => {
    const { room } = createMockRoom('playing', true);
    (room.state as { gameType?: string }).gameType = 'battle_royale';

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    expect(await screen.findByTestId('arena-scene')).toBeTruthy();
    expect(screen.queryByTestId('toggle-builder-btn')).toBeNull();

    fireEvent.keyDown(window, { code: 'KeyB' });
    expect(screen.queryByTestId('builder-drawer')).toBeNull();
  });

  it('supports host switching game mode, over-capacity start block, and kick in waiting lobby', async () => {
    const { room, send } = createMockRoom('lobby', true);
    // Simulate over-capacity (2 players connected, maxPlayers = 1)
    (room.state as { gameType?: string; maxPlayers: number }).gameType = 'zombie_defense';
    (room.state as { maxPlayers: number }).maxPlayers = 1;

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    expect(await screen.findByTestId('over-capacity-warning')).toBeTruthy();
    const startBtn = screen.getByRole('button', { name: /start match/i }) as HTMLButtonElement;
    expect(startBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('kick-player-s-2'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.KICK_PLAYER, {
      targetSessionId: 's-2',
    });

    fireEvent.click(screen.getByTestId('lobby-mode-battle_royale'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.SET_GAME_SETTINGS, {
      gameType: 'battle_royale',
      maxPlayers: 1,
    });
  });

  it('renders Zombie Defense Day/Timer HUD and Start Wave Early button for host', async () => {
    const { room, send } = createMockRoom('playing', true);
    const mutableState = room.state as Record<string, unknown>;
    mutableState.gameType = 'zombie_defense';
    mutableState.waveNumber = 1;
    mutableState.wavePhase = 'prep';
    mutableState.waveTimerSeconds = 30;
    mutableState.zombiesRemaining = 0;

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    const waveBanner = await screen.findByTestId('wave-hud-banner');
    expect(waveBanner.textContent).toContain('Day 1');
    expect(waveBanner.textContent).toContain('0:30');
    expect(screen.getByTestId('player-resources-bar')).toBeTruthy();

    fireEvent.click(screen.getByTestId('start-wave-early-btn'));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.START_WAVE_EARLY);
  });

  it('shows No Quiver badge, blocks bow attack, and displays warning when quiver is missing', async () => {
    const { room, send } = createMockRoom('playing', true);
    const localPlayer = (room.state as { players: Map<string, Record<string, unknown>> }).players.get('s-1');
    if (localPlayer) {
      localPlayer.weapon = 'bow';
      localPlayer.equipment = createDefaultLoadout(); // quiver = false
    }

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    expect(await screen.findByTestId('no-quiver-badge')).toBeTruthy();

    send.mockClear();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    expect(send).not.toHaveBeenCalledWith(MESSAGE_TYPES.ATTACK, expect.anything());
    expect(await screen.findByTestId('bow-quiver-warning')).toBeTruthy();
    expect(screen.getByTestId('bow-quiver-warning').textContent).toContain(
      'Equip a Quiver to fire the Bow!'
    );
  });

  it('sends HARVEST_RESOURCE start/stop when holding and releasing KeyE near a resource node', async () => {
    const { room, send } = createMockRoom('playing', true);
    const mutableState = room.state as Record<string, unknown>;
    mutableState.gameType = 'zombie_defense';
    mutableState.waveNumber = 1;
    mutableState.wavePhase = 'prep';
    mutableState.waveTimerSeconds = 30;
    mutableState.items = new Map();
    mutableState.resourceNodes = new Map([
      [
        'tree-1',
        {
          id: 'tree-1',
          resourceType: 'wood',
          label: 'Timber Tree',
          x: 4,
          z: 3.5,
          remaining: 6,
          maxAmount: 6,
        },
      ],
    ]);

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    const prompt = await screen.findByTestId('harvest-prompt');
    expect(prompt.textContent).toContain('Hold to Chop Timber Tree');

    send.mockClear();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.HARVEST_RESOURCE, {
      nodeId: 'tree-1',
      phase: 'start',
    });

    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.HARVEST_RESOURCE, {
      phase: 'stop',
    });
  });
});
