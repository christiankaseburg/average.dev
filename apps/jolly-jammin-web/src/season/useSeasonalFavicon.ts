import { useEffect } from 'react';
import { getSeasonTheme, type SeasonId } from './season';

function upsertMeta(name: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Updates theme-color, data-season, and body seasonal backdrop gradient.
 * Static Jolly Jammin favicons and manifest in index.html remain unchanged across seasons.
 */
export function applySeasonToDocument(season: SeasonId): void {
  const theme = getSeasonTheme(season);
  upsertMeta('theme-color', theme.themeColor);
  document.documentElement.dataset.season = season;
  document.body.style.background = theme.backgroundGradient;
  document.body.style.backgroundAttachment = 'fixed';
}

export function useSeasonalFavicon(season: SeasonId): void {
  useEffect(() => {
    applySeasonToDocument(season);
  }, [season]);
}
