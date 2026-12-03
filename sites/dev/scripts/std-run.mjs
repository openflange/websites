// Verifies the "Run it" commands of the standard-pipe pages against a real `openflange` binary and records them.
//
//   OPENFLANGE_BIN=/path/to/openflange node scripts/std-run.mjs            # write src/data/std-run.json
//   OPENFLANGE_BIN=/path/to/openflange node scripts/std-run.mjs --check    # verify the recorded file, write nothing
//
// For every pipe in STD_DIR the command is built from the pipe's own portable test (src/lib/std.mjs: runCommand),
// executed with /bin/sh in an empty directory, and its output compared with what the test expects: JSON value by JSON
// value for `values`, byte for byte for `text`. Only commands that pass are recorded, together with the real output,
// so the site build needs neither Go nor the binary. The pipeline node shown on each page is checked with
// `openflange validate`. OPENFLANGE_GO (default ../../../openflange-go) names the checkout the binary was built from;
// OPENFLANGE_COMMIT names the commit instead when the binary was built from a clean export of it:
//   git -C ../../../openflange-go archive <commit> | tar -x -C /tmp/src && (cd /tmp/src && go build -o /tmp/openflange ./cmd/openflange)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadStd, runCommand, pipelineYaml, exampleKey, sceneKey, scenePipeline, sceneOutputs, GO_REPO } from '../src/lib/std.mjs';
import { ILLUSTRATIONS } from '../src/data/std-illustrations.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_FILE = path.join(site, 'src/data/std-run.json');

