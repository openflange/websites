import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, htmlFiles, pageWeight, withPagefind, withPagefindLang, checkDictionaries, BUDGET } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const availability = JSON.parse(fs.readFileSync(path.join(site, 'src/data/availability.json'), 'utf8'));
const ui = Object.fromEntries(['en', 'ru'].map((l) => [l, JSON.parse(fs.readFileSync(path.join(site, `../../packages/ui/src/i18n/${l}.json`), 'utf8'))]));
const dict = Object.fromEntries(['en', 'ru'].map((l) => [l, JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${l}.json`), 'utf8'))]));
const isRu = (rel) => rel.startsWith('ru/');
const bare = (rel) => rel.replace(/^ru\//, '');
// The benchmark page has two states. A normal build reads the results file of the sibling openflange-go checkout (or the file
// named by BENCH_RESULTS); the dedicated tests at the end build with explicit files.
const benchDefault = path.resolve(site, process.env.BENCH_RESULTS || '../../../openflange-go/benchmarks/batch/results.json');
const benchInFull = fs.existsSync(benchDefault);
const isBench = (rel) => bare(rel).startsWith('benchmarks/');
let b;
before(() => { b = build(site, 'full'); });

test('build succeeds', () => assert.equal(b.status, 0, b.log.slice(-3000)));

test('key pages, sitemap, robots, 404, llms.txt and a separate Pagefind index exist', () => {
  for (const p of ['index.html', 'quickstart/index.html', 'cli/index.html', 'sdk/go/index.html', 'concepts/index.html', 'examples/index.html', 'playground/index.html', '404.html', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', 'pagefind/pagefind.js', 'llms.txt', '_headers', 'favicon.svg', 'og.png'])
    assert.ok(has(b.out, p), `${p} missing`);
  for (const c of ['manifest', 'ports', 'streams', 'pipelines', 'permissions', 'lockfiles', 'batch']) assert.ok(has(b.out, `concepts/${c}/index.html`), c);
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
    if (bare(rel) === '404.html') continue;
    assert.equal(canonical(html), `https://openflange.dev/${rel.replace(/index\.html$/, '')}`, rel);
  }
  assert.deepEqual(read(b.out, '_redirects').trim().split('\n'), ['/sitemap.xml /sitemap-index.xml 301'], 'the only redirect: /sitemap.xml');
});

test('CLI reference lists the baseline commands exactly', () => {
  const html = read(b.out, 'cli/index.html').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
  for (const c of ['openflange search <query>', 'openflange inspect <pipe>', 'openflange validate <pipe|pipeline> [--plan] [--json]', 'openflange resolve', 'openflange update [ref]',
    'openflange run <pipe|pipeline> [--locked] [--input name=path|-] [--output name=path|-] [--param k=v] [--grant ...] [--trusted] [--report path|-]',
    'openflange serve <pipe|pipeline|dir> [--addr 127.0.0.1:8080] [--token ...]', 'openflange test <pipe|dir>', 'openflange version'])
    assert.ok(html.includes(c), `missing command: ${c}`);
});

test('availability labels come from data/availability.json, translated per language', () => {
  const sentences = {
    en: { example: /not runnable yet|not released yet/i, playground: /This does not exist yet/, cli: /not yet released/i, quickstart: /not released yet/i, sdk: /not yet released/i },
    ru: { example: /пока не запускается|ещё не выпущено/i, playground: /Этого пока не существует/, cli: /ещё не выпущен/i, quickstart: /ещё не выпущен/i, sdk: /ещё не выпущен/i },
  };
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const a = ui[lang].availability;
    const s = sentences[lang];
    const gallery = read(b.out, `${prefix}examples/index.html`);
    for (const [slug, e] of Object.entries(availability.examples)) {
      const page = read(b.out, `${prefix}examples/${slug}/index.html`);
      assert.match(page, new RegExp(`data-status="${e.status}"`), `${lang} ${slug} status pill`);
      // An optional `label` is a key of availability.custom in the shared UI dictionary; the pill shows its translation.
      const text = e.label ? a.custom[e.label] : a[e.status].label;
      assert.ok(text, `${lang} ${slug}: label ${e.label ?? e.status} missing from the UI dictionary`);
      assert.ok(page.includes(`>${text}</span>`), `${lang} ${slug} label "${text}"`);
      if (e.status !== 'available') assert.match(page, s.example, `${lang} ${slug} must not be presented as runnable`);
      assert.ok(gallery.includes(`${prefix ? '/ru' : ''}/examples/${slug}/`));
    }
    const playground = read(b.out, `${prefix}playground/index.html`);
    assert.match(playground, new RegExp(`data-status="${availability.tools.playground.status}"`));
    if (availability.tools.playground.status === 'planned') assert.match(playground, s.playground);
    if (availability.tools.cli.status === 'available') {
      // The CLI and SDK exist in source: the pill says so (label from the data file), the install command is shown,
      // and no page still claims the CLI is unreleased or that there is nothing to download.
      const pill = `>${a.custom[availability.tools.cli.label]}</span>`;
      assert.match(a.custom[availability.tools.cli.label], /v0\.0\.1/);
      const stale = lang === 'ru'
        ? /CLI ещё не выпущен|CLI и SDK: в разработке|CLI openflange: в разработке|Скачать пока нечего|Ни одна версия не отмечена тегом и не опубликована/
        : /CLI is not released|CLI and SDK: in development|openflange CLI: in development|nothing to download today|Not released yet|No version has been tagged or published/;
      const noRelease = lang === 'ru' ? /v0\.0\.1[^.]*экспериментальн|экспериментальн[^.]*v0\.0\.1/ : /v0\.0\.1[^.]*experimental|experimental[^.]*v0\.0\.1/i;
      for (const rel of ['index.html', 'quickstart/index.html', 'cli/index.html', 'sdk/go/index.html']) {
        const page = read(b.out, `${prefix}${rel}`);
        const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
        assert.ok(main.includes(pill), `${lang} ${rel}: "available — v0.0.1" pill`);
        assert.doesNotMatch(main, stale, `${lang} ${rel}: still claims the CLI is unreleased`);
        assert.match(main.replace(/<[^>]+>/g, ''), noRelease, `${lang} ${rel}: must say plainly the release is v0.0.1 and experimental`);
      }
      for (const rel of ['index.html', 'quickstart/index.html', 'cli/index.html'])
        assert.ok(read(b.out, `${prefix}${rel}`).replace(/<[^>]+>/g, '').includes('go install github.com/openflange/openflange-go/cmd/openflange@v0.0.1'), `${lang} ${rel}: install command`);
      const meta = /<meta name="description" content="([^"]*)"/.exec(read(b.out, `${prefix}quickstart/index.html`))[1];
      assert.match(meta, /go install/);
      const llms = read(b.out, `${prefix}llms.txt`);
      assert.match(llms, /go install github\.com\/openflange\/openflange-go\/cmd\/openflange@v0\.0\.1/);
      assert.doesNotMatch(llms, /CLI is in development|CLI — в разработке/);
    }
    if (availability.tools.cli.status !== 'available') {
      assert.match(read(b.out, `${prefix}cli/index.html`), s.cli);
      assert.match(read(b.out, `${prefix}quickstart/index.html`), s.quickstart);
      assert.match(read(b.out, `${prefix}sdk/go/index.html`), s.sdk);
    }
    assert.match(read(b.out, `${prefix}index.html`), new RegExp(`data-status="${availability.tools['datatug-designer'].status}"`));
  }
  // English wording never leaks into the Russian status sentences.
  assert.doesNotMatch(read(b.out, 'ru/playground/index.html'), /This does not exist yet/);
});

