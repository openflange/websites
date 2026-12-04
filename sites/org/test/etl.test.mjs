// The ETL use-case page: /etl/ and /ru/etl/.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, withPagefindLang } from '../../../scripts/test-helpers.mjs';
import { metaDescription } from '../../../packages/ui/src/lib/meta.mjs';
import { STAGES, ETL_PIPELINE, SPEC_NAMES, manifestPath } from '../src/content/etl.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPEC_DIR = path.resolve(site, process.env.SPEC_DIR || '../../../spec');
const availability = JSON.parse(fs.readFileSync(path.resolve(site, '../dev/src/data/availability.json'), 'utf8'));
const uiDict = (locale) => JSON.parse(fs.readFileSync(path.resolve(site, `../../packages/ui/src/i18n/${locale}.json`), 'utf8'));
const dict = (locale) => JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${locale}.json`), 'utf8'));
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');
// Highlighted code is split into token spans: compare it with tags removed and all whitespace dropped.
const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const squash = (s) => s.replace(/\s+/g, '');
const code = (html) => squash(decode(html.replace(/<[^>]+>/g, '')));
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
const section = (html, attr) => {
  const at = html.indexOf(attr);
  assert.ok(at > 0, `section ${attr} is on the page`);
  const end = html.indexOf('</section>', at);
  return html.slice(at, end);
};
const PAGES = { en: 'etl/index.html', ru: 'ru/etl/index.html' };
const prefix = (locale) => (locale === 'ru' ? '/ru' : '');

let b;
before(() => {
  b = build(site, 'etl');
  assert.equal(b.status, 0, b.log.slice(-3000));
});

test('etl: the page exists in both languages with its own title, description, canonical, hreflang and OG image', () => {
  for (const [locale, rel] of Object.entries(PAGES)) {
    assert.ok(has(b.out, rel), `${rel} is built`);
    const html = read(b.out, rel);
    const d = dict(locale).etl;
    assert.equal(/<html lang="([^"]+)"/.exec(html)[1], locale);
    assert.equal(canonical(html), `https://openflange.org${prefix(locale)}/etl/`);
    assert.ok(html.includes(`<title>${d.title} · OpenFlange`), `${rel}: title`);
    assert.equal(/<meta name="description" content="([^"]*)"/.exec(html)[1].replace(/&#39;|’/g, '’'), metaDescription(d.description));
    for (const [lang, href] of [['en', 'https://openflange.org/etl/'], ['ru', 'https://openflange.org/ru/etl/'], ['x-default', 'https://openflange.org/etl/']]) {
      assert.ok(html.includes(`<link rel="alternate" hreflang="${lang}" href="${href}"`), `${rel}: hreflang ${lang}`);
    }
    assert.ok(html.includes('<meta property="og:image" content="https://openflange.org/og.png"'), `${rel}: OG image`);
    assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1, `${rel}: one h1`);
    assert.ok(text(html).includes(d.title));
    assert.match(html, /<main[^>]*data-pagefind-body/, `${rel}: indexed by Pagefind`);
  }
  assert.match(text(read(b.out, PAGES.ru)), /Открытый стандарт для ваших ETL-блоков/);
});

test('etl: listed in the sitemap, llms.txt and /ru/llms.txt; not in llms-full.txt (specifications only)', () => {
  const sitemap = fs.readdirSync(b.out).filter((f) => /^sitemap.*\.xml$/.test(f)).map((f) => read(b.out, f)).join('\n');
  assert.ok(sitemap.includes('<loc>https://openflange.org/etl/</loc>'), 'sitemap: /etl/');
  assert.ok(sitemap.includes('<loc>https://openflange.org/ru/etl/</loc>'), 'sitemap: /ru/etl/');
  assert.ok(read(b.out, 'llms.txt').includes(`- [${dict('en').llms.etlTitle}](https://openflange.org/etl/): `));
  assert.ok(read(b.out, 'ru/llms.txt').includes(`- [${dict('ru').llms.etlTitle}](https://openflange.org/ru/etl/): `));
  assert.ok(!read(b.out, 'llms-full.txt').includes('/etl/'));
});

