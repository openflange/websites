### Routing by key

`key` is evaluated for every item, and the item goes to one of `partitions` outputs, `p0` … `p{n-1}`. Items with equal keys — equal as JSON values, so `1` and `1.0` are the same key — always go to the same output within a run, and the order of the items is kept on each output.

Which output a key maps to is implementation-defined in v0.1, with one exception that makes layouts portable: a key that is a non-negative integer `k` goes to `p{k mod n}`. In the drawing `partitions` is 3 and the key is the item itself, so `7` lands on `p1`.

### Connect exactly the outputs in use

The pipe declares eight optional outputs, `p0` to `p7`, and `partitions` says how many are in use:

- every output below `partitions` must be connected or explicitly discarded — otherwise the pipeline is refused with `E_UNCONNECTED`, because items routed there would be lost;
- an output at or above `partitions` must not be connected (`E_PARAM`);
- `partitions` larger than 8 is rejected (`E_PARAM`).

There is no “everything else” output: every key maps to one of the outputs in use.

### Partition or split

For a yes/no decision, [`std:split`](/std/split/) reads better: it has two named outputs, `matched` and `unmatched`. Use `std:partition` when the number of branches follows from a key.
