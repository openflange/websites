---
spec: openflange.org/pipe/v0.1
id: country-lookup-batch
version: 0.1.0
title: Country lookup through an API (Python, batch mode)
description: Adds `countryName` and `currency` to every record by calling an HTTP API once per batch of records instead of once per record.
license: Apache-2.0
keywords: [api, http, enrichment, batch, python, recipe]
maturity: experimental
scope: record
cardinality: one-to-one
batch:
  maxItems: 100     # the API accepts at most 100 codes per request
  maxWaitMs: 200    # never hold a record back for more than 200 ms
inputs:
  records:
    description: 'Records with a `country` member holding a two-letter code, e.g. {"order": 1001, "country": "GB"}.'
    schema:
      format: json-schema
      definition: {type: object, required: [country]}
outputs:
  records:
    description: The same records, in order, with `countryName` and `currency` added (both null when the API does not know the code).
    schema:
      format: json-schema
      definition:
        type: object
        required: [countryName, currency]
parameters:
  url:
    type: string
    default: "http://127.0.0.1:18089/v1/countries"
    description: 'Endpoint that accepts {"codes": [...]} and answers {"results": [...]}, one result per code, in order.'
  timeoutSeconds:
    type: integer
    default: 10
    minimum: 1
    maximum: 120
    description: Time limit for one request. A request that fails or times out fails the run; it is not retried.
implementation:
  type: script
  language: python
  path: lookup.py
permissions:
  subprocess: true
  network: ["127.0.0.1:18089"]
  remoteData: ["127.0.0.1"]
---
# Country lookup through an API (Python, batch mode)

Implements the [OpenFlange](https://openflange.org/) specification.

A Python script (standard library only) in **batch mode**: the runner writes
one JSON array of up to 100 records per line to its standard input, the script
makes **one HTTP request per line** and answers with one JSON array of the
same length.

- `network` and `remoteData`: the `country` member of every record is sent to
  the endpoint. With the default `url` that is the stand-in `fake-api.py` on
  this machine; point `url` at a real host and the data leaves the machine,
  so change both permissions with it.
- A failed request fails the run (`E_RUNTIME`). Nothing is retried and
  nothing is dropped.
