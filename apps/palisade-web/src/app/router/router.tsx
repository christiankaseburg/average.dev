import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useGameSession } from '../../context/GameSessionContext';
import { PalisadeSplashScreen } from '../../components/splash/PalisadeSplashScreen';
import CustomizeCharacterPage from '../../pages/character/page';
import DevStudioCharacterViewerPage from '../../pages/dev-studio/character-viewer/page';
import DevStudioNpcViewerPage from '../../pages/dev-studio/npc-viewer/page';
import DevStudioPage from '../../pages/dev-studio/page';
import DevStudioPlaygroundPage from '../../pages/dev-studio/playground/page';
import DevStudioStructureViewerPage from '../../pages/dev-studio/structure-viewer/page';
import GameRoomPage from '../../pages/game/[roomId]/page';
import GameLobbyPage from '../../pages/game/page';
import LandingPage from '../../pages/page';
import SettingsPage from '../../pages/settings/page';
import { MenuTemplate } from './templates/MenuTemplate/MenuTemplate';
import { ViewportTemplate } from './templates/ViewportTemplate/ViewportTemplate';

const GAME_ROOM_PATH_REGEX = /^\/game\/[^/]+/;

export function AppRouter() {
  const location = useLocation();
  const { leaveActiveRoom } = useGameSession();
  const prevPathnameRef = useRef(location.pathname);

  // Any navigation away from /game/:roomId treats the player as having left the room.
  useEffect(() => {
    const wasInGameRoom = GAME_ROOM_PATH_REGEX.test(prevPathnameRef.current);
    const isInGameRoom = GAME_ROOM_PATH_REGEX.test(location.pathname);
    prevPathnameRef.current = location.pathname;

    if (wasInGameRoom && !isInGameRoom) {
      void leaveActiveRoom();
    }
  }, [leaveActiveRoom, location.pathname]);

  return (
    <Routes>
      <Route element={<MenuTemplate />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/character" element={<CustomizeCharacterPage />} />
        <Route path="/game" element={<GameLobbyPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route element={<ViewportTemplate />}>
        <Route
          path="/loading"
          element={<PalisadeSplashScreen progressPercent={72} showThemeToggle={true} />}
        />
        <Route path="/game/:roomId" element={<GameRoomPage />} />
        <Route path="/dev-studio" element={<DevStudioPage />} />
        <Route path="/dev-studio/playground" element={<DevStudioPlaygroundPage />} />
        <Route
          path="/dev-studio/character-viewer"
          element={<DevStudioCharacterViewerPage />}
        />
        <Route
          path="/dev-studio/structure-viewer"
          element={<DevStudioStructureViewerPage />}
        />
        <Route
          path="/dev-studio/npc-viewer"
          element={<DevStudioNpcViewerPage />}
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
