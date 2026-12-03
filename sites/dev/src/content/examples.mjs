// The examples gallery: structure, code and literal data only. `slug` is the key in data/availability.json (status is never
// written here) and in the site dictionary: examples.<slug>.{question,title,summary,cells.<name>,notes[]} hold all prose.
// A cell label is `label` (a literal file name), `labelKey` (a shared dictionary key) or `cell` (examples.<slug>.cells.<cell>).
// Every example shows literal input -> file or command -> output, and stays under ~15 lines per snippet.
import * as ex from '@openflange/ui/lib/examples.mjs';

export const EXAMPLES = [
  {
    slug: 'email-masking',
    tags: ['starlark'],
    diagram: 'linear',
    cells: [
      { labelKey: 'io.inputStdin', code: ex.EMAIL_INPUT, lang: 'json' },
      { labelKey: 'io.command', code: ex.RUN_COMMAND, lang: 'bash' },
      { labelKey: 'io.outputStdout', code: ex.EMAIL_OUTPUT, lang: 'json', out: true },
    ],
    files: [
      { label: 'pipeline.yaml', code: ex.PIPELINE_YAML, lang: 'yaml' },
      { label: 'pipes/lowercase/OPENFLANGE.md', code: ex.LOWERCASE_MANIFEST, lang: 'markdown' },
      { label: 'pipes/mask-email/OPENFLANGE.md', code: ex.MASK_MANIFEST, lang: 'markdown' },
    ],
  },
  {
    slug: 'email-branching',
    tags: ['starlark'],
    diagram: 'branching',
    cells: [
      { labelKey: 'io.inputStdin', code: ex.EMAIL_INPUT, lang: 'json' },
      { labelKey: 'io.command', code: `openflange run ./pipeline.yaml \\\n  --output masked=masked.ndjson \\\n  --output normalized=-`, lang: 'bash' },
      { labelKey: 'io.outputs', code: `# masked.ndjson\n"a***e@example.com"\n# normalized (stdout)\n"alice@example.com"`, lang: 'bash', out: true },
    ],
    files: [{ label: 'pipeline.yaml', code: ex.PIPELINE_BRANCHING_YAML, lang: 'yaml' }],
  },
  {
    slug: 'r-summary',
    tags: ['r'],
    cells: [
      { labelKey: 'io.inputStdin', code: ex.R_INPUT, lang: 'json' },
      { cell: 'command', code: ex.R_COMMAND, lang: 'bash' },
      { labelKey: 'io.outputStdout', code: ex.R_OUTPUT, lang: 'json', out: true },
    ],
    files: [
      { label: 'summary.R', code: ex.R_SCRIPT, lang: 'r' },
      { label: 'OPENFLANGE.md', lang: 'markdown', code: `---
spec: openflange.org/pipe/v0.1
id: r-summary
version: 0.1.0
scope: dataset
inputs:
  records: {}
outputs:
  summary: {}
implementation:
  type: executable
  command: [Rscript, --vanilla, summary.R]
  stdin: records
  stdout: summary
permissions:
  subprocess: true
---
# R summary
Implements the [OpenFlange](https://openflange.org/) specification.` },
    ],
  },
  {
    slug: 'multi-output',
    tags: ['starlark'],
    cells: [
      { cell: 'input', code: ex.REJECT_INPUT, lang: 'json' },
      { labelKey: 'io.command', code: ex.REJECT_COMMAND, lang: 'bash' },
      { labelKey: 'io.outputs', code: ex.REJECT_OUTPUT, lang: 'bash', out: true },
    ],
  },
  {
    slug: 'http-session',
    tags: ['http'],
    diagram: 'http',
    cells: [
      { cell: 'requests', code: ex.HTTP_SESSION, lang: 'http' },
      { cell: 'use', code: `nodes:\n  mask:\n    pipe: https://pipes.example.com/pipes/mask-email\n    inputs:\n      email: {from: inputs.email}\n    grants:\n      network: ["pipes.example.com:443"]\n      remoteData: ["pipes.example.com"]\noutputs:\n  email: {from: mask.outputs.email}`, lang: 'yaml', out: true },
    ],
  },
  {
    slug: 'tugql-query',
    tags: ['sql'],
    cells: [
      { cell: 'input', code: ex.TUGQL_INPUT, lang: 'text' },
      { cell: 'query', code: ex.TUGQL_QUERY, lang: 'text' },
      { cell: 'output', code: ex.TUGQL_OUTPUT, lang: 'text', out: true },
    ],
  },
  {
    slug: 'llm-routing',
    tags: ['llm', 'starlark'],
    cells: [
      { cell: 'input', code: ex.ROUTING_INPUT, lang: 'json' },
      { label: 'pipeline.yaml', code: ex.ROUTING_YAML, lang: 'yaml' },
      { labelKey: 'io.outputs', code: ex.ROUTING_OUTPUT, lang: 'bash', out: true },
    ],
  },
  {
    slug: 'lockfile',
    tags: ['cli'],
    cells: [
      { cell: 'commands', code: `openflange resolve              # writes openflange.lock.yaml\nopenflange run ./pipeline.yaml --locked`, lang: 'bash' },
      { label: 'openflange.lock.yaml', code: ex.LOCKFILE, lang: 'yaml', out: true },
    ],
  },
  {
    slug: 'starlark',
    tags: ['starlark'],
    cells: [
      { labelKey: 'io.input', code: `{"name":" Ada ","age":36}\n{"name":"Tim","age":9}`, lang: 'json' },
      { label: 'pipeline.yaml', code: `spec: openflange.org/pipeline/v0.1\nnodes:\n  tidy:\n    pipe: std:map\n    inputs:\n      in: {from: inputs.people}\n    parameters:\n      expr: '{"name": item["name"].strip(), "adult": item["age"] >= 18}'\noutputs:\n  people: {from: tidy.outputs.out}`, lang: 'yaml' },
      { labelKey: 'io.output', code: `{"name":"Ada","adult":true}\n{"name":"Tim","adult":false}`, lang: 'json', out: true },
    ],
  },
  {
    slug: 'npm-wrapper',
    tags: ['javascript'],
    cells: [
      { labelKey: 'io.input', code: `"Hello, World!"`, lang: 'json' },
      { label: 'slug.mjs', code: `import { createInterface } from 'node:readline';\nimport slugify from 'slugify';\n\nfor await (const line of createInterface({ input: process.stdin })) {\n  const text = JSON.parse(line);\n  const slug = slugify(text, { lower: true, strict: true });\n  process.stdout.write(JSON.stringify(slug) + '\\n');\n}`, lang: 'javascript' },
      { labelKey: 'io.output', code: `"hello-world"`, lang: 'json', out: true },
    ],
    files: [{ label: 'OPENFLANGE.md', lang: 'markdown', code: `---
spec: openflange.org/pipe/v0.1
id: slugify
version: 0.1.0
inputs:
  text: {schema: {format: json-schema, definition: {type: string}}}
outputs:
  slug: {schema: {format: json-schema, definition: {type: string}}}
implementation:
  type: script
  language: node
  path: slug.mjs
permissions:
  subprocess: true
---
# Slugify
Implements the [OpenFlange](https://openflange.org/) specification.` }],
  },
  {
    slug: 'duckdb-sql',
    tags: ['sql', 'duckdb'],
    cells: [
      { cell: 'input', code: `{"country":"NL","amount":10}\n{"country":"NL","amount":5}\n{"country":"SE","amount":7}`, lang: 'json' },
      { label: 'totals.sql', code: `COPY (\n  SELECT country,\n         count(*)    AS orders,\n         sum(amount) AS total\n  FROM read_json_auto('/dev/stdin')\n  GROUP BY country\n  ORDER BY country\n) TO '/dev/stdout' (FORMAT json);`, lang: 'sql' },
      { cell: 'output', code: `{"country":"NL","orders":2,"total":15}\n{"country":"SE","orders":1,"total":7}`, lang: 'json', out: true },
    ],
  },
  {
    slug: 'go-multiport',
    tags: ['go'],
    cells: [
      { cell: 'input', code: `"alice@example.com"\n"not-an-email"`, lang: 'json' },
      { cell: 'config', code: `{"spec": "openflange.org/cli/v0.1",\n "inputs": {\n   "records": {"enabled": true, "transport": "stdin"}},\n "outputs": {\n   "valid":    {"enabled": true, "transport": "stdout"},\n   "rejected": {"enabled": true, "transport": "http",\n     "url": "http://127.0.0.1:41873/outputs/rejected"},\n   "stats":    {"enabled": false}},\n "token": "<opaque>"}`, lang: 'json' },
      { labelKey: 'io.outputs', code: `# valid (stdout)\n"alice@example.com"\n# rejected (POSTed by the program)\n{"value":"not-an-email","reason":"…"}`, lang: 'bash', out: true },
    ],
  },
  {
    slug: 'python-http',
    tags: ['python', 'http'],
    cells: [
      { labelKey: 'io.input', code: `{"country":"NL"}`, lang: 'json' },
      { cell: 'manifest', code: `spec: openflange.org/pipe/v0.1\nid: country-name\nversion: 0.1.0\ninputs:\n  records: {}\noutputs:\n  records: {}\nimplementation:\n  type: http\n  url: https://enrich.example.com\npermissions:\n  network: ["enrich.example.com:443"]\n  remoteData: ["enrich.example.com"]`, lang: 'yaml' },
      { labelKey: 'io.output', code: `{"country":"NL","countryName":"Netherlands"}`, lang: 'json', out: true },
    ],
  },
];

export const LADDER = ['r-summary', 'multi-output', 'http-session', 'tugql-query', 'llm-routing', 'lockfile'];
export const bySlug = (slug) => EXAMPLES.find((e) => e.slug === slug);

/** An example with its prose resolved for one language. `t` is the site translator; `notes` is a Markdown list. */
export function localizeExample(e, t) {
  const k = `examples.${e.slug}`;
  return {
    ...e,
    question: t(`${k}.question`),
    title: t(`${k}.title`),
    summary: t(`${k}.summary`),
    cells: e.cells.map((c) => ({ ...c, label: c.label ?? t(c.labelKey ?? `${k}.cells.${c.cell}`) })),
    notes: t.get(`${k}.notes`).map((n) => `- ${n}`).join('\n'),
  };
}
