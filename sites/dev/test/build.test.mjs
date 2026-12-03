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
    if (bare(rel) === '404.html') continue;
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
    for (const l of links) { assert.match(l, re, l); assert.ok(has(b.out, `${l.slice(1)}index.html`), l); }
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

test('DataTug card and canvas illustration in both languages; TugQL example is framed as proposed', () => {
  for (const [lang, prefix] of [['en', ''], ['ru', 'ru/']]) {
    const q = read(b.out, `${prefix}quickstart/index.html`);
    assert.ok(q.includes(dict[lang].quickstart.toc.visual), `${lang}: designer card heading`);
    assert.match(q, /href="https:\/\/datatug\.io\/"/);
    assert.match(q, new RegExp(`data-status="${availability.tools['datatug-designer'].status}"`));
    assert.ok(q.indexOf('id="visual"') > q.indexOf('id="lock"'), `${lang}: the designer card comes after the CLI steps`);
    for (const page of [q, read(b.out, `${prefix}index.html`)]) assert.ok(page.includes(ui[lang].diagram.email.canvasCaption), `${lang}: canvas sketch caption`);
    const tq = read(b.out, `${prefix}examples/tugql-query/index.html`);
    assert.ok(tq.includes(`>${ui[lang].availability.custom['proposed-in-development']}</span>`), `${lang}: TugQL pill`);
    assert.ok(tq.includes(dict[lang].examples['tugql-query'].title));
    assert.match(tq, lang === 'ru' ? /<strong>предложено<\/strong>/ : /<strong>proposed<\/strong>/);
    assert.match(tq, new RegExp(`href="https://openflange\\.org${prefix ? '/ru' : ''}/rfcs/"`));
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
