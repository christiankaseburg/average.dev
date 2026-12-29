import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { PalisadeThemeToggle } from './PalisadeThemeToggle';

describe('PalisadeThemeToggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    let meta = document.head.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'color-scheme');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'light dark');
  });

  it('switches between light and dark mode without rendering any Theme/Light/Dark label by default', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadeThemeToggle />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.queryByText(/Light Mode/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dark Mode/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Theme$/i)).not.toBeInTheDocument();

    const btn = screen.getByRole('button', { name: 'Switch to dark theme' });
    fireEvent.click(btn);
    expect(
      screen.getByRole('button', { name: 'Switch to light theme' })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/^Theme$/i)).not.toBeInTheDocument();
  });

  it('renders the Theme label horizontally in front of the toggle when showLabel is true', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadeThemeToggle showLabel={true} />
        </ThemeProvider>
      </ChakraProvider>
    );

    const label = screen.getByText('Theme');
    const btn = screen.getByRole('button', { name: 'Switch to dark theme' });
    expect(label.compareDocumentPosition(btn)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });
});
