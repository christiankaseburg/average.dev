import { makePlayer } from '../../../test/testUtils';
import { buildPlacementRows, computeStandings, podiumOrder } from './standings';

const players = [
  makePlayer({ sessionId: 'a', name: 'Ann', joinOrder: 0 }),
  makePlayer({ sessionId: 'b', name: 'Bob', joinOrder: 1 }),
  makePlayer({ sessionId: 'c', name: 'Cy', joinOrder: 2 }),
];

describe('computeStandings', () => {
  it('sorts by score and shares ranks on ties', () => {
    const standings = computeStandings(players, { a: 3, b: 7, c: 7 });
    expect(standings.map((s) => [s.name, s.rank])).toEqual([
      ['Bob', 1],
      ['Cy', 1],
      ['Ann', 3],
    ]);
  });

  it('treats missing scores as zero', () => {
    expect(computeStandings(players, {}).every((s) => s.score === 0 && s.rank === 1)).toBe(true);
  });
});

describe('buildPlacementRows', () => {
  it('joins placements with names and totals, best first', () => {
    const rows = buildPlacementRows(
      [
        { sessionId: 'b', placement: 2, points: 3 },
        { sessionId: 'a', placement: 1, points: 4 },
        { sessionId: 'gone', placement: 3, points: 2 },
      ],
      players,
      { a: 4, b: 3 },
    );
    expect(rows.map((r) => [r.name, r.placement, r.points, r.total])).toEqual([
      ['Ann', 1, 4, 4],
      ['Bob', 2, 3, 3],
      ['Player', 3, 2, 0],
    ]);
  });
});

describe('podiumOrder', () => {
  it('puts the winner in the middle', () => {
    expect(podiumOrder(['1st', '2nd', '3rd', '4th'])).toEqual(['2nd', '1st', '3rd', '4th']);
    expect(podiumOrder(['1st', '2nd'])).toEqual(['2nd', '1st']);
    expect(podiumOrder(['1st'])).toEqual(['1st']);
  });
});
