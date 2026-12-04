// Reads the specification repository at build time. The repo is written concurrently, so every
// reader tolerates missing files: the site builds with zero or all documents present.
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter, renderMarkdown } from '@openflange/ui/lib/markdown.mjs';
import { LOCALES, DEFAULT_LOCALE, localizeHref, localizeHtml } from '@openflange/ui/lib/i18n.mjs';
import { UI } from '@openflange/ui/lib/ui-i18n.mjs';
import { DICTS } from './i18n.mjs';

/** SPEC_DIR env (absolute, or relative to the site directory). Default: ../../../spec */
export const SPEC_DIR = path.resolve(process.cwd(), process.env.SPEC_DIR || '../../../spec');
export const REPO_URL = 'https://github.com/openflange/spec';

// identifiers.json is the single structural mapping identifier -> page (owner, section, schemas, status, version,
// related, icon, document). Its human text (title, short, summary) lives in the dictionaries under
// identifiers.<name> and is overlaid per locale. Frontmatter in the spec repo wins when a draft exists.
import identifiers from '../data/identifiers.json';
export const IDENTIFIERS = identifiers.identifiers;
export const KNOWN_SPECS = Object.entries(IDENTIFIERS).map(([name, def]) => ({ name, ...def }));
const UNKNOWN = { icon: 'file', document: true, status: 'experimental', version: 'v0.1', schemas: [], related: [] };
/** {title, short, summary} of an identifier in one language (English when a translation is missing; the name when unknown). */
export const identifierText = (name, locale = DEFAULT_LOCALE) =>
  DICTS[locale]?.identifiers?.[name] ?? DICTS[DEFAULT_LOCALE].identifiers?.[name] ?? { title: name, short: name, summary: '' };
const VERSION_RE = /^v\d+(?:\.\d+)*\.md$/;
const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;

const exists = (p) => { try { return fs.statSync(p); } catch { return null; } };
const cmpVersion = (a, b) => {
  const pa = a.slice(1).split('.').map(Number); const pb = b.slice(1).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0);
  return 0;
};
const asDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? null : String(v));

const cache = new Map();
/**
 * One entry per identifier (data file order), plus any extra specs/<dir> found in the repository.
 * `versions` always has at least one entry: when no document exists it is a placeholder with `doc: false`.
 * `locale` selects the language of title/short/summary and prefixes `href` (/ru/pipe/v0.1/); the documents
 * themselves (versions[].raw/body/title from frontmatter) are English in every locale.
 */
export function loadSpecs(locale = DEFAULT_LOCALE) {
  if (cache.has(locale)) return cache.get(locale);
  const root = path.join(SPEC_DIR, 'specs');
  const names = KNOWN_SPECS.map((s) => s.name);
  if (exists(root)?.isDirectory()) {
    for (const d of fs.readdirSync(root).sort()) {
      // A directory named like a locale would collide with the /ru/ prefix, so it can never be an identifier.
      if (NAME_RE.test(d) && !LOCALES.includes(d) && !names.includes(d) && exists(path.join(root, d))?.isDirectory()) names.push(d);
    }
  }
  const available = new Set(listSchemas().map((x) => x.rel));
  const specs = names.map((name) => {
    const known = { ...(IDENTIFIERS[name] ?? { ...UNKNOWN, owner: name }), ...identifierText(name, locale) };
    const dir = path.join(root, name);
    const versions = [];
    if (exists(dir)?.isDirectory()) {
      for (const f of fs.readdirSync(dir).filter((f) => VERSION_RE.test(f))) {
        const file = path.join(dir, f);
        const raw = fs.readFileSync(file, 'utf8');
        const { data, body } = parseFrontmatter(raw);
        versions.push({
          version: f.replace(/\.md$/, ''), doc: true, file, raw, rel: `specs/${name}/${f}`, data, body,
          title: data.title ? String(data.title) : known.title,
          status: data.status ? String(data.status).toLowerCase() : known.status,
          docVersion: data.version ? String(data.version) : null,
          updated: asDate(data.updated),
          abstract: data.summary ? String(data.summary) : '',
        });
      }
      versions.sort((a, b) => cmpVersion(a.version, b.version));
    }
    const published = versions.length > 0;
    if (!published) versions.push({ version: known.version ?? 'v0.1', doc: false, title: known.title, status: known.status, docVersion: null, updated: null, abstract: '' });
    const latest = versions[0];
    return {
      name,
      icon: known.icon ?? 'file',
      title: known.title,                 // short, stable label for navigation and cards
      short: known.short ?? known.title,
      docTitle: latest.title,
      summary: known.summary,             // two plain sentences: what this identifier defines
      document: known.document !== false, // false: specified inside another spec (package, layout)
      owner: known.owner ?? name,
      section: known.section ?? null,
      related: known.related ?? [],
      schemas: (known.schemas ?? []).map((file) => ({ file, published: available.has(file), url: `/schemas/${file}` })),
      identifier: `openflange.org/${name}/${latest.version}`,
      href: localizeHref(`/${name}/${latest.version}/`, locale),
      published,
      versions,
      latest,
    };
  });
  cache.set(locale, specs);
  return specs;
}
export const specByName = (name, locale = DEFAULT_LOCALE) => loadSpecs(locale).find((s) => s.name === name);
export const identifierUrl = (name, version) => `https://openflange.org/${name}/${version}/`;

