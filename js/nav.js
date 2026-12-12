// Navigation behaviour: dropdown groups, hamburger menu, keyboard support. Page switching stays in switchPublicTab (js/app.js).
(function () {
  'use strict';
  const nav = document.querySelector('.rbn'); if (!nav) return;
  const burger = nav.querySelector('.rbn-burger'), groups = [...nav.querySelectorAll('.rbn-group')];
  const wide = () => window.matchMedia('(min-width: 1024px)').matches;
  function closeGroups(except) { groups.forEach((g) => { if (g !== except) { g.classList.remove('open'); g.querySelector('.rbn-trigger').setAttribute('aria-expanded', 'false'); } }); }
  function closeAll(focus) { closeGroups(); nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-label', 'Open menu'); if (focus) burger.focus(); }
  window.closeNav = () => closeAll(false);
  burger.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open'); nav.classList.toggle('is-open', open); burger.setAttribute('aria-expanded', String(open)); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); if (!open) closeGroups();
  });
  groups.forEach((g) => {
    const t = g.querySelector('.rbn-trigger');
    t.addEventListener('click', () => { const open = !g.classList.contains('open'); closeGroups(g); g.classList.toggle('open', open); t.setAttribute('aria-expanded', String(open)); });
    t.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); g.classList.add('open'); t.setAttribute('aria-expanded', 'true'); const f = g.querySelector('.rbn-item'); if (f) f.focus(); } });
    g.addEventListener('keydown', (e) => {
      const items = [...g.querySelectorAll('.rbn-item')], i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i > -1) { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp' && i > -1) { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      if (e.key === 'Escape') { closeGroups(); t.focus(); }
    });
    if (window.matchMedia('(hover: hover)').matches) { g.addEventListener('mouseenter', () => { if (wide()) closeGroups(g); }); g.addEventListener('mouseleave', () => { if (wide()) { g.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); } }); }
  });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) closeAll(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) closeAll(true); });
  window.addEventListener('resize', () => { if (wide()) closeAll(false); });
})();
