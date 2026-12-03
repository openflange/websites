// The examples gallery: structure, code and literal data only. `slug` is the key in data/availability.json (status is never
// written here) and in the site dictionary: examples.<slug>.{question,title,summary,needs,cells.<name>,notes[]} hold all prose.
// A cell or file label is `label` (a literal file name), `labelKey` (a shared dictionary key) or `cell` (examples.<slug>.cells.<cell>).
//
// SOURCE OF TRUTH: every command, file and output below is copied verbatim from the openflange-go repository
// (https://github.com/openflange/openflange-go, examples/**/README.md and the example files themselves). `repo` is the directory
// the page links to. Do not edit a snippet here without changing it there first; commands run from the repository root.
// Two pages have no README of their own in the repository (email-branching, lockfile): their commands come from
// `openflange help run` / `openflange help resolve` and their output from a run of the source build against examples/email.
// tugql-query is a proposal (RFC 0002): its query is illustrative and nothing there is runnable.
import * as ex from '@openflange/ui/lib/examples.mjs';

export const REPO = 'https://github.com/openflange/openflange-go';
export const INSTALL = 'go install github.com/openflange/openflange-go/cmd/openflange@main';
export const CLONE = 'git clone https://github.com/openflange/openflange-go\ncd openflange-go';

export const EXAMPLES = [
  {
    slug: 'email-masking', repo: 'examples/email', tags: ['starlark'], diagram: 'linear',
    cells: [
      { labelKey: 'io.inputStdin', code: ex.EMAIL_INPUT, lang: 'json' },
      { labelKey: 'io.command', code: "printf '\"Alice@Example.COM\"\\n' | openflange run ./examples/email/normalize-and-mask-email", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: ex.EMAIL_OUTPUT, lang: 'json', out: true },
    ],
    files: [
      { label: 'examples/email/normalize-and-mask-email/pipeline.yaml', code: "# Implementation graph of normalize-and-mask-email (referenced by OPENFLANGE.md).\nspec: openflange.org/pipeline/v0.1\nnodes:\n  lowercase:\n    pipe: ../pipes/lowercase\n    inputs:\n      text:\n        from: inputs.email\n  mask:\n    pipe: ../pipes/mask-email\n    inputs:\n      email:\n        from: lowercase.outputs.text\n    parameters:\n      character: {$param: character}\n      preserveFirst: {$param: preserveFirst}\n      preserveLast: {$param: preserveLast}\noutputs:\n  email:\n    from: mask.outputs.email", lang: 'yaml' },
      { cell: 'plan', code: 'openflange validate ./examples/email/normalize-and-mask-email --plan\nopenflange inspect ./examples/email/pipes/mask-email\nopenflange test ./examples/email', lang: 'bash' },
    ],
  },
  {
    slug: 'email-branching', repo: 'examples/email/normalize-and-mask-email-branching', tags: ['starlark'], diagram: 'branching',
    cells: [
      { labelKey: 'io.inputStdin', code: ex.EMAIL_INPUT, lang: 'json' },
      { labelKey: 'io.command', code: "printf '\"Alice@Example.COM\"\\n' | openflange run ./examples/email/normalize-and-mask-email-branching --output masked=masked.ndjson --output normalized=-", lang: 'bash' },
      { labelKey: 'io.outputs', code: "# normalized (stdout)\n\"alice@example.com\"\n# masked.ndjson\n\"a***e@example.com\"", lang: 'bash', out: true },
    ],
    files: [{ label: 'examples/email/normalize-and-mask-email-branching/pipeline.yaml', code: "# Branching variant: lowercase.outputs.text has two consumers (broadcast).\nspec: openflange.org/pipeline/v0.1\nnodes:\n  lowercase:\n    pipe: ../pipes/lowercase\n    inputs:\n      text: {from: inputs.email}\n  mask:\n    pipe: ../pipes/mask-email\n    inputs:\n      email: {from: lowercase.outputs.text}\noutputs:\n  masked: {from: mask.outputs.email}\n  normalized: {from: lowercase.outputs.text}\n  rejected: {from: mask.outputs.rejected}", lang: 'yaml' }],
  },
  {
    slug: 'r-summary', repo: 'examples/r-summary', tags: ['r'],
    cells: [
      { labelKey: 'io.inputStdin', code: ex.R_INPUT, lang: 'json' },
      { cell: 'command', code: "printf '%s\\n' '{\"value\":10}' '{\"value\":20}' '{\"value\":30}' | Rscript --vanilla examples/r-summary/summary.R", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: "{\"count\":3,\"mean\":20,\"median\":20,\"sd\":10}", lang: 'json', out: true },
    ],
    files: [
      { cell: 'runner', code: "printf '%s\\n' '{\"value\":10}' '{\"value\":20}' '{\"value\":30}' | openflange run ./examples/r-summary --grant subprocess", lang: 'bash' },
      { cell: 'skip', code: "printf '%s\\n' '{\"value\":10}' '{\"value\":\"n/a\"}' '{\"value\":30}' | openflange run ./examples/r-summary --grant subprocess --param onInvalid=skip\n# {\"count\":2,\"mean\":20,\"median\":20,\"sd\":14.142135623731,\"skipped\":1}", lang: 'bash' },
    ],
  },
  {
    slug: 'r-moving-window', repo: 'examples/r-moving-window', tags: ['r'],
    cells: [
      { labelKey: 'io.inputStdin', code: "{\"value\":10}\n{\"value\":20}\n{\"value\":30}\n{\"value\":40}\n{\"value\":50}", lang: 'json' },
      { labelKey: 'io.command', code: "printf '%s\\n' '{\"value\":10}' '{\"value\":20}' '{\"value\":30}' '{\"value\":40}' '{\"value\":50}' | openflange run ./examples/r-moving-window --grant subprocess", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: "{\"index\":0,\"start\":0,\"end\":2,\"count\":3,\"mean\":20}\n{\"index\":1,\"start\":1,\"end\":3,\"count\":3,\"mean\":30}\n{\"index\":2,\"start\":2,\"end\":4,\"count\":3,\"mean\":40}", lang: 'json', out: true },
    ],
    files: [
      { label: 'examples/r-moving-window/pipeline.yaml', code: "# records ─▶ std:window (sliding) ─▶ window-mean (R, one frame at a time) ─▶ means\nspec: openflange.org/pipeline/v0.1\nnodes:\n  window:\n    pipe: std:window\n    inputs:\n      in: {from: inputs.records}\n    parameters:\n      size: {$param: size}\n      step: {$param: step}\n      emitPartial: false        # only full windows: a true moving average\n  mean:\n    pipe: ./window-mean\n    inputs:\n      windows: {from: window.outputs.out}\n    grants:\n      subprocess: true\noutputs:\n  means: {from: mean.outputs.means}", lang: 'yaml' },
      { cell: 'frames', code: "{\"window\":{\"index\":0,\"partition\":null,\"start\":0,\"end\":2,\"final\":false,\"partial\":false},\"items\":[{\"value\":10},{\"value\":20},{\"value\":30}]}\n{\"window\":{\"index\":1,\"partition\":null,\"start\":1,\"end\":3,\"final\":false,\"partial\":false},\"items\":[{\"value\":20},{\"value\":30},{\"value\":40}]}", lang: 'json' },
    ],
  },
  {
    slug: 'multi-output', repo: 'examples/starlark-transform', tags: ['starlark'],
    cells: [
      { labelKey: 'io.inputStdin', code: "{\"id\":1,\"lines\":[{\"sku\":\"a\",\"qty\":2,\"cents\":1250}]}\n{\"id\":2,\"lines\":[]}", lang: 'json' },
      { labelKey: 'io.command', code: "printf '%s\\n' '{\"id\":1,\"lines\":[{\"sku\":\"a\",\"qty\":2,\"cents\":1250}]}' '{\"id\":2,\"lines\":[]}' | openflange run ./examples/starlark-transform --output totals=- --output rejected=rejected.ndjson", lang: 'bash' },
      { labelKey: 'io.outputs', code: "# totals (stdout)\n{\"id\":1,\"items\":2,\"totalCents\":2500,\"currency\":\"EUR\"}\n# rejected.ndjson\n{\"order\":{\"id\":2,\"lines\":[]},\"reason\":\"no lines\"}", lang: 'bash', out: true },
    ],
    files: [{ cell: 'unconnected', code: "E_RUNTIME: item 1: malformed order (no lines) and the rejected output is not connected (node order-totals)", lang: 'text' }],
  },
  {
    slug: 'http-session', repo: 'examples', tags: ['http'], diagram: 'http',
    cells: [
      { cell: 'serve', code: "openflange serve ./examples/email/pipes/lowercase        # 127.0.0.1:8080, loopback only, no token", lang: 'bash' },
      { cell: 'transcript', code: "$ curl -s http://127.0.0.1:8080/pipes | jq -c .\n{\"spec\":\"openflange.org/http/v0.1\",\"pipes\":[{\"id\":\"lowercase\",\"version\":\"0.1.0\",\"title\":\"Lowercase\",\"url\":\"http://127.0.0.1:8080/pipes/lowercase\"}]}\n$ curl -s -X POST -H 'Content-Type: application/json' \\\n    -d '{\"version\":\"0.1.0\",\"inputs\":[\"text\"],\"outputs\":[\"text\"]}' \\\n    http://127.0.0.1:8080/pipes/lowercase/sessions > session.json\n$ jq -c 'del(.sessionToken, .urls) | .sessionId = \"<id>\"' session.json\n{\"sessionId\":\"<id>\",\"expiresAt\":\"2026-12-03T14:16:16Z\",\"formats\":{\"inputs\":{\"text\":\"application/x-ndjson\"},\"outputs\":{\"text\":\"application/x-ndjson\"}}}\n$ SID=$(jq -r .sessionId session.json); TOKEN=$(jq -r .sessionToken session.json)\n$ S=http://127.0.0.1:8080/sessions/$SID\n$ curl -s -H \"Authorization: Bearer $TOKEN\" $S/outputs/text &\n$ printf '\"Alice@Example.COM\"\\n\"BOB@example.org\"\\n' |\n    curl -s -H \"Authorization: Bearer $TOKEN\" -X POST -H 'Content-Type: application/x-ndjson' -T - $S/inputs/text\n\"alice@example.com\"\n\"bob@example.org\"\n$ curl -s -H \"Authorization: Bearer $TOKEN\" $S | jq -c '{state, ports}'\n{\"state\":\"completed\",\"ports\":{\"inputs\":{\"text\":{\"state\":\"completed\",\"records\":2,\"bytes\":36}},\"outputs\":{\"text\":{\"state\":\"completed\",\"records\":2,\"bytes\":36}}}}", lang: 'console', out: true },
    ],
    files: [{ cell: 'use', code: "nodes:\n  lower:\n    pipe: http://127.0.0.1:8080/pipes/lowercase\n    inputs:\n      text: {from: inputs.text}\n    grants: {network: [\"127.0.0.1:8080\"], remoteData: [\"127.0.0.1\"]}", lang: 'yaml' },
      { cell: 'oneOff', code: 'openflange run http://127.0.0.1:8080/pipes/lowercase --trusted', lang: 'bash' }],
  },
  {
    slug: 'tugql-query', tags: ['sql'],
    cells: [
      { cell: 'input', code: ex.TUGQL_INPUT, lang: 'text' },
      { cell: 'query', code: ex.TUGQL_QUERY, lang: 'text' },
      { cell: 'output', code: ex.TUGQL_OUTPUT, lang: 'text', out: true },
    ],
  },
  {
    slug: 'llm-routing', repo: 'examples/llm', tags: ['llm', 'starlark'],
    cells: [
      { cell: 'input', code: "{\"id\":1,\"text\":\"Great service, I love the new dashboard!\"}\n{\"id\":2,\"text\":\"The delivery was late and the box arrived broken.\"}\n{\"id\":3,\"text\":\"It arrived on Tuesday.\"}\n{\"id\":4,\"text\":\"Fast delivery, but the support was terrible.\"}\n{\"id\":5,\"text\":\"Not good at all, I want a refund.\"}\n{\"id\":6,\"text\":\"Excellent quality, fast and friendly support. Thank you!\"}", lang: 'json' },
      { labelKey: 'io.command', code: "openflange run ./examples/llm/feedback-routing --grant subprocess --input feedback=examples/llm/feedback.ndjson --output positiveStats=- --output negativeSummary=summary.txt --output review=review.ndjson", lang: 'bash' },
      { labelKey: 'io.outputs', code: "# positiveStats (stdout)\n{\"count\":2,\"mean\":0.91,\"median\":0.91,\"sd\":0.0848528137423857}\n# summary.txt\n2 feedback item(s). Most mentioned: arrived (1), box (1), broken (1), delivery (1), good (1). [mock summary - no model was called]\n# review.ndjson\n{\"id\":3,\"text\":\"It arrived on Tuesday.\",\"label\":\"uncertain\",\"confidence\":0.9,\"reason\":\"model reply\"}\n{\"id\":4,\"text\":\"Fast delivery, but the support was terrible.\",\"label\":\"uncertain\",\"confidence\":0.5,\"reason\":\"model reply\"}", lang: 'bash', out: true },
    ],
    files: [
      { label: 'examples/llm/feedback-routing/pipeline.yaml', code: "# AI decision routing, built from ordinary pipes:\n#\n#   feedback ─▶ classify ─┬─ positive ──▶ value ─▶ stats (R) ─▶ positiveStats\n#                         ├─ negative ──▶ summarise (LLM) ────▶ negativeSummary (text)\n#                         └─ uncertain ──────────────────────▶ review (for a human)\nspec: openflange.org/pipeline/v0.1\nnodes:\n  classify:\n    pipe: ../classify-feedback-llm      # swap for ../classify-feedback-rules: same contract\n    inputs:\n      feedback: {from: inputs.feedback}\n    grants: {subprocess: true}\n  value:\n    pipe: std:map\n    inputs:\n      in: {from: classify.outputs.positive}\n    parameters:\n      expr: '{\"value\": item[\"confidence\"]}'\n  stats:\n    pipe: ../../r-summary\n    inputs:\n      records: {from: value.outputs.out}\n    grants: {subprocess: true}\n  summarise:\n    pipe: ../llm-summarise\n    inputs:\n      feedback: {from: classify.outputs.negative}\n    grants: {subprocess: true}\noutputs:\n  positiveStats: {from: stats.outputs.summary}\n  negativeSummary: {from: summarise.outputs.summary}\n  review: {from: classify.outputs.uncertain}", lang: 'yaml' },
      { cell: 'rules', code: "openflange run ./examples/llm/feedback-routing/pipeline.rules.yaml --grant subprocess --input feedback=examples/llm/feedback.ndjson --output positiveStats=- --output negativeSummary=summary.txt --output review=review.ndjson\n# {\"count\":2,\"mean\":0.9,\"min\":0.9,\"max\":0.9}", lang: 'bash' },
    ],
  },
  {
    slug: 'lockfile', repo: 'examples/email', tags: ['cli'],
    cells: [
      { cell: 'commands', code: "cd examples/email\nopenflange resolve\nprintf '\"Alice@Example.COM\"\\n' | openflange run ./normalize-and-mask-email --locked", lang: 'bash' },
      { label: 'examples/email/openflange.lock.yaml', code: "# Generated by openflange resolve. Commit this file.\nspec: openflange.org/lock/v0.1\ndependencies:\n  \"./normalize-and-mask-email\":\n    resolved: \"normalize-and-mask-email\"\n    version: \"0.1.0\"\n    revision: null\n    integrity: \"sha256-2e58fb598fc6bd77ab2390a10531b6a9f6d1c4fd22fba5aff0b39c513ab2736e\"\n    dependencies:\n      - \"./pipes/lowercase\"\n      - \"./pipes/mask-email\"\n  \"./normalize-and-mask-email-branching\":\n    resolved: \"normalize-and-mask-email-branching\"\n    version: \"0.1.0\"\n    revision: null\n    integrity: \"sha256-23f1d73ece7bc89b104ad692b9f7872a0b48db3e7471d5f63a19edcafa61faf8\"\n    dependencies:\n      - \"./pipes/lowercase\"\n      - \"./pipes/mask-email\"\n  \"./pipes/lowercase\":\n    resolved: \"pipes/lowercase\"\n    version: \"0.1.0\"\n    revision: null\n    integrity: \"sha256-0bfc947745c2f32bd590816dfe2b820e4c05406f0ce67c9e5a78be087ac89b59\"\n  \"./pipes/mask-email\":\n    resolved: \"pipes/mask-email\"\n    version: \"0.1.0\"\n    revision: null\n    integrity: \"sha256-cf822ac223cd3d93e85570c03d9c4e18ce69e6658d3e74bc136e560ffc8a751e\"", lang: 'yaml' },
      { labelKey: 'io.outputs', code: "# openflange resolve\nok: 4 references locked in openflange.lock.yaml (0 added, 0 changed)\n# run --locked (stdout)\n\"a***e@example.com\"", lang: 'bash', out: true },
    ],
  },
  {
    slug: 'starlark', repo: 'examples/starlark-transform', tags: ['starlark'],
    cells: [
      { labelKey: 'io.inputStdin', code: "{\"id\":1,\"lines\":[{\"sku\":\"a\",\"qty\":2,\"cents\":1250},{\"sku\":\"b\",\"qty\":1,\"cents\":99}]}", lang: 'json' },
      { labelKey: 'io.command', code: "printf '%s\\n' '{\"id\":1,\"lines\":[{\"sku\":\"a\",\"qty\":2,\"cents\":1250},{\"sku\":\"b\",\"qty\":1,\"cents\":99}]}' | openflange run ./examples/starlark-transform", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: "{\"id\":1,\"items\":3,\"totalCents\":2599,\"currency\":\"EUR\"}", lang: 'json', out: true },
    ],
    files: [{ cell: 'script', code: "def process(item, params):\n    reason = _problem(item)\n    if reason != None:\n        if enabled(\"rejected\"):\n            emit(\"rejected\", {\"order\": item, \"reason\": reason})\n            return\n        fail(\"malformed order (%s) and the rejected output is not connected\" % reason)\n\n    total = 0\n    count = 0\n    for line in item[\"lines\"]:\n        total += line[\"qty\"] * line[\"cents\"]\n        count += line[\"qty\"]\n    out = {\n        \"id\": item[\"id\"],\n        \"items\": count,\n        \"totalCents\": total,\n        \"currency\": params[\"currency\"],\n    }\n    if total > params[\"largeAbove\"]:\n        out[\"large\"] = True\n    emit(\"totals\", out)", lang: 'python' }],
  },
  {
    slug: 'npm-package', repo: 'examples/npm-package', tags: ['javascript'],
    cells: [
      { labelKey: 'io.inputStdin', code: "\"Hello, World!\"\n\"Crème Brûlée\"", lang: 'json' },
      { labelKey: 'io.command', code: "printf '%s\\n' '\"Hello, World!\"' '\"Crème Brûlée\"' | openflange run ./examples/npm-package --grant subprocess", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: "\"hello-world\"\n\"creme-brulee\"", lang: 'json', out: true },
    ],
    files: [
      { label: 'examples/npm-package/package.json', code: "{\n  \"name\": \"@openflange-examples/slugify\",\n  \"version\": \"0.1.0\",\n  \"description\": \"OpenFlange example pipe: turns strings into URL slugs.\",\n  \"license\": \"Apache-2.0\",\n  \"private\": true,\n  \"bin\": { \"openflange-slugify\": \"slugify.js\" },\n  \"files\": [\"slugify.js\", \"OPENFLANGE.md\", \"tests\"],\n  \"engines\": { \"node\": \">=18\" },\n  \"openflange\": { \"manifest\": \"OPENFLANGE.md\" }\n}", lang: 'json' },
      { cell: 'node', code: "printf '%s\\n' '\"Hello, World!\"' '\"Crème Brûlée\"' | node examples/npm-package/slugify.js", lang: 'bash' },
    ],
  },
  {
    slug: 'npm-wrapper', repo: 'examples/npm-wrapper', tags: ['javascript'],
    cells: [
      { labelKey: 'io.inputStdin', code: "\"2 days\"\n\"1.5h\"\n\"soon\"", lang: 'json' },
      { labelKey: 'io.command', code: "(cd examples/npm-wrapper && npm ci --ignore-scripts) && printf '%s\\n' '\"2 days\"' '\"1.5h\"' '\"soon\"' | openflange run ./examples/npm-wrapper --grant subprocess", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: "{\"text\":\"2 days\",\"ms\":172800000}\n{\"text\":\"1.5h\",\"ms\":5400000}\n{\"text\":\"soon\",\"ms\":null}", lang: 'json', out: true },
    ],
    files: [{ label: 'examples/npm-wrapper/parse-duration.js', code: "#!/usr/bin/env node\n// SPDX-License-Identifier: Apache-2.0\n// parse-duration — wraps the npm package `ms` (https://www.npmjs.com/package/ms,\n// MIT) as a pipe: \"2 days\" → {\"text\":\"2 days\",\"ms\":172800000}.\n// The wrapper is only the plumbing: read a line, call the library, write a line.\n'use strict';\nconst readline = require('node:readline');\nconst ms = require('ms');\n\nconst lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });\nlet n = 0;\nlines.on('line', (line) => {\n  n += 1;\n  const text = JSON.parse(line);\n  if (typeof text !== 'string') {\n    console.error(`parse-duration: item ${n} is not a string`);\n    process.exit(1);\n  }\n  // `ms` returns undefined for text it does not understand, and throws for an\n  // empty or very long string. Either way the answer is an explicit null.\n  let value = null;\n  try {\n    const parsed = ms(text);\n    if (typeof parsed === 'number' && Number.isFinite(parsed)) value = parsed;\n  } catch (_) { /* not a duration */ }\n  process.stdout.write(JSON.stringify({ text, ms: value }) + '\\n');\n});\nprocess.stdout.on('error', (err) => { if (err.code === 'EPIPE') process.exit(0); });", lang: 'javascript' }],
  },
  {
    slug: 'duckdb-sql', repo: 'examples/duckdb-sql', tags: ['sql', 'duckdb'],
    cells: [
      { cell: 'input', code: "{\"customer\":\"ada\",\"day\":\"2026-12-01\",\"amount\":10}\n{\"customer\":\"bob\",\"day\":\"2026-12-01\",\"amount\":5.5}\n{\"customer\":\"ada\",\"day\":\"2026-12-02\",\"amount\":32}\n{\"customer\":\"bob\",\"day\":\"2026-12-03\",\"amount\":20}", lang: 'json' },
      { labelKey: 'io.command', code: "openflange run ./examples/duckdb-sql/total-by-customer --grant subprocess < examples/duckdb-sql/orders.ndjson", lang: 'bash' },
      { labelKey: 'io.outputStdout', code: "{\"customer\":\"ada\",\"orders\":2,\"total\":42.00}\n{\"customer\":\"bob\",\"orders\":2,\"total\":25.50}", lang: 'json', out: true },
    ],
    files: [
      { label: 'examples/duckdb-sql/total-by-customer/query.sql', code: "-- SPDX-License-Identifier: Apache-2.0\n-- Aggregation: one output row per customer.\n-- NDJSON in on stdin, NDJSON out on stdout. DuckDB reads ALL of the input\n-- before the first row comes out (dataset scope).\nCOPY (\n  SELECT\n    customer,\n    count(*)    AS orders,\n    sum(amount) AS total\n  FROM read_json_auto('/dev/stdin', format = 'newline_delimited',\n                      columns = {customer: 'VARCHAR', day: 'DATE', amount: 'DECIMAL(18,2)'})\n  GROUP BY customer\n  ORDER BY customer\n) TO '/dev/stdout' (FORMAT json);", lang: 'sql' },
      { cell: 'window', code: "openflange run ./examples/duckdb-sql/running-total --grant subprocess < examples/duckdb-sql/orders.ndjson\n# {\"customer\":\"ada\",\"day\":\"2026-12-01\",\"amount\":10.00,\"running_total\":10.00,\"amount_rank\":3}\n# {\"customer\":\"ada\",\"day\":\"2026-12-02\",\"amount\":32.00,\"running_total\":42.00,\"amount_rank\":1}\n# {\"customer\":\"bob\",\"day\":\"2026-12-01\",\"amount\":5.50,\"running_total\":5.50,\"amount_rank\":4}\n# {\"customer\":\"bob\",\"day\":\"2026-12-03\",\"amount\":20.00,\"running_total\":25.50,\"amount_rank\":2}", lang: 'bash' },
    ],
  },
  {
    slug: 'go-multiport', repo: 'examples/go-multiport-validate', tags: ['go'],
    cells: [
      { labelKey: 'io.inputStdin', code: "{\"id\":1,\"email\":\"alice@example.com\"}\n{\"id\":2,\"email\":\"not-an-address\"}\n{\"id\":3,\"email\":\"bob@example.org\"}", lang: 'json' },
      { labelKey: 'io.command', code: "go build -o examples/go-multiport-validate/bin/validate-email ./examples/go-multiport-validate && printf '%s\\n' '{\"id\":1,\"email\":\"alice@example.com\"}' '{\"id\":2,\"email\":\"not-an-address\"}' '{\"id\":3,\"email\":\"bob@example.org\"}' | openflange run ./examples/go-multiport-validate --grant subprocess --output valid=- --output rejected=rejected.ndjson --output stats=stats.ndjson", lang: 'bash' },
      { labelKey: 'io.outputs', code: "# valid (stdout)\n{\"id\":1,\"email\":\"alice@example.com\"}\n{\"id\":3,\"email\":\"bob@example.org\"}\n# rejected.ndjson\n{\"record\":{\"id\":2,\"email\":\"not-an-address\"},\"reason\":\"expected exactly one @\"}\n# stats.ndjson\n{\"rejected\":1,\"total\":3,\"valid\":2}", lang: 'bash', out: true },
    ],
    files: [{ cell: 'config', code: "{\"spec\": \"openflange.org/cli/v0.1\",\n \"pipe\": {\"id\": \"validate-email\", \"version\": \"0.1.0\"},\n \"parameters\": {},\n \"inputs\":  {\"records\":  {\"enabled\": true, \"transport\": \"stdin\",  \"mediaType\": \"application/x-ndjson\"}},\n \"outputs\": {\"valid\":    {\"enabled\": true, \"transport\": \"stdout\", \"mediaType\": \"application/x-ndjson\"},\n             \"rejected\": {\"enabled\": true, \"transport\": \"http\", \"url\": \"http://127.0.0.1:41873/outputs/rejected\", \"mediaType\": \"application/x-ndjson\"},\n             \"stats\":    {\"enabled\": true, \"transport\": \"http\", \"url\": \"http://127.0.0.1:41873/outputs/stats\", \"mediaType\": \"application/x-ndjson\"}},\n \"token\": \"<opaque, scoped to this execution>\"}", lang: 'json' }],
  },
  {
    slug: 'python-http', repo: 'examples/python-http-enrich', tags: ['python', 'http'],
    cells: [
      { labelKey: 'io.command', code: "python3 examples/python-http-enrich/server.py & sleep 1; examples/python-http-enrich/curl-demo.sh; kill %1", lang: 'bash' },
      { cell: 'script', code: "B=http://127.0.0.1:8765\n# 1. open a session\nID=$(curl -sS -X POST \"$B/pipes/enrich-email/sessions\" -H 'Content-Type: application/json' \\\n       -d '{\"version\":\"0.1.0\",\"inputs\":[\"records\"],\"outputs\":[\"enriched\"],\"parameters\":{}}' | jq -r .sessionId)\n# 2. attach the output reader first, in the background\ncurl -sSN \"$B/sessions/$ID/outputs/enriched\" > enriched.ndjson &\n# 3. stream the input; 204 arrives when the whole body has been read\nprintf '%s\\n' '{\"id\":1,\"email\":\"Alice@Example.COM\"}' '{\"id\":2,\"email\":\"not-an-address\"}' \\\n  | curl -sS -X POST -H 'Content-Type: application/x-ndjson' -T - \"$B/sessions/$ID/inputs/records\"\nwait\n# 4. the session status is the authoritative outcome\ncurl -sS \"$B/sessions/$ID\" | jq -r .state     # completed", lang: 'bash' },
      { labelKey: 'io.output', code: "input:  HTTP 204\nstatus: completed\n{\"id\":1,\"email\":\"Alice@Example.COM\",\"domain\":\"example.com\"}\n{\"id\":2,\"email\":\"not-an-address\",\"domain\":null}", lang: 'text', out: true },
    ],
    files: [
      { cell: 'node', code: "enrich:\n  pipe: ./enrich-email\n  inputs:\n    records: {from: inputs.records}\n  grants:\n    network: [\"127.0.0.1:8765\"]\n    remoteData: [\"127.0.0.1\"]", lang: 'yaml' },
      { cell: 'pipeline', code: "python3 examples/python-http-enrich/server.py & sleep 1; printf '%s\\n' '{\"id\":1,\"email\":\"Alice@Example.COM\"}' '{\"id\":2,\"email\":\"not-an-address\"}' '{\"id\":3,\"email\":\"bob@example.org\"}' | openflange run ./examples/python-http-enrich/pipeline.yaml; kill %1\n# {\"id\":1,\"email\":\"Alice@Example.COM\",\"domain\":\"example.com\"}\n# {\"id\":3,\"email\":\"bob@example.org\",\"domain\":\"example.org\"}", lang: 'bash' },
    ],
  },
];

export const LADDER = ['r-summary', 'multi-output', 'r-moving-window', 'python-http', 'llm-routing', 'lockfile'];
export const bySlug = (slug) => EXAMPLES.find((e) => e.slug === slug);

/** An example with its prose resolved for one language. `t` is the site translator; `notes` is a Markdown list. */
export function localizeExample(e, t) {
  const k = `examples.${e.slug}`;
  const label = (c) => ({ ...c, label: c.label ?? t(c.labelKey ?? `${k}.cells.${c.cell}`) });
  return {
    ...e,
    question: t(`${k}.question`),
    title: t(`${k}.title`),
    summary: t(`${k}.summary`),
    needs: t(`${k}.needs`),
    cells: e.cells.map(label),
    files: (e.files ?? []).map(label),
    notes: t.get(`${k}.notes`).map((n) => `- ${n}`).join('\n'),
  };
}
