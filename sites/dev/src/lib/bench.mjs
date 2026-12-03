// Batch-mode benchmark results, read at BUILD time. Nothing on the benchmark page is written by hand: every number comes
// from this file, which the openflange-go repository produces (benchmarks/batch/results.json).
//
//   BENCH_RESULTS  path of the results file, absolute or relative to the site directory.
//                  Default: ../../../openflange-go/benchmarks/batch/results.json (the sibling checkout).
//
// States: file absent, or present without one usable cell -> `published: false` (the page says so, is noindex and is kept
// out of the sitemap, llms.txt and every link). File present with cells -> `published: true`. Unparseable JSON fails the build.
// Shape (every field optional except what makes a cell usable: runtime and a positive medianRecordsPerSec):
//   {environment: {cpu, cores, ram, os, versions: {…}, date, commit}, dataset: {…},
//    cells: [{runtime, mode: "stream"|"lines"|"file", maxItems, n, runs: […], medianRecordsPerSec, min, max, peakRssMiB, scenario?}]}
// The program that writes the file also uses mode "none" (no batch mode) and "list" (Starlark), names its scenarios, and puts
// versions and other facts directly in `environment`; all of that is accepted. Unknown extra fields are ignored. This module has no dependencies: astro.config.mjs imports it too.
import fs from 'node:fs';
import path from 'node:path';

export const BENCH_FILE = path.resolve(process.cwd(), process.env.BENCH_RESULTS || '../../../openflange-go/benchmarks/batch/results.json');
export const GO_REPO = 'https://github.com/openflange/openflange-go';
export const BENCH_README = `${GO_REPO}/blob/main/benchmarks/batch/README.md`;
export const BENCH_PATH = '/benchmarks/batch/';

/** A short printable string, or null. Strings are data: templates escape them; here they are only bounded and cleaned. */
const text = (v, max = 160) => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  if (typeof v === 'number' && !Number.isFinite(v)) return null;
  // eslint-disable-next-line no-control-regex
  const s = String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return s ? s.slice(0, max) : null;
};
/** A finite number (numeric strings accepted), or null. */
const num = (v) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*-?\d+(\.\d+)?([eE][+-]?\d+)?\s*$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// How a cell says "no batch mode": the brief's "stream", and "none" as the benchmark program writes it.
const UNBATCHED = new Set(['stream', 'none', 'per-record', 'unbatched']);
const RUNTIME_NAMES = { r: 'R', python: 'Python', node: 'Node.js', duckdb: 'DuckDB', starlark: 'Starlark', go: 'Go' };

function cell(raw) {
  if (!isObj(raw)) return null;
  const runtime = text(raw.runtime, 40);
  const median = num(raw.medianRecordsPerSec);
  if (!runtime || median === null || median <= 0) return null;
  const maxItems = num(raw.maxItems);
  const batched = maxItems !== null && maxItems >= 1;
  const rawMode = (text(raw.mode, 20) ?? (batched ? 'lines' : 'stream')).toLowerCase();
  const stream = UNBATCHED.has(rawMode);
  const mode = stream ? 'stream' : rawMode;
  if (!stream && !batched) return null; // a batch cell without a batch size cannot be placed on the axis
  let min = num(raw.min);
  let max = num(raw.max);
  // A lowest and highest run exist only when the cell was measured more than once and they differ.
  if (min === null || max === null || min <= 0 || min >= max) { min = null; max = null; }
  return {
    runtime: RUNTIME_NAMES[runtime.toLowerCase()] ?? runtime, mode, maxItems: stream ? null : maxItems, median, min, max,
    n: num(raw.n),
    runs: Array.isArray(raw.runs) ? raw.runs.length : num(raw.runs),
    peakRssMiB: (() => { const v = num(raw.peakRssMiB); return v !== null && v >= 0 ? v : null; })(),
    scenario: (text(raw.scenario, 40) ?? '').toLowerCase(),
    variant: text(raw.variant ?? raw.source ?? raw.label, 40),
  };
}

const pairs = (obj, skip = []) => Object.entries(obj).filter(([k]) => !skip.includes(k)).slice(0, 32)
  .map(([k, v]) => [text(k, 40), text(Array.isArray(v) ? v.map((x) => text(x, 40)).filter(Boolean).join(', ') : typeof v === 'boolean' ? String(v) : v, 400)]).filter(([k, v]) => k && v);

/** Named fields (cpu, cores, ram, os, date, commit) plus every other printable field as [key, value] (versions, load, …). */
function environment(raw) {
  if (!isObj(raw)) return null;
  const commit = text(raw.commit, 64);
  const ramGiB = num(raw.ramGiB);
  const env = {
    cpu: text(raw.cpu) ?? text(raw.cpuModel), cores: text(raw.cores, 20), ram: text(raw.ram, 40) ?? (ramGiB === null ? null : `${ramGiB} GiB`),
    os: [text(raw.os), text(raw.kernel)].filter(Boolean).join(' · ') || null, date: text(raw.date, 40),
    commit, commitUrl: commit && /^[0-9a-f]{7,40}$/i.test(commit) ? `${GO_REPO}/commit/${commit}` : null,
    versions: [...(isObj(raw.versions) ? pairs(raw.versions) : []), ...pairs(raw, ['cpu', 'cpuModel', 'cores', 'ram', 'ramGiB', 'os', 'kernel', 'date', 'commit', 'versions'])],
  };
  return Object.values(env).some((v) => (Array.isArray(v) ? v.length : v)) ? env : null;
}

const facts = (raw) => (typeof raw === 'string' ? [['', text(raw, 400)]].filter(([, v]) => v) : isObj(raw) ? pairs(raw) : []);

