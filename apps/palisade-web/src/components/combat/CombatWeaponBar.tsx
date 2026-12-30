import { memo, useEffect } from 'react';
import { Box, Flex, Stack, Text, chakra } from '@chakra-ui/react';
import { Flame } from 'lucide-react';
import {
  getAllowedWeaponIdsForClass,
  getSkillDefinition,
  getWeaponDefinition,
  type CharacterBuildType,
  type SkillId,
  type WeaponId,
} from '@average.dev/palisade-shared';
import {
  WeaponBowIcon,
  WeaponFistIcon,
  WeaponMageStaffIcon,
  WeaponSwordIcon,
} from '../ui';
import { isEditableTarget } from '../../utils/dom';

export interface CombatWeaponBarProps {
  buildType?: CharacterBuildType;
  allowedWeaponIds?: readonly WeaponId[];
  activeWeaponId: WeaponId;
  specialSkillId?: SkillId | null;
  skillCooldownRemaining?: number;
  isTouchLayout?: boolean;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onCastSkill?: () => void;
  disabled?: boolean;
}

function renderWeaponSlotIcon(weaponId: WeaponId) {
  const def = getWeaponDefinition(weaponId);
  if (weaponId === 'weapon_bow_fire') {
    return (
      <Box
        color="#ff7a29"
        display="inline-flex"
        filter="drop-shadow(0 0 6px rgba(249, 115, 22, 0.85))"
      >
        <WeaponBowIcon size={34} />
      </Box>
    );
  }
  switch (def?.style) {
    case 'sword':
      return <WeaponSwordIcon size={34} />;
    case 'bow':
      return <WeaponBowIcon size={34} />;
    case 'mage_hand':
      return <WeaponMageStaffIcon size={34} />;
    case 'unarmed':
    default:
      return <WeaponFistIcon size={34} />;
  }
}

/**
 * Chamfered dark-stone & bronze Quick Select weapon tray driven directly by
 * `CLASS_PROFILES` and `WEAPON_CATALOG` (`[1] Fist · [2] Sword · [3] Bow · [4] Fire Bow`).
 */
