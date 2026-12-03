// No horizontal scrolling on phones. For EVERY page in each site's sitemap (both languages), at 320, 360, 390 and
// 430 px in a mobile context:
//   - the page does not scroll sideways (scrollWidth <= clientWidth, and scrollTo(x) leaves scrollX at 0);
//   - nothing sticks out past the right edge unless it is inside a box that scrolls on its own (code, tables);
//   - diagrams never need that escape hatch: every visible diagram SVG fits the viewport, its wrapper does not
//     scroll sideways, and below the breakpoint the vertical (top-to-bottom) variant is the one displayed.
// Set E2E_LIVE=1 to run the same checks against the production sites instead of the local build.
import { test, expect } from '@playwright/test';
import { PORTS } from './global-setup.mjs';

const LIVE = process.env.E2E_LIVE === '1';
const PROD = { org: 'https://openflange.org', dev: 'https://openflange.dev', com: 'https://openflange.com' };
const BASE = LIVE ? PROD : Object.fromEntries(Object.entries(PORTS).map(([k, p]) => [k, `http://localhost:${p}`]));
const WIDTHS = [320, 360, 390, 430];

async function sitemapPaths(request, site) {
  const res = await request.get(`${BASE[site]}/sitemap-0.xml`);
  expect(res.ok(), `${site} sitemap-0.xml`).toBeTruthy();
  const xml = await res.text();
  return [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname))].sort();
}

/* Runs in the page. Returns a list of human-readable problems (empty = fine). */
function measure() {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const problems = [];
  if (de.scrollWidth > vw) problems.push(`page scrollWidth ${de.scrollWidth} > ${vw}`);
  window.scrollTo(9999, 0);
  if (window.scrollX !== 0) problems.push(`page scrolls sideways to x=${window.scrollX}`);
  window.scrollTo(0, 0);
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  const scrollerOf = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return p;
    }
    return null;
  };
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.height === 0) continue;
    if (b.right > vw + 1 && !scrollerOf(el)) {
      const k = name(el);
      if (!seen.has(k)) { seen.add(k); problems.push(`${k} extends to x=${Math.round(b.right)} outside any scrolling box`); }
    }
  }
  // Diagrams: must fit, must not rely on sideways scrolling, and must be the vertical variant on a phone.
  const DIAGRAM = '.dg-switch, .diagram, .flange-hero, .std-illustration, [data-diagram]';
  for (const wrap of document.querySelectorAll(DIAGRAM)) {
    if (wrap.getBoundingClientRect().width === 0) continue;
    for (const svg of wrap.querySelectorAll('svg')) {
      const b = svg.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (b.width > vw + 1 || b.right > vw + 1 || b.left < -1) problems.push(`diagram ${name(wrap)} svg is ${Math.round(b.width)}px wide (x ${Math.round(b.left)}..${Math.round(b.right)}) in a ${vw}px viewport`);
    }
    for (const box of [wrap, ...wrap.querySelectorAll('.diagram-scroll')]) {
      if (box.scrollWidth > box.clientWidth + 1 && getComputedStyle(box).overflowX !== 'visible') problems.push(`diagram ${name(box)} scrolls sideways (${box.scrollWidth} > ${box.clientWidth})`);
    }
  }
  for (const sw of document.querySelectorAll('.dg-switch')) {
    if (sw.getBoundingClientRect().width === 0) continue;
    const shown = (sel) => [...sw.querySelectorAll(sel)].some((v) => getComputedStyle(v).display !== 'none' && v.getBoundingClientRect().width > 0);
    if (!shown('.dg-variant--v')) problems.push(`diagram ${name(sw)}: the vertical variant is not displayed`);
    if (shown('.dg-variant--h')) problems.push(`diagram ${name(sw)}: the horizontal variant is displayed`);
  }
  return [...new Set(problems)];
}

for (const site of ['org', 'dev', 'com']) {
  for (const lang of ['en', 'ru']) {
    test(`${site} (${lang}): no page in the sitemap scrolls sideways at ${WIDTHS.join('/')} px; diagrams fit and run top to bottom`, async ({ browser, request }) => {
      test.setTimeout(15 * 60 * 1000);
      const paths = (await sitemapPaths(request, site)).filter((p) => (lang === 'ru') === p.startsWith('/ru/'));
      expect(paths.length, `${site} ${lang} pages in the sitemap`).toBeGreaterThan(2);
      const ctx = await browser.newContext({ viewport: { width: WIDTHS[0], height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const failures = [];
      let diagrams = 0;
      for (const p of paths) {
        await page.setViewportSize({ width: WIDTHS[0], height: 800 });
        await page.goto(BASE[site] + p, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const problems = await page.evaluate(measure);
          for (const problem of problems) failures.push(`${p} @${width}: ${problem}`);
        }
        diagrams += await page.locator('.dg-switch').count();
      }
      await ctx.close();
      test.info().annotations.push({ type: 'coverage', description: `${paths.length} pages, ${diagrams} diagrams` });
      console.log(`[overflow] ${site} ${lang}: ${paths.length} pages x ${WIDTHS.length} widths, ${diagrams} diagrams, ${failures.length} problems`);
      expect(failures).toEqual([]);
    });
  }
}