/** First existing candidate (paths relative to SPEC_DIR), parsed. */
export function loadRootDoc(candidates) {
  for (const rel of candidates) {
    const file = path.join(SPEC_DIR, rel);
    if (exists(file)?.isFile()) {
      const { data, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
      return { rel, file, data, body };
    }
  }
  return null;
}

export function listRfcs() {
  const dir = path.join(SPEC_DIR, 'rfcs');
  if (!exists(dir)?.isDirectory()) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md') && !/^(readme|template|0000-template)\.md$/i.test(f))
    .sort()
    .map((f) => {
      const { data, body } = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
      const heading = /^#\s+(.+)$/m.exec(body)?.[1];
      return { slug: f.replace(/\.md$/, '').toLowerCase(), rel: `rfcs/${f}`, data, body, title: String(data.title ?? heading ?? f), status: data.status ? String(data.status) : null };
    })
    .filter((r) => NAME_RE.test(r.slug));
}

/** All schemas/**.json files: [{rel (posix, under schemas/), file, id, title, description, valid}] */
export function listSchemas() {
  const root = path.join(SPEC_DIR, 'schemas');
  const out = [];
  const walk = (dir, prefix) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, `${prefix}${e.name}/`);
      else if (e.isFile() && e.name.endsWith('.json')) {
        let json = null;
        try { json = JSON.parse(fs.readFileSync(full, 'utf8')); } catch {}
        out.push({ rel: `${prefix}${e.name}`, file: full, valid: json !== null, id: json?.$id ?? null, title: json?.title ?? null, description: json?.description ?? null });
      }
    }
  };
  if (exists(root)?.isDirectory()) walk(root, '');
  return out;
}

// Root documents that have a page on this site (for link rewriting).
const ROOT_ROUTES = { 'governance.md': '/governance/', 'conformance.md': '/conformance/', 'changelog.md': '/changelog/', 'brand.md': '/brand/', 'licensing.md': '/licensing/', 'compatibility.md': '/compatibility/', 'contributing.md': '/contributing/', 'rfcs/readme.md': '/rfcs/', 'conformance/readme.md': '/conformance/' };

/** Rewrite relative links inside a spec-repo Markdown file to site routes (or the repository). */
export function linkResolver(fromRel) {
  return (href) => {
    if (!href || /^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href)) return href;
    const [p, hash = ''] = href.split('#');
    const target = href.startsWith('/') ? p.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), p));
    const h = hash ? `#${hash}` : '';
    if (target.startsWith('..')) return href;
    let m;
    if ((m = /^specs\/([a-z0-9-]+)\/(v[\d.]+)\.md$/.exec(target))) return `/${m[1]}/${m[2]}/${h}`;
    if ((m = /^specs\/([a-z0-9-]+)\/?$/.exec(target))) return `/${m[1]}/${h}`;
    if (target.startsWith('schemas/') && target.endsWith('.json')) return `/${target}`;
    // The RFC template is not published as a page (see listRfcs): link it in the repository.
    if ((m = /^rfcs\/([^/]+)\.md$/i.exec(target)) && !/^(readme|template|0000-template)$/i.test(m[1])) return `/rfcs/${m[1].toLowerCase()}/${h}`;
    if (ROOT_ROUTES[target.toLowerCase()]) return ROOT_ROUTES[target.toLowerCase()] + h;
    return `${REPO_URL}/blob/main/${target}${h}`;
  };
}

