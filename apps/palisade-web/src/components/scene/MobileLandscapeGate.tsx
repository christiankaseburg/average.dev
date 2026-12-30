import { Box, Flex, Stack, Text } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { useIsTouchDevice } from '../../hooks/useIsTouchDevice';
import { Backdrop, Button, Panel } from '../ui';

type FullscreenDocElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type LockableScreenOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape') => Promise<void>;
};

function isMobilePortraitViewport(coarsePointer: boolean): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const isSmallScreen = window.innerWidth <= 900;
  const isPortrait = window.innerHeight > window.innerWidth;
  return isPortrait && (coarsePointer || isSmallScreen);
}

function supportsOrientationLock(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const docEl = document.documentElement as FullscreenDocElement;
  const hasFullscreen =
    typeof docEl.requestFullscreen === 'function' ||
    typeof docEl.webkitRequestFullscreen === 'function';
  const orientationApi = window.screen?.orientation as LockableScreenOrientation | undefined;
  return hasFullscreen && typeof orientationApi?.lock === 'function';
}

export interface MobileLandscapeGateProps {
  active?: boolean;
}

/**
 * Prompts mobile players in portrait mode to rotate to landscape for full 3D visibility
 * and combat controls. Feature-detects Fullscreen + Screen Orientation Lock support and
 * provides clear fallback instructions plus a "Continue in Portrait" escape hatch so
 * browsers like iOS Safari never appear broken or soft-locked.
 */
export function MobileLandscapeGate({ active = true }: MobileLandscapeGateProps) {
  const isTouch = useIsTouchDevice();
  const [needsRotate, setNeedsRotate] = useState<boolean>(() =>
    active ? isMobilePortraitViewport(isTouch) : false
  );
  const [canLockLandscape, setCanLockLandscape] = useState<boolean>(() =>
    supportsOrientationLock()
  );
  const [isLocking, setIsLocking] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [dismissedInPortrait, setDismissedInPortrait] = useState<boolean>(false);

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      setNeedsRotate(false);
      setDismissedInPortrait(false);
      setStatusMessage(null);
      return;
    }

    const evaluate = (): void => {
      const portrait = isMobilePortraitViewport(isTouch);
      setNeedsRotate(portrait);
      setCanLockLandscape(supportsOrientationLock());
      if (!portrait) {
        setDismissedInPortrait(false);
        setStatusMessage(null);
      }
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    const orientationApi = window.screen?.orientation;
    orientationApi?.addEventListener?.('change', evaluate);
    window.visualViewport?.addEventListener?.('resize', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
      orientationApi?.removeEventListener?.('change', evaluate);
      window.visualViewport?.removeEventListener?.('resize', evaluate);
    };
  }, [active, isTouch]);

  const handleLockLandscape = async (): Promise<void> => {
    setIsLocking(true);
    setStatusMessage(null);
    let locked = false;

    try {
      const docEl = document.documentElement as FullscreenDocElement;
      if (typeof docEl.requestFullscreen === 'function') {
        await docEl.requestFullscreen();
      } else if (typeof docEl.webkitRequestFullscreen === 'function') {
        await docEl.webkitRequestFullscreen();
      }
    } catch {
      // Fullscreen may be denied or unsupported; still attempt orientation lock below.
    }

    try {
      const orientationApi = window.screen?.orientation as
        | LockableScreenOrientation
        | undefined;
      if (typeof orientationApi?.lock === 'function') {
        await orientationApi.lock('landscape');
        locked = true;
      }
    } catch {
      locked = false;
    } finally {
      setIsLocking(false);
    }

    if (!locked || isMobilePortraitViewport(isTouch)) {
      setStatusMessage(
        'Automatic rotation was blocked by this browser. Turn your phone sideways (check that Portrait Lock is off) or continue in portrait.'
      );
    }
  };

  if (!active || !needsRotate || dismissedInPortrait) {
    return null;
  }

  return (
    <Box
      role="dialog"
      aria-modal="true"
      aria-label="Rotate device to landscape"
      position="fixed"
      inset={0}
      zIndex={100}
      overflowY="auto"
      overscrollBehavior="contain"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Backdrop showSideFlames={true} scrimOpacity={0.35}>
        <Flex
          minH="100dvh"
          w="full"
          align="flex-start"
          justify="center"
          pt="max(2.25rem, env(safe-area-inset-top, 0px))"
          pr="max(1rem, env(safe-area-inset-right, 0px))"
          pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
          pl="max(1rem, env(safe-area-inset-left, 0px))"
        >
          <Panel
            variant="stone"
            title="Rotate Device"
            showLaurels={true}
            maxW="360px"
            w="full"
            p={5}
            textAlign="center"
            my="auto"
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
                Turn your phone sideways to play Palisade in landscape mode for full
                visibility and combat controls.
              </Text>

              {canLockLandscape ? (
                <Button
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
                  disabled={isLocking}
                  onClick={() => void handleLockLandscape()}
                >
                  {isLocking ? 'Switching to Landscape…' : 'Enter Landscape Fullscreen'}
                </Button>
              ) : (
                <Box
                  w="full"
                  px={3.5}
                  py={2.5}
                  borderRadius="lg"
                  bg="var(--palisade-panel-recessed)"
                  borderWidth="1px"
                  borderColor="var(--palisade-panel-border)"
                >
                  <Text
                    fontSize="xs"
                    color="var(--palisade-text-muted)"
                    lineHeight="1.45"
                  >
                    Automatic screen rotation isn&apos;t supported in this browser. Rotate
                    your phone sideways with Portrait Orientation Lock turned off.
                  </Text>
                </Box>
              )}

              {statusMessage && (
                <Box
                  role="status"
                  aria-live="polite"
                  w="full"
                  px={3.5}
                  py={2.5}
                  borderRadius="lg"
                  bg="var(--palisade-panel-recessed)"
                  borderWidth="1px"
                  borderColor="var(--palisade-gold-bottom)"
                >
                  <Text fontSize="xs" color="var(--palisade-text)" lineHeight="1.45">
                    {statusMessage}
                  </Text>
                </Box>
              )}

              <Button
                type="button"
                variant="stone"
                size="sm"
                w="full"
                minH="44px"
                onClick={() => setDismissedInPortrait(true)}
              >
                Continue in Portrait
              </Button>
            </Stack>
          </Panel>
        </Flex>
      </Backdrop>
    </Box>
  );
}
