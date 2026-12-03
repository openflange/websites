#!/usr/bin/env node
// Full-page screenshots of key pages (light + dark, 1440px + 390px) into docs/screenshots-full/.
// Needs built sites (pnpm build) and Playwright Chromium. Usage: node scripts/screenshots.mjs [filter]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs/screenshots-full');
const firstPipe = (() => {
  try { const d = fs.readdirSync(path.join(root, 'sites/com/dist/pipes')); const p = d[0]; return `/pipes/${p}/${fs.readdirSync(path.join(root, 'sites/com/dist/pipes', p))[0]}/`; } catch { return null; }
})();
const BASE = {
  org: [['home', '/'], ['specs', '/specs/'], ['spec-pipe', '/pipe/v0.1/'], ['identifier-package', '/package/v0.1/'], ['schemas', '/schemas/'], ['governance', '/governance/'], ['404', '/nope/']],
  dev: [['home', '/'], ['quickstart', '/quickstart/'], ['cli', '/cli/'], ['examples', '/examples/'], ['example-email', '/examples/email-masking/'], ['concept-ports', '/concepts/ports/'], ['playground', '/playground/']],
  com: [['home', '/'], ['search', '/?q=email'], ...(firstPipe ? [['pipe', firstPipe]] : []), ['contribute', '/contribute/'], ['registry-data', '/registry-data/'], ['private-registries', '/private-registries/']],
};
// Every page in English and in Russian (/ru/…): file names get a -ru suffix.
const PAGES = Object.fromEntries(Object.entries(BASE).map(([site, pages]) => [site, [...pages, ...pages.map(([n, u]) => [`${n}-ru`, `/ru${u}`])]]));
const VIEWPORTS = [['desktop', 1440, 900], ['mobile', 390, 844]];
const filter = process.argv[2];

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [site, pages] of Object.entries(PAGES)) {
  const server = await serve(path.join(root, 'sites', site, 'dist'));
  for (const scheme of ['light', 'dark']) {
    for (const [vp, width, height] of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      for (const [name, url] of pages) {
        const file = `${site}-${name}-${vp}-${scheme}.png`;
        if (filter && !file.includes(filter)) continue;
        await page.goto(server.url + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        // Specification pages are tens of thousands of pixels tall: allow time and retry once.
        for (let attempt = 0; ; attempt++) {
          try { await page.screenshot({ path: path.join(out, file), fullPage: true, timeout: 150000, animations: 'disabled' }); break; }
          catch (e) { if (attempt) throw e; }
        }
        console.log(file);
      }
      await ctx.close();
    }
  }
  await server.close();
}
await browser.close();
