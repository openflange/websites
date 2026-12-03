import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, htmlFiles, pageWeight, withPagefind, BUDGET } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-com-'));
const missing = path.join(tmp, 'does-not-exist.json');
const sampleIndex = JSON.parse(fs.readFileSync(path.join(site, 'fixtures/index.sample.json'), 'utf8'));
const REMOVED = 'sample-r-summary';
// A "real" index (no sample opt-in) derived from the fixture, with one pipe removed.
const reduced = path.join(tmp, 'reduced/index.json');
fs.mkdirSync(path.dirname(reduced));
const reducedIndex = { ...sampleIndex, pipes: sampleIndex.pipes.filter((p) => p.name !== REMOVED) };
fs.writeFileSync(reduced, JSON.stringify(reducedIndex));
fs.writeFileSync(path.join(tmp, 'reduced/index.ndjson'), reducedIndex.pipes.map((p) => JSON.stringify(p)).join('\n') + '\n');
const broken = path.join(tmp, 'broken.json');
fs.writeFileSync(broken, JSON.stringify({ spec: 'openflange.org/registry/v0.1', pipes: [{ publisher: '../evil', name: 'x', distribution: { type: 'git' }, versions: [] }] }));

let sample, less, none, bad;
before(() => {
  sample = build(site, 'sample', { REGISTRY_INDEX: missing, ALLOW_SAMPLE_INDEX: '1' });
  less = build(site, 'reduced', { REGISTRY_INDEX: reduced, ALLOW_SAMPLE_INDEX: '' });
  none = build(site, 'empty', { REGISTRY_INDEX: missing, ALLOW_SAMPLE_INDEX: '' });
  bad = build(site, 'broken', { REGISTRY_INDEX: broken, ALLOW_SAMPLE_INDEX: '' });
});

test('builds succeed (sample, reduced, empty) and an unsafe index fails the build', () => {
  for (const b of [sample, less, none]) assert.equal(b.status, 0, b.log.slice(-3000));
  assert.notEqual(bad.status, 0, 'an index with an unsafe publisher must not build');
  assert.match(bad.log, /invalid publisher/);
});

