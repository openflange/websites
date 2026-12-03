// The /etl/ walkthrough: structure only. Prose is in the site dictionary under `etl`.
// The example is examples/etl-csv/ of openflange-go (release v0.0.1); a byte-identical snapshot is vendored in
// sites/dev/vendor/etl-csv/. Its files and the real output of every command below are recorded in src/data/etl.json by
// scripts/etl-run.mjs, so the site build needs neither Go nor the binary. test/etl.test.mjs checks that the record is
// byte-identical to the files and, when OPENFLANGE_BIN is set, re-runs the commands.
import record from '../data/etl.json' with { type: 'json' };

export const ETL_EXAMPLE_DIR = 'vendor/etl-csv'; // relative to sites/dev
export const ETL_EXAMPLE_PATH = 'examples/etl-csv';
export const ETL_EXAMPLE_URL = 'https://github.com/openflange/openflange-go/tree/v0.0.1/examples/etl-csv';
export const GO_REPO = 'https://github.com/openflange/openflange-go';
export const RFC_BATCH = 'https://github.com/openflange/spec/blob/main/rfcs/0003-batch-mode.md';

// Every file of the example, in reading order. `show: false` files are recorded and checked but not printed on the page.
export const FILES = [
  { path: 'orders.csv', lang: 'csv' },
  { path: 'pipeline.yaml', lang: 'yaml' },
  { path: 'OPENFLANGE.md', lang: 'markdown' },
  { path: 'pipes/total-per-group/OPENFLANGE.md', lang: 'markdown' },
  { path: 'pipes/total-per-group/total.star', lang: 'python' },
  { path: 'tests/orders-etl.test.yaml', lang: 'yaml' },
  { path: 'pipes/total-per-group/tests/total-per-group.test.yaml', lang: 'yaml' },
  { path: 'openflange.yaml', lang: 'yaml' },
  { path: 'openflange.lock.yaml', lang: 'yaml' },
  { path: '.gitignore', lang: 'text', show: false },
  { path: 'README.md', lang: 'markdown', show: false },
];

// The commands, run in this order with /bin/sh in a fresh copy of the example directory (without the lockfile, which
// `resolve` writes). `files` are read back after the command; `exit` is the expected exit status.
export const STEPS = [
  { id: 'validate', command: 'openflange validate .', exit: 0 },
  { id: 'run', command: 'openflange run . --input csv=orders.csv --output totals=totals.csv --output rejected=rejected.ndjson', exit: 0, files: ['totals.csv', 'rejected.ndjson'] },
  { id: 'strict', command: 'openflange run . --input csv=orders.csv', exit: 1 },
  { id: 'resolve', command: 'openflange resolve', exit: 0, files: ['openflange.lock.yaml'] },
  { id: 'locked', command: 'openflange run . --locked --input csv=orders.csv --output totals=- --output rejected=rejected.ndjson', exit: 0 },
  { id: 'test', command: 'openflange test . ./pipes/total-per-group', exit: 0 },
  // Last, because it changes a file: an edited pipe no longer matches the lockfile.
  { id: 'edit', command: "printf '# edited\\n' >> pipes/total-per-group/total.star", exit: 0 },
  { id: 'drift', command: 'openflange run . --locked --input csv=orders.csv --output totals=- --output rejected=rejected.ndjson', exit: 2 },
];

export const RECORD = record;
export const file = (p) => { const c = record.files[p]; if (c == null) throw new Error(`etl: ${p} is not recorded in src/data/etl.json`); return c; };
export const step = (id) => { const s = record.steps[id]; if (!s) throw new Error(`etl: step ${id} is not recorded in src/data/etl.json`); return s; };
/** Durations differ between runs ("completed in 93ms"); everything else is compared exactly. */
export const stable = (s) => s.replace(/\b\d+(?:\.\d+)?(?:ns|µs|ms|s)\b/g, '<t>');

// Standard pipes used by pipeline.yaml, in node order: node id -> std pipe name.
export const STD_NODES = [['decode', 'csv-decode'], ['clean', 'map'], ['check', 'validate-schema'], ['typed', 'cast'], ['paid', 'filter'], ['group', 'window'], ['encode', 'csv-encode']];

// Illustrations of calling the CLI from a scheduler. Not part of the example and not run by the tests.
export const INSTALL = 'go install github.com/openflange/openflange-go/cmd/openflange@v0.0.1';
export const CRON = `# crontab -e: every night at 02:15. A crontab entry is one line.
PATH=/usr/local/bin:/usr/bin:/bin:/home/etl/go/bin
ETL=/srv/orders-etl
OUT=/data/out
15 2 * * * cd $ETL && openflange run . --locked --input csv=/data/in/orders.csv --output totals=$OUT/totals.csv --output rejected=$OUT/rejected.ndjson >> /var/log/orders-etl.log 2>&1`;
export const ACTIONS = `name: orders-etl
on:
  schedule: [{cron: "15 2 * * *"}]
  workflow_dispatch:
jobs:
  run:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with: {go-version: stable}
      - run: ${INSTALL}
      - run: openflange test . ./pipes/total-per-group
      - run: openflange run . --locked --input csv=orders.csv --output totals=totals.csv --output rejected=rejected.ndjson
      - uses: actions/upload-artifact@v4
        with:
          name: orders-etl
          path: |
            totals.csv
            rejected.ndjson`;
