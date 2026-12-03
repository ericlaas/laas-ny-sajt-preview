/* LAAS · FAQ: a search over every question and answer, and a link to one question opens it. No libraries. */
(() => {
  'use strict';
  const root = document.querySelector('[data-faq]');
  const search = document.querySelector('[data-faq-search]'), none = document.querySelector('[data-faq-none]');
  if (!root || !search || !none) return;
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const groups = [...root.querySelectorAll('.faq__group')];
  const items = groups.flatMap(g => [...g.querySelectorAll('details')].map(d => ({ d, g, text: norm(d.textContent) })));

  /* every word somewhere in the question or its answer, in any order ("battery charge" finds "charge the battery") */
  const filter = () => {
    const words = norm(search.value.trim()).split(/\s+/).filter(Boolean);
    const seen = new Map(groups.map(g => [g, 0]));
    let hits = 0;
    for (const it of items) {
      const on = words.every(w => it.text.includes(w));
      it.d.hidden = !on;
      if (on) { hits++; seen.set(it.g, seen.get(it.g) + 1); }
    }
    groups.forEach(g => { g.hidden = !seen.get(g); });
    root.classList.toggle('is-search', words.length > 0);
    root.hidden = hits === 0;
    none.hidden = hits > 0;
  };
  search.addEventListener('input', filter);
  const asked = new URLSearchParams(location.search).get('q');               // from the search box on the guides page
  if (asked) { search.value = asked; filter(); }

  /* #q-battery-0 (the Popular links, or a link from another page) opens that question */
  const open = () => {
    const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el || el.tagName !== 'DETAILS') return;
    if (search.value) { search.value = ''; filter(); }
    el.open = true;
    el.scrollIntoView({ block: 'center' });
  };
  addEventListener('hashchange', open);
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#q-"]'); if (a && a.getAttribute('href') === location.hash) open(); });
  open();
})();
