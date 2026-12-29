import { useTransitionNavigate } from '../../../app/router/useTransitionNavigate';
import { SettingsView } from './SettingsView';
import { useSettings } from './useSettings';

export function SettingsContainer() {
  const navigate = useTransitionNavigate();
  const settings = useSettings();

  return (
    <SettingsView
      activeTab={settings.activeTab}
      settings={settings.draft}
      statusMessage={settings.statusMessage}
      themePreference={settings.draftTheme}
      onApply={() => void settings.handleApply()}
      onBack={() => navigate('/')}
      onResetDefaults={settings.handleResetDefaults}
      onSettingChange={settings.updateDraft}
      onTabChange={settings.setActiveTab}
      onThemePreferenceChange={settings.setDraftTheme}
    />
  );
}
