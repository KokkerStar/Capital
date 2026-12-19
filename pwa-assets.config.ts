import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Ikona: biały bank na czarnym tle. Maskable i Apple dostają czarny margines zamiast domyślnego białego.
const BLACK = '#000000';

export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: BLACK } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: BLACK } },
  },
  images: ['public/logo.svg'],
});
