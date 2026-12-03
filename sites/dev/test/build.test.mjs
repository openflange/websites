import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, htmlFiles, pageWeight, withPagefind, BUDGET } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const availability = JSON.parse(fs.readFileSync(path.join(site, 'src/data/availability.json'), 'utf8'));
let b;
before(() => { b = build(site, 'full'); });

test('build succeeds', () => assert.equal(b.status, 0, b.log.slice(-3000)));

test('key pages, sitemap, robots, 404, llms.txt and a separate Pagefind index exist', () => {
  for (const p of ['index.html', 'quickstart/index.html', 'cli/index.html', 'sdk/go/index.html', 'concepts/index.html', 'examples/index.html', 'playground/index.html', '404.html', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', 'pagefind/pagefind.js', 'llms.txt', '_headers', 'favicon.svg', 'og.png'])
    assert.ok(has(b.out, p), `${p} missing`);
  for (const c of ['manifest', 'ports', 'streams', 'pipelines', 'permissions', 'lockfiles']) assert.ok(has(b.out, `concepts/${c}/index.html`), c);
  for (const e of Object.keys(availability.examples)) assert.ok(has(b.out, `examples/${e}/index.html`), `example ${e}`);
  assert.match(read(b.out, 'robots.txt'), /Sitemap: https:\/\/openflange\.dev\/sitemap-index\.xml/);
});

test('home page: headline, canonical, cross-site navigation, running example', () => {
  const html = read(b.out, 'index.html');
  assert.match(html, /Build a pipe\./);
  assert.match(html, /Connect to anything\./);
  assert.equal(canonical(html), 'https://openflange.dev/');
  assert.match(html, /href="https:\/\/openflange\.org\/"/);
  assert.match(html, /href="https:\/\/openflange\.com\/"/);
  assert.match(html, /Alice@Example\.COM/);
  assert.match(html, /a\*\*\*e@example\.com/);
});

test('every page: one h1, canonical on openflange.dev matching its path; no redirect to openflange.org', () => {
  for (const rel of htmlFiles(b.out)) {
    const html = read(b.out, rel);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${rel}: h1 count`);
    assert.doesNotMatch(html, /http-equiv="refresh"/i, `${rel}: redirect stub`);
    if (rel === '404.html') continue;
    assert.equal(canonical(html), `https://openflange.dev/${rel.replace(/index\.html$/, '')}`, rel);
  }
  assert.ok(!has(b.out, '_redirects'), 'no _redirects file');
});

test('CLI reference lists the baseline commands exactly', () => {
  const html = read(b.out, 'cli/index.html').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
  for (const c of ['openflange search <query>', 'openflange inspect <pipe>', 'openflange validate <pipe|pipeline> [--plan] [--json]', 'openflange resolve', 'openflange update [ref]',
    'openflange run <pipe|pipeline> [--locked] [--input name=path|-] [--output name=path|-] [--param k=v] [--grant ...] [--trusted] [--report path|-]',
    'openflange serve <pipe|pipeline|dir> [--addr 127.0.0.1:8080] [--token ...]', 'openflange test <pipe|dir>', 'openflange version'])
    assert.ok(html.includes(c), `missing command: ${c}`);
});

test('availability labels come from data/availability.json', () => {
  const label = { available: 'Available', 'in-development': 'In development', planned: 'Planned' };
  const gallery = read(b.out, 'examples/index.html');
  for (const [slug, e] of Object.entries(availability.examples)) {
    const page = read(b.out, `examples/${slug}/index.html`);
    assert.match(page, new RegExp(`data-status="${e.status}"`), `${slug} status pill`);
    assert.ok(page.includes(e.label ?? label[e.status]), `${slug} label`);
    if (e.status !== 'available') assert.match(page, /not runnable yet|not released yet/i, `${slug} must not be presented as runnable`);
    assert.ok(gallery.includes(`/examples/${slug}/`));
  }
  assert.match(read(b.out, 'playground/index.html'), new RegExp(`data-status="${availability.tools.playground.status}"`));
  if (availability.tools.playground.status === 'planned') assert.match(read(b.out, 'playground/index.html'), /This does not exist yet/);
  if (availability.tools.cli.status !== 'available') {
    assert.match(read(b.out, 'cli/index.html'), /not yet released/i);
    assert.match(read(b.out, 'quickstart/index.html'), /not released yet/i);
    assert.match(read(b.out, 'sdk/go/index.html'), /not yet released/i);
  }
  assert.match(read(b.out, 'index.html'), new RegExp(`data-status="${availability.tools['datatug-designer'].status}"`));
});

test('llms.txt links to this site resolve', () => {
  const links = [...read(b.out, 'llms.txt').matchAll(/\]\((https:\/\/openflange\.dev\/[^)]*)\)/g)].map((m) => new URL(m[1]).pathname);
  assert.ok(links.length > 10);
  for (const l of links) assert.ok(has(b.out, `${l}index.html`), l);
});

test('Pagefind index answers a query', async () => {
  const urls = await withPagefind(b.out, async (pf) => Promise.all((await pf.search('lockfile')).results.slice(0, 5).map(async (r) => (await r.data()).url)));
  assert.ok(urls.some((u) => u.includes('/concepts/lockfiles/')), urls.join(', '));
});

test('performance budget: JS, CSS, fonts, no third-party requests', () => {
  for (const rel of ['index.html', 'quickstart/index.html', 'examples/email-masking/index.html']) {
    const w = pageWeight(b.out, rel);
    assert.ok(w.js <= BUDGET.jsGzip, `${rel}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${rel}: CSS ${w.css} B gzip`);
    assert.ok(w.fontsPreloaded <= BUDGET.fonts);
    assert.deepEqual(w.thirdParty, []);
  }
});
