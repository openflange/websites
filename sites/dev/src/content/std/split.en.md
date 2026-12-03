### Every item goes somewhere

`expr` is evaluated for every item. A truthy result sends the item, unchanged, to `matched`; anything else sends it to `unmatched`. Truthiness is Starlark's: `False`, `None`, `0`, an empty string and an empty list or dict all count as “no”. The order of the items is kept on each output.

Both outputs are **required**. Each needs a consumer, or an explicit `discard: true` — a pipeline that forgets one side does not validate, so nothing is lost by accident. An expression that fails on an item (for example `item['missing']`) fails the run with `E_RUNTIME`.

### Split, filter or partition

- One side matters: [`std:filter`](/std/filter/) keeps the matching items and drops the rest, or passes them to its optional `rejected` output.
- Two sides matter: `std:split`.
- More than two: [`std:partition`](/std/partition/) routes by key to up to eight outputs, or chain several splits. A split whose expression names the output is not part of v0.1 — ports are static.
