import type { PipClient } from '@average.dev/pip-client';
import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { PipClientProvider } from '../context/PipClientContext';
import { DashboardPage } from '../pages/Dashboard/DashboardPage';

export interface AppProps {
  client?: PipClient;
}

export function App({ client }: AppProps) {
  return (
    <PipClientProvider client={client}>
      <FluentProvider theme={webDarkTheme} style={{ height: '100%' }}>
        <DashboardPage />
      </FluentProvider>
    </PipClientProvider>
  );
}

export default App;
