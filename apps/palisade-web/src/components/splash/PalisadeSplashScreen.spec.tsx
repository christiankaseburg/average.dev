import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { PalisadeSplashScreen } from './PalisadeSplashScreen';

describe('PalisadeSplashScreen', () => {
  it('renders progress bar, status text, and tip', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadeSplashScreen
            statusText="Loading Settler (0/1)..."
            progressPercent={72}
            tip="Build walls before nightfall."
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByText('PALISADE')).toBeInTheDocument();
    expect(screen.getByText('Loading Settler (0/1)...')).toBeInTheDocument();
    expect(screen.getByText('72%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '72');
    expect(screen.getByText('Build walls before nightfall.')).toBeInTheDocument();
  });
});
