### Only where the runner has Arrow

`std:arrow-to-ndjson` and [`std:ndjson-to-arrow`](/std/ndjson-to-arrow/) convert between Arrow IPC streams (`application/vnd.apache.arrow.stream`) and item streams. Both declare `requires: [arrow]`: they exist only on runners that advertise the `arrow` capability, and a runner that claims conformance to the standard library does not have to. A runner without it rejects the pipeline at validation time with `E_UNSUPPORTED`. `openflange version --capabilities` shows what a runner offers.

### What comes out

One JSON record per line, with nothing rounded on the way:

- `decimal128` and 64-bit integers are written as JSON number literals with full precision;
- timestamps become RFC 3339 strings, `date32` becomes a `YYYY-MM-DD` string;
- binary columns become base64 strings.

A value that cannot be preserved exactly, or input that is not an Arrow IPC stream at all, fails the run with `E_FORMAT`.
