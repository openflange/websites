// Header and footer links of openflange.dev. `t` and `l` come from useSite(Astro).
import { stdAvailable } from './std-dir.mjs';
// The catalogue of standard pipes is linked only when it could be built from the specification (see src/lib/std.mjs).
export const nav = (t, l) => [
  { href: l('/quickstart/'), label: t('nav.quickstart') },
  ...(stdAvailable() ? [{ href: l('/std/'), label: t('nav.pipes') }] : []),
  { href: l('/concepts/'), label: t('nav.concepts') },
  { href: l('/examples/'), label: t('nav.examples') },
  { href: l('/etl/'), label: t('etl.nav') },
  { href: l('/cli/'), label: t('nav.cli') },
  { href: l('/sdk/go/'), label: t('nav.goSdk') },
  // The playground page stays (planned, noindex-free explainer) but is not in the navigation until it runs code.
];
