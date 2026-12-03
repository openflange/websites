---
spec: openflange.org/pipe/v0.1
id: mask-personal-data
version: 0.1.0
title: Mask e-mail addresses before export
description: Reads a customers CSV and writes only the e-mail addresses, lower-cased and with the middle of the local part masked; values that are not addresses are routed to `rejected`.
license: Apache-2.0
keywords: [email, mask, privacy, pii, csv, recipe]
maturity: experimental
scope: record
inputs:
  csv:
    kind: text
    mediaTypes: [text/csv]
    description: 'Customers with a header row that has an `email` column.'
outputs:
  masked:
    description: Lower-cased, masked addresses, one JSON string per line (valid addresses only).
  rejected:
    required: false
    description: 'Values that are not valid addresses, as {"value", "reason"}. If not connected, the first invalid value fails the run.'
parameters:
  character: {type: string, default: "*", description: Masking character (one Unicode code point).}
  preserveFirst: {type: integer, default: 1, minimum: 0, maximum: 8, description: Leading characters of the local part to keep.}
  preserveLast: {type: integer, default: 1, minimum: 0, maximum: 8, description: Trailing characters of the local part to keep.}
implementation:
  type: pipeline
  path: pipeline.yaml
---
# Mask e-mail addresses before export

Implements the [OpenFlange](https://openflange.org/) specification.

Only the `email` column leaves the file; every other column is dropped by the
`pick` node. Masking is not anonymisation: the domain and the edge characters
are preserved and can still identify a person. Permissions: none.
