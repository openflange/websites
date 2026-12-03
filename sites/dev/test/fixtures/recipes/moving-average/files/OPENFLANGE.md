---
spec: openflange.org/pipe/v0.1
id: moving-average
version: 0.1.0
title: Moving average per sensor
description: The mean of the last `size` readings of every sensor, one record per full window.
license: Apache-2.0
keywords: [window, moving-average, sliding, starlark, recipe]
maturity: experimental
scope: record
requires: [windows]
inputs:
  records:
    description: 'Readings in time order: {"sensor", "t", "value"}; `value` must be a number.'
outputs:
  means:
    description: 'One record per full window: {"sensor", "from", "to", "count", "mean"}.'
parameters:
  size:
    type: integer
    default: 3
    minimum: 1
    maximum: 1000000
    description: Number of readings in a window.
implementation:
  type: pipeline
  path: pipeline.yaml
---
# Moving average per sensor

Implements the [OpenFlange](https://openflange.org/) specification.

`std:window` groups the readings of each sensor into sliding windows of
`size` records; `window-mean` turns every window frame into one record.
At most `size` readings per sensor are held in memory. Permissions: none.
