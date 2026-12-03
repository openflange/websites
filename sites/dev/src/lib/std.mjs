// The standard-library catalogue, read at build time from the specification repository:
//   <STD_DIR>/<name>/OPENFLANGE.md          manifest (frontmatter) + notes (Markdown body)
//   <STD_DIR>/<name>/tests/*.test.yaml      portable tests — the worked examples are taken from these, never invented
//   <STD_DIR>/../../specs/std/v<ver>.md     the normative document: grouping and section anchors come from its headings
// Nothing here is hard-coded per pipe: a new directory becomes a new page.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseFrontmatter } from '@openflange/ui/lib/markdown.mjs';
import { STD_DIR, stdSpecFile, stdVersion, stdNames } from './std-dir.mjs';

export const SPEC_REPO = 'https://github.com/openflange/spec';
export const GO_REPO = 'https://github.com/openflange/openflange-go';
export const SITE = 'https://openflange.dev';
export const OTHER_GROUP = 'other';

// The site has no YAML dependency of its own; the shared frontmatter parser is the YAML parser of @openflange/ui.
export const parseYaml = (src) => parseFrontmatter(`---\n${String(src).replace(/^﻿/, '')}\n---\n`).data;

/* ------------------------------------------------------------------ normative document: groups and anchors */
const inlineText = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').trim();
/** The fragment rule of the specifications (std/v0.1 §1.2), which is also what the org site renders. */
export function makeSlugger() {
  const seen = new Map();
  return (text) => {
    const base = text.toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replace(/ /g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

/**
 * Read the headings of the normative document. A level-3 heading ("5.2 Filtering and counting") that is followed
 * by level-4 headings naming `std:<name>` pipes is a group; each level-4 heading is the normative section of the
 * pipes it names. Returns { found, groups: [{id, title, number, anchor}], pipes: Map(name -> {group, anchor, heading}) }.
 */
export function readSpecOutline(file) {
  const out = { found: false, file, groups: [], pipes: new Map(), anchors: new Set() };
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch { return out; }
  out.found = true;
  const slug = makeSlugger();
  let fence = null;
  let group = null;
  for (const line of parseFrontmatter(raw).body.split(/\r?\n/)) {
    const f = /^\s*(```+|~~~+)/.exec(line);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = null; continue; }
    if (fence) continue;
    const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const depth = m[1].length;
    const text = inlineText(m[2]);
    const anchor = slug(text);
    out.anchors.add(anchor);
    if (depth <= 3) group = null;
    if (depth === 3) {
      const n = /^(\d+(?:\.\d+)*)\s+(.*)$/.exec(text);
      const title = n ? n[2] : text;
      group = { id: makeSlugger()(title), title, number: n ? n[1] : null, anchor, used: false };
    } else if (depth === 4 && group) {
      const names = [...text.matchAll(/\bstd:([a-z0-9][a-z0-9-]*)/g)].map((x) => x[1]);
      if (!names.length) continue;
      if (!group.used) { group.used = true; out.groups.push(group); }
      for (const name of names) if (!out.pipes.has(name)) out.pipes.set(name, { group: group.id, anchor, heading: text });
    }
  }
  for (const g of out.groups) delete g.used;
  return out;
}

/* ------------------------------------------------------------------ manifests */
const ports = (map) => Object.entries(map && typeof map === 'object' ? map : {}).map(([name, p]) => ({
  name, kind: String(p?.kind ?? 'records'), required: p?.required !== false, variadic: p?.variadic === true,
  description: p?.description ? String(p.description) : '', mediaTypes: Array.isArray(p?.mediaTypes) ? p.mediaTypes.map(String) : [],
}));
const parameters = (map) => Object.entries(map && typeof map === 'object' ? map : {}).map(([name, p]) => ({
  name, type: String(p?.type ?? ''), required: p?.required === true, hasDefault: p != null && 'default' in p, default: p?.default,
  enum: Array.isArray(p?.enum) ? p.enum : null, minimum: p?.minimum ?? null, maximum: p?.maximum ?? null,
  description: p?.description ? String(p.description) : '',
}));

/* ------------------------------------------------------------------ portable tests -> one worked example */
const LITERAL = (o) => o && typeof o === 'object' && (Array.isArray(o.values) || typeof o.text === 'string');
function normaliseTest(t, index, dir) {
  const expect = t.expect && typeof t.expect === 'object' ? t.expect : {};
  const failed = expect.status === 'failed' || (expect.error && expect.status !== 'completed');
  const inputs = Object.entries(t.inputs ?? {}).map(([port, v]) => {
    if (Array.isArray(v?.values)) return { port, form: 'values', values: v.values };
    if (typeof v?.text === 'string') return { port, form: 'text', text: v.text };
    if (typeof v?.file === 'string') {
      const file = path.resolve(dir, 'tests', v.file);
      let content = null;
      try { if (file.startsWith(dir + path.sep) && fs.statSync(file).size <= 2048) content = fs.readFileSync(file, 'utf8'); } catch {}
      return { port, form: 'file', file: v.file, content };
    }
    return { port, form: 'other' };
  });
  const outputs = Object.entries(expect.outputs ?? {}).map(([port, v]) => {
    if (v?.disabled === true) return { port, form: 'disabled' };
    if (Array.isArray(v?.values)) return { port, form: 'values', values: v.values };
    if (typeof v?.text === 'string') return { port, form: 'text', text: v.text };
    if (typeof v?.count === 'number') return { port, form: 'count', count: v.count, schema: v.schema != null && v.schema !== true };
    return { port, form: 'any' };
  });
  return {
    name: String(t.name ?? `#${index + 1}`), index,
    parameters: t.parameters && typeof t.parameters === 'object' && Object.keys(t.parameters).length ? t.parameters : null,
    grants: t.grants && typeof t.grants === 'object' ? t.grants : null,
    inputs, outputs, status: failed ? 'failed' : 'completed', errorCode: failed ? String(expect.error?.code ?? '') : '',
  };
}
/**
 * The example shown on a pipe page. Preference: the first test that completes with literal expected output;
 * then the first test that completes; then the first failing test that has input; then the first test.
 */
export function pickExample(tests) {
  const nonEmpty = (t) => t.inputs.some((i) => (i.form === 'values' ? i.values.length > 0 : i.form !== 'other'));
  return tests.find((t) => t.status === 'completed' && t.outputs.some(LITERAL))
    ?? tests.find((t) => t.status === 'completed')
    ?? tests.find((t) => nonEmpty(t))
    ?? tests[0] ?? null;
}
/** Manifest descriptions use Markdown code spans; everything else is plain text. */
export const descriptionHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/`([^`]+)`/g, '<code>$1</code>');
/** One JSON value per line. */
export const ndjson = (values) => values.map((v) => JSON.stringify(v)).join('\n');
/** A stable fingerprint of an example: the recorded "Run it" command is shown only while the test it was verified against is unchanged. */
export const exampleKey = (ex) => crypto.createHash('sha256').update(JSON.stringify([ex.name, ex.parameters, ex.inputs, ex.outputs, ex.status])).digest('hex').slice(0, 16);

/* ------------------------------------------------------------------ pipeline node and CLI command for an example */
const yamlKey = (k) => (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(k) ? k : JSON.stringify(k));
/** YAML flow value. Strings are always double-quoted (JSON string syntax is valid YAML), so nothing is re-typed by a parser. */
export function yamlFlow(v) {
  if (Array.isArray(v)) return `[${v.map(yamlFlow).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${yamlKey(k)}: ${yamlFlow(x)}`).join(', ')}}`;
  return JSON.stringify(v);
}
/** The `nodes:` fragment of a pipeline.yaml that uses the pipe with the example's parameters. */
export function nodeYaml(pipe, ex) {
  const L = ['nodes:', `  ${pipe.name}:`, `    pipe: std:${pipe.name}`];
  if (pipe.inputs.length) {
    L.push('    inputs:');
    for (const p of pipe.inputs.filter((x) => x.required || ex?.inputs.some((i) => i.port === x.name)))
      L.push(`      ${yamlKey(p.name)}: {from: ${p.variadic ? `[inputs.${p.name}]` : `inputs.${p.name}`}}`);
  }
  if (ex?.parameters) {
    L.push('    parameters:');
    for (const [k, v] of Object.entries(ex.parameters)) L.push(`      ${yamlKey(k)}: ${yamlFlow(v)}`);
  }
  return L.join('\n');
}
/** The complete pipeline around nodeYaml (used to validate the fragment with the CLI; pipeline inputs/outputs are implicit in v0.1). */
export function pipelineYaml(pipe, ex) {
  const outs = pipe.outputs.filter((o) => o.required || ex?.outputs.some((x) => x.port === o.name && x.form !== 'disabled'));
  const L = ['spec: openflange.org/pipeline/v0.1', nodeYaml(pipe, ex)];
  if (outs.length) { L.push('outputs:'); for (const o of outs) L.push(`  ${yamlKey(o.name)}: {from: ${pipe.name}.outputs.${o.name}}`); }
  return `${L.join('\n')}\n`;
}

const shq = (s) => (/^[A-Za-z0-9_.,:=\/-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
const printfFormat = (text) => text.replace(/\\/g, '\\\\').replace(/%/g, '%%').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
/**
 * A shell one-liner that runs the pipe standalone on the example's input, or null when the example cannot be run
 * that way (no single input, a failing or grant-dependent test, or expected output that is not literal).
 * Returns { command, stdout: port, files: {file: port} }. The command is only ever shown after scripts/std-run.mjs executed it.
 */
export function runCommand(pipe, ex) {
  if (!ex || ex.status !== 'completed' || ex.grants || pipe.inputs.length !== 1 || ex.inputs.length !== 1) return null;
  const input = ex.inputs[0];
  if (input.port !== pipe.inputs[0].name || (input.form !== 'values' && input.form !== 'text')) return null;
  const enabled = ex.outputs.filter((o) => o.form !== 'disabled');
  if (!enabled.length || !enabled.every(LITERAL)) return null;
  if (pipe.outputs.some((o) => o.required && !enabled.some((e) => e.port === o.name))) return null;
  const feed = input.form === 'text'
    ? `printf ${shq(printfFormat(input.text))}`
    : input.values.length ? `printf '%s\\n' ${input.values.map((v) => shq(JSON.stringify(v))).join(' ')}` : `printf ''`;
  const args = [`openflange run std:${pipe.name}`];
  for (const [k, v] of Object.entries(ex.parameters ?? {})) args.push(`--param ${shq(`${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)}`);
  const files = {};
  const implicit = enabled.length === 1 && (pipe.outputs.length === 1 || pipe.outputs.filter((o) => o.required).length === 1 && pipe.outputs.find((o) => o.required).name === enabled[0].port);
  if (!implicit) enabled.forEach((o, i) => {
    if (i === 0) args.push(`--output ${o.port}=-`);
    else { files[`${o.port}.ndjson`] = o.port; args.push(`--output ${o.port}=${o.port}.ndjson`); }
  });
  const run = args.join(' ');
  const command = feed.length + run.length > 88 ? `${feed} \\\n  | ${args.join(' \\\n      ')}` : `${feed} | ${run}`;
  return { command, stdout: enabled[0].port, files };
}

/* ------------------------------------------------------------------ illustration scenes (src/data/std-illustrations.mjs) */
export const sceneKey = (name, scene) => crypto.createHash('sha256').update(JSON.stringify([name, scene.parameters, scene.inputs, scene.order ?? null])).digest('hex').slice(0, 16);
/** Output ports a scene connects: the required ones, and for std:partition the first `partitions` optional ones. */
export const sceneOutputs = (pipe, scene) => {
  const n = scene.parameters?.partitions;
  return pipe.outputs.filter((o, i) => o.required || (typeof n === 'number' && i < n)).map((o) => o.name);
};
/** The pipeline a scene is run as. A variadic input is fed by one pipeline input per producer, in order. */
export function scenePipeline(pipe, illustration, scene) {
  const L = ['spec: openflange.org/pipeline/v0.1', 'nodes:', `  ${pipe.name}:`, `    pipe: std:${pipe.name}`, '    inputs:'];
  for (const p of pipe.inputs.filter((x) => x.required)) {
    const from = p.variadic ? `[${(illustration.producers ?? [p.name]).map((x) => `inputs.${x}`).join(', ')}]` : `inputs.${p.name}`;
    L.push(`      ${yamlKey(p.name)}: {from: ${from}}`);
  }
  if (scene.parameters) { L.push('    parameters:'); for (const [k, v] of Object.entries(scene.parameters)) L.push(`      ${yamlKey(k)}: ${yamlFlow(v)}`); }
  L.push('outputs:');
  for (const o of sceneOutputs(pipe, scene)) L.push(`  ${yamlKey(o)}: {from: ${pipe.name}.outputs.${o}}`);
  return `${L.join('\n')}\n`;
}
/** Scenes of a pipe with their recorded real outputs; null unless every scene has a recording for exactly this input. */
export function recordedScenes(name, illustration, runData) {
  if (!illustration) return null;
  const out = illustration.scenes.map((scene) => {
    const r = runData?.scenes?.[name]?.[scene.id];
    return r && r.key === sceneKey(name, scene) ? { ...scene, outputs: r.outputs } : null;
  });
  return out.every(Boolean) ? out : null;
}

/* ------------------------------------------------------------------ the catalogue */
const cache = new Map();
/**
 * { available, dir, version, specUrl, spec: {found}, pipes: [...], groups: [{id, title, number, anchor, pipes: [name]}] }
 * Pipes are ordered as the normative document orders them; pipes it does not mention follow, alphabetically, in "other".
 */
export function loadStd({ dir = STD_DIR, spec = stdSpecFile(dir) } = {}) {
  const key = `${dir}\n${spec}`;
  if (cache.has(key)) return cache.get(key);
  const version = stdVersion(dir);
  const specUrl = `https://openflange.org/std/v${version}/`;
  const outline = readSpecOutline(spec);
  const names = stdNames(dir);
  const pipes = names.map((name) => {
    const pdir = path.join(dir, name);
    const { data, body } = parseFrontmatter(fs.readFileSync(path.join(pdir, 'OPENFLANGE.md'), 'utf8'));
    const tdir = path.join(pdir, 'tests');
    let testFiles = [];
    try { testFiles = fs.readdirSync(tdir).filter((f) => /\.test\.ya?ml$/.test(f)).sort(); } catch {}
    const tests = [];
    let testFile = null;
    for (const f of testFiles) {
      const doc = parseYaml(fs.readFileSync(path.join(tdir, f), 'utf8'));
      const list = Array.isArray(doc.tests) ? doc.tests : [];
      if (list.length && !testFile) testFile = f;
      if (testFile === f) list.forEach((t, i) => tests.push(normaliseTest(t ?? {}, i, pdir)));
    }
    const where = outline.pipes.get(name);
    const pipe = {
      name, ref: `std:${name}`, id: String(data.id ?? name), title: String(data.title ?? name), description: String(data.description ?? ''),
      version: data.version != null ? String(data.version) : null,
      maturity: data.maturity ? String(data.maturity).toLowerCase() : null,
      scope: data.scope ? String(data.scope) : null,
      requires: Array.isArray(data.requires) ? data.requires.map(String) : [],
      inputs: ports(data.inputs), outputs: ports(data.outputs), parameters: parameters(data.parameters),
      body, tests, testFile,
      group: where?.group ?? OTHER_GROUP,
      anchor: where?.anchor ?? null, heading: where?.heading ?? null,
      normativeUrl: where ? `${specUrl}#${where.anchor}` : specUrl,
      sourceUrl: `${SPEC_REPO}/tree/main/std/${version}/${name}`,
      testUrl: testFile ? `${SPEC_REPO}/blob/main/std/${version}/${name}/tests/${testFile}` : null,
      path: `/std/${name}/`,
    };
    pipe.kind = pipe.inputs.length === 0 ? 'source' : pipe.outputs.length === 0 ? 'sink' : 'pipe';
    pipe.example = pickExample(tests);
    return pipe;
  });
  const order = [...outline.pipes.keys()];
  const rank = (n) => { const i = order.indexOf(n); return i < 0 ? order.length : i; };
  pipes.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  const groups = outline.groups.map((g) => ({ ...g, pipes: pipes.filter((p) => p.group === g.id).map((p) => p.name) })).filter((g) => g.pipes.length);
  const other = pipes.filter((p) => p.group === OTHER_GROUP).map((p) => p.name);
  if (other.length) groups.push({ id: OTHER_GROUP, title: 'Other', number: null, anchor: null, pipes: other });
  const std = { available: pipes.length > 0, dir, version, specUrl, spec: { found: outline.found, file: spec, anchors: outline.anchors }, pipes, groups, byName: new Map(pipes.map((p) => [p.name, p])) };
  cache.set(key, std);
  return std;
}

/** The machine-readable list served at /std/index.json. */
export const stdIndex = (std = loadStd()) => std.pipes.map((p) => ({
  name: p.name, id: p.ref, title: p.title, description: p.description, group: p.group, maturity: p.maturity, requires: p.requires,
  url: `${SITE}${p.path}`, normative: p.normativeUrl, source: p.sourceUrl,
}));

/** The recorded, verified command for a pipe — only while its example is still the one that was verified. */
export function verifiedRun(pipe, runData) {
  const r = runData?.commands?.[pipe.name];
  if (!r || !pipe.example || r.key !== exampleKey(pipe.example)) return null;
  const now = runCommand(pipe, pipe.example);
  return now && now.command === r.command ? r : null;
}
