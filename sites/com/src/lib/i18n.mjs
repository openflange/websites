// Site dictionary for openflange.com: const { locale, t, l } = useSite(Astro).
import en from '../i18n/en.json';
import ru from '../i18n/ru.json';
import { useI18n } from '@openflange/ui/lib/i18n.mjs';
export const DICTS = { en, ru };
export const useSite = (astro) => useI18n(astro, DICTS);

/** CLDR plural category of n in a locale ('one' | 'few' | 'many' | 'other'); the dictionaries carry all four. */
export const pluralKey = (locale, n) => { const c = new Intl.PluralRules(locale).select(n); return ['one', 'few', 'many'].includes(c) ? c : 'other'; };

/** Flatten a dictionary subtree into {'prefix.a.b': '…'} for client scripts (Base `clientStrings`). */
export function flat(obj, prefix, acc = {}) {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object') flat(v, `${prefix}.${k}`, acc); else acc[`${prefix}.${k}`] = v;
  }
  return acc;
}
