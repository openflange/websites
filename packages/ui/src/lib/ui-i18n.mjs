// The shared UI dictionary (header, footer, pills, search dialog, code blocks, diagrams).
import en from '../i18n/en.json';
import ru from '../i18n/ru.json';
import { createT, localeOf, localizeHref } from './i18n.mjs';
export const UI = { en, ru };
export function useUi(astro) {
  const locale = localeOf(astro);
  return { locale, t: createT(UI, locale), l: (href) => localizeHref(href, locale) };
}
