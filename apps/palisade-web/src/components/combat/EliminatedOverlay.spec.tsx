import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { EliminatedOverlay } from './EliminatedOverlay';

describe('EliminatedOverlay', () => {
  it('renders fallen emblem artwork and calls respawn, host reset round, and leave actions', () => {
    const onRespawn = vi.fn();
    const onResetRound = vi.fn();
    const onLeaveGame = vi.fn();
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <EliminatedOverlay
            visible
            canResetRound
            onRespawn={onRespawn}
            onResetRound={onResetRound}
            onLeaveGame={onLeaveGame}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByText('Fallen in Battle')).toBeInTheDocument();
    expect(screen.getByAltText(/Fallen Spartan helmet/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Respawn/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reset Round/i }));
    fireEvent.click(screen.getByRole('button', { name: /Leave Game/i }));
    expect(onRespawn).toHaveBeenCalledTimes(1);
    expect(onResetRound).toHaveBeenCalledTimes(1);
    expect(onLeaveGame).toHaveBeenCalledTimes(1);
  });

  it('hides the Respawn button when allowRespawn is false', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <EliminatedOverlay
            allowRespawn={false}
            visible
            onRespawn={vi.fn()}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.queryByRole('button', { name: /Respawn/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Respawning is disabled in this mode/i)).toBeInTheDocument();
  });
});
