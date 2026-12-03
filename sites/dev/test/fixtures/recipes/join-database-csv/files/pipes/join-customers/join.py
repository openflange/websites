#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""join-customers: left join of the input stream with the result of a SQL query (SQLite).

NDJSON records in, NDJSON records out, one per input record, in order.
"""
import json
import os
import sqlite3
import sys

with open(os.environ["OPENFLANGE_CONFIG"], encoding="utf-8") as f:
    PARAMS = json.load(f)["parameters"]


def load():
    """Runs the query once; returns {key: row} keyed by the first column."""
    path = os.path.abspath(PARAMS["database"])
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)  # read-only: a missing file is an error, not a new database
    db.row_factory = sqlite3.Row
    try:
        return {row[0]: dict(row) for row in db.execute(PARAMS["query"])}
    finally:
        db.close()


def main() -> int:
    try:
        rows = load()
    except sqlite3.Error as error:
        print(f"join-customers: {error}", file=sys.stderr)
        return 1
    key, member = PARAMS["on"], PARAMS["as"]
    for n, line in enumerate(sys.stdin, 1):
        record = json.loads(line)
        if not isinstance(record, dict) or key not in record:
            print(f"join-customers: item {n} has no member {key!r}", file=sys.stderr)
            return 1
        record[member] = rows.get(record[key])
        sys.stdout.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n")
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except BrokenPipeError:
        sys.exit(0)
