export { isEditableTarget } from '../utils/threeUtils';

export const MAX_POINTER_DELTA = 350;

export function clampPointerDelta(value: number): number {
  return Math.max(-MAX_POINTER_DELTA, Math.min(MAX_POINTER_DELTA, value));
}
