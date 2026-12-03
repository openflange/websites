// The example behind /agents/ and /agents.md: files, commands and deliberate mistakes. Data only, no prose and no imports,
// so that the page, scripts/agents-run.mjs and test/agents.test.mjs all read the same thing.
//
// Nothing here is shown with invented output: scripts/agents-run.mjs writes these files into a fresh directory, runs every
// command with a real `openflange` binary and records what it printed in src/data/agents-run.json. The page prints the
// record; test/agents.test.mjs compares page, Markdown and record byte for byte and re-runs everything when
// OPENFLANGE_BIN is set.

export const INSTALL = 'go install github.com/openflange/openflange-go/cmd/openflange@v0.0.1';
export const PROJECT = 'signups-etl';
/** The working directory is printed under this name wherever the CLI prints an absolute path. */
export const WORKDIR = `/work/${PROJECT}`;

/* ------------------------------------------------------------------ the minimal ETL: five files */
export const FILES = {
  'openflange.yaml': `spec: openflange.org/package/v0.1
default: .
pipes:
  - .
`,
  'OPENFLANGE.md': `---
spec: openflange.org/pipe/v0.1
id: signups-etl
version: 0.1.0
title: Signups ETL
description: Reads a signups CSV, normalises the e-mail address, validates every row and writes the valid rows as NDJSON; invalid rows go to \`rejected\`.
license: Apache-2.0
maturity: experimental
inputs:
  csv:
    kind: text
    mediaTypes: [text/csv]
    description: 'CSV with a header row: email,country,age.'
outputs:
  clean:
    kind: records
    description: 'Valid rows: {"email", "country", "age"} with a lower-case e-mail address and an integer age.'
  rejected:
    kind: records
    required: false
    description: 'Invalid rows as {"item", "errors"}. If not connected, the first invalid row fails the run.'
implementation:
  type: pipeline
  path: pipeline.yaml
---
# Signups ETL

Implements the [OpenFlange](https://openflange.org/) specification.

CSV in, NDJSON out: decode, clean, validate, cast.
`,
  'pipeline.yaml': `spec: openflange.org/pipeline/v0.1
nodes:
  decode:
    pipe: std:csv-decode
    inputs:
      in: {from: inputs.csv}
  clean:
    pipe: std:map
    inputs:
      in: {from: decode.outputs.out}
    parameters:
      expr: 'dict(item, email=item["email"].strip().lower())'
  check:
    pipe: std:validate-schema
    inputs:
      in: {from: clean.outputs.out}
    parameters:
      schema:
        type: object
        required: [email, country, age]
        properties:
          email: {type: string, pattern: "^[^@ ]+@[^@ ]+$"}
          country: {type: string, minLength: 2, maxLength: 2}
          age: {type: string, pattern: "^[0-9]+$"}
  typed:
    pipe: std:cast
    inputs:
      in: {from: check.outputs.valid}
    parameters:
      fields: {age: integer}
outputs:
  clean: {from: typed.outputs.out}
  rejected: {from: check.outputs.rejected}
`,
  'tests/signups-etl.test.yaml': `spec: openflange.org/test/v0.1
tests:
  - name: cleans, validates and casts
    inputs:
      csv:
        text: |
          email,country,age
          Ada@Example.com,GB,36
          not-an-email,FR,41
    expect:
      outputs:
        clean:
          values:
            - {email: ada@example.com, country: GB, age: 36}
        rejected: {count: 1}
  - name: without a rejected consumer an invalid row fails the run
    inputs:
      csv: {text: "email,country,age\\nnot-an-email,FR,41\\n"}
    expect:
      status: failed
      error: {code: E_RUNTIME}
      outputs:
        rejected: {disabled: true}
`,
  'signups.csv': `email,country,age
Ada@Example.com,GB,36
bob@example.org,US,abc
 carol@example.net ,DE,29
not-an-email,FR,41
`,
};
/** Reading order on the page, with the highlighter language of each file. */
export const FILE_ORDER = [
  ['openflange.yaml', 'yaml'], ['OPENFLANGE.md', 'markdown'], ['pipeline.yaml', 'yaml'], ['tests/signups-etl.test.yaml', 'yaml'], ['signups.csv', 'text'],
];

