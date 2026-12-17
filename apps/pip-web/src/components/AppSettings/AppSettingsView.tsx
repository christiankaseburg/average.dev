import type { PipSettings, SettingsPatch } from '@average.dev/pip-client';
import {
  Body1Strong,
  Caption1,
  Card,
  Spinner,
  Subtitle2,
  Switch,
} from '@fluentui/react-components';
import { DesktopRegular } from '@fluentui/react-icons';
import { useAppSettingsStyles } from './AppSettingsView.styles';

export interface AppSettingsViewProps {
  settings: PipSettings | null;
  onUpdateSettings: (patch: Partial<SettingsPatch>) => void;
}

export function AppSettingsView({ settings, onUpdateSettings }: AppSettingsViewProps) {
  const styles = useAppSettingsStyles();

  if (!settings) {
    return (
      <section className={styles.page} aria-label="Application Settings">
        <Card className={styles.loadingCard}>
          <Spinner size="small" label="Loading settings..." />
        </Card>
      </section>
    );
  }

  return (
    <section className={styles.page} aria-label="Application Settings">
      <div className={styles.header}>
        <Subtitle2 as="h2">Settings</Subtitle2>
        <Caption1 className={styles.subtitle}>
          Manage startup behavior and desktop application preferences.
        </Caption1>
      </div>

      <Card className={styles.settingCard}>
        <div className={styles.settingLeft}>
          <div className={styles.settingIcon} aria-hidden="true">
            <DesktopRegular fontSize={18} />
          </div>
          <div className={styles.settingMeta}>
            <Body1Strong>Start application at startup</Body1Strong>
            <Caption1 className={styles.subtitle}>
              Automatically launch PeekBox when you sign in to Windows.
            </Caption1>
          </div>
        </div>

        <div className={styles.settingControl}>
          <Caption1 className={styles.stateText}>
            {settings.startAtStartup ? 'On' : 'Off'}
          </Caption1>
          <Switch
            checked={settings.startAtStartup}
            onChange={(_ev, data) => onUpdateSettings({ startAtStartup: data.checked })}
            aria-label="Start application at startup"
          />
        </div>
      </Card>
    </section>
  );
}
