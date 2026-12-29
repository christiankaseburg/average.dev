import { useCallback, useEffect, useState } from 'react';
import type { EngineDebugStats } from '../../engine/core/EngineActions';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';

const POLL_INTERVAL_MS = 250;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export interface UsePerformanceDebugResult {
  isOpen: boolean;
  stats: EngineDebugStats | null;
  showBuildGrid: boolean;
  showCollisionDebug: boolean;
  toggleOpen: () => void;
  close: () => void;
  toggleBuildGrid: () => void;
  toggleCollisionDebug: () => void;
}

/**
 * Manages the toggleable F3 (or Shift+Alt+D) Performance Debug Window.
 * Polls `engine.getDebugStats()` every 250ms strictly while open (zero idle overhead).
 */
export function usePerformanceDebug(
  engine: PalisadeEngine | null,
  enabled = true
): UsePerformanceDebugResult {
  const [isOpen, setIsOpen] = useState(false);
  const [stats, setStats] = useState<EngineDebugStats | null>(null);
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

  useEffect(() => {
    if (!enabled || !isOpen || !engine || typeof window === 'undefined') {
      setStats(null);
      return;
    }
    const sample = (): void => {
      setStats(engine.getDebugStats());
    };
    sample();
    const id = window.setInterval(sample, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [enabled, engine, isOpen]);

  return {
    isOpen,
    stats,
    showBuildGrid,
    showCollisionDebug,
    toggleOpen,
    close,
    toggleBuildGrid,
    toggleCollisionDebug,
  };
}
