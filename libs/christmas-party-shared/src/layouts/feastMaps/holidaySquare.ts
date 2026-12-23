import type { FeastMapDefinition, FeastSpawn } from './types';

function spawnAt(x: number, z: number): FeastSpawn {
  return { x, y: 0, z, faceY: Math.atan2(-x, -z) };
}

export const HOLIDAY_SQUARE: FeastMapDefinition = {
  id: 'holiday_square',
  name: 'Holiday Square',
  theme: 'holiday_square',
  halfExtent: 20,
  fenceSegmentLength: 2,
  matchDurationSeconds: 90,
  spawns: [spawnAt(-10, -10), spawnAt(10, -10), spawnAt(-10, 10), spawnAt(10, 10)],
  obstacles: [
    {
      id: 'center_giant_tree',
      assetKey: 'christmas_tree',
      x: 0,
      z: 0,
      radius: 2.3,
      height: 10,
      scale: 2.6,
      rotY: 0.3,
    },
  ],
  spawnRules: [
    // Tier 4 giant landmarks scattered around the outer square
    { kind: 'gingerbread_house', count: 4, minCenterDist: 10.5 },
    { kind: 'christmas_tree', count: 4, minCenterDist: 10.5 },
    // Tier 3 festive plaza props
    { kind: 'bumper_snowman', count: 4, minCenterDist: 6.5 },
    { kind: 'lamp_post', count: 4, minCenterDist: 6.5 },
    { kind: 'snow_pile', count: 4, minCenterDist: 6.5 },
    // Tier 2 treats
    { kind: 'cocoa_mug', count: 7, minCenterDist: 4.5 },
    { kind: 'candy_cane', count: 6, minCenterDist: 4.5 },
    { kind: 'present_stack', count: 7, minCenterDist: 4.5 },
    // Tier 1 starter snacks tucked organically around the giant tree and square
    { kind: 'peppermint', count: 15, minCenterDist: 3.4 },
    { kind: 'ginger_cookie', count: 15, minCenterDist: 3.4 },
    { kind: 'marshmallow', count: 14, minCenterDist: 3.4 },
  ],
};
