/** Site navigation (header and footer). Labels come from the site dictionary; hrefs are localised. */
export const stdUrl = (locale) => `https://openflange.dev${locale === 'ru' ? '/ru' : ''}/std/`;
export const nav = (t, l) => [
  { href: l('/'), label: t('nav.directory') },
  // Built-in pipes ship with every runner and are not registry entries; their catalogue lives on openflange.dev.
  { href: stdUrl(t.locale), label: t('nav.pipes') },
  { href: l('/etl/'), label: t('nav.etl') },
  { href: l('/registry-data/'), label: t('nav.registryData') },
  { href: l('/contribute/'), label: t('nav.contribute') },
  { href: l('/private-registries/'), label: t('nav.private') },
];
