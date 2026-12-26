import { ChakraProvider } from '@chakra-ui/react';
import { BrowserRouter } from 'react-router-dom';
import { GameSessionProvider } from '../context/GameSessionContext';
import { system } from '../theme/system';
import { AppRouter } from './router/router';

export function App() {
  return (
    <ChakraProvider value={system}>
      <GameSessionProvider>
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>
      </GameSessionProvider>
    </ChakraProvider>
  );
}
