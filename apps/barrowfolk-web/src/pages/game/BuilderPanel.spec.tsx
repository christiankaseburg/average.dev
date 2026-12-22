import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlacedStructureSnapshot } from '@average.dev/barrowfolk-shared';
import { BuilderPanel } from './BuilderPanel';

function makeStructure(
  overrides: Partial<PlacedStructureSnapshot> = {}
): PlacedStructureSnapshot {
  return {
    id: 'struct-1',
    buildableId: 'wood_fence',
    x: 2,
    y: 0,
    z: 4,
    rotationY: Math.PI / 2,
    ownerSessionId: 's-1',
    createdAt: 1000,
    health: 120,
    maxHealth: 120,
    ...overrides,
  };
}

describe('BuilderPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders buildable catalog objects, arms/disarms selection, and displays hover tooltip', () => {
    const onSelectBuildable = vi.fn();

    render(
      <ChakraProvider value={defaultSystem}>
        <BuilderPanel
          gameType="playground"
          structures={[]}
          armedBuildableId={null}
          selectedStructure={null}
          movingStructureId={null}
          gridSize={2}
          chainSnapEnabled={true}
          manualRotationY={0}
          wireframeAll={false}
          onSelectBuildable={onSelectBuildable}
          onSetGridSize={vi.fn()}
          onToggleChainSnap={vi.fn()}
          onToggleWireframeAll={vi.fn()}
          onRotate={vi.fn()}
          onStartMoveSelected={vi.fn()}
          onDeleteSelected={vi.fn()}
          onClearAll={vi.fn()}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('builder-drawer')).toBeTruthy();

    const fenceBtn = screen.getByTestId('buildable-item-wood_fence');
    fireEvent.mouseEnter(fenceBtn);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    expect(screen.getByText(/endpoint sockets/i)).toBeTruthy();

    fireEvent.click(fenceBtn);
    expect(onSelectBuildable).toHaveBeenCalledWith('wood_fence');
  });

  it('triggers snap controls, selected object inspector actions, and clear all', () => {
    const onSelectBuildable = vi.fn();
    const onSetGridSize = vi.fn();
    const onToggleChainSnap = vi.fn();
    const onToggleWireframeAll = vi.fn();
    const onRotate = vi.fn();
    const onStartMoveSelected = vi.fn();
    const onDeleteSelected = vi.fn();
    const onClearAll = vi.fn();

    const placed = makeStructure();

    render(
      <ChakraProvider value={defaultSystem}>
        <BuilderPanel
          gameType="playground"
          structures={[placed]}
          armedBuildableId="wood_fence"
          selectedStructure={placed}
          movingStructureId={null}
          gridSize={2}
          chainSnapEnabled={true}
          manualRotationY={0}
          wireframeAll={false}
          onSelectBuildable={onSelectBuildable}
          onSetGridSize={onSetGridSize}
          onToggleChainSnap={onToggleChainSnap}
          onToggleWireframeAll={onToggleWireframeAll}
          onRotate={onRotate}
          onStartMoveSelected={onStartMoveSelected}
          onDeleteSelected={onDeleteSelected}
          onClearAll={onClearAll}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByTestId('buildable-item-wood_fence'));
    expect(onSelectBuildable).toHaveBeenCalledWith(null);

    fireEvent.click(screen.getByText('1m'));
    expect(onSetGridSize).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByText(/Fence Snap: ON/i));
    expect(onToggleChainSnap).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText(/Wireframe: Sel/i));
    expect(onToggleWireframeAll).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId('selected-structure-inspector')).toBeTruthy();
    fireEvent.click(screen.getByText('Move'));
    expect(onStartMoveSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Rotate'));
    expect(onRotate).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByText('Delete'));
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Clear All'));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it('shows costs, disables unaffordable items, and hides Clear All in zombie_defense mode', () => {
    const onSelectBuildable = vi.fn();
    const placed = makeStructure({ health: 80, maxHealth: 120 });

    render(
      <ChakraProvider value={defaultSystem}>
        <BuilderPanel
          gameType="zombie_defense"
          playerResources={{ wood: 2, stone: 0 }}
          structures={[placed]}
          armedBuildableId={null}
          selectedStructure={placed}
          movingStructureId={null}
          gridSize={2}
          chainSnapEnabled={true}
          manualRotationY={0}
          wireframeAll={false}
          onSelectBuildable={onSelectBuildable}
          onSetGridSize={vi.fn()}
          onToggleChainSnap={vi.fn()}
          onToggleWireframeAll={vi.fn()}
          onRotate={vi.fn()}
          onStartMoveSelected={vi.fn()}
          onDeleteSelected={vi.fn()}
          onClearAll={vi.fn()}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('builder-resources-summary').textContent).toContain('Wood: 2');
    expect(screen.getByText(/HP: 80 \/ 120/)).toBeTruthy();
    expect(screen.queryByText('Clear All')).toBeNull();

    // wood_fence costs 2 wood -> affordable
    fireEvent.click(screen.getByTestId('buildable-item-wood_fence'));
    expect(onSelectBuildable).toHaveBeenCalledWith('wood_fence');

    // limestone_wall costs 3 stone -> disabled
    const wallBtn = screen.getByTestId('buildable-item-limestone_wall') as HTMLButtonElement;
    expect(wallBtn.disabled).toBe(true);
    fireEvent.click(wallBtn);
    expect(onSelectBuildable).toHaveBeenCalledTimes(1);
  });

  it('renders Playground NPC/gear spawners and quick testing actions in playground mode', () => {
    const onSelectSpawnTarget = vi.fn();
    const onTriggerPlaygroundAction = vi.fn();

    render(
      <ChakraProvider value={defaultSystem}>
        <BuilderPanel
          gameType="playground"
          structures={[]}
          armedBuildableId={null}
          armedSpawnTarget={null}
          npcCount={2}
          groundItemCount={3}
          selectedStructure={null}
          movingStructureId={null}
          gridSize={2}
          chainSnapEnabled={true}
          manualRotationY={0}
          wireframeAll={false}
          onSelectBuildable={vi.fn()}
          onSelectSpawnTarget={onSelectSpawnTarget}
          onTriggerPlaygroundAction={onTriggerPlaygroundAction}
          onSetGridSize={vi.fn()}
          onToggleChainSnap={vi.fn()}
          onToggleWireframeAll={vi.fn()}
          onRotate={vi.fn()}
          onStartMoveSelected={vi.fn()}
          onDeleteSelected={vi.fn()}
          onClearAll={vi.fn()}
          onClose={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('playground-spawner-npcs')).toBeTruthy();
    expect(screen.getByTestId('playground-spawner-items')).toBeTruthy();
    expect(screen.getByTestId('playground-controls')).toBeTruthy();

    fireEvent.click(screen.getByTestId('spawn-npc-minotaur_boss'));
    expect(onSelectSpawnTarget).toHaveBeenCalledWith({
      kind: 'npc',
      npcType: 'minotaur_boss',
      label: 'Minotaur Boss',
    });

    fireEvent.click(screen.getByTestId('spawn-item-bow'));
    expect(onSelectSpawnTarget).toHaveBeenCalledWith({
      kind: 'weapon',
      weapon: 'bow',
      label: 'Bow',
    });

    fireEvent.click(screen.getByTestId('playground-action-replenish_resources'));
    expect(onTriggerPlaygroundAction).toHaveBeenCalledWith('replenish_resources');

    fireEvent.click(screen.getByTestId('playground-action-clear_npcs'));
    expect(onTriggerPlaygroundAction).toHaveBeenCalledWith('clear_npcs');
  });
});
