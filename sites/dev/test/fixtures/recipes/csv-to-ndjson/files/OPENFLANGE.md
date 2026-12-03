---
spec: openflange.org/pipe/v0.1
id: csv-to-ndjson
version: 0.1.0
title: CSV to cleaned NDJSON
description: Reads a contacts CSV, trims and normalises every row, validates it and writes typed records as NDJSON; rows that fail validation are routed to `rejected`.
license: Apache-2.0
keywords: [csv, ndjson, clean, validate, recipe]
maturity: experimental
scope: record
inputs:
  csv:
    kind: text
    mediaTypes: [text/csv]
    description: 'Contacts with a header row: id,name,email,age,newsletter.'
outputs:
  records:
    description: 'One record per valid row: {"id": integer, "name", "email", "age": integer or null, "newsletter": boolean}.'
  rejected:
    required: false
    description: 'Rows that fail validation, as {"item", "errors"}. If not connected, the first invalid row fails the run.'
implementation:
  type: pipeline
  path: pipeline.yaml
---
# CSV to cleaned NDJSON

Implements the [OpenFlange](https://openflange.org/) specification.

CSV in, NDJSON out: decode, clean, validate, cast. Every node is a standard
pipe and runs in-process, one row at a time; no permissions are needed.
