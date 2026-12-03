// Raw Markdown of each root document of the standard at /<doc>.md (/governance.md, /changelog.md …) — the file
// the HTML page is rendered from, byte for byte. Only documents that exist in the specification repository get
// one: a page that shows a website summary instead has no Markdown alternate.
// Served as text/markdown with CORS via the generated _headers file (src/lib/integrations.mjs).
import fs from 'node:fs';
import { loadRootDoc } from '../lib/spec.mjs';
import { DOCS } from '../content/fallbacks.mjs';

export function getStaticPaths() {
  return Object.entries(DOCS).flatMap(([slug, def]) => {
    const source = loadRootDoc(def.candidates);
    return source ? [{ params: { doc: slug }, props: { file: source.file } }] : [];
  });
}
export function GET({ props }) {
  return new Response(fs.readFileSync(props.file, 'utf8'), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
