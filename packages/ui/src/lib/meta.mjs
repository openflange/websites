// <meta name="description">: search engines show about 160 characters, so longer descriptions are cut at a word
// boundary (never mid-word) and end with an ellipsis. Used by the layout and by the tests that check descriptions.
export const META_DESCRIPTION_MAX = 160;
export function metaDescription(s, max = META_DESCRIPTION_MAX) {
  const text = String(s).replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), Math.floor(max * 0.6))).replace(/[\s,;:—–-]+$/, '')}…`;
}
