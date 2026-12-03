### Two producers, one input

An input normally has exactly one producer. When two branches should continue as one stream, the pipeline says so with a `std:merge` node whose input lists the producers:

```yaml
nodes:
  both:
    pipe: std:merge
    inputs:
      in: {from: [first.outputs.out, second.outputs.out]}
    parameters: {mode: concat}
```

Mapping several producers to an ordinary input is an invalid pipeline; `in` of `std:merge` is a *variadic* input, which is why the pipe needs a runner with the `variadic` capability. Items pass through unchanged.

### Interleave or concat

- **`mode: interleave`** (default). Items are forwarded as they arrive, and every producer is read concurrently, so a slow producer never blocks the others. The order of the items **of each producer** is kept. How the producers mix is unspecified and may differ between runs — the drawing shows one possible outcome.
- **`mode: concat`**. Everything from the first listed producer, then everything from the second, and so on. The output is deterministic.

### The price of concat

With `concat`, a later producer is not read until the earlier ones have ended; it is held back by backpressure. That is harmless for independent sources. It can stall when one upstream node feeds both a later `concat` input and, through a path that blocks, an earlier input of the same merge: holding back the later branch eventually holds back the shared producer, and the earlier input never ends. The specification requires a runner to notice that every node is blocked and to fail the run with `E_RESOURCE` rather than hang.

Rule of thumb from the manifest: `concat` for independent sources, `interleave` for branches of a common upstream.
