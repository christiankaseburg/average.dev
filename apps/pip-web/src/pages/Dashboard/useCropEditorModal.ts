import { useCallback, useRef, useState } from 'react';
import type { CropBox, WindowPreview } from '@average.dev/pip-client';

export interface UseCropEditorModalOptions {
  capturePreview: (pinId: string) => Promise<WindowPreview | null>;
  setCropRegion: (pinId: string, crop: CropBox) => Promise<void>;
}

export interface UseCropEditorModalResult {
  isOpen: boolean;
  targetPinId: string | null;
  preview: WindowPreview | null;
  isCapturing: boolean;
  openModal: (pinId: string) => void;
  closeModal: () => void;
  refreshPreview: () => Promise<void>;
  applyCrop: (crop: CropBox) => Promise<void>;
}

/**
 * Manages modal open state and async frame capture for the interactive crop editor.
 */
export function useCropEditorModal({
  capturePreview,
  setCropRegion,
}: UseCropEditorModalOptions): UseCropEditorModalResult {
  const [isOpen, setIsOpen] = useState(false);
  const [targetPinId, setTargetPinId] = useState<string | null>(null);
  const [preview, setPreview] = useState<WindowPreview | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const requestIdRef = useRef(0);

  const loadPreviewFor = useCallback(
    async (pinId: string) => {
      const requestId = ++requestIdRef.current;
      setIsCapturing(true);
      const frame = await capturePreview(pinId);
      if (requestId !== requestIdRef.current) {
        return;
      }
      if (frame) {
        setPreview(frame);
      }
      setIsCapturing(false);
    },
    [capturePreview],
  );

  const refreshPreview = useCallback(async () => {
    if (targetPinId === null) {
      return;
    }
    await loadPreviewFor(targetPinId);
  }, [loadPreviewFor, targetPinId]);

  const openModal = useCallback(
    (pinId: string) => {
      setTargetPinId(pinId);
      setIsOpen(true);
      setPreview(null);
      void loadPreviewFor(pinId);
    },
    [loadPreviewFor],
  );

  const closeModal = useCallback(() => {
    requestIdRef.current += 1;
    setIsOpen(false);
    setTargetPinId(null);
    setIsCapturing(false);
  }, []);

  const applyCrop = useCallback(
    async (crop: CropBox) => {
      if (targetPinId !== null) {
        await setCropRegion(targetPinId, crop);
      }
      closeModal();
    },
    [closeModal, setCropRegion, targetPinId],
  );

  return {
    isOpen,
    targetPinId,
    preview,
    isCapturing,
    openModal,
    closeModal,
    refreshPreview,
    applyCrop,
  };
}
