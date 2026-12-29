import { describe, expect, it } from 'vitest';
import type { PlayerBoxSnapshot } from '@average.dev/palisade-shared';
import { buildRosterSignature } from './useGameRoom';

const basePlayers: PlayerBoxSnapshot[] = [
  {
    sessionId: 'p1',
    name: 'Alice',
    color: '#2F855A',
    x: 0,
    y: 0.5,
    z: 0,
    rotationY: 0,
    vx: 0,
    vz: 0,
    action: 'idle',
    weaponStyle: 'unarmed',
    hp: 100,
    maxHp: 100,
    alive: true,
    buildType: 'regular',
    ready: false,
    hasChosenBuild: false,
    selectedProjectileId: 'wood_arrow',
    pingMs: 25,
    connectionQuality: 'good',
    lastInputSeq: 0,
    joinOrder: 0,
    connected: true,
  },
];

describe('buildRosterSignature', () => {
  it('changes signature when mapId or gameMode changes so lobby updates trigger re-sync', () => {
    const initial = buildRosterSignature(
      'Palisade Outpost',
      'lobby',
      'p1',
      'greek_wilderness',
      'survivor',
      basePlayers
    );
    const mapChanged = buildRosterSignature(
      'Palisade Outpost',
      'lobby',
      'p1',
      'uv_playground',
      'survivor',
      basePlayers
    );
    const modeChanged = buildRosterSignature(
      'Palisade Outpost',
      'lobby',
      'p1',
      'greek_wilderness',
      'sandbox',
      basePlayers
    );

    expect(mapChanged).not.toBe(initial);
    expect(modeChanged).not.toBe(initial);
  });
});
