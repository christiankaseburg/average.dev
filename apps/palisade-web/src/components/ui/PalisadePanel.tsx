import { Box, Flex, Text, type BoxProps } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { useThemePreference } from '../../context/ThemeContext';
import {
  HangingBannerRibbonSvg,
  LaurelBranchSvg,
  StoneCornerMedallionSvg,
  type StoneCornerVariant,
} from './PalisadeIcons';

export type PalisadePanelVariant = 'stone' | 'timber' | 'hud' | 'studio';

export interface PalisadePanelProps extends Omit<BoxProps, 'title'> {
  children: ReactNode;
  title?: string;
  variant?: PalisadePanelVariant;
  cornerStyle?: StoneCornerVariant | 'none';
  showBanners?: boolean;
  topRightSlot?: ReactNode;
  showMeander?: boolean;
  showLaurels?: boolean;
  showRivets?: boolean;
}

function getDefaultCornerStyle(
  variant: PalisadePanelVariant
): StoneCornerVariant | 'none' {
  switch (variant) {
    case 'studio':
      return 'filigree';
    case 'timber':
      return 'stud';
    case 'hud':
      return 'none';
    case 'stone':
    default:
      return 'laurel';
  }
}

function getPanelStyles(variant: PalisadePanelVariant) {
  switch (variant) {
    case 'timber':
      return {
        borderRadius: 'xl',
        borderWidth: '2.5px',
        bg: 'linear-gradient(180deg, var(--palisade-timber-top) 0%, var(--palisade-timber-bottom) 100%)',
        borderColor: 'var(--palisade-timber-border)',
        color: '#f7efe0',
        boxShadow:
          '0 14px 32px -12px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 224, 178, 0.28), inset 0 0 0 3px rgba(67, 39, 17, 0.45)',
      };
    case 'hud':
      return {
        borderRadius: 'xl',
        borderWidth: '2px',
        bg: 'var(--palisade-hud-bg)',
        borderColor: 'var(--palisade-hud-border)',
        color: 'var(--palisade-text)',
        backdropFilter: 'blur(10px)',
        boxShadow:
          '0 10px 28px -10px rgba(0, 0, 0, 0.45), inset 0 1px 0 var(--palisade-panel-highlight)',
      };
    case 'studio':
      return {
        borderRadius: 'xl',
        borderWidth: '2px',
        bg: 'var(--palisade-panel-bg-strong)',
        borderColor: 'var(--palisade-panel-border)',
        color: 'var(--palisade-text)',
        boxShadow:
          'var(--palisade-panel-shadow), inset 0 0 0 3px var(--palisade-panel-frame-inner)',
      };
    case 'stone':
    default:
      return {
        borderRadius: '2xl',
        borderWidth: '3px',
        bg: 'var(--palisade-panel-bg)',
        borderColor: 'var(--palisade-panel-border-strong)',
        color: 'var(--palisade-text)',
        backdropFilter: 'blur(8px)',
        boxShadow:
          'var(--palisade-panel-shadow), inset 0 0 0 4px var(--palisade-panel-frame-inner), inset 0 2px 0 var(--palisade-panel-highlight)',
      };
  }
}

/**
 * Carved limestone (light mode) / slate basalt (dark mode) tablet container
 * with rounded friendly bevel frames, ornate corner medallions, optional hanging
 * blue/gold banners, Greek-key meander top frieze, olive laurel title plaque,
 * and an optional top-right status badge slot.
 */
