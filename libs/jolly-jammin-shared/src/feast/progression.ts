import { PLAYER_RADIUS } from '../physics/constants';
import type { FeastItemKind, FeastTier } from '../types';
import { FEAST_CONFIG, FEAST_ITEMS, FEAST_TIER_THRESHOLDS } from './constants';

/** Tier unlocked at a given feast score (1..4). */
export function feastTierForScore(score: number): FeastTier {
  if (score >= FEAST_TIER_THRESHOLDS[3]) return 4;
  if (score >= FEAST_TIER_THRESHOLDS[2]) return 3;
  if (score >= FEAST_TIER_THRESHOLDS[1]) return 2;
  return 1;
}

/** Smooth monotonic character visual scale for a feast score. */
export function feastScaleForScore(score: number): number {
  const safe = Math.max(0, score);
  const grown = 1 + Math.pow(safe / 12, 0.55) * 0.55;
  return Math.min(FEAST_CONFIG.maxScale, grown);
}

/**
 * Dynamic speed balance: small players are nimble (1.08×), giants taper gently down to 0.85×.
 * Active Golden Star buff multiplies speed further.
 */
export function feastSpeedMultiplier(score: number, hasStarBuff: boolean): number {
  const scale = feastScaleForScore(score);
  const t = Math.min(1, Math.max(0, (scale - 1) / (FEAST_CONFIG.maxScale - 1)));
  const base = 1.08 - t * 0.23;
  return hasStarBuff ? base * FEAST_CONFIG.starSpeedMultiplier : base;
}

/** Dash cooldown scales slightly upward for larger players to give small players escape windows. */
export function feastDashCooldown(score: number): number {
  const scale = feastScaleForScore(score);
  return FEAST_CONFIG.dashCooldownBase + (scale - 1) * FEAST_CONFIG.dashCooldownScalePenalty;
}

/** Horizontal pickup/swallow radius from player centre. */
export function feastEatRadius(score: number, hasStarBuff: boolean): number {
  const base = PLAYER_RADIUS * feastScaleForScore(score) * 1.2;
  return hasStarBuff ? base + FEAST_CONFIG.starMagnetBonusRadius : base;
}

/** Scaled collision radius for keeping growing characters inside fenced walls. */
export function feastCollisionRadius(score: number): number {
  return Math.max(PLAYER_RADIUS, PLAYER_RADIUS * feastScaleForScore(score) * 0.7);
}

/** Whether a player with `playerScore` is big enough to consume `kind`. */
export function canEatItem(playerScore: number, kind: FeastItemKind): boolean {
  if (kind === 'golden_star') return true;
  return feastTierForScore(playerScore) >= FEAST_ITEMS[kind].tier;
}

/** Whether `eaterScore` can swallow `victimScore` at round time `elapsed`. */
export function canEatPlayer(eaterScore: number, victimScore: number, elapsed: number): boolean {
  if (elapsed < FEAST_CONFIG.pvpGraceSeconds) return false;
  if (eaterScore < victimScore + FEAST_CONFIG.pvpMinAdvantage) return false;
  return eaterScore >= victimScore * FEAST_CONFIG.pvpRatio;
}

/** Bonus points granted to the eater when swallowing another player. */
export function feastPlayerEatBonus(victimScore: number): number {
  return FEAST_CONFIG.pvpBonusBase + Math.round(Math.max(0, victimScore) * FEAST_CONFIG.pvpBonusFraction);
}
