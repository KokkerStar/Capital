import type { VitePWAOptions } from 'vite-plugin-pwa';

const THEME_COLOR = '#f5f5f7';
const BASE_PATH = '/Capital/';

export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'autoUpdate',
  injectRegister: 'auto',
  pwaAssets: {
    config: true,
  },
  manifest: {
    name: 'Capital',
    short_name: 'Capital',
    description: 'Lokalna aplikacja do śledzenia alokacji kapitału i domowego budżetu.',
    lang: 'pl',
    start_url: BASE_PATH,
    scope: BASE_PATH,
    display: 'standalone',
    theme_color: THEME_COLOR,
    background_color: THEME_COLOR,
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
    globIgnores: ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', 'manifest.webmanifest'],
    navigateFallback: `${BASE_PATH}index.html`,
  },
};
