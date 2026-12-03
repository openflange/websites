// The catalogue of standard pipes (/std/ and /std/<name>/). The pages are generated from the specification
// repository, so every assertion here re-reads the manifests and test files and compares them with the built HTML.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build, read, has, pageWeight, withPagefindLang, BUDGET } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// YAML and the slugger come from the shared UI package (the site has no parser of its own).
const requireUi = createRequire(path.join(site, '../../packages/ui/package.json'));
const YAML = requireUi('yaml');
const { default: GithubSlugger } = await import(requireUi.resolve('github-slugger'));

const STD_DIR = path.resolve(site, process.env.STD_DIR || '../../../spec/std/0.1');
const SPEC_FILE = path.resolve(STD_DIR, '../../specs/std/v0.1.md');
const names = fs.existsSync(STD_DIR) ? fs.readdirSync(STD_DIR).filter((n) => fs.existsSync(path.join(STD_DIR, n, 'OPENFLANGE.md'))).sort() : [];
const manifest = (n) => YAML.parse(/^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(path.join(STD_DIR, n, 'OPENFLANGE.md'), 'utf8'))[1]);
const testsOf = (n) => {
  const dir = path.join(STD_DIR, n, 'tests');
  const f = fs.readdirSync(dir).filter((x) => /\.test\.ya?ml$/.test(x)).sort()[0];
  return { file: f, tests: YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8')).tests };
};
const dict = Object.fromEntries(['en', 'ru'].map((l) => [l, JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${l}.json`), 'utf8'))]));
const json = (rel) => JSON.parse(fs.readFileSync(path.join(site, rel), 'utf8'));
const runData = json('src/data/std-run.json');
const usecases = json('src/data/std-usecases.json');
const LANGS = [['en', ''], ['ru', 'ru/']];

const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<[^>]+>/g, ''));
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? decode(m[1]) : null; };
/** Every element carrying data-std-io: { tag, kind, port, form, pre (text of its <pre>, or null), html }. */
function cells(html) {
  const out = [];
  const re = /<div[^>]*\sdata-std-io="([^"]+)"[^>]*>/g;
  let m;
  const starts = [];
  while ((m = re.exec(html))) starts.push({ i: m.index, tag: m[0], kind: m[1] });
  starts.forEach((s, k) => {
    const chunk = html.slice(s.i, starts[k + 1]?.i ?? html.indexOf('</section>', s.i));
    const pre = /<pre[^>]*>([\s\S]*?)<\/pre>/.exec(chunk);
    out.push({ tag: s.tag, kind: s.kind, port: attr(s.tag, 'data-port'), form: attr(s.tag, 'data-form'), pre: pre ? text(pre[1]) : null, html: chunk });
  });
  return out;
}
const ndjson = (values) => values.map((v) => JSON.stringify(v)).join('\n');
const trimNl = (s) => s.replace(/\n+$/, '');

let b;
before(() => { b = build(site, 'std-full'); });

test('build succeeds and STD_DIR has pipes', () => {
  assert.equal(b.status, 0, b.log.slice(-3000));
  assert.ok(names.length >= 1, `no pipes in ${STD_DIR}`);
});

test('one page per directory of STD_DIR, in both languages, and nothing else under /std/', () => {
  for (const [, prefix] of LANGS) {
    for (const n of names) assert.ok(has(b.out, `${prefix}std/${n}/index.html`), `${prefix}std/${n}/`);
    const built = fs.readdirSync(path.join(b.out, prefix, 'std')).filter((d) => has(b.out, `${prefix}std/${d}/index.html`)).sort();
    assert.deepEqual(built, names, `${prefix}std/`);
  }
});

test('catalogue: one card per directory, grouped as the specification groups them, with anchors, glyphs, badges and the filter', () => {
  const spec = fs.readFileSync(SPEC_FILE, 'utf8');
  for (const [lang, prefix] of LANGS) {
    const html = read(b.out, `${prefix}std/index.html`);
    const cards = [...html.matchAll(/<li[^>]*\sdata-std-card="([^"]+)"[^>]*>/g)];
    assert.deepEqual(cards.map((m) => m[1]).sort(), names, `${lang}: cards`);
    assert.equal(Number(/data-std-count="(\d+)"/.exec(html)[1]), names.length);
    assert.equal((html.match(/class="std-glyph"/g) ?? []).length, names.length, `${lang}: one glyph per card`);
    assert.doesNotMatch(html, /<meta name="robots" content="noindex"/);
    assert.ok(html.includes(dict[lang].std.problem), `${lang}: problem line`);
    // Groups: the level-3 headings of section 5 of the normative document, in order, each with a stable id and a jump link.
    const groups = [...html.matchAll(/<section class="std-group" id="([^"]+)" data-std-group[^>]*>([\s\S]*?)<\/section>/g)];
    assert.deepEqual(groups.map((g) => g[1]), ['record-transformations', 'filtering-and-counting', 'routing', 'batching', 'windows', 'format-conversion', 'sources-and-sinks'], `${lang}: groups`);
    for (const [, id, body] of groups) {
      assert.ok(html.includes(`<a href="#${id}">`), `${lang}: jump link to ${id}`);
      assert.ok(body.includes(dict[lang].std.groups[id].title) && body.includes(dict[lang].std.groups[id].desc), `${lang}: ${id} title and description`);
      const section = new RegExp(`### 5\\.\\d+ ${dict.en.std.groups[id].title}\\n([\\s\\S]*?)(?=\\n### |\\n## )`).exec(spec);
      assert.ok(section, `the specification has a section "${dict.en.std.groups[id].title}"`);
      for (const m of body.matchAll(/data-std-card="([^"]+)"/g)) assert.match(section[1], new RegExp(`^#### .*std:${m[1]}\\b`, 'm'), `${m[1]} is defined in "${dict.en.std.groups[id].title}"`);
    }
    for (const m of cards) {
      const n = m[1];
      const mf = manifest(n);
      const li = html.slice(m.index, html.indexOf('</li>', m.index));
      assert.ok(li.includes(`href="/${prefix}std/${n}/"`), `${lang} ${n}: link`);
      assert.ok(li.includes(`data-status="${mf.maturity}"`), `${lang} ${n}: maturity ${mf.maturity}`);
      for (const r of mf.requires ?? []) assert.ok(li.includes(dict[lang].std.card.requires.replace('{name}', r)), `${lang} ${n}: requires ${r}`);
      const role = !mf.inputs ? 'extract' : !mf.outputs ? 'load' : 'transform';
      assert.equal(attr(m[0], 'data-role'), role, `${lang} ${n}: role`);
      assert.ok(li.includes(`>${dict[lang].std.role[role].tag}</span>`), `${lang} ${n}: role tag`);
      assert.ok(text(li).includes(`${usecases[n][lang].card.charAt(0).toLowerCase()}${usecases[n][lang].card.slice(1)}`), `${lang} ${n}: use case line`);
      // Optional ports are dashed in the glyph, and only they.
      const optional = [...Object.values(mf.inputs ?? {}), ...Object.values(mf.outputs ?? {})].filter((p) => p.required === false).length;
      assert.equal((li.match(/sg-opt/g) ?? []).length, optional, `${lang} ${n}: dashed edges`);
    }
    // Filter: hidden without JavaScript, announces through a live region, strings from the dictionary.
    assert.match(html, /<div class="std-tools" data-std-filter data-js-show hidden/);
    assert.match(html, /<p class="std-status" role="status" aria-live="polite" data-std-status>/);
    assert.equal((html.match(/data-std-role="/g) ?? []).length, 4);
    const strings = JSON.parse(/<script type="application\/json" id="of-i18n">([\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(strings.stdShown, dict[lang].std.filter.shown);
    assert.equal(strings.stdNone, dict[lang].std.filter.none);
  }
  const w = pageWeight(b.out, 'std/index.html');
  assert.ok(w.js <= BUDGET.jsGzip, `JS ${w.js} B gzip`);
  assert.ok(w.css <= BUDGET.cssGzip, `CSS ${w.css} B gzip`);
});

test('pipe page: linkable (canonical, pipe-specific title and Open Graph, copy-link on the h1, anchors on every section)', () => {
  for (const [lang, prefix] of LANGS) for (const n of names) {
    const html = read(b.out, `${prefix}std/${n}/index.html`);
    const mf = manifest(n);
    assert.ok(html.includes(`<link rel="canonical" href="https://openflange.dev/${prefix}std/${n}/"`), `${lang} ${n}: canonical`);
    const og = decode(/<meta property="og:title" content="([^"]*)"/.exec(html)[1]);
    assert.ok(og.includes(`std:${n}`), `${lang} ${n}: og:title ${og}`);
    const ogd = decode(/<meta property="og:description" content="([^"]*)"/.exec(html)[1]);
    const expected = lang === 'ru' ? dict.ru.std.descriptions[n] : mf.description;
    assert.ok(ogd.startsWith(text(expected.replace(/`/g, ''))), `${lang} ${n}: og:description starts with the pipe's description: ${ogd}`);
    assert.match(html, /<meta property="og:image" content="https:\/\/openflange\.dev\/og\.png"/);
    assert.match(html, /<h1 class="std-h1" id="pipe">[^<]*std:[a-z0-9-]+ <a class="anchor" href="#pipe" data-copy-link aria-label="[^"]+">#<\/a><\/h1>/, `${lang} ${n}: h1 copy link`);
    const sections = [...html.matchAll(/<section class="std-section" id="([^"]+)"[^>]*>\s*<h2 id="[^"]+">[^<]+<a class="anchor" href="#([^"]+)" data-copy-link/g)];
    assert.ok(sections.length >= 5, `${lang} ${n}: sections`);
    for (const s of sections) assert.equal(s[1], s[2]);
    for (const id of ['ports', 'parameters', 'when-to-use', 'example', 'reference']) assert.ok(sections.some((s) => s[1] === id), `${lang} ${n}: #${id}`);
    assert.equal(new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])).size, [...html.matchAll(/\sid="([^"]+)"/g)].length, `${lang} ${n}: duplicate id`);
    assert.match(html, /rel="prev"/); assert.match(html, /rel="next"/);
  }
});

test('pipe page: ports and parameters tables equal the manifest', () => {
  for (const [lang, prefix] of LANGS) for (const n of names) {
    const html = read(b.out, `${prefix}std/${n}/index.html`);
    const mf = manifest(n);
    const ports = [...html.matchAll(/<tr data-port="([^"]+)" data-dir="([^"]+)">([\s\S]*?)<\/tr>/g)].map((m) => ({ name: m[1], dir: m[2], row: m[3] }));
    const want = [...Object.entries(mf.inputs ?? {}).map(([k, v]) => ({ name: k, dir: 'input', ...v })), ...Object.entries(mf.outputs ?? {}).map(([k, v]) => ({ name: k, dir: 'output', ...v }))];
    assert.deepEqual(ports.map((p) => `${p.dir}:${p.name}`), want.map((p) => `${p.dir}:${p.name}`), `${lang} ${n}: ports`);
    ports.forEach((p, i) => {
      assert.ok(p.row.includes(`<code>${want[i].kind}</code>`), `${lang} ${n}.${p.name}: kind`);
      assert.ok(p.row.includes(`<td>${want[i].required === false ? dict[lang].std.pipe.no : dict[lang].std.pipe.yes}</td>`), `${lang} ${n}.${p.name}: required`);
    });
    const params = [...html.matchAll(/<tr data-param="[^"]*"[^>]*>/g)].map((m) => ({ name: attr(m[0], 'data-param'), type: attr(m[0], 'data-type'), required: attr(m[0], 'data-required') === 'true', default: attr(m[0], 'data-default') }));
    const wantParams = Object.entries(mf.parameters ?? {}).map(([k, v]) => ({ name: k, type: v.type, required: v.required === true, default: 'default' in v ? JSON.stringify(v.default) : null }));
    assert.deepEqual(params, wantParams, `${lang} ${n}: parameters`);
    if (wantParams.length) assert.ok(html.includes(`<caption>${dict[lang].std.pipe.params.caption.replace('{name}', n)}</caption>`), `${lang} ${n}: caption`);
    else assert.match(html, /data-std-noparams/, `${lang} ${n}: says it has no parameters`);
    for (const [k, v] of Object.entries(mf.parameters ?? {})) if (v.description) assert.ok(text(html).includes(text(v.description.replace(/`/g, ''))), `${lang} ${n}.${k}: description`);
  }
});

test('pipe page: the worked example is one test of the pipe, printed literally (parameters, inputs, outputs, pipeline node)', () => {
  const literal = (o) => o && (Array.isArray(o.values) || typeof o.text === 'string');
  for (const [lang, prefix] of LANGS) for (const n of names) {
    const html = read(b.out, `${prefix}std/${n}/index.html`);
    const { file, tests } = testsOf(n);
    const ex = /<div class="std-example" data-std-example data-test="([^"]*)">/.exec(html);
    assert.ok(ex, `${lang} ${n}: example block`);
    const t = tests.find((x) => x.name === decode(ex[1]));
    assert.ok(t, `${lang} ${n}: test "${ex[1]}" exists in ${file}`);
    assert.ok(html.includes(`href="https://github.com/openflange/spec/blob/main/std/0.1/${n}/tests/${file}"`), `${lang} ${n}: link to the test file`);
    // A test with literal expected output is preferred whenever the file has one.
    const best = tests.find((x) => x.expect?.status !== 'failed' && !x.expect?.error && Object.values(x.expect?.outputs ?? {}).some(literal));
    if (best) assert.equal(t.name, best.name, `${lang} ${n}: the first test with literal output is the example`);
    const section = html.slice(html.indexOf('<section class="std-section" id="example"'));
    const all = cells(section.slice(0, section.indexOf('</section>') + 10));
    const params = all.find((c) => c.kind === 'parameters');
    if (t.parameters && Object.keys(t.parameters).length) assert.deepEqual(JSON.parse(params.pre), t.parameters, `${lang} ${n}: parameters`);
    else assert.equal(params.pre, null, `${lang} ${n}: no parameters`);
    const inputs = all.filter((c) => c.kind === 'input' && c.port);
    assert.deepEqual(inputs.map((c) => c.port), Object.keys(t.inputs ?? {}), `${lang} ${n}: input ports`);
    for (const c of inputs) {
      const v = t.inputs[c.port];
      if (Array.isArray(v.values)) assert.equal(c.pre ?? '', ndjson(v.values), `${lang} ${n}: input ${c.port}`);
      else assert.equal(c.pre ?? '', trimNl(v.text), `${lang} ${n}: input ${c.port}`);
    }
    const failed = t.expect?.status === 'failed';
    const outputs = all.filter((c) => c.kind === 'output');
    if (failed) {
      const r = all.find((c) => c.kind === 'result');
      assert.equal(attr(r.tag, 'data-code'), t.expect.error.code, `${lang} ${n}: error code`);
      assert.ok(r.html.includes(`<code>${t.expect.error.code}</code>`));
      assert.equal(outputs.length, 0);
    } else {
      assert.deepEqual(outputs.map((c) => c.port), Object.keys(t.expect?.outputs ?? {}), `${lang} ${n}: output ports`);
      for (const c of outputs) {
        const v = t.expect.outputs[c.port];
        if (v.disabled) { assert.equal(c.form, 'disabled'); assert.equal(c.pre, null); }
        else if (Array.isArray(v.values)) assert.equal(c.pre ?? '', ndjson(v.values), `${lang} ${n}: output ${c.port}`);
        else if (typeof v.text === 'string') assert.equal(c.pre ?? '', trimNl(v.text), `${lang} ${n}: output ${c.port}`);
        else if (typeof v.count === 'number') { assert.equal(attr(c.tag, 'data-count'), String(v.count)); assert.equal(c.pre, null); }
        else assert.equal(c.pre, null);
      }
    }
    // The pipeline node: valid YAML that uses the pipe with exactly the test's parameters.
    const node = YAML.parse(all.find((c) => c.kind === 'node').pre);
    assert.deepEqual(Object.keys(node.nodes), [n]);
    assert.equal(node.nodes[n].pipe, `std:${n}`);
    assert.deepEqual(node.nodes[n].parameters ?? {}, t.parameters ?? {}, `${lang} ${n}: node parameters`);
    assert.deepEqual(Object.keys(node.nodes[n].inputs ?? {}), Object.keys(manifest(n).inputs ?? {}).filter((k) => manifest(n).inputs[k].required !== false), `${lang} ${n}: node inputs`);
    assert.ok(runData.nodes[n] === true || runData.nodes[n] === 'refused-as-in-the-test', `${n}: the node was validated with the CLI (${runData.nodes[n]})`);
  }
});

test('"Run it": shown exactly for the recorded, verified commands, with the output the command really printed', () => {
  assert.match(runData.verifiedAgainst.commit, /^[0-9a-f]{40}$/);
  for (const [lang, prefix] of LANGS) for (const n of names) {
    const html = read(b.out, `${prefix}std/${n}/index.html`);
    const rec = runData.commands[n];
    if (!rec) { assert.doesNotMatch(html, /data-std-run|id="run-it"/, `${lang} ${n}: no unverified command`); assert.ok(runData.skipped[n], `${n}: the reason is recorded`); continue; }
    const section = html.slice(html.indexOf('<section class="std-section" id="run-it"'));
    const all = cells(section.slice(0, section.indexOf('</section>') + 10));
    assert.equal(all.find((c) => c.kind === 'command').pre, rec.command, `${lang} ${n}: command`);
    assert.equal(all.find((c) => c.kind === 'stdout').pre, trimNl(rec.stdout), `${lang} ${n}: stdout`);
    for (const [f, content] of Object.entries(rec.files)) assert.equal(all.find((c) => c.kind === 'file' && attr(c.tag, 'data-file') === f).pre, trimNl(content), `${lang} ${n}: ${f}`);
    assert.ok(section.includes(`/commit/${runData.verifiedAgainst.commit}"`), `${lang} ${n}: commit link`);
    assert.equal(rec.test, decode(/data-std-example data-test="([^"]*)"/.exec(html)[1]), `${n}: the command belongs to the example shown`);
  }
});

test('"Run it": every recorded command reproduces with a real CLI', { skip: process.env.OPENFLANGE_BIN ? false : 'set OPENFLANGE_BIN to an openflange binary to execute the printed commands' }, async () => {
  const { verifyAll } = await import('../scripts/std-run.mjs');
  const fresh = verifyAll(process.env.OPENFLANGE_BIN);
  assert.deepEqual(fresh.commands, runData.commands);
  assert.deepEqual(fresh.nodes, runData.nodes);
  assert.deepEqual(fresh.scenes, runData.scenes);
  assert.deepEqual(fresh.sceneErrors, []);
});

test('normative links: every pipe links a section that exists in the specification, and its manifest source', () => {
  const slugger = new GithubSlugger();
  const headings = [];
  let fence = false;
  for (const line of fs.readFileSync(SPEC_FILE, 'utf8').replace(/^---[\s\S]*?\n---\n/, '').split('\n')) {
    if (/^\s*```/.test(line)) { fence = !fence; continue; }
    const m = !fence && /^#{1,6}\s+(.*)$/.exec(line);
    if (m) headings.push({ text: m[1].replace(/`/g, ''), id: slugger.slug(m[1].replace(/`/g, '')) });
  }
  const org = path.resolve(site, '../org/dist');
  const orgIds = (rel) => (fs.existsSync(path.join(org, rel)) ? new Set([...fs.readFileSync(path.join(org, rel), 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])) : null);
  for (const [lang, prefix] of LANGS) {
    const built = orgIds(`${prefix}std/v0.1/index.html`);
    for (const n of names) {
      const html = read(b.out, `${prefix}std/${n}/index.html`);
      const li = /<li data-std-normative>([\s\S]*?)<\/li>/.exec(html)[1];
      const href = /href="([^"]+)"/.exec(li)[1];
      const m = new RegExp(`^https://openflange\\.org/${prefix}std/v0\\.1/#(.+)$`).exec(href);
      assert.ok(m, `${lang} ${n}: ${href}`);
      const h = headings.find((x) => x.id === m[1]);
      assert.ok(h, `${lang} ${n}: #${m[1]} is not a heading of the specification`);
      assert.match(h.text, new RegExp(`std:${n}(?![a-z0-9-])`), `${lang} ${n}: the section "${h.text}" names the pipe`);
      if (built) assert.ok(built.has(m[1]), `${lang} ${n}: #${m[1]} is missing from the built org page`);
      assert.ok(html.includes(`<li data-std-source>`) && html.includes(`href="https://github.com/openflange/spec/tree/main/std/0.1/${n}"`), `${lang} ${n}: manifest source`);
    }
  }
});

test('manifest notes are rendered in English under translated chrome, with the "English is authoritative" note on Russian pages', () => {
  for (const n of names) {
    const body = fs.readFileSync(path.join(STD_DIR, n, 'OPENFLANGE.md'), 'utf8').replace(/^---[\s\S]*?\n---\n/, '');
    const firstPara = body.split(/\n\s*\n/).map((x) => x.trim()).find((x) => x && !x.startsWith('#') && !x.startsWith('Part of the'));
    const probe = firstPara?.replace(/^> ?/gm, '').replace(/[`*]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').slice(0, 60);
    for (const [lang, prefix] of LANGS) {
      const html = read(b.out, `${prefix}std/${n}/index.html`);
      const notes = /<div lang="en" data-std-notes[^>]*>([\s\S]*?)<\/div>\s*<\/section>/.exec(html);
      assert.ok(notes, `${lang} ${n}: notes`);
      if (probe) assert.ok(text(notes[1]).replace(/\s+/g, ' ').includes(probe), `${lang} ${n}: notes contain the manifest text "${probe}"`);
      assert.equal(html.includes(dict.ru.std.pipe.notes.englishTitle), lang === 'ru', `${lang} ${n}: authoritative-text note`);
    }
  }
});

test('Russian one-line descriptions: every pipe has one (fallback to English only through the allow-list); English ones equal the manifest', () => {
  const allow = json('src/data/std-ru-fallback.json');
  const missing = names.filter((n) => !dict.ru.std.descriptions[n]);
  assert.deepEqual(missing.filter((n) => !allow.includes(n)), [], 'pipes without a Russian description that are not allow-listed in src/data/std-ru-fallback.json');
  assert.deepEqual(allow.filter((n) => dict.ru.std.descriptions[n]), [], 'allow-listed pipes that do have a Russian description');
  for (const n of names) {
    const en = manifest(n).description;
    assert.equal(text(dict.en.std.descriptions[n]), en.replace(/`/g, ''), `en description of ${n} drifted from the manifest`);
    for (const [lang, prefix] of LANGS) {
      const shown = text(/<p class="lead" data-std-description>([\s\S]*?)<\/p>/.exec(read(b.out, `${prefix}std/${n}/index.html`))[1]);
      assert.equal(shown, lang === 'ru' && !missing.includes(n) ? text(dict.ru.std.descriptions[n]) : en.replace(/`/g, ''), `${lang} ${n}: description`);
    }
  }
  assert.deepEqual(Object.keys(dict.en.std.descriptions).filter((n) => !names.includes(n)), [], 'descriptions of pipes that no longer exist');
});

test('use cases: every pipe has them in both languages, the same number, and its page shows them', () => {
  for (const n of names) {
    const u = usecases[n];
    assert.ok(u?.en && u?.ru, `no use cases for ${n} in src/data/std-usecases.json`);
    assert.ok(u.en.card && u.ru.card && /[А-Яа-яЁё]/.test(u.ru.card), `${n}: card line`);
    assert.ok(u.en.when.length >= 2 && u.en.when.length <= 3, `${n}: two or three use cases`);
    assert.equal(u.ru.when.length, u.en.when.length, `${n}: en/ru use case count`);
    assert.equal(u.ru.instead.length, u.en.instead.length, `${n}: en/ru "instead" count`);
    const links = (list) => list.flatMap((s) => [...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).sort();
    assert.deepEqual(links([...u.ru.when, ...u.ru.instead]), links([...u.en.when, ...u.en.instead]), `${n}: links`);
    for (const h of links([...u.en.when, ...u.en.instead])) if (h.startsWith('/std/')) assert.ok(names.includes(h.split('/')[2]), `${n}: link to a pipe that does not exist: ${h}`);
    for (const [lang, prefix] of LANGS) {
      const html = read(b.out, `${prefix}std/${n}/index.html`);
      assert.equal((/<ul class="std-uses" data-std-when>([\s\S]*?)<\/ul>/.exec(html)[1].match(/<li>/g) ?? []).length, u[lang].when.length, `${lang} ${n}: use cases on the page`);
    }
  }
  assert.deepEqual(Object.keys(usecases).filter((n) => !names.includes(n)), [], 'use cases of pipes that no longer exist');
});

test('guides: en/ru parity (same files, headings, code); literal frames come from the specification; the worked pipeline is the real example', () => {
  const dir = path.join(site, 'src/content/std');
  const files = fs.readdirSync(dir);
  const of = (l) => files.filter((f) => f.endsWith(`.${l}.md`)).map((f) => f.replace(`.${l}.md`, '')).sort();
  assert.deepEqual(of('ru'), of('en'));
  const spec = fs.readFileSync(SPEC_FILE, 'utf8');
  for (const n of of('en')) {
    assert.ok(names.includes(n), `guide for a pipe that does not exist: ${n}`);
    const [en, ru] = ['en', 'ru'].map((l) => fs.readFileSync(path.join(dir, `${n}.${l}.md`), 'utf8'));
    const heads = (s) => s.split('\n').filter((l) => /^#{2,4} /.test(l)).map((l) => l.match(/^#+/)[0]);
    const code = (s) => [...s.matchAll(/```[\s\S]*?```/g)].map((m) => m[0].replace(/^ +/gm, ''));
    const hrefs = (s) => [...s.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]).sort();
    assert.deepEqual(heads(ru), heads(en), `${n}: headings`);
    assert.deepEqual(code(ru), code(en), `${n}: code blocks`);
    assert.deepEqual(hrefs(ru), hrefs(en), `${n}: links`);
    assert.match(ru, /[А-Яа-яЁё]{20}|[А-Яа-яЁё ]{40}/, `${n}: Russian guide is Russian`);
    for (const block of code(en).filter((c) => c.startsWith('```ndjson'))) for (const line of block.split('\n').slice(1, -1)) assert.ok(spec.includes(line), `${n}: frame not found verbatim in the specification: ${line}`);
    for (const [lang, prefix] of LANGS) {
      const html = read(b.out, `${prefix}std/${n}/index.html`);
      assert.match(html, /<div data-std-explainer>/, `${lang} ${n}: guide rendered`);
      for (const h of hrefs(en).filter((x) => x.startsWith('/'))) {
        const target = h.split('#')[0];
        const real = target.startsWith('/concepts/') && !has(b.out, `${target.slice(1)}index.html`) ? '/concepts/' : target;
        assert.ok(has(b.out, `${prefix}${real.slice(1)}index.html`), `${lang} ${n}: guide links ${h}`);
        if (h.includes('#')) assert.ok(read(b.out, `${prefix}${real.slice(1)}index.html`).includes(`id="${h.split('#')[1]}"`), `${lang} ${n}: anchor ${h}`);
      }
    }
  }
  const example = path.resolve(site, '../../../openflange-go/examples/r-moving-window/pipeline.yaml');
  if (fs.existsSync(example)) {
    const real = fs.readFileSync(example, 'utf8').split('\n').filter((l) => !l.startsWith('#')).join('\n').trim();
    assert.ok(fs.readFileSync(path.join(dir, 'window.en.md'), 'utf8').includes(real), 'the pipeline in the window guide is examples/r-moving-window/pipeline.yaml');
  }
});

test('illustrations: drawn from recorded real runs, two static SVG variants with title, description and a visible text', async () => {
  const { ILLUSTRATIONS } = await import('../src/data/std-illustrations.mjs');
  const { sceneKey } = await import('../src/lib/std.mjs');
  for (const [n, ill] of Object.entries(ILLUSTRATIONS)) {
    assert.ok(names.includes(n), `illustration for a pipe that does not exist: ${n}`);
    for (const scene of ill.scenes) assert.equal(runData.scenes[n]?.[scene.id]?.key, sceneKey(n, scene), `${n}/${scene.id}: no recording for this input — run scripts/std-run.mjs`);
    for (const [lang, prefix] of LANGS) {
      const html = read(b.out, `${prefix}std/${n}/index.html`);
      const fig = new RegExp(`<figure class="std-illus" data-std-illustration="${n}">([\\s\\S]*?)</figure>`).exec(html);
      assert.ok(fig, `${lang} ${n}: illustration`);
      const svgs = [...fig[1].matchAll(/<svg class="std-illus-svg std-illus-svg--(wide|narrow)"[^>]*role="img" aria-labelledby="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/g)];
      assert.deepEqual(svgs.map((s) => s[1]), ['wide', 'narrow'], `${lang} ${n}: variants`);
      for (const s of svgs) {
        assert.ok(s[3].includes(`<title id="${s[2].split(' ')[0]}">${dict[lang].std.illus[n].title}</title>`), `${lang} ${n}: title`);
        assert.match(s[3], /<desc id="[^"]+">[^<]{40,}<\/desc>/, `${lang} ${n}: desc`);
        assert.doesNotMatch(s[3], /<animate|<script|<set /, 'static');
      }
      assert.ok(text(fig[1].slice(fig[1].indexOf('<figcaption>'))).includes(text(dict[lang].std.illus[n].desc)), `${lang} ${n}: visible description`);
      // What is drawn is the recorded output: every item of every recorded output appears as a chip.
      const chipTexts = [...svgs[0][3].matchAll(/<g class="si-chip[^"]*"><rect[^>]*><text[^>]*>([^<]*)<\/text>/g)].map((m) => decode(m[1]));
      const tok = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' && !Array.isArray(v) && 'k' in v ? `${v.k}${v.v}` : JSON.stringify(v));
      // A lane made only of arrays (std:batch output) is drawn as frames around the elements; otherwise one chip per item.
      const lane = (values) => (values.length && values.every(Array.isArray) ? values.flat().map(tok) : values.flatMap((v) => (v?.window ? v.items.map(tok) : [tok(v)])));
      const expected = ill.scenes.flatMap((sc) => Object.values(runData.scenes[n][sc.id].outputs).flatMap(lane));
      for (const e of expected) assert.ok(chipTexts.filter((c) => c === e).length >= expected.filter((x) => x === e).length, `${lang} ${n}: recorded output item ${e} is drawn`);
    }
  }
});

test('machine-readable list, llms.txt, navigation, sitemap, home page and search know the catalogue', async () => {
  const index = JSON.parse(read(b.out, 'std/index.json'));
  assert.equal(index.available, true);
  assert.deepEqual(index.pipes.map((p) => p.name).sort(), names);
  for (const p of index.pipes) {
    assert.equal(p.id, `std:${p.name}`); assert.equal(p.url, `https://openflange.dev/std/${p.name}/`);
    assert.equal(p.description, manifest(p.name).description); assert.ok(p.group && p.title && p.normative.startsWith('https://openflange.org/std/v0.1/#'));
  }
  assert.ok(!has(b.out, 'ru/std/index.json'), 'the machine file exists once, unprefixed');
  const xml = read(b.out, 'sitemap-0.xml');
  for (const [lang, prefix] of LANGS) {
    const llms = read(b.out, `${prefix}llms.txt`);
    assert.ok(llms.includes(`(https://openflange.dev/${prefix}std/)`), `${lang}: llms catalogue link`);
    assert.ok(llms.includes('https://openflange.dev/std/index.json'), `${lang}: llms names the JSON list`);
    for (const n of names) {
      const line = llms.split('\n').find((l) => l.startsWith(`- [std:${n}](https://openflange.dev/${prefix}std/${n}/): `));
      assert.ok(line, `${lang}: llms line for ${n}`);
      assert.ok(line.endsWith(lang === 'ru' ? text(dict.ru.std.descriptions[n]) : manifest(n).description.replace(/`/g, '')), `${lang}: llms description of ${n}`);
      assert.ok(xml.includes(`<loc>https://openflange.dev/${prefix}std/${n}/</loc>`), `sitemap: ${prefix}std/${n}/`);
    }
    assert.ok(xml.includes(`<loc>https://openflange.dev/${prefix}std/</loc>`));
    const home = read(b.out, `${prefix}index.html`);
    const navLinks = /id="site-nav"[^>]*>\s*<nav[\s\S]*?<\/nav>/.exec(home)[0];
    const hrefs = [...navLinks.matchAll(/<a[^>]*href="([^"]+)"[^>]*>\s*([^<]*)/g)].map((m) => [m[1], m[2].trim()]);
    const i = hrefs.findIndex(([h]) => h === `/${prefix}std/`);
    assert.equal(i, 1, `${lang}: "Pipes" is the second navigation item (${JSON.stringify(hrefs.slice(0, 3))})`);
    assert.equal(hrefs[i][1], dict[lang].nav.pipes);
    assert.ok(home.slice(home.indexOf('<main')).includes(`href="/${prefix}std/"`), `${lang}: home page links the catalogue`);
  }
  const urls = (pf, q) => pf.search(q).then((s) => Promise.all(s.results.slice(0, 8).map(async (r) => (await r.data()).url)));
  const en = await withPagefindLang(b.out, 'en', (pf) => urls(pf, 'duplicate webhook deliveries'));
  assert.ok(en.some((u) => u === '/std/distinct/' || u === '/std/'), en.join(', '));
  const ru = await withPagefindLang(b.out, 'ru', (pf) => urls(pf, 'повторные доставки вебхуков'));
  assert.ok(ru.some((u) => u.startsWith('/ru/std/')), ru.join(', '));
});

test('a pipe the specification does not place in a group is kept, under "Other"', async () => {
  const { loadStd } = await import('../src/lib/std.mjs');
  const dir = path.join(site, 'test/fixtures/std-other/0.1');
  const std = loadStd({ dir, spec: path.join(site, 'test/fixtures/std-other/spec.md') });
  assert.deepEqual(std.pipes.map((p) => `${p.group}:${p.name}`), ['record-transformations:map', 'other:frobnicate']);
  assert.deepEqual(std.groups.map((g) => g.id), ['record-transformations', 'other']);
  assert.equal(std.byName.get('frobnicate').anchor, null);
  assert.equal(std.byName.get('frobnicate').normativeUrl, 'https://openflange.org/std/v0.1/');
  assert.equal(std.byName.get('frobnicate').example.name, 'passes through', 'the first test with literal output is the example');
  assert.ok(dict.en.std.groups.other.title && dict.ru.std.groups.other.title);
  // With the real specification every directory is mapped: an unmapped pipe is a signal to look at the document.
  const real = loadStd();
  assert.deepEqual(real.pipes.filter((p) => p.group === 'other').map((p) => p.name), [], 'pipes in STD_DIR that the standard library document does not define');
  for (const g of real.groups) assert.ok(dict.en.std.groups[g.id] && dict.ru.std.groups[g.id], `group "${g.id}" has no title/description in the dictionaries`);
});

test('honest empty state: without STD_DIR the catalogue says so, is noindex and is absent from navigation, sitemap and llms.txt', () => {
  const m = build(site, 'std-empty', { STD_DIR: 'test/fixtures/no-such-directory' });
  assert.equal(m.status, 0, m.log.slice(-3000));
  for (const [lang, prefix] of LANGS) {
    const html = read(m.out, `${prefix}std/index.html`);
    assert.match(html, /<meta name="robots" content="noindex"/, `${lang}: noindex`);
    assert.ok(html.includes(dict[lang].std.empty.title), `${lang}: says what happened`);
    assert.doesNotMatch(html, /data-std-card="|data-pagefind-body/, `${lang}: no cards, not indexed`);
    assert.deepEqual(fs.readdirSync(path.join(m.out, prefix, 'std')).filter((d) => fs.statSync(path.join(m.out, prefix, 'std', d)).isDirectory()), [], `${lang}: no pipe pages`);
    const home = read(m.out, `${prefix}index.html`);
    assert.doesNotMatch(home, new RegExp(`href="/${prefix}std/`), `${lang}: not linked from the home page or the navigation`);
    assert.doesNotMatch(read(m.out, `${prefix}llms.txt`), /\/std\/(?!v0)/, `${lang}: not in llms.txt`);
  }
  assert.doesNotMatch(read(m.out, 'sitemap-0.xml'), /\/std\//, 'not in the sitemap');
  assert.deepEqual(JSON.parse(read(m.out, 'std/index.json')).pipes, []);
});
