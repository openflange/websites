### Only where the runner has Arrow

`std:ndjson-to-arrow` and [`std:arrow-to-ndjson`](/std/arrow-to-ndjson/) convert between item streams and Arrow IPC streams (`application/vnd.apache.arrow.stream`). Both declare `requires: [arrow]`: they exist only on runners that advertise the `arrow` capability, and a runner that claims conformance to the standard library does not have to. A runner without it rejects the pipeline at validation time with `E_UNSUPPORTED` — it never substitutes another behaviour. `openflange version --capabilities` shows what a runner offers.

### Exact or refused

You give the target `schema` in the Arrow JSON form, `{fields: [{name, type, nullable}]}`; the pipe never infers one. A value that cannot be preserved exactly fails the run with `E_FORMAT`:

- an integer outside the range of its column type, or a decimal that does not fit the declared precision and scale;
- a `null` in a non-nullable column;
- a member the schema does not describe;
- a timestamp that is not an RFC 3339 string with the column's unit and zone;
- binary data that is not valid base64 (binary columns are base64 strings in JSON).

An unknown Arrow type in `schema` is a parameter error (`E_PARAM`), reported before the run. `batchSize` (default 1024) sets how many records go into one Arrow record batch.
