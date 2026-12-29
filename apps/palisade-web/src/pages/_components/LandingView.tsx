import { Box, Flex, Stack, Text, chakra } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import {
  MenuAnvilIcon,
  MenuCharacterCrestIcon,
  MenuCompassIcon,
  MenuSettingsGearIcon,
  MenuSwordIcon,
  PalisadeCrestLogo,
} from '../../components/ui';
import { useThemePreference } from '../../context/ThemeContext';

export interface LandingViewProps {
  isStartingGame?: boolean;
  startError?: string;
  onStartGame: () => void;
  onFindGame: () => void;
  onCustomizeCharacter: () => void;
  onOpenDevStudio: () => void;
  onOpenSettings: () => void;
}

interface HomeMenuEntry {
  id: 'start' | 'find' | 'character' | 'studio' | 'settings';
  label: string;
  isPrimary?: boolean;
  icon: ReactNode;
  isLoading?: boolean;
  onClick: () => void;
}

/**
 * Home screen closely matching the Palisade reference artwork:
 * - Upper carved PALISADE crest with arched olive laurel wreaths
 * - Open sunlit/moonlit acropolis vista in the middle archway
 * - Sculpted limestone/slate-capped pedestal grounded in the lower archway
 *   with multi-tone faceted icons and glowing Start Game plaque.
 */
