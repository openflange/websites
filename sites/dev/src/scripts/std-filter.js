// Quick filter of the standard-pipe catalogue. Progressive enhancement: without this script every card is visible
// and the filter bar stays hidden. Strings come from the page dictionary (#of-i18n).
const bar = document.querySelector('[data-std-filter]');
if (bar) {
  let S = {};
  try { S = JSON.parse(document.getElementById('of-i18n')?.textContent || '{}'); } catch {}
  const input = bar.querySelector('input');
  const chips = [...bar.querySelectorAll('[data-std-role]')];
  const status = bar.querySelector('[data-std-status]');
  const cards = [...document.querySelectorAll('[data-std-card]')];
  const groups = [...document.querySelectorAll('[data-std-group]')];
  let role = '';
  const apply = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const c of cards) {
      const hit = (!role || c.dataset.role === role) && words.every((w) => c.dataset.search.includes(w));
      c.hidden = !hit;
      if (hit) n++;
    }
    for (const g of groups) g.hidden = !g.querySelector('[data-std-card]:not([hidden])');
    for (const b of chips) b.setAttribute('aria-pressed', String(b.dataset.stdRole === role));
    const msg = n ? S.stdShown : S.stdNone;
    status.textContent = words.length || role ? String(msg ?? '').replace('{count}', n).replace('{total}', cards.length) : '';
  };
  input.addEventListener('input', apply);
  for (const b of chips) b.addEventListener('click', () => { role = b.dataset.stdRole; apply(); });
  bar.hidden = false;
  apply();
}
