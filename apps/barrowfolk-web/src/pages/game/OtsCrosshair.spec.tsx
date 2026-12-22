import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OtsCrosshair } from './OtsCrosshair';

describe('OtsCrosshair', () => {
  it('renders nothing when hidden', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <OtsCrosshair
          visible={false}
          isPointerLocked={false}
          isAdsActive={false}
          isTouchDevice={false}
          isDrawerOpen={false}
        />
      </ChakraProvider>
    );

    expect(screen.queryByTestId('ots-crosshair')).toBeNull();
  });

  it('shows pointer-lock hint only when unlocked on desktop with no drawer open', () => {
    const { rerender } = render(
      <ChakraProvider value={defaultSystem}>
        <OtsCrosshair
          visible
          isPointerLocked={false}
          isAdsActive={false}
          isTouchDevice={false}
          isDrawerOpen={false}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('ots-crosshair')).toBeTruthy();
    expect(screen.getByTestId('ots-pointer-lock-hint')).toBeTruthy();

    rerender(
      <ChakraProvider value={defaultSystem}>
        <OtsCrosshair
          visible
          isPointerLocked
          isAdsActive
          isTouchDevice={false}
          isDrawerOpen={false}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('ots-crosshair')).toBeTruthy();
    expect(screen.queryByTestId('ots-pointer-lock-hint')).toBeNull();

    rerender(
      <ChakraProvider value={defaultSystem}>
        <OtsCrosshair
          visible
          isPointerLocked={false}
          isAdsActive={false}
          isTouchDevice
          isDrawerOpen={false}
        />
      </ChakraProvider>
    );

    expect(screen.queryByTestId('ots-pointer-lock-hint')).toBeNull();
  });
});
