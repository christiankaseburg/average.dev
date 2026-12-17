import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MonitorInfo, OverlayRect, PinnedCard, PipSettings, WindowInfo } from '@average.dev/pip-client';
import { MonitorLayoutView } from './MonitorLayoutView';

const TEST_SETTINGS = new PipSettings({
  opacity: 0.75,
  clickThrough: false,
  lockAspectRatio: true,
  excludeTitlebar: true,
  snapEnabled: true,
  snapMarginPx: 24,
  snapThresholdPx: 36,
  defaultWidthPx: 380,
  defaultCorner: 'top-right',
  clickThroughHotkey: 'Alt+Shift+T',
  startAtStartup: false,
});

const MONITORS: MonitorInfo[] = [
  new MonitorInfo({
    deviceName: '\\\\.\\DISPLAY1',
    bounds: new OverlayRect({ x: 0, y: 0, width: 1920, height: 1080 }),
    workArea: new OverlayRect({ x: 0, y: 0, width: 1920, height: 1040 }),
    isPrimary: true,
  }),
  new MonitorInfo({
    deviceName: '\\\\.\\DISPLAY2',
    bounds: new OverlayRect({ x: 1920, y: 0, width: 1920, height: 1080 }),
    workArea: new OverlayRect({ x: 1920, y: 0, width: 1920, height: 1040 }),
    isPrimary: false,
  }),
];

const CARDS: PinnedCard[] = [
  new PinnedCard({
    id: 'pin-1',
    targetWindow: new WindowInfo({ windowId: 101, title: 'RuneLite - Zezima', processName: 'RuneLite.exe' }),
    cardVisible: true,
    activeCorner: 'top-left',
    cardRect: new OverlayRect({ x: 20, y: 20, width: 380, height: 220 }),
    monitorName: '\\\\.\\DISPLAY1',
  }),
  new PinnedCard({
    id: 'pin-2',
    targetWindow: new WindowInfo({ windowId: 202, title: 'Discord', processName: 'Discord.exe' }),
    cardVisible: true,
    activeCorner: 'top-right',
    cardRect: new OverlayRect({ x: 1500, y: 20, width: 380, height: 220 }),
    monitorName: '\\\\.\\DISPLAY1',
  }),
];

