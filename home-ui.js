/* VAT rate check: a legitimate zero-rated/exempt invoice (VAT = 0) is not a "rate != 15%" error. */
(function () {
  'use strict';
  const A = window.Acct; if (!A || !A.vatReport || A.__vatOddFixed) return; A.__vatOddFixed = 1;
  const orig = A.vatReport;
  A.vatReport = function () {
    const rep = orig.apply(this, arguments);
    if (rep && Array.isArray(rep.invs)) rep.invs.forEach(o => { if (Math.abs(o.base || 0) > 0.005 && Math.abs(o.vat || 0) < 0.005) o.odd = false; });
    if (rep && Array.isArray(rep.odd)) rep.odd = rep.odd.filter(o => !(Math.abs(o.base || 0) > 0.005 && Math.abs(o.vat || 0) < 0.005));
    return rep;
  };
})();

/* home-ui.js - Reports home: one screen with big buttons, two-choice entry (upload files / pull from Daftra) */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()); const T = (a, e) => en() ? e : a;
  const R = [
    ['acct', 'cls', '📊', 'المركز المالي وقائمة الدخل المصنفين', 'Classified balance sheet & income statement'],
    ['acct', 'ratios', '🧮', 'النسب والتحليل المالي', 'Ratios & analysis'],
    ['acct', 'notes', '📝', 'الإيضاحات وجدول الإهلاك', 'Notes & depreciation'],
    ['acct', 'cust', '👥', 'كشف العملاء', 'Customer statements'],
    ['acct', 'sup', '🏭', 'كشف الموردين', 'Supplier statements'],
    ['acs', null, '🏦', 'كشوف الحسابات: بنوك، نقدية، عهد، عملاء، موردون', 'Account statements: banks, cash, custody, customers, suppliers'],
    ['flat', null, '🧹', 'تنظيف وتسطيح كشف العميل ومراكز التكلفة + محوري (الأسهل)', 'Clean, flatten and pivot customer statement + cost centers'],
    ['cclink', null, '🔗', 'ربط كشف العميل/المورد بمراكز التكلفة (جاهز)', 'Customer/supplier statement + cost centers (ready-made)'],
    ['merge', null, '🔗', 'ربط بين الملفات (إلحاق / دمج)', 'Link files (append / merge)'],
    ['tbc', null, '⚖️', 'مقارنة ميزان دفترة بالقيود (فروقات الحسابات)', 'Daftra trial balance vs journals (per-account differences)'],
    ['projd', null, '📈', 'لوحة العميل / المشروع (عقد، مستخلصات، تحصيل، ربحية)', 'Customer / project dashboard (contract, billing, collections, profit)'],
    ['jst', null, '🧾', 'كشوف العملاء والموردين والتقرير المدمج', 'Customer & supplier statements, merged report'],
    ['acct', 'cc', '🏷️', 'تقرير مركز التكلفة', 'Cost-center report'],
    ['acct', 'proj', '🏗️', 'ربحية المشاريع', 'Project profitability'],
    ['recon', null, '🏦', 'مطابقة الحسابات', 'Account reconciliation'],
    ['acct', 'tb', '🔎', 'تحليل ميزان المراجعة وفحص البيانات', 'Trial balance & data checks'],
    ['acct', 'exp', '⬇️', 'تصدير Excel / PDF', 'Export Excel / PDF'],
    ['pbi3', null, '🔌', 'Power BI (دليل واحد)', 'Power BI (one guide)']
  ];
  function view() {
    const S = H().S, A = window.__ACCT, nds = S.ds ? S.ds.length : 0;
    const has = A && A.built;
    let h = '<div class="card"><h3>' + T('التقارير', 'Reports') + '</h3><div class="hint">' + T('اختر مصدر البيانات أولًا، ثم افتح أي تقرير. كل التقارير تُبنى من ميزان المراجعة ودليل الحسابات المحمّلين.', 'Pick the data source first, then open any report. All reports are built from the loaded trial balance and chart of accounts.') + '</div>';
    h += '<div class="row" style="margin:10px 0"><button class="btn big" id="hm-up">⬆ ' + T('١. ارفع ملفاتي (CSV / Excel / PDF)', '1. Upload my files') + '</button><button class="btn big" id="hm-api">☁ ' + T('٢. اسحب من دفترة (API)', '2. Pull from Daftra (API)') + '</button></div>';
    h += '<div class="hint">' + (has || nds ? '✓ ' + T('البيانات محمّلة: ', 'Data loaded: ') + nds + ' ' + T('جدول', 'tables') : T('لا توجد بيانات بعد. اختر ١ أو ٢ أعلاه.', 'No data yet. Choose 1 or 2 above.')) + '</div></div>';
    h += '<div class="homegrid" style="margin-bottom:12px">' + [['guide2','📊 التحليل المالي','📊 Financial analysis'],['notes','🔎 تقارير Audit — مراجعة القيود والملاحظات','🔎 Audit reports — entry review & notes'],['full:owner','👑 تقرير صاحب رأس المال','👑 Owner report'],['full:acct','🧮 التقرير الشامل للمحاسب','🧮 Accountant comprehensive report'],['cmp2','⚖️ تقارير المقارنات','⚖️ Comparison reports']].map(p => '<button class="homebtn" data-top="' + p[0] + '" style="border:3px solid #b45309;font-weight:800;font-size:16px">' + T(p[1], p[2]) + '</button>').join('') + '</div>' + '<div class="homegrid" style="margin-bottom:12px">' + [['pinc', '👥', 'كشف حساب العميل', 'Customer statement'], ['pins', '🏭', 'كشف حساب المورد', 'Supplier statement'], ['pincc', '🏷️', 'مراكز التكلفة (مربوطة بالعملاء)', 'Cost centers (linked to customers)'], ['pinct', '📑', 'العقود', 'Contracts'], ['pindb', '📊', 'لوحة التحكم (Dashboard)', 'Dashboard']].map(p => '<button class="homebtn" data-pin="' + p[0] + '" style="border:3px solid #2563eb;font-weight:700"><span>' + p[1] + '</span>⭐ ' + T(p[2], p[3]) + '</button>').join('') + '</div>' + '<div class="homegrid">' + R.map((r, i) => '<button class="homebtn" data-hb="' + i + '"><span>' + r[2] + '</span>' + T(r[3], r[4]) + '</button>').join('') + '</div>';
    h += '<div class="card"><small class="hint">' + T('أدوات إضافية: ', 'More tools: ') + [['files', 'الملفات', 'Files'], ['cmp', 'فروقات التقارير', 'Report differences'], ['sup', 'الموردين ومراكز التكلفة', 'Suppliers & cost centers'], ['merge', 'دمج الملفات', 'Merge files'], ['alink', 'الربط التلقائي', 'Auto-link'], ['fs', 'دراسة الجدوى الكاملة', 'Full feasibility study'], ['guides', 'أدلة الربط', 'Guides']].map(m => '<a href="#" data-mt="' + m[0] + '">' + T(m[1], m[2]) + '</a>').join(' · ') + '</small></div>';
    return h;
  }
  function go(tab, sub) { const S = H().S; if (sub) window.__ACCT.sub = sub; S.tab = tab; window.__render(); window.scrollTo(0, 0); }
  function bind() {
    document.querySelectorAll('[data-top]').forEach(b => b.onclick = () => { if (window.__RHGO) window.__RHGO(b.dataset.top); else go(b.dataset.top.split(':')[0]); });
    document.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => go(b.dataset.pin));
    document.querySelectorAll('[data-hb]').forEach(b => b.onclick = () => { const r = R[+b.dataset.hb]; go(r[0], r[1]); });
    document.querySelectorAll('[data-mt]').forEach(a => a.onclick = e => { e.preventDefault(); go(a.dataset.mt); });
    document.getElementById('hm-up').onclick = () => { const d = document.querySelector('#databar details'); if (d) d.open = true; const z = document.getElementById('gdrop'); if (z) { z.scrollIntoView({ behavior: 'smooth', block: 'center' }); z.click(); } };
    document.getElementById('hm-api').onclick = () => go('conn');
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['home', 'الرئيسية: التقارير']); EXT.views.home = view; EXT.binds.home = bind;
  EXT.fsxUrl = '1-fs-export.js?v=1796682100';
  EXT.menu = [['home', '🏠 الرئيسية', '🏠 Home'],
    ['#', 'التقارير', 'Reports'],
    ['acct:cls', '📊 المركز المالي وقائمة الدخل', '📊 Balance sheet & income'],
    ['acct:tb', '⚖️ ميزان المراجعة', '⚖️ Trial balance'],
    ['acs', '🏦 كشف الحساب (بنك، نقدية، عهد...)', '🏦 Account statement'],
    ['pinc', '⭐ كشف حساب العميل', '⭐ Customer statement'],
    ['pins', '⭐ كشف حساب المورد', '⭐ Supplier statement'],
    ['pincc', '⭐ مراكز التكلفة', '⭐ Cost centers'],
    ['projd', '📈 ربحية المشروع / العميل', '📈 Project / customer profitability'],
    ['coll', '💰 التحصيل والمستخلصات (مدفوع / جزئي / غير مدفوع)', '💰 Billing & collections (paid / partly / unpaid)'],
    ['pindb', '📊 لوحة التحكم', '📊 Dashboard'],
    ['pinct', '📑 العقود', '📑 Contracts'],
    ['sales', '📈 تحليل المبيعات (أي ملف ترفعه)', '📈 Sales analysis (any uploaded file)'],
    ['acct', '📒 كل تقارير المحاسبة', '📒 All accounting reports'],
    ['#', 'الربط والمطابقة', 'Linking & reconciliation'],
    ['merge', '🔗 ربط بين الملفات', '🔗 Link files'],
    ['recon', '🏦 مطابقة الحسابات', '🏦 Account reconciliation'],
    ['tbc', '⚖️ مقارنة ميزان دفترة بالقيود', '⚖️ Daftra TB vs journals'],
    ['#', 'دفترة والذكاء الاصطناعي', 'Daftra & AI'],
    ['conn', '☁ سحب من دفترة (API)', '☁ Pull from Daftra'],
    ['ai', '🤖 المساعد الذكي', '🤖 AI assistant'],
    ['#', 'أدوات أخرى', 'Other'],
    ['invread', '🧾 قراءة الفواتير وتحليلها', '🧾 Invoice reader'],
    ['fs', '📐 دراسة جدوى', '📐 Feasibility study'],
    ['pbi3', '🔌 Power BI', '🔌 Power BI'],
    ['act', '🧊 ميزانية مصغرة لنشاط', '🧊 Activity mini balance sheet'],
    ['guide', '📖 دليل المستخدم', '📖 User guide'],
    ['settings', '⚙ الإعدادات', '⚙ Settings']];
})();

