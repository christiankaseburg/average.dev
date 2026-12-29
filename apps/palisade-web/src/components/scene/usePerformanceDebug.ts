import { useCallback, useEffect, useState } from 'react';
import type { GameEngine } from '../../engine/core/GameEngine';
import { isEditableTarget } from '../../utils/dom';

export interface UsePerformanceDebugResult {
  isOpen: boolean;
  showBuildGrid: boolean;
  showCollisionDebug: boolean;
  toggleOpen: () => void;
  close: () => void;
  toggleBuildGrid: () => void;
  toggleCollisionDebug: () => void;
}

/**
 * Manages the toggleable F3 (or Shift+Alt+D) Performance Debug Window state and
 * engine debug overlays. 4 Hz stats polling lives strictly inside the leaf
 * `PerformanceDebugOverlay` component so parent containers never re-render.
 */
export function usePerformanceDebug(
  engine: GameEngine | null,
  enabled = true
): UsePerformanceDebugResult {
  const [isOpen, setIsOpen] = useState(false);
  const [showBuildGrid, setShowBuildGrid] = useState(false);
  const [showCollisionDebug, setShowCollisionDebug] = useState(false);

  const toggleOpen = useCallback(() => setIsOpen((prev) => !prev), []);
  const close = useCallback(() => setIsOpen(false), []);

  const toggleBuildGrid = useCallback(() => {
    setShowBuildGrid((prev) => !prev);
  }, []);

  const toggleCollisionDebug = useCallback(() => {
    setShowCollisionDebug((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target) || event.repeat) {
        return;
      }
      if (event.code === 'F3') {
        event.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }
      if (event.shiftKey && event.altKey && event.code === 'KeyD') {
        event.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !engine) {
      return;
    }
    engine.dispatch({
      type: 'debug/optionsUpdated',
      showBuildGrid,
      showCollisionDebug,
    });
  }, [enabled, engine, showBuildGrid, showCollisionDebug]);

  return {
    isOpen,
    showBuildGrid,
    showCollisionDebug,
    toggleOpen,
    close,
    toggleBuildGrid,
    toggleCollisionDebug,
  };
}
