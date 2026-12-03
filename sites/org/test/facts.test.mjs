// The fact pages — /compare/, /faq/, /glossary/ (English and /ru/) — plus the structured data on the home page
// and the Markdown alternates ("View as Markdown" / "Copy as Markdown") of every document rendered from the
// specification repository. No network: external source links are checked for shape only.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, pageWeight, withPagefindLang, BUDGET } from '../../../scripts/test-helpers.mjs';
import { TOOLS, TRANSCRIPTS, FAQ, TERMS, REVIEWED, ISSUES_URL, INSTALL } from '../src/content/facts.mjs';
import { DOCS } from '../src/content/fallbacks.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPEC_DIR = path.resolve(site, process.env.SPEC_DIR || '../../../spec');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const dict = (locale) => json(path.join(site, `src/i18n/${locale}.json`));
const uiDict = (locale) => json(path.resolve(site, `../../packages/ui/src/i18n/${locale}.json`));
const LOCALES = ['en', 'ru'];
const prefix = (locale) => (locale === 'ru' ? '/ru' : '');
const rel = (locale, page) => `${locale === 'ru' ? 'ru/' : ''}${page ? `${page}/` : ''}index.html`;
const CYRILLIC = /[А-Яа-яЁё]/;
// Product names are the same in every language; a descriptive name ("Unix pipes") is translated.
const toolName = (tool, locale) => dict(locale).compare.names[tool.key] ?? tool.name;
const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** Visible text of an HTML fragment: no tags, entities decoded, whitespace collapsed. */
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const squash = (s) => s.replace(/\s+/g, '');
const jsonLds = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const anchors = (html) => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => ({ tag: m[0], href: /href="([^"]+)"/.exec(m[0])?.[1] })).filter((a) => a.href);
const slice = (html, from, to) => {
  const at = html.indexOf(from);
  assert.ok(at >= 0, `${from} is on the page`);
  return html.slice(at, html.indexOf(to, at));
};
const rootSource = (slug) => DOCS[slug].candidates.map((c) => path.join(SPEC_DIR, c)).find((f) => fs.existsSync(f)) ?? null;
const rfcFiles = () => (fs.existsSync(path.join(SPEC_DIR, 'rfcs')) ? fs.readdirSync(path.join(SPEC_DIR, 'rfcs')) : [])
  .filter((f) => f.endsWith('.md') && !/^(readme|template|0000-template)\.md$/i.test(f));
const mdHeader = (url) => `${url}\n  Content-Type: text/markdown; charset=utf-8\n  Access-Control-Allow-Origin: *\n`;

let b;
before(() => {
  b = build(site, 'facts');
  assert.equal(b.status, 0, b.log.slice(-3000));
});

test('facts: /compare/, /faq/ and /glossary/ exist in both languages with title, canonical, hreflang and JSON-LD of the expected type', () => {
  const TYPES = { compare: 'Article', faq: 'FAQPage', glossary: 'DefinedTermSet' };
  for (const locale of LOCALES) {
    for (const [page, type] of Object.entries(TYPES)) {
      const file = rel(locale, page);
      assert.ok(has(b.out, file), `${file} is built`);
      const html = read(b.out, file);
      const d = dict(locale)[page];
      assert.equal(/<html lang="([^"]+)"/.exec(html)[1], locale);
      assert.equal(canonical(html), `https://openflange.org${prefix(locale)}/${page}/`);
      for (const [lang, href] of [['en', `https://openflange.org/${page}/`], ['ru', `https://openflange.org/ru/${page}/`], ['x-default', `https://openflange.org/${page}/`]]) {
        assert.ok(html.includes(`<link rel="alternate" hreflang="${lang}" href="${href}"`), `${file}: hreflang ${lang}`);
      }
      assert.ok(html.includes(`<title>${d.title} · OpenFlange`), `${file}: title`);
      assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1, `${file}: one h1`);
      assert.equal(text(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)[1]), d.title);
      assert.match(html, /<main[^>]*data-pagefind-body/, `${file}: indexed by Pagefind`);
      const lds = jsonLds(html);
      assert.equal(lds.length, 1, `${file}: one JSON-LD block`);
      assert.equal(lds[0]['@context'], 'https://schema.org');
      assert.equal(lds[0]['@type'], type, `${file}: JSON-LD @type`);
      assert.equal(lds[0].url, `https://openflange.org${prefix(locale)}/${page}/`);
      assert.equal(lds[0].inLanguage, locale);
      if (locale === 'ru') assert.match(d.title, CYRILLIC);
    }
  }
});

