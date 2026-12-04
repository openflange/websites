// /etl/ — "Building blocks for your ETL". The page is derived from two real sources at build time (the registry
// index and the standard library in STD_DIR); these tests rebuild it from different inputs and check that it follows.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, withPagefindLang } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(site, '.test-dist', '_etl-inputs'); // small inputs only; kept out of the system temp directory
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const missing = path.join(tmp, 'does-not-exist.json');
const sampleIndex = JSON.parse(fs.readFileSync(path.join(site, 'fixtures/index.sample.json'), 'utf8'));
const realStd = path.resolve(site, process.env.STD_DIR || '../../../spec/std/0.1');
const realIndexPath = path.resolve(site, '../../../registry/dist/index.json');
const dirsOf = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'OPENFLANGE.md'))).map((e) => e.name).sort() : []);

// A "real" index (no sample flag) with pipes in every stage, derived from the fixture.
const EXPECT = {
  'sample-lowercase': 'extract',       // ports: no inputs
  'sample-country-name': 'extract',    // no ports in the index, keyword "source"
  'sample-r-summary': 'load',          // ports: no outputs
  'sample-slugify': 'load',            // no ports in the index, keyword "sink"
  'sample-order-totals': 'transform',  // no ports in the index, no telling keyword
};
const { 'x-sample': _s, 'x-sample-notice': _n, ...indexHead } = sampleIndex;
const fullIndex = {
  ...indexHead,
  pipes: sampleIndex.pipes.map((p) => {
    const q = structuredClone(p);
    if (q.name === 'sample-lowercase') delete q['x-ports'].inputs;
    if (q.name === 'sample-r-summary') q['x-ports'].outputs = {};
    if (q.name === 'sample-slugify') { delete q['x-ports']; q.keywords.push('sink'); q.description += ' Writes to PostgreSQL.'; }
    if (q.name === 'sample-country-name') { delete q['x-ports']; q.keywords.push('source'); }
    if (q.name === 'sample-order-totals') delete q['x-ports'];
    return q;
  }),
};
const stageOf = (p) => EXPECT[p.name] ?? 'transform';
const full = path.join(tmp, 'full/index.json');
fs.mkdirSync(path.dirname(full));
fs.writeFileSync(full, JSON.stringify(fullIndex));
// The same index without its sources and sinks.
const reducedIndex = { ...fullIndex, pipes: fullIndex.pipes.filter((p) => stageOf(p) === 'transform') };
const reduced = path.join(tmp, 'reduced/index.json');
fs.mkdirSync(path.dirname(reduced));
fs.writeFileSync(reduced, JSON.stringify(reducedIndex));
// A synthetic standard library: three pipes, plus a directory without a manifest that must not be shown.
const fakeStd = path.join(tmp, 'std/9.9');
const manifest = (id, ports) => `---\nspec: openflange.org/pipe/v0.1\nid: ${id}\nversion: 0.1.0\ntitle: Test ${id}\ndescription: Synthetic test manifest.\n${ports}---\n# ${id}\n`;
for (const [id, ports] of [['t-source', 'outputs:\n  out: {kind: records}\n'], ['t-step', 'inputs:\n  in: {kind: records}\noutputs:\n  out: {kind: records}\n'], ['t-sink', 'inputs:\n  in: {kind: records}\n']]) {
  fs.mkdirSync(path.join(fakeStd, id), { recursive: true });
  fs.writeFileSync(path.join(fakeStd, id, 'OPENFLANGE.md'), manifest(id, ports));
}
fs.mkdirSync(path.join(fakeStd, 'not-a-pipe'));

let sample, all, less;
before(() => {
  sample = build(site, 'etl-sample', { REGISTRY_INDEX: missing, ALLOW_SAMPLE_INDEX: '1', PUBLISH_OVDB_DISCOVERY: '', STD_DIR: realStd });
  all = build(site, 'etl-full', { REGISTRY_INDEX: full, ALLOW_SAMPLE_INDEX: '', PUBLISH_OVDB_DISCOVERY: '', STD_DIR: fakeStd });
  less = build(site, 'etl-reduced', { REGISTRY_INDEX: reduced, ALLOW_SAMPLE_INDEX: '', PUBLISH_OVDB_DISCOVERY: '', STD_DIR: path.join(tmp, 'no-std') });
});

/** Every block rendered on a built /etl/ page: [{source, stage, id}]. */
const blocks = (html) => [...html.matchAll(/<li[^>]*data-etl-block="(std|registry)"[^>]*data-stage="(extract|transform|load)"[^>]*data-id="([^"]+)"/g)].map((m) => ({ source: m[1], stage: m[2], id: m[3] }));
const ids = (list, source, stage) => list.filter((b) => b.source === source && (!stage || b.stage === stage)).map((b) => b.id).sort();
const PAGES = [['etl/index.html', ''], ['ru/etl/index.html', '/ru']];