test('etl: linked from a home-page use-case section, the header and the footer, in both languages', () => {
  for (const locale of ['en', 'ru']) {
    const home = read(b.out, locale === 'ru' ? 'ru/index.html' : 'index.html');
    const href = `${prefix(locale)}/etl/`;
    const use = section(home, 'data-home-etl');
    assert.ok(use.includes(`href="${href}"`), `${locale} home: use-case section links to ${href}`);
    assert.ok(text(use).includes(dict(locale).home.etl.title));
    const footer = home.slice(home.indexOf('<footer'));
    assert.ok(footer.includes(`href="${href}"`), `${locale} home: footer links to ${href}`);
    const header = home.slice(home.indexOf('<header'), home.indexOf('</header>'));
    assert.ok(header.includes(`href="${href}"`), `${locale}: the header navigation links to ETL`);
    // every page carries the footer link
    assert.ok(read(b.out, locale === 'ru' ? 'ru/specs/index.html' : 'specs/index.html').includes(`href="${href}"`));
  }
});

test('etl: ends with the shared strip — three cross-site links, this site marked, DataTug status from availability.json', () => {
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    const at = html.indexOf('data-etl-strip');
    assert.ok(at > 0, `${rel}: strip present`);
    assert.ok(at > html.indexOf('data-etl-elsewhere'), `${rel}: the strip is the last section`);
    const strip = section(html, 'data-etl-strip');
    const p = prefix(locale);
    assert.ok(strip.includes(`href="https://openflange.dev${p}/etl/"`), `${rel}: strip links to .dev`);
    assert.ok(strip.includes(`href="https://openflange.com${p}/etl/"`), `${rel}: strip links to .com`);
    assert.ok(!strip.includes(`href="https://openflange.org${p}/etl/"`), `${rel}: the current site's card is not a link`);
    assert.match(strip, /aria-current="page"/);
    assert.ok(text(strip).includes(uiDict(locale).etl.org.title));
    assert.ok(strip.includes('href="https://datatug.app/"'));
    for (const [key, subject] of [['datatug-pipelines', 'runner'], ['datatug-designer', 'designer']]) {
      const st = availability.tools[key].status;
      assert.ok(strip.includes(`pill--${st}`) && text(strip).includes(uiDict(locale).datatugPill[subject][st]), `${rel}: DataTug ${subject} pill, ${st}, naming its subject`);
    }
    // the body cross-links the other two sites' ETL pages too
    const body = section(html, 'data-etl-elsewhere');
    assert.ok(body.includes(`href="https://openflange.dev${p}/etl/"`) && body.includes(`href="https://openflange.com${p}/etl/"`), `${rel}: body cross-links`);
  }
});

test('etl: problem first, then extract / transform / load as pipes with real manifest excerpts', () => {
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    const d = dict(locale).etl;
    const order = ['data-etl-problem', 'data-etl-stages', 'data-etl-compose', 'data-etl-surfaces', 'data-etl-specs', 'data-etl-not', 'data-etl-strip'].map((a) => html.indexOf(a));
    assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), `${rel}: section order ${order}`);
    const problem = text(section(html, 'data-etl-problem'));
    for (const x of d.problem.items) assert.ok(problem.includes(x.h), `${rel}: problem "${x.h}"`);
    const stages = section(html, 'data-etl-stages');
    const stagesText = text(stages);
    for (const s of STAGES) {
      assert.ok(stages.includes(`data-etl-stage="${s.key}"`));
      assert.ok(stagesText.includes(manifestPath(s.name)), `${rel}: names the source file of ${s.name}`);
      for (const line of s.excerpt.split('\n')) assert.ok(code(stages).includes(squash(line)), `${rel}: excerpt line "${line}"`);
      for (const name of [s.name, ...s.also]) assert.ok(stages.includes(`href="https://openflange.dev${prefix(locale)}/std/${name}/"`), `${rel}: catalogue link for std:${name}`);
    }
    for (const word of ['license:Apache-2.0', 'kind:records', 'parameters:']) assert.ok(code(stages).includes(word), `${rel}: contract shows ${word}`);
  }
});

