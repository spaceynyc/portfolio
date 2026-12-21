import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://spaceynyc.dev',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap()],
  server: { host: '127.0.0.1' },
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
