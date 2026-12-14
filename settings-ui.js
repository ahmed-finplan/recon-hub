/* settings-ui.js - companies and their own API connection (kept only in this browser; nothing is in the published code) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const KEY = 'rh_companies_v1';
  let ST = { active: '', items: [] };
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && Array.isArray(j.items)) ST = j; } catch (e) { }
  const sess = {}; try { sessionStorage.removeItem('rh_keys_v1'); } catch (e) { } // keys: memory for this tab, or localStorage when 'remember' is on
  const persist = () => {
    try {
      const copy = { active: ST.active, items: ST.items.map(c => { const o = Object.assign({}, c); if (!c.remember) { delete o.key; delete o.zSecret; delete o.zCode; delete o.zRefresh; } return o; }) };
      localStorage.setItem(KEY, JSON.stringify(copy));
    } catch (e) { }
  };
  if (ST.active && !ST.items.some(c => c.id === ST.active)) ST.active = ''; // z62: persisted active must exist in settings list
  const act = () => ST.items.find(c => c.id === ST.active) || null;
  const keyOf = c => c ? (sess[c.id] || c.key || '') : '';
  const progOf = c => (c && c.prog) || 'daftra';
  const actMsg = c => progOf(c) !== 'daftra' ? (!c.base ? T('فُعّلت، لكن عنوان الـ API الأساسي ناقص. اكتبه في الإعدادات.', 'Activated, but the API base URL is missing.') : !keyOf(c) ? T('فُعّلت، لكن المفتاح غير مكتوب.', 'Activated, but the key is not entered.') : T('✅ تم التفعيل. لن يُسحب شيء حتى تضغط سحب بنفسك. اضغط اختبار للتأكد.', '✅ Activated. Nothing is pulled until you press pull. Press Test to check.')) : !c.sub ? T('فُعّلت، لكن النطاق الفرعي ناقص. اكتبه في الإعدادات (مثال: mycompany قبل .daftra.com).', 'Activated, but the subdomain is missing. Enter it in Settings (e.g. mycompany from mycompany.daftra.com).') : !keyOf(c) ? T('فُعّلت، لكن مفتاح API غير مكتوب. اكتبه في الإعدادات ثم اضغط اختبار.', 'Activated, but the API key is not entered. Enter it in Settings, then press Test.') : T('✅ تم التفعيل للشركة «' + (c.name || c.sub) + '». لن يُسحب شيء حتى تضغط سحب بنفسك. اضغط اختبار في الإعدادات للتأكد.', '✅ Activated for "' + (c.name || c.sub) + '". Nothing is pulled until you press pull. Press Test in Settings to check.');
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  { const st = document.createElement('style'); st.textContent = 'body.menu-open #co-bar{padding-inline-start:266px!important}@media(max-width:1099px){body.menu-open #co-bar{padding-inline-start:12px!important}}'; document.head.appendChild(st); }
  function applyToConnect() { const c = act(); if (window.__CONNSET) window.__CONNSET(c ? c.sub : '', c ? c.host : '', keyOf(c), c ? { prog: progOf(c), base: c.base || '', user: c.user || '', org: c.org || '', proxy: c.proxy || '', header: c.header || 'Authorization', paths: c.paths || '' } : null); }
  window.__RHCO = { allow: () => { const c = act(); return !c || !!c.activated; }, active: () => act(), conn: () => { const c = act(); return c ? { id: c.id, prog: progOf(c), sub: c.sub, host: c.host, base: c.base || '', user: c.user || '', org: c.org || '', proxy: c.proxy || '', header: c.header || 'Authorization', paths: c.paths || '', key: keyOf(c), zClientId: c.zClientId || '', zSecret: c.zSecret || '', zCode: c.zCode || '', zRefresh: c.zRefresh || '', activated: !!c.activated } : null; }, saveZoho: patch => { const c = act(); if (!c) return; Object.assign(c, patch || {}); if (patch && patch.key !== undefined) { sess[c.id] = patch.key; if (c.remember) c.key = patch.key; delete c.key0; } persist(); applyToConnect(); }, list: () => ST.items.map(c => ({ id: c.id, name: c.name })), name: () => { const c = act(); return c ? (c.name || '') : ''; }, switchTo: id => switchTo(id) };
  applyToConnect();

  function switchTo(id) {
    if (id === ST.active) { drawBar(); if (window.__render) window.__render(); return; } // z64: header always resyncs
    ST.active = id; persist(); applyToConnect();
    // each company keeps its own saved files; only the in-memory view is cleared, then THIS company's files come back
    if (window.__INTAKE) { window.__INTAKE.unload(); window.__INTAKE.restore(); }
    drawBar(); window.__render();
    const c = act(); H().toast(T('الشركة الآن: ' + (c ? c.name : 'بدون شركة') + '. ملفاتها المحفوظة فقط.', 'Company now: ' + (c ? c.name : 'none') + '. Only its saved files.'));
  }
  function drawBar() {
    // z65: header derives from the same source as loaded data. Stale persisted
    // active (Daftra) while files in memory belong to another company (Full
    // Chart Test) adopts the data owner atomically instead of lying in header.
    try { const ow = window.__INTAKE && window.__INTAKE.owner ? window.__INTAKE.owner() : null;
      if (ow !== null && ow !== undefined && ow !== ST.active && (ow === '' || ST.items.some(c => c.id === ow))) { ST.active = ow; persist(); applyToConnect(); } } catch (e) { }
    let bar = document.getElementById('co-bar');
    if (!bar) { const h = document.querySelector('header'); if (!h) return; bar = document.createElement('div'); bar.id = 'co-bar'; bar.style.cssText = 'display:flex;gap:6px;align-items:center;padding:6px 12px;background:#eef2ff;border-bottom:1px solid #c7d2fe;flex-wrap:wrap'; h.insertAdjacentElement('afterend', bar); }
    const c = act();
    bar.innerHTML = '<b>' + T('🏢 الشركة الحالية:', '🏢 Current company:') + '</b><span id="co-current-name" style="font-weight:800;color:#14285a">' + esc(c ? (c.name || 'بدون اسم') : T('بدون شركة (إدخال يدوي)', 'No company (manual)')) + '</span><select id="co-sel" style="min-width:160px"><option value="">' + T('— بدون شركة (إدخال يدوي) —', '— No company (manual) —') + '</option>' + ST.items.map(x => '<option value="' + x.id + '"' + (x.id === ST.active ? ' selected' : '') + '>' + esc(x.name || 'بدون اسم') + '</option>').join('') + '</select>' +
      (c ? '<button class="b" id="co-act" style="font-size:13px">' + (c.activated ? T('🟢 مفعّلة (اضغط للإيقاف)', '🟢 Activated (click to turn off)') : T('⚪ غير مفعّلة، اضغط للتفعيل', '⚪ Not activated, click to activate')) + '</button>' : '') + '<button class="b" id="co-set">' + T('⚙ الإعدادات', '⚙ Settings') + '</button><span style="margin-inline-start:auto;font-size:11px;color:#555">' + T('إصدار: 11 ديسمبر 2026', 'Version: Dec 11, 2026') + '</span>';
    const selEl = document.getElementById('co-sel'); selEl.value = ST.active || ''; selEl.onchange = e => switchTo(e.target.value); if (c) document.title = (c.name || '') + ' - Recon Hub';
    const ca = document.getElementById('co-act'); if (ca) ca.onclick = () => { const c0 = act(); if (!c0) return; c0.activated = !c0.activated; persist(); applyToConnect(); drawBar(); if (c0.activated) { H().toast(actMsg(c0)); if ((progOf(c0) === 'daftra' ? !c0.sub : !c0.base) || !keyOf(c0)) { H().S.tab = 'settings'; } } else H().toast(T('أُوقف الاتصال. لن يتصل بالبرنامج.', 'Connection turned off.')); window.__render(); };
    document.getElementById('co-set').onclick = () => { H().S.tab = 'settings'; window.__render(); window.scrollTo(0, 0); };
  }

  function view() {
    let h = '<div class="card"><h3>' + T('⚙ الإعدادات: الشركات واتصال API لكل شركة', '⚙ Settings: companies and the API connection of each company') + '</h3><div class="hint" style="font-weight:700">' + T('المفاتيح تُحفظ في متصفحك فقط عند اختيار الحفظ، ولا تُرسل إلا للجهة صاحبة المفتاح عند استخدامها. الأسئلة المفتوحة والمراجعة الثانية موقوفة افتراضيًا وتحتاج تفعيلك.', 'Keys are stored only in your browser when you choose remember, and sent only to their provider when used. Open questions and cross-review are off by default.') + '</div>' +
      '<div class="hint">' + T('Daftra لا يستخدم اسم مستخدم وكلمة مرور في الـ API، بل مفتاح API فقط (من إعدادات Daftra ثم API). لذلك لا يوجد هنا حقل كلمة مرور ولا نحفظ كلمات مرور. استخدم مفتاح قراءة فقط عند الإمكان.', 'The Daftra API does not use a username and password, only an API key (Daftra settings, then API). So there is no password field here and no password is stored. Use a read-only key when possible.') + '</div></div>';
    h += ST.items.map(c => '<div class="card" style="' + (c.id === ST.active ? 'border:2px solid #2563eb' : '') + '"><h4>' + esc(c.name || T('شركة جديدة', 'New company')) + (c.id === ST.active ? T(' (المحددة)', ' (selected)') : '') + '</h4>' +
      '<div class="row"><label>' + T('اسم الشركة', 'Company name') + '<input type="text" data-f="name" data-id="' + c.id + '" value="' + esc(c.name || '') + '"></label>' +
      '<label>' + T('البرنامج (أي برنامج عنده API)', 'Program (any program with an API)') + '<select data-f="prog" data-id="' + c.id + '">' + (window.__APIPROV ? window.__APIPROV.PROGS : [{id:'daftra',ar:'Daftra / دفترة',en:'Daftra',statusAr:'',statusEn:''}]).map(x => '<option value="' + x.id + '"' + (progOf(c) === x.id ? ' selected' : '') + '>' + esc((x.icon ? x.icon + ' · ' : '') + x[en() ? 'en' : 'ar']) + '</option>').join('') + '</select></label>' +
      '<div class="hint">' + T('حالة الربط: ', 'Status: ') + esc(((window.__APIPROV ? window.__APIPROV.PROGS.find(x => x.id === progOf(c)) : null) || {})[en() ? 'statusEn' : 'statusAr'] || '') + ' — ' + T('قراءة فقط، الكتابة مقفولة، المفتاح مخفي ومحلي فقط عند التذكّر. قد يمنع CORS الاتصال من المتصفح فاستخدم CSV/السكربت.', 'Read only, writes locked, key masked and local only when remembered. CORS may block browser calls; use CSV/script.') + '</div>' +
      (progOf(c) === 'daftra' ? '<label>' + T('النطاق الفرعي (قبل .daftra.com)', 'Subdomain (before .daftra.com)') + '<input type="text" dir="ltr" data-f="sub" data-id="' + c.id + '" value="' + esc(c.sub || '') + '" autocomplete="off"></label>' +
      '<label>' + T('نطاق الخادم', 'API host') + '<select data-f="host" data-id="' + c.id + '"><option value="daftra.com"' + (c.host === 'daftra.com' ? ' selected' : '') + '>daftra.com</option><option value="daftara.com"' + (c.host === 'daftara.com' ? ' selected' : '') + '>daftara.com</option></select></label>' :
       '<label>' + (progOf(c) === 'odoo' ? T('رابط Odoo (رابط الدخول)', 'Odoo URL (login link)') : T('عنوان الـ API الأساسي (Base URL)', 'API base URL')) + '<input type="text" dir="ltr" data-f="base" data-id="' + c.id + '" value="' + esc(c.base || ((window.__APIPROV.PROGS.find(x => x.id === progOf(c)) || {}).base || '')) + '" autocomplete="off" placeholder="' + (progOf(c) === 'odoo' ? 'https://mycompany.odoo.com' : 'https://...') + '"></label>' +
      (progOf(c) === 'odoo' ? '<div class="hint">' + T('اربط Odoo زي دفترة: رابط Odoo + قاعدة البيانات (في Odoo Online هي الاسم قبل .odoo.com وتُستنتج من الرابط لو تركتها فاضية) + اسم الدخول + API key من داخل Odoo (صورتك ← تفضيلاتي ← أمان الحساب ← مفتاح API جديد). المفتاح في متصفحك بس، ما تكتبهوش في أي شات. السحب قراءة فقط: قيود وفواتير ودليل حسابات. تنبيه: Odoo Online لازم خطة Custom للـ API الخارجي، مش Free ولا Standard؛ لو الخطة ما تسمحش هيظهر لك ده في اختبار الاتصال.', 'Link Odoo like Daftra: Odoo URL + database (on Odoo Online it is the name before .odoo.com, derived from the URL if left empty) + login + API key created inside Odoo (avatar, My Profile, Account Security, New API Key). The key stays in your browser only; never paste it in chat. Read-only pull: journals, invoices, chart of accounts. Note: Odoo Online needs the Custom plan for the external API, not Free or Standard; the connection test will say so if the plan blocks it.') + '</div><label>' + T('اسم الدخول', 'Login') + '<input type="text" dir="ltr" data-f="user" data-id="' + c.id + '" value="' + esc(c.user || '') + '" autocomplete="off"></label><label>' + T('قاعدة البيانات', 'Database') + '<input type="text" dir="ltr" data-f="org" data-id="' + c.id + '" value="' + esc(c.org || '') + '" autocomplete="off"></label><label>' + T('رابط وسيط Odoo (حل CORS)', 'Odoo proxy URL (CORS fix)') + '<input type="text" dir="ltr" data-f="proxy" data-id="' + c.id + '" value="' + esc(c.proxy || '') + '" autocomplete="off" placeholder="https://recon-odoo-proxy.<you>.workers.dev"></label><div class="hint">' + T('المباشر من GitHub Pages غالبًا يفشل CORS. انشر وسيطك المجاني على Cloudflare Workers (الكود والخطوات في odoo-proxy/README.md داخل الأداة)، والصق رابطه هنا؛ الأداة تستخدمه تلقائيًا عند فشل المباشر، قراءة فقط والمفتاح مش بيتخزن على الوسيط. ما تستخدمش بروكسي عام مجهول.', 'Direct calls from GitHub Pages usually fail CORS. Deploy your free Cloudflare Worker (code and steps in odoo-proxy/README.md), paste its URL here; the tool falls back to it automatically, read-only, key never stored on the proxy. Never use an unknown public proxy.') + '</div>' : '') +
      (progOf(c) === 'daftra' ? '<label>' + T('رابط الوسيط (حل CORS، اختياري)', 'Proxy URL (CORS fix, optional)') + '<input type="text" dir="ltr" data-f="proxy" data-id="' + c.id + '" value="' + esc(c.proxy || '') + '" autocomplete="off" placeholder="https://recon-odoo-proxy.<you>.workers.dev"></label><div class="hint">' + T('لو الاتصال المباشر بدفترة فشل CORS، الأداة تستخدم وسيطك على Cloudflare Workers تلقائيًا، قراءة فقط والمفتاح مش بيتخزن على الوسيط. ما تستخدمش بروكسي عام مجهول.', 'If the direct Daftra call fails with CORS, the tool falls back to your Cloudflare Worker automatically, read-only, key never stored. Never use an unknown public proxy.') + '</div>' : '') +
      (progOf(c) === 'zoho' ? '<label>Organization ID<input type="text" dir="ltr" data-f="org" data-id="' + c.id + '" value="' + esc(c.org || '') + '" autocomplete="off"></label><label>Zoho Client ID<input type="password" dir="ltr" data-f="zClientId" data-id="' + c.id + '" value="' + esc(c.zClientId || '') + '" autocomplete="off" spellcheck="false"></label><label>Zoho Client Secret<input type="password" dir="ltr" data-f="zSecret" data-id="' + c.id + '" value="' + esc(c.zSecret || '') + '" autocomplete="off" spellcheck="false"></label><label>Zoho grant code (Self Client)<input type="password" dir="ltr" data-f="zCode" data-id="' + c.id + '" value="' + esc(c.zCode || '') + '" autocomplete="off" spellcheck="false"></label><div class="hint">' + T('Zoho OAuth: من API Console اعمل Self Client وولّد grant code بنطاق ZohoBooks.fullaccess.READ، والصق Client ID/Secret/Code وOrganization ID هنا، وبعدين من صفحة الربط اضغط «تبديل كود Zoho». الأسرار مخفية وفي متصفحك بس، وتتحفظ بعد التحديث عند تفعيل التذكّر. Organization ID بيتحفظ دايمًا مع الشركة.', 'Zoho OAuth: create a Self Client in API Console, generate a grant code (ZohoBooks.fullaccess.READ), paste Client ID/Secret/Code + Organization ID here, then press Exchange Zoho code on the Connect page. Secrets masked, browser-only, persisted on Remember; Organization ID always persists with the company.') + '</div>' : '') +
      (progOf(c) === 'generic' ? '<label>' + T('اسم هيدر المفتاح', 'Key header name') + '<input type="text" dir="ltr" data-f="header" data-id="' + c.id + '" value="' + esc(c.header || 'Authorization') + '" autocomplete="off"></label><label>' + T('مسارات مخصصة (اختياري)', 'Custom paths (optional)') + '<input type="text" dir="ltr" data-f="paths" data-id="' + c.id + '" value="' + esc(c.paths || '') + '" autocomplete="off" placeholder="journals=/journal-entries,clients=/customers"></label>' : '')) +
      '<label>' + (progOf(c) === 'zoho' ? 'OAuth access token' : 'API key') + '<input type="password" dir="ltr" data-f="key" data-id="' + c.id + '" value="' + esc(keyOf(c)) + '" autocomplete="off" spellcheck="false"></label> <button type="button" class="b" data-showco="' + c.id + '">' + T('إظهار/إخفاء', 'Show/hide') + '</button> <button type="button" class="b r" data-clearco="' + c.id + '">' + T('مسح المفتاح', 'Clear key') + '</button></div>' +
      '<div class="row"><label style="flex-direction:row;gap:6px"><input type="checkbox" data-f="remember" data-id="' + c.id + '"' + (c.remember ? ' checked' : '') + '> ' + T('تذكر المفتاح على هذا الجهاز (غير مستحسن على جهاز مشترك)', 'Remember the key on this device (not advised on a shared device)') + '</label>' +
      '<label style="flex-direction:row;gap:6px"><input type="checkbox" data-f="activated" data-id="' + c.id + '"' + (c.activated ? ' checked' : '') + '> <b>' + T('تفعيل الاتصال بحساب هذه الشركة', 'Activate the connection to this company\'s account') + '</b></label>' +
      '<button class="b g" data-use="' + c.id + '">' + T('استخدم هذه الشركة', 'Use this company') + '</button> <button class="b" data-test="' + c.id + '">' + (window.__APIPROV && window.__APIPROV.progBadge ? window.__APIPROV.progBadge(progOf(c), en()) : '') + ' — ' + T('اختبار الاتصال', 'Test connection') + '</button> <button class="b r" data-del="' + c.id + '">' + T('حذف', 'Delete') + '</button></div></div>').join('');
    h += '<div class="card"><button class="b g" id="co-add">' + T('➕ إضافة شركة', '➕ Add a company') + '</button><div class="hint">' + T('بعد «استخدم هذه الشركة» افتح «ربط مباشر بالبرنامج (API)»: الحقول تُملأ تلقائيًا، وتضغط السحب بنفسك. تبديل الشركة يمسح البيانات المحمّلة حتى لا تختلط.', 'After "Use this company", open "Connect program (API)": the fields fill in automatically and you press pull yourself. Switching company clears the loaded data so two companies never mix.') + '</div></div>';
    return h + unifiedHtml();
  }
  // ===== ONE settings page: AI keys, Qoyod, general, depreciation defaults, privacy/data =====
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { if (v == null || v === '') localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } };
  const DEP_CATS = [['سيارات', 5], ['هواتف', 5], ['أجهزة حاسب وطابعات', 4], ['معدات وآلات وأجهزة', 10], ['أثاث وتجهيزات', 10], ['مباني', 33], ['أراضي', 0], ['أعمال تحت التنفيذ', 0]];
  function unifiedHtml() {
    const A = window.__AISET, pv = A ? A.providers : [], pref = A ? A.pref() : 'gemini';
    const keyRow = (id, label, val, link) => '<div style="margin:6px 0"><label>' + esc(label) + (id==='qoyod'?'':' <small>'+T('(ممكن أكتر من مفتاح، كل مفتاح في سطر؛ عند 429 يجرّب اللي بعده)','(multiple keys, one per line; on 429 the next is tried)')+'</small>') + ' <textarea dir="ltr" autocomplete="off" spellcheck="false" data-setkey="' + id + '" rows="'+(id==='qoyod'?1:3)+'" style="min-width:260px;vertical-align:top;-webkit-text-security:disc">' + esc(String(val||'').split(/[\s,;]+/).filter(Boolean).join('\n')) + '</textarea></label> <button type="button" class="b" data-showkey="' + id + '">' + T('إظهار/إخفاء', 'Show/hide') + '</button> <button type="button" class="b r" data-clearkey="' + id + '">' + T('مسح المفتاح', 'Clear key') + '</button>' + (link ? ' <small><a href="' + link + '" target="_blank" rel="noopener noreferrer">' + T('احصل على مفتاح', 'Get a key') + '</a></small>' : '') + '</div>';
    let h = '<div class="card" id="unified-settings"><h3>' + T('🔑 كل الإعدادات والمفاتيح في صفحة واحدة', '🔑 All settings and keys on one page') + '</h3>' +
      '<div class="hint" style="font-weight:700">⚠️ ' + T('الخصوصية: ملفاتك تُعالج وتُحفظ في هذا المتصفح فقط. لا يُرسل شيء للخارج إلا عندما تستخدم بنفسك مزوّد ذكاء اصطناعي (يُرسل النص/الملف الذي تطلب قراءته إلى ذلك المزوّد) أو دفترة أو قيود (يُرسل المفتاح والبيانات المطلوبة إلى حسابك هناك). المفاتيح مخفية افتراضيًا وتُحفظ محليًا فقط عند تفعيل «تذكّر»، ولا توجد في كود الصفحة المنشور. لا تفعّل التذكّر على جهاز مشترك.', 'Privacy: your files are processed and kept in this browser only. Nothing is sent out unless you yourself use an AI provider (the text/file you ask it to read goes to that provider) or Daftra/Qoyod (key and requested data go to your account there). Keys are masked by default, stored locally only when Remember is on, and are not in the published code.') + '</div>' +
      '<h4>' + T('🤖 الذكاء الاصطناعي', '🤖 AI') + '</h4><label>' + T('المزوّد الأساسي', 'Default provider') + ' <select id="set-pref">' + pv.map(x => '<option value="' + x[0] + '"' + (pref === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select></label>' +
      pv.map(x => keyRow(x[0], x[1] + ' API key', A ? A.key(x[0]) : '', x[2])).join('') +
      '<div class="hint">💡 اشتراك Claude Pro أو ChatGPT Plus بحوالي 20 دولار/شهر لا يشمل API ولا يربط الأداة؛ الـAPI حساب منفصل بالدفع حسب الاستخدام (رصيد مقدم صغير يكفي غالبًا لمراجعات التصنيف، وGemini له طبقة مجانية). حط مفتاح API هنا في متصفحك بس، وما تكتبهوش في شات. الذكاء الاصطناعي يقترح تصنيف الغامض ويراجع أخطاء البوابة، ولا يُطبق شيء إلا باعتمادك.</div>' +
      '<label style="display:block;margin:6px 0"><input type="checkbox" id="set-rem"> ' + T('تذكّر مفاتيح الذكاء الاصطناعي وقيود على هذا الجهاز', 'Remember AI and Qoyod keys on this device') + '</label>' +
      '<label style="display:block;margin:6px 0"><input type="checkbox" id="set-openq"' + (lsGet('rh_ai_openq', '0') === '1' ? ' checked' : '') + '> ' + T('السماح بأسئلة ذكاء اصطناعي مفتوحة (موقوف افتراضيًا؛ عند التفعيل يُرسل نص سؤالك إلى المزوّد المختار)', 'Allow open AI questions (OFF by default; when on, your question text is sent to the chosen provider)') + '</label>' +
      '<label style="display:block;margin:6px 0"><input type="checkbox" id="set-xrev"' + (A && A.xrev() ? ' checked' : '') + '> ' + T('مراجعة ثانية بنموذج آخر (موقوف افتراضيًا؛ يرسل الرد لنموذج ثانٍ)', 'Cross-review by a second model (OFF by default)') + '</label>' +
      '<button class="b g" id="set-save-ai">' + T('حفظ مفاتيح الذكاء الاصطناعي', 'Save AI keys') + '</button> <button class="b r" id="set-clear-ai">' + T('مسح كل مفاتيح الذكاء الاصطناعي', 'Clear all AI keys') + '</button>' +
      '<h4>' + T('💬 Claude العادي باشتراكك (استفسار أو طلب تعديل)', '💬 Your regular Claude subscription (question or change request)') + '</h4>' +
      '<div class="hint">' + T('لو عندك اشتراك Claude العادي أو Claude Code، اكتب استفسارك أو التعديل اللي عايزه هنا، وانسخ السياق الجاهز والصقه في Claude بتاعك. بصدق: الاشتراك العادي مش API داخل الأداة ومش بيربطها تلقائيًا؛ الـAPI اللي فوق حساب منفصل بالدفع حسب الاستخدام. السياق المنسوخ مفيهوش مفاتيح ولا أسماء شركات ولا أرقام من بياناتك، راجعه قبل اللصق ومتحطش فيه بيانات حساسة.', 'If you have a regular Claude subscription or Claude Code, type your question or the change you want, copy the ready context and paste it into your Claude. Honestly: the regular subscription is not an API inside the tool and does not connect it automatically; the API above is separate pay-per-use. The copied context has no keys, company names or figures from your data; review it before pasting and never add sensitive data.') + '</div>' +
      '<label style="display:block;margin:6px 0">' + T('استفسارك أو التعديل المطلوب', 'Your question or requested change') + ' <textarea id="claude-q" rows="3" style="width:100%;box-sizing:border-box" placeholder="' + T('مثال: إزاي أراجع تصنيف حساب غامض؟ / عايز تعديل في شكل تقرير مراكز التكلفة…', 'e.g. How do I review an ambiguous account? / I want a change in the cost-center report…') + '"></textarea></label>' +
      '<button type="button" class="b" id="claude-copy-q">' + T('نسخ سياق الاستفسار', 'Copy question context') + '</button> ' +
      '<button type="button" class="b" id="claude-copy-change">' + T('نسخ سياق طلب التعديل', 'Copy change-request context') + '</button> ' +
      '<a class="b" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" style="text-decoration:none">' + T('فتح Claude بتاعك', 'Open your Claude') + '</a>' +
      '<div class="hint">' + T('Claude Code بيشتغل على جهازك باشتراكك؛ الصق نفس السياق فيه لو التعديل على كود عندك. الأداة نفسها ما بتعدلش كودها من الاشتراك العادي.', 'Claude Code runs on your device with your subscription; paste the same context there if the change is to code you hold. The tool does not edit its own code from the regular subscription.') + '</div>' +
      '<div class="hint">' + T('تنزيل لClaude/Code قراءة بس: تقرير ملخص وdata من القيود المحمّلة حاليًا (حسابات وميزان وقيود) عشان يستفاد بيها في التحليل والتحسين، من غير ما يعدل الأداة أو بيانات الشركة. الملفات فيها بيانات شركتك المحمّلة، راجعها قبل ما ترفعها لأي مكان، ومفيهاش مفاتيح.', 'Download for Claude/Code, read-only: a summary report and data from the currently loaded journals (accounts, trial balance, entries) for analysis and improvement, without modifying the tool or company data. Files contain your loaded company data; review before uploading anywhere. No keys included.') + '</div>' +
      '<button type="button" class="b" id="claude-dl-report">' + T('تنزيل تقرير لClaude (Markdown)', 'Download report for Claude (Markdown)') + '</button> ' +
      '<button type="button" class="b" id="claude-dl-json">' + T('تنزيل data لClaude/Code (JSON)', 'Download data for Claude/Code (JSON)') + '</button> ' +
      '<button type="button" class="b" id="claude-dl-csv">' + T('تنزيل القيود CSV', 'Download journals CSV') + '</button>' +
      '<h4>' + T('قيود (Qoyod)', 'Qoyod') + '</h4>' + keyRow('qoyod', 'Qoyod API-KEY', A ? A.qoyod() : '', '') +
      '<button class="b g" id="set-save-qy">' + T('حفظ مفتاح قيود', 'Save Qoyod key') + '</button>' +
      '<h4>' + T('عام', 'General') + '</h4>' +
      '<label>' + T('اللغة', 'Language') + ' <select id="set-lang">' + (window.I18N ? I18N.LANGS : [['ar','العربية'],['en','English']]).map(x => '<option value="' + x[0] + '"' + (lsGet('lang', 'ar') === x[0] ? ' selected' : '') + '>' + x[1] + (window.I18N && I18N.partial(x[0]) ? ' *' : '') + '</option>').join('') + '</select> <span class="hint">' + T('* ترجمة أساسية لعناوين الواجهة والتقارير، والنصوص الطويلة بالإنجليزية', '* Core UI/report headings translated; long texts in English') + '</span></label> ' +
      '<label>' + T('العملة (تسمية العرض)', 'Currency (display label)') + ' <select id="set-cur">' + ['SAR', 'EGP', 'AED', 'USD', 'EUR'].map(c => '<option' + (lsGet('rh_currency', 'SAR') === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></label> ' +
      '<label>' + T('الفترة الافتراضية للتقارير', 'Default report period') + ' <select id="set-period">' + [['all', T('كل البيانات', 'All data')], ['year', T('السنة الحالية', 'Current year')], ['lastyear', T('السنة الماضية', 'Last year')]].map(x => '<option value="' + x[0] + '"' + (lsGet('rh_period_default', 'all') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>' +
      '<h4>' + T('أعمار الإهلاك الافتراضية (سنوات) وحد الرسملة', 'Depreciation default lives (years) and capitalisation limit') + '</h4>' +
      DEP_CATS.map(c => '<label style="display:inline-block;margin:3px 8px 3px 0">' + T(c[0], {'سيارات':'Cars','هواتف':'Phones','أجهزة حاسب وطابعات':'Computers & printers','معدات وآلات وأجهزة':'Equipment & machinery','أثاث وتجهيزات':'Furniture & fittings','مباني':'Buildings','أراضي':'Land','أعمال تحت التنفيذ':'Work in progress'}[c[0]] || c[0]) + ' <input type="number" min="0" step="1" data-setlife="' + c[0] + '" value="' + depLifeVal(c) + '" style="width:64px"></label>').join('') +
      '<label>' + T('حد الرسملة', 'Capitalisation limit') + ' <input type="number" min="0" id="set-cap" value="' + depCapVal() + '" style="width:90px"></label> <button class="b g" id="set-save-dep">' + T('حفظ أعمار الإهلاك', 'Save depreciation defaults') + '</button>' +
      linkmapHtml() +
      '<h4>' + T('الخصوصية والبيانات', 'Privacy and data') + '</h4>' +
      '<button class="b r" id="set-clear-allkeys">' + T('مسح كل المفاتيح المحفوظة (ذكاء اصطناعي + قيود + شركات)', 'Clear all saved keys (AI + Qoyod + companies)') + '</button> ' +
      '<button class="b r" id="set-clear-data">' + T('مسح البيانات المحمّلة من هذا المتصفح', 'Clear loaded data from this browser') + '</button> ' +
      '<button class="b" id="set-export">' + T('تصدير الإعدادات (بدون مفاتيح)', 'Export settings (no keys)') + '</button> ' +
      '<label class="b" style="cursor:pointer">' + T('استيراد إعدادات', 'Import settings') + '<input type="file" id="set-import" accept="application/json" style="display:none"></label>' +
      '<div class="hint">' + T('التصدير لا يشمل أي مفاتيح. الاستيراد يطبّق اللغة والعملة والفترة وأعمار الإهلاك فقط.', 'Export includes no keys. Import applies language, currency, period and depreciation lives only.') + '</div></div>';
    return h;
  }
  function depStore() { try { const j = JSON.parse(localStorage.getItem('rh_dep_v1') || 'null'); if (j && j.life) return j; } catch (e) { } return { life: {}, cap: 1000, dec: {} }; }
  function depLifeVal(c) { const d = depStore(); return d.life[c[0]] != null && d.life[c[0]] !== '' ? d.life[c[0]] : c[1]; }
  function depCapVal() { const d = depStore(); return d.cap == null ? 1000 : d.cap; }
  function linkmapHtml() {
    const LM = window.__LINKMAP ? window.__LINKMAP.list() : [], L = window.__CONTRACTS && window.__CONTRACTS.lists ? window.__CONTRACTS.lists() : { clients: [], ccs: [], contracts: [] };
    const dl = (id, arr) => '<datalist id="' + id + '">' + arr.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>';
    return '<h4>' + T('🔗 ربط العميل ومركز التكلفة والعقد', '🔗 Link client, cost center and contract') + '</h4>' +
      '<div class="hint">' + T('لو مركز التكلفة مكتوب في قيد التكلفة لكن فاتورة المبيعات مربوطة بالعميل فقط بدون مركز تكلفة أو عقد في دفترة، اربطهم هنا يدويًا: اكتب الاسم واختر من القائمة، وستستخدم التقارير (العقود، ربحية المشروع، مراكز التكلفة) هذا الربط لنسب الإيراد والتكلفة. يُحفظ في متصفحك فقط.', 'If costs carry a cost center but the sales invoice is linked to the client only (no cost center/contract in Daftra), link them here; reports will use the mapping. Stored in your browser only.') + '</div>' +
      '<label>' + T('العميل', 'Client') + ' <input type="text" id="lm-client" list="lm-clients" placeholder="' + T('اكتب اسم العميل…', 'Type client name…') + '"></label>' + dl('lm-clients', L.clients) +
      ' <label>' + T('مركز التكلفة', 'Cost center') + ' <input type="text" id="lm-cc" list="lm-ccs" placeholder="' + T('اكتب مركز التكلفة…', 'Type cost center…') + '"></label>' + dl('lm-ccs', L.ccs) +
      ' <label>' + T('العقد', 'Contract') + ' <input type="text" id="lm-contract" list="lm-contracts" placeholder="' + T('اكتب اسم العقد…', 'Type contract…') + '"></label>' + dl('lm-contracts', L.contracts) +
      ' <button class="b g" id="lm-add">' + T('حفظ الربط', 'Save link') + '</button>' +
      (LM.length ? '<div style="margin-top:8px">' + LM.map((m, i) => '<div style="margin:4px 0">' + esc(m.client || '-') + ' ↔ ' + esc(m.cc || '-') + ' ↔ ' + esc(m.contract || '-') + ' <button type="button" class="b r" data-lmdel="' + i + '">' + T('حذف الربط', 'Delete link') + '</button></div>').join('') + '</div>' : '<div class="hint">' + T('لا توجد روابط محفوظة بعد.', 'No saved links yet.') + '</div>');
  }
  // Every known key slot: AI providers (rh_gem_v1 via __AISET), migrate Gemini
  // (rh_gk + in-memory __QYD.gk), Qoyod (rh_qyk + __QYD.key), legacy session
  // slot, company keys, and every password box currently on screen. Clearing
  // storage alone would leave in-memory/DOM copies that resurrect on render.
  const KEY_SLOTS = ['rh_gk', 'rh_gem_v1', 'rh_qyk', 'rh_qk_rem', 'rh_keys_v1'];
  function clearKeySlots(aiOnly) {
    const A = window.__AISET;
    if (A) { A.clearAll(); if (!aiOnly) A.setQoyod('', false); }
    KEY_SLOTS.forEach(k => { if (aiOnly && k !== 'rh_gk' && k !== 'rh_gem_v1') return;
      try { localStorage.removeItem(k); } catch (e) { } try { sessionStorage.removeItem(k); } catch (e) { } });
    if (window.__QYD) { window.__QYD.gk = ''; window.__QYD.gks = false; if (!aiOnly) window.__QYD.key = ''; }
    document.querySelectorAll('input[type="password"]').forEach(i => { if (aiOnly && i.dataset.setkey === 'qoyod') return; i.value = ''; });
    try { window.dispatchEvent(new Event('aikey-changed')); } catch (e) { }
  }
  // Regular Claude subscription helper: builds a paste-ready context with NO keys,
  // company names or figures. The subscription is not an in-tool API.
  function claudeCtx(kind, qtext) {
    const c = act(), prog = c ? progOf(c) : 'manual';
    const page = (H() && H().S && H().S.tab) || 'settings';
    const head = kind === 'change'
      ? 'أنا بستخدم أداة محاسبة اسمها Recon Hub (مطابقة وتحليل) في المتصفح، وعايز طلب تعديل أو تحسين. اشرح لي خطوة بخطوة إيه اللي يتعدل وإزاي أتحقق إن النتيجة صح، وما تخترعش أرقام ولا تفترض بيانات مش مكتوبة هنا، واسألني لو ناقص معلومة.'
      : 'أنا بستخدم أداة محاسبة اسمها Recon Hub (مطابقة وتحليل) في المتصفح، وعندي استفسار. جاوب ببساطة وبمثال صغير، وما تخترعش أرقام ولا تفترض بيانات مش مكتوبة هنا، واسألني لو ناقص معلومة.';
    return head + '\nالبرنامج المحاسبي المرتبط: ' + prog + '\nالصفحة الحالية في الأداة: ' + page + '\n' + (kind === 'change' ? 'التعديل المطلوب: ' : 'الاستفسار: ') + (String(qtext || '').trim() || '(اكتب طلبك هنا)') + '\nملحوظة: مش هبعت مفاتيح API ولا بيانات شركات حساسة في الشات.';
  }
  window.__CLAUDECTX = claudeCtx;
  // Read-only export pack for the user's own Claude/Code: loaded journals only,
  // no keys, no writes back to the tool or the accounting program.
  function claudePack(qtext) {
    let L = [];
    try { L = (window.__STMT && __STMT.lines && __STMT.lines()) || []; } catch (e) { L = []; }
    const r2 = x => Math.round((+x || 0) * 100) / 100;
    const journals = L.map(l => ({ date: l.date || '', entry: l.no || '', code: l.code || '', account: l.acct || '', description: l.ds || '', debit: r2(l.dr), credit: r2(l.cr), costCenter: l.cc || '' }));
    const byAcct = {};
    journals.forEach(j => { const k = j.code + '|' + j.account; if (!byAcct[k]) byAcct[k] = { code: j.code, account: j.account, debit: 0, credit: 0, lines: 0 }; byAcct[k].debit = r2(byAcct[k].debit + j.debit); byAcct[k].credit = r2(byAcct[k].credit + j.credit); byAcct[k].lines++; });
    const trial = Object.values(byAcct).map(a => Object.assign(a, { balance: r2(a.debit - a.credit) })).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
    const dates = journals.map(j => j.date).filter(Boolean).sort();
    const c = act();
    return {
      tool: 'Recon Hub', exportedAt: new Date().toISOString(), program: c ? progOf(c) : 'manual',
      readOnly: true, note: 'Read-only export for analysis in your own Claude/Code. Do not modify the tool or company data from this file; propose improvements and verify numbers against the source program.',
      question: String(qtext || '').trim(),
      period: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
      totals: { lines: journals.length, debit: r2(journals.reduce((t, j) => t + j.debit, 0)), credit: r2(journals.reduce((t, j) => t + j.credit, 0)), accounts: trial.length },
      trialBalance: trial, journals
    };
  }
  window.__CLAUDEPACK = claudePack;
  function claudeReport(qtext) {
    const p = claudePack(qtext), f = n => (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const top = p.trialBalance.slice().sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 25);
    return '# Recon Hub — تقرير لClaude/Code (قراءة بس)\n\n' +
      '- البرنامج المرتبط: ' + p.program + '\n- الفترة: ' + (p.period ? p.period.from + ' إلى ' + p.period.to : 'لا توجد قيود محمّلة') + '\n' +
      '- سطور القيود: ' + p.totals.lines + ' | الحسابات: ' + p.totals.accounts + '\n- إجمالي مدين: ' + f(p.totals.debit) + ' | إجمالي دائن: ' + f(p.totals.credit) + ' | الفرق: ' + f(p.totals.debit - p.totals.credit) + '\n' +
      (p.question ? '- طلب المستخدم: ' + p.question + '\n' : '') +
      '\nتعليمات: حلل واقترح تحسينات فقط، قراءة بس. ما تعدلش الأداة ولا بيانات الشركة، وما تخترعش أرقام، واذكر أي رقم من الملف ده بمصدره (حساب/قيد)، واسأل لو ناقص معلومة.\n\n' +
      '## أكبر أرصدة الحسابات\n\n| الكود | الحساب | مدين | دائن | الرصيد | سطور |\n|---|---|---:|---:|---:|---:|\n' +
      top.map(a => '| ' + a.code + ' | ' + String(a.account).replace(/\|/g, '/') + ' | ' + f(a.debit) + ' | ' + f(a.credit) + ' | ' + f(a.balance) + ' | ' + a.lines + ' |').join('\n') +
      '\n\nالقيود كاملة في ملف JSON/CSV المرافق.\n';
  }
  window.__CLAUDEREPORT = claudeReport;
  function dlFile(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function claudeDownload(kind, qtext) {
    if (!confirm(T('الملف فيه بيانات شركتك المحمّلة حاليًا (حسابات وقيود) من غير مفاتيح، قراءة بس. تنزله وتراجعه قبل رفعه لClaude/Code؟', 'The file contains your currently loaded company data (accounts and journals), no keys, read-only. Download and review before uploading to Claude/Code?'))) return;
    if (kind === 'report') return dlFile('recon-hub-claude-report.md', claudeReport(qtext), 'text/markdown;charset=utf-8');
    if (kind === 'json') return dlFile('recon-hub-claude-data.json', JSON.stringify(claudePack(qtext), null, 1), 'application/json;charset=utf-8');
    const p = claudePack(qtext), cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '﻿date,entry,code,account,description,debit,credit,costCenter\n' + p.journals.map(j => [j.date, j.entry, j.code, j.account, j.description, j.debit, j.credit, j.costCenter].map(cell).join(',')).join('\n');
    dlFile('recon-hub-journals.csv', csv, 'text/csv;charset=utf-8');
  }
  function copyText(t) {
    const done = () => H().toast(T('اتنسخ السياق، الصقه في Claude بتاعك', 'Context copied, paste it into your Claude'));
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(done).catch(() => fallbackCopy(t, done));
    fallbackCopy(t, done);
  }
  function fallbackCopy(t, done) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { H().toast(T('تعذّر النسخ التلقائي، انسخ يدويًا', 'Auto-copy failed, copy manually')); }
    ta.remove();
  }
  function bindUnified() {
    const A = window.__AISET, q = s => document.querySelector(s), qa = s => document.querySelectorAll(s);
    qa('[data-showkey]').forEach(b => b.onclick = () => { const i = q('[data-setkey="' + b.dataset.showkey + '"]'); if (i) i.style.webkitTextSecurity = i.style.webkitTextSecurity === 'none' ? 'disc' : 'none'; if(i.type) i.type = i.type === 'password' ? 'text' : 'password'; });
    qa('[data-clearkey]').forEach(b => b.onclick = () => { const id = b.dataset.clearkey, i = q('[data-setkey="' + id + '"]'); if (i) i.value = ''; if (A) { if (id === 'qoyod') A.setQoyod('', false); else A.set(id, '', false); } H().toast(T('تم مسح المفتاح', 'Key cleared')); });
    const lmAdd = q('#lm-add'); if (lmAdd) lmAdd.onclick = () => { const m = { client: q('#lm-client').value.trim(), cc: q('#lm-cc').value.trim(), contract: q('#lm-contract').value.trim() }; if (!m.cc || (!m.client && !m.contract)) return H().toast(T('اكتب مركز التكلفة والعميل أو العقد', 'Enter cost center and client or contract')); if (window.__LINKMAP) window.__LINKMAP.add(m); H().toast(T('تم حفظ الربط', 'Link saved')); window.__render(); };
    qa('[data-lmdel]').forEach(b => b.onclick = () => { if (window.__LINKMAP) window.__LINKMAP.del(+b.dataset.lmdel); window.__render(); });
    const saveAi = q('#set-save-ai'); if (saveAi) saveAi.onclick = () => { if (!A) return; const rem = !!q('#set-rem').checked; A.providers.forEach(x => { const i = q('[data-setkey="' + x[0] + '"]'); if (i) A.set(x[0], i.value.trim(), rem); }); A.setPref(q('#set-pref').value); A.setXrev(!!q('#set-xrev').checked); lsSet('rh_ai_openq', q('#set-openq').checked ? '1' : '0'); H().toast(T('تم حفظ إعدادات الذكاء الاصطناعي في هذا المتصفح فقط', 'AI settings saved in this browser only')); try { window.dispatchEvent(new Event('aikey-changed')); } catch (e) { } };
    const clrAi = q('#set-clear-ai'); if (clrAi) clrAi.onclick = () => { clearKeySlots(true); H().toast(T('تم مسح كل مفاتيح الذكاء الاصطناعي (شامل مفتاح Gemini في صفحة الترحيل rh_gk)', 'All AI keys cleared (including the migrate-page Gemini key rh_gk)')); window.__render(); };
    const ccq = q('#claude-copy-q'); if (ccq) ccq.onclick = () => copyText(claudeCtx('question', q('#claude-q') ? q('#claude-q').value : ''));
    const ccc = q('#claude-copy-change'); if (ccc) ccc.onclick = () => copyText(claudeCtx('change', q('#claude-q') ? q('#claude-q').value : ''));
    const cq = () => q('#claude-q') ? q('#claude-q').value : '';
    const dlr = q('#claude-dl-report'); if (dlr) dlr.onclick = () => claudeDownload('report', cq());
    const dlj = q('#claude-dl-json'); if (dlj) dlj.onclick = () => claudeDownload('json', cq());
    const dlc = q('#claude-dl-csv'); if (dlc) dlc.onclick = () => claudeDownload('csv', cq());
    const saveQy = q('#set-save-qy'); if (saveQy) saveQy.onclick = () => { if (A) A.setQoyod(q('[data-setkey="qoyod"]').value.trim(), !!q('#set-rem').checked); H().toast(T('تم حفظ مفتاح قيود محليًا فقط', 'Qoyod key saved locally only')); };
    const lang = q('#set-lang'); if (lang) lang.onchange = () => { lsSet('lang', lang.value); window.__render(); if (window.I18N && I18N.apply) I18N.apply(); };
    const cur = q('#set-cur'); if (cur) cur.onchange = () => lsSet('rh_currency', cur.value);
    const per = q('#set-period'); if (per) per.onchange = () => lsSet('rh_period_default', per.value);
    const saveDep = q('#set-save-dep'); if (saveDep) saveDep.onclick = () => { const d = depStore(); qa('[data-setlife]').forEach(i => { const v = String(i.value).trim(); if (v !== '' && !isNaN(+v) && +v >= 0) d.life[i.dataset.setlife] = +v; }); const c = +q('#set-cap').value; d.cap = isNaN(c) || c < 0 ? 1000 : c; lsSet('rh_dep_v1', JSON.stringify(d)); H().toast(T('تم حفظ أعمار الإهلاك', 'Depreciation defaults saved')); };
    const clrAll = q('#set-clear-allkeys'); if (clrAll) clrAll.onclick = () => { if (!confirm(T('مسح كل المفاتيح المحفوظة من هذا المتصفح (ذكاء اصطناعي شامل rh_gk + قيود + كل الشركات + خانات الإدخال)؟', 'Clear all saved keys from this browser (AI incl. rh_gk + Qoyod + all companies + input boxes)?'))) return; ST.items.forEach(c => { delete c.key; delete sess[c.id]; }); persist(); clearKeySlots(false); applyToConnect(); H().toast(T('تم مسح كل المفاتيح من كل الخانات المعروفة', 'All keys cleared from every known slot')); window.__render(); };
    const clrData = q('#set-clear-data'); if (clrData) clrData.onclick = async () => { const c0 = act(); if (!confirm(T('مسح ملفات «' + (c0 ? c0.name : 'بدون شركة') + '» المحمّلة والمحفوظة في هذا المتصفح (IndexedDB)؟ ملفات باقي الشركات لا تُمس.', 'Delete the loaded/saved files of "' + (c0 ? c0.name : 'no company') + '" from this browser (IndexedDB)? Other companies are untouched.'))) return; if (!window.__INTAKE || !window.__INTAKE.wipe) return H().toast(T('تعذّر الوصول لمخزن الملفات؛ لم يُمسح شيء.', 'File store unavailable; nothing was deleted.')); const owner = window.__INTAKE.company(); window.__INTAKE.unload(); const n = await window.__INTAKE.wipe(owner); H().toast(n < 0 ? T('⚠ تعذّر حذف الملفات المحفوظة من IndexedDB؛ العرض أُفرغ لكنها قد تعود بعد التحديث.', '⚠ Could not delete saved files from IndexedDB; the view is cleared but they may return after refresh.') : T('تم مسح ' + n + ' ملف محفوظ لهذه الشركة من IndexedDB', 'Deleted ' + n + ' saved file(s) for this company from IndexedDB')); window.__render(); };
    const exp = q('#set-export'); if (exp) exp.onclick = () => { const d = depStore(), out = { lang: lsGet('lang', 'ar'), currency: lsGet('rh_currency', 'SAR'), period: lsGet('rh_period_default', 'all'), depLife: d.life, depCap: d.cap, aiProvider: A ? A.pref() : 'gemini', aiOpenQuestions: lsGet('rh_ai_openq', '0') === '1' }; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = 'recon-hub-settings.json'; a.click(); };
    const imp = q('#set-import'); if (imp) imp.onchange = () => { const f = imp.files && imp.files[0]; if (!f) return; f.text().then(t => { const j = JSON.parse(t); if (j.lang) lsSet('lang', (window.I18N && I18N.LANGS.some(x => x[0] === j.lang)) ? j.lang : 'ar'); if (j.currency) lsSet('rh_currency', String(j.currency)); if (j.period) lsSet('rh_period_default', String(j.period)); const d = depStore(); if (j.depLife) d.life = j.depLife; if (j.depCap != null) d.cap = +j.depCap; lsSet('rh_dep_v1', JSON.stringify(d)); lsSet('rh_ai_openq', j.aiOpenQuestions ? '1' : '0'); H().toast(T('تم استيراد الإعدادات (بدون مفاتيح)', 'Settings imported (no keys)')); window.__render(); }).catch(() => H().toast(T('ملف إعدادات غير صالح', 'Invalid settings file'))); };
  }
  function bind() {
    bindUnified();
    document.querySelectorAll('[data-f="name"]').forEach(el => el.oninput = () => { const c = ST.items.find(x => x.id === el.dataset.id); if (!c) return; c.name = el.value; persist(); drawBar(); });
    document.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
      const c = ST.items.find(x => x.id === el.dataset.id); if (!c) return; const f = el.dataset.f;
      if (f === 'key') { sess[c.id] = el.value.trim(); if (c.remember) c.key = sess[c.id]; }
      else if (f === 'remember') { c.remember = el.checked; if (el.checked) c.key = sess[c.id] || c.key || ''; else delete c.key; }
      else if (f === 'prog') { const np = el.value; if (np !== progOf(c)) { c.prog = np; delete c.key; delete sess[c.id]; const pp = window.__APIPROV ? window.__APIPROV.PROGS.find(x => x.id === np) : null; c.base = pp ? (pp.base || '') : ''; c.user = ''; c.org = ''; c.header = 'Authorization'; c.paths = ''; c.activated = false; H().toast(T('تبدّل برنامج الشركة: مُسح مفتاحها ورجع عنوان الـ API لافتراضي البرنامج الجديد وأُوقف التفعيل، حتى لا يُرسل مفتاح برنامج لبرنامج آخر. اكتب مفتاح البرنامج الجديد وفعّل من جديد.', 'Company program switched: its key was cleared, API base reset to the new program default and activation turned off, so a key is never sent to another program. Enter the new key and re-activate.')); } }
      else if (f === 'activated') { c.activated = el.checked; if (el.checked) H().toast(actMsg(c)); }
      else c[f] = el.value.trim();
      persist(); applyToConnect(); drawBar(); if (f === 'activated' || f === 'prog') window.__render();
    });
    const sync = id => { const c = ST.items.find(x => x.id === id); if (!c) return null; const oldProg = progOf(c); document.querySelectorAll('[data-id="' + id + '"]').forEach(el => { const f = el.dataset.f; if (f === 'key') { sess[id] = el.value.trim(); if (c.remember) c.key = sess[id]; } else if (f === 'remember' || f === 'activated') c[f] = el.checked; else if (f) c[f] = el.value.trim(); }); if (progOf(c) !== oldProg) { delete c.key; delete sess[id]; const pp = window.__APIPROV ? window.__APIPROV.PROGS.find(x => x.id === progOf(c)) : null; c.base = pp ? (pp.base || '') : ''; c.user = ''; c.org = ''; c.header = 'Authorization'; c.paths = ''; c.activated = false; }
      let sb = String(c.sub || '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.(daftra|daftara)\.com.*$/, '').trim(); c.sub = sb; if (!c.base && window.__APIPROV) c.base = (window.__APIPROV.PROGS.find(x => x.id === progOf(c)) || {}).base || ''; if (!c.name && sb) c.name = sb; if (progOf(c) === 'odoo' && window.__APIPROV && window.__APIPROV.odooNorm) { const n = window.__APIPROV.odooNorm({ base: c.base, org: c.org }); c.base = n.base; c.org = n.org; } persist(); return c; };
    const bad = c => progOf(c) !== 'daftra' ? (!/^https:\/\//i.test(c.base || '') ? T('اكتب عنوان API يبدأ بـ https://', 'Enter an API base URL starting with https://') : progOf(c) === 'odoo' && !c.user ? T('Odoo يحتاج اسم الدخول.', 'Odoo needs the login.') : progOf(c) === 'odoo' && !c.org && !/\.odoo\.com/i.test(c.base || '') ? T('اكتب قاعدة بيانات Odoo (تُستنتج من رابط .odoo.com فقط).', 'Enter the Odoo database (only derived from an .odoo.com URL).') : progOf(c) === 'zoho' && !c.org ? T('Zoho يحتاج Organization ID.', 'Zoho needs organization_id.') : '') : !c.sub ? T('اكتب النطاق الفرعي (مثلًا hawasm07).', 'Enter the subdomain (for example hawasm07).') : !/^[a-z0-9][a-z0-9-]*$/.test(c.sub) ? T('النطاق الفرعي يجب أن يكون حروفًا إنجليزية وأرقامًا فقط، بدون مسافات أو نقاط.', 'The subdomain must be English letters and digits only, no spaces or dots.') : '';
    document.querySelectorAll('[data-use]').forEach(b => b.onclick = () => {
      const c = sync(b.dataset.use); if (!c) return; const e = bad(c); if (e) return H().toast(e);
      if (c.activated && !keyOf(c)) { H().toast(T('فعّلت الاتصال لكن لم تكتب مفتاح API. اكتبه أو أزل علامة التفعيل.', 'Connection is activated but no API key is entered. Enter it or untick activation.')); return; }
      if (c.id === ST.active) { applyToConnect(); drawBar(); H().toast(T('هذه الشركة محددة بالفعل: «' + c.name + '».', 'This company is already selected: "' + c.name + '".')); return; }
      switchTo(c.id); H().toast(T('تم تحديد الشركة «' + c.name + '». ' + (c.activated ? 'افتح «ربط مباشر بالبرنامج» لتبدأ.' : 'الاتصال غير مفعّل بعد.'), 'Company "' + c.name + '" selected. ' + (c.activated ? 'Open "Connect program" to start.' : 'Connection not activated yet.')));
    });
    document.querySelectorAll('[data-test]').forEach(b => b.onclick = async () => {
      const c = sync(b.dataset.test); if (!c) return; const e = bad(c); if (e) return H().toast(e);
      if (!c.activated) return H().toast(T('فعّل الاتصال أولًا (علامة التفعيل) ثم اختبر.', 'Tick the activation first, then test.'));
      if (!keyOf(c)) return H().toast(T('اكتب مفتاح API أولًا.', 'Enter the API key first.'));
      H().toast(T('جارٍ الاختبار (قراءة فقط)...', 'Testing (read only)...'));
      if (progOf(c) !== 'daftra') { try { await window.__APIPROV.test({ prog: progOf(c), base: c.base, user: c.user, org: c.org, proxy: c.proxy, header: c.header, paths: c.paths, key: keyOf(c) }); H().toast(T('✅ الاتصال سليم (قراءة فقط).', '✅ Connection works (read only).')); } catch (er) { H().toast(T('❌ فشل الاختبار: ' + String(er.message || er).slice(0, 300) + ' — البديل CSV أو السكربت المحلي.', '❌ Test failed — may be CORS or key/permission. Fallback: CSV or local script.')); } return; }
      try { const r = await fetch('https://' + c.sub + '.' + c.host + '/api2/clients.json?limit=1', { headers: { apikey: keyOf(c), Accept: 'application/json' } });
        H().toast(r.ok ? T('✅ الاتصال سليم.', '✅ Connection works.') : r.status === 401 || r.status === 403 ? T('❌ المفتاح مرفوض (' + r.status + '). تأكد من المفتاح وصلاحياته.', '❌ Key rejected (' + r.status + '). Check the key and its permissions.') : r.status === 404 ? T('❌ لم يُوجد الحساب (404). تأكد من النطاق الفرعي ونطاق الخادم (daftra.com أو daftara.com).', '❌ Account not found (404). Check the subdomain and host.') : T('❌ رد غير متوقع من Daftra: ' + r.status, '❌ Unexpected Daftra reply: ' + r.status));
      } catch (er) { H().toast(T('❌ تعذر الوصول إلى Daftra. إما النطاق الفرعي خطأ أو المتصفح منع الطلب (CORS). جرّب نطاق الخادم الآخر، أو استخدم سحب الملفات بدل الـ API.', '❌ Could not reach Daftra. Either the subdomain is wrong or the browser blocked the request (CORS). Try the other host, or upload files instead of the API.')); }
    });
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const c = ST.items.find(x => x.id === b.dataset.del); const old = document.getElementById('rh-del-modal'); if (old) old.remove(); const m = document.createElement('div'); m.id = 'rh-del-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center'; m.innerHTML = '<div style="background:#fff;color:#14285a;border-radius:12px;padding:18px;max-width:420px;width:92%;line-height:1.9"><h3 style="margin:0 0 8px">' + T('حذف الشركة؟', 'Delete company?') + '</h3><p style="margin:0 0 12px">' + T('حذف «' + (c ? c.name : '') + '» وإعداداتها ومفتاحها وملفاتها المحفوظة في هذا المتصفح؟ لا يُحذف شيء من برنامج المحاسبة نفسه، وملفات باقي الشركات لا تُمس.', 'Delete this company, its settings, key and its saved files in this browser? Nothing is deleted in the accounting program itself; other companies are untouched.') + '</p><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="b" id="rh-del-cancel">' + T('إلغاء', 'Cancel') + '</button><button type="button" class="b r" id="rh-del-yes" style="background:#c2185b;color:#fff">' + T('نعم، احذف الشركة', 'Yes, delete') + '</button></div></div>'; document.body.appendChild(m); const close = () => m.remove(); m.querySelector('#rh-del-cancel').onclick = close; m.onclick = e => { if (e.target === m) close(); }; m.querySelector('#rh-del-yes').onclick = async () => { const delId = b.dataset.del, wasActive = ST.active === delId; ST.items = ST.items.filter(x => x.id !== delId); delete sess[delId]; if (wasActive) ST.active = ''; persist(); applyToConnect(); if (wasActive && window.__INTAKE) window.__INTAKE.unload(); close(); drawBar(); const n = window.__INTAKE && window.__INTAKE.wipeCompany ? await window.__INTAKE.wipeCompany(delId) : -1; if (wasActive && window.__INTAKE) window.__INTAKE.restore(); H().toast(n < 0 ? T('⚠ حُذفت الشركة لكن تعذّر حذف ملفاتها المحفوظة من IndexedDB؛ قد تبقى ملفات يتيمة لا تظهر لأي شركة.', '⚠ Company deleted but its saved files could not be removed from IndexedDB; orphan files may remain, shown to no company.') : T('تم حذف الشركة و' + n + ' ملف محفوظ لها من هذا المتصفح', 'Company and its ' + n + ' saved file(s) deleted from this browser')); window.__render(); }; m.querySelector('#rh-del-cancel').focus(); });
    document.querySelectorAll('[data-showco]').forEach(b => b.onclick = () => { const i = document.querySelector('[data-f="key"][data-id="' + b.dataset.showco + '"]'); if (i) i.style.webkitTextSecurity = i.style.webkitTextSecurity === 'none' ? 'disc' : 'none'; if(i.type) i.type = i.type === 'password' ? 'text' : 'password'; });
    document.querySelectorAll('[data-clearco]').forEach(b => b.onclick = () => { const c = ST.items.find(x => x.id === b.dataset.clearco); if (c) { delete c.key; delete sess[c.id]; persist(); applyToConnect(); } window.__render(); });
    const add = document.getElementById('co-add'); if (add) add.onclick = () => { const id = uid(); ST.items.push({ id, name: T('شركة جديدة ', 'New company ') + (ST.items.length + 1), prog: 'daftra', sub: '', host: 'daftra.com', base: '', user: '', org: '', proxy: '', header: 'Authorization', paths: '', activated: false, remember: false }); persist(); switchTo(id); }; // z61: creating a company activates it immediately — header/data context must match (was: header stayed on previous company while files were isolated)
  }

  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['settings', T('⚙ الإعدادات والمفاتيح', '⚙ Settings & keys')]); E.views.settings = view; E.binds.settings = bind;
  const draw = () => drawBar();
  if (window.__render && !window.__rhCoSync) { window.__rhCoSync = 1; const origR = window.__render; window.__render = function () { origR(); drawBar(); }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else setTimeout(draw, 0);
  if (false) E.menu.push(['settings', '⚙ الإعدادات', '⚙ Settings']);
  window.addEventListener('load', draw);
})();
