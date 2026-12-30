import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { MobileLandscapeGate } from './MobileLandscapeGate';

describe('MobileLandscapeGate', () => {
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;
  const originalFullscreenDescriptor = Object.getOwnPropertyDescriptor(
    document.documentElement,
    'requestFullscreen'
  );
  const originalOrientationDescriptor = Object.getOwnPropertyDescriptor(
    window.screen,
    'orientation'
  );

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: originalWidth, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: originalHeight, writable: true });
    if (originalFullscreenDescriptor) {
      Object.defineProperty(
        document.documentElement,
        'requestFullscreen',
        originalFullscreenDescriptor
      );
    } else {
      delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen;
    }
    if (originalOrientationDescriptor) {
      Object.defineProperty(window.screen, 'orientation', originalOrientationDescriptor);
    } else {
      delete (window.screen as { orientation?: unknown }).orientation;
    }
  });

  const setViewport = (width: number, height: number): void => {
    Object.defineProperty(window, 'innerWidth', { value: width, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: height, writable: true });
  };

  it('shows rotate prompt on mobile portrait and hides on landscape', () => {
    setViewport(390, 844);

    const { rerender } = render(
      <ChakraProvider value={system}>
        <MobileLandscapeGate active={true} />
      </ChakraProvider>
    );

    const dialog = screen.getByRole('dialog', {
      name: 'Rotate device to landscape',
    });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveStyle({
      overflowY: 'auto',
      overscrollBehavior: 'contain',
    });

    setViewport(844, 390);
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

  it('omits fullscreen button when orientation lock is unsupported and allows continuing in portrait', () => {
    setViewport(390, 844);
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.screen, 'orientation', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    render(
      <ChakraProvider value={system}>
        <MobileLandscapeGate active={true} />
      </ChakraProvider>
    );

    expect(
      screen.queryByRole('button', { name: /Enter Landscape Fullscreen/i })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/isn't supported in this browser/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue in Portrait/i }));
    expect(
      screen.queryByRole('dialog', { name: 'Rotate device to landscape' })
    ).not.toBeInTheDocument();
  });

  it('requests fullscreen and locks landscape when supported', async () => {
    setViewport(390, 844);
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const lock = vi.fn().mockImplementation(async () => {
      setViewport(844, 390);
      window.dispatchEvent(new Event('resize'));
    });

    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      value: requestFullscreen,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.screen, 'orientation', {
      value: {
        lock,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
      writable: true,
    });

    render(
      <ChakraProvider value={system}>
        <MobileLandscapeGate active={true} />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Enter Landscape Fullscreen/i }));

    await waitFor(() => {
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
      expect(lock).toHaveBeenCalledWith('landscape');
    });
  });

  it('shows a polite status fallback message when orientation lock is rejected', async () => {
    setViewport(390, 844);
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const lock = vi.fn().mockRejectedValue(new Error('NotSupportedError'));

    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      value: requestFullscreen,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.screen, 'orientation', {
      value: {
        lock,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
      writable: true,
    });

    render(
      <ChakraProvider value={system}>
        <MobileLandscapeGate active={true} />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Enter Landscape Fullscreen/i }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/Automatic rotation was blocked/i);
  });
});
