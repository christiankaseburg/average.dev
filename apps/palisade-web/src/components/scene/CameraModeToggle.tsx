import { Button, HStack } from '@chakra-ui/react';
import {
  CAMERA_MODE_OPTIONS,
  type CameraModeId,
} from '../../engine/camera/CameraMode';

export interface CameraModeToggleProps {
  activeMode: CameraModeId;
  onChangeMode: (mode: CameraModeId) => void;
}

/**
 * Compact segmented control for switching between decoupled camera orientations
 * (3/4 View, 3rd Person, Free Cam) during gameplay and Developer Studio testing.
 */
export function CameraModeToggle({ activeMode, onChangeMode }: CameraModeToggleProps) {
  return (
    <HStack
      role="group"
      aria-label="Camera perspective"
      gap={1}
      p={1}
      borderRadius="lg"
      bg="rgba(10, 11, 13, 0.72)"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
    >
      {CAMERA_MODE_OPTIONS.map((option) => {
        const isActive = option.id === activeMode;
        return (
          <Button
            key={option.id}
            size="xs"
            px={2.5}
            variant={isActive ? 'solid' : 'ghost'}
            bg={isActive ? 'banner.500' : 'transparent'}
            color={isActive ? 'stone.900' : 'stone.200'}
            fontWeight={isActive ? '700' : '500'}
            _hover={{
              bg: isActive ? 'banner.400' : 'whiteAlpha.150',
              color: isActive ? 'stone.900' : 'stone.50',
            }}
            aria-pressed={isActive}
            onClick={() => onChangeMode(option.id)}
          >
            {option.label}
          </Button>
        );
      })}
    </HStack>
  );
}
