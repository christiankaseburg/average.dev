import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { EliminatedOverlay } from './EliminatedOverlay';

describe('EliminatedOverlay', () => {
  it('calls respawn and optional host reset round actions', () => {
    const onRespawn = vi.fn();
    const onResetRound = vi.fn();
    render(
      <ChakraProvider value={system}>
        <EliminatedOverlay
          visible
          canResetRound
          onRespawn={onRespawn}
          onResetRound={onResetRound}
        />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Respawn/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reset Round/i }));
    expect(onRespawn).toHaveBeenCalledTimes(1);
    expect(onResetRound).toHaveBeenCalledTimes(1);
  });
});
