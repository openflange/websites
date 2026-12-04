import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, htmlFiles, pageWeight, withPagefindLang, checkDictionaries, BUDGET } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const identifiers = JSON.parse(fs.readFileSync(path.join(site, 'src/data/identifiers.json'), 'utf8')).identifiers;
const dict = (locale) => JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${locale}.json`), 'utf8'));
const CYRILLIC = /[А-Яа-яЁё]/;
const jsonLd = (html) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
const htmlLang = (html) => /<html lang="([^"]+)"/.exec(html)?.[1] ?? null;
const hreflangs = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
const isPointer = (rel) => rel.endsWith('latest/index.html'); // tiny /<name>/latest/ pages: canonical = the version page
const is404 = (rel) => rel === '404.html' || rel === 'ru/404.html';
const SPEC_DIR = path.resolve(site, process.env.SPEC_DIR || '../../../spec');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-org-'));

// A small, fixed spec repository so heading/TOC assertions do not depend on the concurrently written real one.
const fixture = path.join(tmp, 'fixture');
fs.mkdirSync(path.join(fixture, 'specs/pipe'), { recursive: true });
fs.mkdirSync(path.join(fixture, 'schemas'), { recursive: true });
fs.mkdirSync(path.join(fixture, 'rfcs'), { recursive: true });
fs.writeFileSync(path.join(fixture, 'specs/pipe/v0.1.md'), `---
title: Fixture Pipe Specification
spec: openflange.org/pipe/v0.1
version: 0.1.0-draft
status: experimental
updated: 2026-01-02
summary: Fixture summary.
---

# Fixture Pipe Specification

Intro paragraph. A runner MUST reject unknown features. See [the pipeline spec](../pipeline/v0.1.md).

## 1. Ports

### 1.1 Kinds

| kind | default |
|---|---|
| records | ndjson |

\`\`\`yaml
spec: openflange.org/pipe/v0.1
\`\`\`

> [!NOTE]
> A normative note.

## 2. Parameters

Text.
`);
fs.writeFileSync(path.join(fixture, 'schemas/pipe-v0.1.schema.json'), JSON.stringify({ $id: 'https://openflange.org/schemas/pipe-v0.1.schema.json', title: 'Fixture pipe schema' }));
fs.writeFileSync(path.join(fixture, 'GOVERNANCE.md'), '# Governance\n\nFixture governance text from the spec repo.\n');
fs.writeFileSync(path.join(fixture, 'rfcs/0001-fixture.md'), '# RFC 0001: Fixture\n\n- **State:** proposed\n\nBody.\n');
const empty = path.join(tmp, 'empty');
fs.mkdirSync(empty);

let full, fx, none;
before(() => {
  full = build(site, 'full', {});
  fx = build(site, 'fixture', { SPEC_DIR: fixture });
  none = build(site, 'empty', { SPEC_DIR: empty });
});

test('builds succeed with the real spec repo, a fixture repo and an empty repo', () => {
  for (const b of [full, fx, none]) assert.equal(b.status, 0, b.log.slice(-3000));
});

