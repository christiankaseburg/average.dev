import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { InteractionPromptHud } from './InteractionPromptHud';

describe('InteractionPromptHud', () => {
  it('renders nothing when no candidate is nearby and triggers interaction on click', () => {
    const onInteract = vi.fn();
    const { rerender } = render(
      <ChakraProvider value={system}>
        <InteractionPromptHud candidate={null} onInteract={onInteract} />
      </ChakraProvider>
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    rerender(
      <ChakraProvider value={system}>
        <InteractionPromptHud
          candidate={{
            objectId: 'gate_1',
            kind: 'structure',
            interactionId: 'wooden_gate_toggle',
            hotkey: 'E',
            promptLabel: 'Open Wood Gate',
            currentState: 'closed',
            distanceMeters: 2.1,
          }}
          onInteract={onInteract}
        />
      </ChakraProvider>
    );

    const btn = screen.getByRole('button', { name: /Open Wood Gate/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onInteract).toHaveBeenCalledTimes(1);
  });
});