(function () {
  'use strict';
  const G = [
    ['١. تحميل الملفات', 'افتح تبويب الملفات. اسحب ملف القيود أو كشف الحساب (Excel أو CSV) أو اضغط لاختياره. ارفع كل الملفات مرة واحدة. تأكد أن الأعمدة تعرّفت (التاريخ، رقم القيد، الحساب، مدين، دائن، مركز التكلفة). الملفات تبقى في متصفحك فقط.'],
    ['٢. الربط المباشر مع دفترة', 'من القائمة اختر "سحب من دفترة". أدخل اسم الشركة (النطاق الفرعي) ومفتاح الـ API من إعدادات حسابك في دفترة، ثم اضغط سحب. المفتاح يبقى في متصفحك ولا يُرسل إلا إلى دفترة. السحب للقراءة فقط: الكتابة إلى دفترة موقوفة في هذه النسخة، فلا يُنشأ ولا يُعدَّل أي شيء فيها من هنا.'],
    ['٣. فلتر الفترة', 'في أي تقرير اختر "من" و"إلى" فقط. الأرقام الرئيسية تحسب القيود داخل الفترة. ما قبل الفترة يدخل الرصيد الافتتاحي للعهد والشركاء.'],
    ['٤. التقارير', 'تقرير المصروفات: مجاميع كل حساب مع تفاصيل مطوية. التقرير الشامل: الدخل والمركز المالي ومراكز التكلفة. مشتريات الأصول (مثل السيارات) تظهر في عمود مستقل ولا تدخل في التكلفة أو الربح. كل تقرير له طباعة / PDF وتصدير Excel، وفيه اسما المعدّين فقط.'],
    ['٥. تقرير الملاحظات', 'يعرض القيود المحتمل تكرارها بثلاثة مستويات (أ، ب، ج) وهي احتمالات وليست أخطاء مؤكدة. راجع القيدين معًا قبل الحكم.'],
    ['٦. العهد والشركاء', 'العهدة: الرصيد الموجب يعني "عليه" والسالب "له". الشريك العكس: الموجب "له". الرصيد الافتتاحي + الحركة = الإقفال. الاستلام بدون مصروف مقابل يظهر كمبلغ غير مبرَّر.'],
    ['٧. المساعد الذكي: قراءة الفواتير', 'ضع مفتاح Gemini المجاني في تبويب المساعد الذكي. اضغط 📎 وارفع صورة الفاتورة أو PDF أو Excel. أقرأ المورد والتاريخ والرقم والرقم الضريبي والباركود والخصم والمبلغ قبل الضريبة والضريبة والإجمالي، وأتوقف ولا أجهز قيدًا لو الجمع لا يطابق أو الضريبة ليست حوالي 15% أو الرقم الضريبي للمورد غير صحيح أو الاتجاه غير واضح. تنبيه: الصور والملفات تُرسل إلى مزوّد الذكاء الاصطناعي لقراءتها، والمفتاح يُحفظ في الجلسة فقط ما لم تختر تذكّره، ويمكنك مسحه بزر "مسح كل المفاتيح". ثم أجهز معاينة قيد الشراء للمراجعة فقط. الكتابة إلى دفترة موقوفة في هذه النسخة، فلا يُرسل القيد إليها (لا كمسودة ولا غيرها)؛ سجّله بنفسك في دفترة بعد مراجعة المعاينة. ملحوظة: قراءة الذكاء الاصطناعي نفسها تعمل بمفتاحك، والملفات التي ترفعها للقراءة تُرسل إلى مزوّد الذكاء الاصطناعي الذي اخترته.'],
    ['٨. مطابقة إيصال التحويل البنكي', 'ارفع الفاتورة وإيصال التحويل معًا أو واحدًا بعد الآخر، بأي ترتيب. أربطهما بالمبلغ واسم المورد والمرجع والتاريخ وأعمل قيدًا واحدًا: مشتريات + ضريبة + مورد + سداد من البنك. لو المبلغ مختلف أعرض الفرق، وتكتب: دفعة جزئية أو رسوم بنكية أو استقطاع. الناتج معاينة قيد للمراجعة فقط، لأن الكتابة إلى دفترة موقوفة في هذه النسخة.'],
    ['٩. فحص المورد قبل الإضافة', 'اكتب "سجّل مورد (الاسم)". أبحث أولًا في البيانات المحمّلة/المسحوبة بتقريب الاسم وأرد "موجود" مع بياناته أو "مش موجود". الإضافة الفعلية إلى دفترة موقوفة في هذه النسخة، فأضفه بنفسك في دفترة عند الحاجة.'],
    ['١٠. التسجيل في دفترة', 'الكتابة إلى دفترة موقوفة في هذه النسخة: لا تُرسل قيود ولا فواتير إليها، لا كمسودة ولا كترحيل نهائي. الأداة تجهّز المعاينة والملفات للمراجعة، والتسجيل الفعلي يتم بنفسك داخل دفترة. أما قراءة الفواتير بالذكاء الاصطناعي فتعمل بمفتاحك الخاص، وتُرسل الملفات المرفوعة للقراءة إلى مزوّد الذكاء الاصطناعي.'],
    ['١٠ ب. ميزانية مصغرة لنشاط', 'افتح "ميزانية مصغرة لنشاط". اختر مركز التكلفة أو اكتب كلمة مثل "تكييف" ثم "عرض". يظهر الإيراد والمصروف وحركة النقد والبنك ووضع المدير والشركاء والنقاط غير الواضحة. تعتمد على البيانات المحمّلة أو المسحوبة من دفترة.'],
    ['١١. الطباعة والتصدير', 'زر الطباعة / PDF يفتح نافذة الطباعة بنظافة. زر Excel يحفظ ملفًا بنفس الأرقام. لا يظهر أي اسم برنامج في الطباعة أو الملف، فقط اسما المعدّين.'],
    ['١٢. مشاكل شائعة', 'لا تظهر أرقام: تأكد من اختيار الفترة وتحميل الملف. حساب غير موجود في المعاينة: اكتب اسمه أو كوده كما في دليل حساباتك. الفاتورة لم تُقرأ: صوّر بوضوح أو جرّب PDF.']
  ];
  const norm = s => String(s).replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const body = q => { const n = norm(q || '').trim(); const rows = G.filter(g => !n || norm(g[0] + ' ' + g[1]).includes(n)); return rows.length ? rows.map(g => '<div class="card" style="margin:8px 0"><h3 style="margin:0 0 6px">' + esc(g[0]) + '</h3><p style="margin:0;line-height:1.9">' + esc(g[1]) + '</p></div>').join('') : '<p class="muted">لا نتائج.</p>'; };
  const view = () => '<div class="card"><h3>📖 دليل المستخدم</h3><input id="gd-q" placeholder="ابحث في الدليل..." style="width:100%;max-width:420px"></div><div id="gd-b">' + body('') + '</div>';
  const bind = () => { const i = document.getElementById('gd-q'); if (i) i.oninput = () => { document.getElementById('gd-b').innerHTML = body(i.value); }; };
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['guide', '📖 دليل المستخدم']); E.views.guide = view; E.binds.guide = bind;
})();

