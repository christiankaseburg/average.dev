import {
  Badge,
  Box,
  Flex,
  Grid,
  HStack,
  Image,
  SimpleGrid,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import { Check, Copy, Crown, Lock, LogOut, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import {
  CHARACTER_BUILD_PROFILES,
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  MAP_CATALOG,
  MAX_PLAYERS,
  getMapDefinition,
  type CharacterBuildType,
  type GameModeId,
  type LobbyUpdateSettingsPayload,
  type PlayerBoxSnapshot,
} from '@average.dev/palisade-shared';
import { ConnectionBadge } from '../../../../components/combat/ConnectionBadge';
import {
  PalisadeBackdrop,
  PalisadeButton,
  PalisadeCrestLogo,
  PalisadeHeaderBar,
  PalisadeInfoBox,
  PalisadePanel,
  PalisadeSelect,
  PalisadeThemeToggle,
  SwordGladiusIcon,
  TowerShieldIcon,
  TrowelBrickIcon,
} from '../../../../components/ui';

const MAP_THUMBNAILS: Readonly<Record<string, string>> = {
  greek_wilderness: '/assets/ui/map-thumb-wilderness.webp',
  uv_playground: '/assets/ui/map-thumb-sandbox.webp',
};

export interface RoomLobbyScreenProps {
  roomId: string;
  gameName: string;
  mapId?: string;
  gameMode?: GameModeId;
  maxPlayers?: number;
  players: readonly PlayerBoxSnapshot[];
  localSessionId: string;
  hostSessionId: string;
  onSetReady: (buildType: CharacterBuildType, ready: boolean) => void;
  onUpdateSettings?: (settings: LobbyUpdateSettingsPayload) => void;
  onStartGame: () => void;
  onTransferLeader: (targetSessionId: string) => void;
  onKickPlayer: (targetSessionId: string) => void;
  onDisbandLobby?: () => void;
  onLeaveLobby: () => void;
}

/**
 * Pre-game Game Lobby matching the Palisade reference layout:
 * Left Players table (class, ready check, ping, leader/kick actions),
 * Right Match Settings (map thumbnails, game mode cards, lobby status),
 * Bottom timber plank action bar (Disband, Leave, Ready Up, Start Game).
 */
export function RoomLobbyScreen({
  roomId,
  gameName,
  mapId = DEFAULT_GAME_MAP_ID,
  gameMode = DEFAULT_GAME_MODE,
  maxPlayers = MAX_PLAYERS,
  players,
  localSessionId,
  hostSessionId,
  onSetReady,
  onUpdateSettings,
  onStartGame,
  onTransferLeader,
  onKickPlayer,
  onDisbandLobby,
  onLeaveLobby,
}: RoomLobbyScreenProps) {
  const localPlayer = players.find((p) => p.sessionId === localSessionId);
  const [selectedBuild, setSelectedBuild] = useState<CharacterBuildType>(
    localPlayer?.buildType ?? 'regular'
  );
  const [copied, setCopied] = useState(false);

  const isLeader = localSessionId === hostSessionId;
  const isReady = localPlayer?.ready ?? false;
  const allPlayersReady = players.length > 0 && players.every((p) => p.ready);
  const activeMap = getMapDefinition(mapId) ?? MAP_CATALOG[0];

  const handleCopyQuickLink = async (): Promise<void> => {
    const shareUrl = `${window.location.origin}/game/${roomId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSelectBuild = (nextBuild: CharacterBuildType): void => {
    setSelectedBuild(nextBuild);
    onSetReady(nextBuild, isReady);
  };

  const handleMapSelect = (nextMapId: string): void => {
    if (!isLeader || !onUpdateSettings) {
      return;
    }
    const targetMap = getMapDefinition(nextMapId);
    const nextMode =
      targetMap && targetMap.supportedModes.includes(gameMode)
        ? gameMode
        : (targetMap?.defaultGameMode ?? gameMode);
    onUpdateSettings({ mapId: nextMapId, gameMode: nextMode });
  };

  const handleModeSelect = (nextMode: GameModeId): void => {
    if (!isLeader || !onUpdateSettings) {
      return;
    }
    onUpdateSettings({ gameMode: nextMode });
  };

  const classOptions = [
    { value: 'regular', label: CHARACTER_BUILD_PROFILES.regular.label },
    { value: 'mage', label: CHARACTER_BUILD_PROFILES.mage.label },
  ];

  return (
    <PalisadeBackdrop showSideFlames={true} scrimOpacity={0.2}>
      {/* Far top-right corner theme toggle */}
      <Box
        position="fixed"
        top="max(0.85rem, env(safe-area-inset-top, 0px))"
        right="max(1rem, env(safe-area-inset-right, 0px))"
        zIndex={45}
      >
        <PalisadeThemeToggle />
      </Box>

      <Box
        w="full"
        minH="100dvh"
        maxH="100dvh"
        overflowY="auto"
        px={{ base: 3, sm: 5, md: 8 }}
        pt="max(0.5rem, env(safe-area-inset-top, 0px))"
        pb="max(1.25rem, env(safe-area-inset-bottom, 0px))"
        display="flex"
        flexDirection="column"
        alignItems="center"
      >
        <Stack gap={{ base: 4, md: 6 }} w="full" maxW="1240px" flex="1">
          <PalisadeHeaderBar
            backLabel="Back to Menu"
            centerSlot={<PalisadeCrestLogo subtitle="Game Lobby" size="md" />}
            onBack={onLeaveLobby}
          />

          {/* Two-column lobby body */}
          <Grid
            templateColumns={{ base: '1fr', lg: 'minmax(0, 1.45fr) minmax(320px, 1fr)' }}
            gap={{ base: 6, lg: 5 }}
            alignItems="start"
            flex="1"
            mt={2}
          >
            {/* Left Panel: Players Roster */}
            <PalisadePanel
              variant="stone"
              title={`Players (${players.length}/${maxPlayers})`}
              showLaurels={true}
              p={{ base: 3.5, md: 5 }}
              w="full"
            >
              <Box
                tabIndex={0}
                role="region"
                aria-label="Lobby player roster"
                className="palisade-table-wrapper"
              >
                <table className="palisade-table">
                  <thead>
                    <tr>
                      <th scope="col">Player</th>
                      <th scope="col">Class</th>
                      <th scope="col">Ready Check</th>
                      <th scope="col">Network Ping</th>
                      <th scope="col" style={{ textAlign: 'right' }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((player) => {
                      const isRowLeader = player.sessionId === hostSessionId;
                      const isSelf = player.sessionId === localSessionId;
                      const buildProfile = CHARACTER_BUILD_PROFILES[player.buildType];

                      return (
                        <tr key={player.sessionId} data-self={isSelf ? 'true' : undefined}>
                          <th scope="row">
                            <HStack gap={2} align="center">
                              {isRowLeader ? (
                                <Box color="#d99326" flexShrink={0} aria-hidden="true">
                                  <Crown size={15} />
                                </Box>
                              ) : (
                                <Box
                                  w="10px"
                                  h="10px"
                                  borderRadius="full"
                                  bg={player.color}
                                  flexShrink={0}
                                />
                              )}
                              <Stack gap={0}>
                                <Text fontWeight="700" fontSize="sm" color="var(--palisade-text)">
                                  {player.name}
                                  {isSelf ? ' (You)' : ''}
                                </Text>
                                {isRowLeader && (
                                  <Text fontSize="11px" fontWeight="600" color="var(--palisade-heading-accent)">
                                    Party Leader
                                  </Text>
                                )}
                              </Stack>
                            </HStack>
                          </th>

                          <td data-label="Class">
                            {isSelf ? (
                              <PalisadeSelect
                                ariaLabel="Choose class"
                                value={selectedBuild}
                                options={classOptions}
                                onValueChange={(value) =>
                                  handleSelectBuild(value === 'mage' ? 'mage' : 'regular')
                                }
                              />
                            ) : (
                              <Badge
                                px={2.5}
                                py={1}
                                borderRadius="md"
                                bg="var(--palisade-panel-recessed)"
                                borderWidth="1px"
                                borderColor="var(--palisade-panel-border)"
                                color="var(--palisade-text)"
                                fontSize="xs"
                                fontWeight="600"
                              >
                                {buildProfile.label}
                              </Badge>
                            )}
                          </td>

                          <td data-label="Ready Check">
                            <HStack
                              gap={1.5}
                              color={player.ready ? '#2e8b47' : 'var(--palisade-text-muted)'}
                              fontWeight="700"
                              fontSize="xs"
                              letterSpacing="0.06em"
                            >
                              {player.ready && <Check size={15} aria-hidden="true" />}
                              <span>{player.ready ? 'READY' : 'NOT READY'}</span>
                            </HStack>
                          </td>

                          <td data-label="Network Ping">
                            <ConnectionBadge
                              quality={player.connectionQuality}
                              pingMs={player.pingMs}
                            />
                          </td>

                          <td data-label="Actions">
                            {isLeader && !isSelf ? (
                              <HStack gap={1.5} justify="flex-end">
                                <PalisadeInfoBox
                                  triggerOnClick={false}
                                  content="Promote to Party Leader"
                                  placement="top"
                                >
                                  <PalisadeButton
                                    type="button"
                                    size="xs"
                                    variant="gold"
                                    minH="34px"
                                    minW="34px"
                                    px={2}
                                    aria-label={`Make Leader ${player.name}`}
                                    onClick={() => onTransferLeader(player.sessionId)}
                                  >
                                    <Crown size={14} aria-hidden="true" />
                                  </PalisadeButton>
                                </PalisadeInfoBox>
                                <PalisadeInfoBox
                                  triggerOnClick={false}
                                  content="Kick Player"
                                  placement="top"
                                >
                                  <PalisadeButton
                                    type="button"
                                    size="xs"
                                    variant="crimson"
                                    minH="34px"
                                    minW="34px"
                                    px={2}
                                    aria-label={`Kick ${player.name}`}
                                    onClick={() => onKickPlayer(player.sessionId)}
                                  >
                                    <X size={14} aria-hidden="true" />
                                  </PalisadeButton>
                                </PalisadeInfoBox>
                              </HStack>
                            ) : (
                              <Text fontSize="xs" color="var(--palisade-text-muted)">
                                —
                              </Text>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Box>
            </PalisadePanel>

            {/* Right Panel: Match Settings */}
            <PalisadePanel
              variant="stone"
              title="Match Settings"
              showLaurels={true}
              p={{ base: 4, md: 5 }}
              w="full"
            >
              <Stack gap={5}>
                {/* Map Selection */}
                <Stack gap={2.5}>
                  <Flex align="center" justify="space-between" gap={2}>
                    <Text
                      fontFamily="heading"
                      fontSize="xs"
                      fontWeight="700"
                      letterSpacing="0.14em"
                      textTransform="uppercase"
                      color="var(--palisade-text-muted)"
                    >
                      Map Selection
                    </Text>
                    {!isLeader && (
                      <HStack gap={1} color="var(--palisade-text-muted)" fontSize="11px">
                        <Lock size={12} aria-hidden="true" />
                        <span>Host Only</span>
                      </HStack>
                    )}
                  </Flex>

                  <SimpleGrid columns={2} gap={3}>
                    {MAP_CATALOG.map((map) => {
                      const isSelected = map.id === activeMap.id;
                      const thumbSrc =
                        MAP_THUMBNAILS[map.id] ?? '/assets/ui/map-thumb-wilderness.webp';
                      return (
                        <chakra.button
                          key={map.id}
                          type="button"
                          disabled={!isLeader || !onUpdateSettings}
                          aria-pressed={isSelected}
                          position="relative"
                          borderRadius="lg"
                          overflow="hidden"
                          borderWidth="2px"
                          borderColor={
                            isSelected
                              ? 'var(--palisade-gold-top)'
                              : 'var(--palisade-panel-border)'
                          }
                          boxShadow={
                            isSelected ? 'var(--palisade-gold-glow)' : '0 4px 10px rgba(0,0,0,0.2)'
                          }
                          bg="var(--palisade-panel-recessed)"
                          cursor={isLeader && onUpdateSettings ? 'pointer' : 'default'}
                          textAlign="center"
                          p={0}
                          transition="transform 150ms ease, border-color 150ms ease"
                          _hover={
                            isLeader && onUpdateSettings
                              ? { borderColor: 'var(--palisade-gold-top)', transform: 'translateY(-1px)' }
                              : undefined
                          }
                          onClick={() => handleMapSelect(map.id)}
                        >
                          <Box aspectRatio="16/10" w="full" overflow="hidden">
                            <Image
                              src={thumbSrc}
                              alt={map.name}
                              w="full"
                              h="full"
                              objectFit="cover"
                            />
                          </Box>
                          <Box
                            px={2}
                            py={1.5}
                            bg={
                              isSelected
                                ? 'linear-gradient(180deg, var(--palisade-gold-top), var(--palisade-gold-bottom))'
                                : 'var(--palisade-panel-bg-strong)'
                            }
                            color={
                              isSelected
                                ? 'var(--palisade-gold-text)'
                                : 'var(--palisade-text)'
                            }
                          >
                            <Text
                              fontFamily="heading"
                              fontSize="11px"
                              fontWeight="800"
                              letterSpacing="0.06em"
                              textTransform="uppercase"
                              truncate
                            >
                              {map.name}
                            </Text>
                          </Box>
                        </chakra.button>
                      );
                    })}
                  </SimpleGrid>
                </Stack>

                {/* Game Mode Selection */}
                <Stack gap={2.5}>
                  <Text
                    fontFamily="heading"
                    fontSize="xs"
                    fontWeight="700"
                    letterSpacing="0.14em"
                    textTransform="uppercase"
                    color="var(--palisade-text-muted)"
                    textAlign="center"
                  >
                    Game Mode
                  </Text>

                  <SimpleGrid columns={activeMap.supportedModes.length > 1 ? 2 : 1} gap={2.5}>
                    {activeMap.supportedModes.map((mode) => {
                      const isSelected = mode === gameMode;
                      const isSurvivor = mode === 'survivor';
                      return (
                        <PalisadeButton
                          key={mode}
                          type="button"
                          variant={isSelected ? 'gold' : 'stone'}
                          size="md"
                          w="full"
                          disabled={!isLeader || !onUpdateSettings}
                          aria-pressed={isSelected}
                          gap={2}
                          onClick={() => handleModeSelect(mode)}
                        >
                          {isSurvivor ? (
                            <TowerShieldIcon size={18} />
                          ) : (
                            <TrowelBrickIcon size={18} />
                          )}
                          {isSurvivor ? 'Survivor' : 'Sandbox'}
                        </PalisadeButton>
                      );
                    })}
                  </SimpleGrid>
                </Stack>

                {/* Lobby Status Pill */}
                <Flex
                  align="center"
                  justify="space-between"
                  gap={2}
                  flexWrap="wrap"
                  px={3.5}
                  py={2.5}
                  borderRadius="lg"
                  bg="var(--palisade-panel-recessed)"
                  borderWidth="1px"
                  borderColor="var(--palisade-panel-border)"
                >
                  <Stack gap={0} minW="0">
                    <Text fontSize="xs" fontWeight="700" color="var(--palisade-text)" truncate>
                      {gameName || 'Palisade Lobby'}
                    </Text>
                    <Text fontSize="11px" color="var(--palisade-text-muted)">
                      Status: In Lobby · Code: <code>{roomId}</code>
                    </Text>
                  </Stack>

                  <PalisadeButton
                    type="button"
                    variant="stone"
                    size="xs"
                    minH="34px"
                    px={3}
                    onClick={() => void handleCopyQuickLink()}
                  >
                    {copied ? (
                      <Check size={13} aria-hidden="true" />
                    ) : (
                      <Copy size={13} aria-hidden="true" />
                    )}
                    {copied ? 'Copied' : 'Copy Link'}
                  </PalisadeButton>
                </Flex>
              </Stack>
            </PalisadePanel>
          </Grid>

          {/* Bottom Carved Stone Action Bar (matches Players & Match Settings borders) */}
          <PalisadePanel
            variant="stone"
            p={{ base: 3, md: 3.5 }}
            showRivets={true}
            w="full"
          >
            <Flex
              align="center"
              justify="space-between"
              gap={3}
              flexWrap="wrap"
            >
              <HStack gap={2.5} flexWrap="wrap">
                {isLeader && onDisbandLobby && (
                  <PalisadeButton
                    type="button"
                    variant="stone"
                    size="sm"
                    onClick={onDisbandLobby}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Disband Party
                  </PalisadeButton>
                )}
                <PalisadeButton
                  type="button"
                  variant="stone"
                  size="sm"
                  onClick={onLeaveLobby}
                >
                  <LogOut size={15} aria-hidden="true" />
                  Leave Party
                </PalisadeButton>
              </HStack>

              <HStack gap={3} flexWrap="wrap" justify={{ base: 'stretch', sm: 'flex-end' }}>
                <PalisadeButton
                  type="button"
                  variant={isReady ? 'stone' : 'emerald'}
                  size="md"
                  minW="150px"
                  onClick={() => onSetReady(selectedBuild, !isReady)}
                >
                  <Check size={16} aria-hidden="true" />
                  {isReady ? 'Cancel Ready' : 'Ready Up'}
                </PalisadeButton>

                {isLeader ? (
                  <PalisadeInfoBox
                    enabled={!allPlayersReady}
                    content="Waiting for every player to Ready Up."
                    placement="top"
                  >
                    <PalisadeButton
                      type="button"
                      variant="gold"
                      size="lg"
                      minW="180px"
                      disabled={!allPlayersReady}
                      onClick={onStartGame}
                    >
                      <SwordGladiusIcon size={18} />
                      Start Game
                    </PalisadeButton>
                  </PalisadeInfoBox>
                ) : (
                  <Text fontSize="xs" fontWeight="600" color="var(--palisade-text-muted)">
                    Waiting for party leader to start…
                  </Text>
                )}
              </HStack>
            </Flex>
          </PalisadePanel>
        </Stack>
      </Box>
    </PalisadeBackdrop>
  );
}
