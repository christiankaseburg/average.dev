import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { LandingView } from './LandingView';

describe('LandingView', () => {
  it('renders the three menu options and invokes navigation callbacks', () => {
    const onOpenGame = vi.fn();
    const onOpenDevStudio = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <ChakraProvider value={system}>
        <LandingView
          onOpenGame={onOpenGame}
          onOpenDevStudio={onOpenDevStudio}
          onOpenSettings={onOpenSettings}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'PALISADE' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Game' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Developer Studio' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enter Lobby' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));

    expect(onOpenGame).toHaveBeenCalledTimes(1);
    expect(onOpenDevStudio).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
