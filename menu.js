/* menu.js - collapsible side menu (right side in Arabic RTL, left in English) */
(function () {
  const h = document.querySelector('header'); if (!h) return;
  const b = document.createElement('button'); b.className = 'menubtn'; b.id = 'menubtn'; b.setAttribute('aria-label', 'menu'); b.textContent = '☰ القائمة';
  h.appendChild(b);
  const mobile = () => window.innerWidth < 1100;
  const set = on => { document.body.classList.toggle('menu-open', on); const en = window.I18N && I18N.en && I18N.en(); b.textContent = '☰ ' + (en ? 'Menu' : 'القائمة'); };
  const fit = () => { const n = document.querySelector('nav'); if (n && !mobile()) n.style.top = h.offsetHeight + 'px'; else if (n) n.style.top = ''; };
  set(!mobile()); fit(); window.addEventListener('resize', fit); setInterval(fit, 1500);
  b.onclick = () => set(!document.body.classList.contains('menu-open'));
  document.getElementById('tabs').addEventListener('click', e => { if (e.target.closest('button') && mobile()) setTimeout(() => set(false), 0); });
  document.addEventListener('change', e => { if (e.target && (e.target.id === 'lang' || e.target.id === 'set-lang')) setTimeout(() => set(document.body.classList.contains('menu-open')), 0); });
  window.addEventListener('resize', () => { if (mobile()) set(false); });
})();
