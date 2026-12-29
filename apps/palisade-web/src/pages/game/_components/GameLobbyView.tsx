import {
  Badge,
  Box,
  Flex,
  Grid,
  HStack,
  Input,
  Stack,
  Text,
} from '@chakra-ui/react';
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Search } from 'lucide-react';
import { useMemo, type FormEvent } from 'react';
import {
  MAP_CATALOG,
  getMapDefinition,
  type GameModeId,
  type GameSummary,
  type MapDefinition,
} from '@average.dev/palisade-shared';
import {
  BronzeKeyIcon,
  PalisadeButton,
  PalisadePageLayout,
  PalisadePanel,
  PalisadeSelect,
  PalisadeTabs,
} from '../../../components/ui';
import { FriendsPanel } from './FriendsPanel';
import { JoinGameButton } from './JoinGameButton';
import { JoinWithCodeDialog } from './JoinWithCodeDialog';
import type { FindGamesTab, ServerStatus } from './useGameLobby';

const PAGE_SIZE = 6;

export interface GameLobbyViewProps {
  playerName: string;
  gameName: string;
  selectedMapId?: string;
  selectedGameMode?: GameModeId;
  availableMaps?: readonly MapDefinition[];
  joinInput: string;
  games: GameSummary[];
  serverStatus: ServerStatus;
  activeTab?: FindGamesTab;
  searchQuery?: string;
  mapFilter?: string;
  modeFilter?: string;
  page?: number;
  isJoinCodeOpen?: boolean;
  isLoadingGames: boolean;
  isCreating: boolean;
  error: string;
  onBackToMenu?: () => void;
  onTabChange?: (tab: FindGamesTab) => void;
  onSearchChange?: (value: string) => void;
  onMapFilterChange?: (value: string) => void;
  onModeFilterChange?: (value: string) => void;
  onPageChange?: (page: number) => void;
  onOpenJoinCode?: () => void;
  onCloseJoinCode?: () => void;
  onPlayerNameChange: (value: string) => void;
  onGameNameChange: (value: string) => void;
  onMapChange?: (mapId: string) => void;
  onGameModeChange?: (mode: GameModeId) => void;
  onJoinInputChange: (value: string) => void;
  onCreateGame: () => void;
  onJoinSubmit: (event: FormEvent) => void;
  onJoinRoom: (roomId: string) => void;
  onRefreshGames: () => void;
}

/**
 * Find Games browser matching the Palisade reference design:
 * Available Games / Friends tabs, Join With Code dialog, searchable & filterable
 * responsive lobby table, pagination, and Friends placeholder sidebar.
 */
