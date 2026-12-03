// Internationalisation shared by the three sites. Two locales: English (default, no URL prefix) and Russian (/ru/).
// Adding a locale later = add it to LOCALES/LOCALE_META, add <locale>.json next to every en.json, add it to astro i18n config.
export const LOCALES = ['en', 'ru'];
export const DEFAULT_LOCALE = 'en';
export const LOCALE_META = {
  en: { name: 'English', short: 'EN', og: 'en_US' },
  ru: { name: 'Русский', short: 'RU', og: 'ru_RU' },
};

/** getStaticPaths entries for a page under src/pages/[...locale]/ (English at the root, others prefixed). */
export const localeParams = () => LOCALES.map((l) => ({ locale: l === DEFAULT_LOCALE ? undefined : l }));
export const localePaths = () => localeParams().map((params) => ({ params }));
/** Cross product: every locale x every entry of `paths` ([{params, props}]). */
export const withLocales = (paths) => localeParams().flatMap((lp) => paths.map((p) => ({ params: { ...lp, ...p.params }, props: p.props })));

export function splitLocale(pathname) {
  const m = /^\/([a-z]{2})(?=\/|$)(.*)$/.exec(pathname);
  if (m && m[1] !== DEFAULT_LOCALE && LOCALES.includes(m[1])) return { locale: m[1], path: m[2] || '/' };
  return { locale: DEFAULT_LOCALE, path: pathname };
}
export const localeOf = (astro) => splitLocale(astro.url.pathname).locale;

// Machine-readable files exist once, in English, without a prefix: raw Markdown, schemas, indexes, llms.txt, assets.
const UNPREFIXED = /\.(md|json|ndjson|txt|xml|png|svg|ico|js|css|woff2)$|^\/_astro\/|^\/pagefind\//;
/** '/specs/' + 'ru' -> '/ru/specs/'. Fragment and query are kept. Unprefixed machine files are returned as is. */
export function localizePath(path, locale) {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const [, p, rest = ''] = /^([^?#]*)(.*)$/.exec(path);
  const bare = splitLocale(p).path;
  if (UNPREFIXED.test(bare)) return path; // exactly as written (e.g. /llms.txt, /ru/llms.txt, /pipe/v0.1.md)
  return (locale === DEFAULT_LOCALE ? bare : `/${locale}${bare}`) + rest;
}
const SITE_RE = /^(https:\/\/openflange\.(?:org|dev|com))(\/[^"']*)?$/;
/** Localise an internal path or an absolute URL on one of the three OpenFlange sites. Other URLs are untouched. */
export function localizeHref(href, locale) {
  if (locale === DEFAULT_LOCALE) return href;
  const m = SITE_RE.exec(href);
  if (m) return m[1] + localizePath(m[2] || '/', locale);
  return localizePath(href, locale);
}
/** Rewrite every href="…" in an HTML fragment (dictionary strings, rendered Markdown). `data-no-l10n` on the tag opts out. */
export function localizeHtml(html, locale) {
  if (locale === DEFAULT_LOCALE || typeof html !== 'string' || !html.includes('href=')) return html;
  return html.replace(/<a\b[^>]*>/g, (tag) => (tag.includes('data-no-l10n') ? tag : tag.replace(/href="([^"]+)"/, (_, h) => `href="${localizeHref(h, locale)}"`)));
}

const lookup = (dict, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);
const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);
const deep = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map((x) => deep(x, fn)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, fn)])) : v);

/**
 * createT({en, ru}, locale) -> t.
 *   t('a.b', {n: 3})   string with {placeholders} filled and internal links localised; a missing key FAILS THE BUILD.
 *   t.get('a.list')    any JSON value (array/object) with every string inside treated the same way.
 *   t.has('a.b')       whether the key exists.
 * Values may contain inline HTML (<code>, <a href>, <strong>, <em>): render those with set:html.
 */
export function createT(dicts, locale) {
  const dict = dicts[locale];
  if (!dict) throw new Error(`i18n: no dictionary for locale "${locale}"`);
  const raw = (key) => {
    const v = lookup(dict, key);
    if (v === undefined) throw new Error(`i18n: missing key "${key}" in locale "${locale}"`);
    return v;
  };
  const t = (key, vars) => {
    const v = raw(key);
    if (typeof v !== 'string') throw new Error(`i18n: key "${key}" is not a string; use t.get()`);
    return localizeHtml(fill(v, vars), locale);
  };
  t.get = (key, vars) => deep(raw(key), (s) => localizeHtml(fill(s, vars), locale));
  t.has = (key) => lookup(dict, key) !== undefined;
  t.locale = locale;
  return t;
}

/** Everything a page needs: const { locale, t, l } = useI18n(Astro, { en, ru }). `l(href)` localises a path or OpenFlange URL. */
export function useI18n(astro, dicts) {
  const locale = localeOf(astro);
  return { locale, t: createT(dicts, locale), l: (href) => localizeHref(href, locale) };
}

/** Plain-text version of a dictionary string (for <title>, meta description, aria-label). */
export const plain = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
