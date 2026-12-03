// Concepts explained by what they fix: plain language first, the precise term second, the spec link third.
// Structure and code only. All prose is in the site dictionary under concepts.<slug>:
//   term, tagline, fixes, problem, fix (Markdown before the code), after (Markdown after it, may be empty), terms[] (Markdown list items).
// Optional: `more` = further code blocks after `after`, each introduced by concepts.<slug>.more.<key> and optionally followed by
// concepts.<slug>.more.<key>After; `core: false` keeps a concept off the home page ("six ideas"); `bench: true` appends
// concepts.<slug>.bench to the terms when benchmark results are published.
// `spec` is the identifier path on openflange.org and the key of its label (conceptsPage.specs.<key>).
import * as ex from '@openflange/ui/lib/examples.mjs';
import { renderMarkdown } from '@openflange/ui/lib/markdown.mjs';
import { localizeHtml } from '@openflange/ui/lib/i18n.mjs';
import { benchPublished } from '../lib/bench.mjs';
const ORG = 'https://openflange.org';

export const BATCH = {
  // Excerpts of real files in openflange-go. A line starting with "# …" marks lines left out; every other run of lines is
  // contiguous in the file named by `from` (the test compares them byte for byte).
  manifest: { from: 'examples/batch-r/lines/OPENFLANGE.md', lang: 'yaml', code: "cardinality: one-to-one\ndeterministic: true\nbatch:\n  maxItems: 1000\n  maxWaitMs: 200\n# … inputs and outputs: one port each …\nimplementation:\n  type: script\n  language: r\n  path: tidy.R\npermissions:\n  subprocess: true" },
  script: { from: 'examples/batch-r/lines/tidy.R', lang: 'r', code: "con <- file(\"stdin\", open = \"r\")\nwhile (length(line <- readLines(con, n = 1, warn = FALSE)) > 0) {\n  df <- fromJSON(line)                       # a batch: array of records -> data frame\n  cat(toJSON(tidy(df), digits = NA), \"\\n\", sep = \"\")   # one answer line per batch\n  flush(stdout())\n}" },
  file: { from: 'examples/batch-file-duckdb/OPENFLANGE.md', lang: 'yaml', code: "batch:\n  maxItems: 50000\n  maxWaitMs: 1000\n  delivery: file\n# … inputs and outputs …\nimplementation:\n  type: executable\n  command:\n    - duckdb\n    - -no-init\n    - -bail\n    - -c\n    - >-\n      copy (\n        select id, qty, unitCents, taxRate,\n               qty * unitCents as netCents,\n               cast(round(qty * unitCents * taxRate) as bigint) as taxCents,\n               qty * unitCents + cast(round(qty * unitCents * taxRate) as bigint) as grossCents\n        from read_json('{batch.input}', format = 'newline_delimited',\n                       columns = {{id: 'BIGINT', qty: 'BIGINT', unitCents: 'BIGINT', taxRate: 'DOUBLE'})\n      ) to '{batch.output}' (format json)" },
};

export const CONCEPTS = [
  { slug: 'manifest', icon: 'file', spec: { href: `${ORG}/pipe/v0.1/`, key: 'pipe' }, lang: 'markdown', code: ex.LOWERCASE_MANIFEST },
  {
    slug: 'ports', icon: 'plug', spec: { href: `${ORG}/pipe/v0.1/`, key: 'pipe' }, lang: 'yaml',
    code: `inputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
outputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
  rejected: {required: false}`,
  },
  { slug: 'streams', icon: 'layers', spec: { href: `${ORG}/pipeline/v0.1/`, key: 'pipeline' }, lang: 'json', code: ex.R_INPUT },
  { slug: 'pipelines', icon: 'split', spec: { href: `${ORG}/pipeline/v0.1/`, key: 'pipeline' }, lang: 'yaml', code: ex.PIPELINE_YAML },
  {
    slug: 'permissions', icon: 'shield', spec: { href: `${ORG}/pipe/v0.1/`, key: 'pipe' }, lang: 'yaml',
    code: `nodes:
  enrich:
    pipe: ./pipes/enrich
    inputs:
      records: {from: inputs.records}
    grants:
      network: ["api.example.com:443"]
      remoteData: ["api.example.com"]`,
  },
  { slug: 'lockfiles', icon: 'lock', spec: { href: `${ORG}/lock/v0.1/`, key: 'lock' }, lang: 'yaml', code: ex.LOCKFILE },
  {
    slug: 'batch', icon: 'package', core: false, bench: true, spec: { href: `${ORG}/pipe/v0.1/#57-batch-mode`, key: 'pipeBatch' },
    lang: BATCH.manifest.lang, code: BATCH.manifest.code,
    more: [{ key: 'script', ...BATCH.script }, { key: 'file', ...BATCH.file }],
  },
];
export const conceptBySlug = (slug) => CONCEPTS.find((c) => c.slug === slug);

/** A concept with its short strings resolved for one language (`t` is the site translator). */
export function localizeConcept(c, t) {
  const k = `concepts.${c.slug}`;
  const term = t(`${k}.term`);
  const tagline = t(`${k}.tagline`);
  return { ...c, term, tagline, title: `${term} — ${tagline}`, fixes: t(`${k}.fixes`), specLabel: t(`conceptsPage.specs.${c.spec.key}`) };
}

/** The three sections of a concept page as HTML. Section ids are the same in every language. */
export async function renderConcept(c, t, labels) {
  const k = `concepts.${c.slug}`;
  const md = async (src) => localizeHtml((await renderMarkdown(src, { keywords: false, labels })).html, t.locale);
  const after = t(`${k}.after`);
  const fence = (lang, code) => `\`\`\`${lang}\n${code}\n\`\`\``;
  const more = (c.more ?? []).map((m) => `\n${t(`${k}.more.${m.key}`)}\n\n${fence(m.lang, m.code)}\n${t.has(`${k}.more.${m.key}After`) ? `\n${t(`${k}.more.${m.key}After`)}\n` : ''}`).join('');
  const terms = [...t.get(`${k}.terms`), ...(c.bench && benchPublished() ? [t(`${k}.bench`)] : [])];
  return [
    { id: 'problem', title: t('conceptsPage.headings.problem'), html: await md(t(`${k}.problem`)) },
    { id: 'fix', title: t('conceptsPage.headings.fix'), html: await md(`${t(`${k}.fix`)}\n\n${fence(c.lang, c.code)}\n${after ? `\n${after}\n` : ''}${more}`) },
    { id: 'terms', title: t('conceptsPage.headings.terms'), html: await md(terms.map((x) => `- ${x}`).join('\n')) },
  ];
}
