import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  it('renders an empty state annotated with TODO and allows returning home', () => {
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <SettingsView onBack={onBack} />
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText(/TODO: Settings are not implemented yet\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