test('facts: the pages are in the sitemap, llms.txt and /ru/llms.txt, and linked from the footer and the home page — not from the header', () => {
  const sitemap = fs.readdirSync(b.out).filter((f) => /^sitemap.*\.xml$/.test(f)).map((f) => read(b.out, f)).join('\n');
  for (const page of ['compare', 'faq', 'glossary']) {
    assert.ok(sitemap.includes(`<loc>https://openflange.org/${page}/</loc>`), `sitemap: /${page}/`);
    assert.ok(sitemap.includes(`<loc>https://openflange.org/ru/${page}/</loc>`), `sitemap: /ru/${page}/`);
    assert.ok(read(b.out, 'llms.txt').includes(`](https://openflange.org/${page}/): `), `llms.txt: /${page}/`);
    assert.ok(read(b.out, 'ru/llms.txt').includes(`](https://openflange.org/ru/${page}/): `), `/ru/llms.txt: /ru/${page}/`);
    for (const locale of LOCALES) {
      const href = `href="${prefix(locale)}/${page}/"`;
      for (const from of ['', 'compare', 'faq', 'glossary', 'specs', 'pipe/v0.1']) {
        const html = read(b.out, rel(locale, from));
        assert.ok(slice(html, '<footer class="site-footer"', '</footer>').includes(href), `${rel(locale, from)}: footer links to /${page}/`);
        const header = anchors(slice(html, '<header', '</header>')).filter((a) => !a.tag.includes('hreflang=')); // not the language switcher
        assert.ok(header.length > 3 && !header.some((a) => a.href === `${prefix(locale)}/${page}/`), `${rel(locale, from)}: no header link to /${page}/`);
      }
      assert.ok(slice(read(b.out, rel(locale, '')), 'data-home-definition', '</section>').includes(href), `${locale} home: definition block links to /${page}/`);
    }
  }
  assert.match(read(b.out, 'ru/llms.txt'), new RegExp(`## ${dict('ru').facts.llms.heading}`));
});

test('facts: the one-sentence definition appears verbatim on the home page, the FAQ and the comparison', () => {
  for (const locale of LOCALES) {
    const definition = uiDict(locale).brand.definition;
    for (const page of ['', 'faq', 'compare']) {
      const html = read(b.out, rel(locale, page));
      assert.ok(text(slice(html, '<main', '</main>')).includes(definition), `${rel(locale, page)}: verbatim definition`);
    }
  }
  assert.match(uiDict('en').brand.definition, /^OpenFlange is an open standard for describing, connecting and running data-processing steps, called pipes:/);
});

test('facts: the home page has one JSON-LD block describing the Organization and the WebSite', () => {
  for (const locale of LOCALES) {
    const lds = jsonLds(read(b.out, rel(locale, '')));
    assert.equal(lds.length, 1, `${locale} home: exactly one JSON-LD block`);
    const graph = lds[0]['@graph'];
    const org = graph.find((x) => x['@type'] === 'Organization');
    const web = graph.find((x) => x['@type'] === 'WebSite');
    assert.equal(org.name, 'OpenFlange');
    assert.equal(org.url, 'https://openflange.org/');
    assert.ok(has(b.out, new URL(org.logo).pathname.slice(1)), 'the logo file exists');
    assert.deepEqual(org.sameAs, ['https://github.com/openflange']);
    assert.equal(web.url, 'https://openflange.org/');
    assert.equal(web.publisher['@id'], org['@id']);
    assert.equal(web.description, uiDict(locale).brand.definition);
  }
});

