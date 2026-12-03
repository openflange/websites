// Build-time SVG for the standard-pipe pages: the small shape glyph on every card and the "items flowing" illustrations.
// Pure string generation (no DOM, no client code). Colours come from the site's CSS custom properties (src/styles/std.css),
// so the drawings follow the light and dark themes. Illustration data is the recorded real output of the reference CLI.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const r1 = (n) => Math.round(n * 10) / 10;

/* ------------------------------------------------------------------ card glyph: the shape of a pipe, from its ports */
/** 72×40, decorative (the card states the ports in text). Optional ports are dashed; a variadic input fans in. */
export function stdGlyph(pipe) {
  const spread = (n, lo = 7, hi = 33) => (n === 1 ? [20] : Array.from({ length: n }, (_, i) => r1(lo + (i * (hi - lo)) / (n - 1))));
  const end = (kind, x, y, small) => {
    if (kind === 'windows') return `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="2" class="sg-frame"/><circle cx="${x}" cy="${y}" r="1.4" class="sg-dot"/>`;
    if (kind === 'text') return `<path d="M${x - 4},${y - 3}h8M${x - 4},${y}h8M${x - 4},${y + 3}h5" class="sg-line"/>`;
    if (kind === 'batches') return `<path d="M${x - 4},${y - 4}h8v8h-8zM${x},${y - 4}v8M${x - 4},${y}h8" class="sg-frame"/>`;
    return `<circle cx="${x}" cy="${y}" r="${small ? 1.8 : 2.6}" class="sg-dot"/>`;
  };
  let s = '';
  const ins = pipe.inputs.flatMap((p) => (p.variadic ? [p, p, p] : [p]));
  const iy = spread(ins.length, ins.length > 3 ? 4 : 8, ins.length > 3 ? 36 : 32);
  ins.forEach((p, i) => {
    const y = iy[i];
    s += `<path d="M${p.variadic ? 9 : 10},${y}L27,${p.variadic ? r1(20 + (y - 20) * 0.35) : y}" class="sg-edge${p.required ? '' : ' sg-opt'}"/>${end(p.kind, 6, y, ins.length > 3)}`;
  });
  const outs = pipe.outputs;
  const oy = spread(outs.length, outs.length > 3 ? 4 : 8, outs.length > 3 ? 36 : 32);
  outs.forEach((p, i) => {
    const y = oy[i];
    s += `<path d="M45,${outs.length > 3 ? r1(20 + (y - 20) * 0.45) : y}L${62},${y}" class="sg-edge${p.required ? '' : ' sg-opt'}"/>${end(p.kind, 66, y, outs.length > 3)}`;
  });
  s += `<rect x="27" y="${outs.length > 3 || ins.length > 3 ? 6 : 8}" width="18" height="${outs.length > 3 || ins.length > 3 ? 28 : 24}" rx="4" class="sg-box"/>`;
  return `<svg class="std-glyph" viewBox="0 0 72 40" width="72" height="40" aria-hidden="true" focusable="false">${s}</svg>`;
}

