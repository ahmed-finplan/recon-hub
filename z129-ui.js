/* z129-ui.js — Ahmed 2026-12-31: each tool its own page, all explanation on
   one page; live-formula Excel + PDF + PowerPoint export; Power BI-ready
   Excel; DuckDB monthly professional report inside Valuation; depreciation /
   prepaid / accrued / settlement SUGGESTIONS only (never posts); custody
   link (WhatsApp handoff + invoice upload, VAT-number & tax-invoice check,
   balance reduced locally). Static site honesty: custody data lives in this
   browser's localStorage only; WhatsApp link opens wa.me, nothing auto-sends. */
(function () {
  'use strict';
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  // z137: maintenance/rent/expenses are period expenses, never depreciable assets
  const EXP_REASONS = [
    [/صيان|إصلاح|اصلاح|maintenance|repair/i, 'مصروف صيانة/إصلاح دوري — مصروف فترة، لا أصل يُهلك'],
    [/إيجار|ايجار|rent|rental|lease expense/i, 'مصروف إيجار — مصروف فترة، لا أصل يُهلك'],
    [/مجمع إهلاك|مجمع اهلاك|accumulated depreciation/i, 'مجمع إهلاك — حساب مقابل للأصل، لا أصل'],
    [/إهلاك|اهلاك|depreciation expense/i, 'مصروف إهلاك — نتيجة الإهلاك لا أصل'],
    [/وقود|محروقات|بنزين|ديزل|fuel|petrol|diesel/i, 'مصروف وقود — مصروف فترة'],
    [/تأمين|تامين|insurance/i, 'مصروف/قسط تأمين — مصروف فترة (والمقدم منه يُطفأ لا يُهلك)'],
    [/رواتب|أجور|اجور|مرتبات|salary|salaries|wages/i, 'رواتب وأجور — مصروف فترة'],
    [/مصروف|مصروفات|expense/i, 'حساب مصروف — مصروف فترة، لا أصل يُهلك']];
  function expenseReason(acct) { const a = String(acct || '');
    for (const [re, why] of EXP_REASONS) if (re.test(a)) return why; return null; }
  const ASSET_RE = /أصول ثابتة|معدات|سيارات|أثاث|مباني|fixed asset|equipment|vehicle/i;
  // ---- pure, testable ----
  function vatNumberOk(v) { const s = String(v || '').replace(/\D/g, ''); return /^3\d{13}3$/.test(s); }
  function parseInvoiceText(txt) {
    const t = String(txt || '');
    const vats = (t.match(/\b3\d{13}3\b/g) || []);
    const num = re => { const m = t.match(re); return m ? R2(parseFloat(String(m[1]).replace(/,/g, ''))) : null; };
    const total = num(/(?:الإجمالي|المجموع|total|amount due)[^\d]{0,30}([\d,]+\.\d{2}|[\d,]+)/i);
    const vatAmt = num(/(?:ضريبة القيمة المضافة|قيمة الضريبة|vat amount|tax amount)[^\d]{0,30}([\d,]+\.\d{2}|[\d,]+)/i);
    const isTax = /فاتورة ضريبية|tax invoice/i.test(t) || (vats.length > 0 && /ضريبة|vat/i.test(t));
    return { vatNumbers: [...new Set(vats)], vatOk: vats.some(vatNumberOk), isTaxInvoice: isTax, total, vatAmount: vatAmt,
      net: (total != null && vatAmt != null) ? R2(total - vatAmt) : null };
  }
  function custodyDeduct(balance, amount) { const b = R2(balance), a = R2(amount);
    if (!(a > 0)) return { ok: false, why: 'amount', balance: b };
    if (a > b + 0.005) return { ok: false, why: 'over', balance: b, excess: R2(a - b) };
    return { ok: true, balance: R2(b - a) }; }
  function monthlySheetRows(monthly) { // A month B revenue C expenses D net(formula)
    const rows = [['الشهر Month', 'الإيرادات Revenue', 'المصروفات Expenses', 'الصافي Net =B-C']];
    (monthly || []).forEach((r, i) => rows.push([r.month, R2(r.revenue), R2(r.expenses), { f: 'B' + (i + 2) + '-C' + (i + 2) }]));
    const n = (monthly || []).length;
    if (n) rows.push(['الإجمالي Total', { f: 'SUM(B2:B' + (n + 1) + ')' }, { f: 'SUM(C2:C' + (n + 1) + ')' }, { f: 'SUM(D2:D' + (n + 1) + ')' }]);
    return rows; }
  function suggestions(lines) {
    const bal = {}; (lines || []).forEach(l => { const c = String(l.code || ''); if (!c) return;
      const k = c + '|' + (l.acct || ''); bal[k] = bal[k] || { code: c, acct: l.acct || '', net: 0 };
      bal[k].net += ((l.drc || 0) - (l.crc || 0)) / 100; });
    const B = Object.values(bal).map(x => ({ ...x, net: R2(x.net) }));
    const find = re => B.filter(x => re.test(x.acct) || re.test(x.code));
    const out = [];
    const assets = find(ASSET_RE).filter(x => x.net > 0 && !expenseReason(x.acct));
    const accum = find(/مجمع إهلاك|مجمع اهلاك|accumulated depreciation/i);
    assets.forEach(a => { const acc = accum.reduce((s, x) => s + Math.abs(x.net), 0);
      out.push({ kind: 'depreciation', title: 'إهلاك مقترح — ' + a.acct, basis: a.net,
        note: 'تكلفة ' + a.net + ' ومجمع إهلاك حالي ' + R2(acc) + '. اقتراح قسط ثابت: راجع العمر الإنتاجي قبل أي قيد. اقتراح للتوضيح فقط، لا ترحيل.',
        entry: 'من ح/ مصروف إهلاك إلى ح/ مجمع إهلاك' }); });
    find(/مقدم|مدفوعة مقدما|prepaid/i).filter(x => x.net > 0).forEach(x => out.push({ kind: 'prepaid',
      title: 'مصروفات مقدمة — ' + x.acct, basis: x.net,
      note: 'رصيد مدين ' + x.net + ': اقتراح إطفاء شهري على مدة الاستفادة. اقتراح فقط، لا ترحيل.',
      entry: 'من ح/ المصروف إلى ح/ مصروفات مقدمة' }));
    find(/مستحق|accrued/i).filter(x => x.net < 0).forEach(x => out.push({ kind: 'accrued',
      title: 'مصروفات مستحقة — ' + x.acct, basis: Math.abs(x.net),
      note: 'رصيد دائن ' + Math.abs(x.net) + ': تحقق من الفاتورة/الاستحقاق ثم اقتراح السداد. اقتراح فقط، لا ترحيل.',
      entry: 'من ح/ مصروفات مستحقة إلى ح/ البنك/النقدية' }));
    find(/عهد|سلف|custody|advance/i).filter(x => Math.abs(x.net) > 0.005).forEach(x => out.push({ kind: 'settlement',
      title: 'تسوية عهدة/سلفة — ' + x.acct, basis: x.net,
      note: 'رصيد مفتوح ' + x.net + ': اطلب فواتير التسوية أو رد الباقي. اقتراح فقط، لا ترحيل.',
      entry: 'من ح/ المصروف/النقدية إلى ح/ العهدة' }));
    return out; }
  const lifeOf = a => /سيار|vehicle/i.test(a) ? 5 : /مباني|building/i.test(a) ? 25 : /أثاث|furniture/i.test(a) ? 10 : 10;
  function suggestDetail(lines) {
    const bal = {}; (lines || []).forEach(l => { const c = String(l.code || ''); if (!c) return;
      const k = c + '|' + (l.acct || ''); bal[k] = bal[k] || { code: c, acct: l.acct || '', net: 0, dr: 0, cr: 0 };
      bal[k].net += ((l.drc || 0) - (l.crc || 0)) / 100; bal[k].dr += (l.drc || 0) / 100; bal[k].cr += (l.crc || 0) / 100; });
    const B = Object.values(bal).map(x => ({ ...x, net: R2(x.net), dr: R2(x.dr), cr: R2(x.cr) }));
    const find = re => B.filter(x => re.test(x.acct) || re.test(x.code));
    // z137: صيانة/إيجار/مصروفات ليست أصولًا — تُستبعد من الإهلاك وتُعرض منفصلة بسببها
    const cand = find(ASSET_RE).filter(x => x.net > 0);
    const assets = cand.filter(x => !expenseReason(x.acct));
    const nonDep = cand.filter(x => expenseReason(x.acct))
      .map(x => ({ acct: x.acct, code: x.code, balance: x.net, reason: expenseReason(x.acct) }));
    const accumTot = find(/مجمع إهلاك|مجمع اهلاك|accumulated depreciation/i).reduce((s, x) => s + Math.abs(x.net), 0);
    const costTot = assets.reduce((s, a) => s + a.net, 0) || 1;
    const dep = assets.map(a => { const life = lifeOf(a.acct), acc = R2(accumTot * a.net / costTot);
      const monthly = R2(a.net / (life * 12)), remain = R2(Math.max(0, a.net - acc));
      return { acct: a.acct, code: a.code, cost: a.net, accum: acc, book: remain, life, monthly,
        monthsLeft: monthly ? Math.ceil(remain / monthly) : 0, unrecorded: remain }; });
    // z137 مقدم: المتبقي = الرصيد، والمستهلك المسجل = مجموع الدائن في القيود المحملة
    const pre = find(/مقدم|مدفوعة مقدما|prepaid/i).filter(x => x.net > 0)
      .map(x => ({ acct: x.acct, code: x.code, balance: x.net, remaining: x.net, consumed: x.cr, added: x.dr,
        months: 12, monthly: R2(x.net / 12) }));
    const accr = find(/مستحق|accrued/i).filter(x => x.net < 0)
      .map(x => ({ acct: x.acct, code: x.code, balance: Math.abs(x.net) }));
    const cust = find(/عهد|سلف|custody|advance/i).filter(x => Math.abs(x.net) > 0.005)
      .map(x => ({ acct: x.acct, code: x.code, balance: x.net }));
    return { dep, nonDep, pre, accr, cust, accumTot: R2(accumTot) }; }
  function suggestMonthly(d, startMonth) {
    const rows = []; const base = startMonth ? new Date(startMonth + '-01T00:00:00') : new Date();
    for (let i = 0; i < 12; i++) { const dt = new Date(base.getFullYear(), base.getMonth() + i, 1);
      const ym = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
      const dep = R2(d.dep.reduce((s, a) => s + Math.min(a.monthly, Math.max(0, a.unrecorded - a.monthly * i)), 0));
      const pre = R2(d.pre.reduce((s, a) => s + (i < a.months ? a.monthly : 0), 0));
      const accr = i === 0 ? R2(d.accr.reduce((s, a) => s + a.balance, 0)) : 0;
      const cust = i === 0 ? R2(d.cust.reduce((s, a) => s + Math.abs(a.balance), 0)) : 0;
      const entries = [];
      if (dep) entries.push('من ح/ مصروف إهلاك ' + dep + ' إلى ح/ مجمع إهلاك ' + dep);
      if (pre) entries.push('من ح/ المصروف ' + pre + ' إلى ح/ مصروفات مقدمة ' + pre);
      if (accr) entries.push('من ح/ مصروفات مستحقة ' + accr + ' إلى ح/ البنك ' + accr + ' (بعد التحقق من الفاتورة)');
      if (cust) entries.push('من ح/ المصروف/النقدية ' + cust + ' إلى ح/ العهدة ' + cust + ' (بفواتير التسوية)');
      rows.push({ month: ym, dep, pre, accr, cust, entries }); }
    return rows; }
  const api = { vatNumberOk, parseInvoiceText, custodyDeduct, monthlySheetRows, suggestions, expenseReason, suggestDetail, suggestMonthly };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const E = window.EXT; if (!E) return;
  const en = () => !!(window.I18N && I18N.en && I18N.en());
  const T = (a, e) => en() ? e : a;
  const H = () => window.__H || { esc: s => String(s == null ? '' : s), fmt: n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }), toast: () => {} };
  const esc = s => H().esc(s), fmt = n => H().fmt(n);
  const go = d => { if (window.__RHGO) window.__RHGO(d); else if (window.__S) { window.__S.tab = d; window.__render(); } window.scrollTo(0, 0); };
  const lines = () => { try { const l = window.__STMT && window.__STMT.lines(); if (l && l.length) return { lines: l, demo: false }; } catch (e) {}
    return { lines: [], demo: true }; };
  const monthly = () => { const d = lines(); const m = window.__RHDUCKCHART ? window.__RHDUCKCHART.monthly(d.lines) : [];
    return { rows: m, demo: d.demo || !m.length }; };
  const demoNote = d => d ? '<div class="hint">⚠ ' + T('لا قيود محمّلة بعد: الأرقام توضيحية/فارغة حتى تسحب أو ترفع بياناتك.', 'No journals loaded yet: figures are empty/illustrative until you pull or upload data.') + '</div>' : '';

  // ---------- 1) each tool its own page; explanation all on one page ----------
  const origGuide2 = E.views.guide2, origGuide2Bind = E.binds.guide2;
  if (origGuide2) {
    E.views.guide2 = () => String(origGuide2())
      .replace(/التحليل والتقييم — صفحة واحدة/g, 'التحليل المالي')
      .replace(/Analysis &amp; valuation — one page|Analysis & valuation — one page/g, 'Financial analysis')
      .replace(/data-faall="faguide"/g, 'data-z129go="explainall"')
      .replace(/data-faall="valuation"/g, 'data-z129go="valuation"')
      .replace(/data-faall="ccc"/g, 'data-z129go="ccc"')
      .replace(/<div id="faall-faguide"><\/div><div id="faall-valuation"><\/div><div id="faall-ccc"><\/div>/g, '');
    E.binds.guide2 = () => { if (origGuide2Bind) origGuide2Bind();
      document.querySelectorAll('[data-z129go]').forEach(b => b.onclick = () => go(b.dataset.z129go)); };
  }
  E.views.explainall = () => '<div class="card"><h3>📖 ' + T('شرح كل الأدوات — صفحة واحدة', 'All tools explained — one page') + '</h3>' +
    '<p class="muted" style="line-height:1.9">' + T('الشرح كله هنا: التحليل المالي كاملًا بالحالات والأمثلة تحت، وروابط شرح باقي الأدوات في صفحاتها (التقييم، CCC، DuckDB، التصدير، العهدة، الاقتراحات). كل أداة نفسها في صفحة لوحدها.', 'All explanation here: full financial-analysis explanation below, plus links to each tool explanation. Each tool itself has its own page.') + '</p>' +
    '<div class="row noprint">' + [['valuation', '💎 Valuation'], ['ccc', '🔄 CCC'], ['duckchart', '🦆 DuckDB + ECharts'], ['export129', '⬇ التصدير Excel/PDF/PowerPoint/Power BI'], ['custody129', '🔗 رابط العهدة والفاتورة'], ['suggest129', '🧾 اقتراحات الإهلاك والمقدم والمستحق']].map(x =>
      '<button class="btn" data-z129go="' + x[0] + '">' + x[1] + '</button>').join(' ') + '</div></div>' +
    '<div id="explainall-fa">' + (E.views.faguide ? E.views.faguide() : '') + '</div>';
  E.binds.explainall = () => { document.querySelectorAll('[data-z129go]').forEach(b => b.onclick = () => go(b.dataset.z129go));
    if (E.binds.faguide) try { E.binds.faguide(); } catch (e) {} };
  if (Array.isArray(E.menu)) {
    const i = E.menu.findIndex(m => m[0] === 'guide2');
    const items = [['guide2', '📊 التحليل المالي', '📊 Financial analysis'],
      ['explainall', '📖 شرح كل الأدوات — صفحة واحدة', '📖 All tools explained — one page'],
      ['valuation', '💎 التقييم Valuation', '💎 Valuation'],
      ['ccc', '🔄 دورة تحويل النقدية CCC', '🔄 Cash conversion cycle CCC'],
      ['export129', '⬇ التصدير Excel/PDF/PowerPoint/Power BI', '⬇ Export Excel/PDF/PowerPoint/Power BI'],
      ['suggest129', '🧾 اقتراحات إهلاك/مقدم/مستحق/تسويات', '🧾 Depreciation/prepaid/accrued suggestions'],
      ['custody129', '🔗 رابط العهدة ورفع الفاتورة', '🔗 Custody link & invoice upload']];
    if (i >= 0) E.menu.splice(i, 1, ...items); else E.menu.push(...items);
  }

  // ---------- monthly professional report (shared: export + valuation) ----------
  function monthlyReportHtml() {
    const m = monthly(), rows = m.rows;
    const tot = rows.reduce((a, r) => ({ rev: a.rev + r.revenue, exp: a.exp + r.expenses, net: a.net + r.net }), { rev: 0, exp: 0, net: 0 });
    const mx = Math.max(1, ...rows.map(r => Math.max(r.revenue, r.expenses)));
    let h = '<div class="card" id="z129-monthly"><h3>📈 ' + T('تقرير DuckDB الشهري الاحترافي', 'Professional DuckDB monthly report') + '</h3>' + demoNote(m.demo) +
      '<p class="muted">' + T('من جدول journal_lines (نفس تجميع DuckDB): إيرادات حسابات 4، مصروفات 5 و6، بدون قيود الإقفال.', 'From journal_lines (same DuckDB aggregation): revenue acct 4, expenses 5/6, closing entries excluded.') + '</p>';
    if (!rows.length) return h + '<div class="hint">' + T('لا بيانات شهرية بعد.', 'No monthly data yet.') + '</div></div>';
    h += '<div style="overflow:auto"><table class="t"><thead><tr><th>' + T('الشهر', 'Month') + '</th><th>' + T('الإيرادات', 'Revenue') + '</th><th>' + T('المصروفات', 'Expenses') + '</th><th>' + T('الصافي', 'Net') + '</th><th>' + T('هامش الصافي', 'Net margin') + '</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + esc(r.month) + '</td><td class="n">' + fmt(r.revenue) + '</td><td class="n">' + fmt(r.expenses) + '</td><td class="n">' + fmt(r.net) + '</td><td class="n">' + (r.revenue ? (r.net / r.revenue * 100).toFixed(1) + '%' : '—') + '</td></tr>').join('') +
      '<tr class="tot big"><td>' + T('الإجمالي', 'Total') + '</td><td class="n">' + fmt(tot.rev) + '</td><td class="n">' + fmt(tot.exp) + '</td><td class="n">' + fmt(tot.net) + '</td><td class="n">' + (tot.rev ? (tot.net / tot.rev * 100).toFixed(1) + '%' : '—') + '</td></tr></tbody></table></div>';
    h += rows.map(r => '<div style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:12px"><div style="width:70px">' + esc(r.month) + '</div>' +
      '<div style="flex:1"><div style="height:12px;width:' + Math.max(1, r.revenue / mx * 100) + '%;background:#2ca02c;border-radius:4px"></div>' +
      '<div style="height:12px;width:' + Math.max(1, r.expenses / mx * 100) + '%;background:#c2185b;border-radius:4px;margin-top:2px"></div></div>' +
      '<div style="width:190px;text-align:end">' + T('صافي', 'net') + ' ' + fmt(r.net) + '</div></div>').join('');
    const best = rows.reduce((a, r) => r.net > a.net ? r : a, rows[0]), worst = rows.reduce((a, r) => r.net < a.net ? r : a, rows[0]);
    h += '<p style="line-height:1.9">' + T('أفضل شهر صافيًا: ' + best.month + ' (' + fmt(best.net) + ')، وأضعف شهر: ' + worst.month + ' (' + fmt(worst.net) + '). الأخضر إيرادات والأحمر مصروفات.',
      'Best net month: ' + best.month + ' (' + fmt(best.net) + '); weakest: ' + worst.month + ' (' + fmt(worst.net) + '). Green revenue, red expenses.') + '</p></div>';
    return h;
  }
  // 4) inside Valuation/DCF report page
  const origVal = E.views.valuation, origValBind = E.binds.valuation;
  if (origVal) { E.views.valuation = () => String(origVal()) + monthlyReportHtml();
    E.binds.valuation = () => { if (origValBind) origValBind(); }; }

  // ---------- 2+3) export center ----------
  function downloadBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function sheetFromRows(rows) { const ws = {}; let maxC = 0;
    rows.forEach((r, ri) => r.forEach((v, ci) => { maxC = Math.max(maxC, ci);
      const ref = String.fromCharCode(65 + ci) + (ri + 1);
      ws[ref] = (v && typeof v === 'object' && v.f) ? { t: 'n', f: v.f } : (typeof v === 'number' ? { t: 'n', v } : { t: 's', v: String(v == null ? '' : v) }); }));
    ws['!ref'] = 'A1:' + String.fromCharCode(65 + maxC) + rows.length; return ws; }
  function exportExcel(powerBi) {
    if (!window.XLSX) { H().toast(T('مكتبة Excel لسه بتحمّل، جرّب بعد ثواني', 'Excel library still loading')); return; }
    const m = monthly(), d = lines();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheetFromRows(monthlySheetRows(m.rows)), 'Monthly_الشهري');
    const jl = [['entry_date', 'code', 'account', 'description', 'debit', 'credit']].concat(
      d.lines.slice(0, 20000).map(l => [String(l.date || '').slice(0, 10), String(l.code || ''), l.acct || '', l.ds || l.es || '', R2((l.drc || 0) / 100), R2((l.crc || 0) / 100)]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(jl), 'JournalLines_القيود');
    const ratio = [['البند Item', 'القيمة Value', 'معادلة Formula'],
      ['إجمالي الإيرادات', { f: "SUM('Monthly_الشهري'!B2:B" + (m.rows.length + 1) + ')' }, 'SUM Monthly revenue'],
      ['إجمالي المصروفات', { f: "SUM('Monthly_الشهري'!C2:C" + (m.rows.length + 1) + ')' }, 'SUM Monthly expenses'],
      ['الصافي', { f: 'B2-B3' }, 'Revenue-Expenses'],
      ['هامش الصافي %', { f: 'IF(B2=0,0,B4/B2*100)' }, 'Net/Revenue*100']];
    XLSX.utils.book_append_sheet(wb, sheetFromRows(ratio), 'Ratios_النسب');
    if (powerBi) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Power BI — خطوات الربط'], ['1) Power BI Desktop ← Get Data ← Excel Workbook ← اختر هذا الملف'],
      ['2) اختر Monthly_الشهري و JournalLines_القيود ← Load'], ['3) بعد تحديث البيانات: صدّر الملف من جديد على نفس الاسم ثم Refresh في Power BI'],
      ['الجداول نظيفة: صف عناوين واحد، تواريخ YYYY-MM-DD، أكواد نصية، أرقام رقمية.']]), 'PowerBI_تعليمات');
    XLSX.writeFile(wb, powerBi ? 'recon-hub-powerbi-ready.xlsx' : 'recon-hub-export-formulas.xlsx');
    H().toast(T('نزل ملف Excel بالمعادلات الحية', 'Excel with live formulas downloaded'));
  }
  function exportPdf() { const root = document.getElementById('z129-monthly'), pr = document.getElementById('printroot');
    if (!root || !pr) { window.print(); return; }
    pr.innerHTML = '<div class="rp">' + root.outerHTML + (window.__RPFOOT ? window.__RPFOOT() : '') + '</div>';
    document.body.classList.add('printing');
    const back = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', back); };
    window.addEventListener('afterprint', back);
    setTimeout(() => { try { window.print(); } catch (e) { back(); } setTimeout(back, 60000); }, 150); }
  async function exportPptx() {
    try { const P = window.__RHLIB ? await window.__RHLIB('pptx') : window.PptxGenJS;
      const pptx = new P(); pptx.defineLayout({ name: 'W', width: 13.33, height: 7.5 }); pptx.layout = 'W';
      const m = monthly(); const tot = m.rows.reduce((a, r) => a + r.net, 0);
      let s = pptx.addSlide(); s.background = { color: '14285A' };
      s.addText('Recon Hub — التقرير الشهري', { x: 0.6, y: 2.4, w: 12, fontSize: 40, bold: true, color: 'FFFFFF', align: 'center' });
      s.addText('صافي الفترة: ' + fmt(tot) + (m.demo ? '  (لا بيانات محمّلة بعد)' : ''), { x: 0.6, y: 3.8, w: 12, fontSize: 22, color: 'F5C542', align: 'center' });
      s = pptx.addSlide(); s.addText('الإيرادات والمصروفات والصافي شهريًا', { x: 0.5, y: 0.3, w: 12, fontSize: 26, bold: true, color: '14285A' });
      const rows = [['الشهر', 'الإيرادات', 'المصروفات', 'الصافي']].concat(m.rows.map(r => [r.month, fmt(r.revenue), fmt(r.expenses), fmt(r.net)]));
      s.addTable(rows.map(r => r.map(c => ({ text: String(c), options: { fontSize: 14, align: 'center' } }))), { x: 0.6, y: 1.2, w: 12, border: { pt: 1, color: 'CBD5E1' } });
      s = pptx.addSlide(); s.addText('الخلاصة', { x: 0.5, y: 0.3, w: 12, fontSize: 26, bold: true, color: '14285A' });
      s.addText(m.rows.length ? 'أشهر: ' + m.rows.length + ' — صافي الفترة ' + fmt(tot) + '. التفاصيل والشرح في صفحة شرح كل الأدوات داخل Recon Hub.' : 'لا بيانات شهرية محمّلة بعد.',
        { x: 0.6, y: 1.4, w: 12, fontSize: 20 });
      await pptx.writeFile({ fileName: 'recon-hub-report.pptx' });
      H().toast(T('نزل ملف PowerPoint', 'PowerPoint downloaded'));
    } catch (e) { H().toast(T('PowerPoint ما نزلش: مكتبته بتحمّل من الإنترنت، جرّب تاني', 'PowerPoint failed: library loads from internet, retry')); } }

  // z132: Power BI direct link - honest routes + M generated from loaded data
  function pbiMCode() { const m = monthly();
    const rows = m.rows.map(r => '        {"' + r.month + '", ' + R2(r.revenue) + ', ' + R2(r.expenses) + ', ' + R2(r.net) + '}').join(',\n');
    return 'let\n    // Recon Hub monthly table generated from the data loaded in the tool\n    Source = #table(\n        {"Month", "Revenue", "Expenses", "Net"},\n        {\n' + (rows || '        {"2026-01", 0, 0, 0}') + '\n        }\n    ),\n    Typed = Table.TransformColumnTypes(Source, {{"Month", type text}, {"Revenue", type number}, {"Expenses", type number}, {"Net", type number}})\nin\n    Typed'; }
  function pbiCardHtml() {
    const steps = ['① حمّل بياناتك في الأداة','② انسخ كود M تحت','③ Power BI Desktop ← Get Data ← Blank Query','④ Advanced Editor ← الصق الكود ← Done','⑤ Close & Apply','⑥ بيانات جديدة؟ ولّد الكود تاني والصقه، أو صدّر Excel على نفس الاسم واضغط Refresh'];
    return '<div class="card"><h3>🔌 ربط Power BI بالأداة — بصراحة وخطوات بالصور والأسهم</h3>' +
    '<p style="line-height:2"><b>الحقيقة:</b> الأداة شغالة في متصفحك بس ومفيش خادم وراها، فربط حي مباشر يقرأ بيانات الأداة وهي مفتوحة <b>مش ممكن من غير خادم</b>. أقرب بديلين شغالين: <b>(أ)</b> كود M متولد من بياناتك المحملة نفسها تحت، تلصقه في Power BI مرة، وكل تحديث تولّده وتلصقه تاني أو تصدّر Excel على نفس الاسم وتضغط Refresh. <b>(ب)</b> ربط مباشر حقيقي من Power BI لمصدر البيانات نفسه (Daftra/Odoo) بكود M في صفحة «Power BI مباشر» — ده بيتحدث بـRefresh من غير الأداة أصلًا.</p>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:center;margin:10px 0;line-height:1.8">' +
    steps.map((s,i,a)=>'<span style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;padding:6px 10px;font-weight:800">'+s+'</span>'+(i<a.length-1?'<span style="color:#b45309;font-weight:900">←</span>':'')).join('') + '</div>' +
    '<pre id="z132-m" style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;overflow:auto;font-size:12px;max-width:100%">' + esc(pbiMCode()) + '</pre>' +
    '<div class="row noprint"><button class="btn big" id="z132-copy">📋 انسخ كود M من بياناتي المحملة</button>' +
    '<button class="btn" data-z129go="pbi3">🔌 ربط مباشر من المصدر Daftra/Odoo (M)</button></div></div>'; }
  E.views.export129 = () => '<div class="card"><h3>⬇ ' + T('التصدير: Excel بالمعادلات + PDF + PowerPoint + Power BI', 'Export: Excel formulas + PDF + PowerPoint + Power BI') + '</h3>' +
    '<p class="muted" style="line-height:1.9">' + T('Excel فيه معادلات حية (الصافي =B-C والإجماليات SUM ونسب بمعادلات)، غيّر أي رقم وهتتحدث النتائج. ملف Power BI نفس الجداول النظيفة + ورقة تعليمات الربط وRefresh. PDF من الطباعة، وPowerPoint شرائح جاهزة.', 'Excel carries live formulas; the Power BI file has clean tables + connection steps; PDF via print; PowerPoint ready slides.') + '</p>' +
    '<div class="row noprint"><button class="btn big" id="z129-xls">📗 Excel ' + T('بالمعادلات', 'with formulas') + '</button>' +
    '<button class="btn big" id="z129-pbi">🔌 Excel ' + T('جاهز Power BI', 'Power BI-ready') + '</button>' +
    '<button class="btn big" id="z129-pdf">📄 PDF</button>' +
    '<button class="btn big" id="z129-ppt">📊 PowerPoint</button>' +
    '<button class="btn" data-z129go="pbi3">🔌 Power BI مباشر (M)</button>' +
    '<button class="btn" data-z129go="invaudit">🕵️ مراجعة الفواتير والعهد</button>' +
    '<button class="btn" data-z129go="suggest129">🧾 الاقتراحات الشهرية</button></div></div>' + pbiCardHtml() + monthlyReportHtml();
  E.binds.export129 = () => { const b = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
    b('z129-xls', () => exportExcel(false)); b('z129-pbi', () => exportExcel(true));
    b('z129-pdf', exportPdf); b('z129-ppt', exportPptx); b('z132-copy', () => { const e=document.getElementById('z132-m'); if(e&&navigator.clipboard) navigator.clipboard.writeText(e.textContent).then(()=>H().toast('اتنسخ كود M — الصقه في Advanced Editor')); });
    document.querySelectorAll('[data-z129go]').forEach(x => x.onclick = () => go(x.dataset.z129go)); };

  // ---------- 5) suggestions only: item-by-item + monthly schedule (z133) ----------
  E.views.suggest129 = () => { const d0 = lines(), d = suggestDetail(d0.lines);
    const start = (() => { try { return localStorage.getItem('rh_suggest_start') || ''; } catch (e) { return ''; } })();
    const mon = suggestMonthly(d, start);
    const tbl = (head, rows) => '<div style="overflow:auto;max-width:100%"><table class="t"><thead><tr>' + head.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + (Array.isArray(rows)?rows.join(''):rows) + '</tbody></table></div>';
    let h = '<div class="card"><h3>🧾 اقتراحات بند بند + جدول شهري بالقيود</h3>' + demoNote(d0.demo) +
      '<p class="muted" style="line-height:1.9">⚠ اقتراح فقط للتوضيح: لا يُرحَّل أي قيد من هنا ولا يتغير أي رقم. الأعمار افتراضية (سيارات 5 سنين، معدات وأثاث 10، مباني 25) والمقدم على 12 شهر — راجع العمر والمدة والمستند قبل التسجيل في برنامجك. مجمع الإهلاك الحالي ' + fmt(d.accumTot) + ' موزع على الأصول بنسبة التكلفة لأن القيود لا تربطه بكل أصل.</p>' +
      '<div class="row noprint"><label>شهر البداية <input type="month" id="sg-start" value="' + esc(start) + '"></label>' +
      '<button class="btn big" id="sg-csv">⬇ تصدير الجداول CSV</button>' +
      '<button class="btn" data-z129go="invaudit">🕵️ مراجعة الفواتير والعهد</button>' +
      '<button class="btn" data-z129go="export129">⬇ التقارير والتصدير</button>' +
      '<button class="btn" data-z129go="custody129">🔗 رابط العهدة</button></div></div>';
    h += '<div class="card"><h4>① جدول الإهلاك بند بند — اللي لسه ما اتسجلش</h4>' + (d.dep.length ?
      tbl(['الأصل','الكود','التكلفة','مجمع حالي','القيمة الدفترية','العمر (سنة)','قسط شهري','شهور متبقية','غير المسجل (متبقي للإهلاك)'],
        d.dep.map(a => '<tr><td>' + esc(a.acct) + '</td><td>' + esc(a.code) + '</td><td class="n">' + fmt(a.cost) + '</td><td class="n">' + fmt(a.accum) + '</td><td class="n">' + fmt(a.book) + '</td><td class="n">' + a.life + '</td><td class="n"><b>' + fmt(a.monthly) + '</b></td><td class="n">' + a.monthsLeft + '</td><td class="n"><b>' + fmt(a.unrecorded) + '</b></td></tr>').join('') +
        '<tr class="tot"><td>الإجمالي</td><td></td><td class="n">' + fmt(d.dep.reduce((s,a)=>s+a.cost,0)) + '</td><td class="n">' + fmt(d.accumTot) + '</td><td class="n">' + fmt(d.dep.reduce((s,a)=>s+a.book,0)) + '</td><td></td><td class="n">' + fmt(d.dep.reduce((s,a)=>s+a.monthly,0)) + '</td><td></td><td class="n">' + fmt(d.dep.reduce((s,a)=>s+a.unrecorded,0)) + '</td></tr>')
      : '<div class="hint">لا أصول ثابتة في القيود المحملة.</div>') + '</div>';
    h += '<div class="card"><h4>② مصروفات لا تُهلك — مستبعدة من جدول الإهلاك</h4>' + (d.nonDep.length ?
      tbl(['البند','الكود','الرصيد','ليه مش أصل','المعالجة'],
        d.nonDep.map(a => '<tr><td>' + esc(a.acct) + '</td><td>' + esc(a.code) + '</td><td class="n">' + fmt(a.balance) + '</td><td style="white-space:normal">' + esc(a.reason) + '</td><td style="white-space:normal">مصروف فترة — لا قيد إهلاك مقترح</td></tr>').join('') +
        '<tr class="tot"><td>الإجمالي المستبعد</td><td></td><td class="n">' + fmt(d.nonDep.reduce((s,a)=>s+a.balance,0)) + '</td><td></td><td></td></tr>')
      : '<div class="hint">لا مصروفات صيانة/إيجار مستبعدة.</div>') + '</div>';
    h += '<div class="card"><h4>③ مصروفات مقدمة بند بند — المتبقي والمستهلك</h4>' +
      '<p class="muted" style="line-height:1.9">أساس الحساب: <b>غير المسجل/المتبقي</b> = رصيد الحساب المدين الحالي (لسه ما اتسجلش مصروف). <b>المسجل/المستهلك</b> = مجموع الجانب الدائن في القيود المحملة (الإطفاء المسجل فعلًا). تاريخ بداية العقد وإجماليه غير موجودين في البيانات، فلا نخترع رقمًا: لو فيه رصيد افتتاحي أو إطفاء قبل الفترة المحملة فلن يظهر في المستهلك. القسط الشهري مقترح على افتراض توزيع المتبقي على 12 شهر من شهر البداية المختار.</p>' + (d.pre.length ?
      tbl(['البند','الكود','غير المسجل/المتبقي','المسجل/المستهلك','مدة الإطفاء المقترحة (شهر)','قسط شهري مقترح','القيد المقترح'],
        d.pre.map(a => '<tr><td>' + esc(a.acct) + '</td><td>' + esc(a.code) + '</td><td class="n"><b>' + fmt(a.remaining) + '</b></td><td class="n">' + fmt(a.consumed) + '</td><td class="n">' + a.months + '</td><td class="n"><b>' + fmt(a.monthly) + '</b></td><td>من ح/ المصروف إلى ح/ مصروفات مقدمة</td></tr>').join('') +
        '<tr class="tot"><td>الإجمالي</td><td></td><td class="n">' + fmt(d.pre.reduce((s,a)=>s+a.remaining,0)) + '</td><td class="n">' + fmt(d.pre.reduce((s,a)=>s+a.consumed,0)) + '</td><td></td><td class="n">' + fmt(d.pre.reduce((s,a)=>s+a.monthly,0)) + '</td><td></td></tr>')
      : '<div class="hint">لا مصروفات مقدمة.</div>') + '</div>';
    h += '<div class="card"><h4>④ مصروفات مستحقة بند بند</h4>' + (d.accr.length ?
      tbl(['البند','الكود','الرصيد المستحق','القيد المقترح','قبل التسجيل'],
        d.accr.map(a => '<tr><td>' + esc(a.acct) + '</td><td>' + esc(a.code) + '</td><td class="n"><b>' + fmt(a.balance) + '</b></td><td>من ح/ مصروفات مستحقة إلى ح/ البنك</td><td>تحقق من الفاتورة وتاريخ الاستحقاق</td></tr>').join(''))
      : '<div class="hint">لا مصروفات مستحقة.</div>') + '</div>';
    h += '<div class="card"><h4>⑤ تسويات عهد وسلف بند بند</h4>' + (d.cust.length ?
      tbl(['البند','الكود','الرصيد المفتوح','القيد المقترح','قبل التسجيل'],
        d.cust.map(a => '<tr><td>' + esc(a.acct) + '</td><td>' + esc(a.code) + '</td><td class="n"><b>' + fmt(a.balance) + '</b></td><td>من ح/ المصروف/النقدية إلى ح/ العهدة</td><td>فواتير تسوية أو رد الباقي</td></tr>').join(''))
      : '<div class="hint">لا عهد مفتوحة.</div>') + '</div>';
    h += '<div class="card"><h4>⑥ الجدول الشهري — الأرقام والقيود اللي تتسجل شهر شهر (12 شهر)</h4>' +
      tbl(['الشهر','إهلاك','إطفاء مقدم','سداد مستحق','تسوية عهدة','القيود المقترحة في الشهر'],
        mon.map(r => '<tr><td>' + r.month + '</td><td class="n">' + fmt(r.dep) + '</td><td class="n">' + fmt(r.pre) + '</td><td class="n">' + fmt(r.accr) + '</td><td class="n">' + fmt(r.cust) + '</td><td style="white-space:normal">' + (r.entries.map(esc).join('<br>') || '—') + '</td></tr>').join('')) + '</div>';
    window.__SGCSV = () => {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const L = [['جدول الإهلاك بند بند'],['الأصل','الكود','التكلفة','مجمع حالي','قيمة دفترية','العمر','قسط شهري','شهور متبقية','غير المسجل'],
        ...d.dep.map(a=>[a.acct,a.code,a.cost,a.accum,a.book,a.life,a.monthly,a.monthsLeft,a.unrecorded]),
        [],['مصروفات لا تُهلك'],['البند','الكود','الرصيد','السبب'],...d.nonDep.map(a=>[a.acct,a.code,a.balance,a.reason]),
        [],['مقدم'],['البند','الكود','غير المسجل/المتبقي','المسجل/المستهلك','شهور','قسط شهري'],...d.pre.map(a=>[a.acct,a.code,a.remaining,a.consumed,a.months,a.monthly]),
        [],['مستحق'],['البند','الكود','الرصيد'],...d.accr.map(a=>[a.acct,a.code,a.balance]),
        [],['عهد'],['البند','الكود','الرصيد'],...d.cust.map(a=>[a.acct,a.code,a.balance]),
        [],['الجدول الشهري'],['الشهر','إهلاك','مقدم','مستحق','عهدة','القيود'],
        ...mon.map(r=>[r.month,r.dep,r.pre,r.accr,r.cust,r.entries.join(' | ')])];
      return '\ufeff' + L.map(r => r.map(q).join(',')).join('\n'); };
    return h; };
  E.binds.suggest129 = () => { const s = document.getElementById('sg-start');
    if (s) s.onchange = () => { try { localStorage.setItem('rh_suggest_start', s.value); } catch (e) {} if (window.__render) window.__render(); };
    document.querySelectorAll('[data-z129go]').forEach(x => x.onclick = () => go(x.dataset.z129go)); const c = document.getElementById('sg-csv');
    if (c) c.onclick = () => downloadBlob(new Blob([window.__SGCSV()], { type: 'text/csv;charset=utf-8' }), 'recon-hub-suggestions.csv'); };

  // ---------- 6) custody link + invoice upload ----------
  const CKEY = 'rh_custody129_v1';
  const loadCust = () => { try { return JSON.parse(localStorage.getItem(CKEY) || '[]'); } catch (e) { return []; } };
  const saveCust = v => { try { localStorage.setItem(CKEY, JSON.stringify(v)); } catch (e) {} };
  E.views.custody129 = () => { const list = loadCust();
    const q = new URLSearchParams(location.search);
    const pre = q.get('custody') ? { person: q.get('person') || '', amount: q.get('amount') || '' } : null;
    let h = '<div class="card"><h3>🔗 ' + T('رابط العهدة ورفع الفاتورة', 'Custody link & invoice upload') + '</h3>' +
      '<p class="muted" style="line-height:1.9">' + T('سجّل عهدة على شخص، وابعت له رابط واتساب فيه رابط الرفع. لما يرفع الفاتورة هنا: بنقرأ نصها (PDF نصي أو صورة بـOCR عند توفره)، نتحقق من الرقم الضريبي السعودي (15 رقمًا يبدأ وينتهي بـ3) وهل هي فاتورة ضريبية، وينقص مبلغها من عهدته. البيانات محفوظة في هذا المتصفح فقط (لا خادم)، ورابط واتساب يفتح واتساب ولا يرسل تلقائيًا.', 'Record a custody, send a WhatsApp link with the upload link. On upload we read the invoice text, check the Saudi VAT number and tax-invoice status, and reduce the balance. Data stays in this browser; the WhatsApp link opens WhatsApp, never auto-sends.') + '</p>' +
      '<div class="row"><label>' + T('الشخص', 'Person') + '<input id="cu-person" value="' + esc(pre ? pre.person : '') + '"></label>' +
      '<label>' + T('مبلغ العهدة', 'Custody amount') + '<input id="cu-amount" type="number" value="' + esc(pre ? pre.amount : '') + '"></label>' +
      '<label>' + T('جوال واتساب (9665…)', 'WhatsApp mobile') + '<input id="cu-phone" dir="ltr" placeholder="9665xxxxxxxx"></label>' +
      '<button class="btn big" id="cu-add">➕ ' + T('سجّل العهدة', 'Record custody') + '</button></div>' +
      '<div id="cu-link" style="margin:8px 0;line-height:2"></div></div>';
    h += '<div class="card"><h4>📋 ' + T('العهد المسجلة هنا', 'Custodies recorded here') + '</h4>' +
      (list.length ? '<div style="overflow:auto"><table class="t"><thead><tr><th>' + T('الشخص', 'Person') + '</th><th>' + T('الأصل', 'Original') + '</th><th>' + T('الباقي', 'Remaining') + '</th><th>' + T('تسويات', 'Settlements') + '</th></tr></thead><tbody>' +
        list.map((c, i) => '<tr><td>' + esc(c.person) + '</td><td class="n">' + fmt(c.amount) + '</td><td class="n"><b>' + fmt(c.balance) + '</b></td><td>' +
          (c.settlements || []).map(s => esc(s.date) + ': ' + fmt(s.amount) + (s.vatOk ? ' ✓' + T('رقم ضريبي', 'VAT no.') : '') + (s.isTax ? ' ✓' + T('فاتورة ضريبية', 'tax invoice') : '')).join('<br>') +
          '</td></tr>').join('') + '</tbody></table></div>' : '<div class="hint">' + T('لا عهد بعد.', 'No custodies yet.') + '</div>') + '</div>';
    h += '<div class="card"><h4>🧾 ' + T('رفع فاتورة للتسوية', 'Upload invoice to settle') + '</h4>' +
      '<div class="row"><label>' + T('العهدة', 'Custody') + '<select id="cu-sel">' + list.map((c, i) => '<option value="' + i + '">' + esc(c.person) + ' — ' + fmt(c.balance) + '</option>').join('') + '</select></label>' +
      '<label>' + T('ملف الفاتورة PDF/صورة', 'Invoice PDF/image') + '<input id="cu-file" type="file" accept=".pdf,image/*"></label>' +
      '<label>' + T('المبلغ (لو القراءة ناقصة)', 'Amount (if reading is incomplete)') + '<input id="cu-manual" type="number"></label>' +
      '<button class="btn big" id="cu-settle">✅ ' + T('اقرأ وتحقق وسوّي', 'Read, check & settle') + '</button></div>' +
      '<div id="cu-out" style="line-height:2;margin-top:8px"></div></div>';
    return h; };
  async function readInvoiceFile(file) {
    if (!file) return '';
    if (/pdf$/i.test(file.name) || file.type === 'application/pdf') {
      const lib = window.__RHLIB ? await window.__RHLIB('pdf') : window.pdfjsLib;
      if (!lib) throw new Error('pdf lib');
      lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise; let txt = '';
      for (let p = 1; p <= Math.min(doc.numPages, 5); p++) { const pg = await doc.getPage(p);
        const tc = await pg.getTextContent(); txt += tc.items.map(i => i.str).join(' ') + '\n'; }
      return txt; }
    // image: lazy OCR (Tesseract from jsDelivr, allowed by CSP); honest fallback
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = ok; s.onerror = no; document.body.appendChild(s); });
    const r = await window.Tesseract.recognize(file, 'ara+eng');
    return (r && r.data && r.data.text) || ''; }
  E.binds.custody129 = () => {
    const add = document.getElementById('cu-add');
    if (add) add.onclick = () => { const person = document.getElementById('cu-person').value.trim();
      const amount = R2(document.getElementById('cu-amount').value), phone = document.getElementById('cu-phone').value.replace(/\D/g, '');
      if (!person || !(amount > 0)) { H().toast(T('اكتب الشخص والمبلغ', 'Enter person and amount')); return; }
      const list = loadCust(); list.push({ person, amount, balance: amount, phone, date: new Date().toISOString().slice(0, 10), settlements: [] }); saveCust(list);
      const link = location.origin + location.pathname + '?custody=1&person=' + encodeURIComponent(person) + '&amount=' + amount;
      const msg = T('عليك عهدة ' + fmt(amount) + '. ارفع فاتورة التسوية من الرابط: ', 'Custody ' + fmt(amount) + '. Upload your settlement invoice: ') + link;
      document.getElementById('cu-link').innerHTML = '🔗 <a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(link) + '</a>' +
        (phone ? '<br>💬 <a href="https://wa.me/' + phone + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">' + T('ابعتها واتساب (يفتح واتساب، الإرسال عليك)', 'Send via WhatsApp (opens WhatsApp; you press send)') + '</a>' : '');
      H().toast(T('اتسجلت العهدة على ' + person, 'Custody recorded')); };
    const st = document.getElementById('cu-settle');
    if (st) st.onclick = async () => { const out = document.getElementById('cu-out');
      const list = loadCust(), i = +document.getElementById('cu-sel').value, c = list[i];
      if (!c) { out.textContent = T('سجّل عهدة الأول.', 'Record a custody first.'); return; }
      out.textContent = '⏳ ' + T('بقرأ الفاتورة…', 'Reading invoice…');
      let parsed = { vatNumbers: [], vatOk: false, isTaxInvoice: false, total: null, vatAmount: null };
      try { parsed = parseInvoiceText(await readInvoiceFile(document.getElementById('cu-file').files[0])); }
      catch (e) { out.innerHTML = '⚠ ' + T('القراءة التلقائية ما كملتش (مكتبة/نت). اكتب المبلغ يدويًا ودوس تاني.', 'Auto-reading failed (library/network). Type the amount manually and retry.'); }
      const manual = R2(document.getElementById('cu-manual').value);
      const amount = manual > 0 ? manual : parsed.total;
      if (!(amount > 0)) { out.innerHTML += '<br>⚠ ' + T('ما لقيناش مبلغ الفاتورة في النص. اكتبه يدويًا.', 'Invoice amount not found in text. Type it manually.'); return; }
      const d = custodyDeduct(c.balance, amount);
      if (!d.ok) { out.innerHTML = '⚠ ' + T('المبلغ ' + fmt(amount) + ' أكبر من باقي العهدة ' + fmt(c.balance) + ' بزيادة ' + fmt(d.excess || 0) + '. ما اتخصمش حاجة.', 'Amount exceeds remaining custody. Nothing deducted.'); return; }
      c.balance = d.balance; c.settlements = c.settlements || [];
      c.settlements.push({ date: new Date().toISOString().slice(0, 10), amount, vatOk: parsed.vatOk, isTax: parsed.isTaxInvoice, vatNumbers: parsed.vatNumbers });
      saveCust(list);
      out.innerHTML = '✅ ' + T('اتسوّى ' + fmt(amount) + ' من عهدة ' + esc(c.person) + '، الباقي ' + fmt(c.balance) + '.', 'Settled ' + fmt(amount) + ', remaining ' + fmt(c.balance) + '.') +
        '<br>' + T('الرقم الضريبي: ', 'VAT number: ') + (parsed.vatNumbers.length ? esc(parsed.vatNumbers.join('، ')) + (parsed.vatOk ? ' ✓ ' + T('شكله صحيح (15 رقمًا يبدأ وينتهي بـ3)', 'valid format') : ' ⚠ ' + T('شكله غير صحيح', 'invalid format')) : T('مش ظاهر في النص المقروء', 'not found in read text')) +
        '<br>' + T('فاتورة ضريبية؟ ', 'Tax invoice? ') + (parsed.isTaxInvoice ? '✓ ' + T('أيوه حسب النص', 'yes per text') : '⚠ ' + T('مش مؤكدة من النص، راجع الأصل', 'not confirmed from text, check original')) +
        (parsed.vatAmount != null ? '<br>' + T('ضريبة القيمة المضافة في الفاتورة: ', 'VAT amount: ') + fmt(parsed.vatAmount) : ''); };
  };
  E.tabs.push(['explainall', '📖 شرح كل الأدوات — صفحة واحدة']);
  E.tabs.push(['export129', '⬇ التصدير Excel/PDF/PowerPoint/Power BI']);
  E.tabs.push(['suggest129', '🧾 اقتراحات إهلاك/مقدم/مستحق/تسويات']);
  E.tabs.push(['custody129', '🔗 رابط العهدة ورفع الفاتورة']);
  window.__Z129 = api;
})();
