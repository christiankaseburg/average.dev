import { MAX_DISPLAY_NAME_LENGTH } from './constants';

/**
 * Normalizes an angle in radians to the range [-PI, PI].
 */
export function normalizeYaw(rad: number): number {
  if (!Number.isFinite(rad)) {
    return 0;
  }
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

/**
 * Trims, collapses whitespace, and caps user-provided names.
 */
export function sanitizeDisplayName(
  raw: unknown,
  fallback: string,
  maxLength: number = MAX_DISPLAY_NAME_LENGTH
): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return fallback;
  }
  return cleaned.slice(0, maxLength);
}
