import { useCallback, useEffect, useState } from 'react';
import {
  useThemePreference,
  type ThemePreference,
} from '../../../context/ThemeContext';
import {
  DEFAULT_USER_SETTINGS,
  resetUserSettings,
  updateUserSettings,
  useUserSettings,
  type UserSettings,
} from '../../../preferences/userSettingsStore';

export type SettingsTabId = 'audio' | 'graphics' | 'controls';

export function useSettings() {
  const storedSettings = useUserSettings();
  const { preference: themePreference, setPreference: setThemePreference } =
    useThemePreference();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('graphics');
  const [draft, setDraft] = useState<UserSettings>(storedSettings);
  const [draftTheme, setDraftTheme] = useState<ThemePreference>(themePreference);
  const [statusMessage, setStatusMessage] = useState<string>('');

  useEffect(() => {
    setDraft(storedSettings);
  }, [storedSettings]);

  useEffect(() => {
    setDraftTheme(themePreference);
  }, [themePreference]);

  const updateDraft = useCallback(
    <K extends keyof UserSettings>(key: K, value: UserSettings[K]): void => {
      setDraft((prev) => ({ ...prev, [key]: value }));
      setStatusMessage('');
    },
    []
  );

  const handleApply = useCallback(async (): Promise<void> => {
    updateUserSettings(draft);
    setThemePreference(draftTheme);

    if (typeof document !== 'undefined') {
      try {
        if (draft.fullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen?.();
        } else if (!draft.fullscreen && document.fullscreenElement) {
          await document.exitFullscreen?.();
        }
      } catch {
        // Ignore fullscreen API rejections in unsupported environments.
      }
    }

    setStatusMessage('Settings applied');
  }, [draft, draftTheme, setThemePreference]);

  const handleResetDefaults = useCallback((): void => {
    const defaults = resetUserSettings();
    setDraft(defaults);
    setDraftTheme('system');
    setThemePreference('system');
    setStatusMessage('Defaults restored');
  }, [setThemePreference]);

  return {
    activeTab,
    draft,
    draftTheme,
    statusMessage,
    defaultSettings: DEFAULT_USER_SETTINGS,
    setActiveTab,
    updateDraft,
    setDraftTheme: (value: ThemePreference) => {
      setDraftTheme(value);
      setThemePreference(value);
      setStatusMessage('');
    },
    handleApply,
    handleResetDefaults,
  };
}