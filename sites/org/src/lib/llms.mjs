// Text of /llms.txt (English) and /ru/llms.txt (translated descriptions) — a plain index of this site for AI agents
// and other tools (https://llmstxt.org convention). Generated from the same sources as the HTML pages; only lists
// what exists in this build. The specifications themselves exist once, in English: every locale links to the same
// /<name>/<version>.md files. Pages that have a translated version are linked in the index's own language.
import { DEFAULT_LOCALE, localizeHref } from '@openflange/ui/lib/i18n.mjs';
import { loadSpecs, listSchemas, listRfcs } from './spec.mjs';
import { DOCS } from '../content/fallbacks.mjs';
import { siteT } from './i18n.mjs';

const BASE = 'https://openflange.org';
const one = (s) => String(s).replace(/\s+/g, ' ').trim();

export function llmsText(locale = DEFAULT_LOCALE) {
  const t = siteT(locale);
  const page = (href) => localizeHref(href, locale); // HTML pages: this language's version; machine files: unchanged
  const specs = loadSpecs(locale);
  const docs = specs.filter((s) => s.latest.doc);
  const other = specs.filter((s) => !s.latest.doc);
  const schemas = listSchemas();
  const rfcs = listRfcs();
  const L = [];
  L.push('# OpenFlange', '');
  L.push(`> ${t('llms.intro')}`, '');
  L.push(t('llms.formats'), '');
  L.push(t('llms.language'), '');
  L.push(`## ${t('llms.hSpecs')}`, '');
  for (const s of docs) L.push(`- [${s.title} ${s.latest.version}](${BASE}/${s.name}/${s.latest.version}.md): ${one(s.summary)} ${t('llms.specTail', { id: s.identifier, status: s.latest.status })}`);
  if (!docs.length) L.push(`- ${t('llms.noSpecs')}`);
  if (other.length) L.push('', `## ${t('llms.hOther')}`, '');
  for (const s of other) L.push(`- [${s.title} ${s.latest.version}](${BASE}${s.href}): ${one(s.summary)} ${t('llms.otherTail', { id: s.identifier })}`);
  L.push('', `## ${t('llms.hSchemas')}`, '');
  for (const x of schemas) L.push(`- [${x.rel}](${BASE}/schemas/${x.rel}): ${one(x.title ?? 'JSON Schema')}`);
  if (!schemas.length) L.push(`- ${t('llms.noSchemas')}`);
  L.push('', `## ${t('llms.hRfcs')}`, '');
  L.push(`- [${t('llms.rfcList')}](${page(`${BASE}/rfcs/`)}): ${t('llms.rfcListText')}`);
  for (const r of rfcs) L.push(`- [${one(r.title)}](${page(`${BASE}/rfcs/${r.slug}/`)})${r.status ? `: ${t('llms.rfcStatus', { status: one(r.status) })}` : ''}`);
  L.push('', `## ${t('llms.hProject')}`, '');
  L.push(`- [${t('docs.conformance.title')}](${page(`${BASE}/conformance/`)}): ${t('llms.conformanceText')}`);
  for (const slug of Object.keys(DOCS)) if (slug !== 'conformance') L.push(`- [${t(`docs.${slug}.title`)}](${page(`${BASE}/${slug}/`)}): ${one(t(`docs.${slug}.lead`))}`);
  L.push('', `## ${t('facts.llms.heading')}`, '');
  for (const k of ['faq', 'compare', 'glossary']) L.push(`- [${t(`facts.llms.${k}Title`)}](${page(`${BASE}/${k}/`)}): ${t(`facts.llms.${k}Text`)}`);
  L.push('', `## ${t('llms.hExamples')}`, '');
  L.push(`- [${t('llms.etlTitle')}](${page(`${BASE}/etl/`)}): ${t('llms.etlText')}`);
  L.push(`- [${t('llms.exampleTitle')}](${page('https://openflange.dev/examples/email-masking/')}): ${t('llms.exampleText')}`);
  L.push(`- [${t('llms.devTitle')}](https://openflange.dev/llms.txt): ${t('llms.devText')}`);
  L.push(`- [${t('llms.registryTitle')}](https://openflange.com/llms.txt): ${t('llms.registryText')}`);
  L.push('', `## ${t('llms.hOptional')}`, '');
  L.push(`- [${t('llms.full')}](${BASE}/llms-full.txt)`);
  L.push(`- [${t('llms.specIndex')}](${page(`${BASE}/specs/`)})`, '');
  return L.join('\n');
}
