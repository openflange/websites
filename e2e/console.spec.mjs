// Every page in each site's sitemap (both languages) loads with the production security headers (the preview server
// applies the build's _headers, Content-Security-Policy included) and:
//   - logs no console error and no CSP violation, and no request fails;
//   - prints no markup as text: an <a …>, <code>, <strong> … tag in the visible text outside code is a dictionary
//     string rendered with {…} instead of set:html (or a client script that used textContent for HTML).
// The search features that load code at run time (Pagefind's WebAssembly, the directory script) are exercised too.
import { test, expect } from '@playwright/test';
import { PORTS } from './global-setup.mjs';

const BASE = Object.fromEntries(Object.entries(PORTS).map(([k, p]) => [k, `http://localhost:${p}`]));

async function sitemapPaths(request, site) {
  const res = await request.get(`${BASE[site]}/sitemap-0.xml`);
  expect(res.ok(), `${site} sitemap-0.xml`).toBeTruthy();
  const xml = await res.text();
  return [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname))].sort();
}

/** Watch a page: console errors, CSP violations (reported by the page itself), failed and >= 400 requests. */
function watch(page) {
  const problems = [];
  // errors, and the warning Chrome logs for a header it cannot parse (e.g. an unknown Permissions-Policy feature)
  page.on('console', (m) => { if (m.type() === 'error' || /header/i.test(m.text())) problems.push(`console ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => { if (r.status() >= 400 && !r.request().isNavigationRequest()) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  return problems;
}
const listenForCsp = (page) => page.addInitScript(() => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
});

/* Runs in the page: visible text outside code that looks like markup. */
function markupAsText() {
  const body = document.body.cloneNode(true);
  for (const el of body.querySelectorAll('pre, code, kbd, script, noscript, style, template, textarea, [hidden]')) el.remove();
  const text = body.innerText ?? body.textContent;
  const m = /<\/?(a|code|strong|em|br|p|ul|li|kbd|span)(\s[^>]*)?>/.exec(text);
  return m ? `…${text.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ')}…` : null;
}

for (const site of ['org', 'dev', 'com']) {
  test(`${site}: every page in the sitemap loads under the CSP with no console error, CSP violation, failed request or markup printed as text`, async ({ browser, request }) => {
    test.setTimeout(15 * 60 * 1000);
    const paths = await sitemapPaths(request, site);
    const headers = (await request.get(`${BASE[site]}/`)).headers();
    expect(headers['content-security-policy'], 'the preview applies the CSP from _headers').toMatch(/script-src 'self' 'wasm-unsafe-eval' 'sha256-/);
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await listenForCsp(page);
    const problems = watch(page);
    const failures = [];
    for (const p of paths) {
      problems.length = 0;
      await page.goto(BASE[site] + p, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      const csp = await page.evaluate(() => window.__csp);
      for (const v of csp) failures.push(`${p}: CSP ${v}`);
      for (const x of problems) failures.push(`${p}: ${x}`);
      const markup = await page.evaluate(markupAsText);
      if (markup) failures.push(`${p}: markup printed as text: ${markup}`);
    }
    await ctx.close();
    console.log(`[console] ${site}: ${paths.length} pages, ${failures.length} problems`);
    expect(failures).toEqual([]);
  });
}

for (const site of ['org', 'dev']) {
  test(`${site}: site search (Pagefind WebAssembly) runs under the CSP`, async ({ page }) => {
    await listenForCsp(page);
    const problems = watch(page);
    await page.goto(`${BASE[site]}/`);
    await page.waitForLoadState('networkidle');
    await page.locator('body').press('/');
    await page.locator('#search-dialog-input').fill(site === 'org' ? 'governance' : 'lockfile');
    await expect(page.locator('#search-dialog-results a').first()).toBeVisible({ timeout: 15000 });
    expect(await page.evaluate(() => window.__csp)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('com: directory search and filters run under the CSP', async ({ page }) => {
  await listenForCsp(page);
  const problems = watch(page);
  await page.goto(`${BASE.com}/?q=email`);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#dir-status')).not.toHaveText('');
  await page.locator('#dir-q').fill('lower');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__csp)).toEqual([]);
  expect(problems).toEqual([]);
});

test('com: the directory does not shift on load (desktop, CPU slowed 4x): the filters column is in the grid before the script runs', async ({ browser }) => {
  for (const p of ['/', '/ru/']) {
    for (let run = 0; run < 3; run++) {
      const ctx = await browser.newContext({ viewport: { width: 1350, height: 940 } });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.addInitScript(() => {
        window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      });
      await page.goto(`${BASE.com}${p}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => window.__cls), `${p} run ${run}: cumulative layout shift`).toBeLessThan(0.02);
      await ctx.close();
    }
  }
});
