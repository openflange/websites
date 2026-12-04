// "A platform for your ETL": /etl/ and /ru/etl/.
// The page prints a real example (openflange-go examples/etl-csv, vendored in vendor/etl-csv) and the real output of
// its commands, both recorded in src/data/etl.json. These tests keep the three in step: example files = record = page,
// byte for byte; and, when OPENFLANGE_BIN names a binary, the commands are run again and compared with the record.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, withPagefindLang } from '../../../scripts/test-helpers.mjs';
import { metaDescription } from '../../../packages/ui/src/lib/meta.mjs';
import { FILES, STEPS, STD_NODES, INSTALL, CRON, ACTIONS, RECORD, stable } from '../src/content/etl.mjs';
import { exampleFiles, runSteps, compareSteps, ETL_DIR } from '../scripts/etl-run.mjs';
import { stdAvailable } from '../src/lib/std-dir.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const availability = JSON.parse(fs.readFileSync(path.join(site, 'src/data/availability.json'), 'utf8'));
const uiDict = (locale) => JSON.parse(fs.readFileSync(path.resolve(site, `../../packages/ui/src/i18n/${locale}.json`), 'utf8'));
const dict = (locale) => JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${locale}.json`), 'utf8'));
const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
/** The exact text of every code block on a page: tags removed, entities decoded, whitespace untouched. */
const codeBlocks = (html) => [...html.matchAll(/<pre\b[^>]*><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')));
/** A code block shows a file exactly, give or take the file's final newline. */
const shows = (blocks, content) => blocks.some((b) => b === content || `${b}\n` === content);
const section = (html, attr) => {
  const at = html.indexOf(attr);
  assert.ok(at > 0, `section ${attr} is on the page`);
  return html.slice(at, html.indexOf('</section>', at));
};
const PAGES = { en: 'etl/index.html', ru: 'ru/etl/index.html' };
const prefix = (locale) => (locale === 'ru' ? '/ru' : '');
const terminal = (s) => `${s.stdout}${s.stderr}`.trimEnd();

let b;
before(() => {
  b = build(site, 'etl');
  assert.equal(b.status, 0, b.log.slice(-3000));
});

test('etl: the page exists in both languages with its own title, description, canonical, hreflang and OG image', () => {
  for (const [locale, rel] of Object.entries(PAGES)) {
    assert.ok(has(b.out, rel), `${rel} missing`);
    const html = read(b.out, rel);
    const d = dict(locale).etl;
    assert.match(html, new RegExp(`<html[^>]* lang="${locale}"`));
    assert.equal(canonical(html), `https://openflange.dev${prefix(locale)}/etl/`);
    assert.ok(html.includes(`<title>${d.title} · `), `${rel}: title`);
    assert.ok(decode(html).includes(`<meta name="description" content="${metaDescription(d.description)}"`), `${rel}: description`);
    for (const [lang, href] of [['en', 'https://openflange.dev/etl/'], ['ru', 'https://openflange.dev/ru/etl/'], ['x-default', 'https://openflange.dev/etl/']])
      assert.match(html, new RegExp(`<link rel="alternate" hreflang="${lang}" href="${href}"`), `${rel}: hreflang ${lang}`);
    assert.match(html, /<meta property="og:image" content="https:\/\/openflange\.dev\/og\.png"/);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
    assert.ok(text(html).includes(d.title) && text(html).includes(d.toc.files), `${rel}: headings in ${locale}`);
  }
  assert.match(read(b.out, PAGES.ru), /[А-Яа-я]{4,}/);
});

test('etl: in the sitemap, in llms.txt and /ru/llms.txt, and found by search in each language', async () => {
  const sitemap = read(b.out, 'sitemap-0.xml');
  for (const u of ['https://openflange.dev/etl/', 'https://openflange.dev/ru/etl/']) assert.ok(sitemap.includes(`<loc>${u}</loc>`), `sitemap: ${u}`);
  assert.ok(read(b.out, 'llms.txt').includes(`- [${dict('en').etl.title}](https://openflange.dev/etl/): ${dict('en').etl.llms}`));
  assert.ok(read(b.out, 'ru/llms.txt').includes(`- [${dict('ru').etl.title}](https://openflange.dev/ru/etl/): ${dict('ru').etl.llms}`));
  const urls = (pf, q) => pf.search(q).then((s) => Promise.all(s.results.map(async (r) => (await r.data()).url)));
  assert.ok((await withPagefindLang(b.out, 'en', (pf) => urls(pf, 'ETL'))).includes('/etl/'), 'English search finds /etl/');
  assert.ok((await withPagefindLang(b.out, 'ru', (pf) => urls(pf, 'ETL'))).includes('/ru/etl/'), 'Russian search finds /ru/etl/');
});