/* sidebar item "المساعد الذكي" under Tools: opens the study assistant directly; key shortcut outside the shadow DOM */
(function () {
  const T = (a, e) => (window.I18N && I18N.en && I18N.en()) ? e : a;
  const hostRoot = () => { const h = document.getElementById('fs-host'); return h && ((h.firstElementChild && h.firstElementChild.shadowRoot) || h.shadowRoot) || null; };
  const hasKey = () => { try { let k = window.__AIKEY; if (typeof k === 'function') k = k(); return !!k; } catch (e) { return false; } };
  const openAssist = (n) => { const sr = hostRoot(); const b = sr && Array.from(sr.querySelectorAll('button')).find(x => /مساعد|assistant/i.test(x.textContent)); if (b) { b.click(); return; } if (n < 12) setTimeout(() => openAssist(n + 1), 400); };
  let done = false;
  const ensureMenu = () => { const E = window.EXT; if (!E || !E.views || !E.views.fsa) return; if (E.menu && !E.menu.some(m => m[0] === 'fsa')) { const i = E.menu.findIndex(m => m[0] === 'fs'); E.menu.splice(i < 0 ? E.menu.length : i + 1, 0, ['fsa', '🤖 المساعد الذكي (جدوى وإدارة)', '🤖 AI assistant (feasibility & management)']); if (window.__render) try { window.__render(); } catch (e) { } } };
  const reg = () => {
    const E = window.EXT; if (!E || !E.views || !E.views.fs || done) return; done = true;
    E.views.fsa = () => E.views.fs(); E.binds.fsa = () => { if (E.binds.fs) E.binds.fs(); setTimeout(() => openAssist(0), 600); };
    if (E.tabs && !E.tabs.some(t => t[0] === 'fsa')) E.tabs.push(['fsa', T('المساعد الذكي', 'AI assistant')]);
    ensureMenu();
    if (window.__render) try { window.__render(); } catch (e) { }
  };
  setInterval(() => {
    reg(); ensureMenu();
    const h = document.getElementById('fs-host'); if (!h) return;
    let b = document.getElementById('fs-keybtn');
    { const sr = hostRoot(); if (sr && !sr.getElementById && !sr.__rhs) { } if (sr && !sr.querySelector('#rh-sty')) { const s = document.createElement('style'); s.id = 'rh-sty'; s.textContent = '.asb{display:none!important}.asp{inset-inline-start:auto!important;inset-inline-end:16px!important}'; sr.appendChild(s); } }
    if (b && b.dataset.k !== (hasKey() ? '1' : '0')) { b.remove(); b = null; }
    if (!b) { b = document.createElement('div'); b.id = 'fs-keybtn'; b.dataset.k = hasKey() ? '1' : '0'; b.style.cssText = 'margin:6px 0;padding:8px 12px;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px'; b.innerHTML = (hasKey() ? '✅ ' + T('مفتاح الذكاء الاصطناعي مُدخل. ', 'AI key is set. ') : T('المساعد يحتاج مفتاح الذكاء الاصطناعي. ', 'The assistant needs the AI key. ')) + '<button class="btn" data-aikey="1">🔑 ' + T('كل المفاتيح', 'All keys') + '</button><br><span class="rh-qk"></span>'; h.parentNode.insertBefore(b, h); }
  }, 1000);
})();

