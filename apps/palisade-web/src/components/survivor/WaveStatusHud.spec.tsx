import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { WaveStatusHud } from './WaveStatusHud';

describe('WaveStatusHud', () => {
  it('shows prep countdown and leader-only Start Wave Now button', () => {
    const onStartWaveEarly = vi.fn();
    const { rerender } = render(
      <ChakraProvider value={system}>
        <WaveStatusHud
          waveNumber={1}
          wavePhase="prep"
          waveTimerSeconds={24}
          enemiesRemaining={0}
          baseHp={1000}
          baseMaxHp={1000}
          isLeader={true}
          onStartWaveEarly={onStartWaveEarly}
        />
      </ChakraProvider>
    );

    expect(screen.getByText(/Wave 1 in 24s/i)).toBeInTheDocument();
    expect(screen.getByText('1000 / 1000')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start Wave Now/i }));
    expect(onStartWaveEarly).toHaveBeenCalledTimes(1);

    rerender(
      <ChakraProvider value={system}>
        <WaveStatusHud
          waveNumber={1}
          wavePhase="prep"
          waveTimerSeconds={20}
          enemiesRemaining={0}
          baseHp={1000}
          baseMaxHp={1000}
          isLeader={false}
          onStartWaveEarly={onStartWaveEarly}
        />
      </ChakraProvider>
    );
    expect(screen.queryByRole('button', { name: /Start Wave Now/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Party leader can start wave early/i)).toBeInTheDocument();
  });

  it('shows remaining enemies during active wave', () => {
    render(
      <ChakraProvider value={system}>
        <WaveStatusHud
          waveNumber={2}
          wavePhase="active"
          waveTimerSeconds={0}
          enemiesRemaining={7}
          baseHp={650}
          baseMaxHp={1000}
          isLeader={true}
          onStartWaveEarly={() => undefined}
        />
      </ChakraProvider>
    );
    expect(screen.getByText(/7 enemies left/i)).toBeInTheDocument();
    expect(screen.getByText('650 / 1000')).toBeInTheDocument();
  });
});
