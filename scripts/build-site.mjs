#!/usr/bin/env node
// Build one site (run with cwd = the site directory): astro build, then a Pagefind index for THAT site only.
// OUT_DIR (optional) overrides the output directory (default: dist); tests use it for isolated builds.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const outDir = path.resolve(process.cwd(), process.env.OUT_DIR || 'dist');
function run(cmd, args) {
  const r = spawnSync('pnpm', ['exec', cmd, ...args], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
run('astro', ['build', '--outDir', outDir]);
run('pagefind', ['--site', outDir]);