describe('MonitorLayoutView', () => {
  it('renders Layout 2D grid, embedded overlay controls, zoom/pan, live drag, and padding preview', async () => {
    const onFocusPin = vi.fn();
    const onHighlightPin = vi.fn();
    const onMovePin = vi.fn().mockResolvedValue(undefined);
    const onSetOpacity = vi.fn();
    const onToggleClickThrough = vi.fn();
    const onUpdateSettings = vi.fn();
    const onPaddingGuideVisibleChange = vi.fn();

    render(
      <FluentProvider theme={webDarkTheme}>
        <MonitorLayoutView
          monitors={MONITORS}
          pinnedCards={CARDS}
          settings={TEST_SETTINGS}
          snapMarginPx={24}
          snapEnabled={true}
          focusedPinId="pin-1"
          highlightedPinId=""
          onFocusPin={onFocusPin}
          onHighlightPin={onHighlightPin}
          onMovePin={onMovePin}
          onSetOpacity={onSetOpacity}
          onToggleClickThrough={onToggleClickThrough}
          onUpdateSettings={onUpdateSettings}
          onPaddingGuideVisibleChange={onPaddingGuideVisibleChange}
        />
      </FluentProvider>,
    );

    expect(screen.getByLabelText('Layout')).toBeTruthy();
    expect(screen.getByText('Layout')).toBeTruthy();

    const monitorItems = screen.getAllByTestId('monitor-grid-item');
    expect(monitorItems).toHaveLength(2);
    expect(monitorItems[0].textContent).toContain('1');
    expect(monitorItems[1].textContent).toContain('2');
    expect(screen.getAllByTestId('monitor-padding-guide')).toHaveLength(2);

    expect(screen.getByTestId('monitor-card-pin-1').getAttribute('data-highlighted')).toBe('true');
    expect(screen.getByTestId('monitor-card-pin-2').getAttribute('data-highlighted')).toBe('false');

    // Zoom buttons and direct scroll-wheel zoom (without Ctrl) both adjust zoom.
    const stage = screen.getByTestId('monitor-layout-stage');
    expect(screen.getByLabelText('Reset layout zoom').textContent).toBe('100%');
    fireEvent.click(screen.getByLabelText('Zoom in layout'));
    expect(screen.getByLabelText('Reset layout zoom').textContent).toBe('125%');
    fireEvent.click(screen.getByLabelText('Zoom out layout'));
    expect(screen.getByLabelText('Reset layout zoom').textContent).toBe('100%');

    fireEvent.wheel(stage, { deltaY: -120 });
    expect(screen.getByLabelText('Reset layout zoom').textContent).toBe('125%');
    fireEvent.wheel(stage, { deltaY: 120 });
    expect(screen.getByLabelText('Reset layout zoom').textContent).toBe('100%');

    // Dragging the canvas pans freely in 2D even at 100% zoom.
    const monRectBefore = Number(
      monitorItems[0].querySelector('rect')?.getAttribute('x') ?? '0',
    );
    fireEvent.pointerDown(stage, { button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 260, clientY: 130 });
    fireEvent.pointerUp(window, { clientX: 260, clientY: 130 });
    const monRectAfter = Number(
      monitorItems[0].querySelector('rect')?.getAttribute('x') ?? '0',
    );
    expect(monRectAfter).toBeCloseTo(monRectBefore + 60, 1);

    // Hovering card-2 notifies highlight callback.
    const card2 = screen.getByTestId('monitor-card-pin-2');
    fireEvent.pointerEnter(card2);
    expect(onHighlightPin).toHaveBeenCalledWith('pin-2');
    fireEvent.pointerLeave(card2);
    expect(onHighlightPin).toHaveBeenLastCalledWith('');

    // Clicking selected pin-1 unselects it.
    const card1 = screen.getByTestId('monitor-card-pin-1');
    fireEvent.pointerDown(card1, { button: 0, clientX: 50, clientY: 50 });
    expect(onHighlightPin).toHaveBeenLastCalledWith('pin-1');
    fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
    expect(onHighlightPin).toHaveBeenLastCalledWith('');
    expect(onFocusPin).toHaveBeenCalledWith('');

    // Dragging pin-2 emits live move (snap=false) during move and final move (snap=true) on release,
    // clamped inside monitor bounds (never above y=24 edge padding).
    fireEvent.pointerDown(card2, { button: 0, clientX: 100, clientY: 40 });
    fireEvent.pointerMove(window, { clientX: 140, clientY: -200 });
    await waitFor(() => {
      expect(onMovePin).toHaveBeenCalledWith('pin-2', expect.any(Number), 24, false);
    });
    fireEvent.pointerUp(window, { clientX: 140, clientY: -200 });
    expect(onMovePin).toHaveBeenLastCalledWith('pin-2', expect.any(Number), 24, true);

    // Embedded overlay controls work inside the Layout card footer.
    fireEvent.click(screen.getByText('50%'));
    expect(onSetOpacity).toHaveBeenCalledWith(0.5);

    fireEvent.click(screen.getByLabelText('Toggle click-through mode'));
    expect(onToggleClickThrough).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Magnetic drag snap'));
    expect(onUpdateSettings).toHaveBeenCalledWith({ snapEnabled: false });

    const paddingSlider = screen.getByLabelText('Corner edge padding');
    fireEvent.pointerEnter(paddingSlider);
    expect(onPaddingGuideVisibleChange).toHaveBeenLastCalledWith(true);
    fireEvent.pointerLeave(paddingSlider);
    expect(onPaddingGuideVisibleChange).toHaveBeenLastCalledWith(false);

    fireEvent.pointerDown(paddingSlider);
    fireEvent.pointerLeave(paddingSlider);
    expect(onPaddingGuideVisibleChange).toHaveBeenLastCalledWith(true);
    fireEvent.pointerUp(window);
    expect(onPaddingGuideVisibleChange).toHaveBeenLastCalledWith(false);

    fireEvent.click(screen.getByLabelText('Lock Aspect Ratio'));
    expect(onUpdateSettings).toHaveBeenCalledWith({ lockAspectRatio: false });

    fireEvent.click(screen.getByLabelText('Trim Window Titlebar'));
    expect(onUpdateSettings).toHaveBeenCalledWith({ excludeTitlebar: false });
  });
});
