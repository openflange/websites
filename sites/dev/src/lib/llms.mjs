// The /llms.txt index for one language: an index of that language's pages plus the English normative specifications.
import { plain } from '@openflange/ui/lib/i18n.mjs';
import { siteFor } from './i18n.mjs';
import { EXAMPLES, REPO, INSTALL, localizeExample } from '../content/examples.mjs';
import { CONCEPTS, localizeConcept } from '../content/concepts.mjs';
import { example, tool } from './status.mjs';
import { benchPublished, BENCH_PATH } from './bench.mjs';
import { loadStd } from './std.mjs';
import { RECIPES } from '../content/recipes/index.mjs';

const SITE = 'https://openflange.dev';
const ORG = 'https://openflange.org';
const SPECS = ['pipe', 'pipeline', 'cli', 'http', 'lock', 'registry', 'std', 'test'];

export function llmsTxt(locale) {
  const { t } = siteFor(locale);
  const BASE = locale === 'en' ? SITE : `${SITE}/${locale}`;
  const word = (status) => t(`llms.word.${status}`);
  const L = [`# ${t('llms.h1')}`, ''];
  L.push(`> ${t('llms.intro')}`, '');
  L.push(t('llms.status', { cli: word(tool('cli')), sdk: word(tool('go-sdk')) }), '');
  L.push(t('llms.install', { cmd: INSTALL, repo: REPO }), '');
  L.push(t('llms.language'), '');
  // Machine-readable files first: the agent guide (raw Markdown, English) and the full text. They are not locale-prefixed.
  L.push(`## ${t('agentsPage.llms.section')}`, '');
  L.push(`- [${t('agentsPage.llms.agentsLabel')}](${SITE}/agents.md): ${t('agentsPage.llms.agents')}`);
  L.push(`- [${t('agentsPage.llms.agentsHtmlLabel')}](${BASE}/agents/): ${t('agentsPage.llms.agentsHtml')}`);
  L.push(`- [${t('agentsPage.llms.fullLabel')}](${SITE}/llms-full.txt): ${t('agentsPage.llms.full')}`, '');
  L.push(`## ${t('llms.start')}`, '');
  L.push(`- [${t('common.quickstart')}](${BASE}/quickstart/): ${t('llms.quickstart')}`);
  L.push(`- [${t('common.cliReference')}](${BASE}/cli/): ${t('llms.cli')}`);
  L.push(`- [${t('common.goSdk')}](${BASE}/sdk/go/): ${t('llms.sdk')}`);
  L.push(`- [${t('etl.title')}](${BASE}/etl/): ${t('etl.llms')}`);
  L.push(`- [${t('faq.title')}](${BASE}/faq/): ${t('faq.description')}`);
  L.push('', `## ${t('llms.concepts')}`, '');
  for (const c of CONCEPTS.map((x) => localizeConcept(x, t))) L.push(`- [${plain(c.title)}](${BASE}/concepts/${c.slug}/): ${t('llms.fixes', { fixes: plain(c.fixes) })}`);
  if (benchPublished()) L.push(`- [${t('bench.title')}](${BASE}${BENCH_PATH}): ${t('llms.bench')}`);
  L.push('', `## ${t('llms.examples')}`, '');
  for (const e of EXAMPLES.map((x) => localizeExample(x, t))) L.push(`- [${plain(e.title)}](${BASE}/examples/${e.slug}/): ${plain(e.question)} ${plain(e.summary)} ${t('llms.exampleStatus', { status: word(example(e.slug)) })}`);
  // Recipes: task-shaped pages generated from recorded runs (src/content/recipes/index.mjs).
  L.push('', `## ${t('recipes.llms.h')}`, '', t('recipes.llms.intro'), '');
  L.push(`- [${t('recipes.title')}](${BASE}/recipes/): ${t('recipes.llms.index')}`);
  for (const r of RECIPES) L.push(`- [${t(`recipes.items.${r.slug}.title`)}](${BASE}/recipes/${r.slug}/): ${plain(t(`recipes.items.${r.slug}.question`))} ${plain(t(`recipes.items.${r.slug}.summary`))}`);
  const std = loadStd();
  if (std.available) { // one line per standard pipe, read from the specification repository at build time
    L.push('', `## ${t('std.llms.h')}`, '', t('std.llms.intro', { url: `${SITE}/std/index.json` }), '');
    L.push(`- [${t('std.llms.index')}](${BASE}/std/): ${plain(t('std.problem'))}`);
    for (const p of std.pipes) L.push(`- [std:${p.name}](${BASE}/std/${p.name}/): ${locale !== 'en' && t.has(`std.descriptions.${p.name}`) ? plain(t(`std.descriptions.${p.name}`)) : p.description.replace(/`/g, '')}`);
  }
  L.push('', `## ${t('llms.specs')}`, '');
  for (const s of SPECS) L.push(`- [${t(`llms.specNames.${s}`)} v0.1](${ORG}/${s}/v0.1.md): \`openflange.org/${s}/v0.1\``);
  L.push('', `## ${t('llms.optional')}`, '');
  L.push(`- [${t('nav.playground')}](${BASE}/playground/): ${t('llms.playground')}`);
  L.push(`- [${t('llms.specsIndex')}](${ORG}/llms.txt)`, '');
  return new Response(L.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
