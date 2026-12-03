// Concepts explained by what they fix: plain language first, the precise term second, the spec link third.
import * as ex from '@openflange/ui/lib/examples.mjs';
const ORG = 'https://openflange.org';

export const CONCEPTS = [
  {
    slug: 'manifest', icon: 'file', term: 'Manifest',
    title: 'Manifest — one Markdown file that is both the docs and the contract',
    fixes: 'Nobody can tell what a step expects or produces until it breaks.',
    spec: { href: `${ORG}/pipe/v0.1/`, label: 'Pipe specification' },
    body: `
## The problem

A script's real interface lives in its author's head: which file it reads, which columns it needs, which flags matter. Documentation drifts away from the code because nothing checks it.

## The fix

Put one file named \`OPENFLANGE.md\` next to the code. The YAML header at the top is the contract a runner reads. Everything below it is ordinary Markdown for people. They cannot drift far apart, because they are the same file.

\`\`\`markdown
${ex.LOWERCASE_MANIFEST}
\`\`\`

## The precise terms

- The header is the **frontmatter**; it is the authoritative, machine-readable **pipe contract**.
- \`spec\`, \`id\`, \`version\` and \`implementation\` are required. \`inputs\`, \`outputs\`, \`parameters\` and \`permissions\` describe the rest.
- The body must contain a visible link to \`https://openflange.org/\`. A validator checks this, so anyone who finds the file can find the standard.
- A directory with an \`OPENFLANGE.md\` at its root is a **package**.
`,
  },
  {
    slug: 'ports', icon: 'plug', term: 'Ports',
    title: 'Ports — so a step says what it takes and gives',
    fixes: 'Wiring two outputs and a reject stream needs a framework. Unix pipes stop at one stdin and one stdout.',
    spec: { href: `${ORG}/pipe/v0.1/`, label: 'Pipe specification' },
    body: `
## The problem

A Unix pipe has exactly one way in and one way out. The moment a step needs a second input (a lookup table) or a second output (the records it rejected), you are writing temporary files and conventions.

## The fix

A step names each way in and each way out. Those names are its **ports**.

\`\`\`yaml
inputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
outputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
  rejected: {required: false}
\`\`\`

Now “the rejected output of the mask step” is something a pipeline can point at: \`mask.outputs.rejected\`.

## The precise terms

- A port has a **kind**: \`records\` (the default), \`values\`, \`batches\`, \`windows\`, \`text\` or \`binary\`.
- A port may have a **schema** (JSON Schema by default, Arrow for typed batches) describing one item. A port without a schema is untyped.
- Ports are **required** by default. An optional output that nothing reads is simply switched off, and the step is told so before it starts.
- A step with no inputs is a **source**; with no outputs, a **sink**; otherwise a **pipe**.
`,
  },
  {
    slug: 'streams', icon: 'layers', term: 'Streams',
    title: 'Streams — records flow through; nothing piles up',
    fixes: 'A fast step floods a slow one, memory grows, and somewhere records quietly go missing.',
    spec: { href: `${ORG}/pipeline/v0.1/`, label: 'Pipeline specification' },
    body: `
## The problem

Hand-wired steps either load everything into memory or pass data through unbounded queues. Both work on the sample file and fall over on the real one.

## The fix

What travels between two ports is a **stream**: an ordered sequence of items. By default it is one JSON value per line.

\`\`\`json
{"value":10}
{"value":20}
{"value":30}
\`\`\`

The buffer between two steps is bounded. When it is full the producer waits. Nothing is dropped, and memory stays flat however large the input is.

## The precise terms

- The default encoding is **NDJSON** (\`application/x-ndjson\`): UTF-8, one JSON value per line, a final newline, no blank lines. A string value is a JSON string line: \`"a@b.c"\`.
- Numbers pass through unchanged, digit for digit, so large integers and decimals survive.
- A waiting producer is **backpressure**. With two consumers of one output (a **broadcast**), the slowest sets the pace.
- Order is preserved per stream. Only conversions that lose nothing are inserted automatically, and they are listed in the execution plan.
- When a step fails, the run fails fast and says so. Output already written is not rolled back; the final status reports \`partialOutput: true\`.
- A **window** is a meaningful group of records with a boundary. A **batch** is only a transport unit. They are never confused.
`,
  },
  {
    slug: 'pipelines', icon: 'split', term: 'Pipelines',
    title: 'Pipelines — say what feeds what, and nothing else',
    fixes: 'Your R script, SQL query and Python service cannot be plugged together without glue code.',
    spec: { href: `${ORG}/pipeline/v0.1/`, label: 'Pipeline specification' },
    body: `
## The problem

Connecting steps by hand means a shell script full of temporary files, format conversions and assumptions. It is checked by running it.

## The fix

A **pipeline** is a short YAML file. Each step lists its inputs, and each input names the output it reads from.

\`\`\`yaml
${ex.PIPELINE_YAML}
\`\`\`

That is the whole format. There is no separate list of connections to keep in sync.

## The precise terms

- Each entry under \`nodes\` is a **node**: one use of a pipe, with its own id.
- A source is written \`inputs.<name>\` (a pipeline input) or \`<node>.outputs.<port>\` (another node's output). Mappings are always written on the **consumer** side.
- Two consumers of one output is a **broadcast**: the producer runs once. Two producers into one input needs an explicit \`std:merge\` node.
- The graph must have no cycles. A pipeline can itself be the implementation of a pipe, so pipelines nest (a **composite**).
- Before running, the file is compiled into an **execution plan**. Unknown ports, cycles, unconnected required ports and incompatible schemas are reported with a code and a location: \`openflange validate ./pipeline.yaml --plan\`.
- Canvas coordinates live in a separate \`pipeline.layout.yaml\` that runners ignore.
`,
  },
  {
    slug: 'permissions', icon: 'shield', term: 'Permissions',
    title: 'Permissions — a step gets only what you grant',
    fixes: 'You cannot safely run someone else’s step: it just gets your credentials.',
    spec: { href: `${ORG}/pipe/v0.1/`, label: 'Pipe specification' },
    body: `
## The problem

A downloaded script starts with your whole environment: every token, your network, your home directory. You learn what it used afterwards, if at all.

## The fix

A step **declares** what it needs. You **grant** it, per step, in the pipeline. A runner that cannot enforce a grant refuses to run the step.

\`\`\`yaml
nodes:
  enrich:
    pipe: ./pipes/enrich
    inputs:
      records: {from: inputs.records}
    grants:
      network: ["api.example.com:443"]
      remoteData: ["api.example.com"]
\`\`\`

## The precise terms

- Permission kinds: \`network\`, \`filesystem\`, \`subprocess\`, \`environment\`, \`secrets\` and \`remoteData\` (record data leaves the machine).
- Steps that run inside the runner (built-ins, Starlark) need no grants. An \`executable\` needs \`subprocess\`; an \`http\` pipe needs \`network\` and \`remoteData\` for its host.
- A subprocess gets a minimal environment plus what was granted, never your ambient secrets. Secrets are references delivered out of band, never parameters.
- A nested pipeline cannot give its children more than it was given.
- \`--trusted\` grants everything a pipe declares, and says plainly that this is **not** a sandbox. A subprocess alone does not isolate untrusted code.
`,
  },
  {
    slug: 'lockfiles', icon: 'lock', term: 'Lockfile',
    title: 'Lockfile — the same run tomorrow',
    fixes: 'Reusing a colleague’s step means copy-pasting code and hoping.',
    spec: { href: `${ORG}/lock/v0.1/`, label: 'Lockfile specification' },
    body: `
## The problem

“Use the masking step from the other repo” becomes a copied folder that silently diverges, or a reference to a branch that changes under you.

## The fix

Reference the step where it lives. Then lock it: one command records exactly what each reference resolved to.

\`\`\`yaml
${ex.LOCKFILE}
\`\`\`

A locked run compares before it starts, and refuses if anything is different.

## The precise terms

- References can be a path, \`std:<name>\`, \`npm:<package>\`, \`git:<url>\`, an \`https://\` URL of a remote pipe, or \`<publisher>/<name>\` resolved through a registry index.
- \`openflange resolve\` writes \`openflange.lock.yaml\`. Each entry records the resolved location, the contract **version**, a **revision** (commit, package checksum, or what a server reports) and an **integrity** hash.
- \`openflange run --locked\` fails with \`E_LOCK\` when a reference is missing from the lockfile or its integrity differs. \`openflange update\` re-resolves deliberately.
- Commit the lockfile. Installing \`pypi:\`, \`cran:\` and \`oci:\` references is recognised but not supported by v0.1 runners.
`,
  },
];
export const conceptBySlug = (slug) => CONCEPTS.find((c) => c.slug === slug);
