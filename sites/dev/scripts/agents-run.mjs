// Runs every command of /agents/ (and /agents.md) against a real `openflange` binary and records what it printed.
//
//   OPENFLANGE_BIN=/path/to/openflange node scripts/agents-run.mjs            # write src/data/agents-run.json
//   OPENFLANGE_BIN=/path/to/openflange node scripts/agents-run.mjs --check    # compare with the record, write nothing
//
// The files and commands are those of src/content/agents-example.mjs. Each group runs with /bin/sh in a fresh directory
// named signups-etl (under TMPDIR), with only the binary, /usr/bin and /bin on PATH. stdout and stderr are recorded
// together, in the order they were written (2>&1). Wherever the CLI prints the absolute path of the working directory
// it is recorded as /work/signups-etl. OPENFLANGE_GO (default ../../../openflange-go) names the checkout the binary was
// built from; its commit is recorded.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FILES, CUSTOM, STEPS, CASES, PROJECT, WORKDIR, stable } from '../src/content/agents-example.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_FILE = path.join(site, 'src/data/agents-run.json');

const have = (cmd) => spawnSync('/bin/sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' }).status === 0;

function sandbox(bin, files) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-agents-run-'));
  const binDir = path.join(tmp, '.bin');
  fs.mkdirSync(binDir);
  fs.symlinkSync(path.resolve(bin), path.join(binDir, 'openflange'));
  const work = path.join(tmp, PROJECT);
  const write = (rel, text) => { fs.mkdirSync(path.dirname(path.join(work, rel)), { recursive: true }); fs.writeFileSync(path.join(work, rel), text); };
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  const real = fs.realpathSync(work);
  const sh = (command) => {
    const r = spawnSync('/bin/sh', ['-c', `( ${command} ) 2>&1`], { cwd: work, encoding: 'utf8', env: { PATH: `${binDir}:/usr/bin:/bin`, NO_COLOR: '1', HOME: tmp }, timeout: 60000 });
    return { exit: r.status, output: r.stdout.replaceAll(real, WORKDIR).replaceAll(work, WORKDIR) };
  };
  const step = (s) => ({ command: s.command, ...sh(s.command),
    ...(s.files ? { files: Object.fromEntries(s.files.map((f) => [f, fs.existsSync(path.join(work, f)) ? fs.readFileSync(path.join(work, f), 'utf8') : null])) } : {}) });
  return { work, write, sh, step, read: (rel) => fs.readFileSync(path.join(work, rel), 'utf8'), done: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

/** Run everything; returns { steps: {id: {command, exit, output, files?}}, skipped: [ids] }. */
export function runAll(bin) {
  const steps = {};
  const skipped = [];
  let box = sandbox(bin, FILES);
  try { for (const s of STEPS) steps[s.id] = box.step(s); } finally { box.done(); }
  for (const [name, group] of Object.entries(CUSTOM)) {
    if (group.needs && !have(group.needs)) { skipped.push(...group.steps.map((s) => s.id)); continue; }
    box = sandbox(bin, { ...FILES, ...group.files });
    try { for (const s of group.steps) steps[s.id] = box.step(s); } finally { box.done(); }
  }
  for (const c of CASES) {
    box = sandbox(bin, FILES);
    try {
      for (const b of c.before ?? []) { const r = box.sh(b); if (r.exit !== 0) throw new Error(`${c.id}: "${b}" exited ${r.exit}\n${r.output}`); }
      if (c.edit) {
        const text = box.read(c.edit.file);
        if (text.split(c.edit.from).length !== 2) throw new Error(`${c.id}: the text to replace must occur exactly once in ${c.edit.file}`);
        box.write(c.edit.file, text.replace(c.edit.from, () => c.edit.to));
      }
      steps[c.id] = box.step(c);
      if (c.fixed) steps[c.fixed.id] = box.step(c.fixed);
    } finally { box.done(); }
  }
  return { steps, skipped };
}

/** What every step must satisfy, whatever the record says. */
export function expectations(steps, skipped = []) {
  const problems = [];
  const all = [...STEPS, ...Object.values(CUSTOM).flatMap((g) => g.steps), ...CASES, ...CASES.filter((c) => c.fixed).map((c) => c.fixed)];
  for (const s of all) {
    const r = steps[s.id];
    if (!r) { if (!skipped.includes(s.id)) problems.push(`${s.id}: not run`); continue; }
    if (r.exit !== s.exit) problems.push(`${s.id}: exit ${r.exit}, expected ${s.exit}\n${r.output}`);
    for (const code of s.codes ?? []) if (!new RegExp(`^${code}: `, 'm').test(r.output)) problems.push(`${s.id}: no line starts with ${code}\n${r.output}`);
  }
  return problems;
}

/** Differences between a recorded run and a new one, ignoring durations. Empty = the same. */
export function compare(recorded, fresh, skipped = []) {
  const problems = [];
  for (const id of Object.keys(recorded)) if (!(id in fresh) && !skipped.includes(id)) problems.push(`${id}: recorded but not run`);
  for (const [id, f] of Object.entries(fresh)) {
    const r = recorded[id];
    if (!r) { problems.push(`${id}: not recorded`); continue; }
    if (r.command !== f.command) problems.push(`${id}: command differs`);
    if (r.exit !== f.exit) problems.push(`${id}: exit ${f.exit}, recorded ${r.exit}`);
    if (stable(r.output) !== stable(f.output)) problems.push(`${id}: output differs:\n--- recorded\n${r.output}\n--- now\n${f.output}`);
    for (const [name, text] of Object.entries(f.files ?? {})) if (r.files?.[name] !== text) problems.push(`${id}: file ${name} differs:\n--- recorded\n${r.files?.[name]}\n--- now\n${text}`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bin = process.env.OPENFLANGE_BIN;
  if (!bin || !fs.existsSync(bin)) { console.error('agents-run: set OPENFLANGE_BIN to an openflange binary'); process.exit(2); }
  const { steps, skipped } = runAll(bin);
  const problems = expectations(steps, skipped);
  if (skipped.length) problems.push(`not run (interpreter missing): ${skipped.join(', ')}`);
  if (process.argv.includes('--check')) {
    const recorded = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    problems.push(...compare(recorded.steps, steps, skipped));
    if (problems.length) { console.error(problems.join('\n\n')); process.exit(1); }
    console.log(`agents-run: ${Object.keys(steps).length} commands match the record`);
  } else {
    if (problems.length) { console.error(problems.join('\n\n')); process.exit(1); }
    const go = path.resolve(site, process.env.OPENFLANGE_GO || '../../../openflange-go');
    const git = (...a) => spawnSync('git', ['-C', go, ...a], { encoding: 'utf8' }).stdout.trim();
    const record = {
      note: 'Generated by scripts/agents-run.mjs from src/content/agents-example.mjs. Do not edit by hand.',
      recorded: new Date().toISOString().slice(0, 10),
      runner: { repository: 'https://github.com/openflange/openflange-go', commit: git('rev-parse', 'HEAD') || null, dirty: git('status', '--porcelain', '--untracked-files=no') !== '', version: steps.version.output.trim() },
      steps,
    };
    fs.writeFileSync(DATA_FILE, `${JSON.stringify(record, null, 2)}\n`);
    console.log(`agents-run: recorded ${Object.keys(steps).length} commands in ${path.relative(site, DATA_FILE)}`);
  }
}
