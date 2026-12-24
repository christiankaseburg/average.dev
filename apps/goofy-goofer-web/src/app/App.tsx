import { ChakraProvider } from '@chakra-ui/react';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from '../pages/landing/LandingPage';
import { PartyPage } from '../pages/party/PartyPage';
import { PartyProvider } from '../providers/PartyProvider';
import { resolveActiveSeason } from '../season/season';
import { useSeasonalFavicon } from '../season/useSeasonalFavicon';
import { useSettings } from '../settings/settingsStore';
import { PartyStore } from '../state/partyStore';
import { PartyStoreContext } from '../state/usePartyStore';
import { system } from '../theme';
import { AppToaster } from '../ui/toaster';

function SeasonSync() {
  const settings = useSettings();
  const activeSeason = resolveActiveSeason(settings.seasonPreview);
  useSeasonalFavicon(activeSeason);
  return null;
}

export function App() {
  // One store for the lifetime of the app; the room is attached/detached on it.
  const [store] = useState<PartyStore>(() => new PartyStore());

  return (
    <ChakraProvider value={system}>
      <SeasonSync />
      <PartyStoreContext.Provider value={store}>
        <BrowserRouter>
          <PartyProvider>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/party/:roomId" element={<PartyPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </PartyProvider>
        </BrowserRouter>
        <AppToaster />
      </PartyStoreContext.Provider>
    </ChakraProvider>
  );
}

export default App;
