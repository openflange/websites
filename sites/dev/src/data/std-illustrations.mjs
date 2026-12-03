// What the illustrations on the standard-pipe pages show. Only the INPUT of each scene is written here; the output
// drawn on the page is what the reference CLI really produced for it (recorded by scripts/std-run.mjs into
// src/data/std-run.json, key `scenes`). A scene whose recording is missing or stale is not drawn.
//
// scene: { id, parameters, inputs: {port|producer: [values]}, order?: [...] }
//   `producers` (std:merge only): the names of the producers feeding the variadic input, in `from` order.
//   `order`: for a scene whose output order the specification leaves open (merge, interleave) — the one order drawn.
//            The script checks that it is a legal outcome and that the real run is one too.
const TEN = [['a', 0], ['b', 1], ['a', 2], ['a', 3], ['b', 4], ['a', 5], ['b', 6], ['b', 7], ['a', 8], ['b', 9]].map(([k, v]) => ({ k, v }));

export const ILLUSTRATIONS = {
  window: {
    layout: 'timeline',
    scenes: [
      { id: 'tumbling', parameters: { size: 4 }, inputs: { in: TEN } },
      { id: 'sliding', parameters: { size: 4, step: 2 }, inputs: { in: TEN } },
      { id: 'partitioned', parameters: { size: 2, partitionBy: "item['k']" }, inputs: { in: TEN } },
    ],
  },
  merge: {
    layout: 'lanes', producers: ['a', 'b'],
    scenes: [
      { id: 'interleave', parameters: { mode: 'interleave' }, inputs: { a: ['a1', 'a2', 'a3'], b: ['b1', 'b2'] }, order: ['a1', 'b1', 'a2', 'a3', 'b2'] },
      { id: 'concat', parameters: { mode: 'concat' }, inputs: { a: ['a1', 'a2', 'a3'], b: ['b1', 'b2'] } },
    ],
  },
  batch: { layout: 'lanes', scenes: [{ id: 'batch', parameters: { size: 2 }, inputs: { in: [1, 2, 3, 4, 5] } }] },
  unbatch: { layout: 'lanes', scenes: [{ id: 'unbatch', parameters: null, inputs: { in: [[1, 2], [], [[3], 4]] } }] },
  split: { layout: 'lanes', scenes: [{ id: 'split', parameters: { expr: 'item >= 10' }, inputs: { in: [1, 10, 5, 20] } }] },
  partition: { layout: 'lanes', scenes: [{ id: 'partition', parameters: { key: 'item', partitions: 3 }, inputs: { in: [0, 1, 2, 3, 4, 5, 7] } }] },
  distinct: { layout: 'lanes', scenes: [{ id: 'distinct', parameters: null, inputs: { in: ['a', 'b', 'a', 'c', 'b'] } }] },
};