/** Execute one printed command exactly as a reader would; returns { ok, stdout, files, reason }. */
export function execute(bin, pipe, ex, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-std-run-'));
  try {
    const binDir = path.join(tmp, '.bin');
    fs.mkdirSync(binDir);
    fs.symlinkSync(path.resolve(bin), path.join(binDir, 'openflange'));
    const work = path.join(tmp, 'work');
    fs.mkdirSync(work);
    const r = spawnSync('/bin/sh', ['-c', run.command], { cwd: work, encoding: 'utf8', env: { PATH: `${binDir}:/usr/bin:/bin`, NO_COLOR: '1', HOME: tmp }, timeout: 20000 });
    if (r.status !== 0) return { ok: false, reason: `exit ${r.status}: ${(r.stderr || '').trim().split('\n')[0]}` };
    const files = Object.fromEntries(Object.keys(run.files).map((f) => [f, fs.existsSync(path.join(work, f)) ? fs.readFileSync(path.join(work, f), 'utf8') : null]));
    const got = { [run.stdout]: r.stdout, ...Object.fromEntries(Object.entries(run.files).map(([f, port]) => [port, files[f]])) };
    for (const o of ex.outputs.filter((x) => x.form === 'values' || x.form === 'text')) {
      const actual = got[o.port];
      if (actual == null) return { ok: false, reason: `no output for ${o.port}` };
      if (o.form === 'text') { if (actual !== o.text) return { ok: false, reason: `${o.port}: text differs: ${JSON.stringify(actual)}` }; continue; }
      const lines = actual.split('\n').filter((l) => l !== '');
      let parsed;
      try { parsed = lines.map((l) => JSON.parse(l)); } catch { return { ok: false, reason: `${o.port}: not NDJSON` }; }
      if (!sameJson(parsed, o.values)) return { ok: false, reason: `${o.port}: values differ: ${JSON.stringify(parsed)}` };
    }
    return { ok: true, stdout: r.stdout, files };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// JSON value equality: member order is irrelevant.
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const sameJson = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

/**
 * Check the pipeline node shown on the page with `openflange validate`. A standalone pipeline.yaml cannot declare the
 * kind of its inputs (they are `records`), so a pipe with a `text` or `batches` input is validated the way it is used
 * in practice: as the graph of a composite pipe whose manifest declares the same ports. When the example is a test
 * that expects a refusal before the run (E_PERMISSION, E_PARAM), validation must refuse with exactly that code.
 * Returns true | 'refused-as-in-the-test' | an error line.
 */
export function validateNode(bin, pipe) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-std-node-'));
  try {
    const ex = pipe.example;
    const plain = pipe.inputs.every((p) => p.kind === 'records' || p.kind === 'values');
    fs.writeFileSync(path.join(tmp, 'pipeline.yaml'), pipelineYaml(pipe, ex));
    if (!plain) {
      const port = (p) => `  ${p.name}: {kind: ${p.kind}${p.required ? '' : ', required: false'}}`;
      const outs = pipe.outputs.filter((o) => o.required || ex?.outputs.some((x) => x.port === o.name && x.form !== 'disabled'));
      fs.writeFileSync(path.join(tmp, 'OPENFLANGE.md'), ['---', 'spec: openflange.org/pipe/v0.1', 'id: wrapper', 'version: 0.1.0', 'title: Wrapper', 'description: Validates one node.', 'license: Apache-2.0',
        'inputs:', ...pipe.inputs.map(port), ...(outs.length ? ['outputs:', ...outs.map(port)] : []), 'implementation: {type: pipeline, path: pipeline.yaml}', '---', '# wrapper', '', 'Implements the [OpenFlange](https://openflange.org/) specification.', ''].join('\n'));
    }
    const r = spawnSync(path.resolve(bin), ['validate', plain ? path.join(tmp, 'pipeline.yaml') : tmp, '--no-color'], { encoding: 'utf8', timeout: 20000 });
    const first = `${r.stdout}${r.stderr}`.trim().split('\n')[0] ?? '';
    if (r.status === 0) return true;
    if (ex?.status === 'failed' && ex.errorCode && first.startsWith(`${ex.errorCode}:`)) return 'refused-as-in-the-test';
    return first.replaceAll(tmp, '.');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Run one illustration scene as a real pipeline; returns { ok, outputs: {port: [values]}, reason }. */
export function runScene(bin, pipe, illustration, scene) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'of-std-scene-'));
  try {
    fs.writeFileSync(path.join(tmp, 'pipeline.yaml'), scenePipeline(pipe, illustration, scene));
    const args = ['run', path.join(tmp, 'pipeline.yaml'), '--no-color', '--quiet'];
    for (const [name, values] of Object.entries(scene.inputs)) {
      fs.writeFileSync(path.join(tmp, `in-${name}.ndjson`), values.map((v) => `${JSON.stringify(v)}\n`).join(''));
      args.push('--input', `${name}=${path.join(tmp, `in-${name}.ndjson`)}`);
    }
    const ports = sceneOutputs(pipe, scene);
    for (const o of ports) args.push('--output', `${o}=${path.join(tmp, `out-${o}.ndjson`)}`);
    const r = spawnSync(path.resolve(bin), args, { encoding: 'utf8', timeout: 20000 });
    if (r.status !== 0) return { ok: false, reason: `exit ${r.status}: ${`${r.stdout}${r.stderr}`.trim().split('\n')[0]}`.replaceAll(tmp, '.') };
    const outputs = Object.fromEntries(ports.map((o) => [o, fs.readFileSync(path.join(tmp, `out-${o}.ndjson`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))]));
    if (scene.order) {
      // The specification leaves this order open: the drawn order and the real one must both keep every producer's own order.
      const legal = (seq) => seq.length === Object.values(scene.inputs).flat().length && Object.values(scene.inputs).every((items) => sameJson(seq.filter((x) => items.some((i) => sameJson(i, x))), items));
      const port = ports[0];
      if (!legal(outputs[port])) return { ok: false, reason: 'the real output is not a legal interleaving' };
      if (!legal(scene.order)) return { ok: false, reason: 'the drawn order is not a legal interleaving' };
      outputs[port] = scene.order;
    }
    return { ok: true, outputs };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

export function verifyAll(bin) {
  const std = loadStd();
  const commands = {}; const skipped = {}; const nodes = {};
  for (const pipe of std.pipes) {
    nodes[pipe.name] = validateNode(bin, pipe);
    const run = runCommand(pipe, pipe.example);
    if (!run) { skipped[pipe.name] = 'the example cannot run standalone (a source or sink, a failing or grant-dependent test, or output that is not literal)'; continue; }
    const r = execute(bin, pipe, pipe.example, run);
    if (!r.ok) { skipped[pipe.name] = `not verified: ${r.reason}`.replace(/\/\S*of-std-\S*/g, '…'); continue; }
    commands[pipe.name] = { test: pipe.example.name, key: exampleKey(pipe.example), command: run.command, stdoutPort: run.stdout, stdout: r.stdout, files: r.files };
  }
  const scenes = {}; const sceneErrors = [];
  for (const [name, ill] of Object.entries(ILLUSTRATIONS)) {
    const pipe = std.byName.get(name);
    if (!pipe) { sceneErrors.push(`${name}: no such pipe in STD_DIR`); continue; }
    for (const scene of ill.scenes) {
      const r = runScene(bin, pipe, ill, scene);
      if (!r.ok) { sceneErrors.push(`${name}/${scene.id}: ${r.reason}`); continue; }
      (scenes[name] ??= {})[scene.id] = { key: sceneKey(name, scene), outputs: r.outputs };
    }
  }
  return { std, commands, skipped, nodes, scenes, sceneErrors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const bin = process.env.OPENFLANGE_BIN;
  if (!bin || !fs.existsSync(bin)) { console.error('Set OPENFLANGE_BIN to an openflange binary (cd openflange-go && go build -o /tmp/openflange ./cmd/openflange).'); process.exit(2); }
  const { std, commands, skipped, nodes, scenes, sceneErrors } = verifyAll(bin);
  const goDir = path.resolve(site, process.env.OPENFLANGE_GO || '../../../openflange-go');
  const git = (...a) => { const r = spawnSync('git', ['-C', goDir, ...a], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
  // OPENFLANGE_COMMIT: the commit the binary was built from, when it was built from a clean export (git archive) rather than the checkout.
  const pinned = /^[0-9a-f]{40}$/.test(process.env.OPENFLANGE_COMMIT ?? '') ? process.env.OPENFLANGE_COMMIT : null;
  const version = spawnSync(path.resolve(bin), ['version'], { encoding: 'utf8' }).stdout.trim().split('\n')[0];
  const data = {
    note: 'Generated by scripts/std-run.mjs. Every command below was executed and its output compared with the portable test of the pipe. Do not edit by hand.',
    verifiedAgainst: { repository: GO_REPO, commit: pinned ?? git('rev-parse', 'HEAD'), dirty: pinned ? false : (git('status', '--porcelain') ?? '') !== '', cli: version, stdVersion: std.version },
    commands, skipped, nodes, scenes,
  };
  const text = `${JSON.stringify(data, null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const old = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const same = JSON.stringify(old.commands) === JSON.stringify(commands) && JSON.stringify(old.nodes) === JSON.stringify(nodes) && JSON.stringify(old.scenes) === JSON.stringify(scenes);
    console.log(same ? `ok: ${Object.keys(commands).length} recorded commands reproduce` : 'MISMATCH: recorded commands differ from a fresh run');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(DATA_FILE, text);
  console.log(`verified ${Object.keys(commands).length} commands; skipped ${Object.keys(skipped).length}: ${Object.keys(skipped).join(', ')}`);
  for (const [n, r] of Object.entries(skipped)) if (r.startsWith('not verified')) console.log(`  ${n}: ${r}`);
  for (const e of sceneErrors) console.log(`  scene not recorded: ${e}`);
  for (const [n, r] of Object.entries(nodes)) if (r !== true && r !== 'refused-as-in-the-test') console.log(`  node not validated: ${n}: ${r}`);
}
