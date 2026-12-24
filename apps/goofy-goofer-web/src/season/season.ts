import type { PaletteName } from '../theme/palette';

export type SeasonId = 'winter' | 'spring' | 'summer' | 'fall';
export type SeasonSetting = 'auto' | SeasonId;

export const SEASON_IDS: readonly SeasonId[] = ['winter', 'spring', 'summer', 'fall'];

export type SeasonalParticleKind = 'snow' | 'petals' | 'sunbeams' | 'leaves';

export interface SeasonModalTheme {
  backdrop: string;
  surfaceBg: string;
  borderColor: string;
  headerGradient: string;
  headerText: string;
  footerBg: string;
  accentText: string;
  buttonPalette: PaletteName;
}

export interface SeasonTheme {
  id: SeasonId;
  label: string;
  monthRange: string;
  tagline: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  accentColor: string;
  themeColor: string;
  backgroundGradient: string;
  particleKind: SeasonalParticleKind;
  mascotSrc: string;
  faviconDir: string;
  modal: SeasonModalTheme;
}

export const SEASON_THEMES: Readonly<Record<SeasonId, SeasonTheme>> = {
  winter: {
    id: 'winter',
    label: 'Winter',
    monthRange: 'Dec – Feb',
    tagline: 'Cozy snow days & chilly silliness!',
    badgeBg: 'rgba(232, 245, 255, 0.96)',
    badgeBorder: '#7CC4F2',
    badgeText: '#144B6E',
    accentColor: '#2587BF',
    themeColor: '#2587BF',
    backgroundGradient: 'linear-gradient(180deg, #bfe6ff 0%, #e9f6ff 48%, #ffffff 100%)',
    particleKind: 'snow',
    mascotSrc: '/assets/seasons/winter.webp',
    faviconDir: '/favicons/winter/',
    modal: {
      backdrop: 'rgba(15, 45, 70, 0.52)',
      surfaceBg: '#F4FAFF',
      borderColor: '#8FD0F5',
      headerGradient: 'linear-gradient(135deg, #2B8BC6 0%, #1B689B 100%)',
      headerText: '#FFFFFF',
      footerBg: 'rgba(221, 241, 253, 0.55)',
      accentText: '#144B6E',
      buttonPalette: 'ice',
    },
  },
  spring: {
    id: 'spring',
    label: 'Spring',
    monthRange: 'Mar – May',
    tagline: 'Rainy puddles & playful blooms!',
    badgeBg: 'rgba(235, 252, 240, 0.96)',
    badgeBorder: '#69C988',
    badgeText: '#15542F',
    accentColor: '#2E8B57',
    themeColor: '#3BA55D',
    backgroundGradient: 'linear-gradient(180deg, #ccefd8 0%, #eefbf1 48%, #fffdf5 100%)',
    particleKind: 'petals',
    mascotSrc: '/assets/seasons/spring.webp',
    faviconDir: '/favicons/spring/',
    modal: {
      backdrop: 'rgba(15, 51, 32, 0.50)',
      surfaceBg: '#F4FCF6',
      borderColor: '#7FD49B',
      headerGradient: 'linear-gradient(135deg, #3DA866 0%, #247C4A 100%)',
      headerText: '#FFFFFF',
      footerBg: 'rgba(214, 238, 220, 0.55)',
      accentText: '#15542F',
      buttonPalette: 'pine',
    },
  },
  summer: {
    id: 'summer',
    label: 'Summer',
    monthRange: 'Jun – Aug',
    tagline: 'Sunny skies & goofy splashes!',
    badgeBg: 'rgba(255, 248, 220, 0.96)',
    badgeBorder: '#F7C948',
    badgeText: '#6E4505',
    accentColor: '#E5940A',
    themeColor: '#F59E0B',
    backgroundGradient: 'linear-gradient(180deg, #9fe3ff 0%, #e8f8ff 42%, #fff5cf 100%)',
    particleKind: 'sunbeams',
    mascotSrc: '/assets/seasons/summer.webp',
    faviconDir: '/favicons/summer/',
    modal: {
      backdrop: 'rgba(56, 38, 8, 0.48)',
      surfaceBg: '#FFFDF3',
      borderColor: '#F7C948',
      headerGradient: 'linear-gradient(135deg, #FFD866 0%, #F7B733 100%)',
      headerText: '#16324F',
      footerBg: 'rgba(255, 243, 199, 0.65)',
      accentText: '#6E4505',
      buttonPalette: 'gold',
    },
  },
  fall: {
    id: 'fall',
    label: 'Fall',
    monthRange: 'Sep – Nov',
    tagline: 'Crunch in the leaves & laugh together!',
    badgeBg: 'rgba(255, 241, 227, 0.96)',
    badgeBorder: '#ED9855',
    badgeText: '#6E3208',
    accentColor: '#D96B27',
    themeColor: '#D96B27',
    backgroundGradient: 'linear-gradient(180deg, #ffd8b5 0%, #ffeedd 48%, #fffaf2 100%)',
    particleKind: 'leaves',
    mascotSrc: '/assets/seasons/fall.webp',
    faviconDir: '/favicons/fall/',
    modal: {
      backdrop: 'rgba(56, 26, 8, 0.52)',
      surfaceBg: '#FFF9F3',
      borderColor: '#ED9855',
      headerGradient: 'linear-gradient(135deg, #D96B27 0%, #B34B16 100%)',
      headerText: '#FFFFFF',
      footerBg: 'rgba(255, 232, 211, 0.65)',
      accentText: '#6E3208',
      buttonPalette: 'cranberry',
    },
  },
};

/**
 * Meteorological season from local calendar month (0 = January, 11 = December):
 * - Dec, Jan, Feb -> winter
 * - Mar, Apr, May -> spring
 * - Jun, Jul, Aug -> summer
 * - Sep, Oct, Nov -> fall
 */
export function getSeasonForDate(date: Date = new Date()): SeasonId {
  const month = date.getMonth();
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  return 'fall';
}

export function isSeasonId(value: unknown): value is SeasonId {
  return typeof value === 'string' && (SEASON_IDS as readonly string[]).includes(value);
}

export function resolveActiveSeason(setting: SeasonSetting, date: Date = new Date()): SeasonId {
  return setting === 'auto' ? getSeasonForDate(date) : setting;
}

export function getSeasonTheme(season: SeasonId): SeasonTheme {
  return SEASON_THEMES[season];
}

export function formatFriendlyDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' }).format(date);
}

export function resolvePublicUrl(assetPath: string, baseUrl: string = import.meta.env.BASE_URL): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const normalizedPath = assetPath.startsWith('/') ? assetPath.slice(1) : assetPath;
  return `${normalizedBase}${normalizedPath}`;
}
