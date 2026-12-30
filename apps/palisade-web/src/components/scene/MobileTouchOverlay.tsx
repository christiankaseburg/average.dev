import { Box, Flex, Text, chakra } from '@chakra-ui/react';
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ActionBuildHammerIcon, ActionJumpIcon, Button } from '../ui';
import { useIsTouchDevice } from '../../hooks/useIsTouchDevice';

const JOYSTICK_RADIUS_PX = 38;

export interface MobileTouchVector {
  moveX: number;
  moveZ: number;
}

export interface MobileTouchOverlayProps {
  visible?: boolean;
  isChatOpen?: boolean;
  isBuildMode?: boolean;
  allowBuilding?: boolean;
  hasInteractable?: boolean;
  interactLabel?: string;
  specialSkillLabel?: string | null;
  skillCooldownRemaining?: number;
  onMoveVectorChange: (vector: MobileTouchVector) => void;
  onJump?: () => void;
  onToggleBuildMode?: () => void;
  onInteract?: () => void;
  onCastSkill?: () => void;
}

function clampStick(dx: number, dy: number, maxRadius: number): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  if (dist <= maxRadius || dist === 0) {
    return { x: dx, y: dy };
  }
  const scale = maxRadius / dist;
  return { x: dx * scale, y: dy * scale };
}

/**
 * Landscape-optimized mobile touch controls overlay matching the mobile HUD mockup:
 * - Left translucent analog movement thumbstick (positioned cleanly above compact chat)
 * - Right circular bronze JUMP and BUILD buttons + contextual Interact button
 * - No Attack button: players tap or hold directly on the 3D canvas to aim & attack.
 */
