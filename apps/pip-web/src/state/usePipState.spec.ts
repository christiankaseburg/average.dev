import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createTestPipClient } from '../testing/createTestPipClient';
import { usePipState } from './usePipState';

describe('usePipState', () => {
  it('loads windows, filters search queries, and mutates multi-pin Picture-in-Picture state', async () => {
    const client = createTestPipClient();
    const { result } = renderHook(() => usePipState(client));

    await waitFor(() => {
      expect(result.current.state.isLoading).toBe(false);
    });

    expect(result.current.filteredWindows.length).toBe(3);

    const firstHwnd = result.current.filteredWindows[0].hwnd;

    act(() => {
      result.current.setSearchQuery('runelite');
    });
    expect(result.current.filteredWindows).toHaveLength(1);
    expect(result.current.filteredWindows[0].processName).toBe('RuneLite.exe');

    await act(async () => {
      await result.current.createPin(firstHwnd);
      await result.current.createPin(firstHwnd);
    });
    const createdCards = result.current.state.pipState?.pinnedCards ?? [];
    expect(createdCards).toHaveLength(2);
    const pin1 = createdCards[0].id;
    const pin2 = createdCards[1].id;
    expect(pin1).not.toBe(pin2);
    expect(result.current.state.pipState?.focusedPinId).toBe(pin2);

    await act(async () => {
      await result.current.focusPin(pin1);
      await result.current.setOpacity(0.45);
      await result.current.toggleClickThrough();
      await result.current.snapToCorner(pin1, 'bottom-right');
      await result.current.setCropRegion(pin1, { x: 0.1, y: 0.1, width: 0.5, height: 0.5 });
      await result.current.setCardVisible(pin2, false);
    });

    const cards = result.current.state.pipState?.pinnedCards ?? [];
    expect(result.current.state.pipState?.focusedPinId).toBe(pin1);
    expect(result.current.state.pipState?.settings.opacity).toBe(0.45);
    expect(result.current.state.pipState?.settings.clickThrough).toBe(true);
    expect(cards[0].activeCorner).toBe('bottom-right');
    expect(cards[0].cropRegion?.width).toBeCloseTo(0.5);
    expect(cards[0].cardVisible).toBe(true);
    expect(cards[1].cardVisible).toBe(false);
    expect(cards[1].cropRegion).toBeNull();

    const preview = await result.current.capturePreview(pin1);
    expect(preview?.hwnd).toBe(firstHwnd);

    await act(async () => {
      await result.current.clearCropRegion(pin1);
    });
    expect(result.current.state.pipState?.pinnedCards[0].cropRegion).toBeNull();

    expect(result.current.state.monitors).toHaveLength(2);

    await act(async () => {
      await result.current.focusPin('');
    });
    expect(result.current.state.pipState?.focusedPinId).toBe('');

    await act(async () => {
      await result.current.focusPin(pin1);
      await result.current.movePin(pin1, 240, 180, false);
      await result.current.resizePin(pin1, 512, 304);
    });
    expect(result.current.state.pipState?.pinnedCards[0].cardRect.x).toBe(240);
    expect(result.current.state.pipState?.pinnedCards[0].cardRect.y).toBe(180);
    expect(result.current.state.pipState?.pinnedCards[0].cardRect.width).toBe(512);
    expect(result.current.state.pipState?.pinnedCards[0].cardRect.height).toBe(304);

    await act(async () => {
      await result.current.deletePin(pin1);
    });
    expect(result.current.state.pipState?.pinnedCards).toHaveLength(1);
    expect(result.current.state.pipState?.focusedPinId).toBe(pin2);

    // External state event (e.g. tray menu or global hotkey) propagates automatically
    await act(async () => {
      await client.clearSelection();
    });
    expect(result.current.state.pipState?.pinnedCards).toHaveLength(0);
    expect(result.current.state.pipState?.focusedPinId).toBe('');
  });
});
