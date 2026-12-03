// /llms.txt — a plain index of this site for AI agents and other tools (https://llmstxt.org convention).
// Generated from the same sources as the HTML pages; only lists what exists in this build.
import { loadSpecs, listSchemas, listRfcs } from '../lib/spec.mjs';
import { DOCS } from '../content/fallbacks.mjs';

const BASE = 'https://openflange.org';
const one = (s) => String(s).replace(/\s+/g, ' ').trim();

export function GET() {
  const specs = loadSpecs();
  const docs = specs.filter((s) => s.latest.doc);
  const other = specs.filter((s) => !s.latest.doc);
  const schemas = listSchemas();
  const rfcs = listRfcs();
  const L = [];
  L.push('# OpenFlange', '');
  L.push('> OpenFlange is an open standard (draft v0.1, experimental) for describing, connecting and running data-processing steps called pipes. A pipe is a directory with an OPENFLANGE.md manifest whose YAML frontmatter declares named input and output ports, parameters, an implementation and permissions; a pipeline.yaml connects pipes by naming, for each input, the output it reads from. Every `spec:` identifier such as `openflange.org/pipe/v0.1` is a URL on this site: prefix it with `https://`.', '');
  L.push('Each specification is available as HTML at `/<name>/<version>/` and as raw Markdown at `/<name>/<version>.md`. `/llms-full.txt` contains all specification Markdown in one file. Text is licensed CC BY 4.0; schemas are Apache-2.0.', '');
  L.push('## Specifications', '');
  for (const s of docs) L.push(`- [${s.title} ${s.latest.version}](${BASE}/${s.name}/${s.latest.version}.md): ${one(s.summary)} Identifier \`${s.identifier}\`, status ${s.latest.status}.`);
  if (!docs.length) L.push('- No specification drafts were published when this file was generated.');
  L.push('', '## Other identifiers', '');
  for (const s of other) L.push(`- [${s.title} ${s.latest.version}](${BASE}${s.href}): ${one(s.summary)} Identifier \`${s.identifier}\`.`);
  L.push('', '## Schemas', '');
  for (const x of schemas) L.push(`- [${x.rel}](${BASE}/schemas/${x.rel}): ${one(x.title ?? 'JSON Schema')}`);
  if (!schemas.length) L.push('- No JSON Schemas were published when this file was generated.');
  L.push('', '## RFCs', '');
  L.push(`- [RFC process and list](${BASE}/rfcs/): how changes to the standard are proposed and decided.`);
  for (const r of rfcs) L.push(`- [${one(r.title)}](${BASE}/rfcs/${r.slug}/)${r.status ? `: status ${one(r.status)}.` : ''}`);
  L.push('', '## Conformance and project', '');
  L.push(`- [Conformance](${BASE}/conformance/): how an implementation is checked, and where the portable conformance fixtures live (the \`conformance/\` directory of the spec repository).`);
  for (const [slug, d] of Object.entries(DOCS)) if (slug !== 'conformance') L.push(`- [${d.title}](${BASE}/${slug}/): ${one(d.lead)}`);
  L.push('', '## Examples', '');
  L.push('- [Email masking example](https://openflange.dev/examples/email-masking/): the reference example — two pipes (lowercase, mask-email) connected by a 14-line pipeline.yaml; `"Alice@Example.COM"` becomes `"a***e@example.com"`.');
  L.push('- [Developer documentation index](https://openflange.dev/llms.txt): quickstart, CLI reference and examples on openflange.dev.');
  L.push('- [Registry index guide](https://openflange.com/llms.txt): how to read the pipe directory as JSON.');
  L.push('', '## Optional', '');
  L.push(`- [All specifications in one file](${BASE}/llms-full.txt)`);
  L.push(`- [Specification index (HTML)](${BASE}/specs/)`, '');
  return new Response(L.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