test('faq: every question is on the page, and the FAQPage JSON-LD is exactly the visible questions and answers', () => {
  for (const locale of LOCALES) {
    const html = read(b.out, rel(locale, 'faq'));
    const d = dict(locale).faq;
    const [ld] = jsonLds(html);
    const visible = [...html.matchAll(/<h2 id="([^"]+)" data-faq-question>([\s\S]*?)<\/h2>\s*<p data-faq-answer>([\s\S]*?)<\/p>/g)].map((m) => ({ key: m[1], q: text(m[2]), a: text(m[3]) }));
    assert.deepEqual(visible.map((x) => x.key), FAQ, `${locale}: questions in order`);
    assert.equal(ld.mainEntity.length, FAQ.length);
    ld.mainEntity.forEach((e, i) => {
      assert.equal(e['@type'], 'Question');
      assert.equal(e.acceptedAnswer['@type'], 'Answer');
      assert.equal(e.name, visible[i].q, `${locale} ${FAQ[i]}: JSON-LD question = visible question`);
      assert.equal(e.acceptedAnswer.text, visible[i].a, `${locale} ${FAQ[i]}: JSON-LD answer = visible answer`);
      assert.doesNotMatch(e.acceptedAnswer.text, /<[a-z/]/i, 'answers are plain text');
      assert.equal(e.name, d.items[FAQ[i]].q);
    });
    const answer = (key) => visible.find((x) => x.key === key).a;
    assert.equal(answer('what'), uiDict(locale).brand.definition, `${locale}: "What is OpenFlange?" is the verbatim definition`);
    assert.match(answer('ready'), locale === 'en' ? /^No\. .*draft v0\.1 and experimental/ : /^Нет\. .*черновик v0\.1/);
    assert.ok(answer('install').includes(INSTALL), `${locale}: the install command`);
    assert.match(answer('scheduler'), locale === 'en' ? /^No, it is neither\./ : /^Нет, ни то ни другое\./);
    assert.match(answer('registry'), locale === 'en' ? /^No\. OpenFlange works without any registry/ : /^Нет\. OpenFlange работает без какого-либо реестра/);
    assert.match(answer('licence'), /Apache-2\.0.*CC BY 4\.0.*CC0-1\.0/);
    const hrefs = anchors(slice(html, 'data-faq', '</article>')).map((a) => a.href);
    for (const want of [`${prefix(locale)}/compare/`, `${prefix(locale)}/glossary/`, `${prefix(locale)}/licensing/`, `${prefix(locale)}/governance/`, '/llms.txt', `https://openflange.dev${prefix(locale)}/agents/`, `https://openflange.dev${prefix(locale)}/quickstart/`]) {
      assert.ok(hrefs.includes(want), `${locale}: FAQ links to ${want}`);
    }
  }
});

test('faq: the status it states matches the availability file and the specification repository', () => {
  const availability = json(path.resolve(site, '../dev/src/data/availability.json')).tools;
  assert.equal(availability.cli.label, 'available-from-source', 'FAQ says the runner is available from source only');
  assert.equal(availability.releases.status, 'planned', 'FAQ says there are no tagged releases');
  assert.equal(availability.registry.status, 'in-development', 'FAQ says the public directory is in development');
  const std = path.join(SPEC_DIR, 'std/0.1');
  if (fs.existsSync(std)) {
    const n = fs.readdirSync(std).filter((d) => fs.existsSync(path.join(std, d, 'OPENFLANGE.md'))).length;
    for (const locale of LOCALES) {
      assert.ok(dict(locale).faq.items.scheduler.a.includes(`${n} `), `${locale} FAQ: the standard library has ${n} pipes`);
      assert.ok(dict(locale).compare.limits.items.some((x) => x.includes(`${n} `)), `${locale} compare: the standard library has ${n} pipes`);
      assert.ok(dict(locale).compare.tools.airbyte.better.includes(`${n} `), `${locale} compare (Airbyte): ${n} standard pipes`);
    }
  }
});