/* ------------------------------------------------------------------ custom steps: files added to the same project */
export const CUSTOM = {
  // A Starlark script pipe that consumes window frames: the moving average.
  window: {
    files: {
      'pipes/window-mean/OPENFLANGE.md': `---
spec: openflange.org/pipe/v0.1
id: window-mean
version: 0.1.0
title: Window mean
description: Emits the mean of \`value\` over the items of each window frame.
license: Apache-2.0
maturity: experimental
scope: window
requires: [windows]
inputs:
  windows:
    kind: windows
outputs:
  means:
    kind: records
implementation:
  type: script
  language: starlark
  path: mean.star
---
# Window mean

Implements the [OpenFlange](https://openflange.org/) specification.
`,
      'pipes/window-mean/mean.star': `def process(frame, params):
    total = 0
    for item in frame["items"]:
        total += item["value"]
    return {"end": frame["window"]["end"], "mean": total / len(frame["items"])}
`,
      'pipes/window-mean/tests/window-mean.test.yaml': `spec: openflange.org/test/v0.1
tests:
  - name: mean of one frame
    inputs:
      windows:
        values:
          - {window: {index: 0, partition: null, start: 0, end: 1, final: false, partial: false}, items: [{value: 10}, {value: 20}]}
    expect:
      outputs:
        means: {values: [{end: 1, mean: 15}]}
`,
      'moving-average.yaml': `spec: openflange.org/pipeline/v0.1
parameters:
  size: {type: integer, default: 3, minimum: 1}
nodes:
  window:
    pipe: std:window
    inputs:
      in: {from: inputs.records}
    parameters:
      size: {$param: size}
      step: 1
      emitPartial: false
  mean:
    pipe: ./pipes/window-mean
    inputs:
      windows: {from: window.outputs.out}
outputs:
  means: {from: mean.outputs.means}
`,
    },
    order: [['pipes/window-mean/OPENFLANGE.md', 'markdown'], ['pipes/window-mean/mean.star', 'python'], ['pipes/window-mean/tests/window-mean.test.yaml', 'yaml'], ['moving-average.yaml', 'yaml']],
    steps: [
      { id: 'window-frames', command: `printf '{"value":%s}\\n' 10 20 30 | openflange run std:window --param size=2`, exit: 0 },
      { id: 'window-test', command: 'openflange test . ./pipes/window-mean', exit: 0 },
      { id: 'window-run', command: `printf '{"value":%s}\\n' 10 20 30 40 55 | openflange run ./moving-average.yaml`, exit: 0 },
      { id: 'window-param', command: `printf '{"value":%s}\\n' 10 20 30 40 55 | openflange run ./moving-average.yaml --param size=2`, exit: 0 },
    ],
  },
  // A Python script pipe over the whole input (dataset scope): group and count. Needs python3 and the subprocess grant.
  python: {
    needs: 'python3',
    files: {
      'pipes/count-by-country/OPENFLANGE.md': `---
spec: openflange.org/pipe/v0.1
id: count-by-country
version: 0.1.0
title: Count by country
description: Counts the records per \`country\` and emits one record per country, sorted by country.
license: Apache-2.0
maturity: experimental
scope: dataset
inputs:
  records:
    kind: records
outputs:
  counts:
    kind: records
implementation:
  type: script
  language: python
  path: count_by_country.py
permissions:
  subprocess: true
---
# Count by country

Implements the [OpenFlange](https://openflange.org/) specification.
`,
      'pipes/count-by-country/count_by_country.py': `import json
import sys
from collections import Counter

counts = Counter(json.loads(line)["country"] for line in sys.stdin)
for country in sorted(counts):
    print(json.dumps({"country": country, "count": counts[country]}))
`,
      'pipes/count-by-country/tests/count-by-country.test.yaml': `spec: openflange.org/test/v0.1
tests:
  - name: counts and sorts
    grants: {subprocess: true}
    inputs:
      records: {values: [{country: GB}, {country: DE}, {country: GB}]}
    expect:
      outputs:
        counts: {values: [{country: DE, count: 1}, {country: GB, count: 2}]}
`,
      'count.yaml': `spec: openflange.org/pipeline/v0.1
nodes:
  count:
    pipe: ./pipes/count-by-country
    inputs:
      records: {from: inputs.records}
    grants:
      subprocess: true
outputs:
  counts: {from: count.outputs.counts}
`,
    },
    order: [['pipes/count-by-country/OPENFLANGE.md', 'markdown'], ['pipes/count-by-country/count_by_country.py', 'python'], ['pipes/count-by-country/tests/count-by-country.test.yaml', 'yaml'], ['count.yaml', 'yaml']],
    steps: [
      { id: 'python-denied', command: `printf '{"country":"%s"}\\n' GB DE GB | openflange run ./pipes/count-by-country`, exit: 2 },
      { id: 'python-granted', command: `printf '{"country":"%s"}\\n' GB DE GB | openflange run ./pipes/count-by-country --grant subprocess`, exit: 0 },
      { id: 'python-node', command: `printf '{"country":"%s"}\\n' GB DE GB | openflange run ./count.yaml`, exit: 0 },
      { id: 'python-test', command: 'openflange test ./pipes/count-by-country', exit: 0 },
    ],
  },
  // The same language in batch mode: one JSON array per line in, one JSON array per line out.
  batch: {
    needs: 'python3',
    files: {
      'pipes/email-domain/OPENFLANGE.md': `---
spec: openflange.org/pipe/v0.1
id: email-domain
version: 0.1.0
title: E-mail domain
description: Adds the domain of \`email\` to every record.
license: Apache-2.0
maturity: experimental
scope: record
cardinality: one-to-one
batch:
  maxItems: 500
  maxWaitMs: 100
inputs:
  records:
    kind: records
outputs:
  records:
    kind: records
implementation:
  type: script
  language: python
  path: domain.py
permissions:
  subprocess: true
---
# E-mail domain

Implements the [OpenFlange](https://openflange.org/) specification.
`,
      'pipes/email-domain/domain.py': `import json
import sys

for line in sys.stdin:                      # one line = one batch = a JSON array of records
    batch = json.loads(line)
    out = [{**r, "domain": r["email"].rsplit("@", 1)[-1]} for r in batch]
    sys.stdout.write(json.dumps(out) + "\\n")  # exactly one answer line per input line
    sys.stdout.flush()                      # the runner waits for it
`,
    },
    order: [['pipes/email-domain/OPENFLANGE.md', 'markdown'], ['pipes/email-domain/domain.py', 'python']],
    steps: [
      { id: 'batch-run', command: `printf '{"email":"%s"}\\n' ada@example.com carol@example.net | openflange run ./pipes/email-domain --grant subprocess`, exit: 0 },
    ],
  },
};

