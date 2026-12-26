import { Navigate, Route, Routes } from 'react-router-dom';
import DevStudioPage from '../../pages/dev-studio/page';
import DevStudioPlaygroundPage from '../../pages/dev-studio/playground/page';
import GameRoomPage from '../../pages/game/[roomId]/page';
import GameLobbyPage from '../../pages/game/page';
import LandingPage from '../../pages/page';
import SettingsPage from '../../pages/settings/page';
import { MenuTemplate } from './templates/MenuTemplate/MenuTemplate';
import { ViewportTemplate } from './templates/ViewportTemplate/ViewportTemplate';

export function AppRouter() {
  return (
    <Routes>
      <Route element={<MenuTemplate />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/game" element={<GameLobbyPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route element={<ViewportTemplate />}>
        <Route path="/game/:roomId" element={<GameRoomPage />} />
        <Route path="/dev-studio" element={<DevStudioPage />} />
        <Route path="/dev-studio/playground" element={<DevStudioPlaygroundPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
