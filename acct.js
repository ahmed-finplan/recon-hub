/* acct.js - Power Query-style pipelines for ERP exports (trial balance, chart of accounts, customers, suppliers,
   customer statements, cost-center ledgers, sales lines) + financial statements + project profitability.
   Pure functions, no DOM. Works in browser (window.Acct) and node (module.exports). */
(function (root) {
  'use strict';
  const isNum = v => typeof v === 'number' && isFinite(v);
  const S = v => v === null || v === undefined ? '' : String(v).replace(/\u00a0/g, ' ').trim();
  const BAD = { n: 0, ex: [] };
  function num(v) {
    if (isNum(v)) return v;
    const C = root.Core || (typeof require === 'function' ? (function () { try { return require('./core.js'); } catch (e) { return null; } })() : null);
    if (C && C.toNum) { const r = C.toNum(v); if (r === null && S(v) !== '' && !/^[-–—_.]+$/.test(S(v))) { BAD.n++; if (BAD.ex.length < 5) BAD.ex.push(S(v)); } return r; }
    const s = S(v).replace(/[,\s]|ر\.س|SAR/g, ''); if (s === '' || !/^-?\(?[\d.]+\)?$/.test(s)) return null;
    const n = parseFloat(s.replace(/[()]/g, '')); return isFinite(n) ? (/^\(/.test(s) ? -n : n) : null;
  }
  const n0 = v => { const n = num(v); return n === null ? 0 : n; };
  function isoDate(v) {
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    if (isNum(v) && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
    const s = S(v), ok = (y, mo, d) => { y = +y; mo = +mo; d = +d; if (mo < 1 || mo > 12 || d < 1 || y < 1900 || y > 2200) return false; const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d; };
    let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/); if (m) return ok(m[3], m[2], m[1]) ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : null;
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m && ok(m[1], m[2], m[3]) ? m[1] + '-' + m[2] + '-' + m[3] : null;
  }
  function parseCSV(text) {
    text = text.replace(/^\uFEFF+/, ''); const rows = []; let row = [], f = '', q = false, i = 0; const n = text.length;
    while (i < n) {
      const c = text[i];
      if (q) {
        if (c === '"') { const nx = text[i + 1]; if (nx === '"') { f += '"'; i += 2; continue; } if (nx === ',' || nx === '\n' || nx === '\r' || nx === undefined) { q = false; i++; continue; } f += '"'; i++; continue; }
        f += c; i++; continue;
      }
      if (c === '"' && f === '') { q = true; i++; continue; }
      if (c === ',') { row.push(f); f = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; i++; continue; }
      f += c; i++;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  // table = {cols:[names], rows:[{col:val}]}
  const T = (cols, rows) => ({ cols, rows });
  const fromAoa = (aoa, headerRow) => { const h = (aoa[headerRow] || []).map((x, i) => S(x) || ('Column' + (i + 1))); const seen = {}; const cols = h.map(x => { seen[x] = (seen[x] || 0) + 1; return seen[x] > 1 ? x + '_' + (seen[x] - 1) : x; }); return T(cols, aoa.slice(headerRow + 1).map(r => { const o = {}; cols.forEach((c, i) => o[c] = r[i] === undefined ? '' : r[i]); return o; })); };

  // ---- step recorder (the "Applied Steps" panel)
  function Pipe(name, desc, t) { this.name = name; this.desc = desc; this.steps = []; this.t = t; }
  Pipe.prototype.step = function (label, m, fn) {
    const before = this.t.rows.length; const t = fn(this.t) || this.t; this.t = t;
    this.steps.push({ label, m, rows: t.rows.length, before, cols: t.cols.slice(), preview: t.rows.slice(0, 5).map(r => t.cols.map(c => r[c])) });
    return this;
  };
  const toAoa = t => [t.cols].concat(t.rows.map(r => t.cols.map(c => r[c])));

  // ---- detection
  function detect(aoa, fname) {
    const flat = (aoa.slice(0, 4).map(r => r.map(S).join('|')).join('||'));
    const h0 = (aoa[0] || []).map(S).join('|');
    if (/كود الحساب/.test(h0) && /مستوى|مستوي/.test(h0)) return 'coa';
    if (/الأرصدة/.test(h0) && /الكود/.test(h0)) return 'tb';
    if (/رقم القيد/.test(h0) && /معّرف|معرف للتحويل/.test(h0)) return 'stmt';
    if (/المعرف/.test(h0) && /الحساب الفرعي/.test(h0)) return 'cc';
    if (/كود المنتج/.test(h0) && /رقم الفاتورة/.test(h0)) return 'sales';
    if (/نوع العميل|تفاصيل العميل/.test(h0)) return 'clients';
    if (/الرقم الضريبي/.test(h0) && /تعريف التسجيل/.test(h0)) return 'suppliers';
    if (/الأرصدة|مدين \(SAR\)/.test(flat) && /الكود/.test(flat)) return 'tb';
    if (/تاريخ|date/i.test(h0) && /مدين|debit/i.test(h0) && /دائن|credit/i.test(h0) && /رقم القيد|بيان القيد|journal|description|البيان/i.test(h0)) return null; // transactions list (journals, ledger): not a trial balance
    if (genericTB(aoa)) return 'tbg';
    return null;
  }
  const KIND_AR = { coa: 'دليل الحسابات', tb: 'ميزان المراجعة', clients: 'قائمة العملاء', suppliers: 'قائمة الموردين', stmt: 'كشف حساب العميل', cc: 'مراكز التكلفة (أستاذ المشاريع)', sales: 'مبيعات البنود', tbg: 'ميزان مراجعة (برنامج آخر)' };

  // ---- 1. Chart of accounts
  function pqCoA(aoa) {
    const p = new Pipe('Chart of Accounts', 'دليل الحسابات', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("Chart of Accounts.csv"), [Delimiter=",", Columns=5, Encoding=65001])', () => { const w = Math.max.apply(null, aoa.map(r => r.length)); return T(Array.from({ length: w }, (_, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; for (let i = 0; i < w; i++) o['Column' + (i + 1)] = r[i] === undefined ? '' : r[i]; return o; })); });
    p.step('Promoted Headers', 'Table.PromoteHeaders(Source, [PromoteAllScalars=true])', () => fromAoa(aoa, 0));
    const cc = p.t.cols;
    const col = re => cc.find(c => re.test(c));
    const cCode = col(/كود/), cName = col(/اسم/), cType = col(/نوع/), cLvl = col(/مستو/), cCost = col(/مركز/);
    p.step('Text-trim account code', 'Table.TransformColumns(..., {{"كود الحساب", each Text.Trim(Text.From(_)), type text}})', t => T(['كود الحساب', 'اسم الحساب', 'نوع الحساب', 'مستوى الحساب', 'مركز التكلفة'], t.rows.filter(r => S(r[cCode]) !== '').map(r => ({ 'كود الحساب': S(r[cCode]), 'اسم الحساب': S(r[cName]), 'نوع الحساب': S(r[cType]), 'مستوى الحساب': S(r[cLvl]), 'مركز التكلفة': S(r[cCost]) }))));
    return p;
  }
  // ---- 2. Trial balance
  function pqTB(aoa) {
    const p = new Pipe('تقرير ميزان مراجعة أرصدة', 'ميزان المراجعة', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("تقرير ميزان مراجعة أرصدة.csv"), [Columns=4, Encoding=65001])', () => T(['Column1', 'Column2', 'Column3', 'Column4'], aoa.map(r => ({ Column1: r[0], Column2: r[1], Column3: r[2], Column4: r[3] }))));
    p.step('Promoted Headers (x2)', 'Table.PromoteHeaders(...) مرتين: السطر الأول للعناوين الرئيسية، الثاني لـ مدين/دائن', () => T(['Name', 'Code', 'مدين (SAR)', 'دائن (SAR)'], aoa.slice(2).map(r => ({ Name: S(r[0]), Code: S(r[1]), 'مدين (SAR)': r[2], 'دائن (SAR)': r[3] }))));
    p.step('Changed Type', 'Table.TransformColumnTypes(..., {{"Code", Int64.Type}, {"مدين (SAR)", type number}, {"دائن (SAR)", type number}}) + إزالة صف الإجمالي', t => T(t.cols, t.rows.filter(r => /^\d+$/.test(r.Code)).map(r => ({ Name: r.Name, Code: r.Code, 'مدين (SAR)': n0(r['مدين (SAR)']), 'دائن (SAR)': n0(r['دائن (SAR)']) }))));
    return p;
  }
  // ---- 3. Merge CoA + TB  (your 18 numbered steps)
  const L1 = { 1: 'الأصول', 2: 'الخصوم', 3: 'حقوق الملكية', 4: 'الإيرادات', 5: 'المصروفات' };
  const L2 = { 1: 'الأصول', 2: 'الخصوم', 3: 'حقوق الملكية', 4: 'الإيرادات', 5: 'المصروفات', 11: 'الأصول الثابتة', 12: 'الأصول المتداولة', 21: 'الخصوم المتداولة', 22: 'الخصوم طويلة الأجل', 31: 'رأس المال', 41: 'إيرادات المبيعات', 42: 'إيرادات أخرى', 51: 'تكلفة المبيعات', 52: 'مصروفات إدارية وعمومية', 53: 'مصروفات الإهلاك', 54: 'مصروفات أخرى', 55: 'مصروفات تشغيلية', 56: 'مصروفات بيعية وتسويقية' };
  const L3 = [['11', 'الأصول الثابتة'], ['12', 'الأصول المتداولة'], ['111', 'الأثاث'], ['112', 'الأجهزة والمعدات'], ['113', 'وسائل النقل'], ['114', 'مباني'], ['115', 'أراضي'], ['12041', 'العملاء'], ['12043', 'أطراف مدينة أخرى'], ['1202', 'البنك'], ['1203', 'المخزون'], ['1205', 'عهد الموظفين'], ['1212', 'جاري الشركاء'], ['1213', 'مشاريع تحت التنفيذ'], ['2211', 'الموردون'], ['2212', 'شركات الشحن'], ['215', 'ضريبة القيمة المضافة']];
  function pqMerge(coaP, tbP) {
    const coa = coaP.t, tb = tbP.t;
    const p = new Pipe('Merge Chart Of Account & Trial Balance', 'دمج دليل الحسابات مع ميزان المراجعة', coa);
    p.steps.push({ label: '1-2. Chart of Accounts + Trial Balance: code as Text', m: 'Table.TransformColumns(..., {{"Code", each Text.Trim(Text.From(_)), type text}})', rows: coa.rows.length, before: coa.rows.length, cols: coa.cols, preview: [] });
    const g = {}; tb.rows.forEach(r => { const o = g[r.Code] || (g[r.Code] = { Name: r.Name, d: 0, c: 0 }); o.d += r['مدين (SAR)']; o.c += r['دائن (SAR)']; });
    p.steps.push({ label: '3-4. Change amount types, Group by Code', m: 'Table.Group(..., {"Code"}, {{"Name", first}, {"Total Debit", List.Sum}, {"Total Credit", List.Sum}})', rows: Object.keys(g).length, before: tb.rows.length, cols: ['Code', 'Name', 'Total Debit', 'Total Credit'], preview: [] });
    p.steps.push({ label: '5-9. Net balance, Final Debit / Final Credit', m: '[Net Balance] = Debit - Credit; Final Debit = if Net > 0 then Net else 0; Final Credit = if Net < 0 then Abs(Net) else 0', rows: Object.keys(g).length, before: Object.keys(g).length, cols: ['Code', 'Name', 'مدين (SAR)', 'دائن (SAR)'], preview: [] });
    const cols = ['كود الحساب', 'اسم الحساب', 'نوع الحساب', 'مستوى الحساب', 'مركز التكلفة', 'Name', 'Code', 'مدين (SAR)', 'دائن (SAR)'];
    p.step('10-13. Merge (Left Outer on كود الحساب = Code), expand, null -> 0', 'Table.NestedJoin(Chart of Accounts Text, {"كود الحساب"}, Renamed Amounts, {"Code"}, "تقرير ميزان مراجعة أرصدة", JoinKind.LeftOuter) ثم Table.ExpandTableColumn ثم Table.ReplaceValue(null,0)', t => T(cols, t.rows.map(r => {
      const x = g[r['كود الحساب']]; const net = x ? x.d - x.c : 0; return Object.assign({}, r, { Name: x ? x.Name : null, Code: x ? r['كود الحساب'] : null, 'مدين (SAR)': net > 0 ? net : 0, 'دائن (SAR)': net < 0 ? -net : 0 });
    })));
    p.step('14. Yes / No', 'if [مدين] = 0 and [دائن] = 0 then "No" else "Yes"', t => T(t.cols.concat(['Yes / No']), t.rows.map(r => Object.assign({}, r, { 'Yes / No': r['مدين (SAR)'] === 0 && r['دائن (SAR)'] === 0 ? 'No' : 'Yes' }))));
    p.step('15. المستوى الأول (first digit)', 'if Text.Start([كود الحساب],1) = "1" then "الأصول" else if ... "5" then "المصروفات"', t => T(t.cols.concat(['المستوى الأول']), t.rows.map(r => Object.assign({}, r, { 'المستوى الأول': L1[r['كود الحساب'][0]] || null }))));
    p.step('16. المستوى الثاني (exact codes)', 'if [كود الحساب] = "11" then "الأصول الثابتة" else if = "12" ... "56" then "مصروفات بيعية وتسويقية"', t => T(t.cols.concat(['المستوى الثاني']), t.rows.map(r => Object.assign({}, r, { 'المستوى الثاني': L2[r['كود الحساب']] || null }))));
    p.step('17. المستوى الثالث (code prefixes)', 'if Text.StartsWith([كود الحساب],"12041") then "العملاء" else if "2211" then "الموردون" ...', t => T(t.cols.concat(['المستوى الثالث']), t.rows.map(r => {
      const c = r['كود الحساب']; let v = null; if (c === '11') v = 'الأصول الثابتة'; else if (c === '12') v = 'الأصول المتداولة'; else for (const [pre, nm] of L3.slice(2)) if (c.startsWith(pre)) { v = nm; break; } return Object.assign({}, r, { 'المستوى الثالث': v });
    })));
    p.step('18. Fill Down (المستوى الأول، المستوى الثاني)', 'Table.FillDown(..., {"المستوى الأول","المستوى الثاني"})', t => { let a = null, b = null; return T(t.cols, t.rows.map(r => { if (r['المستوى الأول'] !== null) a = r['المستوى الأول']; if (r['المستوى الثاني'] !== null) b = r['المستوى الثاني']; return Object.assign({}, r, { 'المستوى الأول': a, 'المستوى الثاني': b }); })); });
    // posting (leaf) accounts: type "حساب فرعي", or main accounts that have no sub accounts underneath in the chart
    const rows = p.t.rows, codes = rows.map(r => r['كود الحساب']);
    const subCodes = rows.filter(r => /فرعي/.test(r['مستوى الحساب'])).map(r => r['كود الحساب']);
    rows.forEach(r => { const c = r['كود الحساب']; r.posting = /فرعي/.test(r['مستوى الحساب']); r.net = r['مدين (SAR)'] - r['دائن (SAR)']; if ((/^24\d*$/.test(c) || /^2212/.test(c)) && /شحن مبيعات|إيراد شحن|إيرادات شحن/.test(String(r['اسم الحساب'] || '')) && r.net < 0) { r['المستوى الأول'] = 'الإيرادات'; r['المستوى الثاني'] = 'إيرادات أخرى'; r.reclass = 'شحن المبيعات إيراد وليس التزامًا (Daftra يعرضه في قائمة الدخل)'; } });
    return p;
  }

  // ---- financial statements from merged TB (posting accounts only; ties to the TB parents)
  function financials(merged, opt) {
    opt = opt || {}; const pdays = +opt.days > 0 ? +opt.days : 365, vatPct = opt.vatPct === undefined || opt.vatPct === null || opt.vatPct === '' ? 15 : +opt.vatPct;
    const rows = merged.t.rows.filter(r => r.posting && r['Yes / No'] === 'Yes');
    const byCode = {}; merged.t.rows.forEach(r => byCode[r['كود الحساب']] = r);
    const sum = f => rows.filter(f).reduce((a, r) => a + r.net, 0);
    const st = pre => sum(r => r['كود الحساب'].startsWith(pre));
    const l2 = nm => sum(r => r['المستوى الثاني'] === nm), l1 = nm => sum(r => r['المستوى الأول'] === nm);
    const tot = { assets: l1('الأصول'), liab: -l1('الخصوم'), equityBook: -l1('حقوق الملكية'), rev: -l1('الإيرادات'), exp: l1('المصروفات') };
    // a current-year-profit account inside equity plus live P&L rows would count the profit twice (ROE, debt/equity, zakat)
    const eqCurPL = -rows.filter(r => r['المستوى الأول'] === 'حقوق الملكية' && /ربح\s*(العام|السنة|الفترة)|أرباح\s*(العام|السنة|الفترة)|current year (profit|earnings)|profit for the (year|period)|net income/i.test(String(r['اسم الحساب'] || ''))).reduce((a, r) => a + r.net, 0);
    const revenue = -l2('إيرادات المبيعات'), otherRev = -l2('إيرادات أخرى'), cogs = l2('تكلفة المبيعات');
    const finC = sum(r => (/^5[789]/.test(r['كود الحساب']) || /تمويل|فوائد|فائدة|عمولات? بنكي|مصاريف بنكي|مصروفات بنكي|رسوم بنكي|finance cost|interest expense|bank charges/i.test(String(r['اسم الحساب'] || ''))) && r['المستوى الثاني'] === 'مصروفات إدارية وعمومية'); const adminExp = l2('مصروفات إدارية وعمومية') - finC, dep = l2('مصروفات الإهلاك'), otherExp = l2('مصروفات أخرى') + l2('مصروفات تشغيلية'), sellExp = l2('مصروفات بيعية وتسويقية');
    // totals come from level 1, so an account whose level 2 is missing or unknown can never fall out of net profit
    const unclExp = tot.exp - cogs - (adminExp + finC + dep + otherExp + sellExp), unclRev = tot.rev - revenue - otherRev;
    const unclRows = rows.filter(r => (r['المستوى الأول'] === 'المصروفات' && ['تكلفة المبيعات', 'مصروفات إدارية وعمومية', 'مصروفات الإهلاك', 'مصروفات أخرى', 'مصروفات تشغيلية', 'مصروفات بيعية وتسويقية'].indexOf(r['المستوى الثاني']) < 0) || (r['المستوى الأول'] === 'الإيرادات' && ['إيرادات المبيعات', 'إيرادات أخرى'].indexOf(r['المستوى الثاني']) < 0)).filter(r => Math.abs(r.net) > 0.005).map(r => ({ code: r['كود الحساب'], name: r['اسم الحساب'], v: r.net }));
    const gross = revenue - cogs; const opex = adminExp + finC + dep + otherExp + sellExp + unclExp; const net = gross - opex + otherRev + unclRev;
    const srt = (a, b) => a['كود الحساب'] < b['كود الحساب'] ? -1 : 1;
    const sect = (title, filter, sign) => ({ title, items: rows.filter(filter).filter(r => Math.abs(r.net) > 0.005).sort(srt).map(r => ({ code: r['كود الحساب'], name: r['اسم الحساب'], v: sign * r.net })), total: sign * rows.filter(filter).reduce((a, r) => a + r.net, 0) });
    const l3sum = nm => rows.filter(r => r['المستوى الثالث'] === nm).reduce((a, r) => a + r.net, 0);
    const bs = {
      assetsFixed: sect('الأصول الثابتة', r => r['المستوى الثاني'] === 'الأصول الثابتة', 1),
      assetsCurrent: sect('الأصول المتداولة', r => r['المستوى الثاني'] === 'الأصول المتداولة', 1),
      liabCurrent: sect('الخصوم المتداولة', r => r['المستوى الثاني'] === 'الخصوم المتداولة', -1),
      liabLong: sect('الخصوم طويلة الأجل', r => r['المستوى الثاني'] === 'الخصوم طويلة الأجل', -1),
      equity: sect('حقوق الملكية', r => r['المستوى الأول'] === 'حقوق الملكية', -1)
    };
    const check = {
      tbDebit: merged.t.rows.filter(r => r.posting).reduce((a, r) => a + r['مدين (SAR)'], 0), tbCredit: merged.t.rows.filter(r => r.posting).reduce((a, r) => a + r['دائن (SAR)'], 0),
      parents: ['1', '2', '3', '4', '5'].map(k => ({ code: k, name: L1[k], exists: !!byCode[k], parent: byCode[k] ? byCode[k].net : 0, posting: st(k) }))
    };
    let cash = rows.filter(r => r['المستوى الأول'] === 'الأصول' && (r['المستوى الثالث'] === 'البنك' || /^120[12]/.test(r['كود الحساب']) || /بنك|مصرف|صندوق|نقد|خزين|bank|cash/i.test(String(r['اسم الحساب'] || '')))).reduce((a, r) => a + r.net, 0); // one rule, each row counted once: bank 1201 plus petty cash 1202 are not added twice
    let arNet = l3sum('العملاء'), ar = rows.filter(r => r['المستوى الثالث'] === 'العملاء' && r.net > 0).reduce((a, r) => a + r.net, 0), advances = -(arNet - ar), partners = l3sum('جاري الشركاء'), inv = l3sum('المخزون'), ap = -l3sum('الموردون');
    const nm = r => String(r['اسم الحساب'] || ''), cd = r => String(r['كود الحساب'] || '');
    const curA = rows.filter(r => r['المستوى الثاني'] === 'الأصول المتداولة'), liabR = rows.filter(r => r['المستوى الأول'] === 'الخصوم');
    const rx = (arr, re, cre) => arr.filter(r => re.test(nm(r)) || (cre && cre.test(cd(r))));
    if (!inv) inv = rx(curA, /مخزون|بضاع|inventory|stock/i).reduce((a, r) => a + r.net, 0);
    if (!partners) partners = rx(curA, /(^|[\s\-:()\/])جاري\s+(ال)?(شرك|شريك|مالك|مدير)|partner|current account.*(owner|partner)/i).reduce((a, r) => a + r.net, 0);
    if (!ar) ar = rx(curA, /عميل|عملاء|مدينو|customer|receivable/i, /^12041/).filter(r => r.net > 0 && !/(^|[\s\-:()\/])(ال)?جاري(?=$|[\s\-:()\/])/.test(nm(r))).reduce((a, r) => a + r.net, 0);
    if (!ap) ap = -rx(liabR.filter(r => !/vat|ضريب|wage|salar|رواتب|أجور|اجور|accrued|مستحق/i.test(nm(r))), /مورد|دائنو|supplier|payable/i, /^2211/).reduce((a, r) => a + r.net, 0);
    const ca = bs.assetsCurrent.total, cl = bs.liabCurrent.total;
    const dblPL = eqCurPL && Math.abs(net) > 0.5; const eqTot = tot.equityBook - (dblPL ? eqCurPL : 0) + net;
    const ratios = {
      'نسبة التداول (Current ratio)': cl ? ca / cl : null,
      'النسبة السريعة (Quick ratio)': cl ? (ca - inv) / cl : null,
      'نسبة النقدية (Cash ratio)': cl ? cash / cl : null,
      'رأس المال العامل (Working capital)': ca - cl,
      'هامش مجمل الربح %': revenue ? gross / revenue * 100 : null,
      'هامش صافي الربح %': revenue ? net / revenue * 100 : null,
      'مصروفات التشغيل إلى الإيرادات %': revenue ? opex / revenue * 100 : null,
      'العائد على الأصول ROA %': tot.assets ? net / tot.assets * 100 : null,
      'العائد على حقوق الملكية ROE %': eqTot ? net / eqTot * 100 : null,
      'إجمالي الخصوم إلى حقوق الملكية': eqTot ? tot.liab / eqTot : null,
      'أيام التحصيل DSO (أرصدة العملاء المدينة / الإيراد شامل الضريبة)': revenue ? ar / (revenue * (1 + vatPct / 100)) * pdays : null,
      'أيام السداد DPO (على التكلفة)': cogs ? ap / cogs * pdays : null,
      'أيام المخزون DIO': cogs ? inv / cogs * pdays : null
    };
    const sanity = []; const pf = (c, m) => c && sanity.push(m);
    pf(dblPL, 'حقوق الملكية فيها حساب أرباح العام (' + Math.round(eqCurPL) + ') وفي الميزان حسابات إيرادات ومصروفات حية: خُصم حساب الأرباح من حقوق الملكية في ROE ونسبة الخصوم إلى الملكية والزكاة حتى لا يُعدّ الربح مرتين. راجع.');
    pf(opt.days === undefined || +opt.days === 365, 'أيام DSO وDPO وDIO محسوبة على ' + pdays + ' يومًا. إن كان الميزان لجزء من السنة فاكتب عدد أيام الفترة في صفحة النسب (وإلا تظهر الأيام أقل من الحقيقة).');
    pf(vatPct === 15 && revenue > 0, 'DSO يفترض أن كل المبيعات بضريبة ' + vatPct + '% (الإيراد × 1.15). إن كان جزء من مبيعاتك معفى أو صفريًا عدّل نسبة الضريبة الفعلية في صفحة النسب.');
    pf(cl && ca / cl > 20, 'نسبة التداول ' + (ca / cl).toFixed(1) + ' مرتفعة جدًا: الخصوم المتداولة (' + Math.round(cl) + ') صغيرة مقابل الأصول المتداولة (' + Math.round(ca) + '). راجع تصنيف الخصوم وهل مورّدون وعملاء مقدّمون مسجّلون في حسابات مصنفة خطأً، أو أن الدفاتر لا تحمل التزامات فعلًا.');
    pf(!cl, 'لا توجد خصوم متداولة في الميزان: نسب التداول غير قابلة للحساب.');
    pf(!inv && cogs > 0, 'لا يوجد مخزون مصنف رغم وجود تكلفة مبيعات: DIO والنسبة السريعة غير دقيقين.');
    pf(!ar && revenue > 0, 'لا توجد أرصدة عملاء مدينة مكتشفة (كود 12041 أو اسم عميل/عملاء): DSO غير دقيق. إن كانت ذمم العملاء في قيود يومية فاسحب القيود.');
    pf(!ap && cogs > 0, 'لا توجد أرصدة موردين مكتشفة (كود 2211 أو اسم مورد): DPO غير دقيق.');
    pf(!cogs, 'لا توجد تكلفة مبيعات (51x): DPO وDIO ومجمل الربح غير ذات معنى لهذه الشركة.');
    pf(bs.assetsFixed.total < 0, 'مجموع الأصول الثابتة سالب (' + Math.round(bs.assetsFixed.total) + '): غالبًا مجمع إهلاك أكبر من الأصل أو تصنيف خاطئ.');
    pf(ca && partners > 0.5 * ca, 'جاري الشركاء (' + Math.round(partners) + ') أكثر من نصف الأصول المتداولة: غالبًا رأس مال غير مسدد أو مسحوبات. هذا يضخم نسب التداول، فاستخدم النسبة بعد استبعاده.');
    pf(bs.liabLong.total < 0 || cl < 0, 'رصيد خصوم بالسالب (مدين) في ' + (cl < 0 ? 'الخصوم المتداولة' : 'الخصوم طويلة الأجل') + ': راجع الحسابات، قد تكون دفعات مقدمة لموردين أو أخطاء تصنيف.');
    pf(ap < 0, 'رصيد الموردين مدين (' + Math.round(ap) + '): رصيد مدين في حسابات الموردين.');
    if (Math.abs(unclExp) > 0.5 || Math.abs(unclRev) > 0.5 || unclRows.length) sanity.push('حسابات غير مصنفة ضمن بنود قائمة الدخل (إجمالي: مصروفات ' + Math.round(unclExp) + '، إيرادات ' + Math.round(unclRev) + '): أُضيفت إلى صافي الربح تحت «مصروفات/إيرادات غير مصنفة». راجع تصنيفها: ' + unclRows.slice(0, 6).map(r => r.code + ' ' + r.name).join('، '));
    if (merged.named && merged.named.length) sanity.push('صُنّف ' + merged.named.length + ' حساب بالاسم فقط أو بخلاف الكود (قد لا يطابق دليل حساباتك): راجعها قبل الاعتماد. ' + merged.named.slice(0, 6).map(r => (r.code ? r.code + ' ' : '') + r.name + ' → ' + r.cat).join('، '));
    { const seen = {}, dups = []; merged.t.rows.forEach(r => { const k = [r['كود الحساب'], r['اسم الحساب'], r['مدين (SAR)'], r['دائن (SAR)']].join('|'); if (seen[k] && (r['مدين (SAR)'] || r['دائن (SAR)'])) dups.push(r['كود الحساب'] + ' ' + r['اسم الحساب']); seen[k] = 1; }); if (dups.length) sanity.push('صفوف مكررة بنفس الكود والاسم والمبالغ في الميزان (' + dups.length + '): قد تكون مضافة مرتين. ' + dups.slice(0, 5).join('، ')); }
    { const rd = rows.reduce((a, r) => a + r['مدين (SAR)'], 0), rc = rows.reduce((a, r) => a + r['دائن (SAR)'], 0); if (Math.abs(rd - rc) > 1) sanity.push('الميزان لا يتوازن بعد استبعاد صفوف «No» والصفوف الأب: مدين ' + Math.round(rd) + ' ودائن ' + Math.round(rc) + ' (الفرق ' + Math.round(rd - rc) + '). راجع الصفوف المستبعدة أو المكررة.'); }
    const mgmt = { 'نسبة التداول بعد استبعاد جاري الشركاء': cl ? (ca - partners) / cl : null, 'النسبة السريعة بعد استبعاد جاري الشركاء': cl ? (ca - inv - partners) / cl : null };
    return { finC, pdays, vatPct, eqCurPL, dblPL, eqTot, mgmt, sanity, unclassified: { exp: unclExp, rev: unclRev, rows: unclRows }, revenue, otherRev, cogs, gross, adminExp, dep, otherExp, sellExp, opex, net, tot, bs, check, ratios, cash, ar, advances, partners, inv, ap, items: { rev: sect('الإيرادات', r => r['كود الحساب'].startsWith('4'), -1), cogs: sect('تكلفة المبيعات', r => r['كود الحساب'].startsWith('51'), 1), exp: sect('المصروفات', r => /^5[2-9]/.test(r['كود الحساب']), 1) } };
  }

  // ---- 4. Clients / suppliers
  function pqClients(aoa) {
    const p = new Pipe('Clients List', 'قائمة العملاء', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("Clients List.csv"), [Columns=9, Encoding=65001])', () => T(aoa[0].map((_, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; aoa[0].forEach((_, i) => o['Column' + (i + 1)] = r[i]); return o; })));
    p.step('Promoted Headers', 'Table.PromoteHeaders(Source, [PromoteAllScalars=true])', () => fromAoa(aoa, 0));
    p.step('Renamed Columns', 'Table.RenameColumns(..., {{"الاسم", "اسم العميل"}})', t => T(t.cols.map(c => c === 'الاسم' ? 'اسم العميل' : c), t.rows.map(r => { const o = {}; t.cols.forEach(c => o[c === 'الاسم' ? 'اسم العميل' : c] = S(r[c])); return o; })));
    p.step('Extract VAT number & CR number', 'Text.BetweenDelimiters([تفاصيل العميل الضريبية], ": ", "\\n")', t => T(t.cols.concat(['الرقم الضريبي', 'السجل التجاري']), t.rows.map(r => { const s = r['تفاصيل العميل الضريبية'] || ''; const v = s.match(/الرقم الضريب[يى]( الموحد)?\s*:\s*(\d+)/), c = s.match(/(سجل|رقم موحد)[^:]*:\s*(\d+)/); return Object.assign({}, r, { 'الرقم الضريبي': v ? v[2] : '', 'السجل التجاري': c ? c[2] : '' }); })));
    return p;
  }
  function pqSuppliers(aoa) {
    const p = new Pipe('Suppliers List', 'قائمة الموردين', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("Suppliers.csv"), [Encoding=65001])', () => T(aoa[0].map((_, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; aoa[0].forEach((_, i) => o['Column' + (i + 1)] = r[i]); return o; })));
    p.step('Promoted Headers', 'Table.PromoteHeaders(Source, [PromoteAllScalars=true])', () => fromAoa(aoa, 0));
    p.step('Trim text, rename الاسم -> اسم المورد', 'Table.TransformColumns(..., Text.Trim) ثم Table.RenameColumns', t => T(t.cols.map(c => c === 'الاسم' ? 'اسم المورد' : c), t.rows.map(r => { const o = {}; t.cols.forEach(c => o[c === 'الاسم' ? 'اسم المورد' : c] = S(r[c])); return o; })));
    return p;
  }
  // account code of a sub-ledger party from its list code: customers 12041+last3, suppliers 2211+last3
  const custAcc = code => '12041' + String(code).replace(/\D/g, '').slice(-3);
  const supAcc = code => '2211' + String(code).replace(/\D/g, '').slice(-3);

  // ---- 5. Customer statement (كشف حساب العميل)
  const PAYTYPES = txt => {
    if (/^فاتورة #/.test(txt)) return null; if (txt.includes('فاتورة مرتجعة')) return 'مرتجع'; if (txt.includes('تسوية حساب') || txt.includes('تحويل باقي حساب')) return 'مرتجع';
    if (txt.includes('تحصيل')) return 'تحصيل'; if (txt.includes('مدفوعات')) return 'مدفوعات'; if (txt.includes('سداد')) return 'سداد'; if (txt.includes('حوالة')) return 'حوالة'; if (txt.includes('تحويل')) return 'تحويل';
    if (/دفعة|دفعه|تسوية|تسويه/.test(txt)) return 'دفعة'; return null;
  };
  function pqStatement(aoa) {
    const p = new Pipe('كشف حساب العميل', 'كشف حساب العميل', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("كشف حساب العميل.csv"), [Columns=10, Encoding=65001, QuoteStyle=QuoteStyle.Csv])', () => T(['رقم', 'رقم القيد', 'رقم معّرف للتحويل', 'التاريخ', 'موظف', 'الوصف', 'العملية', '', 'الرصيد', '_1'], aoa.map(r => ({ 'رقم': r[0], 'رقم القيد': r[1], 'رقم معّرف للتحويل': r[2], 'التاريخ': r[3], 'موظف': r[4], 'الوصف': r[5], 'العملية': r[6], '': r[7], 'الرصيد': r[8], _1: r[9] }))));
    // customer header rows: non-empty "رقم" that is not numeric, not total, not opening-balance row
    let cur = null; const hdr = [];
    p.step('Added Custom + Filled Down (customer header -> every row)', 'if [رقم] <> null and [رقم] <> "المجموع" and not Text.Contains([رقم],"الرصيد قبل") and (try Number.From(...) otherwise null) = null then [رقم] else null  ثم Table.FillDown', t => { t.rows.forEach(r => { const a = S(r['رقم']); if (a && a !== 'المجموع' && !a.includes('الرصيد قبل') && !/^\d+$/.test(a) && !/مدين|دائن/.test(a)) cur = a; r.Custom = cur; }); return t; });
    p.step('Filter rows with a date', 'Table.SelectRows(..., each [_1] <> null and [_1] <> "")', t => T(t.cols.concat(['Custom']), t.rows.filter(r => isoDate(r['التاريخ']))));
    p.step('Changed Type with Locale (en-GB dates)', 'Table.TransformColumnTypes(..., {{"التاريخ", type date}}, "en-GB")', t => T(t.cols, t.rows.map(r => Object.assign({}, r, { Date: isoDate(r['التاريخ']) }))));
    p.step('Customer name (remove digits) + account code', 'Text.Trim(Text.Remove([Custom], {"0".."9"}))', t => T(t.cols.concat(['Date', 'Customer Name', 'Account Code']), t.rows.map(r => Object.assign({}, r, { 'Customer Name': S(r.Custom).replace(/[0-9]/g, '').trim(), 'Account Code': (S(r.Custom).match(/(\d{6,})\s*$/) || [])[1] || '' }))));
    p.step('Debit / Credit as numbers', 'Table.TransformColumnTypes(..., {{"مدين (SAR)", type number}, {"دائن (SAR)", type number}})', t => T(t.cols.concat(['مدين', 'دائن']), t.rows.map(r => Object.assign({}, r, { 'مدين': n0(r['العملية']), 'دائن': n0(r['']) }))));
    p.step('Invoice flag + payment type', 'if Text.StartsWith(Text.Trim([الوصف]),"فاتورة #") then "فاتورة"  /  Custom.2: مرتجع / تحصيل / مدفوعات / سداد / حوالة / تحويل / دفعة', t => T(t.cols.concat(['بند فاتورة اسم فقط', 'نوع الدفع']), t.rows.map(r => { const tx = S(r['الوصف']); return Object.assign({}, r, { 'بند فاتورة اسم فقط': /^فاتورة #/.test(tx) ? 'فاتورة' : null, 'نوع الدفع': PAYTYPES(tx) }); })));
    p.step('Sorted by Date, Year, invoice number', 'Table.Sort(..., {{"Date", Order.Ascending}}) ; Date.Year ; Text.BetweenDelimiters([الوصف], "#", " ")', t => { const rows = t.rows.slice().sort((a, b) => a.Date < b.Date ? -1 : a.Date > b.Date ? 1 : 0).map(r => Object.assign({}, r, { Year: +r.Date.slice(0, 4), 'رقم الفاتورة': r['بند فاتورة اسم فقط'] ? (S(r['الوصف']).match(/#(\S+)/) || [])[1] || null : null })); return T(t.cols.concat(['Year', 'رقم الفاتورة']), rows); });
    p.step('Final columns', 'Table.RemoveColumns / RenameColumns -> Customer Name, Date, الوصف, مدين, دائن, نوع الدفع, رقم الفاتورة', t => {
      const cols = ['Customer Name', 'Account Code', 'Date', 'Year', 'رقم القيد', 'موظف', 'الوصف', 'مدين', 'دائن', 'بند فاتورة اسم فقط', 'نوع الدفع', 'رقم الفاتورة'];
      return T(cols, t.rows.map(r => { const o = {}; cols.forEach(c => o[c] = r[c]); return o; }));
    });
    return p;
  }
  function customerSummary(stmt, asOf) {
    const by = {}; stmt.rows.forEach(r => { (by[(r['Account Code'] || '') + '|' + r['Customer Name']] || (by[(r['Account Code'] || '') + '|' + r['Customer Name']] = { name: r['Customer Name'], code: r['Account Code'], rows: [] })).rows.push(r); });
    const end = asOf || stmt.rows.reduce((a, r) => r.Date > a ? r.Date : a, '0000');
    const dd = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
    return Object.values(by).map(c => {
      const deb = c.rows.reduce((a, r) => a + r['مدين'], 0), cre = c.rows.reduce((a, r) => a + r['دائن'], 0);
      const inv = c.rows.filter(r => r['بند فاتورة اسم فقط']).reduce((a, r) => a + r['مدين'], 0);
      const coll = c.rows.filter(r => ['تحصيل', 'مدفوعات', 'سداد', 'حوالة', 'تحويل', 'دفعة'].includes(r['نوع الدفع'])).reduce((a, r) => a + r['دائن'], 0);
      const ret = c.rows.filter(r => r['نوع الدفع'] === 'مرتجع').reduce((a, r) => a + r['دائن'], 0);
      const bal = deb - cre; const b = { b0: 0, b1: 0, b2: 0, b3: 0 };
      if (bal > 0.005) { let left = bal; const debs = c.rows.filter(r => r['مدين'] > 0).sort((a, b) => a.Date < b.Date ? 1 : -1); for (const r of debs) { if (left <= 0) break; const take = Math.min(left, r['مدين']); left -= take; const age = dd(end, r.Date); b[age <= 30 ? 'b0' : age <= 60 ? 'b1' : age <= 90 ? 'b2' : 'b3'] += take; } }
      const last = c.rows.reduce((a, r) => r.Date > a ? r.Date : a, ''); const lastPay = c.rows.filter(r => r['دائن'] > 0).reduce((a, r) => r.Date > a ? r.Date : a, '');
      return { name: c.name, code: c.code, debit: deb, credit: cre, balance: bal, invoiced: inv, collected: coll, returns: ret, last, lastPay, b0: b.b0, b1: b.b1, b2: b.b2, b3: b.b3, n: c.rows.length };
    }).sort((a, b) => b.balance - a.balance);
  }

  // ---- 6. Cost-center / project ledger (مراكز التكلفة)
  function pqCostCenter(aoa) {
    const p = new Pipe('مراكز التكلفة', 'أستاذ مراكز التكلفة (المشاريع)', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("مراكز التكلفة.csv"), [Columns=11, Encoding=65001, QuoteStyle=QuoteStyle.None])', () => T(['Column1', 'Column2', 'Column3', 'Column4', 'Column5', 'Column6', 'Column7', 'Column8', 'Column9', 'Column10', 'Column11'], aoa.map(r => { const o = {}; for (let i = 0; i < 11; i++) o['Column' + (i + 1)] = r[i] === undefined ? '' : r[i]; return o; })));
    let proj = null;
    p.step('Added Custom (project header rows) + Filled Down', 'if (try Number.From([المعرف]) otherwise null) = null and [المعرف] <> "المجموع" and [المعرف] <> null then [المعرف] else null  ثم Table.FillDown {"Project Name"}', t => { t.rows.forEach(r => { const a = S(r.Column1); if (a && !/^\d+$/.test(a) && a !== 'المجموع' && a !== 'المعرف' && !S(r.Column2) && !S(r.Column8)) proj = a; r['Project Name'] = proj; }); return t; });
    p.step('Keep data rows only (numeric ID, has account name)', 'Table.SelectRows(..., each [الاسم] <> null and [الاسم] <> "")  + remove المجموع and sub-header rows', t => T(t.cols.concat(['Project Name']), t.rows.filter(r => /^\d+$/.test(S(r.Column1)) && S(r.Column4))));
    p.step('Rename + types (en-GB date, numbers)', 'Table.RenameColumns(..., {{"_1","Date"},{"الاسم","مبيعات / تكلفة"},{"_3","الوصف"}}) ; مدين/دائن as number', t => T(['Index', 'Date', 'Project Name', 'الكود', 'مبيعات / تكلفة', 'رقم القيد', 'الوصف', 'مدين', 'دائن'], t.rows.map((r, i) => ({ Index: i + 1, Date: isoDate(r.Column2), 'Project Name': r['Project Name'], 'الكود': S(r.Column3), 'مبيعات / تكلفة': S(r.Column4), 'رقم القيد': S(r.Column5), 'الوصف': S(r.Column6), 'مدين': n0(r.Column8), 'دائن': n0(r.Column9) }))));
    p.step('Month, Year, invoice number', 'Date.Month / Date.Year ; Text.BetweenDelimiters([الوصف], "#", " ") ; "فاتورة #" if description starts with it', t => T(t.cols.concat(['Month', 'Year', 'رقم الفاتورة', 'النوع']), t.rows.map(r => { const tx = r['الوصف']; const inv = /فاتورة #(\S+)/.test(tx) ? tx.match(/فاتورة #(\S+)/)[1] : null; return Object.assign({}, r, { Month: r.Date ? +r.Date.slice(5, 7) : null, Year: r.Date ? +r.Date.slice(0, 4) : null, 'رقم الفاتورة': inv, 'النوع': /^4/.test(r['الكود']) ? 'مبيعات' : /^5/.test(r['الكود']) ? 'تكلفة' : 'أخرى' }); })));
    return p;
  }
  function projectSummary(cc) {
    const by = {}; cc.rows.forEach(r => { const o = by[r['Project Name']] || (by[r['Project Name']] = { project: r['Project Name'], sales: 0, cost: 0, byAcc: {}, n: 0 }); o.n++; const isSale = /^4/.test(r['الكود']); if (isSale) o.sales += r['دائن'] - r['مدين']; else { o.cost += r['مدين'] - r['دائن']; o.byAcc[r['مبيعات / تكلفة']] = (o.byAcc[r['مبيعات / تكلفة']] || 0) + r['مدين'] - r['دائن']; } });
    return Object.values(by).map(o => Object.assign(o, { profit: o.sales - o.cost, margin: o.sales ? (o.sales - o.cost) / o.sales * 100 : null })).sort((a, b) => b.profit - a.profit);
  }

  // ---- 7. Sales lines (xls) : مبيعات البنود حسب الموظف / owner
  function pqSales(aoa) {
    const hdr = aoa[0].map(S); const ix = nm => hdr.findIndex(h => h.includes(nm));
    const p = new Pipe('مبيعات البنود حسب الموظف', 'مبيعات البنود', T([], []));
    p.step('Source', 'Excel.Workbook(File.Contents("مبيعات البنود حسب الموظف.xls"), null, true){[Name="Worksheet"]}[Data]', () => T(hdr.map((h, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; hdr.forEach((h, i) => o['Column' + (i + 1)] = r[i]); return o; })));
    let grp = null;
    p.step('Group header rows -> Owner (Fill Down)', 'Group rows (text only in column 1) become the "Employee / Owner" column, then Table.FillDown', t => { t.rows.forEach(r => { const a = S(r.Column1); const rest = Object.keys(r).slice(1).every(k => S(r[k]) === ''); if (a && rest && !/^\d+$/.test(a)) grp = a; r.Owner = grp; }); return t; });
    p.step('Filtered Rows (numeric item id)', 'Table.SelectRows(#"Changed Type", each [Column1] <> null and [Column1] <> "")', t => T(t.cols.concat(['Owner']), t.rows.filter(r => /^\d+(\.0+)?$/.test(S(r.Column1)))));
    const iN = ix('الاسم'), iDesc = ix('الوصف'), iCode = ix('كود المنتج'), iDate = ix('التاريخ'), iUser = ix('مدخل'), iInv = ix('رقم الفاتورة'), iCust = ix('العميل'), iPrice = ix('سعر'), iQ = ix('الكمية'), iD = ix('الخصم'), iTax = ix('الضرائب'), iTot = ix('الإجمالي');
    p.step('Renamed Columns + types', 'Table.RenameColumns(..., {{"Column1","Item"},{"Column2","Code Item"},{"Column4","Invoice Number"},{"Column5","Customer Name"},{"Column3","Date"},...})', t => {
      const g = (r, i) => i >= 0 ? r['Column' + (i + 1)] : '';
      const cols = ['Item', 'Code Item', 'Date', 'Invoice Number', 'Customer Name', 'Customer Code', 'Employee', 'Owner', 'سعر الوحدة', 'الكمية', 'الخصم', 'الضرائب', 'الإجمالي', 'قبل الضريبة', 'نوع'];
      return T(cols, t.rows.map(r => { const inv = S(g(r, iInv)), cu = S(g(r, iCust)); const tot = n0(g(r, iTot)), tax = n0(g(r, iTax)); return { Item: S(g(r, iN)), 'Code Item': S(g(r, iCode)), Date: isoDate(g(r, iDate)), 'Invoice Number': (inv.match(/#(\S+)/) || [])[1] || inv, 'Customer Name': cu.replace(/#\s*\d+\s*$/, '').trim(), 'Customer Code': (cu.match(/#\s*(\d+)\s*$/) || [])[1] || '', Employee: S(g(r, iUser)), Owner: r.Owner, 'سعر الوحدة': n0(g(r, iPrice)), 'الكمية': n0(g(r, iQ)), 'الخصم': n0(g(r, iD)), 'الضرائب': tax, 'الإجمالي': tot, 'قبل الضريبة': tot - tax, 'نوع': /مرتجعة/.test(inv) ? 'مرتجع' : 'فاتورة' }; }));
    });
    return p;
  }

  // ---- project <-> customer link (auto suggestion by name tokens; user can override)
  const norm = s => S(s).replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\b(مشروع|شركة|شركه|مؤسسة|مؤسسه|المحدودة|المحدوده|للمقاولات|للتجارة|التجارية|شخص|واحد|مدارس)\b/g, ' ').replace(/[()،.\-0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  function similarity(a, b) { const A = new Set(norm(a).split(' ').filter(x => x.length > 1)), B = new Set(norm(b).split(' ').filter(x => x.length > 1)); if (!A.size || !B.size) return 0; let k = 0; A.forEach(x => { if (B.has(x)) k++; }); return k / Math.min(A.size, B.size); }
  function linkProjects(projects, customers, manual) {
    return projects.map(p => {
      if (manual && manual[p.project] !== undefined) return { project: p.project, customer: manual[p.project], score: 1, manual: true };
      let best = null, sc = 0; customers.forEach(c => { const s = similarity(p.project, c); if (s > sc) { sc = s; best = c; } });
      return { project: p.project, customer: sc >= 0.5 ? best : '', score: sc, manual: false };
    });
  }
  function profitability(projects, links, custSum, manual) {
    const cmap = {}; custSum.forEach(c => cmap[c.name] = c); const lmap = {}; links.forEach(l => lmap[l.project] = l);
    return projects.map(p => { const l = lmap[p.project] || {}; const c = cmap[l.customer]; return Object.assign({}, p, { customer: l.customer || '', linkScore: l.score || 0, invoiced: c ? c.invoiced : null, collected: c ? c.collected : null, custBalance: c ? c.balance : null, collectPct: c && c.invoiced ? c.collected / c.invoiced * 100 : null }); });
  }


  // ---- payment allocation: customer payments -> invoices -> projects
  const STOP = new Set(['مشروع','شركه','شركة','مؤسسه','مؤسسة','المحدوده','المحدودة','للمقاولات','حوالة','حواله','واردة','واردة','وارده','دفعه','دفعة','من','الي','الى','في','علي','على','عن','بنك','رقم','فاتوره','فاتورة','حساب','قيمه','قيمة','تحصيل','سداد','مدفوعات','العميل','تحويل','مقابل','مبلغ','بناء','طلب','خدمات','اعمال','أعمال','التجاريه','التجارية','والتجاره','للتجاره','العالميه','العالمية','الرياض','الاهلي','الأهلي','الراجحي','حي']);
  function nrm(t) { return String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').toLowerCase(); }
  function toks(t) { return nrm(t).split(/[^a-z0-9\u0600-\u06FF]+/).filter(w => w.length >= 3 && !STOP.has(w) && !STOP.has(w.replace(/^ال/, ''))).map(w => w.replace(/^ال/, '')); }
  function invNums(text) {
    const out = []; const t = String(text || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const re = /(?:فاتور[ةه]|فواتير|inv(?:oice)?)\s*(?:رقم|no\.?)?\s*#?\s*(\d{1,10})(?:\s*(?:و|,|،)\s*#?(\d{1,10}))*/gi; let m;
    while ((m = re.exec(t))) { (m[0].match(/\d{1,10}/g) || []).forEach(x => out.push(x)); }
    return out;
  }
  function allocatePayments(stmtRows, projects, manual, opts) {
    opts = opts || {}; manual = manual || {};
    const by = {}; stmtRows.forEach(r => { (by[r['Customer Name']] = by[r['Customer Name']] || []).push(r); });
    const pj = projects.map(p => ({ name: p.project || p.name || p, tk: toks(p.project || p.name || p) }));
    const df = {}; pj.forEach(p => new Set(p.tk).forEach(w => df[w] = (df[w] || 0) + 1));
    const idf = w => Math.log(1 + pj.length / (df[w] || 1));
    const payments = [], invoices = [];
    Object.keys(by).forEach(cust => {
      const rows = by[cust].slice().sort((a, b) => String(a.Date).localeCompare(String(b.Date)));
      const ctk = toks(cust);
      const invs = []; const pays = [];
      rows.forEach((r, i) => {
        const d = r['مدين'] || 0, c = r['دائن'] || 0;
        const text = r['الوصف'] || '';
        const isOpen = /الرصيد الافتتاحي/.test(text);
        if (d > 0.5 || (isOpen && d > 0)) invs.push({ cust, no: isOpen ? 'OPEN' : String(r['رقم الفاتورة'] || (text.match(/#(\d+)/) || [])[1] || '').replace(/^0+/, ''), label: isOpen ? 'رصيد افتتاحي' : ('#' + (r['رقم الفاتورة'] || '')), date: r.Date, amount: d, open: d, paid: [], project: '' });
        else if (c > 0.5) pays.push({ key: cust + '|' + i, cust, date: r.Date, amount: c, text, type: r['نوع الدفع'] || (/مرتجع/.test(text) ? 'مرتجع' : ''), alloc: [], rule: '', conf: '', project: '', ptype: '' });
      });
      // project candidates per customer: tokens in customer name help
      const projScore = (text, withCust) => {
        const tt = new Set(toks(text)); let best = null, bs = 0, second = 0;
        pj.forEach(p => { let s = 0; p.tk.forEach(w => { if (tt.has(w)) s += idf(w); else if (withCust && ctk.includes(w)) s += idf(w) * 0.5; }); const norm = s / (1 + 0.15 * Math.max(0, p.tk.length - 2)); if (norm > bs) { second = bs; bs = norm; best = p; } else if (norm > second) second = norm; });
        return { best, bs, second };
      };
      pays.forEach(p => {
        const open = invs.filter(v => v.open > 0.5 && v.date <= p.date || v.open > 0.5 && v.no === 'OPEN');
        const take = (v, amt) => { amt = Math.min(amt, v.open); if (amt <= 0) return 0; v.open -= amt; v.paid.push({ pay: p.key, amount: amt, date: p.date }); p.alloc.push({ inv: v.label, amount: amt }); return amt; };
        let rem = p.amount;
        const man = manual[p.key];
        const nums = invNums(p.text);
        if (nums.length) { nums.forEach(n => { const v = invs.find(x => x.no === String(Number(n)) && x.open > 0.5); if (v && rem > 0.5) rem -= take(v, rem); }); if (p.alloc.length) { p.rule = 'رقم الفاتورة في الوصف'; p.conf = 'high'; } }
        if (rem > 0.5 && !p.alloc.length) { const ex = open.filter(v => Math.abs(v.open - rem) <= 1.5); if (ex.length === 1) { rem -= take(ex[0], rem); p.rule = 'مطابقة المبلغ لفاتورة مفتوحة'; p.conf = 'high'; } else if (ex.length > 1) { rem -= take(ex[0], rem); p.rule = 'مبلغ مطابق لأكثر من فاتورة (الأقدم)'; p.conf = 'med'; } }
        if (rem > 0.5) { const fifo = invs.filter(v => v.open > 0.5).sort((a, b) => (a.no === 'OPEN' ? -1 : b.no === 'OPEN' ? 1 : String(a.date).localeCompare(String(b.date)))); const had = p.alloc.length; for (const v of fifo) { if (rem <= 0.5) break; rem -= take(v, rem); } if (p.alloc.length > had) { if (!p.rule) { p.rule = 'تخصيص FIFO على الأقدم'; p.conf = 'low'; } else p.rule += ' + FIFO'; } }
        p.unallocated = Math.max(0, rem); if (p.unallocated > 0.5 && !p.rule) { p.rule = 'دفعة مقدمة / لا فواتير مفتوحة'; p.conf = 'low'; }
        p.ptype = p.type;
      });
      // project attribution for invoices and payments
      const custProj = projScore(cust, false);
      pays.forEach(p => {
        if (manual[p.key] !== undefined) { p.project = manual[p.key]; p.rule = 'يدوي'; p.conf = 'manual'; return; }
        const r = projScore(p.text, true);
        if (r.best && r.bs >= 1.0 && r.bs > r.second * 1.1) { p.project = r.best.name; p.projRule = 'كلمات الوصف'; }
        else if (custProj.best && custProj.bs >= 1.2 && custProj.bs > custProj.second * 1.1) { p.project = custProj.best.name; p.projRule = 'اسم العميل'; }
        else p.projRule = '';
      });
      // invoices inherit project from the payments that settled them (most weight), else customer project
      invs.forEach(v => {
        const w = {}; v.paid.forEach(x => { const p = pays.find(q => q.key === x.pay); if (p && p.project) w[p.project] = (w[p.project] || 0) + x.amount; });
        const top = Object.keys(w).sort((a, b) => w[b] - w[a])[0];
        v.project = top || (custProj.best && custProj.bs >= 1.2 ? custProj.best.name : '');
      });
      // unmatched payment inherits project from its invoices
      pays.forEach(p => { if (!p.project) { const v = invs.filter(x => x.paid.some(y => y.pay === p.key) && x.project)[0]; if (v) { p.project = v.project; p.projRule = 'مشروع الفاتورة المسددة'; } } });
      invs.forEach(v => invoices.push(v)); pays.forEach(p => payments.push(p));
    });
    const byProj = {}; payments.forEach(p => { const k = p.project || '(بدون مشروع - يحتاج ربط)'; const o = byProj[k] = byProj[k] || { project: k, collected: 0, n: 0 }; o.collected += p.amount; o.n++; });
    invoices.forEach(v => { const k = v.project || '(بدون مشروع - يحتاج ربط)'; const o = byProj[k] = byProj[k] || { project: k, collected: 0, n: 0 }; o.invoiced = (o.invoiced || 0) + v.amount; o.open = (o.open || 0) + v.open; });
    const stat = { payments: payments.length, total: payments.reduce((s, p) => s + p.amount, 0), high: payments.filter(p => p.conf === 'high').length, med: payments.filter(p => p.conf === 'med').length, low: payments.filter(p => p.conf === 'low').length, manual: payments.filter(p => p.conf === 'manual').length, withProject: payments.filter(p => p.project).length, openInvoices: invoices.filter(v => v.open > 0.5).length, openAmt: invoices.reduce((s, v) => s + (v.open > 0.5 ? v.open : 0), 0) };
    return { payments, invoices, byProject: Object.values(byProj).sort((a, b) => (b.collected || 0) - (a.collected || 0)), stat };
  }

  // ---- feasibility study engine
  function irr(cf) { if (!cf || cf.some(c => !isFinite(c))) return null; let lo = -0.99, hi = 10; const f = r => cf.reduce((a, c, i) => a + c / Math.pow(1 + r, i), 0); const flo = f(lo), fhi = f(hi); if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null; for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; } return (lo + hi) / 2; }
  function feasibility(raw) {
    // sanitize every input: invalid values can never produce Infinity/NaN or nonsense ratios
    const warnings = []; const num = (v, d) => isFinite(+v) ? +v : d;
    const cl = (k, v, lo, hi) => { const x = num(v, lo); if (x < lo || x > hi) warnings.push(k); return Math.max(lo, Math.min(hi, x)); };
    const a = {
      years: Math.round(cl('years', raw && raw.years, 1, 30)), rev1: cl('rev1', raw && raw.rev1, 0, 1e12),
      growth: cl('growth', raw && raw.growth, -90, 200), varPct: cl('varPct', raw && raw.varPct, 0, 200),
      fixed: cl('fixed', raw && raw.fixed, 0, 1e12), infl: cl('infl', raw && raw.infl, -50, 100),
      capex: cl('capex', raw && raw.capex, 0, 1e12), depYears: cl('depYears', raw && raw.depYears, 1, 50),
      salvagePct: cl('salvagePct', raw && raw.salvagePct, 0, 100), wcPct: cl('wcPct', raw && raw.wcPct, 0, 100),
      tax: cl('tax', raw && raw.tax, 0, 100), disc: cl('disc', raw && raw.disc, 0, 200),
      ramp1: cl('ramp1', raw && raw.ramp1, 0, 100), interest: cl('interest', raw && raw.interest, 0, 1e12)
    };
    const yrs = a.years;
    let rev = a.rev1, fixed = a.fixed, wcPrev = 0; const capex = a.capex;
    const depBase = capex * (1 - a.salvagePct / 100); const depAnnual = depBase / a.depYears; let depCum = 0;
    const cf = [-capex]; const rowsOut = [];
    let cum = -capex, dcum = -capex, payback = capex === 0 ? 0 : null, dpayback = capex === 0 ? 0 : null;
    rowsOut.push({ y: 0, rev: 0, var: 0, fixed: 0, ebitda: 0, dep: 0, ebit: 0, tax: 0, wc: 0, capex: -capex, fcf: -capex, cum: -capex, disc: -capex, dcum: -capex });
    for (let y = 1; y <= yrs; y++) {
      if (y > 1) { rev *= 1 + a.growth / 100; fixed *= 1 + a.infl / 100; }
      const ramp = y === 1 ? (a.ramp1 / 100) : 1; const r = rev * ramp;
      const v = r * a.varPct / 100, f = fixed; const ebitda = r - v - f;
      const dep = Math.max(0, Math.min(depAnnual, depBase - depCum)); depCum += dep; // prorated final year, never exceeds depreciable base
      const ebit = ebitda - dep;
      const tax = Math.max(0, ebit) * a.tax / 100; const wc = r * a.wcPct / 100; const dwc = wc - wcPrev; wcPrev = wc;
      let fcf = ebitda - tax - dwc; if (y === yrs) fcf += capex * a.salvagePct / 100 + wc;
      const prevCum = cum; cum += fcf; const d = fcf / Math.pow(1 + a.disc / 100, y); const prevD = dcum; dcum += d;
      if (payback === null && cum >= 0 && fcf > 0) payback = y - 1 + (-prevCum) / fcf; if (dpayback === null && dcum >= 0 && d > 0) dpayback = y - 1 + (-prevD) / d;
      cf.push(fcf); rowsOut.push({ y, rev: r, var: v, fixed: f, ebitda, dep, ebit, tax, wc: -dwc, capex: 0, fcf, cum, disc: d, dcum });
    }
    const npv = cf.reduce((s, c, i) => s + c / Math.pow(1 + a.disc / 100, i), 0);
    const pv = npv + capex; const rr = irr(cf);
    const mirr = (() => { const rate = a.disc / 100; let fv = 0, pvn = 0; cf.forEach((c, i) => { if (c > 0) fv += c * Math.pow(1 + rate, yrs - i); else pvn += -c / Math.pow(1 + rate, i); }); return pvn > 0 && fv > 0 ? Math.pow(fv / pvn, 1 / yrs) - 1 : null; })();
    const cm = 1 - a.varPct / 100; const be = cm > 0 ? (a.fixed + depAnnual + a.interest) / cm : null; // break-even revenue at full run-rate, incl. depreciation and interest
    if (cm <= 0) warnings.push('breakEven');
    const totalProfit = rowsOut.reduce((s, r) => s + r.ebit - r.tax, 0);
    const signChanges = cf.filter(c => c !== 0).reduce((n, c, i, arr) => n + (i && Math.sign(c) !== Math.sign(arr[i - 1]) ? 1 : 0), 0);
    return { rows: rowsOut, npv, irr: rr, mirr, pi: capex > 0 ? pv / capex : null, payback, dpayback, breakEvenRev: be, breakEvenPct: be !== null && a.rev1 > 0 ? be / a.rev1 * 100 : null, marginOfSafety: be !== null && a.rev1 > 0 ? (a.rev1 - be) / a.rev1 * 100 : null, roi: capex > 0 ? totalProfit / capex / yrs * 100 : null, cf, capex, inputs: a, warnings, signChanges, verdict: npv > 0 && (rr === null || rr * 100 > a.disc) };
  }


  // ---- generic trial balance (any program: Zoho, QuickBooks, Xero, Qoyod, Wafeq, Odoo, SAP, Dynamics...)
  const ALIAS = {
    code: /^(account\s*(code|number|no\.?|#)|code|acc\.?\s*code|gl\s*account|رقم الحساب|كود الحساب|الكود|رقم|account id)$/i,
    name: /^(account(\s*name)?|name|account title|description|اسم الحساب|الحساب|الاسم|البيان)$/i,
    debit: /^(debit|dr|total debit|debit \(.*\)|ytd debit|مدين|المدين|مدين \(.*\)|حركة مدينة)$/i,
    credit: /^(credit|cr|total credit|credit \(.*\)|ytd credit|دائن|الدائن|دائن \(.*\)|حركة دائنة)$/i,
    balance: /^(balance|net|net balance|ending balance|closing balance|amount|الرصيد|صافي|الرصيد النهائي)$/i,
    type: /^(type|account type|class|category|نوع الحساب|النوع|التصنيف)$/i
  };
  function genericTB(aoa) {
    let hr = -1, map = {};
    for (let i = 0; i < Math.min(aoa.length, 25); i++) {
      const m = {}; aoa[i].forEach((c, j) => { const t = S(c); for (const k in ALIAS) if (m[k] === undefined && ALIAS[k].test(t)) m[k] = j; });
      if (m.name !== undefined && ((m.debit !== undefined && m.credit !== undefined) || m.balance !== undefined)) { hr = i; map = m; break; }
    }
    if (hr < 0) return null;
    const p = new Pipe('Trial Balance (generic import)', 'ميزان مراجعة (استيراد عام)', T([], []));
    p.step('Source', 'Excel.Workbook / Csv.Document (أي برنامج)', () => T(aoa[hr].map((_, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; aoa[hr].forEach((_, i) => o['Column' + (i + 1)] = r[i]); return o; })));
    p.step('Find header row + map columns by name', 'Detected header row ' + (hr + 1) + ': ' + Object.keys(map).join(', '), t => t);
    p.step('Normalize to Name / Code / Debit / Credit', 'Balance column: positive = debit, negative = credit (when only one balance column exists)', () => {
      const rows = []; aoa.slice(hr + 1).forEach(r => {
        const name = S(r[map.name]); if (!name || /^(total|الإجمالي|المجموع|grand total)/i.test(name)) return;
        let d = 0, c = 0; if (map.debit !== undefined && map.credit !== undefined) { d = n0(r[map.debit]); c = n0(r[map.credit]); } else { const b = n0(r[map.balance]); if (b >= 0) d = b; else c = -b; }
        if (d === 0 && c === 0 && map.code === undefined && !/\w/.test(name)) return;
        const net = d - c; rows.push({ Name: name, Code: map.code !== undefined ? S(r[map.code]).replace(/\.0+$/, '') : '', 'مدين (SAR)': net > 0 ? net : 0, 'دائن (SAR)': net < 0 ? -net : 0, Type: map.type !== undefined ? S(r[map.type]) : '' });
      });
      return T(['Name', 'Code', 'مدين (SAR)', 'دائن (SAR)', 'Type'], rows);
    });
    return p;
  }
  const KW = [
    ['تكلفة المبيعات', /cost of (goods|sales|revenue)|cogs|تكلفة المبيعات|تكلفة البضاعة|تكلفة البضاعه|تكلفة المبيع/i],
    ['مصروفات الإهلاك', /^(?!.*(accumulated|مجمع)).*(depreciation|إهلاك|اهلاك|استهلاك)/i],
    ['مصروفات إدارية وعمومية', /bank (charges|fees|commission)|finance (cost|charge)|interest (expense|paid)|فوائد(?!\s*(دائنة|مقبوضة))|عمولات? بنكي|مصاريف بنكي|مصروفات بنكي|رسوم بنكي|تكاليف التمويل|مصاريف تمويل/i],
    ['مصروفات إدارية وعمومية', /^(?!.*(prepaid|مقدم|مدفوعة|مستحق|accrued|payable)).*(expense|salary|salaries|rent\b|utilities|office|مصروف|مصاريف|رواتب|إيجار|ايجار)/i],
    ['الأصول المتداولة', /(قرض|قروض|سلفة|سلف).*(موظف|عاملين)|employee (loan|advance)/i],
    ['الخصوم المتداولة', /^(?!.*(موظف|سلف|employee|receivable|مدين)).*((loan|قرض|تسهيلات).*(قصير|short|current|متداول)|(قصير|short).*(loan|قرض|تسهيلات))/i],
    ['الخصوم طويلة الأجل', /^(?!.*(موظف|سلف|employee|receivable|مدين)).*(loan|mortgage|قرض|تمويل بنكي|تسهيلات بنكية)/i],
    ['الأصول الثابتة', /fixed asset|property|equipment|furniture|vehicle|accumulated dep|أصول ثابتة|أثاث|معدات|سيارات|مباني|أراضي|إهلاك|اهلاك/i],
    ['الأصول المتداولة', /cash|bank|receivable|inventory|stock|prepaid|advance|vat receivable|input vat|asset|صندوق|بنك|عملاء|مدينون|مخزون|مقدم|أصول|عهدة|عهد/i],
    ['الخصوم طويلة الأجل', /long.?term|loan|mortgage|end of service|قرض|طويلة|مكافأة نهاية/i],
    ['الخصوم المتداولة', /payable|accrued|vat payable|output vat|liabilit|supplier|vendor|tax payable|موردون|مورد|دائنون|مستحق|ضريب[ةه]\s*(ال)?قيمة|ضريبة|خصوم|التزامات/i],
    ['حقوق الملكية', /equity|capital|retained|owner|drawings|reserve|partner|رأس المال|أرباح مرحلة|احتياطي|جاري الشريك|حقوق/i],
    ['إيرادات المبيعات', /revenue|sales|income|service fee|إيراد|مبيعات|دخل/i],
    ['مصروفات إدارية وعمومية', /$^/]
  ];
  const L1_OF = { 'الأصول الثابتة': 'الأصول', 'الأصول المتداولة': 'الأصول', 'الخصوم طويلة الأجل': 'الخصوم', 'الخصوم المتداولة': 'الخصوم', 'حقوق الملكية': 'حقوق الملكية', 'إيرادات المبيعات': 'الإيرادات', 'إيرادات أخرى': 'الإيرادات', 'تكلفة المبيعات': 'المصروفات', 'مصروفات إدارية وعمومية': 'المصروفات', 'مصروفات الإهلاك': 'المصروفات' };
  const L2_CATS = Object.keys(L1_OF);
  // build a chart-of-accounts-shaped merged table when the program gave only a trial balance
  const nameCat = (name, type) => { const txt = (type || '') + ' ' + name; for (const [cat, re] of KW) if (re.test(txt)) return cat; return null; };
  function classifyInfo(name, code, type) {
    const c = String(code || ''); const d2 = c.slice(0, 2); let codeCat = null;
    if (/^[1-5]/.test(c) && c.length >= 2) codeCat = { 11: 'الأصول الثابتة', 12: 'الأصول المتداولة', 21: 'الخصوم المتداولة', 22: 'الخصوم طويلة الأجل', 31: 'حقوق الملكية', 41: 'إيرادات المبيعات', 42: 'إيرادات أخرى', 51: 'تكلفة المبيعات', 52: 'مصروفات إدارية وعمومية', 53: 'مصروفات إدارية وعمومية', 54: 'مصروفات إدارية وعمومية', 55: 'مصروفات إدارية وعمومية', 56: 'مصروفات إدارية وعمومية', 57: 'مصروفات إدارية وعمومية', 58: 'مصروفات إدارية وعمومية', 59: 'مصروفات إدارية وعمومية' }[d2] || null;
    const nm = nameCat(name, type);
    if (codeCat) {
      // the name overrides the code only when it clearly says cost of sales or depreciation expense and the code puts it on the balance sheet or in revenue
      if (codeCat === 'الأصول الثابتة' && /ضريب[ةه].{0,30}مدخلات|مدخلات.{0,20}ضريب|input vat|vat (receivable|recoverable|input)/i.test(String(name || ''))) return { cat: 'الأصول المتداولة', src: 'code+name', codeCat };
      // presentation: bank/cash/receivables/inventory/prepaid are current even under a fixed-asset code prefix (e.g. bank 1101)
      if (codeCat === 'الأصول الثابتة' && /بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|مدينون|ذمم مدينة|مخزون|بضاعة|مقدم|عهد|bank|cash|receivable|inventory|stock|prepaid|custody/i.test(String(name || '')) && !/مجمع|إهلاك|اهلاك|accumulated/i.test(String(name || ''))) return { cat: 'الأصول المتداولة', src: 'code+name', codeCat };
      // presentation: VAT/tax payable is current even under a long-term code prefix (e.g. VAT 2212)
      if (codeCat === 'الخصوم طويلة الأجل' && /ضريب[ةه]|\bvat\b|value added|tax payable/i.test(String(name || ''))) return { cat: 'الخصوم المتداولة', src: 'code+name', codeCat };
      // presentation: a clearly fixed asset (car/equipment/furniture/building) under a current-asset prefix
      if (codeCat === 'الأصول المتداولة' && /سيارات|مركبات|معدات|آلات|أثاث|اثاث|مباني|أراضي|اراضي|vehicle|equipment|furniture|building|land/i.test(String(name || '')) && !/مصروف|إيجار|ايجار|صيانة|expense|rent/i.test(String(name || ''))) return { cat: 'الأصول الثابتة', src: 'code+name', codeCat };
      const strong = nm === 'تكلفة المبيعات' || nm === 'مصروفات الإهلاك';
      if (strong && L1_OF[codeCat] !== 'المصروفات') return { cat: nm, src: 'conflict', codeCat };
      if (nm === 'مصروفات الإهلاك' && codeCat === 'مصروفات إدارية وعمومية' && /^5/.test(c)) return { cat: nm, src: 'code+name', codeCat };
      if (codeCat === 'الخصوم طويلة الأجل' && nm === 'الخصوم المتداولة') return { cat: nm, src: 'code+name', codeCat };
      return { cat: codeCat, src: 'code' };
    }
    return { cat: nm, src: nm ? 'name' : 'none' };
  }
  function classifyRow(name, code, type) { return classifyInfo(name, code, type).cat; }
  function synthMerged(tbP, override) {
    const p = new Pipe('Merge (synthesized chart from trial balance)', 'دمج (دليل حسابات مُولّد من الميزان)', tbP.t); override = override || {}; const NAMED = [], UNCL = []; p.named = NAMED; p.uncl = UNCL;
    p.step('Classify accounts (code digits, else keywords in name/type)', 'Level 2 from first two digits (1x/2x/3x/4x/5x) or EN/AR keywords; unclassified accounts can be assigned manually', t => T(['كود الحساب', 'اسم الحساب', 'مدين (SAR)', 'دائن (SAR)', 'المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'Yes / No'], t.rows.map((r, i) => {
      const key = r.Code || r.Name; const inf = classifyInfo(r.Name, r.Code, r.Type); let l2 = override[key] || inf.cat; if (!override[key] && inf.src === 'name' && l2 && L1_OF[l2] === 'الأصول' && r['دائن (SAR)'] - r['مدين (SAR)'] > 0.005) { l2 = 'الخصوم المتداولة'; inf.cat = l2; } if (!override[key] && (inf.src === 'name' || inf.src === 'conflict')) NAMED.push({ key, code: r.Code || '', name: r.Name, cat: l2, src: inf.src }); if (!l2) UNCL.push({ code: r.Code || '', name: r.Name }); const net = r['مدين (SAR)'] - r['دائن (SAR)'];
      return { 'كود الحساب': r.Code || ('#' + (i + 1)), 'اسم الحساب': r.Name, 'مدين (SAR)': r['مدين (SAR)'], 'دائن (SAR)': r['دائن (SAR)'], 'المستوى الأول': l2 ? L1_OF[l2] : (L1[String(r.Code || '')[0]] || null), 'المستوى الثاني': l2, 'المستوى الثالث': /receivable|عملاء|مدينون/i.test(r.Name) ? 'العملاء' : /payable|مورد|دائنون/i.test(r.Name) ? 'الموردون' : /bank|بنك/i.test(r.Name) && !/قرض|loan|تسهيل/i.test(r.Name) && L1_OF[l2] === 'الأصول' ? 'البنك' : /inventory|stock|مخزون/i.test(r.Name) ? 'المخزون' : null, 'Yes / No': net === 0 ? 'No' : 'Yes', posting: true, net, _key: key };
    })));
    
    // parent/leaf detection from the code hierarchy: a code is a parent when another code in the same file starts with it and is longer
    (function () {
      const all = p.t.rows; all.forEach(r => { r.posting = true; });
      const typed = tbP.t.rows.length === all.length && tbP.t.rows.some(r => /رئيسي/.test(r.Type || '')) && tbP.t.rows.some(r => /فرعي/.test(r.Type || ''));
      if (typed) { all.forEach((r, i) => { r.posting = /فرعي/.test(tbP.t.rows[i].Type || ''); }); p.hierarchy = { parents: all.filter(r => !r.posting).length, leaves: all.filter(r => r.posting).length, method: 'type' }; return; }
      const L = r => String(r['كود الحساب']).length, nv = r => r['مدين (SAR)'] - r['دائن (SAR)'];
      let np = 0; // reverse file order so nested parents are settled first. A row is a parent when the posting rows right below it (until the next row of the same or higher level) add up to its own balance.
      for (let i = all.length - 2; i >= 0; i--) {
        const r = all[i], me = nv(r); if (Math.abs(me) < 0.005) continue;
        const nx = all[i + 1], cr = String(r['كود الحساب']), cn = String(nx['كود الحساب']);
        if (L(nx) <= L(r)) { // codes do not always nest (e.g. 2212 followed by child 241): accept a single child with the same balance when it is not a sibling of this row
          if (L(nx) < L(r) && cn[0] === cr[0] && Math.abs(me) >= 5 && cn.slice(0, cr.length - 1) !== cr.slice(0, cr.length - 1) && nx.posting && Math.abs(nv(nx) - me) < 0.01) { r.posting = false; nx.att = true; np++; }
          continue;
        }
        let run = 0; for (let k = i + 1; k < all.length && (L(all[k]) > L(r) || all[k].att); k++) { if (all[k].posting) run += nv(all[k]); if (Math.abs(run - me) < 1 && run !== 0) { r.posting = false; np++; break; } }
      }
      p.hierarchy = { parents: np, leaves: all.length - np, method: 'code-prefix' };
    })();
    return p;
  }


  // ---- VAT from journal lines. Settlement/payment entries are separated from the period's output/input VAT, quarters carry credits forward, payments are allocated first-in-first-out.
  const isCashL = l => /^120[12]/.test(l.code) || !/قرض|loan|تسهيل/i.test(l.acct || '') && /بنك|مصرف|صندوق|نقد|خزين|bank|cash/i.test(l.acct || '');
  function vatLineClass(acct) { const n = String(acct || ''); if (/صادر|export/i.test(n)) return 'export'; if (/صفري|zero.?rat/i.test(n)) return 'zero'; if (/معف|exempt/i.test(n)) return 'exempt'; return 'std'; }
  function vatJournalCalc(lines, opt) {
    opt = opt || {}; const from = opt.from || '', to = opt.to || '';
    const ard = x => String(x == null ? '' : x).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 1776));
    // Normalise account code/name: Daftra codes may be blank with the code at the
    // start of the account name ("215001 ضريبة..."), or carry Arabic digits.
    const norm = l => {
      let code = ard(l.code || '').trim(), acct = String(l.acct || '').trim();
      const cm = code.match(/^([1-6]\d*)/); code = cm ? cm[1] : '';
      if (!code && acct) { const m = ard(acct).match(/^\s*([1-6]\d{0,9})\s*[-–—:]?\s+(.+)$/); if (m) { code = m[1]; acct = m[2].trim() || acct; } }
      // Dates may arrive as DD/MM/YYYY or MM/DD/YYYY: a part > 12 must be the
      // day. The old parse produced impossible dates (2026-25-03) that string
      // comparison silently dropped from every quarter, understating input VAT
      // and inflating the quarter's net (Ahmed: Q1/Q2 net is 4-5k, not ~51k).
      let date = ard(l.date || '').trim().slice(0, 10);
      const dm = date.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
      if (dm) { let d = +dm[1], m = +dm[2]; if (m > 12 && d <= 12) { const t = d; d = m; m = t; } date = (m >= 1 && m <= 12 && d >= 1 && d <= 31) ? dm[3] + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : ''; }
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = '';
      return Object.assign({}, l, { date, code, acct, src: String(l.src || l.source || ''), eid: String(l.eid || l.entity_id || ''), ds: String(l.ds || ''), eds: String(l.eds || ''), dr: +l.dr || 0, cr: +l.cr || 0 });
    };
    const isRev = l => /^4/.test(l.code);
    // VAT accounts: Daftra 215001 output / 215002 input, generic 215/2150, 2212, or a VAT-named
    // balance-sheet account (code 1/2 or no code). A 5xxx "VAT expense" is not a VAT account.
    const isVatName = l => /ضريب[ةه].{0,25}(قيمة|مدخلات|مخرجات|مدفوعة|محصلة|مستحقة|مشتريات|مبيعات)|value added|\bvat\b/i.test(String(l.acct || ''));
    // Income tax (ضريبة الدخل المستحقة) is not VAT: it leaked into the
    // settlement evidence table as a 51,320.60 "payment" (Ahmed screenshot).
    const isIncomeTax = l => /ضريب[ةه]\s*(ال)?دخل|income tax/i.test(String(l.acct || '')) && !/قيمة مضافة|value added|\bvat\b/i.test(String(l.acct || ''));
    const isVat = l => !isIncomeTax(l) && (/^215/.test(l.code) || ((/^2212/.test(l.code) || /^[12]/.test(l.code) || !l.code) && isVatName(l)));
    // Settlement intermediary account (Daftra: ضريبة القيمة المضافة تحت التسوية /
    // تسويات ضريبية / هيئة الزكاة, usually a 215xxx sub-account, sometimes named
    // مستحقة on a code other than 215001). It is neither output nor input VAT:
    // classifying it as generic VAT made a clearing entry (Dr 215001, Cr 215002,
    // Cr تحت التسوية net) cancel itself to pay=0, so the settlement amount —
    // Ahmed's evidence for the quarter's net (4-5k) — vanished; classifying it
    // as output (مستحقة) counted settlement + payment twice.
    const isSettleAcct = l => (/تحت التسوية|تسويات ضريبية|تسوية ضريبة|هيئة الزكاة|zatca|under settlement|tax settlement/i.test(String(l.acct || '')) && (/^215/.test(l.code) || /^2212/.test(l.code) || /^[12]/.test(l.code) || !l.code)) || (/مستحقة|payable/i.test(String(l.acct || '')) && /^215/.test(l.code) && !/^2150+1/.test(l.code) && /قيمة مضافة|value added|\bvat\b/i.test(String(l.acct || '')));
    const isIn = l => isVat(l) && !isSettleAcct(l) && (/^2150+2/.test(l.code) || /مدخلات|مشتريات|مدفوعة|قابلة للخصم|مستردة|input|recoverable/i.test(String(l.acct || '')));
    const isOut = l => isVat(l) && !isSettleAcct(l) && !isIn(l) && (/^2150+1/.test(l.code) || /مخرجات|مبيعات|محصلة|مستحقة|output/i.test(String(l.acct || '')));
    const isGenVat = l => isVat(l) && !isSettleAcct(l) && !isOut(l) && !isIn(l);
    // Purchase base lines: expenses/cost (5xxx), fixed assets, inventory, WIP.
    // Receivables, custody and partner current accounts are never a purchase base.
    const isPurchBase = l => !isVat(l) && !isSettleAcct(l) && (/^5/.test(l.code) || (/^11/.test(l.code) && !/مجمع|accumulated/i.test(l.acct || '')) || /^1203/.test(l.code) || /^1213/.test(l.code) || (/^1/.test(l.code) && /مخزون|بضاعة|مواد|أصول ثابتة|مشاريع|أعمال تحت التنفيذ|inventory|fixed asset|work in progress/i.test(l.acct || '')));
    const sum = (arr, f) => arr.reduce((a, l) => a + f(l), 0);
    // identical lines (same source, entry no, date, account, amounts) listed twice
    const seen = {}, dupLines = []; let all = [];
    lines.map(norm).forEach(l => { const k = [l.src, l.eid ? 'e' + l.eid : l.no !== '' && l.no !== null && l.no !== undefined ? 'n' + l.no : 'd' + l.ds, l.date, l.code, l.acct, l.ds, Math.round(l.dr * 100), Math.round(l.cr * 100)].join('|'); if (seen[k]) { dupLines.push(l); if (opt.dedupe !== false) return; } seen[k] = 1; all.push(l); });
    // Group into entries by source entity id when the pull carries it
    // (رقم المصدر): Daftra journal numbers repeat, and grouping by number+date
    // merged a return with a same-number sale/settlement, absorbing its VAT
    // credit/debit into clearing so quarters stayed at Ahmed's red diffs
    // (-65,901.04 / 28,736.63 / 9,573.95) after every classification fix.
    // Entry numbers repeat across source types and years in
    // Daftra, so the key is source + date + number, never the number alone:
    // grouping by number alone merges a sale with a later settlement and the
    // settlement debit cancels the period's output VAT (Ahmed's screenshot:
    // sales 1,601,735 with VAT 193.46, input VAT negative).
    const ent = {}; all.forEach((l, i) => { const k = l.eid ? [l.src, 'e' + l.eid].join('|') : l.no !== '' && l.no !== null && l.no !== undefined ? [l.src, l.date, 'n' + l.no, l.eds].join('|') : l.ds ? l.date + '|d' + l.ds : 'x' + i; (ent[k] || (ent[k] = { key: k, lines: [], date: l.date, no: l.no })).lines.push(l); });
    // Stored pulls may carry no entity id at all (Ahmed screenshot after the
    // eid fix: diffs unchanged -65,901.04 / 28,736.63 / 9,573.95), so two
    // different entries sharing source+date+number still merge into one
    // group and a return is absorbed into a sale/settlement. Daftra rows
    // arrive grouped by journal in order, so a merged group partitions
    // sequentially into balanced chunks (debit = credit); splitting on
    // those boundaries recovers the original entries by substance.
    const entries = [];
    Object.values(ent).forEach(g => {
      const L = g.lines, chunks = []; let cur = [], bal = 0;
      L.forEach(l => { cur.push(l); bal += (+l.dr || 0) - (+l.cr || 0); if (cur.length >= 2 && Math.abs(bal) < 0.005) { chunks.push(cur); cur = []; bal = 0; } });
      if (!cur.length && chunks.length > 1) chunks.forEach((c, i) => entries.push({ key: g.key + '#' + i, lines: c, date: g.date, no: g.no }));
      else entries.push(g);
    });
    entries.forEach(e => {
      const L = e.lines; e.date = L.map(l => l.date).sort()[0];
      e.desc = L.map(l => l.ds).join(' ');
      const rev = L.filter(isRev), purch = L.filter(isPurchBase);
      e.revCr = sum(rev, l => l.cr); e.revDr = sum(rev, l => l.dr);
      e.purchDr = sum(purch, l => l.dr); e.purchCr = sum(purch, l => l.cr); e.purchNet = e.purchDr - e.purchCr;
      e.hasVat = L.some(l => isVat(l) || isSettleAcct(l));
      const outL = L.filter(isOut), inL = L.filter(isIn), genL = L.filter(isGenVat), stL = L.filter(isSettleAcct);
      const outDr = sum(outL, l => l.dr), outCr = sum(outL, l => l.cr), inDr = sum(inL, l => l.dr), inCr = sum(inL, l => l.cr), stDr = sum(stL, l => l.dr), stCr = sum(stL, l => l.cr);
      const genDr0 = sum(genL, l => l.dr), genCr0 = sum(genL, l => l.cr);
      const acctNames = L.map(l => l.acct || '').join(' ');
      const descVat = /قيمة مضافة|value added|\bvat\b/i.test(e.desc);
      const descSettle = (descVat && /تسوية|استحقاق|سداد|settle|payment/i.test(e.desc)) || /تسوية ضريبة|سداد ضريبة|استحقاق ضريبة/.test(e.desc);
      // False positives in Ahmed's settlement table: transfer fees, closing,
      // depreciation and income-tax payments are not VAT settlements unless
      // the narration actually says قيمة مضافة.
      const descBad = !descVat && /إهلاك|اهلاك|depreciation|ضريبة الدخل|ضريبه الدخل|income tax|رسوم حوالة|حوالة فورية|رسوم بنكية|bank fee/i.test(e.desc + ' ' + acctNames);
      const descClosing = !descVat && /إقفال|اقفال|إغلاق|اغلاق|closing/i.test(e.desc);
      const blockKind = descBad || descClosing;
      // Returns (Ahmed: أنت حسبت المرتجع): a sales return REDUCES output VAT
      // and a purchase return REDUCES input VAT, once, never as a new
      // sale/purchase and never as a settlement/payment. Detect by narration,
      // return account names, and substance (counterpart customer credit /
      // supplier debit) so a return whose base account is not recognised as
      // revenue/purchase-base still reduces the right side. The old code sent
      // such returns to "payment", leaving Q1 input VAT excess by the return
      // amount (216,001.17 vs settlement 150,100.13 = 65,901.04).
      const retSalesDesc = /مرتجع[^.]{0,20}مبيعات|مبيعات[^.]{0,20}مرتجع|مردودات المبيعات|إشعار دائن|sales return|credit note/i.test(e.desc + ' ' + acctNames);
      const retPurchDesc = /مرتجع[^.]{0,20}مشتريات|مشتريات[^.]{0,20}مرتجع|مردودات المشتريات|إشعار مدين|purchase return|debit note/i.test(e.desc + ' ' + acctNames);
      const retAnyDesc = retSalesDesc || retPurchDesc || /فاتورة مرتجعة|مرتجع|مردودات|return invoice|returned invoice/i.test(e.desc + ' ' + acctNames);
      const purchDesc = /فاتورة مشتريات|مشتريات|شراء|purchase|bill/i.test(e.desc);
      const salesDesc = /فاتورة مبيعات|مبيعات|بيع|sales invoice/i.test(e.desc);
      const customerCr = sum(L.filter(l => (/^1204/.test(l.code) || /عميل|عملاء|customer|receivable/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.cr);
      const supplierDr = sum(L.filter(l => (/^221/.test(l.code) || /مورد|supplier/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.dr);
      const vatDrSide = outDr + genDr0 + stDr, vatCrSide = inCr + genCr0 + stCr;
      // Substance first (Ahmed red diffs Q1 -65,901.04 / Q2 28,736.63 /
      // Q3 9,573.95 after dedupe): a debit on output VAT (215001) with no
      // settlement shape (no input credit, no intermediary credit) and no
      // explicit payment-to-authority shape is a sales return reducing
      // output — even when the counterpart is a name-only customer or an
      // unrecognised returns account and the narration only says
      // «فاتورة مرتجعة». Likewise a credit on input VAT (215002) with no
      // settlement shape is a purchase return reducing input. The old code
      // sent both to "payment", leaving computed nets at -56,326.74 /
      // 33,714.45 / 15,051.41 against settlements 9,574.30 / 4,977.82 /
      // 5,477.46.
      const cashCr0 = sum(L.filter(l => (isCashL(l) || /جاري|شريك|partner/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.cr);
      const cashDr0 = sum(L.filter(l => (isCashL(l) || /جاري|شريك|partner/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.dr);
      const settleShape = outDr > 0.005 && inCr > 0.005;
      const payShape = descSettle && cashCr0 > 0.005 && !retAnyDesc && customerCr < 0.005 && e.revDr < 0.005;
      const refundShape = descSettle && cashDr0 > 0.005 && !retAnyDesc && supplierDr < 0.005 && e.purchCr < 0.005;
      e.retSales = !settleShape && !payShape && (retSalesDesc || (e.revDr > 0.005 && vatDrSide > 0.005) || (customerCr > 0.005 && vatDrSide > 0.005 && e.revCr < 0.005 && retAnyDesc) || (outDr > 0.005 && inCr < 0.005 && stCr < 0.005 && genCr0 < 0.005 && !payShape));
      e.retPurch = !settleShape && !refundShape && (retPurchDesc || (e.purchCr > 0.005 && vatCrSide > 0.005) || (supplierDr > 0.005 && vatCrSide > 0.005 && e.purchDr < 0.005) || (inCr > 0.005 && outDr < 0.005 && stDr < 0.005 && genDr0 < 0.005 && !refundShape));
      // Opening/closing entries are not period sales/purchases/VAT. Classify by
      // substance: opening narration, or a P&L-zeroing entry against equity.
      // A mid-year entry merely NAMED إقفال against inventory stays operating.
      const equity = L.some(l => /^3/.test(l.code) || /رأس المال|أرباح مرحلة|احتياطي|retained|equity/i.test(l.acct || ''));
      const expCr = sum(L.filter(l => /^5/.test(l.code)), l => l.cr);
      // Opening-balance entry: excluded even when it carries asset/expense
      // (purchase-base) debits — the old !purchDr guard let an opening input-VAT
      // debit leak into Q1 input VAT and inflate it.
      e.excluded = e.hasVat || rev.length ? (/رصيد افتتاحي|أرصدة افتتاحية|قيد افتتاحي|opening balance/i.test(e.desc) && !/invoice|bill|فاتورة/i.test(e.lines.map(l => l.src).join(' '))) || (descClosing && e.revDr > 0.005 && (equity || expCr > 0.005 || (outDr > 0.005 && inCr > 0.005))) || (equity && e.revDr > 0.005 && expCr > 0.005 && /ترحيل/i.test(e.desc)) : false;
      // Classify each VAT component by substance, not by what else is in the entry.
      // A settlement clearing (output debit + input credit, or an output debit /
      // input credit with no matching return) is excluded from the period's
      // output/input VAT even when the same entry carries a fine, a partner
      // current account or a bank line.
      // e.pay = actual payment out (bank/cash/partner), e.settleNet = net due
      // evidenced by the settlement entry itself (Ahmed: قيود التسوية هي المرجع
      // لصافي كل ربع والمبلغ المدفوع فعليًا يبين الغلط بالمقارنة).
      e.out = 0; e.inn = 0; e.pay = 0; e.fine = 0; e.outLines = []; e.inLines = [];
      e.settleNet = 0; e.settleOut = 0; e.settleIn = 0; e.kind = ''; e.settleMismatch = 0;
      e.retOutVat = 0; e.retInVat = 0; e.retOutLines = []; e.retInLines = [];
      if (!e.excluded) {
        // A clearing shape inside a closing/depreciation/fee/income-tax entry
        // is not a VAT settlement; returns are never clearing either.
        const clearing = !blockKind && !e.retSales && !e.retPurch && outDr > 0.005 && inCr > 0.005 && e.revDr < 0.005 && e.purchCr < 0.005;
        const cashPartnerCr = sum(L.filter(l => (isCashL(l) || /جاري|شريك|partner/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.cr);
        const cashPartnerDr = sum(L.filter(l => (isCashL(l) || /جاري|شريك|partner/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.dr);
        if (clearing) {
          // Daftra settlement: Dr المحصلة, Cr المدفوعة, Cr تحت التسوية (net).
          e.kind = 'settlement'; e.settleOut = outDr; e.settleIn = inCr; e.settleNet = outDr - inCr;
          const inter = (stCr - stDr) + sum(genL, l => l.cr - l.dr);
          if (Math.abs(inter) > 0.005) e.settleMismatch = inter - e.settleNet; // intermediary credited: not yet paid
          else if (cashPartnerCr - cashPartnerDr > 0.005 || e.settleNet < -0.005) e.pay = e.settleNet; // settled straight to bank/partner = paid (or refunded)
        } else {
          if (outCr - outDr >= 0 || e.retSales) { e.out += outCr - outDr; e.outLines.push(...outL); if (e.retSales && outDr > outCr) { e.retOutVat += outDr - outCr; e.retOutLines.push(...outL.filter(l => l.dr > 0.005)); } }
          else if (!blockKind) { e.pay += outDr - outCr; e.settleOut += outDr - outCr; e.settleNet += outDr - outCr; e.kind = 'payment'; } // output debit with no sales return = direct payment of net due
          if (inDr - inCr >= 0 || e.retPurch) { e.inn += inDr - inCr; e.inLines.push(...inL); if (e.retPurch && inCr > inDr) { e.retInVat += inCr - inDr; e.retInLines.push(...inL.filter(l => l.cr > 0.005)); } }
          else if (!blockKind) { e.pay += inDr - inCr; e.settleIn += inCr - inDr; e.settleNet += inDr - inCr; if (!e.kind) e.kind = 'payment'; } // input credit with no purchase return = credit applied
        }
        // Generic single VAT account (215): credit beside revenue = output,
        // debit beside a purchase base = input, otherwise settlement/refund.
        // A cash purchase (expense + 15% VAT debit + bank credit) is input VAT,
        // not a fine; a settlement+fine (VAT debit far above 15% of the expense,
        // no supplier) is a payment with the expense as the fine.
        // In a clearing entry a generic line is the intermediary: never let it
        // cancel the settlement net.
        const genDr = sum(genL, l => l.dr);
        const otherDr = sum(L.filter(l => !isVat(l) && !isSettleAcct(l)), l => l.dr), otherCr = sum(L.filter(l => !isVat(l) && !isSettleAcct(l)), l => l.cr);
        const supplier = L.some(l => /^2211/.test(l.code) || /مورد|supplier|payable/i.test(l.acct || ''));
        const supplierCr = sum(L.filter(l => (/^2211/.test(l.code) || /مورد|supplier/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.cr);
        const customerDr = sum(L.filter(l => (/^1204/.test(l.code) || /عميل|عملاء|customer|receivable/i.test(l.acct || '')) && !isVat(l) && !isSettleAcct(l)), l => l.dr);
        const finePattern = !clearing && !e.retSales && !e.retPurch && genDr > 0.005 && e.purchDr > 0.005 && e.revCr < 0.005 && !supplier && Math.abs(genDr - e.purchNet * 0.15) > Math.max(1, Math.abs(e.purchNet) * 0.02) && (genDr > e.purchNet || /غرام|تسوية|سداد|هيئة الزكاة|zatca|fine|settle/i.test(e.desc));
        if (!clearing) genL.forEach(l => {
          // A generic VAT debit against a supplier credit is input VAT even
          // when the purchase base sits in another entry; counting it as a
          // settlement understated input VAT and inflated the net due.
          // Returns first: generic credit in a purchase return reduces input,
          // generic debit in a sales return reduces output — never payment.
          if (l.cr > 0.005) { if (e.retPurch || retAnyDesc) { e.inn -= l.cr; e.inLines.push(l); e.retInVat += l.cr; e.retInLines.push(l); if (!e.retPurch) e.retPurch = true; } else if (e.revCr > 0.005 || customerDr > 0.005 || salesDesc || (otherDr > 0.005 && !descSettle)) { e.out += l.cr; e.outLines.push(l); } else if (e.purchCr > 0.005 || supplierDr > 0.005) { e.inn -= l.cr; e.inLines.push(l); e.retInVat += l.cr; e.retInLines.push(l); } else if (!blockKind) { e.pay -= l.cr; e.settleNet -= l.cr; if (!e.kind) e.kind = 'payment'; } }
          if (l.dr > 0.005) { if (e.retSales || retAnyDesc) { e.out -= l.dr; e.outLines.push(l); e.retOutVat += l.dr; e.retOutLines.push(l); if (!e.retSales) e.retSales = true; } else if (finePattern) { if (!blockKind) { e.pay += l.dr; e.settleNet += l.dr; e.kind = 'payment'; } } else if (e.purchDr > 0.005 || supplierCr > 0.005 || purchDesc || (otherDr > 0.005 && otherCr > 0.005 && !descSettle)) { e.inn += l.dr; e.inLines.push(l); } else if (e.revDr > 0.005 || customerCr > 0.005) { e.out -= l.dr; e.outLines.push(l); e.retOutVat += l.dr; e.retOutLines.push(l); } else if (!blockKind) { e.pay += l.dr; e.settleNet += l.dr; e.kind = 'payment'; } }
        });
        // Settlement intermediary lines outside a clearing entry: credit beside
        // revenue is really output, debit beside a purchase base is really
        // input; otherwise credit = settlement net due (unpaid), debit =
        // actual payment to the authority.
        if (!clearing && stL.length) {
          // Returns on the intermediary account reduce the right side; a
          // debit beside a purchase base is input VAT even for a cash
          // purchase (bank credit counterpart) — the old cashPartnerCr guard
          // dropped such input VAT (Q2 short by ~28,543) into "payment".
          if (e.retPurch && stCr > 0.005) { e.inn -= stCr; e.inLines.push(...stL.filter(l => l.cr > 0.005)); e.retInVat += stCr; e.retInLines.push(...stL.filter(l => l.cr > 0.005)); }
          else if (e.retSales && stDr > 0.005) { e.out -= stDr; e.outLines.push(...stL.filter(l => l.dr > 0.005)); e.retOutVat += stDr; e.retOutLines.push(...stL.filter(l => l.dr > 0.005)); }
          else if (stCr > 0.005 && retAnyDesc) { e.inn -= stCr; e.inLines.push(...stL.filter(l => l.cr > 0.005)); e.retInVat += stCr; e.retInLines.push(...stL.filter(l => l.cr > 0.005)); e.retPurch = true; }
          else if (stDr > 0.005 && retAnyDesc) { e.out -= stDr; e.outLines.push(...stL.filter(l => l.dr > 0.005)); e.retOutVat += stDr; e.retOutLines.push(...stL.filter(l => l.dr > 0.005)); e.retSales = true; }
          else if (stCr > 0.005 && (e.revCr > 0.005 || salesDesc || (otherDr > 0.005 && !descSettle))) { e.out += stCr; e.outLines.push(...stL.filter(l => l.cr > 0.005)); }
          else if (stDr > 0.005 && (e.purchDr > 0.005 || purchDesc || (otherDr > 0.005 && otherCr > 0.005)) && !descSettle) { e.inn += stDr; e.inLines.push(...stL.filter(l => l.dr > 0.005)); }
          else if (blockKind) { /* closing/depreciation/fee/income-tax: not VAT evidence */ }
          else if (stDr - stCr > 0.005) { e.pay += stDr - stCr; e.settleNet += stDr - stCr; e.kind = 'payment'; }
          else if (stCr - stDr > 0.005) { e.settleNet += stCr - stDr; e.kind = 'settlement'; }
        }
        if (finePattern) e.fine = e.purchNet;
        else if (e.pay > 0.005 && /غرام|fine/i.test(e.desc)) e.fine = sum(L.filter(l => /^5/.test(l.code)), l => l.dr - l.cr);
        if (clearing && e.purchDr > 0.005 && /غرام|fine/i.test(e.desc)) e.fine = sum(L.filter(l => /^5/.test(l.code)), l => l.dr - l.cr);
      }
      e.settle = !e.excluded && !!e.kind && Math.abs(e.out) < 0.005 && Math.abs(e.inn) < 0.005;
      // Purchase base: journal expense lines beside input VAT often include
      // non-taxable amounts (base 1,856,407 vs input VAT 206,739 = 11.1% in
      // Ahmed's Q2). Box 7 base is the standard-rated base: use the journal
      // base only when it reconciles at 15%, else derive it from input VAT.
      e.inBaseRaw = Math.abs(e.inn) > 0.005 ? e.purchNet : 0;
      e.inBase = Math.abs(e.inn) > 0.005 ? (Math.abs(e.purchNet) > 0.005 && Math.abs(e.inn - e.purchNet * 0.15) <= Math.max(1, Math.abs(e.purchNet) * 0.005) ? e.purchNet : e.inn / 0.15) : 0;
      e.retSalesBase = e.retSales ? (e.revDr > 0.005 ? e.revDr : e.retOutVat / 0.15) : 0;
      e.retPurchBase = e.retPurch ? (e.purchCr > 0.005 ? e.purchCr : e.retInVat / 0.15) : 0;
      // Which quarter a settlement/payment evidences: explicit quarter in the
      // narration wins; a settlement dated at quarter-end settles that
      // quarter; one dated in the month after quarter-end (payment window)
      // settles the previous quarter; otherwise its own quarter.
      e.evQ = null;
      if (e.kind && e.date) {
        const qm = e.desc.match(/الربع\s*(الأول|الاول|1|الثاني|2|الثالث|3|الرابع|4)/) || e.desc.match(/\bQ([1-4])\b/i);
        const y = +e.date.slice(0, 4), mo = +e.date.slice(5, 7), dy = +e.date.slice(8, 10), q = Math.floor((mo - 1) / 3) + 1;
        if (qm) { const qq = /الأول|الاول|^1$/.test(qm[1]) ? 1 : /الثاني|^2$/.test(qm[1]) ? 2 : /الثالث|^3$/.test(qm[1]) ? 3 : 4; e.evQ = { y: qq > q ? y - 1 : y, q: qq }; }
        else if (mo % 3 === 0 && dy >= 26) e.evQ = { y, q };
        else if (mo % 3 === 1) e.evQ = q === 1 ? { y: y - 1, q: 4 } : { y, q: q - 1 };
        else e.evQ = { y, q };
      }
      e.moveOut = outCr - outDr; e.moveIn = inDr - inCr; e.moveGen = sum(genL, l => l.dr - l.cr);
    });
    const within = (x, a, b) => (!a || x >= a) && (!b || x <= b);
    const calc = (a, b) => {
      const E = entries.filter(e => !e.excluded && within(e.date, a, b));
      const r = { rev: [], out: [], inn: [], salesBase: 0, zeroBase: 0, exportBase: 0, exemptBase: 0, outVat: 0, inVat: 0, inBase: 0, moveOut: 0, moveIn: 0, moveGen: 0, settlePay: 0, settleNet: 0, inBaseRaw: 0, retOutVat: 0, retInVat: 0, retSalesBase: 0, retPurchBase: 0, retSalesEntries: [], retPurchEntries: [], setl: entries.filter(e => e.settle && within(e.date, a, b)) };
      E.forEach(e => {
        e.lines.forEach(l => { if (isRev(l)) { const c = vatLineClass(l.acct), v = l.cr - l.dr; r.rev.push(Object.assign({ cls: c }, l)); if (c === 'std') r.salesBase += v; else if (c === 'zero') r.zeroBase += v; else if (c === 'export') r.exportBase += v; else r.exemptBase += v; } });
        r.out.push(...e.outLines); r.outVat += e.out; r.inn.push(...e.inLines); r.inVat += e.inn; r.inBase += e.inBase;
        r.retOutVat += e.retOutVat || 0; r.retInVat += e.retInVat || 0; r.retSalesBase += e.retSalesBase || 0; r.retPurchBase += e.retPurchBase || 0;
        if (e.retSales && (e.retOutVat > 0.005)) r.retSalesEntries.push(e);
        if (e.retPurch && (e.retInVat > 0.005)) r.retPurchEntries.push(e);
        // Sales-return base on an unrecognised account never entered salesBase
        // via revenue lines; deduct the derived base once (not twice).
        if (e.retSales && e.revDr < 0.005 && e.retOutVat > 0.005) r.salesBase -= e.retOutVat / 0.15;
        r.moveOut += e.moveOut; r.moveIn += e.moveIn; r.moveGen += e.moveGen; r.settlePay += e.pay; r.settleNet += e.settleNet; r.inBaseRaw += e.inBaseRaw || 0;
      });
      r.outGross = r.outVat + r.retOutVat; r.inGross = r.inVat + r.retInVat;
      r.accts = [...new Set(r.rev.concat(r.out, r.inn).map(l => l.code + ' - ' + l.acct))]; return r;
    };
    const cur = calc(from, to);
    // quarters across the whole data range
    const dates = all.map(l => l.date).filter(Boolean).sort(); const qsAll = [];
    if (dates.length) { let y = +dates[0].slice(0, 4), q = Math.floor((+dates[0].slice(5, 7) - 1) / 3) + 1; const yl = +dates[dates.length - 1].slice(0, 4), ql = Math.floor((+dates[dates.length - 1].slice(5, 7) - 1) / 3) + 1;
      while (y < yl || (y === yl && q <= ql)) { const a = y + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01', b = new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10); const c = calc(a, b); qsAll.push({ y, q, a, b, c, net: c.outVat - c.inVat, paid: 0, pays: [] }); if (++q > 4) { q = 1; y++; } } }
    // Settlement evidence per quarter vs computed return: clearing entries
    // (Dr محصلة / Cr مدفوعة) are the reference; direct payments are evidence
    // only when no clearing entry exists for that quarter (no double count).
    // Cumulative settlement entry (Ahmed 0709 dated 2026-09-30, components
    // 564,966.61/544,937.03 = Q1+Q2+Q3, narration naming an earlier quarter):
    // attributing it to the named quarter double-counted Q2 settleNet
    // (25,007.40) and left Q3 with only its payment. Detect by substance:
    // components far above the named quarter but matching cumulative computed
    // output through the entry-date quarter -> attribute to date quarter and
    // derive that quarter alone by subtracting prior quarters' settlements.
    entries.filter(e => !e.excluded && e.kind === 'settlement' && e.evQ && e.date).forEach(e => {
      const dy = +e.date.slice(0, 4), dq = Math.floor((+e.date.slice(5, 7) - 1) / 3) + 1;
      if (dy === e.evQ.y && dq === e.evQ.q) return;
      const named = qsAll.find(x => x.y === e.evQ.y && x.q === e.evQ.q);
      const cumOut = qsAll.filter(x => x.y === dy && x.q <= dq).reduce((a, x) => a + x.c.outVat, 0);
      if (named && e.settleOut > Math.max(named.c.outVat, 1) * 1.3 && Math.abs(e.settleOut - cumOut) <= Math.max(1000, cumOut * 0.02)) { e.cumulative = true; e.cumOut = e.settleOut; e.cumIn = e.settleIn; e.cumNet = e.settleNet; e.evQ = { y: dy, q: dq }; }
    });
    qsAll.forEach(Q => { Q.settleNet = 0; Q.settleOut = 0; Q.settleIn = 0; Q.settleEntries = []; Q.payEntries = []; });
    entries.filter(e => !e.excluded && e.kind && e.evQ).forEach(e => {
      let Q = qsAll.find(x => x.y === e.evQ.y && x.q === e.evQ.q);
      if (!Q) { const a = e.evQ.y + '-' + String((e.evQ.q - 1) * 3 + 1).padStart(2, '0') + '-01', b = new Date(Date.UTC(e.evQ.y, e.evQ.q * 3, 0)).toISOString().slice(0, 10); const c = calc(a, b); Q = { y: e.evQ.y, q: e.evQ.q, a, b, c, net: c.outVat - c.inVat, paid: 0, pays: [], settleNet: 0, settleOut: 0, settleIn: 0, settleEntries: [], payEntries: [] }; qsAll.push(Q); qsAll.sort((x, z) => x.a < z.a ? -1 : 1); }
      (e.kind === 'settlement' ? Q.settleEntries : Q.payEntries).push(e);
    });
    let priorSettleOut = 0, priorSettleIn = 0, priorSettleNet = 0, priorSettleYear = null;
    qsAll.forEach(Q => {
      if (priorSettleYear !== Q.y) { priorSettleOut = 0; priorSettleIn = 0; priorSettleNet = 0; priorSettleYear = Q.y; }
      const src = Q.settleEntries.length ? Q.settleEntries : Q.payEntries;
      const cum = Q.settleEntries.find(e => e.cumulative);
      if (cum) { Q.settleOut = cum.cumOut - priorSettleOut; Q.settleIn = cum.cumIn - priorSettleIn; Q.settleNet = cum.cumNet - priorSettleNet; Q.cumulativeSettle = cum; }
      else { Q.settleNet = src.reduce((a, e) => a + e.settleNet, 0); Q.settleOut = Q.settleEntries.reduce((a, e) => a + e.settleOut, 0); Q.settleIn = Q.settleEntries.reduce((a, e) => a + e.settleIn, 0); }
      if (Q.settleEntries.length) { priorSettleOut += Q.settleOut; priorSettleIn += Q.settleIn; priorSettleNet += Q.settleNet; }
      Q.hasSettle = src.length > 0;
      Q.diffNet = Q.hasSettle ? Q.net - Q.settleNet : null;
      Q.diffOut = Q.settleEntries.length ? Q.c.outVat - Q.settleOut : null;
      Q.diffIn = Q.settleEntries.length ? Q.c.inVat - Q.settleIn : null;
    });
    let carry = 0; qsAll.forEach(Q => { Q.carryIn = carry; Q.effectiveNet = Q.hasSettle ? Q.settleNet : Q.net; Q.due = Q.effectiveNet - carry; if (Q.due < -0.5) { carry = -Q.due; Q.credit = carry; } else carry = 0; Q.rem = Math.max(Q.due, 0); });
    const prior = []; const pays = entries.filter(e => !e.excluded && Math.abs(e.pay) > 0.005).sort((x, y) => x.date < y.date ? -1 : 1);
    pays.forEach(e => { let amt = e.pay; let cand = qsAll.filter(Q => Q.a <= e.date); const ev = e.evQ && qsAll.find(Q => Q.y === e.evQ.y && Q.q === e.evQ.q); if (ev) cand = [ev].concat(cand.filter(Q => Q !== ev)); if (amt > 0) { for (const Q of cand) { if (amt < 0.005) break; const cap = Math.max(Q.rem, (Q.hasSettle ? Q.settleNet : 0) - Q.paid, 0); if (cap > 0.005) { const t = Math.min(cap, amt); Q.rem = Math.max(Q.rem - t, 0); Q.paid += t; Q.pays.push({ date: e.date, no: e.no, amount: t }); amt -= t; } } if (amt > 0.005) { const last = cand[cand.length - 1]; if (last && last.due > 0.5) { last.paid += amt; last.over = (last.over || 0) + amt; last.pays.push({ date: e.date, no: e.no, amount: amt }); } else prior.push({ date: e.date, no: e.no, amount: amt }); } } else { const last = cand.find(Q => Q.credit > 0) || null; if (last) { last.paid += amt; last.pays.push({ date: e.date, no: e.no, amount: amt }); } else prior.push({ date: e.date, no: e.no, amount: amt }); } });
    qsAll.forEach(Q => { Q.setl = Q.paid; Q.st = Math.abs(Q.net) < 0.5 && !Q.carryIn && !Q.hasSettle ? 'لا ضريبة' : Q.due < -0.5 && !(Q.hasSettle && Q.settleNet > 0.5) ? 'رصيد دائن يُرحَّل للربع التالي' : Math.abs(Q.due) < 0.5 && !Q.hasSettle ? 'لا ضريبة مستحقة بعد الرصيد المرحّل' : Q.hasSettle && Math.abs(Q.diffNet) > 1 ? 'يوجد قيد تسوية بمبلغ مختلف عن المحسوب — راجع الفرق' : Q.rem < 1 && Q.paid > Q.due + 1 ? 'مدفوع بزيادة' : Q.rem < 1 && Q.paid > 0.5 ? 'تم تسويته وسداده' : Q.hasSettle ? 'تمت التسوية — بانتظار السداد' : Q.paid > 0.5 ? 'تسوية جزئية' : 'لم يُسوَّ'; });
    const actDates = entries.filter(e => !e.excluded && (e.hasVat || e.revCr > 0.005 || e.revDr > 0.005)).map(e => e.date).filter(Boolean).sort();
    const y0 = from ? from.slice(0, 4) : to ? to.slice(0, 4) : (actDates.length ? actDates[actDates.length - 1].slice(0, 4) : dates.length ? dates[dates.length - 1].slice(0, 4) : String(new Date().getFullYear()));
    const qs = [1, 2, 3, 4].map(q => qsAll.find(Q => String(Q.y) === y0 && Q.q === q) || (() => { const a = y0 + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01', b = new Date(Date.UTC(+y0, q * 3, 0)).toISOString().slice(0, 10); const c = calc(a, b); return { y: +y0, q, a, b, c, net: c.outVat - c.inVat, paid: 0, pays: [], carryIn: 0, due: c.outVat - c.inVat, rem: Math.max(c.outVat - c.inVat, 0), setl: 0, st: 'لا ضريبة', settleNet: 0, settleOut: 0, settleIn: 0, settleEntries: [], payEntries: [], hasSettle: false, diffNet: null, diffOut: null, diffIn: null }; })());
    const qa = from && qsAll.find(Q => Q.a === from); cur.carryIn = qa ? qa.carryIn : 0;
    // Label every settlement/payment entry by scope and give the evidence
    // table honest totals: quarterly settlements only (a cumulative entry
    // contributes its derived quarter, never its raw cumulative components
    // on top of the earlier quarters — Ahmed screenshot totals 964,901.31 /
    // 930,319.61 double-counted 0709 over 0209+0279). Payments total apart.
    entries.forEach(e => { e.scope = e.kind !== 'settlement' ? 'payment' : e.cumulative ? 'cumulative' : 'quarterly'; });
    qsAll.forEach(Q => { const cum = Q.settleEntries.find(e => e.cumulative); if (cum) { const others = Q.settleEntries.filter(e => e !== cum); cum.derivedOut = Q.settleOut - others.reduce((a, e) => a + e.settleOut, 0); cum.derivedIn = Q.settleIn - others.reduce((a, e) => a + e.settleIn, 0); cum.derivedNet = Q.settleNet - others.reduce((a, e) => a + e.settleNet, 0); } });
    const settleTotals = { out: qsAll.reduce((a, Q) => a + (Q.settleEntries.length ? Q.settleOut : 0), 0), inn: qsAll.reduce((a, Q) => a + (Q.settleEntries.length ? Q.settleIn : 0), 0), net: qsAll.reduce((a, Q) => a + (Q.settleEntries.length ? Q.settleNet : 0), 0), pay: entries.filter(e => !e.excluded && e.kind === 'payment').reduce((a, e) => a + e.pay, 0), fine: entries.filter(e => !e.excluded && e.kind).reduce((a, e) => a + (e.fine || 0), 0) };
    return { cur, qs, qsAll, year: y0, lines: all.length, dups: dupLines.length, dupEx: dupLines.slice(0, 5).map(l => (l.no || '') + ' ' + l.code + ' ' + (l.dr || l.cr)), dedupe: opt.dedupe !== false, settlements: entries.filter(e => e.settle), settleEntries: entries.filter(e => !e.excluded && e.kind).sort((x, z) => x.date < z.date ? -1 : 1), settleTotals, excluded: entries.filter(e => e.excluded), prior };
  }
  // ---- VAT (ZATCA return layout: 16 boxes) and tax report
  const r2 = x => Math.round(x * 100) / 100;
  function vatReport(sales, clients, from, to) {
    const undated = sales.filter(r => !r.Date).length; const rows = sales.filter(r => r.Date && (!from || r.Date >= from) && (!to || r.Date <= to));
    const cl = {}; (clients || []).forEach(c => { cl[c['اسم العميل']] = c; });
    const inv = {}; let rowN = 0; rows.forEach(r => { const noNo = !S(r['Invoice Number']); const k = (noNo ? '#row' + (rowN++) : r['Invoice Number']) + '|' + r['نوع'] + '|' + r['Customer Name'] + '|' + r.Date; const o = inv[k] || (inv[k] = { no: r['Invoice Number'], type: r['نوع'], date: r.Date, customer: r['Customer Name'], base: 0, vat: 0, total: 0 }); o.base += r['قبل الضريبة']; o.vat += r['الضرائب']; o.total += r['الإجمالي']; });
    const invs = Object.values(inv).map(o => Object.assign(o, { vatNo: ((cl[o.customer] || {})['الرقم الضريبي']) || '', rate: o.base ? o.vat / o.base * 100 : 0, odd: o.base && Math.abs(o.vat) > 0.005 && Math.abs(o.vat - o.base * 0.15) > Math.max(0.05, Math.abs(o.base) * 0.0005) })).sort((a, b) => a.date < b.date ? -1 : 1);
    const mon = {}; invs.forEach(o => { const k = o.date.slice(0, 7); const m = mon[k] || (mon[k] = { month: k, base: 0, vat: 0, retBase: 0, retVat: 0, n: 0 }); if (o.type === 'مرتجع') { m.retBase += -Math.abs(o.base); m.retVat += -Math.abs(o.vat); } else { m.base += o.base; m.vat += o.vat; m.n++; } });
    const allSale = invs.filter(o => o.type !== 'مرتجع'), ret = invs.filter(o => o.type === 'مرتجع');
    // returns always reduce the return: take the absolute value whatever sign the source used. Sales with no VAT at all are zero-rated or exempt and do not belong in Box 1 (standard rate).
    const zeroRated = allSale.filter(o => o.base > 0 && Math.abs(o.vat) < 0.005), sale = allSale.filter(o => zeroRated.indexOf(o) < 0);
    const retAdj = ret.reduce((a, o) => a - Math.abs(o.base), 0), retVat = ret.reduce((a, o) => a - Math.abs(o.vat), 0);
    const b1 = { amount: sale.reduce((a, o) => a + o.base, 0), adj: retAdj, vat: sale.reduce((a, o) => a + o.vat, 0) + retVat };
    return { undated, zeroRated: { n: zeroRated.length, base: zeroRated.reduce((a, o) => a + o.base, 0) }, invs, months: Object.values(mon).sort((a, b) => a.month < b.month ? -1 : 1), b1, count: invs.length, noVat: invs.filter(o => o.type !== 'مرتجع' && !o.vatNo && o.base >= 1000), odd: invs.filter(o => o.odd) };
  }
  function vatReturn(o) {
    const z = { amount: 0, adj: 0, vat: 0 }, b = k => Object.assign({}, z, o[k] || {});
    const B = {}; B[1] = b('b1'); B[2] = b('b2'); B[3] = b('b3'); B[4] = b('b4'); B[5] = b('b5');
    B[6] = { amount: 0, adj: 0, vat: 0 }; [1, 2, 3, 4, 5].forEach(k => { B[6].amount += B[k].amount; B[6].adj += B[k].adj; B[6].vat += B[k].vat; });
    B[7] = b('b7'); B[8] = b('b8'); B[9] = b('b9'); B[10] = b('b10'); B[11] = b('b11');
    B[12] = { amount: 0, adj: 0, vat: 0 }; [7, 8, 9, 10, 11].forEach(k => { B[12].amount += B[k].amount; B[12].adj += B[k].adj; B[12].vat += B[k].vat; });
    // Daftra 'others / تمت التسوية' is its own signed section: it enters the
    // declaration total once, never inside sales (box 1/6) or purchases (7/12).
    B.other = b('other');
    const due = B[6].vat - B[12].vat + B.other.vat; const corr = o.corrections || 0, credit = o.credit || 0;
    return { boxes: B, b13: due, b14: corr, b15: credit, b16: due + corr - credit };
  }
  // Daftra Tax Declaration report (/reports/tax_declaration): rows pulled per
  // quarter with Arabic headers. Exact-period match only, so 1/1-31/3 uses
  // Daftra's own Q1 figures, never a full-year or neighbouring quarter.
  function taxDeclarationCalc(rows, from, to) {
    if (!from || !to || !rows || !rows.length) return null;
    const d10 = r => String(r || '').slice(0, 10);
    let mine = rows.filter(r => d10(r['من تاريخ']) === from && d10(r['إلى تاريخ']) === to);
    if (!mine.length) {
      // Cumulative period (e.g. 1/1-30/6, 1/1-30/9): sum the pulled quarters
      // only when they tile the requested period exactly, no gaps/overlaps.
      const periods = [...new Set(rows.map(r => d10(r['من تاريخ']) + '|' + d10(r['إلى تاريخ'])))].map(x => x.split('|')).filter(x => x[0] >= from && x[1] <= to).sort();
      const dayAfter = d => new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
      const tiles = periods.length > 1 && periods[0][0] === from && periods[periods.length - 1][1] === to && periods.every((x, i) => i === 0 || x[0] === dayAfter(periods[i - 1][1]));
      if (!tiles) return null;
      const keep = new Set(periods.map(x => x.join('|')));
      mine = rows.filter(r => keep.has(d10(r['من تاريخ']) + '|' + d10(r['إلى تاريخ'])));
    }
    if (!mine.length) return null;
    return declSum(mine, from, to);
  }
  function declSum(mine, from, to, extra) {
    const d10 = r => String(r || '').slice(0, 10);
    const sum = (sec, k) => mine.filter(r => r['القسم'] === sec).reduce((a, r) => a + (+r[k] || 0), 0);
    const netRows = mine.filter(r => r['القسم'] === 'net');
    const nPeriods = new Set(mine.map(r => d10(r['من تاريخ']) + '|' + d10(r['إلى تاريخ']))).size;
    const outVat = sum('sales', 'الضريبة'), inVat = sum('purchases', 'الضريبة');
    let otherVat = sum('others', 'الضريبة');
    const netTax = netRows.length >= nPeriods ? netRows.reduce((a, r) => a + (+r['الضريبة'] || 0), 0) : null;
    // Daftra rounds each section; its bottom total can differ by a halala
    // from sales-purchases+others. Match Daftra's total exactly.
    let roundingAdj = 0;
    if (netTax !== null) { const diff = Math.round((netTax - (outVat - inVat + otherVat)) * 100) / 100;
      if (diff && Math.abs(diff) <= 0.05) { otherVat = Math.round((otherVat + diff) * 100) / 100; roundingAdj = diff; } }
    return Object.assign({ rows: mine, salesBase: sum('sales', 'المبلغ'), salesAdj: sum('sales', 'التعديلات'), outVat,
      purchBase: sum('purchases', 'المبلغ'), purchAdj: sum('purchases', 'التعديلات'), inVat,
      otherBase: sum('others', 'المبلغ'), otherAdj: sum('others', 'التعديلات'), otherVat, roundingAdj,
      netTax, from, to }, extra || {});
  }
  // Year total (Ahmed: كل ربع تمام، الإجمالي بيظهر رقم كبير): sum ONLY the
  // pulled Daftra quarters of the selected year. No-period / full-year views
  // must never fall back to all journals of all years. Quarters not pulled
  // are reported missing, and from/to show the period actually covered.
  function taxDeclarationYearCalc(rows, year) {
    const y = String(year || '').slice(0, 4); if (!/^\d{4}$/.test(y) || !rows || !rows.length) return null;
    const d10 = r => String(r || '').slice(0, 10);
    const qPeriod = q => [y + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01', new Date(Date.UTC(+y, q * 3, 0)).toISOString().slice(0, 10)];
    const quarters = [], missing = [], seen = {}, mine = [];
    [1, 2, 3, 4].forEach(q => {
      const [a, b] = qPeriod(q);
      const qr = rows.filter(r => d10(r['من تاريخ']) === a && d10(r['إلى تاريخ']) === b);
      if (!qr.length) { missing.push(q); return; }
      quarters.push(q);
      qr.forEach(r => { const k = [a, b, r['القسم'], r['معرف الضريبة'] || '', r['اسم الضريبة'] || '', r['النسبة'] || '', r['المبلغ'], r['التعديلات'], r['الضريبة']].join('|'); if (!seen[k]) { seen[k] = 1; mine.push(r); } });
    });
    if (!quarters.length) return null;
    const from = qPeriod(quarters[0])[0], to = qPeriod(quarters[quarters.length - 1])[1];
    return declSum(mine, from, to, { year: y, quarters, missing, yearTotal: true, complete: !missing.length });
  }
  // ---- Zakat / income tax worksheet (summary-level indirect method; draft)
  function zakatWorksheet(fin, i) {
    i = i || {};
    const equity = fin.tot.equityBook - (fin.dblPL ? fin.eqCurPL : 0), lt = fin.bs.liabLong.total, fixed = fin.bs.assetsFixed.total;
    const bookProfit = fin.net || 0, adjProfit = bookProfit + (i.addBack || 0); const profitAdd = Math.max(adjProfit, 0);
    // Internal sources: if equity already includes the current-year profit,
    // adjust equity only by (adjusted - book) profit, never add the whole
    // adjusted profit again (Ahmed screenshot: equity 14,592,603.84 +
    // long-term 246,909.58 + adjusted profit 2,452.17 double-counted).
    // With a duplicate current-year-profit account (dblPL) that account was
    // removed above, so the adjusted profit is added back once.
    const includesProfit = i.equityIncludesProfit !== undefined ? !!i.equityIncludesProfit : !!fin.dblPL;
    const internal = includesProfit ? equity + adjProfit - (fin.dblPL ? 0 : bookProfit) : equity + adjProfit;
    const deductions = fixed + (i.otherDed || 0) + (i.priorLoss || 0);
    // External sources (long-term liabilities + other additions) are capped
    // at the deducted assets they finance; the base itself is capped at
    // internal sources. Screenshot: external 246,909.58 capped at deducted
    // property 48,290.23, base capped at equity 14,592,603.84.
    const externalRaw = lt + (i.otherAdd || 0);
    const externalCap = Math.max(fixed + (i.otherDed || 0), 0);
    const external = Math.min(Math.max(externalRaw, 0), externalCap);
    const additions = internal + external + (i.provisions || 0);
    const raw = additions - deductions; const minBase = profitAdd;
    const internalCap = Math.max(internal, 0);
    const base = Math.min(Math.max(raw, 0), internalCap);
    const partnersDebit = Math.max(fin.partners || 0, 0);
    const blocked = partnersDebit > 100000 && partnersDebit > Math.abs(internal) * 0.05;
    const warn = []; if ((i.priorLoss || 0) > 0) warn.push('خسائر سنوات سابقة مخصومة (' + Math.round(i.priorLoss) + '): الخسائر المتراكمة تظهر عادةً سالبة داخل حقوق الملكية فتنخفض بها الوعاء أصلًا، وخصمها مرة ثانية يكرّرها. وقاعدة هيئة الزكاة لخصم الخسائر المرحّلة غير مؤكدة هنا: تحقق من اللائحة أو المحاسب قبل الاعتماد.');
    if (fin.dblPL) warn.push('حُذف حساب أرباح العام من حقوق الملكية في الوعاء لأن الربح يُضاف مرة منفصلة.');
    if (includesProfit && !fin.dblPL) warn.push('حقوق الملكية معروضة شاملة ربح السنة، فعُدّلت بفرق الربح المعدل عن الدفتري فقط (' + Math.round(adjProfit - bookProfit) + ') ولم يُضف الربح المعدل كاملًا مرة ثانية. لو حقوق الملكية لا تشمل ربح السنة، ألغِ خيار «شاملة ربح السنة».');
    if (externalRaw > external + 0.005) warn.push('المصادر الخارجية (' + Math.round(externalRaw) + ') تجاوزت الأصول المحسومة (' + Math.round(externalCap) + ') فحُدّت بها: الالتزامات طويلة الأجل تُضاف بقدر ما تموّل أصولًا محسومة فقط.');
    if (raw > internalCap + 0.005) warn.push('الوعاء قبل السقف (' + Math.round(raw) + ') تجاوز مصادر الأموال الداخلية (' + Math.round(internalCap) + ') فحُدّ بها.');
    if (partnersDebit > 0.005) warn.push((blocked ? 'مانع اعتماد: ' : 'تنبيه: ') + 'رصيد مدين في جاري الشركاء قدره ' + Math.round(partnersDebit) + '. لو كان رأس مال غير مسدد أو مسحوبات، فحقوق الملكية والوعاء مضخّمة بهذا المبلغ. لا تعتمد الوعاء ولا الزكاة قبل حسم طبيعة هذا الرصيد مع الشركاء والمحاسب.');
    const days = i.days || 354; const rate = 0.025 * days / 354; const saudi = (i.saudiPct === undefined ? 100 : i.saudiPct) / 100;
    const zakat = base * rate * saudi; const cit = Math.max(adjProfit, 0) * 0.20 * (1 - saudi);
    return { warn, equity, equityAdj: internal, internal, internalCap, includesProfit, bookProfit, lt, externalRaw, external, externalCap, fixed, adjProfit, profitAdd, additions, deductions, raw, minBase, base, partnersDebit, blocked, days, rate, saudi, zakat, cit, total: zakat + cit };
  }

  const api = { taxDeclarationCalc, taxDeclarationYearCalc, vatJournalCalc, BAD, classifyInfo, vatReport, vatReturn, zakatWorksheet, genericTB, synthMerged, L2_CATS, parseCSV, detect, KIND_AR, fromAoa, toAoa, pqCoA, pqTB, pqMerge, financials, pqClients, pqSuppliers, custAcc, supAcc, pqStatement, customerSummary, pqCostCenter, projectSummary, pqSales, linkProjects, profitability, allocatePayments, feasibility, irr, num, isoDate, similarity };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Acct = api;
})(typeof window !== 'undefined' ? window : globalThis);