test('compare: every tool has its sources (https, official documentation), a "better choice" statement and all five parts', () => {
  for (const locale of LOCALES) {
    const html = read(b.out, rel(locale, 'compare'));
    const main = slice(html, '<main', '</main>');
    const d = dict(locale).compare;
    assert.deepEqual([...main.matchAll(/data-tool="([^"]+)"/g)].map((m) => m[1]), TOOLS.map((t) => t.key));
    for (const tool of TOOLS) {
      const section = slice(main, `data-tool="${tool.key}"`, '</section>');
      assert.equal(text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(section)[1]), toolName(tool, locale));
      const sources = anchors(section).filter((a) => a.tag.includes('data-source')).map((a) => a.href);
      assert.ok(sources.length >= 2, `${tool.key}: a source next to the description and a source list`);
      assert.deepEqual([...new Set(sources)].sort(), tool.sources.map((s) => s.href).sort(), `${tool.key}: the listed sources`);
      for (const part of ['what', 'overlap', 'better', 'adds', 'combine']) {
        const dd = new RegExp(`<dd data-${part}[^>]*>([\\s\\S]*?)</dd>`).exec(section);
        assert.ok(dd, `${locale} ${tool.key}: ${part}`);
        assert.ok(text(dd[1]).startsWith(text(d.tools[tool.key][part]).slice(0, 60)), `${locale} ${tool.key}: ${part} text`);
        assert.ok(text(dd[1]).length > 60, `${locale} ${tool.key}: ${part} says something`);
      }
      // the description cites its source right next to it
      assert.match(new RegExp('<dd data-what[^>]*>([\\s\\S]*?)</dd>').exec(section)[1], /data-source/);
      assert.match(d.tools[tool.key].better, locale === 'en' ? new RegExp(`^Choose ${tool.key === 'unix' ? 'plain Unix pipes' : tool.name.replace('Apache ', '')} (for|when) `) : /^Выбирайте /, `${tool.key}: says plainly when it is the better choice`);
    }
    // every external link on the page is https; links to other tools' sites are all declared sources
    const declared = new Set(TOOLS.flatMap((t) => t.sources.map((s) => s.href)));
    for (const a of anchors(main)) {
      if (!/^[a-z][a-z0-9+.-]*:/i.test(a.href)) continue;
      assert.match(a.href, /^https:\/\//, `${a.href} is https`);
      if (/^https:\/\/(openflange\.(org|dev|com)|github\.com\/openflange)\b/.test(a.href)) continue;
      assert.ok(declared.has(a.href), `${a.href} is a declared source`);
      assert.match(a.tag, /rel="noopener"/);
    }
    for (const href of declared) assert.doesNotThrow(() => new URL(href));
    // no performance claims, no superlatives, no disparagement
    assert.doesNotMatch(text(main), /\b(faster|fastest|slower|best|worst|better than|superior|blazing|outperform\w*)\b/i);
  }
});

test('compare: summary table with a caption, the limits of OpenFlange, the review date and the invitation to correct', () => {
  for (const locale of LOCALES) {
    const html = read(b.out, rel(locale, 'compare'));
    const d = dict(locale).compare;
    const table = slice(html, '<table data-compare-table', '</table>');
    assert.equal(text(/<caption>([\s\S]*?)<\/caption>/.exec(table)[1]), d.table.caption);
    assert.equal([...table.matchAll(/<th scope="col"/g)].length, 4);
    assert.deepEqual([...table.matchAll(/<th scope="row"><a href="#([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), TOOLS.map((t) => [t.key, toolName(t, locale)]));
    for (const tool of TOOLS) assert.ok(text(table).includes(text(d.tools[tool.key].row.choose)), `${tool.key}: "choose it for" cell`);
    const limits = text(slice(html, 'data-limits', '</ul>'));
    for (const re of locale === 'en'
      ? [/Draft v0\.1, experimental/, /One implementation/, /No scheduler/, /No warehouse/, /28 pipes/, /no tagged releases/]
      : [/Черновик v0\.1, экспериментально/, /Одна реализация/, /Не планировщик/, /Не хранилище/, /28 пайпов/]) assert.match(limits, re);
    assert.equal(REVIEWED, '2026-12-03');
    assert.ok(slice(html, 'data-reviewed', '</p>').includes(`<time datetime="${REVIEWED}">`), `${locale}: last reviewed date`);
    assert.ok(anchors(slice(html, 'data-reviewed', '</p>')).some((a) => a.href === ISSUES_URL), `${locale}: invitation to correct`);
    assert.equal(jsonLds(html)[0].dateModified, REVIEWED);
    assert.deepEqual(jsonLds(html)[0].citation, TOOLS.flatMap((t) => t.sources.map((s) => s.href)));
    // internal targets named by the comparison exist
    for (const target of ['cli/v0.1/index.html#96-exit-status', 'pipeline/v0.1/index.html#15-deferred', 'rfcs/0002-pipes-as-query-functions/index.html', 'http/v0.1/index.html']) {
      const [file, id] = target.split('#');
      if (!fs.existsSync(path.join(SPEC_DIR, 'specs')) || !has(b.out, file)) continue;
      if (id) assert.ok(read(b.out, file).includes(`id="${id}"`), `${target} exists`);
    }
  }
});

test('compare: the command transcripts are the checked-in ones, byte for byte', () => {
  for (const [key, transcript] of Object.entries(TRANSCRIPTS)) {
    assert.equal(fs.readFileSync(path.join(site, `test/fixtures/facts/${key}.txt`), 'utf8'), `${transcript}\n`, `${key}: fixture = page content`);
    for (const locale of LOCALES) {
      const block = slice(read(b.out, rel(locale, 'compare')), `data-transcript="${key}"`, '</pre>');
      assert.ok(squash(text(block)).includes(squash(transcript)), `${locale} ${key}: transcript shown unchanged`);
    }
  }
});

const bin = process.env.OPENFLANGE_BIN;
test('compare: the commands, run again with a real openflange binary, give the recorded output', { skip: bin && fs.existsSync(bin) ? false : 'set OPENFLANGE_BIN to an openflange binary to re-run the commands of /compare/ (the build itself needs neither Go nor the binary)' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'of-facts-'));
  fs.symlinkSync(path.resolve(bin), path.join(dir, 'openflange'));
  for (const [key, transcript] of Object.entries(TRANSCRIPTS)) {
    const [command, ...output] = transcript.split('\n');
    const r = spawnSync('bash', ['-c', command.replace(/^\$ /, '')], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH}`, LC_ALL: 'C' } });
    assert.equal(r.status, 0, `${key}: ${r.stderr}`);
    assert.equal(r.stdout, `${output.join('\n')}\n`, `${key}: standard output`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('glossary: stable unique anchors, the same in both languages; every defining section exists in the build', () => {
  const ids = TERMS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'term ids are unique');
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9-]*$/);
  for (const id of ['pipe', 'pipeline', 'port', 'kind', 'parameter', 'manifest', 'runner', 'registry', 'lockfile', 'window', 'batch-mode', 'conformance', 'maturity', 'proposed', 'experimental', 'stable', 'deprecated']) assert.ok(ids.includes(id), `term ${id}`);
  for (const locale of LOCALES) {
    const html = read(b.out, rel(locale, 'glossary'));
    const all = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(all).size, all.length, `${locale}: no duplicate id on the page (${all.filter((x, i) => all.indexOf(x) !== i)})`);
    assert.deepEqual([...html.matchAll(/<dt id="([^"]+)"/g)].map((m) => m[1]), ids, `${locale}: anchors in order`);
    const d = dict(locale).glossary.terms;
    const [ld] = jsonLds(html);
    assert.equal(ld.hasDefinedTerm.length, TERMS.length);
    for (const [i, term] of TERMS.entries()) {
      const block = slice(html, `data-term="${term.id}"`, '</dd>');
      const name = text(/<dfn>([\s\S]*?)<\/dfn>/.exec(block)[1]);
      const def = text(/<span data-term-def>([\s\S]*?)<\/span>\s*<span class="glossary-ref"/.exec(block)[1]);
      assert.equal(name, d[term.key].term);
      assert.equal(def, text(d[term.key].def));
      const sentences = def.split(/(?<=[.!?])\s+(?=[A-ZА-ЯЁ«])/).length;
      assert.ok(sentences <= 4, `${locale} ${term.id}: short definition (${sentences} sentences)`);
      const e = ld.hasDefinedTerm[i];
      assert.equal(e['@type'], 'DefinedTerm');
      assert.equal(e.name, name);
      assert.equal(e.description, def, `${locale} ${term.id}: JSON-LD description = visible definition`);
      assert.equal(e.termCode, term.id);
      assert.equal(e.url, `https://openflange.org${prefix(locale)}/glossary/#${term.id}`);
      if (locale === 'ru') {
        assert.match(name, CYRILLIC, `${term.id}: Russian term`);
        const english = /\(([^)]+)\)$/.exec(name)?.[1];
        assert.ok(english, `${term.id}: English term in parentheses`);
        assert.ok(english.split(', ').some((w) => dict('en').glossary.terms[term.key].term.includes(w)), `${term.id}: "${english}" is the English term`);
      }
      // the link to the defining section: localised, and its target (page and anchor) exists in this build
      const href = /<a href="([^"]+)" data-term-ref>/.exec(block)[1];
      assert.equal(href, `${prefix(locale)}${term.href}`);
      const [p, hash] = href.split('#');
      const file = `${p.slice(1)}index.html`;
      assert.ok(has(b.out, file), `${term.id}: ${p} exists`);
      const specSource = term.doc === 'governance' ? rootSource('governance') : path.join(SPEC_DIR, 'specs', term.doc, 'v0.1.md');
      if (specSource && fs.existsSync(specSource)) assert.ok(read(b.out, file).includes(` id="${hash}"`), `${term.id}: ${href} — the section anchor exists`);
    }
  }
  // Russian terms follow docs/glossary-ru.md
  const ru = dict('ru').glossary.terms;
  for (const [key, word] of Object.entries({ pipe: 'пайп', pipeline: 'пайплайн', port: 'порт', manifest: 'манифест', runner: 'раннер', registry: 'реестр', lockfile: 'lock-файл', publisher: 'издатель', parameter: 'параметр', stream: 'поток', conformance: 'соответствие', maturity: 'зрелость', backpressure: 'обратное давление', broadcast: 'рассылка', implementation: 'реализация' })) {
    assert.ok(ru[key].term.startsWith(`${word} (`), `${key} → ${word}`);
  }
});

