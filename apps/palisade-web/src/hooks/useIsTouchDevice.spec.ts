import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useIsTouchDevice } from './useIsTouchDevice';

describe('useIsTouchDevice', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('tracks coarse pointer media query changes', () => {
    let matches = true;
    const listeners = new Set<() => void>();
    window.matchMedia = vi.fn().mockImplementation(() => ({
      get matches() {
        return matches;
      },
      addEventListener: (_type: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_type: string, cb: () => void) => listeners.delete(cb),
    }));

    const { result } = renderHook(() => useIsTouchDevice());
    expect(result.current).toBe(true);

    act(() => {
      matches = false;
      for (const cb of listeners) {
        cb();
      }
    });
    expect(result.current).toBe(false);
  });
});
