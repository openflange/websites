#!/usr/bin/env node
// Tiny static file server for previews and tests (no dependencies). Usage: node scripts/serve.mjs <dir> [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const TYPES = { '.html': 'text/html; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ndjson': 'application/x-ndjson', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.pagefind': 'application/octet-stream' };
const COMPRESSIBLE = /\.(html|js|mjs|css|json|ndjson|svg|xml|txt|md)$/;

export function createStaticServer(root) {
  const base = path.resolve(root);
  return http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    let file = path.join(base, rel);
    if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    let status = 200;
    if (!fs.existsSync(file)) {
      // Like Cloudflare static assets (not_found_handling: 404-page): the nearest 404.html up the tree (so /ru/* gets /ru/404.html).
      status = 404;
      let dir = path.dirname(path.join(base, rel));
      while (dir.startsWith(base) && !fs.existsSync(path.join(dir, '404.html')) && dir !== base) dir = path.dirname(dir);
      file = path.join(dir.startsWith(base) ? dir : base, '404.html');
    }
    if (!fs.existsSync(file)) { res.writeHead(404).end('Not found'); return; }
    const ext = path.extname(file);
    const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Access-Control-Allow-Origin': '*' };
    headers['Cache-Control'] = rel.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'public, max-age=300';
    let body = fs.readFileSync(file);
    if (COMPRESSIBLE.test(file) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      body = zlib.gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
    }
    res.writeHead(status, headers).end(body);
  });
}

/** Start on an ephemeral (or given) port; resolves to { url, close }. */
export function serve(root, port = 0) {
  return new Promise((resolve, reject) => {
    const server = createStaticServer(root);
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}`;
      resolve({ url, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? 'dist';
  const { url } = await serve(dir, Number(process.argv[3] ?? process.env.PORT ?? 4321));
  console.log(`Serving ${path.resolve(dir)} at ${url}`);
}
