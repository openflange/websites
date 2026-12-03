// The examples gallery. `slug` is also the key in data/availability.json — status is never written here.
// Every example shows literal input -> file or command -> output, and stays under ~15 lines per snippet.
import * as ex from '@openflange/ui/lib/examples.mjs';

export const EXAMPLES = [
  {
    slug: 'email-masking',
    question: 'How do I connect two steps?',
    title: 'Mask an email',
    summary: 'Two small pipes — lowercase, then mask — joined by a 14-line pipeline file.',
    tags: ['starlark'],
    diagram: 'linear',
    cells: [
      { label: 'Input (stdin)', code: ex.EMAIL_INPUT, lang: 'json' },
      { label: 'Command', code: ex.RUN_COMMAND, lang: 'bash' },
      { label: 'Output (stdout)', code: ex.EMAIL_OUTPUT, lang: 'json', out: true },
    ],
    files: [
      { label: 'pipeline.yaml', code: ex.PIPELINE_YAML, lang: 'yaml' },
      { label: 'pipes/lowercase/OPENFLANGE.md', code: ex.LOWERCASE_MANIFEST, lang: 'markdown' },
      { label: 'pipes/mask-email/OPENFLANGE.md', code: ex.MASK_MANIFEST, lang: 'markdown' },
    ],
    notes: `
- Each line on a stream is one JSON value, so a string is written with its quotes: \`"Alice@Example.COM"\`.
- \`mask-email\` keeps the first and last character of the part before the \`@\` and never touches the domain. If that part is too short to hide anything (\`ab@x.io\`), every character of it is replaced: \`**@x.io\`.
- An address without exactly one \`@\` is not masked. It goes to the optional \`rejected\` output; if nothing reads \`rejected\`, the run fails rather than dropping the record.
- Masking is not anonymisation: the domain and the edge characters can still identify a person.`,
  },
  {
    slug: 'email-branching',
    question: 'Can two things read the same output?',
    title: 'Branch without running twice',
    summary: 'One lowercase step feeds two consumers. It runs once; both get every record.',
    tags: ['starlark'],
    diagram: 'branching',
    cells: [
      { label: 'Input (stdin)', code: ex.EMAIL_INPUT, lang: 'json' },
      { label: 'Command', code: `openflange run ./pipeline.yaml \\\n  --output masked=masked.ndjson \\\n  --output normalized=-`, lang: 'bash' },
      { label: 'Outputs', code: `# masked.ndjson\n"a***e@example.com"\n# normalized (stdout)\n"alice@example.com"`, lang: 'bash', out: true },
    ],
    files: [{ label: 'pipeline.yaml', code: ex.PIPELINE_BRANCHING_YAML, lang: 'yaml' }],
    notes: `
- There is no \`connections\` section and nothing to configure on the producer. A consumer names the output it reads; a second consumer naming the same output makes it a broadcast.
- The slowest consumer sets the pace. Buffers are bounded, so a slow branch slows the producer instead of filling memory.
- The opposite case — two producers into one input — is never implicit. Add an explicit \`std:merge\` node.`,
  },
  {
    slug: 'r-summary',
    question: 'Do I have to rewrite my script?',
    title: 'Use the tool you already have',
    summary: 'An R script that reads stdin and writes stdout is already a valid pipe. Values 10, 20, 30 in; count, mean, median and sd out.',
    tags: ['r'],
    cells: [
      { label: 'Input (stdin)', code: ex.R_INPUT, lang: 'json' },
      { label: 'Command — an ordinary Unix pipe', code: ex.R_COMMAND, lang: 'bash' },
      { label: 'Output (stdout)', code: ex.R_OUTPUT, lang: 'json', out: true },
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
    notes: `
- The command above needs only R with the \`jsonlite\` package. No OpenFlange tool is involved: one input on stdin, one output on stdout, diagnostics on stderr, exit code 0 for success. That is the whole CLI protocol for a simple pipe.
- Adding the manifest is what lets a pipeline reference the script, check its ports and ask for the \`subprocess\` permission before starting it.
- This script reads the whole input before answering (\`scope: dataset\`). That is declared, not hidden.`,
  },
  {
    slug: 'multi-output',
    question: 'What about the records that fail?',
    title: 'More than one output',
    summary: 'Good records go to one stream, rejected records to another. Errors are data you route, not log lines you grep.',
    tags: ['starlark'],
    cells: [
      { label: 'Input — emails.ndjson', code: ex.REJECT_INPUT, lang: 'json' },
      { label: 'Command', code: ex.REJECT_COMMAND, lang: 'bash' },
      { label: 'Outputs', code: ex.REJECT_OUTPUT, lang: 'bash', out: true },
    ],
    notes: `
- \`rejected\` is an optional output. Connect it and bad records arrive there as \`{"value": …, "reason": …}\`. Leave it unconnected and the first bad record fails the run. Nothing is silently dropped either way.
- Unix pipes stop at one stdin and one stdout. Named ports are what make a second output possible without a framework.
- The exact \`reason\` text is defined by the pipe and is not shown here.`,
  },
  {
    slug: 'http-session',
    question: 'Can a step run somewhere else?',
    title: 'Call a remote step',
    summary: 'A remote pipe is four HTTP requests: open a session, POST the input, GET the output, read the status.',
    tags: ['http'],
    diagram: 'http',
    cells: [
      { label: 'The four requests', code: ex.HTTP_SESSION, lang: 'http' },
      { label: 'Use it from a pipeline', code: `nodes:\n  mask:\n    pipe: https://pipes.example.com/pipes/mask-email\n    inputs:\n      email: {from: inputs.email}\n    grants:\n      network: ["pipes.example.com:443"]\n      remoteData: ["pipes.example.com"]\noutputs:\n  email: {from: mask.outputs.email}`, lang: 'yaml', out: true },
    ],
    notes: `
- Input and output are separate requests that run at the same time, so output starts arriving before the input ends.
- The response status is sent before the stream finishes, so it cannot tell you how the run ended. \`GET /sessions/{id}\` is the authoritative outcome.
- Sending records to another machine is a permission (\`remoteData\`) the caller must grant. \`pipes.example.com\` is a placeholder host.`,
  },
  {
    slug: 'tugql-query',
    question: 'Does my query language need a function for this?',
    title: 'Call a pipe from a query',
    summary: 'A query language shouldn’t grow a function for everything. Pipe the result through a step instead: the same lowercase and mask pipes, applied to rows from a TugQL query.',
    tags: ['sql'],
    cells: [
      { label: 'Input rows — Customers', code: ex.TUGQL_INPUT, lang: 'text' },
      { label: 'Query (TugQL — proposed syntax)', code: ex.TUGQL_QUERY, lang: 'text' },
      { label: 'Output rows', code: ex.TUGQL_OUTPUT, lang: 'text', out: true },
    ],
    notes: `
- Everything inside the parentheses runs in the database. The bar (\`|\`) hands the resulting rows to the pipe.
- The \`pipes (…)\` block gives each pipe a short alias and a version range, which a lockfile then pins — the same references a pipeline uses.
- [TugQL](https://tugql.org/) is a portable query language. Using OpenFlange pipes as its extension mechanism is **proposed** in [RFC 0002](https://openflange.org/rfcs/); the query syntax shown is illustrative and may change, including how a row’s columns map to a pipe’s port.
- The rows are illustrative.`,
  },
  {
    slug: 'llm-routing',
    question: 'Can I trust a model inside a pipeline?',
    title: 'Let an LLM decide, keep it honest',
    summary: 'Feedback is routed to positive, negative or uncertain. “Uncertain” is an output, not a failure — and a rules-based pipe with the same ports can replace the model.',
    tags: ['llm', 'starlark'],
    cells: [
      { label: 'Input — feedback', code: ex.ROUTING_INPUT, lang: 'json' },
      { label: 'pipeline.yaml', code: ex.ROUTING_YAML, lang: 'yaml' },
      { label: 'Outputs', code: ex.ROUTING_OUTPUT, lang: 'bash', out: true },
    ],
    notes: `
- The model and the deterministic rules implement the same contract: one input, three outputs. Swapping one for the other is a one-line change, which is how you test the rest of the pipeline without paying for model calls.
- The example ships with a mock provider so it runs offline and gives the same answer every time. A real provider is opt-in: you supply the secret and grant the network destination and \`remoteData\`.
- Tests for a model assert on structure (each record lands on exactly one output and matches a schema), not on exact text.
- The record contents shown are illustrative.`,
  },
  {
    slug: 'lockfile',
    question: 'Will it do the same thing tomorrow?',
    title: 'Lock what you ran',
    summary: 'A lockfile pins every reference to an exact version and an integrity hash. A locked run refuses anything that changed.',
    tags: ['cli'],
    cells: [
      { label: 'Commands', code: `openflange resolve              # writes openflange.lock.yaml\nopenflange run ./pipeline.yaml --locked`, lang: 'bash' },
      { label: 'openflange.lock.yaml', code: ex.LOCKFILE, lang: 'yaml', out: true },
    ],
    notes: `
- Commit \`openflange.lock.yaml\`. \`openflange update\` is the only command that moves a pinned version.
- If a referenced pipe changes on disk or upstream, \`run --locked\` stops with \`E_LOCK\` before anything runs.
- A remote HTTP pipe can change behind a stable version number. The lockfile records the revision the server reports, when it reports one.`,
  },
  {
    slug: 'starlark',
    question: 'Do I need a new file for a one-liner?',
    title: 'Transform records with Starlark',
    summary: 'A one-line expression in the pipeline, using the standard library’s map pipe. No subprocess, no permissions.',
    tags: ['starlark'],
    cells: [
      { label: 'Input', code: `{"name":" Ada ","age":36}\n{"name":"Tim","age":9}`, lang: 'json' },
      { label: 'pipeline.yaml', code: `spec: openflange.org/pipeline/v0.1\nnodes:\n  tidy:\n    pipe: std:map\n    inputs:\n      in: {from: inputs.people}\n    parameters:\n      expr: '{"name": item["name"].strip(), "adult": item["age"] >= 18}'\noutputs:\n  people: {from: tidy.outputs.out}`, lang: 'yaml' },
      { label: 'Output', code: `{"name":"Ada","adult":true}\n{"name":"Tim","adult":false}`, lang: 'json', out: true },
    ],
    notes: `
- Starlark is a small, deterministic Python dialect that runs inside the runner. It cannot open files or sockets, so it needs no grants.
- \`std:map\` is part of the portable standard library; \`item\` is the current record.`,
  },
  {
    slug: 'npm-wrapper',
    question: 'Can I reuse a package that knows nothing about OpenFlange?',
    title: 'Wrap an npm package',
    summary: 'Eight lines of Node turn an existing npm package into a pipe. The package itself is not modified.',
    tags: ['javascript'],
    cells: [
      { label: 'Input', code: `"Hello, World!"`, lang: 'json' },
      { label: 'slug.mjs', code: `import { createInterface } from 'node:readline';\nimport slugify from 'slugify';\n\nfor await (const line of createInterface({ input: process.stdin })) {\n  const text = JSON.parse(line);\n  const slug = slugify(text, { lower: true, strict: true });\n  process.stdout.write(JSON.stringify(slug) + '\\n');\n}`, lang: 'javascript' },
      { label: 'Output', code: `"hello-world"`, lang: 'json', out: true },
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
    notes: `
- A package can also ship its own manifest and be referenced directly as \`npm:<package>\`. A wrapper is for packages you do not control.
- npm packages are installed with lifecycle scripts disabled.
- \`slugify\` is used as a familiar example of a third-party package; it is not affiliated with OpenFlange.`,
  },
  {
    slug: 'duckdb-sql',
    question: 'Can a SQL query be a step?',
    title: 'Aggregate with DuckDB SQL',
    summary: 'A SQL aggregation as a pipe: order records in, one total per country out.',
    tags: ['sql', 'duckdb'],
    cells: [
      { label: 'Input — orders', code: `{"country":"NL","amount":10}\n{"country":"NL","amount":5}\n{"country":"SE","amount":7}`, lang: 'json' },
      { label: 'totals.sql', code: `COPY (\n  SELECT country,\n         count(*)    AS orders,\n         sum(amount) AS total\n  FROM read_json_auto('/dev/stdin')\n  GROUP BY country\n  ORDER BY country\n) TO '/dev/stdout' (FORMAT json);`, lang: 'sql' },
      { label: 'Output — totals', code: `{"country":"NL","orders":2,"total":15}\n{"country":"SE","orders":1,"total":7}`, lang: 'json', out: true },
    ],
    notes: `
- An aggregation has to see every record before it can answer, so this pipe declares \`scope: dataset\`. Materialising data is always explicit.
- SQL window functions (\`OVER (…)\`) work the same way. They are unrelated to stream windows, which are a separate, explicit pipe (\`std:window\`).
- The way this example invokes DuckDB is illustrative until the example is published.`,
  },
  {
    slug: 'go-multiport',
    question: 'How does a program get a second input or output?',
    title: 'Go multi-port validation',
    summary: 'A compiled program with one extra input and two extra outputs. stdin and stdout carry the main streams; the rest are local HTTP endpoints the runner provides.',
    tags: ['go'],
    cells: [
      { label: 'Input — records (stdin)', code: `"alice@example.com"\n"not-an-email"`, lang: 'json' },
      { label: 'What the program is told ($OPENFLANGE_CONFIG, abridged)', code: `{"spec": "openflange.org/cli/v0.1",\n "inputs": {\n   "records": {"enabled": true, "transport": "stdin"}},\n "outputs": {\n   "valid":    {"enabled": true, "transport": "stdout"},\n   "rejected": {"enabled": true, "transport": "http",\n     "url": "http://127.0.0.1:41873/outputs/rejected"},\n   "stats":    {"enabled": false}},\n "token": "<opaque>"}`, lang: 'json' },
      { label: 'Outputs', code: `# valid (stdout)\n"alice@example.com"\n# rejected (POSTed by the program)\n{"value":"not-an-email","reason":"…"}`, lang: 'bash', out: true },
    ],
    notes: `
- The program **GETs** extra inputs and **POSTs** extra outputs, with \`Authorization: Bearer <token>\`. The runner owns the endpoints: it binds them on \`127.0.0.1\` before the program starts and closes them when it exits.
- The program is told which ports are enabled before it starts. \`stats\` is disabled here, so it need not be produced.
- The token is scoped to this one execution and never appears in arguments or logs.`,
  },
  {
    slug: 'python-http',
    question: 'Can my existing web service be a step?',
    title: 'Python HTTP enrichment',
    summary: 'A Python service adds a field to each record. The pipeline references it by URL and must grant the network destination.',
    tags: ['python', 'http'],
    cells: [
      { label: 'Input', code: `{"country":"NL"}`, lang: 'json' },
      { label: 'OPENFLANGE.md (frontmatter)', code: `spec: openflange.org/pipe/v0.1\nid: country-name\nversion: 0.1.0\ninputs:\n  records: {}\noutputs:\n  records: {}\nimplementation:\n  type: http\n  url: https://enrich.example.com\npermissions:\n  network: ["enrich.example.com:443"]\n  remoteData: ["enrich.example.com"]`, lang: 'yaml' },
      { label: 'Output', code: `{"country":"NL","countryName":"Netherlands"}`, lang: 'json', out: true },
    ],
    notes: `
- The service implements the HTTP Pipe Protocol; the language it is written in is invisible to the caller.
- TLS is required when credentials are sent to a non-loopback host, and credentials travel only in the \`Authorization\` header.
- \`enrich.example.com\` is a placeholder host.`,
  },
];

export const LADDER = ['r-summary', 'multi-output', 'http-session', 'tugql-query', 'llm-routing', 'lockfile'];
export const bySlug = (slug) => EXAMPLES.find((e) => e.slug === slug);
