// Build-time Markdown helpers shared by the sites (no client-side code).
import { Marked } from 'marked';
import GithubSlugger from 'github-slugger';
import { parse as parseYaml } from 'yaml';
import { getHighlighter, codeFigureSync } from './highlight.mjs';

/** Split `---` YAML frontmatter from a Markdown document. Never throws on missing frontmatter. */
export function parseFrontmatter(raw) {
  const text = raw.replace(/^﻿/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return { data: {}, body: text };
  let data = {};
  try {
    const parsed = parseYaml(m[1]);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
  } catch (err) {
    throw new Error(`Invalid YAML frontmatter: ${err.message}`);
  }
  return { data, body: text.slice(m[0].length) };
}

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const RFC2119 = /\b(MUST NOT|SHALL NOT|SHOULD NOT|NOT RECOMMENDED|MUST|SHALL|SHOULD|REQUIRED|RECOMMENDED|MAY|OPTIONAL)\b/g;
const CALLOUTS = { NOTE: 'Note', TIP: 'Tip', IMPORTANT: 'Important', WARNING: 'Warning', CAUTION: 'Caution' };

/** Emphasise RFC 2119 keywords in text outside tags, code and pre. */
function markKeywords(html) {
  return html
    .split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<a [\s\S]*?<\/a>|<h[1-6][\s\S]*?<\/h[1-6]>|<[^>]+>)/g)
    .map((part, i) => (i % 2 ? part : part.replace(RFC2119, '<span class="rfc2119">$1</span>')))
    .join('');
}

/** GitHub-style alerts: `> [!NOTE]` blockquotes become callouts. */
function markCallouts(html) {
  return html.replace(/<blockquote>\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>)?\s*([\s\S]*?)<\/blockquote>/g, (_, kind, rest) => {
    const body = rest.trim().startsWith('</p>') ? rest.trim().slice(4) : `<p>${rest}`;
    return `<div class="callout callout--${kind.toLowerCase()}" role="note"><p class="callout-title">${CALLOUTS[kind]}</p>${body}</div>`;
  });
}

function plainText(tokens) {
  let out = '';
  for (const t of tokens ?? []) {
    if (t.tokens?.length) out += plainText(t.tokens);
    else if (t.type === 'html') continue;
    else out += t.text ?? t.raw ?? '';
  }
  return out;
}

/**
 * Render Markdown to HTML with anchored headings and a table of contents.
 * @param {string} source Markdown (no frontmatter)
 * @param {{ resolveLink?: (href: string) => string, stripTitle?: boolean, tocDepth?: number }} [options]
 * @returns {Promise<{ html: string, toc: { depth: number, id: string, text: string }[], title: string | null }>}
 */
export async function renderMarkdown(source, options = {}) {
  const { resolveLink, stripTitle = true, tocDepth = 3, keywords = true, labels = { linkTo: 'Link to section: {title}', table: 'Table' } } = options;
  const highlighter = await getHighlighter();
  const slugger = new GithubSlugger();
  const toc = [];
  let title = null;

  const marked = new Marked({ gfm: true });
  marked.use({
    walkTokens(token) {
      if (token.type === 'link' && resolveLink) token.href = resolveLink(token.href);
    },
    renderer: {
      heading({ tokens, depth }) {
        const text = plainText(tokens).trim();
        const inner = this.parser.parseInline(tokens);
        const id = slugger.slug(text) || 'section';
        if (depth >= 2 && depth <= tocDepth) toc.push({ depth, id, text });
        // The page supplies the single <h1>; any further top-level heading in the body is demoted.
        if (depth === 1) { depth = 2; toc.push({ depth, id, text }); }
        return `<h${depth} id="${id}">${inner} <a class="anchor" href="#${id}" data-copy-link aria-label="${escapeHtml(labels.linkTo.replace('{title}', text))}">#</a></h${depth}>\n`;
      },
      code({ text, lang }) {
        return codeFigureSync(highlighter, text, (lang || 'text').split(/\s+/)[0], undefined, labels.copy ?? 'Copy');
      },
    },
  });

  let tokens = marked.lexer(source);
  const first = tokens.find((t) => t.type !== 'space');
  if (first?.type === 'heading' && first.depth === 1) {
    title = plainText(first.tokens).trim();
    if (stripTitle) tokens = tokens.filter((t) => t !== first);
  }
  marked.walkTokens(tokens, marked.defaults.walkTokens);
  let html = marked.parser(tokens);
  // Make wide content keyboard-scrollable instead of breaking the layout.
  html = html
    .replace(/<table>/g, `<div class="table-wrap" tabindex="0" role="region" aria-label="${labels.table}"><table>`)
    .replace(/<\/table>/g, '</table></div>');
  html = markCallouts(html);
  if (keywords) html = markKeywords(html);
  return { html, toc, title };
}