/** Parse a results document (already JSON-decoded). Never throws on odd content. */
export function normalize(doc) {
  const cells = isObj(doc) && Array.isArray(doc.cells) ? doc.cells.map(cell).filter(Boolean) : [];
  const total = isObj(doc) && Array.isArray(doc.cells) ? doc.cells.length : 0;
  return {
    published: cells.length > 0,
    synthetic: isObj(doc) && doc.synthetic === true,
    cells, skipped: total - cells.length,
    environment: isObj(doc) ? environment(doc.environment) : null,
    dataset: isObj(doc) ? facts(doc.dataset) : [],
    method: isObj(doc) ? facts(doc.method) : [],
  };
}

let cached;
export function loadBench() {
  if (cached) return cached;
  let src;
  try { src = fs.readFileSync(BENCH_FILE, 'utf8'); } catch { return (cached = { ...normalize(null), file: BENCH_FILE, exists: false }); }
  let doc;
  try { doc = JSON.parse(src); } catch (e) { throw new Error(`BENCH_RESULTS: ${BENCH_FILE} is not valid JSON (${e.message})`); }
  const out = normalize(doc);
  // The synthetic fixture exists for tests only. A build into a real output directory must never publish it.
  if (out.synthetic && !/[\\/]\.test-dist[\\/]/.test(path.resolve(process.cwd(), process.env.OUT_DIR || 'dist') + path.sep))
    throw new Error(`BENCH_RESULTS: ${BENCH_FILE} is marked "synthetic": true and can only be used by test builds (OUT_DIR under .test-dist)`);
  return (cached = { ...out, file: BENCH_FILE, exists: true });
}
export const benchPublished = () => loadBench().published;

/* ------------------------------------------------------------------ chart model */
const uniq = (list) => [...new Set(list)];
const MODE_ORDER = ['lines', 'file', 'list'];
const isSlow = (s) => /slow/.test(s);

/** Round a maximum up to a clean axis end and return {max, ticks} with 4–5 intervals starting at 0. */
export function niceScale(top) {
  const raw = top / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  const n = Math.ceil(top / step - 1e-9);
  return { max: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => Math.round(i * step * 1e6) / 1e6) };
}

/**
 * Scenarios -> panels (one per runtime) -> series (one per mode, and per variant when the file has them).
 * A mode keeps its colour, marker and dash everywhere (lines = slot 0, file = slot 1, list or anything else = slot 2).
 * The x axis (batch size, log) is shared by the panels of a scenario; each panel has its own linear y axis from 0.
 */
export function chartModel(cells) {
  // The main scenario is the first one in the file that is not a slow-call scenario; the others get their own charts.
  const found = uniq(cells.map((c) => c.scenario));
  const first = found.find((x) => !isSlow(x)) ?? found[0];
  const scenarios = [first, ...found.filter((x) => x !== first)];
  return scenarios.map((scenario) => {
    const own = cells.filter((c) => c.scenario === scenario);
    const batchSizes = own.filter((c) => c.maxItems !== null).map((c) => c.maxItems);
    // The log axis runs from 1 to the largest measured batch size, and at least to 10,000.
    const decades = Math.max(4, Math.log10(Math.max(1, ...batchSizes)));
    const panels = uniq(own.map((c) => c.runtime)).map((runtime) => {
      const mine = own.filter((c) => c.runtime === runtime);
      const baseline = mine.find((c) => c.mode === 'stream') ?? null;
      const batch = mine.filter((c) => c.mode !== 'stream');
      const keys = uniq(batch.map((c) => `${c.mode}\u0000${c.variant ?? ''}`));
      const modes = uniq(batch.map((c) => c.mode)).sort((a, b) => (MODE_ORDER.indexOf(a) + 1 || 9) - (MODE_ORDER.indexOf(b) + 1 || 9));
      const series = keys.map((key) => {
        const [mode, variant] = key.split('\u0000');
        return { mode, variant: variant || null, slot: Math.min(MODE_ORDER.includes(mode) ? MODE_ORDER.indexOf(mode) : 2, 2), known: MODE_ORDER.includes(mode), points: batch.filter((c) => `${c.mode}\u0000${c.variant ?? ''}` === key).sort((a, b) => a.maxItems - b.maxItems) };
      }).sort((a, b) => modes.indexOf(a.mode) - modes.indexOf(b.mode));
      const best = batch.reduce((m, c) => (m === null || c.median > m.median ? c : m), null);
      // The smallest measured batch size whose median is within 10 % of the best median of this runtime.
      const near = best ? batch.filter((c) => c.median >= 0.9 * best.median).reduce((m, c) => (m === null || c.maxItems < m.maxItems ? c : m), null) : null;
      const smallest = batch.reduce((m, c) => (m === null || c.maxItems < m.maxItems ? c : m), null);
      const y = niceScale(Math.max(...mine.map((c) => c.max ?? c.median)));
      // Guidance flags, each a plain comparison of medians (and of the unbatched spread when the file has it).
      // Without a measured spread (one run per cell) a difference under 10 % is not called a difference.
      const helps = Boolean(baseline && best && best.median > (baseline.max ?? baseline.median * 1.1));
      const flat = Boolean(baseline && best && !helps && best.median >= (baseline.min ?? baseline.median * 0.9));
      const hurtsAtOne = Boolean(baseline && smallest && smallest.maxItems === 1 && smallest.median < (baseline.min ?? baseline.median * 0.9));
      return { runtime, baseline, series, best, near, y, helps, flat, hurtsAtOne };
    });
    return { scenario, main: scenario === first, slow: isSlow(scenario), decades, panels };
  });
}