export function LandingView({
  isStartingGame = false,
  startError = '',
  onStartGame,
  onFindGame,
  onCustomizeCharacter,
  onOpenDevStudio,
  onOpenSettings,
}: LandingViewProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';

  const menuItems: HomeMenuEntry[] = [
    {
      id: 'start',
      label: 'Start Game',
      isPrimary: true,
      icon: <MenuSwordIcon size={28} />,
      isLoading: isStartingGame,
      onClick: onStartGame,
    },
    {
      id: 'find',
      label: 'Find Game',
      icon: <MenuCompassIcon size={26} />,
      onClick: onFindGame,
    },
    {
      id: 'character',
      label: 'Customize Character',
      icon: <MenuCharacterCrestIcon size={26} />,
      onClick: onCustomizeCharacter,
    },
    {
      id: 'studio',
      label: 'Developer Studio',
      icon: <MenuAnvilIcon size={26} />,
      onClick: onOpenDevStudio,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <MenuSettingsGearIcon size={26} />,
      onClick: onOpenSettings,
    },
  ];

  return (
    <Flex
      direction="column"
      align="center"
      justify="center"
      w="full"
      minH="calc(100dvh - 2.5rem)"
      pt={{ base: '2rem', md: '1.5rem' }}
      pb={{ base: '1.5rem', md: '2rem' }}
      gap={{ base: 6, md: 8 }}
    >
      {/* Centered Archway Crest */}
      <Box as="h1" m={0} textAlign="center">
        <PalisadeCrestLogo size="lg" />
      </Box>

      {/* Centered Sculpted Stone-Capped Menu Pedestal */}
      <Stack align="center" gap={3} w="full" maxW="356px">
        <Box position="relative" w="full">
          {/* Top projecting stone cornice cap */}
          <Box
            aria-hidden="true"
            h="16px"
            w="calc(100% + 14px)"
            ml="-7px"
            borderRadius="5px 5px 3px 3px"
            bg={
              isDark
                ? 'linear-gradient(180deg, #4b5566 0%, #2f3847 100%)'
                : 'linear-gradient(180deg, #f3ead8 0%, #d4c3a4 100%)'
            }
            borderWidth="2px"
            borderColor={isDark ? '#1a202a' : '#856e4d'}
            boxShadow={
              isDark
                ? '0 4px 10px rgba(0,0,0,0.65), inset 0 1px 0 rgba(180,198,225,0.22)'
                : '0 4px 10px rgba(42,33,23,0.35), inset 0 1px 0 rgba(255,252,244,0.9)'
            }
            position="relative"
            zIndex={2}
          />

          {/* Pedestal body (warm timber in light mode, carved slate in dark mode) */}
          <Stack
            gap={2.5}
            px={{ base: 3.5, sm: 4 }}
            py={{ base: 3.5, sm: 4 }}
            bg={
              isDark
                ? 'linear-gradient(180deg, #252d39 0%, #171d26 100%)'
                : 'linear-gradient(180deg, #916b44 0%, #68492b 100%)'
            }
            borderLeftWidth="3px"
            borderRightWidth="3px"
            borderColor={isDark ? '#151a23' : '#4a3119'}
            boxShadow={
              isDark
                ? '0 22px 46px rgba(0, 0, 0, 0.72), inset 0 0 18px rgba(0,0,0,0.4)'
                : '0 22px 44px rgba(32, 24, 14, 0.48), inset 0 0 16px rgba(52,32,14,0.35)'
            }
          >
            {menuItems.map((item) => {
              const primary = Boolean(item.isPrimary);
              const primaryBg = isDark
                ? 'linear-gradient(180deg, #9e5d14 0%, #693808 100%)'
                : 'linear-gradient(180deg, #f5be54 0%, #d48c20 100%)';
              const stoneBg = isDark
                ? 'linear-gradient(180deg, #3a4352 0%, #272f3c 100%)'
                : 'linear-gradient(180deg, #eee5d2 0%, #d5c4a6 100%)';

              return (
                <chakra.button
                  key={item.id}
                  type="button"
                  disabled={item.isLoading}
                  position="relative"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  w="full"
                  minH={primary ? '56px' : '50px'}
                  px="48px"
                  borderRadius="md"
                  cursor={item.isLoading ? 'wait' : 'pointer'}
                  bg={primary ? primaryBg : stoneBg}
                  borderWidth="2px"
                  borderColor={
                    primary
                      ? isDark
                        ? '#f5bd4d'
                        : '#8f590f'
                      : isDark
                        ? '#505c6f'
                        : '#8f7856'
                  }
                  color={
                    primary
                      ? isDark
                        ? '#fff6df'
                        : '#2a1804'
                      : isDark
                        ? '#f0ebe1'
                        : '#2a2015'
                  }
                  boxShadow={
                    primary
                      ? isDark
                        ? '0 0 22px rgba(245, 179, 66, 0.55), 0 4px 0 #3f2003, inset 0 0 0 2px rgba(255, 224, 145, 0.4)'
                        : '0 0 18px rgba(242, 184, 72, 0.52), 0 4px 0 #7c4b0b, inset 0 0 0 2px rgba(255, 244, 200, 0.55)'
                      : isDark
                        ? '0 4px 0 #141921, inset 0 1px 0 rgba(185, 200, 224, 0.2)'
                        : '0 4px 0 #7d6646, inset 0 1px 0 rgba(255, 252, 244, 0.8)'
                  }
                  fontFamily="heading"
                  fontSize={primary ? 'md' : 'sm'}
                  fontWeight="800"
                  letterSpacing="0.09em"
                  textTransform="uppercase"
                  transition="transform 120ms ease, filter 140ms ease, box-shadow 140ms ease"
                  _hover={{
                    filter: 'brightness(1.07)',
                    borderColor: '#f5be4f',
                  }}
                  _active={{
                    transform: 'translateY(2px)',
                  }}
                  _focusVisible={{
                    outlineColor: 'banner.400',
                    outlineWidth: '2px',
                    outlineOffset: '2px',
                  }}
                  onClick={item.onClick}
                >
                  {/* Left-aligned custom faceted icon */}
                  <Flex
                    position="absolute"
                    left="14px"
                    align="center"
                    justify="center"
                    w="30px"
                    h="30px"
                    aria-hidden="true"
                  >
                    {item.icon}
                  </Flex>
                  <span>{item.isLoading ? 'Starting…' : item.label}</span>
                </chakra.button>
              );
            })}
          </Stack>

          {/* Bottom projecting stone plinth */}
          <Box
            aria-hidden="true"
            h="16px"
            w="calc(100% + 14px)"
            ml="-7px"
            borderRadius="3px 3px 5px 5px"
            bg={
              isDark
                ? 'linear-gradient(180deg, #394252 0%, #232a35 100%)'
                : 'linear-gradient(180deg, #dfd0b6 0%, #baa683 100%)'
            }
            borderWidth="2px"
            borderColor={isDark ? '#141922' : '#735e40'}
            boxShadow="0 10px 24px rgba(0, 0, 0, 0.45)"
            position="relative"
            zIndex={2}
          />
        </Box>

        {startError && (
          <Box
            role="alert"
            w="full"
            px={4}
            py={2.5}
            borderRadius="lg"
            bg="rgba(163, 50, 41, 0.92)"
            borderWidth="1.5px"
            borderColor="#f49d95"
            boxShadow="0 8px 20px rgba(0, 0, 0, 0.35)"
          >
            <Text fontSize="xs" fontWeight="600" color="#fff5f3" textAlign="center">
              {startError}
            </Text>
          </Box>
        )}
      </Stack>
    </Flex>
  );
}
