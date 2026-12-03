// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { publishIndex } from './src/lib/integrations.mjs';

// https://openflange.com — the public directory. Static output for Cloudflare Pages.
export default defineConfig({
  site: 'https://openflange.com',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  integrations: [sitemap({ filter: (page) => !page.includes('/404') }), publishIndex()],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
