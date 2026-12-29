import { useCallback, useEffect, useRef, useState } from 'react';
import {
  findNearestInteractable,
  getStructureDefinition,
  type InteractableCandidate,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import type { GameEngine } from '../../engine/core/GameEngine';
import { isEditableTarget } from '../../utils/dom';

export interface UseObjectInteractionOptions {
  engine: GameEngine | null;
  structures: readonly StructureSnapshot[];
  enabled: boolean;
  isBuildMode: boolean;
  onInteract: (objectId: string) => void;
}

/**
 * Schema-driven proximity interaction hook (e.g. `[E]` Open / Close Wood Gate).
 * Polls the local player's position at 10 Hz without causing per-frame React renders.
 */
export function useObjectInteraction({
  engine,
  structures,
  enabled,
  isBuildMode,
  onInteract,
}: UseObjectInteractionOptions): {
  candidate: InteractableCandidate | null;
  triggerInteract: () => void;
} {
  const [candidate, setCandidate] = useState<InteractableCandidate | null>(null);
  const structuresRef = useRef(structures);
  const candidateRef = useRef<InteractableCandidate | null>(null);
  const onInteractRef = useRef(onInteract);

  structuresRef.current = structures;
  candidateRef.current = candidate;
  onInteractRef.current = onInteract;

  const evaluateRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!enabled || isBuildMode || !engine) {
      evaluateRef.current = null;
      setCandidate(null);
      return;
    }

    const evaluate = (): void => {
      const pos = engine.getLocalPlayerPosition?.();
      if (!pos) {
        if (candidateRef.current !== null) {
          setCandidate(null);
        }
        return;
      }
      const next = findNearestInteractable(
        pos,
        structuresRef.current,
        getStructureDefinition
      );
      const prev = candidateRef.current;
      if (
        prev?.objectId === next?.objectId &&
        prev?.promptLabel === next?.promptLabel &&
        prev?.currentState === next?.currentState
      ) {
        return;
      }
      setCandidate(next);
    };

    evaluateRef.current = evaluate;
    evaluate();
    const timerId = window.setInterval(evaluate, 100);
    return () => {
      evaluateRef.current = null;
      window.clearInterval(timerId);
    };
  }, [enabled, engine, isBuildMode]);

  useEffect(() => {
    evaluateRef.current?.();
  }, [structures]);

  useEffect(() => {
    if (!enabled || isBuildMode) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      const active = candidateRef.current;
      if (
        !active ||
        event.repeat ||
        event.code !== active.hotkeyCode ||
        isEditableTarget(event.target)
      ) {
        return;
      }
      event.preventDefault();
      onInteractRef.current(active.objectId);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, isBuildMode]);

  const triggerInteract = useCallback((): void => {
    const active = candidateRef.current;
    if (active) {
      onInteractRef.current(active.objectId);
    }
  }, []);

  return { candidate, triggerInteract };
}
