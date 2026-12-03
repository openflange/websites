// Shared progressive enhancement for all three sites. Everything here is optional:
// pages are complete static HTML without it (search excepted).
const doc = document;
const root = doc.documentElement;

/* ---- strings (from the page's dictionary; English fallbacks keep the script self-contained) ---- */
let STR = {};
try { STR = JSON.parse(doc.getElementById('of-i18n')?.textContent || '{}'); } catch {}
const tr = (key, vars = {}) => String(STR[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
// Copy-button labels are translated at build time; nothing to rewrite here.
const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));

/* ---- theme: light / dark / system (default). The inline head script has already applied a stored choice. ---- */
const themeGroup = doc.querySelector('[data-theme-switch]');
if (themeGroup) {
  themeGroup.hidden = false;
  const radios = [...themeGroup.querySelectorAll('[role=radio]')];
  const stored = () => { try { const v = localStorage.getItem('of-theme'); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; } };
  const show = (value) => { for (const r of radios) { const on = r.dataset.themeValue === value; r.setAttribute('aria-checked', String(on)); r.tabIndex = on ? 0 : -1; } };
  const apply = (value, focus) => {
    if (value === 'system') delete root.dataset.theme; else root.dataset.theme = value; // system = follow prefers-color-scheme live (CSS light-dark())
    try { if (value === 'system') localStorage.removeItem('of-theme'); else localStorage.setItem('of-theme', value); } catch {}
    show(value);
    if (focus) radios.find((r) => r.dataset.themeValue === value)?.focus();
  };
  show(stored());
  themeGroup.addEventListener('click', (e) => { const r = e.target.closest('[role=radio]'); if (r) apply(r.dataset.themeValue); });
  themeGroup.addEventListener('keydown', (e) => {
    const i = radios.indexOf(doc.activeElement);
    if (i < 0) return;
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); apply(radios[(i + d + radios.length) % radios.length].dataset.themeValue, true); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); apply(radios[i].dataset.themeValue); }
  });
  addEventListener('storage', (e) => { if (e.key === 'of-theme') { const v = stored(); if (v === 'system') delete root.dataset.theme; else root.dataset.theme = v; show(v); } });
}

/* ---- mobile navigation ---- */
const header = doc.querySelector('[data-site-header]');
const navBtn = doc.querySelector('[data-nav-toggle]');
const nav = doc.getElementById('site-nav');
if (header && navBtn && nav) {
  header.dataset.js = '';
  const setOpen = (open) => {
    navBtn.setAttribute('aria-expanded', String(open));
    nav.toggleAttribute('data-open', open);
  };
  navBtn.addEventListener('click', () => setOpen(navBtn.getAttribute('aria-expanded') !== 'true'));
  header.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navBtn.getAttribute('aria-expanded') === 'true') { setOpen(false); navBtn.focus(); }
  });
}

/* ---- copy buttons + heading copy-link ---- */
let live;
function announce(msg) {
  if (!live) {
    live = doc.createElement('div');
    live.className = 'visually-hidden';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    doc.body.append(live);
  }
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = msg; });
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
if (navigator.clipboard) {
  // copy buttons are revealed by html[data-clip] (set in the inline head script), not node by node
  doc.addEventListener('click', async (e) => {
    const btn = e.target.closest?.('[data-copy]');
    if (btn) {
      const scope = btn.closest('.codeblock, .io-cell, .window');
      const pre = scope?.matches('.window')
        ? [...scope.querySelectorAll('.tab-panel')].find((p) => getComputedStyle(p).display !== 'none')?.querySelector('pre') ?? scope.querySelector('pre')
        : scope?.querySelector('pre');
      if (!pre) return;
      const ok = await copyText(pre.innerText.replace(/\n$/, ''));
      const lbl = btn.querySelector('[data-copy-label]') ?? btn;
      const old = lbl.textContent;
      lbl.textContent = ok ? tr('copied') : tr('copyFailed');
      btn.toggleAttribute('data-copied', ok);
      announce(ok ? tr('copiedAnnounce') : tr('copyFailed'));
      setTimeout(() => { lbl.textContent = old; btn.removeAttribute('data-copied'); }, 1600);
      return;
    }
    const a = e.target.closest?.('[data-copy-link]');
    if (a) {
      const ok = await copyText(new URL(a.getAttribute('href'), location.href).href);
      if (ok) {
        a.setAttribute('data-copied', '');
        announce(tr('linkCopied'));
        setTimeout(() => a.removeAttribute('data-copied'), 1600);
      }
    }
  });
}