test('llms.txt (English) and ru/llms.txt (Russian) link to pages that exist', () => {
  const en = read(b.out, 'llms.txt');
  const ru = read(b.out, 'ru/llms.txt');
  for (const [txt, re] of [[en, /^\/(?!ru\/)/], [ru, /^\/ru\//]]) {
    const links = [...txt.matchAll(/\]\((https:\/\/openflange\.dev\/[^)]*)\)/g)].map((m) => new URL(m[1]).pathname);
    assert.ok(links.length > 10);
    for (const l of links) {
      if (/\.(md|txt)$/.test(l)) { assert.ok(has(b.out, l.slice(1)), l); continue; } // machine files (/agents.md, /llms-full.txt) are not locale-prefixed
      assert.match(l, re, l); assert.ok(has(b.out, `${l.slice(1)}index.html`), l);
    }
  }
  assert.match(en, /^# OpenFlange for developers/);
  assert.doesNotMatch(en.replace(/https?:\/\/\S+/g, ''), /[А-Яа-яЁё]/, 'root llms.txt stays English');
  assert.match(ru, /^# OpenFlange для разработчиков/);
  assert.match(ru, /Alice@Example\.COM|Замаскировать email/);
  // The normative text is English only: both indexes link the specification Markdown on openflange.org, never a /ru/ copy.
  for (const txt of [en, ru]) {
    assert.match(txt, /\(https:\/\/openflange\.org\/pipe\/v0\.1\.md\)/);
    assert.doesNotMatch(txt, /openflange\.org\/ru\//);
  }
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

/* ------------------------------------------------------------------ i18n */
test('dictionaries: en and ru have the same keys, placeholders and links, and Russian is translated', () => {
  assert.deepEqual(checkDictionaries(path.join(site, 'src/i18n')), []);
});

test('content modules hold no prose: every example and concept reads its text from both dictionaries', () => {
  for (const slug of Object.keys(availability.examples)) for (const l of ['en', 'ru']) for (const k of ['question', 'title', 'summary', 'notes']) assert.ok(dict[l].examples[slug]?.[k]?.length, `${l} examples.${slug}.${k}`);
  for (const f of ['src/content/examples.mjs', 'src/content/concepts.mjs']) assert.doesNotMatch(fs.readFileSync(path.join(site, f), 'utf8'), /\b(question|summary|title|fixes|notes|body): [`'"][A-Za-z\n]/, `${f} still holds prose`);
});

test('every English page has a Russian twin and the other way round; 404 exists in both', () => {
  const all = htmlFiles(b.out);
  const en = all.filter((r) => !isRu(r)).sort();
  const ru = all.filter(isRu).map(bare).sort();
  assert.ok(en.length >= 26, `only ${en.length} English pages`);
  assert.deepEqual(ru, en);
  assert.ok(has(b.out, '404.html') && has(b.out, 'ru/404.html'));
});

test('html lang, canonical, hreflang (en, ru, x-default, reciprocal) on every page', () => {
  const alt = (html, lang) => new RegExp(`<link rel="alternate" hreflang="${lang}" href="([^"]+)"`).exec(html)?.[1] ?? null;
  for (const rel of htmlFiles(b.out)) {
    const html = read(b.out, rel);
    const lang = isRu(rel) ? 'ru' : 'en';
    assert.match(html, new RegExp(`<html lang="${lang}"`), `${rel}: html lang`);
    if (bare(rel) === '404.html') { assert.equal(alt(html, 'ru'), null, `${rel}: 404 has no alternates`); continue; }
    const pathPart = bare(rel).replace(/index\.html$/, '');
    const enUrl = `https://openflange.dev/${pathPart}`;
    const ruUrl = `https://openflange.dev/ru/${pathPart}`;
    assert.equal(canonical(html), lang === 'ru' ? ruUrl : enUrl, `${rel}: canonical`);
    assert.equal(alt(html, 'en'), enUrl, `${rel}: hreflang en`);
    assert.equal(alt(html, 'ru'), ruUrl, `${rel}: hreflang ru`);
    assert.equal(alt(html, 'x-default'), enUrl, `${rel}: hreflang x-default`);
    // Reciprocal: the twin exists and points back with the same pair.
    const twin = read(b.out, lang === 'ru' ? bare(rel) : `ru/${rel}`);
    assert.equal(alt(twin, 'en'), enUrl, `${rel}: twin hreflang en`);
    assert.equal(alt(twin, 'ru'), ruUrl, `${rel}: twin hreflang ru`);
  }
});

test('sitemap lists both languages with alternates and no 404', () => {
  const xml = read(b.out, 'sitemap-0.xml');
  for (const rel of htmlFiles(b.out)) {
    if (bare(rel) === '404.html') continue;
    if (isBench(rel) && !/data-bench-state="published"/.test(read(b.out, rel))) { assert.ok(!xml.includes('/benchmarks/'), 'unpublished benchmark page is in the sitemap'); continue; }
    assert.ok(xml.includes(`<loc>https://openflange.dev/${rel.replace(/index\.html$/, '')}</loc>`), `sitemap misses ${rel}`);
  }
  assert.match(xml, /<xhtml:link rel="alternate" hreflang="ru" href="https:\/\/openflange\.dev\/ru\/quickstart\/"\s*\/>/);
  assert.match(xml, /<xhtml:link rel="alternate" hreflang="en" href="https:\/\/openflange\.dev\/quickstart\/"\s*\/>/);
  assert.match(xml, /hreflang="x-default" href="https:\/\/openflange\.dev\/quickstart\/"/);
  assert.doesNotMatch(xml, /\/404/);
});

test('Russian home page: Russian headline and headings, the running example literals unchanged', () => {
  const html = read(b.out, 'ru/index.html');
  const h = dict.ru.home;
  assert.match(html, new RegExp(`<h1[^>]*>${h.h1a} <em>${h.h1b}</em></h1>`));
  for (const s of [h.problem, h.pains.h, h.example.h, h.ladder.h, h.concepts.h, h.datatug.h, h.status.h]) assert.ok(html.includes(s), `missing: ${s}`);
  assert.match(html, /Alice@Example\.COM/);
  assert.match(html, /a\*\*\*e@example\.com/);
  assert.doesNotMatch(html, /Build a pipe\.|Connect to anything\./);
  assert.match(html, /пайп/i);
  // Brand line stays English; the cross-site links are localised.
  assert.match(html, /Different pipes\. One standard\./);
  assert.match(html, /href="https:\/\/openflange\.org\/ru\/"/);
  assert.match(html, /href="https:\/\/openflange\.org\/ru\/specs\/"/);
});

test('every Russian page has a Russian h1 or Russian headings, and its title is not the English one', () => {
  for (const rel of htmlFiles(b.out).filter(isRu)) {
    const html = read(b.out, rel);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const heads = [...main.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
    assert.ok(heads.some((x) => /[А-Яа-яЁё]/.test(x)), `${rel}: no Russian heading`);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(main)[1].replace(/<[^>]+>/g, '');
    if (bare(rel) !== 'sdk/go/index.html') assert.match(h1, /[А-Яа-яЁё]/, `${rel}: h1 "${h1}" is not Russian`);
    assert.match(/<meta name="description" content="([^"]*)"/.exec(html)[1], /[А-Яа-яЁё]/, `${rel}: description`);
  }
});

test('code, commands and literal data are identical in both languages', () => {
  const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const cli = strip(read(b.out, 'ru/cli/index.html'));
  for (const c of ['openflange search <query>', 'openflange validate <pipe|pipeline> [--plan] [--json]', 'openflange run <pipe|pipeline> [--locked] [--input name=path|-] [--output name=path|-] [--param k=v] [--grant ...] [--trusted] [--report path|-]', 'openflange serve <pipe|pipeline|dir> [--addr 127.0.0.1:8080] [--token ...]', 'openflange test <pipe|dir>', 'openflange version'])
    assert.ok(cli.includes(c), `ru cli: missing command ${c}`);
  const pre = (rel) => [...read(b.out, rel).matchAll(/<pre[\s\S]*?<\/pre>/g)].map((m) => strip(m[0]));
  for (const rel of ['quickstart/index.html', 'cli/index.html', 'examples/r-summary/index.html', 'examples/tugql-query/index.html', 'concepts/pipelines/index.html'])
    assert.deepEqual(pre(`ru/${rel}`), pre(rel), `${rel}: code differs between languages`);
  assert.match(strip(read(b.out, 'ru/examples/r-summary/index.html')), /\{"count":3,"mean":20,"median":20,"sd":10\}/);
});

test('DataTug card and canvas illustration in both languages; TugQL example: table form released in the dalgo v0.105.0 library, scalar form proposed, DataTug does not run it yet', () => {
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const q = read(b.out, `${prefix}quickstart/index.html`);
    assert.ok(q.includes(dict[lang].quickstart.toc.visual), `${lang}: designer card heading`);
    assert.match(q, /href="https:\/\/datatug\.app\/"/);
    assert.doesNotMatch(q, /datatug\.io/);
    assert.match(q, new RegExp(`data-status="${availability.tools['datatug-designer'].status}"`));
    assert.match(q, new RegExp(`data-datatug="datatug-pipelines"><span class="pill pill--${availability.tools['datatug-pipelines'].status}"`), `${lang}: the DataTug CLI pipelines pill`);
    assert.ok(q.includes('v0.162.0'), `${lang}: the release that runs pipelines`);
    assert.ok(q.indexOf('id="visual"') > q.indexOf('id="lock"'), `${lang}: the designer card comes after the CLI steps`);
    for (const page of [q, read(b.out, `${prefix}index.html`)]) assert.ok(page.includes(ui[lang].diagram.email.canvasCaption), `${lang}: canvas sketch caption`);
    const tq = read(b.out, `${prefix}examples/tugql-query/index.html`);
    assert.ok(tq.includes(`>${ui[lang].availability['in-development'].label}</span>`), `${lang}: TugQL pill`);
    assert.ok(tq.includes(dict[lang].examples['tugql-query'].title));
    assert.match(tq, new RegExp(`href="https://openflange\\.org${prefix ? '/ru' : ''}/rfcs/0002-pipes-as-query-functions/"`));
    assert.match(tq, /href="https:\/\/tugql\.org\/docs\/pipes\/"/);
    // The table form is released in the dalgo v0.105.0 library, the scalar form is only proposed, and DataTug (v0.162.0, dalgo v0.104.0) does not run it.
    assert.match(tq.replace(/<[^>]+>/g, ''), lang === 'ru' ? /табличная форма[^.]*\. Она выпущена в Go-пакете tugql в dal-go\/dalgo v0\.105\.0 — это библиотека/ : /table form[^.]*\. That form is released in the tugql Go package of dal-go\/dalgo v0\.105\.0, a library/);
    assert.match(tq.replace(/<[^>]+>/g, ''), lang === 'ru' ? /Скалярная форма[^.]*пока только предложена/ : /scalar form[^.]*is still only proposed/);
    assert.match(tq, lang === 'ru' ? /пока не выполняет запросы TugQL с пайпами/ : /does not run TugQL queries with pipes yet/);
    assert.doesNotMatch(tq, /github\.com\/openflange\/openflange-go\/tree/);
  }
  assert.match(ui.en.diagram.email.canvasCaption, /not a (product )?screenshot/i);
});

test('Russian pages never link to an English internal page; spec links are localised', () => {
  const machine = /\.(md|json|ndjson|txt|xml|png|svg|ico|js|css|woff2)$|^\/_astro\/|^\/pagefind\//;
  for (const rel of htmlFiles(b.out).filter(isRu)) {
    const html = read(b.out, rel).replace(/<nav class="lang-switch"[\s\S]*?<\/nav>/g, '').replace(/<link rel="(?:alternate|canonical)"[^>]*>/g, '');
    for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
      const href = m[1];
      if (href.startsWith('#')) continue;
      const own = /^https:\/\/openflange\.(?:org|dev|com)(\/[^?#]*)?/.exec(href);
      const p = own ? own[1] ?? '/' : href.startsWith('/') ? href.split(/[?#]/)[0] : null;
      if (p === null || machine.test(p)) continue;
      assert.ok(p === '/ru/' || p.startsWith('/ru/'), `${rel}: link to an English page: ${href}`);
    }
  }
  assert.match(read(b.out, 'ru/concepts/manifest/index.html'), /href="https:\/\/openflange\.org\/ru\/pipe\/v0\.1\/"/);
  assert.match(read(b.out, 'ru/concepts/lockfiles/index.html'), /href="https:\/\/openflange\.org\/ru\/lock\/v0\.1\/"/);
  assert.match(read(b.out, 'ru/cli/index.html'), /href="https:\/\/openflange\.org\/ru\/cli\/v0\.1\/"/);
  assert.match(read(b.out, 'concepts/manifest/index.html'), /href="https:\/\/openflange\.org\/pipe\/v0\.1\/"/);
  // And English pages do not drift into /ru/ (except through the language switcher).
  for (const rel of htmlFiles(b.out).filter((r) => !isRu(r))) {
    const html = read(b.out, rel).replace(/<nav class="lang-switch"[\s\S]*?<\/nav>/g, '');
    assert.doesNotMatch(html, /<a\b[^>]*\shref="(?:https:\/\/openflange\.(?:org|dev|com))?\/ru\//, `${rel}: English page links into /ru/`);
  }
});

test('Pagefind: each language has its own index and returns only its own pages', async () => {
  const urls = (pf, q) => pf.search(q).then((s) => Promise.all(s.results.slice(0, 8).map(async (r) => (await r.data()).url)));
  const ru = await withPagefindLang(b.out, 'ru', (pf) => urls(pf, 'манифест'));
  assert.ok(ru.length > 0, 'no Russian results');
  assert.ok(ru.every((u) => u.startsWith('/ru/')), ru.join(', '));
  assert.ok(ru.some((u) => u.includes('/ru/concepts/manifest/')), ru.join(', '));
  const en = await withPagefindLang(b.out, 'en', (pf) => urls(pf, 'manifest'));
  assert.ok(en.length > 0, 'no English results');
  assert.ok(en.every((u) => !u.startsWith('/ru/')), en.join(', '));
  assert.deepEqual(await withPagefindLang(b.out, 'en', (pf) => urls(pf, 'песочница')), []);
});

test('performance budget also holds for Russian pages', () => {
  for (const rel of ['ru/index.html', 'ru/quickstart/index.html', 'ru/examples/email-masking/index.html']) {
    const w = pageWeight(b.out, rel);
    assert.ok(w.js <= BUDGET.jsGzip, `${rel}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${rel}: CSS ${w.css} B gzip`);
    assert.ok(w.fontsPreloaded <= BUDGET.fonts);
    assert.deepEqual(w.thirdParty, []);
  }
});

/* ------------------------------------------------------------------ real commands and output */
test('example commands are quoted verbatim from the openflange-go READMEs (when the repository is checked out next to this one)', async () => {
  const go = path.resolve(site, '../../../openflange-go');
  const { EXAMPLES } = await import('../src/content/examples.mjs');
  assert.deepEqual(EXAMPLES.map((e) => e.slug).sort(), Object.keys(availability.examples).sort(), 'examples.mjs and availability.json list the same slugs');
  for (const e of EXAMPLES) {
    const entry = availability.examples[e.slug];
    // Available means: there is a directory in the repository to point at. A proposal has none.
    assert.equal(Boolean(e.repo), entry.status === 'available', `${e.slug}: repo link and status disagree`);
    if (entry.status === 'available') assert.equal(entry.label, 'release-v001', `${e.slug}: available examples are in release v0.0.1`);
  }
  if (!fs.existsSync(path.join(go, 'examples/README.md'))) return; // CI without the sibling repository: nothing to compare against
  const norm = (x) => x.replace(/\s+/g, ' ');
  let compared = 0;
  for (const e of EXAMPLES.filter((x) => x.repo)) {
    const readme = path.join(go, e.repo, 'README.md');
    // An excerpt (`from`) is one contiguous run of lines of the named file, byte for byte.
    for (const f of (e.files ?? []).filter((x) => x.from)) {
      assert.ok(fs.readFileSync(path.join(go, f.from), 'utf8').includes(`${f.code}\n`), `${e.slug}: excerpt is not in ${f.from}`);
      compared++;
    }
    for (const f of (e.files ?? []).filter((x) => x.label?.startsWith('examples/'))) {
      assert.equal(f.code, fs.readFileSync(path.join(go, f.label), 'utf8').replace(/\n+$/, ''), `${e.slug}: ${f.label} differs from the repository`);
      compared++;
    }
    if (!fs.existsSync(readme)) continue; // examples/email has no README of its own
    const text = norm(fs.readFileSync(readme, 'utf8'));
    const command = e.cells.find((c) => c.labelKey === 'io.command' || c.cell === 'command' || c.cell === 'serve');
    assert.ok(command, `${e.slug}: no command cell`);
    assert.ok(text.includes(norm(command.code)), `${e.slug}: command is not in ${e.repo}/README.md`);
    const output = e.cells.find((c) => c.out);
    for (const line of output.code.split('\n').filter((l) => !l.startsWith('# ') && !l.startsWith('$ ') && l.trim()))
      assert.ok(text.includes(norm(line)), `${e.slug}: output line is not in the README: ${line}`);
    compared++;
  }
  assert.ok(compared >= 32, `only ${compared} comparisons`);
  // The batch concept quotes the same repository: every run of lines between "# …" markers is contiguous in its file.
  const { BATCH } = await import('../src/content/concepts.mjs');
  for (const [name, x] of Object.entries(BATCH)) {
    const file = fs.readFileSync(path.join(go, x.from), 'utf8');
    const runs = x.code.split(/^# ….*\n/m);
    assert.ok(runs.length >= 1 && runs.every((r) => r.trim()), `concept ${name}: empty excerpt`);
    for (const r of runs) assert.ok(file.includes(r.endsWith('\n') ? r : `${r}\n`), `concept ${name}: not in ${x.from}:\n${r}`);
  }
});

test('example pages: available ones link their source directory, LLM page separates mock from real providers', () => {
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    for (const [slug, e] of Object.entries(availability.examples)) {
      const page = read(b.out, `${prefix}examples/${slug}/index.html`);
      if (e.status === 'available') {
        assert.match(page, /href="https:\/\/github\.com\/openflange\/openflange-go\/tree\/main\/examples[^"]*"/, `${lang} ${slug}: source link`);
        assert.doesNotMatch(page, /nothing to download or run today|скачать или запустить сегодня нечего/, `${lang} ${slug}: stale callout`);
      } else assert.doesNotMatch(page, /github\.com\/openflange\/openflange-go\/tree/, `${lang} ${slug}: not runnable, no source link`);
    }
    const llm = read(b.out, `${prefix}examples/llm-routing/index.html`).replace(/<[^>]+>/g, '');
    assert.match(llm, lang === 'ru' ? /Проверен запуск с провайдером-заглушкой/ : /The verified run is the mock-provider run/);
    assert.match(llm, lang === 'ru' ? /Настоящие провайдеры включаются явно и не проверены/ : /Real providers are opt-in and not verified/);
    assert.match(llm, /\[mock summary - no model was called\]/);
  }
});

test('performance statements name the machine and link the performance document; batch mode is in v0.0.1, not "proposed"', () => {
  const perf = 'https://github.com/openflange/openflange-go/blob/main/docs/performance.md';
  for (const rel of htmlFiles(b.out)) {
    const html = read(b.out, rel);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    if (!/(?<![\d.])20\s?(ms|мс)/.test(main)) continue;
    assert.ok(main.includes(`href="${perf}"`), `${rel}: speed statement without a link to the measurements`);
    assert.match(main, /AMD EPYC 9655P/, `${rel}: speed statement without the machine`);
    assert.doesNotMatch(main, /records\/s|записей\/с|faster than|быстрее, чем [A-Z]/, `${rel}: benchmark numbers used as marketing`);
  }
  assert.ok(read(b.out, 'cli/index.html').includes(perf) && read(b.out, 'ru/cli/index.html').includes(perf));
  // Batch mode is available from source: no page still calls it proposed, in development or unusable.
  const staleBatch = /RFC 0003 and in development|is proposed in|It is not usable yet|it is not available yet|RFC 0003 и находится в разработке|Пользоваться им пока нельзя|пока он недоступен/;
  for (const rel of [...htmlFiles(b.out), 'llms.txt', 'ru/llms.txt']) assert.doesNotMatch(read(b.out, rel), staleBatch, `${rel}: batch mode still presented as proposed or unusable`);
  for (const l of ['en', 'ru']) assert.doesNotMatch(JSON.stringify(dict[l]), staleBatch, `${l} dictionary`);
  for (const [prefix, re] of [['', /Batch mode for executable and Starlark pipes is in v0\.0\.1/], ['ru/', /Пакетный режим для исполняемых файлов и пайпов на Starlark есть в v0\.0\.1/]]) {
    const cli = read(b.out, `${prefix}cli/index.html`);
    assert.match(cli, re);
    assert.ok(cli.includes(`href="${prefix ? '/ru' : ''}/concepts/batch/"`), `${prefix}cli links the batch concept`);
    assert.ok(read(b.out, `${prefix}concepts/streams/index.html`).includes(`href="${prefix ? '/ru' : ''}/concepts/batch/"`), `${prefix}streams links the batch concept`);
    assert.match(read(b.out, `${prefix}index.html`), new RegExp(`data-status="${availability.tools['batch-mode'].status}"`));
  }
  // The status strip on the home page lists the new tools in the right groups.
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const home = read(b.out, `${prefix}index.html`);
    for (const key of ['starlark', 'lockfile', 'portable-tests', 'multi-port', 'batch-mode', 'releases']) assert.ok(home.includes(ui[lang].tools[key].name), `${lang} home strip: ${key}`);
  }
});

test('CLI reference documents init, version --capabilities and completion with the syntax of `openflange help`', () => {
  for (const prefix of ['', 'ru/']) {
    const text = read(b.out, `${prefix}cli/index.html`).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    for (const c of ['openflange init [dir]', 'openflange version [--capabilities] [--json]', 'openflange completion bash|zsh|fish', 'openflange help <command>']) assert.ok(text.includes(c), `${prefix}cli: ${c}`);
  }
});

/* ------------------------------------------------------------------ batch mode: concept, examples, install */
test('batch concept: manifest, script and file delivery quoted from the repository; kinds, RFC and spec linked; both languages', () => {
  const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&#x3C;/g, '<');
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const html = read(b.out, `${prefix}concepts/batch/index.html`);
    const text = strip(html);
    for (const lit of ['maxItems: 1000', 'maxWaitMs: 200', 'language: r', 'df <- fromJSON(line)', 'delivery: file', "read_json('{batch.input}'", "to '{batch.output}' (format json)", 'process_batch(items, params)'])
      assert.ok(text.includes(lit), `${lang}: batch concept misses ${lit}`);
    assert.ok(html.includes(dict[lang].concepts.batch.fixes), `${lang}: problem-first lead`);
    const ru = prefix ? '/ru' : '';
    assert.ok(html.includes(`href="https://openflange.org${ru}/rfcs/0003-batch-mode/"`), `${lang}: RFC link`);
    assert.ok(html.includes(`href="https://openflange.org${ru}/pipe/v0.1/#57-batch-mode"`), `${lang}: spec section link`);
    assert.ok(html.includes(`href="https://openflange.org${ru}/cli/v0.1/#52-batch-files"`), `${lang}: CLI spec link`);
    for (const slug of ['batch-python', 'batch-r', 'batch-starlark', 'batch-file-duckdb']) assert.ok(html.includes(`href="${ru}/examples/${slug}/"`), `${lang}: link to ${slug}`);
    assert.match(text, lang === 'ru' ? /исполняемых файлов и скриптов \(Starlark, R, Python, Node\)/ : /executable pipes and script pipes \(Starlark, R, Python, Node\)/);
    assert.match(text, lang === 'ru' ? /экспериментальный и есть в релизе v0\.0\.1/ : /experimental and in release v0\.0\.1/);
    // No throughput number is quoted as a claim: speed is only on the benchmark page, and only when results exist.
    assert.doesNotMatch(text, /records\/s|записей\/с|\d+\s?×|\d+x faster/, `${lang}: throughput numbers on the concept page`);
    assert.equal(html.includes(`href="${ru}/benchmarks/batch/"`), benchInFull && /data-bench-state="published"/.test(read(b.out, 'benchmarks/batch/index.html')), `${lang}: benchmark link follows the results file`);
    assert.ok(read(b.out, `${prefix}concepts/index.html`).includes(`href="${ru}/concepts/batch/"`));
    assert.match(read(b.out, `${prefix}llms.txt`), /\/concepts\/batch\/\)/);
  }
  // Code is identical in both languages.
  const pre = (rel) => [...read(b.out, rel).matchAll(/<pre[\s\S]*?<\/pre>/g)].map((m) => strip(m[0]));
  for (const rel of ['concepts/batch/index.html', 'examples/batch-r/index.html', 'examples/batch-file-duckdb/index.html']) assert.deepEqual(pre(`ru/${rel}`), pre(rel), rel);
  assert.equal(pre('concepts/batch/index.html').length, 3);
});

test('install: go install @v0.0.1 is the instruction, @main is named as the latest development version, no GOPROXY tip', () => {
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const text = read(b.out, `${prefix}quickstart/index.html`).replace(/<[^>]+>/g, '');
    assert.ok(text.includes('go install github.com/openflange/openflange-go/cmd/openflange@v0.0.1'), `${lang}: release install command`);
    assert.match(text, lang === 'ru' ? /последнюю версию из разработки/ : /latest development version/);
    assert.ok(text.includes('openflange 0.0.1 (go'), `${lang}: version output`);
    assert.ok(text.includes('releases/tag/v0.0.1') || read(b.out, `${prefix}quickstart/index.html`).includes('releases/tag/v0.0.1'), `${lang}: release link`);
    assert.ok(read(b.out, `${prefix}quickstart/index.html`).includes('CHANGELOG.md'), `${lang}: changelog link`);
    for (const rel of ['index.html', 'quickstart/index.html', 'cli/index.html', 'llms.txt']) assert.doesNotMatch(read(b.out, `${prefix}${rel}`), /GOPROXY/, `${lang} ${rel}`);
  }
});

/* ------------------------------------------------------------------ benchmark page (/benchmarks/batch/) */
// Fixtures are SYNTHETIC and test-only (test/fixtures/*.synthetic.json, "synthetic": true). src/lib/bench.mjs refuses to build
// such a file into anything but a .test-dist directory, so a normal build can never publish them.
const fixture = (name) => path.join(site, 'test/fixtures', name);
const synthetic = JSON.parse(fs.readFileSync(fixture('bench-results.synthetic.json'), 'utf8'));
const stripTags = (html) => html.replace(/<[^>]+>/g, '');
const benchLinks = (out) => htmlFiles(out).filter((rel) => !isBench(rel)).filter((rel) => /href="(?:\/ru)?\/benchmarks\//.test(read(out, rel).replace(/<nav class="lang-switch"[\s\S]*?<\/nav>/g, '')));

test('benchmark page with results: chart, table, environment, links, sitemap, llms.txt — both languages', () => {
  const s = build(site, 'bench', { BENCH_RESULTS: fixture('bench-results.synthetic.json') });
  assert.equal(s.status, 0, s.log.slice(-3000));
  const runtimes = [...new Set(synthetic.cells.filter((c) => !c.scenario).map((c) => c.runtime))];
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const d = dict[lang].bench;
    const html = read(s.out, `${prefix}benchmarks/batch/index.html`);
    assert.match(html, /data-bench-state="published"/);
    assert.doesNotMatch(html, /name="robots"/, `${lang}: indexable`);
    assert.ok(html.includes(`<h1>${d.title}</h1>`), `${lang}: h1`);
    assert.ok(html.includes(d.synthetic.title), `${lang}: the synthetic fixture is labelled on the page`);
    // Inline SVG, drawn at build time: no script and no chart library.
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    assert.doesNotMatch(main, /<script|<canvas|<img/, `${lang}: chart must be inline SVG without client code`);
    const chart = main.slice(main.indexOf('aria-labelledby="chart"'), main.indexOf('id="table"'));
    const panels = [...chart.matchAll(/<figure class="bench-panel" data-runtime="([^"]+)"[\s\S]*?<\/figure>/g)];
    // One panel per runtime in the main scenario, plus one per runtime of every other scenario.
    assert.deepEqual(panels.slice(0, runtimes.length).map((m) => m[1]), runtimes, `${lang}: one panel per runtime`);
    assert.equal(panels.length, runtimes.length + new Set(synthetic.cells.filter((c) => c.scenario).map((c) => `${c.scenario}/${c.runtime}`)).size, `${lang}: slow-call scenario has its own chart`);
    for (const [fig, runtime] of panels) {
      assert.match(fig, /<svg[^>]+role="img"[^>]+aria-labelledby="[^"]+"/, `${lang} ${runtime}: role=img`);
      assert.ok(/<title id="[^"]+">([^<]+)<\/title>/.exec(fig)[1].includes(runtime), `${lang} ${runtime}: <title>`);
      assert.match(/<desc id="[^"]+">([^<]+)<\/desc>/.exec(fig)[1], /[0-9]/, `${lang} ${runtime}: <desc> carries the values`);
      assert.match(fig, /tabindex="0" role="region"/, `${lang} ${runtime}: focusable scroll region`);
      assert.ok(fig.includes(d.chart.xAxis) && fig.includes(d.chart.yAxis), `${lang} ${runtime}: axis titles with units`);
      // Log axis: a tick per decade from 1 to at least 10,000, labelled in the locale's number format.
      assert.ok((fig.match(/data-log-tick/g) ?? []).length >= 5, `${lang} ${runtime}: decade ticks`);
      const labels = [...fig.matchAll(/data-log-label[^>]*>([^<]+)</g)].map((m) => m[1].replace(/\s/g, ' '));
      assert.deepEqual(labels.slice(0, 5), lang === 'ru' ? ['1', '10', '100', '1 000', '10 000'] : ['1', '10', '100', '1,000', '10,000'], `${lang} ${runtime}: log tick labels`);
      // One series per delivery mode measured for this runtime; each has a line or a marker and its own class (marker + dash).
      const scenario = panels.indexOf(panels.find((m) => m[0] === fig)) < runtimes.length ? undefined : 'slow-call';
      const modes = [...new Set(synthetic.cells.filter((c) => c.runtime === runtime && c.scenario === scenario && !['stream', 'none'].includes(c.mode)).map((c) => c.mode))];
      assert.deepEqual([...fig.matchAll(/class="bench-series bench-s\d" data-mode="([^"]+)"/g)].map((m) => m[1]).sort(), modes.sort(), `${lang} ${runtime}: series`);
      assert.equal(/class="bench-baseline" data-mode="stream"/.test(fig), synthetic.cells.some((c) => c.runtime === runtime && c.scenario === scenario && ['stream', 'none'].includes(c.mode)), `${lang} ${runtime}: unbatched reference line`);
      assert.match(fig, /class="bench-whisker"/, `${lang} ${runtime}: min–max whiskers`);
      assert.match(fig, /<g class="bench-labels"[^>]*>[\s\S]*<text/, `${lang} ${runtime}: direct labels`);
    }
    assert.match(chart, /bench-s0[\s\S]*?<circle class="bench-mark"/); // lines: circle, solid
    assert.match(chart, /stroke-dasharray="7 4"[\s\S]*?<rect class="bench-mark"/); // file: square, dashed
    // The headline is computed from the data: R and Python reach 90 % of their best at 1,000, Starlark at 16, DuckDB at 50,000.
    const h2 = stripTags(/<h2 id="chart">([\s\S]*?)<\/h2>/.exec(html)[1]).replace(/\s/g, ' ');
    assert.ok(h2.includes('16') && h2.includes(lang === 'ru' ? '50 000' : '50,000'), `${lang}: computed finding "${h2}"`);
    // The same data as a table: a caption and one row per cell.
    const table = /<table class="bench-table"[\s\S]*?<\/table>/.exec(html)[0];
    assert.ok(table.includes(`<caption>${d.table.caption}</caption>`), `${lang}: caption`);
    assert.equal((table.match(/<tr>/g) ?? []).length - 1, synthetic.cells.length, `${lang}: one row per cell`);
    for (const k of ['runtime', 'mode', 'median', 'min', 'max', 'rss', 'n', 'runs', 'scenario']) assert.ok(table.includes(d.table[k]), `${lang}: column ${k}`);
    assert.ok(stripTags(table).replace(/\s/g, ' ').includes(lang === 'ru' ? '230 000' : '230,000'), `${lang}: numbers in the locale's format`);
    // Environment, versions, commit (linked), reproduction link, guidance.
    for (const v of ['Synthetic CPU (test fixture)', 'Linux 6.12 (synthetic)', '2026-12-03', 'go1.27.1', '4.5.0']) assert.ok(html.includes(v), `${lang}: environment ${v}`);
    assert.ok(html.includes(`href="https://github.com/openflange/openflange-go/commit/${synthetic.environment.commit}"`), `${lang}: commit link`);
    assert.ok(html.includes('href="https://github.com/openflange/openflange-go/blob/main/benchmarks/batch/README.md"'), `${lang}: reproduction link`);
    for (const h of [d.read.h, d.machine.h, d.reproduce.h, d.choose.h, d.scenario.slow]) assert.ok(html.includes(h), `${lang}: section ${h}`);
    // Guidance is tied to the data: in the fixture batching helps R and Python, does nothing for Starlark, and maxItems 1 hurts R and Python.
    const text = stripTags(html);
    assert.ok(text.includes(stripTags(d.read.helps).replace('{runtimes}', lang === 'ru' ? 'R и Python' : 'R and Python')), `${lang}: helps`);
    assert.ok(text.includes(stripTags(d.read.flat).replace('{runtimes}', 'Starlark')), `${lang}: no difference`);
    assert.ok(text.includes(stripTags(d.read.hurts).split('{runtimes}')[1].split('.')[0]), `${lang}: hurts`);
    // Listed: sitemap, llms.txt, and linked from the batch concept and the CLI performance section.
    const ru = prefix ? '/ru' : '';
    assert.ok(read(s.out, 'sitemap-0.xml').includes(`<loc>https://openflange.dev${ru}/benchmarks/batch/</loc>`), `${lang}: sitemap`);
    assert.ok(read(s.out, `${prefix}llms.txt`).includes(`(https://openflange.dev${ru}/benchmarks/batch/)`), `${lang}: llms.txt`);
    for (const rel of ['concepts/batch/index.html', 'cli/index.html']) assert.ok(read(s.out, `${prefix}${rel}`).includes(`href="${ru}/benchmarks/batch/"`), `${lang}: ${rel} links the benchmark page`);
    assert.equal(canonical(html), `https://openflange.dev${ru}/benchmarks/batch/`);
    assert.match(html, new RegExp(`<html lang="${lang}"`));
  }
  // No throughput number leaks to other pages as a claim.
  assert.doesNotMatch(stripTags(read(s.out, 'cli/index.html')), /230,000|records\/s/);
});

test('benchmark page without results: honest empty state, noindex, not in the sitemap, llms.txt or any link', () => {
  const m = benchInFull || process.env.BENCH_RESULTS ? build(site, 'bench-missing', { BENCH_RESULTS: path.join(site, 'test/fixtures/does-not-exist.json') }) : b;
  assert.equal(m.status, 0, m.log.slice(-3000));
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const d = dict[lang].bench.empty;
    const html = read(m.out, `${prefix}benchmarks/batch/index.html`);
    assert.match(html, /data-bench-state="empty"/);
    assert.match(html, /<meta name="robots" content="noindex"/, `${lang}: noindex`);
    assert.ok(html.includes(d.calloutTitle) && html.includes(d.whatH), `${lang}: says that results are not published`);
    assert.ok(html.includes('href="https://github.com/openflange/openflange-go/blob/main/benchmarks/batch/README.md"'), `${lang}: reproduction link`);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    assert.doesNotMatch(main, /<svg class="bench-svg"|<table/, `${lang}: no chart and no table`);
    assert.doesNotMatch(stripTags(main), /\d{2,}/, `${lang}: no numbers at all on the empty page`);
    assert.doesNotMatch(read(m.out, `${prefix}llms.txt`), /benchmarks/, `${lang}: llms.txt`);
  }
  assert.doesNotMatch(read(m.out, 'sitemap-0.xml'), /benchmarks/);
  assert.deepEqual(benchLinks(m.out), [], 'no page links to the unpublished benchmark page');
});

test('benchmark page tolerates a results file without optional fields, with unknown fields and with unusable cells', () => {
  const m = build(site, 'bench-minimal', { BENCH_RESULTS: fixture('bench-results.minimal.synthetic.json') });
  assert.equal(m.status, 0, m.log.slice(-3000));
  for (const prefix of ['', 'ru/']) {
    const html = read(m.out, `${prefix}benchmarks/batch/index.html`);
    const d = dict[prefix ? 'ru' : 'en'].bench;
    assert.match(html, /data-bench-state="published"/);
    const table = /<table class="bench-table"[\s\S]*?<\/table>/.exec(html)[0];
    assert.equal((table.match(/<tr>/g) ?? []).length - 1, 4, 'four usable cells; the others are skipped');
    for (const k of ['min', 'max', 'rss', 'n', 'runs']) assert.ok(!table.includes(`>${d.table[k]}<`), `column ${k} must be absent`);
    assert.doesNotMatch(html, /class="bench-whisker" d=/, 'no whiskers without min and max');
    assert.ok(html.includes(stripTags(d.read.noSpread)), 'says that variance is not shown');
    assert.ok(html.includes(d.table.skipped.replace('{n}', '4')), 'counts the skipped cells');
    // Strings from the file are escaped, and a commit that is not a hash is shown but not linked.
    assert.doesNotMatch(html, /<script>alert|>\s*<b>Node<\/b>/); // in text; inside an attribute value "<" is inert
    assert.ok(html.includes('&lt;b&gt;Node&lt;/b&gt;') && html.includes('&lt;script&gt;alert(1)&lt;/script&gt; CPU'));
    assert.ok(html.includes('<code>not-a-sha</code>') && !html.includes('/commit/not-a-sha'));
    assert.equal((html.match(/<figure class="bench-panel"/g) ?? []).length, 2);
  }
});

test('benchmark results: unparseable JSON fails the build; the synthetic fixture cannot reach a normal build', async () => {
  const bad = path.join(site, '.test-dist', 'bad-results.json');
  fs.mkdirSync(path.dirname(bad), { recursive: true });
  fs.writeFileSync(bad, '{"cells": [');
  const r = build(site, 'bench-bad', { BENCH_RESULTS: bad });
  assert.notEqual(r.status, 0, 'a results file that is not JSON must fail the build');
  assert.match(r.log, /is not valid JSON/);
  fs.rmSync(bad);
  // No source file, config or script names the fixture; only this test file does.
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const f of [...walk(path.join(site, 'src')), path.join(site, 'astro.config.mjs'), path.join(site, 'package.json')]) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /fixtures\/|\.synthetic\.json/, f);
  assert.equal(synthetic.synthetic, true);
  assert.match(synthetic.$comment, /SYNTHETIC/);
  const { normalize } = await import('../src/lib/bench.mjs');
  assert.equal(normalize(synthetic).synthetic, true);
  for (const junk of [null, 3, 'x', [], {}, { cells: 'no' }, { cells: [{ runtime: 'A', medianRecordsPerSec: Infinity }] }, { cells: [{ runtime: 'A', mode: 'lines', maxItems: 0, medianRecordsPerSec: 5 }] }])
    assert.equal(normalize(junk).published, false, JSON.stringify(junk));
});
