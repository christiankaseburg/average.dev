import type { StructureDefinition } from './types';

export const TD_SELL_REFUND_PREP_RATIO = 0.7;
export const TD_SELL_REFUND_ACTIVE_RATIO = 0.5;

/**
 * Default multiplayer structures grounded on the canonical 1m × 1m world grid.
 * Tier 1 (Byzantine Fortress) → Tier 2 (Aegean Maritime Citadel) → Tier 3 (Enchanted Wilderness).
 */
export const CORE_STRUCTURES: readonly StructureDefinition[] = [
  {
    id: 'wall',
    name: 'Wall',
    category: 'defense',
    description: '1m defensive wall segment. Click or drag to build straight or L-shaped runs.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 1.0, height: 1.5, depth: 0.4 },
    placementMode: 'line',
    primitive: {
      kind: 'wall_box',
      primaryColor: '#8d5b34',
      accentColor: '#6e4526',
    },
    wallConnection: {
      enabled: true,
      actsAsWall: true,
      sides: 'all',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    maxHp: 180,
    pathCostWeight: 22,
  },
  // ── Tier 1: Byzantine Fortress ────────────────────────────────────────────
  {
    id: 'wood_wall',
    name: 'Defense Wall',
    category: 'defense',
    tier: 1,
    goldCost: 50,
    upgradeToId: 'maritime_wall',
    upgradeGoldCost: 30,
    thumbnailUrl: '/assets/ui/structures/wood_wall.webp',
    description:
      '1m wooden palisade wall segment. Click or drag L-runs, or Shift+drag a rectangular box.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 1.0, height: 1.9, depth: 0.34 },
    placementMode: 'line',
    primitive: {
      kind: 'wall_box',
      primaryColor: '#6f4a2a',
      accentColor: '#4f331c',
    },
    wallConnection: {
      enabled: true,
      actsAsWall: true,
      sides: 'all',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    assetKey: 'wood_wall_straight',
    wallAssetKeys: {
      straight: 'wood_wall_straight',
      arm: 'wood_wall_arm',
      post: 'wood_wall_post',
    },
    maxHp: 180,
    pathCostWeight: 22,
  },
  {
    id: 'wood_tower',
    name: 'Watchtower',
    category: 'tower',
    tier: 1,
    goldCost: 80,
    upgradeToId: 'coastal_watchtower',
    upgradeGoldCost: 50,
    thumbnailUrl: '/assets/ui/structures/wood_tower.webp',
    description:
      'Historical medieval Greek watchtower. Garrisoned with an archer firing over walls.',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 2.93, height: 5.5, depth: 3.61 },
    placementMode: 'single',
    primitive: {
      kind: 'tower_block',
      primaryColor: '#6b472a',
      accentColor: '#4a311d',
    },
    wallConnection: {
      enabled: true,
      sides: 'non_front',
      mode: 'auto',
      edgeInsetMeters: 0.22,
    },
    assetKey: 'wood_tower',
    maxHp: 320,
    pathCostWeight: 35,
    autoGarrison: {
      archetypeId: 'npc_tower_archer',
      deckHeightMeters: 2.8,
    },
  },
  {
    id: 'wood_gate',
    name: 'Fortified Gate',
    category: 'gate',
    tier: 1,
    goldCost: 120,
    upgradeToId: 'citadel_gate',
    upgradeGoldCost: 60,
    thumbnailUrl: '/assets/ui/structures/wood_gate.webp',
    description:
      '2×1 wooden palisade gate matching Defense Wall. Press [E] nearby to open or close.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 2.5, depth: 0.48 },
    placementMode: 'single',
    primitive: {
      kind: 'gate_frame',
      primaryColor: '#6f4a2a',
      accentColor: '#4f331c',
    },
    wallConnection: {
      enabled: true,
      sides: 'x_ends',
      mode: 'auto',
      edgeInsetMeters: 0.22,
    },
    assetKey: 'wood_gate',
    maxHp: 220,
    pathCostWeight: 8,
    interaction: {
      interactionId: 'wooden_gate_toggle',
      defaultState: 'closed',
      blocksMovementWhenOpen: false,
      blocksProjectilesWhenOpen: false,
      openPostWidthMeters: 0.24,
    },
  },
  // ── Tier 2: Aegean Maritime Citadel ───────────────────────────────────────
  {
    id: 'maritime_wall',
    name: 'Maritime Wall',
    category: 'defense',
    tier: 2,
    goldCost: 80,
    upgradeToId: 'enchanted_wall',
    upgradeGoldCost: 60,
    thumbnailUrl: '/assets/ui/structures/maritime_wall.webp',
    description:
      'Sun-bleached Aegean stone fortification with azure banner. Substantially tougher than timber.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 1.0, height: 2.05, depth: 0.42 },
    placementMode: 'line',
    primitive: {
      kind: 'wall_box',
      primaryColor: '#e2dcd0',
      accentColor: '#2563eb',
    },
    wallConnection: {
      enabled: true,
      actsAsWall: true,
      sides: 'all',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    assetKey: 'maritime_wall_straight',
    wallAssetKeys: {
      straight: 'maritime_wall_straight',
      arm: 'maritime_wall_arm',
      post: 'maritime_wall_post',
    },
    maxHp: 420,
    pathCostWeight: 32,
  },
  {
    id: 'coastal_watchtower',
    name: 'Coastal Watchtower',
    category: 'tower',
    tier: 2,
    goldCost: 130,
    upgradeToId: 'arcane_watchtower',
    upgradeGoldCost: 90,
    thumbnailUrl: '/assets/ui/structures/coastal_watchtower.webp',
    description:
      'Whitewashed coastal stone tower armed with a piercing bronze ballista that punches through shields.',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 2.95, height: 5.8, depth: 2.95 },
    placementMode: 'single',
    primitive: {
      kind: 'tower_block',
      primaryColor: '#dfd8ca',
      accentColor: '#2563eb',
    },
    wallConnection: {
      enabled: true,
      sides: 'non_front',
      mode: 'auto',
      edgeInsetMeters: 0.2,
    },
    assetKey: 'coastal_watchtower',
    maxHp: 600,
    pathCostWeight: 42,
    turret: {
      rangeMeters: 22,
      damage: 48,
      cooldownSeconds: 1.45,
      releaseOffsetSeconds: 0.2,
      muzzleHeightMeters: 3.81,
      projectileId: 'ballista_bolt',
      fireVfxId: 'ballista_shot',
      armorPierceRatio: 0.5,
    },
  },
  {
    id: 'citadel_gate',
    name: 'Citadel Gate',
    category: 'gate',
    tier: 2,
    goldCost: 180,
    upgradeToId: 'arcane_gate',
    upgradeGoldCost: 100,
    thumbnailUrl: '/assets/ui/structures/citadel_gate.webp',
    description:
      'Fortified maritime stone archway with bronze-barred double doors. Press [E] to open or close.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 2.7, depth: 0.55 },
    placementMode: 'single',
    primitive: {
      kind: 'gate_frame',
      primaryColor: '#e2dcd0',
      accentColor: '#2563eb',
    },
    wallConnection: {
      enabled: true,
      sides: 'x_ends',
      mode: 'auto',
      edgeInsetMeters: 0.22,
    },
    assetKey: 'citadel_gate',
    maxHp: 520,
    pathCostWeight: 12,
    interaction: {
      interactionId: 'wooden_gate_toggle',
      defaultState: 'closed',
      blocksMovementWhenOpen: false,
      blocksProjectilesWhenOpen: false,
      openPostWidthMeters: 0.26,
    },
  },
  // ── Tier 3: Enchanted Wilderness ──────────────────────────────────────────
  {
    id: 'enchanted_wall',
    name: 'Enchanted Wall',
    category: 'defense',
    tier: 3,
    goldCost: 140,
    thumbnailUrl: '/assets/ui/structures/enchanted_wall.webp',
    description:
      'Ancient mossy stone etched with pulsing arcane runes. Maximum fortification durability.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 1.0, height: 2.15, depth: 0.44 },
    placementMode: 'line',
    primitive: {
      kind: 'wall_box',
      primaryColor: '#c9c4b4',
      accentColor: '#38bdf8',
    },
    wallConnection: {
      enabled: true,
      actsAsWall: true,
      sides: 'all',
      mode: 'auto',
      edgeInsetMeters: 0,
    },
    assetKey: 'enchanted_wall_straight',
    wallAssetKeys: {
      straight: 'enchanted_wall_straight',
      arm: 'enchanted_wall_arm',
      post: 'enchanted_wall_post',
    },
    maxHp: 900,
    pathCostWeight: 48,
    shaderEffects: {
      runePulse: {
        materialNameContains: 'Rune_Glow',
        baseIntensity: 1.1,
        pulseAmplitude: 0.55,
        speed: 2.4,
      },
    },
  },
  {
    id: 'arcane_watchtower',
    name: 'Arcane Watchtower',
    category: 'tower',
    tier: 3,
    goldCost: 220,
    thumbnailUrl: '/assets/ui/structures/arcane_watchtower.webp',
    description:
      'Ancient stone spire crowned with a levitating crystal that spins and unleashes AoE arcane blasts.',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 2.9, height: 6.1, depth: 2.9 },
    placementMode: 'single',
    primitive: {
      kind: 'tower_block',
      primaryColor: '#c9c4b4',
      accentColor: '#8b5cf6',
    },
    wallConnection: {
      enabled: true,
      sides: 'non_front',
      mode: 'auto',
      edgeInsetMeters: 0.2,
    },
    assetKey: 'arcane_watchtower',
    maxHp: 950,
    pathCostWeight: 55,
    turret: {
      rangeMeters: 26,
      damage: 62,
      cooldownSeconds: 1.65,
      releaseOffsetSeconds: 0.26,
      muzzleHeightMeters: 5.75,
      projectileId: 'arcane_crystal_bolt',
      fireVfxId: 'arcane_tower_shot',
    },
    shaderEffects: {
      crystalSpinGlow: {
        materialNameContains: 'Arcane_Crystal',
        spinSpeed: 1.85,
        bobAmplitude: 0.08,
        bobSpeed: 2.5,
        hoverOffset: 0.06,
        tiltAmplitude: 0.06,
        coreColorHex: '#f5f3ff',
        facetTintHex: '#8b5cf6',
        rimColorHex: '#38bdf8',
        glowIntensity: 1.85,
        haloRadius: 1.15,
        haloColorHex: '#a855f7',
      },
    },
  },
  {
    id: 'arcane_gate',
    name: 'Arcane Gate',
    category: 'gate',
    tier: 3,
    goldCost: 280,
    thumbnailUrl: '/assets/ui/structures/arcane_gate.webp',
    description:
      'Mossy portal archway sealed by a swirling mystic vortex. Press [E] to dissolve the barrier.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 2.85, depth: 0.55 },
    placementMode: 'single',
    primitive: {
      kind: 'gate_frame',
      primaryColor: '#c9c4b4',
      accentColor: '#38bdf8',
    },
    wallConnection: {
      enabled: true,
      sides: 'x_ends',
      mode: 'auto',
      edgeInsetMeters: 0.22,
    },
    assetKey: 'arcane_gate',
    maxHp: 1100,
    pathCostWeight: 16,
    interaction: {
      interactionId: 'wooden_gate_toggle',
      defaultState: 'closed',
      blocksMovementWhenOpen: false,
      blocksProjectilesWhenOpen: false,
      openPostWidthMeters: 0.28,
    },
    shaderEffects: {
      portalSwirl: {
        materialNameContains: 'Arcane_Portal',
        colorPrimary: '#2563eb',
        colorSecondary: '#38bdf8',
      },
    },
  },
  // ── Non-Buildable Mode Objectives ─────────────────────────────────────────
  {
    id: 'medieval_keep',
    name: 'Medieval Keep',
    category: 'structure',
    description:
      '3×3 fortified limestone-and-timber citadel centerpiece. Defend it against incoming waves!',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 2.98, height: 4.49, depth: 3.11 },
    placementMode: 'single',
    primitive: {
      kind: 'keep_citadel',
      primaryColor: '#c9bea6',
      accentColor: '#9e4733',
    },
    assetKey: 'medieval_keep',
    maxHp: 1000,
    buildableByPlayer: false,
    isCenterBase: true,
    pathCostWeight: 1,
  },
  {
    id: 'td_sector_citadel',
    name: 'Sector Citadel',
    category: 'structure',
    description:
      'Your quadrant defense objective crowned with a glowing player-colored crystal beacon. Protect it at all costs!',
    gridFootprint: { widthCells: 3, depthCells: 3 },
    dimensions: { width: 3.0, height: 5.0, depth: 3.0 },
    placementMode: 'single',
    primitive: {
      kind: 'keep_citadel',
      primaryColor: '#d7cfc0',
      accentColor: '#38bdf8',
    },
    assetKey: 'td_sector_citadel',
    maxHp: 1200,
    buildableByPlayer: false,
    isCenterBase: true,
    pathCostWeight: 1,
    shaderEffects: {
      ownerColorBeacon: {
        materialNameContains: 'Citadel_Beacon',
        haloRadius: 1.2,
        groundGlowRadius: 2.5,
      },
    },
  },
];

