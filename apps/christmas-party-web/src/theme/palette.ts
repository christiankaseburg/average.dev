export type PaletteName = 'cranberry' | 'pine' | 'gold' | 'ice';

interface ColorScale {
  [step: string]: { value: string };
}

function scale(steps: Record<number, string>): ColorScale {
  return Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, { value: v }]));
}

/** Christmas palette: cranberry red, pine green, snow white, gold, ice blue. */
export const christmasColors: Record<string, ColorScale> = {
  cranberry: scale({
    50: '#FFF1F3',
    100: '#FFDDE2',
    200: '#FFB9C3',
    300: '#FF8B9C',
    400: '#F2556D',
    500: '#D7263D',
    600: '#B81B31',
    700: '#931427',
    800: '#6D0F1D',
    900: '#470A13',
  }),
  pine: scale({
    50: '#EFF8F1',
    100: '#D6EEDC',
    200: '#AEDCBA',
    300: '#7FC495',
    400: '#4FA66C',
    500: '#2E8B57',
    600: '#1F6F43',
    700: '#195A38',
    800: '#154A2F',
    900: '#0F3320',
  }),
  gold: scale({
    50: '#FFFBEB',
    100: '#FFF3C7',
    200: '#FFE58F',
    300: '#FFD458',
    400: '#F9C23C',
    500: '#F5B731',
    600: '#D99A12',
    700: '#B07A0C',
    800: '#855D0B',
    900: '#5C400A',
  }),
  ice: scale({
    50: '#F0F9FF',
    100: '#DDF1FD',
    200: '#B9E3FA',
    300: '#8CD0F4',
    400: '#5FBBEC',
    500: '#3BA5DE',
    600: '#2587BF',
    700: '#1D6B9A',
    800: '#1B5578',
    900: '#18435E',
  }),
  snow: scale({
    50: '#FFFFFF',
    100: '#F7FBFF',
    200: '#EAF3FA',
    300: '#DCE8F2',
    400: '#C6D6E4',
    500: '#A9BDCF',
    600: '#8197AB',
    700: '#5E7488',
    800: '#41566A',
    900: '#2A3B4B',
  }),
};

/** Semantic tokens that make `colorPalette="<name>"` work for Chakra recipes. */
export function paletteSemanticTokens(name: PaletteName): Record<string, { value: string }> {
  const contrast = name === 'gold' ? '{colors.pine.900}' : 'white';
  return {
    contrast: { value: contrast },
    fg: { value: `{colors.${name}.700}` },
    subtle: { value: `{colors.${name}.100}` },
    muted: { value: `{colors.${name}.200}` },
    emphasized: { value: `{colors.${name}.300}` },
    solid: { value: `{colors.${name}.500}` },
    focusRing: { value: `{colors.${name}.400}` },
    border: { value: `{colors.${name}.400}` },
  };
}