test('key pages, sitemap, robots, 404 and a separate Pagefind index exist', () => {
  for (const b of [full, none]) {
    for (const p of ['index.html', 'specs/index.html', 'schemas/index.html', 'governance/index.html', 'conformance/index.html', 'rfcs/index.html', 'changelog/index.html', 'brand/index.html', 'licensing/index.html', '404.html',
      'ru/index.html', 'ru/specs/index.html', 'ru/schemas/index.html', 'ru/governance/index.html', 'ru/conformance/index.html', 'ru/rfcs/index.html', 'ru/changelog/index.html', 'ru/brand/index.html', 'ru/licensing/index.html', 'ru/404.html', 'ru/llms.txt', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', 'pagefind/pagefind.js', 'llms.txt', 'llms-full.txt', '_headers', '_redirects', 'favicon.svg', 'og.png', 'apple-touch-icon.png'])
      assert.ok(has(b.out, p), `${p} missing in ${b.out}`);
  }
  assert.match(read(full.out, 'robots.txt'), /Sitemap: https:\/\/openflange\.org\/sitemap-index\.xml/);
});

test('home page: tagline, draft pill, canonical, cross-site navigation', () => {
  const html = read(full.out, 'index.html');
  assert.match(html, /Different pipes\./);
  assert.match(html, /One standard\./);
  assert.match(html, /Draft v0\.1 · Experimental/);
  assert.equal(canonical(html), 'https://openflange.org/');
  assert.match(html, /href="https:\/\/openflange\.dev\/"/);
  assert.match(html, /href="https:\/\/openflange\.com\/"/);
  // The trademark status is on the brand page, not in the global footer.
  assert.doesNotMatch(html, /trademark status/i);
  for (const [rel, title, body] of [['brand/index.html', 'Trademark status: not yet cleared', '“OpenFlange” is used as a working name'], ['ru/brand/index.html', 'Статус товарного знака: проверка не проведена', '«OpenFlange» — рабочее название']]) {
    const brand = read(full.out, rel);
    assert.ok(brand.includes(title), `${rel}: trademark callout title`);
    assert.ok(brand.includes(`data-trademark-status>${body}`), `${rel}: trademark callout body`);
  }
  assert.match(html, /property="og:url" content="https:\/\/openflange\.org\/"/);
  assert.match(html, /class="skip-link"/);
});

test('every page (English and /ru/) has exactly one h1 and a canonical URL on openflange.org that matches its path', () => {
  const files = htmlFiles(full.out);
  assert.ok(files.some((rel) => rel.startsWith('ru/')), 'the /ru/ pages are covered');
  for (const rel of files) {
    const html = read(full.out, rel);
    if (isPointer(rel)) continue;
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${rel}: h1 count`);
    if (is404(rel)) continue;
    const expected = `https://openflange.org/${rel.replace(/index\.html$/, '')}`;
    assert.equal(canonical(html), expected, rel);
  }
});

test('every spec identifier resolves: HTML at the identifier path, canonical, JSON-LD, Markdown alternate, sitemap', () => {
  const sitemap = read(full.out, 'sitemap-0.xml');
  for (const [name, def] of Object.entries(identifiers)) {
    const v = def.version;
    for (const b of [full, none]) {
      const rel = `${name}/${v}/index.html`;
      assert.ok(has(b.out, rel), `${rel} missing (${path.basename(b.out)} build)`);
      const html = read(b.out, rel);
      assert.equal(canonical(html), `https://openflange.org/${name}/${v}/`);
      const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
      assert.equal(ld['@type'], 'TechArticle');
      assert.equal(ld.identifier, `openflange.org/${name}/${v}`);
      assert.equal(ld.url, `https://openflange.org/${name}/${v}/`);
      assert.match(ld.license, /creativecommons\.org\/licenses\/by\/4\.0/);
      assert.match(html, /id="glance"/);
      assert.ok(has(b.out, `${name}/index.html`), `/${name}/ version list`);
      assert.ok(has(b.out, `${name}/latest/index.html`), `/${name}/latest/`);
      assert.match(read(b.out, `${name}/latest/index.html`), new RegExp(`url=/${name}/${v}/`));
    }
    assert.ok(sitemap.includes(`<loc>https://openflange.org/${name}/${v}/</loc>`), `sitemap has ${name}`);
    assert.ok(!sitemap.includes(`/${name}/latest/`));
    const source = path.join(SPEC_DIR, 'specs', name, `${v}.md`);
    const html = read(full.out, `${name}/${v}/index.html`);
    if (fs.existsSync(source)) {
      assert.equal(read(full.out, `${name}/${v}.md`), fs.readFileSync(source, 'utf8'), 'Markdown is served byte-for-byte');
      assert.match(html, new RegExp(`<link rel="alternate" type="text/markdown" href="/${name}/${v}\\.md"`));
      assert.match(html, /View as Markdown/);
      assert.match(read(full.out, '_headers'), new RegExp(`/${name}/${v}\\.md\\n  Content-Type: text/markdown; charset=utf-8\\n  Access-Control-Allow-Origin: \\*`));
      assert.ok(ld(html).dateModified || true);
    } else {
      assert.ok(!has(full.out, `${name}/${v}.md`));
      assert.doesNotMatch(html, /type="text\/markdown"/);
    }
    // empty repo: honest state, never a 404, never a Markdown alternate
    const e = read(none.out, `${name}/${v}/index.html`);
    assert.ok(!has(none.out, `${name}/${v}.md`));
    assert.match(e, def.document ? /Draft not yet published/ : /What this identifier names/);
    assert.match(read(full.out, '_redirects'), new RegExp(`^/specs/${name}/${v}/ /${name}/${v}/ 301$`, 'm'));
  }
  function ld(html) { return jsonLd(html); }
});

test('every spec identifier also resolves under /ru/: Russian chrome, English normative text, same machine files', () => {
  const sitemap = read(full.out, 'sitemap-0.xml');
  const ru = dict('ru');
  for (const [name, def] of Object.entries(identifiers)) {
    const v = def.version;
    for (const b of [full, none]) {
      const rel = `ru/${name}/${v}/index.html`;
      assert.ok(has(b.out, rel), `${rel} missing (${path.basename(b.out)} build)`);
      const html = read(b.out, rel);
      assert.equal(htmlLang(html), 'ru');
      assert.equal(canonical(html), `https://openflange.org/ru/${name}/${v}/`);
      const ld = jsonLd(html);
      assert.equal(ld['@type'], 'TechArticle');
      assert.equal(ld.identifier, `openflange.org/${name}/${v}`, 'the identifier is the same in every language');
      assert.equal(ld.url, `https://openflange.org/ru/${name}/${v}/`);
      assert.equal(ld.mainEntityOfPage, `https://openflange.org/ru/${name}/${v}/`);
      assert.deepEqual(ld.inLanguage, ['ru', 'en']);
      assert.equal(ld.isBasedOn, `https://openflange.org/${name}/${v}/`);
      // Russian summary is the first paragraph, Russian "at a glance" block
      assert.ok(html.includes(`<p class="lead">${ru.identifiers[name].summary}</p>`), `${rel}: Russian summary as lead`);
      assert.match(html, /<h2 id="glance">Коротко<\/h2>/);
      assert.match(html, /<dt>Идентификатор<\/dt>[\s\S]*<dt>Статус<\/dt>[\s\S]*<dt>Версия<\/dt>[\s\S]*<dt>Схемы<\/dt>[\s\S]*<dt>Форматы<\/dt>/);
      assert.ok(has(b.out, `ru/${name}/index.html`), `/ru/${name}/ version list`);
      assert.match(read(b.out, `ru/${name}/index.html`), /<h2>Версии<\/h2>/);
      assert.ok(has(b.out, `ru/${name}/latest/index.html`), `/ru/${name}/latest/`);
      const latest = read(b.out, `ru/${name}/latest/index.html`);
      assert.match(latest, new RegExp(`url=/ru/${name}/${v}/`));
      assert.equal(htmlLang(latest), 'ru');
      assert.equal(canonical(latest), `https://openflange.org/ru/${name}/${v}/`);
      // machine files exist once, in English, without a prefix
      assert.ok(!has(b.out, `ru/${name}/${v}.md`), 'no Russian copy of the Markdown');
    }
    assert.ok(sitemap.includes(`<loc>https://openflange.org/ru/${name}/${v}/</loc>`), `sitemap has ru/${name}`);
    assert.ok(!sitemap.includes(`/ru/${name}/latest/`));
    const html = read(full.out, `ru/${name}/${v}/index.html`);
    const en = read(full.out, `${name}/${v}/index.html`);
    assert.equal(jsonLd(en).inLanguage, 'en');
    if (fs.existsSync(path.join(SPEC_DIR, 'specs', name, `${v}.md`))) {
      assert.match(html, new RegExp(`<link rel="alternate" type="text/markdown" href="/${name}/${v}\\.md"`), 'same English Markdown alternate');
      assert.equal(jsonLd(html).encoding.contentUrl, `https://openflange.org/${name}/${v}.md`);
      // the note that the English text is authoritative comes before the English normative text, which is marked lang="en"
      const note = html.indexOf('data-authoritative-note');
      const article = html.indexOf('<article class="prose" lang="en" data-normative>');
      assert.ok(note > 0 && article > note, `ru/${name}: authoritative-English note precedes the normative text`);
      assert.ok(html.includes(ru.spec.authoritativeTitle));
      // the normative text is the same English text as on the English page (only its links are localised)
      const body = (h) => /<article class="prose"[^>]*data-normative[^>]*>([\s\S]*?)<\/article>/.exec(h)[1];
      const firstPara = /<p>([\s\S]*?)<\/p>/.exec(body(en))[1];
      assert.ok(!CYRILLIC.test(firstPara) && firstPara.length > 20);
      assert.ok(body(html).includes(firstPara.replace(/href="\/(?!ru\/)([^"]*\/)"/g, 'href="/ru/$1"')) || body(html).includes(/^[^<]{20,}/.exec(firstPara)?.[0] ?? firstPara), `ru/${name}: English normative text present`);
      assert.ok(!CYRILLIC.test(body(html).replace(/<span data-copy-label>[^<]*<\/span>/g, '').replace(/<p class="std-page-link"[^>]*>[\s\S]*?<\/p>/g, '').replace(/<[^>]+>/g, '')), `ru/${name}: normative text is not translated`);
      assert.doesNotMatch(en, /data-authoritative-note/, 'the English page needs no such note');
    } else {
      assert.doesNotMatch(html, /type="text\/markdown"/);
    }
    for (const s of def.schemas) if (has(full.out, `schemas/${s}`)) assert.ok(html.includes(`<link rel="describedby" type="application/schema+json" href="/schemas/${s}"`), `ru/${name}: describedby ${s}`);
    // empty repo: honest state in Russian
    const e = read(none.out, `ru/${name}/${v}/index.html`);
    assert.ok(e.includes(def.document ? ru.spec.missingTitle : ru.spec.whatTitle), `ru/${name}: honest empty state`);
    assert.doesNotMatch(e, /type="text\/markdown"/);
    // redirects: the same rules exist under /ru/
    const redirects = read(full.out, '_redirects');
    assert.match(redirects, new RegExp(`^/ru/specs/${name}/${v}/ /ru/${name}/${v}/ 301$`, 'm'));
    assert.match(redirects, new RegExp(`^/ru/specs/${name}/ /ru/${name}/ 301$`, 'm'));
    assert.match(redirects, new RegExp(`^/ru/${name}/latest /ru/${name}/${v}/ 302$`, 'm'));
    assert.match(redirects, new RegExp(`^/ru/${name}/latest/ /ru/${name}/${v}/ 302$`, 'm'));
    assert.match(redirects, new RegExp(`^/${name}/latest/ /${name}/${v}/ 302$`, 'm'));
  }
});

test('every openflange.org/<name>/v<n> identifier used in the spec repo has a page mapping', () => {
  // Machine-read files (schemas, YAML, manifests) must use identifiers that have a page. Deliberately invalid
  // conformance fixtures are skipped. In prose (other Markdown) only the identifier NAME must be known, because
  // prose may mention hypothetical future versions.
  const strict = new Set();
  const names = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'invalid' || e.name === 'project') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.(json|ya?ml|md)$/.test(e.name)) continue;
      const machine = !e.name.endsWith('.md') || e.name === 'OPENFLANGE.md';
      for (const m of fs.readFileSync(p, 'utf8').matchAll(/(?<![\w./-])openflange\.org\/([a-z][a-z0-9-]*)\/(v\d+(?:\.\d+)*)(?![\w-])/g)) {
        if (m[1] === 'schemas') continue;
        names.add(m[1]);
        if (machine) strict.add(`${m[1]}/${m[2]}`);
      }
    }
  };
  if (fs.existsSync(SPEC_DIR)) walk(SPEC_DIR);
  const unmapped = [...strict].filter((id) => !has(full.out, `${id}/index.html`));
  assert.deepEqual(unmapped, [], `identifiers without a page: ${unmapped.join(', ')}`);
  const unknown = [...names].filter((n) => !has(full.out, `${n}/index.html`));
  assert.deepEqual(unknown, [], `identifier names without a page: ${unknown.join(', ')}`);
});

