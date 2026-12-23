import { screen } from '@testing-library/react';
import { buildDownhillTrack, buildTrack, SNOWY_PEAK, SNOWY_VILLAGE } from '@average.dev/christmas-party-shared';
import { makePlayer, makeSnapshot, renderWithProviders, createTestStore } from '../../../test/testUtils';
import { DownhillSleighHud } from './DownhillSleighHud';
import { ItemSlot } from './ItemSlot';
import { createMinimapProjection } from './minimapProjection';
import { SleighRaceHud, ordinal } from './SleighRaceHud';
import { GameHud } from './GameHud';

const track = buildTrack(SNOWY_VILLAGE);
const downhillTrack = buildDownhillTrack(SNOWY_PEAK);

describe('ordinal', () => {
  it('formats places', () => {
    expect([1, 2, 3, 4, 11, 12, 21, 0].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '21st', '–']);
  });
});

describe('createMinimapProjection', () => {
  it('fits every track point inside the map and keeps north-up orientation', () => {
    const size = 150;
    const map = createMinimapProjection(track, size, 16);
    for (let i = 0; i < track.count; i += 7) {
      const [x, y] = map.project(track.x[i], track.z[i]);
      expect(x).toBeGreaterThanOrEqual(15.9);
      expect(x).toBeLessThanOrEqual(size - 15.9);
      expect(y).toBeGreaterThanOrEqual(15.9);
      expect(y).toBeLessThanOrEqual(size - 15.9);
    }
    // -Z is up on screen, +X is right.
    const [x0, y0] = map.project(0, 0);
    const [x1, y1] = map.project(10, -10);
    expect(x1).toBeGreaterThan(x0);
    expect(y1).toBeLessThan(y0);
    expect(map.path.startsWith('M')).toBe(true);
    expect(map.path.endsWith('Z')).toBe(true);
  });
});

describe('ItemSlot', () => {
  it('shows an empty slot, the roulette, then the item with charges', () => {
    const first = renderWithProviders(<ItemSlot item="" charges={0} />);
    expect(screen.getByLabelText('No present')).toBeInTheDocument();
    first.unmount();
    const second = renderWithProviders(<ItemSlot item="rolling" charges={0} />);
    expect(screen.getByLabelText('Picking a present…')).toBeInTheDocument();
    second.unmount();
    renderWithProviders(<ItemSlot item="triple_turbo" charges={3} />);
    expect(screen.getByText('Triple Turbo')).toBeInTheDocument();
    expect(screen.getByText('×3')).toBeInTheDocument();
  });
});

describe('SleighRaceHud', () => {
  const racer = { lap: 2, place: 1, item: 'snowball', itemCharges: 1, finishTime: 0 };
  const players = [
    makePlayer({ sessionId: 's1', name: 'Ann', characterId: 'santa', joinOrder: 0, racer }),
    makePlayer({ sessionId: 's2', name: 'Bob', characterId: 'snowman', joinOrder: 1, racer: { ...racer, place: 2 } }),
  ];

  it('shows lap, place, item slot and one minimap dot per racer', () => {
    const snapshot = makeSnapshot({ phase: 'playing', currentMinigameId: 'sleigh_race', selfSessionId: 's1', players, roundSeconds: 42 });
    renderWithProviders(<SleighRaceHud snapshot={snapshot} />, { store: createTestStore(snapshot) });
    expect(screen.getByText(/Lap 2\/3/)).toBeInTheDocument();
    expect(screen.getByTestId('place-badge')).toHaveTextContent('1st');
    expect(screen.getByText('Snowball')).toBeInTheDocument();
    expect(screen.getAllByTestId('minimap-dot')).toHaveLength(2);
    expect(screen.getByTestId('sleigh-minimap')).toBeInTheDocument();
  });

  it('is registered for the sleigh_race minigame', () => {
    const snapshot = makeSnapshot({ phase: 'playing', currentMinigameId: 'sleigh_race', selfSessionId: 's1', players });
    renderWithProviders(<GameHud snapshot={snapshot} />, { store: createTestStore(snapshot) });
    expect(screen.getByTestId('sleigh-minimap')).toBeInTheDocument();
  });
});

describe('DownhillSleighHud & open-path minimap', () => {
  it('projects open downhill paths without closing the loop and exposes a finish marker', () => {
    const map = createMinimapProjection(downhillTrack, 160, 16, 8, false);
    expect(map.path.startsWith('M')).toBe(true);
    expect(map.path.endsWith('Z')).toBe(false);
    expect(map.finish).not.toBeNull();
  });

  it('shows progress %, place, item slot, and corner minimap for downhill_sleigh', () => {
    const racer = { lap: 1, place: 1, item: 'candy_turbo', itemCharges: 1, finishTime: 0 };
    const players = [
      makePlayer({ sessionId: 's1', name: 'Scrooge', characterId: 'scrooge', progress: 0.45, joinOrder: 0, racer }),
      makePlayer({ sessionId: 's2', name: 'Santa', characterId: 'santa', progress: 0.3, joinOrder: 1, racer: { ...racer, place: 2 } }),
    ];
    const snapshot = makeSnapshot({ phase: 'playing', currentMinigameId: 'downhill_sleigh', selfSessionId: 's1', players, roundSeconds: 22 });
    renderWithProviders(<DownhillSleighHud snapshot={snapshot} />, { store: createTestStore(snapshot) });
    expect(screen.getByText(/45%/)).toBeInTheDocument();
    expect(screen.getByTestId('place-badge')).toHaveTextContent('1st');
    expect(screen.getByText('Candy Cane Turbo')).toBeInTheDocument();
    expect(screen.getAllByTestId('minimap-dot')).toHaveLength(2);
    expect(screen.getByTestId('sleigh-minimap')).toBeInTheDocument();
  });
});
