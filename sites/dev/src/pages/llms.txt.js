// /llms.txt for openflange.dev — an index of the developer documentation for AI agents and tools.
import { EXAMPLES } from '../content/examples.mjs';
import { CONCEPTS } from '../content/concepts.mjs';
import { example, tool } from '../lib/status.mjs';

const BASE = 'https://openflange.dev';
const word = { available: 'available', 'in-development': 'in development, not yet released', planned: 'planned, not runnable yet' };

export function GET() {
  const L = ['# OpenFlange for developers', ''];
  L.push('> openflange.dev is the developer hub for OpenFlange, an open standard for data-processing steps (pipes) that connect without glue code. It has a quickstart, the reference for the `openflange` command-line runner, an overview of the Go SDK, concept explanations and small examples that show literal input and output. The normative specifications are on https://openflange.org (see https://openflange.org/llms.txt).', '');
  L.push(`Status: the openflange CLI is ${word[tool('cli')]}; the Go SDK is ${word[tool('go-sdk')]}. Each example below states its own status.`, '');
  L.push('## Start here', '');
  L.push(`- [Quickstart](${BASE}/quickstart/): write a pipe manifest, validate it, run it, connect two pipes, test and lock.`);
  L.push(`- [CLI reference](${BASE}/cli/): search, inspect, validate, resolve, update, run, serve, test, version; exit codes; what a pipe program sees.`);
  L.push(`- [Go SDK](${BASE}/sdk/go/): packages of the reference implementation.`);
  L.push('', '## Concepts', '');
  for (const c of CONCEPTS) L.push(`- [${c.title}](${BASE}/concepts/${c.slug}/): fixes — ${c.fixes}`);
  L.push('', '## Examples', '');
  for (const e of EXAMPLES) L.push(`- [${e.title}](${BASE}/examples/${e.slug}/): ${e.question} ${e.summary} Status: ${word[example(e.slug)]}.`);
  L.push('', '## Optional', '');
  L.push(`- [Playground](${BASE}/playground/): planned; does not exist yet.`);
  L.push('- [Specifications as Markdown](https://openflange.org/llms.txt)', '');
  return new Response(L.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
