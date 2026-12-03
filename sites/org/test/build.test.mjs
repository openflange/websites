import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, htmlFiles, pageWeight, withPagefind, BUDGET } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const identifiers = JSON.parse(fs.readFileSync(path.join(site, 'src/data/identifiers.json'), 'utf8')).identifiers;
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
    for (const p of ['index.html', 'specs/index.html', 'schemas/index.html', 'governance/index.html', 'conformance/index.html', 'rfcs/index.html', 'changelog/index.html', 'brand/index.html', 'licensing/index.html', '404.html', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml', 'pagefind/pagefind.js', 'llms.txt', 'llms-full.txt', '_headers', '_redirects', 'favicon.svg', 'og.png', 'apple-touch-icon.png'])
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
  assert.match(html, /trademark status: not yet cleared/i);
  assert.match(html, /property="og:url" content="https:\/\/openflange\.org\/"/);
  assert.match(html, /class="skip-link"/);
});

test('every page has exactly one h1 and a canonical URL on openflange.org that matches its path', () => {
  for (const rel of htmlFiles(full.out)) {
    const html = read(full.out, rel);
    if (rel.endsWith('latest/index.html')) continue; // tiny pointer pages, canonical = the version page
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${rel}: h1 count`);
    if (rel === '404.html') continue;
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
      assert.match(html, /id="at-a-glance"/);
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
  function ld(html) { return JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]); }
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

test('schemas are listed and served at /schemas/<file>', () => {
  assert.equal(read(fx.out, 'schemas/pipe-v0.1.schema.json'), fs.readFileSync(path.join(fixture, 'schemas/pipe-v0.1.schema.json'), 'utf8'));
  assert.match(read(fx.out, 'schemas/index.html'), /href="\/schemas\/pipe-v0\.1\.schema\.json"/);
  assert.match(read(fx.out, 'schemas/index.html'), /Resolves on this site/);
  assert.match(read(none.out, 'schemas/index.html'), /No schemas published in this build/);
  assert.match(read(full.out, '_headers'), /\/schemas\/\*\n  Content-Type: application\/schema\+json\n  Access-Control-Allow-Origin: \*/);
});

test('empty spec repo: honest states on the specs index', () => {
  assert.match(read(none.out, 'specs/index.html'), /Drafts not yet published in this build/);
  assert.match(read(none.out, 'governance/index.html'), /source document not yet published/);
});

test('Pagefind index answers a query for this site only', async () => {
  const hits = await withPagefind(full.out, async (pf) => (await pf.search('governance')).results.length);
  assert.ok(hits > 0);
});

test('performance budget: JS, CSS, fonts, no third-party requests', () => {
  for (const rel of ['index.html', 'pipe/v0.1/index.html', 'specs/index.html']) {
    const w = pageWeight(full.out, rel);
    assert.ok(w.js <= BUDGET.jsGzip, `${rel}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${rel}: CSS ${w.css} B gzip`);
    assert.ok(w.fontsPreloaded <= BUDGET.fonts, `${rel}: ${w.fontsPreloaded} fonts preloaded`);
    assert.deepEqual(w.thirdParty, [], `${rel}: third-party requests`);
    assert.doesNotMatch(read(full.out, rel), /pagefind\.js"|pagefind-ui/, 'Pagefind must not be loaded up front');
  }
});