test('key pages, sitemap, robots, 404, llms.txt and a separate Pagefind index exist', () => {
  for (const b of [sample, none]) {
    for (const p of ['index.html', 'contribute/index.html', 'private-registries/index.html', '404.html', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', 'pagefind/pagefind.js', 'llms.txt', '_headers', 'favicon.svg', 'og.png'])
      assert.ok(has(b.out, p), `${p} missing in ${path.basename(b.out)}`);
  }
});

test('home page: headline, canonical, cross-site navigation, accessible search UI', () => {
  const html = read(sample.out, 'index.html');
  assert.match(html, /Discover\./);
  assert.match(html, /Compose\./);
  assert.equal(canonical(html), 'https://openflange.com/');
  assert.match(html, /href="https:\/\/openflange\.org\/"/);
  assert.match(html, /href="https:\/\/openflange\.dev\/"/);
  assert.match(html, /<form role="search"/);
  assert.match(html, /<label class="visually-hidden" for="dir-q">/);
  assert.match(html, /id="dir-status" role="status" aria-live="polite"/);
  assert.match(html, /<ul class="pipe-list" id="dir-results"/);
  for (const facet of ['language', 'runtime', 'license', 'distribution', 'mediaType']) assert.match(html, new RegExp(`data-facet="${facet}"`), facet);
  assert.match(html, /There is no search server/);
});

test('every page: one h1, canonical on openflange.com; no redirect to openflange.org', () => {
  for (const b of [sample, none]) {
    for (const rel of htmlFiles(b.out)) {
      const html = read(b.out, rel);
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${rel}: h1 count`);
      assert.doesNotMatch(html, /http-equiv="refresh"/i, `${rel}: redirect stub`);
      if (rel === '404.html') continue;
      assert.equal(canonical(html), `https://openflange.com/${rel.replace(/index\.html$/, '')}`, rel);
    }
    assert.ok(!has(b.out, '_redirects'));
  }
});

test('sample build: one SEO page per pipe with contract, versions, distribution, licence, snippet, filters', () => {
  for (const p of sampleIndex.pipes) {
    const rel = `pipes/${p.publisher}/${p.name}/index.html`;
    assert.ok(has(sample.out, rel), rel);
    const html = read(sample.out, rel);
    assert.ok(html.includes(p.title.replace(/&/g, '&amp;')), 'title');
    assert.ok(html.includes(p.license), 'licence');
    assert.ok(html.includes(`${p.publisher}/${p.name}@`), 'reference snippet');
    assert.ok(html.includes(p.versions[0].version), 'version');
    assert.match(html, /data-pagefind-filter="kind:pipe"/);
    for (const l of p.languages) assert.match(html, new RegExp(`data-pagefind-filter="language">${l}<`));
    assert.match(html, new RegExp(`data-pagefind-filter="distribution">${p.distribution.type}<`));
    assert.match(html, /data-pagefind-filter="license">/);
    assert.match(html, /data-pagefind-filter="runtime">/);
    assert.match(html, /data-pagefind-filter="mediaType">/);
    assert.match(html, /Use in DataTug/);
    assert.match(html, /name="robots" content="noindex"/, 'sample builds are noindex');
    assert.match(html, /data-sample-banner/);
  }
  const dep = read(sample.out, 'pipes/sample-publisher/sample-old-lowercase/index.html');
  assert.match(dep, /This pipe is deprecated/);
  assert.match(dep, /href="\/pipes\/sample-publisher\/sample-lowercase\/"/);
  assert.match(read(sample.out, 'pipes/sample-publisher/sample-validate-email/index.html'), /Diagram: ports/);
});

test('portable index is published byte-for-byte with CORS headers', () => {
  assert.equal(read(less.out, 'index.json'), fs.readFileSync(reduced, 'utf8'));
  assert.equal(read(less.out, 'index.ndjson'), fs.readFileSync(path.join(tmp, 'reduced/index.ndjson'), 'utf8'));
  assert.equal(read(sample.out, 'index.ndjson').trim().split('\n').length, sampleIndex.pipes.length);
  const headers = read(sample.out, '_headers');
  for (const p of ['/index.json', '/index.ndjson', '/pagefind/*']) assert.match(headers, new RegExp(`${p.replace(/[.*/]/g, '\\$&')}\\n  Access-Control-Allow-Origin: \\*`), p);
  assert.match(headers, /\/_astro\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
});

test('Pagefind finds a pipe by name and supports the directory filters', async () => {
  await withPagefind(sample.out, async (pf) => {
    const byName = await pf.search('summary', { filters: { kind: 'pipe' } });
    const urls = await Promise.all(byName.results.map(async (r) => (await r.data()).url));
    assert.ok(urls.includes(`/pipes/sample-publisher/${REMOVED}/`), urls.join(', '));
    const all = await pf.search(null, { filters: { kind: 'pipe' }, sort: { name: 'asc' } });
    assert.equal(all.results.length, sampleIndex.pipes.length, 'only pipe pages, all of them');
    const first = await all.results[0].data();
    assert.equal(first.meta.id, [...sampleIndex.pipes.map((p) => p.id)].sort()[0]);
    assert.ok(first.meta.description && first.meta.version && first.meta.title);
    const r = await pf.search(null, { filters: { kind: 'pipe', language: { any: ['r'] } } });
    assert.equal(r.results.length, sampleIndex.pipes.filter((p) => p.languages.includes('r')).length);
    const combo = await pf.search(null, { filters: { kind: 'pipe', language: { any: ['go', 'python'] }, distribution: { any: ['git'] } } });
    assert.equal(combo.results.length, sampleIndex.pipes.filter((p) => (p.languages.includes('go') || p.languages.includes('python')) && p.distribution.type === 'git').length);
    const media = await pf.search(null, { filters: { kind: 'pipe', mediaType: { any: ['application/vnd.apache.arrow.stream'] } } });
    assert.equal(media.results.length, 1);
    const lic = await pf.search(null, { filters: { kind: 'pipe', license: { any: ['MIT'] }, runtime: { any: ['node'] } } });
    assert.equal(lic.results.length, 1);
  });
});

test('rebuild without a pipe: its page and its search hit are gone; a real index is not marked as sample', async () => {
  assert.ok(!has(less.out, `pipes/sample-publisher/${REMOVED}/index.html`), 'page removed');
  assert.ok(has(less.out, 'pipes/sample-publisher/sample-lowercase/index.html'));
  assert.doesNotMatch(read(less.out, 'index.html'), new RegExp(REMOVED));
  assert.doesNotMatch(read(less.out, 'sitemap-0.xml'), new RegExp(REMOVED));
  await withPagefind(less.out, async (pf) => {
    const hits = await pf.search('summary', { filters: { kind: 'pipe' } });
    const urls = await Promise.all(hits.results.map(async (r) => (await r.data()).url));
    assert.ok(!urls.some((u) => u.includes(REMOVED)), urls.join(', '));
    const all = await pf.search(null, { filters: { kind: 'pipe' } });
    assert.equal(all.results.length, sampleIndex.pipes.length - 1);
  });
});

test('no index and no opt-in: honest empty state, no pipe pages, no published index', () => {
  const html = read(none.out, 'index.html');
  assert.match(html, /No registry data in this build/);
  assert.match(html, /data-registry-empty/);
  assert.ok(!has(none.out, 'pipes'));
  assert.ok(!has(none.out, 'index.json'));
  assert.ok(!has(none.out, 'index.ndjson'));
  assert.doesNotMatch(html, /sample-publisher/);
  assert.doesNotMatch(html, /data-sample-banner/);
  assert.match(read(none.out, 'llms.txt'), /contains no registry data/);
});

test('private registries are clearly planned; contribute explains the PR flow', () => {
  const pr = read(sample.out, 'private-registries/index.html');
  assert.match(pr, /data-status="planned"/);
  assert.match(pr, /does not offer hosted private registries/);
  assert.match(read(sample.out, 'contribute/index.html'), /pull request/i);
});

test('performance budget: JS, CSS, fonts, no third-party requests', () => {
  for (const rel of ['index.html', 'pipes/sample-publisher/sample-lowercase/index.html']) {
    const w = pageWeight(sample.out, rel);
    assert.ok(w.js <= BUDGET.jsGzip, `${rel}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${rel}: CSS ${w.css} B gzip`);
    assert.ok(w.fontsPreloaded <= BUDGET.fonts);
    assert.deepEqual(w.thirdParty, []);
    assert.doesNotMatch(read(sample.out, rel), /src="[^"]*pagefind/);
  }
});
