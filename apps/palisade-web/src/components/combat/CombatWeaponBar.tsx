import { Button, HStack, Text } from '@chakra-ui/react';
import { Crosshair, Hand, Sword } from 'lucide-react';
import { useEffect } from 'react';
import {
  COMBAT_WEAPON_PROFILES,
  WEAPON_STYLES,
  type WeaponStyle,
} from '@average.dev/palisade-shared';

export interface CombatWeaponBarProps {
  activeStyle: WeaponStyle;
  onSelectStyle: (style: WeaponStyle) => void;
  disabled?: boolean;
}

const STYLE_SHORTCUTS: Readonly<Record<WeaponStyle, string>> = {
  unarmed: '1',
  sword: '2',
  bow: '3',
};

function renderStyleIcon(style: WeaponStyle) {
  switch (style) {
    case 'sword':
      return <Sword size={14} aria-hidden="true" />;
    case 'bow':
      return <Crosshair size={14} aria-hidden="true" />;
    case 'unarmed':
    default:
      return <Hand size={14} aria-hidden="true" />;
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

/**
 * Compact combat weapon bar with [1] Unarmed, [2] Sword, and [3] Bow quick-switch
 * hotkeys (ignored when focused inside inputs or while Build Mode disables the bar).
 */
export function CombatWeaponBar({
  activeStyle,
  onSelectStyle,
  disabled = false,
}: CombatWeaponBarProps) {
  useEffect(() => {
    if (disabled || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey || isEditableElement(event.target)) {
        return;
      }
      if (event.key === '1') {
        onSelectStyle('unarmed');
      } else if (event.key === '2') {
        onSelectStyle('sword');
      } else if (event.key === '3') {
        onSelectStyle('bow');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, onSelectStyle]);

  return (
    <HStack
      role="toolbar"
      aria-label="Combat weapons"
      pointerEvents="auto"
      gap={1}
      p={1}
      borderRadius="full"
      bg="rgba(18, 19, 21, 0.86)"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
      backdropFilter="blur(10px)"
    >
      {WEAPON_STYLES.map((style) => {
        const isActive = activeStyle === style;
        const label = COMBAT_WEAPON_PROFILES[style].label;
        const shortcut = STYLE_SHORTCUTS[style];
        return (
          <Button
            key={style}
            size="xs"
            minH="30px"
            px={2.5}
            borderRadius="full"
            variant="plain"
            bg={isActive ? 'banner.500' : 'transparent'}
            borderWidth="1px"
            borderColor={isActive ? 'banner.400' : 'transparent'}
            color={isActive ? 'stone.900' : 'stone.200'}
            _hover={{
              bg: isActive ? 'banner.400' : 'whiteAlpha.150',
              color: isActive ? 'stone.900' : 'stone.50',
            }}
            aria-pressed={isActive}
            aria-label={`${label} [${shortcut}]`}
            disabled={disabled}
            onClick={() => onSelectStyle(style)}
          >
            <Text as="span" fontSize="10px" fontFamily="mono" opacity={0.75}>
              {shortcut}
            </Text>
            {renderStyleIcon(style)}
            <Text as="span" fontSize="xs" fontWeight={isActive ? '700' : '500'}>
              {label}
            </Text>
          </Button>
        );
      })}
    </HStack>
  );
}
