// /llms-full.txt — the main documentation pages as one plain-text (Markdown) file. English, not locale-prefixed.
// Built by src/lib/llms-full.mjs from the pages themselves. Served as text/plain with CORS (public/_headers).
import { llmsFull } from '../lib/llms-full.mjs';
export const GET = async () => new Response(await llmsFull(), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' } });
