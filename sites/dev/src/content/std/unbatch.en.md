### One level, in order

Every element of every array item becomes an item of its own, in order. Only one level is flattened: in the drawing the inner array `[3]` comes out as it is. An empty array emits nothing, and an item that is not a JSON array fails the run.

`std:unbatch` is the inverse of [`std:batch`](/std/batch/), and it is just as useful after any pipe that answers with one array per call. It works on plain arrays only: the frames of a `windows` stream are objects, not arrays, and a `windows` output does not connect to this pipe's `records` input.
