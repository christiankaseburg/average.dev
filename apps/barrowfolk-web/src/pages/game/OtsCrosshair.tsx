import { Box, Flex, Text } from '@chakra-ui/react';
import { UI_BORDER, UI_SURFACE, UI_TEXT } from '../../theme/uiTokens';

export interface OtsCrosshairProps {
  visible: boolean;
  isPointerLocked: boolean;
  isAdsActive: boolean;
  isTouchDevice: boolean;
  isDrawerOpen: boolean;
}

/**
 * Centered reticle shown in Over-the-Shoulder (OTS) perspective, plus a subtle
 * non-blocking prompt when desktop pointer lock is inactive.
 */
export function OtsCrosshair({
  visible,
  isPointerLocked,
  isAdsActive,
  isTouchDevice,
  isDrawerOpen,
}: OtsCrosshairProps) {
  if (!visible) return null;

  const spread = isAdsActive ? 6 : 10;
  const armLength = isAdsActive ? 8 : 10;

  return (
    <Box
      position="fixed"
      inset={0}
      pointerEvents="none"
      zIndex={12}
      data-testid="ots-crosshair"
    >
      {/* Center reticle */}
      <Box
        position="absolute"
        top="50%"
        left="50%"
        transform="translate(-50%, -50%)"
        w="40px"
        h="40px"
        aria-hidden="true"
      >
        <Box
          position="absolute"
          top="50%"
          left="50%"
          transform="translate(-50%, -50%)"
          w="4px"
          h="4px"
          borderRadius="full"
          bg={isAdsActive ? '#f59e0b' : '#fffaf0'}
          boxShadow="0 0 0 1px rgba(15, 23, 42, 0.8)"
        />
        <Box
          position="absolute"
          top="50%"
          left={`calc(50% - ${spread + armLength}px)`}
          transform="translateY(-50%)"
          w={`${armLength}px`}
          h="2px"
          bg="#fffaf0"
          boxShadow="0 0 2px rgba(15, 23, 42, 0.9)"
        />
        <Box
          position="absolute"
          top="50%"
          left={`calc(50% + ${spread}px)`}
          transform="translateY(-50%)"
          w={`${armLength}px`}
          h="2px"
          bg="#fffaf0"
          boxShadow="0 0 2px rgba(15, 23, 42, 0.9)"
        />
        <Box
          position="absolute"
          left="50%"
          top={`calc(50% - ${spread + armLength}px)`}
          transform="translateX(-50%)"
          w="2px"
          h={`${armLength}px`}
          bg="#fffaf0"
          boxShadow="0 0 2px rgba(15, 23, 42, 0.9)"
        />
        <Box
          position="absolute"
          left="50%"
          top={`calc(50% + ${spread}px)`}
          transform="translateX(-50%)"
          w="2px"
          h={`${armLength}px`}
          bg="#fffaf0"
          boxShadow="0 0 2px rgba(15, 23, 42, 0.9)"
        />
      </Box>

      {/* Non-blocking pointer-lock hint on desktop */}
      {!isPointerLocked && !isTouchDevice && !isDrawerOpen && (
        <Flex
          position="absolute"
          top="18%"
          left="50%"
          transform="translateX(-50%)"
          px={3.5}
          py={1.5}
          borderRadius="full"
          border="1px solid"
          borderColor={UI_BORDER.accent}
          bg={UI_SURFACE.panel}
          boxShadow="0 6px 18px rgba(74, 54, 32, 0.22)"
          data-testid="ots-pointer-lock-hint"
        >
          <Text fontSize="xs" fontWeight="600" color={UI_TEXT.primary} whiteSpace="nowrap">
            Click arena to lock aim · [Esc] unlock · [Q] shoulder · [V] view
          </Text>
        </Flex>
      )}
    </Box>
  );
}
