// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { copySchemas } from './src/lib/integrations.mjs';

// https://openflange.org — the standard. Static output for Cloudflare Pages.
export default defineConfig({
  site: 'https://openflange.org',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  integrations: [sitemap({ filter: (page) => !page.includes('/404') }), copySchemas()],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
