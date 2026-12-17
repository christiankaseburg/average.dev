import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CropRegion,
  OverlayRect,
  PinnedCard,
  PipSettings,
  PipState,
  WindowInfo,
} from '@average.dev/pip-client';
import { OverlayControls } from './OverlayControls';

function makePipState(
  cropRegion: CropRegion | null = null,
  focusedPinId = 'pin-1',
  lockAspectRatio = true,
): PipState {
  return new PipState({
    focusedPinId,
    pinnedCards: [
      new PinnedCard({
        id: 'pin-1',
        targetWindow: new WindowInfo({
          windowId: 777,
          title: 'RuneLite - Zezima',
          processName: 'RuneLite.exe',
          width: 1280,
          height: 760,
        }),
        cardVisible: true,
        activeCorner: 'top-right',
        cardRect: new OverlayRect({ x: 1524, y: 16, width: 380, height: 226 }),
        monitorName: '\\\\.\\DISPLAY1',
        cropRegion,
        sourceAspect: 1280 / 760,
      }),
      new PinnedCard({
        id: 'pin-2',
        targetWindow: new WindowInfo({
          windowId: 888,
          title: 'Discord - #raid',
          processName: 'Discord.exe',
          width: 1120,
          height: 720,
        }),
        cardVisible: true,
        activeCorner: 'bottom-right',
        cardRect: new OverlayRect({ x: 1524, y: 780, width: 380, height: 244 }),
        monitorName: '\\\\.\\DISPLAY1',
        cropRegion: null,
        sourceAspect: 1120 / 720,
      }),
    ],
    settings: new PipSettings({
      opacity: 0.75,
      clickThrough: false,
      lockAspectRatio,
      excludeTitlebar: true,
      snapEnabled: true,
      snapMarginPx: 16,
      snapThresholdPx: 36,
      defaultWidthPx: 380,
      defaultCorner: 'top-right',
      clickThroughHotkey: 'Alt+Shift+T',
    }),
  });
}

