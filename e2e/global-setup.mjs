// Builds what the browser tests need and serves it on fixed local ports:
//   org -> sites/org/dist, dev -> sites/dev/dist (built if missing),
//   com -> a dedicated build from the synthetic sample index, so tests are deterministic.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// E2E_PORT_BASE moves the three servers (e.g. to run a second checkout's suite at the same time).
const BASE = Number(process.env.E2E_PORT_BASE) || 4871;
export const PORTS = { org: BASE, dev: BASE + 1, com: BASE + 2 };

function build(site, env = {}) {
  const r = spawnSync('pnpm', ['run', 'build'], { cwd: path.join(root, 'sites', site), env: { ...process.env, ...env }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`build of ${site} failed:\n${r.stdout}\n${r.stderr}`);
}

export default async function globalSetup() {
  if (process.env.E2E_LIVE === '1') return undefined; // specs that honour E2E_LIVE talk to production: nothing to build or serve
  for (const s of ['org', 'dev']) if (!fs.existsSync(path.join(root, 'sites', s, 'dist/index.html'))) build(s);
  const comOut = path.join(root, 'sites/com/.test-dist/e2e');
  build('com', { OUT_DIR: comOut, REGISTRY_INDEX: path.join(root, 'sites/com/.test-dist/none.json'), ALLOW_SAMPLE_INDEX: '1' });
  const servers = [
    await serve(path.join(root, 'sites/org/dist'), PORTS.org),
    await serve(path.join(root, 'sites/dev/dist'), PORTS.dev),
    await serve(comOut, PORTS.com),
  ];
  return async () => { for (const s of servers) await s.close(); };
}
