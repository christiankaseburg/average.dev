import { useEffect } from 'react';
import { Box, Button, Flex, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import {
  getAllowedProjectileIdsForStyle,
  getAllowedWeaponStyles,
  getProjectileDefinition,
  type CharacterBuildType,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import {
  WeaponBowIcon,
  WeaponFistIcon,
  WeaponMageStaffIcon,
  WeaponSwordIcon,
} from '../ui';

export interface CombatWeaponBarProps {
  buildType?: CharacterBuildType;
  activeStyle: WeaponStyle;
  selectedProjectileId?: string;
  isTouchLayout?: boolean;
  onSelectStyle: (style: WeaponStyle) => void;
  onSelectProjectile?: (projectileId: string) => void;
  disabled?: boolean;
}

function getSlotLabel(style: WeaponStyle): string {
  switch (style) {
    case 'unarmed':
      return 'Fist';
    case 'sword':
      return 'Sword';
    case 'bow':
      return 'Bow';
    case 'mage_hand':
      return 'Mage';
    default:
      return style;
  }
}

function renderWeaponSlotIcon(style: WeaponStyle) {
  switch (style) {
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
 * Chamfered dark-stone & bronze Quick Select weapon tray matching Desktop and
 * Mobile Landscape HUD mockups (`[1] Fist · [2] Sword · [3] Bow`).
 */
export function CombatWeaponBar({
  buildType = 'regular',
  activeStyle,
  selectedProjectileId,
  isTouchLayout = false,
  onSelectStyle,
  onSelectProjectile,
  disabled = false,
}: CombatWeaponBarProps) {
  const allowedStyles = getAllowedWeaponStyles(buildType);
  const projectileIds = getAllowedProjectileIdsForStyle(activeStyle);

  useEffect(() => {
    if (disabled || typeof window === 'undefined') {
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const index = Number(event.key) - 1;
      if (
        Number.isInteger(index) &&
        index >= 0 &&
        index < allowedStyles.length &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        onSelectStyle(allowedStyles[index]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allowedStyles, disabled, onSelectStyle]);

  const caption = allowedStyles
    .map((style, idx) =>
      isTouchLayout ? getSlotLabel(style) : `[${idx + 1}] ${getSlotLabel(style)}`
    )
    .join(' · ');

  return (
    <Stack
      gap={1.5}
      align="center"
      pointerEvents="auto"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      {projectileIds.length > 0 && onSelectProjectile && (
        <HStack
          role="group"
          aria-label="Projectile preset selector"
          gap={1}
          px={2}
          py={1}
          borderRadius="full"
          bg="rgba(34, 28, 22, 0.9)"
          borderWidth="1.5px"
          borderColor="#9e7f54"
          backdropFilter="blur(8px)"
        >
          {projectileIds.map((id) => {
            const def = getProjectileDefinition(id);
            if (!def) {
              return null;
            }
            const active =
              selectedProjectileId === id || (!selectedProjectileId && id === projectileIds[0]);
            return (
              <Button
                key={id}
                size="xs"
                variant={active ? 'solid' : 'ghost'}
                bg={active ? def.visual.primaryColor : 'transparent'}
                color={active ? '#181410' : '#f2e8d4'}
                _hover={{
                  bg: active ? def.visual.primaryColor : 'rgba(255, 255, 255, 0.1)',
                }}
                borderRadius="full"
                fontSize="2xs"
                fontWeight="700"
                px={2.5}
                h="24px"
                onClick={() => onSelectProjectile(id)}
              >
                {def.displayName}
              </Button>
            );
          })}
        </HStack>
      )}

      <Flex direction="column" align="center">
        {/* Main weapon slot tray */}
        <Flex
          role="group"
          aria-label="Combat weapon selector"
          gap={2}
          px={3}
          pt={2.5}
          pb={2}
          borderRadius="xl"
          borderBottomRadius="sm"
          bg="linear-gradient(180deg, rgba(64, 52, 40, 0.95) 0%, rgba(36, 29, 22, 0.96) 100%)"
          borderWidth="2px"
          borderColor="#9e7f54"
          boxShadow="0 10px 26px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 228, 178, 0.25)"
        >
          {allowedStyles.map((style, idx) => {
            const label = getSlotLabel(style);
            const isActive = activeStyle === style;
            const isMage = style === 'mage_hand';

            return (
              <chakra.button
                key={style}
                type="button"
                position="relative"
                display="flex"
                flexDirection="column"
                alignItems="center"
                justifyContent="center"
                w={{ base: '48px', md: '56px' }}
                h={{ base: '48px', md: '56px' }}
                borderRadius="lg"
                cursor={disabled ? 'not-allowed' : 'pointer'}
                disabled={disabled}
                bg={
                  isActive
                    ? isMage
                      ? 'linear-gradient(180deg, #1d5d8c 0%, #113a59 100%)'
                      : 'linear-gradient(180deg, #9a6d28 0%, #5e3e12 100%)'
                    : 'linear-gradient(180deg, #33291f 0%, #1f1812 100%)'
                }
                borderWidth="2.5px"
                borderColor={
                  isActive
                    ? isMage
                      ? '#7dd3fc'
                      : '#f2be54'
                    : '#7b6243'
                }
                boxShadow={
                  isActive
                    ? isMage
                      ? '0 0 14px rgba(56, 189, 248, 0.45), inset 0 1px 0 rgba(186, 230, 253, 0.55)'
                      : '0 0 14px rgba(242, 190, 84, 0.48), inset 0 1px 0 rgba(255, 238, 178, 0.55)'
                    : 'inset 0 2px 4px rgba(0, 0, 0, 0.45)'
                }
                _hover={
                  disabled
                    ? undefined
                    : {
                        borderColor: isMage ? '#7dd3fc' : '#f2be54',
                        filter: 'brightness(1.08)',
                      }
                }
                _focusVisible={{
                  outlineColor: 'banner.400',
                  outlineWidth: '2px',
                  outlineOffset: '2px',
                }}
                aria-label={`${label} [${idx + 1}]`}
                aria-pressed={isActive}
                onClick={() => onSelectStyle(style)}
              >
                {/* Small slot key number badge at top rim */}
                <Box
                  aria-hidden="true"
                  position="absolute"
                  top="-10px"
                  left="50%"
                  transform="translateX(-50%)"
                  px={1.5}
                  py="0px"
                  borderRadius="sm"
                  bg={isActive ? '#d9a441' : '#3a3026'}
                  borderWidth="1px"
                  borderColor={isActive ? '#5a3808' : '#856b49'}
                  color={isActive ? '#241403' : '#ece0ca'}
                  fontSize="9px"
                  fontWeight="800"
                  lineHeight="1.3"
                >
                  {idx + 1}
                </Box>
                {renderWeaponSlotIcon(style)}
              </chakra.button>
            );
          })}
        </Flex>

        {/* Chamfered trapezoidal Quick Select caption bar */}
        <Box
          px={5}
          py="3px"
          bg="linear-gradient(180deg, #3c3125 0%, #241c15 100%)"
          borderWidth="1.5px"
          borderTopWidth="0px"
          borderColor="#8a6f49"
          style={{
            clipPath: 'polygon(6% 0, 94% 0, 100% 100%, 0 100%)',
          }}
        >
          <Text
            fontSize="10px"
            fontWeight="700"
            letterSpacing="0.04em"
            color="#e7dac0"
            whiteSpace="nowrap"
          >
            Quick Select: {caption}
          </Text>
        </Box>
      </Flex>
    </Stack>
  );
}
