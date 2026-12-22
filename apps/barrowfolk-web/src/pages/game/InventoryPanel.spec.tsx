import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDefaultLoadout,
  type PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import {
  resetThumbnailCache,
  setThumbnailCacheForTest,
} from '../../components/arena/character/itemThumbnails';
import { InventoryPanel } from './InventoryPanel';

function makePlayer(): PlayerSnapshot {
  const equipment = createDefaultLoadout();
  equipment.bodyArmor = true;
  equipment.quiver = true;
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
    weapon: 'sword',
    action: 'idle',
    attackSeq: 0,
    isHost: true,
    isReady: true,
    assetsLoaded: true,
    kills: 0,
    equipment,
    resources: { wood: 0, stone: 0 },
    inventory: [
      {
        id: 'inv-bow',
        kind: 'weapon',
        label: 'Bow',
        weapon: 'bow',
        visualType: 'model',
      },
      {
        id: 'inv-leg-armor',
        kind: 'armor',
        label: 'Leg Armor',
        slot: 'legArmor',
        visualType: 'model',
      },
    ],
  };
}

describe('InventoryPanel', () => {
  afterEach(() => {
    cleanup();
    resetThumbnailCache();
  });

  it('renders cached 3D object thumbnail images when available', () => {
    setThumbnailCacheForTest({
      sword: 'data:image/png;base64,SWORD',
      bow: 'data:image/png;base64,BOW',
    });

    render(
      <ChakraProvider value={defaultSystem}>
        <InventoryPanel
          player={makePlayer()}
          onEquipFromInventory={vi.fn()}
          onUnequipSlot={vi.fn()}
          onDropItem={vi.fn()}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    const swordImg = screen.getByAltText('Sword') as HTMLImageElement;
    const bowImg = screen.getByAltText('Bow') as HTMLImageElement;
    expect(swordImg.src).toBe('data:image/png;base64,SWORD');
    expect(bowImg.src).toBe('data:image/png;base64,BOW');
  });

  it('displays right-docked equipped slots, shows hover tooltip details, equips, unequips, and drops items', () => {
    const onEquipFromInventory = vi.fn();
    const onUnequipSlot = vi.fn();
    const onDropItem = vi.fn();
    const onClose = vi.fn();

    render(
      <ChakraProvider value={defaultSystem}>
        <InventoryPanel
          player={makePlayer()}
          onEquipFromInventory={onEquipFromInventory}
          onUnequipSlot={onUnequipSlot}
          onDropItem={onDropItem}
          onClose={onClose}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('inventory-drawer')).toBeTruthy();

    // Hover equipped sword -> tooltip appears with Sword stats & description
    const weaponSlot = screen.getByTestId('gear-slot-weapon');
    fireEvent.mouseEnter(weaponSlot);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    expect(screen.getByText(/Balanced steel blade/i)).toBeTruthy();
    expect(screen.getByText('30')).toBeTruthy();

    // Clicking base outfit (pants), quiver, or armor (bodyArmor) unequips cleanly
    fireEvent.click(screen.getByTestId('gear-slot-pants'));
    expect(onUnequipSlot).toHaveBeenCalledWith('pants');

    fireEvent.click(screen.getByTestId('gear-slot-quiver'));
    expect(onUnequipSlot).toHaveBeenCalledWith('quiver');

    fireEvent.click(screen.getByTestId('gear-slot-bodyArmor'));
    expect(onUnequipSlot).toHaveBeenCalledWith('bodyArmor');

    // Hover backpack bow -> tooltip switches to Bow details
    const bowItem = screen.getByTestId('inventory-item-inv-bow');
    fireEvent.mouseEnter(bowItem);
    expect(screen.getByText(/Requires an equipped Quiver/i)).toBeTruthy();

    // Click backpack bow to equip
    fireEvent.click(bowItem);
    expect(onEquipFromInventory).toHaveBeenCalledWith('inv-bow');

    // Click accessible drop button on backpack item
    fireEvent.click(screen.getByRole('button', { name: /Drop Bow/i }));
    expect(onDropItem).toHaveBeenCalledWith({
      source: 'inventory',
      itemId: 'inv-bow',
    });

    // Drag-drop backpack item onto the arena ground drop backdrop
    const backdrop = screen.getByTestId('inventory-drop-backdrop');
    fireEvent.drop(backdrop, {
      dataTransfer: {
        getData: () =>
          JSON.stringify({ source: 'inventory', itemId: 'inv-leg-armor' }),
      },
    });
    expect(onDropItem).toHaveBeenCalledWith({
      source: 'inventory',
      itemId: 'inv-leg-armor',
    });
  });
});
