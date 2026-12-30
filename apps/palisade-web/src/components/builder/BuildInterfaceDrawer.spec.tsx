import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TOWER_DEFENSE_BUILDABLE_STRUCTURES } from '@average.dev/palisade-shared';
import { system } from '../../theme/system';
import { BuildInterfaceDrawer } from './BuildInterfaceDrawer';

describe('BuildInterfaceDrawer', () => {
  it('filters structures by tab, displays gold costs, selects/deselects, and toggles collapse', () => {
    const onSelectStructure = vi.fn();
    const onDeselect = vi.fn();
    const onRotate = vi.fn();
    const onClose = vi.fn();

    render(
      <ChakraProvider value={system}>
        <BuildInterfaceDrawer
          availableGold={260}
          catalog={TOWER_DEFENSE_BUILDABLE_STRUCTURES}
          isOpen={true}
          rotationDeg={90}
          selectedStructureId="wood_tower"
          onClose={onClose}
          onDeselect={onDeselect}
          onRotate={onRotate}
          onSelectStructure={onSelectStructure}
        />
      </ChakraProvider>
    );

    expect(screen.getByLabelText('Build Interface')).toHaveAttribute('data-side', 'right');
    expect(screen.getByText('Build Interface')).toBeInTheDocument();
    expect(screen.getByText('260g')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '[ TOWERS ]' }));
    expect(screen.getByRole('button', { name: /Arcane Watchtower/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Maritime Wall/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '[ UTILITY ]' }));
    expect(screen.getByText(/More structures coming soon/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Deselect \[V\]/i }));
    expect(onDeselect).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /90° \[R\]/i }));
    expect(onRotate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Collapse Build Interface' }));
    expect(screen.getByRole('button', { name: 'Expand Build Interface' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand Build Interface' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close Build Interface' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
