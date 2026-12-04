// HTML -> Markdown for the pages of this site (used by /llms-full.txt). Not a general converter: it understands the
// markup our own components produce (prose, code figures, input/command/output cells, callouts, tables, details) and
// drops what has no text form (SVG diagrams, buttons, navigation). Code blocks are copied character for character.
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr', 'col']);
const DROP = new Set(['script', 'style', 'svg', 'button', 'nav', 'template', 'noscript']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rarr: '→', larr: '←' };
export const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENT[e.toLowerCase()] ?? m;
});

/** A minimal tree: { tag, attrs, children } and strings. Tolerates only well-formed HTML, which is what Astro emits. */
export function parse(html) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+|</gi)) {
    const top = stack[stack.length - 1];
    if (m[1]) { // closing tag: pop to the matching element
      const tag = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrs = {};
      for (const a of m[3].matchAll(/([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const node = { tag, attrs, children: [] };
      top.children.push(node);
      if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) stack.push(node);
    } else if (!m[0].startsWith('<!')) top.children.push(decode(m[0]));
  }
  return root;
}
const cls = (n, c) => (` ${n.attrs?.class ?? ''} `).includes(` ${c} `);
const skip = (n) => DROP.has(n.tag) || 'data-pagefind-ignore' in n.attrs || 'hidden' in n.attrs || (n.tag === 'a' && cls(n, 'anchor'));
/** First descendant (depth-first) for which the predicate holds. */
export function find(node, pred) {
  for (const c of node.children ?? []) {
    if (typeof c === 'string') continue;
    if (pred(c)) return c;
    const hit = find(c, pred);
    if (hit) return hit;
  }
  return null;
}
/** The text of a node with all markup removed, exactly (used for code). */
export const rawText = (n) => (typeof n === 'string' ? n : n.children.map(rawText).join(''));

const codeSpan = (text) => { const t = text.replace(/\s+/g, ' '); const longest = Math.max(0, ...[...t.matchAll(/`+/g)].map((m) => m[0].length)); const f = '`'.repeat(longest + 1); return longest ? `${f} ${t} ${f}` : `\`${t}\``; };
function inline(node, base) {
  if (typeof node === 'string') return node.replace(/\s+/g, ' ');
  if (skip(node)) return '';
  const kids = () => node.children.map((c) => inline(c, base)).join('');
  switch (node.tag) {
    case 'code': case 'kbd': return codeSpan(rawText(node));
    case 'strong': case 'b': { const t = kids().trim(); return t ? `**${t}**` : ''; }
    case 'em': case 'i': { const t = kids().trim(); return t ? `*${t}*` : ''; }
    case 'br': return '\n';
    case 'a': {
      const t = kids().trim();
      const href = node.attrs.href ?? '';
      if (!t) return '';
      if (!href || href.startsWith('#')) return t;
      return `[${t}](${/^[a-z][a-z0-9+.-]*:/i.test(href) ? href : base + (href.startsWith('/') ? href : `/${href}`)})`;
    }
    default: return kids();
  }
}
const LANG_BY_EXT = { yaml: 'yaml', yml: 'yaml', md: 'markdown', json: 'json', ndjson: 'json', star: 'python', py: 'python', r: 'r', js: 'javascript', sh: 'bash', csv: 'text', sql: 'sql', go: 'go' };
const fence = (lang, code) => { const longest = Math.max(2, ...[...code.matchAll(/`+/g)].map((m) => m[0].length)); const t = '`'.repeat(longest + 1); return `${t}${lang}\n${code.replace(/\n+$/, '')}\n${t}`; };
function codeBlock(pre, label) {
  const code = rawText(pre);
  if (!label || /^[a-z0-9+#-]*$/i.test(label)) return fence(label && label !== 'text' ? label.toLowerCase() : 'text', code);
  // The label is a file name (or a caption): keep it as a line of its own and guess the language from the extension.
  const ext = /\.([a-z0-9]+)$/i.exec(label)?.[1]?.toLowerCase();
  return `\`${label}\`:\n\n${fence(LANG_BY_EXT[ext] ?? 'text', code)}`;
}
const row = (cells) => `| ${cells.map((c) => c.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim()).join(' | ')} |`;
function table(node, base) {
  const rows = [];
  const walk = (n) => { for (const c of n.children) if (typeof c !== 'string') { if (c.tag === 'tr') rows.push(c.children.filter((x) => typeof x !== 'string' && (x.tag === 'th' || x.tag === 'td')).map((x) => inline(x, base))); else walk(c); } };
  walk(node);
  if (!rows.length) return '';
  const caption = find(node, (n) => n.tag === 'caption');
  return [caption ? `${inline(caption, base).trim()}\n` : null, row(rows[0]), `|${rows[0].map(() => '---').join('|')}|`, ...rows.slice(1).map(row)].filter((x) => x != null).join('\n');
}
function list(node, base, depth) {
  const ordered = node.tag === 'ol';
  let i = 0;
  return node.children.filter((c) => typeof c !== 'string' && c.tag === 'li').map((li) => {
    const nested = li.children.filter((c) => typeof c !== 'string' && (c.tag === 'ul' || c.tag === 'ol'));
    // Inline runs and block children (a card's kicker, heading, text and meta) are separate parts: joined with a
    // space, a heading in bold with a colon, so "openflange.org<h3>The standard</h3><p>…</p>" does not run together.
    const parts = [];
    let run = '';
    for (const c of li.children.filter((x) => !nested.includes(x))) {
      if (typeof c === 'string' || !BLOCK.has(c.tag)) { run += inline(c, base); continue; }
      if (run.trim()) parts.push(run.trim());
      run = '';
      const part = /^h[1-6]$/.test(c.tag) ? `**${inline(c, base).trim()}**:` : blocks(c, base).join(' ');
      if (part.trim() && part !== '**:') parts.push(part.trim());
    }
    if (run.trim()) parts.push(run.trim());
    const text = parts.join(' ').replace(/\s+/g, ' ').trim();
    return [`${'  '.repeat(depth)}${ordered ? `${++i}.` : '-'} ${text}`, ...nested.map((n) => list(n, base, depth + 1))].join('\n');
  }).join('\n');
}
const BLOCK = new Set(['p', 'div', 'section', 'article', 'figure', 'pre', 'ul', 'ol', 'table', 'blockquote', 'details', 'dl', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'main', 'header', 'footer', 'aside', 'figcaption', 'summary', 'dt', 'dd']);
/** Markdown blocks of the children of a node. */
export function blocks(node, base) {
  const out = [];
  let run = '';
  const flush = () => { const t = run.replace(/[ \t]+/g, ' ').trim(); if (t) out.push(t); run = ''; };
  for (const c of node.children) {
    if (typeof c === 'string') { run += inline(c, base); continue; }
    if (skip(c)) continue;
    if (!BLOCK.has(c.tag)) { run += inline(c, base); continue; }
    flush();
    if (/^h[1-6]$/.test(c.tag)) out.push(`${'#'.repeat(Number(c.tag[1]))} ${inline(c, base).trim()}`);
    else if (c.tag === 'p' || c.tag === 'summary' || c.tag === 'figcaption') { const t = inline(c, base).trim(); if (t) out.push(cls(c, 'callout-title') || c.tag === 'summary' ? `**${t}**` : t); }
    else if (c.tag === 'pre') out.push(codeBlock(c, null));
    else if (c.tag === 'figure' && cls(c, 'codeblock')) { const pre = find(c, (n) => n.tag === 'pre'); const label = find(c, (n) => cls(n, 'lang')); if (pre) out.push(codeBlock(pre, label ? rawText(label).trim() : null)); }
    else if (c.tag === 'div' && cls(c, 'io-cell')) { const pre = find(c, (n) => n.tag === 'pre'); const label = find(c, (n) => cls(n, 'io-label')); if (label) out.push(`${inline(label, base).trim()}:`); if (pre) out.push(codeBlock(pre, null)); }
    else if (c.tag === 'div' && cls(c, 'callout')) out.push(blocks(c, base).join('\n\n').split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n'));
    else if (c.tag === 'blockquote') out.push(blocks(c, base).join('\n\n').split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n'));
    else if (c.tag === 'ul' || c.tag === 'ol') out.push(list(c, base, 0));
    else if (c.tag === 'table') out.push(table(c, base));
    else if (c.tag === 'hr') out.push('---');
    else if (c.tag === 'dt') { const t = inline(c, base).trim(); if (t) out.push(`**${t}**`); }
    else out.push(...blocks(c, base));
  }
  flush();
  return out.filter(Boolean);
}
/**
 * The content of one rendered page as Markdown: its <h1>, its lead and the body of <main> (the page head and anything
 * marked data-pagefind-ignore are left out). `base` makes relative links absolute.
 */
export function pageToMarkdown(html, base) {
  const main = find(parse(html), (n) => n.tag === 'main');
  if (!main) throw new Error('html-to-md: the page has no <main>');
  const h1 = find(main, (n) => n.tag === 'h1');
  const lead = find(main, (n) => n.tag === 'p' && cls(n, 'lead'));
  const head = find(main, (n) => cls(n, 'page-head'));
  const body = { ...main, children: main.children.filter((c) => c !== head) };
  return [h1 ? `# ${inline(h1, base).trim()}` : null, lead ? inline(lead, base).trim() : null, ...blocks(body, base)].filter(Boolean).join('\n\n');
}
