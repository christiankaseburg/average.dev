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
import { copyTextToClipboard } from '../../../../utils/dom';
import {
  CHARACTER_BUILD_PROFILES,
  DEFAULT_FALLBACK_REGULAR_BUILD,
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  MAP_CATALOG,
  MAX_PLAYERS,
  getGameModeDescriptor,
  getMapDefinition,
  toPlayerBuildPayload,
  type CharacterBuildType,
  type GameModeId,
  type LobbyUpdateSettingsPayload,
  type PlayerBoxSnapshot,
  type PlayerBuild,
  type PlayerBuildPayload,
} from '@average.dev/palisade-shared';
import { ConnectionBadge } from '../../../../components/combat/ConnectionBadge';
import {
  Button,
  InfoBox,
  PageLayout,
  Panel,
  Select,
  SwordGladiusIcon,
  TowerShieldIcon,
  TrowelBrickIcon,
} from '../../../../components/ui';

const MAP_THUMBNAILS: Readonly<Record<string, string>> = {
  greek_wilderness: '/assets/ui/map-thumb-wilderness.webp',
  duel_arena_sky_ruins: '/assets/ui/map-thumb-duel-sky-ruins.webp',
  duel_arena_shattered_sanctum: '/assets/ui/map-thumb-duel-sanctum.webp',
  quadrant_citadel: '/assets/ui/map-thumb-quadrant-citadel.webp',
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
  savedBuilds?: readonly PlayerBuild[];
  defaultBuildId?: string;
  onSetReady: (
    buildType: CharacterBuildType,
    ready: boolean,
    build?: PlayerBuildPayload
  ) => void;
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
  savedBuilds,
  defaultBuildId,
  onSetReady,
  onUpdateSettings,
  onStartGame,
  onTransferLeader,
  onKickPlayer,
  onDisbandLobby,
  onLeaveLobby,
}: RoomLobbyScreenProps) {
  const localPlayer = players.find((p) => p.sessionId === localSessionId);
  const availableBuilds =
    savedBuilds && savedBuilds.length > 0
      ? savedBuilds
      : [DEFAULT_FALLBACK_REGULAR_BUILD];
  const initialSelectedBuild =
    availableBuilds.find((b) => b.name === localPlayer?.buildName) ??
    availableBuilds.find((b) => b.id === defaultBuildId) ??
    availableBuilds[0];
  const [selectedBuildId, setSelectedBuildId] = useState<string>(
    initialSelectedBuild.id
  );
  const activeSelectedBuild =
    availableBuilds.find((b) => b.id === selectedBuildId) ?? availableBuilds[0];
  const [selectedBuild, setSelectedBuild] = useState<CharacterBuildType>(
    localPlayer?.buildType ?? activeSelectedBuild.classType
  );
  const [copied, setCopied] = useState(false);

  const isLeader = localSessionId === hostSessionId;
  const isReady = localPlayer?.ready ?? false;
  const allPlayersReady = players.length > 0 && players.every((p) => p.ready);
  const activeMap = getMapDefinition(mapId) ?? MAP_CATALOG[0];

  const handleCopyQuickLink = async (): Promise<void> => {
    const shareUrl = `${window.location.origin}/game/${roomId}`;
    const ok = await copyTextToClipboard(shareUrl);
    setCopied(ok);
    if (ok) {
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleSelectSavedBuild = (nextBuildId: string): void => {
    const target = availableBuilds.find((b) => b.id === nextBuildId);
    if (!target) {
      return;
    }
    setSelectedBuildId(target.id);
    setSelectedBuild(target.classType);
    onSetReady(target.classType, isReady, toPlayerBuildPayload(target));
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

  const buildOptions = availableBuilds.map((build) => ({
    value: build.id,
    label: `${build.name} (${CHARACTER_BUILD_PROFILES[build.classType].label})`,
  }));

  return (
    <PageLayout
      backLabel="Back to Menu"
      scrimOpacity={0.2}
      showThemeToggle={true}
      subtitle="Game Lobby"
      withBackdrop={true}
      onBack={onLeaveLobby}
    >
      <Stack gap={{ base: 5, md: 6 }} w="full" flex="1">
          {/* Two-column lobby body */}
          <Grid
            templateColumns={{ base: '1fr', lg: 'minmax(0, 1.45fr) minmax(320px, 1fr)' }}
            gap={{ base: 6, lg: 5 }}
            alignItems="start"
            flex="1"
            mt={2}
          >
            {/* Left Panel: Players Roster */}
            <Panel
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
                      <th scope="col">Build</th>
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

                          <td data-label="Build">
                            {isSelf ? (
                              <Select
                                ariaLabel="Choose build"
                                value={activeSelectedBuild.id}
                                options={buildOptions}
                                onValueChange={handleSelectSavedBuild}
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
                                {player.buildName
                                  ? `${player.buildName} · ${buildProfile.label}`
                                  : buildProfile.label}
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
                                <InfoBox
                                  triggerOnClick={false}
                                  content="Promote to Party Leader"
                                  placement="top"
                                >
                                  <Button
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
                                  </Button>
                                </InfoBox>
                                <InfoBox
                                  triggerOnClick={false}
                                  content="Kick Player"
                                  placement="top"
                                >
                                  <Button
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
                                  </Button>
                                </InfoBox>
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
            </Panel>

            {/* Right Panel: Match Settings */}
            <Panel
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
                      const descriptor = getGameModeDescriptor(mode);
                      const isSelected = mode === gameMode;
                      const isWaveMode = descriptor.capabilities.hasWaves;
                      return (
                        <Button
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
                          {mode === 'duel' ? (
                            <SwordGladiusIcon size={18} />
                          ) : isWaveMode ? (
                            <TowerShieldIcon size={18} />
                          ) : (
                            <TrowelBrickIcon size={18} />
                          )}
                          {descriptor.label}
                        </Button>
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

                  <Button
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
                  </Button>
                </Flex>
              </Stack>
            </Panel>
          </Grid>

          {/* Bottom Carved Stone Action Bar (matches Players & Match Settings borders) */}
          <Panel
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
                  <Button
                    type="button"
                    variant="stone"
                    size="sm"
                    onClick={onDisbandLobby}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Disband Party
                  </Button>
                )}
                <Button
                  type="button"
                  variant="stone"
                  size="sm"
                  onClick={onLeaveLobby}
                >
                  <LogOut size={15} aria-hidden="true" />
                  Leave Party
                </Button>
              </HStack>

              <HStack gap={3} flexWrap="wrap" justify={{ base: 'stretch', sm: 'flex-end' }}>
                <Button
                  type="button"
                  variant={isReady ? 'stone' : 'emerald'}
                  size="md"
                  minW="150px"
                  onClick={() =>
                    onSetReady(
                      selectedBuild,
                      !isReady,
                      toPlayerBuildPayload(activeSelectedBuild)
                    )
                  }
                >
                  <Check size={16} aria-hidden="true" />
                  {isReady ? 'Cancel Ready' : 'Ready Up'}
                </Button>

                {isLeader ? (
                  <InfoBox
                    enabled={!allPlayersReady}
                    content="Waiting for every player to Ready Up."
                    placement="top"
                  >
                    <Button
                      type="button"
                      variant="gold"
                      size="lg"
                      minW="180px"
                      disabled={!allPlayersReady}
                      onClick={onStartGame}
                    >
                      <SwordGladiusIcon size={18} />
                      Start Game
                    </Button>
                  </InfoBox>
                ) : (
                  <Text fontSize="xs" fontWeight="600" color="var(--palisade-text-muted)">
                    Waiting for party leader to start…
                  </Text>
                )}
              </HStack>
            </Flex>
          </Panel>
      </Stack>
    </PageLayout>
  );
}
