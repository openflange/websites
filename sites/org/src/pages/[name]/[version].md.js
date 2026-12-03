// Raw Markdown of each specification at /<name>/<version>.md — the same source the HTML page is rendered from.
// Served as text/markdown with CORS via the generated _headers file.
import { loadSpecs } from '../../lib/spec.mjs';

export function getStaticPaths() {
  return loadSpecs().flatMap((spec) => spec.versions.filter((v) => v.doc).map((v) => ({ params: { name: spec.name, version: v.version }, props: { raw: v.raw } })));
}
export function GET({ props }) {
  return new Response(props.raw, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
