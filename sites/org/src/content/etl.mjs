// Code shown on /etl/. Nothing here is prose: the surrounding text is in src/i18n/*.json under `etl`.
//
// The three manifest excerpts are copied line for line from the standard library in the spec repository
// (std/0.1/<name>/OPENFLANGE.md); test/etl.test.mjs fails when a line no longer exists in the real file.
// Each excerpt keeps the keys that make up the declared contract (id, licence, ports, parameters) and leaves
// out title, description, maturity and implementation.

export const STAGES = [
  {
    key: 'extract',
    name: 'file-source',
    also: ['csv-decode', 'http-source'],
    excerpt: `id: file-source
license: Apache-2.0
outputs:
  out: {kind: records}
parameters:
  path: {type: string, required: true}`,
  },
  {
    key: 'transform',
    name: 'cast',
    also: ['filter', 'validate-schema'],
    excerpt: `id: cast
license: Apache-2.0
inputs:
  in: {kind: records}
outputs:
  out: {kind: records}
  rejected: {kind: records, required: false, description: "Items with un-castable members, wrapped as {item, errors}."}
parameters:
  fields: {type: object, required: true, description: "Map of member name to string|integer|number|boolean."}
  onError: {type: string, enum: [fail, reject], default: fail}`,
  },
  {
    key: 'load',
    name: 'file-sink',
    also: ['csv-encode', 'stdout'],
    excerpt: `id: file-sink
license: Apache-2.0
inputs:
  in: {kind: records}
parameters:
  path: {type: string, required: true}
  append: {type: boolean, default: false}`,
  },
];

export const manifestPath = (name) => `std/0.1/${name}/OPENFLANGE.md`;

// An illustration written for the page (there is no published example with this shape). It uses standard
// pipes only and follows the pipeline specification v0.1: consumer-side `from` mappings, per-node grants,
// an optional output exposed as a pipeline output. Checked with the reference runner from source:
// `openflange validate ./pipeline.yaml` -> "valid: ./pipeline.yaml (4 nodes, 4 edges)".
export const ETL_PIPELINE = `spec: openflange.org/pipeline/v0.1
nodes:
  extract:
    pipe: std:file-source
    parameters:
      path: ./data/orders.ndjson
    grants:
      filesystem: {read: ["./data"]}
  typed:
    pipe: std:cast
    inputs:
      in: {from: extract.outputs.out}
    parameters:
      fields: {quantity: integer, amount: number}
  checked:
    pipe: std:validate-schema
    inputs:
      in: {from: typed.outputs.out}
    parameters:
      schema:
        type: object
        required: [id, amount]
  load:
    pipe: std:file-sink
    inputs:
      in: {from: checked.outputs.valid}
    parameters:
      path: ./out/orders.ndjson
    grants:
      filesystem: {write: ["./out"]}
outputs:
  rejected: {from: checked.outputs.rejected}`;

// Run with the reference runner built from source; the comment is the record it printed.
export const CAST_COMMAND = `printf '%s\\n' '{"id":1,"amount":"19.90"}' \\
  | openflange run std:cast --param 'fields={"amount":"number"}'
# {"id":1,"amount":19.90}`;

export const CAST_SERVE = `openflange serve std:cast
# POST …/sessions, POST input, GET output`;

// Specifications an ETL block or pipeline touches, in reading order.
export const SPEC_NAMES = ['pipe', 'pipeline', 'std', 'test', 'lock'];
