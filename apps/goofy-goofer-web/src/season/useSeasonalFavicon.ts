import { useEffect } from 'react';
import { getSeasonTheme, resolvePublicUrl, type SeasonId } from './season';

function upsertLink(selector: string, attrs: Record<string, string>): void {
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }
}

function upsertMeta(name: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/** Updates page favicons, manifest, theme-color, and body seasonal backdrop attributes. */
export function applySeasonToDocument(season: SeasonId, baseUrl: string = import.meta.env.BASE_URL): void {
  const theme = getSeasonTheme(season);
  const dir = resolvePublicUrl(theme.faviconDir, baseUrl);

  upsertLink('link[rel="icon"][sizes="32x32"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '32x32',
    href: `${dir}favicon-32x32.png`,
  });
  upsertLink('link[rel="icon"][sizes="16x16"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '16x16',
    href: `${dir}favicon-16x16.png`,
  });
  upsertLink('link[rel="icon"][type="image/x-icon"]', {
    rel: 'icon',
    type: 'image/x-icon',
    sizes: 'any',
    href: `${dir}favicon.ico`,
  });
  upsertLink('link[rel="apple-touch-icon"]', {
    rel: 'apple-touch-icon',
    href: `${dir}apple-touch-icon.png`,
  });
  upsertLink('link[rel="manifest"]', {
    rel: 'manifest',
    href: `${dir}site.webmanifest`,
  });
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
