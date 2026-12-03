// /faq/ — direct developer questions. The FAQPage JSON-LD must be the plain text of the visible answers.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from '../../../scripts/test-helpers.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let out;
const read = (rel) => fs.readFileSync(path.join(out, rel), 'utf8');
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const ui = (lang) => JSON.parse(fs.readFileSync(path.join(site, `../../packages/ui/src/i18n/${lang}.json`), 'utf8'));
const IDS = ['what', 'install', 'languages', 'test', 'scheduler', 'speed', 'platforms', 'licence', 'agents'];
const PAGES = [['faq/index.html', '', 'en'], ['ru/faq/index.html', '/ru', 'ru']];

before(() => { const b = build(site, 'faq'); assert.equal(b.status, 0, b.log.slice(-3000)); out = b.out; });

test('dev /faq/: both languages, canonical, sitemap, llms.txt and footer link', () => {
  for (const [rel, pre, lang] of PAGES) {
    const html = read(rel);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://openflange\\.dev${pre}/faq/">`));
    assert.match(html, new RegExp(`<html lang="${lang}"`));
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
    assert.ok(read('sitemap-0.xml').includes(`<loc>https://openflange.dev${pre}/faq/</loc>`));
    assert.ok(read(`${pre ? 'ru/' : ''}llms.txt`).includes(`(https://openflange.dev${pre}/faq/)`));
    const home = read(`${pre ? 'ru/' : ''}index.html`);
    assert.ok(/<footer[\s\S]*?<\/footer>/.exec(home)[0].includes(`href="${pre}/faq/"`), 'footer link');
  }
});

test('dev /faq/: questions in order, shared definition, real install command, links resolve on this site', () => {
  for (const [rel, pre, lang] of PAGES) {
    const html = read(rel);
    const sections = [...html.matchAll(/<section data-faq="([a-z]+)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*<p data-faq-a[^>]*>([\s\S]*?)<\/p>/g)];
    assert.deepEqual(sections.map((m) => m[1]), IDS);
    const byId = Object.fromEntries(sections.map((m) => [m[1], m[3]]));
    assert.equal(text(byId.what), ui(lang).brand.definition);
    assert.ok(text(byId.install).includes('go install github.com/openflange/openflange-go/cmd/openflange@v0.0.1'));
    for (const href of [...html.matchAll(/data-faq-a[^>]*>[\s\S]*?<\/p>/g)].flatMap((m) => [...m[0].matchAll(/href="(\/[^"#]*)"/g)].map((x) => x[1]))) {
      const file = href.endsWith('/') ? `${href.slice(1)}index.html` : href.slice(1);
      assert.ok(fs.existsSync(path.join(out, file)), `${rel}: ${href} exists`);
    }
    const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(ld['@type'], 'FAQPage');
    assert.equal(ld.inLanguage, lang);
    sections.forEach((m, i) => { assert.equal(ld.mainEntity[i].name, text(m[2])); assert.equal(ld.mainEntity[i].acceptedAnswer.text, text(m[3])); });
  }
});
