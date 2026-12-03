import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PORTS } from './global-setup.mjs';

const U = Object.fromEntries(Object.entries(PORTS).map(([k, p]) => [k, `http://127.0.0.1:${p}`]));
const KEY_PAGES = [
  ['org', '/'], ['org', '/specs/'], ['org', '/pipe/v0.1/'], ['org', '/package/v0.1/'], ['org', '/schemas/'], ['org', '/governance/'],
  ['dev', '/'], ['dev', '/quickstart/'], ['dev', '/cli/'], ['dev', '/examples/'], ['dev', '/examples/email-masking/'], ['dev', '/concepts/ports/'], ['dev', '/playground/'],
  ['com', '/'], ['com', '/?q=email'], ['com', '/pipes/sample-publisher/sample-lowercase/'], ['com', '/contribute/'], ['com', '/registry-data/'], ['com', '/private-registries/'],
  // Russian
  ['org', '/ru/'], ['org', '/ru/specs/'], ['org', '/ru/pipe/v0.1/'], ['org', '/ru/governance/'],
  ['dev', '/ru/'], ['dev', '/ru/quickstart/'], ['dev', '/ru/examples/email-masking/'], ['dev', '/ru/concepts/ports/'],
  ['com', '/ru/'], ['com', '/ru/?q=email'], ['com', '/ru/pipes/sample-publisher/sample-lowercase/'], ['com', '/ru/contribute/'], ['com', '/ru/registry-data/'],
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

test('theme: compact light / dark / system radiogroup; default System follows the OS live; choice persists without flash', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(U.org + '/');
  const group = page.getByRole('radiogroup');
  await expect(group).toBeVisible();
  const radio = (name) => group.getByRole('radio', { name });
  await expect(group.getByRole('radio')).toHaveCount(3);
  await expect(radio('System')).toHaveAttribute('aria-checked', 'true');
  expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await bg();
  await page.emulateMedia({ colorScheme: 'dark' }); // OS switches while the page is open
  await expect.poll(bg).not.toBe(light);
  const dark = await bg();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(bg).toBe(light);
  expect((await group.boundingBox()).height).toBeLessThanOrEqual(30);

  await radio('Dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(radio('Dark')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(bg).toBe(dark);
  // persists on the next page, applied before first paint by the inline head script
  await page.goto(U.org + '/specs/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.waitForLoadState('load');
  await expect(radio('Dark')).toHaveAttribute('aria-checked', 'true');
  // arrow keys move and select (roving tabindex)
  await radio('Dark').focus();
  await page.keyboard.press('ArrowRight');
  await expect(radio('System')).toBeFocused();
  await expect(radio('System')).toHaveAttribute('aria-checked', 'true');
  expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('of-theme'))).toBeNull();
  await page.keyboard.press('ArrowRight');
  await expect(radio('Light')).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.keyboard.press('ArrowLeft');
  await expect(radio('System')).toHaveAttribute('aria-checked', 'true');
  // Russian labels
  await page.goto(U.org + '/ru/');
  await expect(page.getByRole('radiogroup').getByRole('radio', { name: 'Тёмная' })).toBeVisible();
});

test('language switcher keeps the equivalent page; Russian search returns Russian pages; /ru/ 404 is Russian', async ({ page }) => {
  await page.goto(U.dev + '/quickstart/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('.lang-switch a[hreflang="ru"]').click();
  await expect(page).toHaveURL(U.dev + '/ru/quickstart/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('h1')).toContainText(/[А-Яа-я]/);
  await page.locator('body').press('/');
  await page.keyboard.type('пайп');
  const first = page.locator('#search-dialog-results a').first();
  await expect(first).toBeVisible();
  for (const href of await page.locator('#search-dialog-results a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) expect(href).toMatch(/^\/ru\//);
  await expect(page.locator('#search-dialog-status')).toContainText(/[А-Яа-я]/);
  await page.keyboard.press('Escape');
  await page.locator('.lang-switch a[hreflang="en"]').click();
  await expect(page).toHaveURL(U.dev + '/quickstart/');
  // English search does not return Russian pages
  await page.locator('body').press('/');
  await page.keyboard.type('quickstart');
  await expect(page.locator('#search-dialog-results a').first()).toBeVisible();
  for (const href of await page.locator('#search-dialog-results a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) expect(href).not.toMatch(/^\/ru\//);
  const r = await page.goto(U.org + '/ru/no-such-page/');
  expect(r.status()).toBe(404);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('h1')).toContainText(/[А-Яа-я]/);
});

test('copy buttons confirm; mobile menu is keyboard operable and holds the theme control', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  await page.goto(U.dev + '/quickstart/');
  const copy = page.locator('[data-copy]').first();
  await copy.click();
  await expect(copy).toContainText(/copied/i);
  const toggle = page.locator('[data-nav-toggle]');
  await expect(toggle).toBeVisible();
  await expect(page.getByRole('radiogroup')).toBeHidden(); // not crowding the header on narrow screens
  await expect(page.locator('.lang-switch a[hreflang="ru"]')).toBeVisible();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#site-nav a').first()).toBeVisible();
  await expect(page.getByRole('radiogroup')).toBeVisible();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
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
  const small = await page.evaluate(() => [...document.querySelectorAll('header.site-header button, header.site-header a')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).map((e) => `${e.className || e.textContent.trim()} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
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
