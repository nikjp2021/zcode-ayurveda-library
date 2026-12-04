import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://ayurvedalibrary.org',
  output: 'static',
  integrations: [
    sitemap(),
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
      // @xenova/transformers deliberately stays bundled. Its internal dynamic
      // imports of the ONNX runtime cannot survive either Rollup treatment:
      //   external  → Vite emits a bare `import("@xenova/transformers")`, which
      //               no browser can resolve without an import map
      //   bundled   → onnxruntime-web loses its `importModule` helper and the
      //               first inference call throws
      // Semantic search is therefore served from the edge (/api/semantic), and
      // the client-side MiniLM path is not used. See SearchComponent.astro.
    },
  },
});
