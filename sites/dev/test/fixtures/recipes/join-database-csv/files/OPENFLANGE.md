---
spec: openflange.org/pipe/v0.1
id: join-database-csv
version: 0.1.0
title: Join a database query with a CSV
description: Reads an orders CSV and adds to every order the customer row returned by a SQL query on a SQLite database; orders without a matching customer are routed to `unmatched`.
license: Apache-2.0
keywords: [join, csv, sql, sqlite, lookup, recipe]
maturity: experimental
scope: record
inputs:
  csv:
    kind: text
    mediaTypes: [text/csv]
    description: 'Orders with a header row: order_id,customer_id,amount_cents.'
outputs:
  joined:
    description: 'Orders with a matching active customer: {"order_id", "customer_id", "amount_cents", "customer": {"id", "name", "segment"}}.'
  unmatched:
    required: false
    description: Orders whose customer the query did not return, with "customer" null. If not connected they are dropped.
implementation:
  type: pipeline
  path: pipeline.yaml
permissions:
  subprocess: true
  filesystem:
    read: ["pipes/join-customers/crm.db"]
---
# Join a database query with a CSV

Implements the [OpenFlange](https://openflange.org/) specification.

The CSV is streamed; the query result is loaded once and held in memory by
the `join` node. Needs `python3` and the database file
`pipes/join-customers/crm.db` (`python3 make-db.py` creates it).
