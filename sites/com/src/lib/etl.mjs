// "Building blocks for your ETL": the directory viewed as extract / transform / load.
// Every block comes from one of two real sources read at build time, never from a hard-coded list:
//   1. the registry index the site already loads (loadRegistry());
//   2. the standard library: STD_DIR (env; absolute, or relative to this site). Default ../../../spec/std/0.1,
//      one directory per pipe with an OPENFLANGE.md manifest. A missing STD_DIR is an empty list, never an error.
// Stage rule (the same for both sources): no inputs -> extract (a source); no outputs -> load (a sink);
// otherwise transform. A registry entry whose index record carries no port list is placed by its keywords,
// and without a telling keyword it is listed under transform. src/data/etl-stages.json overrides single ids.
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '@openflange/ui/lib/markdown.mjs';
import { loadRegistry } from './registry.mjs';
import overridesFile from '../data/etl-stages.json';

export const STD_DIR = path.resolve(process.cwd(), process.env.STD_DIR || '../../../spec/std/0.1');
export const STAGES = ['extract', 'transform', 'load'];
export const SOURCE_KEYWORDS = ['source', 'extract', 'reader', 'ingest'];
export const SINK_KEYWORDS = ['sink', 'load', 'loader', 'writer', 'export', 'materialize', 'materialise'];
/** Everyday ETL endpoints looked for in the text of every block; a target is reported missing only when nothing mentions it. */
export const TARGETS = [
  { key: 'sqlDatabase', terms: ['postgres', 'postgresql', 'mysql', 'mariadb', 'sqlite', 'sql server', 'mssql', 'oracle'] },
  { key: 'objectStorage', terms: ['s3', 'gcs', 'object storage', 'azure blob', 'blob storage'] },
  { key: 'warehouse', terms: ['warehouse', 'bigquery', 'snowflake', 'redshift', 'clickhouse'] },
  { key: 'queue', terms: ['kafka', 'rabbitmq', 'pubsub', 'pub/sub', 'kinesis', 'nats', 'message queue'] },
];

const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const portNames = (raw) => (Array.isArray(raw) ? raw.map((p) => (typeof p === 'string' ? p : p?.name)).filter(Boolean).map(String) : raw && typeof raw === 'object' ? Object.keys(raw) : []);

/** The port rule. @returns {'extract'|'transform'|'load'} */
export const stageOfPorts = (inputs, outputs) => (inputs.length === 0 ? 'extract' : outputs.length === 0 ? 'load' : 'transform');

let stdCache;
/** @returns {{available:boolean, dir:string, pipes:{name:string,title:string,description:string,inputs:string[],outputs:string[],parameters:string[],stage:string}[]}} */
export function loadStd() {
  if (stdCache) return stdCache;
  let entries = [];
  try { entries = fs.readdirSync(STD_DIR, { withFileTypes: true }); } catch { /* no standard library in this build */ }
  const pipes = [];
  for (const e of entries.filter((x) => x.isDirectory() && NAME_RE.test(x.name)).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(STD_DIR, e.name, 'OPENFLANGE.md');
    if (!fs.existsSync(file)) continue;
    const { data } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
    const inputs = portNames(data.inputs);
    const outputs = portNames(data.outputs);
    pipes.push({
      name: e.name,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : e.name,
      description: typeof data.description === 'string' ? data.description.trim() : '',
      inputs, outputs, parameters: portNames(data.parameters),
      stage: stageOfPorts(inputs, outputs),
    });
  }
  return (stdCache = { available: pipes.length > 0, dir: STD_DIR, pipes });
}

export const OVERRIDES = overridesFile.overrides ?? {};

