import type { SkillId } from '../combat/skills';
import type { WeaponId } from '../combat/types';
import type { CharacterBuildType } from '../player/combat';

export const BUILD_GEAR_SLOT_IDS = [
  'helm',
  'body',
  'legs',
  'boots',
  'gloves',
  'belt',
  'cape',
] as const;

export type BuildGearSlotId = (typeof BUILD_GEAR_SLOT_IDS)[number];

export type BuildGearLoadout = Readonly<Record<BuildGearSlotId, string | null>>;

export interface BuildAppearance {
  readonly skinTone: string;
  readonly clothColor: string;
  readonly hairColor: string;
  readonly hairAssetKey: string | null;
  readonly facialHairAssetKey: string | null;
}

export interface PlayerBuild {
  readonly id: string;
  readonly name: string;
  readonly classType: CharacterBuildType;
  readonly appearance: BuildAppearance;
  readonly gear: BuildGearLoadout;
  readonly weaponIds: readonly WeaponId[];
  readonly specialSkillId: SkillId | null;
  readonly updatedAt: number;
}

export interface PlayerBuildPayload {
  readonly name: string;
  readonly classType: CharacterBuildType;
  readonly appearance: BuildAppearance;
  readonly gear: BuildGearLoadout;
  readonly weaponIds: readonly WeaponId[];
  readonly specialSkillId: SkillId | null;
}