export function PalisadePanel({
  children,
  title,
  variant = 'stone',
  cornerStyle,
  showBanners = false,
  topRightSlot,
  showMeander = false,
  showLaurels = false,
  showRivets = true,
  ...rest
}: PalisadePanelProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';
  const styles = getPanelStyles(variant);
  const resolvedCornerStyle = cornerStyle ?? getDefaultCornerStyle(variant);
  const showOrnaments = showRivets && resolvedCornerStyle !== 'none';
  const cornerOffset = resolvedCornerStyle === 'filigree' ? '-4px' : '-7px';

  return (
    <Box position="relative" {...styles} {...rest}>
      {/* Optional hanging blue & gold ribbons tucked inside upper edges */}
      {showBanners && (
        <>
          <Box
            aria-hidden="true"
            position="absolute"
            top="2px"
            left="16px"
            zIndex={2}
            pointerEvents="none"
            display={{ base: 'none', sm: 'block' }}
          >
            <HangingBannerRibbonSvg side="left" />
          </Box>
          <Box
            aria-hidden="true"
            position="absolute"
            top="2px"
            right="16px"
            zIndex={2}
            pointerEvents="none"
            display={{ base: 'none', sm: 'block' }}
          >
            <HangingBannerRibbonSvg side="right" />
          </Box>
        </>
      )}

      {/* Sculpted corner medallions */}
      {showOrnaments && (
        <>
          <Box
            aria-hidden="true"
            position="absolute"
            top={cornerOffset}
            left={cornerOffset}
            zIndex={3}
            pointerEvents="none"
          >
            <StoneCornerMedallionSvg
              corner="tl"
              variant={resolvedCornerStyle}
              isDark={isDark}
            />
          </Box>
          <Box
            aria-hidden="true"
            position="absolute"
            top={cornerOffset}
            right={cornerOffset}
            zIndex={3}
            pointerEvents="none"
          >
            <StoneCornerMedallionSvg
              corner="tr"
              variant={resolvedCornerStyle}
              isDark={isDark}
            />
          </Box>
          <Box
            aria-hidden="true"
            position="absolute"
            bottom={cornerOffset}
            left={cornerOffset}
            zIndex={3}
            pointerEvents="none"
          >
            <StoneCornerMedallionSvg
              corner="bl"
              variant={resolvedCornerStyle}
              isDark={isDark}
            />
          </Box>
          <Box
            aria-hidden="true"
            position="absolute"
            bottom={cornerOffset}
            right={cornerOffset}
            zIndex={3}
            pointerEvents="none"
          >
            <StoneCornerMedallionSvg
              corner="br"
              variant={resolvedCornerStyle}
              isDark={isDark}
            />
          </Box>
        </>
      )}

      {title && (
        <Flex
          justify="center"
          position="relative"
          mt="-26px"
          mb={showMeander ? 1.5 : 2.5}
          px={4}
          zIndex={4}
          pointerEvents="none"
        >
          <Flex
            align="center"
            gap={1.5}
            px={{ base: 3.5, md: 4.5 }}
            py={1.5}
            borderRadius="lg"
            bg="var(--palisade-panel-bg-strong)"
            borderWidth="2.5px"
            borderColor="var(--palisade-panel-border-strong)"
            boxShadow="0 6px 14px rgba(0,0,0,0.28), inset 0 0 0 2px var(--palisade-panel-frame-inner), inset 0 1px 0 var(--palisade-panel-highlight)"
            maxW="100%"
          >
            {showLaurels && (
              <Box
                color="var(--palisade-gold-bottom)"
                display="inline-flex"
                flexShrink={0}
                transform="scale(0.84)"
              >
                <LaurelBranchSvg />
              </Box>
            )}
            <Text
              as="h2"
              fontFamily="heading"
              fontWeight="700"
              fontSize={{ base: 'xs', md: 'sm' }}
              letterSpacing="0.08em"
              textTransform="uppercase"
              color="var(--palisade-heading)"
              whiteSpace="nowrap"
            >
              {title}
            </Text>
            {showLaurels && (
              <Box
                color="var(--palisade-gold-bottom)"
                display="inline-flex"
                flexShrink={0}
                transform="scale(0.84)"
              >
                <LaurelBranchSvg flip />
              </Box>
            )}
          </Flex>
        </Flex>
      )}

      {topRightSlot && (
        <Flex
          position={{ base: 'static', md: 'absolute' }}
          top={{ md: '14px' }}
          right={{ md: showBanners ? '44px' : '30px' }}
          zIndex={5}
          justify="flex-end"
          mb={{ base: 2.5, md: 0 }}
        >
          {topRightSlot}
        </Flex>
      )}

      {showMeander && (
        <Box
          aria-hidden="true"
          className="palisade-meander-bar"
          mb={2.5}
          px={6}
        />
      )}

      {children}
    </Box>
  );
}
