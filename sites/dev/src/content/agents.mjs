// "For AI agents": ONE document, rendered twice — as the HTML page /agents/ (+ /ru/agents/) and as raw Markdown /agents.md.
// Structure only. Prose is Markdown in the site dictionary under `agentsPage`; files and commands are in
// ./agents-example.mjs; what the commands printed is in ../data/agents-run.json (written by scripts/agents-run.mjs);
// the standard-pipe table is generated from the manifests in STD_DIR.
//
// agentsDoc(locale) returns the sections as Markdown. The page renders each section body with renderMarkdown();
// /agents.md is agentsMarkdown(agentsDoc('en')). There is no second copy of anything, so the two cannot drift.
import record from '../data/agents-run.json' with { type: 'json' };
import { createT } from '@openflange/ui/lib/i18n.mjs';
import { UI } from '@openflange/ui/lib/ui-i18n.mjs';
import { siteFor } from '../lib/i18n.mjs';
import { loadStd } from '../lib/std.mjs';
import { stdVersion } from '../lib/std-dir.mjs';
import { INSTALL, PROJECT, FILES, FILE_ORDER, CUSTOM, CASES, editDiff } from './agents-example.mjs';

export const SITE = 'https://openflange.dev';
export const ORG = 'https://openflange.org';
export const AGENTS_PATH = '/agents/';
export const AGENTS_MD = '/agents.md';
export const RECORD = record;
export const GO_REPO = record.runner.repository;

