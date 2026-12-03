### A draft, on purpose

[`std:window`](/std/window/) counts records, so its windows depend only on the order of the items. This pipe uses the clock of the runner instead: a window closes `durationMs` milliseconds after its first item arrived, or at the end of the stream. Which items share a window therefore depends on when they happened to arrive. The specification says so plainly — the pipe is inherently non-deterministic, its results are not reproducible, and its contract may change or be removed without a deprecation period. It exists so that window framing can be exercised with time-driven boundaries.

### What the draft specifies

- There is a single partition, `null`. `index` counts emitted windows from 0; `start` and `end` are the positions in the stream of the first and last item in the frame.
- A window closed by the timer has `partial: false` and `final: false`. The window flushed at the end of the stream has `partial: true` and `final: true`.
- No frame is emitted for a time span in which no item arrived.
- An open window buffers at most `maxItems` items (default 100000). Reaching the bound closes the window early, as a full window.

The frames have the same shape as those of `std:window`; the [window guide](/std/window/#what-the-next-pipe-receives) describes them. Event-time windows, watermarks, allowed lateness and session windows are deferred and not part of v0.1.
