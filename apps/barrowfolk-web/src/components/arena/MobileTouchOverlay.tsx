import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { Box, Button, Flex } from '@chakra-ui/react';
import type { TouchLookDelta } from './FollowCamera';
import type { CameraPerspective } from './camera/perspectiveConfig';

export interface MobileTouchOverlayProps {
  perspective: CameraPerspective;
  cameraYawRef: RefObject<number>;
  touchAimYawRef: RefObject<number | null>;
  touchLookDeltaRef: RefObject<TouchLookDelta>;
  isAdsActive: boolean;
  hasNearbyInteractable: boolean;
  interactLabel?: string;
  onMoveVectorChange: (moveX: number, moveZ: number) => void;
  onJumpChange: (pressed: boolean) => void;
  onAttackStart: () => void;
  onAttackRelease: () => void;
  onAimChange?: (yaw: number) => void;
  onAdsChange?: (active: boolean) => void;
  onSwapShoulder?: () => void;
  onInteractStart?: () => void;
  onInteractEnd?: () => void;
}

const JOYSTICK_RADIUS_PX = 48;
const AIM_DEADZONE_PX = 10;

function tryCapturePointer(target: HTMLElement, pointerId: number): void {
  try {
    target.setPointerCapture?.(pointerId);
  } catch {
    // Ignore synthetic test events without active pointer ids.
  }
}

function tryReleasePointer(target: HTMLElement, pointerId: number): void {
  try {
    target.releasePointerCapture?.(pointerId);
  } catch {
    // Ignore synthetic test events.
  }
}

function clampStick(dx: number, dy: number, maxRadius: number): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  if (dist <= maxRadius || dist === 0) return { x: dx, y: dy };
  const scale = maxRadius / dist;
  return { x: dx * scale, y: dy * scale };
}

function computeCameraRelativeAimYaw(dx: number, dy: number, camYaw: number): number {
  const strafe = dx;
  const forward = -dy;
  const worldX = strafe * Math.cos(camYaw) - forward * Math.sin(camYaw);
  const worldZ = -strafe * Math.sin(camYaw) - forward * Math.cos(camYaw);
  return Math.atan2(worldX, worldZ);
}

const TOUCH_BUTTON_BASE = {
  borderRadius: 'full',
  fontWeight: '700',
  fontSize: 'xs',
  letterSpacing: '0.04em',
  minW: '52px',
  minH: '52px',
  px: 3,
  boxShadow: '0 6px 18px rgba(30, 22, 14, 0.34)',
  borderWidth: '1px',
  borderColor: 'rgba(255, 248, 232, 0.55)',
  userSelect: 'none' as const,
};

/**
 * Perspective-aware touch controls overlay for mobile/tablet players:
 * - Left bottom: analog virtual thumbstick (all perspectives).
 * - OTS right side: touch-drag look pad + Fire, ADS, Shoulder Swap, Jump, Interact.
 * - Isometric / 3/4 ARPG right side: twin-stick Aim & Attack pad + Jump, Interact.
 */
