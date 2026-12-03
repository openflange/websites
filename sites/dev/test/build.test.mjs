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
    if (availability.tools.cli.status === 'available') {
      // The CLI and SDK exist in source: the pill says so (label from the data file), the install command is shown,
      // and no page still claims the CLI is unreleased or that there is nothing to download.
      const pill = `>${a.custom[availability.tools.cli.label]}</span>`;
      assert.match(a.custom[availability.tools.cli.label], lang === 'ru' ? /из исходного кода/ : /from source/);
      const stale = lang === 'ru'
        ? /CLI ещё не выпущен|CLI и SDK: в разработке|CLI openflange: в разработке|Скачать пока нечего|Ни одна версия не отмечена тегом и не опубликована/
        : /CLI is not released|CLI and SDK: in development|openflange CLI: in development|nothing to download today|Not released yet|No version has been tagged or published/;
      const noRelease = lang === 'ru' ? /(Версионных|версионных) выпусков[^.]*(пока нет|нет)/ : /no tagged release|no tagged releases/i;
      for (const rel of ['index.html', 'quickstart/index.html', 'cli/index.html', 'sdk/go/index.html']) {
        const page = read(b.out, `${prefix}${rel}`);
        const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
        assert.ok(main.includes(pill), `${lang} ${rel}: "available from source" pill`);
        assert.doesNotMatch(main, stale, `${lang} ${rel}: still claims the CLI is unreleased`);
        assert.match(main.replace(/<[^>]+>/g, ''), noRelease, `${lang} ${rel}: must say plainly there is no tagged release`);
      }
      for (const rel of ['index.html', 'quickstart/index.html', 'cli/index.html'])
        assert.ok(read(b.out, `${prefix}${rel}`).replace(/<[^>]+>/g, '').includes('go install github.com/openflange/openflange-go/cmd/openflange@main'), `${lang} ${rel}: install command`);
      const meta = /<meta name="description" content="([^"]*)"/.exec(read(b.out, `${prefix}quickstart/index.html`))[1];
      assert.match(meta, /go install/);
      const llms = read(b.out, `${prefix}llms.txt`);
      assert.match(llms, /go install github\.com\/openflange\/openflange-go\/cmd\/openflange@main/);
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

/* ------------------------------------------------------------------ real commands and output */
test('example commands are quoted verbatim from the openflange-go READMEs (when the repository is checked out next to this one)', async () => {
  const go = path.resolve(site, '../../../openflange-go');
  const { EXAMPLES } = await import('../src/content/examples.mjs');
  assert.deepEqual(EXAMPLES.map((e) => e.slug).sort(), Object.keys(availability.examples).sort(), 'examples.mjs and availability.json list the same slugs');
  for (const e of EXAMPLES) {
    const entry = availability.examples[e.slug];
    // Available means: there is a directory in the repository to point at. A proposal has none.
    assert.equal(Boolean(e.repo), entry.status === 'available', `${e.slug}: repo link and status disagree`);
    if (entry.status === 'available') assert.equal(entry.label, 'available-from-source', `${e.slug}: nothing is a tagged release yet`);
  }
  if (!fs.existsSync(path.join(go, 'examples/README.md'))) return; // CI without the sibling repository: nothing to compare against
  const norm = (x) => x.replace(/\s+/g, ' ');
  let compared = 0;
  for (const e of EXAMPLES.filter((x) => x.repo)) {
    const readme = path.join(go, e.repo, 'README.md');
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
  assert.ok(compared >= 15, `only ${compared} comparisons`);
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

test('performance statements name the machine and link the performance document; batch mode is not presented as usable', () => {
  const perf = 'https://github.com/openflange/openflange-go/blob/main/docs/performance.md';
  for (const rel of htmlFiles(b.out)) {
    const html = read(b.out, rel);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    if (!/20\s?(ms|мс)/.test(main)) continue;
    assert.ok(main.includes(`href="${perf}"`), `${rel}: speed statement without a link to the measurements`);
    assert.match(main, /AMD EPYC 9655P/, `${rel}: speed statement without the machine`);
    assert.doesNotMatch(main, /records\/s|записей\/с|faster than|быстрее, чем [A-Z]/, `${rel}: benchmark numbers used as marketing`);
  }
  assert.ok(read(b.out, 'cli/index.html').includes(perf) && read(b.out, 'ru/cli/index.html').includes(perf));
  for (const [rel, re] of [['cli/index.html', /RFC 0003 and in development; it is not available yet/], ['ru/cli/index.html', /RFC 0003 и находится в разработке; пока он недоступен/], ['concepts/streams/index.html', /RFC 0003<\/a> and in development\. It is not usable yet/], ['ru/concepts/streams/index.html', /Пользоваться им пока нельзя/]])
    assert.match(read(b.out, rel), re, rel);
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
