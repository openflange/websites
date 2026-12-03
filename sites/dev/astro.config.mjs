// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { i18nConfig, sitemapI18n, i18nBuildFixes } from '@openflange/ui/lib/integration.mjs';

// https://openflange.dev — the developer hub. Static output for Cloudflare Pages.
export default defineConfig({
  site: 'https://openflange.dev',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  i18n: i18nConfig,
  integrations: [sitemap({ i18n: sitemapI18n, filter: (page) => !page.includes('/404') }), i18nBuildFixes()],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
