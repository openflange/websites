// Concepts explained by what they fix: plain language first, the precise term second, the spec link third.
// Structure and code only. All prose is in the site dictionary under concepts.<slug>:
//   term, tagline, fixes, problem, fix (Markdown before the code), after (Markdown after it, may be empty), terms[] (Markdown list items).
// `spec` is the identifier path on openflange.org and the key of its label (conceptsPage.specs.<key>).
import * as ex from '@openflange/ui/lib/examples.mjs';
import { renderMarkdown } from '@openflange/ui/lib/markdown.mjs';
import { localizeHtml } from '@openflange/ui/lib/i18n.mjs';
const ORG = 'https://openflange.org';

export const CONCEPTS = [
  { slug: 'manifest', icon: 'file', spec: { href: `${ORG}/pipe/v0.1/`, key: 'pipe' }, lang: 'markdown', code: ex.LOWERCASE_MANIFEST },
  {
    slug: 'ports', icon: 'plug', spec: { href: `${ORG}/pipe/v0.1/`, key: 'pipe' }, lang: 'yaml',
    code: `inputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
outputs:
  email: {schema: {format: json-schema, definition: {type: string}}}
  rejected: {required: false}`,
  },
  { slug: 'streams', icon: 'layers', spec: { href: `${ORG}/pipeline/v0.1/`, key: 'pipeline' }, lang: 'json', code: ex.R_INPUT },
  { slug: 'pipelines', icon: 'split', spec: { href: `${ORG}/pipeline/v0.1/`, key: 'pipeline' }, lang: 'yaml', code: ex.PIPELINE_YAML },
  {
    slug: 'permissions', icon: 'shield', spec: { href: `${ORG}/pipe/v0.1/`, key: 'pipe' }, lang: 'yaml',
    code: `nodes:
  enrich:
    pipe: ./pipes/enrich
    inputs:
      records: {from: inputs.records}
    grants:
      network: ["api.example.com:443"]
      remoteData: ["api.example.com"]`,
  },
  { slug: 'lockfiles', icon: 'lock', spec: { href: `${ORG}/lock/v0.1/`, key: 'lock' }, lang: 'yaml', code: ex.LOCKFILE },
];
export const conceptBySlug = (slug) => CONCEPTS.find((c) => c.slug === slug);

/** A concept with its short strings resolved for one language (`t` is the site translator). */
export function localizeConcept(c, t) {
  const k = `concepts.${c.slug}`;
  const term = t(`${k}.term`);
  const tagline = t(`${k}.tagline`);
  return { ...c, term, tagline, title: `${term} — ${tagline}`, fixes: t(`${k}.fixes`), specLabel: t(`conceptsPage.specs.${c.spec.key}`) };
}

/** The three sections of a concept page as HTML. Section ids are the same in every language. */
export async function renderConcept(c, t, labels) {
  const k = `concepts.${c.slug}`;
  const md = async (src) => localizeHtml((await renderMarkdown(src, { keywords: false, labels })).html, t.locale);
  const after = t(`${k}.after`);
  return [
    { id: 'problem', title: t('conceptsPage.headings.problem'), html: await md(t(`${k}.problem`)) },
    { id: 'fix', title: t('conceptsPage.headings.fix'), html: await md(`${t(`${k}.fix`)}\n\n\`\`\`${c.lang}\n${c.code}\n\`\`\`\n${after ? `\n${after}\n` : ''}`) },
    { id: 'terms', title: t('conceptsPage.headings.terms'), html: await md(t.get(`${k}.terms`).map((x) => `- ${x}`).join('\n')) },
  ];
}
