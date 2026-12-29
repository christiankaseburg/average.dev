export const PALISADE_SCALE_ANCHORS = {
  /** Master human reference height (character_base / character_settler). */
  heroHeightMeters: 1.7,
  heroShoulderWidthMeters: 0.79,
  heroRingDiameterMeters: 0.96,

  /** Canonical wooden fence height (kept fixed at ~1.12x hero height). */
  palisadeFenceHeightMeters: 1.9,

  /** Architectural feature targets for uniform hero-scale alignment. */
  doorOpeningMinHeightMeters: 2.15,
  doorOpeningMinWidthMeters: 1.35,
  storyFloorToEaveMeters: 2.45,
  /** Watchtower decks sit ~0.9m above the 1.90m palisade fence for clear sightlines and scale. */
  towerDeckTargetHeightMeters: 2.8,
  clearHeadroomMinMeters: 1.95,
  ladderMinWidthMeters: 0.55,
} as const;

export type ScaleArchetypeId =
  | 'character_human'
  | 'npc_humanoid'
  | 'npc_boss'
  | 'barrier_low'
  | 'wall_palisade'
  | 'wall_fortified'
  | 'gatehouse'
  | 'building_1_story'
  | 'tower_watch'
  | 'prop_waist'
  | 'prop_table'
  | 'tree_standard'
  | 'item_handheld';

export type ScaleDriverKind =
  | 'total_height'
  | 'feature_door'
  | 'feature_deck'
  | 'feature_eaves'
  | 'trunk_clearance'
  | 'max_extent';

export interface ScaleRangeMeters {
  readonly min: number;
  readonly max: number;
}

export interface ScaleArchetypeSpec {
  readonly id: ScaleArchetypeId;
  readonly label: string;
  readonly driver: ScaleDriverKind;
  readonly driverTargetMeters: ScaleRangeMeters;
  readonly totalHeightMeters: ScaleRangeMeters;
  readonly footprintGuidance: string;
  readonly notes: string;
}

