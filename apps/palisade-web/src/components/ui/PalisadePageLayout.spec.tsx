import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { PalisadePageLayout } from './PalisadePageLayout';

describe('PalisadePageLayout', () => {
  it('renders PALISADE crest with subtitle heading, Back to Menu action, and non-fixed top-right theme toggle', () => {
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadePageLayout
            backLabel="Back to Menu"
            subtitle="Find Games"
            onBack={onBack}
          >
            <div>Page body</div>
          </PalisadePageLayout>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByText('PALISADE')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Find Games' })).toBeInTheDocument();
    expect(screen.getByText('Page body')).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: /Switch to (light|dark) theme/i });
    const toggleWrapper = toggle.closest('.palisade-theme-toggle-slot');
    expect(toggleWrapper).not.toBeNull();
    expect(toggleWrapper?.parentElement).not.toHaveStyle({ position: 'fixed' });

    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders PALISADE itself as the h1 heading when no subtitle is passed (Home mode)', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadePageLayout crestSize="lg">
            <div>Home menu</div>
          </PalisadePageLayout>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'PALISADE' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to Menu' })).not.toBeInTheDocument();
  });
});