/**
 * Player-buildable structures exposed inside BuildInterfaceDrawer in multiplayer Game rooms.
 */
export const PLAYER_BUILDABLE_STRUCTURES: readonly StructureDefinition[] =
  CORE_STRUCTURES.filter((def) => def.buildableByPlayer !== false);

/**
 * Tiered build catalog exposed in Tower Defense mode (excludes placeholder `wall`).
 */
export const TOWER_DEFENSE_BUILDABLE_STRUCTURES: readonly StructureDefinition[] =
  CORE_STRUCTURES.filter(
    (def) => def.buildableByPlayer !== false && def.id !== 'wall'
  );

export const PLAYGROUND_STRUCTURES: readonly StructureDefinition[] = [...CORE_STRUCTURES];

export const PLAYGROUND_BUILDABLE_STRUCTURES: readonly StructureDefinition[] =
  PLAYGROUND_STRUCTURES.filter((def) => def.buildableByPlayer !== false);

export const ALL_STRUCTURES: readonly StructureDefinition[] = PLAYGROUND_STRUCTURES;

export const CORE_STRUCTURE_REGISTRY: Readonly<Record<string, StructureDefinition>> =
  Object.fromEntries(CORE_STRUCTURES.map((def) => [def.id, def]));

export const STRUCTURE_REGISTRY: Readonly<Record<string, StructureDefinition>> =
  Object.fromEntries(ALL_STRUCTURES.map((def) => [def.id, def]));

