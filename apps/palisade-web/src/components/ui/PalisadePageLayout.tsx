import { Box, Stack } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { PalisadeBackdrop } from './PalisadeBackdrop';
import { PalisadeHeaderBar } from './PalisadeHeaderBar';

export interface PalisadePageLayoutProps {
  subtitle?: string;
  crestSize?: 'sm' | 'md' | 'lg';
  backLabel?: string;
  onBack?: () => void;
  rightExtraSlot?: ReactNode;
  showThemeToggle?: boolean;
  contentMaxW?: string | Record<string, string>;
  withBackdrop?: boolean;
  scrimOpacity?: number;
  children: ReactNode;
}

/**
 * Shared page template for menu and lobby screens (Home, Find Games, Settings,
 * Customize Character, and Game Lobby). Renders the consistent header bar with
 * non-fixed top-right theme toggle and centered PALISADE crest + subtitle pill.
 */
export function PalisadePageLayout({
  subtitle,
  crestSize = 'md',
  backLabel = 'Back to Menu',
  onBack,
  rightExtraSlot,
  showThemeToggle = true,
  contentMaxW = 'full',
  withBackdrop = false,
  scrimOpacity = 0.22,
  children,
}: PalisadePageLayoutProps) {
  const inner = (
    <Stack gap={{ base: 4, md: 5 }} w="full" maxW="7xl" mx="auto" flex="1">
      <PalisadeHeaderBar
        backLabel={backLabel}
        crestSize={crestSize}
        rightExtraSlot={rightExtraSlot}
        showThemeToggle={showThemeToggle}
        subtitle={subtitle}
        onBack={onBack}
      />

      <Box
        w="full"
        maxW={contentMaxW}
        mx="auto"
        flex="1"
        display="flex"
        flexDirection="column"
      >
        {children}
      </Box>
    </Stack>
  );

  if (!withBackdrop) {
    return inner;
  }

  return (
    <PalisadeBackdrop showSideFlames={true} scrimOpacity={scrimOpacity}>
      <Box
        as="main"
        w="full"
        minH="100dvh"
        px={{ base: 3, sm: 4, md: 6 }}
        pt="max(0.75rem, env(safe-area-inset-top, 0px))"
        pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
        pl="max(0.75rem, env(safe-area-inset-left, 0px))"
        pr="max(0.75rem, env(safe-area-inset-right, 0px))"
        display="flex"
        flexDirection="column"
      >
        {inner}
      </Box>
    </PalisadeBackdrop>
  );
}
