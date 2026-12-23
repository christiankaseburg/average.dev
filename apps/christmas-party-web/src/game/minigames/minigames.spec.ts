import { describe, expect, it } from 'vitest';
import { MINIGAME_IDS } from '@average.dev/christmas-party-shared';
import { CLIENT_MINIGAMES, getClientMinigame } from './registry';
import { createFrostyWorld } from './frosty-tiles/frostyWorld';
import { createCandyWorld } from './candy-cane-dash/candyWorld';
import { parseRoster, rosterKey } from '../GameWorld';
import { pickFollowTarget } from '../core/CameraRig';
import { createPose, PoseRegistry } from '../core/poses';
import { shouldShowTouchControls } from '../core/input/TouchControls';

describe('client minigame registry', () => {
  it('has a module for every shared MinigameId with the right camera and world', () => {
    for (const id of MINIGAME_IDS) {
      const module = CLIENT_MINIGAMES[id];
      expect(module.id).toBe(id);
      expect(module.preloadAssets.length).toBeGreaterThan(0);
      expect(module.createWorld().colliders.length).toBeGreaterThan(0);
    }
    expect(CLIENT_MINIGAMES.frosty_tiles.camera).toBe('arena-overview');
    expect(CLIENT_MINIGAMES.candy_cane_dash.camera).toBe('follow');
    expect(CLIENT_MINIGAMES.downhill_sleigh.camera).toBe('chase');
    expect(CLIENT_MINIGAMES.feast_square.camera).toBe('feast');
    expect(CLIENT_MINIGAMES.frosty_tiles.hideInactiveAvatars).toBe(true);
    expect(CLIENT_MINIGAMES.candy_cane_dash.hideInactiveAvatars).toBe(false);
    expect(CLIENT_MINIGAMES.downhill_sleigh.hideInactiveAvatars).toBe(false);
    expect(CLIENT_MINIGAMES.feast_square.hideInactiveAvatars).toBe(true);
  });

  it('returns null for unknown ids and builds fresh colliders each round', () => {
    expect(getClientMinigame('')).toBeNull();
    expect(getClientMinigame('nope')).toBeNull();
    expect(createFrostyWorld().colliders).not.toBe(createFrostyWorld().colliders);
    expect(createCandyWorld().colliders.length).toBeGreaterThan(5);
  });
});

describe('roster key', () => {
  it('round-trips and ignores players without a character', () => {
    const key = rosterKey([
      { sessionId: 'a', characterId: 'santa', name: 'Sam' },
      { sessionId: 'b', characterId: '', name: 'Nobody' },
      { sessionId: 'c', characterId: 'snowman', name: 'A|B' },
    ]);
    expect(parseRoster(key)).toEqual([
      { sessionId: 'a', characterId: 'santa', name: 'Sam' },
      { sessionId: 'c', characterId: 'snowman', name: 'A|B' },
    ]);
    expect(parseRoster('')).toEqual([]);
  });
});

describe('follow target', () => {
  it('follows self while active, the leader once self is out, nothing when empty', () => {
    const registry = new PoseRegistry();
    const self = registry.ensure('me');
    const other = registry.ensure('you');
    const behind = registry.ensure('slow');
    Object.assign(self, { valid: true, active: true, z: -10 });
    Object.assign(other, { valid: true, active: true, z: -50 });
    Object.assign(behind, { valid: true, active: true, z: -5 });
    const get = (id: string) => registry.get(id);
    const leader = () => registry.findLeader();
    expect(pickFollowTarget('me', get, leader)).toBe(self);
    self.active = false;
    expect(pickFollowTarget('me', get, leader)).toBe(other);
    expect(pickFollowTarget('ghost', () => undefined, () => null)).toBeNull();
    expect(createPose().valid).toBe(false);
  });
});

describe('touch controls visibility', () => {
  it('on / off override; auto follows the coarse pointer', () => {
    expect(shouldShowTouchControls('on', false)).toBe(true);
    expect(shouldShowTouchControls('off', true)).toBe(false);
    expect(shouldShowTouchControls('auto', true)).toBe(true);
    expect(shouldShowTouchControls('auto', false)).toBe(false);
  });
});
