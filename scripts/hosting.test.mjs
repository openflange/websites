// Hosting rules that apply to all three sites: what `_headers` does to the pages of a real build.
// Regression: a `/schemas/*` rule once re-typed the HTML index page /schemas/ as application/schema+json,
// and browsers (X-Content-Type-Options: nosniff) showed its source instead of rendering it.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, has, htmlFiles, headerRules, headersFor, headerPatternToRegExp, retypedHtmlPages, escapedMarkup } from './test-helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('header patterns: splat, placeholder and literal dots', () => {
  assert.ok(headerPatternToRegExp('/schemas/*.json').test('/schemas/pipe-v0.1.schema.json'));
  assert.ok(!headerPatternToRegExp('/schemas/*.json').test('/schemas/'));
  assert.ok(headerPatternToRegExp('/schemas/*').test('/schemas/'), 'the over-broad form does match the index page');
  assert.ok(!headerPatternToRegExp('/llms.txt').test('/llmsXtxt'));
  assert.ok(headerPatternToRegExp('/pipes/:publisher/:name/').test('/pipes/a/b/'));
});

for (const site of ['org', 'dev', 'com']) {
  test(`${site}: no _headers rule changes the Content-Type of an HTML page`, () => {
    const b = build(path.join(root, 'sites', site), 'hosting');
    assert.equal(b.status, 0, b.log.slice(-2000));
    const pages = htmlFiles(b.out);
    assert.ok(pages.length > 5, `${pages.length} HTML pages`);
    assert.deepEqual(retypedHtmlPages(b.out), []);
    // Regression: dictionary strings with links or <code> rendered with {…} instead of set:html printed raw tags.
    assert.deepEqual(escapedMarkup(b.out), [], 'HTML from a dictionary string is printed as text');
    const rules = headerRules(b.out);
    // A rule that sets Content-Type must name a file extension, never end in a bare splat or a directory.
    for (const r of rules) if (r.headers['content-type']) assert.match(r.pattern, /\.[a-z0-9]+$/i, `rule "${r.pattern}" sets Content-Type without naming a file extension`);
    assert.equal(headersFor(rules, '/')['content-type'], undefined);
    if (site === 'org') {
      for (const p of ['schemas/index.html', 'ru/schemas/index.html']) assert.ok(has(b.out, p), p);
      for (const url of ['/schemas/', '/schemas', '/ru/schemas/']) assert.equal(headersFor(rules, url)['content-type'], undefined, url);
      assert.equal(headersFor(rules, '/schemas/pipe-v0.1.schema.json')['content-type'], 'application/schema+json');
      assert.match(headersFor(rules, '/pipe/v0.1.md')['content-type'], /^text\/markdown/);
      assert.equal(headersFor(rules, '/pipe/v0.1/')['content-type'], undefined);
    }
  });
}