/* ------------------------------------------------------------------ the command loop, run in this order in one directory */
export const STEPS = [
  { id: 'version', command: 'openflange version', exit: 0 },
  { id: 'init', command: 'openflange init ./pipes/shout', exit: 0, files: ['pipes/shout/OPENFLANGE.md', 'pipes/shout/tests/shout.test.yaml'] },
  { id: 'init-run', command: `printf '"hello"\\n' | openflange run ./pipes/shout`, exit: 0 },
  { id: 'inspect', command: 'openflange inspect std:validate-schema', exit: 0 },
  { id: 'validate', command: 'openflange validate .', exit: 0 },
  { id: 'plan', command: 'openflange validate . --plan', exit: 0 },
  { id: 'test', command: 'openflange test .', exit: 0 },
  { id: 'run', command: 'openflange run . --input csv=signups.csv --output clean=clean.ndjson --output rejected=rejected.ndjson', exit: 0, files: ['clean.ndjson', 'rejected.ndjson'] },
  { id: 'resolve', command: 'openflange resolve', exit: 0, files: ['openflange.lock.yaml'] },
  { id: 'locked', command: 'openflange run . --locked --input csv=signups.csv --output clean=- --output rejected=rejected.ndjson', exit: 0 },
];

/* ------------------------------------------------------------------ deliberate mistakes
   Each case runs in a fresh copy of FILES: `before` commands (not shown), then `edit` (one exact replacement in one file,
   shown as a diff), then `command`. `codes` are the error codes the output must start lines with. */