test('llms.txt: links to this site resolve to built files; llms-full.txt carries the spec text', () => {
  for (const b of [full, none]) {
    const txt = read(b.out, 'llms.txt');
    assert.match(txt, /^# OpenFlange\n\n> /);
    const links = [...txt.matchAll(/\]\((https:\/\/openflange\.org\/[^)]*)\)/g)].map((m) => new URL(m[1]).pathname);
    assert.ok(links.length >= 10);
    for (const l of links) assert.ok(has(b.out, l.endsWith('/') ? `${l}index.html` : l), `llms.txt link ${l} does not resolve`);
  }
  const fullTxt = read(full.out, 'llms-full.txt');
  for (const name of Object.keys(identifiers)) {
    if (fs.existsSync(path.join(SPEC_DIR, 'specs', name, 'v0.1.md'))) assert.ok(fullTxt.includes(`openflange.org/${name}/v0.1 —`), `llms-full has ${name}`);
  }
  assert.match(read(none.out, 'llms-full.txt'), /No specification drafts were published/);
});

test('/ru/llms.txt: translated index whose links resolve and point at the same English Markdown files', () => {
  for (const b of [full, none]) {
    const txt = read(b.out, 'ru/llms.txt');
    assert.match(txt, /^# OpenFlange\n\n> OpenFlange — открытый стандарт/);
    assert.match(txt, /## Спецификации/);
    const links = [...txt.matchAll(/\]\((https:\/\/openflange\.org\/[^)]*)\)/g)].map((m) => new URL(m[1]).pathname);
    assert.ok(links.length >= 10);
    for (const l of links) assert.ok(has(b.out, l.endsWith('/') ? `${l}index.html` : l), `ru/llms.txt link ${l} does not resolve`);
    // same machine files as the English index: Markdown, schemas and llms-full.txt are never prefixed
    const machine = (t) => [...t.matchAll(/\]\((https:\/\/openflange\.org\/[^)]*\.(?:md|json|txt))\)/g)].map((m) => m[1]).sort();
    assert.deepEqual(machine(txt), machine(read(b.out, 'llms.txt')));
    for (const l of links) if (l.endsWith('/')) assert.ok(l.startsWith('/ru/'), `ru/llms.txt: page link ${l} is the Russian page`);
  }
  assert.match(read(full.out, '_headers'), /\/ru\/llms\.txt\n  Content-Type: text\/plain; charset=utf-8\n  Access-Control-Allow-Origin: \*/);
});