/** Stage of one registry pipe and what decided it: 'override' | 'ports' | 'keywords' | 'default'. */
export function classify(pipe, overrides = OVERRIDES) {
  const o = overrides[pipe.id];
  if (STAGES.includes(o)) return { stage: o, by: 'override' };
  if (pipe.ports) return { stage: stageOfPorts(pipe.ports.inputs, pipe.ports.outputs), by: 'ports' };
  const kw = pipe.keywords.map((k) => k.toLowerCase());
  if (kw.some((k) => SOURCE_KEYWORDS.includes(k))) return { stage: 'extract', by: 'keywords' };
  if (kw.some((k) => SINK_KEYWORDS.includes(k))) return { stage: 'load', by: 'keywords' };
  return { stage: 'transform', by: 'default' };
}

const mentions = (text, term) => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}([^a-z0-9]|$)`).test(text);

/** A short pipeline that uses three standard blocks, built only when their manifests declare what it uses. */
function stdSnippet(std) {
  const by = (n) => std.pipes.find((p) => p.name === n);
  const src = by('file-source'); const mid = by('filter'); const sink = by('file-sink');
  if (!src || !mid || !sink) return null;
  if (!src.parameters.includes('path') || !sink.parameters.includes('path') || !mid.parameters.includes('expr')) return null;
  if (src.stage !== 'extract' || sink.stage !== 'load' || mid.stage !== 'transform') return null;
  const [srcOut] = src.outputs; const [midIn] = mid.inputs; const [midOut] = mid.outputs; const [sinkIn] = sink.inputs;
  return `spec: openflange.org/pipeline/v0.1
nodes:
  orders:   # extract
    pipe: std:${src.name}
    parameters:
      path: ./data/orders.ndjson
  paid:     # transform
    pipe: std:${mid.name}
    inputs:
      ${midIn}: orders.outputs.${srcOut}
    parameters:
      expr: 'item["status"] == "paid"'
  save:     # load
    pipe: std:${sink.name}
    inputs:
      ${sinkIn}: paid.outputs.${midOut}
    parameters:
      path: ./out/paid.ndjson`;
}

/** One node that references a registry block, in the shape of the pipe page's own snippet. */
function registrySnippet(pipe) {
  if (!pipe) return null;
  const range = pipe.latestVersion ? `@${pipe.latestVersion.split('.').slice(0, 2).join('.')}` : '';
  const firstIn = pipe.ports?.inputs[0]?.name;
  return { pipe, ref: `${pipe.id}${range}`, code: `nodes:\n  ${pipe.name.replace(/[^a-z0-9_-]/g, '-')}:\n    pipe: ${pipe.id}${range}${firstIn ? `\n    inputs:\n      ${firstIn}: {from: inputs.${firstIn}}` : ''}` };
}

let cache;
export function loadEtl() {
  if (cache) return cache;
  const registry = loadRegistry();
  const std = loadStd();
  const stages = Object.fromEntries(STAGES.map((s) => [s, { std: [], registry: [] }]));
  for (const p of std.pipes) stages[p.stage].std.push(p);
  const decided = { override: 0, ports: 0, keywords: 0, default: 0 };
  for (const p of registry.pipes) {
    const c = classify(p);
    decided[c.by]++;
    stages[c.stage].registry.push({ ...p, etl: c });
  }
  const text = [
    ...registry.pipes.map((p) => [p.id, p.title, p.description, ...p.keywords, ...p.languages, ...p.runtimes].join(' ')),
    ...std.pipes.map((p) => [p.name, p.title, p.description].join(' ')),
  ].join('\n').toLowerCase();
  const missingTargets = TARGETS.filter((tg) => !tg.terms.some((term) => mentions(text, term))).map((tg) => tg.key);
  const counts = { std: std.pipes.length, registry: registry.pipes.length, total: std.pipes.length + registry.pipes.length };
  const example = stages.transform.registry.find((p) => !p.deprecated && !p.unpublished) ?? registry.pipes.find((p) => !p.deprecated) ?? null;
  return (cache = { registry, std, stages, decided, counts, missingTargets, stdSnippet: stdSnippet(std), registrySnippet: registrySnippet(example) });
}
