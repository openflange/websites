// /agents.md — the agent guide as raw Markdown (English, not locale-prefixed). The same document object that
// src/pages/[...locale]/agents.astro renders; see src/content/agents.mjs. Served as text/markdown with CORS (public/_headers).
import { agentsDoc, agentsMarkdown } from '../content/agents.mjs';
export const GET = () => new Response(agentsMarkdown(agentsDoc('en')), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Access-Control-Allow-Origin': '*' } });