const mdLabels = (locale) => ({ linkTo: UI[locale].docs.linkTo, table: UI[locale].docs.table, copy: UI[locale].code.copy });

/**
 * Render a document from the spec repository. The text is English in every locale (so are the generated
 * aria-labels inside it — the caller wraps it in lang="en"); only its links are localised: on /ru/ pages they
 * lead to /ru/ pages, except machine files (.md, .json, .txt), which exist once, and literal URLs.
 */
export async function renderDoc(doc, locale = DEFAULT_LOCALE) {
  const r = await renderMarkdown(doc.body, { resolveLink: linkResolver(doc.rel), labels: mdLabels(DEFAULT_LOCALE) });
  if (locale === DEFAULT_LOCALE) return r;
  // A link whose visible text is the URL itself ("published at https://openflange.org/pipe/v0.1") is a statement of
  // the normative text: it keeps the address it shows instead of silently pointing somewhere else.
  const html = r.html.replace(/<a href="(https?:\/\/[^"]+)"([^>]*)>(https?:\/\/[^<]*)<\/a>/g, (m, href, rest, text) => (rest.includes('data-no-l10n') ? m : `<a href="${href}"${rest} data-no-l10n>${text}</a>`));
  return { ...r, html: copyLabel(localizeHtml(html, locale), locale) };
}

/** Render site copy written in Markdown (a dictionary value): translated labels and callout titles, localised links. */
export async function renderSiteMarkdown(source, locale = DEFAULT_LOCALE) {
  const r = await renderMarkdown(source, { keywords: false, labels: mdLabels(locale) });
  const titles = DICTS[locale].callouts;
  const html = r.html.replace(/<div class="callout callout--(note|tip|important|warning|caution)" role="note"><p class="callout-title">[^<]*<\/p>/g,
    (m, kind) => `<div class="callout callout--${kind}" role="note"><p class="callout-title">${titles[kind]}</p>`);
  return { ...r, html: copyLabel(localizeHtml(html, locale), locale) };
}

// Code blocks rendered from Markdown carry an English "Copy" label; translate it at build time so the
// client script has nothing to rewrite on long specification pages.
function copyLabel(html, locale) {
  const label = UI[locale]?.code?.copy;
  return !label || label === 'Copy' ? html : html.replaceAll('data-copy-label>Copy<', `data-copy-label>${label}<`);
}

/** Names of the standard pipes that have a catalogue page on openflange.dev: one directory per pipe in the spec repository. */
export function stdPipeNames() {
  const dir = path.join(SPEC_DIR, 'std/0.1');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'OPENFLANGE.md'))).map((e) => e.name).sort();
}

/**
 * Standard-library spec page: after every heading that names standard pipes (`std:<name>`), add a line of site
 * navigation linking each named pipe to its catalogue page. The normative text itself is not changed; the added
 * paragraph is marked `data-std-page-link` and carries the page language.
 */
export function linkStdHeadings(html, { names, label, hrefOf, lang }) {
  const known = new Set(names);
  return html.replace(/<h4 id="[^"]*">([\s\S]*?)<\/h4>/g, (m, inner) => {
    const text = inner.replace(/<a class="anchor"[\s\S]*?<\/a>/g, '').replace(/<[^>]+>/g, '');
    const found = [...new Set([...text.matchAll(/std:([a-z][a-z0-9-]*)/g)].map((x) => x[1]))].filter((n) => known.has(n));
    if (!found.length) return m;
    const links = found.map((n) => `<a href="${hrefOf(n)}" data-no-l10n>std:${n}</a>`).join(' · ');
    return `${m}\n<p class="std-page-link" lang="${lang}" data-std-page-link>${label} ${links}</p>`;
  });
}