test('etl: every manifest excerpt line and every pipe named on the page exists in the real standard library', { skip: !fs.existsSync(path.join(SPEC_DIR, 'std/0.1')) && 'spec repository not available' }, () => {
  for (const s of STAGES) {
    const file = path.join(SPEC_DIR, manifestPath(s.name));
    const src = fs.readFileSync(file, 'utf8');
    const frontmatter = src.split(/^---$/m)[1].split('\n');
    for (const line of s.excerpt.split('\n')) assert.ok(frontmatter.includes(line), `${manifestPath(s.name)} has the line "${line}"`);
    for (const name of s.also) assert.ok(fs.existsSync(path.join(SPEC_DIR, manifestPath(name))), `std:${name} exists`);
  }
  for (const ref of ETL_PIPELINE.matchAll(/pipe: std:([a-z-]+)/g)) assert.ok(fs.existsSync(path.join(SPEC_DIR, manifestPath(ref[1]))), `std:${ref[1]} exists`);
  // ports used by the illustration are declared by the pipes it uses
  const ports = (name, dir) => {
    const fm = fs.readFileSync(path.join(SPEC_DIR, manifestPath(name)), 'utf8').split(/^---$/m)[1];
    const block = new RegExp(`^${dir}:\\n((?:  .*\\n)+)`, 'm').exec(fm)?.[1] ?? '';
    return [...block.matchAll(/^  ([a-zA-Z]+):/gm)].map((m) => m[1]);
  };
  assert.ok(ports('file-source', 'outputs').includes('out'));
  assert.ok(ports('cast', 'inputs').includes('in') && ports('cast', 'outputs').includes('out'));
  assert.ok(ports('validate-schema', 'outputs').includes('valid') && ports('validate-schema', 'outputs').includes('rejected'));
  assert.ok(ports('file-sink', 'inputs').includes('in'));
});

test('etl: the composition is a pipeline v0.1 file, marked as an illustration, with a diagram that has a narrow layout', () => {
  assert.match(ETL_PIPELINE, /^spec: openflange\.org\/pipeline\/v0\.1\nnodes:\n/);
  assert.ok(!/^(connections|layout):/m.test(ETL_PIPELINE), 'no producer-side mapping and no layout in the pipeline file');
  for (const m of ETL_PIPELINE.matchAll(/from: ([a-z.-]+)/g)) assert.match(m[1], /^(inputs\.[a-z]+|[a-z][a-z0-9_-]*\.outputs\.[a-z]+)$/, `source ${m[1]} follows the grammar`);
  for (const [locale, rel] of Object.entries(PAGES)) {
    const compose = section(read(b.out, rel), 'data-etl-compose');
    const t = text(compose);
    for (const line of ETL_PIPELINE.split('\n')) assert.ok(code(compose).includes(squash(line)), `${rel}: pipeline line "${line}"`);
    assert.ok(t.includes(dict(locale).etl.compose.illustration), `${rel}: marked as an illustration`);
    assert.ok(compose.includes('dg-variant--h') && compose.includes('dg-variant--v'), `${rel}: diagram has wide and narrow variants`);
    assert.ok(compose.includes(`href="${prefix(locale)}/pipeline/v0.1/"`));
  }
});