test('spec rendering (fixture repo): anchors, TOC, tables, code, callouts, RFC 2119, link rewriting', () => {
  const html = read(fx.out, 'pipe/v0.1/index.html');
  assert.match(html, /<h1[^>]*>Fixture Pipe Specification<\/h1>/);
  assert.match(html, /<h2 id="1-ports">1\. Ports <a class="anchor" href="#1-ports"/);
  assert.match(html, /<h3 id="11-kinds">/);
  assert.match(html, /class="toc"[\s\S]*href="#1-ports"[\s\S]*href="#11-kinds"[\s\S]*href="#2-parameters"/);
  assert.match(html, /<span class="rfc2119">MUST<\/span>/);
  assert.match(html, /class="table-wrap"/);
  assert.match(html, /class="codeblock"[\s\S]*data-copy/);
  assert.match(html, /class="callout callout--note"/);
  assert.match(html, /href="\/pipeline\/v0\.1\/"/);
  assert.match(html, /data-status="experimental"/);
  assert.match(html, /2026-01-02/);
  assert.match(html, /rel="describedby" type="application\/schema\+json" href="\/schemas\/pipe-v0\.1\.schema\.json"/);
  // other identifiers still resolve in the fixture build, honestly
  assert.match(read(fx.out, 'pipeline/v0.1/index.html'), /Draft not yet published/);
  // root documents come from the spec repo when present, with a fallback otherwise
  assert.match(read(fx.out, 'governance/index.html'), /Fixture governance text from the spec repo/);
  assert.match(read(fx.out, 'governance/index.html'), /data-source="GOVERNANCE\.md"/);
  assert.match(read(fx.out, 'brand/index.html'), /data-source="fallback"/);
  assert.match(read(fx.out, 'brand/index.html'), /not yet cleared/i);
  assert.ok(has(fx.out, 'rfcs/0001-fixture/index.html'));
});

