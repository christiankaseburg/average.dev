import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CORE_STRUCTURES, PLAYGROUND_STRUCTURES } from '@average.dev/palisade-shared';
import { system } from '../../theme/system';
import { BuildPalette } from './BuildPalette';

describe('BuildPalette', () => {
  it('renders a closed toggle button when build mode is off', () => {
    const onToggleBuildMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <BuildPalette
          catalog={CORE_STRUCTURES}
          selectedStructureId={null}
          rotationDeg={0}
          placedCount={0}
          isBuildMode={false}
          onToggleBuildMode={onToggleBuildMode}
          onSelectStructure={vi.fn()}
          onRotate={vi.fn()}
        />
      </ChakraProvider>
    );

    const toggle = screen.getByRole('button', { name: 'Build [B]' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(onToggleBuildMode).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('toolbar', { name: 'Build palette' })).not.toBeInTheDocument();
  });

  it('renders arbitrary catalogs cleanly with selection, rotate, clear, and exit controls', () => {
    const onSelectStructure = vi.fn();
    const onRotate = vi.fn();
    const onClearAll = vi.fn();
    const onToggleBuildMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <BuildPalette
          catalog={PLAYGROUND_STRUCTURES}
          selectedStructureId="wall"
          rotationDeg={90}
          placedCount={4}
          isBuildMode={true}
          onToggleBuildMode={onToggleBuildMode}
          onSelectStructure={onSelectStructure}
          onRotate={onRotate}
          onClearAll={onClearAll}
        />
      </ChakraProvider>
    );

    const toolbar = screen.getByRole('toolbar', { name: 'Build palette' });
    expect(toolbar).toBeInTheDocument();
    expect(screen.getByText('4 built · 90°')).toBeInTheDocument();
    expect(
      screen.getByText('Click or drag to place · R rotate · Right-click or Esc to exit')
    ).toBeInTheDocument();

    const structuresGroup = within(toolbar).getByRole('group', { name: 'Structures' });
    const wallBtn = within(structuresGroup).getByRole('button', { name: /Wall/i });
    const pillarBtn = within(structuresGroup).getByRole('button', { name: /Pillar/i });
    const gateBtn = within(structuresGroup).getByRole('button', { name: /Gatehouse/i });
    const towerBtn = within(structuresGroup).getByRole('button', { name: /Watchtower/i });

    expect(wallBtn).toHaveAttribute('aria-pressed', 'true');
    expect(pillarBtn).toHaveAttribute('aria-pressed', 'false');
    expect(gateBtn).toBeInTheDocument();
    expect(towerBtn).toBeInTheDocument();

    fireEvent.click(wallBtn);
    expect(onSelectStructure).toHaveBeenCalledWith(null);
    fireEvent.click(pillarBtn);
    expect(onSelectStructure).toHaveBeenCalledWith('pillar');

    fireEvent.click(screen.getByRole('button', { name: 'Rotate structure 90 degrees' }));
    expect(onRotate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClearAll).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Exit build mode' }));
    expect(onToggleBuildMode).toHaveBeenCalledTimes(1);
  });

  it('shows enabled Delete button for owner and disabled Not Owner state for others', () => {
    const onDeleteSelectedStructure = vi.fn();

    const { rerender } = render(
      <ChakraProvider value={system}>
        <BuildPalette
          catalog={CORE_STRUCTURES}
          selectedStructureId={null}
          selectedPlacedStructureId="struct_1"
          rotationDeg={0}
          placedCount={2}
          isBuildMode={true}
          canDeleteSelectedStructure={true}
          onToggleBuildMode={vi.fn()}
          onSelectStructure={vi.fn()}
          onRotate={vi.fn()}
          onDeleteSelectedStructure={onDeleteSelectedStructure}
        />
      </ChakraProvider>
    );

    expect(
      screen.getByText(
        'Click structure to select · Right-click structure to delete · Right-click ground or Esc to exit'
      )
    ).toBeInTheDocument();
    const deleteBtn = screen.getByRole('button', { name: 'Delete selected structure' });
    expect(deleteBtn).not.toBeDisabled();
    fireEvent.click(deleteBtn);
    expect(onDeleteSelectedStructure).toHaveBeenCalledTimes(1);

    rerender(
      <ChakraProvider value={system}>
        <BuildPalette
          catalog={CORE_STRUCTURES}
          selectedStructureId={null}
          selectedPlacedStructureId="struct_2"
          rotationDeg={0}
          placedCount={2}
          isBuildMode={true}
          canDeleteSelectedStructure={false}
          onToggleBuildMode={vi.fn()}
          onSelectStructure={vi.fn()}
          onRotate={vi.fn()}
          onDeleteSelectedStructure={onDeleteSelectedStructure}
        />
      </ChakraProvider>
    );

    const notOwnerBtn = screen.getByRole('button', {
      name: 'Only the creator can delete this structure',
    });
    expect(notOwnerBtn).toBeDisabled();
    expect(notOwnerBtn).toHaveTextContent('Not Owner');
  });
});
