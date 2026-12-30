import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerBoxSnapshot } from '@average.dev/palisade-shared';
import { ThemeProvider } from '../../context/ThemeContext';
import type { DuelHudSnapshot } from '../../network/RoomBridge';
import { system } from '../../theme/system';
import { DuelBoutBanner } from './DuelBoutBanner';
import { DuelScoreboardModal } from './DuelScoreboardModal';
import { DuelStatusHud, formatMatchClock } from './DuelStatusHud';

function makePlayer(id: string, name: string, hp = 100): PlayerBoxSnapshot {
  return {
    sessionId: id,
    name,
    color: '#2F855A',
    x: 0,
    y: 0.5,
    z: 0,
    rotationY: 0,
    vx: 0,
    vz: 0,
    action: 'idle',
    hp,
    maxHp: 100,
    alive: hp > 0,
    buildType: 'regular',
    ready: true,
    hasChosenBuild: true,
    pingMs: 24,
    connectionQuality: 'good',
    lastInputSeq: 0,
    joinOrder: 0,
    connected: true,
  };
}

const SAMPLE_DUEL: DuelHudSnapshot = {
  duelPhase: 'fighting',
  kingSessionId: 'p1',
  challengerSessionId: 'p2',
  queueOrder: ['p3'],
  boutNumber: 2,
  phaseTimerSeconds: 64,
  matchElapsedSeconds: 125,
  lastWinnerSessionId: 'p1',
  lastWinReason: 'ring_out',
  stats: [
    {
      sessionId: 'p1',
      name: 'Leonidas',
      wins: 3,
      losses: 0,
      streak: 3,
      bestStreak: 3,
      ringOuts: 2,
    },
    {
      sessionId: 'p2',
      name: 'Perseus',
      wins: 1,
      losses: 2,
      streak: 0,
      bestStreak: 1,
      ringOuts: 0,
    },
  ],
};

function renderWithTheme(ui: React.ReactElement) {
  return render(
    <ChakraProvider value={system}>
      <ThemeProvider>{ui}</ThemeProvider>
    </ChakraProvider>
  );
}

describe('Duel UI components', () => {
  it('formats match clock as mm:ss', () => {
    expect(formatMatchClock(0)).toBe('00:00');
    expect(formatMatchClock(125)).toBe('02:05');
  });

  it('renders DuelStatusHud with King, Challenger, queue, clock, and scoreboard trigger', () => {
    const onOpenScoreboard = vi.fn();
    const players = [
      makePlayer('p1', 'Leonidas', 90),
      makePlayer('p2', 'Perseus', 60),
      makePlayer('p3', 'Athena', 100),
    ];

    renderWithTheme(
      <DuelStatusHud
        duel={SAMPLE_DUEL}
        isSpectating={true}
        players={players}
        onOpenScoreboard={onOpenScoreboard}
      />
    );

    expect(screen.getByText('Bout #2')).toBeTruthy();
    expect(screen.getByText('02:05')).toBeTruthy();
    expect(screen.getByText('Leonidas')).toBeTruthy();
    expect(screen.getByText('Perseus')).toBeTruthy();
    expect(screen.getByText('Spectating')).toBeTruthy();
    expect(screen.getByText(/Athena/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Scoreboard/i }));
    expect(onOpenScoreboard).toHaveBeenCalledTimes(1);
  });

  it('renders DuelBoutBanner for countdown and bout_end', () => {
    const players = [makePlayer('p1', 'Leonidas'), makePlayer('p2', 'Perseus')];

    const { rerender } = renderWithTheme(
      <DuelBoutBanner
        duel={{ ...SAMPLE_DUEL, duelPhase: 'countdown', phaseTimerSeconds: 3 }}
        players={players}
      />
    );
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('Leonidas vs Perseus')).toBeTruthy();

    rerender(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <DuelBoutBanner
            duel={{ ...SAMPLE_DUEL, duelPhase: 'bout_end', phaseTimerSeconds: 2 }}
            players={players}
          />
        </ThemeProvider>
      </ChakraProvider>
    );
    expect(screen.getByText('RING OUT')).toBeTruthy();
    expect(screen.getByText('Leonidas Holds the Crown!')).toBeTruthy();
  });

  it('renders DuelScoreboardModal with Gold King, Silver Challenger, Hold/Toggle switch, and close control', () => {
    const onClose = vi.fn();
    const onChangeInputMode = vi.fn();
    const players = [
      makePlayer('p1', 'Leonidas', 90),
      makePlayer('p2', 'Perseus', 60),
      makePlayer('p3', 'Athena', 100),
    ];

    const { container } = renderWithTheme(
      <DuelScoreboardModal
        duel={SAMPLE_DUEL}
        inputMode="hold"
        isOpen={true}
        localSessionId="p3"
        players={players}
        onChangeInputMode={onChangeInputMode}
        onClose={onClose}
      />
    );

    expect(screen.getByRole('dialog', { name: 'Duel Scoreboard' })).toBeTruthy();
    expect(screen.getByText(/Match Time: 02:05/)).toBeTruthy();
    expect(screen.getByText('King')).toBeTruthy();
    expect(screen.getAllByText('Challenger').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Queue #1')).toBeTruthy();
    expect(container.querySelector('tr[data-role="king"]')).toBeTruthy();
    expect(container.querySelector('tr[data-role="challenger"]')).toBeTruthy();
    expect(container.querySelector('table.palisade-table--dark')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
    expect(onChangeInputMode).toHaveBeenCalledWith('toggle');

    fireEvent.click(screen.getByRole('button', { name: /Close/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
