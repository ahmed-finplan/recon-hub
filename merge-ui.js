/* merge-ui.js - generic merge/join page (Power Query "Merge queries" style) for any files */
(function () {
  'use strict';
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const M = { ds: [], L: 0, R: 1, lk: [0], rk: [0], type: 'left', trim: true, ci: true, zeros: true, num: true, hdr: {}, res: null, name: '' };
  const TYPES = [['inner', 'المتطابق فقط', 'Inner: matching only'], ['left', 'كل الأول + المتطابق من الثاني', 'Left Outer: all of first + matches'], ['right', 'كل الثاني + المتطابق من الأول', 'Right Outer: all of second + matches'], ['full', 'الكل من الطرفين', 'Full Outer: everything'], ['leftanti', 'في الأول وليس في الثاني', 'Left Anti: in first, not in second'], ['rightanti', 'في الثاني وليس في الأول', 'Right Anti: in second, not in first']];
  /* CSV writing, one safe path for every download/append: quote cells that
     contain the separator, a quote, CR/LF, a semicolon, or edge spaces
     (quotes doubled), and neutralize spreadsheet formulas (= + - @ | %
     after leading spaces/tabs) with a leading apostrophe - a merely quoted
     "=2+2" still executes in Excel. Plain signed numbers stay numeric. */
  function csvCell(v) { if (typeof v === 'number') return String(v); let t = String(v === null || v === undefined ? '' : v);
    const probe = t.replace(/^[\s\uFEFF]+/, '');
    if (/^[=+\-@|%]/.test(probe) && !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(probe.trim())) t = "'" + t;
    return /[",\r\n;]/.test(t) || /^\s|\s$/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
  const csvText = aoa => '\ufeff' + aoa.map(r => r.map(csvCell).join(',')).join('\r\n');
  window.__MERGECSV = { cell: csvCell, text: csvText };
  function mk(name, aoa, hr) {
    aoa = aoa.filter(r => r.some(c => String(c).trim() !== '')); hr = hr || 0;
    const isNum = c => typeof c === 'number' || /^-?[\d,.]+$/.test(String(c).trim());
    let top = (aoa[hr] || []).map(c => String(c).trim()), start = hr + 1;
    const nx = aoa[hr + 1];
    if (nx && nx.some(c => String(c).trim() !== '') && !nx.some(c => isNum(c) && String(c).trim() !== '') && nx.filter(c => String(c).trim() !== '').length < top.length) {
      let carry = ''; const sub = nx.map(c => String(c).trim());
      top = top.map((t, i) => { if (t) carry = t; const u = t || (sub[i] ? carry : ''); return u && sub[i] && u !== sub[i] ? u + ' / ' + sub[i] : (u || sub[i]); });
      start = hr + 2;
    }
    let rows = aoa.slice(start); let keep = top.map((h, i) => !(h === '' && rows.every(r => String(r[i] === undefined ? '' : r[i]).trim() === '')));
    const idx = keep.map((k, i) => k ? i : -1).filter(i => i >= 0);
    const seen = {}; const heads = idx.map(i => { let h = top[i] || (T('عمود', 'Column') + (i + 1)); seen[h] = (seen[h] || 0) + 1; return seen[h] > 1 ? h + '.' + seen[h] : h; });
    rows = rows.map(r => idx.map(i => r[i] === undefined ? '' : r[i]));
    return { name, aoa, hr, heads, rows };
  }
  async function add(files) {
    for (const f of files) {
      const buf = await f.arrayBuffer();
      if (/\.(csv|txt)$/i.test(f.name)) { let t = new TextDecoder('utf-8').decode(buf); if (/\uFFFD/.test(t.slice(0, 4000))) t = new TextDecoder('windows-1256').decode(buf); M.ds.push(mk(f.name, window.Acct.parseCSV(t))); }
      else { const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: false }); wb.SheetNames.forEach(sn => { const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' }); if (aoa.length > 1) M.ds.push(mk(f.name + ' / ' + sn, aoa)); }); }
    }
    if (M.ds.length > 1 && M.R === M.L) M.R = 1; M.res = null; window.__render();
  }
  function norm(v) {
    let s = v === null || v === undefined ? '' : String(v);
    if (M.trim) s = s.replace(/[\u200E\u200F\u00A0]/g, ' ').replace(/\s+/g, ' ').trim();
    if (M.ci) s = s.toLowerCase();
    if (M.zeros && /^0*\d+(\.0+)?$/.test(s)) s = s.replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
    else if (M.num && /^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = String(+s.replace(/\./g, '').replace(',', '.')); /* European 1.234,56 = 1234.56 */
    else if (M.num && /^-?\d+,\d{1,2}$/.test(s)) s = String(+s.replace(',', '.'));
    else if (M.num && /^-?\d+\.\d+$/.test(s)) s = String(+s);
    return s;
  }
  const key = (row, idx) => idx.map(i => norm(row[i])).join('\u0001');
  function run() {
    const A = M.ds[M.L], B = M.ds[M.R]; if (!A || !B) return null;
    const lk = M.lk.slice(0, 3), rk = M.rk.slice(0, 3); const idx = new Map(); B.rows.forEach((r, i) => { const k = key(r, rk); if (!k.replace(/\u0001/g, '')) return; (idx.get(k) || idx.set(k, []).get(k)).push(i); });
    const usedB = new Set(); const out = []; const nb = B.heads.length, na = A.heads.length; const emptyA = Array(na).fill(''), emptyB = Array(nb).fill('');
    let matched = 0;
    A.rows.forEach(r => { const k = key(r, lk); const hit = k.replace(/\u0001/g, '') ? idx.get(k) : null; if (hit) { matched++; hit.forEach(j => usedB.add(j)); if (!/anti/.test(M.type)) hit.forEach(j => out.push(r.concat(B.rows[j]))); } else if (M.type === 'left' || M.type === 'full') out.push(r.concat(emptyB)); else if (M.type === 'leftanti') out.push(r); });
    if (M.type === 'right' || M.type === 'full') B.rows.forEach((r, j) => { if (!usedB.has(j)) out.push(emptyA.concat(r)); });
    if (M.type === 'right') { /* matched rows already added; keep */ }
    let heads = M.type === 'leftanti' ? A.heads.slice() : M.type === 'rightanti' ? B.heads.slice() : A.heads.concat(B.heads.map(h => A.heads.includes(h) ? h + '.2' : h));
    let rows = out; if (M.type === 'rightanti') rows = B.rows.filter((r, j) => !usedB.has(j));
    return { heads, rows, matched, total: A.rows.length, unmatchedA: A.rows.length - matched, unmatchedB: B.rows.length - usedB.size, dupB: [...idx.values()].filter(x => x.length > 1).length };
  }
  const sel = (id, ds, v) => '<select id="' + id + '">' + ds.map((d, i) => '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + esc(nameOf(d)) + ' (' + d.rows.length + ')</option>').join('') + '</select>';
  const cols = (id, d, vals, n) => [0, 1, 2].slice(0, n).map(k => '<select data-c="' + id + k + '"><option value="">' + (k ? T('(عمود إضافي اختياري)', '(optional extra column)') : '') + '</option>' + d.heads.map((h, i) => '<option value="' + i + '"' + (vals[k] === i ? ' selected' : '') + '>' + esc(h) + '</option>').join('') + '</select>').join(' ');

  // ---- append (stack files with the same structure) and suggested join pairs
  const sig = d => d.heads.map(h => String(h).trim().toLowerCase()).join('|');
  function groups() { const g = {}; M.ds.forEach((d, i) => { (g[sig(d)] = g[sig(d)] || []).push(i); }); return Object.values(g).filter(a => a.length > 1); }
  let sgCache = { n: -1, v: [] };
  function suggest() {
    const n = M.ds.map(d => d.rows.length).join(','); if (sgCache.n === n) return sgCache.v; const sets = M.ds.slice(0, 14).map(d => d.heads.slice(0, 14).map((h, c) => { const s = new Set(); d.rows.slice(0, 3000).forEach(r => { const v = norm(r[c]); if (v) s.add(v); }); return s; }));
    const out = []; for (let a = 0; a < sets.length; a++) for (let b = a + 1; b < sets.length; b++) sets[a].forEach((sa, ca) => sets[b].forEach((sb, cb) => { if (sa.size < 3 || sb.size < 3) return; let m = 0; sa.forEach(v => { if (sb.has(v)) m++; }); const r = m / Math.min(sa.size, sb.size); if (m >= 3 && r >= 0.4) out.push({ a, b, ca, cb, m, r }); }));
    out.sort((x, y) => y.r * Math.log(y.m + 1) - x.r * Math.log(x.m + 1)); const seen = new Set(), v = []; out.forEach(o => { const k = o.a + '-' + o.b; if (!seen.has(k) || v.filter(x => x.a === o.a && x.b === o.b).length < 2) { seen.add(k); v.push(o); } }); sgCache = { n, v: v.slice(0, 10) }; return sgCache.v;
  }
  function appendCard() {
    const G = groups(); let h = '<div class="card"><h3>' + T('١. إلحاق (ملفات بنفس الهيكل، واحد تحت الآخر)', '1. Append (same-structure files, stacked)') + '</h3>';
    if (!G.length) return h + '<div class="hint">' + T('لا توجد ملفات محمّلة بنفس الأعمدة بالضبط. الملفات المختلفة الهيكل تبقى منفصلة ولا تُلحق. إن كانت أعمدتها متشابهة لكن بأسماء مختلفة عدّل صف العناوين أدناه.', 'No loaded files share exactly the same columns. Different-structure files stay separate and are not appended.') + '</div></div>';
    h += '<div class="hint">' + T('الملفات التالية لها نفس الأعمدة تمامًا ويمكن إلحاقها. يُضاف عمود «المصدر» باسم الملف.', 'These files share exactly the same columns and can be appended. A Source column with the file name is added.') + '</div>' + G.map((g, k) => '<div class="qs"><b>' + g.map(i => esc(M.ds[i].name)).join(' + ') + '</b> <span>' + g.reduce((t, i) => t + M.ds[i].rows.length, 0) + T(' صف', ' rows') + ' <button class="btn sm" data-ap="' + k + '">' + T('إلحاق وإضافة كجدول جديد', 'Append as a new table') + '</button></span></div>').join('') + '</div>';
    return h;
  }

  const KINDS = [
    [h => { const x=h.map(v=>String(v).replace(/^\uFEFF/,'').trim().toLowerCase()); return ['date','description','debit','credit','balance'].every(v=>x.includes(v)) || (x.includes('التاريخ')&&x.includes('البيان')&&x.includes('مدين')&&x.includes('دائن')&&x.some(v=>/رصيد/.test(v))); }, 'كشف حساب البنك'],
    [h => h.includes('الحساب الفرعي') && h.includes('نسبة'), 'تقرير مراكز التكلفة'],
    [h => h.includes('رقم القيد') && (h.some(x => /معّ?رف|تحويل/.test(x)) || h.some(x => /موظف/.test(x))) && h.some(x => /الرصيد/.test(x)), 'تقرير كشف حساب العملاء'],
    [h => ['التاريخ', 'كود الحساب', 'مدين', 'دائن'].every(x => h.includes(x)), 'تقرير قيود اليومية'],
    [h => h.includes('الكود') && h.some(x => /الأرصدة/.test(x)), 'تقرير ميزان مراجعة أرصدة'],
    [h => h.includes('مدين الفترة') || (h.includes('الكود') && h.includes('الاسم') && h.some(x => /^مدين/.test(x)) && h.some(x => /^دائن/.test(x)) && !h.includes('التاريخ')), 'تقرير ميزان مراجعة أرصدة'],
    [h => h.includes('كود الحساب') && h.includes('اسم الحساب'), 'دليل الحسابات'],
    [h => h.includes('نوع العميل') || h.includes('جهة حكومية'), 'بيانات العملاء'],
    [h => h.includes('الرقم الضريبي') && h.some(x => /تعريف التسجيل/.test(x)), 'بيانات الموردين']
  ];
  const NK = [[/bank[-_ ]?statement|كشف[-_ ]?(?:حساب[-_ ]?)?بنك/i, 'كشف حساب البنك'], [/invoice_?pay|payments/i, 'مدفوعات الفواتير'], [/invoices/i, 'الفواتير'], [/treasur/i, 'الخزائن والبنوك'], [/product/i, 'المنتجات'], [/stock/i, 'حركات المخزون'], [/stores/i, 'المخازن'], [/expenses/i, 'المصروفات'], [/incomes/i, 'الإيرادات'], [/income-statement|isr/i, 'تقرير قائمة الدخل'], [/balance-sheet|bsr/i, 'تقرير الميزانية العمومية'], [/clients/i, 'بيانات العملاء'], [/suppliers/i, 'بيانات الموردين'], [/coa|journal_accounts/i, 'دليل الحسابات'], [/trial/i, 'تقرير ميزان مراجعة أرصدة'], [/journals/i, 'تقرير قيود اليومية']];
  function kindOf(name, heads) { if (/مورد/.test(String(name)) && /كشف/.test(String(name))) return 'تقرير كشف حساب الموردين'; if (/ميزان/.test(String(name)) && /مجاميع/.test(String(name))) return 'تقرير ميزان مراجعة مجاميع وأرصدة'; const h = (heads || []).map(x => String(x).trim()); for (const k of KINDS) { try { if (k[0](h)) return k[1]; } catch (e) { } } for (const k of NK) if (k[0].test(String(name))) return k[1]; return ''; }
  const KIND_EN = { 'كشف حساب البنك': 'Bank statement', 'تقرير مراكز التكلفة': 'Cost-center report', 'تقرير كشف حساب العملاء': 'Client statement report', 'تقرير كشف حساب الموردين': 'Supplier statement report', 'تقرير قيود اليومية': 'Journal entries report', 'تقرير ميزان مراجعة أرصدة': 'Trial balance (balances)', 'تقرير ميزان مراجعة مجاميع وأرصدة': 'Trial balance (totals and balances)', 'دليل الحسابات': 'Chart of accounts', 'بيانات العملاء': 'Client data', 'بيانات الموردين': 'Supplier data', 'مدفوعات الفواتير': 'Invoice payments', 'الفواتير': 'Invoices', 'الخزائن والبنوك': 'Treasuries and banks', 'المنتجات': 'Products', 'حركات المخزون': 'Stock movements', 'المخازن': 'Stores', 'المصروفات': 'Expenses', 'الإيرادات': 'Incomes', 'تقرير قائمة الدخل': 'Income statement report', 'تقرير الميزانية العمومية': 'Balance sheet report' };
  const kindDisp = k => en() ? (KIND_EN[k] || k) : k;
  const nameOf = d => { const k = kindOf(d.name, d.heads || d.headers); return k ? kindDisp(k) + ' — ' + d.name : d.name; };
  window.__arKind = kindOf;
  const PAIRS = [
    ['تقرير ميزان مراجعة أرصدة', 'بيانات العملاء', 'الاسم ↔ الاسم', 'Name ↔ Name'], ['تقرير ميزان مراجعة أرصدة', 'بيانات الموردين', 'الاسم ↔ الاسم', 'Name ↔ Name'], ['تقرير ميزان مراجعة أرصدة', 'دليل الحسابات', 'الكود ↔ كود الحساب', 'Code ↔ Account code'],
    ['تقرير قيود اليومية', 'دليل الحسابات', 'كود الحساب ↔ كود الحساب', 'Account code ↔ Account code'], ['بيانات العملاء', 'الفواتير', 'الكود ↔ معرف العميل', 'Code ↔ Client id'], ['تقرير كشف حساب العملاء', 'تقرير مراكز التكلفة', 'لا يوجد عمود مشترك: الربط عبر اسم العميل واسم المشروع (زر التنظيف الجاهز)', 'No shared column: link via client name and project name (ready cleanup button)']
  ];
  function pairsCard() {
    const ks = M.ds.map(d => kindOf(d.name, d.heads)).filter(Boolean); if (ks.length < 2) return '';
    const ok = PAIRS.filter(p => ks.includes(p[0]) && ks.includes(p[1])); if (!ok.length) return '';
    return '<div class="card" style="border:2px solid #16a34a"><h3>' + T('ما الذي يرتبط بماذا (حسب الملفات التي رفعتها)', 'What links to what (from your uploaded files)') + '</h3>' + ok.map(p => '<div class="qs"><b>' + esc(kindDisp(p[0])) + ' ↔ ' + esc(kindDisp(p[1])) + '</b> <span>' + esc(T(p[2], p[3])) + '</span></div>').join('') + '</div>';
  }
  function suggestCard() {
    if (M.ds.length < 2) return ''; const S = suggest(); let h = '<div class="card"><h3>' + T('٢. روابط مقترحة (أعمدة متشابهة القيم بين ملفاتك)', '2. Suggested links (similar-valued columns across your files)') + '</h3>';
    if (!S.length) return h + '<div class="hint">' + T('لم أجد أعمدة مشتركة القيم بوضوح. اختر الملفين والأعمدة يدويًا بالأسفل.', 'No clearly shared-value columns found. Pick the files and columns manually below.') + '</div></div>';
    return h + '<div class="hint">' + T('اضغط رابطًا لضبط الدمج تلقائيًا ثم راجع النتيجة. لربط 3 أو 4 جداول: ادمج اثنين، اضغط «إضافة النتيجة كجدول جديد»، ثم اربط الناتج بالثالث.', 'Click a link to set up the merge, then review. For 3-4 tables: merge two, add the result as a new table, then link it to the third.') + '</div>' + S.map((o, k) => '<div class="qs"><b>' + esc(nameOf(M.ds[o.a])) + ' [' + esc(M.ds[o.a].heads[o.ca]) + '] ↔ ' + esc(nameOf(M.ds[o.b])) + ' [' + esc(M.ds[o.b].heads[o.cb]) + ']</b> <span>' + o.m + T(' قيمة مشتركة (', ' shared values (') + Math.round(o.r * 100) + '%) <button class="btn sm" data-sp="' + k + '">' + T('استخدم هذا الربط', 'Use this link') + '</button></span></div>').join('') + '</div>';
  }
  function view() {
    let h = '<div class="card"><h3>' + T('دمج وربط الملفات (مثل دمج الاستعلامات في Power Query)', 'Merge and link files (like Merge Queries in Power Query)') + '</h3><div class="hint">' + T('ارفع أي ملفات CSV أو Excel (كل ورقة تظهر كجدول مستقل). اختر الملفين وعمود الربط (حتى 3 أعمدة)، ونوع الدمج، وشاهد النتيجة ثم حمّلها. النتيجة يمكن إضافتها كجدول جديد لدمجها مع ملف ثالث. كل شيء داخل المتصفح.', 'Upload any CSV or Excel files (each sheet is its own table). Pick the two files, link columns (up to 3) and merge type, preview, then download. The result can be added as a new table to merge with a third file. Everything stays in the browser.') + '</div><div class="drop" id="mdrop">' + T('اسحب الملفات هنا أو اضغط للاختيار', 'Drop files here or click to choose') + '</div><input type="file" id="mfi" multiple accept=".csv,.txt,.xls,.xlsx" hidden></div>';
    h = '<div class="card" style="border:2px solid #16a34a"><h3>' + T('الأسهل: ربط جاهز بدون اختيار أعمدة', 'Easiest: ready link, no column picking') + '</h3><div class="row"><button class="btn big" data-goto="flat">' + T('تنظيف الكشفين الخام وربطهما (كشف حساب العميل + تقرير مراكز التكلفة) + محوري', 'Clean and link the two raw statements (client statement + cost-center report) + pivot') + '</button><button class="btn big" data-goto="cclink">' + T('كشف العميل / المورد + مراكز التكلفة (مجمّع بالعميل وبنود المصروفات)', 'Client/supplier statement + cost centers (grouped by client and expense lines)') + '</button></div></div>' + h;
    h += pairsCard() + appendCard() + suggestCard();
    if (M.ds.length < 2) return h + '<div class="card">' + (M.ds.length ? T('ملف واحد محمّل: ', 'One file loaded: ') + esc(M.ds[0].name) + T('. ارفع ملفًا ثانيًا للدمج.', '. Upload a second file to merge.') : T('لم يتم رفع ملفات بعد.', 'No files uploaded yet.')) + '</div>';
    const A = M.ds[M.L], B = M.ds[M.R];
    h += '<div class="card"><h3>' + T('الجداول المحمّلة', 'Loaded tables') + '</h3>' + M.ds.map((d, i) => '<div class="qs"><i>' + (i + 1) + '</i><b>' + esc(nameOf(d)) + '</b><span>' + d.rows.length + T(' صف، ', ' rows, ') + d.heads.length + T(' عمود. صف العناوين رقم ', ' columns. Header row no. ') + '<input type="number" min="1" data-hr="' + i + '" value="' + (d.hr + 1) + '" style="width:60px"> <button class="btn sm" data-rm="' + i + '">' + T('حذف', 'Delete') + '</button></span></div>').join('') + '</div>';
    h += '<div class="card"><div class="grid2"><div><label>' + T('الجدول الأول (الأساس)', 'First table (base)') + '</label>' + sel('mL', M.ds, M.L) + '<br><label>' + T('عمود الربط', 'Link column') + '</label><br>' + cols('l', A, M.lk, 3) + '</div><div><label>' + T('الجدول الثاني', 'Second table') + '</label>' + sel('mR', M.ds, M.R) + '<br><label>' + T('عمود الربط', 'Link column') + '</label><br>' + cols('r', B, M.rk, 3) + '</div></div>';
    h += '<div style="margin-top:8px"><label>' + T('نوع الدمج', 'Merge type') + '</label> <select id="mT">' + TYPES.map(t => '<option value="' + t[0] + '"' + (M.type === t[0] ? ' selected' : '') + '>' + T(t[1], t[2]) + '</option>').join('') + '</select></div>';
    h += '<div style="margin-top:8px">' + T('تنظيف قيمة الربط قبل المقارنة:', 'Clean link values before comparing:') + ' <label><input type="checkbox" id="mtr"' + (M.trim ? ' checked' : '') + '> ' + T('حذف المسافات', 'Trim spaces') + '</label> <label><input type="checkbox" id="mci"' + (M.ci ? ' checked' : '') + '> ' + T('تجاهل حالة الأحرف', 'Ignore case') + '</label> <label><input type="checkbox" id="mz"' + (M.zeros ? ' checked' : '') + '> ' + T('تجاهل الأصفار البادئة (0004 = 4)', 'Ignore leading zeros (0004 = 4)') + '</label> <label><input type="checkbox" id="mn"' + (M.num ? ' checked' : '') + '> ' + T('توحيد الأرقام العشرية', 'Normalize decimal numbers') + '</label></div></div>';
    const R = run(); M.res = R;
    if (R) {
      if (R.total && (R.matched === 0 || R.matched / R.total < 0.05)) h += '<div class="card" style="border:2px solid #dc2626;background:#fef2f2"><b>' + T('تنبيه: لا يوجد تطابق تقريبًا (', 'Warning: almost no matches (') + R.matched + T(' من ', ' of ') + R.total + ').</b> ' + T('غالبًا الملفان لا يشتركان في هذا العمود (مثلاً مراكز التكلفة مع العملاء). جرّب عمودًا آخر، أو استخدم الأزرار الجاهزة في أعلى الصفحة. ربط مراكز التكلفة يكون عبر اسم المشروع أو العميل وليس عبر الكود.', 'The files probably do not share this column (e.g. cost centers with clients). Try another column, or the ready buttons at the top. Cost centers link via project/client name, not code.') + '</div>';
      h += '<div class="kpis"><div class="kpi"><small>' + T('صفوف النتيجة', 'Result rows') + '</small><div>' + R.rows.length + '</div></div><div class="kpi ok"><small>' + T('صفوف الأول لها مطابق', 'First-table rows matched') + '</small><div>' + R.matched + ' / ' + R.total + '</div></div><div class="kpi ' + (R.unmatchedA ? 'bad' : '') + '"><small>' + T('الأول بلا مطابق', 'First unmatched') + '</small><div>' + R.unmatchedA + '</div></div><div class="kpi ' + (R.unmatchedB ? 'bad' : '') + '"><small>' + T('الثاني بلا مطابق', 'Second unmatched') + '</small><div>' + R.unmatchedB + '</div></div><div class="kpi"><small>' + T('مفاتيح مكررة في الثاني', 'Duplicate keys in second') + '</small><div>' + R.dupB + '</div></div></div>';
      h += '<div class="card"><h3>' + T('معاينة النتيجة', 'Result preview') + '</h3><div class="tbl"><table><thead><tr>' + R.heads.map(x => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>' + R.rows.slice(0, 50).map(r => '<tr>' + r.map(v => '<td>' + esc(typeof v === 'number' ? Math.round(v * 100) / 100 : v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div><div class="hint">' + T('تظهر أول 50 صفًا من ', 'Showing first 50 of ') + R.rows.length + T('. التحميل يحتوي كل الصفوف.', ' rows. Downloads contain all rows.') + '</div><div style="margin-top:8px"><button class="btn" id="mx">' + T('تحميل Excel', 'Download Excel') + '</button> <button class="btn" id="mc">' + T('تحميل CSV', 'Download CSV') + '</button> <button class="btn" id="ma">' + T('إضافة النتيجة كجدول جديد', 'Add result as a new table') + '</button></div></div>';
    }
    return h;
  }
  function bind() {
    document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { window.__S.tab = b.dataset.goto; window.__render(); });
    const dz = $('mdrop'), fi = $('mfi'); if (dz) { dz.onclick = () => fi.click(); fi.onchange = () => add([...fi.files]); dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); add([...e.dataTransfer.files]); }; }
    const on = (id, fn) => { const e = $(id); if (e) e.onchange = () => { fn(e); window.__render(); }; };
    on('mL', e => { M.L = +e.value; M.lk = [0]; }); on('mR', e => { M.R = +e.value; M.rk = [0]; }); on('mT', e => M.type = e.value);
    on('mtr', e => M.trim = e.checked); on('mci', e => M.ci = e.checked); on('mz', e => M.zeros = e.checked); on('mn', e => M.num = e.checked);
    document.querySelectorAll('select[data-c]').forEach(s => s.onchange = () => { const side = s.dataset.c[0], k = +s.dataset.c[1]; const arr = side === 'l' ? M.lk : M.rk; if (s.value === '') arr.splice(k, 1); else arr[k] = +s.value; window.__render(); });
    document.querySelectorAll('input[data-hr]').forEach(i => i.onchange = () => { const d = M.ds[+i.dataset.hr]; M.ds[+i.dataset.hr] = Object.assign(mk(d.name, d.aoa, Math.max(0, (+i.value || 1) - 1))); window.__render(); });
    document.querySelectorAll('button[data-rm]').forEach(b => b.onclick = () => { M.ds.splice(+b.dataset.rm, 1); M.L = 0; M.R = Math.min(1, M.ds.length - 1); M.lk = [0]; M.rk = [0]; window.__render(); });
    document.querySelectorAll('button[data-ap]').forEach(b => b.onclick = async () => { const g = groups()[+b.dataset.ap]; if (!g) return; const heads = M.ds[g[0]].heads.concat([T('المصدر', 'Source')]); const rows = []; g.forEach(i => M.ds[i].rows.forEach(r => rows.push(r.concat([M.ds[i].name])))); const csv = csvText([heads].concat(rows)); await window.__INTAKE.intake([new File([csv], T('ملحق-', 'appended-') + g.length + T('-ملفات-', '-files-') + Date.now().toString(36) + '.csv', { type: 'text/csv' })]); H().toast(T('تم الإلحاق وأضيف الجدول لكل التقارير', 'Appended and added to all reports')); });
    document.querySelectorAll('button[data-sp]').forEach(b => b.onclick = () => { const o = suggest()[+b.dataset.sp]; if (!o) return; M.L = o.a; M.R = o.b; M.lk = [o.ca]; M.rk = [o.cb]; M.type = 'left'; window.__render(); window.scrollTo(0, 400); });
    const aoa = () => [M.res.heads].concat(M.res.rows);
    const x = $('mx'); if (x) x.onclick = () => H().download([[T('النتيجة', 'Result'), aoa()]], 'merge-result.xlsx');
    const c = $('mc'); if (c) c.onclick = () => { const csv = csvText(aoa()); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'merge-result.csv'; a.click(); };
    const ad = $('ma'); if (ad) ad.onclick = () => { M.ds.push(mk(T('نتيجة دمج ', 'Merge result ') + (M.ds.length + 1), aoa())); M.L = M.ds.length - 1; M.R = 0; M.lk = [0]; M.rk = [0]; H().toast(T('أضيفت النتيجة كجدول جديد', 'Result added as a new table')); window.__render(); };
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['merge', T('🔗 ربط بين الملفات (إلحاق / دمج)', '🔗 Link files (append / merge)')]); EXT.views.merge = view; EXT.binds.merge = bind; window.__MERGE = M; window.__mergeAdd = add;
})();
