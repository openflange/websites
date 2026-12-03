// The one running example used on all three sites: masking an email.
// Syntax follows the v0.1 contract baseline exactly. Keep every snippet readable in under 20 seconds.

export const LOWERCASE_MANIFEST = `---
spec: openflange.org/pipe/v0.1
id: lowercase
version: 0.1.0
inputs:
  text: {schema: {format: json-schema, definition: {type: string}}}
outputs:
  text: {schema: {format: json-schema, definition: {type: string}}}
implementation:
  type: expression
  language: starlark
  expression: text.lower()
---
# Lowercase
Implements the [OpenFlange](https://openflange.org/) specification.`;

export const MASK_MANIFEST = `---
spec: openflange.org/pipe/v0.1
id: mask-email
version: 0.1.0
inputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
outputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
  rejected: {required: false}
parameters:
  character: {type: string, default: "*"}
  preserveFirst: {type: integer, default: 1, minimum: 0, maximum: 8}
  preserveLast: {type: integer, default: 1, minimum: 0, maximum: 8}
implementation:
  type: script
  language: starlark
  path: mask.star
---
# Mask email
Implements the [OpenFlange](https://openflange.org/) specification.`;

export const PIPELINE_YAML = `spec: openflange.org/pipeline/v0.1
nodes:
  lowercase:
    pipe: ./pipes/lowercase
    inputs:
      text: {from: inputs.email}
  mask:
    pipe: ./pipes/mask-email
    inputs:
      email: {from: lowercase.outputs.text}
    parameters:
      character: "*"
outputs:
  email: {from: mask.outputs.email}`;

export const PIPELINE_BRANCHING_YAML = `spec: openflange.org/pipeline/v0.1
nodes:
  lowercase:
    pipe: ./pipes/lowercase
    inputs:
      text: {from: inputs.email}
  mask:
    pipe: ./pipes/mask-email
    inputs:
      email: {from: lowercase.outputs.text}
outputs:
  masked: {from: mask.outputs.email}
  normalized: {from: lowercase.outputs.text}   # same producer, second consumer`;

export const EMAIL_INPUT = `"Alice@Example.COM"`;
export const EMAIL_LOWER = `"alice@example.com"`;
export const EMAIL_OUTPUT = `"a***e@example.com"`;

export const RUN_COMMAND = `printf '%s\\n' '"Alice@Example.COM"' \\
  | openflange run ./pipeline.yaml`;

export const RUN_SESSION = `$ printf '%s\\n' '"Alice@Example.COM"' | openflange run ./pipeline.yaml
"a***e@example.com"`;

export const R_COMMAND = `printf '%s\\n' '{"value":10}' '{"value":20}' '{"value":30}' \\
  | Rscript --vanilla summary.R`;
export const R_INPUT = `{"value":10}
{"value":20}
{"value":30}`;
export const R_OUTPUT = `{"count":3,"mean":20,"median":20,"sd":10}`;
export const R_SCRIPT = `library(jsonlite)
con <- file("stdin", open = "r")
records <- stream_in(con, verbose = FALSE)
close(con)
x <- records$value
result <- data.frame(count = length(x), mean = mean(x),
                     median = median(x), sd = sd(x))
stream_out(result, stdout(), verbose = FALSE)`;

export const REJECT_INPUT = `"Alice@Example.com"
"not-an-email"`;
export const REJECT_COMMAND = `openflange run ./pipes/mask-email \\
  --input email=emails.ndjson \\
  --output email=masked.ndjson \\
  --output rejected=rejected.ndjson`;
export const REJECT_OUTPUT = `# masked.ndjson
"A***e@Example.com"
# rejected.ndjson
{"value":"not-an-email","reason":"…"}`;

export const HTTP_SESSION = `POST /pipes/mask-email/sessions
{"version":"0.1.0","inputs":["email"],"outputs":["email"],"parameters":{}}
  → 201 {"sessionId":"s1","sessionToken":"<opaque>","expiresAt":"…"}

POST /sessions/s1/inputs/email      ← "alice@example.com"   (streamed)
GET  /sessions/s1/outputs/email     → "a***e@example.com"   (streamed)
GET  /sessions/s1                   → {"state":"completed", …}`;

export const LOCKFILE = `spec: openflange.org/lock/v0.1
dependencies:
  "./pipes/lowercase":
    resolved: ./pipes/lowercase
    version: 0.1.0
    integrity: sha256-<hex>`;

export const ROUTING_YAML = `nodes:
  classify:
    pipe: ./pipes/classify-rules     # or ./pipes/classify-llm — same ports
    inputs:
      feedback: {from: inputs.feedback}
outputs:
  positive:  {from: classify.outputs.positive}
  negative:  {from: classify.outputs.negative}
  uncertain: {from: classify.outputs.uncertain}   # routed data, not an error`;
export const ROUTING_INPUT = `{"id":1,"text":"Love it"}
{"id":2,"text":"Broken again"}
{"id":3,"text":"It arrived"}`;
export const ROUTING_OUTPUT = `# positive
{"id":1,"text":"Love it"}
# negative
{"id":2,"text":"Broken again"}
# uncertain
{"id":3,"text":"It arrived"}`;

export const GLUE_BEFORE = `# glue.sh — works until someone renames a column
Rscript clean.R < raw.csv > /tmp/clean.csv
python3 csv_to_json.py /tmp/clean.csv > /tmp/clean.json  # adapter 1
python3 call_service.py /tmp/clean.json > /tmp/out.json  # adapter 2
# What does call_service.py return? Read the source.
# What if it fails halfway? Check /tmp by hand.`;

export const GLUE_AFTER = `nodes:
  clean:
    pipe: ./pipes/clean            # R script
    inputs:
      records: {from: inputs.raw}
  enrich:
    pipe: ./pipes/enrich           # Python service over HTTP
    inputs:
      records: {from: clean.outputs.records}
outputs:
  records: {from: enrich.outputs.records}`;

// Founder-provided TugQL sketch (RFC 0002, proposed). Keep verbatim.
export const TUGQL_QUERY = `pipes (
  lower = 'openflange/lowercase@^0.1'
  mask = 'openflange/mask-email@^0.1'
)
with Emails as (
  from Customers as c
  select c.Id, c.Email
) | lower | mask
from Emails as e
select e.Id, e.Email`;
export const TUGQL_INPUT = `Id  Email
1   Alice@Example.COM
2   Bob.Stone@Example.org`;
export const TUGQL_OUTPUT = `Id  Email
1   a***e@example.com
2   b*******e@example.org`;
