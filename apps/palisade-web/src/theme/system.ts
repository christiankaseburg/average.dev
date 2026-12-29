import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const config = defineConfig({
  globalCss: {
    'html, body': {
      bg: 'var(--palisade-bg)',
      color: 'var(--palisade-text)',
      fontFamily: 'body',
    },
    'h1, h2, h3': {
      fontFamily: 'heading',
    },
  },
  theme: {
    tokens: {
      colors: {
        stone: {
          50: { value: '#f4efe6' },
          100: { value: '#e4dac8' },
          200: { value: '#c7baa3' },
          300: { value: '#a49680' },
          600: { value: '#4e483f' },
          700: { value: '#2b2d31' },
          800: { value: '#1d1f22' },
          900: { value: '#121315' },
        },
        limestone: {
          50: { value: '#faf6ee' },
          100: { value: '#efe5d2' },
          200: { value: '#dfd0b4' },
          300: { value: '#c5b08d' },
          500: { value: '#9a8360' },
          700: { value: '#5e4f3d' },
          900: { value: '#2a2117' },
        },
        slateStone: {
          500: { value: '#445368' },
          700: { value: '#263040' },
          800: { value: '#1c232e' },
          900: { value: '#101827' },
        },
        timber: {
          500: { value: '#8d5b34' },
          600: { value: '#6e4526' },
          700: { value: '#4f301a' },
        },
        banner: {
          400: { value: '#f2be54' },
          500: { value: '#d69e2e' },
          600: { value: '#b7791f' },
        },
        meadow: {
          400: { value: '#4ba35b' },
          500: { value: '#2f855a' },
          600: { value: '#276749' },
        },
        aegean: {
          400: { value: '#4d82c4' },
          500: { value: '#2f5b99' },
          600: { value: '#224578' },
        },
      },
      fonts: {
        heading: { value: "'Cinzel', Georgia, serif" },
        body: { value: "'Inter', system-ui, -apple-system, sans-serif" },
      },
    },
    recipes: {
      button: {
        base: {
          minH: '44px',
          minW: '44px',
          borderRadius: 'lg',
          fontWeight: '600',
          transitionProperty: 'transform, background-color, border-color, box-shadow',
          transitionDuration: '0.15s',
          _active: { transform: 'translateY(1px)' },
          _focusVisible: {
            outlineColor: 'banner.400',
            outlineWidth: '2px',
            outlineOffset: '2px',
          },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
