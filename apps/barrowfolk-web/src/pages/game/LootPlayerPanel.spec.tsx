import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INVENTORY_CONSTANTS,
  createDefaultLoadout,
  createEmptyLoadout,
  type PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import { resetThumbnailCache } from '../../components/arena/character/itemThumbnails';
import { LootPlayerPanel } from './LootPlayerPanel';

function makePlayer(overrides: Partial<PlayerSnapshot> = {}): PlayerSnapshot {
  return {
    sessionId: 'p-1',
    name: 'Alden',
    x: 0,
    y: 0,
    z: 0,
    rotationY: 0,
    health: 100,
    maxHealth: 100,
    isAlive: true,
    weapon: 'unarmed',
    action: 'idle',
    attackSeq: 0,
    isHost: false,
    isReady: true,
    assetsLoaded: true,
    kills: 0,
    equipment: createDefaultLoadout(),
    inventory: [],
    resources: { wood: 0, stone: 0 },
    ...overrides,
  };
}

describe('LootPlayerPanel', () => {
  afterEach(() => {
    cleanup();
    resetThumbnailCache();
  });

  it('shows weapon, armor, clothes, and backpack items and sends loot payloads', () => {
    const onLootPlayer = vi.fn();
    const onClose = vi.fn();

    const looter = makePlayer({
      sessionId: 's-1',
      name: 'Alden',
      weapon: 'unarmed',
      equipment: createEmptyLoadout(),
    });
    const victimEq = createDefaultLoadout();
    victimEq.quiver = true;
    victimEq.bodyArmor = true;
    const victim = makePlayer({
      sessionId: 's-2',
      name: 'Rowan',
      isAlive: false,
      health: 0,
      weapon: 'sword',
      equipment: victimEq,
      inventory: [
        {
          id: 'inv-bow',
          kind: 'weapon',
          label: 'Bow',
          weapon: 'bow',
          visualType: 'model',
        },
      ],
    });

    render(
      <ChakraProvider value={defaultSystem}>
        <LootPlayerPanel
          targetPlayer={victim}
          localPlayer={looter}
          onLootPlayer={onLootPlayer}
          onClose={onClose}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Loot · Rowan')).toBeTruthy();
    expect(screen.getByTestId('loot-item-equipped-quiver')).toBeTruthy();
    expect(screen.getByText('Clothes')).toBeTruthy();
    expect(screen.getByText('Armor')).toBeTruthy();

    fireEvent.click(screen.getByTestId('loot-item-equipped-weapon-sword'));
    expect(onLootPlayer).toHaveBeenCalledWith({
      targetSessionId: 's-2',
      source: 'equipped',
      slot: 'weapon',
      autoEquip: true,
    });

    fireEvent.click(screen.getByTestId('loot-item-equipped-shirt'));
    expect(onLootPlayer).toHaveBeenCalledWith({
      targetSessionId: 's-2',
      source: 'equipped',
      slot: 'shirt',
      autoEquip: true,
    });

    fireEvent.click(screen.getByTestId('loot-item-inv-inv-bow'));
    expect(onLootPlayer).toHaveBeenCalledWith({
      targetSessionId: 's-2',
      source: 'inventory',
      itemId: 'inv-bow',
      autoEquip: true,
    });

    onLootPlayer.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Loot All' }));
    // 1 weapon + 1 quiver + 1 bodyArmor + 4 clothes + 1 backpack bow = 8 loot actions
    expect(onLootPlayer).toHaveBeenCalledTimes(8);

    fireEvent.click(screen.getByRole('button', { name: /Close \[E\]/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('disables non-auto-equippable items when looter backpack is full', () => {
    const onLootPlayer = vi.fn();
    const fullInventory = Array.from({ length: INVENTORY_CONSTANTS.MAX_SLOTS }, (_, idx) => ({
      id: `full-${idx}`,
      kind: 'weapon' as const,
      label: 'Sword',
      weapon: 'sword' as const,
      visualType: 'model' as const,
    }));

    const looter = makePlayer({
      sessionId: 's-1',
      weapon: 'sword',
      equipment: createDefaultLoadout(), // bodyArmor empty, shirt/pants/shoes/belt occupied
      inventory: fullInventory,
    });

    const victimEq = createDefaultLoadout();
    victimEq.bodyArmor = true;
    const victim = makePlayer({
      sessionId: 's-2',
      name: 'Rowan',
      isAlive: false,
      health: 0,
      weapon: 'sword',
      equipment: victimEq,
    });

    render(
      <ChakraProvider value={defaultSystem}>
        <LootPlayerPanel
          targetPlayer={victim}
          localPlayer={looter}
          onLootPlayer={onLootPlayer}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    const shirtBtn = screen.getByTestId('loot-item-equipped-shirt') as HTMLButtonElement;
    const bodyArmorBtn = screen.getByTestId('loot-item-equipped-bodyArmor') as HTMLButtonElement;
    expect(shirtBtn.disabled).toBe(true);
    expect(bodyArmorBtn.disabled).toBe(false);

    fireEvent.click(bodyArmorBtn);
    expect(onLootPlayer).toHaveBeenCalledWith({
      targetSessionId: 's-2',
      source: 'equipped',
      slot: 'bodyArmor',
      autoEquip: true,
    });
  });

  it('shows Stripped Empty state when a fallen player has no gear left', () => {
    const victim = makePlayer({
      sessionId: 's-2',
      name: 'Rowan',
      isAlive: false,
      health: 0,
      weapon: 'unarmed',
      equipment: createEmptyLoadout(),
      inventory: [],
    });

    render(
      <ChakraProvider value={defaultSystem}>
        <LootPlayerPanel
          targetPlayer={victim}
          localPlayer={makePlayer({ sessionId: 's-1' })}
          onLootPlayer={vi.fn()}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('loot-empty-state')).toBeTruthy();
    expect(screen.getByText(/Nothing remains on Rowan/i)).toBeTruthy();
  });
});
