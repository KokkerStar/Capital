import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const LAYER_BOUNDARY_DOC = 'Zobacz AGENTS.md#architektura-i-granice-warstw.';

export default defineConfig([
  globalIgnores(['dist', 'coverage']),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: [
      'vite.config.ts',
      'pwa.config.ts',
      'pwa-assets.config.ts',
      'eslint.config.js',
      'tests/**/*.{ts,tsx}',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react/**',
                'react-dom',
                'react-dom/**',
                'idb',
                'idb/**',
                '**/storage',
                '**/storage/**',
                '**/app',
                '**/app/**',
                '**/ui',
                '**/ui/**',
              ],
              message: `Warstwa domain/ musi być czystym TypeScriptem bez Reacta, idb, storage/, app/ i ui/. ${LAYER_BOUNDARY_DOC}`,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/storage/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react/**',
                'react-dom',
                'react-dom/**',
                '**/app',
                '**/app/**',
                '**/ui',
                '**/ui/**',
              ],
              message: `Warstwa storage/ może zależeć wyłącznie od domain/ i idb. ${LAYER_BOUNDARY_DOC}`,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/ui', '**/ui/**'],
              message: `Warstwa app/ nie może importować z ui/. ${LAYER_BOUNDARY_DOC}`,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['idb', 'idb/**', '**/storage', '**/storage/**'],
              message: `Warstwa ui/ nie może importować storage/ ani idb (użyj app/). ${LAYER_BOUNDARY_DOC}`,
            },
          ],
        },
      ],
    },
  },
  prettier,
]);
