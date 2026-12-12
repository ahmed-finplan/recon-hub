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
    ['cmp2', '⚖️', 'تقارير المقارنات (Daftra + سنة بسنة)', 'Comparison reports (Daftra + year by year)'],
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

  // ---- تقارير المقارنات: Daftra comparison + balance sheet / income year by year (1/2/3 years)
  window.__CMP = window.__CMP || { n: 3 };
  const cmpNum = v => { const n = +String(v === null || v === undefined ? '' : v).replace(/[,\s]/g, ''); return isNaN(n) ? 0 : n; };
  const cmpNorm = c => String(c || '').trim().replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
  function cmpBuild(ds, nYears) {
    ds = ds || [];
    const tbFiles = ds.filter(d => /trial-balance/i.test(d.name || ''));
    const byYear = {};
    tbFiles.forEach(d => { const yr = (d.name.match(/-(20\d\d)\.csv$/i) || [])[1]; if (!yr) return; const hx = res => d.headers.findIndex(h => res.some(re => re.test(String(h).trim())));
      const iC = hx([/^الكود$/, /^كود الحساب$/]), iN = hx([/^الاسم$/, /^اسم الحساب$/]), iDr = hx([/^ختامي مدين$/, /^مدين$/]), iCr = hx([/^ختامي دائن$/, /^دائن$/]), iMDr = hx([/^حركة مدين$/, /^مدين الفترة$/]), iMCr = hx([/^حركة دائن$/, /^دائن الفترة$/]);
      if (iC < 0 || iDr < 0) return;
      const raw = d.rows.map(r => ({ code: cmpNorm(r[iC]), name: String(iN >= 0 ? r[iN] || '' : ''), dr: cmpNum(r[iDr]), cr: iCr >= 0 ? cmpNum(r[iCr]) : 0, mdr: iMDr >= 0 ? cmpNum(r[iMDr]) : 0, mcr: iMCr >= 0 ? cmpNum(r[iMCr]) : 0, hasMv: iMDr >= 0 })).filter(r => r.code);
      const codes = raw.map(r => r.code); byYear[yr] = raw.filter(r => !codes.some(c => c !== r.code && c.startsWith(r.code))); });
    let years = Object.keys(byYear).sort();
    if (!years.length) return { years: [], bs: [], is: [] };
    years = years.slice(-Math.max(1, Math.min(3, nYears || 3)));
    const val = (r, mv) => { if (!r) return 0; const dr = mv && r.hasMv ? r.mdr : r.dr, cr = mv && r.hasMv ? r.mcr : r.cr;
      if (mv && r.hasMv && Math.abs(dr - cr) < 0.5 && Math.max(dr, cr) > 0.5 && /^[456]/.test(r.code)) return /^4/.test(r.code) ? cr : dr; // closed year: pre-closing gross side, closing is opposite
      return /^[234]/.test(r.code) ? cr - dr : dr - cr; };
    const mk = (defs, mv) => defs.map(([g, title]) => {
      const acc = {};
      years.forEach(y => (byYear[y] || []).filter(r => r.code[0] === g).forEach(r => { (acc[r.code] = acc[r.code] || { code: r.code, name: r.name, vals: {} }).vals[y] = val(r, mv); if (r.name) acc[r.code].name = r.name; }));
      const rows = Object.values(acc).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
      const totals = {}; years.forEach(y => totals[y] = rows.reduce((a, r) => a + (r.vals[y] || 0), 0));
      return { g, title, rows, totals };
    });
    return { years, bs: mk([['1', 'الأصول'], ['2', 'الخصوم'], ['3', 'حقوق الملكية']], false), is: mk([['4', 'الإيرادات'], ['5', 'المصروفات'], ['6', 'مصروفات أخرى']], true) };
  }
  window.__CMPBUILD = cmpBuild;
  function cmpTable(title, groups, years) {
    const fmt = window.__H.fmt, esc2 = window.__H.esc, curY = String(new Date().getFullYear());
    const yLbl = y => y + (y === curY ? ' حتى تاريخه' : '');
    const diffOf = vals => { if (years.length < 2) return { d: null, p: null, txt: 'سنة واحدة: لا مقارنة' }; const a = vals[years[years.length - 2]] || 0, b = vals[years[years.length - 1]] || 0, d = b - a; const p = a ? d / Math.abs(a) * 100 : null;
      const txt = Math.abs(d) < 0.5 ? 'ثابت تقريبًا' : (d > 0 ? 'زاد ' : 'نقص ') + fmt(Math.abs(d)) + (p === null ? ' (من صفر)' : ' (' + Math.abs(p).toFixed(1) + '٪)'); return { d, p, txt }; };
    let h = '<div class="card"><h3>' + title + '</h3><div style="overflow:auto"><table class="t"><thead><tr><th>البند</th>' + years.map(y => '<th>' + yLbl(y) + '</th>').join('') + (years.length > 1 ? '<th>الفرق</th><th>نسبة التغير</th><th>التفسير</th>' : '<th>التفسير</th>') + '</tr></thead><tbody>';
    groups.forEach(gr => {
      h += '<tr class="hd"><td colspan="' + (years.length + 4) + '">' + gr.title + '</td></tr>';
      gr.rows.forEach(r => { const df = diffOf(r.vals); h += '<tr><td>' + esc2(r.code + ' ' + r.name) + '</td>' + years.map(y => '<td class="n">' + fmt(r.vals[y] || 0) + '</td>').join('') + (years.length > 1 ? '<td class="n">' + fmt(df.d) + '</td><td class="n">' + (df.p === null ? '—' : df.p.toFixed(1) + '٪') + '</td>' : '') + '<td>' + df.txt + '</td></tr>'; });
      const df = diffOf(gr.totals);
      h += '<tr class="tot big"><td>إجمالي ' + gr.title + '</td>' + years.map(y => '<td class="n">' + fmt(gr.totals[y] || 0) + '</td>').join('') + (years.length > 1 ? '<td class="n">' + fmt(df.d) + '</td><td class="n">' + (df.p === null ? '—' : df.p.toFixed(1) + '٪') + '</td>' : '') + '<td>' + df.txt + '</td></tr>';
    });
    return h + '</tbody></table></div></div>';
  }
  E.views.cmp2 = () => {
    const n = window.__CMP.n || 3, D = cmpBuild((window.__H.S && window.__H.S.ds) || [], n);
    let h = '<div class="card"><h3>⚖️ تقارير المقارنات</h3><div class="hint">مقارنة مع تقرير Daftra، وميزانية وقائمة دخل سنة بسنة من ميزان مراجعة السنين السابقة. اختر عدد السنين:</div>' +
      '<div class="row" style="margin:10px 0">' + [[1, 'سنة واحدة'], [2, 'سنتين'], [3, '3 سنين']].map(x => '<button class="btn' + (n === x[0] ? ' big' : '') + '" data-cmpn="' + x[0] + '"' + (n === x[0] ? ' style="background:#b45309;color:#fff;font-weight:800"' : '') + '>' + x[1] + '</button>').join(' ') + '</div>' +
      '<div class="row"><button class="btn" data-go="acct:cls">⚖️ مقارنة مع تقرير Daftra (ميزانية وقائمة دخل سطرًا بسطر)</button> <button class="btn" data-go="guide2">📊 مقارنة 2025 و2026 في التحليل المالي</button> <button class="btn" data-go="tbc">⚖️ مقارنة ميزان دفترة بالقيود</button></div></div>';
    if (!D.years.length) return h + '<div class="card">لا توجد موازين سنين سابقة محمّلة بعد. اسحب من دفترة مع اختيار سنين الميزان (2024 و2025 والسنة الحالية) وستظهر الميزانية وقائمة الدخل سنة بسنة هنا.</div>';
    h += '<div class="hint">السنين المعروضة: ' + D.years.join(' · ') + ' (الأخيرة حتى تاريخه). دوس على أي بند في مقارنة Daftra لتشوف قيوده.</div>';
    h += cmpTable('الميزانية سنة بسنة (أرصدة ختامية كل سنة)', D.bs, D.years);
    h += cmpTable('قائمة الدخل سنة بسنة (حركة كل سنة)', D.is, D.years);
    { const g4=(D.is.find(x=>x.g==='4')||{}).totals||{}, g5=(D.is.find(x=>x.g==='5')||{}).totals||{}, g6=(D.is.find(x=>x.g==='6')||{}).totals||{};
      const op={}, nt={}; D.years.forEach(y=>{ op[y]=(g4[y]||0)-(g5[y]||0); nt[y]=op[y]-(g6[y]||0); });
      h += cmpTable('النتيجة سنة بسنة', [{g:'op',title:'الربح / (الخسارة) من التشغيل (إيرادات − مصروفات تشغيلية)',rows:[],totals:op},{g:'nt',title:'صافي الربح / (الخسارة) (بعد المصروفات الأخرى)',rows:[],totals:nt}], D.years);
      if (D.years.every(y=>Math.abs(g6[y]||0)<0.005)) h += '<div class="hint">مفيش مصروفات أخرى في السنين المعروضة، فالربح/الخسارة من التشغيل = صافي الربح/الخسارة.</div>'; }
    return h;
  };
  E.binds.cmp2 = () => { bindGo(); document.querySelectorAll('[data-cmpn]').forEach(b => b.onclick = () => { window.__CMP.n = +b.dataset.cmpn; window.__render(); }); };

  E.tabs.push(['cmp2', '⚖️ تقارير المقارنات']);
  E.tabs.push(['reports', T('📑 التقارير', '📑 Reports')]);
  const sv = E.views.settings, sb = E.binds.settings;
  E.views.settings = () => '<div class="card"><h3>' + T('⚙ الإعدادات والربط', '⚙ Settings & connections') + '</h3><p class="muted">' + T('الربط مع دفترة، مفاتيح المساعد الذكي، Power BI وباقي الأدوات.', 'Daftra connection, AI assistant keys, Power BI and other tools.') + '</p>' + grid(SET) + '</div>' + (sv ? sv() : '');
  E.binds.settings = () => { bindGo(); if (sb) sb(); };
  E.menu = [['#', 'نظرة عامة', 'Overview'],
    ['home', '🏠 الرئيسية', '🏠 Home'],
    ['pindb', '📊 لوحة التحكم', '📊 Dashboard'],
    ['full:owner', '👑 تقرير صاحب رأس المال', '👑 Owner report'],
    ['full:acct', '🧮 التقرير الشامل للمحاسب', '🧮 Accountant report'],
    ['reports', '📑 كل التقارير', '📑 All reports'],
    ['#', 'التقارير المالية', 'Financial reports'],
    ['acct:cls', '📊 الميزانية وقائمة الدخل', '📊 Balance sheet & income'],
    ['acct:bs', '🏦 الميزانية', '🏦 Balance sheet'],
    ['acct:is', '🧾 قائمة الدخل', '🧾 Income statement'],
    ['acct:tb', '⚖️ ميزان المراجعة', '⚖️ Trial balance'],
    ['cmp2', '⚖️ تقارير المقارنات', '⚖️ Comparison reports'],
    ['cfs', '💵 التدفقات النقدية', '💵 Cash flow'],
    ['expr', '🧾 تقرير المصروفات', '🧾 Expenses report'],
    ['full', '📘 التقرير الشامل', '📘 Comprehensive report'],
    ['acct', '📒 كل تقارير المحاسبة', '📒 All accounting reports'],
    ['#', 'الضريبة والزكاة', 'Tax & zakat'],
    ['acct:tax', '🧾 الضريبة والزكاة', '🧾 Tax & zakat'],
    ['#', 'المراجعة والتدقيق', 'Review & audit'],
    ['notes', '🔎 تقرير المراجعة والملاحظات', '🔎 Audit & review notes'],
    ['fu', '📌 المتابعة والمشاكل', '📌 Follow-up & issues'],
    ['integ', '🧪 اختبارات السلامة', '🧪 Integrity tests'],
    ['tbc', '⚖️ مقارنة ميزان دفترة بالقيود', '⚖️ Daftra TB vs journals'],
    ['recon', '🏦 مطابقة الحسابات', '🏦 Account reconciliation'],
    ['#', 'التحليل المالي', 'Financial analysis'],
    ['guide2', '📊 التحليل المالي', '📊 Financial analysis'],
    ['sales', '📈 تحليل المبيعات', '📈 Sales analysis'],
    ['inv', '📦 تقرير المخزون', '📦 Inventory report'],
    ['isup', '🏭 الموردون والأسعار', '🏭 Suppliers & prices'],
    ['lossb', '📉 جسر الخسارة', '📉 Loss bridge'],
    ['assum', '📋 ورقة الافتراضات', '📋 Assumptions'],
    ['#', 'المشاريع والعقود', 'Projects & contracts'],
    ['projd', '📈 ربحية المشروع والعميل', '📈 Project & customer profit'],
    ['pinct', '📑 العقود', '📑 Contracts'],
    ['coll', '💰 التحصيل والمستخلصات', '💰 Billing & collections'],
    ['acs', '🏦 كشف حساب', '🏦 Account statement'],
    ['#', 'الأدوات', 'Tools'],
    ['ai', '🤖 المساعد الذكي', '🤖 AI assistant'],
    ['imp', '📥 استيراد إكسيل', '📥 Excel import'],
    ['invread', '🧾 قراءة الفواتير', '🧾 Invoice reader'],
    ['fs', '📐 دراسة جدوى', '📐 Feasibility study'],
    ['loans', '🏦 القروض', '🏦 Loans'],
    ['merge', '🔗 ربط بين الملفات', '🔗 Link files'],
    ['mig', '🔁 ترحيل بين البرامج', '🔁 Migration'],
    ['dfp', '🚀 نقل إلى دفترة', '🚀 Transfer to Daftra'],
    ['qyd', '⬆ إرسال إلى قيود', '⬆ Send to Qoyod'],
    ['staff', '👥 نشاط الموظفين', '👥 Employee activity'],
    ['#', 'الإعدادات', 'Settings'],
    ['div', '🏢 فصل الأنشطة', '🏢 Division split'],
    ['dep', '📉 جدول الإهلاك', '📉 Depreciation'],
    ['act', '🧊 ميزانية نشاط', '🧊 Activity balance sheet'],
    ['guide', '📖 دليل المستخدم', '📖 User guide'],
    ['settings', '⚙ الإعدادات والربط', '⚙ Settings & connections']];
})();