test('markdown alternates: every document rendered from the specification repository has a .md twin, a head link, and a _headers entry', () => {
  const headers = read(b.out, '_headers');
  const check = (url, source, pages) => {
    assert.equal(read(b.out, url.slice(1)), fs.readFileSync(source, 'utf8'), `${url} is the source file, byte for byte`);
    assert.ok(headers.includes(mdHeader(url)), `_headers: ${url} is text/markdown with CORS`);
    for (const page of pages) {
      const html = read(b.out, page);
      assert.match(html, new RegExp(`<link rel="alternate" type="text/markdown" href="${url.replace(/[.]/g, '\\.')}"`), `${page}: head link`);
      const actions = slice(html, 'data-md-actions', '</span></button>');
      assert.ok(actions.includes(`<a href="${url}" rel="alternate" type="text/markdown" hreflang="en">`), `${page}: View as Markdown`);
      assert.match(actions, new RegExp(`<button type="button" class="copy-btn md-copy" data-copy data-md-copy="${url.replace(/[.]/g, '\\.')}" hidden>`), `${page}: Copy as Markdown, hidden until scripting and the clipboard are available`);
      const locale = page.startsWith('ru/') ? 'ru' : 'en';
      assert.ok(text(actions).includes(dict(locale).spec.glance.viewMarkdown) && text(`${actions}</span>`).includes(dict(locale).facts.md.copy), `${page}: labels from the dictionary`);
      assert.equal([...html.matchAll(/data-md-copy=/g)].length, 1, `${page}: one copy button`);
    }
  };
  let n = 0;
  for (const slug of Object.keys(DOCS)) {
    const source = rootSource(slug);
    const pages = [`${slug}/index.html`, `ru/${slug}/index.html`];
    if (source) { check(`/${slug}.md`, source, pages); n++; } else {
      assert.ok(!has(b.out, `${slug}.md`), `/${slug}.md: no source, no Markdown`);
      for (const page of pages) assert.doesNotMatch(read(b.out, page), /type="text\/markdown"|data-md-copy/, `${page}: a website summary has no Markdown alternate`);
    }
  }
  for (const f of rfcFiles()) {
    const slug = f.replace(/\.md$/, '').toLowerCase();
    check(`/rfcs/${slug}.md`, path.join(SPEC_DIR, 'rfcs', f), [`rfcs/${slug}/index.html`, `ru/rfcs/${slug}/index.html`]);
    n++;
  }
  const specs = path.join(SPEC_DIR, 'specs');
  for (const name of fs.existsSync(specs) ? fs.readdirSync(specs) : []) {
    for (const f of fs.readdirSync(path.join(specs, name)).filter((x) => /^v[\d.]+\.md$/.test(x))) {
      const v = f.replace(/\.md$/, '');
      check(`/${name}/${v}.md`, path.join(specs, name, f), [`${name}/${v}/index.html`, `ru/${name}/${v}/index.html`]);
      n++;
    }
  }
  if (fs.existsSync(specs)) assert.ok(n >= 3, `${n} Markdown alternates checked`);
  // every .md file in the output is served as text/markdown, and Markdown is never published under /ru/
  const walk = (dir, acc = []) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.name === 'pagefind' || e.name === '_astro') continue; const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, acc); else if (e.name.endsWith('.md')) acc.push(`/${path.relative(b.out, p).split(path.sep).join('/')}`); } return acc; };
  for (const url of walk(b.out)) {
    assert.ok(headers.includes(mdHeader(url)), `_headers lists ${url}`);
    assert.ok(!url.startsWith('/ru/'), `${url}: Markdown exists once, in English`);
  }
});

