import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { CropBox, CropRegion } from '@average.dev/pip-client';
import { applyCropDrag, FULL_CROP, toDraftCrop, type DragHandle } from './cropMath';

interface ActiveDrag {
  handle: DragHandle;
  startX: number;
  startY: number;
  startCrop: CropBox;
}

export interface UseCropDragResult {
  draft: CropBox;
  stageRef: RefObject<HTMLDivElement | null>;
  startDrag: (handle: DragHandle, event: ReactPointerEvent<HTMLElement>) => void;
  resetDraft: () => void;
}

/**
 * Manages interactive pointer drag/resize state for the normalized crop box.
 */
export function useCropDrag(isOpen: boolean, initialCrop: CropRegion | null): UseCropDragResult {
  const [draft, setDraft] = useState<CropBox>(() => toDraftCrop(initialCrop));
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(toDraftCrop(initialCrop));
    }
  }, [isOpen, initialCrop]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) {
        return;
      }
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const dx = (event.clientX - drag.startX) / rect.width;
      const dy = (event.clientY - drag.startY) / rect.height;
      setDraft(applyCropDrag(drag.startCrop, drag.handle, dx, dy));
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isOpen]);

  const startDrag = useCallback(
    (handle: DragHandle, event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      dragRef.current = {
        handle,
        startX: event.clientX,
        startY: event.clientY,
        startCrop: draft,
      };
    },
    [draft],
  );

  const resetDraft = useCallback(() => {
    setDraft({ ...FULL_CROP });
  }, []);

  return {
    draft,
    stageRef,
    startDrag,
    resetDraft,
  };
}
