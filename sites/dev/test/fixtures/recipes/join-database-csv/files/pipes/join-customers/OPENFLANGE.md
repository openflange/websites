---
spec: openflange.org/pipe/v0.1
id: join-customers
version: 0.1.0
title: Join with a database query (Python, SQLite)
description: Adds the columns of a SQL query result to every record whose key matches; records without a match get `null`.
license: Apache-2.0
keywords: [join, lookup, sql, sqlite, python, recipe]
maturity: experimental
scope: record
cardinality: one-to-one
inputs:
  records:
    description: 'Records with the member named by `on`, e.g. {"order_id": 1001, "customer_id": 1}.'
outputs:
  records:
    description: The same records, in order, with the member `as` added - the matching row of the query as an object, or null.
parameters:
  database:
    type: string
    default: crm.db
    description: Path of the SQLite database file, absolute or relative to this pipe's directory. Opened read-only.
  query:
    type: string
    default: "SELECT id, name, segment FROM customers WHERE active = 1"
    description: The query. Its first column is the join key; its whole result is held in memory.
  on:
    type: string
    default: customer_id
    description: Member of the input record that is compared with the first column of the query.
  as:
    type: string
    default: customer
    description: Member that receives the matching row.
implementation:
  type: script
  language: python
  path: join.py
permissions:
  subprocess: true
  filesystem:
    read: ["crm.db"]
---
# Join with a database query (Python, SQLite)

Implements the [OpenFlange](https://openflange.org/) specification.

A left join of a stream with a query result (a hash join): the query runs
once, before the first record, and its rows are kept in a dictionary by their
first column; the stream is then read one record at a time.

- **The query result is held in memory**, the stream is not. Put the small
  side in the database.
- Keys are compared as SQLite returns them: cast the stream's key first
  (`std:cast`) so that `1` meets `1`, not `"1"`.
- If the query returns the same key twice, the last row wins.
- Permissions: `subprocess` (it starts `python3`) and `filesystem.read` for
  `crm.db` in this directory - a manifest can only name paths inside its own
  package. Python standard library only; no network.
