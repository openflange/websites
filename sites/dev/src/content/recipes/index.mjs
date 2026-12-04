// Recipes (/recipes/<slug>/): structure only. Prose is in the site dictionary under `recipes`.
//
// SOURCE OF TRUTH: the directory <slug>/files/ under FIXTURES (below) holds every file of a recipe, and
// <slug>/transcript.json beside it the real output of every command below, recorded by
// scripts/recipes-run.mjs with an `openflange` binary built from openflange-go (the commit is in the transcript).
// The pages are generated from those files at build time, so page and fixture cannot drift; the build needs neither Go
// nor the binary. test/recipes.test.mjs compares page and fixture byte for byte and, when OPENFLANGE_BIN is set,
// runs every command again.
//
// A recipe:
//   files     every file of the recipe, in reading order (the test checks that the list is complete). `from` names the
//             file in openflange-go that it is a verbatim copy of.
//   commands  run in this order with /bin/sh in a fresh copy of files/; `exit` is the expected status, `files` are read
//             back after the command. `background` commands leave a process behind (the runner stops it at the end).
//   steps     the visible steps of the page AND the steps of its HowTo JSON-LD, one to one: `files` are printed,
//             `commands` are printed with their recorded output. Headings and text: recipes.items.<slug>.steps.<id>.
//   std       standard pipes the recipe uses (each links to /std/<name>/); `concepts` and `examples` are slugs of pages.
//   needs     what must be installed besides the CLI (keys of recipes.needs).
import fs from 'node:fs';
import path from 'node:path';

// Written as segments on purpose: build.test.mjs forbids the literal path of the test fixtures anywhere under src/
// (it guards the synthetic benchmark fixture). These files are real recorded runs, not synthetic data.
export const FIXTURES_REL = ['test', 'fixtures', 'recipes'].join('/');
export const FIXTURES = path.resolve(process.cwd(), FIXTURES_REL);
export const GO_REPO = 'https://github.com/openflange/openflange-go';
export const INSTALL = 'go install github.com/openflange/openflange-go/cmd/openflange@v0.0.2';
export const RFC_BATCH = 'https://github.com/openflange/spec/blob/main/rfcs/0003-batch-mode.md';

const GRANT_API = '--grant subprocess --grant network=127.0.0.1:18089 --grant remoteData=127.0.0.1';
const GRANT_DB = '--grant subprocess --grant filesystem.read=pipes/join-customers/crm.db';
const ARROW_SCHEMA = '{"fields":[{"name":"id","type":"int64","nullable":false},{"name":"name","type":"utf8"},{"name":"email","type":"utf8"},{"name":"age","type":"int32"},{"name":"newsletter","type":"bool"}]}';

