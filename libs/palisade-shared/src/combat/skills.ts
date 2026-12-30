import type { CharacterClipName } from '../assets/types';
import type { CharacterBuildType } from '../player/combat';

export type SkillId = 'skill_inferno_ascension';

export type SkillMovementLockMode = 'locked' | 'slowed' | 'free';
export type SkillAimTrackingMode = 'locked' | 'until_launch' | 'free';

/**
 * Declarative animation/input lock policy controlling what a caster can do during a skill.
 * Shared authoritatively by server simulation and client prediction so future skills can
 * opt into slowed movement, free movement, or live aiming without hardcoding per-skill checks.
 */
export interface SkillCastPolicy {
  readonly movementMode: SkillMovementLockMode;
  readonly moveSpeedMultiplier?: number;
  readonly blockBasicActions: boolean;
  readonly aimMode: SkillAimTrackingMode;
  readonly aimTrackingSeconds?: number;
}

export interface SkillDefinition {
  readonly id: SkillId;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly requiredClass: CharacterBuildType;
  readonly cooldownSeconds: number;
  readonly castDurationSeconds: number;
  readonly launchOffsetSeconds: number;
  readonly castPolicy: SkillCastPolicy;
  readonly clipName: CharacterClipName;
  readonly vfxEffectId: string;
  readonly impactVfxEffectId: string;
  readonly projectileSpeedMetersPerSec: number;
  readonly maxRangeMeters: number;
  readonly impactRadiusMeters: number;
  readonly damage: number;
  readonly structureDamageMultiplier: number;
  readonly knockbackSpeed: number;
  readonly levitationHeightMeters: number;
  readonly colorPrimary: string;
  readonly colorSecondary: string;
}

export const SKILL_CATALOG: Readonly<Record<SkillId, SkillDefinition>> = {
  skill_inferno_ascension: {
    id: 'skill_inferno_ascension',
    name: 'Inferno Ascension',
    shortLabel: 'Inferno',
    description:
      'Ignite an arcane ground sigil, levitate amid twin orbital fire ribbons, and hurl a cataclysmic solar comet that erupts into a blazing crater.',
    requiredClass: 'mage',
    cooldownSeconds: 14,
    castDurationSeconds: 4.1,
    launchOffsetSeconds: 3.15,
    castPolicy: {
      movementMode: 'locked',
      blockBasicActions: true,
      aimMode: 'until_launch',
      aimTrackingSeconds: 3.15,
    },
    clipName: 'Cast_Inferno_Ascension',
    vfxEffectId: 'inferno_ascension',
    impactVfxEffectId: 'inferno_ascension_impact',
    projectileSpeedMetersPerSec: 34,
    maxRangeMeters: 28,
    impactRadiusMeters: 4.2,
    damage: 55,
    structureDamageMultiplier: 2.0,
    knockbackSpeed: 13.5,
    levitationHeightMeters: 1.9,
    colorPrimary: '#ff5a1f',
    colorSecondary: '#ffd166',
  },
};

export const SKILL_IDS: readonly SkillId[] = Object.keys(SKILL_CATALOG) as SkillId[];

export function isSkillId(value: unknown): value is SkillId {
  return typeof value === 'string' && value in SKILL_CATALOG;
}

export function getSkillDefinition(skillId: SkillId | string | null | undefined): SkillDefinition | undefined {
  if (!skillId || !isSkillId(skillId)) {
    return undefined;
  }
  return SKILL_CATALOG[skillId];
}

export function getSkillsForClass(classType: CharacterBuildType): readonly SkillDefinition[] {
  return SKILL_IDS.map((id) => SKILL_CATALOG[id]).filter(
    (skill) => skill.requiredClass === classType
  );
}

export function sanitizeSkillIdForClass(
  classType: CharacterBuildType,
  requested: unknown
): SkillId | null {
  if (!isSkillId(requested)) {
    return null;
  }
  const def = SKILL_CATALOG[requested];
  return def.requiredClass === classType ? def.id : null;
}
