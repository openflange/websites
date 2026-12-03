// Build-time helpers for the narrow ("vertical") variant of the diagrams.
// Every diagram is drawn twice from the same data: a horizontal SVG for wide containers and a
// top-to-bottom SVG for narrow ones; CSS (a container query on the wrapper) shows one of them.
// The vertical SVGs share one coordinate system: VW units wide, drawn at about 1:1 on a 320px phone,
// so text set at V_SUB or larger stays >= 14px on screen.

export const VW = 264; // viewBox width of every vertical variant
export const V_TITLE = 16; // px, node titles
export const V_SUB = 14.5; // px, sub-labels, port names, edge labels (the smallest text)
export const V_TITLE_LH = 20;
export const V_SUB_LH = 18;
const M = 4; // outer margin
const COL_GAP = 12;

const WIDE = /[A-ZА-ЯЁmwшщжюыфдм@—→]/;
const NARROW = /[iljtfrI.,:;'|!()[\]{} ·/-]/;

/** Conservative estimate of the rendered width of `s` (px) — there is no text measurement at build time. */
export function textWidth(s, size, mono = false) {
  if (mono) return [...s].length * size * 0.6;
  let w = 0;
  for (const ch of s) w += WIDE.test(ch) ? 0.72 : NARROW.test(ch) ? 0.36 : /[а-яё]/.test(ch) ? 0.6 : 0.57;
  return w * size;
}

/** Greedy word wrap into lines no wider than maxW (a single longer word stays on its own line). */
export function wrap(text, maxW, size, mono = false) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    // never leave a lone separator ("·", "—", "+", "→") at the start of a line
    if (line && textWidth(next, size, mono) > maxW && !/^[·—+→-]$/.test(word)) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Top-to-bottom layout of a FlowDiagram.
 * nodes/edges: the same data as the horizontal layout. Per-node overrides live in `node.v`
 * ({ w }), per-edge overrides in `edge.v` ({ rail, drop, fromSide, toSide, labelW }).
 * rows: [{ ids: [id | null, ...], gap, indent }] or plain arrays; default: one node per row, in order.
 * A row with several ids places them side by side; `indent` shifts a row right (for rail forks).
 */
export function layoutVertical(nodes, edges, rows) {
  const src = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const spec = (rows ?? nodes.map((n) => [n.id])).map((r) => (Array.isArray(r) ? { ids: r } : r));
  const out = {};
  const rowOf = {};
  // 1. sizes
  const sized = spec.map((r, ri) => {
    const indent = r.indent ?? 0;
    const full = VW - 2 * M - indent;
    const cellW = (full - (r.ids.length - 1) * COL_GAP) / r.ids.length;
    const cells = r.ids.map((id, ci) => {
      if (id == null) return null;
      const n = src[id];
      if (!n) throw new Error(`vertical layout: unknown node ${id}`);
      rowOf[id] = ri;
      const w = Math.min(n.v?.w ?? cellW, cellW);
      const inner = w - (n.shape === 'pill' ? 28 : 20);
      const titleLines = wrap(n.title, inner, V_TITLE);
      const subLines = n.sub ? wrap(n.sub, inner, V_SUB, true) : [];
      const textH = titleLines.length * V_TITLE_LH + (subLines.length ? 2 + subLines.length * V_SUB_LH : 0);
      const h = Math.max(46, 26 + textH + (n.inPort ? 18 : 0) + (n.outPort ? 18 : 0));
      return { ...n, w, x: M + indent + ci * (cellW + COL_GAP) + (cellW - w) / 2, titleLines, subLines, textH, natural: h };
    });
    return { ...r, cells, h: Math.max(...cells.filter(Boolean).map((c) => c.natural)) };
  });
  // 2. label lines per edge (needed for the gaps)
  const pre = edges.map((e) => {
    const a = sized[rowOf[e.from]]?.cells.find((c) => c?.id === e.from);
    const b = sized[rowOf[e.to]]?.cells.find((c) => c?.id === e.to);
    if (!a || !b) throw new Error(`vertical layout: unknown node in edge ${e.from} -> ${e.to}`);
    const labelLines = e.label ? wrap(e.label, e.v?.labelW ?? Math.min(a.w, b.w) - 8, V_SUB, true) : [];
    return { ...e, labelLines };
  });
  // 3. vertical positions
  let y = M;
  sized.forEach((r, ri) => {
    for (const c of r.cells) {
      if (!c) continue;
      const cy = y + r.h / 2;
      const top = y + (r.h - c.textH - (c.inPort ? 18 : 0) - (c.outPort ? 18 : 0)) / 2 + (c.inPort ? 18 : 0);
      out[c.id] = { ...c, y, h: r.h, cx: c.x + c.w / 2, cy, row: ri,
        titleY: c.titleLines.map((_, i) => top + 15 + i * V_TITLE_LH),
        subY: c.subLines.map((_, i) => top + c.titleLines.length * V_TITLE_LH + 2 + 13 + i * V_SUB_LH) };
    }
    const labelled = pre.filter((e) => !e.v?.rail && e.labelLines.length && Math.abs(rowOf[e.from] - rowOf[e.to]) === 1 && Math.min(rowOf[e.from], rowOf[e.to]) === ri);
    r.gap = r.gap ?? (labelled.length ? 48 + Math.max(...labelled.map((e) => e.labelLines.length)) * V_SUB_LH : 34);
    r.y = y;
    y += r.h + (ri < sized.length - 1 ? r.gap : 0);
  });
  const height = Math.ceil(y + M);
  // 4. edges
  const within = (n, x) => x >= n.x + 16 && x <= n.x + n.w - 16;
  const paths = pre.map((e) => {
    const a = out[e.from];
    const b = out[e.to];
    const o = e.v ?? {};
    if (o.rail != null) {
      const x = a.x + (o.rail === true ? 18 : o.rail);
      return { ...e, d: `M${x},${a.y + a.h} V${b.cy - 8} Q${x},${b.cy} ${x + 8},${b.cy} H${b.x - 3}` };
    }
    const down = b.y >= a.y + a.h;
    const up = b.y + b.h <= a.y;
    if (!down && !up) { // same row: a short horizontal arrow
      const ltr = b.x > a.x;
      const x1 = ltr ? a.x + a.w : a.x;
      const x2 = ltr ? b.x - 3 : b.x + b.w + 3;
      return { ...e, d: `M${x1},${a.cy} H${x2}`, lx: (x1 + x2) / 2, ly: a.cy - 12 };
    }
    let x1 = a.cx;
    let x2 = b.cx;
    const aPort = down ? a.outPort : a.inPort;
    const bPort = down ? b.inPort : b.outPort;
    if (!bPort && within(b, x1)) x2 = x1; else if (!aPort && within(a, x2)) x1 = x2;
    const y1 = down ? a.y + a.h : a.y;
    const y2 = down ? b.y - 3 : b.y + b.h + 3;
    let d;
    let ly = (y1 + y2) / 2;
    if (x1 === x2) d = `M${x1},${y1} V${y2}`;
    else {
      // the curve completes inside the first gap, then the edge runs straight to its target
      const firstGap = down ? sized[a.row].gap : sized[a.row - 1].gap;
      // (and always ends with a short straight run, so the arrowhead points straight at the node)
      const drop = Math.min(o.drop ?? firstGap, Math.abs(y2 - y1) - 14) * (down ? 1 : -1);
      const yb = y1 + drop;
      d = `M${x1},${y1} C${x1},${y1 + drop * 0.55} ${x2},${yb - drop * 0.55} ${x2},${yb}${yb !== y2 ? ` V${y2}` : ''}`;
      if (yb !== y2) ly = (yb + y2) / 2;
    }
    return { ...e, d, lx: x1 === x2 ? x1 : x2, ly };
  });
  return { width: VW, height, nodes: Object.values(out), paths };
}
