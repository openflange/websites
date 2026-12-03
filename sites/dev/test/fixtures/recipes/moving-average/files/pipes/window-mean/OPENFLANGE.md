---
spec: openflange.org/pipe/v0.1
id: window-mean
version: 0.1.0
title: Window mean (Starlark)
description: The mean of the `value` member of each window frame, with the time of its first and last item.
license: Apache-2.0
keywords: [statistics, window, mean, starlark, recipe]
maturity: experimental
scope: window
requires: [windows]
cardinality: one-to-one
deterministic: true
inputs:
  windows:
    kind: windows
    description: 'Window frames whose items are records with a numeric `value` and a `t` member.'
outputs:
  means:
    description: 'One record per window: {"sensor", "from", "to", "count", "mean"}; `sensor` is the partition of the window.'
implementation:
  type: script
  language: starlark
  path: mean.star
---
# Window mean (Starlark)

Implements the [OpenFlange](https://openflange.org/) specification.

One window frame in, one record out. Runs in-process; no permissions.
A frame whose items lack a numeric `value` fails the run (`E_RUNTIME`).
