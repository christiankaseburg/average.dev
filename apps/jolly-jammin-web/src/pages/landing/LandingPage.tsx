import { Badge, Box, Button, Flex, Heading, IconButton, Input, SimpleGrid, Stack, Text, chakra } from '@chakra-ui/react';
import { useEffect, useState, type FormEvent } from 'react';
import { clearReconnect } from '../../network/colyseusClient';
import { usePartyActions } from '../../providers/partyActionsContext';
import { resolveActiveSeason } from '../../season/season';
import { settingsStore, useSettings } from '../../settings/settingsStore';
import { usePartyStoreInstance } from '../../state/usePartyStore';
import { GameIcon } from '../../ui/GameIcon';
import { PartyPageShell } from '../../ui/LobbyPrimitives';
import { NameDialog } from '../../ui/NameDialog';
import { SettingsDialog } from '../../ui/SettingsDialog';
import { HostDialog } from './HostDialog';
import { HowToPlayCard } from './HowToPlayCard';
import { LandingHeader, type LandingTab } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { LobbyListCard, isLobbyJoinable } from './LobbyListCard';
import { SceneMiniArt } from './SceneMiniArt';
import { SeasonalDateBadge } from './SeasonalDateBadge';
import { useLobbyList, type LobbyListState } from './useLobbyList';

type PendingAction = { kind: 'host' } | { kind: 'join'; roomId: string } | { kind: 'edit-name' };

const LinkTextButton = chakra('button');
const PreviewLobbyButton = chakra('button');

function InlinePartyPreview({
  state,
  onJoin,
}: {
  state: LobbyListState;
  onJoin: (roomId: string) => void;
}) {
  if (state.status === 'loading') {
    return (
      <Text fontSize="sm" color="text.muted">
        Checking for open parties…
      </Text>
    );
  }
  if (state.status === 'error') {
    return (
      <Box role="alert">
        <Text fontWeight="700" color="cranberry.700" fontSize="sm">
          {state.serverReachable ? "Couldn't load the party list" : "Can't reach the party server"}
        </Text>
        <Text fontSize="xs" color="text.muted">
          {state.serverReachable
            ? "We'll keep trying every few seconds."
            : "Make sure the server is running. We'll keep trying."}
        </Text>
      </Box>
    );
  }
  if (state.lobbies.length === 0) {
    return (
      <Flex
        align="center"
        justify="center"
        p="3"
        borderRadius="xl"
        bg="rgba(255,255,255,0.75)"
        borderWidth="1.5px"
        borderStyle="dashed"
        borderColor="ice.300"
      >
        <Text fontWeight="600" color="pine.800" fontSize="sm">
          No parties yet — host one!
        </Text>
      </Flex>
    );
  }

  return (
    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="2">
      {state.lobbies.slice(0, 2).map((lobby) => {
        const joinable = isLobbyJoinable(lobby);
        return (
          <PreviewLobbyButton
            key={lobby.roomId}
            type="button"
            aria-label={`Join ${lobby.lobbyName}`}
            disabled={!joinable}
            onClick={() => onJoin(lobby.roomId)}
            display="flex"
            alignItems="center"
            gap="2"
            textAlign="left"
            p="2.5"
            borderRadius="xl"
            bg="white"
            borderWidth="1.5px"
            borderColor="ice.200"
            boxShadow="sm"
            cursor={joinable ? 'pointer' : 'default'}
            transitionProperty="transform, border-color"
            transitionDuration="0.12s"
            _hover={joinable ? { transform: 'translateY(-1px)', borderColor: 'ice.400' } : undefined}
          >
            <Box
              w="9px"
              h="9px"
              borderRadius="full"
              flexShrink={0}
              bg={joinable ? '#22C55E' : '#F59E0B'}
            />
            <Box minW="0" flex="1">
              <Text fontWeight="700" fontSize="xs" color="pine.900" truncate>
                {lobby.lobbyName}
              </Text>
              <Text fontSize="11px" color="text.muted">
                ({lobby.playerCount}/{lobby.maxPlayers}) · {lobby.leaderName}
              </Text>
            </Box>
          </PreviewLobbyButton>
        );
      })}
    </SimpleGrid>
  );
}

