import { useParams } from 'react-router-dom';
import { GameRoomContainer } from './_components/GameRoomContainer';

export default function GameRoomPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  return <GameRoomContainer roomId={roomId} />;
}
