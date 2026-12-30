import { useCallback, useState } from 'react';
import {
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  DEFAULT_GAME_NAME,
  toPlayerBuildPayload,
} from '@average.dev/palisade-shared';
import { useTransitionNavigate } from '../../app/router/useTransitionNavigate';
import { useGameSession } from '../../context/GameSessionContext';
import { createPalisadeGame } from '../../network/colyseusClient';
import { getDefaultBuild } from '../../preferences/buildsStore';
import { LandingView } from './LandingView';

export function LandingContainer() {
  const navigate = useTransitionNavigate();
  const { playerName, setActiveRoom } = useGameSession();
  const [isStartingGame, setIsStartingGame] = useState(false);
  const [startError, setStartError] = useState('');

  const handleStartGame = useCallback(async (): Promise<void> => {
    setIsStartingGame(true);
    setStartError('');
    try {
      const trimmedName = playerName.trim();
      const room = await createPalisadeGame({
        gameName: DEFAULT_GAME_NAME,
        playerName: trimmedName || undefined,
        mapId: DEFAULT_GAME_MAP_ID,
        gameMode: DEFAULT_GAME_MODE,
        build: toPlayerBuildPayload(getDefaultBuild()),
      });
      setActiveRoom(room);
      navigate(`/game/${encodeURIComponent(room.roomId)}`);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to reach the game server. Try Find Game or ensure palisade-api is running.';
      setStartError(message);
      setIsStartingGame(false);
    }
  }, [navigate, playerName, setActiveRoom]);

  return (
    <LandingView
      isStartingGame={isStartingGame}
      startError={startError}
      onCustomizeCharacter={() => navigate('/character')}
      onFindGame={() => navigate('/game')}
      onOpenDevStudio={() => navigate('/dev-studio')}
      onOpenSettings={() => navigate('/settings')}
      onStartGame={() => void handleStartGame()}
    />
  );
}
