import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDictionaries } from '../../../scripts/test-helpers.mjs';
import { localizePath, localizeHref, localizeHtml, splitLocale, createT } from '../src/lib/i18n.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/i18n');

test('shared UI dictionary: en and ru have the same keys and ru is translated', () => {
  assert.deepEqual(checkDictionaries(dir), []);
});

test('paths: English at the root, Russian under /ru/, machine files never prefixed', () => {
  assert.equal(localizePath('/specs/', 'ru'), '/ru/specs/');
  assert.equal(localizePath('/ru/specs/', 'en'), '/specs/');
  assert.equal(localizePath('/', 'ru'), '/ru/');
  assert.equal(localizePath('/pipe/v0.1/#ports', 'ru'), '/ru/pipe/v0.1/#ports');
  assert.equal(localizePath('/?q=email', 'ru'), '/ru/?q=email');
  for (const p of ['/pipe/v0.1.md', '/schemas/pipe-v0.1.schema.json', '/llms.txt', '/ru/llms.txt', '/index.json', '/index.ndjson']) assert.equal(localizePath(p, 'ru'), p);
  assert.deepEqual(splitLocale('/ru/specs/'), { locale: 'ru', path: '/specs/' });
  assert.deepEqual(splitLocale('/rules/'), { locale: 'en', path: '/rules/' });
  assert.equal(localizeHref('https://openflange.dev/quickstart/', 'ru'), 'https://openflange.dev/ru/quickstart/');
  assert.equal(localizeHref('https://openflange.org/pipe/v0.1.md', 'ru'), 'https://openflange.org/pipe/v0.1.md');
  assert.equal(localizeHref('https://datatug.io/', 'ru'), 'https://datatug.io/');
  assert.equal(localizeHtml('<a href="/specs/">x</a> <a href="https://tugql.org/">y</a>', 'ru'), '<a href="/ru/specs/">x</a> <a href="https://tugql.org/">y</a>');
});

test('t(): placeholders, localised links, and a missing key throws', () => {
  const t = createT({ en: { a: { b: 'Hi {n} <a href="/x/">x</a>' } }, ru: { a: { b: 'Привет {n} <a href="/x/">x</a>' } } }, 'ru');
  assert.equal(t('a.b', { n: 2 }), 'Привет 2 <a href="/ru/x/">x</a>');
  assert.throws(() => t('a.missing'), /missing key/);
});
