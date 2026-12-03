#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""country-lookup-batch: one HTTP request per batch of records.

Batch mode, delivery `lines`: every line on stdin is a JSON array of records
(a batch); every line on stdout is the JSON array of the results, same length,
same order.
"""
import json
import os
import sys
import urllib.request

with open(os.environ["OPENFLANGE_CONFIG"], encoding="utf-8") as f:
    PARAMS = json.load(f)["parameters"]


def lookup(codes):
    """One request for the whole batch: {"codes": [...]} -> {"results": [...]}."""
    request = urllib.request.Request(
        PARAMS["url"], data=json.dumps({"codes": codes}).encode(), method="POST",
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=PARAMS["timeoutSeconds"]) as response:
        results = json.load(response)["results"]
    if len(results) != len(codes):
        raise ValueError(f"the API answered {len(results)} results for {len(codes)} codes")
    return results


for line in sys.stdin:
    batch = json.loads(line)
    try:
        results = lookup([record.get("country") for record in batch])
    except (OSError, ValueError, KeyError) as error:
        print(f"country-lookup-batch: request failed: {error}", file=sys.stderr)
        sys.exit(1)
    out = [{**record, "countryName": result["name"], "currency": result["currency"]} for record, result in zip(batch, results)]
    sys.stdout.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    sys.stdout.write("\n")
    sys.stdout.flush()  # one answer per batch: the runner waits for it
