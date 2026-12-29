import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { MobileTouchOverlay } from './MobileTouchOverlay';

describe('MobileTouchOverlay', () => {
  it('emits movement vectors, jump triggers, build toggle, and contextual interact without an attack button', () => {
    const onMoveVectorChange = vi.fn();
    const onJump = vi.fn();
    const onToggleBuildMode = vi.fn();
    const onInteract = vi.fn();

    render(
      <ChakraProvider value={system}>
        <MobileTouchOverlay
          visible={true}
          hasInteractable={true}
          interactLabel="Open"
          onMoveVectorChange={onMoveVectorChange}
          onJump={onJump}
          onToggleBuildMode={onToggleBuildMode}
          onInteract={onInteract}
        />
      </ChakraProvider>
    );

    expect(screen.queryByTestId('touch-attack-pad')).not.toBeInTheDocument();

    const stick = screen.getByTestId('touch-move-joystick');
    fireEvent.pointerDown(stick, { pointerId: 1, clientX: 25, clientY: 0 });
    expect(onMoveVectorChange).toHaveBeenCalled();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Jump' }), {
      pointerId: 2,
    });
    expect(onJump).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle build mode' }));
    expect(onToggleBuildMode).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onInteract).toHaveBeenCalledTimes(1);
  });
});
