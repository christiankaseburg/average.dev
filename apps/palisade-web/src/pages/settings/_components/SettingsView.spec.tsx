import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../../context/ThemeContext';
import { DEFAULT_USER_SETTINGS } from '../../../preferences/userSettingsStore';
import { system } from '../../../theme/system';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  it('renders only Audio, Graphics, and Controls tabs and isolates Graphics options', () => {
    const onTabChange = vi.fn();
    const onSettingChange = vi.fn();
    const onThemePreferenceChange = vi.fn();
    const onApply = vi.fn();
    const onResetDefaults = vi.fn();
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <SettingsView
            activeTab="graphics"
            settings={DEFAULT_USER_SETTINGS}
            statusMessage="Settings applied"
            themePreference="dark"
            onApply={onApply}
            onBack={onBack}
            onResetDefaults={onResetDefaults}
            onSettingChange={onSettingChange}
            onTabChange={onTabChange}
            onThemePreferenceChange={onThemePreferenceChange}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to Menu' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Switch to (light|dark) theme/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Audio' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Graphics' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Controls' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'General' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Settings applied');

    // Only Graphics options appear under Graphics tab (no Audio sliders)
    expect(screen.queryByRole('slider', { name: 'Master Volume' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Low' }));
    expect(onSettingChange).toHaveBeenCalledWith('graphicsQuality', 'low');

    fireEvent.click(screen.getByRole('switch', { name: 'Shadows' }));
    expect(onSettingChange).toHaveBeenCalledWith('shadowsEnabled', false);

    expect(screen.queryByRole('switch', { name: 'V-Sync' })).not.toBeInTheDocument();
    const fpsSelect = screen.getByRole('combobox', { name: 'Frame Rate Cap' });
    fireEvent.change(fpsSelect, { target: { value: '30' } });
    expect(onSettingChange).toHaveBeenCalledWith('fpsLimit', '30');

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(onThemePreferenceChange).toHaveBeenCalledWith('light');

    fireEvent.click(screen.getByRole('tab', { name: 'Controls' }));
    expect(onTabChange).toHaveBeenCalledWith('controls');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reset Defaults' }));
    expect(onResetDefaults).toHaveBeenCalledTimes(1);

    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows only Audio sliders under the Audio tab', () => {
    const onSettingChange = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <SettingsView
            activeTab="audio"
            settings={DEFAULT_USER_SETTINGS}
            themePreference="dark"
            onApply={vi.fn()}
            onBack={vi.fn()}
            onResetDefaults={vi.fn()}
            onSettingChange={onSettingChange}
            onTabChange={vi.fn()}
            onThemePreferenceChange={vi.fn()}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('slider', { name: 'Master Volume' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Music' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Sound Effects' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Shadows' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Low' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole('slider', { name: 'Master Volume' }), {
      target: { value: '45' },
    });
    expect(onSettingChange).toHaveBeenCalledWith('masterVolume', 45);
  });

  it('omits Back to Menu and theme toggle when embedded inside the in-game pause menu', () => {
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <SettingsView
            activeTab="graphics"
            embedded={true}
            settings={DEFAULT_USER_SETTINGS}
            themePreference="dark"
            onApply={vi.fn()}
            onBack={onBack}
            onResetDefaults={vi.fn()}
            onSettingChange={vi.fn()}
            onTabChange={vi.fn()}
            onThemePreferenceChange={vi.fn()}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByText('PALISADE')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to Menu' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Switch to (light|dark) theme/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});