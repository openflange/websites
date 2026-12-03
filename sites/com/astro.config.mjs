// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { i18nConfig, sitemapI18n, i18nBuildFixes } from '@openflange/ui/lib/integration.mjs';
import { publishIndex, publishOvdbDiscovery } from './src/lib/integrations.mjs';

// https://openflange.com — the public directory. Static output, served as Cloudflare Workers static assets.
export default defineConfig({
  site: 'https://openflange.com',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  i18n: i18nConfig,
  integrations: [sitemap({ i18n: sitemapI18n, filter: (page) => !page.includes('/404') }), publishIndex(), publishOvdbDiscovery(), i18nBuildFixes()],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
