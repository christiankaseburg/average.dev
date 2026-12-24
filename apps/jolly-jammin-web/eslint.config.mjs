import nx from '@nx/eslint-plugin';
import baseConfig from '../../eslint.config.mjs';

export default [
  ...nx.configs['flat/react'],
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    // Override or add rules here
    rules: {
      // Deprecated rule; emoji in labels are fine for modern screen readers.
      'jsx-a11y/accessible-emoji': 'off',
    },
  },
];
