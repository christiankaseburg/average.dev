import { Box, SimpleGrid, Stack } from '@chakra-ui/react';
import { useState } from 'react';
import { usePartyActions } from '../../../providers/partyActionsContext';
import { usePartySnapshot, usePartyStoreInstance } from '../../../state/usePartyStore';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import { SnowBackdrop } from '../../../ui/SnowBackdrop';
import { CharacterPicker } from './CharacterPicker';
import { InviteCard } from './InviteCard';
import { LobbyActions } from './LobbyActions';
import { ModePicker } from './ModePicker';
import { PlayerList } from './PlayerList';
import { getStartBlockReason } from './startGate';

type ConfirmKind = 'leave' | 'disband' | null;

/** Container for the lobby phase: wires the presentational pieces to the party store. */
export function LobbyView() {
  const store = usePartyStoreInstance();
  const { leaveParty } = usePartyActions();
  const snapshot = usePartySnapshot();
  const [confirm, setConfirm] = useState<ConfirmKind>(null);

  const { self, isLeader, players, selfSessionId } = snapshot;
  const reason = getStartBlockReason(snapshot);

  const confirmAction = async (): Promise<void> => {
    const kind = confirm;
    setConfirm(null);
    if (kind === 'disband') store.disbandParty();
    await leaveParty();
  };

  return (
    <Box position="relative" h="100dvh" overflowY="auto" overflowX="hidden">
      <SnowBackdrop />
      <Stack
        position="relative"
        zIndex={1}
        maxW="1280px"
        mx="auto"
        minH="100%"
        gap="4"
        px={{ base: '3', md: '6' }}
        pt="max(1rem, env(safe-area-inset-top))"
        pb="0"
      >
        <InviteCard lobbyName={snapshot.lobbyName} roomId={snapshot.roomId} origin={window.location.origin} />
        <SimpleGrid columns={{ base: 1, lg: 3 }} gap="4" templateColumns={{ lg: '340px 1fr 340px' }} flex="1">
          <CharacterPicker
            players={players}
            selfSessionId={selfSessionId}
            onSelect={(id) => store.selectCharacter(id)}
          />
          <ModePicker
            modeKind={snapshot.modeKind}
            singleMinigameId={snapshot.singleMinigameId}
            isLeader={isLeader}
            onSelect={(mode) => store.setMode(mode)}
          />
          <PlayerList
            players={players}
            selfSessionId={selfSessionId}
            isLeader={isLeader}
            onKick={(sessionId) => store.kickPlayer(sessionId)}
          />
        </SimpleGrid>
        <LobbyActions
          self={self}
          isLeader={isLeader}
          startBlockReason={reason}
          onToggleReady={() => store.setReady(!self?.isReady)}
          onStart={() => store.startParty()}
          onLeave={() => setConfirm('leave')}
          onDisband={() => setConfirm('disband')}
        />
      </Stack>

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
    </Box>
  );
}
