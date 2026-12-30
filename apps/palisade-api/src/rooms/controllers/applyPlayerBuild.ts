import {
  getClassProfile,
  parseWeaponIdsCsv,
  resolveWeaponDefinition,
  sanitizePlayerBuildPayload,
  sanitizeSkillIdForClass,
  sanitizeWeaponIdForClass,
  serializeWeaponIdsCsv,
  type CharacterBuildType,
  type PlayerBuildPayload,
  type WeaponId,
} from '@average.dev/palisade-shared';
import type { PlayerSchema } from '../schema/GameState';

/**
 * Resolves the authoritative set of weapons allowed for a player based on their
 * active class profile intersected with their equipped build loadout.
 */
export function resolvePlayerAllowedWeapons(player: PlayerSchema): WeaponId[] {
  return parseWeaponIdsCsv(player.loadoutWeaponsCsv, player.buildType);
}

/**
 * Sanitizes a requested weapon against both class rules and the player's build loadout.
 */
export function sanitizeWeaponForPlayer(
  player: PlayerSchema,
  requested: WeaponId | undefined
): WeaponId {
  const classSafe = sanitizeWeaponIdForClass(player.buildType, requested);
  const loadout = resolvePlayerAllowedWeapons(player);
  if (loadout.includes(classSafe)) {
    return classSafe;
  }
  return loadout[0] ?? getClassProfile(player.buildType).defaultWeaponId;
}

/**
 * Authoritatively validates and applies a player's build payload (identity,
 * appearance, hair/facial hair, gear slots, loadout weapons, and special skill)
 * onto their Colyseus `PlayerSchema`.
 */
export function applyBuildToPlayerSchema(
  player: PlayerSchema,
  rawBuild: unknown,
  fallbackClass: CharacterBuildType = player.buildType
): PlayerBuildPayload {
  const clean = sanitizePlayerBuildPayload(rawBuild, fallbackClass);
  player.buildType = clean.classType;
  player.buildName = clean.name;
  player.skinTone = clean.appearance.skinTone;
  player.clothColor = clean.appearance.clothColor;
  player.hairColor = clean.appearance.hairColor;
  player.hairAssetKey = clean.appearance.hairAssetKey ?? '';
  player.facialHairAssetKey = clean.appearance.facialHairAssetKey ?? '';
  player.helmAssetKey = clean.gear.helm ?? '';
  player.bodyAssetKey = clean.gear.body ?? '';
  player.legsAssetKey = clean.gear.legs ?? '';
  player.bootsAssetKey = clean.gear.boots ?? '';
  player.glovesAssetKey = clean.gear.gloves ?? '';
  player.beltAssetKey = clean.gear.belt ?? '';
  player.capeAssetKey = clean.gear.cape ?? '';
  player.loadoutWeaponsCsv = serializeWeaponIdsCsv(clean.weaponIds);
  player.specialSkillId = sanitizeSkillIdForClass(clean.classType, clean.specialSkillId) ?? '';

  const nextWeaponId = sanitizeWeaponForPlayer(player, player.weaponId);
  const nextWeaponDef = resolveWeaponDefinition(nextWeaponId);
  player.weaponId = nextWeaponId;
  player.weaponStyle = nextWeaponDef.style;

  return clean;
}

/**
 * Resets build-specific weapon/skill overrides when a legacy client switches class
 * without sending a full build payload.
 */
export function applyClassFallbackToPlayerSchema(
  player: PlayerSchema,
  classType: CharacterBuildType
): void {
  if (player.buildType !== classType) {
    player.buildName = classType === 'mage' ? 'Arcane Mage' : 'Default Warrior';
    player.loadoutWeaponsCsv = '';
    player.specialSkillId = '';
  }
  player.buildType = classType;
  const nextWeaponId = sanitizeWeaponForPlayer(player, player.weaponId);
  const nextWeaponDef = resolveWeaponDefinition(nextWeaponId);
  player.weaponId = nextWeaponId;
  player.weaponStyle = nextWeaponDef.style;
}
