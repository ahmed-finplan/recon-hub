/* menu.js - collapsible side menu (right side in Arabic RTL, left in English) */
(function () {
  const h = document.querySelector('header'); if (!h) return;
  const b = document.createElement('button'); b.className = 'menubtn'; b.id = 'menubtn'; b.setAttribute('aria-label', 'menu'); b.textContent = '☰ القائمة';
  h.appendChild(b);
  const mobile = () => window.innerWidth < 900;
  const set = on => { document.body.classList.toggle('menu-open', on); const en = window.I18N && I18N.en && I18N.en(); b.textContent = '☰ ' + (en ? 'Menu' : 'القائمة'); };
  set(!mobile());
  b.onclick = () => set(!document.body.classList.contains('menu-open'));
  document.getElementById('tabs').addEventListener('click', e => { if (e.target.closest('button') && mobile()) setTimeout(() => set(false), 0); });
  document.getElementById('lang').addEventListener('click', () => setTimeout(() => set(document.body.classList.contains('menu-open')), 0));
  window.addEventListener('resize', () => { if (mobile()) set(false); });
})();
