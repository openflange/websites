// "For AI agents": /agents/, /ru/agents/, /agents.md and /llms-full.txt.
// One content module (src/content/agents.mjs) renders the page and the Markdown; the commands and their output come from
// a record (src/data/agents-run.json) made with the real CLI by scripts/agents-run.mjs. These tests keep them in step:
// record = page = Markdown, byte for byte; and, when OPENFLANGE_BIN names a binary, every command is run again and
// compared with the record. Without OPENFLANGE_BIN that one test is skipped and says so.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, withPagefindLang, headerRules } from '../../../scripts/test-helpers.mjs';
import { FILES, FILE_ORDER, CUSTOM, STEPS, CASES, INSTALL, stable } from '../src/content/agents-example.mjs';
import { DATA_FILE, runAll, compare } from '../scripts/agents-run.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const record = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const dict = (locale) => JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${locale}.json`), 'utf8'));
const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The exact text of every code block on a page: tags removed, entities decoded, whitespace untouched. */
const htmlBlocks = (html) => [...html.matchAll(/<pre\b[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')).replace(/\n+$/, ''));
/** The exact text of every fenced block of a Markdown text (fences of three or more backticks). */
function mdBlocks(md) {
  const out = [];
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const open = /^(`{3,})[\w-]*$/.exec(lines[i]);
    if (!open) continue;
    const body = [];
    for (i++; i < lines.length && lines[i] !== open[1]; i++) body.push(lines[i]);
    out.push(body.join('\n').replace(/\n+$/, ''));
  }
  return out;
}
const article = (html) => { const a = html.indexOf('<article'); return html.slice(a, html.indexOf('</article>', a)); };
const inlineCode = (html) => [...html.replace(/<pre\b[\s\S]*?<\/pre>/g, '').matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')));
const PAGES = { en: 'agents/index.html', ru: 'ru/agents/index.html' };
const trim = (s) => s.replace(/\n+$/, '');

let b;
before(() => {
  b = build(site, 'agents');
  assert.equal(b.status, 0, b.log.slice(-3000));
});

test('agents: the record covers every documented command and was made with an identified runner', () => {
  const ids = [...STEPS, ...CASES.flatMap((c) => [c, ...(c.fixed ? [c.fixed] : [])]), ...Object.values(CUSTOM).flatMap((c) => c.steps ?? [])].map((s) => s.id);
  for (const id of ids) assert.ok(record.steps[id], `no recorded run for "${id}"`);
  assert.match(record.runner.commit, /^[0-9a-f]{40}$/);
  assert.equal(typeof record.runner.dirty, 'boolean', 'the record says whether the source tree had uncommitted changes');
  assert.match(record.runner.version, /^openflange \d+\.\d+\.\d+/);
  assert.match(record.recorded, /^\d{4}-\d{2}-\d{2}$/);
  for (const c of CASES) for (const code of c.codes ?? []) assert.ok(record.steps[c.id].output.includes(code), `${c.id}: the recorded output names ${code}`);
});

test('agents: recorded transcripts and example files are on the page and in the Markdown byte for byte', () => {
  const md = mdBlocks(read(b.out, 'agents.md'));
  const page = htmlBlocks(read(b.out, PAGES.en));
  for (const [id, s] of Object.entries(record.steps)) {
    for (const [where, blocks] of [['agents.md', md], ['/agents/', page]]) {
      assert.ok(blocks.includes(s.command), `${where}: command of "${id}" (${s.command})`);
      if (trim(s.output)) assert.ok(blocks.includes(trim(s.output)), `${where}: output of "${id}"`);
    }
  }
  const files = [...FILE_ORDER.map(([p]) => FILES[p]), ...Object.values(CUSTOM).flatMap((c) => Object.values(c.files ?? {}))];
  assert.ok(files.length >= 5);
  for (const f of files) for (const [where, blocks] of [['agents.md', md], ['/agents/', page]]) assert.ok(blocks.includes(trim(f)), `${where}: file starting "${f.slice(0, 50)}"`);
  assert.ok(md.includes(INSTALL) && page.includes(INSTALL), 'the install command');
});

test('agents: every code block and every inline command of the HTML page is in agents.md, and nothing more', () => {
  const mdText = read(b.out, 'agents.md');
  const md = mdBlocks(mdText);
  const page = htmlBlocks(article(read(b.out, PAGES.en)));
  assert.ok(page.length > 60, `the page has code blocks (${page.length})`);
  assert.deepEqual(page, md, 'same code blocks, same order');
  const missing = [...new Set(inlineCode(article(read(b.out, PAGES.en))))].filter((c) => !mdText.includes(c));
  assert.deepEqual(missing, [], 'inline code of the page that agents.md lacks');
});

test('agents: the Russian page has exactly the same code as the English one', () => {
  assert.deepEqual(htmlBlocks(article(read(b.out, PAGES.ru))), htmlBlocks(article(read(b.out, PAGES.en))));
  assert.match(read(b.out, PAGES.ru), /<html[^>]* lang="ru"/);
});

test('agents: stable anchors, readable without scripts, TechArticle JSON-LD, Markdown alternate, footer link, no top-nav item', () => {
  const ids = ['definition', 'fit', 'install', 'files', 'file-manifest', 'file-pipeline', 'file-test', 'loop', 'loop-validate', 'loop-test', 'loop-run', 'loop-lock', 'custom', 'errors', 'std', 'batch', 'decide'];
  for (const [locale, rel] of Object.entries(PAGES)) {
    const html = read(b.out, rel);
    const d = dict(locale).agentsPage;
    for (const id of ids) assert.match(html, new RegExp(`<h[23] id="${id}"`), `${rel}: #${id}`);
    assert.equal(canonical(html), `https://openflange.dev${locale === 'ru' ? '/ru' : ''}/agents/`);
    assert.ok(html.includes(`<title>${d.title} · `), `${rel}: title`);
    assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="/agents.md"'), `${rel}: Markdown alternate`);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((x) => x['@type'] === 'TechArticle');
    assert.ok(ld, `${rel}: TechArticle JSON-LD`);
    assert.equal(ld.inLanguage, locale);
    assert.ok(ld.headline && ld.description && ld.url.endsWith('/agents/'));
    const art = article(html);
    assert.ok(!/<details|hidden=|<template/.test(art), `${rel}: nothing in the article is collapsed or hidden`);
    assert.ok(!/\{[a-zA-Z]+\}/.test(art.replace(/<pre\b[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>/g, '')), `${rel}: no unfilled placeholder`);
    const footer = html.slice(html.indexOf('<footer'));
    const href = `${locale === 'ru' ? '/ru' : ''}/agents/`;
    assert.ok(footer.includes(`href="${href}"`), `${rel}: footer links to ${href}`);
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.ok(!header.includes(`>${d.navLabel}</a>`), `${rel}: no top-navigation item`);
  }
  const home = read(b.out, 'index.html');
  assert.ok(home.slice(home.indexOf('<footer')).includes('href="/agents/"'), 'the footer of every page links to /agents/');
});

test('agents: agents.md is plain Markdown with the definition, every section and no HTML or unfilled placeholder', () => {
  const md = read(b.out, 'agents.md');
  const d = dict('en').agentsPage;
  assert.ok(md.startsWith(`# ${d.title}\n`), 'starts with the title');
  for (const key of Object.keys(d.h)) assert.ok(new RegExp(`^#{2,3} ${d.h[key].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm').test(md), `heading "${d.h[key]}"`);
  const prose = md.split('\n').filter((l, i, all) => !/^`{3,}/.test(l)).join('\n').replace(/`[^`\n]*`/g, '');
  assert.ok(!/<\/?(div|span|p|a|figure|pre|code|table)\b/.test(prose), 'no HTML tags');
  assert.ok(!/\{(project|install|commit|date|version|repo|stdCount|stdVersion|path|exit|url)\}/.test(md), 'no unfilled placeholder');
  assert.ok(md.includes(record.runner.commit.slice(0, 12)), 'names the runner commit');
  assert.ok(md.includes('openflange resolve') && md.includes('--locked'));
  assert.ok(!/^\s*openflange lock\b/m.test(md), 'does not invent a lock command');
  assert.ok(Buffer.byteLength(md) < 120 * 1024, 'stays a single readable file');
});

test('agents: the standard-pipe table is generated from STD_DIR and the page still builds without it', () => {
  const stdDir = path.resolve(site, process.env.STD_DIR || '../../../spec/std/0.1');
  const names = fs.existsSync(stdDir) ? fs.readdirSync(stdDir).filter((n) => fs.existsSync(path.join(stdDir, n, 'OPENFLANGE.md'))) : [];
  const md = read(b.out, 'agents.md');
  for (const n of names) assert.ok(md.includes(`std:${n}`), `agents.md lists std:${n}`);
  const none = build(site, 'agents-nostd', { STD_DIR: path.join(site, '.test-dist', 'no-such-std') });
  assert.equal(none.status, 0, none.log.slice(-3000));
  assert.ok(has(none.out, 'agents.md') && has(none.out, PAGES.en) && has(none.out, 'llms-full.txt'));
  assert.deepEqual(mdBlocks(read(none.out, 'agents.md')), htmlBlocks(article(read(none.out, PAGES.en))));
});

test('agents: llms.txt and /ru/llms.txt list /agents.md first, then the HTML page and llms-full.txt', () => {
  for (const [rel, page] of [['llms.txt', 'https://openflange.dev/agents/'], ['ru/llms.txt', 'https://openflange.dev/ru/agents/']]) {
    const txt = read(b.out, rel);
    const links = [...txt.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);
    assert.equal(links[0], 'https://openflange.dev/agents.md', `${rel}: first link`);
    assert.ok(links.includes(page), `${rel}: links ${page}`);
    assert.ok(links.includes('https://openflange.dev/llms-full.txt'), `${rel}: links llms-full.txt`);
  }
});

test('agents: llms-full.txt has every part under its source URL, with code blocks intact', () => {
  const txt = read(b.out, 'llms-full.txt');
  const d = dict('en');
  const sources = [...txt.matchAll(/^Source: (\S+)$/gm)].map((m) => m[1]);
  const concepts = fs.readdirSync(path.join(b.out, 'concepts'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `https://openflange.dev/concepts/${e.name}/`);
  assert.ok(concepts.length >= 5);
  const etl = fs.existsSync(path.join(site, 'src/content/etl.mjs')) && has(b.out, 'etl/index.html');
  const want = ['https://openflange.dev/quickstart/', ...concepts, 'https://openflange.dev/cli/', 'https://openflange.dev/std/', ...(etl ? ['https://openflange.dev/etl/'] : [])];
  assert.deepEqual([...sources].sort(), [...want].sort(), 'one part per source page');
  assert.equal(sources[0], 'https://openflange.dev/quickstart/');
  const part = (url) => { const at = txt.indexOf(`Source: ${url}\n`); const end = txt.indexOf('\n---\n\nSource: ', at); return txt.slice(at, end < 0 ? undefined : end); };
  const pages = { 'https://openflange.dev/quickstart/': 'quickstart/index.html', 'https://openflange.dev/cli/': 'cli/index.html', ...(etl ? { 'https://openflange.dev/etl/': 'etl/index.html' } : {}), ...Object.fromEntries(concepts.map((u) => [u, `${u.slice('https://openflange.dev/'.length)}index.html`])) };
  for (const [url, rel] of Object.entries(pages)) {
    const html = read(b.out, rel);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const h1 = decode(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(main)[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    const p = part(url);
    assert.ok(p.includes(`\n# ${h1}\n`), `${url}: the part starts with the page title "${h1}"`);
    const blocks = mdBlocks(p);
    const shown = htmlBlocks(main);
    assert.ok(shown.length > 0, `${url}: the page has code blocks`);
    for (const c of shown) assert.ok(blocks.includes(c), `${url}: code block starting "${c.slice(0, 60)}" is intact in llms-full.txt`);
  }
  assert.match(part('https://openflange.dev/std/'), /^\| \[?`std:/m, 'the standard-pipe table');
  assert.ok(part('https://openflange.dev/cli/').includes('openflange validate'), 'the command table');
  assert.ok(!/<(div|span|figure|pre|button|svg|article|section)\b/.test(txt), 'no HTML left');
  assert.ok(txt.startsWith(`# ${d.agentsPage.full.h1}\n`));
});

test('agents: _headers serves agents.md as Markdown and llms-full.txt as text, both with CORS', () => {
  const rules = headerRules(b.out);
  const of = (p) => rules.find((r) => r.pattern === p)?.headers ?? {};
  const get = (h, name) => Object.entries(h).find(([k]) => k.toLowerCase() === name)?.[1];
  assert.equal(get(of('/agents.md'), 'content-type'), 'text/markdown; charset=utf-8');
  assert.equal(get(of('/agents.md'), 'access-control-allow-origin'), '*');
  assert.equal(get(of('/llms-full.txt'), 'content-type'), 'text/plain; charset=utf-8');
  assert.equal(get(of('/llms-full.txt'), 'access-control-allow-origin'), '*');
});

test('agents: both pages are in the sitemap and in the Pagefind index of their language', async () => {
  const xml = read(b.out, 'sitemap-0.xml');
  for (const u of ['https://openflange.dev/agents/', 'https://openflange.dev/ru/agents/']) assert.ok(xml.includes(`<loc>${u}</loc>`), `sitemap: ${u}`);
  for (const [lang, q, url] of [['en', 'E_UNCONNECTED', '/agents/'], ['ru', 'E_UNCONNECTED', '/ru/agents/']]) {
    const urls = await withPagefindLang(b.out, lang, async (pf) => Promise.all((await pf.search(q)).results.map(async (r) => (await r.data()).url)));
    assert.ok(urls.includes(url), `${lang}: search for ${q} finds ${url} (got ${urls.join(', ')})`);
  }
});

test('agents: the simulation record is kept, dated and labelled as a manual simulation', () => {
  const sim = fs.readFileSync(path.join(site, 'test/fixtures/agent-simulation.md'), 'utf8');
  assert.match(sim, /manual simulation/i);
  assert.match(sim, /not an automated test/i);
  assert.match(sim, /\b\d{4}-\d{2}-\d{2}\b/);
  assert.equal((sim.match(/^## Prompt \d/gm) ?? []).length, 5);
});

test('agents: the recorded commands print the same thing when run again (needs OPENFLANGE_BIN)', { skip: process.env.OPENFLANGE_BIN ? false : 'OPENFLANGE_BIN is not set: the transcripts were compared with the record only, not re-run. Set OPENFLANGE_BIN=/path/to/openflange to run every command again.' }, () => {
  const { steps, skipped } = runAll(process.env.OPENFLANGE_BIN);
  const diffs = compare(record.steps, steps, skipped);
  assert.deepEqual(diffs, [], `output differs from src/data/agents-run.json:\n${JSON.stringify(diffs, null, 2).slice(0, 4000)}`);
  assert.equal(stable('completed in 12ms'), stable('completed in 3µs'), 'durations are masked');
});

test('agents: the plugin-install note agrees with the home-page claim (verified with Claude Code 2.1.336 on 2026-12-04), in /agents/, /ru/agents/ and /agents.md', () => {
  const ui = (locale) => JSON.parse(fs.readFileSync(path.join(site, `../../packages/ui/src/i18n/${locale}.json`), 'utf8'));
  for (const [locale, rel, stale] of [['en', 'agents/index.html', /end to end/], ['ru', 'ru/agents/index.html', /пока не проверялась/]]) {
    const note = dict(locale).agentsPage.install.notes.find((n) => n.includes('/plugin install'));
    assert.ok(note.includes('Claude Code 2.1.336'), `${locale}: install note names the verified Claude Code version`);
    assert.doesNotMatch(note, stale, `${locale}: install note still says the install was not run`);
    assert.ok(ui(locale).agents.skillsValidated.includes('Claude Code 2.1.336'), `${locale}: home-page claim`);
    assert.ok(read(b.out, rel).includes('2.1.336'), `${rel}: note rendered`);
  }
  const md = read(b.out, 'agents.md');
  assert.ok(md.includes('Verified with Claude Code 2.1.336 on 2026-12-04') && !/has not yet been run end to end/.test(md), 'agents.md');
});
