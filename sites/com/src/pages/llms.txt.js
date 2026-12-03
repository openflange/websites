// /llms.txt for openflange.com — how to read the registry as data.
import { loadRegistry } from '../lib/registry.mjs';

const BASE = 'https://openflange.com';

export function GET() {
  const r = loadRegistry();
  const L = ['# OpenFlange registry', ''];
  L.push('> openflange.com is the public directory of OpenFlange pipes: reusable data-processing steps that each declare their inputs, outputs, licence and where their code lives. The directory is generated from a Git repository. It is a set of static files: there is no search API and no account system.', '');
  if (r.state === 'empty') L.push('This build contains no registry data, so no pipes and no index files are published.', '');
  if (r.sample) L.push('WARNING: this build uses synthetic sample data. The pipes listed do not exist.', '');
  L.push('## Read the index', '');
  if (r.state !== 'empty') {
    L.push(`- [index.json](${BASE}/index.json): the whole registry as one JSON document: \`{spec, generatedAt, commit, pipes: [entry, …]}\`.`);
    L.push(`- [index.ndjson](${BASE}/index.ndjson): the same entries, one JSON object per line.`);
  }
  L.push('- [Registry format specification](https://openflange.org/registry/v0.1.md): the normative definition of an entry.');
  L.push('- [Registry index JSON Schema](https://openflange.org/schemas/registry-index-v0.1.schema.json)');
  L.push('', 'Entry shape: `id` ("publisher/name"), `publisher`, `name`, `title`, `description`, `license` (SPDX, chosen by the publisher), `keywords`, `languages`, `runtimes`, `mediaTypes`, `distribution` (`type`: git | npm | http | pypi | cran | oci, plus `url`/`package`/`path`), `deprecated` (false or `{reason, replacedBy}`), `latest` (version), and `versions` (each with `version`, an immutable `manifest` URL, `revision`, `integrity` as sha256, `publishedAt`).', '');
  L.push('Both index files are served with `Access-Control-Allow-Origin: *`. To reference a pipe in a pipeline write `pipe: <publisher>/<name>@<range>`.', '');
  L.push('## Pages', '');
  L.push(`- [Directory](${BASE}/): every pipe, with client-side search and filters by language, runtime, licence, distribution and media type.`);
  L.push(`- [Add a pipe](${BASE}/contribute/): one YAML file in a GitHub pull request.`);
  L.push(`- [Private registries](${BASE}/private-registries/): hosted private registries are planned and do not exist; the format works from your own Git repository today.`);
  if (r.pipes.length) {
    L.push('', '## Pipes', '');
    for (const p of r.pipes) L.push(`- [${p.id}](${BASE}${p.href}): ${p.description || p.title}${p.latestVersion ? ` Latest ${p.latestVersion}.` : ''}${p.deprecated ? ' Deprecated.' : ''}`);
  }
  L.push('', '## Optional', '');
  L.push('- [OpenFlange specifications](https://openflange.org/llms.txt)');
  L.push('- [Developer documentation](https://openflange.dev/llms.txt)', '');
  return new Response(L.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