export function GameLobbyView({
  playerName,
  availableMaps = MAP_CATALOG,
  joinInput,
  games,
  activeTab = 'available',
  searchQuery = '',
  mapFilter = 'all',
  modeFilter = 'all',
  page = 1,
  isJoinCodeOpen = false,
  isLoadingGames,
  isCreating,
  error,
  onBackToMenu,
  onTabChange,
  onSearchChange,
  onMapFilterChange,
  onModeFilterChange,
  onPageChange,
  onOpenJoinCode,
  onCloseJoinCode,
  onPlayerNameChange,
  onJoinInputChange,
  onCreateGame,
  onJoinSubmit,
  onJoinRoom,
  onRefreshGames,
}: GameLobbyViewProps) {
  const filteredGames = useMemo(() => {
    if (activeTab === 'friends') {
      return [];
    }
    const query = searchQuery.trim().toLowerCase();
    return games.filter((game) => {
      if (mapFilter !== 'all' && game.mapId !== mapFilter) {
        return false;
      }
      if (modeFilter !== 'all' && game.gameMode !== modeFilter) {
        return false;
      }
      if (query) {
        const hay = `${game.gameName} ${game.hostName} ${game.roomId}`.toLowerCase();
        return hay.includes(query);
      }
      return true;
    });
  }, [activeTab, games, mapFilter, modeFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / PAGE_SIZE));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageGames = filteredGames.slice(startIdx, startIdx + PAGE_SIZE);

  const mapFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'Map: All' },
      ...availableMaps.map((m) => ({ value: m.id, label: m.name })),
    ],
    [availableMaps]
  );

  const modeFilterOptions = [
    { value: 'all', label: 'Mode: All' },
    { value: 'survivor', label: 'Survivor' },
    { value: 'sandbox', label: 'Sandbox' },
  ];

  return (
    <PalisadePageLayout
      backLabel="Back to Menu"
      showThemeToggle={true}
      subtitle="Find Games"
      onBack={onBackToMenu}
    >
      <Stack gap={{ base: 4, md: 5 }} w="full">
        {error && (
        <Box
          role="alert"
          px={4}
          py={3}
          borderRadius="lg"
          bg="rgba(163, 50, 41, 0.9)"
          borderWidth="1.5px"
          borderColor="#f49d95"
        >
          <Text color="#fff5f3" fontSize="sm" fontWeight="600">
            {error}
          </Text>
        </Box>
      )}

      {/* Top filter tabs + Join With Code + Host Game */}
      <Flex
        align="center"
        justify="space-between"
        gap={3}
        flexWrap="wrap"
      >
        <PalisadeTabs<FindGamesTab>
          ariaLabel="Game list views"
          activeId={activeTab}
          items={[
            { id: 'available', label: 'Available Games' },
            { id: 'friends', label: 'Friends' },
          ]}
          onSelect={(tab) => onTabChange?.(tab)}
        />

        <HStack gap={2.5} flexWrap="wrap">
          <PalisadeButton
            type="button"
            variant="stone"
            size="sm"
            loading={isCreating}
            onClick={onCreateGame}
          >
            <Plus size={16} aria-hidden="true" />
            Create Game
          </PalisadeButton>
          <PalisadeButton
            type="button"
            variant="gold"
            size="sm"
            onClick={onOpenJoinCode}
          >
            <BronzeKeyIcon size={16} />
            Join With Code
          </PalisadeButton>
        </HStack>
      </Flex>

      {/* Main two-column layout: Game Lobbies + Friends Sidebar */}
      <Grid
        templateColumns={{ base: '1fr', lg: 'minmax(0, 2.2fr) minmax(260px, 1fr)' }}
        gap={{ base: 6, lg: 5 }}
        alignItems="start"
        mt={2}
      >
        {/* Left: Game Lobbies Panel */}
        <PalisadePanel
          variant="stone"
          title="Game Lobbies"
          cornerStyle="laurel"
          showBanners={true}
          showMeander={true}
          showLaurels={true}
          p={{ base: 4, md: 5 }}
          w="full"
        >
          <Stack gap={4}>
            {/* Search & Filters */}
            <Flex
              gap={2.5}
              align={{ base: 'stretch', sm: 'center' }}
              direction={{ base: 'column', sm: 'row' }}
              flexWrap="wrap"
            >
              <Box position="relative" flex="1" minW="180px">
                <Box
                  aria-hidden="true"
                  position="absolute"
                  left="12px"
                  top="50%"
                  transform="translateY(-50%)"
                  color="var(--palisade-text-muted)"
                  pointerEvents="none"
                  zIndex={1}
                >
                  <Search size={15} />
                </Box>
                <Input
                  aria-label="Search lobby"
                  placeholder="Search Lobby..."
                  value={searchQuery}
                  pl="36px"
                  minH="38px"
                  bg="var(--palisade-input-bg)"
                  borderColor="var(--palisade-input-border)"
                  borderWidth="1.5px"
                  color="var(--palisade-text)"
                  onChange={(event) => onSearchChange?.(event.target.value)}
                />
              </Box>

              <HStack gap={2} flexWrap="wrap">
                <PalisadeSelect
                  ariaLabel="Filter by map"
                  value={mapFilter}
                  options={mapFilterOptions}
                  onValueChange={(value) => onMapFilterChange?.(value)}
                />
                <PalisadeSelect
                  ariaLabel="Filter by game mode"
                  value={modeFilter}
                  options={modeFilterOptions}
                  onValueChange={(value) => onModeFilterChange?.(value)}
                />
              </HStack>
            </Flex>

            {/* Lobbies Table */}
            {activeTab === 'friends' ? (
              <Box
                role="note"
                py={10}
                px={4}
                borderRadius="lg"
                borderWidth="1px"
                borderStyle="dashed"
                borderColor="var(--palisade-gold-bottom)"
                bg="var(--palisade-panel-recessed)"
                textAlign="center"
              >
                <Text fontFamily="heading" fontWeight="700" color="var(--palisade-heading)">
                  Friends Lobbies Unavailable
                </Text>
                <Text fontSize="sm" color="var(--palisade-text-muted)" mt={1}>
                  TO DO: connect to backend data source
                </Text>
              </Box>
            ) : pageGames.length === 0 ? (
              <Stack
                align="center"
                gap={3}
                py={10}
                px={4}
                borderRadius="lg"
                bg="var(--palisade-panel-recessed)"
                borderWidth="1px"
                borderColor="var(--palisade-panel-border)"
                textAlign="center"
              >
                <Text fontSize="sm" color="var(--palisade-text-muted)">
                  {games.length === 0
                    ? 'No active games yet. Host a new lobby or join with a code!'
                    : 'No lobbies match your search filters.'}
                </Text>
                <PalisadeButton
                  variant="gold"
                  size="sm"
                  loading={isCreating}
                  onClick={onCreateGame}
                >
                  <Plus size={15} aria-hidden="true" />
                  Create Game
                </PalisadeButton>
              </Stack>
            ) : (
              <Box
                tabIndex={0}
                role="region"
                aria-label="Available game lobbies"
                className="palisade-table-wrapper"
              >
                <table className="palisade-table">
                  <thead>
                    <tr>
                      <th scope="col">Lobby Name</th>
                      <th scope="col">Map</th>
                      <th scope="col">Mode</th>
                      <th scope="col">Players</th>
                      <th scope="col">Status</th>
                      <th scope="col" style={{ textAlign: 'right' }}>
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageGames.map((game) => {
                      const mapName =
                        getMapDefinition(game.mapId)?.name ??
                        game.mapId ??
                        'Greek Wilderness';
                      const modeLabel =
                        game.gameMode === 'sandbox' ? 'Sandbox' : 'Survivor';
                      const isPlaying = game.phase === 'playing';

                      return (
                        <tr key={game.roomId}>
                          <th scope="row">
                            <Stack gap={0}>
                              <Text fontWeight="700" color="var(--palisade-text)">
                                {game.gameName}
                              </Text>
                              {game.hostName && (
                                <Text fontSize="xs" fontWeight="400" color="var(--palisade-text-muted)">
                                  Host: {game.hostName}
                                </Text>
                              )}
                            </Stack>
                          </th>
                          <td data-label="Map">{mapName}</td>
                          <td data-label="Mode">{modeLabel}</td>
                          <td data-label="Players">
                            <Text fontWeight="700" fontVariantNumeric="tabular-nums">
                              {game.playerCount}/{game.maxPlayers}
                            </Text>
                          </td>
                          <td data-label="Status">
                            <Badge
                              px={2.5}
                              py={0.5}
                              borderRadius="full"
                              fontSize="11px"
                              fontWeight="700"
                              bg={
                                isPlaying
                                  ? 'rgba(214, 158, 46, 0.25)'
                                  : 'rgba(47, 133, 90, 0.22)'
                              }
                              color={
                                isPlaying
                                  ? 'var(--palisade-heading-accent)'
                                  : '#276749'
                              }
                            >
                              {isPlaying ? 'In Match' : 'Lobby'}
                            </Badge>
                          </td>
                          <td data-label="Action">
                            <JoinGameButton onJoin={() => onJoinRoom(game.roomId)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Box>
            )}

            {/* Footer: Showing count, pagination, Refresh */}
            <Flex
              align="center"
              justify="space-between"
              gap={3}
              flexWrap="wrap"
              pt={2}
              borderTopWidth="1px"
              borderColor="var(--palisade-panel-border)"
            >
              <Text fontSize="xs" fontWeight="600" color="var(--palisade-text-muted)">
                Showing {pageGames.length} of {filteredGames.length} lobbies
              </Text>

              <HStack gap={1.5} aria-label="Pagination">
                <PalisadeButton
                  variant="stone"
                  size="xs"
                  minH="34px"
                  minW="34px"
                  px={1.5}
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                  onClick={() => onPageChange?.(Math.max(1, safePage - 1))}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </PalisadeButton>
                <Box
                  px={2.5}
                  py={1}
                  borderRadius="md"
                  bg="var(--palisade-panel-recessed)"
                  borderWidth="1px"
                  borderColor="var(--palisade-panel-border-strong)"
                  fontSize="xs"
                  fontWeight="700"
                  color="var(--palisade-text)"
                >
                  {safePage} / {totalPages}
                </Box>
                <PalisadeButton
                  variant="stone"
                  size="xs"
                  minH="34px"
                  minW="34px"
                  px={1.5}
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                  onClick={() => onPageChange?.(Math.min(totalPages, safePage + 1))}
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </PalisadeButton>
              </HStack>

              <PalisadeButton
                type="button"
                variant="stone"
                size="xs"
                minH="36px"
                px={3.5}
                loading={isLoadingGames}
                onClick={onRefreshGames}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Refresh
              </PalisadeButton>
            </Flex>
          </Stack>
        </PalisadePanel>

        {/* Right: Friends Placeholder Panel */}
        <FriendsPanel />
      </Grid>

      {/* Join With Code Dialog */}
      <JoinWithCodeDialog
        isOpen={isJoinCodeOpen}
        playerName={playerName}
        joinInput={joinInput}
        error={error}
        onPlayerNameChange={onPlayerNameChange}
        onJoinInputChange={onJoinInputChange}
        onSubmit={onJoinSubmit}
        onClose={() => onCloseJoinCode?.()}
      />
      </Stack>
    </PalisadePageLayout>
  );
}
