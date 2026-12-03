// Editorial content around the generated catalogue: Russian one-line descriptions (dictionary), use cases
// (src/data/std-usecases.json) and the longer guides (src/content/std/<name>.<locale>.md). All of it is checked
// against the specification by hand and for en/ru parity by test/std.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { localizeHtml, localizeHref } from '@openflange/ui/lib/i18n.mjs';
import { descriptionHtml } from './std.mjs';
import { CONCEPTS } from '../content/concepts.mjs';

const CONTENT_DIR = path.resolve(process.cwd(), 'src/content/std');
const USECASES = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/std-usecases.json'), 'utf8'));

/** A link to a concept page that does not exist (yet) falls back to the concepts index instead of a 404. */
const safeHref = (href) => {
  const m = /^\/concepts\/([a-z0-9-]+)\/(.*)$/.exec(href);
  return m && !CONCEPTS.some((c) => c.slug === m[1]) ? '/concepts/' : href;
};
const safeHtml = (html) => html.replace(/href="([^"]+)"/g, (_, h) => `href="${safeHref(h)}"`);

/** One-line description as HTML: the dictionary's Russian text when there is one, otherwise the manifest's English. */
export const describe = (pipe, t, locale) =>
  locale !== 'en' && t.has(`std.descriptions.${pipe.name}`) ? t(`std.descriptions.${pipe.name}`) : descriptionHtml(pipe.description);

/** { card, when: [html], instead: [html] } in the page language, or null. */
export function useCases(name, locale) {
  const u = USECASES[name]?.[locale] ?? USECASES[name]?.en;
  if (!u) return null;
  const fix = (s) => localizeHtml(safeHtml(s), locale);
  return { card: u.card, when: (u.when ?? []).map(fix), instead: (u.instead ?? []).map(fix) };
}

/** The Markdown guide of a pipe in the page language (English when a translation is missing), or null. */
export function explainerSource(name, locale) {
  for (const l of [locale, 'en']) {
    const f = path.join(CONTENT_DIR, `${name}.${l}.md`);
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  }
  return null;
}
export const explainerLink = (locale) => (href) => localizeHref(safeHref(href), locale);
/** Is the ETL guide part of this build? (Another page of this site; linked only when it exists.) */
export const etlGuideExists = () => ['etl.astro', 'etl/index.astro'].some((f) => fs.existsSync(path.resolve(process.cwd(), 'src/pages/[...locale]', f)));
export const roleOf = (pipe) => (pipe.kind === 'source' ? 'extract' : pipe.kind === 'sink' ? 'load' : 'transform');