export const SCALE_ARCHETYPES: Readonly<Record<ScaleArchetypeId, ScaleArchetypeSpec>> = {
  character_human: {
    id: 'character_human',
    label: 'Human Character',
    driver: 'total_height',
    driverTargetMeters: { min: 1.65, max: 1.75 },
    totalHeightMeters: { min: 1.65, max: 1.75 },
    footprintGuidance: '0.96m selection ring within 1×1 cell',
    notes: 'Master reference ruler for all assets.',
  },
  npc_humanoid: {
    id: 'npc_humanoid',
    label: 'Humanoid NPC',
    driver: 'total_height',
    driverTargetMeters: { min: 1.45, max: 2.05 },
    totalHeightMeters: { min: 1.45, max: 2.05 },
    footprintGuidance: '1×1 cell personal clearance',
    notes: 'Matches player character proportions across goblins, archers, and brutes.',
  },
  npc_boss: {
    id: 'npc_boss',
    label: 'Boss NPC',
    driver: 'total_height',
    driverTargetMeters: { min: 2.5, max: 3.1 },
    totalHeightMeters: { min: 2.5, max: 3.1 },
    footprintGuidance: '2×2 cell clearance',
    notes: 'Approximately 1.5×–1.8× hero height.',
  },
  barrier_low: {
    id: 'barrier_low',
    label: 'Low Barrier',
    driver: 'total_height',
    driverTargetMeters: { min: 0.95, max: 1.15 },
    totalHeightMeters: { min: 0.95, max: 1.15 },
    footprintGuidance: '1×1 modular cell',
    notes: 'Waist-to-chest height; readable as low cover or railing.',
  },
  wall_palisade: {
    id: 'wall_palisade',
    label: 'Palisade Wall',
    driver: 'total_height',
    driverTargetMeters: { min: 1.85, max: 1.95 },
    totalHeightMeters: { min: 1.85, max: 2.1 },
    footprintGuidance: '1×1 modular cell (posts up to 2.05m)',
    notes: 'Canonical wood fence slightly taller than the 1.70m hero.',
  },
  wall_fortified: {
    id: 'wall_fortified',
    label: 'Fortified Curtain Wall',
    driver: 'feature_deck',
    driverTargetMeters: { min: 2.2, max: 2.45 },
    totalHeightMeters: { min: 3.0, max: 3.4 },
    footprintGuidance: '1×1 or 2×1 modular bay',
    notes: 'Walkway deck sits above palisade height with parapet above.',
  },
  gatehouse: {
    id: 'gatehouse',
    label: 'Gatehouse / Archway',
    driver: 'feature_door',
    driverTargetMeters: { min: 2.2, max: 2.55 },
    totalHeightMeters: { min: 2.2, max: 4.8 },
    footprintGuidance: '2×1 to 3×2 cells',
    notes: 'Clear passage arch ≥ 2.20m H × ≥ 1.60m W.',
  },
  building_1_story: {
    id: 'building_1_story',
    label: 'Single-Story Building',
    driver: 'feature_door',
    driverTargetMeters: { min: 2.15, max: 2.25 },
    totalHeightMeters: { min: 3.6, max: 4.6 },
    footprintGuidance: '3×3 to 4×4 cells',
    notes: 'Door height drives uniform scale; eaves sit ~2.40–2.65m.',
  },
  tower_watch: {
    id: 'tower_watch',
    label: 'Watchtower',
    driver: 'feature_deck',
    driverTargetMeters: { min: 2.4, max: 2.85 },
    totalHeightMeters: { min: 4.8, max: 5.8 },
    footprintGuidance: '3×3 cells (shaft centered via OriginAnchor)',
    notes: 'Platform deck sits cleanly above the 1.90m palisade fence.',
  },
  prop_waist: {
    id: 'prop_waist',
    label: 'Waist-Height Prop',
    driver: 'total_height',
    driverTargetMeters: { min: 0.04, max: 1.6 },
    totalHeightMeters: { min: 0.04, max: 1.6 },
    footprintGuidance: 'Fits within 1×1 to 2×2 cells',
    notes: 'Ground slabs, tufts, rubble, shrubs, stumps, barrels, and boulders.',
  },
  prop_table: {
    id: 'prop_table',
    label: 'Workstation / Table Prop',
    driver: 'total_height',
    driverTargetMeters: { min: 0.8, max: 0.95 },
    totalHeightMeters: { min: 0.8, max: 0.95 },
    footprintGuidance: '1×1 or 2×1 cells',
    notes: 'Tables, workbenches, and anvils.',
  },
  tree_standard: {
    id: 'tree_standard',
    label: 'Standard Tree',
    driver: 'trunk_clearance',
    driverTargetMeters: { min: 2.2, max: 2.8 },
    totalHeightMeters: { min: 4.5, max: 7.5 },
    footprintGuidance: 'Trunk inside 1×1 cell; canopy overhangs',
    notes: 'Lower branches clear the 1.70m hero comfortably.',
  },
  item_handheld: {
    id: 'item_handheld',
    label: 'Handheld Item',
    driver: 'max_extent',
    driverTargetMeters: { min: 0.04, max: 1.25 },
    totalHeightMeters: { min: 0.04, max: 1.25 },
    footprintGuidance: 'Socketed to HandSocket.R / HandSocket.L / HairSocket',
    notes: 'Cosmetics from ~0.06m, potions ~0.28m, swords ~0.95m, bows ~1.15m.',
  },
};

export function getScaleArchetype(id: ScaleArchetypeId): ScaleArchetypeSpec {
  return SCALE_ARCHETYPES[id];
}

export function computeHeroHeightRatio(heightMeters: number): number {
  if (!Number.isFinite(heightMeters) || heightMeters <= 0) {
    return 0;
  }
  return heightMeters / PALISADE_SCALE_ANCHORS.heroHeightMeters;
}
