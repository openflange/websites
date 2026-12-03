/** Site navigation (header and footer). Labels come from the site dictionary; hrefs are localised. */
export const nav = (t, l) => [
  { href: l('/'), label: t('nav.directory') },
  { href: l('/registry-data/'), label: t('nav.registryData') },
  { href: l('/contribute/'), label: t('nav.contribute') },
  { href: l('/private-registries/'), label: t('nav.private') },
];
