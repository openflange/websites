import { test, expect } from '@playwright/test';
import { PORTS } from './global-setup.mjs';

const COM = `http://127.0.0.1:${PORTS.com}`;
const results = (page) => page.locator('#dir-results > li');
const status = (page) => page.locator('#dir-status');

test.describe('openflange.com directory search', () => {
  test('lists every pipe without a query and does not load Pagefind before interaction on other pages', async ({ page }) => {
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(`${COM}/contribute/`);
    await page.waitForLoadState('networkidle');
    expect(requests.filter((u) => u.includes('/pagefind/'))).toEqual([]);
    expect(requests.filter((u) => !u.startsWith(COM))).toEqual([]);
    await page.goto(`${COM}/`);
    await expect(results(page)).toHaveCount(8);
    await expect(status(page)).toContainText('8');
  });

  test('typing searches after a short debounce, updates the live region and the URL', async ({ page }) => {
    await page.goto(`${COM}/`);
    const input = page.getByRole('searchbox', { name: /search/i });
    await input.click();
    await input.pressSequentially('lowercase', { delay: 15 });
    // nothing is committed synchronously on the last keystroke: the debounce (<= 150 ms) has to elapse first
    await expect(page).toHaveURL(/[?&]q=lowercase/, { timeout: 2000 });
    await expect(results(page).first()).toContainText(/lowercase/i);
    await expect(status(page)).toContainText(/\d+ pipes? /);
    const n = await results(page).count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(8);
    await expect(results(page).first().getByRole('link').first()).toHaveAttribute('href', /^\/pipes\/sample-publisher\//);
  });

  test('filters combine with the query, never lose it, and are reflected in the URL', async ({ page }) => {
    await page.goto(`${COM}/?q=email`);
    await expect(page.locator('#dir-q')).toHaveValue('email');
    await expect.poll(() => results(page).count()).toBeGreaterThan(1);
    await expect(status(page)).toContainText(/\d/);
    const before = await results(page).count();
    await page.locator('#dir-filters input[name="language"][value="go"]').check();
    await expect(page).toHaveURL(/q=email/);
    await expect(page).toHaveURL(/language=go/);
    await expect(page.locator('#dir-q')).toHaveValue('email');
    await expect.poll(() => results(page).count()).toBeLessThan(before);
    await expect.poll(() => results(page).count()).toBeGreaterThan(0);
    // clear-all keeps the query
    await page.locator('[data-clear]').first().click();
    await expect(page).not.toHaveURL(/language=/);
    await expect(page).toHaveURL(/q=email/);
    await expect(results(page)).toHaveCount(before);
  });

  test('state is restored from a shared URL and by back/forward', async ({ page }) => {
    await page.goto(`${COM}/?q=summary&language=r`);
    await expect(page.locator('#dir-q')).toHaveValue('summary');
    await expect(page.locator('#dir-filters input[name="language"][value="r"]')).toBeChecked();
    await expect(results(page)).toHaveCount(1);
    await expect(results(page).first()).toContainText(/summary/i);

    await page.goto(`${COM}/`);
    await expect(results(page)).toHaveCount(8);
    await page.locator('#dir-filters input[name="distribution"][value="npm"]').check();
    await expect(page).toHaveURL(/distribution=npm/);
    await expect.poll(() => results(page).count()).toBeLessThan(8);
    const filtered = await results(page).count();
    await page.goBack();
    await expect(page).not.toHaveURL(/distribution=/);
    await expect(page.locator('#dir-filters input[name="distribution"][value="npm"]')).not.toBeChecked();
    await expect(results(page)).toHaveCount(8);
    await page.goForward();
    await expect(page.locator('#dir-filters input[name="distribution"][value="npm"]')).toBeChecked();
    await expect(results(page)).toHaveCount(filtered);
  });

  test('keyboard: "/" focuses search, ArrowDown moves into results, Enter opens the pipe, Back restores the search', async ({ page }) => {
    await page.goto(`${COM}/`);
    await expect(results(page)).toHaveCount(8);
    await page.locator('body').press('/');
    await expect(page.locator('#dir-q')).toBeFocused();
    await page.keyboard.type('mask');
    await expect(page).toHaveURL(/q=mask/);
    await expect(results(page).first()).toContainText(/mask/i);
    await page.keyboard.press('ArrowDown');
    await expect(results(page).first().locator('a').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/pipes\/sample-publisher\/[a-z-]+\/$/);
    await expect(page.locator('h1')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/q=mask/);
    await expect(page.locator('#dir-q')).toHaveValue('mask');
    await expect(results(page).first()).toContainText(/mask/i);
  });

  test('a query with no matches shows an empty state with a way out', async ({ page }) => {
    await page.goto(`${COM}/?q=zzzqqqxxnomatch`);
    await expect(page.locator('#dir-state')).toBeVisible();
    await expect(page.locator('#dir-state')).toContainText(/no pipes match/i);
    await expect(results(page)).toHaveCount(0);
    await page.locator('#dir-state [data-reset]').click();
    await expect(results(page)).toHaveCount(8);
    await expect(page.locator('#dir-q')).toHaveValue('');
  });

  test('a failing index shows an error state, not a blank list', async ({ page }) => {
    await page.route('**/pagefind/**', (r) => r.abort());
    await page.goto(`${COM}/?q=email`);
    await expect(page.locator('#dir-state')).toContainText(/could not be loaded/i);
  });

  test('mobile: filters live in a sheet that opens, traps focus and closes with Escape', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${COM}/?q=email`);
    const open = page.locator('[data-filters-open]');
    await expect(open).toBeVisible();
    await expect(page.locator('#dir-filters input[name="language"]').first()).not.toBeInViewport();
    await open.click();
    await expect(page.locator('#dir-filters')).toHaveAttribute('data-open', '');
    await page.locator('#dir-filters input[name="language"][value="go"]').check();
    await expect(page).toHaveURL(/language=go/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#dir-filters')).not.toHaveAttribute('data-open', '');
    await expect(open).toBeFocused();
    await expect(page.locator('#dir-q')).toHaveValue('email');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test('without JavaScript the page still lists every pipe as links', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${COM}/`);
    await expect(results(page)).toHaveCount(8);
    await expect(results(page).first().locator('a').first()).toHaveAttribute('href', /^\/pipes\//);
    await ctx.close();
  });

  test('Russian directory: Russian UI, Russian result pages, shared filter values in the URL', async ({ page }) => {
    await page.goto(`${COM}/ru/`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(results(page)).toHaveCount(8);
    await page.locator('#dir-q').fill('lowercase');
    await expect(page).toHaveURL(/\/ru\/\?q=lowercase/);
    await expect(results(page).first().locator('a').first()).toHaveAttribute('href', /^\/ru\/pipes\/sample-publisher\//);
    await expect(status(page)).toContainText(/[А-Яа-я]/);
    await page.locator('#dir-q').fill('');
    await page.locator('#dir-filters input[name="language"][value="go"]').check();
    await expect(page).toHaveURL(/language=go/);
    await expect.poll(() => results(page).count()).toBeLessThan(8);
    await expect.poll(() => results(page).count()).toBeGreaterThan(0);
    for (const href of await results(page).locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')).filter((h) => h.startsWith('/')))) expect(href).toMatch(/^\/ru\//);
    await results(page).first().locator('a').first().click();
    await expect(page).toHaveURL(/\/ru\/pipes\//);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    // the same query in English returns English pages
    await page.goto(`${COM}/?q=lowercase`);
    await expect(results(page).first().locator('a').first()).toHaveAttribute('href', /^\/pipes\/sample-publisher\//);
  });
});
