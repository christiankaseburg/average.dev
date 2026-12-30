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
          onLeaveParty={onBackToLobby}
        />
      </ChakraProvider>
    );
    expect(screen.getByRole('dialog', { name: 'Defeat' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Play Again/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Leave Party/i }));
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
  });

  it('renders Back to Lobby for leaders and crossed-out TD standings', () => {
    const onResetRound = vi.fn();
    const onBackToLobby = vi.fn();
    render(
      <ChakraProvider value={system}>
        <MatchOutcomeOverlay
          baseHp={900}
          canResetRound={true}
          tdStandings={[
            {
              sessionId: 'p1',
              name: 'Athena',
              color: '#38bdf8',
              sectorIndex: 0,
              gold: 100,
              totalGoldEarned: 400,
              kills: 15,
              structuresBuilt: 8,
              baseHp: 900,
              baseMaxHp: 1200,
              eliminated: false,
              eliminatedWave: 0,
              eliminatedReason: '',
            },
            {
              sessionId: 'p2',
              name: 'Ares',
              color: '#f59e0b',
              sectorIndex: 1,
              gold: 0,
              totalGoldEarned: 200,
              kills: 4,
              structuresBuilt: 3,
              baseHp: 0,
              baseMaxHp: 1200,
              eliminated: true,
              eliminatedWave: 2,
              eliminatedReason: 'player_died',
            },
          ]}
          titleOverride="Athena Wins!"
          waveNumber={5}
          wavePhase="victory"
          onBackToLobby={onBackToLobby}
          onResetRound={onResetRound}
        />
      </ChakraProvider>
    );
    expect(screen.getByText('Athena Wins!')).toBeInTheDocument();
    expect(screen.getByText('Ares')).toHaveStyle({ textDecoration: 'line-through' });
    fireEvent.click(screen.getByRole('button', { name: /Back to Lobby/i }));
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
  });
});
