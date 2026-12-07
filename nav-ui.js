/* nav-ui.js - grouped main menu (Financial / Accounts / Reports / Settings), one Reports page, Settings shortcuts */
(function () {
  'use strict';
  const E = window.EXT, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const go = d => { const S = window.__S; if (d.indexOf(':') > 0) { S.tab = d.split(':')[0]; if (window.__ACCT) window.__ACCT.sub = d.split(':')[1]; } else S.tab = d; window.__render(); window.scrollTo(0, 0); };
  const REP = [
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
    ['ai', '🤖', 'المساعد الذكي ومفاتيحه (Gemini / Groq ...)', 'AI assistant & its keys (Gemini / Groq ...)'],
    ['pbi3', '🔌', 'Power BI', 'Power BI'],
    ['guides', '📘', 'دليل الربط والبرامج', 'Linking & software guide']];
  const grid = (L) => '<div class="homegrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">' + L.map(x => '<button class="btn" data-go="' + x[0] + '" style="text-align:start;padding:14px;font-size:15px">' + x[1] + ' ' + T(x[2], x[3]) + '</button>').join('') + '</div>';
  const bindGo = () => document.querySelectorAll('#view [data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  E.views.reports = () => '<div class="card"><h3>' + T('📑 التقارير', '📑 Reports') + '</h3><p class="muted">' + T('كل التقارير في قائمة واحدة. اختر التقرير.', 'All reports in one list. Pick a report.') + '</p>' + grid(REP) + '</div>';
  E.binds.reports = bindGo;
  E.views.gsearch = () => '<div class="card"><h3>' + T('🔍 بحث في كل شيء', '🔍 Search everything') + '</h3><p class="muted">' + T('اكتب في خانة البحث بالأعلى: عميل، مورد، حساب، مشروع أو رقم قيد. أظهرها لك الآن.', 'Type in the search box at the top: customer, supplier, account, project or entry number.') + '</p></div>';
  E.binds.gsearch = () => { window.scrollTo(0, 0); const i = document.getElementById('gs'); if (i) { i.focus(); i.style.outline = '3px solid #f5a623'; setTimeout(() => { i.style.outline = ''; }, 2500); } };
  E.tabs.push(['gsearch', '🔍']);
  E.tabs.push(['reports', T('📑 التقارير', '📑 Reports')]);
  const sv = E.views.settings, sb = E.binds.settings;
  E.views.settings = () => '<div class="card"><h3>' + T('⚙ الإعدادات والربط', '⚙ Settings & connections') + '</h3><p class="muted">' + T('الربط مع دفترة، مفاتيح المساعد الذكي، Power BI وباقي الأدوات.', 'Daftra connection, AI assistant keys, Power BI and other tools.') + '</p>' + grid(SET) + '</div>' + (sv ? sv() : '');
  E.binds.settings = () => { bindGo(); if (sb) sb(); };
  E.menu = [['home', '🏠 الرئيسية', '🏠 Home'],
    ['gsearch', '🔍 بحث في كل شيء', '🔍 Search everything'],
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
    ['reports', '📑 كل التقارير', '📑 All reports'],
    ['#', 'الإعدادات', 'Settings'],
    ['settings', '⚙ الإعدادات والربط', '⚙ Settings & connections']];
})();
