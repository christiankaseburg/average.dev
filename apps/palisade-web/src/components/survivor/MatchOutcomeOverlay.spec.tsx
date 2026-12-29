import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { MatchOutcomeOverlay } from './MatchOutcomeOverlay';

describe('MatchOutcomeOverlay', () => {
  it('renders nothing while playing and shows outcome dialogs for victory/defeat', () => {
    const onResetRound = vi.fn();
    const onBackToLobby = vi.fn();
    const { rerender } = render(
      <ChakraProvider value={system}>
        <MatchOutcomeOverlay
          wavePhase="active"
          waveNumber={1}
          baseHp={1000}
          canResetRound={true}
          onResetRound={onResetRound}
          onBackToLobby={onBackToLobby}
        />
      </ChakraProvider>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ChakraProvider value={system}>
        <MatchOutcomeOverlay
          wavePhase="victory"
          waveNumber={3}
          baseHp={720}
          canResetRound={true}
          onResetRound={onResetRound}
          onBackToLobby={onBackToLobby}
        />
      </ChakraProvider>
    );
    expect(screen.getByRole('dialog', { name: 'Victory' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Play Again/i }));
    expect(onResetRound).toHaveBeenCalledTimes(1);

    rerender(
      <ChakraProvider value={system}>
        <MatchOutcomeOverlay
          wavePhase="defeat"
          waveNumber={2}
          baseHp={0}
          canResetRound={false}
          onResetRound={onResetRound}
          onBackToLobby={onBackToLobby}
        />
      </ChakraProvider>
    );
    expect(screen.getByRole('dialog', { name: 'Defeat' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Play Again/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Lobby/i }));
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
  });
});
