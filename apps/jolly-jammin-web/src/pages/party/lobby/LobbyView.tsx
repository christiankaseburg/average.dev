import { Flex, Stack } from '@chakra-ui/react';
import { useState } from 'react';
import { usePartyActions } from '../../../providers/partyActionsContext';
import { resolveActiveSeason } from '../../../season/season';
import { useSettings } from '../../../settings/settingsStore';
import { usePartySnapshot, usePartyStoreInstance } from '../../../state/usePartyStore';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import { PartyPageShell } from '../../../ui/LobbyPrimitives';
import { SettingsDialog } from '../../../ui/SettingsDialog';
import { CharacterPicker } from './CharacterPicker';
import { InviteCard } from './InviteCard';
import { LobbyActions } from './LobbyActions';
import { ModePicker } from './ModePicker';
import { PlayerList } from './PlayerList';
import { getStartBlockReason } from './startGate';

type ConfirmKind = 'leave' | 'disband' | null;

/**
 * Vertically stacked lobby layout:
 * 1. Pinned floating header (wordmark, room title, season badge, room code, copy link, settings)
 * 2. Scrollable content stack: Players -> Character carousel -> Extendable Game Mode Picker
 * 3. Always-pinned bottom action footer (Ready up, Start, Leave/Disband)
 */
export function LobbyView() {
  const store = usePartyStoreInstance();
  const { leaveParty } = usePartyActions();
  const settings = useSettings();
  const season = resolveActiveSeason(settings.seasonPreview);
  const snapshot = usePartySnapshot();
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { self, isLeader, players, selfSessionId } = snapshot;
  const reason = getStartBlockReason(snapshot);

  const confirmAction = async (): Promise<void> => {
    const kind = confirm;
    setConfirm(null);
    if (kind === 'disband') store.disbandParty();
    await leaveParty();
  };

  return (
    <PartyPageShell season={season} particleCount={20} lockViewport>
      <Flex
        direction="column"
        maxW="980px"
        w="full"
        mx="auto"
        h="100dvh"
        gap="2.5"
        px={{ base: '3', md: '6' }}
        pt="max(0.65rem, env(safe-area-inset-top))"
        pb="max(0.65rem, env(safe-area-inset-bottom))"
      >
        <InviteCard
          lobbyName={snapshot.lobbyName}
          roomId={snapshot.roomId}
          origin={window.location.origin}
          season={season}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <Stack flex="1" minH="0" overflowY="auto" gap="2.5" pr="0.5" py="0.5">
          <PlayerList
            players={players}
            selfSessionId={selfSessionId}
            isLeader={isLeader}
            onKick={(sessionId) => store.kickPlayer(sessionId)}
          />
          <CharacterPicker
            players={players}
            selfSessionId={selfSessionId}
            onSelect={(id) => store.selectCharacter(id)}
          />
          <ModePicker
            modeKind={snapshot.modeKind}
            singleMinigameId={snapshot.singleMinigameId}
            tournamentMinigameIds={snapshot.tournamentMinigameIds}
            gameSettings={snapshot.gameSettings}
            isLeader={isLeader}
            onSelect={(mode) => store.setMode(mode)}
            onSetGameSetting={(payload) => store.setGameSetting(payload)}
          />
        </Stack>

        <LobbyActions
          self={self}
          isLeader={isLeader}
          startBlockReason={reason}
          onToggleReady={() => store.setReady(!self?.isReady)}
          onStart={() => store.startParty()}
          onLeave={() => setConfirm('leave')}
          onDisband={() => setConfirm('disband')}
        />
      </Flex>

      <SettingsDialog open={settingsOpen} showName={false} onClose={() => setSettingsOpen(false)} />
      <ConfirmDialog
        open={confirm === 'leave'}
        title="Leave the party?"
        description="You can always rejoin from the party list if there's room."
        confirmLabel="Leave"
        onConfirm={() => void confirmAction()}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'disband'}
        title="Disband the party?"
        description="Everyone will be sent home. This can't be undone."
        confirmLabel="Disband"
        onConfirm={() => void confirmAction()}
        onCancel={() => setConfirm(null)}
      />
    </PartyPageShell>
  );
}