export const CombatWeaponBar = memo(function CombatWeaponBar({
  buildType = 'regular',
  allowedWeaponIds: customAllowedWeaponIds,
  activeWeaponId,
  specialSkillId = null,
  skillCooldownRemaining = 0,
  isTouchLayout = false,
  onSelectWeapon,
  onCastSkill,
  disabled = false,
}: CombatWeaponBarProps) {
  const classAllowedWeaponIds = getAllowedWeaponIdsForClass(buildType);
  const allowedWeaponIds =
    customAllowedWeaponIds && customAllowedWeaponIds.length > 0
      ? customAllowedWeaponIds.filter((id) => classAllowedWeaponIds.includes(id))
      : classAllowedWeaponIds;
  const skillDef = specialSkillId ? getSkillDefinition(specialSkillId) : undefined;
  const cooldownSeconds = Math.max(0, Math.ceil(skillCooldownRemaining));
  const skillReady = Boolean(skillDef && onCastSkill && !disabled && cooldownSeconds === 0);

  useEffect(() => {
    if (disabled || typeof window === 'undefined') {
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target)) {
        return;
      }

      const index = Number(event.key) - 1;
      if (
        Number.isInteger(index) &&
        index >= 0 &&
        index < allowedWeaponIds.length &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        onSelectWeapon(allowedWeaponIds[index]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allowedWeaponIds, disabled, onSelectWeapon]);

  const baseCaption = allowedWeaponIds
    .map((id, idx) => {
      const shortLabel = getWeaponDefinition(id)?.shortLabel ?? id;
      return isTouchLayout ? shortLabel : `[${idx + 1}] ${shortLabel}`;
    })
    .join(' · ');
  const caption = skillDef
    ? `${baseCaption} · ${isTouchLayout ? skillDef.shortLabel : `[Q] ${skillDef.shortLabel}`}`
    : baseCaption;

  return (
    <Stack
      align="center"
      gap={1.5}
      pointerEvents="auto"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      <Flex align="center" direction="column">
        <Flex
          aria-label="Combat weapon selector"
          bg="linear-gradient(180deg, rgba(64, 52, 40, 0.95) 0%, rgba(36, 29, 22, 0.96) 100%)"
          borderBottomRadius="sm"
          borderColor="#9e7f54"
          borderRadius="xl"
          borderWidth="2px"
          boxShadow="0 10px 26px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 228, 178, 0.25)"
          gap={2}
          pb={2}
          pt={2.5}
          px={3}
          role="group"
        >
          {allowedWeaponIds.map((weaponId, idx) => {
            const def = getWeaponDefinition(weaponId);
            const label = def?.shortLabel ?? weaponId;
            const isActive = activeWeaponId === weaponId;
            const isMage = def?.style === 'mage_hand';
            const isFireBow = weaponId === 'weapon_bow_fire';

            const activeBg = isMage
              ? 'linear-gradient(180deg, #1d5d8c 0%, #113a59 100%)'
              : isFireBow
                ? 'linear-gradient(180deg, #b83d14 0%, #5c1908 100%)'
                : 'linear-gradient(180deg, #9a6d28 0%, #5e3e12 100%)';

            const activeBorder = isMage
              ? '#7dd3fc'
              : isFireBow
                ? '#fb923c'
                : '#f2be54';

            const activeShadow = isMage
              ? '0 0 14px rgba(56, 189, 248, 0.45), inset 0 1px 0 rgba(186, 230, 253, 0.55)'
              : isFireBow
                ? '0 0 16px rgba(249, 115, 22, 0.58), inset 0 1px 0 rgba(254, 215, 170, 0.58)'
                : '0 0 14px rgba(242, 190, 84, 0.48), inset 0 1px 0 rgba(255, 238, 178, 0.55)';

            return (
              <chakra.button
                key={weaponId}
                _focusVisible={{
                  outlineColor: 'banner.400',
                  outlineWidth: '2px',
                  outlineOffset: '2px',
                }}
                _hover={
                  disabled
                    ? undefined
                    : {
                        borderColor: activeBorder,
                        filter: 'brightness(1.08)',
                      }
                }
                alignItems="center"
                aria-label={`${label} [${idx + 1}]`}
                aria-pressed={isActive}
                bg={
                  isActive
                    ? activeBg
                    : 'linear-gradient(180deg, #33291f 0%, #1f1812 100%)'
                }
                borderColor={isActive ? activeBorder : '#7b6243'}
                borderRadius="lg"
                borderWidth="2.5px"
                boxShadow={
                  isActive
                    ? activeShadow
                    : 'inset 0 2px 4px rgba(0, 0, 0, 0.45)'
                }
                cursor={disabled ? 'not-allowed' : 'pointer'}
                disabled={disabled}
                display="flex"
                flexDirection="column"
                h={{ base: '48px', md: '56px' }}
                justifyContent="center"
                position="relative"
                title={def?.label}
                type="button"
                w={{ base: '48px', md: '56px' }}
                onClick={() => onSelectWeapon(weaponId)}
              >
                <Box
                  aria-hidden="true"
                  bg={
                    isActive
                      ? isFireBow
                        ? '#f97316'
                        : '#d9a441'
                      : '#3a3026'
                  }
                  borderColor={
                    isActive
                      ? isFireBow
                        ? '#431407'
                        : '#5a3808'
                      : '#856b49'
                  }
                  borderRadius="sm"
                  borderWidth="1px"
                  color={isActive ? '#241403' : '#ece0ca'}
                  fontSize="9px"
                  fontWeight="800"
                  left="50%"
                  lineHeight="1.3"
                  position="absolute"
                  px={1.5}
                  py="0px"
                  top="-10px"
                  transform="translateX(-50%)"
                >
                  {idx + 1}
                </Box>
                {renderWeaponSlotIcon(weaponId)}
              </chakra.button>
            );
          })}

          {skillDef && onCastSkill && (
            <>
              <Box
                aria-hidden="true"
                bg="rgba(186, 152, 98, 0.35)"
                alignSelf="stretch"
                mx={0.5}
                w="1px"
              />
              <chakra.button
                aria-label={`${skillDef.name} [Q]`}
                bg={
                  cooldownSeconds > 0
                    ? 'linear-gradient(180deg, #2b1d17 0%, #1a110d 100%)'
                    : 'linear-gradient(180deg, #b83d14 0%, #5c1908 100%)'
                }
                borderColor={cooldownSeconds > 0 ? '#6e4c36' : '#fbbf24'}
                borderRadius="lg"
                borderWidth="2.5px"
                boxShadow={
                  cooldownSeconds > 0
                    ? 'inset 0 2px 4px rgba(0, 0, 0, 0.6)'
                    : '0 0 18px rgba(255, 90, 31, 0.62), inset 0 1px 0 rgba(254, 215, 170, 0.65)'
                }
                cursor={skillReady ? 'pointer' : 'not-allowed'}
                disabled={!skillReady}
                display="flex"
                flexDirection="column"
                h={{ base: '48px', md: '56px' }}
                alignItems="center"
                justifyContent="center"
                position="relative"
                title={skillDef.description}
                type="button"
                w={{ base: '48px', md: '56px' }}
                _hover={skillReady ? { filter: 'brightness(1.12)' } : undefined}
                onClick={onCastSkill}
              >
                <Box
                  aria-hidden="true"
                  bg={cooldownSeconds > 0 ? '#3a3026' : '#f59e0b'}
                  borderColor={cooldownSeconds > 0 ? '#856b49' : '#451a03'}
                  borderRadius="sm"
                  borderWidth="1px"
                  color={cooldownSeconds > 0 ? '#ece0ca' : '#241403'}
                  fontSize="9px"
                  fontWeight="800"
                  left="50%"
                  lineHeight="1.3"
                  position="absolute"
                  px={1.5}
                  py="0px"
                  top="-10px"
                  transform="translateX(-50%)"
                >
                  Q
                </Box>
                {cooldownSeconds > 0 ? (
                  <Text
                    color="#fed7aa"
                    fontSize="sm"
                    fontWeight="900"
                    fontVariantNumeric="tabular-nums"
                  >
                    {cooldownSeconds}s
                  </Text>
                ) : (
                  <Box
                    color="#fef08a"
                    display="inline-flex"
                    filter="drop-shadow(0 0 6px rgba(255, 90, 31, 0.9))"
                  >
                    <Flame aria-hidden="true" size={28} />
                  </Box>
                )}
              </chakra.button>
            </>
          )}
        </Flex>

        <Box
          bg="linear-gradient(180deg, #3c3125 0%, #241c15 100%)"
          borderColor="#8a6f49"
          borderTopWidth="0px"
          borderWidth="1.5px"
          px={5}
          py="3px"
          style={{
            clipPath: 'polygon(6% 0, 94% 0, 100% 100%, 0 100%)',
          }}
        >
          <Text
            color="#e7dac0"
            fontSize="10px"
            fontWeight="700"
            letterSpacing="0.04em"
            whiteSpace="nowrap"
          >
            Quick Select: {caption}
          </Text>
        </Box>
      </Flex>
    </Stack>
  );
});
