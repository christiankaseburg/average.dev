import { useMemo } from 'react';
import {
  SURVIVAL_MAP_LAYOUT,
  WILDERNESS_OUTER_PROPS,
  type MapPropId,
  type MapTileId,
  type WildernessPropId,
} from '@average.dev/barrowfolk-shared';
import { InstancedMapAssetBatch } from './InstancedMapAssetBatch';
import type { MapInstanceTransform } from './mapAssets';

export function SurvivalMapLayer() {
  const { tileGroups, propGroups, outerGroups } = useMemo(() => {
    const tiles: Record<MapTileId, MapInstanceTransform[]> = {
      tile_limestone_plaza: [],
      tile_cobble_path: [],
      tile_resource_ground: [],
      tile_meadow_grass: [],
    };
    for (const tile of SURVIVAL_MAP_LAYOUT.tiles) {
      tiles[tile.tileId].push({
        x: tile.x,
        y: 0,
        z: tile.z,
        rotationY: tile.rotationY,
        scale: 1,
      });
    }

    const props: Record<MapPropId, MapInstanceTransform[]> = {
      border_cliff: [],
      border_cliff_corner: [],
      ruin_pillar: [],
      olive_shrub: [],
    };
    for (const prop of SURVIVAL_MAP_LAYOUT.props) {
      props[prop.propId].push({
        x: prop.x,
        y: 0,
        z: prop.z,
        rotationY: prop.rotationY,
        scale: prop.scale,
      });
    }

    const outer: Record<WildernessPropId, MapInstanceTransform[]> = {
      olive_tree: [],
      olive_shrub: [],
    };
    for (const prop of WILDERNESS_OUTER_PROPS) {
      outer[prop.propId].push({
        x: prop.x,
        y: -0.02,
        z: prop.z,
        rotationY: prop.rotationY,
        scale: prop.scale,
      });
    }

    return { tileGroups: tiles, propGroups: props, outerGroups: outer };
  }, []);

  return (
    <group>
      <InstancedMapAssetBatch
        assetId="tile_limestone_plaza"
        transforms={tileGroups.tile_limestone_plaza}
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="tile_cobble_path"
        transforms={tileGroups.tile_cobble_path}
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="tile_resource_ground"
        transforms={tileGroups.tile_resource_ground}
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="tile_meadow_grass"
        transforms={tileGroups.tile_meadow_grass}
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="border_cliff"
        transforms={propGroups.border_cliff}
        castShadow
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="border_cliff_corner"
        transforms={propGroups.border_cliff_corner}
        castShadow
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="ruin_pillar"
        transforms={propGroups.ruin_pillar}
        castShadow
        receiveShadow
      />
      <InstancedMapAssetBatch
        assetId="olive_shrub"
        transforms={propGroups.olive_shrub}
        receiveShadow
        disableRaycast
      />
      {/* Outer 30m wilderness buffer foliage framing the barrier cliffs */}
      <InstancedMapAssetBatch
        assetId="olive_tree"
        transforms={outerGroups.olive_tree}
        receiveShadow
        disableRaycast
      />
      <InstancedMapAssetBatch
        assetId="olive_shrub"
        transforms={outerGroups.olive_shrub}
        receiveShadow
        disableRaycast
      />
    </group>
  );
}
