import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { FROSTY_TILES, frostyTileCenter, frostyTileId } from '@average.dev/christmas-party-shared';
import { useInstancedGroup, useModelParts, type InstancedGroup } from '../../../assets/InstancedGroup';
import { useGameRuntime } from '../../core/runtime';
import { createTileVisual, tileBaseColor, tileVisual } from './tileVisuals';

/** Max seconds the state timer is extrapolated past the newest server sample. */
const MAX_EXTRAPOLATION = 0.1;
const WARNING_COLOR = '#ffb347';

interface TileInfo {
  key: string;
  x: number;
  z: number;
  seed: number;
  base: Color;
  state: string;
}

/**
 * The 6×6 hover floor: ONE InstancedMesh per tile part. Position comes from the shared layout,
 * the look (shake / fall) from the entity `state` + `stateTimer`. Idle tiles cost nothing per
 * frame.
 */
export function TileField() {
  const runtime = useGameRuntime();
  const parts = useModelParts('frosty_tile', true);
  const count = FROSTY_TILES.gridSize * FROSTY_TILES.gridSize;
  const group = useInstancedGroup(parts, count, {
    castShadow: runtime.quality.shadows,
    receiveShadow: runtime.quality.shadows,
  });

  const scratch = useMemo(
    () => ({
      tiles: buildTiles(),
      visual: createTileVisual(),
      matrix: new Matrix4(),
      pos: new Vector3(),
      quat: new Quaternion(),
      euler: new Euler(),
      scale: new Vector3(),
      color: new Color(),
      warning: new Color(WARNING_COLOR),
      white: new Color(1, 1, 1),
      initialized: false,
      group: null as InstancedGroup | null,
    }),
    [],
  );

  useFrame(({ clock }) => {
    const { tiles, visual, matrix, pos, quat, euler, scale, color, warning, white } = scratch;
    const useChecker = !parts[0]?.fromModel;
    const now = performance.now() / 1000;
    if (scratch.group !== group) {
      // New instanced meshes (e.g. the GLB finished loading): redraw every tile once.
      scratch.group = group;
      scratch.initialized = false;
      for (const tile of tiles) tile.state = '';
    }
    let dirty = !scratch.initialized;
    for (let i = 0; i < tiles.length; i += 1) {
      const tile = tiles[i];
      const sample = runtime.store.transforms.latest(tile.key);
      const state = sample?.state || 'idle';
      const settled = state === 'idle' || state === 'gone';
      if (settled && tile.state === state && scratch.initialized) continue;
      tile.state = state;
      const timer = sample ? sample.stateTimer + Math.min(MAX_EXTRAPOLATION, Math.max(0, now - sample.t)) : 0;
      tileVisual(visual, state, timer, clock.elapsedTime, tile.seed);
      pos.set(tile.x + visual.dx, visual.dy, tile.z + visual.dz);
      quat.setFromEuler(euler.set(visual.rotX, 0, visual.rotZ));
      scale.setScalar(Math.max(0.0001, visual.scale));
      group.setMatrix(i, matrix.compose(pos, quat, scale));
      // GLB tiles keep their own look (white = no tint); placeholders use the checker colors.
      color.copy(useChecker ? tile.base : white).lerp(warning, visual.tint);
      group.setColor(i, color);
      dirty = true;
    }
    if (dirty) group.commit();
    scratch.initialized = true;
  });

  return <primitive object={group.root} />;
}

function buildTiles(): TileInfo[] {
  const tiles: TileInfo[] = [];
  for (let row = 0; row < FROSTY_TILES.gridSize; row += 1) {
    for (let col = 0; col < FROSTY_TILES.gridSize; col += 1) {
      const { x, z } = frostyTileCenter(row, col);
      tiles.push({
        key: `e:${frostyTileId(row, col)}`,
        x,
        z,
        seed: row * 7.31 + col * 3.17,
        base: new Color(tileBaseColor(row, col)),
        state: '',
      });
    }
  }
  return tiles;
}
