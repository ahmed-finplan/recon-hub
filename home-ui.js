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
    h += '<div class="homegrid" style="margin-bottom:12px">' + [['pinc', '👥', 'كشف حساب العميل', 'Customer statement'], ['pins', '🏭', 'كشف حساب المورد', 'Supplier statement'], ['pincc', '🏷️', 'مراكز التكلفة (مربوطة بالعملاء)', 'Cost centers (linked to customers)'], ['pinct', '📑', 'العقود', 'Contracts'], ['pindb', '📊', 'لوحة التحكم (Dashboard)', 'Dashboard']].map(p => '<button class="homebtn" data-pin="' + p[0] + '" style="border:3px solid #2563eb;font-weight:700"><span>' + p[1] + '</span>⭐ ' + T(p[2], p[3]) + '</button>').join('') + '</div>' + '<div class="homegrid">' + R.map((r, i) => '<button class="homebtn" data-hb="' + i + '"><span>' + r[2] + '</span>' + T(r[3], r[4]) + '</button>').join('') + '</div>';
    h += '<div class="card"><small class="hint">' + T('أدوات إضافية: ', 'More tools: ') + [['files', 'الملفات', 'Files'], ['cmp', 'فروقات التقارير', 'Report differences'], ['sup', 'الموردين ومراكز التكلفة', 'Suppliers & cost centers'], ['merge', 'دمج الملفات', 'Merge files'], ['alink', 'الربط التلقائي', 'Auto-link'], ['feas', 'دراسات الجدوى', 'Feasibility'], ['guides', 'أدلة الربط', 'Guides']].map(m => '<a href="#" data-mt="' + m[0] + '">' + T(m[1], m[2]) + '</a>').join(' · ') + '</small></div>';
    return h;
  }
  function go(tab, sub) { const S = H().S; if (sub) window.__ACCT.sub = sub; S.tab = tab; window.__render(); window.scrollTo(0, 0); }
  function bind() {
    document.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => go(b.dataset.pin));
    document.querySelectorAll('[data-hb]').forEach(b => b.onclick = () => { const r = R[+b.dataset.hb]; go(r[0], r[1]); });
    document.querySelectorAll('[data-mt]').forEach(a => a.onclick = e => { e.preventDefault(); go(a.dataset.mt); });
    document.getElementById('hm-up').onclick = () => { const d = document.querySelector('#databar details'); if (d) d.open = true; const z = document.getElementById('gdrop'); if (z) { z.scrollIntoView({ behavior: 'smooth', block: 'center' }); z.click(); } };
    document.getElementById('hm-api').onclick = () => go('conn');
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['home', 'الرئيسية: التقارير']); EXT.views.home = view; EXT.binds.home = bind;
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
    ['pbi3', '🔌 Power BI', '🔌 Power BI'],
    ['settings', '⚙ الإعدادات', '⚙ Settings']];
})();
