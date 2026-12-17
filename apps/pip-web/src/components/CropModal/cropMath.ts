import type { CropBox, CropRegion, WindowPreview } from '@average.dev/pip-client';

export type DragHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export type ResizeHandle = Exclude<DragHandle, 'move'>;

export const FULL_CROP: CropBox = { x: 0, y: 0, width: 1, height: 1 };
export const MIN_EXTENT = 0.05;

export const RESIZE_HANDLES: readonly ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

function clamp(val: number, minVal: number, maxVal: number): number {
  return Math.min(maxVal, Math.max(minVal, val));
}

/**
 * Normalizes an optional saved CropRegion into an interactive draft CropBox.
 */
export function toDraftCrop(crop: CropRegion | null): CropBox {
  if (!crop) {
    return { ...FULL_CROP };
  }
  const x = clamp(crop.x, 0, 1 - MIN_EXTENT);
  const y = clamp(crop.y, 0, 1 - MIN_EXTENT);
  return {
    x,
    y,
    width: clamp(crop.width, MIN_EXTENT, 1 - x),
    height: clamp(crop.height, MIN_EXTENT, 1 - y),
  };
}

/**
 * Computes an updated normalized crop box when dragging or resizing a handle.
 */
export function applyCropDrag(start: CropBox, handle: DragHandle, dx: number, dy: number): CropBox {
  if (handle === 'move') {
    return {
      x: clamp(start.x + dx, 0, 1 - start.width),
      y: clamp(start.y + dy, 0, 1 - start.height),
      width: start.width,
      height: start.height,
    };
  }

  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;

  if (handle.includes('w')) {
    left = clamp(start.x + dx, 0, right - MIN_EXTENT);
  }
  if (handle.includes('e')) {
    right = clamp(start.x + start.width + dx, left + MIN_EXTENT, 1);
  }
  if (handle.includes('n')) {
    top = clamp(start.y + dy, 0, bottom - MIN_EXTENT);
  }
  if (handle.includes('s')) {
    bottom = clamp(start.y + start.height + dy, top + MIN_EXTENT, 1);
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

/**
 * Formats crop dimensions into pixel and percentage badge text.
 */
export function computeCropReadout(draft: CropBox, preview: WindowPreview | null): string {
  const pctW = Math.round(draft.width * 100);
  const pctH = Math.round(draft.height * 100);
  if (!preview) {
    return `— · ${pctW}%×${pctH}%`;
  }
  const pixelW = Math.round(draft.width * preview.width);
  const pixelH = Math.round(draft.height * preview.height);
  return `${pixelW}×${pixelH}px · ${pctW}%×${pctH}%`;
}
