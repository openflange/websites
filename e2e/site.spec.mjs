import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PORTS } from './global-setup.mjs';

const U = Object.fromEntries(Object.entries(PORTS).map(([k, p]) => [k, `http://127.0.0.1:${p}`]));
const KEY_PAGES = [
  ['org', '/'], ['org', '/specs/'], ['org', '/pipe/v0.1/'], ['org', '/package/v0.1/'], ['org', '/schemas/'], ['org', '/governance/'],
  ['dev', '/'], ['dev', '/quickstart/'], ['dev', '/cli/'], ['dev', '/examples/'], ['dev', '/examples/email-masking/'], ['dev', '/concepts/ports/'], ['dev', '/playground/'],
  ['com', '/'], ['com', '/?q=email'], ['com', '/pipes/sample-publisher/sample-lowercase/'], ['com', '/contribute/'], ['com', '/private-registries/'],
];

for (const scheme of ['light', 'dark']) {
  test.describe(`accessibility (axe-core, WCAG 2 A/AA, ${scheme})`, () => {
    test.use({ colorScheme: scheme });
    for (const [site, url] of KEY_PAGES) {
      test(`${site}${url}`, async ({ page }) => {
        await page.goto(U[site] + url);
        await page.waitForLoadState('networkidle');
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
      });
    }
  });
}

for (const site of ['org', 'dev']) {
  test(`${site}: search dialog opens with "/" and Ctrl+K, traps focus, finds a page, closes with Escape`, async ({ page }) => {
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(U[site] + '/');
    await page.waitForLoadState('networkidle');
    expect(requests.filter((u) => u.includes('/pagefind/')), 'Pagefind is lazy').toEqual([]);
    expect(requests.filter((u) => !u.startsWith(U[site])), 'no third-party requests').toEqual([]);
    const dialog = page.locator('#search-dialog');
    await page.locator('body').press('/');
    await expect(dialog).toBeVisible();
    await expect(page.locator('#search-dialog-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await page.keyboard.type(site === 'org' ? 'governance' : 'lockfile');
    const first = page.locator('#search-dialog-results a').first();
    await expect(first).toBeVisible();
    await expect(page.locator('#search-dialog-status')).toContainText(/\d+ result/);
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement.closest('#search-dialog'))).toBe(true); }
    await page.locator('#search-dialog-input').focus();
    await page.keyboard.press('ArrowDown');
    await expect(first).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).not.toHaveURL(U[site] + '/');
    await expect(page.locator('h1')).toBeVisible();
  });
}

test('theme toggle persists across pages without a flash attribute mismatch', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(U.org + '/');
  await page.locator('[data-theme-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto(U.org + '/specs/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('copy buttons confirm; mobile navigation is keyboard operable', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  await page.goto(U.dev + '/quickstart/');
  const copy = page.locator('[data-copy]').first();
  await copy.click();
  await expect(copy).toContainText(/copied/i);
  const toggle = page.locator('[data-nav-toggle]');
  await expect(toggle).toBeVisible();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('navigation', { name: /main|primary/i }).getByRole('link').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await ctx.close();
});

test('no horizontal overflow at 320px; touch targets in the header are at least 44px', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
  const page = await ctx.newPage();
  for (const [site, url] of KEY_PAGES) {
    await page.goto(U[site] + url);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `${site}${url} overflows by ${over}px`).toBeLessThanOrEqual(0);
  }
  await page.goto(U.org + '/');
  const small = await page.evaluate(() => [...document.querySelectorAll('header button, header a')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).map((e) => `${e.className || e.textContent.trim()} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  expect(small).toEqual([]);
  await ctx.close();
});

test('spec identifier without trailing slash serves the page (no redirect loop); Markdown and schema are served with their types', async ({ request }) => {
  const a = await request.get(U.org + '/registry/v0.1', { maxRedirects: 3 });
  expect(a.status()).toBe(200);
  expect(await a.text()).toContain('rel="canonical" href="https://openflange.org/registry/v0.1/"');
  const md = await request.get(U.org + '/pipe/v0.1.md');
  expect(md.status()).toBe(200);
  expect(md.headers()['content-type']).toContain('text/markdown');
  const llms = await request.get(U.org + '/llms.txt');
  expect(llms.headers()['content-type']).toContain('text/plain');
});