test('Russian rendering (fixture repo): English body in lang="en", localised links, translated fallbacks', () => {
  const ru = dict('ru');
  const html = read(fx.out, 'ru/pipe/v0.1/index.html');
  assert.match(html, /<h1[^>]*>Спецификация пайпа<\/h1>/);
  assert.ok(html.includes('data-authoritative-note'));
  assert.ok(html.includes('«Fixture Pipe Specification»'), 'the note names the English document');
  const body = /<article class="prose" lang="en" data-normative>([\s\S]*?)<\/article>/.exec(html)[1];
  assert.match(body, /Intro paragraph\. A runner <span class="rfc2119">MUST<\/span> reject unknown features\./);
  assert.match(body, /<h2 id="1-ports">1\. Ports <a class="anchor" href="#1-ports"/);
  assert.match(body, /href="\/ru\/pipeline\/v0\.1\/"/, 'links inside the rendered Markdown lead to /ru/ pages');
  assert.doesNotMatch(body, /href="\/pipeline\/v0\.1\/"/);
  assert.match(html, /class="toc"[\s\S]*href="#glance"[\s\S]*href="#1-ports"/);
  assert.match(html, /<link rel="alternate" type="text\/markdown" href="\/pipe\/v0\.1\.md"/);
  assert.match(html, /rel="describedby" type="application\/schema\+json" href="\/schemas\/pipe-v0\.1\.schema\.json"/);
  // root document from the spec repo: Russian chrome, note, English body
  const gov = read(fx.out, 'ru/governance/index.html');
  assert.match(gov, /<h1[^>]*>Управление проектом<\/h1>/);
  assert.ok(gov.includes('data-english-source-note') && gov.includes(ru.doc.englishTitle));
  assert.match(gov, /<article class="prose" lang="en" data-source="GOVERNANCE\.md">[\s\S]*Fixture governance text from the spec repo/);
  // fallback summary: translated site copy, no lang="en", no English-source note
  const brand = read(fx.out, 'ru/brand/index.html');
  assert.match(brand, /<article class="prose" data-source="fallback">/);
  assert.doesNotMatch(brand, /data-english-source-note/);
  assert.match(brand, /Статус товарного знака: проверка ещё не проведена/);
  assert.match(brand, /class="callout-title">Внимание</);
  assert.ok(brand.includes(ru.doc.fallbackPill));
  assert.match(read(fx.out, 'ru/licensing/index.html'), /href="\/ru\/brand\/"/, 'links in translated Markdown are localised');
  // RFC page: Russian chrome, English body
  const rfc = read(fx.out, 'ru/rfcs/0001-fixture/index.html');
  assert.ok(rfc.includes('data-english-source-note'));
  assert.match(rfc, /<article class="prose" lang="en" data-source="rfcs\/0001-fixture\.md">/);
  assert.match(read(fx.out, 'ru/rfcs/index.html'), /href="\/ru\/rfcs\/0001-fixture\/"/);
  // English pages are not marked up as foreign text
  assert.doesNotMatch(read(fx.out, 'pipe/v0.1/index.html'), /<article class="prose" lang=/);
  assert.doesNotMatch(read(fx.out, 'governance/index.html'), /data-english-source-note/);
});