test('builds succeed', () => {
  for (const b of [sample, all, less]) assert.equal(b.status, 0, b.log.slice(-3000));
});

test('/etl/ exists in both languages with canonical, hreflang, one h1, and is in the sitemap and llms.txt', () => {
  for (const b of [sample, all, less]) {
    for (const [rel, pre] of PAGES) {
      assert.ok(has(b.out, rel), rel);
      const html = read(b.out, rel);
      assert.equal(canonical(html), `https://openflange.com${pre}/etl/`);
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
      for (const [lang, href] of [['en', 'https://openflange.com/etl/'], ['ru', 'https://openflange.com/ru/etl/'], ['x-default', 'https://openflange.com/etl/']])
        assert.ok(html.includes(`<link rel="alternate" hreflang="${lang}" href="${href}"`), `${rel}: hreflang ${lang}`);
      assert.match(html, /<meta property="og:image" content="https:\/\/openflange\.com\/og\.png"/);
    }
    const sitemap = read(b.out, 'sitemap-0.xml');
    assert.ok(sitemap.includes('<loc>https://openflange.com/etl/</loc>') && sitemap.includes('<loc>https://openflange.com/ru/etl/</loc>'));
    assert.match(read(b.out, 'llms.txt'), /- \[Building blocks for your ETL\]\(https:\/\/openflange\.com\/etl\/\): .*Not a scheduler/);
    assert.match(read(b.out, 'ru/llms.txt'), /- \[Строительные блоки для вашего ETL\]\(https:\/\/openflange\.com\/ru\/etl\/\): .*не планировщик/);
  }
  assert.match(read(sample.out, 'etl/index.html'), /<h1>Building blocks for your ETL<\/h1>/);
  assert.match(read(sample.out, 'ru/etl/index.html'), /<h1>Строительные блоки для вашего ETL<\/h1>/);
  assert.match(read(sample.out, 'etl/index.html'), /<html lang="en"/);
  assert.match(read(sample.out, 'ru/etl/index.html'), /<html lang="ru"/);
});