export function getCoreStructureDefinition(id: string): StructureDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(CORE_STRUCTURE_REGISTRY, id)
    ? CORE_STRUCTURE_REGISTRY[id]
    : undefined;
}

export function isCoreStructureId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    Object.prototype.hasOwnProperty.call(CORE_STRUCTURE_REGISTRY, id)
  );
}

export function getStructureDefinition(id: string): StructureDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(STRUCTURE_REGISTRY, id)
    ? STRUCTURE_REGISTRY[id]
    : undefined;
}

export function isValidStructureId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    Object.prototype.hasOwnProperty.call(STRUCTURE_REGISTRY, id)
  );
}

export function getUpgradeDefinition(
  structureId: string
): StructureDefinition | undefined {
  const def = getStructureDefinition(structureId);
  if (!def?.upgradeToId) {
    return undefined;
  }
  return getStructureDefinition(def.upgradeToId);
}

export function computeStructureSellRefund(
  def: StructureDefinition | undefined,
  isPrepPhase: boolean
): number {
  const cost = def?.goldCost ?? 0;
  if (cost <= 0) {
    return 0;
  }
  const ratio = isPrepPhase ? TD_SELL_REFUND_PREP_RATIO : TD_SELL_REFUND_ACTIVE_RATIO;
  return Math.max(1, Math.floor(cost * ratio));
}