test('etl: the four surfaces carry their status from availability.json; TugQL table form released in the dalgo v0.105.0 library, no host; DataTug CLI pipelines released, its designer in development', () => {
  const ui = { en: uiDict('en'), ru: uiDict('ru') };
  for (const [locale, rel] of Object.entries(PAGES)) {
    const surfaces = section(read(b.out, rel), 'data-etl-surfaces');
    const t = text(surfaces);
    for (const key of ['cli', 'http-serve', 'tugql-pipes', 'datatug-pipelines', 'datatug-designer']) {
      const tool = availability.tools[key];
      const cell = new RegExp(`data-etl-surface="${key}">([\\s\\S]*?)</span>\\s*(?:<a|</div>)`).exec(surfaces);
      assert.ok(cell, `${rel}: status cell for ${key}`);
      const subject = { 'datatug-pipelines': 'runner', 'datatug-designer': 'designer' }[key];
      const expected = subject ? ui[locale].datatugPill[subject][tool.status] : tool.label ? ui[locale].availability.custom[tool.label] : null;
      if (expected) assert.ok(text(cell[1]).includes(expected), `${rel}: ${key} is labelled "${expected}"`);
      assert.ok(cell[1].includes(tool.status), `${rel}: ${key} pill carries status ${tool.status}`);
    }
    assert.deepEqual(availability.tools['tugql-pipes'], { status: 'available', label: 'library-dalgo-v0105' }, 'table form released in dalgo v0.105.0, a library');
    assert.equal(availability.tools['datatug-pipelines'].status, 'available', 'DataTug CLI v0.162.0');
    assert.equal(availability.tools['datatug-designer'].status, 'in-development');
    assert.ok(surfaces.includes('href="https://tugql.org/docs/pipes/"'), `${rel}: TugQL draft syntax link`);
    assert.ok(t.includes('tugql'), `${rel}: names the tugql Go package`);
    assert.ok(code(surfaces).includes('openflangerunstd:cast') && code(surfaces).includes('openflangeservestd:cast'));
    assert.ok(surfaces.includes(`href="https://openflange.dev${prefix(locale)}/cli/"`));
    assert.ok(surfaces.includes(`href="${prefix(locale)}/http/v0.1/"`));
  }
  assert.match(dict('en').etl.surfaces.tugqlText, /in the <code>tugql<\/code> Go package, released in dal-go\/dalgo v0\.105\.0 \(a library; no released DataTug runs it yet\); the scalar form is proposed/);
  assert.match(dict('ru').etl.surfaces.tugqlText, /есть в Go-пакете <code>tugql<\/code>, выпущена в dal-go\/dalgo v0\.105\.0 \(это библиотека; выпущенный DataTug её пока не выполняет\); скалярная форма предложена/);
});

test('etl: links the small specifications, governance and the standard pipes catalogue; says what the standard is not', () => {
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    const p = prefix(locale);
    const specs = section(html, 'data-etl-specs');
    for (const name of SPEC_NAMES) {
      assert.ok(specs.includes(`href="${p}/${name}/v0.1/"`), `${rel}: links ${name} v0.1`);
      assert.ok(has(b.out, `${name}/v0.1/index.html`), `/${name}/v0.1/ exists`);
    }
    assert.ok(specs.includes(`href="${p}/governance/"`), `${rel}: governance`);
    assert.ok(specs.includes(`href="https://openflange.dev${p}/std/"`), `${rel}: standard pipes catalogue on .dev`);
    const not = text(section(html, 'data-etl-not'));
    const items = dict(locale).etl.not.items;
    assert.equal(items.length, 3);
    for (const x of items) assert.ok(not.includes(x.h), `${rel}: "${x.h}"`);
    // no internal link on the page leaves its language
    for (const h of hrefs(section(html, 'data-etl-problem') + specs)) if (h.startsWith('/') && !/\.(md|json|txt|xml|svg|png)$/.test(h)) assert.ok(h.startsWith(`${p}/`), `${rel}: ${h}`);
  }
  assert.match(dict('en').etl.not.items.map((x) => x.h).join('|'), /scheduler.*warehouse.*connectors/i);
});

test('etl: found by search in its own language only', async () => {
  const en = await withPagefindLang(b.out, 'en', async (pf) => (await Promise.all((await pf.search('ETL blocks')).results.slice(0, 10).map((r) => r.data()))).map((r) => r.url));
  assert.ok(en.includes('/etl/'), `English search finds /etl/: ${en}`);
  assert.ok(!en.some((u) => u.startsWith('/ru/')));
  const ru = await withPagefindLang(b.out, 'ru', async (pf) => (await Promise.all((await pf.search('ETL-блоков')).results.slice(0, 10).map((r) => r.data()))).map((r) => r.url));
  assert.ok(ru.includes('/ru/etl/'), `Russian search finds /ru/etl/: ${ru}`);
});
