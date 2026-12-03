// Site dictionary for openflange.org: one JSON file per language, nested keys by page/section.
import { useI18n, createT } from '@openflange/ui/lib/i18n.mjs';
import en from '../i18n/en.json';
import ru from '../i18n/ru.json';

export const DICTS = { en, ru };
/** In a page or component: const { locale, t, l } = useSite(Astro). */
export const useSite = (astro) => useI18n(astro, DICTS);
/** Outside a page (endpoints, build-time helpers): the site translator for one locale. */
export const siteT = (locale) => createT(DICTS, locale);
