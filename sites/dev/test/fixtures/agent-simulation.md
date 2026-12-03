# Agent simulation of /agents.md — manual record, 2026-12-03

This is the record of a **manual simulation**, run once by hand on 2026-12-03. It is **not an automated test**: nothing
re-runs it, and `test/agents.test.mjs` only checks that this file exists and keeps its labels. Its purpose is to show
whether a model that knows nothing about OpenFlange can build a working ETL job from `/llms.txt` and `/agents.md` alone.

## Method

- Five fresh general-purpose sub-agents (Claude), one per prompt, with no shared context.
- Each was given the built `llms.txt` and `agents.md` (the build of this date, before the fixes listed below) and told
  to use nothing else: no web, no other documentation, no source code.
- Each worked in an empty directory with the `openflange` binary built from openflange-go commit
  `5ce42fa5fc05ca659f705f9c747b15c1ec6a6f05` (`openflange 0.1.0 (go1.27.1 linux/amd64)`).
- Each had to stop when `openflange validate`, `openflange test` and `openflange run` succeeded and the output was
  right, and report every invocation, every failure and every fact it had to guess.

Deviations from the plan, stated plainly:

- The two documents were handed over as files to read, not pasted into the prompt. The information is the same.
- Prompt 5 asked for a `counts.json`; the agent produced it with `jq` from the runner's `--report` file, so one tool
  besides `openflange` was used there.
- No agent ran `openflange resolve` or `run --locked`: the stop condition did not ask for it. The lock step of the
  guide was not exercised by the simulation (it is exercised by the recorded transcripts).
- "Attempts" counts `validate`/`test`/`run` invocations until all three had passed.
- All five prompts succeeded, so no prompt was re-run. The fixes below were made afterwards and each fact was checked
  with the CLI, but **the revised text has not been simulated again**.
- Five runs with one model family are an indication, not a measurement.

## Prompt 1

The request as given, with its sample input:

> "Build me an ad-hoc ETL that reads orders.csv, drops the invalid rows (amount must be a positive number, currency must be a 3-letter upper-case code, order_id must not be empty) and writes the good rows to a file orders.ndjson, with amount as a JSON number, not a string. Use OpenFlange."
>
> Sample input to create as orders.csv (exactly these lines):
> order_id,customer_email,amount,currency
> 1001,ada@example.com,19.99,EUR
> 1002,bob@example.org,-5,EUR
> 1003,carol@example.net,abc,USD
> ,dan@example.com,7,USD
> 1005,eve@example.com,120,usd
> 1006,frank@example.com,42,GBP
>
> Expected good rows: 1001 and 1006.

- Outcome: success. 3 invocations (validate, test, run), 0 failed. No `help` or `inspect`.
- Stumbled: nowhere. Guessed correctly: that `discard: true` works on the optional `rejected` output; how to express
  "positive number" on CSV text (cast, then filter).
- Gaps it reported: no recipe for dropping rejects on purpose; regex dialect of `pattern` not stated; empty CSV cell
  not described; no `std:cast` to `number` example; member order of output records not stated; string predicates
  (`isdigit`, `isupper`) not listed; an unfilled `{project}` placeholder in the text (a bug of the page).

## Prompt 2

The request as given, with its sample input:

> "Build me an ad-hoc ETL with OpenFlange: users.ndjson has duplicate records. Deduplicate by `id` (keep the first occurrence), then validate every remaining record against this JSON Schema: an object with required `id` (integer >= 1), `email` (string containing exactly one @, no spaces) and `plan` (one of free, pro, team); optional `seats` (integer 1..500). Write valid records to users.valid.ndjson and invalid ones, with the reason, to users.invalid.ndjson."
>
> Sample input to create as users.ndjson (exactly these lines):
> {"id":1,"email":"ada@example.com","plan":"pro","seats":3}
> {"id":2,"email":"bob@example.org","plan":"free"}
> {"id":1,"email":"ada+dup@example.com","plan":"team"}
> {"id":3,"email":"carol.example.net","plan":"pro"}
> {"id":4,"email":"dan@example.com","plan":"enterprise"}
> {"id":2,"email":"bob@example.org","plan":"free"}
> {"id":5,"email":"eve@example.com","plan":"team","seats":0}
> {"id":6,"email":"frank@example.com","plan":"team","seats":12}
>
> Expected: valid ids 1, 2, 6 (the first records with those ids); invalid ids 3, 4, 5.

