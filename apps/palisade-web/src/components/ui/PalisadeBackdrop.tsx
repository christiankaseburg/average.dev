import { Box } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { useThemePreference } from '../../context/ThemeContext';

export interface PalisadeBackdropProps {
  children: ReactNode;
  showSideFlames?: boolean;
  scrimOpacity?: number;
}

function SideEmberGlow({ side }: { side: 'left' | 'right' }) {
  return (
    <Box
      aria-hidden="true"
      className="palisade-ember-halo"
      position="fixed"
      bottom={{ base: '8%', md: '14%' }}
      left={side === 'left' ? '-8%' : undefined}
      right={side === 'right' ? '-8%' : undefined}
      w={{ base: '180px', md: '340px' }}
      h={{ base: '220px', md: '360px' }}
      pointerEvents="none"
      zIndex={1}
      borderRadius="full"
      bg="radial-gradient(circle, rgba(255, 148, 38, 0.28) 0%, rgba(220, 78, 18, 0.12) 45%, transparent 72%)"
    />
  );
}

/**
 * Full-bleed scenic Palisade background supporting instant Light/Dark switching
 * and warm animated edge firelight glow in Dark Mode.
 */
export function PalisadeBackdrop({
  children,
  showSideFlames = true,
  scrimOpacity = 0.22,
}: PalisadeBackdropProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';
  const bgImage = isDark
    ? '/assets/ui/palisade-bg-dark.webp'
    : '/assets/ui/palisade-bg-light.webp';

  return (
    <Box
      position="relative"
      minH="100dvh"
      w="100%"
      bg="var(--palisade-bg)"
      color="var(--palisade-text)"
      overflowX="hidden"
    >
      {/* Scenic backdrop layer */}
      <Box
        aria-hidden="true"
        position="fixed"
        inset={0}
        zIndex={0}
        bgImage={`url('${bgImage}')`}
        bgSize="cover"
        bgPos="center"
        bgRepeat="no-repeat"
        transition="background-image 220ms ease"
      />
      {/* Subtle readability scrim */}
      <Box
        aria-hidden="true"
        position="fixed"
        inset={0}
        zIndex={0}
        pointerEvents="none"
        bg={
          isDark
            ? `linear-gradient(180deg, rgba(10, 15, 26, ${scrimOpacity + 0.16}) 0%, rgba(10, 15, 26, ${scrimOpacity}) 45%, rgba(10, 15, 26, ${scrimOpacity + 0.28}) 100%)`
            : `linear-gradient(180deg, rgba(244, 236, 218, ${scrimOpacity * 0.4}) 0%, rgba(244, 236, 218, ${scrimOpacity * 0.2}) 50%, rgba(56, 42, 24, ${scrimOpacity * 0.55}) 100%)`
        }
      />

      {/* Ambient warm firelight halos flanking dark mode (never float over mobile crops) */}
      {isDark && showSideFlames && (
        <>
          <SideEmberGlow side="left" />
          <SideEmberGlow side="right" />
        </>
      )}

      {/* Foreground content */}
      <Box position="relative" zIndex={2} minH="100dvh" w="100%">
        {children}
      </Box>
    </Box>
  );
}
