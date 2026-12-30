import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAYER_INPUT_STATE,
  EMPTY_PLAYER_INPUT,
  buildMapColliders,
  getMapDefinition,
  getRequiredMapAssetKeys,
  stepPlayerMovement,
  validateMapDefinition,
} from '../index';

describe('duel arena maps & ring-out void physics', () => {
  it('registers valid modular floating island duel arena maps with colliders and declarative atmosphere', () => {
    const skyRuins = getMapDefinition('duel_arena_sky_ruins');
    const sanctum = getMapDefinition('duel_arena_shattered_sanctum');
    expect(skyRuins).toBeDefined();
    expect(sanctum).toBeDefined();

    if (!skyRuins || !sanctum) {
      return;
    }

    expect(validateMapDefinition(skyRuins).valid).toBe(true);
    expect(validateMapDefinition(sanctum).valid).toBe(true);
    expect(getRequiredMapAssetKeys(skyRuins)).toEqual(
      expect.arrayContaining([
        'duel_island_base',
        'duel_floating_shard',
        'duel_pillar_banner',
        'duel_pillar_broken',
        'duel_crystal_pedestal',
        'duel_curb_arc',
        'duel_stair_threshold',
        'duel_cliff_banner',
        'duel_moss_edge_cluster',
      ])
    );
    expect(skyRuins.voidFall?.deckRadiusMeters).toBe(10.6);
    expect(sanctum.voidFall?.deckRadiusMeters).toBe(10.6);
    expect(skyRuins.resources).toHaveLength(0);
    expect(sanctum.resources).toHaveLength(0);
    expect(skyRuins.environment.postProcessing?.bloomStrength).toBeGreaterThan(0);
    expect(skyRuins.environment.atmosphere?.ambientMotes?.count).toBeGreaterThan(0);
    expect(skyRuins.ground.deckTexture?.style).toBe('ancient_stone_tiles');
    expect(skyRuins.ground.floatingRocks?.count).toBeGreaterThan(0);

    // Modular pillars and curbs generate real shared movement/projectile colliders while leaving spawns clear
    for (const map of [skyRuins, sanctum]) {
      const col = buildMapColliders(map);
      expect(col.movementCircles.length).toBeGreaterThan(0);
      expect(col.movementBoxes.length).toBeGreaterThan(0);
      expect(col.projectileBoxes.length).toBeGreaterThan(0);
      for (const spawnX of [-4.8, 0, 4.8]) {
        for (const circle of col.movementCircles) {
          expect(Math.hypot(circle.x - spawnX, circle.z)).toBeGreaterThan(circle.radius + 0.6);
        }
      }
      // Every angled duel_curb_arc retains exact oriented bounding box metadata matching its prop
      const curbProps = map.props.filter((p) => p.objectId === 'duel_curb_arc');
      expect(col.movementBoxes.length).toBe(curbProps.length);
      for (const prop of curbProps) {
        const matched = col.movementBoxes.find(
          (b) =>
            b.centerX !== undefined &&
            b.centerZ !== undefined &&
            Math.hypot(b.centerX - prop.x, b.centerZ - prop.z) < 0.01
        );
        expect(matched).toBeDefined();
        expect(matched!.rotationY).toBeCloseTo(prop.rotationY, 4);
        expect(matched!.halfWidth).toBeCloseTo(1.55 * prop.scale, 4);
        expect(matched!.halfDepth).toBeCloseTo(0.32 * prop.scale, 4);
      }
    }
  });

  it('drops players into the cloud void once knocked past deckRadiusMeters', () => {
    const player = {
      x: 10.4,
      y: 0.5,
      z: 0,
      rotationY: 0,
      vx: 0,
      vz: 0,
      verticalVelocity: 0,
      action: 'idle' as const,
    };
    const voidFall = { deckRadiusMeters: 10.6, killY: -10.5, outerAirRadiusMeters: 22 };
    const input = { ...EMPTY_PLAYER_INPUT };

    // Knock player eastward off the floating stone terrace even without WASD input.
    stepPlayerMovement(player, input, 0.1, {
      voidFall,
      knockbackVelocity: { vx: 8.0, vz: 0 },
    });
    expect(player.x).toBeGreaterThan(10.6);

    // Next simulation ticks drop the player below baseY with no floor clamp.
    for (let i = 0; i < 20; i += 1) {
      stepPlayerMovement(player, input, 0.05, { voidFall });
    }
    expect(player.y).toBeLessThan(-2.0);
  });

  it('keeps standard flat maps floored at baseY', () => {
    const player = {
      x: 10,
      y: 0.5,
      z: 0,
      rotationY: 0,
      vx: 0,
      vz: 0,
      verticalVelocity: 0,
      action: 'idle' as const,
    };
    void DEFAULT_PLAYER_INPUT_STATE;
    stepPlayerMovement(player, EMPTY_PLAYER_INPUT, 0.1, { mapSize: 80 });
    expect(player.y).toBe(0.5);
  });
});
