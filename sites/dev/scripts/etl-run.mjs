// Runs the commands of the /etl/ walkthrough against a real `openflange` binary and records files and output.
//
//   OPENFLANGE_BIN=/path/to/openflange node scripts/etl-run.mjs            # write src/data/etl.json
//   OPENFLANGE_BIN=/path/to/openflange node scripts/etl-run.mjs --check    # verify the recorded file, write nothing
//
// The example is read from ETL_DIR (default: vendor/etl-csv, a snapshot of openflange-go examples/etl-csv at v0.0.2). Every step of
// src/content/etl.mjs runs with /bin/sh in a fresh copy of that directory, without the lockfile; the lockfile that
// `openflange resolve` writes there must equal the checked-in one byte for byte. OPENFLANGE_GO (default
// ../../../openflange-go) names the checkout the binary was built from; its commit is recorded.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_FILE = path.join(site, 'src/data/etl.json');
export const ETL_DIR = path.resolve(site, process.env.ETL_DIR || 'vendor/etl-csv');
const LOCK = 'openflange.lock.yaml';
const OUTPUTS = ['totals.csv', 'rejected.ndjson'];

/** Every file of the example, relative path -> text. Run outputs are not part of it. */
export function exampleFiles(dir = ETL_DIR, base = dir, acc = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isDirectory()) exampleFiles(full, base, acc);
    else if (!OUTPUTS.includes(rel)) acc[rel] = fs.readFileSync(full, 'utf8');
  }
  return acc;
}

/** Run the steps in a fresh copy of the example; returns { id: { command, exit, stdout, stderr, files } }. */
export function runSteps(bin, steps, files = exampleFiles()) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-etl-run-'));
  try {
    const binDir = path.join(tmp, '.bin');
    fs.mkdirSync(binDir);
    fs.symlinkSync(path.resolve(bin), path.join(binDir, 'openflange'));
    const work = path.join(tmp, 'etl');
    for (const [rel, text] of Object.entries(files)) {
      if (rel === LOCK) continue;
      fs.mkdirSync(path.dirname(path.join(work, rel)), { recursive: true });
      fs.writeFileSync(path.join(work, rel), text);
    }
    const out = {};
    for (const s of steps) {
      const r = spawnSync('/bin/sh', ['-c', s.command], { cwd: work, encoding: 'utf8', env: { PATH: `${binDir}:/usr/bin:/bin`, NO_COLOR: '1', HOME: tmp }, timeout: 60000 });
      out[s.id] = { command: s.command, exit: r.status, stdout: r.stdout, stderr: r.stderr.replaceAll(work, '.'),
        ...(s.files ? { files: Object.fromEntries(s.files.map((f) => [f, fs.existsSync(path.join(work, f)) ? fs.readFileSync(path.join(work, f), 'utf8') : null])) } : {}) };
    }
    return out;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Differences between a recorded run and a new one, ignoring durations. Empty = the same. */
export function compareSteps(recorded, fresh, stable) {
  const problems = [];
  for (const [id, f] of Object.entries(fresh)) {
    const r = recorded[id];
    if (!r) { problems.push(`${id}: not recorded`); continue; }
    if (r.exit !== f.exit) problems.push(`${id}: exit ${f.exit}, recorded ${r.exit}`);
    for (const k of ['stdout', 'stderr']) if (stable(r[k]) !== stable(f[k])) problems.push(`${id}: ${k} differs:\n--- recorded\n${r[k]}\n--- now\n${f[k]}`);
    for (const [name, text] of Object.entries(f.files ?? {})) if (r.files?.[name] !== text) problems.push(`${id}: file ${name} differs:\n--- recorded\n${r.files?.[name]}\n--- now\n${text}`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bin = process.env.OPENFLANGE_BIN;
  if (!bin || !fs.existsSync(bin)) { console.error('etl-run: set OPENFLANGE_BIN to an openflange binary'); process.exit(2); }
  const { STEPS, stable } = await import('../src/content/etl.mjs').catch(async () => {
    // First run: src/data/etl.json does not exist yet, so the content module cannot be imported. Seed it.
    fs.writeFileSync(DATA_FILE, JSON.stringify({ files: {}, steps: {} }));
    return import('../src/content/etl.mjs');
  });
  const files = exampleFiles();
  const steps = runSteps(bin, STEPS, files);
  const problems = [];
  for (const s of STEPS) if (s.exit != null && steps[s.id].exit !== s.exit) problems.push(`${s.id}: exit ${steps[s.id].exit}, expected ${s.exit}\n${steps[s.id].stderr}`);
  const lock = steps.resolve?.files?.[LOCK];
  if (files[LOCK] != null && lock !== files[LOCK]) problems.push(`${LOCK}: \`openflange resolve\` writes a different lockfile than the one in ${ETL_DIR}`);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const go = path.resolve(site, process.env.OPENFLANGE_GO || '../../../openflange-go');
  const git = spawnSync('git', ['-C', go, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  const version = spawnSync(path.resolve(bin), ['version'], { encoding: 'utf8' }).stdout.trim();
  const record = { $comment: 'Generated by scripts/etl-run.mjs from sites/dev/vendor/etl-csv (openflange-go examples/etl-csv) and a real openflange binary. Do not edit by hand.',
    commit: process.env.OPENFLANGE_COMMIT || (git.status === 0 ? git.stdout.trim() : null), version, files, steps };
  if (process.argv.includes('--check')) {
    const old = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const diff = [...compareSteps(old.steps, steps, stable), ...(JSON.stringify(old.files) === JSON.stringify(files) ? [] : ['files differ from the record'])];
    if (diff.length) { console.error(diff.join('\n')); process.exit(1); }
    console.log(`etl-run: ${STEPS.length} commands match the record (${old.commit})`);
  } else {
    fs.writeFileSync(DATA_FILE, `${JSON.stringify(record, null, 2)}\n`);
    console.log(`etl-run: recorded ${Object.keys(files).length} files and ${STEPS.length} commands in ${path.relative(site, DATA_FILE)}`);
  }
}