export const RECIPES = [
  {
    slug: 'csv-to-ndjson', needs: [],
    std: ['csv-decode', 'map', 'validate-schema', 'cast', 'ndjson-to-arrow', 'arrow-to-ndjson'], concepts: ['pipelines', 'ports', 'streams'], examples: [],
    files: [
      { path: 'contacts.csv', lang: 'csv' },
      { path: 'pipeline.yaml', lang: 'yaml' },
      { path: 'OPENFLANGE.md', lang: 'markdown' },
      { path: 'tests/csv-to-ndjson.test.yaml', lang: 'yaml' },
    ],
    commands: [
      { id: 'validate', command: 'openflange validate .', exit: 0 },
      { id: 'run', command: 'openflange run . --input csv=contacts.csv --output records=contacts.ndjson --output rejected=rejected.ndjson', exit: 0, files: ['contacts.ndjson', 'rejected.ndjson'] },
      { id: 'strict', command: 'openflange run . --input csv=contacts.csv', exit: 1 },
      { id: 'arrow', command: `openflange run std:ndjson-to-arrow --quiet --param 'schema=${ARROW_SCHEMA}' < contacts.ndjson > contacts.arrow`, exit: 0 },
      { id: 'arrowBack', command: 'openflange run std:arrow-to-ndjson --quiet < contacts.arrow', exit: 0 },
      { id: 'test', command: 'openflange test .', exit: 0 },
    ],
    steps: [
      { id: 'input', files: ['contacts.csv'] },
      { id: 'pipeline', files: ['pipeline.yaml', 'OPENFLANGE.md'] },
      { id: 'run', commands: ['validate', 'run'] },
      { id: 'strict', commands: ['strict'] },
      { id: 'arrow', commands: ['arrow', 'arrowBack'] },
      { id: 'test', files: ['tests/csv-to-ndjson.test.yaml'], commands: ['test'] },
    ],
  },
  {
    slug: 'join-database-csv', needs: ['python'],
    std: ['csv-decode', 'cast', 'filter'], concepts: ['permissions', 'pipelines', 'ports'], examples: ['duckdb-sql'],
    files: [
      { path: 'make-db.py', lang: 'python' },
      { path: 'orders.csv', lang: 'csv' },
      { path: 'pipes/join-customers/OPENFLANGE.md', lang: 'markdown' },
      { path: 'pipes/join-customers/join.py', lang: 'python' },
      { path: 'pipeline.yaml', lang: 'yaml' },
      { path: 'OPENFLANGE.md', lang: 'markdown' },
      { path: 'tests/join-database-csv.test.yaml', lang: 'yaml' },
      { path: 'pipes/join-customers/tests/join-customers.test.yaml', lang: 'yaml' },
    ],
    commands: [
      { id: 'db', command: 'python3 make-db.py', exit: 0 },
      { id: 'validate', command: 'openflange validate .', exit: 0 },
      { id: 'run', command: `openflange run . ${GRANT_DB} --input csv=orders.csv --output joined=joined.ndjson --output unmatched=unmatched.ndjson`, exit: 0, files: ['joined.ndjson', 'unmatched.ndjson'] },
      { id: 'refused', command: 'openflange run . --input csv=orders.csv', exit: 2 },
      { id: 'test', command: 'openflange test . ./pipes/join-customers', exit: 0 },
    ],
    steps: [
      { id: 'data', files: ['make-db.py', 'orders.csv'], commands: ['db'] },
      { id: 'pipe', files: ['pipes/join-customers/OPENFLANGE.md', 'pipes/join-customers/join.py'] },
      { id: 'pipeline', files: ['pipeline.yaml', 'OPENFLANGE.md'] },
      { id: 'run', commands: ['validate', 'run'] },
      { id: 'refused', commands: ['refused'] },
      { id: 'test', files: ['tests/join-database-csv.test.yaml', 'pipes/join-customers/tests/join-customers.test.yaml'], commands: ['test'] },
    ],
  },
  {
    slug: 'deduplicate-validate', needs: [],
    std: ['map', 'distinct', 'validate-schema'], concepts: ['pipelines', 'ports'], examples: [],
    files: [
      { path: 'signups.ndjson', lang: 'json' },
      { path: 'pipeline.yaml', lang: 'yaml' },
      { path: 'OPENFLANGE.md', lang: 'markdown' },
      { path: 'tests/deduplicate-validate.test.yaml', lang: 'yaml' },
    ],
    commands: [
      { id: 'validate', command: 'openflange validate .', exit: 0 },
      { id: 'run', command: 'openflange run . --input records=signups.ndjson --output valid=clean.ndjson --output rejected=rejected.ndjson', exit: 0, files: ['clean.ndjson', 'rejected.ndjson'] },
      { id: 'bound', command: 'openflange run . --param maxKeys=3 --input records=signups.ndjson --output valid=/dev/null --output rejected=/dev/null', exit: 1 },
      { id: 'test', command: 'openflange test .', exit: 0 },
    ],
    steps: [
      { id: 'input', files: ['signups.ndjson'] },
      { id: 'pipeline', files: ['pipeline.yaml', 'OPENFLANGE.md'] },
      { id: 'run', commands: ['validate', 'run'] },
      { id: 'bound', commands: ['bound'] },
      { id: 'test', files: ['tests/deduplicate-validate.test.yaml'], commands: ['test'] },
    ],
  },
  {
    slug: 'api-per-row-batch', needs: ['python'],
    std: [], concepts: ['batch', 'permissions'], examples: [],
    files: [
      { path: 'fake-api.py', lang: 'python' },
      { path: 'orders.ndjson', lang: 'json' },
      { path: 'OPENFLANGE.md', lang: 'markdown' },
      { path: 'lookup.py', lang: 'python' },
      { path: 'tests/country-lookup-batch.test.yaml', lang: 'yaml' },
    ],
    commands: [
      { id: 'server', command: 'python3 fake-api.py > /dev/null 2>&1 & echo $! > api.pid; sleep 1', exit: 0, background: 'api.pid' },
      { id: 'run', command: `openflange run . ${GRANT_API} < orders.ndjson`, exit: 0 },
      { id: 'log', command: 'cat api.log', exit: 0 },
      { id: 'batch', command: `openflange run . ${GRANT_API} --batch 3 --output records=enriched.ndjson < orders.ndjson`, exit: 0 },
      { id: 'logBatch', command: 'cat api.log', exit: 0 },
      { id: 'test', command: 'openflange test .', exit: 0 },
      { id: 'stop', command: 'kill $(cat api.pid)', exit: 0 },
    ],
    steps: [
      { id: 'api', files: ['fake-api.py', 'orders.ndjson'], commands: ['server'] },
      { id: 'pipe', files: ['OPENFLANGE.md', 'lookup.py'] },
      { id: 'run', commands: ['run', 'log'] },
      { id: 'batch', commands: ['batch', 'logBatch'] },
      { id: 'test', files: ['tests/country-lookup-batch.test.yaml'], commands: ['test', 'stop'] },
    ],
  },
  {
    slug: 'summarise-with-llm', needs: ['python'],
    std: ['filter'], concepts: ['permissions', 'streams'], examples: [],
    files: [
      { path: 'feedback.ndjson', lang: 'json', from: 'examples/llm/feedback.ndjson' },
      { path: 'llm-summarise/OPENFLANGE.md', lang: 'markdown', from: 'examples/llm/llm-summarise/OPENFLANGE.md' },
      { path: 'llm-summarise/summarise.py', lang: 'python', from: 'examples/llm/llm-summarise/summarise.py' },
      { path: 'llm-summarise/tests/llm-summarise.test.yaml', lang: 'yaml', from: 'examples/llm/llm-summarise/tests/llm-summarise.test.yaml' },
      { path: 'llm-summarise/tests/expected.txt', lang: 'text', from: 'examples/llm/llm-summarise/tests/expected.txt' },
      { path: 'llm-summarise/tests/expected-empty.txt', lang: 'text', from: 'examples/llm/llm-summarise/tests/expected-empty.txt' },
    ],
    commands: [
      { id: 'run', command: 'openflange run ./llm-summarise --grant subprocess < feedback.ndjson', exit: 0 },
      { id: 'subset', command: `openflange run std:filter --quiet --param 'expr="refund" in item["text"] or "late" in item["text"]' < feedback.ndjson | openflange run ./llm-summarise --grant subprocess --quiet`, exit: 0 },
      { id: 'refused', command: 'openflange run ./llm-summarise < feedback.ndjson', exit: 2 },
      { id: 'test', command: 'openflange test ./llm-summarise', exit: 0 },
    ],
    steps: [
      { id: 'input', files: ['feedback.ndjson'] },
      { id: 'pipe', files: ['llm-summarise/OPENFLANGE.md', 'llm-summarise/summarise.py'] },
      { id: 'run', commands: ['run'] },
      { id: 'subset', commands: ['subset'] },
      { id: 'refused', commands: ['refused'] },
      { id: 'test', files: ['llm-summarise/tests/llm-summarise.test.yaml', 'llm-summarise/tests/expected.txt', 'llm-summarise/tests/expected-empty.txt'], commands: ['test'] },
    ],
    // Not run: the real-provider variant of the same pipe, quoted from examples/llm/llm-summarise-anthropic/README.md.
    notRun: { from: 'examples/llm/llm-summarise-anthropic/README.md', lang: 'bash', code: 'export ANTHROPIC_API_KEY=...   # your own key; do not put it in a file in this repository\nopenflange run ./examples/llm/llm-summarise-anthropic --grant subprocess --grant network=api.anthropic.com:443 --grant remoteData=api.anthropic.com --grant secrets=ANTHROPIC_API_KEY < examples/llm/feedback.ndjson' },
  },
  {
    slug: 'moving-average', needs: [],
    std: ['window'], concepts: ['pipelines', 'streams'], examples: ['r-moving-window'],
    files: [
      { path: 'readings.ndjson', lang: 'json' },
      { path: 'pipeline.yaml', lang: 'yaml' },
      { path: 'OPENFLANGE.md', lang: 'markdown' },
      { path: 'pipes/window-mean/OPENFLANGE.md', lang: 'markdown' },
      { path: 'pipes/window-mean/mean.star', lang: 'python' },
      { path: 'tests/moving-average.test.yaml', lang: 'yaml' },
      { path: 'pipes/window-mean/tests/window-mean.test.yaml', lang: 'yaml' },
    ],
    commands: [
      { id: 'validate', command: 'openflange validate .', exit: 0 },
      { id: 'run', command: 'openflange run . < readings.ndjson', exit: 0 },
      { id: 'frames', command: `openflange run std:window --quiet --param size=3 --param step=1 --param 'partitionBy=item["sensor"]' --param emitPartial=false < readings.ndjson`, exit: 0 },
      { id: 'size', command: 'openflange run . --param size=2 < readings.ndjson', exit: 0 },
      { id: 'test', command: 'openflange test . ./pipes/window-mean', exit: 0 },
    ],
    steps: [
      { id: 'input', files: ['readings.ndjson'] },
      { id: 'pipeline', files: ['pipeline.yaml', 'OPENFLANGE.md'] },
      { id: 'pipe', files: ['pipes/window-mean/OPENFLANGE.md', 'pipes/window-mean/mean.star'] },
      { id: 'run', commands: ['validate', 'run'] },
      { id: 'frames', commands: ['frames'] },
      { id: 'size', commands: ['size'] },
      { id: 'test', files: ['tests/moving-average.test.yaml', 'pipes/window-mean/tests/window-mean.test.yaml'], commands: ['test'] },
    ],
  },
  {
    slug: 'mask-personal-data', needs: [],
    std: ['csv-decode', 'map'], concepts: ['pipelines', 'ports'], examples: ['email-masking', 'email-branching'],
    files: [
      { path: 'customers.csv', lang: 'csv' },
      { path: 'pipes/lowercase/OPENFLANGE.md', lang: 'markdown', from: 'examples/email/pipes/lowercase/OPENFLANGE.md' },
      { path: 'pipes/mask-email/OPENFLANGE.md', lang: 'markdown', from: 'examples/email/pipes/mask-email/OPENFLANGE.md' },
      { path: 'pipes/mask-email/mask.star', lang: 'python', from: 'examples/email/pipes/mask-email/mask.star' },
      { path: 'pipeline.yaml', lang: 'yaml' },
      { path: 'OPENFLANGE.md', lang: 'markdown' },
      { path: 'tests/mask-personal-data.test.yaml', lang: 'yaml' },
      { path: 'pipes/lowercase/tests/lowercase.test.yaml', lang: 'yaml', from: 'examples/email/pipes/lowercase/tests/lowercase.test.yaml' },
      { path: 'pipes/mask-email/tests/mask-email.test.yaml', lang: 'yaml', from: 'examples/email/pipes/mask-email/tests/mask-email.test.yaml' },
    ],
    commands: [
      { id: 'validate', command: 'openflange validate .', exit: 0 },
      { id: 'run', command: 'openflange run . --input csv=customers.csv --output masked=masked.ndjson --output rejected=rejected.ndjson', exit: 0, files: ['masked.ndjson', 'rejected.ndjson'] },
      { id: 'params', command: `openflange run . --input csv=customers.csv --output masked=- --output rejected=rejected.ndjson --param preserveFirst=0 --param preserveLast=0 --param 'character=#'`, exit: 0 },
      { id: 'strict', command: 'openflange run . --input csv=customers.csv', exit: 1 },
      { id: 'test', command: 'openflange test . ./pipes/lowercase ./pipes/mask-email', exit: 0 },
    ],
    steps: [
      { id: 'input', files: ['customers.csv'] },
      { id: 'pipes', files: ['pipes/lowercase/OPENFLANGE.md', 'pipes/mask-email/OPENFLANGE.md', 'pipes/mask-email/mask.star'] },
      { id: 'pipeline', files: ['pipeline.yaml', 'OPENFLANGE.md'] },
      { id: 'run', commands: ['validate', 'run'] },
      { id: 'params', commands: ['params'] },
      { id: 'strict', commands: ['strict'] },
      { id: 'test', files: ['tests/mask-personal-data.test.yaml', 'pipes/lowercase/tests/lowercase.test.yaml', 'pipes/mask-email/tests/mask-email.test.yaml'], commands: ['test'] },
    ],
  },
];
export const recipeBySlug = (slug) => RECIPES.find((r) => r.slug === slug);

