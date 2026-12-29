import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { PalisadeInfoBox } from './PalisadeInfoBox';

describe('PalisadeInfoBox', () => {
  it('shows info box on click and hover even when wrapping a disabled button', async () => {
    render(
      <ChakraProvider value={system}>
        <PalisadeInfoBox
          enabled={true}
          content="Waiting for every player to Ready Up."
        >
          <button type="button" disabled={true}>
            Start Game
          </button>
        </PalisadeInfoBox>
      </ChakraProvider>
    );

    const button = screen.getByRole('button', { name: 'Start Game' });
    const wrapper = button.parentElement as HTMLElement;

    // Click pins open
    fireEvent.click(wrapper);
    expect(
      await screen.findByText('Waiting for every player to Ready Up.')
    ).toBeInTheDocument();

    // Second click closes it
    fireEvent.click(wrapper);
    await waitFor(() => {
      expect(
        screen.queryByText('Waiting for every player to Ready Up.')
      ).not.toBeInTheDocument();
    });

    // Hover opens and mouseLeave closes
    fireEvent.mouseEnter(wrapper);
    expect(
      await screen.findByText('Waiting for every player to Ready Up.')
    ).toBeInTheDocument();

    fireEvent.mouseLeave(wrapper);
    await waitFor(() => {
      expect(
        screen.queryByText('Waiting for every player to Ready Up.')
      ).not.toBeInTheDocument();
    });
  });

  it('opens on hover without blocking clicks when triggerOnClick is false', async () => {
    const onClick = vi.fn();
    render(
      <ChakraProvider value={system}>
        <PalisadeInfoBox
          triggerOnClick={false}
          content="Kick Player"
        >
          <button type="button" onClick={onClick}>
            Kick
          </button>
        </PalisadeInfoBox>
      </ChakraProvider>
    );

    const button = screen.getByRole('button', { name: 'Kick' });
    fireEvent.mouseEnter(button.parentElement as HTMLElement);
    expect(await screen.findByText('Kick Player')).toBeInTheDocument();

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByText('Kick Player')).not.toBeInTheDocument();
    });
  });

  it('renders children directly without tooltip wrapper when disabled', () => {
    render(
      <ChakraProvider value={system}>
        <PalisadeInfoBox
          enabled={false}
          content="Waiting for every player to Ready Up."
        >
          <button type="button">Start Game</button>
        </PalisadeInfoBox>
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    expect(
      screen.queryByText('Waiting for every player to Ready Up.')
    ).not.toBeInTheDocument();
  });
});
