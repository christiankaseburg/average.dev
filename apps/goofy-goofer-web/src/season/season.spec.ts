import { describe, expect, it } from 'vitest';
import {
  formatFriendlyDate,
  getSeasonForDate,
  getSeasonTheme,
  resolveActiveSeason,
  resolvePublicUrl,
} from './season';
import { applySeasonToDocument } from './useSeasonalFavicon';

describe('season utilities', () => {
  it('maps every calendar month to meteorological seasons', () => {
    expect(getSeasonForDate(new Date(2026, 11, 23))).toBe('winter'); // Dec
    expect(getSeasonForDate(new Date(2026, 0, 15))).toBe('winter'); // Jan
    expect(getSeasonForDate(new Date(2026, 1, 28))).toBe('winter'); // Feb
    expect(getSeasonForDate(new Date(2026, 2, 1))).toBe('spring'); // Mar
    expect(getSeasonForDate(new Date(2026, 3, 15))).toBe('spring'); // Apr
    expect(getSeasonForDate(new Date(2026, 4, 31))).toBe('spring'); // May
    expect(getSeasonForDate(new Date(2026, 5, 1))).toBe('summer'); // Jun
    expect(getSeasonForDate(new Date(2026, 6, 4))).toBe('summer'); // Jul
    expect(getSeasonForDate(new Date(2026, 7, 31))).toBe('summer'); // Aug
    expect(getSeasonForDate(new Date(2026, 8, 1))).toBe('fall'); // Sep
    expect(getSeasonForDate(new Date(2026, 9, 31))).toBe('fall'); // Oct
    expect(getSeasonForDate(new Date(2026, 10, 20))).toBe('fall'); // Nov
  });

  it('respects explicit season preview overrides', () => {
    const dec = new Date(2026, 11, 23);
    expect(resolveActiveSeason('auto', dec)).toBe('winter');
    expect(resolveActiveSeason('spring', dec)).toBe('spring');
    expect(resolveActiveSeason('summer', dec)).toBe('summer');
    expect(resolveActiveSeason('fall', dec)).toBe('fall');
  });

  it('formats friendly date strings and resolves base-aware URLs', () => {
    expect(formatFriendlyDate(new Date(2026, 11, 23))).toBe('December 23');
    expect(resolvePublicUrl('/favicons/winter/', '/')).toBe('/favicons/winter/');
    expect(resolvePublicUrl('/favicons/spring/', '/abc123/')).toBe('/abc123/favicons/spring/');
  });

  it('updates document favicon links, manifest, theme-color, and season attribute', () => {
    document.head.innerHTML = '';
    applySeasonToDocument('summer', '/');
    expect(document.documentElement.dataset.season).toBe('summer');
    expect(document.head.querySelector('link[rel="icon"][sizes="32x32"]')?.getAttribute('href')).toBe(
      '/favicons/summer/favicon-32x32.png',
    );
    expect(document.head.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe(
      '/favicons/summer/site.webmanifest',
    );
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      getSeasonTheme('summer').themeColor,
    );
  });
});
