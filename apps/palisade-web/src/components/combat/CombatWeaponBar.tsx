import { useEffect } from 'react';
import { Button, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { Crosshair, Hand, Sparkles, Sword } from 'lucide-react';
import {
  COMBAT_WEAPON_PROFILES,
  getAllowedProjectileIdsForStyle,
  getAllowedWeaponStyles,
  getProjectileDefinition,
  type CharacterBuildType,
  type WeaponStyle,
} from '@average.dev/palisade-shared';

export interface CombatWeaponBarProps {
  buildType?: CharacterBuildType;
  activeStyle: WeaponStyle;
  selectedProjectileId?: string;
  onSelectStyle: (style: WeaponStyle) => void;
  onSelectProjectile?: (projectileId: string) => void;
  disabled?: boolean;
}

function renderWeaponIcon(style: WeaponStyle) {
  switch (style) {
    case 'sword':
      return <Sword size={14} aria-hidden="true" />;
    case 'bow':
      return <Crosshair size={14} aria-hidden="true" />;
    case 'mage_hand':
      return <Sparkles size={14} aria-hidden="true" />;
    case 'unarmed':
    default:
      return <Hand size={14} aria-hidden="true" />;
  }
}

/**
 * Compact build-aware weapon bar (`[1]..[3]` hotkeys) with customizable
 * projectile preset pills for Bow arrows and Mage spell orbs.
 */
export function CombatWeaponBar({
  buildType = 'regular',
  activeStyle,
  selectedProjectileId,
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

  return (
    <Stack gap={1.5} align="center" pointerEvents="auto">
      {projectileIds.length > 0 && onSelectProjectile && (
        <HStack
          role="group"
          aria-label="Projectile preset selector"
          gap={1}
          px={2}
          py={1}
          borderRadius="full"
          bg="rgba(18, 20, 24, 0.86)"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
          backdropFilter="blur(8px)"
        >
          {projectileIds.map((id) => {
            const def = getProjectileDefinition(id);
            if (!def) {
              return null;
            }
            const active = selectedProjectileId === id || (!selectedProjectileId && id === projectileIds[0]);
            return (
              <Button
                key={id}
                size="xs"
                variant={active ? 'solid' : 'ghost'}
                bg={active ? def.visual.primaryColor : 'transparent'}
                color={active ? 'stone.950' : 'stone.200'}
                _hover={{ bg: active ? def.visual.primaryColor : 'whiteAlpha.200' }}
                borderRadius="full"
                fontSize="2xs"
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

      <Flex
        role="group"
        aria-label="Combat weapon selector"
        gap={1}
        p={1}
        borderRadius="xl"
        bg="rgba(22, 24, 28, 0.88)"
        borderWidth="1px"
        borderColor="whiteAlpha.200"
        boxShadow="0 10px 26px -12px rgba(0, 0, 0, 0.8)"
        backdropFilter="blur(8px)"
      >
        {allowedStyles.map((style, idx) => {
          const profile = COMBAT_WEAPON_PROFILES[style];
          const isActive = activeStyle === style;
          const isMage = style === 'mage_hand';

          return (
            <Button
              key={style}
              size="xs"
              variant={isActive ? 'solid' : 'ghost'}
              bg={isActive ? (isMage ? '#0284c7' : 'banner.500') : 'transparent'}
              color={isActive ? (isMage ? 'white' : 'stone.900') : 'stone.200'}
              _hover={{
                bg: isActive ? (isMage ? '#0284c7' : 'banner.500') : 'whiteAlpha.200',
              }}
              aria-pressed={isActive}
              borderRadius="lg"
              px={2.5}
              h="30px"
              onClick={() => onSelectStyle(style)}
            >
              {renderWeaponIcon(style)}
              <Text as="span" fontSize="xs" fontWeight="600">
                {profile.label} [{idx + 1}]
              </Text>
            </Button>
          );
        })}
      </Flex>
    </Stack>
  );
}
