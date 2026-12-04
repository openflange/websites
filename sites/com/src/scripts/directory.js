// Directory search for openflange.com.
// Pagefind is a static index downloaded by the browser (no search API). It is loaded on first
// interaction, or immediately when the URL already carries a query or filters.
// Pagefind keeps one index per <html lang>, so /ru/ searches Russian pages and returns /ru/pipes/… URLs.
// Every user-visible string comes from the page (#of-i18n, keys dir.*): there are no literals here.
const root = document.querySelector('[data-directory]');
if (root) init(root);

function init(root) {
  const $ = (sel) => root.querySelector(sel);
  const form = document.getElementById('dir-form');
  const input = document.getElementById('dir-q');
  const filtersEl = $('#dir-filters');
  const backdrop = $('[data-filters-backdrop]');
  const openBtn = $('[data-filters-open]');
  const clearBtn = $('[data-clear]');
  const filterCount = $('[data-filter-count]');
  const status = $('#dir-status');
  const list = $('#dir-results');
  const stateEl = $('#dir-state');
  const moreBtn = $('#dir-more');
  const active = $('#dir-active');
  const total = Number(root.dataset.total);
  const KEYS = [...root.querySelectorAll('fieldset[data-facet]')].map((f) => f.dataset.facet);
  const boxes = [...filtersEl.querySelectorAll('input[type=checkbox]')];
  const initialHTML = list.innerHTML;
  const initialCounts = new Map(boxes.map((b) => [b, b.closest('label').querySelector('[data-count]').textContent]));
  const DEBOUNCE = 120;
  const PAGE = 24;
  const CHUNK = 6;
  const icon = (name, attr = 'data-icon') => root.querySelector(`template[${attr}="${name}"]`)?.content.firstElementChild?.cloneNode(true) ?? document.createTextNode('');
  const labelFor = (key, value) => boxes.find((b) => b.name === key && b.value === value)?.closest('label').querySelector('.f-name').textContent ?? value;
  const lang = document.documentElement.lang || 'en';
  const dataLang = lang === 'en' ? null : 'en'; // registry metadata is shown as published (English)
  let STR = {};
  try { STR = JSON.parse(document.getElementById('of-i18n')?.textContent || '{}'); } catch {}
  const tr = (key, vars = {}) => String(STR[`dir.${key}`] ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  let rules;
  try { rules = new Intl.PluralRules(lang); } catch { rules = new Intl.PluralRules('en'); }
  // CLDR category (one / few / many / other): the dictionaries carry all four forms for every counted phrase.
  const trN = (key, n, vars = {}) => { const c = rules.select(n); return tr(`${key}.${`dir.${key}.${c}` in STR ? c : 'other'}`, { n, ...vars }); };
  const plural = (n) => trN('count', n);

  let state = read();
  let seq = 0;
  let pagefind;
  let loading;
  let timer;
  let pending = []; // results not yet rendered
  let shown = 0;

  /* ---------- URL <-> state ---------- */
  function read() {
    const p = new URLSearchParams(location.search);
    const s = { q: (p.get('q') ?? '').trim(), filters: {} };
    for (const k of KEYS) s.filters[k] = p.getAll(k).filter(Boolean);
    return s;
  }
  function toUrl(s) {
    const p = new URLSearchParams();
    if (s.q) p.set('q', s.q);
    for (const k of KEYS) for (const v of s.filters[k]) p.append(k, v);
    const qs = p.toString();
    return location.pathname + (qs ? `?${qs}` : '');
  }
  function write(mode) {
    const url = toUrl(state);
    if (url === location.pathname + location.search) return;
    history[mode === 'push' ? 'pushState' : 'replaceState']({ of: 1 }, '', url);
  }
  const nFilters = (s) => KEYS.reduce((n, k) => n + s.filters[k].length, 0);
  const isEmpty = (s) => !s.q && nFilters(s) === 0;
  function syncControls() {
    if (input.value.trim() !== state.q) input.value = state.q;
    for (const b of boxes) b.checked = state.filters[b.name]?.includes(b.value) ?? false;
    const n = nFilters(state);
    clearBtn.hidden = n === 0;
    filterCount.textContent = n ? `(${n})` : '';
    active.replaceChildren(...KEYS.flatMap((k) => state.filters[k].map((v) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.remove = k;
      b.value = v;
      b.append(`${labelFor(k, v)} `, icon('close'));
      b.setAttribute('aria-label', tr('removeFilter', { label: labelFor(k, v) }));
      li.append(b);
      return li;
    })));
    active.hidden = n === 0;
  }

  /* ---------- Pagefind ---------- */
  function load() {
    loading ??= (async () => {
      const path = '/pagefind/pagefind.js';
      const mod = await import(/* @vite-ignore */ path);
      await mod.options({ excerptLength: 22 });
      await mod.init();
      pagefind = mod;
      return mod;
    })();
    loading.catch(() => { loading = undefined; }); // allow a retry after a failure
    return loading;
  }
  function pfFilters(s) {
    const f = { kind: 'pipe' };
    for (const k of KEYS) if (s.filters[k].length) f[k] = { any: s.filters[k] };
    return f;
  }

  /* ---------- rendering ---------- */
  function chip(text, cls) {
    const s = document.createElement('span');
    s.className = `chip ${cls}`;
    s.textContent = text;
    return s;
  }
  function card(d) {
    const m = d.meta ?? {};
    const f = d.filters ?? {};
    const li = document.createElement('li');
    li.className = 'pipe-card' + (m.deprecated ? ' pipe-card--deprecated' : '') + (m.unpublished ? ' pipe-card--unpublished' : '');
    const head = document.createElement('div');
    head.className = 'pipe-card-head';
    const h = document.createElement('h3');
    const a = document.createElement('a');
    a.href = d.url; // as returned by Pagefind: already language-specific
    a.textContent = m.title ?? d.url;
    if (dataLang) a.lang = dataLang;
    h.append(a);
    head.append(h);
    if (m.deprecated) { const p = document.createElement('span'); p.className = 'pill pill--deprecated'; p.textContent = tr('deprecated'); head.append(p); }
    const id = document.createElement('p');
    id.className = 'pipe-id';
    const idText = document.createElement('span');
    idText.textContent = m.id ?? '';
    id.append(idText);
    if (m.version) { const v = document.createElement('span'); v.className = 'ver'; v.textContent = `v${m.version}`; id.append(v); }
    const desc = document.createElement('p');
    desc.className = 'pipe-desc';
    // backticked spans of the published description become <code> (as on the server-rendered cards)
    String(m.description ?? '').split(/\x60([^\x60]+)\x60/).forEach((part, i) => {
      if (!(i % 2)) { if (part) desc.append(part); return; }
      const c = document.createElement('code');
      c.textContent = part;
      desc.append(c);
    });
    if (dataLang) desc.lang = dataLang;
    let flags = '';
    if (m.unpublished) {
      flags = document.createElement('p');
      flags.className = 'pipe-flags';
      const p = document.createElement('span');
      p.className = 'pill pill--planned';
      p.textContent = tr('unpublished');
      flags.append(p);
    }
    const meta = document.createElement('div');
    meta.className = 'card-meta';
    for (const l of f.language ?? []) meta.append(chip(labelFor('language', l), `chip--${l.toLowerCase().replace(/[^a-z0-9-]/g, '')}`));
    for (const t of f.distribution ?? []) { const c = chip('', 'chip--plain'); c.append(icon(t, 'data-dist-icon'), labelFor('distribution', t)); meta.append(c); }
    for (const l of f.license ?? []) meta.append(chip(l, 'chip--plain'));
    li.append(head, id, flags, desc, meta);
    return li;
  }
  function showState(kind, title, text, withClear) {
    const box = document.createElement('div');
    box.className = `dir-state${kind === 'error' ? ' dir-state--error' : ''}`;
    const h = document.createElement('h3');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = text;
    box.append(icon(kind === 'error' ? 'alert' : 'inbox'), h, p);
    if (withClear) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'button button--ghost';
      b.dataset.reset = '';
      b.textContent = tr('reset');
      const w = document.createElement('p');
      w.append(b);
      box.append(w);
    }
    stateEl.replaceChildren(box);
    stateEl.hidden = false;
  }
  function setCounts(counts) {
    for (const b of boxes) {
      const el = b.closest('label').querySelector('[data-count]');
      el.textContent = counts ? String(counts[b.name]?.[b.value] ?? 0) : initialCounts.get(b);
    }
  }
  async function renderMore(mine, q, limit, replace) {
    let first = replace;
    let budget = limit;
    while (pending.length && budget > 0) {
      const chunk = pending.splice(0, Math.min(CHUNK, budget));
      budget -= chunk.length;
      const data = await Promise.all(chunk.map((r) => r.data()));
      if (mine !== seq) return;
      const nodes = data.map((d) => card(d));
      if (first) { list.replaceChildren(...nodes); first = false; } else list.append(...nodes);
      shown += nodes.length;
    }
    moreBtn.hidden = pending.length === 0;
    if (!moreBtn.hidden) moreBtn.textContent = tr('more', { n: Math.min(PAGE, pending.length) });
  }

  async function run({ keep = 0 } = {}) {
    const mine = ++seq;
    const s = { q: state.q, filters: Object.fromEntries(KEYS.map((k) => [k, [...state.filters[k]]])) };
    clearTimeout(timer);
    syncControls();
    list.removeAttribute('aria-busy');
    if (isEmpty(s)) {
      pending = []; shown = total;
      list.innerHTML = initialHTML;
      list.hidden = false;
      stateEl.hidden = true;
      moreBtn.hidden = true;
      setCounts(null);
      status.textContent = plural(total);
      return;
    }
    // No spinner flash: only show a loading state if the answer takes longer than 200 ms.
    timer = setTimeout(() => {
      if (mine !== seq) return;
      list.setAttribute('aria-busy', 'true');
      if (!pagefind) status.textContent = tr('loading');
      if (!list.children.length) list.replaceChildren(...Array.from({ length: 3 }, () => Object.assign(document.createElement('li'), { className: 'skeleton' })));
    }, 200);
    let res;
    try {
      const pf = await load();
      res = await pf.search(s.q || null, { filters: pfFilters(s), ...(s.q ? {} : { sort: { name: 'asc' } }) });
    } catch {
      if (mine !== seq) return;
      clearTimeout(timer);
      list.removeAttribute('aria-busy');
      list.innerHTML = initialHTML;
      moreBtn.hidden = true;
      status.textContent = tr('unavailable');
      showState('error', tr('errorTitle'), tr('errorText'), false);
      return;
    }
    if (mine !== seq) return;
    clearTimeout(timer);
    list.removeAttribute('aria-busy');
    const n = res.results.length;
    setCounts(res.filters);
    const nf = nFilters(s);
    const kind = s.q ? (nf ? 'QF' : 'Q') : 'F'; // which sentence: query, filters, or both
    const vars = { q: s.q, f: trN('filters', nf) };
    if (n === 0) {
      pending = []; shown = 0;
      list.replaceChildren();
      list.hidden = true;
      moreBtn.hidden = true;
      status.textContent = tr(`none${kind}`, vars);
      showState('empty', tr('noneTitle'), tr(`empty${kind}`, vars), true);
      return;
    }
    stateEl.hidden = true;
    list.hidden = false;
    status.textContent = trN(`found${kind}`, n, vars);
    pending = [...res.results];
    shown = 0;
    await renderMore(mine, s.q, Math.max(PAGE, keep), true);
  }

  /* ---------- events ---------- */
  let debounce;
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const q = input.value.trim();
      if (q === state.q) return;
      const wasEmpty = isEmpty(state);
      state.q = q;
      write(wasEmpty ? 'push' : 'replace'); // one history entry per search, not per keystroke
      run();
    }, DEBOUNCE);
  });
  input.addEventListener('focus', () => { load().catch(() => {}); }, { once: true });
  filtersEl.addEventListener('pointerenter', () => { load().catch(() => {}); }, { once: true });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(debounce);
    state.q = input.value.trim();
    write('replace');
    run();
  });
  filtersEl.addEventListener('change', (e) => {
    const b = e.target;
    if (!b.matches?.('input[type=checkbox]')) return;
    const set = new Set(state.filters[b.name]);
    b.checked ? set.add(b.value) : set.delete(b.value);
    state.filters[b.name] = [...set];
    state.q = input.value.trim(); // a filter change never loses the query being typed
    clearTimeout(debounce);
    write('push');
    run();
  });
  function reset(keepQuery) {
    for (const k of KEYS) state.filters[k] = [];
    if (!keepQuery) state.q = '';
    write('push');
    run();
  }
  clearBtn.addEventListener('click', () => reset(true));
  root.addEventListener('click', (e) => {
    const rm = e.target.closest?.('[data-remove]');
    if (rm) {
      state.filters[rm.dataset.remove] = state.filters[rm.dataset.remove].filter((v) => v !== rm.value);
      write('push');
      run();
      (active.querySelector('button') ?? input).focus();
    } else if (e.target.closest?.('[data-reset]')) { reset(false); input.focus(); }
  });
  moreBtn.addEventListener('click', async () => {
    const before = list.children.length;
    await renderMore(seq, state.q, PAGE, false);
    list.children[before]?.querySelector('a')?.focus();
  });
  addEventListener('popstate', () => { state = read(); run(); });

  /* ---------- keyboard: ArrowDown from the search box into the results, arrows between results ---------- */
  const firstLink = (li) => li?.querySelector('a');
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || e.altKey || e.ctrlKey || e.metaKey || list.hidden) return;
    const a = firstLink(list.querySelector('li:not(.skeleton)'));
    if (a) { e.preventDefault(); a.focus(); }
  });
  list.addEventListener('keydown', (e) => {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey || e.ctrlKey || e.metaKey) return;
    const li = e.target.closest?.('#dir-results > li');
    if (!li) return;
    const to = e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling;
    if (to) { if (firstLink(to)) { e.preventDefault(); firstLink(to).focus(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); input.focus(); }
  });
  // "/" and Ctrl/Cmd-K focus #dir-q: handled by the shared site script (packages/ui/src/scripts/site.js).

  /* ---------- mobile filter sheet ---------- */
  const sheet = (open) => {
    filtersEl.toggleAttribute('data-open', open);
    backdrop.toggleAttribute('data-open', open);
    openBtn.setAttribute('aria-expanded', String(open));
    if (open) (filtersEl.querySelector('input') ?? filtersEl).focus(); else openBtn.focus();
  };
  openBtn.addEventListener('click', () => sheet(true));
  backdrop.addEventListener('click', () => sheet(false));
  filtersEl.addEventListener('click', (e) => { if (e.target.closest('[data-filters-close]')) sheet(false); });
  filtersEl.addEventListener('keydown', (e) => {
    if (!filtersEl.hasAttribute('data-open')) return;
    if (e.key === 'Escape') { e.preventDefault(); sheet(false); return; }
    if (e.key !== 'Tab') return;
    const f = [...filtersEl.querySelectorAll('button, input')].filter((el) => !el.hidden && el.offsetParent !== null);
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- back/forward: restore results and scroll without a flash ---------- */
  const KEY = `of-dir-${lang}`; // one saved state per language: /ru/ results must not be restored on /
  addEventListener('pagehide', () => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ url: location.search, html: list.innerHTML, shown: list.children.length, y: scrollY, status: status.textContent })); } catch {}
  });

  filtersEl.hidden = false;
  openBtn.hidden = false;
  let keep = 0;
  if (!isEmpty(state)) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
      const nav = performance.getEntriesByType('navigation')[0]?.type;
      if (saved && saved.url === location.search && nav === 'back_forward') {
        list.innerHTML = saved.html;
        status.textContent = saved.status;
        keep = saved.shown;
        history.scrollRestoration = 'manual';
        scrollTo(0, saved.y);
      } else list.replaceChildren(); // deep link: do not show unfiltered pipes first
    } catch {}
    run({ keep });
  } else syncControls();
  if (location.hash === '#search' && isEmpty(state)) input.focus({ preventScroll: true });
}