/* ---- scroll-spy for the on-this-page list ---- */
const tocLinks = [...doc.querySelectorAll('.toc a[href^="#"]')];
if (tocLinks.length) {
  const byId = new Map(tocLinks.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const heads = [...byId.keys()].map((id) => doc.getElementById(id)).filter(Boolean);
  let current = null;
  const tocEl = doc.querySelector('.toc');
  const mark = () => {
    if (!tocEl.offsetParent) return; // the list is not displayed (narrow screens): nothing to highlight, no layout reads
    let active = heads[0];
    for (const h of heads) if (h.getBoundingClientRect().top <= 120) active = h;
    if (active === current) return;
    if (current) byId.get(current.id)?.removeAttribute('aria-current');
    current = active;
    if (active) byId.get(active.id)?.setAttribute('aria-current', 'location');
  };
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; mark(); });
  }, { passive: true });
  // Non-critical: the first measurement touches every heading, so it waits for an idle period (long specifications).
  idle(mark);
}

/* ---- site search ---- */
const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const dialog = doc.getElementById('search-dialog');
const searchLink = doc.querySelector('[data-search-link]');
let openSearch = null;

if (dialog && typeof dialog.showModal === 'function') {
  const input = doc.getElementById('search-dialog-input');
  const status = doc.getElementById('search-dialog-status');
  const list = doc.getElementById('search-dialog-results');
  let pagefind; let loading; let seq = 0; let timer;
  for (const b of doc.querySelectorAll('[data-search-open]')) b.hidden = false;

  // Pagefind is loaded on first use only (never on page load).
  const load = () => {
    loading ??= (async () => {
      const path = '/pagefind/pagefind.js';
      const mod = await import(/* @vite-ignore */ path);
      await mod.options({ excerptLength: 18 });
      await mod.init();
      pagefind = mod;
    })();
    return loading;
  };
  const render = async (q) => {
    const mine = ++seq;
    if (!q) { list.replaceChildren(); status.textContent = tr('searchHint'); return; }
    try {
      await load();
      const res = await pagefind.search(q);
      if (mine !== seq) return;
      const top = await Promise.all(res.results.slice(0, 8).map((r) => r.data()));
      if (mine !== seq) return;
      list.replaceChildren(...top.map((d) => {
        const li = doc.createElement('li');
        const a = doc.createElement('a');
        a.href = d.url;
        const t = doc.createElement('strong');
        t.textContent = d.meta?.title ?? d.url;
        const x = doc.createElement('span');
        x.innerHTML = d.excerpt; // Pagefind excerpts are HTML-escaped page text plus <mark>
        a.append(t, x);
        li.append(a);
        return li;
      }));
      const n = res.results.length;
      status.textContent = n === 0 ? tr('searchNone', { q }) : n === 1 ? tr('searchOne', { q }) : tr('searchMany', { q, n });
    } catch {
      if (mine !== seq) return;
      list.replaceChildren();
      status.textContent = tr('searchError');
    }
  };
  openSearch = () => {
    if (dialog.open) return;
    dialog.showModal();
    input.focus();
    input.select();
    load().catch(() => {});
  };
  doc.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-search-open]')) openSearch();
    else if (e.target.closest?.('[data-search-close]')) dialog.close();
    else if (e.target === dialog) dialog.close(); // backdrop
  });
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => render(input.value.trim()), 120);
  });
  // Escape always closes (a search input would otherwise only clear itself first); Tab cycles inside the dialog.
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); dialog.close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dialog.querySelectorAll('input, button, a[href]')].filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('a')?.focus(); }
    else if (e.key === 'Enter') { const first = list.querySelector('a'); if (first) location.href = first.href; }
  });
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const links = [...list.querySelectorAll('a')];
    const i = links.indexOf(doc.activeElement);
    e.preventDefault();
    if (e.key === 'ArrowUp' && i <= 0) input.focus();
    else links[Math.min(links.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  });
} else if (searchLink) {
  // Registry: the directory search lives on the home page.
  openSearch = () => {
    const q = doc.getElementById('dir-q');
    if (q) { q.focus(); q.scrollIntoView({ block: 'center' }); } else location.href = searchLink.href;
  };
}
if (openSearch) {
  doc.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ((k === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey) || (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target))) {
      e.preventDefault();
      openSearch();
    }
  });
}
