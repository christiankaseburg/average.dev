import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { GameSessionProvider } from '../context/GameSessionContext';
import { CustomizationPage } from '../pages/customization/CustomizationPage';
import { GameRoomPage } from '../pages/game/GameRoomPage';
import { DevStudioPage } from '../pages/dev-studio/DevStudioPage';
import { LobbyPage } from '../pages/lobby/LobbyPage';
import { GameTemplate } from '../templates/GameTemplate/GameTemplate';
import { StandardTemplate } from '../templates/StandardTemplate/StandardTemplate';

export function App() {
  return (
    <ChakraProvider value={defaultSystem}>
      <GameSessionProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<StandardTemplate />}>
              <Route path="/" element={<LobbyPage />} />
              <Route path="/customize" element={<CustomizationPage />} />
              <Route path="/dev-studio" element={<DevStudioPage />} />
              <Route path="/item-studio" element={<Navigate to="/dev-studio" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
            <Route element={<GameTemplate />}>
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </GameSessionProvider>
    </ChakraProvider>
  );
}

export default App;
