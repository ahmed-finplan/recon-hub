/* menu.js - collapsible side menu (right side in Arabic RTL, left in English) */
(function () {
  const h = document.querySelector('header'); if (!h) return;
  const b = document.createElement('button'); b.className = 'menubtn'; b.id = 'menubtn'; b.setAttribute('aria-label', 'menu'); b.textContent = '☰ القائمة';
  h.appendChild(b);
  const mobile = () => window.innerWidth < 1100;
  const set = on => { document.body.classList.toggle('menu-open', on); const en = window.I18N && I18N.en && I18N.en(); b.textContent = '☰ ' + (en ? 'Menu' : 'القائمة'); };
  const fit = () => { const n = document.querySelector('nav'); if (n && !mobile()) n.style.top = h.offsetHeight + 'px'; else if (n) n.style.top = ''; };
  set(!mobile()); fit(); window.addEventListener('resize', fit);
  b.onclick = () => set(!document.body.classList.contains('menu-open'));
  document.getElementById('tabs').addEventListener('click', e => { if (e.target.closest('button[data-t]') && mobile()) setTimeout(() => set(false), 0); });
  document.addEventListener('change', e => { if (e.target && (e.target.id === 'lang' || e.target.id === 'set-lang')) setTimeout(() => set(document.body.classList.contains('menu-open')), 0); });
  window.addEventListener('resize', () => { if (mobile()) set(false); });

  // quick menu search: filters menu items by name, hides empty groups
  const nav = document.getElementById('tabs');
  if (nav && !document.getElementById('menu-search')) {
    const si = document.createElement('input'); si.id = 'menu-search'; si.type = 'search';
    si.placeholder = '🔍 بحث في القائمة…'; si.setAttribute('aria-label', 'بحث في القائمة');
    si.style.cssText = 'width:calc(100% - 16px);margin:4px 8px 8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff;font:inherit;box-sizing:border-box';
    nav.prepend(si);
    const nz = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    const apply = () => { const q = nz(si.value).trim(); nav.classList.toggle('searching', !!q); let grp = null, any = false;
      [...nav.children].forEach(el => { if (el === si) return; if (el.classList.contains('mgrp')) { if (grp) grp.style.display = any ? '' : 'none'; grp = el; any = false; }
        else { const hit = !q || nz(el.textContent).includes(q) || el.classList.contains('on'); el.style.display = hit ? '' : 'none'; if (hit) any = true; } });
      if (grp) grp.style.display = any ? '' : 'none'; };
    si.addEventListener('input', apply);
    new MutationObserver(() => { if (!nav.contains(si)) nav.prepend(si); if (si.value) apply(); }).observe(nav, { childList: true });
  }
})();
