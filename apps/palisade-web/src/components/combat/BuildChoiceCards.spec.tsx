import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { BuildChoiceCards } from './BuildChoiceCards';

describe('BuildChoiceCards', () => {
  it('allows switching between Regular and Mage builds', () => {
    const onSelect = vi.fn();
    render(
      <ChakraProvider value={system}>
        <BuildChoiceCards selectedBuild="regular" onSelectBuild={onSelect} />
      </ChakraProvider>
    );
    fireEvent.click(screen.getByRole('radio', { name: /Mage/i }));
    expect(onSelect).toHaveBeenCalledWith('mage');
  });
});
