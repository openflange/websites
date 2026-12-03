// Shared helpers for the per-site build tests (node:test). Each test builds the real site into an
// isolated output directory with the real build script, then asserts on the files produced.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { serve } from './serve.mjs';

export function build(siteDir, name, env = {}) {
  const out = path.join(siteDir, '.test-dist', name);
  fs.rmSync(out, { recursive: true, force: true });
  const r = spawnSync('pnpm', ['run', 'build'], { cwd: siteDir, env: { ...process.env, ...env, OUT_DIR: out }, encoding: 'utf8' });
  return { out, status: r.status, log: `${r.stdout}\n${r.stderr}` };
}
export const read = (out, rel) => fs.readFileSync(path.join(out, rel), 'utf8');
export const has = (out, rel) => fs.existsSync(path.join(out, rel));
export const gz = (file) => zlib.gzipSync(fs.readFileSync(file)).length;
export const canonical = (html) => /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? null;

export function htmlFiles(dir, base = dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'pagefind' || e.name === '_astro') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) htmlFiles(p, base, acc);
    else if (e.name.endsWith('.html')) acc.push(path.relative(base, p));
  }
  return acc;
}

/** Bytes (gzip) of what one page loads up front: its stylesheets, its scripts (Pagefind is lazy and excluded), preloaded fonts. */
export function pageWeight(out, rel) {
  const html = read(out, rel);
  const files = (re) => [...html.matchAll(re)].map((m) => m[1]).filter((u) => u.startsWith('/_astro/'));
  const sum = (list) => list.reduce((n, u) => n + gz(path.join(out, u)), 0);
  const css = files(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g);
  const js = files(/<script[^>]+src="([^"]+)"/g);
  const inlineJs = [...html.matchAll(/<script(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].reduce((n, m) => n + zlib.gzipSync(m[1]).length * (m[1].trim() ? 1 : 0), 0);
  const fonts = files(/<link[^>]+rel="preload"[^>]+href="([^"]+)"[^>]+as="font"/g);
  const external = [...html.matchAll(/<(?:script|link|img|iframe)[^>]+(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[0]).filter((t) => /<script|<img|<iframe|rel="(stylesheet|preload|preconnect|dns-prefetch)"/.test(t));
  return { css: sum(css), js: sum(js) + inlineJs, fontsPreloaded: fonts.length, html: zlib.gzipSync(html).length, thirdParty: external };
}

/** Query a built site's Pagefind index from Node (same index the browser downloads). */
export async function withPagefind(out, fn) {
  const server = await serve(out);
  try {
    const pf = await import(`${pathToFileURL(path.join(out, 'pagefind/pagefind.js')).href}?t=${Date.now()}${Math.random()}`);
    await pf.options({ basePath: `${server.url}/pagefind/`, baseUrl: '/' });
    await pf.init();
    const result = await fn(pf);
    await pf.destroy?.();
    return result;
  } finally { await server.close(); }
}

export const BUDGET = { jsGzip: 30 * 1024, cssGzip: 40 * 1024, fonts: 3 };

/* ------------------------------------------------------------------ i18n dictionaries */
// Identical en/ru values are allowed only when the text has no translatable words: after removing code,
// tags, placeholders, URLs and the proper nouns / technical tokens below, nothing alphabetic is left.
const SAME_OK = /\b(OpenFlange|DataTug|TugQL|inGitDB|OpenVaultDB|Pagefind|GitHub|DuckDB|Starlark|Cloudflare|Astro|Go|R|SQL|Python|Node|npm|PyPI|CRAN|OCI|WASM|CLI|SDK|HTTP|HTTPS|API|JSON|NDJSON|YAML|CSV|Arrow|Parquet|LLM|RFC|URL|SPDX|CC|BY|Apache|MIT|CC0|EN|RU|Esc|Git|POST|GET|v\d+(\.\d+)*|std|id|OK)\b/g;
const flatten = (o, prefix = '', acc = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, acc); else acc[key] = v;
  }
  return acc;
};
const residue = (s) => String(s).replace(/<code>[\s\S]*?<\/code>/g, '').replace(/<[^>]+>/g, '').replace(/\{\w+\}/g, '').replace(/https?:\/\/\S+/g, '').replace(SAME_OK, '').replace(/[^A-Za-z]/g, '');

/**
 * Compare <dir>/en.json and <dir>/ru.json. Returns a list of problems (empty = fine):
 * missing keys on either side, type mismatches, placeholder mismatches, Russian values identical to English
 * (unless nothing in them is translatable or the key is listed in <dir>/same.json), Russian values without Cyrillic.
 */
export function checkDictionaries(dir) {
  const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const en = flatten(load('en.json'));
  const ru = flatten(load('ru.json'));
  const allow = new Set(fs.existsSync(path.join(dir, 'same.json')) ? load('same.json') : []);
  const allowed = (key) => allow.has(key) || [...allow].some((a) => a.endsWith('.*') && key.startsWith(a.slice(0, -1)));
  const problems = [];
  for (const k of Object.keys(en)) if (!(k in ru)) problems.push(`missing in ru: ${k}`);
  for (const k of Object.keys(ru)) if (!(k in en)) problems.push(`missing in en: ${k}`);
  for (const [k, e] of Object.entries(en)) {
    if (!(k in ru)) continue;
    const r = ru[k];
    if (typeof e !== typeof r) { problems.push(`type differs: ${k}`); continue; }
    if (typeof e !== 'string') continue;
    const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    if (ph(e) !== ph(r)) problems.push(`placeholders differ: ${k}`);
    const links = (s) => [...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).sort().join(' ');
    if (links(e) !== links(r)) problems.push(`links differ: ${k}`);
    if (allowed(k)) continue;
    const translatable = residue(e).length > 0;
    if (translatable && e === r) problems.push(`not translated (identical to English): ${k}`);
    if (translatable && !/[А-Яа-яЁё]/.test(r)) problems.push(`no Cyrillic in ru: ${k}`);
  }
  return problems;
}

/** Pagefind picks its per-language index from <html lang>. In Node there is no document, so provide one. */
export async function withPagefindLang(out, lang, fn) {
  const had = 'document' in globalThis;
  const prev = globalThis.document;
  globalThis.document = { querySelector: () => ({ getAttribute: () => lang }), currentScript: null };
  try { return await withPagefind(out, fn); } finally { if (had) globalThis.document = prev; else delete globalThis.document; }
}
