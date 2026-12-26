import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const config = defineConfig({
  globalCss: {
    'html, body': {
      bg: '#121315',
      color: '#f4efe6',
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
        timber: {
          500: { value: '#8d5b34' },
          600: { value: '#6e4526' },
          700: { value: '#4f301a' },
        },
        banner: {
          400: { value: '#eab308' },
          500: { value: '#d69e2e' },
          600: { value: '#b7791f' },
        },
        meadow: {
          400: { value: '#48bb78' },
          500: { value: '#2f855a' },
          600: { value: '#276749' },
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
