// Recipes: /recipes/ and /recipes/<slug>/ (+ /ru/…).
// Every recipe page is generated from test/fixtures/recipes/<slug>/files/ (the complete files of the recipe) and
// transcript.json beside it (the real output of every command, recorded by scripts/recipes-run.mjs). These tests keep
// page and fixture in step byte for byte and, when OPENFLANGE_BIN names a binary, run every command again.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, withPagefindLang } from '../../../scripts/test-helpers.mjs';
import { metaDescription } from '../../../packages/ui/src/lib/meta.mjs';
import { RECIPES, FIXTURES, INSTALL, transcript, terminal, stable } from '../src/content/recipes/index.mjs';
import { recipeFiles, runRecipe, compareRuns } from '../scripts/recipes-run.mjs';
import { stdAvailable, stdNames } from '../src/lib/std-dir.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dict = (locale) => JSON.parse(fs.readFileSync(path.join(site, `src/i18n/${locale}.json`), 'utf8'));
const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** The exact text of every code block on a page: tags removed, entities decoded, whitespace untouched. */
const codeBlocks = (html) => [...html.matchAll(/<pre\b[^>]*><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')));
/** A code block shows a file exactly, give or take the file's final newline. */
const shows = (blocks, content) => blocks.some((b) => b === content || `${b}\n` === content);
/** Inline markup removed without adding spaces: what a reader sees of one paragraph. */
const inline = (html) => decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const LOCALES = ['en', 'ru'];
const prefix = (locale) => (locale === 'ru' ? '/ru' : '');
const page = (locale, slug) => `${locale === 'ru' ? 'ru/' : ''}recipes/${slug ? `${slug}/` : ''}index.html`;
const article = (html) => html.slice(html.indexOf('data-recipe='), html.indexOf('data-recipe-verified'));
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const goRepo = path.resolve(site, process.env.OPENFLANGE_GO || '../../../openflange-go');

let b;
before(() => {
  b = build(site, 'recipes-full'); // an own name: other test files of this site build at the same time
  assert.equal(b.status, 0, b.log.slice(-3000));
});

test('recipes: the seven recipes exist, each with a complete fixture and a recorded run of every command', () => {
  assert.deepEqual(RECIPES.map((r) => r.slug), ['csv-to-ndjson', 'join-database-csv', 'deduplicate-validate', 'api-per-row-batch', 'summarise-with-llm', 'moving-average', 'mask-personal-data']);
  assert.deepEqual(fs.readdirSync(FIXTURES).sort(), RECIPES.map((r) => r.slug).sort(), 'one fixture directory per recipe');
  for (const r of RECIPES) {
    const disk = recipeFiles(r.slug);
    assert.deepEqual(r.files.map((f) => f.path).sort(), Object.keys(disk).sort(), `${r.slug}: the recipe lists exactly the files of its fixture`);
    for (const [rel, content] of Object.entries(disk)) assert.ok(content.length > 0 && !content.includes('\r'), `${r.slug}: ${rel}`);
    const rec = transcript(r.slug);
    assert.match(rec.commit, /^[0-9a-f]{40}$/, `${r.slug}: commit`);
    assert.match(rec.version, /^openflange \d+\.\d+\.\d+ /, `${r.slug}: version`);
    assert.deepEqual(Object.keys(rec.steps), r.commands.map((c) => c.id), `${r.slug}: one recorded run per command, in order`);
    for (const c of r.commands) {
      assert.equal(rec.steps[c.id].command, c.command, `${r.slug}/${c.id}: command`);
      assert.equal(rec.steps[c.id].exit, c.exit, `${r.slug}/${c.id}: exit status`);
      for (const f of c.files ?? []) assert.ok(typeof rec.steps[c.id].files[f] === 'string' && rec.steps[c.id].files[f].length > 0, `${r.slug}/${c.id}: ${f} was written`);
    }
    // every file and every command is used by exactly one visible step
    assert.deepEqual(r.steps.flatMap((s) => s.files ?? []).sort(), r.files.map((f) => f.path).sort(), `${r.slug}: every file is printed in one step`);
    assert.deepEqual(r.steps.flatMap((s) => s.commands ?? []), r.commands.map((c) => c.id), `${r.slug}: every command is shown, in the order it was run`);
    // the last step is the portable test, and it passed
    const last = r.steps.at(-1);
    assert.equal(last.id, 'test');
    assert.ok(last.files.every((f) => /\.test\.yaml$|\/tests\//.test(f)) && last.files.some((f) => f.endsWith('.test.yaml')), `${r.slug}: the test step prints the test files`);
    assert.match(rec.steps.test.command, /^openflange test /);
    assert.match(rec.steps.test.stdout, /\nok \d+ tests passed in \d+ files? /, `${r.slug}: recorded test run passed`);
    assert.doesNotMatch(rec.steps.test.stdout, /FAIL/);
  }
  assert.equal(new Set(RECIPES.map((r) => transcript(r.slug).commit)).size, 1, 'all recipes were recorded with the same build');
});

test('recipes: every page exists in both languages with title, description, canonical, hreflang and one h1', () => {
  for (const locale of LOCALES) {
    const d = dict(locale).recipes;
    for (const slug of [null, ...RECIPES.map((r) => r.slug)]) {
      const rel = page(locale, slug);
      assert.ok(has(b.out, rel), `${rel} missing`);
      const html = read(b.out, rel);
      const loc = `/recipes/${slug ? `${slug}/` : ''}`;
      assert.match(html, new RegExp(`<html[^>]* lang="${locale}"`));
      assert.equal(canonical(html), `https://openflange.dev${prefix(locale)}${loc}`);
      for (const [lang, href] of [['en', `https://openflange.dev${loc}`], ['ru', `https://openflange.dev/ru${loc}`], ['x-default', `https://openflange.dev${loc}`]])
        assert.ok(html.includes(`<link rel="alternate" hreflang="${lang}" href="${href}"`), `${rel}: hreflang ${lang}`);
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${rel}: one h1`);
      const title = slug ? d.items[slug].title : d.title;
      assert.ok(html.includes(`<title>${title} · `), `${rel}: title`);
      const description = slug ? `${d.items[slug].question} ${d.items[slug].summary}` : d.description;
      assert.ok(decode(html).includes(`<meta name="description" content="${metaDescription(description)}"`), `${rel}: description`);
      if (locale === 'ru') assert.match(text(html.slice(html.indexOf('<h1'))), /[А-Яа-я]{4,}/, `${rel}: Russian text`);
    }
  }
});

test('recipes: the question is a heading; problem, need, steps, limits and related pages follow in that order', () => {
  for (const locale of LOCALES) {
    const d = dict(locale).recipes;
    for (const r of RECIPES) {
      const html = read(b.out, page(locale, r.slug));
      const item = d.items[r.slug];
      const h2 = [...html.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => [m[1], text(m[2])]);
      const ids = h2.map(([id]) => id).filter((id) => ['problem', 'need', 'steps', 'not-run', 'limits', 'related'].includes(id));
      assert.deepEqual(ids, ['problem', 'need', 'steps', ...(r.notRun ? ['not-run'] : []), 'limits', 'related'], `${r.slug} (${locale}): sections`);
      assert.ok(h2.find(([id]) => id === 'problem')[1].startsWith(item.question), `${r.slug} (${locale}): the question is the first heading`);
      assert.match(item.question, /\?$/);
      const body = text(article(html));
      for (const p of item.problem) assert.ok(body.includes(text(p)), `${r.slug} (${locale}): problem paragraph`);
      assert.ok(item.limits.length >= 5, `${r.slug}: limits`);
      for (const x of item.limits) assert.ok(body.includes(text(x)), `${r.slug} (${locale}): limit "${text(x).slice(0, 40)}…"`);
      assert.ok(codeBlocks(html).includes(INSTALL), `${r.slug} (${locale}): install command`);
    }
  }
});

test('recipes: every file of a recipe is printed on its page byte for byte, in both languages', () => {
  for (const locale of LOCALES) for (const r of RECIPES) {
    const blocks = codeBlocks(read(b.out, page(locale, r.slug)));
    for (const [rel, content] of Object.entries(recipeFiles(r.slug))) assert.ok(shows(blocks, content), `${page(locale, r.slug)}: ${rel} is not printed exactly`);
  }
});

test('recipes: every command and its recorded output is on the page exactly, in both languages', () => {
  for (const locale of LOCALES) for (const r of RECIPES) {
    const rel = page(locale, r.slug);
    const blocks = codeBlocks(read(b.out, rel));
    const rec = transcript(r.slug);
    let at = -1;
    for (const c of r.commands) {
      const s = rec.steps[c.id];
      const i = blocks.findIndex((x, n) => n > at && x === s.command);
      assert.ok(i > at, `${rel}: command ${c.id} is shown, after the previous one`);
      at = i;
      if (terminal(s)) assert.equal(blocks[i + 1], terminal(s), `${rel}: the output of ${c.id} follows its command`);
      for (const [name, content] of Object.entries(s.files ?? {})) assert.ok(shows(blocks, content), `${rel}: ${name} written by ${c.id}`);
    }
  }
});

test('recipes: what the recorded runs say', () => {
  const steps = (slug) => transcript(slug).steps;
  const lines = (s) => s.trim().split('\n');
  let s = steps('csv-to-ndjson');
  assert.deepEqual(lines(s.run.files['contacts.ndjson']).map((l) => JSON.parse(l)), [
    { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', age: 36, newsletter: true },
    { id: 2, name: 'Grace Hopper', email: 'grace@example.org', age: null, newsletter: false },
    { id: 3, name: 'Turing, Alan', email: 'alan@example.com', age: 41, newsletter: true }]);
  assert.equal(lines(s.run.files['rejected.ndjson']).length, 2);
  assert.match(s.strict.stderr, /^E_RUNTIME: /);
  assert.equal(s.arrowBack.stdout, s.run.files['contacts.ndjson'], 'the Arrow stream reads back as the same records');
  s = steps('join-database-csv');
  assert.deepEqual(lines(s.run.files['joined.ndjson']).map((l) => JSON.parse(l).order_id), [1001, 1002, 1003, 1006]);
  assert.deepEqual(lines(s.run.files['unmatched.ndjson']).map((l) => JSON.parse(l)).map((x) => [x.order_id, x.customer]), [[1004, null], [1005, null]]);
  assert.match(s.refused.stderr, /E_PERMISSION: /);
  s = steps('deduplicate-validate');
  assert.deepEqual(lines(s.run.files['clean.ndjson']).map((l) => JSON.parse(l).email), ['ada@example.com', 'bob@example.org', 'erin@example.com']);
  assert.equal(lines(s.run.files['rejected.ndjson']).length, 2);
  assert.match(s.bound.stderr, /^E_RESOURCE: /);
  s = steps('api-per-row-batch');
  assert.equal(lines(s.run.stdout).length, 8);
  assert.equal(s.log.stdout, 'POST /v1/countries 200 codes=8\n', 'eight records, one request');
  assert.equal(s.logBatch.stdout, 'POST /v1/countries 200 codes=8\nPOST /v1/countries 200 codes=3\nPOST /v1/countries 200 codes=3\nPOST /v1/countries 200 codes=2\n', '--batch 3: three requests');
  s = steps('summarise-with-llm');
  assert.match(s.run.stdout, /^6 feedback item\(s\)\..*\[mock summary - no model was called\]\n$/);
  assert.match(s.subset.stdout, /^2 feedback item\(s\)\./);
  assert.match(s.refused.stderr, /^E_PERMISSION: /);
  s = steps('moving-average');
  assert.deepEqual(lines(s.run.stdout).map((l) => JSON.parse(l)).map((x) => [x.sensor, x.mean]), [['a', 20], ['a', 30], ['b', 100], ['a', 40]]);
  assert.equal(lines(s.frames.stdout).length, 4);
  assert.equal(lines(s.size.stdout).length, 6);
  s = steps('mask-personal-data');
  assert.equal(s.run.files['masked.ndjson'], '"a**********e@example.com"\n"**@example.org"\n"g***e@navy.example"\n');
  assert.deepEqual(JSON.parse(s.run.files['rejected.ndjson']), { value: 'linus-at-example.net', reason: 'expected exactly one @' });
  assert.match(s.strict.stderr, /^E_RUNTIME: /);
  // no personal data other than the address reaches the export
  assert.doesNotMatch(s.run.files['masked.ndjson'] + s.params.stdout, /Ada|Lovelace|Grace|Hopper|GB|US/);
});

test('recipes: HowTo JSON-LD has exactly the visible steps, in order, in both languages', () => {
  for (const locale of LOCALES) for (const r of RECIPES) {
    const rel = page(locale, r.slug);
    const html = read(b.out, rel);
    const howto = jsonLd(html).filter((x) => x['@type'] === 'HowTo');
    assert.equal(howto.length, 1, `${rel}: one HowTo`);
    const item = dict(locale).recipes.items[r.slug];
    assert.equal(howto[0].name, item.question);
    assert.equal(howto[0].inLanguage, locale);
    assert.equal(howto[0].url, `https://openflange.dev${prefix(locale)}/recipes/${r.slug}/`);
    const visible = [...html.matchAll(/<section class="recipe-step" data-recipe-step="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => ({
      id: m[1],
      name: text(/<span data-recipe-step-name[^>]*>([\s\S]*?)<\/span><\/h3>/.exec(m[2])[1]),
      text: inline(/<p data-recipe-step-text[^>]*>([\s\S]*?)<\/p>/.exec(m[2])[1]),
      anchor: /<h3 id="([^"]+)"/.exec(m[2])[1],
    }));
    assert.deepEqual(visible.map((s) => s.id), r.steps.map((s) => s.id), `${rel}: visible steps`);
    assert.equal(howto[0].step.length, visible.length, `${rel}: as many HowTo steps as visible steps`);
    howto[0].step.forEach((s, i) => {
      assert.equal(s['@type'], 'HowToStep');
      assert.equal(s.position, i + 1);
      assert.equal(s.name, visible[i].name, `${rel}: name of step ${i + 1}`);
      assert.equal(s.text.replace(/\s+/g, ' '), visible[i].text, `${rel}: text of step ${i + 1}`);
      assert.equal(s.url, `${howto[0].url}#${visible[i].anchor}`);
      assert.equal(visible[i].name, item.steps[visible[i].id].h);
    });
  }
  for (const locale of LOCALES) {
    const list = jsonLd(read(b.out, page(locale))).find((x) => x['@type'] === 'ItemList');
    assert.deepEqual(list.itemListElement.map((x) => x.url), RECIPES.map((r) => `https://openflange.dev${prefix(locale)}/recipes/${r.slug}/`));
  }
});

test('recipes: each page links the standard pipes it uses, its concepts, its examples and the agent guide; each names the commit', () => {
  for (const locale of LOCALES) for (const r of RECIPES) {
    const rel = page(locale, r.slug);
    const html = read(b.out, rel);
    const p = prefix(locale);
    const links = html.slice(html.indexOf('data-recipe-links'), html.indexOf('data-recipe-verified'));
    const yaml = Object.values(recipeFiles(r.slug)).join('\n') + r.commands.map((c) => c.command).join('\n');
    for (const name of r.std) {
      assert.ok(yaml.includes(`std:${name}`), `${r.slug}: std:${name} is really used by the recipe`);
      if (stdAvailable()) {
        assert.ok(links.includes(`href="${p}/std/${name}/"`), `${rel}: link to /std/${name}/`);
        assert.ok(has(b.out, `${locale === 'ru' ? 'ru/' : ''}std/${name}/index.html`), `/std/${name}/ exists (${locale})`);
      }
    }
    if (stdAvailable()) for (const name of stdNames()) if (new RegExp(`std:${name}\\b(?!-)`).test(yaml)) assert.ok(r.std.includes(name), `${r.slug}: uses std:${name} but does not link it`);
    for (const c of r.concepts) { assert.ok(links.includes(`href="${p}/concepts/${c}/"`), `${rel}: concept ${c}`); assert.ok(has(b.out, `concepts/${c}/index.html`)); }
    for (const e of r.examples) { assert.ok(links.includes(`href="${p}/examples/${e}/"`), `${rel}: example ${e}`); assert.ok(has(b.out, `examples/${e}/index.html`)); }
    assert.ok(links.includes(`href="${p}/agents/"`), `${rel}: agent guide`);
    const line = html.slice(html.indexOf('data-recipe-verified'), html.indexOf('</p>', html.indexOf('data-recipe-verified')));
    const rec = transcript(r.slug);
    assert.ok(line.includes(rec.commit) && text(line).includes(rec.version), `${rel}: names version and commit`);
    assert.ok(line.includes(`sites/dev/test/fixtures/recipes/${r.slug}/`), `${rel}: names the fixture directory`);
  }
  for (const locale of LOCALES) {
    const p = prefix(locale);
    assert.ok(read(b.out, page(locale, 'api-per-row-batch')).includes(`href="${p}/concepts/batch/"`), 'the batch recipe links the batch concept');
    assert.ok(read(b.out, page(locale, 'api-per-row-batch')).includes('href="https://github.com/openflange/spec/blob/main/rfcs/0003-batch-mode.md"'), 'and RFC 0003');
    assert.ok(read(b.out, page(locale, 'moving-average')).includes(`href="${p}/examples/r-moving-window/"`), 'the window recipe links the R example');
  }
});

test('recipes: honest about what was not run — Parquet, DuckDB, R, a real model, a real API', () => {
  for (const locale of LOCALES) {
    const items = dict(locale).recipes.items;
    const body = (slug) => text(article(read(b.out, page(locale, slug))));
    for (const [slug, i] of [['csv-to-ndjson', 0], ['join-database-csv', 0], ['api-per-row-batch', 0], ['moving-average', 6], ['mask-personal-data', 0]])
      assert.ok(body(slug).includes(text(items[slug].limits[i])), `${slug} (${locale}): limit ${i}`);
    const llm = read(b.out, page(locale, 'summarise-with-llm'));
    const notRun = RECIPES.find((r) => r.slug === 'summarise-with-llm').notRun;
    assert.ok(text(llm).includes(text(items['summarise-with-llm'].notRun.p1)), `llm (${locale}): says the real provider was not run`);
    assert.ok(codeBlocks(llm).includes(notRun.code), `llm (${locale}): quotes the README command`);
    // the only "output" of a model on the page is the mock's, and it says so itself
    assert.ok(codeBlocks(llm).filter((c) => /feedback item\(s\)\./.test(c) && !/def |summary \+=|values:|pattern:/.test(c)).every((c) => c.includes('[mock summary - no model was called]')));
  }
  const en = dict('en').recipes.items;
  assert.match(en['csv-to-ndjson'].limits[0], /No Parquet/);
  assert.match(en['join-database-csv'].limits[0], /SQLite, not DuckDB/);
  assert.match(en['api-per-row-batch'].limits[0], /stand-in/);
  assert.match(en['moving-average'].limits[6], /R version is not verified/);
  assert.match(en['summarise-with-llm'].notRun.p1, /Neither was run for this page/);
  assert.match(fs.readFileSync(path.join(FIXTURES, 'api-per-row-batch/files/fake-api.py'), 'utf8'), /LOCAL STAND-IN .* Not a real service/);
  // no secret and no real endpoint in any fixture
  for (const r of RECIPES) for (const [rel, content] of Object.entries(recipeFiles(r.slug))) {
    assert.doesNotMatch(content, /\bsk-[A-Za-z0-9_-]{20,}|API_KEY\s*=\s*\S/, `${r.slug}/${rel}`);
    for (const [, host] of content.matchAll(/https?:\/\/([a-z0-9.-]+)/g)) assert.ok(['127.0.0.1', 'openflange.org'].includes(host), `${r.slug}/${rel}: ${host}`);
  }
});

test('recipes: files marked as copies are byte-identical to openflange-go (when it is checked out next to this repository)', { skip: fs.existsSync(path.join(goRepo, 'examples')) ? false : `openflange-go is not checked out at ${goRepo}: the verbatim copies cannot be compared` }, () => {
  let n = 0;
  for (const r of RECIPES) {
    for (const f of r.files.filter((x) => x.from)) {
      assert.equal(recipeFiles(r.slug)[f.path], fs.readFileSync(path.join(goRepo, f.from), 'utf8'), `${r.slug}/${f.path} differs from ${f.from}`);
      n++;
    }
    if (r.notRun) assert.ok(fs.readFileSync(path.join(goRepo, r.notRun.from), 'utf8').includes(r.notRun.code), `${r.slug}: the quoted command is in ${r.notRun.from}`);
  }
  assert.ok(n >= 10);
});

test('recipes: in the sitemap, in llms.txt and /ru/llms.txt under their own heading, and found by search in each language', async () => {
  const sitemap = read(b.out, 'sitemap-0.xml');
  for (const locale of LOCALES) {
    const d = dict(locale).recipes;
    const base = `https://openflange.dev${prefix(locale)}`;
    const llms = read(b.out, locale === 'ru' ? 'ru/llms.txt' : 'llms.txt');
    const at = llms.indexOf(`\n## ${d.llms.h}\n`);
    assert.ok(at > 0, `${locale}: llms.txt has the heading "${d.llms.h}"`);
    const sectionText = llms.slice(at + 1, llms.indexOf('\n## ', at + 1));
    assert.ok(sectionText.includes(`- [${d.title}](${base}/recipes/): ${d.llms.index}`), `${locale}: llms.txt lists the index`);
    for (const r of RECIPES) {
      assert.ok(sitemap.includes(`<loc>${base}/recipes/${r.slug}/</loc>`), `sitemap: ${r.slug} (${locale})`);
      assert.ok(sectionText.includes(`- [${d.items[r.slug].title}](${base}/recipes/${r.slug}/): ${d.items[r.slug].question} `), `${locale}: llms.txt lists ${r.slug}`);
    }
    assert.ok(sitemap.includes(`<loc>${base}/recipes/</loc>`));
    assert.equal(sectionText.split('\n').filter((l) => l.startsWith('- [')).length, RECIPES.length + 1);
  }
  const urls = (pf, q) => pf.search(q).then((s) => Promise.all(s.results.map(async (x) => (await x.data()).url)));
  const en = await withPagefindLang(b.out, 'en', (pf) => urls(pf, 'moving average'));
  assert.ok(en.includes('/recipes/moving-average/'), 'English search finds the recipe');
  assert.ok(en.every((u) => !u.startsWith('/ru/')));
  const ru = await withPagefindLang(b.out, 'ru', (pf) => urls(pf, 'скользящее среднее'));
  assert.ok(ru.includes('/ru/recipes/moving-average/'), 'Russian search finds the recipe');
});

test('recipes: linked from the footer of every page and from the examples index, not from the header', () => {
  for (const locale of LOCALES) {
    const p = prefix(locale);
    const href = `href="${p}/recipes/"`;
    for (const rel of ['index.html', 'quickstart/index.html', 'examples/index.html'].map((x) => `${locale === 'ru' ? 'ru/' : ''}${x}`)) {
      const html = read(b.out, rel);
      assert.ok(html.slice(html.lastIndexOf('<footer')).includes(href), `${rel}: footer link`);
      assert.ok(!html.slice(html.indexOf('<header'), html.indexOf('</header>')).includes(href), `${rel}: no header item (the header is full)`);
    }
    const examples = read(b.out, `${locale === 'ru' ? 'ru/' : ''}examples/index.html`);
    assert.equal(examples.split('data-recipes-link').length - 1, 1, `${locale}: one line on the examples index`);
    const line = examples.slice(examples.indexOf('data-recipes-link'), examples.indexOf('</p>', examples.indexOf('data-recipes-link')));
    assert.ok(line.includes(href));
    const index = read(b.out, page(locale));
    for (const r of RECIPES) assert.ok(index.includes(`href="${p}/recipes/${r.slug}/"`), `${locale}: the index links ${r.slug}`);
  }
});

test('recipes: Russian pages keep files, commands and output verbatim and link only Russian pages', () => {
  for (const r of RECIPES) {
    assert.deepEqual(codeBlocks(read(b.out, page('ru', r.slug))), codeBlocks(read(b.out, page('en', r.slug))), `${r.slug}: code blocks are the same in both languages`);
    const html = read(b.out, page('ru', r.slug));
    for (const [, href] of article(html).matchAll(/href="(\/[^"]*)"/g)) assert.ok(href.startsWith('/ru/'), `internal link ${href} on /ru/recipes/${r.slug}/`);
    const ru = dict('ru').recipes.items[r.slug];
    const en = dict('en').recipes.items[r.slug];
    assert.deepEqual(Object.keys(ru.steps), Object.keys(en.steps));
    assert.equal(ru.limits.length, en.limits.length);
    for (const s of Object.values(ru.steps)) assert.match(s.h + s.p, /[А-Яа-я]{4,}/);
  }
});

const bin = process.env.OPENFLANGE_BIN;
test('recipes: every command, run again with a real openflange binary, gives the recorded output', { skip: bin && fs.existsSync(bin) ? false : 'set OPENFLANGE_BIN to an openflange binary to re-run the commands of every recipe (python3 is needed too; the build itself needs neither Go nor the binary)' }, () => {
  for (const r of RECIPES) {
    const fresh = runRecipe(bin, r);
    assert.deepEqual(compareRuns(transcript(r.slug).steps, fresh, stable), [], r.slug);
  }
});
