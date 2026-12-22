import { Box, Button, HStack, Text } from '@chakra-ui/react';
import {
  CAMERA_PERSPECTIVES,
  PERSPECTIVE_CONFIG,
  type CameraPerspective,
} from '../../components/arena/camera/perspectiveConfig';
import {
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';

export interface PerspectiveSwitcherProps {
  perspective: CameraPerspective;
  onSelectPerspective: (perspective: CameraPerspective) => void;
}

/**
 * Compact 3-way segmented pill allowing desktop and mobile players to toggle
 * between Classic Isometric, 3/4 ARPG (PoE2-style), and Over-the-Shoulder views.
 */
export function PerspectiveSwitcher({
  perspective,
  onSelectPerspective,
}: PerspectiveSwitcherProps) {
  return (
    <HStack
      role="radiogroup"
      aria-label="Camera perspective"
      gap={0.5}
      p={0.5}
      borderRadius="lg"
      border="1px solid"
      borderColor={UI_BORDER.subtle}
      bg={UI_SURFACE.panel}
      boxShadow="0 4px 14px rgba(74, 54, 32, 0.18)"
      flexWrap="nowrap"
      data-testid="perspective-switcher"
    >
      {CAMERA_PERSPECTIVES.map((id) => {
        const meta = PERSPECTIVE_CONFIG[id];
        const isActive = id === perspective;
        return (
          <Button
            key={id}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={meta.label}
            size="xs"
            minH={{ base: '36px', md: '28px' }}
            minW={{ base: '44px', md: '36px' }}
            px={2.5}
            borderRadius="md"
            data-testid={`perspective-btn-${id}`}
            {...(isActive ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
            onClick={() => onSelectPerspective(id)}
          >
            {meta.shortLabel}
          </Button>
        );
      })}
      <Box
        px={1.5}
        display={{ base: 'none', md: 'flex' }}
        alignItems="center"
        aria-hidden="true"
      >
        <Text fontSize="2xs" fontFamily="monospace" fontWeight="700" color={UI_TEXT.muted}>
          [V]
        </Text>
      </Box>
    </HStack>
  );
}