test('linked from the header navigation, the footer and one home-page section, in both languages', () => {
  for (const [pre, label] of [['', 'Building an ETL job'], ['/ru', 'Собираете ETL']]) {
    const home = read(sample.out, `${pre.slice(1) ? `${pre.slice(1)}/` : ''}index.html`);
    const header = /<header[\s\S]*?<\/header>/.exec(home)[0];
    const footer = /<footer[\s\S]*?<\/footer>/.exec(home)[0];
    assert.ok(header.includes(`href="${pre}/etl/"`), 'header nav');
    assert.ok(footer.includes(`href="${pre}/etl/"`), 'footer');
    const section = /<section[^>]*data-home-etl[\s\S]*?<\/section>/.exec(home)[0];
    assert.ok(section.includes(label) && section.includes(`href="${pre}/etl/"`), 'home section');
    assert.equal((home.match(/data-home-etl/g) ?? []).length, 1);
    // existing navigation items are still there, in their order, with ETL right after "Standard pipes"
    const hrefs = [...header.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    const order = [`https://openflange.dev${pre}/std/`, `${pre}/etl/`, `${pre}/registry-data/`, `${pre}/contribute/`, `${pre}/private-registries/`].map((h) => hrefs.indexOf(h));
    assert.ok(order.every((i) => i >= 0) && order.every((i, k) => k === 0 || i > order[k - 1]), `nav order: ${order}`);
  }
});

test('every registry pipe of the build’s index appears in exactly one stage; nothing else is rendered', () => {
  for (const [b, index, stdDir] of [[sample, sampleIndex, realStd], [all, fullIndex, fakeStd], [less, reducedIndex, null]]) {
    for (const [rel, pre] of PAGES) {
      const html = read(b.out, rel);
      const list = blocks(html);
      const want = index.pipes.map((p) => p.id).sort();
      assert.deepEqual(ids(list, 'registry'), want, `${rel}: registry blocks`);
      assert.equal(new Set(ids(list, 'registry')).size, want.length, 'no pipe twice');
      const stdWant = stdDir ? dirsOf(stdDir) : [];
      assert.deepEqual(ids(list, 'std'), stdWant, `${rel}: standard blocks equal the directories of STD_DIR`);
      assert.equal(list.length, want.length + stdWant.length, 'no block from neither source');
      // registry blocks link to their page here; standard blocks to openflange.dev
      for (const p of index.pipes) assert.ok(html.includes(`<a href="${pre}/pipes/${p.publisher}/${p.name}/"`), p.id);
      for (const n of stdWant) assert.ok(html.includes(`<a href="https://openflange.dev${pre}/std/${n}/"`), n);
      // the numbers on the page are the numbers of the data
      assert.ok(html.includes(`data-etl-total="${want.length + stdWant.length}" data-etl-std="${stdWant.length}" data-etl-registry="${want.length}"`));
      const not = /<section[^>]*data-etl-not[\s\S]*?<\/section>/.exec(html)[0].replace(/<[^>]+>/g, '');
      assert.ok(not.includes(String(want.length + stdWant.length)), 'block count in "what this is not"');
      assert.match(not, pre ? /не планировщик[\s\S]*не хранилище данных[\s\S]*не каталог из сотен коннекторов/ : /Not a scheduler[\s\S]*Not a warehouse[\s\S]*Not a catalogue of hundreds of connectors/);
    }
  }
});

test('stage rule: ports first, then keywords, then transform; the rule is stated on the page', () => {
  const html = read(all.out, 'etl/index.html');
  const list = blocks(html);
  for (const p of fullIndex.pipes) assert.equal(list.find((b) => b.id === p.id).stage, stageOf(p), p.id);
  assert.deepEqual(ids(list, 'std', 'extract'), ['t-source']);
  assert.deepEqual(ids(list, 'std', 'transform'), ['t-step']);
  assert.deepEqual(ids(list, 'std', 'load'), ['t-sink']);
  const rule = /<p[^>]*data-etl-rule[^>]*>([\s\S]*?)<\/p>/.exec(html)[1];
  assert.match(rule, /no inputs means a source \(Extract\), no outputs means a sink \(Load\), everything else is a Transform/);
  assert.match(rule, /no port list for 3 of its 8 entries/);
  // the fixture carries ports for every entry, so the sentence about missing ports is absent there
  assert.doesNotMatch(/<p[^>]*data-etl-rule[^>]*>([\s\S]*?)<\/p>/.exec(read(sample.out, 'etl/index.html'))[1], /no port list/);
  // real standard library: sources have no inputs, sinks no outputs
  const real = blocks(read(sample.out, 'etl/index.html'));
  for (const n of dirsOf(realStd)) {
    const fm = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(path.join(realStd, n, 'OPENFLANGE.md'), 'utf8'))[1];
    const want = !/^inputs:/m.test(fm) ? 'extract' : !/^outputs:/m.test(fm) ? 'load' : 'transform';
    assert.equal(real.find((b) => b.source === 'std' && b.id === n).stage, want, `std:${n}`);
  }
  if (dirsOf(realStd).length) assert.match(read(sample.out, 'etl/index.html'), /ships with every conformant runner, not a registry entry/);
});

test('honest gaps: an empty registry stage says so and links to /contribute/; missing targets come from the text', () => {
  const gap = (html, s) => new RegExp(`<p[^>]*data-etl-gap="${s}"[\\s\\S]*?</p>`).exec(html)?.[0] ?? null;
  // full index: every stage has registry blocks, so no gap note
  for (const s of ['extract', 'transform', 'load']) assert.equal(gap(read(all.out, 'etl/index.html'), s), null, s);
  // reduced index (sources and sinks removed) and the fixture (transforms only): gaps in extract and load
  for (const b of [less, sample]) {
    for (const [rel, pre] of PAGES) {
      const html = read(b.out, rel);
      for (const s of ['extract', 'load']) {
        const g = gap(html, s);
        assert.ok(g, `${rel}: gap note for ${s}`);
        assert.ok(g.includes(`href="${pre}/contribute/"`), 'gap links to contribute');
      }
      assert.equal(gap(html, 'transform'), null);
      assert.match(html, pre ? /В реестре пока нет ни одного источника\./ : /No registry source is published yet\./);
    }
  }
  // "Writes to PostgreSQL." is in the full index only
  assert.doesNotMatch(read(all.out, 'etl/index.html'), /data-etl-missing-target="sqlDatabase"/);
  assert.match(read(all.out, 'etl/index.html'), /data-etl-missing-target="warehouse"/);
  assert.match(read(less.out, 'etl/index.html'), /data-etl-missing-target="sqlDatabase"/, 'the sink that mentioned it is gone');
});

