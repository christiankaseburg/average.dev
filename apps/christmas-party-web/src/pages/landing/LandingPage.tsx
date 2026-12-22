import { Box, Button, Flex, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { clearReconnect } from '../../network/colyseusClient';
import { usePartyActions } from '../../providers/partyActionsContext';
import { settingsStore, useSettings } from '../../settings/settingsStore';
import { usePartyStoreInstance } from '../../state/usePartyStore';
import { NameDialog } from '../../ui/NameDialog';
import { SettingsDialog } from '../../ui/SettingsDialog';
import { SnowBackdrop } from '../../ui/SnowBackdrop';
import { HostDialog } from './HostDialog';
import { LandingHero } from './LandingHero';
import { LobbyListCard } from './LobbyListCard';
import { useLobbyList } from './useLobbyList';

type PendingAction = { kind: 'host' } | { kind: 'join'; roomId: string };

export function LandingPage() {
  const store = usePartyStoreInstance();
  const actions = usePartyActions();
  const settings = useSettings();
  const lobbyState = useLobbyList();

  const [hostOpen, setHostOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [hosting, setHosting] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  // Coming back here (e.g. browser Back) means we are no longer in a party.
  useEffect(() => {
    if (store.getSnapshot().status === 'idle') return;
    clearReconnect();
    void store.leave();
  }, [store]);

  const hasName = settings.playerName.trim().length > 0;

  const runJoin = async (roomId: string): Promise<void> => {
    setJoiningId(roomId);
    await actions.joinParty(roomId);
    setJoiningId(null);
  };

  const runHost = async (lobbyName: string): Promise<void> => {
    setHosting(true);
    const ok = await actions.hostParty(lobbyName);
    setHosting(false);
    if (ok) setHostOpen(false);
  };

  const requestHost = (): void => {
    if (hasName) setHostOpen(true);
    else setPending({ kind: 'host' });
  };

  const requestJoin = (roomId: string): void => {
    if (hasName) void runJoin(roomId);
    else setPending({ kind: 'join', roomId });
  };

  const submitName = (name: string): void => {
    settingsStore.update({ playerName: name });
    const action = pending;
    setPending(null);
    if (action?.kind === 'host') setHostOpen(true);
    if (action?.kind === 'join') void runJoin(action.roomId);
  };

  return (
    <Box position="relative" h="100dvh" overflowY="auto" overflowX="hidden">
      <SnowBackdrop />
      <Box
        position="relative"
        zIndex={1}
        maxW="1100px"
        mx="auto"
        minH="100%"
        px={{ base: '4', md: '8' }}
        py={{ base: '8', md: '10' }}
        pt="max(2rem, env(safe-area-inset-top))"
        display="flex"
        alignItems="center"
      >
        <SimpleGrid columns={{ base: 1, lg: 2 }} gap={{ base: '8', lg: '12' }} w="full" alignItems="center">
          <Stack gap="6" align={{ base: 'center', lg: 'flex-start' }}>
            <LandingHero />
            <Flex gap="3" wrap="wrap" justify={{ base: 'center', lg: 'flex-start' }}>
              <Button colorPalette="cranberry" size="xl" onClick={requestHost}>
                🎅 Host Game
              </Button>
              <Button colorPalette="pine" variant="outline" size="xl" bg="white" onClick={() => setSettingsOpen(true)}>
                ⚙️ Settings
              </Button>
            </Flex>
            {hasName ? (
              <Text color="text.muted">
                Playing as <b>{settings.playerName}</b>
              </Text>
            ) : null}
          </Stack>
          <LobbyListCard state={lobbyState} joiningId={joiningId} onJoin={requestJoin} />
        </SimpleGrid>
      </Box>

      <HostDialog
        open={hostOpen}
        playerName={settings.playerName}
        busy={hosting}
        onSubmit={(name) => void runHost(name)}
        onCancel={() => setHostOpen(false)}
      />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <NameDialog open={pending !== null} onSubmit={submitName} onCancel={() => setPending(null)} />
    </Box>
  );
}
