// Hosting files of a built site (Cloudflare Workers static assets): `_headers` and `_redirects`.
// Used by build-site.mjs (to finish them after the build), serve.mjs (to apply them in previews and browser tests)
// and the tests.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** Placeholder in public/_headers that the build replaces with the inline-script hashes of the built pages. */
export const SCRIPT_HASHES_PLACEHOLDER = "'inline-script-hashes'";
export const SITEMAP_REDIRECT = '/sitemap.xml /sitemap-index.xml 301';

function htmlFiles(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'pagefind' && e.name !== '_astro') htmlFiles(p, acc); }
    else if (e.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

/** Scripts the browser executes that have no src: everything but JSON data blocks. */
export function inlineScripts(html) {
  return [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .filter((m) => !/\ssrc=/.test(m[1] ?? '') && !/type="application\/(ld\+)?json"/.test(m[1] ?? ''))
    .map((m) => m[2]);
}
export const cspHash = (body) => `'sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}'`;

/** The distinct CSP hashes of every inline script in a build, sorted. */
export function inlineScriptHashes(out) {
  const set = new Set();
  for (const file of htmlFiles(out)) for (const body of inlineScripts(fs.readFileSync(file, 'utf8'))) set.add(cspHash(body));
  return [...set].sort();
}

/** After `astro build` + Pagefind: fill the CSP script hashes into _headers and add the sitemap redirect. */
export function finishHosting(out) {
  const hashes = inlineScriptHashes(out);
  const headersFile = path.join(out, '_headers');
  if (fs.existsSync(headersFile)) {
    const text = fs.readFileSync(headersFile, 'utf8');
    if (/Content-Security-Policy:/.test(text) && !text.includes(SCRIPT_HASHES_PLACEHOLDER)) {
      throw new Error(`${headersFile}: the Content-Security-Policy has no ${SCRIPT_HASHES_PLACEHOLDER} placeholder`);
    }
    fs.writeFileSync(headersFile, text.replaceAll(SCRIPT_HASHES_PLACEHOLDER, hashes.join(' ')));
  }
  const redirectsFile = path.join(out, '_redirects');
  const redirects = fs.existsSync(redirectsFile) ? fs.readFileSync(redirectsFile, 'utf8') : '';
  if (!redirects.split('\n').includes(SITEMAP_REDIRECT)) {
    fs.writeFileSync(redirectsFile, `${redirects}${redirects && !redirects.endsWith('\n') ? '\n' : ''}${SITEMAP_REDIRECT}\n`);
  }
  return { hashes };
}

/**
 * Parse `_headers` text into [{ pattern, headers: {name: value} }] (Cloudflare static-assets syntax: an unindented
 * URL pattern followed by indented `Name: value` lines; `*` is a greedy splat, `:name` one segment).
 */
export function parseHeaderRules(text) {
  const rules = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: {} }; rules.push(cur); continue; }
    const m = /^\s+([^:]+):\s*(.*)$/.exec(line);
    if (m && cur) cur.headers[m[1].toLowerCase()] = m[2];
  }
  return rules;
}
export const headerPatternToRegExp = (pattern) => new RegExp('^' + pattern.split(/(\*|:[A-Za-z_]\w*)/).map((part) =>
  (part === '*' ? '.*' : /^:[A-Za-z_]/.test(part) ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$');
/** Headers the hosting applies to a URL path: every matching rule, later rules adding to earlier ones. */
export function headersFor(rules, urlPath) {
  const applied = {};
  for (const r of rules) if (headerPatternToRegExp(r.pattern).test(urlPath)) Object.assign(applied, r.headers);
  return applied;
}

/** Parse `_redirects` text into [{ from, to, status }] (literal paths only, which is all these sites use). */
export function parseRedirects(text) {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [from, to, status = '302'] = l.split(/\s+/);
    return { from, to, status: Number(status) };
  });
}