export function MobileTouchOverlay({
  perspective,
  cameraYawRef,
  touchAimYawRef,
  touchLookDeltaRef,
  isAdsActive,
  hasNearbyInteractable,
  interactLabel = 'Use',
  onMoveVectorChange,
  onJumpChange,
  onAttackStart,
  onAttackRelease,
  onAimChange,
  onAdsChange,
  onSwapShoulder,
  onInteractStart,
  onInteractEnd,
}: MobileTouchOverlayProps) {
  const [moveThumb, setMoveThumb] = useState({ x: 0, y: 0 });
  const [aimThumb, setAimThumb] = useState({ x: 0, y: 0 });
  const [isAiming, setIsAiming] = useState(false);

  const movePointerIdRef = useRef<number | null>(null);
  const moveOriginRef = useRef({ x: 0, y: 0 });

  const aimPointerIdRef = useRef<number | null>(null);
  const aimOriginRef = useRef({ x: 0, y: 0 });

  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef({ x: 0, y: 0 });

  const handleMoveDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (movePointerIdRef.current !== null) return;
    event.stopPropagation();
    movePointerIdRef.current = event.pointerId;
    tryCapturePointer(event.currentTarget, event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const centerX = rect.width > 0 ? rect.left + rect.width / 2 : event.clientX;
    const centerY = rect.height > 0 ? rect.top + rect.height / 2 : event.clientY;
    moveOriginRef.current = { x: centerX, y: centerY };
    const clamped = clampStick(
      event.clientX - centerX,
      event.clientY - centerY,
      JOYSTICK_RADIUS_PX
    );
    setMoveThumb(clamped);
    onMoveVectorChange(clamped.x / JOYSTICK_RADIUS_PX, -clamped.y / JOYSTICK_RADIUS_PX);
  };

  const handleMoveMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (movePointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    const clamped = clampStick(
      event.clientX - moveOriginRef.current.x,
      event.clientY - moveOriginRef.current.y,
      JOYSTICK_RADIUS_PX
    );
    setMoveThumb(clamped);
    onMoveVectorChange(clamped.x / JOYSTICK_RADIUS_PX, -clamped.y / JOYSTICK_RADIUS_PX);
  };

  const handleMoveEnd = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (movePointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    tryReleasePointer(event.currentTarget, event.pointerId);
    movePointerIdRef.current = null;
    setMoveThumb({ x: 0, y: 0 });
    onMoveVectorChange(0, 0);
  };

  const handleAimDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (aimPointerIdRef.current !== null) return;
    event.stopPropagation();
    aimPointerIdRef.current = event.pointerId;
    tryCapturePointer(event.currentTarget, event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const centerX = rect.width > 0 ? rect.left + rect.width / 2 : event.clientX;
    const centerY = rect.height > 0 ? rect.top + rect.height / 2 : event.clientY;
    aimOriginRef.current = { x: centerX, y: centerY };
    setIsAiming(true);
    setAimThumb({ x: 0, y: 0 });
    onAttackStart();
  };

  const handleAimMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (aimPointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    const rawDx = event.clientX - aimOriginRef.current.x;
    const rawDy = event.clientY - aimOriginRef.current.y;
    const clamped = clampStick(rawDx, rawDy, JOYSTICK_RADIUS_PX);
    setAimThumb(clamped);

    if (Math.hypot(rawDx, rawDy) > AIM_DEADZONE_PX) {
      const yaw = computeCameraRelativeAimYaw(rawDx, rawDy, cameraYawRef.current);
      touchAimYawRef.current = yaw;
      onAimChange?.(yaw);
    }
  };

  const handleAimEnd = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (aimPointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    tryReleasePointer(event.currentTarget, event.pointerId);
    aimPointerIdRef.current = null;
    setIsAiming(false);
    setAimThumb({ x: 0, y: 0 });
    onAttackRelease();
    touchAimYawRef.current = null;
  };

  const handleLookDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (lookPointerIdRef.current !== null) return;
    event.stopPropagation();
    lookPointerIdRef.current = event.pointerId;
    tryCapturePointer(event.currentTarget, event.pointerId);
    lookLastRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleLookMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (lookPointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    const dx = event.clientX - lookLastRef.current.x;
    const dy = event.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: event.clientX, y: event.clientY };
    touchLookDeltaRef.current.dx += dx;
    touchLookDeltaRef.current.dy += dy;
  };

  const handleLookEnd = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (lookPointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    tryReleasePointer(event.currentTarget, event.pointerId);
    lookPointerIdRef.current = null;
  };

  return (
    <Box
      position="fixed"
      inset={0}
      pointerEvents="none"
      zIndex={15}
      data-testid="mobile-touch-overlay"
      style={{ touchAction: 'none', userSelect: 'none' }}
    >
      {/* OTS right-half invisible look surface */}
      {perspective === 'ots' && (
        <Box
          position="absolute"
          top="12%"
          right={0}
          bottom={0}
          w="55%"
          pointerEvents="auto"
          data-testid="touch-look-pad"
          style={{ touchAction: 'none' }}
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookEnd}
          onPointerCancel={handleLookEnd}
        />
      )}

      {/* Left virtual movement thumbstick */}
      <Flex
        position="absolute"
        left="max(18px, env(safe-area-inset-left, 0px))"
        bottom="max(104px, calc(env(safe-area-inset-bottom, 0px) + 88px))"
        w="120px"
        h="120px"
        borderRadius="full"
        border="2px solid rgba(255, 248, 232, 0.58)"
        bg="rgba(30, 22, 14, 0.34)"
        backdropFilter="blur(6px)"
        align="center"
        justify="center"
        pointerEvents="auto"
        data-testid="touch-move-joystick"
        style={{ touchAction: 'none', userSelect: 'none' }}
        onPointerDown={handleMoveDown}
        onPointerMove={handleMoveMove}
        onPointerUp={handleMoveEnd}
        onPointerCancel={handleMoveEnd}
      >
        <Box
          w="48px"
          h="48px"
          borderRadius="full"
          bg="rgba(255, 248, 232, 0.85)"
          border="2px solid #2f5d3a"
          boxShadow="0 4px 12px rgba(0, 0, 0, 0.28)"
          pointerEvents="none"
          style={{
            transform: `translate(${moveThumb.x}px, ${moveThumb.y}px)`,
          }}
        />
      </Flex>

      {/* Right action cluster */}
      <Flex
        position="absolute"
        right="max(18px, env(safe-area-inset-right, 0px))"
        bottom="max(104px, calc(env(safe-area-inset-bottom, 0px) + 88px))"
        direction="column"
        align="flex-end"
        gap={3}
        pointerEvents="none"
      >
        {hasNearbyInteractable && (
          <Button
            type="button"
            pointerEvents="auto"
            bg="#276749"
            color="#fffaf0"
            data-testid="touch-interact-btn"
            style={{ touchAction: 'none' }}
            {...TOUCH_BUTTON_BASE}
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteractStart?.();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onInteractEnd?.();
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              onInteractEnd?.();
            }}
          >
            {interactLabel}
          </Button>
        )}

        <Flex align="flex-end" gap={3} pointerEvents="none">
          <Button
            type="button"
            pointerEvents="auto"
            bg="rgba(255, 248, 232, 0.88)"
            color="#231a11"
            data-testid="touch-jump-btn"
            style={{ touchAction: 'none' }}
            {...TOUCH_BUTTON_BASE}
            onPointerDown={(e) => {
              e.stopPropagation();
              onJumpChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onJumpChange(false);
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              onJumpChange(false);
            }}
          >
            Jump
          </Button>

          {perspective === 'ots' ? (
            <Flex direction="column" align="flex-end" gap={2.5} pointerEvents="none">
              <Flex gap={2} pointerEvents="none">
                <Button
                  type="button"
                  pointerEvents="auto"
                  bg="rgba(255, 248, 232, 0.86)"
                  color="#231a11"
                  data-testid="touch-shoulder-btn"
                  style={{ touchAction: 'none' }}
                  {...TOUCH_BUTTON_BASE}
                  minW="46px"
                  minH="46px"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSwapShoulder?.();
                  }}
                >
                  Cam
                </Button>
                <Button
                  type="button"
                  pointerEvents="auto"
                  bg={isAdsActive ? '#b45309' : 'rgba(255, 248, 232, 0.88)'}
                  color={isAdsActive ? '#fffaf0' : '#231a11'}
                  data-testid="touch-ads-btn"
                  style={{ touchAction: 'none' }}
                  {...TOUCH_BUTTON_BASE}
                  minW="48px"
                  minH="48px"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAdsChange?.(!isAdsActive);
                  }}
                >
                  ADS
                </Button>
              </Flex>
              <Button
                type="button"
                pointerEvents="auto"
                bg="#2f5d3a"
                color="#fffaf0"
                data-testid="touch-fire-btn"
                style={{ touchAction: 'none' }}
                {...TOUCH_BUTTON_BASE}
                minW="76px"
                minH="76px"
                fontSize="sm"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onAttackStart();
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onAttackRelease();
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  onAttackRelease();
                }}
              >
                Fire
              </Button>
            </Flex>
          ) : (
            <Flex
              w="98px"
              h="98px"
              borderRadius="full"
              border={isAiming ? '2px solid #f59e0b' : '2px solid rgba(255, 248, 232, 0.65)'}
              bg={isAiming ? 'rgba(47, 93, 58, 0.72)' : 'rgba(47, 93, 58, 0.48)'}
              backdropFilter="blur(6px)"
              align="center"
              justify="center"
              pointerEvents="auto"
              data-testid="touch-aim-attack-pad"
              style={{ touchAction: 'none', userSelect: 'none' }}
              onPointerDown={handleAimDown}
              onPointerMove={handleAimMove}
              onPointerUp={handleAimEnd}
              onPointerCancel={handleAimEnd}
            >
              <Flex
                w="52px"
                h="52px"
                borderRadius="full"
                bg="#fffaf0"
                color="#231a11"
                border="2px solid #22452a"
                align="center"
                justify="center"
                fontSize="xs"
                fontWeight="800"
                pointerEvents="none"
                style={{
                  transform: `translate(${aimThumb.x * 0.6}px, ${aimThumb.y * 0.6}px)`,
                }}
              >
                Hit
              </Flex>
            </Flex>
          )}
        </Flex>
      </Flex>
    </Box>
  );
}
