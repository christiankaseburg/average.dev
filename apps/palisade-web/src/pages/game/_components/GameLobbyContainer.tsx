import { GameLobbyView } from './GameLobbyView';
import { useGameLobby } from './useGameLobby';

export function GameLobbyContainer() {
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
      isLoadingGames={lobby.state.isLoadingGames}
      isCreating={lobby.state.isCreating}
      error={lobby.state.error}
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
