// Raw Markdown of each RFC at /rfcs/<slug>.md — the file the HTML page is rendered from, byte for byte.
// Served as text/markdown with CORS via the generated _headers file (src/lib/integrations.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { listRfcs, SPEC_DIR } from '../../lib/spec.mjs';

export function getStaticPaths() {
  return listRfcs().map((rfc) => ({ params: { slug: rfc.slug }, props: { rel: rfc.rel } }));
}
export function GET({ props }) {
  return new Response(fs.readFileSync(path.join(SPEC_DIR, props.rel), 'utf8'), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
