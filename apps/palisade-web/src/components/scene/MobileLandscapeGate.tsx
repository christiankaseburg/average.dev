import { Flex, Stack, Text } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { PalisadeBackdrop, PalisadeButton, PalisadePanel } from '../ui';

function isMobilePortraitViewport(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const isSmallScreen = window.innerWidth <= 900;
  const isPortrait = window.innerHeight > window.innerWidth;
  return isPortrait && (coarsePointer || isSmallScreen);
}

export interface MobileLandscapeGateProps {
  active?: boolean;
}

/**
 * Enforces landscape orientation during active mobile gameplay so players
 * receive full horizontal screen real estate for controls and 3D viewports.
 */
export function MobileLandscapeGate({ active = true }: MobileLandscapeGateProps) {
  const [needsRotate, setNeedsRotate] = useState<boolean>(() =>
    active ? isMobilePortraitViewport() : false
  );

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      setNeedsRotate(false);
      return;
    }

    const evaluate = (): void => {
      setNeedsRotate(isMobilePortraitViewport());
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
    };
  }, [active]);

  const handleLockLandscape = async (): Promise<void> => {
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // Fullscreen may be unavailable or denied on iOS Safari.
    }
    try {
      const orientationApi = window.screen?.orientation as
        | (ScreenOrientation & {
            lock?: (orientation: 'landscape') => Promise<void>;
          })
        | undefined;
      await orientationApi?.lock?.('landscape');
    } catch {
      // Orientation lock is unsupported in some browsers; user can rotate physically.
    }
  };

  if (!active || !needsRotate) {
    return null;
  }

  return (
    <Flex
      role="dialog"
      aria-modal="true"
      aria-label="Rotate device to landscape"
      position="fixed"
      inset={0}
      zIndex={100}
      align="center"
      justify="center"
      p={4}
    >
      <PalisadeBackdrop showSideFlames={true} scrimOpacity={0.35}>
        <Flex minH="100dvh" w="full" align="center" justify="center" p={5}>
          <PalisadePanel
            variant="stone"
            title="Rotate Device"
            showLaurels={true}
            maxW="360px"
            w="full"
            p={5}
            textAlign="center"
          >
            <Stack align="center" gap={4}>
              {/* Animated phone rotation SVG */}
              <Flex
                w="76px"
                h="76px"
                align="center"
                justify="center"
                borderRadius="full"
                bg="var(--palisade-panel-recessed)"
                borderWidth="2px"
                borderColor="var(--palisade-gold-bottom)"
                color="var(--palisade-heading-accent)"
              >
                <svg
                  width="42"
                  height="42"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="palisade-rotate-anim"
                  aria-hidden="true"
                >
                  <rect
                    x="7"
                    y="3"
                    width="10"
                    height="18"
                    rx="2"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    fill="currentColor"
                    fillOpacity="0.16"
                  />
                  <line
                    x1="10"
                    y1="17.5"
                    x2="14"
                    y2="17.5"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </svg>
              </Flex>

              <Text fontSize="sm" color="var(--palisade-text)" lineHeight="1.5">
                Please turn your phone sideways to play Palisade in landscape mode for full
                visibility and combat controls.
              </Text>

              <PalisadeButton
                type="button"
                variant="gold"
                size="sm"
                w="full"
                h="auto"
                minH="44px"
                py={2.5}
                px={4}
                fontSize="xs"
                letterSpacing="0.06em"
                whiteSpace="normal"
                onClick={() => void handleLockLandscape()}
              >
                Enter Landscape Fullscreen
              </PalisadeButton>
            </Stack>
          </PalisadePanel>
        </Flex>
      </PalisadeBackdrop>
    </Flex>
  );
}
