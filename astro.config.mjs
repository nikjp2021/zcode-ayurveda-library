import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://your-domain.pages.dev',
  output: 'static',
  integrations: [
    tailwind({
      config: {
        path: './tailwind.config.mjs'
      }
    }),
    sitemap({
      filter: (page) => !page.includes('/_'),
      changefreq: 'weekly',
      priority: 0.7,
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
