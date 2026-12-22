import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';
import { christmasColors, paletteSemanticTokens, type PaletteName } from './palette';

const PALETTES: readonly PaletteName[] = ['cranberry', 'pine', 'gold', 'ice'];

const paletteTokens = Object.fromEntries(
  PALETTES.map((name) => [name, paletteSemanticTokens(name)]),
);

const config = defineConfig({
  globalCss: {
    'html, body': {
      fontFamily: 'body',
      color: 'pine.900',
    },
    'h1, h2, h3, h4': {
      fontFamily: 'heading',
    },
  },
  theme: {
    tokens: {
      colors: christmasColors,
      fonts: {
        heading: { value: "'Fredoka', 'Nunito', 'Segoe UI', system-ui, sans-serif" },
        body: { value: "'Fredoka', 'Nunito', 'Segoe UI', system-ui, sans-serif" },
      },
      radii: {
        card: { value: '28px' },
      },
      shadows: {
        card: { value: '0 12px 32px -12px rgba(26, 61, 43, 0.35), 0 2px 0 rgba(255,255,255,0.8) inset' },
        glow: { value: '0 0 0 4px rgba(245, 183, 49, 0.55), 0 12px 28px -8px rgba(245, 183, 49, 0.7)' },
      },
    },
    semanticTokens: {
      colors: {
        ...paletteTokens,
        'surface.card': { value: 'rgba(255, 255, 255, 0.92)' },
        'surface.muted': { value: '{colors.snow.100}' },
        'text.muted': { value: '{colors.pine.600}' },
      },
    },
    recipes: {
      button: {
        base: {
          borderRadius: 'full',
          fontWeight: '600',
          letterSpacing: '0.01em',
          transitionProperty: 'transform, box-shadow, background-color',
          transitionDuration: '0.15s',
          _active: { transform: 'translateY(1px) scale(0.98)' },
          _focusVisible: { outlineColor: 'gold.500', outlineWidth: '3px', outlineOffset: '2px' },
        },
        variants: {
          size: {
            sm: { minH: '44px', minW: '44px', px: '4', fontSize: 'md' },
            md: { minH: '48px', minW: '48px', px: '6', fontSize: 'lg' },
            lg: { minH: '56px', px: '8', fontSize: 'xl' },
            xl: { minH: '68px', px: '10', fontSize: '2xl' },
          },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
