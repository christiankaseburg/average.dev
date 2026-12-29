import { Box, Flex, HStack } from '@chakra-ui/react';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { PalisadeButton } from './PalisadeButton';
import {
  HangingBannerRibbonSvg,
  LaurelBranchSvg,
} from './PalisadeIcons';
import { PalisadeThemeToggle } from './PalisadeThemeToggle';

export interface PalisadeHeaderBarProps {
  title?: string;
  centerSlot?: ReactNode;
  backLabel?: string;
  rightExtraSlot?: ReactNode;
  showBanners?: boolean;
  showThemeToggle?: boolean;
  onBack?: () => void;
}

/**
 * Shared top chrome bar with optional Back to Menu plaque, centered carved title
 * ribbon with olive laurels, optional hanging banners, right-side status slot,
 * and quick Light/Dark toggle.
 */
export function PalisadeHeaderBar({
  title,
  centerSlot,
  backLabel = 'Back to Menu',
  rightExtraSlot,
  showBanners = false,
  showThemeToggle = false,
  onBack,
}: PalisadeHeaderBarProps) {
  return (
    <Flex
      as="header"
      w="full"
      align="center"
      justify="space-between"
      gap={3}
      flexWrap="wrap"
      pt="max(0.75rem, env(safe-area-inset-top, 0px))"
      pb={2}
    >
      {/* Left slot */}
      <Box flex={{ base: 'none', md: '1' }} display="flex" justifyContent="flex-start">
        {onBack && (
          <PalisadeButton
            size="sm"
            variant="stone"
            px={3.5}
            onClick={onBack}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {backLabel}
          </PalisadeButton>
        )}
      </Box>

      {/* Center plaque or crest */}
      <Flex
        justify="center"
        align="center"
        order={{ base: 3, md: 2 }}
        w={{ base: '100%', md: 'auto' }}
      >
        {centerSlot ??
          (title ? (
            <Box position="relative" display="inline-flex" alignItems="center">
              {showBanners && (
                <>
                  <Box
                    aria-hidden="true"
                    position="absolute"
                    left="-10px"
                    top="10px"
                    zIndex={0}
                    pointerEvents="none"
                    display={{ base: 'none', sm: 'block' }}
                  >
                    <HangingBannerRibbonSvg side="left" />
                  </Box>
                  <Box
                    aria-hidden="true"
                    position="absolute"
                    right="-10px"
                    top="10px"
                    zIndex={0}
                    pointerEvents="none"
                    display={{ base: 'none', sm: 'block' }}
                  >
                    <HangingBannerRibbonSvg side="right" />
                  </Box>
                </>
              )}
              <Flex
                position="relative"
                zIndex={1}
                align="center"
                gap={2.5}
                px={{ base: 5, md: 8 }}
                py={{ base: 2, md: 2.5 }}
                borderRadius="xl"
                bg="var(--palisade-panel-bg-strong)"
                borderWidth="3px"
                borderColor="var(--palisade-panel-border-strong)"
                boxShadow="0 10px 24px rgba(0, 0, 0, 0.3), inset 0 0 0 3px var(--palisade-panel-frame-inner), inset 0 1px 0 var(--palisade-panel-highlight)"
              >
                <Box color="var(--palisade-gold-bottom)" display="inline-flex">
                  <LaurelBranchSvg />
                </Box>
                <Box
                  as="h1"
                  fontFamily="heading"
                  fontWeight="800"
                  fontSize={{ base: 'lg', md: '2xl' }}
                  letterSpacing="0.1em"
                  textTransform="uppercase"
                  color="var(--palisade-heading)"
                  lineHeight="1.1"
                  m={0}
                >
                  {title}
                </Box>
                <Box color="var(--palisade-gold-bottom)" display="inline-flex">
                  <LaurelBranchSvg flip />
                </Box>
              </Flex>
            </Box>
          ) : null)}
      </Flex>

      {/* Right slot — leaves breathing room for far-right fixed theme toggle */}
      <HStack
        flex={{ base: 'none', md: '1' }}
        justify="flex-end"
        gap={2}
        order={{ base: 2, md: 3 }}
        flexWrap="wrap"
        pr={showThemeToggle ? 0 : { base: '76px', xl: '44px' }}
      >
        {rightExtraSlot}
        {showThemeToggle && <PalisadeThemeToggle />}
      </HStack>
    </Flex>
  );
}
