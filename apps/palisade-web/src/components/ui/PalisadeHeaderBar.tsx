import { Box, Grid, HStack } from '@chakra-ui/react';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { PalisadeButton } from './PalisadeButton';
import { PalisadeCrestLogo } from './PalisadeIcons';
import { PalisadeThemeToggle } from './PalisadeThemeToggle';

export interface PalisadeHeaderBarProps {
  title?: string;
  subtitle?: string;
  crestSize?: 'sm' | 'md' | 'lg';
  showCrest?: boolean;
  transitionName?: string;
  centerSlot?: ReactNode;
  backLabel?: string;
  rightExtraSlot?: ReactNode;
  showThemeToggle?: boolean;
  onBack?: () => void;
}

/**
 * Shared non-fixed 3-column header bar used across Home, Find Games, Settings,
 * Customize Character, and Game Lobby. Keeps the top-left Back button, centered
 * PALISADE crest + subtitle pill, and top-right theme toggle anchored in identical
 * coordinates across pages to prevent layout shift.
 */
export function PalisadeHeaderBar({
  title,
  subtitle,
  crestSize = 'md',
  showCrest = true,
  transitionName = 'palisade-crest',
  centerSlot,
  backLabel = 'Back to Menu',
  rightExtraSlot,
  showThemeToggle = true,
  onBack,
}: PalisadeHeaderBarProps) {
  const resolvedSubtitle = subtitle ?? title;

  return (
    <Grid
      as="header"
      w="full"
      templateColumns={{ base: '1fr auto', md: '1fr auto 1fr' }}
      alignItems="start"
      gap={3}
      pt={1}
      pb={2}
    >
      {/* Left slot */}
      <Box
        gridColumn="1"
        gridRow="1"
        display="flex"
        justifyContent="flex-start"
        alignItems="center"
        minH="40px"
      >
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

      {/* Center crest & subtitle pill */}
      <Box
        gridColumn={{ base: '1 / -1', md: '2' }}
        gridRow={{ base: '2', md: '1' }}
        justifySelf="center"
        display="flex"
        justifyContent="center"
        alignItems="center"
        textAlign="center"
        minH={crestSize === 'lg' ? undefined : '82px'}
      >
        {centerSlot ??
          (showCrest ? (
            <PalisadeCrestLogo
              size={crestSize}
              subtitle={resolvedSubtitle}
              transitionName={transitionName}
            />
          ) : null)}
      </Box>

      {/* Right slot — scrolls naturally with the page (not fixed) */}
      <HStack
        gridColumn={{ base: '2', md: '3' }}
        gridRow="1"
        justifySelf="end"
        justify="flex-end"
        align="center"
        gap={2}
        minH="40px"
        flexWrap="wrap"
      >
        {rightExtraSlot}
        {showThemeToggle && (
          <Box className="palisade-theme-toggle-slot">
            <PalisadeThemeToggle />
          </Box>
        )}
      </HStack>
    </Grid>
  );
}