export const CASES = [
  { id: 'ref-port', codes: ['E_REF', 'E_UNCONNECTED'], exit: 2, command: 'openflange validate .',
    edit: { file: 'pipeline.yaml', from: '      in: {from: decode.outputs.out}', to: '      in: {from: decode.outputs.records}' } },
  { id: 'ref-pipe', codes: ['E_REF'], exit: 2, command: 'openflange validate .',
    edit: { file: 'pipeline.yaml', from: '    pipe: std:cast', to: '    pipe: std:sort' } },
  { id: 'unconnected', codes: ['E_UNCONNECTED'], exit: 2, command: 'openflange validate .',
    edit: { file: 'pipeline.yaml', from: '    pipe: std:cast\n    inputs:\n      in: {from: check.outputs.valid}\n', to: '    pipe: std:cast\n' } },
  { id: 'param-name', codes: ['E_PARAM'], exit: 2, command: 'openflange validate .',
    edit: { file: 'pipeline.yaml', from: '      fields: {age: integer}', to: '      field: {age: integer}' } },
  { id: 'param-expr', codes: ['E_PARAM'], exit: 2, command: 'openflange validate .',
    edit: { file: 'pipeline.yaml', from: `      expr: 'dict(item, email=item["email"].strip().lower())'`, to: `      expr: 'dict(item, total=sum([1, 2]))'` } },
  { id: 'schema-kind', codes: ['E_SCHEMA'], exit: 2, command: 'openflange run ./pipeline.yaml --input csv=signups.csv --output clean=- --output rejected=rejected.ndjson' },
  { id: 'manifest-key', codes: ['E_MANIFEST'], exit: 2, command: 'openflange validate .',
    edit: { file: 'pipeline.yaml', from: 'nodes:\n', to: 'steps:\n' } },
  { id: 'attribution', codes: ['E_ATTRIBUTION'], exit: 2, command: 'openflange validate .',
    edit: { file: 'OPENFLANGE.md', from: 'Implements the [OpenFlange](https://openflange.org/) specification.\n\n', to: '' } },
  { id: 'permission', codes: ['E_PERMISSION'], exit: 2, command: `printf '{"a":1}\\n' | openflange run std:file-sink --param path=out.ndjson`,
    fixed: { id: 'permission-fixed', command: `printf '{"a":1}\\n' | openflange run std:file-sink --param path=out.ndjson --grant filesystem.write=out.ndjson`, exit: 0, files: ['out.ndjson'] } },
  { id: 'lock-missing', codes: ['E_LOCK'], exit: 2, command: 'openflange run . --locked --input csv=signups.csv --output clean=- --output rejected=rejected.ndjson' },
  { id: 'lock-drift', codes: ['E_LOCK'], exit: 2, before: ['openflange resolve'], command: 'openflange run . --locked --input csv=signups.csv --output clean=- --output rejected=rejected.ndjson',
    edit: { file: 'pipeline.yaml', from: '      fields: {age: integer}', to: '      fields: {age: number}' },
    fixed: { id: 'lock-drift-fixed', command: 'openflange update ./', exit: 0 } },
  { id: 'runtime-rejected', codes: ['E_RUNTIME'], exit: 1, command: 'openflange run . --input csv=signups.csv' },
  { id: 'runtime-key', codes: ['E_RUNTIME'], exit: 1, command: 'openflange run . --input csv=signups.csv --output clean=- --output rejected=rejected.ndjson',
    edit: { file: 'pipeline.yaml', from: `      expr: 'dict(item, email=item["email"].strip().lower())'`, to: `      expr: 'dict(item, email=item["e-mail"].strip().lower())'` } },
  { id: 'format-csv', codes: ['E_FORMAT'], exit: 1, command: `printf 'email,country,age\\nada@example.com,GB\\n' | openflange run . --output clean=- --output rejected=rejected.ndjson` },
  { id: 'format-ndjson', codes: ['E_FORMAT'], exit: 1, command: `printf '{"a":1}\\n\\n{"a":2}\\n' | openflange run std:filter --param expr='item["a"] > 1'` },
  { id: 'usage-ports', codes: [], exit: 2, command: `printf '{"a":1}\\n' | openflange run std:split --param expr='item["a"] > 1'` },
];

/** Durations differ between runs ("completed in 93ms", "(8ms)"); everything else is compared exactly. */
export const stable = (s) => String(s).replace(/\b\d+(?:\.\d+)?(?:ns|µs|ms|s)\b/g, '<t>');
/** The edit of a case as a diff body (no header): what was changed to provoke the error. Unchanged lines are context. */
export function editDiff(e) {
  const a = e.from.replace(/\n$/, '').split('\n');
  const b = e.to ? e.to.replace(/\n$/, '').split('\n') : [];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return [
    ...a.slice(0, head).map((l) => `  ${l}`),
    ...a.slice(head, a.length - tail).map((l) => `- ${l}`),
    ...b.slice(head, b.length - tail).map((l) => `+ ${l}`),
    ...a.slice(a.length - tail).map((l) => `  ${l}`),
  ].join('\n');
}