test('changelog and licensing: dated entries and a plain licence statement', () => {
  const source = rootSource('changelog');
  if (source) {
    const dated = [...fs.readFileSync(source, 'utf8').matchAll(/^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2})$/gm)];
    assert.ok(dated.length > 0, 'CHANGELOG.md has at least one dated entry (## [version] - YYYY-MM-DD)');
    for (const locale of LOCALES) {
      const page = text(read(b.out, rel(locale, 'changelog')));
      for (const [, version, date] of dated) assert.ok(page.includes(`[${version}] - ${date}`), `${locale} changelog shows ${version} dated ${date}`);
    }
  }
  for (const locale of LOCALES) {
    const page = text(slice(read(b.out, rel(locale, 'licensing')), '<main', '</main>'));
    for (const licence of ['Apache-2.0', 'CC BY 4.0', 'CC0-1.0']) assert.ok(page.includes(licence), `${locale} /licensing/ names ${licence}`);
    const footer = text(slice(read(b.out, rel(locale, '')), '<footer class="site-footer"', '</footer>'));
    for (const licence of ['Apache-2.0', 'CC BY 4.0', 'CC0-1.0']) assert.ok(footer.includes(licence), `${locale} footer names ${licence}`);
  }
});

test('facts: no /ru/ fact page links to an English page; Russian pages are in Russian', () => {
  const MACHINE = /\.(md|json|ndjson|txt|xml|png|svg|ico|js|css|woff2)$|^\/_astro\/|^\/pagefind\//;
  for (const page of ['compare', 'faq', 'glossary']) {
    const html = read(b.out, rel('ru', page));
    for (const a of anchors(html)) {
      if (a.href.startsWith('#') || /hreflang="en" lang="en"/.test(a.tag)) continue;
      const m = a.href.startsWith('/') ? [null, a.href] : /^https:\/\/openflange\.(?:org|dev|com)(\/[^?#]*)?/.exec(a.href);
      if (!m) continue;
      const p = (m[1] ?? '/').split(/[?#]/)[0];
      assert.ok(p === '/ru' || p.startsWith('/ru/') || MACHINE.test(p), `ru/${page}: ${a.href} is not localised`);
    }
    for (const [, h2] of slice(html, '<main', '</main>').matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)) {
      if (page === 'compare' && TOOLS.some((t) => text(h2) === t.name && !dict('ru').compare.names[t.key])) continue; // product names
      assert.match(text(h2), CYRILLIC, `ru/${page}: heading "${text(h2)}"`);
    }
  }
});

test('facts: Pagefind finds the pages in their own language', async () => {
  const urls = (lang, q) => withPagefindLang(b.out, lang, async (pf) => Promise.all((await pf.search(q)).results.map(async (r) => (await r.data()).url)));
  assert.ok((await urls('en', 'Airflow')).includes('/compare/'), 'English: "Airflow" finds /compare/');
  assert.ok((await urls('en', 'production-ready')).includes('/faq/'), 'English: "production-ready" finds /faq/');
  assert.ok((await urls('en', 'backpressure')).includes('/glossary/'), 'English: "backpressure" finds /glossary/');
  const ru = await urls('ru', 'Airflow');
  assert.ok(ru.includes('/ru/compare/') && ru.every((u) => u.startsWith('/ru/')), 'Russian: "Airflow" finds /ru/compare/ only');
  assert.ok((await urls('ru', 'глоссарий')).includes('/ru/glossary/'), 'Russian: «глоссарий» finds /ru/glossary/');
});

test('facts: performance budget on the new pages and on pages with the Copy as Markdown button', () => {
  for (const page of ['compare/index.html', 'faq/index.html', 'glossary/index.html', 'ru/compare/index.html', 'governance/index.html', 'pipe/v0.1/index.html', 'rfcs/0001-window-framing/index.html'].filter((p) => has(b.out, p))) {
    const w = pageWeight(b.out, page);
    assert.ok(w.js <= BUDGET.jsGzip, `${page}: JS ${w.js} B gzip`);
    assert.ok(w.css <= BUDGET.cssGzip, `${page}: CSS ${w.css} B gzip`);
    assert.deepEqual(w.thirdParty, [], `${page}: third-party requests`);
  }
});
