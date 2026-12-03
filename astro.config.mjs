import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

export default defineConfig({
  site: 'https://your-domain.pages.dev',
  output: 'static',
  integrations: [
    tailwind({
      config: {
        path: './tailwind.config.mjs'
      }
    }),
  ],
  build: {
    format: 'directory',
    assets: '_assets',
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
  },
});
