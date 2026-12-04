import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, htmlFiles, pageWeight, withPagefind, withPagefindLang, checkDictionaries, BUDGET } from '../../../scripts/test-helpers.mjs';
import { SCRIPT_HASHES_PLACEHOLDER, inlineScriptHashes } from '../../../scripts/hosting.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicHeaders = () => fs.readFileSync(path.join(site, 'public/_headers'), 'utf8');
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
  sample = build(site, 'sample', { REGISTRY_INDEX: missing, ALLOW_SAMPLE_INDEX: '1', PUBLISH_OVDB_DISCOVERY: '' });
  // The reduced build also turns the OpenVaultDB discovery flag on; every other build leaves it off (the default).
  less = build(site, 'reduced', { REGISTRY_INDEX: reduced, ALLOW_SAMPLE_INDEX: '', PUBLISH_OVDB_DISCOVERY: '1' });
  none = build(site, 'empty', { REGISTRY_INDEX: missing, ALLOW_SAMPLE_INDEX: '', PUBLISH_OVDB_DISCOVERY: '' });
  bad = build(site, 'broken', { REGISTRY_INDEX: broken, ALLOW_SAMPLE_INDEX: '', PUBLISH_OVDB_DISCOVERY: '' });
});

test('builds succeed (sample, reduced, empty) and an unsafe index fails the build', () => {
  for (const b of [sample, less, none]) assert.equal(b.status, 0, b.log.slice(-3000));
  assert.notEqual(bad.status, 0, 'an index with an unsafe publisher must not build');
  assert.match(bad.log, /invalid publisher/);
});

