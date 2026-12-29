import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  PALISADE_SCALE_ANCHORS,
  STRUCTURE_REGISTRY,
} from '@average.dev/palisade-shared';
import type { AssetManifest } from './AssetTypes';

const MANIFEST_PATH = path.resolve(
  __dirname,
  '../../public/assets/models/manifest.json'
);

function loadManifest(): AssetManifest {
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  return JSON.parse(raw) as AssetManifest;
}

describe('public asset manifest bounds parity', () => {
  it('maintains 1:1 parity between ASSET_CATALOG and manifest.json with positive bounds and animations', () => {
    const manifest = loadManifest();
    const catalogKeys = ASSET_CATALOG.map((asset) => asset.key).sort();
    const manifestKeys = Object.keys(manifest.assets).sort();

    expect(manifestKeys).toEqual(catalogKeys);

    for (const asset of ASSET_CATALOG) {
      const entry = manifest.assets[asset.key];
      expect(entry.category).toBe(asset.category);
      expect(entry.bounds).toBeDefined();
      expect(entry.bounds!.width).toBeGreaterThan(0);
      expect(entry.bounds!.height).toBeGreaterThan(0);
      expect(entry.bounds!.depth).toBeGreaterThan(0);
      if (asset.expectedAnimations.length > 0) {
        expect(entry.animations).toEqual(
          expect.arrayContaining(asset.expectedAnimations)
        );
      }
    }
  });

  it('keeps character_base and wood_wall_straight locked to canonical scale anchors', () => {
    const manifest = loadManifest();
    const heroBounds = manifest.assets.character_base.bounds!;
    const fenceBounds = manifest.assets.wood_wall_straight.bounds!;

    expect(
      Math.abs(heroBounds.height - PALISADE_SCALE_ANCHORS.heroHeightMeters)
    ).toBeLessThanOrEqual(0.05);
    expect(
      Math.abs(fenceBounds.height - PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters)
    ).toBeLessThanOrEqual(0.05);
    expect(Math.abs(fenceBounds.width - 1.0)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(manifest.assets.border_cliff.bounds!.width - 4.0)).toBeLessThanOrEqual(
      0.1
    );
  });

  it('matches wood_tower exported bounds with its 3x3 STRUCTURE_REGISTRY definition', () => {
    const manifest = loadManifest();
    const fenceBounds = manifest.assets.wood_wall_straight.bounds!;
    const towerBounds = manifest.assets.wood_tower.bounds!;
    const towerDef = STRUCTURE_REGISTRY.wood_tower;

    expect(towerDef.gridFootprint).toEqual({ widthCells: 3, depthCells: 3 });
    expect(Math.abs(towerBounds.height - towerDef.dimensions.height)).toBeLessThanOrEqual(
      0.05
    );
    expect(Math.abs(towerBounds.width - towerDef.dimensions.width)).toBeLessThanOrEqual(
      0.05
    );
    expect(towerBounds.width).toBeLessThanOrEqual(towerDef.gridFootprint.widthCells + 0.05);
    expect(towerBounds.min[2]).toBeGreaterThanOrEqual(-towerDef.gridFootprint.depthCells / 2);
    expect(towerBounds.height).toBeGreaterThan(fenceBounds.height * 2.5);
  });
});
