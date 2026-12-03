// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://openflange.dev — the developer hub. Static output for Cloudflare Pages.
export default defineConfig({
  site: 'https://openflange.dev',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  integrations: [sitemap({ filter: (page) => !page.includes('/404') })],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
