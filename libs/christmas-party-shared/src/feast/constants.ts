import type { FeastItemKind, FeastTier } from '../types';

export interface FeastItemSpec {
  tier: FeastTier;
  points: number;
  /** Visual/pickup ground radius in metres (used for eating check and ground ring). */
  radius: number;
  /** Seconds until eaten item respawns, or null for permanent landmarks / one-shot drops. */
  respawnSeconds: number | null;
  /** Logical model key resolved through the client asset manifest. */
  assetKey: string;
  label: string;
  /** Gentle bob/spin idle animation (collectibles) vs grounded prop. */
  spins: boolean;
  /** Ring tint height scale / visual radius multiplier. */
  scale: number;
}

/** Minimum score required to eat each tier (index 0 = Tier 1). */
export const FEAST_TIER_THRESHOLDS: readonly [number, number, number, number] = [0, 8, 24, 55];

export const FEAST_ITEMS: Readonly<Record<FeastItemKind, FeastItemSpec>> = {
  peppermint: {
    tier: 1,
    points: 1,
    radius: 0.45,
    respawnSeconds: 10,
    assetKey: 'peppermint',
    label: 'Peppermint',
    spins: true,
    scale: 1.0,
  },
  ginger_cookie: {
    tier: 1,
    points: 1,
    radius: 0.45,
    respawnSeconds: 10,
    assetKey: 'ginger_cookie',
    label: 'Ginger Cookie',
    spins: true,
    scale: 1.0,
  },
  marshmallow: {
    tier: 1,
    points: 2,
    radius: 0.5,
    respawnSeconds: 10,
    assetKey: 'marshmallow',
    label: 'Marshmallow',
    spins: true,
    scale: 1.0,
  },
  cocoa_mug: {
    tier: 2,
    points: 4,
    radius: 0.75,
    respawnSeconds: 18,
    assetKey: 'cocoa_mug',
    label: 'Hot Cocoa',
    spins: true,
    scale: 1.0,
  },
  candy_cane: {
    tier: 2,
    points: 4,
    radius: 0.7,
    respawnSeconds: 18,
    assetKey: 'candy_cane',
    label: 'Candy Cane',
    spins: false,
    scale: 1.0,
  },
  present_stack: {
    tier: 2,
    points: 5,
    radius: 0.9,
    respawnSeconds: 18,
    assetKey: 'present_stack',
    label: 'Present Stack',
    spins: false,
    scale: 0.9,
  },
  snow_pile: {
    tier: 3,
    points: 10,
    radius: 1.15,
    respawnSeconds: 28,
    assetKey: 'snow_pile',
    label: 'Snow Pile',
    spins: false,
    scale: 1.1,
  },
  lamp_post: {
    tier: 3,
    points: 11,
    radius: 0.95,
    respawnSeconds: 28,
    assetKey: 'lamp_post',
    label: 'Lamp Post',
    spins: false,
    scale: 1.0,
  },
  bumper_snowman: {
    tier: 3,
    points: 12,
    radius: 1.25,
    respawnSeconds: 28,
    assetKey: 'bumper_snowman',
    label: 'Snowman',
    spins: false,
    scale: 1.0,
  },
  christmas_tree: {
    tier: 4,
    points: 25,
    radius: 1.6,
    respawnSeconds: null,
    assetKey: 'christmas_tree',
    label: 'Christmas Tree',
    spins: false,
    scale: 1.35,
  },
  gingerbread_house: {
    tier: 4,
    points: 30,
    radius: 2.2,
    respawnSeconds: null,
    assetKey: 'gingerbread_house',
    label: 'Gingerbread House',
    spins: false,
    scale: 0.85,
  },
  golden_star: {
    tier: 1,
    points: 3,
    radius: 0.75,
    respawnSeconds: null,
    assetKey: 'star',
    label: 'Golden Star',
    spins: true,
    scale: 1.15,
  },
};

export const FEAST_ITEM_KINDS = Object.keys(FEAST_ITEMS) as FeastItemKind[];

export const FEAST_CONFIG = {
  /** Seconds at the start of a round before players can eat one another. */
  pvpGraceSeconds: 4.0,
  /** Eater must have at least this score ratio over the victim. */
  pvpRatio: 1.25,
  /** Eater must also lead the victim by at least this many points. */
  pvpMinAdvantage: 6,
  pvpBonusBase: 5,
  pvpBonusFraction: 0.4,
  /** Sugar Dash tuning. */
  dashDuration: 0.28,
  dashSpeed: 13.5,
  dashCooldownBase: 2.0,
  dashCooldownScalePenalty: 0.35,
  /** Golden Star buff tuning. */
  starDuration: 5.0,
  starSpeedMultiplier: 1.32,
  starMagnetBonusRadius: 1.4,
  /** Periodic Festive Drop interval. */
  dropIntervalSeconds: 12.0,
  /** Maximum visual scale multiplier. */
  maxScale: 3.2,
} as const;
