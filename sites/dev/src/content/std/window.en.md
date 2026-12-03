### What a window is

Some questions are about a group of records, not about one: *the average of the last 5 readings*, *a total for every 100 orders*, *running figures per customer*. A window is such a group — a set of items with a boundary that means something. `std:window` cuts a stream into windows by **counting records**, and hands each complete window to the next pipe as one line.

The drawing above groups the same ten items three ways. An item written `a0` is `{"k":"a","v":0}`.

### Tumbling, sliding, partitioned

- **Tumbling** — `size: 4`. Every item belongs to exactly one window: items 0–3, then 4–7. The last two items do not fill a window; they are emitted at the end of the stream as a *partial* window (dashed).
- **Sliding** — `size: 4, step: 2`. A new window starts every 2 items, so consecutive windows overlap by `size − step` = 2 items and most items appear in two windows.
- **Partitioned** — `size: 2, partitionBy: "item['k']"`. Windows are formed separately for every value of the expression. The `a` items and the `b` items are counted independently, each in its own order of arrival.

### The parameters

| Parameter | What it changes |
|---|---|
| `size` | The number of items in a full window. Required. |
| `step` | The distance between the starts of consecutive windows. The default is `size` (tumbling). It must satisfy `1 ≤ step ≤ size`; anything else is rejected with `E_PARAM`. |
| `partitionBy` | A Starlark expression over `item` and `params`. Its JSON value names the partition of an item; without it the whole stream is one partition whose value is `null`. |
| `emitPartial` | What happens to unfilled windows at the end of the stream: `true` (default) emits them, `false` discards them. |
| `maxPartitions` | The largest number of partitions the pipe holds state for (default 10000). |

Within a partition, items are numbered 0, 1, 2, … in arrival order. Window `k` covers the items numbered `k·step` to `k·step + size − 1`, and is emitted as soon as its last item arrives.

### What the next pipe receives

The output port has the kind `windows`: every line is one complete *window frame* — a small `window` object and the `items`. With `size: 3, step: 1` the input `"a" "b" "c" "d"` produces exactly these four lines:

```ndjson
{"window":{"index":0,"partition":null,"start":0,"end":2,"final":false,"partial":false},"items":["a","b","c"]}
{"window":{"index":1,"partition":null,"start":1,"end":3,"final":false,"partial":false},"items":["b","c","d"]}
{"window":{"index":2,"partition":null,"start":2,"end":3,"final":true,"partial":true},"items":["c","d"]}
{"window":{"index":3,"partition":null,"start":3,"end":3,"final":true,"partial":true},"items":["d"]}
```

`index` counts the windows of a partition from 0; `start` and `end` are the positions, within the partition, of the first and last item in the frame; `items` is never empty. A pipe that consumes windows needs only a line reader and a JSON parser. A `windows` output connects only to a `windows` input: connecting it to a pipe that expects plain records is a validation error (`E_SCHEMA`).

### The incomplete last window

When the input ends, every window that has started but not filled is emitted with the items it has, marked `partial: true` and `final: true` — partitions in order of first appearance, windows in increasing `index`. In the example above that is two frames, because with `step: 1` two windows had started. With `emitPartial: false` these windows are discarded instead, which is what a true moving average wants. Empty windows are never emitted, and there is no end marker: the stream simply ends.

### Record count, not time

`std:window` decides membership by the position of an item in its partition, never by a clock. [`std:window-processing-time`](/std/window-processing-time/) groups items by the moment the runner receives them instead; the specification calls it a draft, inherently non-deterministic, with results that cannot be reproduced. Event-time windows, watermarks and session windows are not part of v0.1.

### Memory

The pipe buffers at most `size` items per partition and holds state for at most `maxPartitions` partitions. One partition more fails the run with `E_RESOURCE`; partitions are never dropped silently. With a small `step`, the flush at the end of the stream emits up to `size / step` partial frames per partition.

### A worked pipeline

The [moving-window example](/examples/r-moving-window/) feeds the frames to an R script that answers one window at a time. This is its `pipeline.yaml`, from the [reference implementation](https://github.com/openflange/openflange-go/tree/main/examples/r-moving-window):

```yaml
spec: openflange.org/pipeline/v0.1
nodes:
  window:
    pipe: std:window
    inputs:
      in: {from: inputs.records}
    parameters:
      size: {$param: size}
      step: {$param: step}
      emitPartial: false        # only full windows: a true moving average
  mean:
    pipe: ./window-mean
    inputs:
      windows: {from: window.outputs.out}
    grants:
      subprocess: true
outputs:
  means: {from: mean.outputs.means}
```

Window framing is **proposed** in v0.1 ([RFC 0001](https://github.com/openflange/spec/blob/main/rfcs/0001-window-framing.md)): it is specified so that it can be implemented and tried, and it may still change incompatibly.
