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
      bg="var(--palisade-panel-recessed)"
      borderWidth="1.5px"
      borderColor="var(--palisade-panel-border)"
    >
      {CAMERA_MODE_OPTIONS.map((option) => {
        const isActive = option.id === activeMode;
        return (
          <Button
            key={option.id}
            size="xs"
            px={2.5}
            minH="30px"
            variant={isActive ? 'solid' : 'ghost'}
            bg={
              isActive
                ? 'linear-gradient(180deg, var(--palisade-gold-top), var(--palisade-gold-bottom))'
                : 'transparent'
            }
            color={isActive ? 'var(--palisade-gold-text)' : 'var(--palisade-text)'}
            fontWeight={isActive ? '700' : '600'}
            borderWidth={isActive ? '1px' : '0px'}
            borderColor="var(--palisade-gold-border)"
            _hover={{
              bg: isActive
                ? 'linear-gradient(180deg, var(--palisade-gold-top), var(--palisade-gold-bottom))'
                : 'var(--palisade-row-hover)',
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
