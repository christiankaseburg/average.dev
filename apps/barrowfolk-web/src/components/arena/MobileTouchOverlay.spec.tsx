import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MobileTouchOverlay } from './MobileTouchOverlay';

function renderOverlay(
  overrides: Partial<React.ComponentProps<typeof MobileTouchOverlay>> = {}
) {
  const cameraYawRef = createRef<number>();
  cameraYawRef.current = 0;
  const touchAimYawRef = createRef<number | null>();
  touchAimYawRef.current = null;
  const touchLookDeltaRef = createRef<{ dx: number; dy: number }>();
  touchLookDeltaRef.current = { dx: 0, dy: 0 };

  const props: React.ComponentProps<typeof MobileTouchOverlay> = {
    perspective: 'isometric',
    cameraYawRef,
    touchAimYawRef,
    touchLookDeltaRef,
    isAdsActive: false,
    hasNearbyInteractable: false,
    onMoveVectorChange: vi.fn(),
    onJumpChange: vi.fn(),
    onAttackStart: vi.fn(),
    onAttackRelease: vi.fn(),
    onAimChange: vi.fn(),
    onAdsChange: vi.fn(),
    onSwapShoulder: vi.fn(),
    onInteractStart: vi.fn(),
    onInteractEnd: vi.fn(),
    ...overrides,
  };

  render(
    <ChakraProvider value={defaultSystem}>
      <MobileTouchOverlay {...props} />
    </ChakraProvider>
  );

  return { props, touchAimYawRef, touchLookDeltaRef };
}

describe('MobileTouchOverlay', () => {
  it('emits normalized movement vector from left joystick and resets on pointerup', () => {
    const { props } = renderOverlay({ perspective: 'arpg' });
    const stick = screen.getByTestId('touch-move-joystick');

    vi.spyOn(stick, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 120,
      height: 120,
      right: 120,
      bottom: 120,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(stick, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(stick, { pointerId: 1, clientX: 60, clientY: 12 });
    expect(props.onMoveVectorChange).toHaveBeenLastCalledWith(0, 1);

    fireEvent.pointerUp(stick, { pointerId: 1, clientX: 60, clientY: 12 });
    expect(props.onMoveVectorChange).toHaveBeenLastCalledWith(0, 0);
  });

  it('uses twin-stick aim-and-attack pad in isometric/arpg and clears touch aim on release', () => {
    const { props, touchAimYawRef } = renderOverlay({ perspective: 'arpg' });
    const pad = screen.getByTestId('touch-aim-attack-pad');

    vi.spyOn(pad, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      width: 98,
      height: 98,
      right: 198,
      bottom: 198,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(pad, { pointerId: 2, clientX: 149, clientY: 149 });
    expect(props.onAttackStart).toHaveBeenCalledTimes(1);

    fireEvent.pointerMove(pad, { pointerId: 2, clientX: 199, clientY: 149 });
    expect(touchAimYawRef.current).toBeCloseTo(Math.PI / 2);
    expect(props.onAimChange).toHaveBeenCalledWith(expect.closeTo(Math.PI / 2));

    fireEvent.pointerUp(pad, { pointerId: 2, clientX: 199, clientY: 149 });
    expect(props.onAttackRelease).toHaveBeenCalledTimes(1);
    expect(touchAimYawRef.current).toBeNull();
  });

  it('renders OTS look pad, Fire, ADS, Shoulder Swap, and contextual Interact button', () => {
    const { props, touchLookDeltaRef } = renderOverlay({
      perspective: 'ots',
      hasNearbyInteractable: true,
      interactLabel: 'Loot',
    });

    const lookPad = screen.getByTestId('touch-look-pad');
    fireEvent.pointerDown(lookPad, { pointerId: 3, clientX: 300, clientY: 200 });
    fireEvent.pointerMove(lookPad, { pointerId: 3, clientX: 325, clientY: 190 });
    expect(touchLookDeltaRef.current).toEqual({ dx: 25, dy: -10 });
    fireEvent.pointerUp(lookPad, { pointerId: 3, clientX: 325, clientY: 190 });

    fireEvent.click(screen.getByTestId('touch-ads-btn'));
    expect(props.onAdsChange).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByTestId('touch-shoulder-btn'));
    expect(props.onSwapShoulder).toHaveBeenCalledTimes(1);

    const interactBtn = screen.getByTestId('touch-interact-btn');
    fireEvent.pointerDown(interactBtn);
    fireEvent.pointerUp(interactBtn);
    expect(props.onInteractStart).toHaveBeenCalledTimes(1);
    expect(props.onInteractEnd).toHaveBeenCalledTimes(1);

    const fireBtn = screen.getByTestId('touch-fire-btn');
    fireEvent.pointerDown(fireBtn);
    fireEvent.pointerUp(fireBtn);
    expect(props.onAttackStart).toHaveBeenCalledTimes(1);
    expect(props.onAttackRelease).toHaveBeenCalledTimes(1);
  });
});
