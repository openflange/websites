// Build-time syntax highlighting (Shiki, dual light/dark themes via CSS variables). No client JS.
import { createHighlighter } from 'shiki';

const THEMES = { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' } // high-contrast variants: every token passes WCAG AA on our code background;
const LANGS = ['yaml', 'bash', 'shellsession', 'json', 'go', 'r', 'python', 'javascript', 'typescript', 'sql', 'http', 'markdown', 'toml', 'diff'];
const ALIASES = { sh: 'bash', shell: 'bash', zsh: 'bash', console: 'shellsession', yml: 'yaml', js: 'javascript', ts: 'typescript', starlark: 'python', star: 'python', md: 'markdown', ndjson: 'json', jsonl: 'json', jsonc: 'json', golang: 'go' };

let highlighterPromise;
export function getHighlighter() {
  highlighterPromise ??= createHighlighter({ themes: Object.values(THEMES), langs: LANGS });
  return highlighterPromise;
}

export const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Highlight with an already-created highlighter (sync). Unknown languages render as plain text. */
export function highlightSync(highlighter, code, lang = 'text') {
  const wanted = String(lang || 'text').toLowerCase();
  const resolved = ALIASES[wanted] ?? wanted;
  const known = highlighter.getLoadedLanguages().includes(resolved) ? resolved : 'text';
  return highlighter
    .codeToHtml(String(code).replace(/\n+$/, ''), { lang: known, themes: THEMES, defaultColor: false })
    .replace('<pre ', '<pre tabindex="0" ');
}

export async function highlight(code, lang) {
  return highlightSync(await getHighlighter(), code, lang);
}

/** Complete code figure: language label + copy button (the button is revealed by JS) + highlighted code. */
export function codeFigureSync(highlighter, code, lang, title, copyLabel = 'Copy') {
  const label = title || (lang && lang !== 'text' ? lang : 'text');
  return (
    `<figure class="codeblock"><div class="codeblock-head"><span class="lang">${escapeHtml(label)}</span>` +
    `<button type="button" class="copy-btn" data-copy hidden><span data-copy-label>${escapeHtml(copyLabel)}</span></button></div>` +
    `${highlightSync(highlighter, code, lang)}</figure>`
  );
}
