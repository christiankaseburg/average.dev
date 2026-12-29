import { Box, Flex, Text, chakra } from '@chakra-ui/react';
import { useThemePreference } from '../../context/ThemeContext';
import { CrescentMoonIcon, SunCrestIcon } from './PalisadeIcons';

export interface PalisadeThemeToggleProps {
  compact?: boolean;
  showLabel?: boolean;
}

/**
 * Engraved Sun/Moon quick theme switch.
 * By default renders the icon switch only with no "Theme" caption underneath.
 * When `showLabel` is true (e.g., Developer Studio sidebar), renders "Theme"
 * horizontally in front of the toggle inside a carved horizontal bar.
 */
export function PalisadeThemeToggle({
  compact = false,
  showLabel = false,
}: PalisadeThemeToggleProps) {
  const { resolvedTheme, toggleTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';
  const nextLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  const toggleButton = (
    <chakra.button
      type="button"
      aria-label={nextLabel}
      aria-pressed={isDark}
      title={nextLabel}
      position="relative"
      display="inline-flex"
      alignItems="center"
      justifyContent="space-between"
      flexShrink={0}
      w={compact ? '60px' : '68px'}
      h={compact ? '32px' : '36px'}
      px="6px"
      borderRadius="full"
      cursor="pointer"
      bg={
        isDark
          ? 'linear-gradient(180deg, #1b2434 0%, #101622 100%)'
          : 'linear-gradient(180deg, #ebe0ca 0%, #d4c19e 100%)'
      }
      borderWidth="2px"
      borderColor={isDark ? '#b9833b' : '#8a724d'}
      boxShadow={
        isDark
          ? '0 3px 12px rgba(0,0,0,0.45), inset 0 1px 3px rgba(0,0,0,0.6)'
          : '0 3px 10px rgba(42,33,23,0.22), inset 0 1px 2px rgba(255,255,255,0.6)'
      }
      _focusVisible={{
        outlineColor: 'banner.400',
        outlineWidth: '2px',
        outlineOffset: '2px',
      }}
      onClick={toggleTheme}
    >
      {/* Sliding golden/bronze thumb indicator */}
      <Box
        aria-hidden="true"
        position="absolute"
        top="3px"
        left="3px"
        w={compact ? '22px' : '26px'}
        h={compact ? '22px' : '26px'}
        borderRadius="full"
        bg={
          isDark
            ? 'linear-gradient(145deg, #3c4d66 0%, #242f40 100%)'
            : 'linear-gradient(145deg, #ffe285 0%, #d99326 100%)'
        }
        borderWidth="1.5px"
        borderColor={isDark ? '#8fa6c9' : '#8a560f'}
        boxShadow="0 2px 6px rgba(0,0,0,0.35)"
        transform={
          isDark ? `translateX(${compact ? '28px' : '32px'})` : 'translateX(0px)'
        }
        transition="transform 180ms ease, background 180ms ease"
      />

      <Flex
        position="relative"
        zIndex={1}
        align="center"
        justify="center"
        w={compact ? '20px' : '22px'}
        h={compact ? '20px' : '22px'}
        color={isDark ? '#6f7e94' : '#3a2206'}
      >
        <SunCrestIcon size={compact ? 13 : 15} />
      </Flex>
      <Flex
        position="relative"
        zIndex={1}
        align="center"
        justify="center"
        w={compact ? '20px' : '22px'}
        h={compact ? '20px' : '22px'}
        color={isDark ? '#f5cf6e' : '#7b6647'}
      >
        <CrescentMoonIcon size={compact ? 13 : 15} />
      </Flex>
    </chakra.button>
  );

  if (!showLabel) {
    return toggleButton;
  }

  return (
    <Flex
      align="center"
      justify="space-between"
      gap={3}
      w="full"
      px={3.5}
      py={2}
      borderRadius="lg"
      bg="var(--palisade-panel-recessed)"
      borderWidth="1.5px"
      borderColor="var(--palisade-panel-border)"
      boxShadow="inset 0 1px 0 var(--palisade-panel-highlight)"
    >
      <Text
        fontFamily="heading"
        fontSize="xs"
        fontWeight="700"
        letterSpacing="0.14em"
        textTransform="uppercase"
        color="var(--palisade-heading)"
      >
        Theme
      </Text>
      {toggleButton}
    </Flex>
  );
}
