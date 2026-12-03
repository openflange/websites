// The directory is generated ONLY from a registry index file (contract baseline §9).
//   REGISTRY_INDEX       path to index.json (absolute, or relative to this site). Default ../../../registry/dist/index.json
//   ALLOW_SAMPLE_INDEX=1 if the index is missing, use the clearly synthetic fixtures/index.sample.json (tests / local dev)
// With no index and no opt-in the site renders an honest empty state. It never invents entries.
import fs from 'node:fs';
import path from 'node:path';

const SITE_DIR = process.cwd();
export const INDEX_PATH = path.resolve(SITE_DIR, process.env.REGISTRY_INDEX || '../../../registry/dist/index.json');
export const SAMPLE_PATH = path.resolve(SITE_DIR, 'fixtures/index.sample.json');
const PUBLISHER_RE = /^[a-z0-9]([a-z0-9-]{0,37}[a-z0-9])?$/;
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const FACETS = [
  // Group names are UI text: facets.<key> in the site dictionary. Values are raw registry data in every language.
  { key: 'language', field: 'languages' },
  { key: 'runtime', field: 'runtimes' },
  { key: 'license', field: 'license' },
  { key: 'distribution', field: 'distributionType' },
  { key: 'mediaType', field: 'mediaTypes' },
];
const LABELS = { go: 'Go', r: 'R', javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', starlark: 'Starlark', sql: 'SQL', git: 'Git', npm: 'npm', http: 'HTTP', pypi: 'PyPI', cran: 'CRAN', oci: 'OCI', node: 'Node.js', rscript: 'Rscript', duckdb: 'DuckDB', subprocess: 'Subprocess' };
export const labelOf = (v) => LABELS[v] ?? v;

const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()) : []);
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** Only https links are ever rendered as links; anything else is shown as text. */
export const safeUrl = (v) => (typeof v === 'string' && /^https:\/\/[^\s<>"']+$/.test(v) ? v : null);

function semverDesc(a, b) {
  const pa = String(a).split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0);
  return 0;
}

function ports(raw) {
  if (!raw) return [];
  const one = (name, p) => ({ name: String(name), kind: str(p?.kind), required: p?.required !== false, description: str(p?.description) });
  if (Array.isArray(raw)) return raw.map((p) => (typeof p === 'string' ? one(p, {}) : one(p?.name ?? '?', p)));
  if (typeof raw === 'object') return Object.entries(raw).map(([n, p]) => one(n, p));
  return [];
}

function normalize(e, i) {
  const where = `pipes[${i}]`;
  if (!e || typeof e !== 'object') throw new Error(`Registry index: ${where} is not an object`);
  const publisher = str(e.publisher) ?? str(e.id)?.split('/')[0];
  const name = str(e.name) ?? str(e.id)?.split('/')[1];
  if (!publisher || !PUBLISHER_RE.test(publisher)) throw new Error(`Registry index: ${where} has an invalid publisher ${JSON.stringify(e.publisher)}`);
  if (!name || !NAME_RE.test(name)) throw new Error(`Registry index: ${where} has an invalid name ${JSON.stringify(e.name)}`);
  const versions = (Array.isArray(e.versions) ? e.versions : [])
    .filter((v) => v && str(v.version))
    .map((v) => ({
      version: str(v.version), manifest: str(v.manifest), revision: str(v.revision), integrity: str(v.integrity),
      publishedAt: str(v.publishedAt), deprecated: v.deprecated && v.deprecated !== false ? (typeof v.deprecated === 'object' ? { reason: str(v.deprecated.reason) } : {}) : null,
    }))
    .sort((a, b) => semverDesc(a.version, b.version));
  const latestObj = e.latest && typeof e.latest === 'object' ? e.latest : null;
  const latestVersion = str(e.latest) ?? str(latestObj?.version) ?? versions.find((v) => !v.deprecated)?.version ?? versions[0]?.version ?? null;
  const xp = e['x-ports'] ?? latestObj ?? e;
  const inputs = ports(xp?.inputs);
  const outputs = ports(xp?.outputs);
  const dist = e.distribution && typeof e.distribution === 'object' ? e.distribution : {};
  const dep = e.deprecated && e.deprecated !== false ? (typeof e.deprecated === 'object' ? { reason: str(e.deprecated.reason), replacedBy: str(e.deprecated.replacedBy) } : { reason: null, replacedBy: null }) : null;
  const unpub = e['x-openflange-unpublished'];
  return {
    id: `${publisher}/${name}`, publisher, name,
    title: str(e.title) ?? name,
    description: str(e.description) ?? '',
    license: str(e.license),
    keywords: strings(e.keywords), languages: strings(e.languages), runtimes: strings(e.runtimes), mediaTypes: strings(e.mediaTypes),
    distribution: { type: str(dist.type) ?? 'unknown', url: str(dist.url), path: str(dist.path), package: str(dist.package), ref: str(dist.ref) },
    distributionType: str(dist.type) ?? 'unknown',
    deprecated: dep,
    versions, latestVersion,
    latest: versions.find((v) => v.version === latestVersion) ?? versions[0] ?? null,
    ports: inputs.length || outputs.length ? { inputs, outputs } : null,
    unpublished: unpub ? { reason: str(typeof unpub === 'object' ? unpub.reason : null) } : null,
    sample: e['x-sample'] === true,
    href: `/pipes/${publisher}/${name}/`,
  };
}

let cache;
/** @returns {{state:'live'|'sample'|'empty', sample:boolean, source:string|null, spec, generatedAt, commit, pipes:any[], facets:Record<string,{value:string,label:string,count:number}[]>}} */
export function loadRegistry() {
  if (cache) return cache;
  let source = null;
  let state = 'empty';
  if (fs.existsSync(INDEX_PATH)) { source = INDEX_PATH; state = 'live'; }
  else if (process.env.ALLOW_SAMPLE_INDEX === '1' && fs.existsSync(SAMPLE_PATH)) { source = SAMPLE_PATH; state = 'sample'; }
  if (!source) return (cache = { state, sample: false, source: null, spec: null, generatedAt: null, commit: null, pipes: [], facets: facetsOf([]) });

  let json;
  try { json = JSON.parse(fs.readFileSync(source, 'utf8')); } catch (err) { throw new Error(`Registry index ${source} is not valid JSON: ${err.message}`); }
  if (!json || typeof json !== 'object' || !Array.isArray(json.pipes)) throw new Error(`Registry index ${source} has no "pipes" array`);
  const pipes = json.pipes.map(normalize).sort((a, b) => a.id.localeCompare(b.id));
  const seen = new Set();
  for (const p of pipes) { if (seen.has(p.id)) throw new Error(`Registry index: duplicate pipe id ${p.id}`); seen.add(p.id); }
  const sample = state === 'sample' || json['x-sample'] === true;
  cache = { state: sample ? 'sample' : 'live', sample, source, spec: str(json.spec), generatedAt: str(json.generatedAt), commit: str(json.commit), pipes, facets: facetsOf(pipes) };
  return cache;
}

function facetsOf(pipes) {
  const out = {};
  for (const f of FACETS) {
    const counts = new Map();
    for (const p of pipes) for (const v of [].concat(p[f.field] ?? [])) counts.set(v, (counts.get(v) ?? 0) + 1);
    out[f.key] = [...counts].map(([value, count]) => ({ value, label: labelOf(value), count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }
  return out;
}

/** One-line references for a pipe. */
export function references(p) {
  const v = p.latestVersion;
  const range = v ? `@${v.split('.').slice(0, 2).join('.')}` : '';
  const d = p.distribution;
  let direct = null;
  if (d.type === 'git' && d.url) direct = `git:${d.url}${p.latest?.revision ? `#${p.latest.revision}` : d.ref ? `#${d.ref}` : ''}${d.path ? `:${d.path}` : ''}`;
  else if (d.type === 'npm' && d.package) direct = `npm:${d.package}${v ? `@${v}` : ''}`;
  else if (d.type === 'http' && d.url) direct = d.url;
  return { registry: `${p.id}${range}`, direct };
}
