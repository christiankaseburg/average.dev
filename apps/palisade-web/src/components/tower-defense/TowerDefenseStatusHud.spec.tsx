import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { TowerDefenseStatusHud } from './TowerDefenseStatusHud';

describe('TowerDefenseStatusHud', () => {
  it('renders wave telemetry, Start Wave Now for leader during prep, and scoreboard trigger', () => {
    const onStartWaveEarly = vi.fn();
    const onOpenScoreboard = vi.fn();

    render(
      <ChakraProvider value={system}>
        <TowerDefenseStatusHud
          isLeader={true}
          localSessionId="p1"
          td={{
            waveNumber: 1,
            wavePhase: 'prep',
            waveTimerSeconds: 25,
            enemiesRemaining: 0,
            matchElapsedSeconds: 5,
            winnerSessionId: '',
            winnerName: '',
            spawnGateOpen: false,
            players: [
              {
                sessionId: 'p1',
                name: 'Athena',
                sectorIndex: 0,
                color: '#38BDF8',
                gold: 260,
                totalGoldEarned: 260,
                kills: 0,
                structuresBuilt: 0,
                baseHp: 1000,
                baseMaxHp: 1000,
                eliminated: false,
                eliminatedWave: 0,
                eliminatedReason: '',
              },
            ],
          }}
          onOpenScoreboard={onOpenScoreboard}
          onStartWaveEarly={onStartWaveEarly}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Wave 1')).toBeInTheDocument();
    expect(screen.getByText('Next in 25s')).toBeInTheDocument();
    expect(screen.getByText('260g')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Wave Now/i }));
    expect(onStartWaveEarly).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Tab/i }));
    expect(onOpenScoreboard).toHaveBeenCalledTimes(1);
  });
});
