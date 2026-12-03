// /llms-full.txt: the quickstart, the concepts, the CLI reference, the standard-pipe table and the ETL guide as one
// Markdown text, each part preceded by the URL it comes from.
//
// Where the text comes from:
//   - quickstart, CLI reference, concept pages, ETL guide: the page components themselves, rendered in-process (Astro
//     container) and converted with src/lib/html-to-md.mjs. Their prose lives in the dictionary and their layout in the
//     .astro files, so the page is the only complete source; rendering it means this file cannot drift from the site.
//   - standard pipes: the same table /agents/ shows, generated from the manifests (src/content/agents.mjs).
// The ETL guide is included when its page exists at build time; without it the part is simply absent.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { siteFor } from './i18n.mjs';
import { pageToMarkdown } from './html-to-md.mjs';
import { CONCEPTS } from '../content/concepts.mjs';
import { stdTable, SITE } from '../content/agents.mjs';
import Quickstart from '../pages/[...locale]/quickstart.astro';
import Cli from '../pages/[...locale]/cli.astro';
import Concept from '../pages/[...locale]/concepts/[slug].astro';

// Optional parts: a page that is not there (yet) is left out instead of breaking the build.
const etlPages = import.meta.glob('../pages/*/etl.astro', { eager: true });
const Etl = Object.values(etlPages)[0]?.default ?? null;

export async function llmsFull() {
  const { t } = siteFor('en');
  const m = (key, vars) => t(`agentsPage.${key}`, vars);
  const container = await AstroContainer.create();
  const page = async (Component, path, extra = {}) => ({
    url: `${SITE}${path}`,
    md: pageToMarkdown(await container.renderToString(Component, { request: new Request(`${SITE}${path}`), params: { locale: undefined, ...extra.params }, props: extra.props }), SITE),
  });
  const parts = [await page(Quickstart, '/quickstart/')];
  for (const [index, c] of CONCEPTS.entries()) parts.push(await page(Concept, `/concepts/${c.slug}/`, { params: { slug: c.slug }, props: { index } }));
  parts.push(await page(Cli, '/cli/'));
  const std = stdTable(m);
  if (std) parts.push({ url: `${SITE}/std/`, md: [`# ${m('full.stdTitle')}`, m('std.intro', { stdCount: std.count, stdVersion: '0.1' }), std.table, m('std.legend'), t.get('agentsPage.std.notes').map((x) => `- ${x}`).join('\n')].join('\n\n') });
  if (Etl) parts.push(await page(Etl, '/etl/'));
  const L = [`# ${m('full.h1')}`, '', m('full.intro'), ''];
  for (const p of parts) L.push('---', '', m('full.source', { url: p.url }), '', p.md, '');
  return L.join('\n');
}
