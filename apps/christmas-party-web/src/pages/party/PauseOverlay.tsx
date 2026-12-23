import { Box, Button, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { MINIGAME_REGISTRY, isMinigameId } from '@average.dev/christmas-party-shared';
import { useEffect, useRef, useState } from 'react';
import { usePartyActions } from '../../providers/partyActionsContext';
import type { PauseView } from '../../state/partyStore';
import { usePartySnapshot, usePartyStoreInstance } from '../../state/usePartyStore';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { ControlsDialog } from '../../ui/ControlsDialog';
import { SettingsDialog } from '../../ui/SettingsDialog';
import { canPause, isSelfPauser, isTypingTarget } from './usePauseControls';

export interface PauseOverlayViewProps {
  pause: PauseView;
  isPauser: boolean;
  isLeader: boolean;
  onResume: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onLeave: () => void;
  onEndGame: () => void;
}

function ResumeCountdown({ seconds }: { seconds: number }) {
  return (
    <Stack align="center" gap="2" role="status" aria-live="assertive">
      <Text fontSize="2xl" fontWeight="700" color="gold.300">
        Get ready!
      </Text>
      <Text fontSize="9xl" lineHeight="1" fontWeight="700" color="white" textShadow="0 8px 0 #D7263D">
        {seconds}
      </Text>
    </Stack>
  );
}

/** Presentational pause screen. Every client sees it; the buttons depend on the viewer's role. */
export function PauseOverlayView({
  pause,
  isPauser,
  isLeader,
  onResume,
  onOpenSettings,
  onOpenControls,
  onLeave,
  onEndGame,
}: PauseOverlayViewProps) {
  const canResume = isPauser || isLeader;
  const showEndGame = isPauser || isLeader;

  return (
    <Box
      position="fixed"
      inset="0"
      zIndex={30}
      display="grid"
      placeItems="center"
      p="4"
      bg="rgba(15, 51, 32, 0.72)"
      backdropFilter="blur(6px)"
      role="dialog"
      aria-modal="true"
      aria-label="Game paused"
    >
      {pause.resumeCountdown > 0 ? (
        <ResumeCountdown seconds={pause.resumeCountdown} />
      ) : (
        <Stack
          gap="4"
          w="full"
          maxW="380px"
          bg="snow.50"
          borderRadius="card"
          boxShadow="card"
          p="6"
          textAlign="center"
        >
          <Heading size="3xl" color="cranberry.600">
            ⏸ Paused by {pause.pausedByName || 'a player'}
          </Heading>
          <Text color="text.muted">Auto-resumes in {pause.secondsRemaining}s</Text>
          {canResume ? (
            <Button size="lg" colorPalette="pine" onClick={onResume}>
              ▶ Resume
            </Button>
          ) : null}
          <Flex gap="3">
            <Button flex="1" variant="outline" colorPalette="pine" onClick={onOpenSettings}>
              ⚙️ Settings
            </Button>
            <Button flex="1" variant="outline" colorPalette="pine" onClick={onOpenControls}>
              🎮 Controls
            </Button>
          </Flex>
          <Button variant="outline" colorPalette="cranberry" onClick={onLeave}>
            🚪 Leave Party
          </Button>
          {showEndGame ? (
            <Box>
              <Button
                w="full"
                colorPalette="cranberry"
                disabled={!isLeader}
                aria-describedby={isLeader ? undefined : 'end-game-hint'}
                onClick={onEndGame}
              >
                🛑 End Game
              </Button>
              {isLeader ? null : (
                <Text id="end-game-hint" mt="1" fontSize="sm" color="text.muted">
                  Only the party leader can end the game
                </Text>
              )}
            </Box>
          ) : null}
        </Stack>
      )}
    </Box>
  );
}

type Panel = 'settings' | 'controls' | 'leave' | 'end' | null;

/** Container: Esc hotkey, global pause state and the nested dialogs. */
export function PauseOverlay() {
  const store = usePartyStoreInstance();
  const { leaveParty } = usePartyActions();
  const snapshot = usePartySnapshot();
  const [panel, setPanel] = useState<Panel>(null);
  const panelOpen = useRef(false);

  useEffect(() => {
    panelOpen.current = panel !== null;
  }, [panel]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.repeat || isTypingTarget(event.target)) return;
      if (panelOpen.current) return; // Esc closes the open dialog instead.
      const current = store.getSnapshot();
      if (canPause(current)) {
        store.pauseGame();
      } else if (isSelfPauser(current) && current.pause.resumeCountdown <= 0) {
        store.resumeGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);

  const { pause } = snapshot;
  const controlScheme = isMinigameId(snapshot.currentMinigameId)
    ? (MINIGAME_REGISTRY[snapshot.currentMinigameId].controls ?? 'on_foot')
    : 'on_foot';
  if (!pause.paused && pause.resumeCountdown <= 0) return null;

  return (
    <>
      <PauseOverlayView
        pause={pause}
        isPauser={isSelfPauser(snapshot)}
        isLeader={snapshot.isLeader}
        onResume={() => store.resumeGame()}
        onOpenSettings={() => setPanel('settings')}
        onOpenControls={() => setPanel('controls')}
        onLeave={() => setPanel('leave')}
        onEndGame={() => setPanel('end')}
      />
      <SettingsDialog open={panel === 'settings'} showName={false} onClose={() => setPanel(null)} />
      <ControlsDialog open={panel === 'controls'} onClose={() => setPanel(null)} scheme={controlScheme} />
      <ConfirmDialog
        open={panel === 'leave'}
        title="Leave the party?"
        description="You'll leave the game in progress."
        confirmLabel="Leave"
        onConfirm={() => {
          setPanel(null);
          void leaveParty();
        }}
        onCancel={() => setPanel(null)}
      />
      <ConfirmDialog
        open={panel === 'end'}
        title="End the game?"
        description="Everyone goes back to the lobby."
        confirmLabel="End Game"
        onConfirm={() => {
          setPanel(null);
          store.endGame();
        }}
        onCancel={() => setPanel(null)}
      />
    </>
  );
}
