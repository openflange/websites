// The site dictionary: one JSON file per language, nested by page/section.
import en from '../i18n/en.json';
import ru from '../i18n/ru.json';
import { useI18n, createT, localizeHref } from '@openflange/ui/lib/i18n.mjs';
export const DICTS = { en, ru };
/** In a page or component: const { locale, t, l } = useSite(Astro). */
export const useSite = (astro) => useI18n(astro, DICTS);
/** In an endpoint (no Astro global): the same pair for an explicit locale. */
export const siteFor = (locale) => ({ locale, t: createT(DICTS, locale), l: (href) => localizeHref(href, locale) });
