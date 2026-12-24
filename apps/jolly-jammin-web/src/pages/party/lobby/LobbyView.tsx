import { Box, Flex, Stack } from '@chakra-ui/react';
import { useEffect, useRef, useState } from 'react';
import { usePartyActions } from '../../../providers/partyActionsContext';
import { resolveActiveSeason } from '../../../season/season';
import { useSettings } from '../../../settings/settingsStore';
import { usePartySnapshot, usePartyStoreInstance } from '../../../state/usePartyStore';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import { PartyPageShell } from '../../../ui/LobbyPrimitives';
import { SettingsDialog } from '../../../ui/SettingsDialog';
import { toaster } from '../../../ui/toaster';
import { SeasonalDateBadge } from '../../landing/SeasonalDateBadge';
import { CharacterPicker } from './CharacterPicker';
import { InviteCard } from './InviteCard';
import { LobbyActions } from './LobbyActions';
import { ModePicker } from './ModePicker';
import { PlayerList } from './PlayerList';
import { getStartBlockReason } from './startGate';

type ConfirmKind =
  | { kind: 'leave' }
  | { kind: 'disband' }
  | { kind: 'kick'; sessionId: string; name: string }
  | { kind: 'transfer'; sessionId: string; name: string }
  | null;

/**
 * Vertically stacked lobby layout:
 * 1. Pinned floating header (wordmark, room title, room code, copy link, settings)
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
  const prevLeaderIdRef = useRef<string | null>(null);

  const { self, isLeader, players, selfSessionId } = snapshot;
  const reason = getStartBlockReason(snapshot);
  const currentLeader = players.find((p) => p.isLeader) ?? null;

  // Clear pending kick/transfer confirmation if the target disappears (or disconnects for transfer).
  useEffect(() => {
    if (!confirm || (confirm.kind !== 'kick' && confirm.kind !== 'transfer')) return;
    const target = players.find((p) => p.sessionId === confirm.sessionId);
    if (!target || (confirm.kind === 'transfer' && !target.connected)) {
      setConfirm(null);
    }
  }, [confirm, players]);

  // Announce leadership changes after initial mount.
  useEffect(() => {
    if (!currentLeader) return;
    const prevId = prevLeaderIdRef.current;
    prevLeaderIdRef.current = currentLeader.sessionId;
    if (prevId === null || prevId === currentLeader.sessionId) return;
    if (currentLeader.sessionId === selfSessionId) {
      toaster.create({ description: 'You are now the party leader!', type: 'success' });
      return;
    }
    toaster.create({ description: `${currentLeader.name} is now the party leader.`, type: 'info' });
  }, [currentLeader, selfSessionId]);

  const confirmLeaveOrDisband = async (kind: 'leave' | 'disband'): Promise<void> => {
    setConfirm(null);
    if (kind === 'disband') store.disbandParty();
    await leaveParty();
  };

  const confirmKick = (sessionId: string): void => {
    setConfirm(null);
    store.kickPlayer(sessionId);
  };

  const confirmTransfer = (sessionId: string): void => {
    setConfirm(null);
    store.transferLeader(sessionId);
  };

  const openKickConfirm = (sessionId: string): void => {
    const target = players.find((p) => p.sessionId === sessionId);
    if (target) setConfirm({ kind: 'kick', sessionId: target.sessionId, name: target.name });
  };

  const openTransferConfirm = (sessionId: string): void => {
    const target = players.find((p) => p.sessionId === sessionId);
    if (target && target.connected) {
      setConfirm({ kind: 'transfer', sessionId: target.sessionId, name: target.name });
    }
  };

  const leaveDescription =
    isLeader && players.length > 1
      ? 'Leadership will pass to another player. You can always rejoin if there is room.'
      : "You can always rejoin from the party list if there's room.";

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
          onGoHome={() => setConfirm({ kind: 'leave' })}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <Stack flex="1" minH="0" overflowY="auto" gap="2.5" pr="0.5" py="0.5">
          <PlayerList
            players={players}
            selfSessionId={selfSessionId}
            isLeader={isLeader}
            onKick={openKickConfirm}
            onTransferLeader={openTransferConfirm}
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
          onLeave={() => setConfirm({ kind: 'leave' })}
          onDisband={() => setConfirm({ kind: 'disband' })}
        />
      </Flex>

      <Box
        position="fixed"
        bottom="4"
        right="5"
        zIndex={2}
        pointerEvents="none"
        display="none"
        css={{ '@media (min-width: 1440px)': { display: 'block' } }}
      >
        <SeasonalDateBadge season={season} compact />
      </Box>

      <SettingsDialog open={settingsOpen} showName={false} onClose={() => setSettingsOpen(false)} />
      <ConfirmDialog
        open={confirm?.kind === 'leave'}
        title="Leave the party?"
        description={leaveDescription}
        confirmLabel="Leave"
        onConfirm={() => void confirmLeaveOrDisband('leave')}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'disband'}
        title="Disband the party?"
        description="Everyone will be sent home. This can't be undone."
        confirmLabel="Disband"
        onConfirm={() => void confirmLeaveOrDisband('disband')}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'kick'}
        title={confirm?.kind === 'kick' ? `Kick ${confirm.name}?` : ''}
        description="They will be removed from the party right away."
        confirmLabel="Kick"
        tone="danger"
        onConfirm={() => {
          if (confirm?.kind === 'kick') confirmKick(confirm.sessionId);
        }}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'transfer'}
        title={confirm?.kind === 'transfer' ? `Make ${confirm.name} leader?` : ''}
        description="They will take over choosing games, starting, and managing the party."
        confirmLabel="Make leader"
        tone="primary"
        onConfirm={() => {
          if (confirm?.kind === 'transfer') confirmTransfer(confirm.sessionId);
        }}
        onCancel={() => setConfirm(null)}
      />
    </PartyPageShell>
  );
}
