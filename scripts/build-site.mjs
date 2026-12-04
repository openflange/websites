#!/usr/bin/env node
// Build one site (run with cwd = the site directory): astro build, then a Pagefind index for THAT site only,
// then the hosting files that depend on the build output (see finishHosting in hosting.mjs):
//   - the Content-Security-Policy in dist/_headers gets the sha256 of every inline script the pages contain;
//   - /sitemap.xml redirects to /sitemap-index.xml (dist/_redirects).
// OUT_DIR (optional) overrides the output directory (default: dist); tests use it for isolated builds.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { finishHosting } from './hosting.mjs';

const outDir = path.resolve(process.cwd(), process.env.OUT_DIR || 'dist');
function run(cmd, args) {
  const r = spawnSync('pnpm', ['exec', cmd, ...args], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
run('astro', ['build', '--outDir', outDir]);
run('pagefind', ['--site', outDir]);
const { hashes } = finishHosting(outDir);
console.log(`hosting: Content-Security-Policy allows ${hashes.length} inline script hash(es); /sitemap.xml -> /sitemap-index.xml`);