/* floating assistant button on every page */
(function () {
  const T = (a, e) => (window.I18N && I18N.en && I18N.en()) ? e : a;
  if (document.getElementById('ai-fab')) return;
  const st = document.createElement('style'); st.textContent = '#ai-fab{position:fixed;bottom:16px;inset-inline-end:16px;z-index:9;background:#14285a;color:#fff;border:0;border-radius:99px;padding:10px 16px;max-width:180px;max-height:52px;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.3)}#ai-fabm{position:fixed;bottom:62px;inset-inline-end:16px;z-index:9;background:#fff;border:1px solid #c7d2fe;border-radius:10px;padding:6px;display:none;box-shadow:0 2px 12px rgba(0,0,0,.25)}#ai-fabm button{display:block;width:100%;text-align:start;margin:2px 0;padding:8px 12px;border:0;background:#eef2ff;border-radius:8px;font:inherit;cursor:pointer}#toast{bottom:70px}body{padding-bottom:76px}.asb{display:none!important}.asp{inset-inline-start:auto!important;inset-inline-end:16px!important}@media(max-width:700px){#ai-fab{width:48px!important;height:48px!important;max-width:48px!important;max-height:48px!important;padding:0!important;font-size:22px!important;border-radius:50%!important;display:flex;align-items:center;justify-content:center}body{padding-bottom:64px}}@media print{#ai-fab,#ai-fabm{display:none!important}}';
  document.head.appendChild(st);
  const b = document.createElement('button'); b.id = 'ai-fab'; b.type = 'button'; const m = document.createElement('div'); m.id = 'ai-fabm';
  const draw = () => { b.textContent = innerWidth < 700 ? '🤖' : '🤖 ' + T('المساعد الذكي', 'AI assistant'); m.innerHTML = '<button data-go="fsa">' + T('🤖 مساعد الدراسة والإدارة', '🤖 Study & management assistant') + '</button><button data-go="ai">' + T('🧾 مساعد القيود والتقارير', '🧾 Journal & reports assistant') + '</button>'; };
  draw(); document.body.appendChild(b); document.body.appendChild(m);
  // keep the button off every control: try several spots and take the first with no overlap
  const SEL = 'button,a,input,select,textarea,summary,[role=button],[data-go],.b';
  const hits = () => { const r = b.getBoundingClientRect(); let n = 0; document.querySelectorAll(SEL).forEach(x => { if (x === b || m.contains(x)) return; const q = x.getBoundingClientRect(); if (q.width < 4 || q.height < 4) return; if (q.bottom < 0 || q.top > innerHeight) return; const cs = getComputedStyle(x); if (cs.visibility === 'hidden' || cs.display === 'none') return; if (!(r.right < q.left || r.left > q.right || r.bottom < q.top || r.top > q.bottom)) n++; }); return n; };
  const put = p => { ['top', 'bottom', 'right', 'transform', 'insetInlineEnd', 'insetInlineStart'].forEach(k => { b.style[k] = ''; }); b.style.left = Math.max(8, Math.min(innerWidth - (b.offsetWidth || 48) - 8, p.l)) + 'px'; b.style.top = Math.max(70, Math.min(innerHeight - (b.offsetHeight || 40) - 8, p.t)) + 'px'; b.style.maxWidth = 'calc(100vw - 16px)'; };
  const cands = () => { const W = innerWidth, H = innerHeight, bw = b.offsetWidth || 160, bh = b.offsetHeight || 40, L = []; const ys = []; for (let y = H - bh - 16; y > 70; y -= 36) ys.push(y); const xs = [W - bw - 16, 16, Math.round((W - bw) / 2), Math.round(W * 0.25), Math.round(W * 0.75 - bw)]; ys.forEach((y, k) => { if (k < 1) xs.forEach(x => L.push({ l: x, t: y })); else { L.push({ l: W - bw - 8, t: y }); L.push({ l: 8, t: y }); } }); return L; };
  const place = () => { if (m.style.display === 'block') return; const full = b.dataset.full || (b.dataset.full = b.textContent); let best = null, bn = 1e9; for (const mode of (innerWidth < 700 ? [1] : [0, 1])) { b.textContent = mode ? '🤖' : full; for (const p of cands()) { put(p); const n = hits(); if (n < bn) { bn = n; best = p; } if (!n) break; } if (!bn) break; } put(best); b.style.pointerEvents = bn ? 'none' : ''; b.style.opacity = bn ? '.3' : ''; b.title = bn ? 'المساعد الذكي: متاح من تبويب المساعد (الزر يتوارى فوق أزرار الصفحة)' : ''; };
  let tm = 0; const sched = () => { clearTimeout(tm); tm = setTimeout(place, 120); };
  addEventListener('scroll', sched, { passive: true }); addEventListener('resize', sched); setInterval(place, 900); setTimeout(place, 200);
  b.onclick = () => { draw(); b.dataset.full = ''; const open = m.style.display !== 'block'; if (open) { const r = b.getBoundingClientRect(); m.style.bottom = 'auto'; m.style.top = Math.max(8, r.top - 100) + 'px'; m.style.insetInlineEnd = 'auto'; m.style.left = Math.max(8, Math.min(innerWidth - 240, r.left)) + 'px'; } m.style.display = open ? 'block' : 'none'; };
  m.onclick = e => { const g = e.target.closest('[data-go]'); if (!g) return; m.style.display = 'none'; try { window.__S.tab = g.dataset.go; window.__render(); window.scrollTo(0, 0); } catch (er) { } };
})();
