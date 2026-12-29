import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { BuildChoiceCards } from './BuildChoiceCards';

describe('BuildChoiceCards', () => {
  it('renders native radio cards with clear selected state and switches between Regular and Mage', () => {
    const onSelect = vi.fn();
    render(
      <ChakraProvider value={system}>
        <BuildChoiceCards selectedBuild="regular" onSelectBuild={onSelect} />
      </ChakraProvider>
    );

    expect(screen.getByRole('radiogroup', { name: /Choose character class/i })).toBeInTheDocument();

    const regularRadio = screen.getByRole('radio', { name: /Regular/i });
    const mageRadio = screen.getByRole('radio', { name: /Mage/i });

    expect(regularRadio).toBeChecked();
    expect(mageRadio).not.toBeChecked();

    expect(regularRadio.closest('label')).toHaveAttribute('data-selected', 'true');
    expect(mageRadio.closest('label')).toHaveAttribute('data-selected', 'false');
    expect(screen.getAllByText('Selected')).toHaveLength(1);

    fireEvent.click(mageRadio);
    expect(onSelect).toHaveBeenCalledWith('mage');
  });

  it('disables selection when disabled is true', () => {
    const onSelect = vi.fn();
    render(
      <ChakraProvider value={system}>
        <BuildChoiceCards selectedBuild="mage" disabled={true} onSelectBuild={onSelect} />
      </ChakraProvider>
    );

    const regularRadio = screen.getByRole('radio', { name: /Regular/i });
    const mageRadio = screen.getByRole('radio', { name: /Mage/i });
    expect(regularRadio).toBeDisabled();
    expect(mageRadio).toBeChecked();
    expect(mageRadio.closest('label')).toHaveAttribute('data-selected', 'true');

    fireEvent.click(regularRadio);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
