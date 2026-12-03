// Header and footer link lists. `t` is the site translator, `l` localises an href (see src/lib/i18n.mjs).
const item = (t, l, key) => ({ href: l(`/${key}/`), label: t(`nav.${key}`) });
export const nav = (t, l) => ['specs', 'schemas', 'conformance', 'governance', 'rfcs', 'changelog'].map((k) => item(t, l, k));
export const footer = (t, l) => [...nav(t, l), ...['compatibility', 'contributing', 'licensing', 'brand'].map((k) => item(t, l, k))];