test('etl: linked from the header and footer of every page and from one home-page use-case section', () => {
  for (const locale of ['en', 'ru']) {
    const p = prefix(locale);
    const home = read(b.out, `${locale === 'ru' ? 'ru/' : ''}index.html`);
    const href = `href="${p}/etl/"`;
    const header = home.slice(home.indexOf('<header'), home.indexOf('</header>'));
    const footer = home.slice(home.lastIndexOf('<footer'));
    assert.ok(header.includes(href), `${locale}: header link`);
    assert.ok(footer.includes(href), `${locale}: footer link`);
    if (stdAvailable()) assert.ok(header.indexOf(`href="${p}/std/"`) < header.indexOf(`href="${p}/concepts/"`), `${locale}: Pipes stays second in the header`);
    assert.equal(home.split('data-home-etl').length - 1, 1, `${locale}: exactly one ETL section on the home page`);
    const use = section(home, 'data-home-etl');
    assert.ok(use.includes(href), `${locale}: home section links to the page`);
    assert.ok(text(use).includes(dict(locale).etl.home.h));
    // the section shows the real input, the real command and the real output
    const blocks = codeBlocks(use);
    assert.ok(shows(blocks, RECORD.files['orders.csv']), `${locale}: home shows orders.csv`);
    assert.ok(shows(blocks, RECORD.steps.run.files['totals.csv']), `${locale}: home shows totals.csv`);
    assert.ok(blocks.some((c) => c.replace(/ \\\n\s+/g, ' ') === RECORD.steps.run.command), `${locale}: home shows the run command`);
  }
});

test('etl: ends with the shared strip — three cross-site links, this site marked, DataTug status from availability.json', () => {
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    assert.ok(html.indexOf('data-etl-strip') > html.indexOf('data-etl-verified'), `${rel}: the strip is the last section`);
    const strip = section(html, 'data-etl-strip');
    const p = prefix(locale);
    assert.ok(strip.includes(`href="https://openflange.org${p}/etl/"`), `${rel}: strip links to .org`);
    assert.ok(strip.includes(`href="https://openflange.com${p}/etl/"`), `${rel}: strip links to .com`);
    assert.ok(!strip.includes(`href="https://openflange.dev${p}/etl/"`), `${rel}: the current site's card is not a link`);
    assert.match(strip, /aria-current="page"/);
    assert.ok(text(strip).includes(uiDict(locale).etl.dev.title));
    assert.ok(strip.includes('href="https://datatug.app/"'));
    for (const [key, subject] of [['datatug-pipelines', 'runner'], ['datatug-designer', 'designer']]) {
      const st = availability.tools[key].status;
      assert.ok(strip.includes(`pill--${st}`) && text(strip).includes(uiDict(locale).datatugPill[subject][st]), `${rel}: DataTug ${subject} pill, ${st}, naming its subject`);
    }
    // body cross-links to the other two sites' ETL pages, in the page's language
    const body = html.slice(html.indexOf('data-etl-page'), html.indexOf('data-etl-strip'));
    assert.ok(body.includes(`href="https://openflange.org${p}/etl/"`) && body.includes(`href="https://openflange.com${p}/etl/"`), `${rel}: body cross-links`);
  }
});

test('etl: the record is the example directory, byte for byte', () => {
  assert.ok(fs.existsSync(ETL_DIR), `${ETL_DIR} is missing: the page quotes the files in sites/dev/vendor/etl-csv`);
  const disk = exampleFiles();
  assert.deepEqual(Object.keys(RECORD.files).sort(), Object.keys(disk).sort(), 'same set of files');
  for (const [rel, content] of Object.entries(disk)) assert.equal(RECORD.files[rel], content, `${rel} differs from src/data/etl.json — run scripts/etl-run.mjs`);
  assert.deepEqual(FILES.map((f) => f.path).sort(), Object.keys(disk).sort(), 'src/content/etl.mjs lists every file of the example');
  // the lockfile in the example is the one `openflange resolve` wrote during the recorded run
  assert.equal(RECORD.steps.resolve.files['openflange.lock.yaml'], disk['openflange.lock.yaml']);
});

