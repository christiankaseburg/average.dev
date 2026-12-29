import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { LandingView } from './LandingView';

describe('LandingView', () => {
  it('renders the five menu options in the required order and invokes callbacks', () => {
    const onStartGame = vi.fn();
    const onFindGame = vi.fn();
    const onCustomizeCharacter = vi.fn();
    const onOpenDevStudio = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <LandingView
            onCustomizeCharacter={onCustomizeCharacter}
            onFindGame={onFindGame}
            onOpenDevStudio={onOpenDevStudio}
            onOpenSettings={onOpenSettings}
            onStartGame={onStartGame}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: /PALISADE/i })).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: 'Start Game' });
    const findBtn = screen.getByRole('button', { name: 'Find Game' });
    const characterBtn = screen.getByRole('button', { name: 'Customize Character' });
    const studioBtn = screen.getByRole('button', { name: 'Developer Studio' });
    const settingsBtn = screen.getByRole('button', { name: 'Settings' });

    // Confirm exact DOM order: Start Game -> Find Game -> Customize Character -> Developer Studio -> Settings
    expect(startBtn.compareDocumentPosition(findBtn)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(findBtn.compareDocumentPosition(characterBtn)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(characterBtn.compareDocumentPosition(studioBtn)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(studioBtn.compareDocumentPosition(settingsBtn)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );

    fireEvent.click(startBtn);
    fireEvent.click(findBtn);
    fireEvent.click(characterBtn);
    fireEvent.click(studioBtn);
    fireEvent.click(settingsBtn);

    expect(onStartGame).toHaveBeenCalledTimes(1);
    expect(onFindGame).toHaveBeenCalledTimes(1);
    expect(onCustomizeCharacter).toHaveBeenCalledTimes(1);
    expect(onOpenDevStudio).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('displays server error alert when startError is provided', () => {
    render(
      <ChakraProvider value={system}>
        <LandingView
          startError="Server offline"
          onCustomizeCharacter={vi.fn()}
          onFindGame={vi.fn()}
          onOpenDevStudio={vi.fn()}
          onOpenSettings={vi.fn()}
          onStartGame={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Server offline');
  });
});