export function LandingPage() {
  const store = usePartyStoreInstance();
  const actions = usePartyActions();
  const settings = useSettings();
  const { state: lobbyState, refreshing: refreshingLobbies, refresh: refreshLobbies } = useLobbyList();
  const season = resolveActiveSeason(settings.seasonPreview);

  const [activeTab, setActiveTab] = useState<LandingTab>('play');
  const [roomCode, setRoomCode] = useState('');
  const [hostOpen, setHostOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [hosting, setHosting] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const soundMuted = settings.sfxVolume === 0 && settings.musicVolume === 0;
  const openPartyCount = lobbyState.status === 'ready' ? lobbyState.lobbies.length : 0;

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
    const trimmed = roomId.trim();
    if (!trimmed) return;
    if (hasName) void runJoin(trimmed);
    else setPending({ kind: 'join', roomId: trimmed });
  };

  const submitName = (name: string): void => {
    settingsStore.update({ playerName: name });
    const action = pending;
    setPending(null);
    if (action?.kind === 'host') setHostOpen(true);
    if (action?.kind === 'join') void runJoin(action.roomId);
  };

  const submitCode = (event: FormEvent): void => {
    event.preventDefault();
    if (roomCode.trim()) requestJoin(roomCode.trim());
  };

  const toggleSound = (): void => {
    if (soundMuted) {
      settingsStore.update({ sfxVolume: 0.8, musicVolume: 0.5 });
    } else {
      settingsStore.update({ sfxVolume: 0, musicVolume: 0 });
    }
  };

  const heroHeading =
    activeTab === 'parties'
      ? 'Open Parties'
      : activeTab === 'how-to-play'
        ? 'How to Play'
        : 'Ready to Play?';

  const heroSubtitle =
    activeTab === 'parties'
      ? 'Jump straight into a friend’s open party room or start your own!'
      : activeTab === 'how-to-play'
        ? 'Easy to learn for kids and fun for up to 4 players!'
        : 'Pick silly games, race your friends, and celebrate every win together! Made for kids & up to 4 players!';

  const heroImageSrc =
    activeTab === 'parties'
      ? '/assets/brand/wave.webp'
      : activeTab === 'how-to-play'
        ? '/assets/brand/how_to_play.webp'
        : '/assets/brand/thumbs_up.webp';

  const heroImageAlt =
    activeTab === 'parties'
      ? 'Jolly Jammin controller waving'
      : activeTab === 'how-to-play'
        ? 'Jolly Jammin controller reading How to Play guide'
        : 'Jolly Jammin controller giving a thumbs up';

  return (
    <PartyPageShell season={season} particleCount={22}>
      <Flex direction="column" minH="100dvh">
        <LandingHeader
          activeTab={activeTab}
          openPartyCount={openPartyCount}
          playerName={settings.playerName}
          soundMuted={soundMuted}
          onSelectTab={setActiveTab}
          onEditName={() => setPending({ kind: 'edit-name' })}
          onToggleSound={toggleSound}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <Flex flex="1" align="center" justify="center" px={{ base: '3', md: '6' }} py={{ base: '6', md: '6' }}>
          <Box
            w="full"
            maxW="960px"
            bg="rgba(255, 255, 255, 0.96)"
            borderRadius="3xl"
            borderWidth="2px"
            borderColor="rgba(255, 255, 255, 0.98)"
            boxShadow="0 24px 60px -24px rgba(24, 67, 94, 0.32)"
            px={{ base: '4', sm: '6', md: '8' }}
            pt={{ base: '6', md: '7' }}
            pb={{ base: '5', md: '6' }}
            mt={{ base: '4', md: '6' }}
          >
            <LandingHero
              season={season}
              heading={heroHeading}
              subtitle={heroSubtitle}
              imageSrc={heroImageSrc}
              imageAlt={heroImageAlt}
            />

            {activeTab === 'play' ? (
              <>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap="5">
                  {/* Left: Host a Game */}
                  <Flex
                    direction="column"
                    justify="space-between"
                    gap="4"
                    p={{ base: '4', md: '5' }}
                    borderRadius="2xl"
                    bg="#FFF3F4"
                    borderWidth="2px"
                    borderColor="#F5CDD4"
                  >
                    <Flex gap="4" align="flex-start">
                      <SceneMiniArt kind="host" season={season} />
                      <Box flex="1" minW="0">
                        <Badge colorPalette="gold" variant="subtle" borderRadius="full" px="2.5" mb="1.5" gap="1">
                          <GameIcon name="star" size={13} />
                          Start Your Party
                        </Badge>
                        <Heading size="lg" color="#16324F" fontWeight="800" lineHeight="1.1">
                          HOST A GAME
                        </Heading>
                        <Text fontSize="sm" color="pine.800" mt="1">
                          Start your own party room, pick games, and invite up to 4 friends!
                        </Text>
                      </Box>
                    </Flex>
                    <Button colorPalette="cranberry" size="lg" w="full" onClick={requestHost}>
                      <GameIcon name="star" size={18} />
                      Host Game
                      <GameIcon name="arrow_right" size={18} />
                    </Button>
                  </Flex>

                  {/* Right: View Games List */}
                  <Flex
                    direction="column"
                    justify="space-between"
                    gap="3"
                    p={{ base: '4', md: '5' }}
                    borderRadius="2xl"
                    bg="#EFF8FF"
                    borderWidth="2px"
                    borderColor="#C2E2FA"
                  >
                    <Flex gap="4" align="flex-start">
                      <SceneMiniArt kind="parties" season={season} />
                      <Box flex="1" minW="0">
                        <Flex align="center" justify="space-between" gap="2" mb="1.5">
                          <Badge colorPalette="pine" variant="subtle" borderRadius="full" px="2.5" gap="1">
                            <Box w="7px" h="7px" borderRadius="full" bg="#22C55E" />
                            Active Parties
                          </Badge>
                          <IconButton
                            aria-label="Refresh active parties"
                            title="Refresh active parties"
                            size="sm"
                            minW="32px"
                            minH="32px"
                            variant="ghost"
                            colorPalette="ice"
                            borderRadius="full"
                            loading={refreshingLobbies}
                            disabled={refreshingLobbies || lobbyState.status === 'loading'}
                            onClick={refreshLobbies}
                          >
                            <GameIcon name="repeat" size={15} />
                          </IconButton>
                        </Flex>
                        <Heading size="lg" color="#16324F" fontWeight="800" lineHeight="1.1">
                          VIEW GAMES LIST
                        </Heading>
                        <Text fontSize="sm" color="pine.800" mt="1">
                          Browse open game rooms, join friends, and jump into the silliness!
                        </Text>
                      </Box>
                    </Flex>

                    <InlinePartyPreview state={lobbyState} onJoin={requestJoin} />

                    <Button
                      colorPalette="ice"
                      size="lg"
                      w="full"
                      onClick={() => setActiveTab('parties')}
                    >
                      <GameIcon name="binoculars" size={19} />
                      View Open Parties
                      <GameIcon name="arrow_right" size={18} />
                    </Button>
                  </Flex>
                </SimpleGrid>

                {/* Bottom Game Code Bar */}
                <Flex
                  as="form"
                  onSubmit={submitCode}
                  mt="5"
                  pt="4"
                  borderTopWidth="1.5px"
                  borderColor="snow.200"
                  align="center"
                  justify="space-between"
                  gap="3"
                  wrap="wrap"
                >
                  <Flex align="center" gap="2.5" wrap="wrap" flex="1" minW="260px">
                    <Text fontWeight="700" fontSize="sm" color="#16324F" whiteSpace="nowrap">
                      Have a Game Code?
                    </Text>
                    <Input
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value)}
                      placeholder="Enter room code..."
                      aria-label="Game room code"
                      size="sm"
                      maxW="210px"
                      borderRadius="full"
                      bg="snow.100"
                      borderColor="snow.300"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      colorPalette="pine"
                      variant="outline"
                      disabled={!roomCode.trim()}
                      minH="36px"
                    >
                      Join
                    </Button>
                  </Flex>
                  <LinkTextButton
                    type="button"
                    onClick={() => setActiveTab('how-to-play')}
                    display="inline-flex"
                    alignItems="center"
                    gap="1.5"
                    fontSize="sm"
                    fontWeight="600"
                    color="text.muted"
                    cursor="pointer"
                    _hover={{ color: 'pine.900' }}
                  >
                    Need help? See How to Play
                    <GameIcon name="book" size={16} />
                  </LinkTextButton>
                </Flex>
              </>
            ) : activeTab === 'parties' ? (
              <Stack gap="4">
                <LobbyListCard
                  state={lobbyState}
                  joiningId={joiningId}
                  season={season}
                  refreshing={refreshingLobbies}
                  onRefresh={refreshLobbies}
                  onJoin={requestJoin}
                />
                <Flex justify="space-between" wrap="wrap" gap="3">
                  <Button variant="outline" colorPalette="pine" size="sm" onClick={() => setActiveTab('play')}>
                    Back to Play
                  </Button>
                  <Button colorPalette="cranberry" size="sm" onClick={requestHost}>
                    <GameIcon name="star" size={16} />
                    Host Game
                  </Button>
                </Flex>
              </Stack>
            ) : (
              <Stack gap="4">
                <HowToPlayCard />
                <Flex justify="flex-start">
                  <Button variant="outline" colorPalette="pine" size="sm" onClick={() => setActiveTab('play')}>
                    Back to Play
                  </Button>
                </Flex>
              </Stack>
            )}
          </Box>
        </Flex>

        <Box
          alignSelf="flex-end"
          px={{ base: '3', md: '6' }}
          pb={{ base: '3', xl: '0' }}
          position={{ base: 'static', xl: 'fixed' }}
          bottom={{ xl: '4' }}
          right={{ xl: '5' }}
          zIndex={2}
          pointerEvents="none"
        >
          <SeasonalDateBadge season={season} compact />
        </Box>
      </Flex>

      <HostDialog
        open={hostOpen}
        playerName={settings.playerName}
        busy={hosting}
        season={season}
        onSubmit={(name) => void runHost(name)}
        onCancel={() => setHostOpen(false)}
      />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <NameDialog
        open={pending !== null}
        initialName={pending?.kind === 'edit-name' ? settings.playerName : ''}
        season={season}
        onSubmit={submitName}
        onCancel={() => setPending(null)}
      />
    </PartyPageShell>
  );
}