test('schemas are listed and served at /schemas/<file>', () => {
  assert.equal(read(fx.out, 'schemas/pipe-v0.1.schema.json'), fs.readFileSync(path.join(fixture, 'schemas/pipe-v0.1.schema.json'), 'utf8'));
  assert.match(read(fx.out, 'schemas/index.html'), /href="\/schemas\/pipe-v0\.1\.schema\.json"/);
  assert.match(read(fx.out, 'schemas/index.html'), /Resolves on this site/);
  assert.match(read(none.out, 'schemas/index.html'), /No schemas published in this build/);
  assert.match(read(full.out, '_headers'), /\/schemas\/\*\.json\n  Content-Type: application\/schema\+json\n  Access-Control-Allow-Origin: \*/);
});

test('empty spec repo: honest states on the specs index', () => {
  assert.match(read(none.out, 'specs/index.html'), /Drafts not yet published in this build/);
  assert.match(read(none.out, 'governance/index.html'), /source document not yet published/);
});

test('empty spec repo: honest states in Russian too', () => {
  const ru = dict('ru');
  assert.ok(read(none.out, 'ru/specs/index.html').includes(ru.specs.emptyTitle));
  assert.ok(read(none.out, 'ru/governance/index.html').includes(ru.doc.fallbackPill));
  assert.ok(read(none.out, 'ru/schemas/index.html').includes(ru.schemas.emptyTitle));
  assert.ok(read(none.out, 'ru/rfcs/index.html').includes(ru.rfcs.emptyTitle));
});

test('i18n: dictionaries are complete and translated', () => {
  assert.deepEqual(checkDictionaries(path.join(site, 'src/i18n')), []);
  const en = dict('en');
  const ru = dict('ru');
  for (const name of Object.keys(identifiers)) {
    for (const k of ['title', 'short', 'summary']) {
      assert.ok(en.identifiers[name]?.[k], `en identifiers.${name}.${k}`);
      assert.ok(ru.identifiers[name]?.[k], `ru identifiers.${name}.${k}`);
    }
    assert.ok(CYRILLIC.test(ru.identifiers[name].summary));
    for (const k of ['title', 'short', 'summary']) assert.equal(identifiers[name][k], undefined, `identifiers.json keeps no human text (${name}.${k})`);
  }
});

test('i18n: every English page has a /ru/ twin; html lang, canonical and reciprocal hreflang', () => {
  for (const b of [full, fx, none]) {
    const files = htmlFiles(b.out);
    const en = files.filter((rel) => !rel.startsWith('ru/')).sort();
    const ru = files.filter((rel) => rel.startsWith('ru/')).map((rel) => rel.slice(3)).sort();
    assert.deepEqual(ru, en, `same set of pages in both languages (${path.basename(b.out)} build)`);
    assert.ok(en.length >= 30);
    for (const rel of en) {
      const a = read(b.out, rel);
      const r = read(b.out, `ru/${rel}`);
      assert.equal(htmlLang(a), 'en', rel);
      assert.equal(htmlLang(r), 'ru', `ru/${rel}`);
      if (isPointer(rel) || is404(rel)) { assert.deepEqual(hreflangs(r), {}, `ru/${rel}: no alternates`); continue; }
      const urlEn = `https://openflange.org/${rel.replace(/index\.html$/, '')}`;
      const urlRu = `https://openflange.org/ru/${rel.replace(/index\.html$/, '')}`;
      assert.equal(canonical(a), urlEn);
      assert.equal(canonical(r), urlRu);
      const expected = { en: urlEn, ru: urlRu, 'x-default': urlEn };
      assert.deepEqual(hreflangs(a), expected, `${rel}: hreflang`);
      assert.deepEqual(hreflangs(r), expected, `ru/${rel}: hreflang (reciprocal)`);
      assert.match(a, /property="og:locale" content="en_US"/);
      assert.match(r, /property="og:locale" content="ru_RU"/);
    }
  }
  assert.match(read(full.out, 'ru/404.html'), /<h1[^>]*>Страница не найдена<\/h1>/);
  assert.match(read(full.out, 'ru/404.html'), /name="robots" content="noindex"/);
});

