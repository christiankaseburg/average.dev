import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PipSettings } from '@average.dev/pip-client';
import { AppSettingsView } from './AppSettingsView';

function makeSettings(startAtStartup = false): PipSettings {
  return new PipSettings({
    opacity: 0.75,
    clickThrough: false,
    lockAspectRatio: true,
    excludeTitlebar: true,
    snapEnabled: true,
    snapMarginPx: 16,
    snapThresholdPx: 36,
    defaultWidthPx: 380,
    defaultCorner: 'top-right',
    clickThroughHotkey: 'Alt+Shift+T',
    startAtStartup,
  });
}

describe('AppSettingsView', () => {
  it('shows a loading spinner before settings hydrate', () => {
    render(
      <FluentProvider theme={webDarkTheme}>
        <AppSettingsView settings={null} onUpdateSettings={vi.fn()} />
      </FluentProvider>,
    );

    expect(screen.getByText('Loading settings...')).toBeTruthy();
  });

  it('toggles Start application at startup via onUpdateSettings', () => {
    const onUpdateSettings = vi.fn();
    render(
      <FluentProvider theme={webDarkTheme}>
        <AppSettingsView settings={makeSettings(false)} onUpdateSettings={onUpdateSettings} />
      </FluentProvider>,
    );

    expect(screen.getByText('Off')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Start application at startup'));
    expect(onUpdateSettings).toHaveBeenCalledWith({ startAtStartup: true });
  });
});
