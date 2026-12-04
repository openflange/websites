// Structure of the fact pages: /compare/, /faq/ and /glossary/. Nothing here is prose: the text is in
// src/i18n/*.json under `compare`, `faq` and `glossary`; this module keeps ids, link targets and code.

/** Date the claims about other tools were last checked against the sources below. Change it only after re-reading them. */
export const REVIEWED = '2026-12-03';
export const ISSUES_URL = 'https://github.com/openflange/spec/issues';

// Tools compared on /compare/. `sources` are pages of each project's own documentation (or its specification):
// every statement the page makes about a tool is taken from them. Titles are the documents' own (English).
export const TOOLS = [
  {
    key: 'airflow',
    name: 'Apache Airflow',
    sources: [
      { title: 'What is Airflow?', href: 'https://airflow.apache.org/docs/apache-airflow/stable/index.html' },
      { title: 'Architecture Overview', href: 'https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/overview.html' },
      { title: 'BashOperator', href: 'https://airflow.apache.org/docs/apache-airflow-providers-standard/stable/operators/bash.html' },
    ],
  },
  {
    key: 'dbt',
    name: 'dbt',
    sources: [
      { title: 'What is dbt?', href: 'https://docs.getdbt.com/docs/introduction' },
      { title: 'SQL models', href: 'https://docs.getdbt.com/docs/build/sql-models' },
      { title: 'About documentation', href: 'https://docs.getdbt.com/docs/build/documentation' },
      { title: 'Add data tests to your DAG', href: 'https://docs.getdbt.com/docs/build/data-tests' },
    ],
  },
  {
    key: 'unix',
    name: 'Unix pipes',
    sources: [
      { title: 'POSIX Shell Command Language, 2.9.2 Pipelines', href: 'https://pubs.opengroup.org/onlinepubs/9699919799/utilities/V3_chap02.html#tag_18_09_02' },
      { title: 'GNU Bash Reference Manual, 3.2.3 Pipelines', href: 'https://www.gnu.org/software/bash/manual/html_node/Pipelines.html' },
    ],
  },
  {
    key: 'singer',
    name: 'Singer',
    sources: [
      { title: 'Singer: getting started', href: 'https://github.com/singer-io/getting-started' },
      { title: 'Singer Specification', href: 'https://github.com/singer-io/getting-started/blob/master/docs/SPEC.md' },
    ],
  },
  {
    key: 'airbyte',
    name: 'Airbyte',
    sources: [
      { title: 'Airbyte documentation', href: 'https://docs.airbyte.com/' },
      { title: 'Connectors', href: 'https://docs.airbyte.com/integrations/' },
      { title: 'Core concepts', href: 'https://docs.airbyte.com/platform/using-airbyte/core-concepts/' },
      { title: 'Airbyte Protocol', href: 'https://docs.airbyte.com/platform/understanding-airbyte/airbyte-protocol' },
    ],
  },
  {
    key: 'beam',
    name: 'Apache Beam',
    sources: [
      { title: 'Apache Beam Overview', href: 'https://beam.apache.org/get-started/beam-overview/' },
      { title: 'Basics of the Beam model', href: 'https://beam.apache.org/documentation/basics/' },
      { title: 'Beam Capability Matrix', href: 'https://beam.apache.org/documentation/runners/capability-matrix/' },
      { title: 'Apache Flink Runner', href: 'https://beam.apache.org/documentation/runners/flink/' },
      { title: 'Exactly-once in Dataflow', href: 'https://cloud.google.com/dataflow/docs/concepts/exactly-once' },
    ],
  },
];

// Commands shown on /compare/. Each was run with the reference runner built from source
// (github.com/openflange/openflange-go, commit e4c6855ba2c6); the lines after `$ …` are its standard output.
// test/fixtures/facts/*.txt hold the same transcripts; test/facts.test.mjs compares them byte for byte and
// re-runs them when OPENFLANGE_BIN is set.
export const UNIX_TRANSCRIPT = `$ printf '%s\\n' '{"n":3}' '{"n":1}' '{"n":2}' | openflange run std:filter --param 'expr=item["n"] > 1' | sort
{"n":2}
{"n":3}`;

export const SINGER_TRANSCRIPT = `$ printf '%s\\n' '{"type":"SCHEMA","stream":"users","schema":{"type":"object"},"key_properties":["id"]}' '{"type":"RECORD","stream":"users","record":{"id":1,"name":"Ada"}}' '{"type":"STATE","value":{"users":1}}' | openflange run std:filter --param 'expr=item["type"] == "RECORD"' | openflange run std:map --param 'expr=item["record"]'
{"id":1,"name":"Ada"}`;

