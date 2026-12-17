import { createContext, useContext, type ReactNode } from 'react';
import { pipClient, type PipClient } from '@average.dev/pip-client';

const PipClientContext = createContext<PipClient>(pipClient);

export interface PipClientProviderProps {
  client?: PipClient;
  children: ReactNode;
}

/**
 * Provides the active PipClient implementation to the React component tree.
 */
export function PipClientProvider({ client = pipClient, children }: PipClientProviderProps) {
  return <PipClientContext.Provider value={client}>{children}</PipClientContext.Provider>;
}

/**
 * Returns the injected PipClient instance (defaulting to the Wails desktop client).
 */
export function usePipClient(): PipClient {
  return useContext(PipClientContext);
}
