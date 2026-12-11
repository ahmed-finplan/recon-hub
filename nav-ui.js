/* nav-ui.js - grouped main menu (Financial / Accounts / Reports / Settings), one Reports page, Settings shortcuts */
(function () {
  'use strict';
  const E = window.EXT, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const go = d => { const S = window.__S; if (d.indexOf('full:') === 0) { S.tab = 'full'; if (window.__FULLV) window.__FULLV.v = d.split(':')[1]; } else if (d.indexOf(':') > 0) { S.tab = d.split(':')[0]; if (window.__ACCT) window.__ACCT.sub = d.split(':')[1]; } else S.tab = d; window.__render(); window.scrollTo(0, 0); }; window.__RHGO = go;
  const REP = [
    ['guide2', '📊', 'التحليل المالي', 'Financial analysis'],
    ['notes', '🔎', 'تقارير Audit — مراجعة القيود والملاحظات', 'Audit reports — entry review & notes'],
    ['full:owner', '👑', 'تقرير صاحب رأس المال', 'Owner report'],
    ['full:acct', '🧮', 'التقرير الشامل للمحاسب', 'Accountant comprehensive report'],
    ['full', '📘', 'التقرير الشامل (قوائم + مشاريع + مصروفات + عهد + شركاء)', 'Comprehensive report (statements + projects + expenses + custodies + partners)'],
    ['expr', '🧾', 'تقرير المصروفات (ملوّن + لوحة)', 'Expenses report (colored + dashboard)'],
    ['notes', '🔎', 'تقرير الملاحظات (تكرارات مشتبه بها)', 'Review report (suspected repeats)'],
    ['fu', '📌', 'المتابعة والملاحظات والمشاكل (إهلاك، مقدم، مستحق، عهد)', 'Follow-up and issues (depreciation, prepaid, accrued, custodies)'],
    ['inv', '📦', 'تقرير المخزون (رصيد، دوران، راكد، جرد)', 'Inventory report (balance, turnover, dead stock, count)'],
    ['isup', '🏭', 'الموردين والأسعار (أكتر مورد، متوسط سعر كل صنف، مقارنة)', 'Suppliers and prices (top supplier, avg price per item, comparison)'],
    ['cfs', '💵', 'قائمة التدفقات النقدية (من أين دخل النقد وفين راح)', 'Cash flow statement (indirect)'],
    ['mig', '🔁', 'ترحيل بين البرامج (ربط الحسابات، مطابقة ميزان المراجعة، تصدير)', 'Migration between programs (account mapping, trial balance tie-out, export)'],
    ['staff', '👥', 'نشاط الموظفين (مين سجّل إيه ومتى، ساعات تقديرية)', 'Employee activity (who recorded what and when)'],
    ['acct:cls', '📊', 'المركز المالي وقائمة الدخل', 'Balance sheet & income statement'],
    ['acct:tb', '⚖️', 'ميزان المراجعة', 'Trial balance'],
    ['pinc', '⭐', 'كشف حساب العميل', 'Customer statement'],
    ['pins', '⭐', 'كشف حساب المورد', 'Supplier statement'],
    ['acs', '🏦', 'كشف حساب (بنك، نقدية، عهد...)', 'Account statement (bank, cash, custody...)'],
    ['pincc', '⭐', 'مراكز التكلفة', 'Cost centers'],
    ['projd', '📈', 'ربحية المشروع / العميل', 'Project / customer profitability'],
    ['coll', '💰', 'التحصيل والمستخلصات (مدفوع / جزئي / غير مدفوع)', 'Billing & collections (paid / partly / unpaid)'],
    ['pinct', '📑', 'العقود', 'Contracts'],
    ['sales', '📈', 'تحليل المبيعات', 'Sales analysis'],
    ['tbc', '⚖️', 'مقارنة ميزان دفترة بالقيود', 'Daftra trial balance vs journals'],
    ['acct', '📒', 'كل تقارير المحاسبة', 'All accounting reports']];
  const SET = [
    ['conn', '☁', 'الربط مع دفترة وسحب البيانات', 'Daftra connection & data pull'],
    ['settings', '🔑', 'كل الإعدادات والمفاتيح (صفحة واحدة)', 'All settings & keys (one page)'],
    ['pbi3', '🔌', 'Power BI', 'Power BI'],
    ['guides', '📘', 'دليل الربط والبرامج', 'Linking & software guide']];
  const grid = (L) => '<div class="homegrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">' + L.map(x => '<button class="btn" data-go="' + x[0] + '" style="text-align:start;padding:14px;font-size:15px">' + x[1] + ' ' + T(x[2], x[3]) + '</button>').join('') + '</div>';
  const bindGo = () => document.querySelectorAll('#view [data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  E.views.reports = () => '<div class="card"><h3>' + T('📑 التقارير', '📑 Reports') + '</h3><p class="muted">' + T('كل التقارير في قائمة واحدة. اختر التقرير.', 'All reports in one list. Pick a report.') + '</p>' + grid(REP) + '</div>';
  E.binds.reports = bindGo;
  // magnifier next to the menu button: opens a search panel under it in the sidebar area (results stay there)
  const css = document.createElement('style'); css.textContent = '#srchbtn{position:absolute;top:12px;left:232px;background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:99px;padding:6px 12px;font:inherit;cursor:pointer}[dir=ltr] #srchbtn{left:auto;right:246px}#gspanel{position:fixed;top:64px;inset-inline-start:0;width:250px;max-height:calc(100vh - 64px);overflow-y:auto;background:#16306b;padding:10px 8px;z-index:6;display:none;box-shadow:-2px 0 12px rgba(0,0,0,.25);color:#fff}#gspanel.open{display:block}#gspanel #gsbar{padding:0!important}#gspanel #gs{width:100%!important;max-width:none!important;box-sizing:border-box}#gspanel #gsr{position:static!important;max-width:100%!important;width:auto!important;display:none;margin-top:8px;background:#fff;color:#111;border-radius:8px;max-height:none}@media(max-width:899px){#srchbtn{left:auto;inset-inline-end:120px;top:auto;bottom:8px}}@media print{#srchbtn,#gspanel{display:none!important}}';
  document.head.appendChild(css);
  const sb0 = document.createElement('button'); sb0.id = 'srchbtn'; sb0.textContent = '🔍'; sb0.title = 'Search everything / بحث في كل شيء'; sb0.setAttribute('aria-label', 'search');
  const pan = document.createElement('div'); pan.id = 'gspanel';
  const hd = document.querySelector('header'); if (hd) hd.appendChild(sb0); document.body.appendChild(pan);
  sb0.onclick = () => { const o = pan.classList.toggle('open'); if (o) { const i = document.getElementById('gs'); if (i) i.focus(); } };
  const mt = setInterval(() => { const b = document.getElementById('gsbar'); if (b) { pan.appendChild(b); clearInterval(mt); } }, 150);
  E.tabs.push(['reports', T('📑 التقارير', '📑 Reports')]);
  const sv = E.views.settings, sb = E.binds.settings;
  E.views.settings = () => '<div class="card"><h3>' + T('⚙ الإعدادات والربط', '⚙ Settings & connections') + '</h3><p class="muted">' + T('الربط مع دفترة، مفاتيح المساعد الذكي، Power BI وباقي الأدوات.', 'Daftra connection, AI assistant keys, Power BI and other tools.') + '</p>' + grid(SET) + '</div>' + (sv ? sv() : '');
  E.binds.settings = () => { bindGo(); if (sb) sb(); };
  E.menu = [['home', '🏠 الرئيسية', '🏠 Home'],
    ['guide2', '📊 التحليل المالي', '📊 Financial analysis'],
    ['notes', '🔎 تقارير Audit — مراجعة القيود والملاحظات', '🔎 Audit reports — entry review & notes'],
    ['full:owner', '👑 تقرير صاحب رأس المال', '👑 Owner report'],
    ['full:acct', '🧮 التقرير الشامل للمحاسب', '🧮 Accountant comprehensive report'],
    ['ai', '🤖 المساعد الذكي', '🤖 AI assistant'],
    ['#', 'المالية', 'Financial'],
    ['pindb', '📊 لوحة التحكم', '📊 Dashboard'],
    ['coll', '💰 التحصيل والمستخلصات', '💰 Billing & collections'],
    ['projd', '📈 ربحية المشروع / العميل', '📈 Project / customer profitability'],
    ['pinct', '📑 العقود', '📑 Contracts'],
    ['sales', '📈 تحليل المبيعات', '📈 Sales analysis'],
    ['#', 'الحسابات', 'Accounts'],
    ['acs', '🏦 كشف حساب (بنك، نقدية، عهد...)', '🏦 Account statement'],
    ['recon', '🏦 مطابقة الحسابات', '🏦 Account reconciliation'],
    ['merge', '🔗 ربط بين الملفات', '🔗 Link files'],
    ['tbc', '⚖️ مقارنة ميزان دفترة بالقيود', '⚖️ Daftra TB vs journals'],
    ['#', 'التقارير', 'Reports'],
    ['full', '📘 التقرير الشامل', '📘 Comprehensive report'],
    ['expr', '🧾 تقرير المصروفات', '🧾 Expenses report'],
    ['notes', '🔎 تقرير الملاحظات', '🔎 Review report'],
    ['fu', '📌 المتابعة والمشاكل', '📌 Follow-up and issues'],
    ['inv', '📦 تقرير المخزون', '📦 Inventory report'],
    ['isup', '🏭 الموردين والأسعار', '🏭 Suppliers and prices'],
    ['cfs', '💵 التدفقات النقدية', '💵 Cash flow'],
    ['lossb', '📉 جسر الخسارة', '📉 Loss bridge'],
    ['integ', '🧪 اختبارات السلامة', '🧪 Integrity tests'],
    ['assum', '📋 ورقة الافتراضات', '📋 Assumptions sheet'],
    ['mig', '🔁 ترحيل بين البرامج', '🔁 Migration'],
    ['dfp', '🚀 نقل مباشر إلى دفترة', '🚀 Direct transfer to Daftra'],
    ['qyd', '⬆ إرسال القيود إلى قيود', '⬆ Send to Qoyod'],
    ['staff', '👥 نشاط الموظفين', '👥 Employee activity'],
    ['reports', '📑 كل التقارير', '📑 All reports'],
    ['#', 'أدوات', 'Tools'],
    ['imp', '📥 استيراد إكسيل عام', '📥 General Excel import'],
    ['invread', '🧾 قراءة الفواتير وتحليلها', '🧾 Invoice reader'],
    ['fs', '📐 دراسة جدوى', '📐 Feasibility study'],
    ['#', 'الإعدادات', 'Settings'],
    ['div', '🏢 فصل الأنشطة (دعاية / تكييفات / مقاولات)', '🏢 Division split'],
    ['dep', '📉 جدول الإهلاك (إيضاح)', '📉 Depreciation schedule'],
    ['act', '🧊 ميزانية مصغرة لنشاط', '🧊 Activity mini balance sheet'],
    ['guide', '📖 دليل المستخدم', '📖 User guide'],
    ['guide2', '📚 دليل التحليل المالي وشرح الأدوات', '📚 Financial analysis & tool guide'],
    ['settings', '⚙ الإعدادات والربط', '⚙ Settings & connections']];
})();
