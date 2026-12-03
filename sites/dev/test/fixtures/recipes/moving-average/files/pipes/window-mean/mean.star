# SPDX-License-Identifier: Apache-2.0
# window-mean: one record per window frame of std:window.

def process(frame, params):
    items = frame["items"]
    total = 0.0
    for r in items:
        v = r["value"]
        if type(v) not in ("int", "float"):
            fail("value must be a number, got %r" % v)
        total += v
    return {
        "sensor": frame["window"]["partition"],
        "from": items[0]["t"],
        "to": items[-1]["t"],
        "count": len(items),
        "mean": total / len(items),
    }