- Outcome: success. 3 invocations, 0 failed. No `help` or `inspect`.
- Stumbled: nowhere. Asserted the invalid output with `count` and `schema` because the error messages of `enum` and
  `minimum` are not shown in the guide.
- Gaps it reported: `std:distinct` with a missing key member and without `fields`; whether `count` and `schema` can be
  combined; no manifest example with a plain `records` input.

## Prompt 3

The request as given, with its sample input:

> "Build me an ad-hoc ETL with OpenFlange that masks e-mail addresses before we export customers.csv to a partner: keep the first character of the local part and the whole domain, replace the rest of the local part with three asterisks (alice@example.com -> a***@example.com). Lower-case the address first. Rows whose email is not an address (no @) must not be exported; put them in a separate file so we can look at them. The export must be CSV again, same columns: id,name,email,country."
>
> Sample input to create as customers.csv (exactly these lines):
> id,name,email,country
> 1,Alice Smith,Alice@Example.com,GB
> 2,Bob Jones,bob.jones@example.org,US
> 3,Carol White,carol-at-example.net,DE
> 4,"Dan ""DJ"" Brown",D@example.com,FR
> 5,Eve Black,,US
>
> Expected export (export.csv):
> id,name,email,country
> 1,Alice Smith,a***@example.com,GB
> 2,Bob Jones,b***@example.org,US
> 4,"Dan ""DJ"" Brown",d***@example.com,FR
> Rows 3 and 5 go to the separate file (any reasonable format).

- Outcome: success. 3 invocations, 0 failed. No `help` or `inspect`. It ran one extra `openflange test` on purpose with
  a wrong expectation (exit 1) to learn whether its guessed `text:` assertion is really compared.
- Stumbled: missing fact — how to assert a `text` output in a test. The guess (`{text: ...}`) was right.
- Gaps it reported: no CSV-out example; `fields` of `std:csv-encode` undescribed; empty CSV cell; the operator `in`
  not listed for Starlark; the summary line says `1 chunk` for a text output; member order after `dict(item, ...)`.

## Prompt 4

The request as given, with its sample input:

> "Build me an ad-hoc ETL with OpenFlange: readings.ndjson has one temperature reading per day per sensor. For each sensor separately, compute the 3-day moving average of `temp` (only when three readings are available, so the first two days of a sensor produce nothing) and write records like {"sensor":"a","day":"2026-12-03","avg":20.5} (day = the last day of the window, avg rounded to one decimal) to averages.ndjson. The window length should be a parameter I can change on the command line."
>
> Sample input to create as readings.ndjson (exactly these lines):
> {"sensor":"a","day":"2026-12-01","temp":20}
> {"sensor":"b","day":"2026-12-01","temp":10}
> {"sensor":"a","day":"2026-12-02","temp":21}
> {"sensor":"b","day":"2026-12-02","temp":11.5}
> {"sensor":"a","day":"2026-12-03","temp":20.5}
> {"sensor":"b","day":"2026-12-03","temp":12}
> {"sensor":"a","day":"2026-12-04","temp":23}
> {"sensor":"b","day":"2026-12-04","temp":14}
>
> Expected with window length 3 (order may differ between sensors):
> {"sensor":"a","day":"2026-12-03","avg":20.5}
> {"sensor":"b","day":"2026-12-03","avg":11.2}
> {"sensor":"a","day":"2026-12-04","avg":21.5}
> {"sensor":"b","day":"2026-12-04","avg":12.5}

- Outcome: success. 3 invocations until everything passed (6 in total, the rest were extra checks), 0 failed. No
  `help` or `inspect`. Wrote a custom Starlark window pipe with its own test.
