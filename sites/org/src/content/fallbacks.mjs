// Root documents of the standard (/governance/, /conformance/ …). Each is rendered from the first existing
// `candidates` file in the spec repository. While that file is missing the site shows an honest website summary
// instead; that summary is site copy and lives in the dictionaries: docs.<slug>.{title, lead, fallback, next.<key>}.
// This module keeps only the structure: where to look, whether the document is a draft, and the next-step links.
export const DOCS = {
  governance: {
    candidates: ['GOVERNANCE.md', 'governance.md', 'docs/governance.md', 'governance/README.md'],
    next: [{ key: 'rfcs', href: '/rfcs/' }, { key: 'licensing', href: '/licensing/' }],
  },
  conformance: {
    candidates: ['CONFORMANCE.md', 'conformance.md', 'conformance/README.md', 'docs/conformance.md'],
    next: [{ key: 'test', href: '/test/v0.1/' }, { key: 'specs', href: '/specs/' }],
  },
  changelog: {
    candidates: ['CHANGELOG.md', 'changelog.md', 'docs/changelog.md'],
    next: [{ key: 'specs', href: '/specs/' }, { key: 'rfcs', href: '/rfcs/' }],
  },
  brand: {
    draft: true,
    candidates: ['BRAND.md', 'brand.md', 'BRAND-POLICY.md', 'TRADEMARK.md', 'TRADEMARKS.md', 'docs/brand.md', 'policies/brand.md'],
    next: [{ key: 'licensing', href: '/licensing/' }, { key: 'governance', href: '/governance/' }],
  },
  licensing: {
    candidates: ['LICENSING.md', 'licensing.md', 'LICENSES.md', 'docs/licensing.md'],
    next: [{ key: 'brand', href: '/brand/' }, { key: 'governance', href: '/governance/' }],
  },
  compatibility: {
    candidates: ['COMPATIBILITY.md', 'compatibility.md', 'docs/compatibility.md'],
    next: [{ key: 'changelog', href: '/changelog/' }, { key: 'specs', href: '/specs/' }],
  },
  contributing: {
    candidates: ['CONTRIBUTING.md', 'contributing.md', 'docs/contributing.md'],
    next: [{ key: 'rfcs', href: '/rfcs/' }, { key: 'governance', href: '/governance/' }],
  },
};

/** Next-step cards of a root document, translated: [{href, label, desc?}] (hrefs are localised by the Page layout). */
export const docNext = (slug, t) => DOCS[slug].next.map((n) => ({
  href: n.href,
  label: t(`docs.${slug}.next.${n.key}.label`),
  ...(t.has(`docs.${slug}.next.${n.key}.desc`) ? { desc: t(`docs.${slug}.next.${n.key}.desc`) } : {}),
}));
