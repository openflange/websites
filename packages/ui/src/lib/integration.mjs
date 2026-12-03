// Shared Astro pieces for the three sites: i18n config, sitemap options and post-build fixes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCALES, DEFAULT_LOCALE } from './i18n.mjs';

/** Astro `i18n` option: English at the root, other locales under /<locale>/, no redirects by browser language. */
export const i18nConfig = { locales: [...LOCALES], defaultLocale: DEFAULT_LOCALE, routing: { prefixDefaultLocale: false, redirectToDefaultLocale: false } };
/** @astrojs/sitemap `i18n` option (adds xhtml:link alternates per URL). */
export const sitemapI18n = { defaultLocale: DEFAULT_LOCALE, locales: Object.fromEntries(LOCALES.map((l) => [l, l])) };

/**
 * After the build:
 *  - /<locale>/404/index.html -> /<locale>/404.html (Cloudflare static assets serve the nearest 404.html up the tree);
 *  - add hreflang="x-default" (the English URL) next to the alternates @astrojs/sitemap wrote.
 * Must be listed AFTER sitemap() in `integrations`.
 */
export function i18nBuildFixes() {
  return {
    name: 'openflange-i18n-build-fixes',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        for (const l of ['', ...LOCALES]) {
          const from = path.join(out, l, '404', 'index.html');
          if (fs.existsSync(from)) { fs.renameSync(from, path.join(out, l, '404.html')); fs.rmSync(path.join(out, l, '404'), { recursive: true }); }
        }
        let n = 0;
        for (const f of fs.readdirSync(out).filter((f) => /^sitemap-\d+\.xml$/.test(f))) {
          const p = path.join(out, f);
          const xml = fs.readFileSync(p, 'utf8').replace(new RegExp(`<xhtml:link rel="alternate" hreflang="${DEFAULT_LOCALE}" href="([^"]+)"\\s*/>`, 'g'), (m, href) => { n++; return `${m}<xhtml:link rel="alternate" hreflang="x-default" href="${href}"/>`; });
          fs.writeFileSync(p, xml);
        }
        logger.info(`sitemap: added ${n} x-default alternates`);
      },
    },
  };
}
