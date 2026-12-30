import { Box, Flex, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { useThemePreference } from '../../context/ThemeContext';
import { LaurelBranchSvg, StoneCornerMedallionSvg } from './icons';

export interface OrnateModalFrameProps {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  zIndex?: number;
  maxW?: string;
  backdropBg?: string;
  laurelColor?: string;
  frameBg?: string;
  frameBorderColor?: string;
  frameShadow?: string;
  plaqueTitle?: string;
  plaqueAs?: 'h1' | 'h2' | 'p';
  plaqueId?: string;
  plaqueBg?: string;
  plaqueBorderColor?: string;
  plaqueColor?: string;
  frameClassName?: string;
  children: ReactNode;
  topDecoration?: ReactNode;
  sideRails?: ReactNode;
}

/**
 * Shared carved timber/stone modal backdrop with top laurel crown, 4 Greek-key
 * meander corner medallions, and floating plaque title. Reused by GamePauseMenu,
 * EliminatedOverlay, and MatchOutcomeOverlay.
 */
export function OrnateModalFrame({
  ariaLabel,
  ariaLabelledBy,
  zIndex = 55,
  maxW = '380px',
  backdropBg = 'rgba(10, 12, 16, 0.68)',
  laurelColor = '#e5a93c',
  frameBg,
  frameBorderColor = '#7c5b37',
  frameShadow = '0 24px 60px rgba(0, 0, 0, 0.72), inset 0 0 0 2px rgba(217, 173, 102, 0.24)',
  plaqueTitle,
  plaqueAs = 'p',
  plaqueId,
  plaqueBg = 'linear-gradient(180deg, #f1e6d2 0%, #cbb896 100%)',
  plaqueBorderColor = '#7b6140',
  plaqueColor = '#5c3c12',
  frameClassName,
  children,
  sideRails,
}: OrnateModalFrameProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';
  const resolvedFrameBg =
    frameBg ??
    (isDark
      ? 'linear-gradient(180deg, #332920 0%, #201913 100%)'
      : 'linear-gradient(180deg, #5c4632 0%, #3d2e20 100%)');

  return (
    <Flex
      align="flex-start"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-modal="true"
      backdropFilter="blur(5px)"
      bg={backdropBg}
      inset={0}
      justify="center"
      overflowY="auto"
      overscrollBehavior="contain"
      pb="max(1.25rem, env(safe-area-inset-bottom, 0px))"
      pl="max(1rem, env(safe-area-inset-left, 0px))"
      position="fixed"
      pr="max(1rem, env(safe-area-inset-right, 0px))"
      pt="max(1.25rem, env(safe-area-inset-top, 0px))"
      role="dialog"
      zIndex={zIndex}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Box my="auto" position="relative" w="full" maxW={maxW}>
        <Flex
          justify="center"
          mb="-8px"
          pointerEvents="none"
          position="relative"
          zIndex={3}
        >
          <Box
            color={laurelColor}
            display="inline-flex"
            filter="drop-shadow(0 2px 4px rgba(0,0,0,0.55))"
            gap={1}
          >
            <Box transform="rotate(-12deg)">
              <LaurelBranchSvg />
            </Box>
            <Box transform="rotate(12deg)">
              <LaurelBranchSvg flip />
            </Box>
          </Box>
        </Flex>

        <Box
          bg={resolvedFrameBg}
          borderColor={frameBorderColor}
          borderRadius="xl"
          borderWidth="5px"
          boxShadow={frameShadow}
          className={frameClassName}
          pb={5}
          position="relative"
          pt={8}
          px={5}
        >
          <Box
            aria-hidden="true"
            left="-10px"
            pointerEvents="none"
            position="absolute"
            top="-10px"
            zIndex={4}
          >
            <StoneCornerMedallionSvg corner="tl" isDark={isDark} variant="meander" />
          </Box>
          <Box
            aria-hidden="true"
            pointerEvents="none"
            position="absolute"
            right="-10px"
            top="-10px"
            zIndex={4}
          >
            <StoneCornerMedallionSvg corner="tr" isDark={isDark} variant="meander" />
          </Box>
          <Box
            aria-hidden="true"
            bottom="-10px"
            left="-10px"
            pointerEvents="none"
            position="absolute"
            zIndex={4}
          >
            <StoneCornerMedallionSvg corner="bl" isDark={isDark} variant="meander" />
          </Box>
          <Box
            aria-hidden="true"
            bottom="-10px"
            pointerEvents="none"
            position="absolute"
            right="-10px"
            zIndex={4}
          >
            <StoneCornerMedallionSvg corner="br" isDark={isDark} variant="meander" />
          </Box>

          {sideRails}

          {plaqueTitle && (
            <Flex
              justify="center"
              left={0}
              pointerEvents="none"
              position="absolute"
              right={0}
              top="-20px"
              zIndex={5}
            >
              <Box
                bg={plaqueBg}
                borderColor={plaqueBorderColor}
                borderRadius="lg"
                borderWidth="2.5px"
                boxShadow="0 6px 16px rgba(0, 0, 0, 0.48)"
                px={6}
                py={1}
              >
                <Text
                  as={plaqueAs}
                  color={plaqueColor}
                  fontFamily="heading"
                  fontSize="xs"
                  fontWeight="900"
                  id={plaqueId}
                  letterSpacing="0.15em"
                  textTransform="uppercase"
                  whiteSpace="nowrap"
                >
                  {plaqueTitle}
                </Text>
              </Box>
            </Flex>
          )}

          {children}
        </Box>
      </Box>
    </Flex>
  );
}
