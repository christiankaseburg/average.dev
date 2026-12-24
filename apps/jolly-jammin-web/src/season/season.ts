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

export interface SeasonListTheme {
  trayBg: string;
  trayBorder: string;
  headingColor: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  countBg: string;
  countBorder: string;
  countText: string;
  rowBorder: string;
  slotColors: readonly [string, string, string, string];
  emptyDotBorder: string;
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
  modal: SeasonModalTheme;
  list: SeasonListTheme;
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
    list: {
      trayBg: '#EEF7FF',
      trayBorder: '#9ED3F5',
      headingColor: '#16324F',
      pillBg: '#E3F2FD',
      pillBorder: '#A9D6F5',
      pillText: '#144B6E',
      countBg: '#E8F7EE',
      countBorder: '#7FC495',
      countText: '#15542F',
      rowBorder: '#CFE6F7',
      slotColors: ['#2E8B57', '#3BA5DE', '#F5B731', '#D7263D'],
      emptyDotBorder: '#9BBCD4',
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
    list: {
      trayBg: '#EFFAF3',
      trayBorder: '#8AD9A4',
      headingColor: '#154A2F',
      pillBg: '#E2F6E9',
      pillBorder: '#95D9AC',
      pillText: '#15542F',
      countBg: '#FFF0F6',
      countBorder: '#F59CC0',
      countText: '#8C234E',
      rowBorder: '#C7EAD3',
      slotColors: ['#3BA55D', '#F472B6', '#F5B731', '#5FBBEC'],
      emptyDotBorder: '#98C4A6',
    },
  },
  summer: {
    id: 'summer',
    label: 'Summer',
    monthRange: 'Jun – Aug',
    tagline: 'Sunny skies & jolly splashes!',
    badgeBg: 'rgba(255, 248, 220, 0.96)',
    badgeBorder: '#F7C948',
    badgeText: '#6E4505',
    accentColor: '#E5940A',
    themeColor: '#F59E0B',
    backgroundGradient: 'linear-gradient(180deg, #9fe3ff 0%, #e8f8ff 42%, #fff5cf 100%)',
    particleKind: 'sunbeams',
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
    list: {
      trayBg: '#FFF9E8',
      trayBorder: '#F6CC60',
      headingColor: '#5C3B08',
      pillBg: '#FFF1C7',
      pillBorder: '#F4C95D',
      pillText: '#6E4505',
      countBg: '#E8F7EE',
      countBorder: '#7FC495',
      countText: '#15542F',
      rowBorder: '#F2DFAB',
      slotColors: ['#2E8B57', '#F59E0B', '#3BA5DE', '#F2556D'],
      emptyDotBorder: '#CBB887',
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
    list: {
      trayBg: '#FFF4E8',
      trayBorder: '#EEAB72',
      headingColor: '#5A2A0A',
      pillBg: '#FFE8D3',
      pillBorder: '#EBB180',
      pillText: '#6E3208',
      countBg: '#EBF8F0',
      countBorder: '#7FC495',
      countText: '#15542F',
      rowBorder: '#F0D3B8',
      slotColors: ['#2E8B57', '#D96B27', '#F5B731', '#D7263D'],
      emptyDotBorder: '#C9A88C',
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
