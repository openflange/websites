### Valid one way, invalid the other

Every item is checked against the JSON Schema (dialect 2020-12) given in `schema`. A valid item is emitted unchanged on `valid`. What happens to an invalid one depends on whether you connected `rejected`:

- **`rejected` connected** — the item arrives there wrapped together with the reasons, and the run goes on:

  ```json
  {"item": <original>, "errors": [{"path": <JSON Pointer>, "message": <text>}, ...]}
  ```

- **`rejected` not connected** — the first invalid item fails the run. Invalid data is never dropped silently.

In the example above the schema requires an integer `age` of at least 0: `{"age":3}` continues on `valid`, while `{"age":-1}` and `{"name":"x"}` are rejected. The test checks their number and shape rather than the literal error texts.

### Details that matter

- A `schema` that is not itself a valid JSON Schema is a parameter error (`E_PARAM`), reported before the run.
- `format` keywords are annotations in v0.1 and never cause a rejection.
- The pipe checks and routes; it does not change items. To convert types use [`std:cast`](/std/cast/), which wraps its rejects in the same `{item, errors}` form.
