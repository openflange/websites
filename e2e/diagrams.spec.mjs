import { test, expect } from '@playwright/test';
import { PORTS } from './global-setup.mjs';

// Every diagram is rendered twice (horizontal + top-to-bottom) and switched in CSS by a container query on
// its own wrapper (.dg-switch). On phones the vertical variant must be the visible one, fit its container,
// and keep its text readable; on a desktop viewport the horizontal one stays.
const U = Object.fromEntries(Object.entries(PORTS).map(([k, p]) => [k, `http://127.0.0.1:${p}`]));
// [site, path, number of diagrams on the page]
const DIAGRAM_PAGES = [
  ['org', '/', 4], // hero, email linear, email branching, architecture
  ['dev', '/', 2], // email linear, DataTug canvas sketch
  ['dev', '/quickstart/', 2], // email linear (bare, in prose), canvas
  ['dev', '/sdk/go/', 1], // architecture
  ['dev', '/examples/email-masking/', 1], // email linear
  ['dev', '/examples/email-branching/', 1], // email branching
  ['dev', '/examples/http-session/', 1], // HTTP session sequence
  ['com', '/', 1], // registry flow
  ['com', '/contribute/', 1], // registry flow
  ['com', '/pipes/sample-publisher/sample-validate-email/', 1], // ports
];
const MIN_TEXT_PX = 14;

// Runs in the page: one record per diagram.
function measure() {
  const vw = document.documentElement.clientWidth;
  const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
  const diagrams = [...document.querySelectorAll('.dg-switch')].map((box) => {
    const h = box.querySelector('.dg-variant--h');
    const v = box.querySelector('.dg-variant--v');
    const active = shown(v) ? v : h;
    const svg = active.querySelector('svg');
    const r = svg.getBoundingClientRect();
    const cs = getComputedStyle(box);
    const b = box.getBoundingClientRect();
    const inner = { left: b.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), right: b.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) };
    const scale = r.width / svg.viewBox.baseVal.width;
    const texts = [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim());
    const smallest = texts.reduce((m, t) => Math.min(m, parseFloat(getComputedStyle(t).fontSize) * scale), Infinity);
    // every label must lie inside the drawing (nothing clipped at the edges of the SVG)
    const clipped = texts.filter((t) => { const q = t.getBoundingClientRect(); return q.left < r.left - 0.5 || q.right > r.right + 0.5 || q.top < r.top - 0.5 || q.bottom > r.bottom + 0.5; }).map((t) => t.textContent.trim());
    const title = document.getElementById(svg.getAttribute('aria-labelledby'));
    return {
      id: svg.querySelector('title')?.id,
      vertical: shown(v), horizontal: shown(h),
      width: r.width, ratioOk: Math.abs(r.width / r.height - svg.viewBox.baseVal.width / svg.viewBox.baseVal.height) < 0.02,
      overflowLeft: inner.left - r.left, overflowRight: r.right - inner.right,
      scrolls: active.scrollWidth - active.clientWidth,
      smallest: Math.round(smallest * 100) / 100, clipped,
      named: !!title && svg.contains(title) && title.textContent.trim().length > 20,
    };
  });
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  return { vw, diagrams, pageOverflow: document.documentElement.scrollWidth - vw, duplicateIds: [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))] };
}

for (const locale of ['en', 'ru']) {
  test.describe(`diagrams (${locale})`, () => {
    for (const [site, path, count] of DIAGRAM_PAGES) {
      const url = (locale === 'ru' ? '/ru' : '') + path;
      test(`${site}${url}: top-to-bottom on phones, horizontal on desktop`, async ({ page }) => {
        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(U[site] + url);
          await page.evaluate(() => document.fonts.ready);
          const m = await page.evaluate(measure);
          const at = `${site}${url} @${width}px`;
          expect(m.diagrams.length, `${at}: number of diagrams`).toBe(count);
          expect(m.duplicateIds, `${at}: duplicate ids`).toEqual([]);
          expect(m.pageOverflow, `${at}: page overflows horizontally`).toBeLessThanOrEqual(0);
          for (const d of m.diagrams) {
            const where = `${at} ${d.id}`;
            expect(d.vertical, `${where}: vertical variant is visible`).toBe(true);
            expect(d.horizontal, `${where}: horizontal variant is hidden`).toBe(false);
            expect(d.id, `${where}: the visible SVG is the vertical one`).toMatch(/-v-t$/);
            expect(d.named, `${where}: accessible name`).toBe(true);
            expect(d.width, `${where}: width`).toBeLessThanOrEqual(width);
            expect(d.overflowLeft, `${where}: overflows its container (left)`).toBeLessThanOrEqual(0.5);
            expect(d.overflowRight, `${where}: overflows its container (right)`).toBeLessThanOrEqual(0.5);
            expect(d.scrolls, `${where}: scrolls horizontally`).toBeLessThanOrEqual(0);
            expect(d.ratioOk, `${where}: aspect ratio reserved`).toBe(true);
            expect(d.smallest, `${where}: smallest text (px on screen)`).toBeGreaterThanOrEqual(MIN_TEXT_PX);
            expect(d.clipped, `${where}: labels outside the drawing`).toEqual([]);
          }
        }
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(U[site] + url);
        const m = await page.evaluate(measure);
        expect(m.diagrams.length).toBe(count);
        expect(m.duplicateIds, `${site}${url} @1280px: duplicate ids`).toEqual([]);
        for (const d of m.diagrams) {
          expect(d.horizontal, `${site}${url} @1280px ${d.id}: horizontal variant is visible`).toBe(true);
          expect(d.vertical, `${site}${url} @1280px ${d.id}: vertical variant is hidden`).toBe(false);
          expect(d.named, `${site}${url} @1280px ${d.id}: accessible name`).toBe(true);
        }
      });
    }
  });
}

test('diagrams follow their container, not only the viewport; flow animation respects reduced motion', async ({ page }) => {
  // 900px viewport: the container (about 800px) is wider than the 720px breakpoint -> horizontal
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto(U.org + '/');
  const state = () => page.evaluate(() => {
    const box = document.querySelector('figure.dg-switch');
    return { h: getComputedStyle(box.querySelector('.dg-variant--h')).display, v: getComputedStyle(box.querySelector('.dg-variant--v')).display };
  });
  expect(await state()).toEqual({ h: 'block', v: 'none' });
  // same viewport, narrower column -> vertical
  await page.evaluate(() => { document.querySelector('figure.dg-switch').parentElement.style.maxWidth = '500px'; });
  expect(await state()).toEqual({ h: 'none', v: 'block' });
  const anim = () => page.evaluate(() => getComputedStyle(document.querySelector('figure.dg-switch .dg-variant--v .flow-anim')).animationName);
  expect(await anim()).toBe('of-flow');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('figure.dg-switch .dg-variant--v .flow-anim')); return { name: s.animationName, duration: parseFloat(s.animationDuration), iterations: s.animationIterationCount }; });
  expect(reduced.name === 'none' || reduced.duration < 0.01 || reduced.iterations === '1', JSON.stringify(reduced)).toBe(true);
});
