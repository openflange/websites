// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { i18nConfig, sitemapI18n, i18nBuildFixes } from '@openflange/ui/lib/integration.mjs';
import { stdAvailable } from './src/lib/std-dir.mjs';
// /std/ renders an honest noindex notice when the specification repository is not there at build time; keep it out of the sitemap then.
const noStd = !stdAvailable();
import { benchPublished, BENCH_PATH } from './src/lib/bench.mjs';

// The benchmark page is listed only when the results file exists (BENCH_RESULTS); without it the page is a noindex placeholder.
const listed = (page) => !page.includes('/404') && (benchPublished() || !page.includes(BENCH_PATH)) && !(noStd && /\/std\/$/.test(page));

// https://openflange.dev — the developer hub. Static output, served as Cloudflare Workers static assets.
export default defineConfig({
  site: 'https://openflange.dev',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  i18n: i18nConfig,
  integrations: [sitemap({ i18n: sitemapI18n, filter: listed }), i18nBuildFixes()],
  vite: { ssr: { noExternal: ['@openflange/ui'] } },
});