export const TRANSCRIPTS = { unix: UNIX_TRANSCRIPT, singer: SINGER_TRANSCRIPT };
export const INSTALL = 'go install github.com/openflange/openflange-go/cmd/openflange@v0.0.2';

// Questions on /faq/, in page order. Text: faq.items.<key>.{q, a}.
export const FAQ = ['what', 'ready', 'install', 'terms', 'different', 'scheduler', 'languages', 'registry', 'licence', 'who', 'agents'];

// Terms on /glossary/, in page order. `id` is the stable anchor (the English term, kebab-case) in every language;
// `href` is the section of the specification (or project document) that defines the term.
// Text: glossary.terms.<key>.{term, def}.
// `doc` is the specification (or root document) and `sec` its section number, for the visible link label.
const ref = (doc, sec, hash) => ({ doc, sec, href: `/${doc}/v0.1/#${hash}` });
export const TERMS = [
  { key: 'pipe', id: 'pipe', ...ref('pipe', '2', '2-terminology') },
  { key: 'source', id: 'source', ...ref('pipe', '2', '2-terminology') },
  { key: 'sink', id: 'sink', ...ref('pipe', '2', '2-terminology') },
  { key: 'pipeline', id: 'pipeline', ...ref('pipe', '2', '2-terminology') },
  { key: 'node', id: 'node', ...ref('pipe', '2', '2-terminology') },
  { key: 'port', id: 'port', ...ref('pipe', '6', '6-ports') },
  { key: 'kind', id: 'kind', ...ref('pipe', '6.1', '61-kind') },
  { key: 'stream', id: 'stream', ...ref('pipeline', '7', '7-streams') },
  { key: 'item', id: 'item', ...ref('pipeline', '2.1', '21-terminology') },
  { key: 'parameter', id: 'parameter', ...ref('pipe', '7', '7-parameters') },
  { key: 'manifest', id: 'manifest', ...ref('pipe', '4.1', '41-file') },
  { key: 'implementation', id: 'implementation', ...ref('pipe', '8', '8-implementations') },
  { key: 'scope', id: 'scope', ...ref('pipe', '5.3', '53-processing-scope') },
  { key: 'permissions', id: 'permissions', ...ref('pipe', '10.1', '101-model') },
  { key: 'package', id: 'package', ...ref('pipe', '11', '11-packages-and-discovery') },
  { key: 'runner', id: 'runner', ...ref('pipe', '1.1', '11-conventions') },
  { key: 'adapter', id: 'adapter', ...ref('pipeline', '2.1', '21-terminology') },
  { key: 'run', id: 'run', ...ref('pipe', '2', '2-terminology') },
  { key: 'reference', id: 'reference', ...ref('pipeline', '4', '4-references') },
  { key: 'plan', id: 'execution-plan', ...ref('pipeline', '6.5', '65-execution-plan') },
  { key: 'backpressure', id: 'backpressure', ...ref('pipeline', '8.2', '82-buffers-and-backpressure') },
  { key: 'broadcast', id: 'broadcast', ...ref('pipeline', '8.3', '83-broadcast') },
  { key: 'report', id: 'run-report', ...ref('pipeline', '10', '10-run-report') },
  { key: 'window', id: 'window', ...ref('pipeline', '9', '9-window-framing-proposed') },
  { key: 'batchMode', id: 'batch-mode', ...ref('pipe', '5.7', '57-batch-mode') },
  { key: 'standardPipe', id: 'standard-pipe', ...ref('std', '1.3', '13-terminology') },
  { key: 'registry', id: 'registry', ...ref('registry', '2', '2-terminology-and-maturity') },
  { key: 'publisher', id: 'publisher', ...ref('registry', '2', '2-terminology-and-maturity') },
  { key: 'lockfile', id: 'lockfile', ...ref('lock', '1', '1-introduction') },
  { key: 'lockedRun', id: 'locked-run', ...ref('lock', '2', '2-terminology-and-maturity') },
  { key: 'test', id: 'portable-test', ...ref('test', '1', '1-introduction') },
  { key: 'session', id: 'session', ...ref('http', '2', '2-terminology-and-maturity') },
  { key: 'conformance', id: 'conformance', doc: 'governance', sec: null, href: '/governance/#conformance-claims' },
  { key: 'maturity', id: 'maturity', ...ref('pipe', '3', '3-feature-maturity') },
  { key: 'proposed', id: 'proposed', ...ref('pipe', '3', '3-feature-maturity') },
  { key: 'experimental', id: 'experimental', ...ref('pipe', '3', '3-feature-maturity') },
  { key: 'stable', id: 'stable', ...ref('pipe', '3', '3-feature-maturity') },
  { key: 'deprecated', id: 'deprecated', ...ref('pipe', '3', '3-feature-maturity') },
  { key: 'workflow', id: 'workflow', ...ref('pipe', '2', '2-terminology') },
];
