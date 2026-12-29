import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
  toggleTheme: () => void;
}

export const COLOR_SCHEME_STORAGE_KEY = 'palisade.colorScheme';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') {
    return 'system';
  }
  try {
    const raw = window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
  } catch {
    // Ignore storage access errors on restricted browsers.
  }
  return 'system';
}

function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  return systemPrefersDark ? 'dark' : 'light';
}

function applyThemeToDocument(
  preference: ThemePreference,
  resolved: ResolvedTheme
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute(
      'content',
      preference === 'system' ? 'light dark' : preference
    );
  }
  document.documentElement.dataset.palisadeTheme = resolved;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute(
      'content',
      resolved === 'dark' ? '#101827' : '#6eb3dd'
    );
  }
}

const DEFAULT_CONTEXT_VALUE: ThemeContextValue = {
  preference: 'dark',
  resolvedTheme: 'dark',
  setPreference: () => undefined,
  toggleTheme: () => undefined,
};

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_CONTEXT_VALUE);

export interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    readStoredPreference()
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  );

  const resolvedTheme = resolveTheme(preference, systemPrefersDark);

  useEffect(() => {
    applyThemeToDocument(preference, resolvedTheme);
  }, [preference, resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent): void => {
      setSystemPrefersDark(event.matches);
    };
    mq.addEventListener?.('change', handleChange);
    return () => {
      mq.removeEventListener?.('change', handleChange);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleStorage = (event: StorageEvent): void => {
      if (event.key !== COLOR_SCHEME_STORAGE_KEY) {
        return;
      }
      const next: ThemePreference =
        event.newValue === 'light' || event.newValue === 'dark'
          ? event.newValue
          : 'system';
      setPreferenceState(next);
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference): void => {
    setPreferenceState(next);
    if (typeof window !== 'undefined') {
      try {
        if (next === 'system') {
          window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
        } else {
          window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, next);
        }
      } catch {
        // Ignore storage write errors.
      }
    }
  }, []);

  // Two-state toggle semantics: switching back to match OS removes the stored override.
  const toggleTheme = useCallback((): void => {
    const target: ResolvedTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    const currentSystem: ResolvedTheme = getSystemPrefersDark() ? 'dark' : 'light';
    setPreference(target === currentSystem ? 'system' : target);
  }, [resolvedTheme, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, resolvedTheme, setPreference, toggleTheme }),
    [preference, resolvedTheme, setPreference, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Exposes the active light/dark theme preference. Falls back safely when rendered
 * inside isolated component tests without a ThemeProvider ancestor.
 */
export function useThemePreference(): ThemeContextValue {
  return useContext(ThemeContext);
}
