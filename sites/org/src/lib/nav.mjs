// Header and footer link lists. `t` is the site translator, `l` localises an href (see src/lib/i18n.mjs).
const item = (t, l, key) => ({ href: l(`/${key}/`), label: t(`nav.${key}`) });
// "Pipes" is the same header item on all three sites: the standard-pipe catalogue, which lives on openflange.dev.
export const stdUrl = (locale, name = '') => `https://openflange.dev${locale === 'ru' ? '/ru' : ''}/std/${name ? `${name}/` : ''}`;
export const pipesItem = (t) => ({ href: stdUrl(t.locale), label: t('nav.pipes') });
export const nav = (t, l) => {
  const items = ['specs', 'schemas', 'conformance', 'governance', 'rfcs', 'changelog'].map((k) => item(t, l, k));
  return [items[0], pipesItem(t), item(t, l, 'etl'), ...items.slice(1)];
};
// Fact pages (comparison, FAQ, glossary): footer only, never in the header.
const facts = (t, l) => ['compare', 'faq', 'glossary'].map((k) => ({ href: l(`/${k}/`), label: t(`facts.nav.${k}`) }));
export const footer = (t, l) => [...nav(t, l), ...['compatibility', 'contributing', 'licensing', 'brand'].map((k) => item(t, l, k)), ...facts(t, l)];
