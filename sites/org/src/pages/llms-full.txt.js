// /llms-full.txt — every published specification's Markdown, concatenated in reading order.
import { loadSpecs } from '../lib/spec.mjs';

export function GET() {
  const docs = loadSpecs().filter((s) => s.latest.doc);
  const parts = ['# OpenFlange specifications — full text', '', 'Source: https://openflange.org/llms.txt. Draft v0.1, experimental. Licensed CC BY 4.0.', ''];
  if (!docs.length) parts.push('No specification drafts were published when this file was generated.', '');
  for (const s of docs) {
    parts.push('', `<!-- ===== ${s.identifier} — https://openflange.org/${s.name}/${s.latest.version}.md ===== -->`, '', s.latest.raw.trimEnd(), '');
  }
  return new Response(parts.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