export function MobileTouchOverlay({
  visible,
  isChatOpen = false,
  isBuildMode = false,
  allowBuilding = true,
  hasInteractable = false,
  interactLabel = 'Use',
  specialSkillLabel = null,
  skillCooldownRemaining = 0,
  onMoveVectorChange,
  onJump,
  onToggleBuildMode,
  onInteract,
  onCastSkill,
}: MobileTouchOverlayProps) {
  const autoTouchDevice = useIsTouchDevice();
  const isTouchDevice = visible !== undefined ? visible : autoTouchDevice;
  const [moveThumb, setMoveThumb] = useState({ x: 0, y: 0 });

  const movePointerIdRef = useRef<number | null>(null);
  const moveOriginRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!isTouchDevice) {
      movePointerIdRef.current = null;
      setMoveThumb({ x: 0, y: 0 });
    }
  }, [isTouchDevice]);

  if (!isTouchDevice) {
    return null;
  }

  const handleMoveDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (movePointerIdRef.current !== null) {
      return;
    }
    event.stopPropagation();
    movePointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture.
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const cx = rect.width > 0 ? rect.left + rect.width / 2 : event.clientX;
    const cy = rect.height > 0 ? rect.top + rect.height / 2 : event.clientY;
    moveOriginRef.current = { x: cx, y: cy };
    const clamped = clampStick(event.clientX - cx, event.clientY - cy, JOYSTICK_RADIUS_PX);
    setMoveThumb(clamped);
    onMoveVectorChange({
      moveX: clamped.x / JOYSTICK_RADIUS_PX,
      moveZ: -clamped.y / JOYSTICK_RADIUS_PX,
    });
  };

  const handleMoveMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (movePointerIdRef.current !== event.pointerId) {
      return;
    }
    event.stopPropagation();
    const clamped = clampStick(
      event.clientX - moveOriginRef.current.x,
      event.clientY - moveOriginRef.current.y,
      JOYSTICK_RADIUS_PX
    );
    setMoveThumb(clamped);
    onMoveVectorChange({
      moveX: clamped.x / JOYSTICK_RADIUS_PX,
      moveZ: -clamped.y / JOYSTICK_RADIUS_PX,
    });
  };

  const handleMoveEnd = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (movePointerIdRef.current !== event.pointerId) {
      return;
    }
    event.stopPropagation();
    movePointerIdRef.current = null;
    setMoveThumb({ x: 0, y: 0 });
    onMoveVectorChange({ moveX: 0, moveZ: 0 });
  };

  return (
    <Box
      position="fixed"
      inset={0}
      zIndex={18}
      pointerEvents="none"
      data-testid="mobile-touch-overlay"
      style={{ touchAction: 'none', userSelect: 'none' }}
    >
      {/* Left Virtual Analog Movement Thumbstick */}
      <Flex
        position="absolute"
        left="max(18px, env(safe-area-inset-left, 0px))"
        bottom={
          isChatOpen
            ? 'max(166px, calc(158px + env(safe-area-inset-bottom, 0px)))'
            : 'max(64px, calc(58px + env(safe-area-inset-bottom, 0px)))'
        }
        w="98px"
        h="98px"
        borderRadius="full"
        bg="rgba(46, 39, 31, 0.42)"
        borderWidth="2px"
        borderColor="rgba(186, 152, 98, 0.72)"
        boxShadow="0 6px 18px rgba(0, 0, 0, 0.35), inset 0 0 12px rgba(255, 240, 210, 0.14)"
        backdropFilter="blur(4px)"
        align="center"
        justify="center"
        pointerEvents="auto"
        data-testid="touch-move-joystick"
        style={{ touchAction: 'none' }}
        onPointerDown={handleMoveDown}
        onPointerMove={handleMoveMove}
        onPointerUp={handleMoveEnd}
        onPointerCancel={handleMoveEnd}
      >
        <Box
          w="40px"
          h="40px"
          borderRadius="full"
          bg="radial-gradient(circle at 35% 32%, rgba(235, 216, 182, 0.88), rgba(140, 114, 77, 0.85))"
          borderWidth="2px"
          borderColor="rgba(82, 62, 36, 0.9)"
          boxShadow="0 4px 12px rgba(0, 0, 0, 0.45)"
          pointerEvents="none"
          style={{
            transform: `translate(${moveThumb.x}px, ${moveThumb.y}px)`,
          }}
        />
      </Flex>

      {/* Right Action Cluster: JUMP + BUILD + contextual Interact (NO Attack button) */}
      <Flex
        position="absolute"
        right="max(18px, env(safe-area-inset-right, 0px))"
        bottom="max(18px, env(safe-area-inset-bottom, 0px))"
        direction="column"
        align="flex-end"
        gap={2.5}
        pointerEvents="none"
      >
        {hasInteractable && onInteract && (
          <Box pointerEvents="auto">
            <Button
              type="button"
              variant="emerald"
              size="sm"
              minH="44px"
              onClick={onInteract}
            >
              {interactLabel}
            </Button>
          </Box>
        )}
        {specialSkillLabel && onCastSkill && (
          <Box pointerEvents="auto">
            <Button
              type="button"
              variant="gold"
              size="sm"
              minH="44px"
              disabled={skillCooldownRemaining > 0}
              onClick={onCastSkill}
            >
              {skillCooldownRemaining > 0
                ? `${specialSkillLabel} (${Math.ceil(skillCooldownRemaining)}s)`
                : specialSkillLabel}
            </Button>
          </Box>
        )}

        <Flex align="flex-end" gap={3} pointerEvents="auto">
          {onJump && (
            <chakra.button
              type="button"
              w="64px"
              h="64px"
              borderRadius="full"
              display="flex"
              flexDirection="column"
              alignItems="center"
              justifyContent="center"
              gap="2px"
              cursor="pointer"
              bg="linear-gradient(180deg, rgba(84, 70, 52, 0.9) 0%, rgba(46, 37, 27, 0.92) 100%)"
              borderWidth="2.5px"
              borderColor="#b99457"
              color="#f5ecd8"
              boxShadow="0 6px 18px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 232, 180, 0.3)"
              _active={{ transform: 'scale(0.94)' }}
              aria-label="Jump"
              onPointerDown={(event) => {
                event.stopPropagation();
                onJump();
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <ActionJumpIcon size={22} />
              <Text fontFamily="heading" fontSize="9px" fontWeight="800" letterSpacing="0.08em">
                JUMP
              </Text>
            </chakra.button>
          )}

          {allowBuilding && onToggleBuildMode && (
            <chakra.button
              type="button"
              w="74px"
              h="74px"
              borderRadius="full"
              display="flex"
              flexDirection="column"
              alignItems="center"
              justifyContent="center"
              gap="2px"
              cursor="pointer"
              bg={
                isBuildMode
                  ? 'linear-gradient(180deg, #d99326 0%, #965b10 100%)'
                  : 'linear-gradient(180deg, rgba(84, 70, 52, 0.9) 0%, rgba(46, 37, 27, 0.92) 100%)'
              }
              borderWidth="2.5px"
              borderColor={isBuildMode ? '#ffe285' : '#b99457'}
              color={isBuildMode ? '#241403' : '#f5ecd8'}
              boxShadow={
                isBuildMode
                  ? '0 0 18px rgba(242, 190, 84, 0.55), 0 6px 18px rgba(0, 0, 0, 0.5)'
                  : '0 6px 18px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 232, 180, 0.3)'
              }
              _active={{ transform: 'scale(0.94)' }}
              aria-label="Toggle build mode"
              aria-pressed={isBuildMode}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onToggleBuildMode();
              }}
            >
              <ActionBuildHammerIcon size={24} />
              <Text fontFamily="heading" fontSize="10px" fontWeight="800" letterSpacing="0.08em">
                BUILD
              </Text>
            </chakra.button>
          )}
        </Flex>
      </Flex>
    </Box>
  );
}
