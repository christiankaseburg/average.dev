import { useEffect, useRef, useState } from 'react';
import {
  findNearestInteractable,
  getStructureDefinition,
  type InteractableCandidate,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';

export interface UseObjectInteractionOptions {
  engine: PalisadeEngine | null;
  structures: readonly StructureSnapshot[];
  enabled: boolean;
  isBuildMode: boolean;
  onInteract: (objectId: string) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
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

  useEffect(() => {
    if (!enabled || isBuildMode || !engine) {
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

    evaluate();
    const timerId = window.setInterval(evaluate, 100);
    return () => window.clearInterval(timerId);
  }, [enabled, engine, isBuildMode, structures]);

  useEffect(() => {
    if (!enabled || isBuildMode) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.code !== 'KeyE' || isEditableTarget(event.target)) {
        return;
      }
      const active = candidateRef.current;
      if (!active) {
        return;
      }
      event.preventDefault();
      onInteractRef.current(active.objectId);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, isBuildMode]);

  const triggerInteract = (): void => {
    const active = candidateRef.current;
    if (active) {
      onInteractRef.current(active.objectId);
    }
  };

  return { candidate, triggerInteract };
}
