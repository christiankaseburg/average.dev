import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TowerDefenseHudSnapshot } from '../../network/RoomBridge';
import { system } from '../../theme/system';
import { TowerDefenseScoreboardModal } from './TowerDefenseScoreboardModal';

const SAMPLE_TD: TowerDefenseHudSnapshot = {
  waveNumber: 4,
  wavePhase: 'active',
  waveTimerSeconds: 0,
  enemiesRemaining: 7,
  matchElapsedSeconds: 185,
  winnerSessionId: '',
  winnerName: '',
  spawnGateOpen: true,
  players: [
    {
      sessionId: 'p1',
      name: 'Athena',
      color: '#38bdf8',
      sectorIndex: 0,
      gold: 140,
      totalGoldEarned: 420,
      kills: 18,
      structuresBuilt: 9,
      baseHp: 1120,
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
      gold: 20,
      totalGoldEarned: 310,
      kills: 9,
      structuresBuilt: 5,
      baseHp: 0,
      baseMaxHp: 1200,
      eliminated: true,
      eliminatedWave: 3,
      eliminatedReason: 'base_destroyed',
    },
  ],
};

describe('TowerDefenseScoreboardModal', () => {
  it('crosses out eliminated players with wave/cause badge and switches Hold/Toggle mode', () => {
    const onChangeInputMode = vi.fn();
    const onClose = vi.fn();

    render(
      <ChakraProvider value={system}>
        <TowerDefenseScoreboardModal
          inputMode="hold"
          isOpen={true}
          localSessionId="p1"
          td={SAMPLE_TD}
          onChangeInputMode={onChangeInputMode}
          onClose={onClose}
        />
      </ChakraProvider>
    );

    const aliveName = screen.getByText('Athena (You)');
    const elimName = screen.getByText('Ares');
    expect(aliveName).toHaveStyle({ textDecoration: 'none' });
    expect(elimName).toHaveStyle({ textDecoration: 'line-through' });
    expect(screen.getByText(/W3 · Citadel Fell/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
    expect(onChangeInputMode).toHaveBeenCalledWith('toggle');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
