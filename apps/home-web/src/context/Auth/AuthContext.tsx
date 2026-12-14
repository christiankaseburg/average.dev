import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { GetMeDocument } from '../../graphql/generated/graphql';
import { authService, User } from '../../services/auth/AuthService';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (returnUrl?: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const apolloClient = useApolloClient();
  const { data, loading } = useQuery(GetMeDocument, {
    fetchPolicy: 'cache-first',
    errorPolicy: 'all',
  });

  const user = data?.me ?? null;

  useEffect(() => {
    if (!user) {
      return;
    }
    const returnUrl = authService.consumeReturnUrl();
    if (returnUrl && returnUrl !== window.location.pathname) {
      window.location.replace(returnUrl);
    }
  }, [user]);

  const login = useCallback((returnUrl?: string) => {
    authService.login(returnUrl);
  }, []);

  const logout = useCallback(async () => {
    await authService.logout(true);
    await apolloClient.clearStore();
  }, [apolloClient]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      logout,
    }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