/* ------------------------------------------------------------------ illustrations */
const CH = 8.45;                 // advance of the mono face at 14px
const FONT = 14;
const tokText = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' && !Array.isArray(v) && 'k' in v && 'v' in v ? `${v.k}${v.v}` : JSON.stringify(v));
const paramText = (params) => Object.entries(params ?? {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);

function chip(x, y, w, h, text, cls = '') {
  return `<g class="si-chip ${cls}"><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${h}" rx="5"/><text x="${r1(x + w / 2)}" y="${r1(y + h / 2 + 5)}" text-anchor="middle">${esc(text)}</text></g>`;
}
const text = (x, y, s, cls) => `<text x="${r1(x)}" y="${r1(y)}" class="${cls}">${esc(s)}</text>`;

/** Lanes: for each scene the input lane(s), the pipe with its parameters, the output lane(s). Chips wrap at the width. */
function lanes(pipe, illustration, scenes, { wide, sceneTitle }) {
  const W = wide ? 574 : 250;
  const LABEL = wide ? 118 : 0;
  const H = 26; const GAP = 5;
  let y = 4; let out = '';
  const cw = (t) => Math.max(26, t.length * CH + 12);
  const flow = (items, x0) => {            // items: [{t, cls} | {group: [{t, cls}], dashed}]
    let x = x0; let rowY = y;
    for (const it of items) {
      const w = it.group ? Math.max(18, it.group.reduce((n, c) => n + cw(c.t) + 3, 5)) + 2 : cw(it.t);
      if (x > x0 && x + w > W) { x = x0; rowY += H + 12; }
      if (it.group) {
        out += `<rect x="${r1(x)}" y="${rowY - 4}" width="${r1(w)}" height="${H + 8}" rx="7" class="si-frame"/>`;
        let cx = x + 4;
        for (const c of it.group) { out += chip(cx, rowY, cw(c.t), H, c.t, c.cls); cx += cw(c.t) + 3; }
      } else out += chip(x, rowY, w, H, it.t, it.cls);
      x += w + (it.group ? GAP + 3 : GAP);
    }
    y = rowY + H + 12;
  };
  const lane = (label, items) => {
    if (wide) out += text(0, y + H / 2 + 5, label, 'si-label');
    else { out += text(0, y + 12, label, 'si-label'); y += 22; }
    y += 4; flow(items, LABEL); y += 2;
  };
  scenes.forEach((scene, si) => {
    if (si > 0) { y += 8; out += `<path d="M0,${y}H${W}" class="si-rule"/>`; y += 16; }
    const inNames = Object.keys(scene.inputs);
    const outNames = Object.keys(scene.outputs);
    // Colour: by output lane when the pipe routes, by producer when it merges; a repeated input that never leaves is dimmed.
    const outOf = (v) => outNames.findIndex((o) => scene.outputs[o].some((x) => same(x, v)));
    const inOf = (v) => inNames.findIndex((n) => scene.inputs[n].some((x) => same(x, v)));
    const cls = (v, side, index) => (outNames.length > 1 ? `si-c${outOf(v)}` : inNames.length > 1 ? `si-c${inOf(v)}` : '');
    // An array item is drawn as a frame around its elements — but only on a lane where every item is an array
    // (std:batch output, std:unbatch input); a stray array among plain items stays one chip, written as JSON.
    const toItems = (values, laneCls) => { const framed = values.length > 0 && values.every(Array.isArray); return values.map((v) => (framed ? { group: v.map((x) => ({ t: tokText(x), cls: '' })) } : { t: tokText(v), cls: laneCls(v) })); };
    if (scenes.length > 1) { out += text(0, y + 14, sceneTitle(scene), 'si-head'); y += 28; }
    const single = inNames.length === 1 && outNames.length === 1;
    for (const n of inNames) {
      const seen = [];
      lane(n, toItems(scene.inputs[n], cls).map((it, i) => {
        if (!single || it.group) return it;
        const v = scene.inputs[n][i];
        const kept = scene.outputs[outNames[0]].some((x) => same(x, v)) && !seen.some((x) => same(x, v));
        seen.push(v);
        return kept || scene.outputs[outNames[0]].some((x) => Array.isArray(x)) ? it : { ...it, cls: 'si-dim' };
      }));
    }
    const params = paramText(scene.parameters);
    const lines = [`std:${pipe.name}`, ...(wide && params.length ? [params.join(', ')] : params)];
    const bw = Math.min(W - LABEL, Math.max(...lines.map((l) => l.length)) * CH + 44);
    const bh = lines.length * 20 + 12;
    out += `<path d="M${LABEL + 14},${y - 6}v${bh + 16}" class="si-flow"/><path d="M${LABEL + 9},${y + bh + 3}l5,7l5,-7z" class="si-arrow"/>`;
    out += `<rect x="${LABEL + 28}" y="${y}" width="${r1(bw - 28)}" height="${bh}" rx="8" class="si-pipe"/>`;
    lines.forEach((l, i) => { out += text(LABEL + 40, y + 21 + i * 20, l, i ? 'si-param' : 'si-name'); });
    y += bh + 18;
    for (const o of outNames) lane(o, toItems(scene.outputs[o], cls));
  });
  return { w: W, h: Math.ceil(y - 6), body: out };
}

/** Timeline: the input once, on a fixed grid; under it every scene's window frames, each spanning its items' columns. */
function timeline(pipe, illustration, scenes, { wide, sceneTitle }) {
  const input = Object.values(scenes[0].inputs)[0];
  const CELL = wide ? 38 : 24; const CW = wide ? 34 : 22; const H = 26;
  const LABEL = wide ? 190 : 0;
  const W = LABEL + input.length * CELL + (wide ? 4 : 10);
  const X0 = LABEL + (wide ? 2 : 5);
  const col = (v) => input.findIndex((x) => same(x, v));
  const keys = [...new Set(input.map((v) => JSON.stringify(v?.k ?? null)))];
  const cls = (v) => (keys.length > 1 ? `si-c${keys.indexOf(JSON.stringify(v?.k ?? null))}` : '');
  let y = 4; let out = '';
  const inName = Object.keys(scenes[0].inputs)[0];
  if (wide) out += text(0, y + H / 2 + 5, inName, 'si-label'); else { out += text(0, y + 12, inName, 'si-label'); y += 22; }
  input.forEach((v, i) => { out += chip(X0 + i * CELL + (CELL - CW) / 2, y, CW, H, tokText(v), cls(v)); });
  y += H + 14;
  for (const scene of scenes) {
    out += `<path d="M0,${y}H${W}" class="si-rule"/>`; y += 14;
    const frames = Object.values(scene.outputs)[0];
    const head = [sceneTitle(scene), ...paramText(scene.parameters)];
    const top = y;
    if (!wide) { head.forEach((l, i) => { out += text(0, y + 13, l, i ? 'si-param' : 'si-head'); y += 20; }); y += 6; }
    // One sub-row per partition (order of first appearance); within a partition, the first sub-row whose frames do not overlap.
    const rows = [];
    for (const f of frames) {
      const cols = f.items.map(col);
      const a = Math.min(...cols); const b = Math.max(...cols);
      const part = JSON.stringify(f.window.partition);
      let row = rows.find((r) => r.part === part && r.end < a);
      if (!row) { row = { part, end: -1, frames: [] }; rows.push(row); }
      row.end = b; row.frames.push({ a, b, cols, f });
    }
    rows.sort((p, q) => frames.findIndex((f) => JSON.stringify(f.window.partition) === p.part) - frames.findIndex((f) => JSON.stringify(f.window.partition) === q.part));
    const fy = y;
    rows.forEach((row, ri) => {
      const ry = fy + ri * (H + 14);
      for (const fr of row.frames) {
        const x1 = X0 + fr.a * CELL + (wide ? 0 : 0); const x2 = X0 + (fr.b + 1) * CELL;
        out += `<rect x="${r1(x1 + 0.5)}" y="${ry}" width="${r1(x2 - x1 - 1)}" height="${H + 8}" rx="7" class="si-frame${fr.f.window.partial ? ' si-frame--partial' : ''}"/>`;
        fr.f.items.forEach((v, i) => { out += chip(X0 + fr.cols[i] * CELL + (CELL - CW) / 2, ry + 4, CW, H, tokText(v), cls(v)); });
      }
    });
    y = fy + rows.length * (H + 14);
    if (wide) { head.forEach((l, i) => { out += text(0, top + 17 + i * 20, l, i ? 'si-param' : 'si-head'); }); y = Math.max(y, top + head.length * 20 + 8); }
    y += 4;
  }
  return { w: W, h: Math.ceil(y), body: out };
}

/**
 * One SVG. `variant`: 'wide' | 'narrow' (the page ships both and a container query picks one).
 * `labels`: { title, desc, sceneTitle(scene) }.
 */
export function stdIllustration(pipe, illustration, scenes, { variant, id, labels }) {
  const wide = variant === 'wide';
  const draw = illustration.layout === 'timeline' ? timeline : lanes;
  const { w, h, body } = draw(pipe, illustration, scenes, { wide, sceneTitle: labels.sceneTitle });
  const pad = 2;
  return {
    width: w + pad * 2, height: h + pad * 2,
    svg: `<svg class="std-illus-svg std-illus-svg--${variant}" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}" width="${w + pad * 2}" height="${h + pad * 2}" style="max-width:${Math.round((w + pad * 2) * (wide ? 1.15 : 1.5))}px" role="img" aria-labelledby="${id}-t ${id}-d"><title id="${id}-t">${esc(labels.title)}</title><desc id="${id}-d">${esc(labels.desc)}</desc>${body}</svg>`,
  };
}
export const ILLUSTRATION_FONT = FONT;
