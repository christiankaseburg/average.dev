import { useNavigate } from 'react-router-dom';
import { useLobbyBrowser } from '../../hooks/useLobbyBrowser';
import { LobbyView } from './LobbyView';

export function LobbyPage() {
  const navigate = useNavigate();
  const {
    playerName,
    lobbyName,
    maxPlayers,
    lobbies,
    isLoading,
    isSubmitting,
    error,
    setPlayerName,
    setLobbyName,
    setMaxPlayers,
    refreshLobbies,
    hostLobby,
    joinLobby,
  } = useLobbyBrowser();

  return (
    <LobbyView
      playerName={playerName}
      lobbyName={lobbyName}
      maxPlayers={maxPlayers}
      lobbies={lobbies}
      isLoading={isLoading}
      isSubmitting={isSubmitting}
      error={error}
      onPlayerNameChange={setPlayerName}
      onLobbyNameChange={setLobbyName}
      onMaxPlayersChange={setMaxPlayers}
      onHostLobby={() => {
        void hostLobby();
      }}
      onJoinLobby={(roomId) => {
        void joinLobby(roomId);
      }}
      onRefresh={refreshLobbies}
      onOpenCustomization={() => navigate('/customize')}
    />
  );
}
