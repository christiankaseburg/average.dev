import { useParams } from 'react-router-dom';
import { useGameRoom } from '../../hooks/useGameRoom';
import { usePlayerControls } from '../../hooks/usePlayerControls';
import { GameRoomView } from './GameRoomView';

export function GameRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const room = useGameRoom(roomId);

  usePlayerControls(room.isConnected, room.sendPlayerInput);

  return (
    <GameRoomView
      roomId={room.roomId}
      lobbyName={room.lobbyName}
      phase={room.phase}
      maxPlayers={room.maxPlayers}
      arenaSize={room.arenaSize}
      players={room.players}
      playersRef={room.playersRef}
      messages={room.messages}
      localSessionId={room.localSessionId}
      isHost={room.isHost}
      isConnected={room.isConnected}
      disconnectedMessage={room.disconnectedMessage}
      savedPlayerName={room.savedPlayerName}
      isRejoining={room.isRejoining}
      rejoinError={room.rejoinError}
      onSendChat={room.sendChatMessage}
      onStartMatch={room.startMatch}
      onLeave={() => {
        void room.leaveRoom();
      }}
      onRejoin={(name) => {
        void room.rejoinWithName(name);
      }}
      onBackToLobbies={room.backToLobbies}
    />
  );
}
