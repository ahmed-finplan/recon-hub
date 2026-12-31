/* nav-ui.js - grouped main menu (Financial / Accounts / Reports / Settings), one Reports page, Settings shortcuts */
(function () {
  'use strict';
  const E = window.EXT, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const go = d => { const S = window.__S; if (d.indexOf('full:') === 0) { S.tab = 'full'; if (window.__FULLV) window.__FULLV.v = d.split(':')[1]; } else if (d.indexOf(':') > 0) { S.tab = d.split(':')[0]; if (window.__ACCT) window.__ACCT.sub = d.split(':')[1]; } else S.tab = d; window.__render(); window.scrollTo(0, 0); }; window.__RHGO = go;
  const REP = [
    ['guide2', '📊', 'التحليل المالي', 'Financial analysis'],
    ['explainall', '📖', 'شرح كل الأدوات — صفحة واحدة', 'All tools explained — one page'],
    ['learn', '🎓', 'التدريب والشرح', 'Training & explanation'],
    ['training', '📝', 'صفحات التدريب والأسئلة', 'Training pages & questions'],
    ['ifrs16', '🏢', 'معيار الإيجار IFRS 16 — حالات كاملة', 'IFRS 16 leases — complete cases'],
    ['tvm', '⏳', 'PV وFV وNPV والخصم الضمني', 'PV, FV, NPV & implicit rate'],
    ['valuation', '💎', 'التقييم Valuation + تقرير DuckDB الشهري', 'Valuation + DuckDB monthly report'],
    ['ccc', '🔄', 'دورة تحويل النقدية CCC', 'Cash conversion cycle CCC'],
    ['export129', '⬇', 'التصدير Excel بالمعادلات/PDF/PowerPoint/Power BI', 'Export Excel formulas/PDF/PowerPoint/Power BI'],
    ['suggest129', '🧾', 'اقتراحات إهلاك/مقدم/مستحق/تسويات (اقتراح فقط)', 'Depreciation/prepaid/accrued suggestions (only)'],
    ['custody129', '🔗', 'رابط العهدة ورفع الفاتورة والتحقق الضريبي', 'Custody link, invoice upload & VAT check'],
    ['auto', '⚡', 'أتمتة الفواتير والتحليل (متأخرات، تذكيرات، توقّع)', 'Invoice automation & analysis (overdue, reminders, forecast)'],
    ['recur', '🔁', 'المصروفات المتكررة والاشتراكات (كشف من القيود + الاستحقاق الجاي + آخر أدوات GitHub)', 'Recurring expenses & subscriptions (detected from journals + next due + latest GitHub tools)'],
    ['duckchart', '🦆', 'SQL سريع ورسوم متقدمة DuckDB + ECharts (تحميل عند الحاجة بس)', 'Fast SQL & advanced charts DuckDB + ECharts (load on demand only)'],
    ['invaudit', '🕵️', 'مراجعة الفواتير والعهد (تكرار، مرفق، تأخير تسجيل، تعبئات واستهلاك)', 'Invoice, custody & fuel watch (duplicates, attachments, recording lag, fills & consumption)'],
    ['verify', '✅', 'مدقق الأرقام والشذوذ والملخص (كل رقم بمصدره وحسابه)', 'Figure verifier, anomalies & brief (every figure sourced)'],
    ['notes', '🔎', 'تقارير Audit — مراجعة القيود والشركةحظات', 'Audit reports — entry review & notes'],
    ['full:owner', '👑', 'تقرير صاحب رأس المال', 'Owner report'],
    ['full:acct', '🧮', 'التقرير الشامل للمحاسب', 'Accountant comprehensive report'],
    ['cmp2', '⚖️', 'تقارير المقارنات', 'Comparison reports'],
    ['full', '📘', 'التقرير الشامل (قوائم + مشاريع + مصروفات + عهد + شركاء)', 'Comprehensive report (statements + projects + expenses + custodies + partners)'],
    ['expr', '🧾', 'تقرير المصروفات (ملوّن + لوحة)', 'Expenses report (colored + dashboard)'],
    ['notes', '🔎', 'تقرير الشركةحظات (تكرارات مشتبه بها)', 'Review report (suspected repeats)'],
    ['fu', '📌', 'المتابعة والشركةحظات والمشاكل (إهلاك، مقدم، مستحق، عهد)', 'Follow-up and issues (depreciation, prepaid, accrued, custodies)'],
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
  E.views.reports = () => '<div class="card"><h3>' + T('📑 كل التقارير', '📑 All reports') + '</h3><p class="muted">' + T('كل التقارير في قائمة واحدة. اختر التقرير.', 'All reports in one list. Pick a report.') + '</p>' + grid(REP) + '</div>';
  E.binds.reports = bindGo;
  // magnifier next to the menu button: opens a search panel under it in the sidebar area (results stay there)
  const css = document.createElement('style'); css.textContent = '#srchbtn{position:absolute;top:12px;left:232px;background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:99px;padding:6px 12px;font:inherit;cursor:pointer}[dir=ltr] #srchbtn{left:auto;right:246px}#gspanel{position:fixed;top:64px;inset-inline-start:0;width:250px;max-height:calc(100vh - 64px);overflow-y:auto;background:#16306b;padding:10px 8px;z-index:6;display:none;box-shadow:-2px 0 12px rgba(0,0,0,.25);color:#fff}#gspanel.open{display:block}#gspanel #gsbar{padding:0!important}#gspanel #gs{width:100%!important;max-width:none!important;box-sizing:border-box}#gspanel #gsr{position:static!important;max-width:100%!important;width:auto!important;display:none;margin-top:8px;background:#fff;color:#111;border-radius:8px;max-height:none}@media(max-width:899px){#srchbtn{left:auto;inset-inline-end:120px;top:auto;bottom:8px}}@media print{#srchbtn,#gspanel{display:none!important}}';
  document.head.appendChild(css);
  const sb0 = document.createElement('button'); sb0.id = 'srchbtn'; sb0.textContent = '🔍'; sb0.title = T('بحث في كل شيء', 'Search everything'); sb0.setAttribute('aria-label', T('بحث', 'search'));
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
    // A year counts as CLOSED only when every income-statement leaf with
    // movement is balanced in movement (dr = cr) and zero at closing: that is
    // the substance of a year-end closing entry zeroing 4/5/6 into equity.
    // In an OPEN year a balanced account is NOT closing: a fully refunded
    // expense (dr = cr = 50,000) or a reversed sale nets to zero, and a
    // returns account keeps its contra sign. Returns/discount-allowed under
    // revenue and purchase-returns/discount-received under expenses are
    // contra accounts: in a closed year their pre-closing amount is the
    // opposite gross side with a NEGATIVE sign (sales 1,000,000 less returns
    // 234,119.65 = 765,880.35, never 1,234,119.65).
    const closedY = {};
    years.forEach(y => { const isRows = (byYear[y] || []).filter(r => /^[456]/.test(r.code) && r.hasMv && Math.max(r.mdr, r.mcr) > 0.5);
      closedY[y] = isRows.length > 0 && isRows.every(r => Math.abs(r.mdr - r.mcr) < 0.5 && Math.abs(r.dr - r.cr) < 0.5); });
    const contra = r => /^4/.test(r.code) ? /مردودات|مرتجع|خصم مسموح|sales returns?|returns?|discount allowed/i.test(r.name || '')
      : /^[56]/.test(r.code) && /مردودات|مرتجع|خصم مكتسب|خصومات مكتسبة|purchase returns?|discount received/i.test(r.name || '');
    const val = (r, mv, y) => { if (!r) return 0; const dr = mv && r.hasMv ? r.mdr : r.dr, cr = mv && r.hasMv ? r.mcr : r.cr;
      if (mv && r.hasMv && closedY[y] && /^[456]/.test(r.code) && Math.abs(dr - cr) < 0.5 && Math.max(dr, cr) > 0.5)
        return contra(r) ? (/^4/.test(r.code) ? -dr : -cr) : (/^4/.test(r.code) ? cr : dr);
      return /^[234]/.test(r.code) ? cr - dr : dr - cr; };
    const mk = (defs, mv) => defs.map(([g, title]) => {
      const acc = {};
      years.forEach(y => (byYear[y] || []).filter(r => r.code[0] === g).forEach(r => { (acc[r.code] = acc[r.code] || { code: r.code, name: r.name, vals: {} }).vals[y] = val(r, mv, y); if (r.name) acc[r.code].name = r.name; }));
      const rows = Object.values(acc).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
      const totals = {}; years.forEach(y => totals[y] = rows.reduce((a, r) => a + (r.vals[y] || 0), 0));
      return { g, title, rows, totals };
    });
    return { years, closed: closedY, bs: mk([['1', T('الأصول', 'Assets')], ['2', T('الخصوم', 'Liabilities')], ['3', T('حقوق الملكية', 'Equity')]], false), is: mk([['4', T('الإيرادات', 'Revenue')], ['5', T('المصروفات', 'Expenses')], ['6', T('مصروفات أخرى', 'Other expenses')]], true) };
  }
  window.__CMPBUILD = cmpBuild;
  function cmpTable(title, groups, years) {
    const fmt = window.__H.fmt, esc2 = window.__H.esc, curY = String(new Date().getFullYear());
    const yLbl = y => y + (y === curY ? T(' حتى تاريخه', ' year to date') : '');
    const diffOf = vals => { if (years.length < 2) return { d: null, p: null, txt: T('سنة واحدة: لا مقارنة', 'One year: no comparison') }; const a = vals[years[years.length - 2]] || 0, b = vals[years[years.length - 1]] || 0, d = b - a; const p = a ? d / Math.abs(a) * 100 : null;
      const txt = Math.abs(d) < 0.5 ? T('ثابت تقريبًا', 'Broadly flat') : (d > 0 ? T('زاد ', 'Up ') : T('نقص ', 'Down ')) + fmt(Math.abs(d)) + (p === null ? T(' (من صفر)', ' (from zero)') : ' (' + Math.abs(p).toFixed(1) + T('٪', '%') + ')'); return { d, p, txt }; };
    let h = '<div class="card"><h3>' + title + '</h3><div style="overflow:auto"><table class="t"><thead><tr><th>' + T('البند', 'Item') + '</th>' + years.map(y => '<th>' + yLbl(y) + '</th>').join('') + (years.length > 1 ? '<th>' + T('الفرق', 'Difference') + '</th><th>' + T('نسبة التغير', 'Change %') + '</th><th>' + T('التفسير', 'Interpretation') + '</th>' : '<th>' + T('التفسير', 'Interpretation') + '</th>') + '</tr></thead><tbody>';
    groups.forEach(gr => {
      h += '<tr class="hd"><td colspan="' + (years.length + 4) + '">' + gr.title + '</td></tr>';
      gr.rows.forEach(r => { const df = diffOf(r.vals); h += '<tr><td>' + esc2(r.code + ' ' + r.name) + '</td>' + years.map(y => '<td class="n">' + fmt(r.vals[y] || 0) + '</td>').join('') + (years.length > 1 ? '<td class="n">' + fmt(df.d) + '</td><td class="n">' + (df.p === null ? '—' : df.p.toFixed(1) + T('٪', '%')) + '</td>' : '') + '<td>' + df.txt + '</td></tr>'; });
      const df = diffOf(gr.totals);
      h += '<tr class="tot big"><td>' + T('إجمالي ', 'Total ') + gr.title + '</td>' + years.map(y => '<td class="n">' + fmt(gr.totals[y] || 0) + '</td>').join('') + (years.length > 1 ? '<td class="n">' + fmt(df.d) + '</td><td class="n">' + (df.p === null ? '—' : df.p.toFixed(1) + T('٪', '%')) + '</td>' : '') + '<td>' + df.txt + '</td></tr>';
    });
    return h + '</tbody></table></div></div>';
  }
  E.views.cmp2 = () => {
    const n = window.__CMP.n || 3, D = cmpBuild((window.__H.S && window.__H.S.ds) || [], n);
    const yPair = D.years.length > 1 ? D.years[D.years.length - 2] + T(' و', ' and ') + D.years[D.years.length - 1] : '';
    let h = '<div id="cmp2-root"><div class="card"><h3>⚖️ ' + T('تقارير المقارنات', 'Comparison reports') + '</h3><div class="hint">' + T('مقارنة مع تقرير Daftra، وميزانية وقائمة دخل سنة بسنة من ميزان مراجعة السنين السابقة. المرتجعات تقلل الإيراد/المصروف ولا تُحسب إقفالًا. اختر عدد السنين:', 'Comparison with the Daftra report, plus balance sheet and income statement year by year from prior-year trial balances. Returns reduce revenue/expenses and are never treated as closing. Pick the number of years:') + '</div>' +
      '<div class="row noprint" style="margin:10px 0">' + [[1, T('سنة واحدة', 'One year')], [2, T('سنتين', 'Two years')], [3, T('3 سنين', '3 years')]].map(x => '<button class="btn' + (n === x[0] ? ' big' : '') + '" data-cmpn="' + x[0] + '"' + (n === x[0] ? ' style="background:#b45309;color:#fff;font-weight:800"' : '') + '>' + x[1] + '</button>').join(' ') +
      ' <button class="btn" id="cmp2-print">🖨 ' + T('طباعة / PDF', 'Print / PDF') + '</button></div>' +
      '<div class="row noprint"><button class="btn" data-go="acct:cls">⚖️ ' + T('مقارنة مع تقرير Daftra (ميزانية وقائمة دخل سطرًا بسطر)', 'Compare with the Daftra report (balance sheet and income statement, line by line)') + '</button> <button class="btn" data-go="guide2">📊 ' + (yPair ? T('مقارنة ' + yPair + ' في التحليل المالي', 'Compare ' + yPair + ' in financial analysis') : T('مقارنة السنين في التحليل المالي', 'Year comparison in financial analysis')) + '</button> <button class="btn" data-go="tbc">⚖️ ' + T('مقارنة ميزان دفترة بالقيود', 'Daftra trial balance vs journals') + '</button></div></div>';
    if (!D.years.length) return h + '<div class="card">' + T('لا توجد موازين سنين سابقة محمّلة بعد. اسحب من دفترة مع اختيار سنين الميزان (2024 و2025 والسنة الحالية) وستظهر الميزانية وقائمة الدخل سنة بسنة هنا.', 'No prior-year trial balances loaded yet. Pull from Daftra with the trial-balance years selected (2024, 2025 and the current year) and the year-by-year balance sheet and income statement will appear here.') + '</div></div>';
    h += '<div class="hint">' + T('السنين المعروضة: ', 'Years shown: ') + D.years.join(' · ') + T(' (الأخيرة حتى تاريخه). دوس على أي بند في مقارنة Daftra لتشوف قيوده.', ' (the last one is year to date). Click any item in the Daftra comparison to see its entries.') + '</div>';
    h += cmpTable(T('الميزانية سنة بسنة (أرصدة ختامية كل سنة)', 'Balance sheet year by year (each year-end closing balance)'), D.bs, D.years);
    h += cmpTable(T('قائمة الدخل سنة بسنة (حركة كل سنة)', 'Income statement year by year (each year movement)'), D.is, D.years);
    { const g4=(D.is.find(x=>x.g==='4')||{}).totals||{}, g5=(D.is.find(x=>x.g==='5')||{}).totals||{}, g6=(D.is.find(x=>x.g==='6')||{}).totals||{};
      const op={}, nt={}; D.years.forEach(y=>{ op[y]=(g4[y]||0)-(g5[y]||0); nt[y]=op[y]-(g6[y]||0); });
      h += cmpTable(T('النتيجة سنة بسنة', 'Result year by year'), [{g:'op',title:T('الربح / (الخسارة) من التشغيل (إيرادات − مصروفات تشغيلية)', 'Operating profit / (loss) (revenue − operating expenses)'),rows:[],totals:op},{g:'nt',title:T('صافي الربح / (الخسارة) (بعد المصروفات الأخرى)', 'Net profit / (loss) (after other expenses)'),rows:[],totals:nt}], D.years);
      if (D.years.every(y=>Math.abs(g6[y]||0)<0.005)) h += '<div class="hint">' + T('مفيش مصروفات أخرى في السنين المعروضة، فالربح/الخسارة من التشغيل = صافي الربح/الخسارة.', 'No other expenses in the years shown, so operating profit/loss equals net profit/loss.') + '</div>'; }
    return h + '</div>';
  };
  E.binds.cmp2 = () => { bindGo(); document.querySelectorAll('[data-cmpn]').forEach(b => b.onclick = () => { window.__CMP.n = +b.dataset.cmpn; window.__render(); });
    const pb = document.getElementById('cmp2-print'); if (pb) pb.onclick = () => { const root = document.getElementById('cmp2-root'), pr = document.getElementById('printroot');
      if (!root || !pr) { window.print(); return; }
      const cl = root.cloneNode(true); cl.querySelectorAll('.noprint,button').forEach(e => e.remove());
      pr.innerHTML = '<div class="rp">' + cl.innerHTML + (window.__RPFOOT ? window.__RPFOOT() : '') + '</div>'; document.body.classList.add('printing');
      const back = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back);
      setTimeout(() => { try { window.print(); } catch (e) { back(); } setTimeout(back, 60000); }, 150); }; };

  E.tabs.push(['cmp2', '⚖️ تقارير المقارنات']);
  E.tabs.push(['reports', '📑 كل التقارير']);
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
    ['notes', '🔎 تقرير المراجعة والشركةحظات', '🔎 Audit & review notes'],
    ['fu', '📌 المتابعة والمشاكل', '📌 Follow-up & issues'],
    ['integ', '🧪 اختبارات السلامة', '🧪 Integrity tests'],
    ['tbc', '⚖️ مقارنة ميزان دفترة بالقيود', '⚖️ Daftra TB vs journals'],
    ['recon', '🏦 مطابقة الحسابات', '🏦 Account reconciliation'],
    ['#', 'التحليل المالي', 'Financial analysis'],
    ['guide2', '📊 التحليل والتقييم — صفحة واحدة', '📊 Analysis & valuation — one page'],
    ['auto', '⚡ أتمتة الفواتير والتحليل', '⚡ Invoice automation & analysis'],
    ['recur', '🔁 المصروفات المتكررة والاشتراكات', '🔁 Recurring expenses & subscriptions'],
    ['duckchart', '🦆📈 SQL ورسوم متقدمة DuckDB + ECharts', '🦆📈 Fast SQL & charts DuckDB + ECharts'],
    ['invaudit', '🕵️ مراجعة الفواتير والعهد', '🕵️ Invoice, custody & fuel watch'],
    ['verify', '✅ مدقق الأرقام والشذوذ والملخص', '✅ Figure verifier, anomalies & brief'],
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
    ['#', 'الموظفون والموارد البشرية HR', 'Employees & HR'],
    ['hr', '👥 الموظفون والموارد البشرية HR', '👥 Employees & HR'],
    ['payroll', '💼 الرواتب والتأمينات GOSI وWPS', '💼 Payroll, GOSI & WPS'],
    ['staff', '👥 نشاط الموظفين', '👥 Employee activity'],
    ['#', 'الأدوات', 'Tools'],
    ['ai', '🤖 المساعد الذكي', '🤖 AI assistant'],
    ['imp', '📥 استيراد إكسيل', '📥 Excel import'],
    ['invread', '🧾 قراءة الفواتير', '🧾 Invoice reader'],
    ['feas', '📐 دراسة جدوى مبسطة (قوالب جاهزة)', '📐 Simplified feasibility (templates)'],
    ['fs', '📐 دراسة جدوى تفصيلية', '📐 Detailed feasibility study'],
    ['loans', '🏦 القروض', '🏦 Loans'],
    ['merge', '🔗 ربط بين الملفات', '🔗 Link files'],
    ['mig', '🔁 ترحيل بين البرامج', '🔁 Migration'],
    ['dfp', '🚀 نقل إلى دفترة', '🚀 Transfer to Daftra'],
    ['qyd', '⬆ إرسال إلى قيود', '⬆ Send to Qoyod'],
    ['#', 'الإعدادات', 'Settings'],
    ['div', '🏢 فصل الأنشطة', '🏢 Division split'],
    ['dep', '📉 جدول الإهلاك', '📉 Depreciation'],
    ['act', '🧊 ميزانية نشاط', '🧊 Activity balance sheet'],
    ['guide', '📖 دليل المستخدم', '📖 User guide'],
    ['settings', '⚙ الإعدادات والربط', '⚙ Settings & connections']];
})();