describe('OverlayControls', () => {
  it('renders pinned cards list, toggle-to-unselect, close button, live W/H inputs, and hover highlights', () => {
    const onFocusPin = vi.fn();
    const onHighlightPin = vi.fn();
    const onSnapToCorner = vi.fn();
    const onResizePin = vi.fn();
    const onSetCardVisible = vi.fn();
    const onEditCrop = vi.fn();
    const onClearCrop = vi.fn();
    const onDeletePin = vi.fn();
    const onClearSelection = vi.fn();

    render(
      <FluentProvider theme={webDarkTheme}>
        <OverlayControls
          pipState={makePipState(new CropRegion({ x: 0.1, y: 0.1, width: 0.5, height: 0.5 }))}
          highlightedPinId=""
          onFocusPin={onFocusPin}
          onHighlightPin={onHighlightPin}
          onSnapToCorner={onSnapToCorner}
          onResizePin={onResizePin}
          onSetCardVisible={onSetCardVisible}
          onEditCrop={onEditCrop}
          onClearCrop={onClearCrop}
          onDeletePin={onDeletePin}
          onClearSelection={onClearSelection}
        />
      </FluentProvider>,
    );

    expect(screen.getByText('Pinned Cards (2)')).toBeTruthy();
    expect(screen.getByText('Selected Pin')).toBeTruthy();
    expect(screen.getByText('Aspect locked')).toBeTruthy();
    expect(screen.getByText('RuneLite.exe')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();

    // Changing width syncs height via sourceAspect and emits live resize without Apply button.
    const widthInput = screen.getByLabelText('Pin width in pixels') as HTMLInputElement;
    const heightInput = screen.getByLabelText('Pin height in pixels') as HTMLInputElement;
    fireEvent.change(widthInput, { target: { value: '640' } });
    expect(heightInput.value).toBe('380');
    expect(onResizePin).toHaveBeenCalledWith('pin-1', 640, 380);

    // Clicking the already-selected card unselects it; close button also unselects it.
    fireEvent.click(screen.getByRole('button', { name: /RuneLite - Zezima/i, pressed: true }));
    expect(onFocusPin).toHaveBeenCalledWith('');

    fireEvent.click(screen.getByLabelText('Close selected pin'));
    expect(onFocusPin).toHaveBeenCalledTimes(2);
    expect(onFocusPin).toHaveBeenLastCalledWith('');

    // Hovering or holding down on pin-2 notifies highlight callback.
    const pin2Button = screen.getByRole('button', { name: /Discord - #raid/i, pressed: false });
    fireEvent.pointerEnter(pin2Button);
    expect(onHighlightPin).toHaveBeenCalledWith('pin-2');
    fireEvent.pointerLeave(pin2Button);
    expect(onHighlightPin).toHaveBeenLastCalledWith('');

    fireEvent.pointerDown(pin2Button);
    expect(onHighlightPin).toHaveBeenLastCalledWith('pin-2');
    fireEvent.pointerUp(pin2Button);
    expect(onHighlightPin).toHaveBeenLastCalledWith('');

    fireEvent.click(screen.getByLabelText('Edit crop for RuneLite - Zezima'));
    expect(onEditCrop).toHaveBeenCalledWith('pin-1');

    fireEvent.click(screen.getByLabelText('Reset crop for RuneLite - Zezima'));
    expect(onClearCrop).toHaveBeenCalledWith('pin-1');

    fireEvent.click(screen.getByLabelText('Hide RuneLite - Zezima'));
    expect(onSetCardVisible).toHaveBeenCalledWith('pin-1', false);

    fireEvent.click(screen.getByLabelText('Delete RuneLite - Zezima'));
    expect(onDeletePin).toHaveBeenCalledWith('pin-1');

    fireEvent.click(screen.getByText('Bottom Left'));
    expect(onSnapToCorner).toHaveBeenCalledWith('pin-1', 'bottom-left');

    fireEvent.click(pin2Button);
    expect(onFocusPin).toHaveBeenLastCalledWith('pin-2');

    fireEvent.click(screen.getByLabelText('Hide Discord - #raid quick toggle'));
    expect(onSetCardVisible).toHaveBeenCalledWith('pin-2', false);

    fireEvent.click(screen.getByLabelText('Delete Discord - #raid quick action'));
    expect(onDeletePin).toHaveBeenCalledWith('pin-2');

    fireEvent.click(screen.getByLabelText('Delete all pins'));
    expect(onClearSelection).toHaveBeenCalledTimes(1);
  });

  it('allows independent live W/H resizing when Lock Aspect Ratio is disabled', async () => {
    const onResizePin = vi.fn();

    render(
      <FluentProvider theme={webDarkTheme}>
        <OverlayControls
          pipState={makePipState(null, 'pin-1', false)}
          highlightedPinId=""
          onFocusPin={vi.fn()}
          onHighlightPin={vi.fn()}
          onSnapToCorner={vi.fn()}
          onResizePin={onResizePin}
          onSetCardVisible={vi.fn()}
          onEditCrop={vi.fn()}
          onClearCrop={vi.fn()}
          onDeletePin={vi.fn()}
          onClearSelection={vi.fn()}
        />
      </FluentProvider>,
    );

    expect(screen.queryByText('Aspect locked')).toBeNull();
    fireEvent.change(screen.getByLabelText('Pin width in pixels'), { target: { value: '500' } });
    expect(onResizePin).toHaveBeenCalledWith('pin-1', 500, 226);
    fireEvent.change(screen.getByLabelText('Pin height in pixels'), { target: { value: '350' } });
    await vi.waitFor(() => {
      expect(onResizePin).toHaveBeenLastCalledWith('pin-1', 500, 350);
    });
  });

  it('hides the Selected Pin inspector when focusedPinId is empty', () => {
    render(
      <FluentProvider theme={webDarkTheme}>
        <OverlayControls
          pipState={makePipState(null, '')}
          highlightedPinId=""
          onFocusPin={vi.fn()}
          onHighlightPin={vi.fn()}
          onSnapToCorner={vi.fn()}
          onResizePin={vi.fn()}
          onSetCardVisible={vi.fn()}
          onEditCrop={vi.fn()}
          onClearCrop={vi.fn()}
          onDeletePin={vi.fn()}
          onClearSelection={vi.fn()}
        />
      </FluentProvider>,
    );

    expect(screen.getByText('Pinned Cards (2)')).toBeTruthy();
    expect(screen.queryByLabelText('Selected Application Controls')).toBeNull();
  });
});
