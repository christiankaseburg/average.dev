import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ITEM_ASSETS,
  MAP_ASSETS,
  NPC_ASSETS,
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
  it('includes measured positive bounds on every exported model', () => {
    const manifest = loadManifest();
    const entries = Object.values(manifest.assets);
    expect(entries.length).toBeGreaterThanOrEqual(18);

    for (const entry of entries) {
      expect(entry.bounds).toBeDefined();
      expect(entry.bounds!.width).toBeGreaterThan(0);
      expect(entry.bounds!.height).toBeGreaterThan(0);
      expect(entry.bounds!.depth).toBeGreaterThan(0);
    }
  });

  it('keeps character_base locked to canonical scale with all 8 expected animation clips', () => {
    const manifest = loadManifest();
    const heroEntry = manifest.assets.character_base;
    const heroBounds = heroEntry.bounds!;
    const fenceBounds = manifest.assets.wood_wall_straight.bounds!;

    expect(heroEntry.animations).toEqual(
      expect.arrayContaining([
        'Idle',
        'Walk',
        'Run',
        'Attack_Punch_1',
        'Attack_Punch_2',
        'Attack_Sword_1',
        'Attack_Sword_2',
        'Attack_Bow_Shot',
      ])
    );
    expect(
      Math.abs(heroBounds.height - PALISADE_SCALE_ANCHORS.heroHeightMeters)
    ).toBeLessThanOrEqual(0.05);
    expect(
      Math.abs(fenceBounds.height - PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters)
    ).toBeLessThanOrEqual(0.05);
    expect(Math.abs(fenceBounds.width - 1.0)).toBeLessThanOrEqual(0.05);
  });

  it('includes all 13 cosmetic and equipment test assets in the manifest', () => {
    const manifest = loadManifest();
    for (const item of ITEM_ASSETS) {
      expect(manifest.assets[item.key]).toBeDefined();
      expect(manifest.assets[item.key].category).toBe('item');
    }
  });

  it('includes all 10 greek_wilderness map assets in the manifest with positive bounds', () => {
    const manifest = loadManifest();
    expect(MAP_ASSETS.length).toBe(10);
    for (const mapAsset of MAP_ASSETS) {
      const entry = manifest.assets[mapAsset.key];
      expect(entry).toBeDefined();
      expect(entry.category).toBe('map');
      expect(entry.bounds).toBeDefined();
      expect(entry.bounds!.height).toBeGreaterThan(0);
    }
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
    // Back wall (-Z) stays within the 3x3 grid edge (-1.50m)
    expect(towerBounds.min[2]).toBeGreaterThanOrEqual(-towerDef.gridFootprint.depthCells / 2);
    // Watchtower reads decisively taller than the palisade fence
    expect(towerBounds.height).toBeGreaterThan(fenceBounds.height * 2.5);
  });

  it('includes wood_gate, medieval_keep, and all 4 animated NPC assets in the manifest', () => {
    const manifest = loadManifest();
    expect(manifest.assets.wood_gate).toBeDefined();
    expect(manifest.assets.wood_gate.bounds!.width).toBeGreaterThanOrEqual(1.9);
    expect(manifest.assets.medieval_keep).toBeDefined();
    expect(manifest.assets.medieval_keep.bounds!.height).toBeGreaterThan(4.0);

    expect(NPC_ASSETS.length).toBe(4);
    for (const npcAsset of NPC_ASSETS) {
      const entry = manifest.assets[npcAsset.key];
      expect(entry).toBeDefined();
      expect(entry.category).toBe('npc');
      expect(entry.bounds!.height).toBeGreaterThan(1.0);
      expect(entry.animations).toEqual(
        expect.arrayContaining(npcAsset.expectedAnimations)
      );
    }
  });
});