test('key pages, sitemap, robots, 404, llms.txt and a separate Pagefind index exist', () => {
  for (const b of [sample, none]) {
    for (const p of ['index.html', 'contribute/index.html', 'private-registries/index.html', 'registry-data/index.html', '404.html', 'ru/index.html', 'ru/contribute/index.html', 'ru/private-registries/index.html', 'ru/registry-data/index.html', 'ru/404.html', 'ru/llms.txt', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', 'pagefind/pagefind.js', 'llms.txt', '_headers', 'favicon.svg', 'og.png'])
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
      if (rel.endsWith('404.html')) continue;
      assert.equal(canonical(html), `https://openflange.com/${rel.replace(/index\.html$/, '')}`, rel);
    }
    // The only redirect is the same-site /sitemap.xml -> /sitemap-index.xml.
    assert.deepEqual(read(b.out, '_redirects').trim().split('\n'), ['/sitemap.xml /sitemap-index.xml 301']);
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
    // filter values are the raw data values in both languages, so filter URLs are shareable across languages
    const ruHtml = read(sample.out, `ru/${rel}`);
    for (const h of [html, ruHtml]) {
      for (const l of p.languages) assert.match(h, new RegExp(`data-pagefind-filter="language">${l}<`));
      assert.match(h, new RegExp(`data-pagefind-filter="distribution">${p.distribution.type}<`));
      assert.ok(h.includes(`data-pagefind-filter="license">${p.license}<`), 'licence filter value');
    }
    assert.match(html, /data-pagefind-filter="runtime">/);
    assert.match(html, /data-pagefind-filter="mediaType">/);
    assert.match(html, /<h2 id="dt-h"[^>]*>In DataTug<\/h2>/);
    assert.match(html, /the DataTug CLI, since v0\.162\.0/);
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
  for (const p of ['/index.json', '/index.ndjson', '/llms.txt', '/ru/llms.txt', '/pagefind/*']) assert.match(headers, new RegExp(`${p.replace(/[.*/]/g, '\\$&')}\\n(?:  Content-Type: [^\\n]+\\n)?  Access-Control-Allow-Origin: \\*`), p);
  assert.match(headers, /\/index\.ndjson\n  Content-Type: application\/x-ndjson/);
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
  for (const pre of ['', 'ru/']) {
    assert.ok(has(sample.out, `${pre}pipes/sample-publisher/${REMOVED}/index.html`), `${pre}: page exists in the full build`);
    assert.ok(!has(less.out, `${pre}pipes/sample-publisher/${REMOVED}/index.html`), `${pre}: page removed`);
    assert.ok(has(less.out, `${pre}pipes/sample-publisher/sample-lowercase/index.html`));
    assert.doesNotMatch(read(less.out, `${pre}index.html`), new RegExp(REMOVED));
  }
  assert.doesNotMatch(read(less.out, 'llms.txt') + read(less.out, 'ru/llms.txt'), new RegExp(REMOVED));
  for (const lang of ['en', 'ru']) {
    await withPagefindLang(less.out, lang, async (pf) => {
      const hits = await pf.search('summary', { filters: { kind: 'pipe' } });
      const urls = await Promise.all(hits.results.map(async (r) => (await r.data()).url));
      assert.ok(!urls.some((u) => u.includes(REMOVED)), `${lang}: ${urls.join(', ')}`);
      const all = await pf.search(null, { filters: { kind: 'pipe' } });
      assert.equal(all.results.length, sampleIndex.pipes.length - 1, lang);
    });
  }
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
  const ru = read(none.out, 'ru/index.html');
  assert.match(ru, /В этой сборке нет данных реестра/);
  assert.match(ru, /data-registry-empty/);
  assert.match(read(none.out, 'ru/llms.txt'), /нет данных реестра/);
});

test('private registries are clearly planned; contribute explains the PR flow', () => {
  const pr = read(sample.out, 'private-registries/index.html');
  assert.match(pr, /data-status="planned"/);
  assert.match(pr, /does not offer hosted private registries/);
  const ruPr = read(sample.out, 'ru/private-registries/index.html');
  assert.match(ruPr, /data-status="planned"/);
  assert.match(ruPr, /Запланировано/);
  assert.match(ruPr, /не предлагает размещаемых приватных реестров/);
  for (const rel of ['contribute/index.html', 'ru/contribute/index.html']) {
    const c = read(sample.out, rel);
    assert.match(c, /pull request/i, rel);
    // inGitDB record paths; ~2F is explained
    assert.ok(c.includes('pipes/$records/&lt;publisher&gt;~2F&lt;name&gt;.yaml'), `${rel}: pipe record path`);
    assert.ok(c.includes('publishers/$records/&lt;publisher&gt;.yaml'), `${rel}: publisher record path`);
    assert.doesNotMatch(c, /pipes\/&lt;publisher&gt;\/&lt;name&gt;\.yaml/, `${rel}: old path`);
  }
  assert.match(read(sample.out, 'contribute/index.html'), /<code>~2F<\/code> encodes the <code>\/<\/code> between publisher and name/);
  assert.match(read(sample.out, 'ru/contribute/index.html'), /<code>~2F<\/code> кодирует символ <code>\/<\/code>/);
});

test('performance budget: JS, CSS, fonts, no third-party requests', () => {
  for (const rel of ['index.html', 'ru/index.html', 'pipes/sample-publisher/sample-lowercase/index.html', 'ru/pipes/sample-publisher/sample-lowercase/index.html', 'registry-data/index.html']) {
    const w = pageWeight(sample.out, rel);
    assert.ok(w.js <= BUDGET.jsGzip, `${rel}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${rel}: CSS ${w.css} B gzip`);
    assert.ok(w.fontsPreloaded <= BUDGET.fonts);
    assert.deepEqual(w.thirdParty, []);
    assert.doesNotMatch(read(sample.out, rel), /src="[^"]*pagefind/);
  }
});

/* ------------------------------------------------------------------ i18n */
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
const alternatesOf = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
const isRu = (rel) => rel.startsWith('ru/');
const twin = (rel) => (isRu(rel) ? rel.slice(3) : `ru/${rel}`);

test('dictionaries: en and ru have the same keys, placeholders and links; Russian is translated', () => {
  assert.deepEqual(checkDictionaries(path.join(site, 'src/i18n')), []);
});

test('every English page has a /ru/ twin; lang, canonical and reciprocal hreflang are correct', () => {
  for (const b of [sample, none]) {
    const files = htmlFiles(b.out);
    const en = files.filter((f) => !isRu(f)).sort();
    const ru = files.filter(isRu).map((f) => f.slice(3)).sort();
    assert.deepEqual(ru, en, 'same set of paths in both languages');
    assert.ok(en.length >= 5);
    for (const rel of files) {
      const html = read(b.out, rel);
      const lang = isRu(rel) ? 'ru' : 'en';
      assert.match(html, new RegExp(`<html lang="${lang}"`), `${rel}: html lang`);
      if (rel.endsWith('404.html')) { assert.deepEqual(alternatesOf(html), {}, `${rel}: no alternates`); continue; }
      const url = `https://openflange.com/${rel.replace(/index\.html$/, '')}`;
      const enUrl = `https://openflange.com/${(isRu(rel) ? rel.slice(3) : rel).replace(/index\.html$/, '')}`;
      const ruUrl = `https://openflange.com/ru/${(isRu(rel) ? rel.slice(3) : rel).replace(/index\.html$/, '')}`;
      assert.equal(canonical(html), url, `${rel}: canonical`);
      assert.deepEqual(alternatesOf(html), { en: enUrl, ru: ruUrl, 'x-default': enUrl }, `${rel}: hreflang`);
      assert.deepEqual(alternatesOf(read(b.out, twin(rel))), alternatesOf(html), `${rel}: reciprocal`);
    }
  }
});

test('sitemap lists both languages with alternates; 404 pages are not in it', () => {
  const xml = read(sample.out, 'sitemap-0.xml');
  for (const p of ['', 'contribute/', 'registry-data/', 'private-registries/', 'pipes/sample-publisher/sample-lowercase/']) {
    for (const pre of ['', 'ru/']) assert.ok(xml.includes(`<loc>https://openflange.com/${pre}${p}</loc>`), `${pre}${p} in sitemap`);
    for (const [hl, pre] of [['en', ''], ['ru', 'ru/'], ['x-default', '']]) assert.ok(xml.includes(`hreflang="${hl}" href="https://openflange.com/${pre}${p}"`), `${hl} alternate of ${p}`);
  }
  assert.doesNotMatch(xml, /404/);
});

test('Russian pages are in Russian: headings, UI, states; registry metadata stays English and is marked lang="en"', () => {
  for (const rel of htmlFiles(sample.out).filter(isRu)) {
    const html = read(sample.out, rel);
    const heads = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
    assert.ok(heads.some((h) => /[А-Яа-яЁё]/.test(h)), `${rel}: no Russian heading`);
  }
  const home = read(sample.out, 'ru/index.html');
  assert.match(home, /Найти\. <em>Соединить\.<\/em> Собрать\./);
  assert.match(home, /Поискового сервера нет/);
  for (const label of ['Язык', 'Среда выполнения', 'Лицензия', 'Способ распространения', 'Тип данных']) assert.ok(home.includes(`<legend>${label}</legend>`), label);
  assert.match(home, /id="dir-status" role="status" aria-live="polite" aria-atomic="true">8 пайпов</);
  assert.match(home, /<form role="search" class="dir-search" id="dir-form" action="\/ru\/"/);
  // every pipe is listed as a link without JavaScript, pointing at the Russian page; data as published
  for (const p of sampleIndex.pipes) {
    assert.ok(home.includes(`<a href="/ru/pipes/${p.publisher}/${p.name}/" lang="en">${p.title}</a>`), `ru card ${p.name}`);
    assert.ok(read(sample.out, 'index.html').includes(`<a href="/pipes/${p.publisher}/${p.name}/">${p.title}</a>`), `en card ${p.name}`);
    assert.ok(has(sample.out, `ru/pipes/${p.publisher}/${p.name}/index.html`), `ru page ${p.name}`);
    const page = read(sample.out, `ru/pipes/${p.publisher}/${p.name}/index.html`);
    assert.ok(page.includes(`<h1 lang="en">${p.title}</h1>`), 'title as published');
    const lead = /<p class="lead" lang="en" data-desc="([^"]*)" data-pagefind-meta="description\[data-desc\]">([\s\S]*?)<\/p>/.exec(page);
    assert.ok(lead, 'description lead');
    assert.equal(lead[1].replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'), p.description, 'Pagefind meta: the description as published (backticks kept for the client cards)');
    assert.equal(lead[2].replace(/<\/?code>/g, '`').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), p.description, 'description as published, `code` spans as <code>');
    assert.match(page, /<h2 id="contract-h">Контракт<\/h2>/);
    assert.match(page, /<h2 id="dt-h"[^>]*>В DataTug<\/h2>/);
    assert.match(page, /DataTug CLI, начиная с v0\.162\.0/);
    assert.ok(page.includes('data-source-english'), 'says the registry text is English');
  }
  assert.match(read(sample.out, 'ru/pipes/sample-publisher/sample-old-lowercase/index.html'), /Этот пайп устарел[\s\S]*href="\/ru\/pipes\/sample-publisher\/sample-lowercase\/"/);
  assert.match(read(sample.out, 'ru/404.html'), /Страница не найдена/);
  assert.match(home, /Синтетические тестовые данные\./);
});

