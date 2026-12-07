/* settings-ui.js - companies and their own API connection (kept only in this browser; nothing is in the published code) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s);
  const KEY = 'rh_companies_v1';
  let ST = { active: '', items: [] };
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && Array.isArray(j.items)) ST = j; } catch (e) { }
  const sess = {}; try { Object.assign(sess, JSON.parse(sessionStorage.getItem('rh_keys_v1') || '{}')); } catch (e) { }
  const persist = () => {
    try {
      const copy = { active: ST.active, items: ST.items.map(c => { const o = Object.assign({}, c); if (!c.remember) delete o.key; return o; }) };
      localStorage.setItem(KEY, JSON.stringify(copy));
      sessionStorage.setItem('rh_keys_v1', JSON.stringify(sess));
    } catch (e) { }
  };
  const act = () => ST.items.find(c => c.id === ST.active) || null;
  const keyOf = c => c ? (sess[c.id] || c.key || '') : '';
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  function applyToConnect() { const c = act(); if (window.__CONNSET) window.__CONNSET(c ? c.sub : '', c ? c.host : '', keyOf(c)); }
  window.__RHCO = { allow: () => { const c = act(); return !c || !!c.activated; }, active: () => act(), list: () => ST.items.map(c => ({ id: c.id, name: c.name })) };
  applyToConnect();

  function switchTo(id) {
    if (id === ST.active) return;
    const loaded = (H().S.ds || []).length || (window.__ACCT && window.__ACCT.built);
    if (loaded && !confirm('تبديل الشركة سيمسح البيانات المحمّلة حتى لا تختلط بيانات شركتين. متابعة؟')) { drawBar(); return; }
    if (loaded) { const b = document.getElementById('gclr'); if (b) b.click(); }
    ST.active = id; persist(); applyToConnect(); drawBar(); window.__render();
  }
  function drawBar() {
    let bar = document.getElementById('co-bar');
    if (!bar) { const h = document.querySelector('header'); if (!h) return; bar = document.createElement('div'); bar.id = 'co-bar'; bar.style.cssText = 'display:flex;gap:6px;align-items:center;padding:6px 12px;background:#eef2ff;border-bottom:1px solid #c7d2fe;flex-wrap:wrap'; h.insertAdjacentElement('afterend', bar); }
    const c = act();
    bar.innerHTML = '<b>🏢 الشركة:</b><select id="co-sel" style="min-width:160px"><option value="">— بدون شركة (إدخال يدوي) —</option>' + ST.items.map(x => '<option value="' + x.id + '"' + (x.id === ST.active ? ' selected' : '') + '>' + esc(x.name || 'بدون اسم') + '</option>').join('') + '</select>' +
      '<span style="font-size:13px">' + (c ? (c.activated ? '🟢 مفعّلة' : '⚪ غير مفعّلة (لن تتصل بـ Daftra)') : '') + '</span><button class="b" id="co-set">⚙ الإعدادات</button><span style="margin-inline-start:auto;font-size:11px;color:#555">إصدار: 7 ديسمبر 10:47 (settings-1)</span>';
    document.getElementById('co-sel').onchange = e => switchTo(e.target.value);
    document.getElementById('co-set').onclick = () => { H().S.tab = 'settings'; window.__render(); window.scrollTo(0, 0); };
  }

  function view() {
    let h = '<div class="card"><h3>⚙ الإعدادات: الشركات واتصال API لكل شركة</h3><div class="hint" style="font-weight:700">كل شركة لها رابط وAPI خاص بها. لا يحدث أي اتصال بحساب حقيقي حتى تضغط «تفعيل» لتلك الشركة ثم تضغط سحب البيانات بنفسك. البيانات والمفاتيح تبقى في متصفحك أنت فقط ولا تُرسل لأي مكان غير موقع Daftra، ولا توجد في كود الصفحة المنشور.</div>' +
      '<div class="hint">Daftra لا يستخدم اسم مستخدم وكلمة مرور في الـ API، بل مفتاح API فقط (من إعدادات Daftra ثم API). لذلك لا يوجد هنا حقل كلمة مرور ولا نحفظ كلمات مرور. استخدم مفتاح قراءة فقط عند الإمكان.</div></div>';
    h += ST.items.map(c => '<div class="card" style="' + (c.id === ST.active ? 'border:2px solid #2563eb' : '') + '"><h4>' + esc(c.name || 'شركة جديدة') + (c.id === ST.active ? ' (المحددة)' : '') + '</h4>' +
      '<div class="row"><label>اسم الشركة<input type="text" data-f="name" data-id="' + c.id + '" value="' + esc(c.name || '') + '"></label>' +
      '<label>النطاق الفرعي (قبل .daftra.com)<input type="text" dir="ltr" data-f="sub" data-id="' + c.id + '" value="' + esc(c.sub || '') + '" autocomplete="off"></label>' +
      '<label>نطاق الخادم<select data-f="host" data-id="' + c.id + '"><option value="daftra.com"' + (c.host === 'daftra.com' ? ' selected' : '') + '>daftra.com</option><option value="daftara.com"' + (c.host === 'daftara.com' ? ' selected' : '') + '>daftara.com</option></select></label>' +
      '<label>API key<input type="password" dir="ltr" data-f="key" data-id="' + c.id + '" value="' + esc(keyOf(c)) + '" autocomplete="off" spellcheck="false"></label></div>' +
      '<div class="row"><label style="flex-direction:row;gap:6px"><input type="checkbox" data-f="remember" data-id="' + c.id + '"' + (c.remember ? ' checked' : '') + '> تذكر المفتاح على هذا الجهاز (غير مستحسن على جهاز مشترك)</label>' +
      '<label style="flex-direction:row;gap:6px"><input type="checkbox" data-f="activated" data-id="' + c.id + '"' + (c.activated ? ' checked' : '') + '> <b>تفعيل الاتصال بحساب هذه الشركة</b></label>' +
      '<button class="b g" data-use="' + c.id + '">استخدم هذه الشركة</button> <button class="b r" data-del="' + c.id + '">حذف</button></div></div>').join('');
    h += '<div class="card"><button class="b g" id="co-add">➕ إضافة شركة</button><div class="hint">بعد «استخدم هذه الشركة» افتح «سحب من دفترة (API)»: الحقول تُملأ تلقائيًا، وتضغط السحب بنفسك. تبديل الشركة يمسح البيانات المحمّلة حتى لا تختلط.</div></div>';
    return h;
  }
  function bind() {
    document.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
      const c = ST.items.find(x => x.id === el.dataset.id); if (!c) return; const f = el.dataset.f;
      if (f === 'key') { sess[c.id] = el.value.trim(); if (c.remember) c.key = sess[c.id]; }
      else if (f === 'remember') { c.remember = el.checked; if (el.checked) c.key = sess[c.id] || c.key || ''; else delete c.key; }
      else if (f === 'activated') { if (el.checked && !confirm('تفعيل الاتصال بحساب «' + (c.name || '') + '» الحقيقي؟ لن يُسحب شيء حتى تضغط سحب بنفسك.')) { el.checked = false; return; } c.activated = el.checked; }
      else c[f] = el.value.trim();
      persist(); applyToConnect(); drawBar(); if (f === 'activated') window.__render();
    });
    document.querySelectorAll('[data-use]').forEach(b => b.onclick = () => switchTo(b.dataset.use));
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('حذف هذه الشركة وإعداداتها من هذا المتصفح؟')) return; ST.items = ST.items.filter(x => x.id !== b.dataset.del); delete sess[b.dataset.del]; if (ST.active === b.dataset.del) ST.active = ''; persist(); applyToConnect(); drawBar(); window.__render(); });
    const add = document.getElementById('co-add'); if (add) add.onclick = () => { const id = uid(); ST.items.push({ id, name: '', sub: '', host: 'daftra.com', activated: false, remember: false }); persist(); drawBar(); window.__render(); };
  }

  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['settings', '⚙ الإعدادات (الشركات)']); E.views.settings = view; E.binds.settings = bind;
  const draw = () => drawBar(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else setTimeout(draw, 0);
  if (E.menu) E.menu.push(['settings', '⚙ الإعدادات', '⚙ Settings']);
  window.addEventListener('load', draw);
})();