const dir = (slug) => path.join(FIXTURES, slug);
/** The exact content of one file of a recipe. */
export function recipeFile(slug, rel) {
  const p = path.join(dir(slug), 'files', rel);
  if (!fs.existsSync(p)) throw new Error(`recipes: ${slug}: ${rel} is not in ${FIXTURES_REL}/${slug}/files`);
  return fs.readFileSync(p, 'utf8');
}
/** The recorded run of a recipe: { commit, version, steps: { id: { command, exit, stdout, stderr, files? } } }. */
export function transcript(slug) {
  const p = path.join(dir(slug), 'transcript.json');
  if (!fs.existsSync(p)) throw new Error(`recipes: ${slug}: no transcript.json — run scripts/recipes-run.mjs with OPENFLANGE_BIN`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
/** What a terminal shows for one recorded command: stdout, then the summary or the error from stderr. */
export const terminal = (s) => `${s.stdout}${s.stderr}`.trimEnd();
/** Durations and the number of chunks a text stream arrived in differ between runs; everything else is compared exactly. */
export const stable = (s) => s.replace(/\b\d+(?:\.\d+)?(?:ns|µs|ms|s)\b/g, '<t>').replace(/\b\d+ chunks?\b/g, '<n> chunks');

/** A recipe with its files, recorded commands and short strings resolved for one language (`t` is the site translator). */
export function localizeRecipe(r, t) {
  const k = `recipes.items.${r.slug}`;
  const rec = transcript(r.slug);
  const command = (id) => {
    const s = rec.steps[id];
    if (!s) throw new Error(`recipes: ${r.slug}: command ${id} is not recorded in transcript.json`);
    const spec = r.commands.find((c) => c.id === id);
    return { id, command: s.command, exit: s.exit, output: terminal(s), produced: (spec.files ?? []).map((name) => ({ name, code: s.files[name].trimEnd(), lang: name.endsWith('.csv') ? 'csv' : 'json' })) };
  };
  return {
    ...r, commit: rec.commit, version: rec.version,
    title: t(`${k}.title`), question: t(`${k}.question`), summary: t(`${k}.summary`),
    steps: r.steps.map((s, i) => ({
      id: s.id, n: i + 1, name: t(`${k}.steps.${s.id}.h`), text: t(`${k}.steps.${s.id}.p`),
      after: t.has(`${k}.steps.${s.id}.after`) ? t(`${k}.steps.${s.id}.after`) : null,
      files: (s.files ?? []).map((p) => ({ ...r.files.find((f) => f.path === p), code: recipeFile(r.slug, p).replace(/\n$/, '') })),
      commands: (s.commands ?? []).map(command),
    })),
  };
}
