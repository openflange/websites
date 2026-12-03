// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { i18nConfig, sitemapI18n, i18nBuildFixes } from '@openflange/ui/lib/integration.mjs';
import { specSiteFiles } from './src/lib/integrations.mjs';

// https://openflange.org — the standard. Static output, served as Cloudflare Workers static assets.
export default defineConfig({
  site: 'https://openflange.org',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  i18n: i18nConfig,
  integrations: [sitemap({ i18n: sitemapI18n, filter: (page) => !page.includes('/404') && !page.endsWith('/latest/') }), specSiteFiles(), i18nBuildFixes()],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