- Stumbled: nowhere, but it found a misleading sentence: "with a directory, `openflange test` runs every `*.test.yaml`
  below it". For a directory with a manifest only that pipe's tests run; the nested pipe's test needed its own target.
- Gaps it reported: where the parameters of a manifest-based job are declared; whether a nested pipe must be listed in
  `openflange.yaml`; `file:` paths in tests; `partitionBy` with `step: 1` as a per-key sliding window; `math.round` and
  how an integral float is written; negative indexes.

## Prompt 5

The request as given, with its sample input:

> "Build me an ad-hoc ETL with OpenFlange over events.ndjson: an event is valid when `type` is one of click, view, purchase, `ts` looks like an ISO date-time (YYYY-MM-DDTHH:MM:SSZ) and, for purchases, `amount` is a number greater than 0. Split the events into valid.ndjson and invalid.ndjson, and give me the number of valid and of invalid events as a small machine-readable file counts.json like {"valid": 4, "invalid": 3} — the counts must come from the run itself, not from me counting lines by hand."
>
> Sample input to create as events.ndjson (exactly these lines):
> {"id":1,"type":"click","ts":"2026-12-03T10:00:00Z"}
> {"id":2,"type":"purchase","ts":"2026-12-03T10:01:00Z","amount":19.5}
> {"id":3,"type":"scroll","ts":"2026-12-03T10:02:00Z"}
> {"id":4,"type":"view","ts":"yesterday"}
> {"id":5,"type":"purchase","ts":"2026-12-03T10:04:00Z","amount":0}
> {"id":6,"type":"view","ts":"2026-12-03T10:05:00Z"}
> {"id":7,"type":"purchase","ts":"2026-12-03T10:06:00Z","amount":5}
>
> Expected: valid ids 1, 2, 6, 7; invalid ids 3, 4, 5; counts {"valid": 4, "invalid": 3}. How counts.json is produced is up to you (any mechanism the documentation supports, including a small post-processing step over something the runner writes), but say exactly how.

- Outcome: success. 3 invocations, 0 failed. No `help` or `inspect`. `counts.json` was made with `jq` from
  `--report report.json`.
- Stumbled: nowhere. Guessed correctly that `enum`, `const`, `if`/`then` and `exclusiveMinimum` are supported.
- Gaps it reported: supported JSON Schema keywords not listed; no sample of the report and no note that it counts per
  node port, not per job output; no idiom for unwrapping `{"item", "errors"}`; regex dialect.

## What was changed in agents.md afterwards

Facts only; each was checked with the same binary before it was written down.

- The `{project}` placeholder is filled.
- `openflange test <dir>`: a directory with a manifest runs that pipe's tests only; several targets can be given; a
  directory without a manifest runs every test file below it. The recorded example now runs
  `openflange test . ./pipes/window-mean`.
- Tests: `{text: ...}` for text outputs (byte-exact), assertions can be combined, `file:` is relative to the test file,
  assert rejected outputs by `count` or `schema`.
- Manifest: job parameters are declared in the manifest (declaring them in `pipeline.yaml` as well is `E_PARAM`);
  `kind: records` ports; a nested pipe referenced by path need not be listed in `openflange.yaml` (validate, test,
  resolve and `run --locked` were run without the entry).
- `discard: true` on an optional output, and the same in the decision table.
- `std:validate-schema`: the keywords seen working, RE2 patterns (look-ahead and back-references are rejected),
  `format` not enforced, the unwrap idiom.
- `std:cast` examples; `std:distinct` without `fields` and with a missing member; CSV: every value is a string, an
  empty cell is `""`, column order of `std:csv-encode`; records keep member order.
- Starlark: `in`, negative indexes and slices, more string methods, `math.round` to one decimal, integral floats,
  `dict(item, ...)` order; per-key sliding windows.
- `--report`: counts are per node port; a text output reports `1 chunk`.

Not changed: the wording of error messages for each schema keyword is still not listed (it is not a documented
contract), and no sample report file is printed.
