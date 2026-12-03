// /llms.txt — the English index of this site for AI agents and other tools. See src/lib/llms.mjs.
import { llmsText } from '../lib/llms.mjs';

export function GET() {
  return new Response(llmsText('en'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
