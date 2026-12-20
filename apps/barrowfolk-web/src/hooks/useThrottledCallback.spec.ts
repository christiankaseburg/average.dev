import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useThrottledCallback } from './useThrottledCallback';

describe('useThrottledCallback', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('invokes immediately on the leading edge and coalesces trailing calls inside the cooldown', () => {
    vi.useFakeTimers();
    const callback = vi.fn<(hex: string) => void>();

    const { result } = renderHook(() => useThrottledCallback(callback, 60));

    act(() => {
      result.current('#111111');
      result.current('#222222');
      result.current('#334455');
    });

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenLastCalledWith('#111111');

    act(() => {
      vi.advanceTimersByTime(59);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenLastCalledWith('#334455');
  });

  it('uses the latest callback reference without resetting an active cooldown timer', () => {
    vi.useFakeTimers();
    const firstCallback = vi.fn<(value: string) => void>();
    const secondCallback = vi.fn<(value: string) => void>();

    const { result, rerender } = renderHook(
      ({ cb }) => useThrottledCallback(cb, 60),
      { initialProps: { cb: firstCallback } }
    );

    act(() => {
      result.current('lead');
      vi.advanceTimersByTime(20);
      result.current('trail');
    });

    rerender({ cb: secondCallback });

    act(() => {
      vi.advanceTimersByTime(40);
    });

    expect(firstCallback).toHaveBeenCalledTimes(1);
    expect(firstCallback).toHaveBeenCalledWith('lead');
    expect(secondCallback).toHaveBeenCalledTimes(1);
    expect(secondCallback).toHaveBeenCalledWith('trail');
  });

  it('cancels pending trailing calls on unmount', () => {
    vi.useFakeTimers();
    const callback = vi.fn<(value: string) => void>();

    const { result, unmount } = renderHook(() => useThrottledCallback(callback, 60));

    act(() => {
      result.current('lead');
      result.current('pending');
    });

    unmount();

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith('lead');
  });
});
