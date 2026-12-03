// Header and footer links of openflange.dev. `t` and `l` come from useSite(Astro).
export const nav = (t, l) => [
  { href: l('/quickstart/'), label: t('nav.quickstart') },
  { href: l('/concepts/'), label: t('nav.concepts') },
  { href: l('/examples/'), label: t('nav.examples') },
  { href: l('/cli/'), label: t('nav.cli') },
  { href: l('/sdk/go/'), label: t('nav.goSdk') },
  { href: l('/playground/'), label: t('nav.playground') },
];
