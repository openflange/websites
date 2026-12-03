// Shared progressive enhancement for all three sites. Everything here is optional:
// pages are complete static HTML without it (search excepted).
const doc = document;
const root = doc.documentElement;

/* ---- theme toggle (persisted; system preference applies until first use) ---- */
const themeBtn = doc.querySelector('[data-theme-toggle]');
if (themeBtn) {
  themeBtn.hidden = false;
  const current = () => root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const label = () => themeBtn.setAttribute('aria-label', `Switch to ${current() === 'dark' ? 'light' : 'dark'} theme`);
  label();
  themeBtn.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('of-theme', next); } catch {}
    label();
  });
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
  for (const b of doc.querySelectorAll('[data-copy]')) b.hidden = false;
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
      lbl.textContent = ok ? 'Copied' : 'Copy failed';
      btn.toggleAttribute('data-copied', ok);
      announce(ok ? 'Copied to clipboard' : 'Copy failed');
      setTimeout(() => { lbl.textContent = old; btn.removeAttribute('data-copied'); }, 1600);
      return;
    }
    const a = e.target.closest?.('[data-copy-link]');
    if (a) {
      const ok = await copyText(new URL(a.getAttribute('href'), location.href).href);
      if (ok) {
        a.setAttribute('data-copied', '');
        announce('Link copied to clipboard');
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
  const mark = () => {
    let active = heads[0];
    for (const h of heads) if (h.getBoundingClientRect().top <= 120) active = h;
    for (const a of tocLinks) a.removeAttribute('aria-current');
    if (active) byId.get(active.id)?.setAttribute('aria-current', 'location');
  };
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; mark(); });
  }, { passive: true });
  mark();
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
    if (!q) { list.replaceChildren(); status.textContent = 'Type to search this site.'; return; }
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
      status.textContent = n === 0 ? `No results for “${q}”.` : `${n} result${n === 1 ? '' : 's'} for “${q}”${n > 8 ? ' — showing the first 8' : ''}.`;
    } catch {
      if (mine !== seq) return;
      list.replaceChildren();
      status.textContent = 'Search is unavailable: the search index could not be loaded. It exists only in built sites (not in dev mode).';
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