test('no /ru/ page links to an English internal page by accident', () => {
  const machine = /\.(md|json|ndjson|txt|xml|png|svg|ico|js|css|woff2)$/;
  for (const b of [sample, none]) {
    for (const rel of htmlFiles(b.out).filter(isRu)) {
      const html = read(b.out, rel);
      for (const m of html.matchAll(/<a\b[^>]*>/g)) {
        const tag = m[0];
        const href = attr(tag, 'href');
        if (!href || href.startsWith('#') || attr(tag, 'hreflang')) continue; // anchors; the language switcher
        const own = /^https:\/\/openflange\.(org|dev|com)(\/.*)?$/.exec(href);
        const p = own ? own[2] ?? '/' : href.startsWith('/') ? href : null;
        if (p === null) continue; // external
        const bare = p.replace(/[?#].*$/, '');
        if (machine.test(bare) || bare.startsWith('/_astro/') || bare.startsWith('/pagefind/')) continue;
        assert.ok(bare === '/ru' || bare.startsWith('/ru/'), `${rel}: ${tag}`);
      }
    }
  }
});

test('per-language search: the Russian index returns /ru/pipes/…, the English index /pipes/…', async () => {
  for (const [lang, pre] of [['en', ''], ['ru', '/ru']]) {
    await withPagefindLang(sample.out, lang, async (pf) => {
      const byName = await pf.search('summary', { filters: { kind: 'pipe' } });
      const urls = await Promise.all(byName.results.map(async (r) => (await r.data()).url));
      assert.ok(urls.includes(`${pre}/pipes/sample-publisher/${REMOVED}/`), `${lang}: ${urls.join(', ')}`);
      const all = await pf.search(null, { filters: { kind: 'pipe' }, sort: { name: 'asc' } });
      assert.equal(all.results.length, sampleIndex.pipes.length, `${lang}: every pipe once`);
      const data = await Promise.all(all.results.map((r) => r.data()));
      for (const d of data) assert.ok(d.url.startsWith(`${pre}/pipes/`), `${lang}: ${d.url}`);
      assert.equal(data[0].meta.id, [...sampleIndex.pipes.map((p) => p.id)].sort()[0]);
      assert.ok(data[0].meta.description && data[0].meta.version && data[0].meta.title);
      // raw filter values work in both languages
      const r = await pf.search(null, { filters: { kind: 'pipe', language: { any: ['r'] } } });
      assert.equal(r.results.length, sampleIndex.pipes.filter((p) => p.languages.includes('r')).length, lang);
      const lic = await pf.search(null, { filters: { kind: 'pipe', license: { any: ['MIT'] }, runtime: { any: ['node'] } } });
      assert.equal(lic.results.length, 1, lang);
      // site pages of this language only
      const pages = await pf.search('pull request');
      const pageUrls = await Promise.all(pages.results.map(async (x) => (await x.data()).url));
      assert.ok(pageUrls.length > 0, `${lang}: finds site pages`);
      for (const u of pageUrls) assert.equal(u.startsWith('/ru/'), lang === 'ru', `${lang}: ${u}`);
    });
  }
});

test('directory script has no user-visible literals; its strings are on the page in both languages', () => {
  const src = fs.readFileSync(path.join(site, 'src/scripts/directory.js'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  // every string / template literal in the script: none may be prose (two words) or a capitalised word other than a key name
  const literals = [...src.matchAll(/'([^'\n]*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2]);
  const KEYS_OK = new Set(['ArrowDown', 'ArrowUp', 'Escape', 'Tab']);
  const prose = literals.filter((l) => !KEYS_OK.has(l) && !/^(pill|button|chip|pipe-card|dir-state)\b/.test(l) && !l.includes('STR') && (/[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l) || /^[A-Z][a-z]+/.test(l)));
  assert.deepEqual(prose, [], 'user-visible literals left in directory.js');
  assert.ok(literals.length > 50);
  assert.match(src, /Intl\.PluralRules/);
  assert.match(src, /of-dir-\$\{lang\}/);
  const strings = (rel) => JSON.parse(/<script type="application\/json" id="of-i18n">([\s\S]*?)<\/script>/.exec(read(sample.out, rel))[1]);
  const en = strings('index.html');
  const ru = strings('ru/index.html');
  const used = new Set([...src.matchAll(/\btr\('([A-Za-z]+)'/g)].map((m) => `dir.${m[1]}`));
  for (const k of ['count', 'filters', 'foundQ', 'foundF', 'foundQF']) for (const c of ['one', 'few', 'many', 'other']) used.add(`dir.${k}.${c}`);
  for (const k of ['noneQ', 'noneF', 'noneQF', 'emptyQ', 'emptyF', 'emptyQF']) used.add(`dir.${k}`);
  assert.ok(used.size > 30);
  for (const k of used) { assert.equal(typeof en[k], 'string', `en ${k}`); assert.equal(typeof ru[k], 'string', `ru ${k}`); assert.match(ru[k], /[А-Яа-яЁё]/, `ru ${k}`); }
  assert.equal(en['dir.noneTitle'], 'No pipes match');
  assert.equal(en['dir.unpublished'], 'Not yet published');
  assert.equal(ru['dir.unpublished'], 'Ещё не опубликован');
  // Russian plural forms: 1 пайп, 2 пайпа, 5 пайпов, 21 пайп
  const form = (n) => ru[`dir.count.${new Intl.PluralRules('ru').select(n)}`].replace('{n}', n);
  assert.deepEqual([1, 2, 5, 11, 21, 24].map(form), ['1 пайп', '2 пайпа', '5 пайпов', '11 пайпов', '21 пайп', '24 пайпа']);
});

/* ------------------------------------------------------------------ registry update */
test('x-openflange-unpublished entries are labelled "Not yet published" on cards, detail pages and in search metadata', async () => {
  const unpublished = sampleIndex.pipes.filter((p) => p['x-openflange-unpublished']);
  assert.ok(unpublished.length >= 1 && unpublished.length < sampleIndex.pipes.length, 'the fixture has published and unpublished entries');
  const cards = (rel) => read(sample.out, rel).split('<li class="pipe-card').slice(1).map((c) => c.split('</li>')[0]);
  for (const [pre, label] of [['', 'Not yet published'], ['ru/', 'Ещё не опубликован']]) {
    const list = cards(`${pre}index.html`);
    assert.equal(list.length, sampleIndex.pipes.length);
    for (const p of sampleIndex.pipes) {
      const un = Boolean(p['x-openflange-unpublished']);
      const card = list.find((c) => c.includes(`/pipes/${p.publisher}/${p.name}/"`));
      assert.equal(card.includes(label), un, `${pre}card ${p.name}`);
      const page = read(sample.out, `${pre}pipes/${p.publisher}/${p.name}/index.html`);
      assert.equal(/<span data-unpublished[^>]*><span class="pill pill--planned"/.test(page) && page.includes(`>${label}</span>`), un, `${pre}page ${p.name}`);
      assert.equal(page.includes('data-pagefind-meta="unpublished"'), un, `${pre}meta ${p.name}`);
      if (un) assert.ok(page.includes(p['x-openflange-unpublished'].reason), 'reason as published');
    }
  }
  for (const lang of ['en', 'ru']) {
    await withPagefindLang(sample.out, lang, async (pf) => {
      const all = await pf.search(null, { filters: { kind: 'pipe' } });
      const data = await Promise.all(all.results.map((r) => r.data()));
      assert.deepEqual(data.filter((d) => d.meta.unpublished).map((d) => d.meta.id).sort(), unpublished.map((p) => p.id).sort(), lang);
    });
  }
  assert.match(read(sample.out, 'llms.txt'), /sample-country-name.*Not yet published\./);
});

test('/registry-data/: problem first, literal inGitDB command, links and the two status pills, in both languages', () => {
  const cmd = 'ingitdb select --path . --from pipes --where \'publisher==openflange\' --fields \'$id,title,license\'';
  const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const [rel, lead, title, avail, prepared] of [
    ['registry-data/index.html', 'A directory you can’t fork, query or audit is just a website.', 'The registry is a database', 'Available', 'Listed as a draft · not yet served'],
    ['ru/registry-data/index.html', 'Каталог, который нельзя форкнуть, опросить и проверить, — просто сайт.', 'Реестр — это база данных', 'Доступно', 'Черновая запись · пока не обслуживается'],
  ]) {
    const html = read(sample.out, rel);
    assert.ok(html.includes(`<h1>${title}</h1>`), `${rel}: title`);
    assert.ok(html.includes(`<p class="lead">${lead}</p>`), `${rel}: lead`);
    assert.ok(text(html).includes(cmd), `${rel}: literal command`);
    for (const href of ['https://github.com/openflange/registry', 'https://ingitdb.com/', 'https://directory.openvaultdb.com/ovdb/openflange.com/ovdb/dbs/registry/', '/index.json', `${isRu(rel) ? '/ru' : ''}/ovdb/dbs/registry/`]) assert.ok(html.includes(`href="${href}"`), `${rel}: ${href}`);
    const pill = (tool) => new RegExp(`<p data-tool="${tool}"><span class="pill pill--([a-z-]+)"[^>]*data-status="([a-z-]+)"[^>]*>([\\s\\S]*?)</span>`).exec(html);
    const a = pill('ingitdb-layout');
    const o = pill('ovdb-directory');
    assert.ok(a && o, `${rel}: two pills`);
    assert.equal(a[2], 'available');
    assert.equal(a[3].replace(/<[^>]+>/g, '').trim(), avail);
    assert.equal(o[2], 'in-development');
    assert.equal(o[3].replace(/<[^>]+>/g, '').trim(), prepared);
    // in the navigation of every page of that language
    const pre = isRu(rel) ? '/ru' : '';
    for (const other of ['index.html', 'contribute/index.html']) assert.ok(read(sample.out, `${isRu(rel) ? 'ru/' : ''}${other}`).includes(`href="${pre}/registry-data/"`), `${other} links to it`);
  }
  assert.match(read(sample.out, 'llms.txt'), /\(https:\/\/openflange\.com\/registry-data\/\)/);
  assert.match(read(sample.out, 'ru/llms.txt'), /\(https:\/\/openflange\.com\/ru\/registry-data\/\)/);
});

test('/ru/llms.txt is a Russian guide to the same machine files', () => {
  const ru = read(sample.out, 'ru/llms.txt');
  assert.match(ru, /^# Реестр OpenFlange/);
  for (const u of ['https://openflange.com/index.json', 'https://openflange.com/index.ndjson', 'https://openflange.org/registry/v0.1.md']) { assert.ok(ru.includes(u), u); assert.ok(read(sample.out, 'llms.txt').includes(u), u); }
  assert.ok(ru.includes('(https://openflange.com/ru/pipes/sample-publisher/sample-lowercase/)'));
  assert.doesNotMatch(read(sample.out, 'llms.txt'), /[А-Яа-яЁё]/);
});

test('OpenVaultDB discovery document: published only with PUBLISH_OVDB_DISCOVERY=1', () => {
  const src = fs.readFileSync(path.join(site, 'ovdb/well-known-openvaultdb.json'));
  assert.equal(src.toString('utf8'), '{"name":"OpenFlange OVDB discovery","protocol":"openvaultdb/0.1","authEnabled":false,"databases":[{"id":"openflange-registry","url":"https://openflange.com/ovdb/dbs/registry","apiUrl":"https://cloud.openvaultdb.com/v1/databases/openflange-registry","capabilities":{"read":true,"query":true,"write":false}}]}');
  assert.ok(!fs.existsSync(path.join(site, 'public/.well-known/openvaultdb')), 'never in public/');
  const block = '/.well-known/openvaultdb\n  Content-Type: application/json; charset=utf-8\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=300\n';
  // flag on
  assert.ok(has(less.out, '.well-known/openvaultdb'));
  assert.ok(fs.readFileSync(path.join(less.out, '.well-known/openvaultdb')).equals(src), 'byte-identical');
  assert.deepEqual(fs.readdirSync(path.join(less.out, '.well-known')).sort(), ['openvaultdb', 'security.txt']);
  const on = read(less.out, '_headers');
  assert.ok(on.includes(`\n\n${block}`), 'header block appended');
  assert.ok(on.startsWith(publicHeaders().split(SCRIPT_HASHES_PLACEHOLDER)[0]), 'existing headers kept');
  // flag off (default)
  for (const b of [sample, none]) {
    assert.ok(!has(b.out, '.well-known/openvaultdb'), 'no discovery document by default');
    assert.ok(!has(b.out, 'ovdb-database.json') && !has(b.out, 'ovdb/dbs/registry/ovdb-database.json'), 'no OpenVaultDB database document');
    // public/_headers, with the inline-script hashes filled in by the build
    assert.equal(read(b.out, '_headers'), publicHeaders().replace(SCRIPT_HASHES_PLACEHOLDER, inlineScriptHashes(b.out).join(' ')));
    assert.doesNotMatch(read(b.out, '_headers'), /openvaultdb/);
  }
});

test('current facts: CLI pill comes from the availability file; the registry repository is linked plainly', () => {
  const availability = JSON.parse(fs.readFileSync(path.join(site, '../dev/src/data/availability.json'), 'utf8'));
  const cli = availability.tools.cli;
  for (const [pre, label] of [['', 'Available — v0.0.2 (experimental)'], ['ru/', 'Доступно — v0.0.2 (экспериментальный)']]) {
    const page = read(sample.out, `${pre}pipes/sample-publisher/sample-lowercase/index.html`);
    const m = /<p class="cluster" data-tool="cli"><span class="pill pill--[a-z-]+"[^>]*data-status="([a-z-]+)"[^>]*>([\s\S]*?)<\/span>/.exec(page);
    assert.ok(m, `${pre}: CLI pill`);
    assert.equal(m[1], cli.status);
    if (cli.label === 'release-v002') assert.equal(m[2].replace(/<[^>]+>/g, '').trim(), label);
    assert.ok(page.replace(/<[^>]+>/g, '').includes('go install github.com/openflange/openflange-go/cmd/openflange@v0.0.2'), `${pre}: install command`);
    for (const rel of htmlFiles(sample.out).filter((f) => isRu(f) === Boolean(pre))) {
      const html = read(sample.out, rel);
      assert.doesNotMatch(html, /CLI: in development|CLI itself is still in development|may not resolve|intended home|CLI: в разработке|CLI ещё в разработке|может ещё не открываться|предполагаемый/i, rel);
    }
    assert.ok(read(sample.out, `${pre}contribute/index.html`).includes('href="https://github.com/openflange/registry"'));
    assert.match(read(sample.out, `${pre}private-registries/index.html`), /data-status="planned"/);
  }
});

test('/ovdb/dbs/registry/: the registry as an OpenVaultDB database — listed as a draft, not queryable yet, EN and RU', () => {
  const listing = 'https://directory.openvaultdb.com/ovdb/openflange.com/ovdb/dbs/registry/';
  for (const [rel, h1, notLive] of [
    ['ovdb/dbs/registry/index.html', 'The registry as an OpenVaultDB database', /Querying the registry through OpenVaultDB Cloud is <strong>not live yet<\/strong>/],
    ['ru/ovdb/dbs/registry/index.html', 'Реестр как база данных OpenVaultDB', /Запросы к реестру через OpenVaultDB Cloud <strong>пока не работают<\/strong>/],
  ]) {
    for (const b of [sample, none]) {
      const html = read(b.out, rel);
      const text = html.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'");
      assert.ok(html.includes(`<h1>${h1}</h1>`), `${rel}: h1`);
      assert.ok(html.includes(`href="${listing}"`), `${rel}: links the draft listing`);
      assert.match(html, notLive, `${rel}: says querying is not live`);
      assert.match(html, /data-status="in-development"/, `${rel}: status pill`);
      for (const s of ['curl https://openflange.com/index.json', 'git clone https://github.com/openflange/registry', 'ingitdb select']) assert.ok(text.includes(s), `${rel}: ${s}`);
      assert.equal(canonical(html), `https://openflange.com/${rel.replace(/index\.html$/, '')}`);
    }
  }
});

test('home: the "one line" snippet is a real, valid node (openflange/mask-email@0.1), not whichever pipe sorts first', () => {
  for (const b of [sample, none]) {
    for (const rel of ['index.html', 'ru/index.html']) {
      const text = read(b.out, rel).replace(/<[^>]+>/g, '');
      assert.ok(text.includes('pipe: openflange/mask-email@0.1') && text.includes('email: {from: inputs.email}'), `${rel}: snippet`);
    }
  }
});
