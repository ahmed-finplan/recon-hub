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
    if (/(?:^|[-_])tax(?:[-_.]|$)|tax-computed/i.test(String(fname || ''))) return null; // tax-rate/computed-tax dataset: its amount column is a rate/total, never a trial balance
    // ISR/BSR report subsets (Daftra pull daftra-isr.csv / daftra-bsr.csv + year variants,
    // computed prog-isr/bsr too) are comparison reports, NOT competing trial balances:
    // detecting them as tbg made the duplicate-source guard block every classified
    // report and chart setup picked the 10-account ISR instead of the full TB (live trial).
    if (/(?:^|[-_])(?:isr|bsr)(?:[-_.]|$)|income[-_ ]statement|balance[-_ ]sheet/i.test(String(fname || ''))) return null;
    if (/القسم/.test(h0) && /القيمة/.test(h0) && /المستوى/.test(h0)) return null; // report-subset shape whatever the file name
    // z65: bank statement by filename or shape (Date/Description/Debit/Credit/Balance,
    // كشف بنك) — was «unknown type» toast + manual journal mapping prompt live,
    // even though Audit reconciliation consumed it. No account code/journal no.
    if (/bank[-_ ]?statement|كشف[-_ ]?(?:حساب[-_ ]?)?بنك|statement[-_ ]?bank/i.test(String(fname || ''))) return 'bank';
    if (/(^|\|)(date|التاريخ)(\||$)/i.test(h0) && /(description|بيان|البيان|details|narration)/i.test(h0) && /(debit|مدين)/i.test(h0) && /(credit|دائن)/i.test(h0) && /(balance|الرصيد|رصيد)/i.test(h0) && !/(account code|كود الحساب|journal|رقم القيد)/i.test(h0)) return 'bank';
    if (/trial[-_ ]balance|ميزان[-_ ]مراجعة/i.test(String(fname || ''))) return 'tbg'; // pull TB headers carry من تاريخ/إلى تاريخ + مدين/دائن: the journal guard below misread them as journal lines, so classified reports said «load files first» with 19 files loaded (live z56)
    if (/كود الحساب/.test(h0) && /اسم الحساب/.test(h0) && (/مستوى|مستوي|نوع الحساب|الحساب الأب/.test(h0)) && !/مدين|دائن/.test(h0)) return 'coa'; // z61: full-chart daftra-chart (كود/اسم/نوع/الأب/مركز) has no مستوى column and was undetected, so chart+journals built nothing
    if (/(^|\|)(code|account code)(\||$)/i.test(h0) && /account name/i.test(h0) && /(^|\|)(type|account_type)(\||$)/i.test(h0)) return 'coa'; // Odoo chart export: Code | Account Name | Type
    if (/الأرصدة/.test(h0) && /الكود/.test(h0)) return 'tb';
    if (/رقم القيد/.test(h0) && /معّرف|معرف للتحويل/.test(h0)) return 'stmt';
    if (/المعرف/.test(h0) && /الحساب الفرعي/.test(h0)) return 'cc';
    if (/كود المنتج/.test(h0) && /رقم الفاتورة/.test(h0)) return 'sales';
    if (/نوع العميل|تفاصيل العميل/.test(h0)) return 'clients';
    if (/الرقم الضريبي/.test(h0) && /تعريف التسجيل/.test(h0)) return 'suppliers';
    if (/الأرصدة|مدين \(SAR\)/.test(flat) && /الكود/.test(flat)) return 'tb';
    if (/مدين|debit/i.test(h0) && /دائن|credit/i.test(h0) && ((/(^|\|)(التاريخ|date)(\||$)/i.test(h0)) || /رقم القيد|بيان القيد|journal|move|entry|partner|label|matching|البيان|العميل\/المورد/i.test(h0))) return null; // journal LINES (Odoo Journal Item: Date|Number|Account|Partner|Label|Debit|Credit) are never a chart/trial balance
    if (genericTB(aoa)) return 'tbg';
    return null;
  }
  const KIND_AR = { coa: 'دليل الحسابات', tb: 'ميزان المراجعة', clients: 'قائمة العملاء', suppliers: 'قائمة الموردين', stmt: 'كشف حساب العميل', cc: 'مراكز التكلفة (أستاذ المشاريع)', sales: 'مبيعات البنود', tbg: 'ميزان مراجعة (برنامج آخر)', bank: 'كشف حساب البنك' };

  // ---- 1. Chart of accounts
  function pqCoA(aoa) {
    const p = new Pipe('Chart of Accounts', 'دليل الحسابات', T([], []));
    p.step('Source', 'Csv.Document(File.Contents("Chart of Accounts.csv"), [Delimiter=",", Columns=5, Encoding=65001])', () => { const w = Math.max.apply(null, aoa.map(r => r.length)); return T(Array.from({ length: w }, (_, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; for (let i = 0; i < w; i++) o['Column' + (i + 1)] = r[i] === undefined ? '' : r[i]; return o; })); });
    p.step('Promoted Headers', 'Table.PromoteHeaders(Source, [PromoteAllScalars=true])', () => fromAoa(aoa, 0));
    const cc = p.t.cols;
    const col = re => cc.find(c => re.test(c));
    const cCode = col(/كود|^code$|account code/i), cName = col(/اسم|account name|^name$/i), cType = col(/نوع|^type$|account_type/i), cLvl = col(/مستو/), cCost = col(/مركز/), cDepth = col(/عمق|JournalAccount\.level$|^level$/i), cPar = col(/الأب|parent/i);
    p.step('Text-trim account code', 'Table.TransformColumns(..., {{"كود الحساب", each Text.Trim(Text.From(_)), type text}})', t => T(['كود الحساب', 'اسم الحساب', 'نوع الحساب', 'مستوى الحساب', 'مركز التكلفة', 'عمق الحساب', 'الحساب الأب'], t.rows.filter(r => S(r[cCode]) !== '').map(r => ({ 'كود الحساب': S(r[cCode]), 'اسم الحساب': S(r[cName]), 'نوع الحساب': S(r[cType]), 'مستوى الحساب': S(r[cLvl]), 'مركز التكلفة': S(r[cCost]), 'عمق الحساب': S(r[cDepth]), 'الحساب الأب': S(r[cPar]) }))));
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
  const L1 = { 1: 'الأصول', 2: 'الخصوم', 3: 'حقوق الملكية', 4: 'الإيرادات', 5: 'المصروفات', 6: 'المصروفات', 7: 'المصروفات', 8: 'المصروفات', 9: 'المصروفات' };
  const L2 = { 1: 'الأصول', 2: 'الخصوم', 3: 'حقوق الملكية', 4: 'الإيرادات', 5: 'المصروفات', 11: 'الأصول الثابتة', 12: 'الأصول المتداولة', 21: 'الخصوم المتداولة', 22: 'الخصوم طويلة الأجل', 31: 'رأس المال', 41: 'إيرادات المبيعات', 42: 'إيرادات أخرى', 51: 'تكلفة المبيعات', 52: 'مصروفات إدارية وعمومية', 53: 'مصروفات الإهلاك', 54: 'مصروفات أخرى', 55: 'مصروفات تشغيلية', 56: 'مصروفات بيعية وتسويقية' };
  const L3 = [['11', 'الأصول الثابتة'], ['12', 'الأصول المتداولة'], ['111', 'الأثاث'], ['112', 'الأجهزة والمعدات'], ['113', 'وسائل النقل'], ['114', 'مباني'], ['115', 'أراضي'], ['12041', 'العملاء'], ['12043', 'أطراف مدينة أخرى'], ['1202', 'البنك'], ['1203', 'المخزون'], ['1205', 'عهد الموظفين'], ['1212', 'جاري الشركاء'], ['1213', 'مشاريع تحت التنفيذ'], ['2211', 'الموردون'], ['2212', 'شركات الشحن'], ['215', 'ضريبة القيمة المضافة']];

  // Default classification by first digit(s) — never fill-down inheritance from the previous row,
  // and never drop an account: unknown prefixes land in an explicit other/unclassified bucket
  // inside their level-1 total, so every section sums to the statement total.
  const SHORT_LOAN_RE = /(?:الجزء\s+(?:ال)?متداول|current\s+portion)[^]{0,40}(?:قرض|قروض|تمويل|تسهيلات|loan|financ)|(?:قرض|قروض|تسهيلات|تمويل|loan|borrow|financ)[^]{0,30}(?:قصير|قصيرة|متداول|short|current)|(?:قصير|قصيرة|short)[^]{0,20}(?:قرض|قروض|تسهيلات|loan)/i;
  const LONG_LOAN_RE = /(?:قرض|قروض|تمويل|تسهيلات|loan|mortgage|borrow)[^]{0,30}(?:طويل|طويلة|long)|(?:طويل|طويلة|long)[^]{0,20}(?:قرض|قروض|تمويل|loan)/i;
  const ACCDEP_RE = /مجمع\s*(ال)?(إهلاك|اهلاك)|(إهلاك|اهلاك|استهلاك)\s*(متراكم|مجمع)|accum\.?\s*(ulated)?\s*(depreciation|amorti[sz]ation)|allowance for (doubtful|bad)|مخصص (ال)?ديون (الم)?مشكوك/i;
  function defaultL2(code, name) {
    const c = String(code || ''), nm = String(name || ''), d2 = c.slice(0, 2);
    if (ACCDEP_RE.test(nm) && /^[12]/.test(c)) return 'الأصول الثابتة'; // contra-asset by substance, even coded 213xxx under liabilities
    if (!/^[1-9]/.test(c)) return null;
    if (c.length === 1) return L1[c];
    const known = { 11: 'الأصول الثابتة', 12: 'الأصول المتداولة', 21: 'الخصوم المتداولة', 22: 'الخصوم طويلة الأجل', 41: 'إيرادات المبيعات', 42: 'إيرادات أخرى', 51: 'تكلفة المبيعات', 52: 'مصروفات إدارية وعمومية', 53: 'مصروفات الإهلاك', 54: 'مصروفات أخرى', 55: 'مصروفات تشغيلية', 56: 'مصروفات بيعية وتسويقية' }[d2];
    if (known) {
      if (known === 'الخصوم طويلة الأجل' && SHORT_LOAN_RE.test(nm)) return 'الخصوم المتداولة'; // short-term loan beats generic/long loan
      if (known === 'الخصوم المتداولة' && LONG_LOAN_RE.test(nm) && !SHORT_LOAN_RE.test(nm)) return 'الخصوم طويلة الأجل';
      return known;
    }
    if (c[0] === '1') { // z58: 1501 «معدات» unknown prefix 15 is PPE by substance, same bucket as its مجمع إهلاك 1502
      if (/معدات|أثاث|اثاث|سيارات|مركبات|آلات|مباني|أراضي|اراضي|equipment|furniture|vehicles?|buildings?|land/i.test(nm) && !/مصروف|إيجار|ايجار|صيانة|expense|rent/i.test(nm)) return 'الأصول الثابتة';
      return 'أصول أخرى/غير مصنفة'; }
    if (c[0] === '2') return SHORT_LOAN_RE.test(nm) ? 'الخصوم المتداولة' : LONG_LOAN_RE.test(nm) || /قرض|قروض|تمويل بنكي|تسهيلات بنكية|loan|mortgage/i.test(nm) ? 'الخصوم طويلة الأجل' : 'خصوم أخرى/غير مصنفة';
    if (c[0] === '3') return 'حقوق الملكية';
    if (c[0] === '4') return 'إيرادات أخرى/غير مصنفة';
    // 5x unknown and 6xx-9xx expenses: substance by name where clear, else explicit other bucket
    if (/تكلفة (المبيعات|البضاعة|البضائع)|cost of (goods|sales|revenue)|cogs/i.test(nm)) return 'تكلفة المبيعات';
    if (/^(?!.*(مجمع|accumulated)).*(إهلاك|اهلاك|استهلاك|depreciation|amortization)/i.test(nm)) return 'مصروفات الإهلاك';
    return 'مصروفات أخرى/غير مصنفة';
  }
  // Parents/branches without double counting, from the code hierarchy itself:
  // a main account with no branches under it IS a posting account; a parent with direct
  // postings keeps only its remainder (parent - branches) as its own labelled line, so
  // leaves + remainders always sum to the parent total exactly once.
  function settleHierarchy(rows, hasOwnBalance) {
    const code = r => String(r['كود الحساب'] || '');
    // Real depth beats code prefix: Daftra 520 (level 3, project meals) is a SIBLING of
    // 5201-5209 (level 3, admin), not their parent — prefix alone invented a -149,775.12
    // "parent remainder" by subtracting the admin accounts from 520's own 2,589.80.
    const depth = r => { const v = r['عمق الحساب'] !== undefined && r['عمق الحساب'] !== '' ? r['عمق الحساب'] : (r['JournalAccount.level'] !== undefined ? r['JournalAccount.level'] : r.level); const n = parseInt(v, 10); if (n > 0) return n; const m = /مستوى\s*(\d+)/.exec(String(r['مستوى الحساب'] || '')); return m ? parseInt(m[1], 10) : null; };
    const parOf = x => String(x['الحساب الأب'] || x.parent || x.Parent || '');
    const byCodeH = {}; rows.forEach(r => { if (!byCodeH[code(r)]) byCodeH[code(r)] = r; });
    const isDesc = (r, x) => { let cur = x, guard = 0; while (cur && guard++ < 50) { const px = parOf(cur) || (cur._groupParent ? code(cur._groupParent) : ''); if (!px) break; if (px === code(r)) return true; cur = byCodeH[px]; if (cur === x) break; }
      if (parOf(x) || x._groupParent) return false; // explicit parent beats code prefix (siblings 520/5201)
      return code(x).length > code(r).length && code(x).startsWith(code(r)) && !(depth(r) !== null && depth(x) !== null && depth(x) <= depth(r)); };
    rows.forEach(r => { r.net = r['مدين (SAR)'] - r['دائن (SAR)']; });
    const hasKids = r => rows.some(x => x !== r && isDesc(r, x));
    rows.forEach(r => { r.posting = !hasKids(r) && !r._att && !(r._groupRows && r._groupRows.length); });
    const parents = rows.filter(r => !r.posting).sort((a, b) => code(b).length - code(a).length);
    const added = [];
    parents.forEach(r => {
      if (hasOwnBalance && !hasOwnBalance(r)) return; // chart parent with no TB row: aggregate only, no remainder
      // exactly one coverage basis: typed immediate children (each at its own total), else code descendants
      const covered = rows.concat(added).filter(x => x.posting && x !== r && (isDesc(r, x) || (r._att && code(x) === r._att))).reduce((a, x) => a + x.net, 0);
      const rem = Math.round((r.net - covered) * 100) / 100;
      if (Math.abs(rem) > 0.005) added.push(Object.assign({}, r, {
        'اسم الحساب': String(r['اسم الحساب'] || '') + ' (ترحيل مباشر على الحساب الرئيسي — باقي الأب)',
        'مدين (SAR)': rem > 0 ? rem : 0, 'دائن (SAR)': rem < 0 ? -rem : 0,
        'Yes / No': 'Yes', posting: true, directParent: true, net: rem, _key: code(r) + '#direct', _att: undefined
      }));
    });
    added.forEach(r => rows.push(r));
    return { parents: parents.length, leaves: rows.filter(r => r.posting).length, remainders: added.length };
  }
  // Typed chart (رئيسي/فرعي) whose codes do not nest: branches are the فرعي rows following
  // their رئيسي until the next رئيسي; the parent then keeps only its remainder (no double count,
  // direct postings not lost). Nested-code parents are already handled by prefix.
  function markTypedGroups(rows, typeOf) {
    if (!rows.some(r => /رئيسي/.test(typeOf(r) || '')) || !rows.some(r => /فرعي/.test(typeOf(r) || ''))) return;
    const code = r => String(r['كود الحساب'] || '');
    const stack = []; // mains, nearest last; immediate children only, same level-1 family
    rows.forEach(r => {
      const isMain = /رئيسي/.test(typeOf(r) || ''), isLeaf = /فرعي/.test(typeOf(r) || '');
      if (!isMain && !isLeaf) return;
      while (stack.length && (code(stack[stack.length - 1])[0] !== code(r)[0] || (isMain && code(stack[stack.length - 1]).length >= code(r).length))) stack.pop();
      const parent = stack[stack.length - 1];
      if (parent && parent !== r) { parent._groupRows = parent._groupRows || []; parent._groupRows.push(r); r._groupParent = parent; }
      if (isMain) { r._groupRows = r._groupRows || []; stack.push(r); }
    });
    rows.forEach(r => { if (r._groupRows && !r._groupRows.length) delete r._groupRows; });
  }
  // z80: ONE hierarchy builder for every path (API pull / file upload / chart+TB merge /
  // journal-derived). Explicit parent/depth from the chart wins; code-prefix nesting is
  // only a fallback when neither exists, and the source is marked on the result.
  // No balance-equality guessing: two siblings with equal balances stay siblings.
  // Explicit Daftra scheme rule (not a guess): 241 «شحن مبيعات» is a child of
  // 2212 «شركات الشحن» even though the codes do not nest — documented, name-checked.
  function buildHierarchy(rows, opts) {
    opts = opts || {};
    const code = r => String(r['كود الحساب'] || '');
    let explicit = 0, typed = 0;
    rows.forEach(r => { if (r['الحساب الأب'] || r.Parent || r.parent) explicit++; });
    const shipParent = rows.find(r => code(r) === '2212' && /شحن/.test(String(r['اسم الحساب'] || '')));
    if (shipParent) rows.forEach(r => { if (/^241\d*$/.test(code(r)) && /شحن/.test(String(r['اسم الحساب'] || '')) && !(r['الحساب الأب'] || r.Parent || r.parent)) { r['الحساب الأب'] = '2212'; r._parentRule = 'daftra-2212-shipping-explicit'; } });
    if (opts.typeOf) { const before = rows.filter(r => r._groupRows).length; markTypedGroups(rows, opts.typeOf); typed = rows.filter(r => r._groupRows).length - before; }
    const h = settleHierarchy(rows, opts.hasOwnBalance || (() => true));
    const source = explicit ? 'explicit-parent/depth' : typed ? 'typed-groups' : 'code-prefix-fallback';
    rows.forEach(r => { r._hierarchySource = (r['الحساب الأب'] || r.Parent || r.parent) ? 'explicit-parent' : source; });
    return { parents: h.parents, leaves: h.leaves, remainders: h.remainders, method: 'buildHierarchy:' + source, source };
  }
  function pqMerge(coaP, tbP) {
    const tb = tbP.t; const _seenCode = new Set();
    const coa = { cols: coaP.t.cols, rows: coaP.t.rows.filter(r => { const c = String(r['كود الحساب'] || ''); if (!c || !_seenCode.has(c)) { _seenCode.add(c); return true; } return false; }) }; // duplicate chart code: TB balance counted once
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
    p.step('15. المستوى الأول (طبيعة الحساب ثم الرقم الأول)', 'طبيعة Odoo (account_type/Type) تحكم قبل الكود: 400xxx تكلفة، 500xxx مبيعات، 604000 حقوق ملكية؛ وبدون طبيعة: 1 أصول، 2 خصوم، 3 حقوق ملكية، 4 إيرادات، 5-9 مصروفات', t => T(t.cols.concat(['المستوى الأول']), t.rows.map(r => { const inf = classifyInfo(r['اسم الحساب'], r['كود الحساب'], r['نوع الحساب']); return Object.assign({}, r, { 'المستوى الأول': L1_OF[inf.cat] || (L1[r['كود الحساب'][0]] || null) }); })));
    p.step('16. المستوى الثاني (طبيعة الحساب ثم البادئة)', 'طبيعة الحساب من الدليل أولًا (Odoo account_type)، وإلا 11/12 أصول، 21/22 خصوم، 41/42 إيرادات، 51-56 مصروفات', t => T(t.cols.concat(['المستوى الثاني']), t.rows.map(r => Object.assign({}, r, { 'المستوى الثاني': classifyInfo(r['اسم الحساب'], r['كود الحساب'], r['نوع الحساب']).cat }))));
    p.step('17. المستوى الثالث (code prefixes)', 'if Text.StartsWith([كود الحساب],"12041") then "العملاء" else if "2211" then "الموردون" ...', t => T(t.cols.concat(['المستوى الثالث']), t.rows.map(r => {
      const c = r['كود الحساب']; let v = null; if (c === '11') v = 'الأصول الثابتة'; else if (c === '12') v = 'الأصول المتداولة'; else for (const [pre, nm] of L3.slice(2)) if (c.startsWith(pre)) { v = nm; break; } return Object.assign({}, r, { 'المستوى الثالث': v });
    })));
    p.step('18. لا Fill Down: كل حساب بتصنيفه من كوده', 'حساب بلا بادئة معروفة يبقى «أخرى/غير مصنفة» صراحة، ولا يرث تصنيف الصف السابق', t => t);
    p.step('19. حسابات الميزان غير الموجودة في الدليل', 'تُضاف كحسابات ترحيل بتصنيف افتراضي بالرقم الأول بدل حذفها من القوائم', t => {
      const have = new Set(t.rows.map(r => r['كود الحساب'])); const extra = Object.keys(g).filter(c => !have.has(c)).map(c => { const net = g[c].d - g[c].c; return { 'كود الحساب': c, 'اسم الحساب': g[c].Name || c, 'نوع الحساب': '', 'مستوى الحساب': 'حساب فرعي (من الميزان، غير موجود في الدليل)', 'مركز التكلفة': '', Name: g[c].Name, Code: c, 'مدين (SAR)': net > 0 ? net : 0, 'دائن (SAR)': net < 0 ? -net : 0, 'Yes / No': net === 0 ? 'No' : 'Yes', 'المستوى الأول': (classifyInfo(g[c].Name, c, '').src === 'type' ? L1_OF[classifyInfo(g[c].Name, c, '').cat] : L1[c[0]]) || null, 'المستوى الثاني': classifyInfo(g[c].Name, c, '').cat, 'المستوى الثالث': null, notInChart: true }; });
      return T(t.cols, t.rows.concat(extra));
    });
    // posting (leaf) accounts: type "حساب فرعي", or main accounts that have no sub accounts underneath in the chart
    const rows = p.t.rows;
    rows.forEach(r => { const c = r['كود الحساب']; r.net = r['مدين (SAR)'] - r['دائن (SAR)']; if ((/^24\d*$/.test(c) || /^2212/.test(c)) && /شحن مبيعات|إيراد شحن|إيرادات شحن/.test(String(r['اسم الحساب'] || '')) && r.net < 0) { r['المستوى الأول'] = 'الإيرادات'; r['المستوى الثاني'] = 'إيرادات أخرى'; r.reclass = 'شحن المبيعات إيراد وليس التزامًا (Daftra يعرضه في قائمة الدخل)'; } });
    // main account with no branches stays posting; parent direct postings = remainder line only
    p.hierarchy = buildHierarchy(rows, { typeOf: r => r['مستوى الحساب'], hasOwnBalance: r => r.Code !== null && r.Code !== undefined });
    return p;
  }

  // ---- report cache: a report is computed ONCE per (data object, options).
  // Reopening a page / re-rendering reuses it instead of rescanning thousands
  // of journal lines (vatJournalCalc on ~8000 lines measured ~140ms a call).
  // Key = input identity (a company switch loads a NEW data object) + active
  // company id + full options JSON (period included) + a fingerprint of the
  // amounts, so in-place edits, a period change, or another company can
  // never serve a stale/mixed result. unload() bumps the generation via
  // __clearCache. Cached results are READ-ONLY for callers.
  const _rc = new WeakMap(); let _rcGen = 0, _rcHits = 0, _rcMiss = 0;
  const _coId = () => { try { const a = root.__RHCO && root.__RHCO.active(); return a ? a.id : ''; } catch (e) { return ''; } };
  function _cached(input, key, fp, compute) {
    if (!input || typeof input !== 'object') return compute();
    let m = _rc.get(input); if (!m) { m = new Map(); _rc.set(input, m); }
    const k = _coId() + '|' + key, hit = m.get(k);
    if (hit && hit.gen === _rcGen && hit.fp === fp) { _rcHits++; return hit.val; }
    _rcMiss++; const val = compute();
    if (m.size > 24) m.clear(); // many periods explored: drop, never grow unbounded
    m.set(k, { gen: _rcGen, fp, val }); return val;
  }
  const _optKey = o => { try { return JSON.stringify(o || {}); } catch (e) { return ''; } };
  // Position-weighted amount fingerprint: catches edits/swaps in place.
  function _fp(rows, fa, fb, fc) {
    let h1 = rows.length, h2 = 0;
    for (let i = 0; i < rows.length; i++) { const r = rows[i] || {}; const v = Math.round((+fa(r) || 0) * 100) + Math.round((+fb(r) || 0) * 100) * 3 + (fc ? Math.round((+fc(r) || 0) * 100) * 7 : 0); h1 = (h1 * 31 + v) | 0; h2 = (h2 + v * (i + 1)) % 9007199254740991;
      const s = [r['كود الحساب'], r.code, r['اسم الحساب'], r.acct, r['نوع الحساب'], r.type, r['المستوى الأول'], r['المستوى الثاني'], r.posting, r.reclass, r.date, r.ds, r.es, r.src, r.eid, r.no, r['القسم'], r['من تاريخ'], r['إلى تاريخ']].join('|');
      for (let j = 0; j < s.length; j++) h1 = (h1 * 33 + s.charCodeAt(j)) | 0; }
    const f = rows[0] || {}, l = rows[rows.length - 1] || {};
    return h1 + ':' + h2 + ':' + (f['كود الحساب'] || f.code || f.date || '') + ':' + (l['كود الحساب'] || l.code || l.date || '');
  }
  function financials(merged, opt) {
    if (!merged || !merged.t || !merged.t.rows) return financialsCalc(merged, opt);
    return _cached(merged, 'fin|' + _optKey(opt), _fp(merged.t.rows, r => r.net, r => r['مدين (SAR)'], r => r['دائن (SAR)']), () => financialsCalc(merged, opt));
  }
  function vatJournalCalc(lines, opt) {
    if (!Array.isArray(lines)) return vatJournalCalcRaw(lines, opt);
    return _cached(lines, 'vat|' + _optKey(opt), _fp(lines, r => r.dr, r => r.cr), () => vatJournalCalcRaw(lines, opt));
  }
  function taxDeclarationCalc(rows, from, to) {
    if (!Array.isArray(rows)) return taxDeclarationCalcRaw(rows, from, to);
    return _cached(rows, 'taxd|' + from + '|' + to, _fp(rows, r => r['المبلغ'], r => r['الضريبة'], r => r['التعديلات']), () => taxDeclarationCalcRaw(rows, from, to));
  }
  function taxDeclarationYearCalc(rows, year) {
    if (!Array.isArray(rows)) return taxDeclarationYearCalcRaw(rows, year);
    return _cached(rows, 'taxy|' + year, _fp(rows, r => r['المبلغ'], r => r['الضريبة'], r => r['التعديلات']), () => taxDeclarationYearCalcRaw(rows, year));
  }

  // ---- financial statements from merged TB (posting accounts only; ties to the TB parents)
  function financialsCalc(merged, opt) {
    opt = opt || {}; const daysKnown = opt.days !== undefined && opt.days !== null && opt.days !== '' && +opt.days > 0;
    const pdays = daysKnown ? +opt.days : 365, vatPct = opt.vatPct === undefined || opt.vatPct === null || opt.vatPct === '' ? 15 : +opt.vatPct;
    const rows = merged.t.rows.filter(r => r.posting && r['Yes / No'] === 'Yes');
    // one classification source: fill/repair level 1+2 from the code (6xx-9xx = expenses) unless a
    // documented reclassification (reclass) says otherwise; unknown prefixes get the explicit other bucket
    rows.forEach(r => { const c = String(r['كود الحساب'] || ''); const nc = typeCat(r['نوع الحساب'], r['اسم الحساب']);
      const hasValidCls = r['المستوى الأول'] && r['المستوى الثاني'] && L2_CATS.includes(r['المستوى الثاني']) && L1_OF[r['المستوى الثاني']] === r['المستوى الأول'];
      if (nc && !r.reclass && !hasValidCls) { r['المستوى الثاني'] = nc; r['المستوى الأول'] = ['الأصول المتداولة','الأصول الثابتة'].includes(nc) ? 'الأصول' : ['الخصوم المتداولة','الخصوم طويلة الأجل'].includes(nc) ? 'الخصوم' : nc === 'حقوق الملكية' ? 'حقوق الملكية' : ['إيرادات المبيعات','إيرادات أخرى'].includes(nc) ? 'الإيرادات' : 'المصروفات'; }
      else if (!r.reclass && /^[1-9]/.test(c)) { const nm0 = String(r['اسم الحساب'] || ''); const l1c = (ACCDEP_RE.test(nm0) && /^[12]/.test(c)) || /ضريب[ةه].{0,30}(مدخلات|مستردة|مستحقة لنا|مدينة)|input vat|vat (receivable|recoverable|input)/i.test(nm0) ? 'الأصول' : /ضريب[ةه].{0,30}(مخرجات|مستحقة|دائنة)|output vat|vat payable/i.test(nm0) ? 'الخصوم' : L1[c[0]]; const hasCls = r['المستوى الأول'] && r['المستوى الثاني'] && L2_CATS.includes(r['المستوى الثاني']); if (!hasCls) { if (!r['المستوى الأول']) r['المستوى الأول'] = l1c; if (!r['المستوى الثاني']) r['المستوى الثاني'] = defaultL2(c, r['اسم الحساب']); if (L1_OF[r['المستوى الثاني']] && r['المستوى الأول'] !== L1_OF[r['المستوى الثاني']]) r['المستوى الأول'] = L1_OF[r['المستوى الثاني']]; } } }); // z100 existing chart/saved classification beats Daftra prefix (Odoo 4xxx cost stays cost)
    const byCode = {}; merged.t.rows.forEach(r => { if (!r.directParent) byCode[r['كود الحساب']] = r; });
    const sum = f => rows.filter(f).reduce((a, r) => a + r.net, 0);
    const st = pre => sum(r => r['كود الحساب'].startsWith(pre));
    const l2 = nm => sum(r => r['المستوى الثاني'] === nm), l1 = nm => sum(r => r['المستوى الأول'] === nm);
    const tot = { assets: l1('الأصول'), liab: -l1('الخصوم'), equityBook: -l1('حقوق الملكية'), rev: -l1('الإيرادات'), exp: l1('المصروفات') };
    // a current-year-profit account inside equity plus live P&L rows would count the profit twice (ROE, debt/equity, zakat)
    const eqCurPL = -rows.filter(r => r['المستوى الأول'] === 'حقوق الملكية' && /ربح\s*(العام|السنة|الفترة)|أرباح\s*(العام|السنة|الفترة)|current year (profit|earnings)|profit for the (year|period)|net income/i.test(String(r['اسم الحساب'] || ''))).reduce((a, r) => a + r.net, 0);
    let revenue = -l2('إيرادات المبيعات'), otherRev = -(l2('إيرادات أخرى') + l2('إيرادات أخرى/غير مصنفة')); const cogs = l2('تكلفة المبيعات');
    /* z58 substance rule: «إيرادات أخرى» (4201, 65,000) is the ONLY revenue while
       COGS (26,000) exists -> it IS the operating revenue, gross = 39,000 not -26,000.
       When real sales revenue also exists, other income stays separate (no break). */
    let revReclass = 0;
    if (Math.abs(revenue) < 0.005 && Math.abs(otherRev) > 0.005 && Math.abs(cogs) > 0.005) { revReclass = otherRev; revenue = otherRev; otherRev = 0; }
    const finName = r => /تمويل|فوائد|فائدة|عمولات? بنكي|مصاريف بنكي|مصروفات بنكي|رسوم بنكي|finance cost|interest expense|bank charges/i.test(String(r['اسم الحساب'] || ''));
    const finC = sum(r => finName(r) && ['مصروفات إدارية وعمومية', 'مصروفات أخرى', 'مصروفات أخرى/غير مصنفة'].includes(r['المستوى الثاني']));
    const adminExp = l2('مصروفات إدارية وعمومية') - sum(r => finName(r) && r['المستوى الثاني'] === 'مصروفات إدارية وعمومية');
    const dep = l2('مصروفات الإهلاك'), operatingExp = l2('مصروفات تشغيلية');
    const otherExpOnly = l2('مصروفات أخرى') + l2('مصروفات أخرى/غير مصنفة') - sum(r => finName(r) && ['مصروفات أخرى', 'مصروفات أخرى/غير مصنفة'].includes(r['المستوى الثاني']));
    const otherExp = otherExpOnly + operatingExp, sellExp = l2('مصروفات بيعية وتسويقية');
    // totals come from level 1, so an account whose level 2 is missing or unknown can never fall out of net profit
    const unclExp = tot.exp - cogs - (adminExp + finC + dep + otherExp + sellExp), unclRev = tot.rev - revenue - otherRev;
    const unclRows = rows.filter(r => /غير مصنفة/.test(String(r['المستوى الثاني'] || '')) || (r['المستوى الأول'] === 'المصروفات' && ['تكلفة المبيعات', 'مصروفات إدارية وعمومية', 'مصروفات الإهلاك', 'مصروفات أخرى', 'مصروفات تشغيلية', 'مصروفات بيعية وتسويقية', 'مصروفات أخرى/غير مصنفة'].indexOf(r['المستوى الثاني']) < 0) || (r['المستوى الأول'] === 'الإيرادات' && ['إيرادات المبيعات', 'إيرادات أخرى', 'إيرادات أخرى/غير مصنفة'].indexOf(r['المستوى الثاني']) < 0)).filter(r => Math.abs(r.net) > 0.005).map(r => ({ code: r['كود الحساب'], name: r['اسم الحساب'], v: r.net }));
    const gross = revenue - cogs; const opex = adminExp + finC + dep + otherExp + sellExp + unclExp;
    // operating result before finance cost, other expenses and other income; net ties exactly
    const opProfit = gross - adminExp - dep - sellExp - operatingExp - unclExp;
    const net = opProfit - finC - otherExpOnly + otherRev + unclRev;
    const srt = (a, b) => a['كود الحساب'] < b['كود الحساب'] ? -1 : 1;
    const sect = (title, filter, sign) => ({ title, items: rows.filter(filter).filter(r => Math.abs(r.net) > 0.005).sort(srt).map(r => ({ code: r['كود الحساب'], name: r['اسم الحساب'], v: sign * r.net, type: r['نوع الحساب'] || '', l2: r['المستوى الثاني'] || '', l3: r['المستوى الثالث'] || '', id: r['معرف الحساب'] || '' })), total: sign * rows.filter(filter).reduce((a, r) => a + r.net, 0) });
    const l3sum = nm => rows.filter(r => r['المستوى الثالث'] === nm).reduce((a, r) => a + r.net, 0);
    const bs = {
      assetsFixed: sect('الأصول الثابتة', r => r['المستوى الثاني'] === 'الأصول الثابتة', 1),
      assetsCurrent: sect('الأصول المتداولة', r => r['المستوى الثاني'] === 'الأصول المتداولة', 1),
      liabCurrent: sect('الخصوم المتداولة', r => r['المستوى الثاني'] === 'الخصوم المتداولة', -1),
      liabLong: sect('الخصوم طويلة الأجل', r => r['المستوى الثاني'] === 'الخصوم طويلة الأجل', -1),
      assetsOther: sect('أصول أخرى/غير مصنفة', r => r['المستوى الأول'] === 'الأصول' && !['الأصول الثابتة', 'الأصول المتداولة'].includes(r['المستوى الثاني']), 1),
      liabOther: sect('خصوم أخرى/غير مصنفة', r => r['المستوى الأول'] === 'الخصوم' && !['الخصوم المتداولة', 'الخصوم طويلة الأجل'].includes(r['المستوى الثاني']), -1),
      equity: sect('حقوق الملكية', r => r['المستوى الأول'] === 'حقوق الملكية', -1)
    };
    const _contra = rows.filter(r => ACCDEP_RE.test(String(r['اسم الحساب'] || '')) && r.net < 0).reduce((a, r) => a - r.net, 0); // z58 مجمع الإهلاك credit
    const check = {
      tbDebit: merged.t.rows.filter(r => r.posting).reduce((a, r) => a + r['مدين (SAR)'], 0), tbCredit: merged.t.rows.filter(r => r.posting).reduce((a, r) => a + r['دائن (SAR)'], 0),
      contra: _contra, // Daftra TB nets contra inside PPE: gross 182,750 - contra 2,000 = source TB 180,750
      tbDebitNet: merged.t.rows.filter(r => r.posting).reduce((a, r) => a + r['مدين (SAR)'], 0) - _contra,
      tbCreditNet: merged.t.rows.filter(r => r.posting).reduce((a, r) => a + r['دائن (SAR)'], 0) - _contra, revReclass,
      parents: ['1', '2', '3', '4', '5'].concat(['6', '7', '8', '9'].filter(k => byCode[k] || Math.abs(st(k)) > 0.005)).map(k => ({ code: k, name: L1[k], exists: !!byCode[k], parent: byCode[k] ? byCode[k].net : 0, posting: st(k) }))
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
    const provisions = -rows.filter(r => r['المستوى الأول'] === 'الخصوم' && /مخصص|provision/i.test(nm(r))).reduce((a, r) => a + r.net, 0); // onerous-contract etc: credit provision in liabilities, zakat must see it without manual re-entry
    const ca = bs.assetsCurrent.total, cl = bs.liabCurrent.total;
    const prepaid = rx(curA, /مقدم|prepaid/i).reduce((a, r) => a + r.net, 0); // مقدمات لا تدخل النسبة السريعة
    const unclLiab = bs.liabOther.total, unclAssets = bs.assetsOther.total;
    const liqBlocked = Math.abs(unclLiab) > 0.005 || Math.abs(unclAssets) > 0.005; // current/non-current unknown: no liquidity verdict
    const periodLabel = daysKnown ? ('فترة ' + pdays + ' يوم') : 'فترة الميزان غير مدخلة';
    const dblPL = eqCurPL && Math.abs(net) > 0.5; const eqTot = tot.equityBook - (dblPL ? eqCurPL : 0) + net;
    const ratios = {
      'نسبة التداول (Current ratio)': !liqBlocked && cl ? ca / cl : null,
      'النسبة السريعة (Quick ratio)': !liqBlocked && cl ? (ca - inv - prepaid) / cl : null,
      'نسبة النقدية (Cash ratio)': !liqBlocked && cl ? cash / cl : null,
      'رأس المال العامل (Working capital)': liqBlocked ? null : ca - cl,
      'هامش مجمل الربح %': revenue ? gross / revenue * 100 : null,
      'هامش صافي الربح %': revenue ? net / revenue * 100 : null,
      'مصروفات التشغيل إلى الإيرادات %': revenue ? opex / revenue * 100 : null,
      'العائد على الأصول ROA %': tot.assets ? net / tot.assets * 100 : null,
      'العائد على حقوق الملكية ROE %': eqTot ? net / eqTot * 100 : null,
      'إجمالي الخصوم إلى حقوق الملكية': eqTot ? tot.liab / eqTot : null,
      'أيام التحصيل DSO (أرصدة العملاء المدينة / الإيراد شامل الضريبة)': daysKnown && revenue ? ar / (revenue * (1 + vatPct / 100)) * pdays : null,
      'أيام السداد DPO (على التكلفة)': daysKnown && cogs ? ap / cogs * pdays : null,
      'أيام المخزون DIO': daysKnown && cogs ? inv / cogs * pdays : null
    };
    const sanity = []; const pf = (c, m) => c && sanity.push(m);
    pf(dblPL, 'حقوق الملكية فيها حساب أرباح العام (' + Math.round(eqCurPL) + ') وفي الميزان حسابات إيرادات ومصروفات حية: خُصم حساب الأرباح من حقوق الملكية في ROE ونسبة الخصوم إلى الملكية والزكاة حتى لا يُعدّ الربح مرتين. راجع.');
    pf(!daysKnown, 'غير متاح: أيام DSO وDPO وDIO لا تُحسب حتى تكتب عدد أيام فترة الميزان الفعلية في صفحة النسب (لا افتراض 365). وROA وROE أدناه عائد فترة الميزان كما هي، غير محوّلة لسنوي ولا تُقارن بمعيار سنوي.');
    pf(daysKnown && pdays !== 365, 'ROA وROE عائد فترة ' + pdays + ' يوم كما هي، غير محوّلة لسنوي (not annualized) ولا تُقارن بمعيار سنوي؛ وأيام DSO وDPO وDIO محسوبة على نفس الفترة الفعلية.');
    pf(liqBlocked, 'غير متاح: نسب السيولة (التداول والسريعة والنقدية ورأس المال العامل) موقوفة لأن فيه أرصدة غير مصنفة متداول/غير متداول (خصوم أخرى/غير مصنفة ' + Math.round(unclLiab) + '، أصول أخرى/غير مصنفة ' + Math.round(unclAssets) + '). صنّفها أولًا ثم تظهر النسب.');
    pf(vatPct === 15 && revenue > 0, 'DSO يفترض أن كل المبيعات بضريبة ' + vatPct + '% (الإيراد × 1.15). إن كان جزء من مبيعاتك معفى أو صفريًا عدّل نسبة الضريبة الفعلية في صفحة النسب.');
    pf(cl && ca / cl > 20, 'نسبة التداول ' + (ca / cl).toFixed(1) + ' مرتفعة جدًا: الخصوم المتداولة (' + Math.round(cl) + ') صغيرة مقابل الأصول المتداولة (' + Math.round(ca) + '). راجع تصنيف الخصوم وهل مورّدون وعملاء مقدّمون مسجّلون في حسابات مصنفة خطأً، أو أن الدفاتر لا تحمل التزامات فعلًا.');
    pf(!cl, 'لا توجد خصوم متداولة في الميزان: نسب التداول غير قابلة للحساب.');
    pf(!inv && cogs > 0, 'لا يوجد مخزون مصنف رغم وجود تكلفة مبيعات: DIO والنسبة السريعة غير دقيقين.');
    pf(!ar && revenue > 0, 'لا توجد أرصدة عملاء مدينة مكتشفة (كود 12041 أو اسم عميل/عملاء): DSO غير دقيق. إن كانت ذمم العملاء في قيود يومية فاسحب القيود.');
    pf(!ap && cogs > 0, 'لا توجد أرصدة موردين مكتشفة (كود 2211 أو اسم مورد): DPO غير دقيق.');
    pf(!cogs, 'لا توجد تكلفة مبيعات مصنفة: DPO وDIO ومجمل الربح غير ذات معنى لهذه الشركة.');
    pf(!!revReclass, 'إيرادات أخرى (' + Math.round(revReclass) + ') هي الإيراد الوحيد مع وجود تكلفة مبيعات، فعُرضت كإيراد تشغيل في مجمل الربح بالجوهر (لا إيراد مبيعات منفصل).');
    pf(bs.assetsFixed.total < 0, 'مجموع الأصول الثابتة سالب (' + Math.round(bs.assetsFixed.total) + '): غالبًا مجمع إهلاك أكبر من الأصل أو تصنيف خاطئ.');
    pf(ca && partners > 0.5 * ca, 'جاري الشركاء (' + Math.round(partners) + ') أكثر من نصف الأصول المتداولة: غالبًا رأس مال غير مسدد أو مسحوبات. هذا يضخم نسب التداول، فاستخدم النسبة بعد استبعاده.');
    pf(bs.liabLong.total < 0 || cl < 0, 'رصيد خصوم بالسالب (مدين) في ' + (cl < 0 ? 'الخصوم المتداولة' : 'الخصوم طويلة الأجل') + ': راجع الحسابات، قد تكون دفعات مقدمة لموردين أو أخطاء تصنيف.');
    pf(ap < 0, 'رصيد الموردين مدين (' + Math.round(ap) + '): رصيد مدين في حسابات الموردين.');
    if (Math.abs(unclExp) > 0.5 || Math.abs(unclRev) > 0.5 || unclRows.length) sanity.push('حسابات غير مصنفة ضمن بنود قائمة الدخل (إجمالي: مصروفات ' + Math.round(unclExp) + '، إيرادات ' + Math.round(unclRev) + '): أُضيفت إلى صافي الربح تحت «مصروفات/إيرادات غير مصنفة». راجع تصنيفها: ' + unclRows.slice(0, 6).map(r => r.code + ' ' + r.name).join('، '));
    if (merged.named && merged.named.length) sanity.push('صُنّف ' + merged.named.length + ' حساب بالاسم فقط أو بخلاف الكود (قد لا يطابق دليل حساباتك): راجعها قبل الاعتماد. ' + merged.named.slice(0, 6).map(r => (r.code ? r.code + ' ' : '') + r.name + ' → ' + r.cat).join('، '));
    { const seen = {}, dups = []; merged.t.rows.forEach(r => { const k = [r['كود الحساب'], r['اسم الحساب'], r['مدين (SAR)'], r['دائن (SAR)']].join('|'); if (seen[k] && (r['مدين (SAR)'] || r['دائن (SAR)'])) dups.push(r['كود الحساب'] + ' ' + r['اسم الحساب']); seen[k] = 1; }); if (dups.length) sanity.push('صفوف مكررة بنفس الكود والاسم والمبالغ في الميزان (' + dups.length + '): قد تكون مضافة مرتين. ' + dups.slice(0, 5).join('، ')); }
    { const rd = rows.reduce((a, r) => a + r['مدين (SAR)'], 0), rc = rows.reduce((a, r) => a + r['دائن (SAR)'], 0); if (Math.abs(rd - rc) > 1) sanity.push('الميزان لا يتوازن بعد استبعاد صفوف «No» والصفوف الأب: مدين ' + Math.round(rd) + ' ودائن ' + Math.round(rc) + ' (الفرق ' + Math.round(rd - rc) + '). راجع الصفوف المستبعدة أو المكررة.'); }
    const mgmt = { 'نسبة التداول بعد استبعاد جاري الشركاء': !liqBlocked && cl ? (ca - partners) / cl : null, 'النسبة السريعة بعد استبعاد جاري الشركاء': !liqBlocked && cl ? (ca - inv - prepaid - partners) / cl : null };
    return { provisions, finC, pdays, daysKnown, periodLabel, annualized: false, liqBlocked, unclLiab, unclAssets, vatPct, eqCurPL, dblPL, eqTot, mgmt, sanity, unclassified: { exp: unclExp, rev: unclRev, rows: unclRows }, revenue, otherRev, cogs, gross, adminExp, dep, otherExp, otherExpOnly, operatingExp, sellExp, opex, opProfit, net, tot, bs, check, ratios, cash, ar, advances, partners, inv, prepaid, ap, items: { rev: sect('الإيرادات', r => r['المستوى الأول'] === 'الإيرادات', -1), sales: sect('إيرادات المبيعات', r => revReclass ? ['إيرادات أخرى', 'إيرادات أخرى/غير مصنفة'].includes(r['المستوى الثاني']) : r['المستوى الثاني'] === 'إيرادات المبيعات', -1), otherRev: sect('إيرادات أخرى', r => !revReclass && ['إيرادات أخرى', 'إيرادات أخرى/غير مصنفة'].includes(r['المستوى الثاني']), -1), cogs: sect('تكلفة المبيعات', r => r['المستوى الثاني'] === 'تكلفة المبيعات', 1), exp: sect('المصروفات', r => r['المستوى الأول'] === 'المصروفات' && r['المستوى الثاني'] !== 'تكلفة المبيعات', 1) } };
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
    type: /^(type|account type|class|category|نوع الحساب|النوع|التصنيف)$/i,
    depth: /^(عمق الحساب|المستوى|مستوى الحساب|level|depth|JournalAccount\.level)$/i,
    parent: /^(الحساب الأب|parent|parent code|parent account)$/i
  };
  function genericTB(aoa) {
    let hr = -1, map = {};
    for (let i = 0; i < Math.min(aoa.length, 25); i++) {
      const m = {}; aoa[i].forEach((c, j) => { const t = S(c); for (const k in ALIAS) if (m[k] === undefined && ALIAS[k].test(t)) m[k] = j; });
      if (m.name !== undefined && ((m.debit !== undefined && m.credit !== undefined) || m.balance !== undefined)) { hr = i; map = m; break; }
    }
    if (hr < 0) return null;
    // Journal lines masquerading as a TB (128 Odoo lines became 109 unclassified
    // "accounts", BS diff 166,627.86): a header with date/entry/partner/label
    // next to debit/credit is transactions, not account balances.
    if (aoa[hr].some(c => /^(date|entry|move|journal|partner|label|matching #?|number|reference|التاريخ|رقم القيد|بيان.*|العميل\/المورد)$/i.test(S(c))) && map.debit !== undefined && map.credit !== undefined) return null;
    const p = new Pipe('Trial Balance (generic import)', 'ميزان مراجعة (استيراد عام)', T([], []));
    p.step('Source', 'Excel.Workbook / Csv.Document (أي برنامج)', () => T(aoa[hr].map((_, i) => 'Column' + (i + 1)), aoa.map(r => { const o = {}; aoa[hr].forEach((_, i) => o['Column' + (i + 1)] = r[i]); return o; })));
    p.step('Find header row + map columns by name', 'Detected header row ' + (hr + 1) + ': ' + Object.keys(map).join(', '), t => t);
    p.step('Normalize to Name / Code / Debit / Credit', 'Balance column: positive = debit, negative = credit (when only one balance column exists)', () => {
      const rows = []; aoa.slice(hr + 1).forEach(r => {
        const name = S(r[map.name]); if (!name || /^(total|الإجمالي|المجموع|grand total)/i.test(name)) return;
        let d = 0, c = 0; if (map.debit !== undefined && map.credit !== undefined) { d = n0(r[map.debit]); c = n0(r[map.credit]); } else { const b = n0(r[map.balance]); if (b >= 0) d = b; else c = -b; }
        if (d === 0 && c === 0 && map.code === undefined && !/\w/.test(name)) return;
        const net = d - c; rows.push({ Name: name, Code: map.code !== undefined ? S(r[map.code]).replace(/\.0+$/, '') : '', 'مدين (SAR)': net > 0 ? net : 0, 'دائن (SAR)': net < 0 ? -net : 0, Type: map.type !== undefined ? S(r[map.type]) : '', Depth: map.depth !== undefined ? S(r[map.depth]) : '', Parent: map.parent !== undefined ? S(r[map.parent]) : '' });
      });
      return T(['Name', 'Code', 'مدين (SAR)', 'دائن (SAR)', 'Type', 'Depth', 'Parent'], rows);
    });
    return p;
  }
  const KW = [
    ['تكلفة المبيعات', /cost of (goods|sales|revenue)|cogs|تكلفة المبيعات|تكلفة البضاعة|تكلفة البضاعه|تكلفة المبيع/i],
    ['مصروفات الإهلاك', /^(?!.*(accumulated|مجمع)).*(depreciation|إهلاك|اهلاك|استهلاك)/i],
    ['مصروفات إدارية وعمومية', /bank (charges|fees|commission)|finance (cost|charge)|interest (expense|paid)|فوائد(?!\s*(دائنة|مقبوضة))|عمولات? بنكي|مصاريف بنكي|مصروفات بنكي|رسوم بنكي|تكاليف التمويل|مصاريف تمويل/i],
    ['مصروفات إدارية وعمومية', /^(?!.*(prepaid|مقدم|مدفوعة|مستحق|accrued|payable)).*(expense|salary|salaries|rent\b|utilities|office|مصروف|مصاريف|رواتب|إيجار|ايجار)/i],
    ['الأصول المتداولة', /(قرض|قروض|سلفة|سلف).*(موظف|عاملين)|employee (loan|advance)/i],
    ['الخصوم المتداولة', /^(?!.*(موظف|سلف|employee|receivable|مدين)).*((الجزء\s+(ال)?متداول|current\s+portion).*(قرض|قروض|تمويل|تسهيلات|loan|financ)|(loan|قرض|قروض|تسهيلات|تمويل).*(قصير|قصيرة|short|current|متداول)|(قصير|قصيرة|short).*(loan|قرض|قروض|تسهيلات))/i],
    ['الخصوم طويلة الأجل', /^(?!.*(موظف|سلف|employee|receivable|مدين|قصير|short|current portion|الجزء المتداول)).*(loan|mortgage|قرض|قروض|تمويل بنكي|تسهيلات بنكية)/i],
    ['الأصول الثابتة', /fixed asset|property|equipment|furniture|vehicle|accumulated dep|أصول ثابتة|أثاث|معدات|سيارات|مباني|أراضي|إهلاك|اهلاك/i],
    ['الأصول المتداولة', /cash|bank|receivable|inventory|stock|prepaid|advance|vat receivable|input vat|asset|صندوق|بنك|عملاء|مدينون|مخزون|مقدم|أصول|عهدة|عهد/i],
    ['الخصوم طويلة الأجل', /^(?!.*(قصير|short)).*(long.?term|loan|mortgage|end of service|قرض|قروض|طويلة|مكافأة نهاية)/i],
    ['الخصوم المتداولة', /payable|accrued|vat payable|output vat|liabilit|supplier|vendor|tax payable|موردون|مورد|دائنون|مستحق|ضريب[ةه]\s*(ال)?قيمة|ضريبة|خصوم|التزامات/i],
    ['حقوق الملكية', /equity|capital|retained|owner|drawings|reserve|partner|رأس المال|أرباح مرحلة|احتياطي|جاري الشريك|حقوق/i],
    ['إيرادات المبيعات', /revenue|sales|income|service fee|إيراد|مبيعات|دخل/i],
    ['مصروفات إدارية وعمومية', /$^/]
  ];
  const L1_OF = { 'الأصول الثابتة': 'الأصول', 'الأصول المتداولة': 'الأصول', 'أصول أخرى/غير مصنفة': 'الأصول', 'الخصوم طويلة الأجل': 'الخصوم', 'الخصوم المتداولة': 'الخصوم', 'خصوم أخرى/غير مصنفة': 'الخصوم', 'حقوق الملكية': 'حقوق الملكية', 'إيرادات المبيعات': 'الإيرادات', 'إيرادات أخرى': 'الإيرادات', 'إيرادات أخرى/غير مصنفة': 'الإيرادات', 'تكلفة المبيعات': 'المصروفات', 'مصروفات إدارية وعمومية': 'المصروفات', 'مصروفات الإهلاك': 'المصروفات', 'مصروفات أخرى': 'المصروفات', 'مصروفات تشغيلية': 'المصروفات', 'مصروفات بيعية وتسويقية': 'المصروفات', 'مصروفات أخرى/غير مصنفة': 'المصروفات' };
  const L2_CATS = Object.keys(L1_OF);
  // build a chart-of-accounts-shaped merged table when the program gave only a trial balance
  const nameCat = (name, type) => { const txt = (type || '') + ' ' + name; for (const [cat, re] of KW) if (re.test(txt)) return cat; return null; };
  // Account nature from the chart (Odoo account_type / exported Type) beats the code:
  // Odoo codes 400xxx cost, 500xxx sales, 604000 retained earnings — Daftra code
  // prefixes would put all three in the wrong statement. Only explicit nature
  // tokens match, so Daftra مدين/دائن/رئيسي/فرعي types are untouched.
  function typeCat(type, name) {
    const t = String(type || '').trim().toLowerCase().replace(/[\s-]+/g, '_'), n = String(name || '');
    if (!t) return null;
    if (/^(asset_cash|bank_and_cash|asset_receivable|receivable|asset_current|current_assets|asset_prepayments|prepayments)$/.test(t)) return 'الأصول المتداولة';
    if (/^(asset_fixed|fixed_assets|asset_non_current|non_current_assets)$/.test(t)) return ACCDEP_RE.test(n) ? 'الأصول الثابتة' : 'الأصول الثابتة';
    if (/^(liability_current|current_liabilities|liability_payable|payable|liability_credit_card|credit_card)$/.test(t)) return 'الخصوم المتداولة';
    if (/^(liability_non_current|non_current_liabilities)$/.test(t)) return 'الخصوم طويلة الأجل';
    if (/^(equity|equity_unaffected|current_year_earnings)$/.test(t)) return 'حقوق الملكية';
    if (t === 'income') return 'إيرادات المبيعات';
    if (/^(income_other|other_income)$/.test(t)) return 'إيرادات أخرى';
    if (/^(expense_direct_cost|cost_of_revenue)$/.test(t)) return 'تكلفة المبيعات';
    if (/^(expense_depreciation|depreciation)$/.test(t)) return 'مصروفات الإهلاك';
    if (/^(expense|expenses)$/.test(t)) return /commission|advertising|marketing|تسويق|عمولات تطبيقات/i.test(n) ? 'مصروفات بيعية وتسويقية' : /raw material|consumables|goods for resale|تكلفة مشتريات|مواد خام/i.test(n) ? 'تكلفة المبيعات' : 'مصروفات إدارية وعمومية';
    const CM = root.ChartMap; return CM && CM.typeCat ? CM.typeCat(type, name) : null;
  }
  function classifyInfo(name, code, type) {
    const tc = typeCat(type, name); if (tc) return { cat: tc, src: 'type', codeCat: defaultL2(code, name) };
    const c = String(code || ''); const d2 = c.slice(0, 2); let codeCat = null;
    if (/^[1-9]/.test(c) && c.length >= 2) codeCat = defaultL2(c, name);
    const nm = nameCat(name, type);
    if (codeCat) {
      // the name overrides the code only when it clearly says cost of sales or depreciation expense and the code puts it on the balance sheet or in revenue
      if (/ضريب[ةه].{0,30}(مدخلات|مستردة|مستحقة لنا|مدينة)|(مدخلات|مستردة).{0,20}ضريب|input vat|vat (receivable|recoverable|input)/i.test(String(name || ''))) return { cat: 'الأصول المتداولة', src: 'code+name', codeCat }; // VAT receivable is a current asset even coded 215xxx under liabilities
      if (/ضريب[ةه].{0,30}(مخرجات|مستحقة|دائنة)|(مخرجات|مستحقة).{0,20}ضريب|output vat|vat payable/i.test(String(name || ''))) return { cat: 'الخصوم المتداولة', src: 'code+name', codeCat };
      // presentation: bank/cash/receivables/inventory/prepaid are current even under a fixed-asset code prefix (e.g. bank 1101)
      if (codeCat === 'الأصول الثابتة' && /بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|مدينون|ذمم مدينة|مخزون|بضاعة|مقدم|عهد|bank|cash|receivable|inventory|stock|prepaid|custody/i.test(String(name || '')) && !/مجمع|إهلاك|اهلاك|accumulated/i.test(String(name || ''))) return { cat: 'الأصول المتداولة', src: 'code+name', codeCat };
      // presentation: VAT/tax payable is current even under a long-term code prefix (e.g. VAT 2212)
      if (codeCat === 'الخصوم طويلة الأجل' && /ضريب[ةه]|\bvat\b|value added|tax payable/i.test(String(name || ''))) return { cat: 'الخصوم المتداولة', src: 'code+name', codeCat };
      // presentation: a clearly fixed asset (car/equipment/furniture/building) under a current-asset prefix
      if ((codeCat === 'الأصول المتداولة' || codeCat === 'أصول أخرى/غير مصنفة') && /سيارات|مركبات|معدات|آلات|أثاث|اثاث|مباني|أراضي|اراضي|vehicle|equipment|furniture|building|land/i.test(String(name || '')) && !/مصروف|إيجار|ايجار|صيانة|expense|rent/i.test(String(name || ''))) return { cat: 'الأصول الثابتة', src: 'code+name', codeCat };
      const strong = nm === 'تكلفة المبيعات' || nm === 'مصروفات الإهلاك';
      if (strong && L1_OF[codeCat] !== 'المصروفات') return { cat: nm, src: 'conflict', codeCat };
      if (nm === 'مصروفات الإهلاك' && /^[5-9]/.test(c) && codeCat !== 'تكلفة المبيعات') return { cat: nm, src: 'code+name', codeCat };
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
      return { 'كود الحساب': r.Code || ('#' + (i + 1)), 'اسم الحساب': r.Name, 'نوع الحساب': r.Type || '', 'مدين (SAR)': r['مدين (SAR)'], 'دائن (SAR)': r['دائن (SAR)'], 'المستوى الأول': l2 ? L1_OF[l2] : (L1[String(r.Code || '')[0]] || null), 'المستوى الثاني': l2, 'المستوى الثالث': /receivable|عملاء|مدينون/i.test(r.Name) ? 'العملاء' : /payable|مورد|دائنون/i.test(r.Name) ? 'الموردون' : /bank|بنك/i.test(r.Name) && !/قرض|loan|تسهيل/i.test(r.Name) && L1_OF[l2] === 'الأصول' ? 'البنك' : /inventory|stock|مخزون/i.test(r.Name) ? 'المخزون' : null, 'Yes / No': net === 0 ? 'No' : 'Yes', posting: true, net, _key: key, 'عمق الحساب': r.Depth || r['عمق الحساب'] || '', 'الحساب الأب': r.Parent || r['الحساب الأب'] || '' };
    })));
    
    // Parents/branches without double counting (same rule as pqMerge): main with no branches
    // stays posting; parent direct postings appear once as the labelled remainder line.
    // z80: balance-equality parent guessing removed; 2212/241 handled by explicit rule in buildHierarchy.
    (function () {
      const all = p.t.rows;
      const typeByRow = new Map(all.map((r, i) => [r, (tbP.t.rows[i] || {}).Type]));
      p.hierarchy = buildHierarchy(all, { typeOf: r => typeByRow.get(r) });
    })();
    return p;
  }


  // ---- z61: trial balance derived from journal lines + chart classification.
  // Chart+journals only (no TB file) used to block classified BS/IS/tax with
  // «load files first» while the dashboard already showed the same journals.
  // Balances are aggregated per account; classification follows the chart's
  // own parent chain (level-2 ancestor), so a 300-account chart whose scheme
  // is 11=current/12=non-current/21/22/41/42/51/61-65 classifies by ITS
  // hierarchy, not by Daftra prefixes. Source is labelled «مشتق من القيود».
  function derivedMerged(lines, chartRows, override) {
    override = override || {};
    const chart = {};
    (chartRows || []).forEach(r => { const code = S(r.code || r['كود الحساب'] || r.Code), nm = S(r.name || r['اسم الحساب'] || r.Name), idv = S(r.id ?? r['معرف الحساب'] ?? ''); const rec = { code, name: nm, type: S(r.type || r['نوع الحساب'] || r.Type), parent: S(r.parent || r['الحساب الأب'] || r['Parent Code'] || r.parentCode), depth: S(r.depth || r['عمق الحساب'] || r.level || r.Level) }; if (idv) chart['id|' + idv] = rec; if (code && nm) chart[code + '|' + nm] = rec; if (code && !chart[code]) chart[code] = rec; else if (code && chart[code] && chart[code].name !== nm) chart[code] = null; }); // z100 duplicate code ambiguous
    const catOfAncestor = a => {
      if (!a) return null; const nm = a.name || '', c = a.code || '';
      if (/غير\s*(ال)?متداولة|non.?current/i.test(nm) && /^[12]/.test(c)) return c[0] === '1' ? 'الأصول الثابتة' : 'الخصوم طويلة الأجل';
      if (/متداولة|current/i.test(nm) && /^[12]/.test(c)) return c[0] === '1' ? 'الأصول المتداولة' : 'الخصوم المتداولة';
      if (/تكلفة|cost of revenue|cogs/i.test(nm)) return 'تكلفة المبيعات';
      if (/إهلاك|depreciation/i.test(nm) && /^[5-9]/.test(c)) return 'مصروفات الإهلاك';
      if (/بيع|تسويق|selling|marketing/i.test(nm) && /^[5-9]/.test(c)) return 'مصروفات بيعية وتسويقية';
      if (/إدارية|عمومية|general|administrative/i.test(nm) && /^[5-9]/.test(c)) return 'مصروفات إدارية وعمومية';
      if (/مردودات|خصومات المبيعات|returns/i.test(nm)) return 'إيرادات المبيعات'; // contra-revenue nets inside sales
      if (/إيرادات أخرى|other income/i.test(nm)) return 'إيرادات أخرى';
      if (/إيرادات|revenue/i.test(nm)) return 'إيرادات المبيعات';
      if (/حقوق|رأس المال|جارية للشركاء|equity|capital/i.test(nm)) return 'حقوق الملكية';
      if (/مصروفات|expenses/i.test(nm)) return 'مصروفات أخرى';
      return null;
    };
    const chartCat = (code, name, idv) => {
      let cur = (idv && chart['id|' + idv]) || chart[code + '|' + name] || chart[code], guard = 0, l2 = null;
      while (cur && guard++ < 12) { const cat = catOfAncestor(cur); if (cat && cur.code !== code) l2 = cat; if (!cur.parent || !chart[cur.parent]) break; cur = chart[cur.parent]; }
      return l2;
    };
    const bal = {};
    (lines || []).forEach(l => {
      let code = S(l.code || '').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).trim();
      let acct = S(l.acct || l.name || '');
      if (!code && acct) { const m = acct.match(/^\s*(\d{1,10})\s*[-–—:]?\s+(.+)$/); if (m) { code = m[1]; acct = m[2].trim(); } }
      if (!code && !acct) return;
      const idv = S(l.acctId ?? l.account_id ?? l['معرف الحساب'] ?? ''); const crec = (idv && chart['id|' + idv]) || chart[code + '|' + acct] || chart[code]; const k = idv ? 'id|' + idv : (code ? code + '|' + acct : acct); const o = bal[k] = bal[k] || { code, id: idv, name: (crec && crec.name) || acct || code, type: (crec && crec.type) || S(l.acctType || l.type || ''), net: 0 };
      if (!o.name && acct) o.name = acct;
      o.net += (+l.dr || 0) - (+l.cr || 0);
    });
    const NAMED = [], UNCL = [];
    const rows = Object.values(bal).map(o => {
      const net = Math.round(o.net * 100) / 100;
      let l2 = override[o.code + '|' + o.name] || override[o.code] || override[o.name] || chartCat(o.code, o.name, o.id); if (!l2 && o.type) { const tc = typeCat(o.type, o.name); if (tc) l2 = tc; }
      if (!l2) { const inf = classifyInfo(o.name, o.code, o.type); l2 = inf.cat; if (inf.src === 'name' || inf.src === 'conflict') NAMED.push({ key: o.code || o.name, code: o.code, name: o.name, cat: l2, src: inf.src }); }
      if (!l2) UNCL.push({ code: o.code, name: o.name });
      return { 'كود الحساب': o.code || o.name, 'اسم الحساب': o.name, 'نوع الحساب': o.type, 'مدين (SAR)': net > 0 ? net : 0, 'دائن (SAR)': net < 0 ? -net : 0,
        'المستوى الأول': l2 ? L1_OF[l2] : (L1[String(o.code || '')[0]] || null), 'المستوى الثاني': l2, 'المستوى الثالث': null,
        'Yes / No': net === 0 ? 'No' : 'Yes', posting: true, net, _key: o.code || o.name, derived: true, 'معرف الحساب': o.id || '', 'الحساب الأب': ((o.id && chart['id|' + o.id]) || chart[o.code + '|' + o.name] || chart[o.code] || {}).parent || '', 'عمق الحساب': ((o.id && chart['id|' + o.id]) || chart[o.code + '|' + o.name] || chart[o.code] || {}).depth || '' };
    }).sort((a, b) => String(a['كود الحساب']).localeCompare(String(b['كود الحساب']), undefined, { numeric: true }));
    const p = new Pipe('Trial balance derived from journals', 'ميزان مراجعة مشتق من القيود', T(['كود الحساب', 'اسم الحساب', 'نوع الحساب', 'مدين (SAR)', 'دائن (SAR)', 'المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'Yes / No'], rows));
    p.steps.push({ label: 'اشتقاق الأرصدة من سطور القيود', m: 'Group journal lines by account code; net = debit - credit; classify by chart parent chain (level-2 ancestor), else nature/name/code. Source: مشتق من القيود (لا يوجد ملف ميزان مراجعة محمّل).', rows: rows.length, before: (lines || []).length, cols: p.t.cols, preview: [] });
    p.named = NAMED; p.uncl = UNCL; p.derived = true; p.sourceLabel = 'مشتق من القيود';
    p.hierarchy = buildHierarchy(rows, {}); p.hierarchy.method += '+journal-derived';
    return p;
  }

  // ---- VAT from journal lines. Settlement/payment entries are separated from the period's output/input VAT, quarters carry credits forward, payments are allocated first-in-first-out.
  const isCashL = l => /^120[12]/.test(l.code) || !/قرض|loan|تسهيل/i.test(l.acct || '') && /بنك|مصرف|صندوق|نقد|خزين|bank|cash/i.test(l.acct || '');
  function vatLineClass(acct) { const n = String(acct || ''); if (/صادر|export/i.test(n)) return 'export'; if (/صفري|zero.?rat/i.test(n)) return 'zero'; if (/معف|exempt/i.test(n)) return 'exempt'; return 'std'; }
  function vatJournalCalcRaw(lines, opt) {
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
      const realDate = (y, m, d) => { const dt = new Date(Date.UTC(y, m - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d; };
      if (dm) { let d = +dm[1], m = +dm[2]; if (m > 12 && d <= 12) { const t = d; d = m; m = t; } date = realDate(+dm[3], m, d) ? dm[3] + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : ''; }
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !realDate(+date.slice(0,4), +date.slice(5,7), +date.slice(8,10))) date = '';
      return Object.assign({}, l, { date, code, acct, acctType: String(l.acctType || l.account_type || l.type || ''), src: String(l.src || l.source || ''), eid: String(l.eid || l.entity_id || ''), ds: String(l.ds || ''), eds: String(l.eds || ''), dr: +l.dr || 0, cr: +l.cr || 0 });
    };
    const nat = l => String(l.acctType || '');
    const isRev = l => /^(income|income_other|other_income)$/i.test(nat(l).trim().replace(/[\s-]+/g, '_')) ? true : /^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/i.test(nat(l).trim().replace(/[\s-]+/g, '_')) ? false : /^4/.test(l.code); // Odoo: 500xxx sales, 400xxx cost — nature beats code
    // VAT accounts: Daftra 215001 output / 215002 input, generic 215/2150, 2212, or a VAT-named
    // balance-sheet account (code 1/2 or no code). A 5xxx "VAT expense" is not a VAT account.
    const isVatName = l => /ضريب[ةه].{0,25}(قيمة|مدخلات|مخرجات|مدفوعة|محصلة|مستحقة|مشتريات|مبيعات)|value added|\bvat\b/i.test(String(l.acct || ''));
    // Income tax (ضريبة الدخل المستحقة) is not VAT: it leaked into the
    // settlement evidence table as a 51,320.60 "payment" (Ahmed screenshot).
    const isIncomeTax = l => /ضريب[ةه]\s*(ال)?دخل|income tax/i.test(String(l.acct || '')) && !/قيمة مضافة|value added|\bvat\b/i.test(String(l.acct || ''));
    const isVat = l => !isIncomeTax(l) && (/^2150+1|^2150+2/.test(l.code) || ((/^215/.test(l.code) || /^2212/.test(l.code) || /^[12]/.test(l.code) || !l.code) && isVatName(l))); // z61: 2153 تسهيلات ائتمانية is a facility, not VAT — ^215 alone counted its 10,000 drawdown as output VAT
    // Settlement intermediary account (Daftra: ضريبة القيمة المضافة تحت التسوية /
    // تسويات ضريبية / هيئة الزكاة, usually a 215xxx sub-account, sometimes named
    // مستحقة on a code other than 215001). It is neither output nor input VAT:
    // classifying it as generic VAT made a clearing entry (Dr 215001, Cr 215002,
    // Cr تحت التسوية net) cancel itself to pay=0, so the settlement amount —
    // Ahmed's evidence for the quarter's net (4-5k) — vanished; classifying it
    // as output (مستحقة) counted settlement + payment twice.
    const isSettleAcct = l => (/تحت التسوية|تسويات ضريبية|تسوية ضريبة|هيئة الزكاة|zatca|under settlement|tax settlement/i.test(String(l.acct || '')) && (/^215/.test(l.code) || /^2212/.test(l.code) || /^[12]/.test(l.code) || !l.code)) || (/مستحقة|payable/i.test(String(l.acct || '')) && /^215/.test(l.code) && !/^2150+1/.test(l.code) && /قيمة مضافة|value added|\bvat\b/i.test(String(l.acct || '')));
    const isIn = l => isVat(l) && !isSettleAcct(l) && (/^2150+2/.test(l.code) || /مدخلات|مشتريات|مدفوعة|قابلة للخصم|مستردة|مستحقة لنا|input|recoverable|receivable/i.test(String(l.acct || '')));
    const isOut = l => isVat(l) && !isSettleAcct(l) && !isIn(l) && (/^2150+1/.test(l.code) || /مخرجات|مبيعات|محصلة|مستحقة|output|payable/i.test(String(l.acct || '')));
    const isGenVat = l => isVat(l) && !isSettleAcct(l) && !isOut(l) && !isIn(l);
    // Purchase base lines: expenses/cost (5xxx), fixed assets, inventory, WIP.
    // Receivables, custody and partner current accounts are never a purchase base.
    const isPurchBase = l => !isVat(l) && !isSettleAcct(l) && (/^(expense|expenses|expense_direct_cost|cost_of_revenue)$/i.test(nat(l).trim().replace(/[\s-]+/g, '_')) || /^5/.test(l.code) || (/^11/.test(l.code) && !/مجمع|accumulated/i.test(l.acct || '')) || /^1203/.test(l.code) || /^1213/.test(l.code) || (/^1/.test(l.code) && /مخزون|بضاعة|مواد|أصول ثابتة|مشاريع|أعمال تحت التنفيذ|inventory|fixed asset|work in progress/i.test(l.acct || '')));
    const sum = (arr, f) => arr.reduce((a, l) => a + f(l), 0);
    // identical lines (same source, entry no, date, account, amounts) listed twice
    const seen = {}, dupLines = []; let all = [];
    lines.map(norm).forEach(l => { const k = [l.src, l.eid ? 'e' + l.eid : l.no !== '' && l.no !== null && l.no !== undefined ? 'n' + l.no : 'd' + l.ds, l.date, l.code, l.acct, l.ds, Math.round(l.dr * 100), Math.round(l.cr * 100)].join('|'); if (seen[k]) { dupLines.push(l); if (opt.dedupe !== false && l.eid) return; } // identical lines without entity id may be real split lines: keep
      seen[k] = 1; all.push(l); });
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
      const payShape = (descSettle || /سداد|payment/i.test(e.desc)) && cashCr0 > 0.005 && !retAnyDesc && customerCr < 0.005 && e.revDr < 0.005;
      const refundShape = (descSettle || /سداد|استرداد|refund/i.test(e.desc)) && cashDr0 > 0.005 && !retAnyDesc && supplierDr < 0.005 && e.purchCr < 0.005;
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
        // Gross-by-center settlement (live trial): per center, Dr VAT output / Cr VAT input /
        // Cr VAT payable (Operations 9,750/5,400/4,350) and Dr VAT receivable / Cr VAT input
        // (Admin 4,500, Marketing 600). All lines are VAT accounts and there is no revenue,
        // purchase, cash, customer or supplier counterpart: by substance this nets the
        // period's output against input. Reading the receivable debits as carried input and
        // only Operations as settled showed payable 4,350 instead of net receivable 750.
        const netting = !blockKind && L.length >= 2 && L.every(l => isVat(l) || isSettleAcct(l)) && (outDr > 0.005 || inCr > 0.005) && (genL.length > 0 || stL.length > 0 || descSettle || (outDr > 0.005 && inCr > 0.005) || (inDr > 0.005 && inCr > 0.005) || (outDr > 0.005 && stCr > 0.005)) // Dr VAT-receivable/Cr VAT-input per center has no narration live: all-VAT balanced reclass is settlement netting by substance && e.revDr < 0.005 && e.revCr < 0.005 && e.purchDr < 0.005 && e.purchCr < 0.005;
        if (netting) { e.retSales = false; e.retPurch = false; }
        const clearing = netting || (!blockKind && !e.retSales && !e.retPurch && outDr > 0.005 && inCr > 0.005 && e.revDr < 0.005 && e.purchCr < 0.005);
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
          // Supplier debit note booked on the output account (Rawnq Q2 entry
          // 0202: Dr supplier 1,483.26 / Cr 215001 193.47 / Cr cost 1,289.79;
          // Q3 entry 0354 chunk: Cr 215001 1,121.25 beside supplier debit and
          // cost credit). By substance it REDUCES input VAT, it is not extra
          // output VAT: counting it as output left a real-looking 193.47 diff
          // against the settlement claimed inputs. Customer/advance manual
          // output (Q4 entry 0525) has no supplier debit / purchase credit
          // and stays output.
          if (outCr > 0.005 && outDr < 0.005 && e.revCr < 0.005 && customerCr < 0.005 && e.purchCr > 0.005 && (supplierDr > 0.005 || e.purchCr > outCr)) {
            e.out -= outCr; e.inn -= outCr; e.retInVat += outCr; e.retPurch = true;
            e.outLines = e.outLines.filter(l => outL.indexOf(l) < 0); e.inLines.push(...outL); e.retInLines.push(...outL);
          }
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
      const E = entries.filter(e => !e.excluded && e.date && within(e.date, a, b));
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
    const totOut = qsAll.reduce((a, Q) => a + Q.c.outVat, 0), totIn = qsAll.reduce((a, Q) => a + Q.c.inVat, 0);
    const settleRecon = { outVat: totOut, inVat: totIn, settleOut: settleTotals.out, settleIn: settleTotals.inn, diffOut: totOut - settleTotals.out, remainingIn: totIn - settleTotals.inn, receivable: totIn - totOut, payable: totOut - totIn }; // z61: whole-journal settlement reconciliation (settlement may span quarters)
    return { cur, qs, qsAll, year: y0, lines: all.length, dups: dupLines.length, dupEx: dupLines.slice(0, 5).map(l => (l.no || '') + ' ' + l.code + ' ' + (l.dr || l.cr)), dedupe: opt.dedupe !== false, settlements: entries.filter(e => e.settle), settleEntries: entries.filter(e => !e.excluded && e.kind).sort((x, z) => x.date < z.date ? -1 : 1), settleTotals, settleRecon, excluded: entries.filter(e => e.excluded), prior };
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
  function taxDeclarationCalcRaw(rows, from, to) {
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
    { const seenD = {}; mine = mine.filter(r => { const k = [d10(r['من تاريخ']), d10(r['إلى تاريخ']), r['القسم'], r['معرف الضريبة'] || '', r['اسم الضريبة'] || '', r['النسبة'] || '', r['المبلغ'], r['التعديلات'], r['الضريبة']].join('|'); if (seenD[k]) return false; seenD[k] = 1; return true; }); }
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
  // Daftra puts purchases booked by journal/expense/asset (not purchase
  // invoices) inside 'others / تمت التسوية' as a signed net with manual
  // output VAT and settlement clearing, leaving its purchases section zero
  // (Rawnq Q4 2026: others -778,629.16 / -116,794.37 = journal input VAT
  // 118,360.37 on base 789,069.13 minus manual output VAT 1,566.00).
  // For the ZATCA draft, split the journal purchases into box 7/12 and
  // leave only the residual (manual output / settlement) on the other line.
  // Net is unchanged: -purchVat + (otherVat + purchVat) = otherVat.
  // Without journal detail, a negative others net is shown as purchases.
  function declDisplay(d, journalInVat, journalInBase) {
    if (!d) return null;
    let purchBase = d.purchBase, purchAdj = d.purchAdj, purchVat = d.inVat;
    let otherBase = d.otherBase, otherAdj = d.otherAdj || 0, otherVat = d.otherVat, reclass = null;
    if (Math.abs(purchVat) <= 0.005 && Math.abs(purchBase) <= 0.005 && otherVat < -0.005) {
      if (journalInVat > 0.005) {
        purchVat = journalInVat; purchBase = journalInBase > 0.005 ? journalInBase : journalInVat / 0.15;
        otherVat += purchVat; otherBase += purchBase; reclass = 'journal';
      } else {
        purchVat = -otherVat; purchBase = -otherBase; otherVat = 0; otherBase = 0; reclass = 'other';
      }
    }
    return { purchBase, purchAdj, purchVat, otherBase, otherAdj, otherVat, reclass };
  }
  // Year total (Ahmed: كل ربع تمام، الإجمالي بيظهر رقم كبير): sum ONLY the
  // pulled Daftra quarters of the selected year. No-period / full-year views
  // must never fall back to all journals of all years. Quarters not pulled
  // are reported missing, and from/to show the period actually covered.
  function taxDeclarationYearCalcRaw(rows, year) {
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

  // ---- Unpaid capital evidence (z73): capital credited in equity but never
  // paid in — Dr partner-current/receivable / Cr capital, equal amounts,
  // narration says unpaid (غير مسدد / لم يسدد / unpaid). Substance + evidence,
  // never name alone: partner withdrawals with no such entry deduct nothing,
  // and a paid capital entry (Dr bank/cash) deducts nothing. The deduction is
  // capped at the debit account's remaining debit balance (later partial
  // payments reduce it) and at the capital account's credit balance.
  function detectUnpaidCapital(lines, balances) {
    const L = (lines || []).filter(l => l && ((+l.dr || 0) || (+l.cr || 0)));
    const nm = l => String(l.acct || l.name || ''), cd = l => String(l.code || '').trim();
    // Narration may sit in the line text only (الشركة 000094: journal text
    // «أثبات رأس المال ومصروفات», line text «إثبات رأس المال الغير مسدد...»).
    const narr = l => [l.ds, l.es, l.desc, l.description, l.narration, l['بيان القيد'], l['بيان السطر']].filter(Boolean).join(' ');
    const UNPAID = /غير\s*(ال)?مسدد|لم\s*يسدد|غير\s*مدفوع|لم\s*يدفع|unpaid|not\s*(yet\s*)?paid/i;
    const PARTNER = /جاري\s*(ال)?(شريك|شركاء|مالك)|ذمم\s*(ال)?(شريك|شركاء)|مستحق\s*من\s*(ال)?(شريك|شركاء)|partner.*current|current account.*partner|due from partner/i;
    const RECV = /ذمم|مدينون|receivable/i;
    const CAPITAL = /رأس\s*المال|راس\s*المال|share capital|paid[- ]?in capital|^capital$/i;
    const isCapital = l => CAPITAL.test(nm(l)) && !/جاري|عامل|working/i.test(nm(l));
    const balOf = (code, name) => { // net debit-positive; balances (TB) win over journal sums (openings may not be journals)
      const B = balances || [];
      let hit = code ? B.find(b => String(b.code || '').trim() === code) : null;
      if (!hit && name) hit = B.find(b => String(b.name || b.acct || '') === name);
      if (hit) return +hit.net || 0;
      return L.filter(l => (code && cd(l) === code) || (!code && nm(l) === name)).reduce((a, l) => a + (+l.dr || 0) - (+l.cr || 0), 0);
    };
    const groups = {};
    L.forEach(l => { const k = String(l.date || '') + '|' + String(l.no || l.journalNo || ''); (groups[k] = groups[k] || []).push(l); });
    const evidence = [];
    Object.values(groups).forEach(g => {
      const text = g.map(narr).join(' ');
      if (!UNPAID.test(text)) return;
      const caps = g.filter(l => isCapital(l) && (+l.cr || 0) > 0);
      if (!caps.length) return;
      g.filter(l => (+l.dr || 0) > 0 && (PARTNER.test(nm(l)) || (RECV.test(nm(l)) && /شريك|شركاء|partner/i.test(text + ' ' + nm(l))))).forEach(d => {
        const cap = caps.find(c => Math.abs((+c.cr || 0) - (+d.dr || 0)) <= 0.5);
        if (!cap) return;
        evidence.push({ no: String(d.no || d.journalNo || ''), date: String(d.date || '').slice(0, 10), code: cd(d), acct: nm(d),
          capitalCode: cd(cap), capitalAcct: nm(cap), amount: +d.dr || 0, narration: narr(d) || text.trim(), remaining: 0 });
      });
    });
    // Cap per debit account at its remaining debit balance, and in total at
    // the capital credit balance(s) the evidence credits.
    const byAcct = {};
    evidence.forEach(e => { const k = e.code || e.acct; (byAcct[k] = byAcct[k] || []).push(e); });
    Object.values(byAcct).forEach(list => {
      let left = Math.max(balOf(list[0].code, list[0].acct), 0);
      list.forEach(e => { e.remaining = Math.min(e.amount, left); left -= e.remaining; });
    });
    const capCodes = [...new Set(evidence.map(e => e.capitalCode || e.capitalAcct))];
    let capLeft = capCodes.reduce((a, k) => { const e = evidence.find(x => (x.capitalCode || x.capitalAcct) === k); return a + Math.max(-balOf(e.capitalCode, e.capitalAcct), 0); }, 0);
    evidence.forEach(e => { e.remaining = Math.min(e.remaining, Math.max(capLeft, 0)); capLeft -= e.remaining; });
    const amount = evidence.reduce((a, e) => a + e.remaining, 0);
    return { amount, evidence: evidence.filter(e => e.remaining > 0.005) };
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
    const internalRaw = includesProfit ? equity + adjProfit - (fin.dblPL ? 0 : bookProfit) : equity + adjProfit;
    // Unpaid capital (z73): equity includes capital never paid in (evidence:
    // Dr partner-current / Cr capital, narration غير مسدد). It is not paid
    // equity and must not enter the base. No evidence -> no deduction.
    const unpaidInfo = i.unpaidCapital !== undefined ? (typeof i.unpaidCapital === 'number' ? { amount: i.unpaidCapital, evidence: [] } : (i.unpaidCapital || { amount: 0, evidence: [] }))
      : (i.journalLines ? detectUnpaidCapital(i.journalLines, i.balances) : { amount: 0, evidence: [] });
    const unpaidCapital = Math.min(Math.max(+unpaidInfo.amount || 0, 0), Math.max(internalRaw, 0));
    const internal = internalRaw - unpaidCapital;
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
    let base = Math.min(Math.max(raw, 0), internalCap); const minApplied = minBase > base + 0.005; if (minApplied) base = minBase; // ZATCA: base not less than adjusted net profit
    const partnersDebit = Math.max(fin.partners || 0, 0);
    const partnersDebitUnexplained = Math.max(partnersDebit - unpaidCapital, 0);
    const blocked = partnersDebitUnexplained > 100000 && partnersDebitUnexplained > Math.abs(internal) * 0.05;
    const warn = []; if ((i.priorLoss || 0) > 0) warn.push('خسائر سنوات سابقة مخصومة (' + Math.round(i.priorLoss) + '): الخسائر المتراكمة تظهر عادةً سالبة داخل حقوق الملكية فتنخفض بها الوعاء أصلًا، وخصمها مرة ثانية يكرّرها. وقاعدة هيئة الزكاة لخصم الخسائر المرحّلة غير مؤكدة هنا: تحقق من اللائحة أو المحاسب قبل الاعتماد.');
    if (fin.dblPL) warn.push('حُذف حساب أرباح العام من حقوق الملكية في الوعاء لأن الربح يُضاف مرة منفصلة.');
    if (Math.abs(fin.unclLiab || 0) > 0.005) warn.push('فيه خصوم أخرى/غير مصنفة (' + Math.round(fin.unclLiab) + ') لم تدخل المصادر الخارجية لأن طبيعتها (متداولة/طويلة) غير مثبتة: صنّفها قبل اعتماد الوعاء.');
    if (includesProfit && !fin.dblPL) warn.push('حقوق الملكية معروضة شاملة ربح السنة، فعُدّلت بفرق الربح المعدل عن الدفتري فقط (' + Math.round(adjProfit - bookProfit) + ') ولم يُضف الربح المعدل كاملًا مرة ثانية. لو حقوق الملكية لا تشمل ربح السنة، ألغِ خيار «شاملة ربح السنة».');
    if (externalRaw > external + 0.005) warn.push('المصادر الخارجية (' + Math.round(externalRaw) + ') تجاوزت الأصول المحسومة (' + Math.round(externalCap) + ') فحُدّت بها: الالتزامات طويلة الأجل تُضاف بقدر ما تموّل أصولًا محسومة فقط.');
    if (minApplied) warn.push('طُبق الحد الأدنى للوعاء: الربح المعدل (' + Math.round(minBase) + ') أكبر من الوعاء المحسوب، فالوعاء = الربح المعدل.');
    if (raw > internalCap + 0.005) warn.push('الوعاء قبل السقف (' + Math.round(raw) + ') تجاوز مصادر الأموال الداخلية (' + Math.round(internalCap) + ') فحُدّ بها.');
    const notes = [];
    if (unpaidCapital > 0.005) notes.push('يخصم: رأس مال غير مسدد ' + Math.round(unpaidCapital) + ' — رأس مال مسجل في حقوق الملكية لكنه لم يُدفع فعليًا' + (unpaidInfo.evidence && unpaidInfo.evidence.length ? ' (دليل: ' + unpaidInfo.evidence.map(e => 'قيد ' + (e.no || '؟') + ' بتاريخ ' + (e.date || '؟') + ': مدين ' + (e.code ? e.code + ' ' : '') + e.acct + ' / دائن ' + (e.capitalCode ? e.capitalCode + ' ' : '') + e.capitalAcct + ' بمبلغ ' + Math.round(e.remaining)).join('؛ ') + ')' : '') + '. ليس حقوق ملكية مدفوعة فلا يدخل الوعاء الزكوي؛ ولو سُدد جزء منه لاحقًا ينقص الخصم بقدر السداد. الزكاة ما زالت مسودة مؤقتة حتى تأكيد الأرصدة الافتتاحية وأرصدة تاريخ الإقرار.');
    if (partnersDebitUnexplained > 0.005) warn.push((blocked ? 'مانع اعتماد: ' : 'تنبيه: ') + 'رصيد مدين في جاري الشركاء قدره ' + Math.round(partnersDebitUnexplained) + (unpaidCapital > 0.005 ? ' (بعد خصم رأس المال غير المسدد المثبت ' + Math.round(unpaidCapital) + ')' : '') + '. لو كان رأس مال غير مسدد أو مسحوبات، فحقوق الملكية والوعاء مضخّمة بهذا المبلغ. لا تعتمد الوعاء ولا الزكاة قبل حسم طبيعة هذا الرصيد مع الشركاء والمحاسب.');
    const days = i.days || 354; const rate = 0.025 * days / 354; const saudi = (i.saudiPct === undefined ? 100 : i.saudiPct) / 100;
    const zakat = base * rate * saudi; const cit = Math.max(adjProfit, 0) * 0.20 * (1 - saudi);
    return { warn, notes, equity, equityAdj: internal, internal, internalRaw, unpaidCapital, unpaidEvidence: unpaidInfo.evidence || [], partnersDebitUnexplained, internalCap, includesProfit, bookProfit, lt, externalRaw, external, externalCap, fixed, adjProfit, profitAdd, additions, deductions, raw, minBase, base, partnersDebit, blocked, days, rate, saudi, zakat, cit, total: zakat + cit };
  }

  const api = { defaultL2, settleHierarchy, buildHierarchy, taxDeclarationCalc, taxDeclarationYearCalc, declDisplay, vatJournalCalc, BAD, classifyInfo, typeCat, vatReport, vatReturn, zakatWorksheet, detectUnpaidCapital, genericTB, synthMerged, derivedMerged, L2_CATS, parseCSV, detect, KIND_AR, fromAoa, toAoa, pqCoA, pqTB, pqMerge, financials, pqClients, pqSuppliers, custAcc, supAcc, pqStatement, customerSummary, pqCostCenter, projectSummary, pqSales, linkProjects, profitability, allocatePayments, feasibility, irr, num, isoDate, similarity,
    __clearCache: () => { _rcGen++; }, __cacheStats: () => ({ hits: _rcHits, misses: _rcMiss, gen: _rcGen }) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Acct = api;
})(typeof window !== 'undefined' ? window : globalThis);
