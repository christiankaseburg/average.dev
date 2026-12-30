import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameSessionProvider } from '../../context/GameSessionContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { GamePauseMenu } from './GamePauseMenu';

describe('GamePauseMenu', () => {
  it('renders Resume, Settings (inline), Leave, End Game (host), Copy Link, and Camera toggle', () => {
    const onResume = vi.fn();
    const onLeaveGame = vi.fn();
    const onEndGame = vi.fn();
    const onCopyShareLink = vi.fn();
    const onChangeCameraMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <GameSessionProvider>
            <GamePauseMenu
              isOpen={true}
              roomId="room-7"
              gameName="Iron Hall"
              playerCount={2}
              copied={false}
              isLeader={true}
              cameraMode="three-quarter"
              onResume={onResume}
              onLeaveGame={onLeaveGame}
              onEndGame={onEndGame}
              onCopyShareLink={onCopyShareLink}
              onChangeCameraMode={onChangeCameraMode}
            />
          </GameSessionProvider>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'PAUSED' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Resume Game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave Game' }));
    fireEvent.click(screen.getByRole('button', { name: 'End Game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    fireEvent.click(screen.getByRole('button', { name: '3rd Person' }));

    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onLeaveGame).toHaveBeenCalledTimes(1);
    expect(onEndGame).toHaveBeenCalledTimes(1);
    expect(onCopyShareLink).toHaveBeenCalledTimes(1);
    expect(onChangeCameraMode).toHaveBeenCalledWith('third-person');

    // Open inline Settings and return cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const settingsDialog = screen.getByRole('dialog', { name: 'Game settings' });
    expect(settingsDialog).toHaveStyle({
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      alignItems: 'flex-start',
    });
    expect(screen.getByRole('tab', { name: /Graphics/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'PAUSED' })).toBeInTheDocument();
  });

  it('disables End Game with themed tooltip for non-leader players', async () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <GameSessionProvider>
            <GamePauseMenu
              isOpen={true}
              roomId="room-7"
              gameName="Iron Hall"
              playerCount={2}
              copied={false}
              isLeader={false}
              cameraMode="three-quarter"
              onResume={vi.fn()}
              onLeaveGame={vi.fn()}
              onEndGame={vi.fn()}
              onCopyShareLink={vi.fn()}
              onChangeCameraMode={vi.fn()}
            />
          </GameSessionProvider>
        </ThemeProvider>
      </ChakraProvider>
    );

    const endBtn = screen.getByRole('button', { name: 'End Game' });
    expect(endBtn).toBeDisabled();
    fireEvent.click(endBtn.parentElement as HTMLElement);
    expect(
      await screen.findByText('Only the party leader can end the match for everyone.')
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(endBtn).toBeDisabled();
    });
  });
});