/** A fenced block that survives any content: the fence is longer than the longest run of backticks inside. */
export function fence(lang, code) {
  const longest = Math.max(2, ...[...String(code).matchAll(/`+/g)].map((m) => m[0].length));
  const ticks = '`'.repeat(longest + 1);
  return `${ticks}${lang}\n${String(code).replace(/\n+$/, '')}\n${ticks}`;
}
const step = (id) => { const s = record.steps[id]; if (!s) throw new Error(`agents: step ${id} is not recorded in src/data/agents-run.json — run scripts/agents-run.mjs`); return s; };
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

/* ------------------------------------------------------------------ the standard-pipe cheat-sheet */
const portList = (ports) => ports.map((p) => `\`${p.name}\`${p.kind !== 'records' ? ` (${p.kind})` : ''}${p.variadic ? ' (variadic)' : ''}${p.required ? '' : '?'}`).join(', ');
const paramList = (params, none) => params.length ? params.map((p) => {
  const bits = [p.type || 'any'];
  if (p.required) bits.push('required');
  if (p.hasDefault) bits.push(`default ${JSON.stringify(p.default)}`);
  if (p.enum) bits.push(p.enum.map((v) => JSON.stringify(v)).join(' \\| '));
  return `\`${p.name}\` (${bits.join(', ')})`;
}).join(', ') : none;
/** Markdown table of every standard pipe, or null when the manifests are not there at build time. */
export function stdTable(m, std = loadStd()) {
  if (!std.pipes.length) return null;
  const head = `| ${m('std.cols.pipe')} | ${m('std.cols.what')} | ${m('std.cols.ports')} | ${m('std.cols.params')} |\n|---|---|---|---|`;
  const rows = std.pipes.map((p) => `| [\`${p.ref}\`](${SITE}${p.path}) | ${cell(p.description)} | ${portList(p.inputs) || '—'} → ${portList(p.outputs) || '—'} | ${paramList(p.parameters, '—')} |`);
  return { count: std.pipes.length, table: [head, ...rows].join('\n') };
}

/* ------------------------------------------------------------------ errors: which recorded case illustrates which code */
export const ERROR_GROUPS = [
  { id: 'e-ref', code: 'E_REF', cases: ['ref-port', 'ref-pipe'] },
  { id: 'e-unconnected', code: 'E_UNCONNECTED', cases: ['unconnected'] },
  { id: 'e-param', code: 'E_PARAM', cases: ['param-name', 'param-expr'] },
  { id: 'e-schema', code: 'E_SCHEMA', cases: ['schema-kind'] },
  { id: 'e-manifest', code: 'E_MANIFEST', cases: ['manifest-key'] },
  { id: 'e-attribution', code: 'E_ATTRIBUTION', cases: ['attribution'] },
  { id: 'e-permission', code: 'E_PERMISSION', cases: ['permission'] },
  { id: 'e-lock', code: 'E_LOCK', cases: ['lock-missing', 'lock-drift'] },
  { id: 'e-runtime', code: 'E_RUNTIME', cases: ['runtime-rejected', 'runtime-key'] },
  { id: 'e-format', code: 'E_FORMAT', cases: ['format-csv', 'format-ndjson'] },
  { id: 'e-usage', code: null, cases: ['usage-ports'] },
];

/* ------------------------------------------------------------------ tables whose code cells are the same in every language */
// Implementation types for a pipe of your own. `impl: null` = the cell has words and comes from the dictionary.
export const KINDS = [
  { id: 'expression', impl: '`{type: expression, language: starlark, expression: "..."}`', perm: null },
  { id: 'script', impl: '`{type: script, language: starlark, path: x.star}`', perm: null },
  { id: 'window', impl: null, perm: null },
  { id: 'python', impl: null, perm: '`subprocess`' },
  { id: 'executable', impl: '`{type: executable, command: [prog, arg, ...]}`', perm: '`subprocess`' },
];
// The codes of the registry that have no worked example above (pipeline specification, section 11.2).
export const OTHER_CODES = [['E_DUPLICATE'], ['E_RESERVED'], ['E_DIRECTION'], ['E_CYCLE'], ['E_MEDIA'], ['E_PATH'], ['E_UNSUPPORTED'], ['E_RESOURCE'], ['E_TIMEOUT', 'E_CANCELLED'], ['E_PROTOCOL'], ['W_SCHEMA']];
// "The user asks X -> use Y": the prose is decide.table.rows.<id>; the links are std pipes, sections of this page, or pages.
const sec = (id, label) => ({ label, href: `${AGENTS_PATH}#${id}` });
const page = (path, label) => ({ label, href: path });
export const DECIDE = [
  { id: 'csv-read', links: [sec('files', 'files'), 'csv-decode'] },
  { id: 'csv-write', links: ['csv-encode'] },
  { id: 'ndjson', links: [sec('loop-run', 'run')] },
  { id: 'filter', links: ['filter'] },
  { id: 'keep-dropped', links: ['filter', 'split'] },
  { id: 'validate', links: ['validate-schema'] },
  { id: 'count', links: [sec('loop-run', 'run')] },
  { id: 'cast', links: ['cast'] },
  { id: 'map', links: ['map', sec('custom-starlark', 'starlark')] },
  { id: 'columns', links: ['select', 'rename'] },
  { id: 'dedupe', links: ['distinct'] },
  { id: 'limit', links: ['limit', 'skip'] },
  { id: 'route', links: ['partition', 'split'] },
  { id: 'merge', links: ['merge'] },
  { id: 'moving', links: ['window', sec('custom-window', 'moving')] },
  { id: 'group', links: [sec('custom-window', 'windows'), sec('custom-python', 'python')] },
  { id: 'sort-join', links: [sec('custom-python', 'python')] },
  { id: 'api', links: [sec('batch', 'batch'), page('/examples/', 'examples')] },
  { id: 'http', links: ['http-source'] },
  { id: 'formats', links: [sec('custom', 'custom')] },
  { id: 'schedule', links: [page('/etl/', 'etl')] },
  { id: 'lock', links: [sec('loop-lock', 'lock')] },
  { id: 'serve', links: [page('/cli/', 'cli')] },
  { id: 'one-off', links: [sec('fit', 'fit')] },
];

/**
 * The whole document for one language.
 * Returns { title, description, lead, about, sections: [{ id, depth, title, md }], std: {count} | null }.
 */
export function agentsDoc(locale) {
  const { t } = siteFor(locale);
  const ui = createT(UI, locale);
  const m = (key, vars) => t(`agentsPage.${key}`, vars);
  const list = (key) => t.get(`agentsPage.${key}`).map((x) => `- ${x}`).join('\n');
  const numbered = (key) => t.get(`agentsPage.${key}`).map((x, i) => `${i + 1}. ${x}`).join('\n');
  const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
  const file = (path, lang, text) => `${m('fileLabel', { path })}\n\n${fence(lang, text)}`;
  const files = (order, map) => order.map(([p, lang]) => file(p, lang, map[p])).join('\n\n');
  // A command and what it printed. `exit` is always stated: 0 completed, 1 a run or test failed, 2 nothing was executed.
  const run = (id) => { const s = step(id); return `${fence('bash', s.command)}\n\n${m('printed', { exit: s.exit })}\n\n${fence('text', s.output)}`; };
  const written = (id, name, lang = 'json') => `${m('fileWritten', { path: name })}\n\n${fence(lang, step(id).files[name])}`;
  const S = [];
  const add = (id, depth, md) => S.push({ id, depth, title: m(`h.${id}`), md: md.filter(Boolean).join('\n\n') });
  const std = stdTable(m);
  const stdNames = new Set(loadStd().pipes.map((p) => p.name));
  const kinds = table(
    [m('custom.kinds.cols.need'), '`implementation`', m('custom.kinds.cols.perm'), m('custom.kinds.cols.notes')],
    KINDS.map((k) => [m(`custom.kinds.${k.id}.need`), k.impl ?? m(`custom.kinds.${k.id}.impl`), k.perm ?? m('custom.kinds.none'), m(`custom.kinds.${k.id}.notes`)]),
  );
  const otherCodes = table(
    [m('errors.other.cols.code'), m('errors.other.cols.meaning'), m('errors.other.cols.fix')],
    OTHER_CODES.map((codes) => [codes.map((c) => `\`${c}\``).join(', '), m(`errors.other.${codes[0]}.meaning`), m(`errors.other.${codes[0]}.fix`)]),
  );
  // A standard pipe links to its catalogue page when the catalogue was built; otherwise it is named without a link.
  const link = (x) => typeof x === 'string'
    ? (stdNames.has(x) ? `[\`std:${x}\`](${SITE}/std/${x}/)` : `\`std:${x}\``)
    : `[${m(`decide.table.links.${x.label}`)}](${SITE}${x.href})`;
  const decide = table(
    [m('decide.table.cols.ask'), m('decide.table.cols.use'), m('decide.table.cols.details')],
    DECIDE.map((r) => [m(`decide.table.rows.${r.id}.ask`), m(`decide.table.rows.${r.id}.use`), r.links.map(link).join(', ')]),
  );
  const vars = { install: INSTALL, project: PROJECT, commit: record.runner.commit?.slice(0, 12) ?? '', date: record.recorded, version: record.runner.version, repo: GO_REPO, stdCount: std?.count ?? 28, stdVersion: stdVersion() };

  add('definition', 2, [`> ${ui('brand.definition')}`, m('definition.status', vars), m('definition.vocabularyIntro'), list('definition.vocabulary')]);

  add('fit', 2, [m('fit.useIntro'), list('fit.use'), m('fit.avoidIntro'), list('fit.avoid'), m('fit.honest')]);

  add('install', 2, [m('install.prereq'), fence('bash', INSTALL), m('install.path'), run('version'), m('install.capabilities'), list('install.notes')]);

  add('files', 2, [m('files.intro', vars), fence('text', `${PROJECT}/\n├── openflange.yaml\n├── OPENFLANGE.md\n├── pipeline.yaml\n├── signups.csv\n└── tests/\n    └── signups-etl.test.yaml`), m('files.shape')]);
  add('file-package', 3, [file('openflange.yaml', 'yaml', FILES['openflange.yaml']), m('files.package')]);
  add('file-manifest', 3, [file('OPENFLANGE.md', 'markdown', FILES['OPENFLANGE.md']), list('files.manifest')]);
  add('file-pipeline', 3, [file('pipeline.yaml', 'yaml', FILES['pipeline.yaml']), list('files.pipeline')]);
  add('file-test', 3, [file('tests/signups-etl.test.yaml', 'yaml', FILES['tests/signups-etl.test.yaml']), list('files.test')]);
  add('file-data', 3, [file('signups.csv', 'text', FILES['signups.csv']), m('files.data')]);

  add('loop', 2, [m('loop.intro'), numbered('loop.order'), m('loop.noLock')]);
  add('loop-validate', 3, [m('loop.validate'), run('validate'), m('loop.plan'), run('plan')]);
  add('loop-test', 3, [m('loop.test'), run('test')]);
  add('loop-run', 3, [m('loop.run'), run('run'), written('run', 'clean.ndjson'), written('run', 'rejected.ndjson'), list('loop.runRules')]);
  add('loop-lock', 3, [m('loop.lock'), run('resolve'), m('loop.locked'), run('locked'), m('loop.lockNotes')]);
  add('loop-inspect', 3, [m('loop.inspect'), run('inspect')]);
  add('loop-init', 3, [m('loop.init'), run('init'), written('init', 'pipes/shout/OPENFLANGE.md', 'markdown'), written('init', 'pipes/shout/tests/shout.test.yaml', 'yaml'), run('init-run'), m('loop.initAfter')]);
  add('loop-output', 3, [list('loop.output')]);

  add('custom', 2, [m('custom.intro'), kinds]);
  add('custom-starlark', 3, [m('custom.starlark'), list('custom.starlarkRules')]);
  add('custom-window', 3, [m('custom.window'), run('window-frames'), files(CUSTOM.window.order, CUSTOM.window.files), run('window-test'), run('window-run'), m('custom.windowParam'), run('window-param'), list('custom.windowNotes')]);
  add('custom-python', 3, [m('custom.python'), files(CUSTOM.python.order, CUSTOM.python.files), m('custom.pythonDenied'), run('python-denied'), m('custom.pythonGranted'), run('python-granted'), run('python-node'), run('python-test'), list('custom.pythonNotes')]);

  add('errors', 2, [m('errors.intro'), list('errors.reading')]);
  for (const g of ERROR_GROUPS) {
    const parts = [m(`errors.groups.${g.id}`)];
    for (const id of g.cases) {
      const c = CASES.find((x) => x.id === id);
      parts.push(m(`errors.cases.${id}.cause`));
      if (c.edit) parts.push(`${m('errors.change', { file: c.edit.file })}\n\n${fence('diff', editDiff(c.edit))}`);
      parts.push(run(id));
      parts.push(m(`errors.cases.${id}.fix`));
      if (c.fixed) parts.push(run(c.fixed.id));
    }
    S.push({ id: g.id, depth: 3, title: g.code ?? m('h.e-usage'), md: parts.join('\n\n') });
  }
  add('errors-other', 3, [otherCodes]);

  add('std', 2, std ? [m('std.intro', vars), std.table, m('std.legend'), list('std.notes')] : [m('std.missing', vars), list('std.notes')]);

  add('batch', 2, [m('batch.rule'), list('batch.use'), m('batch.avoidIntro'), list('batch.avoid'), m('batch.example'), files(CUSTOM.batch.order, CUSTOM.batch.files), run('batch-run'), list('batch.notes'), m('batch.numbers')]);

  add('decide', 2, [m('decide.intro'), decide]);

  add('more', 2, [list('more.links'), m('more.verified', vars)]);

  return { title: m('title'), description: m('description'), lead: m('lead'), about: m('about', vars), sections: S, std: std ? { count: std.count } : null, vars };
}

/** The document as one Markdown file (what /agents.md serves). */
export function agentsMarkdown(doc) {
  const L = [`# ${doc.title}`, '', doc.lead, '', doc.about, ''];
  for (const s of doc.sections) L.push(`${'#'.repeat(s.depth)} ${s.title}`, '', s.md, '');
  return L.join('\n');
}
