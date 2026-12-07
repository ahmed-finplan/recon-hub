/* settings-ui.js - companies and their own API connection (kept only in this browser; nothing is in the published code) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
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
  const actMsg = c => !c.sub ? T('فُعّلت، لكن النطاق الفرعي ناقص. اكتبه في الإعدادات (مثال: mycompany قبل .daftra.com).', 'Activated, but the subdomain is missing. Enter it in Settings (e.g. mycompany from mycompany.daftra.com).') : !keyOf(c) ? T('فُعّلت، لكن مفتاح API غير مكتوب. اكتبه في الإعدادات ثم اضغط اختبار.', 'Activated, but the API key is not entered. Enter it in Settings, then press Test.') : T('✅ تم التفعيل للشركة «' + (c.name || c.sub) + '». لن يُسحب شيء حتى تضغط سحب بنفسك. اضغط اختبار في الإعدادات للتأكد.', '✅ Activated for "' + (c.name || c.sub) + '". Nothing is pulled until you press pull. Press Test in Settings to check.');
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  { const st = document.createElement('style'); st.textContent = 'body.menu-open #co-bar{padding-inline-start:266px!important}@media(max-width:1099px){body.menu-open #co-bar{padding-inline-start:12px!important}}'; document.head.appendChild(st); }
  function applyToConnect() { const c = act(); if (window.__CONNSET) window.__CONNSET(c ? c.sub : '', c ? c.host : '', keyOf(c)); }
  window.__RHCO = { allow: () => { const c = act(); return !c || !!c.activated; }, active: () => act(), conn: () => { const c = act(); return c ? { id: c.id, sub: c.sub, host: c.host, key: keyOf(c), activated: !!c.activated } : null; }, list: () => ST.items.map(c => ({ id: c.id, name: c.name })), name: () => { const c = act(); return c ? (c.name || '') : ''; } };
  applyToConnect();

  function switchTo(id) {
    if (id === ST.active) return;
    ST.active = id; persist(); applyToConnect();
    // each company keeps its own saved files; only the in-memory view is cleared, then THIS company's files come back
    if (window.__INTAKE) { window.__INTAKE.unload(); window.__INTAKE.restore(); }
    drawBar(); window.__render();
    const c = act(); H().toast(T('الشركة الآن: ' + (c ? c.name : 'بدون شركة') + '. ملفاتها المحفوظة فقط.', 'Company now: ' + (c ? c.name : 'none') + '. Only its saved files.'));
  }
  function drawBar() {
    let bar = document.getElementById('co-bar');
    if (!bar) { const h = document.querySelector('header'); if (!h) return; bar = document.createElement('div'); bar.id = 'co-bar'; bar.style.cssText = 'display:flex;gap:6px;align-items:center;padding:6px 12px;background:#eef2ff;border-bottom:1px solid #c7d2fe;flex-wrap:wrap'; h.insertAdjacentElement('afterend', bar); }
    const c = act();
    bar.innerHTML = '<b>' + T('🏢 الشركة:', '🏢 Company:') + '</b><select id="co-sel" style="min-width:160px"><option value="">' + T('— بدون شركة (إدخال يدوي) —', '— No company (manual) —') + '</option>' + ST.items.map(x => '<option value="' + x.id + '"' + (x.id === ST.active ? ' selected' : '') + '>' + esc(x.name || 'بدون اسم') + '</option>').join('') + '</select>' +
      (c ? '<button class="b" id="co-act" style="font-size:13px">' + (c.activated ? T('🟢 مفعّلة (اضغط للإيقاف)', '🟢 Activated (click to turn off)') : T('⚪ غير مفعّلة، اضغط للتفعيل', '⚪ Not activated, click to activate')) + '</button>' : '') + '<button class="b" id="co-set">' + T('⚙ الإعدادات', '⚙ Settings') + '</button><span style="margin-inline-start:auto;font-size:11px;color:#555">' + T('إصدار: 7 ديسمبر 22:25 (fix-67)', 'Version: Dec 7, 16:15 (fix-28)') + '</span>';
    document.getElementById('co-sel').onchange = e => switchTo(e.target.value);
    const ca = document.getElementById('co-act'); if (ca) ca.onclick = () => { const c0 = act(); if (!c0) return; c0.activated = !c0.activated; persist(); applyToConnect(); drawBar(); if (c0.activated) { H().toast(actMsg(c0)); if (!c0.sub || !keyOf(c0)) { H().S.tab = 'settings'; } } else H().toast(T('أُوقف الاتصال. لن يتصل بـ Daftra.', 'Connection turned off. Nothing will reach Daftra.')); window.__render(); };
    document.getElementById('co-set').onclick = () => { H().S.tab = 'settings'; window.__render(); window.scrollTo(0, 0); };
  }

  function view() {
    let h = '<div class="card"><h3>' + T('⚙ الإعدادات: الشركات واتصال API لكل شركة', '⚙ Settings: companies and the API connection of each company') + '</h3><div class="hint" style="font-weight:700">' + T('كل شركة لها رابط وAPI خاص بها. لا يحدث أي اتصال بحساب حقيقي حتى تضغط «تفعيل» لتلك الشركة ثم تضغط سحب البيانات بنفسك. البيانات والمفاتيح تبقى في متصفحك أنت فقط ولا تُرسل لأي مكان غير موقع Daftra، ولا توجد في كود الصفحة المنشور.', 'Each company has its own link and API. Nothing connects to a real account until you tick "Activate" for that company and press pull yourself. Data and keys stay in your own browser only and are sent nowhere except the Daftra site; none of it is in the published page code.') + '</div>' +
      '<div class="hint">' + T('Daftra لا يستخدم اسم مستخدم وكلمة مرور في الـ API، بل مفتاح API فقط (من إعدادات Daftra ثم API). لذلك لا يوجد هنا حقل كلمة مرور ولا نحفظ كلمات مرور. استخدم مفتاح قراءة فقط عند الإمكان.', 'The Daftra API does not use a username and password, only an API key (Daftra settings, then API). So there is no password field here and no password is stored. Use a read-only key when possible.') + '</div></div>';
    h += ST.items.map(c => '<div class="card" style="' + (c.id === ST.active ? 'border:2px solid #2563eb' : '') + '"><h4>' + esc(c.name || T('شركة جديدة', 'New company')) + (c.id === ST.active ? T(' (المحددة)', ' (selected)') : '') + '</h4>' +
      '<div class="row"><label>' + T('اسم الشركة', 'Company name') + '<input type="text" data-f="name" data-id="' + c.id + '" value="' + esc(c.name || '') + '"></label>' +
      '<label>' + T('النطاق الفرعي (قبل .daftra.com)', 'Subdomain (before .daftra.com)') + '<input type="text" dir="ltr" data-f="sub" data-id="' + c.id + '" value="' + esc(c.sub || '') + '" autocomplete="off"></label>' +
      '<label>' + T('نطاق الخادم', 'API host') + '<select data-f="host" data-id="' + c.id + '"><option value="daftra.com"' + (c.host === 'daftra.com' ? ' selected' : '') + '>daftra.com</option><option value="daftara.com"' + (c.host === 'daftara.com' ? ' selected' : '') + '>daftara.com</option></select></label>' +
      '<label>API key<input type="password" dir="ltr" data-f="key" data-id="' + c.id + '" value="' + esc(keyOf(c)) + '" autocomplete="off" spellcheck="false"></label></div>' +
      '<div class="row"><label style="flex-direction:row;gap:6px"><input type="checkbox" data-f="remember" data-id="' + c.id + '"' + (c.remember ? ' checked' : '') + '> ' + T('تذكر المفتاح على هذا الجهاز (غير مستحسن على جهاز مشترك)', 'Remember the key on this device (not advised on a shared device)') + '</label>' +
      '<label style="flex-direction:row;gap:6px"><input type="checkbox" data-f="activated" data-id="' + c.id + '"' + (c.activated ? ' checked' : '') + '> <b>' + T('تفعيل الاتصال بحساب هذه الشركة', 'Activate the connection to this company\'s account') + '</b></label>' +
      '<button class="b g" data-use="' + c.id + '">' + T('استخدم هذه الشركة', 'Use this company') + '</button> <button class="b" data-test="' + c.id + '">' + T('اختبار الاتصال', 'Test connection') + '</button> <button class="b r" data-del="' + c.id + '">' + T('حذف', 'Delete') + '</button></div></div>').join('');
    h += '<div class="card"><button class="b g" id="co-add">' + T('➕ إضافة شركة', '➕ Add a company') + '</button><div class="hint">' + T('بعد «استخدم هذه الشركة» افتح «سحب من دفترة (API)»: الحقول تُملأ تلقائيًا، وتضغط السحب بنفسك. تبديل الشركة يمسح البيانات المحمّلة حتى لا تختلط.', 'After "Use this company", open "Pull from Daftra (API)": the fields fill in automatically and you press pull yourself. Switching company clears the loaded data so two companies never mix.') + '</div></div>';
    return h;
  }
  function bind() {
    document.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
      const c = ST.items.find(x => x.id === el.dataset.id); if (!c) return; const f = el.dataset.f;
      if (f === 'key') { sess[c.id] = el.value.trim(); if (c.remember) c.key = sess[c.id]; }
      else if (f === 'remember') { c.remember = el.checked; if (el.checked) c.key = sess[c.id] || c.key || ''; else delete c.key; }
      else if (f === 'activated') { c.activated = el.checked; if (el.checked) H().toast(actMsg(c)); }
      else c[f] = el.value.trim();
      persist(); applyToConnect(); drawBar(); if (f === 'activated') window.__render();
    });
    const sync = id => { const c = ST.items.find(x => x.id === id); if (!c) return null; document.querySelectorAll('[data-id="' + id + '"]').forEach(el => { const f = el.dataset.f; if (f === 'key') { sess[id] = el.value.trim(); if (c.remember) c.key = sess[id]; } else if (f === 'remember' || f === 'activated') c[f] = el.checked; else if (f) c[f] = el.value.trim(); });
      let sb = String(c.sub || '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.(daftra|daftara)\.com.*$/, '').trim(); c.sub = sb; if (!c.name && sb) c.name = sb; persist(); return c; };
    const bad = c => !c.sub ? T('اكتب النطاق الفرعي (مثلًا hawasm07).', 'Enter the subdomain (for example hawasm07).') : !/^[a-z0-9][a-z0-9-]*$/.test(c.sub) ? T('النطاق الفرعي يجب أن يكون حروفًا إنجليزية وأرقامًا فقط، بدون مسافات أو نقاط.', 'The subdomain must be English letters and digits only, no spaces or dots.') : '';
    document.querySelectorAll('[data-use]').forEach(b => b.onclick = () => {
      const c = sync(b.dataset.use); if (!c) return; const e = bad(c); if (e) return H().toast(e);
      if (c.activated && !keyOf(c)) { H().toast(T('فعّلت الاتصال لكن لم تكتب مفتاح API. اكتبه أو أزل علامة التفعيل.', 'Connection is activated but no API key is entered. Enter it or untick activation.')); return; }
      if (c.id === ST.active) { applyToConnect(); drawBar(); H().toast(T('هذه الشركة محددة بالفعل: «' + c.name + '».', 'This company is already selected: "' + c.name + '".')); return; }
      switchTo(c.id); H().toast(T('تم تحديد الشركة «' + c.name + '». ' + (c.activated ? 'افتح «سحب من دفترة» لتبدأ.' : 'الاتصال غير مفعّل بعد.'), 'Company "' + c.name + '" selected. ' + (c.activated ? 'Open "Pull from Daftra" to start.' : 'Connection not activated yet.')));
    });
    document.querySelectorAll('[data-test]').forEach(b => b.onclick = async () => {
      const c = sync(b.dataset.test); if (!c) return; const e = bad(c); if (e) return H().toast(e);
      if (!c.activated) return H().toast(T('فعّل الاتصال أولًا (علامة التفعيل) ثم اختبر.', 'Tick the activation first, then test.'));
      if (!keyOf(c)) return H().toast(T('اكتب مفتاح API أولًا.', 'Enter the API key first.'));
      H().toast(T('جارٍ الاختبار (قراءة فقط)...', 'Testing (read only)...'));
      try { const r = await fetch('https://' + c.sub + '.' + c.host + '/api2/clients.json?limit=1', { headers: { apikey: keyOf(c), Accept: 'application/json' } });
        H().toast(r.ok ? T('✅ الاتصال سليم.', '✅ Connection works.') : r.status === 401 || r.status === 403 ? T('❌ المفتاح مرفوض (' + r.status + '). تأكد من المفتاح وصلاحياته.', '❌ Key rejected (' + r.status + '). Check the key and its permissions.') : r.status === 404 ? T('❌ لم يُوجد الحساب (404). تأكد من النطاق الفرعي ونطاق الخادم (daftra.com أو daftara.com).', '❌ Account not found (404). Check the subdomain and host.') : T('❌ رد غير متوقع من Daftra: ' + r.status, '❌ Unexpected Daftra reply: ' + r.status));
      } catch (er) { H().toast(T('❌ تعذر الوصول إلى Daftra. إما النطاق الفرعي خطأ أو المتصفح منع الطلب (CORS). جرّب نطاق الخادم الآخر، أو استخدم سحب الملفات بدل الـ API.', '❌ Could not reach Daftra. Either the subdomain is wrong or the browser blocked the request (CORS). Try the other host, or upload files instead of the API.')); }
    });
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm(T('حذف هذه الشركة وإعداداتها من هذا المتصفح؟', 'Delete this company and its settings from this browser?'))) return; ST.items = ST.items.filter(x => x.id !== b.dataset.del); delete sess[b.dataset.del]; if (ST.active === b.dataset.del) ST.active = ''; persist(); applyToConnect(); drawBar(); window.__render(); });
    const add = document.getElementById('co-add'); if (add) add.onclick = () => { const id = uid(); ST.items.push({ id, name: T('شركة جديدة ', 'New company ') + (ST.items.length + 1), sub: '', host: 'daftra.com', activated: false, remember: false }); persist(); drawBar(); window.__render(); };
  }

  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['settings', T('⚙ الإعدادات (الشركات)', '⚙ Settings (companies)')]); E.views.settings = view; E.binds.settings = bind;
  const draw = () => drawBar(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else setTimeout(draw, 0);
  if (false) E.menu.push(['settings', '⚙ الإعدادات', '⚙ Settings']);
  window.addEventListener('load', draw);
})();