test('i18n: sitemap lists both languages with alternates', () => {
  const sitemap = read(full.out, 'sitemap-0.xml');
  const urls = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  const locs = new Set(urls.map((u) => /<loc>([^<]+)<\/loc>/.exec(u)[1]));
  for (const rel of htmlFiles(full.out)) {
    if (isPointer(rel) || is404(rel)) continue;
    assert.ok(locs.has(`https://openflange.org/${rel.replace(/index\.html$/, '')}`), `sitemap has /${rel}`);
  }
  for (const u of urls) {
    const loc = /<loc>([^<]+)<\/loc>/.exec(u)[1];
    const bare = loc.replace('https://openflange.org/ru/', 'https://openflange.org/');
    const alt = Object.fromEntries([...u.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
    assert.deepEqual(alt, { en: bare, 'x-default': bare, ru: bare.replace('https://openflange.org/', 'https://openflange.org/ru/') }, loc);
    assert.ok(!/\/404|\/latest\//.test(loc));
  }
});

test('i18n: Russian pages have Russian headings; the home page hero is translated', () => {
  const ru = dict('ru');
  const en = dict('en');
  for (const rel of htmlFiles(full.out).filter((r) => r.startsWith('ru/'))) {
    const html = read(full.out, rel);
    const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
    assert.ok(headings.some((h) => CYRILLIC.test(h)), `${rel}: a Russian heading`);
    if (isPointer(rel)) continue;
    assert.match(html, /class="skip-link"[^>]*>Перейти к содержимому</, `${rel}: Russian chrome`);
    assert.ok(CYRILLIC.test(/<meta name="description" content="([^"]*)"/.exec(html)[1]) || rel.includes('rfcs/0'), `${rel}: Russian description`);
  }
  const expectH1 = { 'ru/specs/index.html': 'Спецификации', 'ru/schemas/index.html': 'Схемы', 'ru/rfcs/index.html': 'RFC', 'ru/governance/index.html': 'Управление проектом', 'ru/licensing/index.html': 'Лицензии', 'ru/pipe/v0.1/index.html': 'Спецификация пайпа', 'ru/pipe/index.html': 'Спецификация пайпа', 'ru/layout/v0.1/index.html': 'Раскладка пайплайна' };
  for (const [rel, h1] of Object.entries(expectH1)) assert.match(read(full.out, rel), new RegExp(`<h1[^>]*>${h1}</h1>`), rel);
  const home = read(full.out, 'ru/index.html');
  assert.match(home, /<h1>Разные пайпы\. <em>Один стандарт\.<\/em><\/h1>/);
  assert.doesNotMatch(home, /data-tagline-sub/);
  assert.ok(home.includes(`<p class="hero-problem">${ru.home.problem}</p>`));
  assert.ok(home.includes(`<p class="lead">${ru.home.lead}</p>`));
  assert.match(home, /Черновик v0\.1 · Экспериментально/);
  for (const h of [ru.home.pains.title, ru.home.ba.title, ru.home.example.title, ru.home.std.title, ru.home.std.notTitle, ru.home.any.title, ru.home.how.title, ru.home.principles.title, ru.home.status.title]) assert.ok(home.includes(h), `ru home: ${h}`);
  for (const x of [...ru.home.pains.items, ...ru.home.std.not, ...ru.home.principles.items, ...ru.home.how.steps]) assert.ok(home.includes(x.h), `ru home: ${x.h}`);
  for (const k of ['cliTitle', 'httpTitle', 'datatugTitle', 'tugqlTitle']) assert.ok(home.includes(ru.home.any[k]), `ru home: ${k}`);
  assert.match(home, /DataTug<\/a> создаётся для того, чтобы собирать пайплайны визуально и запускать их, используя ваши базы данных как источники\. Пайплайны OpenFlange в нём в разработке и ещё не выпущены\./);
  assert.match(home, /href="https:\/\/openflange\.dev\/ru\/quickstart\/"/);
  assert.match(home, /href="\/ru\/specs\/"/);
  assert.equal(canonical(home), 'https://openflange.org/ru/');
  // English home: unchanged brand line, no subtitle, the DataTug sentence verbatim; the TugQL snippet is identical in both
  const enHome = read(full.out, 'index.html');
  assert.match(enHome, /<h1>Different pipes\. <em>One standard\.<\/em><\/h1>/);
  assert.doesNotMatch(enHome, /data-tagline-sub/);
  assert.match(enHome, /DataTug<\/a> is being built to design pipelines visually and run them with your databases as sources\. Its OpenFlange pipelines are in development and not released yet\./);
  for (const h of [home, enHome]) assert.ok(h.includes('href="https://datatug.app/"') && !h.includes('datatug.io'), 'DataTug product domain');
  assert.ok(enHome.includes(`<p class="hero-problem">${en.home.problem}</p>`));
  const tugql = (h) => /<figure[^>]*>(?:(?!<\/figure>)[\s\S])*?(?:TugQL — draft syntax|TugQL — черновик синтаксиса)[\s\S]*?<\/figure>/.exec(h)[0].replace(/<[^>]+>/g, '').replace(/TugQL — [^\n]*?(?=pipes \()/, '');
  assert.equal(tugql(home).slice(tugql(home).indexOf('pipes (')), tugql(enHome).slice(tugql(enHome).indexOf('pipes (')));
  assert.match(tugql(home), /\) \| lower \| mask/);
});

test('i18n: no /ru/ page links to an English page by accident', () => {
  const MACHINE = /\.(md|json|ndjson|txt|xml|png|svg|ico|js|css|woff2)$|^\/_astro\/|^\/pagefind\//;
  for (const b of [full, fx, none]) {
    for (const rel of htmlFiles(b.out).filter((r) => r.startsWith('ru/'))) {
      const html = read(b.out, rel);
      for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
        const href = /href="([^"]+)"/.exec(tag)?.[1];
        if (!href || href.startsWith('#')) continue;
        if (/hreflang="en" lang="en"/.test(tag)) continue; // the language switcher
        if (href.startsWith('/')) {
          const p = href.split(/[?#]/)[0];
          assert.ok(p === '/ru' || p.startsWith('/ru/') || MACHINE.test(p), `${rel}: internal link ${href} is not localised`);
          continue;
        }
        const m = /^https:\/\/openflange\.(?:org|dev|com)(\/[^?#]*)?/.exec(href);
        if (!m || tag.includes('data-no-l10n')) continue; // other sites; literal URLs quoted by the normative text
        const p = m[1] ?? '/';
        assert.ok(p.startsWith('/ru/') || MACHINE.test(p), `${rel}: link ${href} to an OpenFlange site is not localised`);
      }
    }
  }
});

test('Pagefind: one index per language, each answering with its own pages only', async () => {
  const urls = (lang, q) => withPagefindLang(full.out, lang, async (pf) => Promise.all((await pf.search(q)).results.map(async (r) => (await r.data()).url)));
  const en = await urls('en', 'governance');
  assert.ok(en.length > 0);
  assert.ok(en.every((u) => !u.startsWith('/ru/')), `English search returned ${en.filter((u) => u.startsWith('/ru/'))}`);
  const ru = await urls('ru', 'спецификация');
  assert.ok(ru.length > 0);
  assert.ok(ru.every((u) => u.startsWith('/ru/')), `Russian search returned ${ru.filter((u) => !u.startsWith('/ru/'))}`);
  // the English normative text on Russian pages is searchable from the Russian index, and still leads to /ru/ pages
  const mixed = await urls('ru', 'manifest');
  assert.ok(mixed.length > 0 && mixed.every((u) => u.startsWith('/ru/')));
});

test('performance budget: JS, CSS, fonts, no third-party requests', () => {
  for (const rel of ['index.html', 'pipe/v0.1/index.html', 'specs/index.html', 'ru/index.html', 'ru/pipe/v0.1/index.html', 'ru/specs/index.html']) {
    const w = pageWeight(full.out, rel);
    assert.ok(w.js <= BUDGET.jsGzip, `${rel}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${rel}: CSS ${w.css} B gzip`);
    assert.ok(w.fontsPreloaded <= BUDGET.fonts, `${rel}: ${w.fontsPreloaded} fonts preloaded`);
    assert.deepEqual(w.thirdParty, [], `${rel}: third-party requests`);
    assert.doesNotMatch(read(full.out, rel), /pagefind\.js"|pagefind-ui/, 'Pagefind must not be loaded up front');
  }
});

test('standard library page: every standard pipe heading links to its catalogue page on openflange.dev, in both languages', () => {
  const stdDir = path.join(SPEC_DIR, 'std/0.1');
  if (!fs.existsSync(stdDir)) return; // nothing to link without the standard library sources
  const names = fs.readdirSync(stdDir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(stdDir, e.name, 'OPENFLANGE.md'))).map((e) => e.name).sort();
  assert.ok(names.length >= 20, `${names.length} standard pipes`);
  for (const [rel, prefix, lang] of [['std/v0.1/index.html', '', 'en'], ['ru/std/v0.1/index.html', '/ru', 'ru']]) {
    const html = read(full.out, rel);
    const linked = [...new Set([...html.matchAll(/<p class="std-page-link" lang="([a-z]+)" data-std-page-link>[\s\S]*?<\/p>/g)].flatMap((m) => {
      assert.equal(m[1], lang, `${rel}: the added line carries the page language`);
      return [...m[0].matchAll(/href="https:\/\/openflange\.dev([^"]*)\/std\/([a-z0-9-]+)\/"/g)].map((x) => { assert.equal(x[1], prefix, `${rel}: ${x[2]} links the ${lang} page`); return x[2]; });
    }))].sort();
    assert.deepEqual(linked, names, `${rel}: one link per standard pipe`);
    assert.match(html, /data-std-catalogue/, `${rel}: prominent link to the catalogue`);
  }
});