test('etl: the page prints every file of the example byte for byte, in both languages', () => {
  for (const rel of Object.values(PAGES)) {
    const blocks = codeBlocks(read(b.out, rel));
    for (const f of FILES.filter((x) => x.show !== false)) assert.ok(shows(blocks, RECORD.files[f.path]), `${rel}: ${f.path} is not printed exactly`);
  }
});

test('etl: every command and its recorded output is on the page exactly; exit statuses are the documented ones', () => {
  assert.deepEqual(Object.keys(RECORD.steps), STEPS.map((s) => s.id));
  for (const s of STEPS) {
    assert.equal(RECORD.steps[s.id].command, s.command);
    assert.equal(RECORD.steps[s.id].exit, s.exit, `${s.id}: exit status`);
  }
  for (const rel of Object.values(PAGES)) {
    const blocks = codeBlocks(read(b.out, rel));
    for (const s of STEPS) {
      const r = RECORD.steps[s.id];
      assert.ok(blocks.some((c) => c.split('\n').includes(r.command)), `${rel}: command of step ${s.id}`);
      if (terminal(r)) assert.ok(blocks.includes(terminal(r)), `${rel}: output of step ${s.id}`);
      for (const [name, content] of Object.entries(r.files ?? {})) assert.ok(shows(blocks, content), `${rel}: ${name} produced by step ${s.id}`);
    }
  }
  // what the outputs say
  assert.equal(RECORD.steps.run.files['totals.csv'], 'customer,orders,total_cents\nada,2,4200\nbob,2,2550\ncy,1,450\n');
  assert.equal(RECORD.steps.run.files['rejected.ndjson'].trim().split('\n').length, 3);
  assert.match(RECORD.steps.strict.stderr, /^E_RUNTIME: /);
  assert.match(RECORD.steps.drift.stderr, /^E_LOCK: /);
  assert.match(RECORD.steps.test.stdout, /ok 7 tests passed in 2 files/);
});

// The example's README (upstream, byte-identical in openflange-go v0.0.1 and v0.0.2, not shown on the page) was verified with
// openflange 0.0.1. One output differs under v0.0.2, by design: `validate` compiles as `run` would and leaves the unbound optional
// output out, so it counts 9 edges where the README shows 10. Every other output must still match; when upstream refreshes the
// README for a newer release, this exception fails and must be removed.
const README_VERSION = 'openflange 0.0.1';
const README_LAG = { validate: 'valid: . (8 nodes, 10 edges)' };

test('etl: the README of the example quotes the same commands and outputs, and names the commit', () => {
  const readme = RECORD.files['README.md'];
  for (const s of STEPS) {
    const r = RECORD.steps[s.id];
    assert.ok(readme.includes(r.command), `README: command of ${s.id}`);
    if (README_LAG[s.id]) assert.ok(readme.includes(README_LAG[s.id]) && !readme.includes(terminal(r)), `README: ${s.id} still shows the ${README_VERSION} output`);
    else if (terminal(r)) assert.ok(stable(readme).includes(stable(terminal(r))), `README: output of ${s.id}`);
  }
  assert.ok(readme.includes(RECORD.files['orders.csv']));
  assert.ok(readme.includes(RECORD.steps.run.files['totals.csv']) && readme.includes(RECORD.steps.run.files['rejected.ndjson']));
  assert.match(RECORD.commit, /^[0-9a-f]{40}$/);
  const named = readme.match(/\b[0-9a-f]{40}\b/g) ?? [];
  if (named.length) assert.ok(named.includes(RECORD.commit), 'a commit named in the README is the one the record was made with');
  else assert.match(readme, /commit that\s+added this directory/, 'README says which commit it was verified with');
  assert.ok(readme.includes(README_VERSION), 'README names the version it was verified with');
  for (const rel of Object.values(PAGES)) {
    const html = read(b.out, rel);
    const line = html.slice(html.indexOf('data-etl-verified'), html.indexOf('</p>', html.indexOf('data-etl-verified')));
    assert.ok(line.includes(RECORD.commit) && text(line).includes(RECORD.version), `${rel}: footer line names version and commit`);
  }
});

