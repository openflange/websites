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