test('no standard library: only registry blocks, with a note; snippets appear only when their blocks exist', () => {
  for (const [rel, pre] of PAGES) {
    const html = read(less.out, rel);
    assert.match(html, /data-etl-no-std/);
    assert.ok(html.includes(`href="https://openflange.dev${pre}/std/"`));
    assert.doesNotMatch(html, /data-etl-std-snippet/);
    assert.doesNotMatch(html, /data-etl-block="std"/);
  }
  assert.doesNotMatch(read(all.out, 'etl/index.html'), /data-etl-no-std|data-etl-std-snippet/, 'synthetic std has no file-source');
  const html = read(sample.out, 'etl/index.html');
  if (dirsOf(realStd).includes('file-source')) {
    assert.match(html, /data-etl-std-snippet/);
    const text = html.replace(/<[^>]+>/g, '');
    for (const s of ['std:file-source', 'std:filter', 'std:file-sink', 'orders.outputs.out', 'paid.outputs.out', '--grant filesystem.read=./data --grant filesystem.write=./out']) assert.ok(text.includes(s), s);
  }
  // registry reference: publisher/name@major.minor of a pipe that is in the index
  const reg = /<div data-etl-registry-snippet[\s\S]*?<\/figure>/.exec(html)[0].replace(/<[^>]+>/g, '');
  assert.ok(sampleIndex.pipes.some((p) => reg.includes(`pipe: ${p.id}@${p.latest.split('.').slice(0, 2).join('.')}`)), reg);
});

test('sample-data banner and noindex apply to /etl/ on fixture builds only', () => {
  for (const [rel] of PAGES) {
    assert.match(read(sample.out, rel), /data-sample-banner/);
    assert.match(read(sample.out, rel), /name="robots" content="noindex"/);
    assert.doesNotMatch(read(all.out, rel), /data-sample-banner/);
    assert.doesNotMatch(read(all.out, rel), /name="robots" content="noindex"/);
  }
});

test('ends with the shared ETL strip: this site marked, the other entry points linked, DataTug statuses (CLI pipelines, designer) from the availability file', () => {
  const availability = JSON.parse(fs.readFileSync(path.resolve(site, '../dev/src/data/availability.json'), 'utf8'));
  const runner = availability.tools['datatug-pipelines'].status;
  const status = availability.tools['datatug-designer'].status;
  for (const [rel, pre] of PAGES) {
    const html = read(sample.out, rel);
    const strip = /<section[^>]*data-etl-strip[\s\S]*?<\/section>/.exec(html)[0];
    for (const href of [`https://openflange.org${pre}/etl/`, `https://openflange.dev${pre}/etl/`, 'https://datatug.app/']) assert.ok(strip.includes(`href="${href}"`), href);
    assert.ok(!strip.includes(`href="https://openflange.com${pre}/etl/"`), 'the current site is not linked');
    assert.match(strip, /aria-current="page"/);
    assert.ok(strip.includes(`pill--${status}`) && strip.includes('data-datatug="datatug-designer"'), `DataTug designer pill ${status}`);
    assert.ok(strip.includes(`pill--${runner}`) && strip.includes('data-datatug="datatug-pipelines"'), `DataTug CLI pipelines pill ${runner}`);
    // the body cross-links the other two ETL pages as well
    const body = html.slice(0, html.indexOf('data-etl-strip'));
    assert.ok(body.includes(`href="https://openflange.org${pre}/etl/"`) && body.includes(`href="https://openflange.dev${pre}/etl/"`));
  }
});

test('Pagefind indexes /etl/ per language, and it is not a directory (kind:pipe) result', async () => {
  for (const [lang, url, q] of [['en', '/etl/', 'scheduler'], ['ru', '/ru/etl/', 'планировщик']]) {
    await withPagefindLang(sample.out, lang, async (pf) => {
      const r = await pf.search(q);
      const urls = await Promise.all(r.results.map(async (x) => (await x.data()).url));
      assert.ok(urls.includes(url), `${lang}: ${urls.join(', ')}`);
      const pipes = await pf.search(null, { filters: { kind: 'pipe' } });
      assert.equal(pipes.results.length, sampleIndex.pipes.length);
    });
  }
});

test('overrides file: only valid stages, and every id exists in the real registry index when it is present', () => {
  const { overrides } = JSON.parse(fs.readFileSync(path.join(site, 'src/data/etl-stages.json'), 'utf8'));
  for (const [id, stage] of Object.entries(overrides)) assert.ok(['extract', 'transform', 'load'].includes(stage), `${id}: ${stage}`);
  if (!fs.existsSync(realIndexPath)) return;
  const real = new Set(JSON.parse(fs.readFileSync(realIndexPath, 'utf8')).pipes.map((p) => p.id));
  for (const id of Object.keys(overrides)) assert.ok(real.has(id), `override for unknown pipe ${id}`);
});