test('etl: every standard pipe of the pipeline is used in pipeline.yaml and links to its catalogue page', { skip: stdAvailable() ? false : 'the standard library (STD_DIR) is not available: no catalogue to link to' }, () => {
  const pipeline = RECORD.files['pipeline.yaml'];
  const used = [...pipeline.matchAll(/^ {2}(\w+):\n {4}pipe: std:([a-z0-9-]+)$/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(used, STD_NODES, 'STD_NODES lists the std nodes of pipeline.yaml in order');
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    const p = prefix(locale);
    for (const [, name] of STD_NODES) {
      assert.ok(html.includes(`href="${p}/std/${name}/"`), `${rel}: link to /std/${name}/`);
      assert.ok(has(b.out, `${locale === 'ru' ? 'ru/' : ''}std/${name}/index.html`), `the catalogue page of std:${name} exists (${locale})`);
    }
    assert.ok(html.includes(`href="${p}/std/"`), `${rel}: link to the catalogue`);
  }
});

test('etl: honest about what it is not and what was not run; scheduling snippets are labelled illustrations', () => {
  assert.equal(CRON.split('\n').length, 5, 'the cron snippet is five lines');
  assert.ok(ACTIONS.includes(INSTALL) && INSTALL.endsWith('/cmd/openflange@v0.0.2'), 'the workflow installs release v0.0.2');
  assert.doesNotMatch(`${CRON}\n${ACTIONS}`, /cmd\/openflange@(?!v0\.0\.2\b)|@latest/, 'the only openflange version pinned is the release');
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    const d = dict(locale).etl;
    const body = text(html);
    const blocks = codeBlocks(html);
    assert.ok(blocks.includes(CRON) && blocks.includes(ACTIONS) && blocks.includes(INSTALL), `${rel}: snippets`);
    assert.ok(body.includes(d.schedule.cron) && body.includes(d.schedule.actions), `${rel}: both snippets are labelled as illustrations`);
    assert.ok(body.includes(text(d.schedule.p1)), `${rel}: not a scheduler`);
    for (const item of d.not.items) assert.ok(body.includes(item.h), `${rel}: ${item.h}`);
    assert.ok(body.includes(text(d.swap.callout)), `${rel}: says that the DuckDB and R variants were not run`);
    assert.ok(body.includes(d.swap.calloutTitle));
    assert.ok(html.includes(`href="${prefix(locale)}/concepts/batch/"`), `${rel}: links the batch concept`);
    assert.ok(has(b.out, 'concepts/batch/index.html'));
    assert.ok(html.includes('href="https://github.com/openflange/spec/blob/main/rfcs/0003-batch-mode.md"'), `${rel}: links RFC 0003`);
    assert.ok(body.includes(uiDict(locale).availability.custom['release-v002']), `${rel}: the CLI is labelled available — v0.0.2`);
  }
  assert.match(text(read(b.out, PAGES.en)), /OpenFlange is not a scheduler\./);
  assert.match(text(read(b.out, PAGES.en)), /Run it from cron, CI or your orchestrator\./);
});

test('etl: no Russian page links to an English internal page', () => {
  const html = read(b.out, PAGES.ru);
  const body = html.slice(html.indexOf('data-etl-page'), html.indexOf('data-etl-strip'));
  for (const [, href] of body.matchAll(/href="(\/[^"]*)"/g)) assert.ok(href.startsWith('/ru/'), `internal link ${href} on /ru/etl/`);
});

const bin = process.env.OPENFLANGE_BIN;
test('etl: the commands, run again with a real openflange binary, give the recorded output', { skip: bin && fs.existsSync(bin) ? false : 'set OPENFLANGE_BIN to an openflange binary to re-run the commands of /etl/ (the build itself needs neither Go nor the binary)' }, () => {
  const fresh = runSteps(bin, STEPS, exampleFiles());
  assert.deepEqual(compareSteps(RECORD.steps, fresh, stable), []);
  assert.equal(fresh.resolve.files['openflange.lock.yaml'], exampleFiles()['openflange.lock.yaml'], '`openflange resolve` writes the lockfile that is checked in');
});
