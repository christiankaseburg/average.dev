import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StructureSnapshot } from '@average.dev/palisade-shared';
import { system } from '../../theme/system';
import { StructureUpgradePanel } from './StructureUpgradePanel';

const makeStruct = (id: string, structureId: string): StructureSnapshot => ({
  id,
  structureId,
  x: 10,
  y: 0,
  z: 10,
  rotationY: 0,
  ownerSessionId: 'p1',
  createdAt: 1,
  hp: 180,
  maxHp: 180,
});

describe('StructureUpgradePanel', () => {
  it('renders ornate ribbon card with stat deltas, cost bar, savings, cancel/sell/upgrade actions, and max tier', () => {
    const onUpgrade = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <ChakraProvider value={system}>
        <StructureUpgradePanel
          availableGold={100}
          isPrepPhase={true}
          selectedStructures={[makeStruct('s1', 'wood_tower')]}
          onClose={onClose}
          onDelete={onDelete}
          onUpgrade={onUpgrade}
        />
      </ChakraProvider>
    );

    expect(screen.getByText(/UPGRADE: Watchtower/i)).toBeInTheDocument();
    expect(screen.getByText('TIER 1 → TIER 2 (MARITIME)')).toBeInTheDocument();
    expect(screen.getByText('HP:')).toBeInTheDocument();
    expect(screen.getByText('Range:')).toBeInTheDocument();
    expect(screen.getByText('Speed:')).toBeInTheDocument();
    expect(screen.getByText('Damage:')).toBeInTheDocument();
    expect(screen.getByText('50 Gold')).toBeInTheDocument();
    expect(screen.getByText('Save 80g')).toBeInTheDocument();

    const upgradeBtn = screen.getByRole('button', { name: /^Upgrade$/i });
    expect(upgradeBtn).toBeEnabled();
    fireEvent.click(upgradeBtn);
    expect(onUpgrade).toHaveBeenCalledWith(['s1']);

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Sell/i }));
    expect(onDelete).toHaveBeenCalledWith(['s1']);

    rerender(
      <ChakraProvider value={system}>
        <StructureUpgradePanel
          availableGold={100}
          isPrepPhase={true}
          selectedStructures={[makeStruct('s2', 'enchanted_wall')]}
          onClose={onClose}
          onDelete={onDelete}
          onUpgrade={onUpgrade}
        />
      </ChakraProvider>
    );
    expect(screen.getByText('Max Tier Reached')).toBeInTheDocument();
  });

  it('supports batch Upgrade and Delete All for multi-selected structures', () => {
    const onUpgrade = vi.fn();
    const onDelete = vi.fn();

    render(
      <ChakraProvider value={system}>
        <StructureUpgradePanel
          availableGold={200}
          isPrepPhase={true}
          selectedStructures={[
            makeStruct('s1', 'wood_wall'),
            makeStruct('s2', 'wood_wall'),
          ]}
          onDelete={onDelete}
          onUpgrade={onUpgrade}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('2 Structures Selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Upgrade \(2\) — 60g/i }));
    expect(onUpgrade).toHaveBeenCalledWith(['s1', 's2']);
    fireEvent.click(screen.getByRole('button', { name: /Delete All/i }));
    expect(onDelete).toHaveBeenCalledWith(['s1', 's2']);
  });
});
