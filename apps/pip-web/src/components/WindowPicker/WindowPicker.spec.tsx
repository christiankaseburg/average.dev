import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WindowInfo } from '@average.dev/pip-client';
import { WindowPicker } from './WindowPicker';
import { getWindowMonogram } from './windowMonogram';

const SAMPLE_WINDOWS: WindowInfo[] = [
  new WindowInfo({
    windowId: 101,
    title: 'RuneLite - Zezima',
    processName: 'RuneLite.exe',
    executablePath: 'C:\\RuneLite.exe',
    iconDataUrl: '',
    width: 1280,
    height: 760,
    isMinimized: false,
  }),
  new WindowInfo({
    windowId: 202,
    title: 'Discord',
    processName: 'Discord.exe',
    executablePath: 'C:\\Discord.exe',
    iconDataUrl: '',
    width: 1000,
    height: 700,
    isMinimized: true,
  }),
];

describe('getWindowMonogram', () => {
  it('strips .exe and .app suffixes and falls back for empty process names', () => {
    expect(getWindowMonogram('RuneLite.exe')).toBe('RU');
    expect(getWindowMonogram('Safari.app')).toBe('SA');
    expect(getWindowMonogram('a.exe')).toBe('A');
    expect(getWindowMonogram('  ')).toBe('AP');
  });
});

describe('WindowPicker', () => {
  it('renders Create Pin buttons, pin counts, and invokes callbacks', () => {
    const onSearchChange = vi.fn();
    const onRefresh = vi.fn();
    const onCreatePin = vi.fn();

    render(
      <FluentProvider theme={webDarkTheme}>
        <WindowPicker
          windows={SAMPLE_WINDOWS}
          pinCountByWindowId={new Map([[101, 2]])}
          searchQuery=""
          isLoading={false}
          isRefreshing={false}
          onSearchChange={onSearchChange}
          onRefresh={onRefresh}
          onCreatePin={onCreatePin}
        />
      </FluentProvider>,
    );

    expect(screen.getByText('RuneLite - Zezima')).toBeTruthy();
    expect(screen.getByText('2 pinned')).toBeTruthy();
    expect(screen.getByText('Minimized')).toBeTruthy();

    const createButtons = screen.getAllByRole('button', { name: 'Create Pin' });
    expect(createButtons).toHaveLength(2);
    fireEvent.click(createButtons[0]);
    expect(onCreatePin).toHaveBeenCalledWith(101);

    fireEvent.click(createButtons[1]);
    expect(onCreatePin).toHaveBeenCalledWith(202);

    fireEvent.click(screen.getByLabelText('Refresh windows'));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Filter applications'), {
      target: { value: 'disc' },
    });
    expect(onSearchChange).toHaveBeenCalledWith('disc');
  });
});
