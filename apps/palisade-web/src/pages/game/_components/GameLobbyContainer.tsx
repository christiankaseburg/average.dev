import { useTransitionNavigate } from '../../../app/router/useTransitionNavigate';
import { GameLobbyView } from './GameLobbyView';
import { useGameLobby } from './useGameLobby';

export function GameLobbyContainer() {
  const navigate = useTransitionNavigate();
  const lobby = useGameLobby();

  return (
    <GameLobbyView
      playerName={lobby.state.playerName}
      gameName={lobby.state.gameName}
      selectedMapId={lobby.state.selectedMapId}
      selectedGameMode={lobby.state.selectedGameMode}
      availableMaps={lobby.availableMaps}
      joinInput={lobby.state.joinInput}
      games={lobby.state.games}
      serverStatus={lobby.state.serverStatus}
      activeTab={lobby.activeTab}
      searchQuery={lobby.searchQuery}
      mapFilter={lobby.mapFilter}
      modeFilter={lobby.modeFilter}
      page={lobby.page}
      isJoinCodeOpen={lobby.isJoinCodeOpen}
      isLoadingGames={lobby.state.isLoadingGames}
      isCreating={lobby.state.isCreating}
      error={lobby.state.error}
      onBackToMenu={() => navigate('/')}
      onTabChange={lobby.setActiveTab}
      onSearchChange={lobby.handleSearchChange}
      onMapFilterChange={lobby.handleMapFilterChange}
      onModeFilterChange={lobby.handleModeFilterChange}
      onPageChange={lobby.setPage}
      onOpenJoinCode={() => lobby.setIsJoinCodeOpen(true)}
      onCloseJoinCode={() => lobby.setIsJoinCodeOpen(false)}
      onPlayerNameChange={lobby.handlePlayerNameChange}
      onGameNameChange={lobby.handleGameNameChange}
      onMapChange={lobby.handleMapChange}
      onGameModeChange={lobby.handleGameModeChange}
      onJoinInputChange={lobby.handleJoinInputChange}
      onCreateGame={() => void lobby.handleCreateGame()}
      onJoinSubmit={lobby.handleJoinSubmit}
      onJoinRoom={lobby.handleJoinById}
      onRefreshGames={lobby.refreshGames}
    />
  );
}
