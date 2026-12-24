import { Flex } from '@chakra-ui/react';
import type { ReactNode } from 'react';

export interface HudLayoutProps {
  /** Standings, tournament scores, place badge, or elapsed timer — consistently top-left. */
  topLeft?: ReactNode;
  /** Primary round clock and player/lap/progress objective — consistently top-center. */
  topCenter?: ReactNode;
  /** Personal tactical HUD (points/buffs, minimap/items) — top-right (below Pause on mobile). */
  topRight?: ReactNode;
  /** Centered full-screen alerts/banners (e.g. FINAL LAP, WRONG WAY). */
  children?: ReactNode;
}

/**
 * Shared 3-zone overlay layout for every minigame HUD:
 * - top-left: consistent column for tournament standings + game score/progress/rank
 * - top-center: round clock & primary objective
 * - top-right: personal tactical HUD (shifts below Pause button on mobile)
 */
export function HudLayout({ topLeft, topCenter, topRight, children }: HudLayoutProps) {
  return (
    <>
      {topLeft ? (
        <Flex
          position="absolute"
          top="3"
          left="3"
          direction="column"
          align="flex-start"
          gap="2"
          pointerEvents="none"
          data-testid="hud-top-left"
        >
          {topLeft}
        </Flex>
      ) : null}

      {topCenter ? (
        <Flex
          position="absolute"
          top="3"
          left="50%"
          transform="translateX(-50%)"
          direction="column"
          align="center"
          gap="1"
          pointerEvents="none"
          data-testid="hud-top-center"
        >
          {topCenter}
        </Flex>
      ) : null}

      {topRight ? (
        <Flex
          position="absolute"
          top={{ base: '72px', md: '3' }}
          right="3"
          direction="column"
          align="flex-end"
          gap="1.5"
          pointerEvents="none"
          data-testid="hud-top-right"
        >
          {topRight}
        </Flex>
      ) : null}

      {children}
    </>
  );
}
