import { Box, Flex, Stack, Text } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { PalisadeBackdrop, PalisadeCrestLogo, PalisadeThemeToggle } from '../ui';

const LOADING_TIPS: readonly string[] = [
  'Upgrade palisade walls and station archers on towers to repel mythical beasts.',
  'Press B during gameplay to enter Build Mode and drag straight or L-shaped walls.',
  'Switch between 3/4 View and 3rd Person camera modes using the top-right toggle.',
  'Press E near wooden gates to open or close passages for your party.',
  'Press M to expand or collapse the live minimap radar.',
  'Right-click any structure you built while in Build Mode to dismantle it.',
];

export interface PalisadeSplashScreenProps {
  statusText?: string;
  progressPercent?: number;
  tip?: string;
  showThemeToggle?: boolean;
}

/**
 * Full-screen Palisade gate loader displayed while connecting to rooms,
 * preloading 3D assets, or initializing application routes.
 */
export function PalisadeSplashScreen({
  statusText = 'Loading Assets...',
  progressPercent = 0,
  tip,
  showThemeToggle = false,
}: PalisadeSplashScreenProps) {
  const [tipIndex, setTipIndex] = useState(0);
  const clamped = Math.max(0, Math.min(100, Math.round(progressPercent)));

  useEffect(() => {
    if (tip) {
      return;
    }
    const timer = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % LOADING_TIPS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [tip]);

  const activeTip = tip ?? LOADING_TIPS[tipIndex];

  return (
    <PalisadeBackdrop showSideFlames={true} scrimOpacity={0.14}>
      <Flex
        direction="column"
        justify="space-between"
        align="center"
        minH="100dvh"
        w="full"
        px={{ base: 4, md: 8 }}
        pt="max(1.25rem, env(safe-area-inset-top, 0px))"
        pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
      >
        <Box w="full" minH="40px">
          {showThemeToggle && (
            <Box
              position="fixed"
              top="max(0.85rem, env(safe-area-inset-top, 0px))"
              right="max(1rem, env(safe-area-inset-right, 0px))"
              zIndex={45}
            >
              <PalisadeThemeToggle />
            </Box>
          )}
        </Box>

        <Box mt={{ base: '-2rem', md: '-4rem' }} textAlign="center">
          <PalisadeCrestLogo asHeading={false} size="lg" />
        </Box>

        <Stack w="full" maxW="720px" gap={2.5} align="center">
          <Flex
            w="full"
            justify="center"
            align="baseline"
            gap={3}
            px={2}
            flexWrap="wrap"
          >
            <Text
              fontFamily="heading"
              fontSize={{ base: 'sm', md: 'md' }}
              fontWeight="700"
              letterSpacing="0.08em"
              color="#fff6e3"
              textShadow="0 2px 6px rgba(0, 0, 0, 0.85)"
            >
              {statusText}
            </Text>
            <Text
              fontFamily="heading"
              fontSize={{ base: 'sm', md: 'md' }}
              fontWeight="800"
              fontVariantNumeric="tabular-nums"
              color="#f6cc68"
              textShadow="0 2px 6px rgba(0, 0, 0, 0.85)"
            >
              {clamped}%
            </Text>
          </Flex>

          {/* Greek-key end-capped carved progress bar */}
          <Flex
            align="center"
            w="full"
            p="4px"
            borderRadius="md"
            bg="rgba(25, 22, 18, 0.86)"
            borderWidth="2px"
            borderColor="#9e8762"
            boxShadow="0 10px 26px rgba(0, 0, 0, 0.55)"
          >
            <Box
              aria-hidden="true"
              w="20px"
              h="20px"
              flexShrink={0}
              borderRadius="sm"
              bg="#352f27"
              borderWidth="1px"
              borderColor="#b99c6d"
              display="flex"
              alignItems="center"
              justifyContent="center"
              color="#e3c07d"
              fontSize="10px"
              fontWeight="900"
            >
              回
            </Box>

            <Box
              role="progressbar"
              aria-label="Game asset loading progress"
              aria-valuenow={clamped}
              aria-valuemin={0}
              aria-valuemax={100}
              flex="1"
              h="18px"
              mx={1.5}
              borderRadius="sm"
              bg="rgba(12, 10, 8, 0.8)"
              borderWidth="1px"
              borderColor="rgba(185, 156, 109, 0.5)"
              overflow="hidden"
              position="relative"
            >
              <Box
                h="full"
                w={`${clamped}%`}
                bg="linear-gradient(90deg, #b86f12 0%, #f0b640 60%, #fff0a8 100%)"
                boxShadow="0 0 18px rgba(246, 204, 104, 0.72)"
                transition="width 180ms ease"
              />
            </Box>

            <Box
              aria-hidden="true"
              w="20px"
              h="20px"
              flexShrink={0}
              borderRadius="sm"
              bg="#352f27"
              borderWidth="1px"
              borderColor="#b99c6d"
              display="flex"
              alignItems="center"
              justifyContent="center"
              color="#e3c07d"
              fontSize="10px"
              fontWeight="900"
            >
              回
            </Box>
          </Flex>

          <Text
            fontSize={{ base: 'xs', md: 'sm' }}
            textAlign="center"
            color="#f5ecd8"
            textShadow="0 2px 6px rgba(0, 0, 0, 0.9)"
            px={3}
          >
            <Box as="strong" color="#f6cc68" letterSpacing="0.06em">
              TIP:
            </Box>{' '}
            {activeTip}
          </Text>
        </Stack>
      </Flex>
    </PalisadeBackdrop>
  );
}
