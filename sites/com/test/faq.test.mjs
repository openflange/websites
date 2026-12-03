// /faq/ — direct questions about the registry. The FAQPage JSON-LD must be the plain text of the visible answers.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, read, has, canonical, withPagefindLang } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ui = (lang) => JSON.parse(fs.readFileSync(path.resolve(site, `../../packages/ui/src/i18n/${lang}.json`), 'utf8'));
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const PAGES = [['faq/index.html', '', 'en'], ['ru/faq/index.html', '/ru', 'ru']];
const IDS = ['what', 'directory', 'need', 'add', 'std', 'data', 'private', 'licence', 'agents'];
let b;
before(() => { b = build(site, 'faq', { REGISTRY_INDEX: path.join(site, '.test-dist/none.json'), ALLOW_SAMPLE_INDEX: '1', PUBLISH_OVDB_DISCOVERY: '' }); });

test('/faq/ exists in both languages, in the sitemap, llms.txt and the footer', () => {
  assert.equal(b.status, 0, b.log.slice(-3000));
  for (const [rel, pre, lang] of PAGES) {
    assert.ok(has(b.out, rel), rel);
    const html = read(b.out, rel);
    assert.equal(canonical(html), `https://openflange.com${pre}/faq/`);
    assert.match(html, new RegExp(`<html lang="${lang}"`));
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
    assert.ok(read(b.out, 'sitemap-0.xml').includes(`<loc>https://openflange.com${pre}/faq/</loc>`));
    assert.ok(read(b.out, `${pre.slice(1) ? 'ru/' : ''}llms.txt`).includes(`(https://openflange.com${pre}/faq/)`));
    const home = read(b.out, `${pre.slice(1) ? 'ru/' : ''}index.html`);
    assert.ok(/<footer[\s\S]*?<\/footer>/.exec(home)[0].includes(`href="${pre}/faq/"`), 'footer link');
  }
});

test('nine questions; "What is OpenFlange?" is the shared definition verbatim; answers link where the site says more', () => {
  for (const [rel, pre, lang] of PAGES) {
    const html = read(b.out, rel);
    const sections = [...html.matchAll(/<section data-faq="([a-z]+)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*<p data-faq-a[^>]*>([\s\S]*?)<\/p>/g)];
    assert.deepEqual(sections.map((m) => m[1]), IDS);
    const byId = Object.fromEntries(sections.map((m) => [m[1], m[3]]));
    assert.equal(text(byId.what), ui(lang).brand.definition);
    for (const [id, href] of [['add', `${pre}/contribute/`], ['std', `https://openflange.dev${pre}/std/`], ['std', `${pre}/etl/`], ['data', `${pre}/registry-data/`], ['private', `${pre}/private-registries/`], ['agents', `https://openflange.dev${pre}/agents/`], ['agents', '/index.json']])
      assert.ok(byId[id].includes(`href="${href}"`), `${rel} ${id}: ${href}`);
    assert.match(text(byId.licence), /CC0-1\.0/);
    assert.match(text(byId.need), lang === 'en' ? /^No\./ : /^Нет\./);
    assert.match(text(byId.private), lang === 'en' ? /planned and do not exist/ : /запланированы и пока не существуют/);
  }
});

test('FAQPage JSON-LD equals the visible questions and answers as plain text', () => {
  for (const [rel, , lang] of PAGES) {
    const html = read(b.out, rel);
    const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(ld['@type'], 'FAQPage');
    assert.equal(ld.inLanguage, lang);
    const sections = [...html.matchAll(/<section data-faq="([a-z]+)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*<p data-faq-a[^>]*>([\s\S]*?)<\/p>/g)];
    assert.equal(ld.mainEntity.length, sections.length);
    sections.forEach((m, i) => {
      const q = ld.mainEntity[i];
      assert.equal(q['@type'], 'Question');
      assert.equal(q.name, text(m[2]));
      assert.equal(q.acceptedAnswer['@type'], 'Answer');
      assert.equal(q.acceptedAnswer.text, text(m[3]));
      assert.doesNotMatch(q.acceptedAnswer.text, /<\/|<(a|code|strong|em)\b|&[a-z]+;/, 'plain text');
    });
  }
});

test('Pagefind indexes /faq/ per language', async () => {
  for (const [lang, url, q] of [['en', '/faq/', 'namespace'], ['ru', '/ru/faq/', 'агент']]) {
    await withPagefindLang(b.out, lang, async (pf) => {
      const r = await pf.search(q);
      const urls = await Promise.all(r.results.map(async (x) => (await x.data()).url));
      assert.ok(urls.includes(url), `${lang}: ${urls.join(', ')}`);
    });
  }
});
