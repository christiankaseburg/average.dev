import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { system } from '../../theme/system';
import { MobileLandscapeGate } from './MobileLandscapeGate';

describe('MobileLandscapeGate', () => {
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: originalWidth, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: originalHeight, writable: true });
  });

  it('shows rotate prompt on mobile portrait and hides on landscape', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, writable: true });

    const { rerender } = render(
      <ChakraProvider value={system}>
        <MobileLandscapeGate active={true} />
      </ChakraProvider>
    );

    expect(
      screen.getByRole('dialog', { name: 'Rotate device to landscape' })
    ).toBeInTheDocument();

    Object.defineProperty(window, 'innerWidth', { value: 844, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 390, writable: true });
    window.dispatchEvent(new Event('resize'));

    rerender(
      <ChakraProvider value={system}>
        <MobileLandscapeGate active={true} />
      </ChakraProvider>
    );

    expect(
      screen.queryByRole('dialog', { name: 'Rotate device to landscape' })
    ).not.toBeInTheDocument();
  });
});
