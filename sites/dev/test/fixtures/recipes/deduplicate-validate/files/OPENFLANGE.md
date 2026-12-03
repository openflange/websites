---
spec: openflange.org/pipe/v0.1
id: deduplicate-validate
version: 0.1.0
title: Deduplicate and validate records
description: Keeps the first record for every e-mail address, then routes each record by validity against a JSON Schema.
license: Apache-2.0
keywords: [deduplicate, distinct, validate, json-schema, recipe]
maturity: experimental
scope: record
inputs:
  records:
    description: 'Sign-up records: {"email", "plan", "seats"}; `email` must be a string.'
outputs:
  valid:
    description: The first record for every e-mail address that matches the schema, in input order, with the e-mail lower-cased.
  rejected:
    required: false
    description: 'Records that do not match the schema, as {"item", "errors"}. If not connected, the first invalid record fails the run.'
parameters:
  maxKeys:
    type: integer
    default: 1000000
    minimum: 1
    description: Upper bound on the number of distinct e-mail addresses remembered; one more fails the run with E_RESOURCE.
implementation:
  type: pipeline
  path: pipeline.yaml
---
# Deduplicate and validate records

Implements the [OpenFlange](https://openflange.org/) specification.

Normalise the key, keep the first record per key, validate what is left.
Every node is a standard pipe and runs in-process; no permissions are needed.
Memory grows with the number of distinct keys, up to `maxKeys`.
