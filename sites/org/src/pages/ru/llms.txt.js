// /ru/llms.txt — the same index with Russian descriptions. It links to the SAME English Markdown files as /llms.txt:
// the normative text of the specifications exists only in English. See src/lib/llms.mjs.
import { llmsText } from '../../lib/llms.mjs';

export function GET() {
  return new Response(llmsText('ru'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
