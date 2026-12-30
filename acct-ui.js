/* acct-ui.js - tab "Accounting": ingest ERP exports, show Power Query steps, financial statements, customers, suppliers, projects, VAT/zakat, notes, exports */
(function () {
  'use strict';
  const A = window.Acct, PQ = window.PQ;
  const H = () => window.__H;
  const $ = id => document.getElementById(id);
  const esc = s => H().esc(s), fmt = n => H().fmt(n), tbl = (a, b, c) => H().tbl(a, b, c);
  const R2 = x => Math.round(x * 100) / 100 + 0;
  const ST = { files: [], sub: 'overview', step: {}, co: { name: '', period: '', vat: '' }, vat: { from: '', to: '', credit: 0, corr: 0, b7: null, b7v: null, b8: 0, b8v: 0, b9: 0, b9v: 0, b2: 0, b3: 0, b4: 0, b5: 0, b10: 0, b11: 0 }, zk: { days: 365, saudi: 100, addBack: 0, prov: 0, otherAdd: 0, otherDed: 0, priorLoss: 0 }, dep: {}, payman: {}, extra: {}, link: {}, unclass: {}, built: null, mq: null, bank: '' };
  const progLabel = () => { const names = ST.files.map(f => String(f.name || '').toLowerCase()).join(' '); const m = names.match(/(?:^|\s)(odoo|daftra|qoyod|zoho|wafeq|quickbooks|xero|sap|crm|generic)-/); const co = window.__RHCO && window.__RHCO.active ? window.__RHCO.active() : null; const id = (m && m[1]) || (co && co.prog) || 'daftra'; return { odoo: 'Odoo', daftra: 'دفترة', qoyod: 'قيود', zoho: 'Zoho Books', wafeq: 'وافق', quickbooks: 'QuickBooks', xero: 'Xero', sap: 'SAP', crm: 'CRM', generic: 'البرنامج المصدر' }[id] || 'البرنامج المصدر'; }; // z100 labels follow loaded source, not always Daftra
  const KIND_OPTS = [['coa', A.KIND_AR.coa], ['tb', A.KIND_AR.tb], ['tbg', A.KIND_AR.tbg], ['clients', A.KIND_AR.clients], ['suppliers', A.KIND_AR.suppliers], ['stmt', A.KIND_AR.stmt], ['cc', A.KIND_AR.cc], ['sales', A.KIND_AR.sales], ['bank', A.KIND_AR.bank], ['', '— تجاهل —']];

  // ------------------------------------------------------------ loading
  async function readAoa(file) {
    const name = file.name, buf = await file.arrayBuffer();
    if (/\.csv$|\.txt$/i.test(name)) { let t = new TextDecoder('utf-8').decode(buf); if (/\uFFFD/.test(t.slice(0, 4000))) t = new TextDecoder('windows-1256').decode(buf); return A.parseCSV(t); }
    const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: false, codepage: 65001 });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  }
  async function addFiles(list) {
    for (const f of list) {
      try {
        let hadM = false;
        if (/\.(xlsx|xlsm)$/i.test(f.name)) {
          const buf = await f.arrayBuffer(); const m = await PQ.extractM(buf).catch(() => null);
          if (m) { hadM = true; ST.mq = { file: f.name, queries: PQ.parseM(m) }; H().toast('قرأت كود Power Query من ' + f.name + ': ' + ST.mq.queries.length + ' استعلام'); }
        }
        let aoa = await readAoa(f);
        { // title rows above the real header (typical of xlsx exports): start at the first header-like row
          const hdr = r => { const c = (r || []).filter(x => String(x === null || x === undefined ? '' : x).trim() !== ''); return c.length >= 3 && /مدين|دائن|debit|credit|كود|code|الأرصدة|balance|رقم القيد|رقم الفاتورة|invoice/i.test(c.join('|')) && !c.some(x => typeof x === 'number'); };
          const first = (aoa[0] || []).filter(x => String(x === null || x === undefined ? '' : x).trim() !== '').length;
          if (first < 3 || !hdr(aoa[0])) { const k = aoa.slice(0, 12).findIndex(hdr); if (k > 0) aoa = aoa.slice(k); }
        }
        let kind = A.detect(aoa, f.name);
        if (!kind) { const _hh=(aoa[0]||[]).map(x=>String(x||'').replace(/^\uFEFF/,'').trim().toLowerCase()); if (/bank[-_ ]?statement|كشف[-_ ]?(?:حساب[-_ ]?)?بنك/i.test(f.name) || (['date','description','debit','credit','balance'].every(h=>_hh.includes(h)) && !_hh.some(h=>/account code|journal|كود الحساب|رقم القيد/.test(h)))) kind='bank'; } // z66: actual upload path fallback (BOM/header variants) — never unknown/manual for a bank statement
        if (hadM && !kind) continue;
        ST.files = ST.files.filter(x => x.name !== f.name); ST.files.push({ name: f.name, aoa, kind: kind || '' });
        if (kind === 'bank') H().toast('تم التعرف على ' + f.name + ' ككشف حساب بنك — المطابقة في تقرير Audit.'); // z65: correct type/toast, no manual journal mapping
        else if (!kind) { const _h = (aoa[0] || []).map(x => String(x || '').trim()); const _journal = ['التاريخ', 'مدين', 'دائن'].every(h => _h.includes(h)) && (_h.includes('كود الحساب') || _h.includes('الحساب')); if (!_journal) H().toast('لم أتعرف على نوع الملف ' + f.name + '. اختر نوعه يدويًا. الأعمدة المعتمدة للقيود: التاريخ، رقم القيد، كود الحساب، الحساب، مدين، دائن، مركز التكلفة.'); }
      } catch (e) { H().toast('تعذر قراءة ' + f.name + ': ' + e.message); }
    }
    build(); window.__render();
  }
  const KB = ['مدين (SAR)', 'دائن (SAR)'];
  function build() {
    // Self-heal stale persisted state (pre-z57 saves / mixed cached modules):
    // re-detect every pull file from filename+headers, ignoring saved kind.
    try { const V = '20261214z73'; window.__RH_VER = V;
      ST.files.forEach(f => { const d = A.detect(f.aoa, f.name);
        if (d) f.kind = d;
        else if (/(?:^|[-_])(?:isr|bsr|tax)(?:[-_.]|$)|income[-_ ]statement|balance[-_ ]sheet/i.test(f.name || '')) f.kind = '';
        else if (/^(?:daftra|odoo|qoyod|zoho|wafeq|crm|generic)-/i.test(f.name || '') && ['tb','tbg','coa'].includes(f.kind)) f.kind = d || ''; });
      if (localStorage.getItem('rh_state_v') !== V) { localStorage.setItem('rh_state_v', V); if (A.__clearCache) A.__clearCache(); }
    } catch (e) { }
    A.BAD.n = 0; A.BAD.ex = []; Core.toNum.AMB.n = 0; Core.toNum.AMB.ex = [];
    const by = k => ST.files.filter(f => f.kind === k); const B = { pipes: [], err: [] };
    const run = (label, fn) => { try { return fn(); } catch (e) { B.err.push(label + ': ' + e.message); return null; } };
    const isRepSubset = f => /(?:^|[-_])(?:isr|bsr)(?:[-_.]|$)|income[-_ ]statement|balance[-_ ]sheet/i.test(f.name || '') || (/القسم/.test((f.aoa[0] || []).join('|')) && /القيمة/.test((f.aoa[0] || []).join('|')) && /المستوى/.test((f.aoa[0] || []).join('|'))); // ISR/BSR comparison subsets never compete with the full TB/chart
    const tbAll = by('tb').concat(by('tbg')).filter(f => !isRepSubset(f));
    // One cumulative TB only: a fresh pull replaces old files at intake, and
    // here the cumulative pull file wins over year TBs / old uploads. Any
    // remaining same-scope duplicates block reports via the gate below.
    const tbCum = tbAll.filter(f => !/(?:-|_)20\d\d\.(?:csv|xlsx?)$/i.test(f.name));
    const tbF = tbCum.find(f => /(?:daftra|odoo)-trial-balance\.csv$/i.test(f.name)) || tbCum[0] || tbAll.slice().sort((a, b) => ((b.name.match(/20\d\d/) || [0])[0]) - ((a.name.match(/20\d\d/) || [0])[0]))[0], coaF = by('coa').filter(f => !isRepSubset(f))[0];
    B.dupSources = [];
    if (tbCum.length > 1) B.dupSources.push('ميزان مراجعة تراكمي مكرر: ' + tbCum.map(f => f.name).join(' + '));
    if (by('coa').filter(f => !isRepSubset(f)).length > 1) B.dupSources.push('دليل حسابات مكرر: ' + by('coa').filter(f => !isRepSubset(f)).map(f => f.name).join(' + '));
    if (tbF) {
      const tbP = run('ميزان المراجعة', () => tbF.kind === 'tb' ? A.pqTB(tbF.aoa) : A.genericTB(tbF.aoa));
      if (tbP) {
        B.tbP = tbP; B.pipes.push({ key: 'tb', title: 'ميزان المراجعة', p: tbP, raw: tbF.aoa, file: tbF.name });
        if (tbF.kind === 'tb' && coaF) { const cP = run('دليل الحسابات', () => A.pqCoA(coaF.aoa)); if (cP) { B.pipes.push({ key: 'coa', title: 'دليل الحسابات', p: cP, raw: coaF.aoa, file: coaF.name }); B.merged = run('الدمج', () => A.pqMerge(cP, tbP)); } }
        else { if (coaF) { const cP2 = run('دليل الحسابات', () => A.pqCoA(coaF.aoa)); if (cP2) { B.pipes.push({ key: 'coa', title: 'دليل الحسابات', p: cP2, raw: coaF.aoa, file: coaF.name }); const typeBy = {}, typeByCN = {}, typeById = {}, _cn = {}; cP2.t.rows.forEach(r => { const c0 = String(r['كود الحساب'] || ''), n0 = String(r['اسم الحساب'] || ''), id0 = String(r['معرف الحساب'] ?? r.id ?? ''); if (id0) typeById[id0] = r; if (c0 && n0) typeByCN[c0 + '|' + n0] = r; if (c0) { _cn[c0] = (_cn[c0] || 0) + 1; typeBy[c0] = r; } }); Object.keys(_cn).forEach(c0 => { if (_cn[c0] > 1) delete typeBy[c0]; }); tbP.t.rows.forEach(r => { const cr = typeById[String(r['معرف الحساب'] ?? r.id ?? '')] || typeByCN[String(r.Code || '') + '|' + String(r.Name || '')] || typeBy[String(r.Code || '')]; if (cr) { if (!r.Type) r.Type = cr['نوع الحساب'] || ''; if (!r.Depth) r.Depth = cr['عمق الحساب'] || cr['مستوى الحساب'] || ''; if (!r.Parent) r.Parent = cr['الحساب الأب'] || ''; } }); // z71: chart depth/parent must reach synthMerged or 520/5201 siblings become parent/child again (diff 194,459.59)
          } } // Odoo nature from chart, not code prefix
          B.merged = run('الدمج', () => A.synthMerged(tbP, ST.unclass)); }
        if (B.merged && window.ChartMap) { try { const co = window.__RHCO && window.__RHCO.active ? window.__RHCO.active() : null; const sv = ChartMap.loadSaved(null, co ? co.id : 'default'); if (sv && sv.map) { const _codeN = {}; B.merged.t.rows.forEach(r => { if (r['كود الحساب']) _codeN[r['كود الحساب']] = (_codeN[r['كود الحساب']] || 0) + 1; }); B.merged.t.rows.forEach(r => { const _sv = sv.map[r['كود الحساب'] + '|' + r['اسم الحساب']] || (_codeN[r['كود الحساب']] > 1 ? null : sv.map[r['كود الحساب']]) || sv.map[r['اسم الحساب']]; const cat = typeof _sv === 'string' ? _sv : (_sv && _sv.cat); if (cat) { r['المستوى الثاني'] = cat; if (_sv && _sv.targetCode) r['الكود المستهدف'] = _sv.targetCode; r['المستوى الأول'] = ChartMap.L1_OF[cat]; } }); } const hdrs = ST.files.flatMap(f => (f.aoa[0] || []).map(x => String(x || ''))); const det = ChartMap.detectProgram({ headers: hdrs, fname: ST.files.map(f => f.name).join(' '), progHint: co && co.prog ? co.prog : '' }); B.chartWizard = ChartMap.buildWizard(B.merged.t.rows.filter(r => r.posting).map(r => ({ code: r['كود الحساب'], name: r['اسم الحساب'], type: r['نوع الحساب'], debit: r['مدين (SAR)'], credit: r['دائن (SAR)'] })), { detection: det, savedMap: sv ? sv.map : {} }); B.chartMap = B.chartWizard.mapping; if (B.dupSources && B.dupSources.length) { B.chartMap.gate.ok = false; B.dupSources.forEach(d => B.chartMap.gate.blockers.push('مصدر بيانات مكرر يمنع التقارير: ' + d + '. احذف النسخة القديمة أو اسحب من جديد ليستبدلها.')); } } catch (e) { B.err.push('تهيئة الدليل: ' + e.message); } }
        if (B.merged) { B.pipes.push({ key: 'merge', title: 'دمج دليل الحسابات مع ميزان المراجعة', p: B.merged, raw: null }); B.fin = run('القوائم المالية', () => A.financials(B.merged, { days: ST.pdays, vatPct: ST.vatPct })); }
      }
    }
    if (!B.merged) { // z61: chart+journals only — derive TB from journal lines instead of blocking classified/tax
      const derived = run('ميزان مشتق من القيود', () => {
        let lines = null;
        try { const L = window.__STMT && window.__STMT.lines && window.__STMT.lines(); if (L && L.length) lines = L.map(l => ({ date: l.date, code: l.code, acct: l.acct, dr: l.dr, cr: l.cr, acctType: l.acctType || '' })); } catch (e) { }
        if (!lines) { const d = jrnDs(); if (d) lines = parseJournalDs(d); }
        if (!lines || !lines.length) return null;
        let chartRows = [];
        if (coaF) { const cP = A.pqCoA(coaF.aoa); if (cP) { B.pipes.push({ key: 'coa', title: 'دليل الحسابات', p: cP, raw: coaF.aoa, file: coaF.name }); chartRows = cP.t.rows; } }
        if (!chartRows.length) { const ds = ((H().S && H().S.ds) || []).find(x => x.headers && !x.headers.includes('مدين') && !x.headers.some(h => /^debit$/i.test(String(h).trim())) && (x.headers.includes('كود الحساب') || x.headers.some(h => /^(account code|code)$/i.test(String(h).trim()))) && (x.headers.includes('اسم الحساب') || x.headers.some(h => /^account name/i.test(String(h).trim()))));
          if (ds) { const ix = re => ds.headers.findIndex(h => re.test(String(h).trim())); const ic = ix(/^(كود الحساب|account code|code)$/i), inm = ix(/^(اسم الحساب|account name.*)$/i), ity = ix(/^(نوع الحساب|type.*|account type)$/i), ipar = ix(/^(الحساب الأب|parent code|parent account)$/i);
            chartRows = ds.rows.map(r => ({ code: String(r[ic] ?? '').trim(), name: String(r[inm] ?? '').trim(), type: ity >= 0 ? String(r[ity] ?? '').trim() : '', parent: ipar >= 0 ? String(r[ipar] ?? '').trim() : '' })).filter(r => r.code); } }
        return A.derivedMerged(lines, chartRows, ST.unclass);
      });
      if (derived) { B.merged = derived; B.derived = true; B.sourceLabel = 'مشتق من القيود';
        if (window.ChartMap) { try { const co = window.__RHCO && window.__RHCO.active ? window.__RHCO.active() : null; const sv = ChartMap.loadSaved(null, co ? co.id : 'default');
          if (sv && sv.map) { const _codeN = {}; B.merged.t.rows.forEach(r => { if (r['كود الحساب']) _codeN[r['كود الحساب']] = (_codeN[r['كود الحساب']] || 0) + 1; }); B.merged.t.rows.forEach(r => { const _sv = sv.map[r['كود الحساب'] + '|' + r['اسم الحساب']] || (_codeN[r['كود الحساب']] > 1 ? null : sv.map[r['كود الحساب']]) || sv.map[r['اسم الحساب']]; const cat = typeof _sv === 'string' ? _sv : (_sv && _sv.cat); if (cat) { r['المستوى الثاني'] = cat; r['المستوى الأول'] = ChartMap.L1_OF[cat]; } }); }
          const hdrs = ST.files.flatMap(f => (f.aoa[0] || []).map(x => String(x || '')));
          const det = ChartMap.detectProgram({ headers: hdrs, fname: ST.files.map(f => f.name).join(' '), progHint: co && co.prog ? co.prog : '' });
          B.chartWizard = ChartMap.buildWizard(B.merged.t.rows.filter(r => r.posting).map(r => ({ code: r['كود الحساب'], name: r['اسم الحساب'], type: r['نوع الحساب'], debit: r['مدين (SAR)'], credit: r['دائن (SAR)'] })), { detection: det, savedMap: sv ? sv.map : {} });
          B.chartMap = B.chartWizard.mapping;
          if (B.dupSources && B.dupSources.length) { B.chartMap.gate.ok = false; B.dupSources.forEach(d => B.chartMap.gate.blockers.push('مصدر بيانات مكرر يمنع التقارير: ' + d + '.')); }
        } catch (e) { B.err.push('تهيئة الدليل: ' + e.message); } }
        B.pipes.push({ key: 'merge', title: 'ميزان مراجعة مشتق من القيود (لا يوجد ملف ميزان محمّل)', p: B.merged, raw: null });
        B.fin = run('القوائم المالية', () => A.financials(B.merged, { days: ST.pdays, vatPct: ST.vatPct }));
      }
    }
    const st = by('stmt')[0]; if (st) { const p = run('كشف الحساب', () => A.pqStatement(st.aoa)); if (p) { B.stmt = p; B.pipes.push({ key: 'stmt', title: 'كشف حساب العميل', p, raw: st.aoa, file: st.name }); B.cust = A.customerSummary(p.t); } }
    const cc = by('cc')[0]; if (cc) { const p = run('مراكز التكلفة', () => A.pqCostCenter(cc.aoa)); if (p) { B.cc = p; B.pipes.push({ key: 'cc', title: 'مراكز التكلفة (المشاريع)', p, raw: cc.aoa, file: cc.name }); B.proj = A.projectSummary(p.t); } }
    const cl = by('clients')[0]; if (cl) { const p = run('العملاء', () => A.pqClients(cl.aoa)); if (p) { B.clients = p; B.pipes.push({ key: 'clients', title: 'قائمة العملاء', p, raw: cl.aoa, file: cl.name }); } }
    const su = by('suppliers')[0]; if (su) { const p = run('الموردين', () => A.pqSuppliers(su.aoa)); if (p) { B.sup = p; B.pipes.push({ key: 'sup', title: 'قائمة الموردين', p, raw: su.aoa, file: su.name }); } }
    const sl = by('sales'); if (sl.length) {
      const seen = {}; const rows = []; let dup = 0, rep = 0;
      sl.forEach((f, i) => { const p = run('المبيعات ' + f.name, () => A.pqSales(f.aoa)); if (p) { if (!i) B.pipes.push({ key: 'sales', title: 'مبيعات البنود', p, raw: f.aoa, file: f.name }); const cnt = {}, mine = {}; p.t.rows.forEach(r => { const k = [r['Invoice Number'], r['Code Item'], r['الإجمالي'], r['Date']].join('|'); cnt[k] = (cnt[k] || 0) + 1; const kk = k + '#' + cnt[k]; if (cnt[k] > 1) rep++; if (seen[kk]) { dup++; return; } mine[kk] = 1; rows.push(r); }); Object.assign(seen, mine); } });
      B.sales = { rows, dup, rep, files: sl.length };
    }
    B.bad = { n: A.BAD.n, ex: A.BAD.ex.slice(), amb: Core.toNum.AMB.n, ambEx: Core.toNum.AMB.ex.slice() };
    ST.built = B;
    if (B.sales && B.sales.rows.length && !ST.vat.from) { const ds = B.sales.rows.map(r => r.Date).filter(Boolean).sort(); const y = (ds[ds.length - 1] || '').slice(0, 4); if (y) { ST.vat.from = y + '-01-01'; ST.vat.to = y + '-12-31'; } }
  }

  // ------------------------------------------------------------ helpers
  const T3 = (m, n) => m.t.rows.filter(r => r.posting && r['المستوى الثالث'] === n);
  const sumNet = rows => rows.reduce((a, r) => a + r.net, 0);
  function kpi(label, val, cls, sub) { return '<div class="kpi ' + (cls || '') + '"><small>' + label + '</small><div>' + val + '</div>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function bars(items, cls) { const mx = Math.max.apply(null, items.map(i => Math.abs(i[1])).concat([1])); return items.map(i => '<div class="bar"><span class="t" title="' + esc(i[0]) + '">' + esc(i[0]) + '</span><span class="f" style="width:' + Math.max(2, Math.abs(i[1]) / mx * 260) + 'px;' + (i[1] < 0 ? 'background:#c0392b' : '') + '"></span><em>' + fmt(i[1]) + '</em></div>').join(''); }
  function noData(what) { return '<div class="card">' + (what || 'حمّل ملفات من تبويب المحاسبة (الصفحة الرئيسية) أولًا.') + '</div>'; }
  const pct = x => x === null || x === undefined || !isFinite(x) ? '' : Number(x).toFixed(1) + '%';
  const need = (...ks) => ks.every(k => ST.built && ST.built[k]);

  // ------------------------------------------------------------ main view
  const SUBS = [['overview', 'الرئيسية والملفات'], ['steps', 'خطوات Power Query'], ['tb', 'تحليل ميزان المراجعة'], ['cls', 'الميزانية وقائمة الدخل المصنفة'], ['bs', 'الميزانية'], ['is', 'قائمة الدخل'], ['bva', 'الموازنة مقابل الفعلي'], ['ratios', 'النسب والتحليل'], ['dep', 'الإهلاك'], ['notes', 'الإيضاحات'], ['cust', 'العملاء'], ['sup', 'الموردون'], ['cc', 'تقرير مركز التكلفة'], ['proj', 'ربحية المشاريع'], ['sales', 'المبيعات'], ['pay', 'مدفوعات العملاء ↔ المشاريع'], ['tax', 'الضريبة والزكاة'], ['exp', 'تصدير Excel / PDF']];
  function view() {
    let h = '<div class="card"><div class="sub2">' + SUBS.map(s => '<button data-sub="' + s[0] + '" class="' + (ST.sub === s[0] ? 'on' : '') + '">' + s[1] + '</button>').join('') + '</div></div>';
    const f = { overview, steps, tb: tbview, cls, bs, is: isv, bva, ratios, dep, notes, cust, sup, cc: ccrep, proj, sales, pay, tax, exp }[ST.sub];
    h += reviewCards();
    return h + f();
  }
  function reviewCards() {
    const B = ST.built; if (!B || !ST.files.length) return ''; let h = '';
    if (B.derived) h += '<div class="card" style="border:2px solid #2563eb"><b>مصدر الميزان: مشتق من القيود</b> <span class="hint">لا يوجد ملف ميزان مراجعة محمّل، فجُمعت أرصدة الحسابات من سطور القيود وصُنّفت بشجرة دليل الحسابات. لو حمّلت ميزانًا من البرنامج سيُستخدم هو بدل الاشتقاق.</span></div>';
    if (B.bad && B.bad.n) h += '<div class="card" style="border:2px solid #c0392b"><b>⚠ ' + B.bad.n + ' خلية غير مقروءة كرقم</b> <span class="hint">(عُدّت صفرًا ولم تُدخل في الأرصدة). أمثلة: ' + B.bad.ex.map(esc).join(' ، ') + '. صحّح الملف أو تأكد أنها فعلًا خلايا نصية لا أرقام.</span></div>';
    if (B.bad && B.bad.amb) h += '<div class="card" style="border:2px solid #d9822b"><b>⚠ ' + B.bad.amb + ' رقم غامض</b> <span class="hint">مثل ' + B.bad.ambEx.map(esc).join(' ، ') + ': نقطة وبعدها ثلاث خانات قد تكون فاصل آلاف (1.234 = 1234) أو كسرًا. قُرئت كفاصل عشري. تأكد من تنسيق الأرقام في الملف.</span></div>';
    const cm = B.chartMap;
    if (cm) {
      const amb = cm.rows.filter(r => r.status !== 'auto');
      h += '<div class="card" style="border:2px solid ' + (cm.gate.ok ? '#15803d' : '#b45309') + '"><h3>تهيئة الدليل والبرنامج — فحص قبل التقارير</h3>' +
        '<div class="hint">البرنامج المتعرف عليه: <b>' + esc(cm.detection.programAr) + '</b> (ثقة ' + Math.round(cm.detection.confidence * 100) + '%: ' + esc(cm.detection.evidence.join('، ')) + '). التصنيف: طبيعة الحساب أولًا، ثم جوهر الاسم، ثم مخطط أكواد البرنامج. حسابات ' + cm.counts.all + ': تلقائي ' + cm.counts.auto + '، مراجعة ' + cm.counts.review + '، غير مصنف ' + cm.counts.unclassified + '، اكتمال التصنيف بالمبلغ ' + cm.completeness + '%. مدين ' + fmt(cm.totals.debit) + ' = دائن ' + fmt(cm.totals.credit) + ' (إجمالي قبل خصم مجمع الإهلاك).' + (cm.totals.contra ? ' مجمع الإهلاك الدائن ' + fmt(cm.totals.contra) + ' يُخصم من الأصول الثابتة، فيكون إجمالي ميزان المراجعة بعد الخصم مدين ' + fmt(cm.totals.debitNet) + ' = دائن ' + fmt(cm.totals.creditNet) + ' وهو نفس إجمالي ميزان البرنامج المصدر (دفترة بيخصم المجمع داخل الأصول الثابتة).' : '') + '</div>' +
        cm.gate.blockers.map(w => '<div style="color:#b91c1c;font-weight:700">⛔ ' + esc(w) + '</div>').join('') +
        cm.gate.warnings.map(w => '<div style="color:#b45309;font-weight:700">' + esc(w) + '</div>').join('') +
        (window.ChartMap ? (() => { const at = ChartMap.acceptanceTest({ coa: cm.rows, mapping: cm, journalsOptional: true }); return '<div class="hint"><b>اختبار قبول الربط (أي API محاسبي: دفترة/Zoho/CRM/غيره):</b> ' + at.checks.map(c => (c.ok ? '✅ ' : '⛔ ') + esc(c.name) + (c.detail ? ' (' + esc(c.detail) + ')' : '')).join(' | ') + '</div>'; })() : '') +
        (cm.gate.ok ? '<div style="color:#15803d;font-weight:700">✅ الدليل متوازن ومصنف: التقارير جاهزة للاعتماد من ناحية التهيئة.</div>' : '') +
        (B.chartWizard ? '<div class="hint" style="font-weight:700">معالج تهيئة الدليل: ' + B.chartWizard.steps.map(st => st.n + '. ' + esc(st.title)).join(' ← ') + '</div><div class="hint">' + B.chartWizard.steps.map(st => esc(st.detail)).join(' | ') + '. مثال: دليل قيود مختلف عن دفترة، فالأداة تقرأ دليل قيود الأول وتربط أكواده هنا بالتصنيف والكود المستهدف اللي تختاره، والدليل يبقى مظبوط قبل التقارير.</div>' : '') +
        '<details' + (amb.length ? ' open' : '') + '><summary><b>ربط أكواد الدليل (' + cm.rows.length + ' حساب) — عدّل التصنيف والكود المستهدف</b></summary><div class="tbl"><table><thead><tr><th>كود البرنامج</th><th>الحساب</th><th>الطبيعة</th><th>السبب / الثقة</th><th>التصنيف</th><th>الكود المستهدف</th></tr></thead><tbody>' + cm.rows.slice(0, 300).map(r => '<tr><td>' + esc(r.code) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.type || '—') + '</td><td>' + esc(r.reason) + ' (' + Math.round(r.confidence * 100) + '%)</td><td><select data-cm="' + esc(r.code || r.name) + '"><option value="">— اختر —</option>' + A.L2_CATS.map(c => '<option value="' + esc(c) + '"' + (c === r.cat ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></td><td><input data-cmt="' + esc(r.code || r.name) + '" value="' + esc(r.targetCode || '') + '" style="width:90px" dir="ltr"></td></tr>').join('') + '</tbody></table></div>' +
        (B.chartWizard ? '<b>معاينة الأثر قبل الاعتماد (إجمالي كل تصنيف)</b>' + tbl(['التصنيف', 'حسابات', 'مدين', 'دائن', 'الصافي'], B.chartWizard.preview.map(x => [x.cat, x.n, R2(x.debit), R2(x.credit), R2(x.net)]), { num: [1, 2, 3, 4] }) : '') +
        '<button class="b" id="cm-ai">🤖 اقتراح الذكاء الاصطناعي للغامض</button> <button class="b g" id="cm-ok">اعتماد وحفظ ربط هذه الشركة</button><div class="hint">اقتراح الذكاء الاصطناعي (بمفتاحك، ويرسل له الحسابات الغامضة فقط) لا يُطبق وحده: يملأ القوائم للمراجعة، ولا يُحفظ إلا بضغطك «اعتماد». الربط المعتمد (تصنيف + كود مستهدف) يُحفظ لهذه الشركة في متصفحك ويُستخدم تلقائيًا في كل سحب/رفع بعد كده.</div><div id="cm-ai-out"></div></details>' + '</div>';
    }
    const nm = B.merged && B.merged.named ? B.merged.named : [];
    if (nm.length) {
      h += '<div class="card" style="border:2px solid #d9822b"><h3>مراجعة تصنيف الحسابات (' + nm.length + ')</h3><div class="hint">هذه الحسابات صُنّفت بالاسم أو بخلاف كودها، وقد لا تطابق دليل حساباتك. راجع كل صف ثم اضغط «اعتمد». القوائم المالية تبقى بتنبيه حتى تعتمد.</div>' +
        '<div class="tbl"><table><thead><tr><th>الكود</th><th>الحساب</th><th>سبب التصنيف</th><th>التصنيف</th></tr></thead><tbody>' + nm.map(r => '<tr><td>' + esc(r.code) + '</td><td>' + esc(r.name) + '</td><td>' + (r.src === 'conflict' ? 'الاسم يخالف الكود' : 'بالاسم فقط') + '</td><td><select data-n="' + esc(r.key) + '">' + A.L2_CATS.map(c => '<option value="' + esc(c) + '"' + (c === r.cat ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></td></tr>').join('') + '</tbody></table></div>' +
        '<button class="b" id="named-ok">اعتمد التصنيفات الحالية</button></div>';
    }
    return h;
  }
  function drop() {
    if (ST.files.length && !(window.__dropForce)) return '<div class="card"><b>✓ ' + ST.files.length + ' ملف محمّل (من الرفع أو من ' + progLabel() + ').</b> <span class="hint">أي تقرير ينقصه جزء من البيانات يوضح ذلك أدناه. للمزيد: ارفع ملفات من شريط البيانات بالأعلى أو اسحب من ' + progLabel() + '.</span></div>';
    return '<div class="card"><h3>ارفع تقارير برنامجك المحاسبي (كلها مرة واحدة)</h3><div class="drop" id="adrop">اسحب هنا ملفات CSV / XLS التي صدّرتها من البرنامج: دليل الحسابات، ميزان المراجعة، العملاء، الموردين، كشف حساب العميل، مراكز التكلفة، مبيعات البنود.<br>ولو عندك ملف Excel فيه Power Query ارفعه أيضًا، وسأقرأ خطواتك وأعرضها.<input type="file" id="afi" multiple accept=".csv,.xls,.xlsx,.xlsm,.txt" style="display:none"></div><div class="hint">كل شيء يُعالج داخل المتصفح. لا يُرفع أي ملف لأي مكان. الأداة تتعرف على نوع كل تقرير من عناوين أعمدته، ويمكنك تغيير النوع يدويًا.</div></div>';
  }
  function overview() {
    let h = drop(); const B = ST.built;
    if (ST.files.length) {
      h += '<div class="card"><h3>الملفات المقروءة</h3>' + tbl(['الملف', 'عدد الصفوف الخام', 'النوع المكتشف'], ST.files.map((f, i) => [f.name, String(f.aoa.length), '__SEL' + i]), { limit: 50 }).replace(/__SEL(\d+)/g, (m, i) => '<select data-k="' + i + '">' + KIND_OPTS.map(o => '<option value="' + o[0] + '"' + (ST.files[i].kind === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>') + '</div>';
    }
    if (ST.mq) h += '<div class="card"><h3>Power Query في ملفك: ' + esc(ST.mq.file) + '</h3><div class="hint">' + ST.mq.queries.length + ' استعلام: ' + ST.mq.queries.map(q => esc(q.name) + ' (' + q.steps.length + ' خطوة)').join(' ، ') + '. تفاصيل كل استعلام ومقارنته بخطوات الأداة في تبويب «خطوات Power Query».</div></div>';
    if (!B) return h;
    if (B.err.length) h += '<div class="card"><b>تنبيهات:</b><br>' + B.err.map(esc).join('<br>') + '</div>';
    if (B.fin) {
      const F = B.fin; const chk = Math.abs(F.tot.assets - (F.tot.liab + F.tot.equityBook + F.net)) < 1;
      h += '<div class="kpis">' + kpi('الإيرادات', fmt(F.revenue)) + kpi('مجمل الربح', fmt(F.gross), F.gross >= 0 ? 'ok' : 'bad') + kpi('صافي الربح', fmt(F.net), F.net >= 0 ? 'ok' : 'bad') + kpi('إجمالي الأصول', fmt(F.tot.assets)) + kpi('إجمالي الخصوم', fmt(F.tot.liab)) + kpi('حقوق الملكية (قبل الربح)', fmt(F.tot.equityBook)) + kpi('معادلة الميزانية', chk ? 'متوازنة' : 'غير متوازنة', chk ? 'ok' : 'bad') + '</div>';
      h += '<div class="card"><h3>فحوصات التطابق</h3>' + tbl(['الفحص', 'القيمة الأولى', 'القيمة الثانية', 'الفرق', 'النتيجة'], checks(B), { num: [1, 2, 3] }) + (checks(B).some(r => r[4] === 'يحتاج مراجعة') ? '<div class="hint" style="color:#b45309">⚠ يوجد فحص غير مطابق. الأسباب المحتملة: (1) الميزان فيه حسابات رئيسية وفرعية معًا، والأداة تعتبر الحساب الأب هو الذي يبدأ كوده بكود حساب آخر أطول منه. ارفع دليل الحسابات لتحديد الفرعي بدقة. (2) ملف ميزان بنوع مختلف (حركة بدل أرصدة). (3) حسابات بدون كود. غيّر نوع الملف من القائمة أعلاه إن كان الاكتشاف غلط.</div>' : '') + (B.tbP && B.merged && B.merged.hierarchy ? '<div class="hint">قراءة الشجرة: بدون دليل حسابات، حددنا الحسابات الأب من تسلسل الأكواد (' + B.merged.hierarchy.parents + ' حساب أب و ' + B.merged.hierarchy.leaves + ' حساب فرعي). لا يتم جمع الأب مع أبنائه.</div>' : '') + '</div>';
    }
    return h;
  }
  function checks(B) {
    const rows = []; const add = (n, a, b) => { const d = R2(a - b); rows.push([n, R2(a), R2(b), d, Math.abs(d) < 1 ? 'مطابق' : 'يحتاج مراجعة']); };
    if (B.fin) {
      B.fin.check.parents.forEach(p => { if (p.exists === false) rows.push(['إجمالي حساب ' + p.code + ' (' + p.name + '): مجموع الحسابات الفرعية (لا يوجد حساب أب فعلي بالكود ' + p.code + ' في الميزان)', R2(p.posting), R2(p.posting), 0, 'غير منطبق — الإجمالي من الفرعية']); else add('إجمالي حساب ' + p.code + ' (' + p.name + '): الأب مقابل مجموع الحسابات الفرعية', p.parent, p.posting); });
      add('الأصول = الخصوم + حقوق الملكية + صافي الربح', B.fin.tot.assets, B.fin.tot.liab + B.fin.tot.equityBook + B.fin.net);
      if (B.cust) add('أرصدة العملاء: كشوف الحساب مقابل ميزان المراجعة', B.cust.reduce((a, c) => a + c.balance, 0), sumNet(T3(B.merged, 'العملاء')));
    }
    if (B.cc && B.fin) { const pr = B.proj.reduce((a, p) => a + p.sales, 0); add('مبيعات المشاريع (مراكز التكلفة) مقابل إيرادات المبيعات في الميزان', pr, B.fin.revenue); }
    if (B.sales && B.cust) add('مبيعات البنود (شامل الضريبة) مقابل مدين فواتير العملاء', B.sales.rows.filter(r => r['نوع'] === 'فاتورة').reduce((a, r) => a + r['الإجمالي'], 0), B.stmt.t.rows.filter(r => r['بند فاتورة اسم فقط']).reduce((a, r) => a + r['مدين'], 0));
    if (B.sales && B.sales.dup) rows.push(['ملفات مبيعات متكررة', B.sales.files, B.sales.dup, '', 'تم حذف ' + B.sales.dup + ' سطر مكرر بين الملفات']);
    return rows;
  }

  // ------------------------------------------------------------ Power Query steps
  function steps() {
    const B = ST.built; let h = drop(); if (!B || !B.pipes.length) return h + noData('ارفع الملفات لتظهر خطوات التحويل.');
    h += '<div class="card"><h3>كيف تحوّل الأداة كل تقرير (قبل ← بعد)</h3><div class="hint">لكل تقرير: الشكل الخام كما صدّره البرنامج، ثم الخطوات المطبقة (مثل لوحة Applied Steps في Power Query) بنفس منطق ملفك، ثم الجدول النهائي. اضغط على أي خطوة لترى صيغة M وشكل البيانات عندها.</div></div>';
    B.pipes.forEach(pp => {
      const p = pp.p, sel = ST.step[pp.key] === undefined ? p.steps.length - 1 : ST.step[pp.key], s = p.steps[sel];
      h += '<div class="card"><h3>' + esc(pp.title) + (pp.file ? ' <small style="font-weight:normal;color:#68728c">(' + esc(pp.file) + ')</small>' : '') + '</h3>';
      if (pp.raw) h += '<b>قبل (الملف الخام، أول 6 سطور من ' + pp.raw.length + ')</b>' + tbl(pp.raw[0].map((_, i) => 'عمود ' + (i + 1)), pp.raw.slice(0, 6).map(r => r.map(x => typeof x === 'number' ? x : String(x).slice(0, 40))), { limit: 6 });
      h += '<div class="grid2" style="margin-top:8px"><div><b>الخطوات المطبقة</b><div class="steps">' + p.steps.map((x, i) => '<button class="stp ' + (i === sel ? 'on' : '') + '" data-pk="' + pp.key + '" data-si="' + i + '"><i>' + (i + 1) + '</i> ' + esc(x.label) + '<em>' + (x.before !== undefined && x.before !== x.rows ? x.before + ' ← ' : '') + x.rows + ' صف</em></button>').join('') + '</div></div>' +
        '<div><b>الخطوة ' + (sel + 1) + ': ' + esc(s.label) + '</b><pre>' + esc(s.m) + '</pre>' + (s.preview && s.preview.length ? tbl(s.cols, s.preview, { limit: 5 }) : '<div class="hint">الجدول عند هذه الخطوة: ' + s.rows + ' صف × ' + s.cols.length + ' عمود.</div>') + '</div></div>';
      h += '<b>بعد (الجدول النهائي، ' + p.t.rows.length + ' صف)</b>' + tbl(p.t.cols.filter(c => c !== 'posting' && c !== 'net' && c !== '_key'), p.t.rows.slice(0, 8).map(r => p.t.cols.filter(c => c !== 'posting' && c !== 'net' && c !== '_key').map(c => r[c])), { limit: 8 }) + '</div>';
    });
    if (ST.mq) {
      h += '<div class="card"><h3>خطواتك الأصلية داخل ' + esc(ST.mq.file) + ' (Power Query)</h3><div class="hint">هذه الاستعلامات كما كتبتها أنت. الأداة تعيد نفس المنطق على أي ملفات جديدة بنفس الشكل.</div>' +
        ST.mq.queries.map(q => '<details><summary><b>' + esc(q.name) + '</b> — ' + q.steps.length + ' خطوة</summary><div class="steps">' + q.steps.map((x, i) => '<div class="qs"><i>' + (i + 1) + '</i><b>' + esc(x.name) + '</b><code>' + esc(x.m.slice(0, 600)) + '</code></div>').join('') + '</div></details>').join('') + '</div>';
    }
    return h;
  }

  // ------------------------------------------------------------ trial balance analysis
  function tbview() {
    const B = ST.built; if (!need('merged')) return drop() + noData();
    const rows = B.merged.t.rows.filter(r => r.posting && r['Yes / No'] === 'Yes');
    const l2 = {}; rows.forEach(r => { const k = (r['المستوى الأول'] || 'غير مصنف') + '|' + (r['المستوى الثاني'] || 'غير مصنف'); const o = l2[k] || (l2[k] = { a: r['المستوى الأول'] || 'غير مصنف', b: r['المستوى الثاني'] || 'غير مصنف', d: 0, c: 0, n: 0 }); o.d += r['مدين (SAR)']; o.c += r['دائن (SAR)']; o.n++; });
    let h = '<div class="card"><h3>ملخص الميزان حسب التصنيف</h3>' + tbl(['المستوى الأول', 'المستوى الثاني', 'عدد الحسابات', 'مدين', 'دائن', 'الصافي'], Object.values(l2).sort((x, y) => x.a < y.a ? -1 : 1).map(o => [o.a, o.b, o.n, R2(o.d), R2(o.c), R2(o.d - o.c)]), { num: [2, 3, 4, 5] }) +
      '<div class="hint">إجمالي المدين ' + fmt(rows.reduce((a, r) => a + r['مدين (SAR)'], 0)) + ' ، إجمالي الدائن ' + fmt(rows.reduce((a, r) => a + r['دائن (SAR)'], 0)) + '. (حسابات فرعية بها حركة فقط)</div></div>';
    const un = B.merged.t.rows.filter(r => r.posting && r['Yes / No'] === 'Yes' && !r['المستوى الثاني']);
    if (un.length) h += '<div class="card"><h3>حسابات غير مصنفة (' + un.length + ')</h3><div class="hint">اختر التصنيف لكل حساب ثم تُعاد القوائم تلقائيًا.</div>' + tbl(['الكود', 'الحساب', 'الصافي', 'التصنيف'], un.map(r => [r['كود الحساب'], r['اسم الحساب'], R2(r.net), '__U' + (r._key || r['كود الحساب'])]), { num: [2] }).replace(/__U([^<]+)/g, (m, k) => '<select data-u="' + esc(k) + '"><option value="">—</option>' + A.L2_CATS.map(c => '<option value="' + esc(c) + '">' + c + '</option>').join('') + '</select>') + '</div>';
    h += '<div class="card"><h3>كل الحسابات الفرعية التي بها رصيد</h3>' + tbl(['الكود', 'الحساب', 'المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'مدين', 'دائن'], rows.map(r => [r['كود الحساب'], r['اسم الحساب'], r['المستوى الأول'], r['المستوى الثاني'], r['المستوى الثالث'], r['مدين (SAR)'], r['دائن (SAR)']]), { num: [5, 6], limit: 500 }) + '</div>';
    return h;
  }

  // ------------------------------------------------------------ statements
  const ACCDEP_UI = /مجمع\s*(ال)?(إهلاك|اهلاك)|(إهلاك|اهلاك|استهلاك)\s*(متراكم|مجمع)|accum\.?\s*(ulated)?\s*(depreciation|amorti[sz]ation)|allowance for (doubtful|bad)|مخصص (ال)?ديون (الم)?مشكوك/i;
  const NOTE_OF = t => /ثابتة|ممتلكات/.test(t) ? '٧' : /متداولة/.test(t) && /أصول/.test(t) ? '٤–٦' : /خصوم متداولة/.test(t) ? '٩–١٠' : /حقوق/.test(t) ? '١١' : '';
  const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  if (!window.__rhNoteClick) { window.__rhNoteClick = 1; document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('.rh-note-link'); if (!a) return; const id = (a.getAttribute('href') || '').replace(/^#/, ''); const el = id && document.getElementById(id); e.preventDefault(); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.remove('rh-note-hit'); void el.offsetWidth; el.classList.add('rh-note-hit'); setTimeout(() => el.classList.remove('rh-note-hit'), 2600); try { history.replaceState(null, '', '#' + id); } catch (x) { } }); }
  const noteLink = note => String(note || '').split('–').filter(Boolean).map(x => { const n = x.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); return '<a class="rh-note-link" href="#rh-note-' + n + '" title="افتح إيضاح ' + esc(x.trim()) + '">' + esc(x.trim()) + '</a>'; }).join('–');
  function noteOfItem(i, title) { const c = String(i.code || ''), n = String(i.name || ''), t = String(title || ''), ty = String(i.type || '').toLowerCase();
    if (ACCDEP_UI.test(n) || /^11/.test(c) || /ثابتة|ممتلكات/.test(t)) return '٧';
    if (/^120[12]/.test(c) || /صندوق|بنك|مصرف|نقد|خزين|\bbank\b|\bcash\b/i.test(n)) return '٤';
    if (/^12041/.test(c) || /عملاء|عميل|ذمم مدينة|مدينون|receivable|customer/i.test(n)) return '٥';
    if (/^(1203|1213)/.test(c) || /مخزون|بضاع|أعمال تحت التنفيذ|inventory|stock/i.test(n)) return '٦';
    if (/^1212/.test(c) || /جاري الشريك|طرف ذو علاقة|أطراف ذات علاقة/.test(n)) return '٨';
    if (/^215/.test(c) || /قيمة مضافة|ضريبة.*مستحقة/.test(n)) return '١٠';
    if (/^2211/.test(c) || /مورد|دائنون|ذمم دائنة/.test(n)) return '٩';
    if (/حقوق|رأس المال|احتياطي|أرباح مرحلة/.test(t + n)) return '١١';
    if (/خصوم/.test(t)) return '٩';
    if (/أصول متداولة/.test(t)) return '٥';
    return NOTE_OF(t); }
  // IAS 1 face presentation: material line items aggregated by nature/parent category
  // (cash, trade receivables, inventory, trade payables, current liabilities, equity...).
  // Leaf accounts are NOT listed on the face; they live in the numbered note and in the
  // drill-down rows hidden under each category total (click the category to expand).
  let __bsGrp = 0;
  function bsCategory(i, title) {
    const c = String(i.code || ''), n = String(i.name || ''), t = String(title || ''), ty = String(i.type || '').toLowerCase();
    if (/حقوق/.test(t)) {
      if (/رأس المال|راس المال/.test(n) && !/غير مسدد/.test(n)) return ['رأس المال', '١١'];
      if (/احتياطي/.test(n)) return ['الاحتياطيات', '١١'];
      if (/مرحلة|محتجزة|مبقاة/.test(n)) return ['الأرباح المرحلة', '١١'];
      if (/جاري/.test(n)) return ['جاري الشركاء', '٨'];
      return ['بنود حقوق ملكية أخرى', '١١'];
    }
    if (/خصوم/.test(t)) {
      if (/^215/.test(c) || /قيمة مضافة|\bvat\b|value added/i.test(n)) return ['ضريبة القيمة المضافة المستحقة', '١٠'];
      if (/دفعات مقدمة|مقدم.*عميل|إيرادات مؤجلة|عقود.*التزام/.test(n)) return ['دفعات مقدمة من العملاء وإيرادات مؤجلة', '٩'];
      if (/قرض|تمويل|مرابحة|تسهيلات|أوراق دفع/.test(n)) return ['قروض وتمويلات', '٩'];
      if (/مخصص/.test(n)) return ['المخصصات', '٩'];
      if (/مستحق|رواتب|أجور|زكاة|ضريبة دخل/.test(n)) return ['مصروفات والتزامات مستحقة', '٩'];
      if (ty === 'liability_payable' || /^2211/.test(c) || /مورد|دائنون|ذمم دائنة|payable|supplier|vendor/i.test(n)) return ['الذمم الدائنة التجارية (الموردون)', '٩'];
      if (/جاري/.test(n)) return ['جاري الشركاء وأطراف ذات علاقة', '٨'];
      return [/غير متداولة|طويلة/.test(t) ? 'التزامات غير متداولة أخرى' : 'ذمم والتزامات متداولة أخرى', '٩'];
    }
    if (ty === 'asset_cash' || /^120[12]/.test(c) || /صندوق|بنك|مصرف|نقد|خزين|\bbank\b|\bcash\b/i.test(n)) return ['النقدية وما في حكمها', '٤'];
    if (ty === 'asset_receivable' || /^12041/.test(c) || /عملاء|عميل|ذمم مدينة|مدينون|receivable|customer/i.test(n)) return ['الذمم المدينة التجارية (العملاء)', '٥'];
    if (/^(1203|1213)/.test(c) || /مخزون|بضاع|أعمال تحت التنفيذ|inventory|stock|work in progress|\bwip\b/i.test(n)) return ['المخزون وأعمال تحت التنفيذ', '٦'];
    if (/^1212/.test(c) || /جاري الشريك|جاري الشركاء|طرف ذو علاقة|أطراف ذات علاقة|partner current|related part/i.test(n)) return ['جاري الشركاء وأطراف ذات علاقة', '٨'];
    if (/مقدم|عهد|سلف|تأمينات/.test(n)) return ['مدفوعات مقدمة وعهد وذمم أخرى', '٥'];
    return ['أصول متداولة أخرى', '٥'];
  }
  function sectHTML(sec, sign) {
    const groups = [], byKey = {};
    (sec.items || []).forEach(i => { const cat = bsCategory(i, sec.title); const g = byKey[cat[0]] || (byKey[cat[0]] = { name: cat[0], note: cat[1], items: [], total: 0 }); g.items.push(i); g.total = R2(g.total + i.v); if (!groups.includes(g)) groups.push(g); });
    let h = '<tr class="hd"><td colspan="4">' + esc(sec.title) + '</td></tr>';
    groups.forEach(g => { const id = 'rh-bs-g' + (++__bsGrp);
      h += '<tr class="rh-bs-cat"><td class="c"><button type="button" class="rh-bs-toggle" data-bs-toggle="' + id + '" aria-expanded="false" title="افتح تفاصيل الحسابات الفرعية">▸</button></td><td><button type="button" class="rh-bs-catname" data-bs-toggle="' + id + '">' + esc(g.name) + '</button> <span class="hint">(' + g.items.length + ' حساب)</span></td><td class="c">' + noteLink(g.note) + '</td><td class="n">' + fmt(g.total) + '</td></tr>';
      g.items.forEach(i => { h += '<tr class="rh-bs-detail" data-bs-group="' + id + '" hidden><td class="c">' + esc(i.code) + '</td><td class="rh-bs-leaf">' + esc(i.name) + '</td><td class="c">' + noteLink(noteOfItem(i, sec.title)) + '</td><td class="n">' + fmt(i.v) + '</td></tr>'; }); });
    return h + '<tr class="tot"><td></td><td>إجمالي ' + esc(sec.title) + '</td><td></td><td class="n">' + fmt(sec.total) + '</td></tr>';
  }
  if (!window.__rhBsToggle) { window.__rhBsToggle = 1; document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-bs-toggle]'); if (!b) return; const id = b.getAttribute('data-bs-toggle'); const rows = document.querySelectorAll('[data-bs-group="' + id + '"]'); const open = rows.length && rows[0].hidden; rows.forEach(r => { r.hidden = !open; }); document.querySelectorAll('[data-bs-toggle="' + id + '"]').forEach(x => { x.setAttribute('aria-expanded', open ? 'true' : 'false'); if (x.classList.contains('rh-bs-toggle')) x.textContent = open ? '▾' : '▸'; }); }); }
  function fixedNetHTML(sec) {
    // IAS 16: PPE on the face at net book value; cost + accumulated depreciation in note 7 only.
    const cost = sec.items.filter(i => !ACCDEP_UI.test(i.name)).reduce((a, i) => a + i.v, 0);
    const acc = -sec.items.filter(i => ACCDEP_UI.test(i.name)).reduce((a, i) => a + i.v, 0);
    return '<tr class="grp"><td colspan="4">الأصول غير المتداولة</td></tr>' +
      '<tr><td></td><td>الممتلكات والآلات والمعدات (صافي)</td><td class="c">' + noteLink('٧') + '</td><td class="n">' + fmt(sec.total) + '</td></tr>' +
      '<tr class="tot"><td></td><td>إجمالي الأصول غير المتداولة</td><td></td><td class="n">' + fmt(sec.total) + '</td></tr>' +
      '<tr><td colspan="4" class="hint">التكلفة ' + fmt(cost) + ' − مجمع الإهلاك ' + fmt(acc) + ' = الصافي ' + fmt(sec.total) + ' (التفصيل في إيضاح ٧؛ مجمع الإهلاك لا يظهر بندًا مستقلًا في صلب الميزانية ولا ضمن الخصوم).</td></tr>';
  }
  function bsHTML(F) {
    const b = F.bs, cur = F.net, eqT = b.equity.total + cur;
    return '<div class="hint">العرض وفق IAS 1: بنود مجمعة حسب طبيعتها في صلب القائمة (نقدية، عملاء، مخزون، موردون، خصوم متداولة، حقوق ملكية) ولا تُسرد الحسابات الفرعية في الصلب؛ تفصيل كل بند في إيضاحه المرقم، واضغط اسم البند أو السهم لفتح حساباته الفرعية هنا. الأصول الثابتة بالصافي وفق IAS 16.</div>' +
      '<div class="fs"><table><thead><tr><th>الكود</th><th>البند</th><th>إيضاح</th><th>المبلغ (ريال)</th></tr></thead><tbody>' + '<tr class="hd"><td colspan="4">الأصول</td></tr>' + fixedNetHTML(b.assetsFixed) + sectHTML(b.assetsCurrent) + (b.assetsOther && b.assetsOther.items.length ? sectHTML(b.assetsOther) : '') + '<tr class="tot big"><td></td><td>إجمالي الأصول</td><td></td><td class="n">' + fmt(F.tot.assets) + '</td></tr>' +
      '<tr class="hd"><td colspan="4">الخصوم وحقوق الملكية</td></tr>' + sectHTML(b.liabCurrent) + sectHTML(b.liabLong) + (b.liabOther && b.liabOther.items.length ? sectHTML(b.liabOther) : '') + sectHTML(b.equity) + '<tr><td></td><td>صافي ربح (خسارة) الفترة</td><td class="c">' + noteLink('١١') + '</td><td class="n">' + fmt(cur) + '</td></tr><tr class="tot"><td></td><td>إجمالي حقوق الملكية</td><td></td><td class="n">' + fmt(eqT) + '</td></tr>' +
      '<tr class="tot big"><td></td><td>إجمالي الخصوم وحقوق الملكية</td><td></td><td class="n">' + fmt(F.tot.liab + eqT) + '</td></tr></tbody></table></div>';
  }
  function isHTML(F) {
    const line = (n, v, c, note) => '<tr class="' + (c || '') + '"><td></td><td>' + n + '</td><td class="c">' + noteLink(note) + '</td><td class="n">' + fmt(v) + '</td></tr>';
    const items = (sec, note) => ''; // IAS 1: totals on the face; full expense/revenue detail in notes 12-14
    const U = F.unclassified || { exp: 0, rev: 0, rows: [] };
    const op = F.opProfit !== undefined ? F.opProfit : F.gross - F.adminExp - F.dep - F.sellExp - (F.operatingExp || 0) - U.exp;
    const warn = U.rows && U.rows.length ? '<tr><td></td><td colspan="3" style="color:#b45309">⚠️ حسابات أخرى/غير مصنفة (' + U.rows.map(r => esc(r.code + ' ' + r.name)).slice(0, 5).join('، ') + ') ظاهرة في أقسام «أخرى/غير مصنفة» وداخلة في صافي الربح، لا محذوفة ولا صفر كاذب. راجع تصنيفها.</td></tr>' : '';
    return '<div class="fs"><table><thead><tr><th></th><th>البند</th><th>إيضاح</th><th>المبلغ (ريال)</th></tr></thead><tbody>'
      + items(F.items.sales || F.items.rev, '١٢') + line('إجمالي إيرادات المبيعات', F.revenue, 'tot', '١٢')
      + items(F.items.cogs, '١٣') + line('إجمالي تكلفة المبيعات', F.cogs, 'tot', '١٣')
      + line('مجمل الربح (المبيعات - التكلفة)', F.gross, 'tot big')
      + '<tr class="hd"><td colspan="4">المصروفات التشغيلية</td></tr>'
      + line('مصروفات إدارية وعمومية', F.adminExp, '', '١٤') + line('مصروفات بيعية وتسويقية', F.sellExp, '', '١٤') + line('مصروفات الإهلاك', F.dep, '', '٧')
      + (Math.abs(F.operatingExp || 0) > 0.005 ? line('مصروفات تشغيلية أخرى', F.operatingExp) : '')
      + (Math.abs(U.exp) > 0.005 ? line('مصروفات غير مصنفة', U.exp) : '')
      + line(op >= 0 ? 'الربح من التشغيل' : 'الخسارة من التشغيل', op, 'tot big')
      + (Math.abs(F.finC) > 0.005 ? line('(-) تكاليف التمويل', -F.finC) : '')
      + (Math.abs(F.otherExpOnly || 0) > 0.005 ? line('(-) مصروفات أخرى/غير مصنفة', -(F.otherExpOnly || 0)) : '')
      + items(F.items.otherRev, '١٢') + line('(+) إيرادات أخرى' + (Math.abs(U.rev) > 0.005 ? ' (تشمل غير مصنفة ' + fmt(U.rev) + ')' : ''), F.otherRev + U.rev, 'tot')
      + line(F.net >= 0 ? 'صافي الربح' : 'صافي الخسارة', F.net, 'tot big') + warn + '</tbody></table></div>';
  }
  function bs() { if (!need('fin')) return drop() + noData(); const F = ST.built.fin; return '<div class="card"><h3>قائمة المركز المالي (الميزانية العمومية)</h3>' + coHead() + (F.dblPL ? '<div class="card" style="border:2px solid #b45309">⚠ <b>حقوق الملكية قد تشمل الربح مرتين:</b> في الميزان حساب أرباح العام (' + fmt(R2(F.eqCurPL)) + ') وفي نفس الوقت حسابات إيرادات ومصروفات حية، وصافي ربح الفترة (' + fmt(R2(F.net)) + ') يُضاف لحقوق الملكية في هذه القائمة. إن كان حساب أرباح العام يمثل نفس الربح فإجمالي حقوق الملكية هنا مبالغ فيه بمقدار ذلك الحساب. راجع قبل الاعتماد.</div>' : '') + bsHTML(F) + notesSectionHTML() + '<div class="hint">مبنية من الحسابات الفرعية في ميزان المراجعة وتصنيفات ملفك (المستوى الأول والثاني). صافي ربح الفترة يُضاف لحقوق الملكية لأن الميزان لم يُقفل.</div></div>' + '<div class="card"><h3>توزيع الأصول والخصوم</h3>' + bars(F.bs.assetsFixed.items.concat(F.bs.assetsCurrent.items).filter(i => Math.abs(i.v) > 1).sort((a, b) => b.v - a.v).slice(0, 10).map(i => [i.name, i.v])) + '</div>'; }
  function isv() { if (!need('fin')) return drop() + noData(); const F = ST.built.fin; return '<div class="card"><h3>قائمة الدخل</h3>' + coHead() + isHTML(F) + notesSectionHTML() + '</div><div class="card"><h3>أعلى المصروفات</h3>' + bars(F.items.exp.items.concat(F.items.cogs.items).sort((a, b) => b.v - a.v).slice(0, 10).map(i => [i.name, i.v])) + '</div>'; }
  function coHead() { return '<div class="row"><label>اسم الشركة<input type="text" id="coName" value="' + esc(ST.co.name) + '"></label><label>الفترة / السنة المالية<input type="text" id="coPeriod" value="' + esc(ST.co.period) + '" placeholder="مثال: من 1/1/2026 إلى 31/12/2026"></label><label>الرقم الضريبي<input type="text" id="coVat" value="' + esc(ST.co.vat) + '"></label></div>'; }
  // ---- classified statements built by this tool from the trial balance (side by side with Daftra's own totals)
  const ONC = /استثمار|شهرة|غير ملموس|وديعة|ودائع|تأمينات مستردة|مصروفات مؤجلة|تأسيس|طويلة الأجل|برمجيات|علامة تجارية/;
  function dnum(v) { const t = String(v).replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632).replace(/[,\s\u066c]/g, '').replace(/\u066b/g, '.'); return t === '' ? NaN : +t; }

  const normCode = c => String(c === null || c === undefined ? '' : c).replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632).trim().replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
  function parseRepDs(ds) {
    if (!ds || !ds.headers) return null;
    const hx = res => ds.headers.findIndex(h => res.some(re => re.test(String(h).trim())));
    const iS = hx([/^القسم$/, /section|group/i]), iC = hx([/^الكود$/, /^كود الحساب$/, /^code$/i, /account_?code/i]), iN = hx([/^الاسم$/, /^اسم الحساب$/, /^name$/i, /account_?name/i]), iL = hx([/^المستوى$/, /^level$/i]);
    const iV = hx([/^القيمة$/, /^المبلغ$/, /^الرصيد$/, /^value$/i, /^amount$/i, /^balance$/i, /^total$/i, /القيمة|المبلغ/]);
    const iDr = hx([/^مدين$/, /^debit$/i]), iCr = hx([/^دائن$/, /^credit$/i]);
    if (iN < 0 || (iV < 0 && iDr < 0 && iCr < 0)) return null;
    const rows = ds.rows.map(r => {
      const code = normCode(iC >= 0 ? r[iC] : '');
      let v = iV >= 0 ? dnum(r[iV]) : NaN;
      const dr = iDr >= 0 ? dnum(r[iDr]) || 0 : 0, cr = iCr >= 0 ? dnum(r[iCr]) || 0 : 0;
      if ((isNaN(v) || v === 0) && (dr || cr)) v = /^[234]/.test(code) ? cr - dr : dr - cr; // credit-nature codes 2/3/4 positive
      return { sec: iS >= 0 ? String(r[iS] || '') : '', code, name: String(r[iN] || ''), lvl: iL >= 0 ? (+r[iL] || 0) : 0, v };
    }).filter(r => r.name || r.code);
    const nz = rows.reduce((a, r) => a + (isNaN(r.v) ? 0 : Math.abs(r.v)), 0);
    return { rows, nz, name: ds.name };
  }
  function dafSet(re) {
    // BUG FIX: yearly files (daftra-bsr-2024.csv) restored from IndexedDB sort BEFORE the
    // cumulative daftra-bsr.csv, and a pre-trading year is all zeros -> comparison showed
    // Daftra 0.00 everywhere. Prefer the cumulative file, then latest year, then most non-zero.
    const cands = (H().S.ds || []).filter(d => re.test(d.name || '')).map(ds => ({ ds, p: parseRepDs(ds) })).filter(x => x.p && x.p.rows.length);
    if (!cands.length) return null;
    const score = x => { const n = x.ds.name || ''; const yr = +(n.match(/-(20\d\d)\.csv$/i) || [0, 0])[1]; const cum = /daftra-(bsr|isr)\.csv$/i.test(n) ? 1 : 0; return [x.p.nz > 0.5 ? 1 : 0, cum, yr, x.p.nz]; };
    cands.sort((a, b) => { const sa = score(a), sb = score(b); for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sb[i] - sa[i]; return 0; });
    const best = cands[0];
    if (best.p.nz <= 0.5) return { rows: [], nz: 0, name: best.ds.name, empty: true };
    best.p.rows.srcName = best.ds.name; return best.p.rows;
  }
  function trialFallback() {
    // Comparison source when BSR/ISR are empty/unparsed: the Daftra trial balance itself
    // (cumulative preferred, else latest year). Never show a fake all-zero comparison.
    const all = (H().S.ds || []).filter(d => /trial-balance/i.test(d.name || ''));
    if (!all.length) return null;
    const ds = all.find(d => /daftra-trial-balance\.csv$/i.test(d.name)) || all.slice().sort((a, b) => ((b.name.match(/20\d\d/) || [0])[0]) - ((a.name.match(/20\d\d/) || [0])[0]))[0];
    const hx = res => ds.headers.findIndex(h => res.some(re => re.test(String(h).trim())));
    const iC = hx([/^الكود$/, /^كود الحساب$/, /^code$/i]), iN = hx([/^الاسم$/, /^اسم الحساب$/, /^name$/i]);
    const iDr = hx([/^ختامي مدين$/, /^مدين$/]), iCr = hx([/^ختامي دائن$/, /^دائن$/]);
    const iMDr = hx([/^حركة مدين$/, /^مدين الفترة$/]), iMCr = hx([/^حركة دائن$/, /^دائن الفترة$/]);
    if (iC < 0 || iDr < 0) return null;
    const raw = ds.rows.map(r => ({ code: normCode(r[iC]), name: String(iN >= 0 ? r[iN] || '' : ''), dr: dnum(r[iDr]) || 0, cr: iCr >= 0 ? dnum(r[iCr]) || 0 : 0, mdr: iMDr >= 0 ? dnum(r[iMDr]) || 0 : 0, mcr: iMCr >= 0 ? dnum(r[iMCr]) || 0 : 0 })).filter(r => r.code);
    // leaves only: drop a code that is a strict prefix of another code
    const codes = raw.map(r => r.code);
    const leaves = raw.filter(r => !codes.some(c => c !== r.code && c.startsWith(r.code)));
    const val = (r, mv) => { const dr = mv ? r.mdr : r.dr, cr = mv ? r.mcr : r.cr; return /^[234]/.test(r.code) ? cr - dr : dr - cr; };
    const bsRows = [], isRows = [];
    leaves.forEach(r => { const g = r.code[0]; if ('123'.includes(g)) bsRows.push({ sec: g === '1' ? 'الأصول' : g === '2' ? 'الخصوم' : 'حقوق الملكية', code: r.code, name: r.name, lvl: 1, v: val(r, false) }); else if ('456'.includes(g)) isRows.push({ sec: g === '4' ? 'الإيرادات' : 'المصروفات', code: r.code, name: r.name, lvl: 1, v: val(r, iMDr >= 0) }); });
    const sum = (rows, sec) => rows.filter(r => r.sec === sec).reduce((a, r) => a + r.v, 0);
    bsRows.push({ sec: 'الأصول', code: '', name: 'إجمالي الأصول', lvl: 0, v: sum(bsRows, 'الأصول') }, { sec: 'الخصوم', code: '', name: 'إجمالي الخصوم', lvl: 0, v: sum(bsRows, 'الخصوم') }, { sec: 'حقوق الملكية', code: '', name: 'إجمالي حقوق الملكية', lvl: 0, v: sum(bsRows, 'حقوق الملكية') });
    const rev = sum(isRows, 'الإيرادات'), exp = sum(isRows, 'المصروفات');
    isRows.push({ sec: 'الإيرادات', code: '', name: 'إجمالي الإيرادات', lvl: 0, v: rev }, { sec: '', code: '', name: 'صافي الربح (الخسارة)', lvl: 0, v: rev - exp });
    const nz = bsRows.concat(isRows).reduce((a, r) => a + Math.abs(r.v), 0);
    if (nz <= 0.5) return null;
    bsRows.srcName = ds.name; isRows.srcName = ds.name;
    return { bs: bsRows, is: isRows, name: ds.name };
  }
  function autoCompare(F, b) {
    const out = { tot: {}, html: '', has: false, unavail: {} };
    let bs = dafSet(/daftra-bsr/i), is = dafSet(/daftra-isr/i);
    const bsEmpty = !bs || bs.empty || !bs.length, isEmpty = !is || is.empty || !is.length;
    if (bsEmpty || isEmpty) { const tb = trialFallback(); if (tb) { if (bsEmpty) { bs = tb.bs; out.srcBs = 'ميزان المراجعة (' + tb.name + ') لأن ملف الميزانية من ' + progLabel() + ' فارغ/غير مقروء'; } if (isEmpty) { is = tb.is; out.srcIs = 'ميزان المراجعة (' + tb.name + ') لأن ملف قائمة الدخل من ' + progLabel() + ' فارغ/غير مقروء'; } } }
    if ((!bs || !bs.length) && (!is || !is.length)) { out.unavail.all = 'غير متاح: ملفات الميزانية وقائمة الدخل من ' + progLabel() + ' فارغة أو غير مقروءة، ولا يوجد ميزان مراجعة محمّل للمقارنة منه. اسحب من ' + progLabel() + ' تاني أو ارفع ميزان المراجعة.'; return out; }
    if (!bs || !bs.length) { out.unavail.bs = 'غير متاح من ملف الميزانية (daftra-bsr): فارغ أو غير مقروء، ولا ميزان مراجعة بديل.'; bs = null; }
    if (!is || !is.length) { out.unavail.is = 'غير متاح من ملف قائمة الدخل (daftra-isr): فارغ أو غير مقروء، ولا ميزان مراجعة بديل.'; is = null; }
    out.has = true; out.srcBs = out.srcBs || (bs && bs.srcName) || ''; out.srcIs = out.srcIs || (is && is.srcName) || '';
    const totals = rows => rows ? rows.filter(r => !r.code && !isNaN(r.v)) : [];
    const pick = (rows, re, not) => { const c = totals(rows).filter(x => re.test(x.sec + ' ' + x.name) && !(not && not.test(x.sec + ' ' + x.name))); if (!c.length) return null; c.sort((a, b2) => (/إجمالي|اجمالي|total/i.test(b2.name) - /إجمالي|اجمالي|total/i.test(a.name)) || Math.abs(b2.v) - Math.abs(a.v)); const r = c[0]; return { label: (r.sec && r.sec !== r.name ? r.sec + ' / ' : '') + r.name, val: r.v }; };
    if (bs) { const a = pick(bs, /أصول|الاصول|assets/i, /خصوم|حقوق|liab|equity/i), l = pick(bs, /خصوم|التزامات|liab/i, /حقوق الملكية|equity/i), e = pick(bs, /حقوق|equity/i, /خصوم وحقوق|liabilities and|مجموع الخصوم/i); if (a) out.tot.assets = a; if (l) out.tot.liab = l; if (e) out.tot.equity = e; }
    if (is) { const n = pick(is, /صافي|net/i), r = pick(is, /إجمالي الإيرادات|اجمالي الايرادات|total (revenue|income)|^.*الإيرادات|revenue|income/i, /صافي|net|مصروف|expense/i); if (n) out.tot.net = n; if (r) out.tot.rev = r; }
    if (out.tot.equity && out.tot.net) { const oE = R2((b.equity.total || 0) + F.net), e0 = out.tot.equity.val, adj = R2(e0 + out.tot.net.val); if (Math.abs(adj - oE) < Math.abs(e0 - oE)) out.tot.equity = { label: out.tot.equity.label + ' + صافي الربح (Daftra يعرض حقوق الملكية قبل ربح الفترة، فجمعتهما لتتساوى المقارنة)', val: adj }; }
    const ours = {}; const add = (t, grp) => (t.items || []).forEach(i => { if (i.code) ours[normCode(i.code)] = { n: i.name, v: i.v, g: grp }; });
    add(b.assetsFixed, 'أصول'); add(b.assetsCurrent, 'أصول'); if (b.assetsOther) add(b.assetsOther, 'أصول'); add(b.liabCurrent, 'خصوم'); add(b.liabLong, 'خصوم'); if (b.liabOther) add(b.liabOther, 'خصوم'); add(b.equity, 'حقوق ملكية'); add(F.items.rev, 'إيرادات'); add(F.items.cogs, 'تكلفة'); add(F.items.exp, 'مصروفات');
    if (ST.built && ST.built.merged) ST.built.merged.t.rows.forEach(r => { if (r.reclass && r.posting && Math.abs(r.net) > 0.005) ours[normCode(r['كود الحساب'])] = { n: r['اسم الحساب'], v: -r.net, g: 'إيرادات' }; });
    const leaves = rows => rows ? rows.filter((r, i) => r.code && !isNaN(r.v) && !(rows[i + 1] && rows[i + 1].code && rows[i + 1].lvl > r.lvl)) : [];
    const dl = {}; leaves(bs).forEach(r => { r.src = 'bs'; r.via = 'تقرير الميزانية من Daftra'; dl[normCode(r.code)] = r; }); leaves(is).forEach(r => { r.src = 'is'; r.via = 'تقرير قائمة الدخل من Daftra'; dl[normCode(r.code)] = r; });
    // Daftra BSR/ISR often group accounts without codes (or ISR missing): supplement every
    // coded account from the trial balance so income accounts (411/412/511...) compare
    // against the trial balance instead of showing "فقط عندنا" with empty Daftra side.
    const tbSup = trialFallback(); let tbUsed = 0;
    if (tbSup) { const addTb = (rows, src) => rows.forEach(r => { const c = normCode(r.code); if (c && !dl[c] && !isNaN(r.v)) { dl[c] = Object.assign({}, r, { src, via: 'ميزان المراجعة (' + tbSup.name + ')' }); tbUsed++; } });
      addTb(tbSup.bs, 'bs'); addTb(tbSup.is, 'is');
      if (tbUsed) { if (!/ميزان/.test(out.srcBs)) out.srcBs += ' + حسابات مفصلة من ميزان المراجعة'; if (!/ميزان/.test(out.srcIs)) out.srcIs += ' + حسابات مفصلة من ميزان المراجعة'; } }
    const sideOf = g => (g === 'أصول' || g === 'خصوم' || g === 'حقوق ملكية') ? 'bs' : 'is'; const clsRows = [];
    const codes = Object.keys(dl), rowsH = []; let same = 0, diff = 0, signOnly = 0, onlyD = 0, onlyO = 0;
    // Daftra shows aggregated parents (41, 51, 1212, 1202, 2211...), we hold the branches:
    // sum our branches under each parent code and compare to the parent figure.
    // Non-nesting Daftra parent/child (2212 شركات الشحن -> child 241 شحن مبيعات, debit 1,300 =
    // entry 0019 shipping purchases 900 + entry 0071 Saber fees 400): prefix matching alone
    // showed it «فقط في Daftra» + «فقط عندنا 24» although totals matched. Alias by code pair
    // only when both names are shipping and the child is otherwise unmatched.
    const ALIAS = { '2212': ['241'] }; const aliasChild = {};
    codes.forEach(c => (ALIAS[c] || []).forEach(x => { if (ours[x] && !dl[x] && /شحن/.test(dl[c].name || '') && /شحن/.test(ours[x].n || '')) aliasChild[x] = c; }));
    const branchSum = {}; codes.forEach(c => { const br = Object.keys(ours).filter(x => x !== c && (x.startsWith(c) || aliasChild[x] === c)); if (br.length) branchSum[c] = { n: br.length, v: R2(br.reduce((a, x) => a + ours[x].v, 0)), alias: br.filter(x => aliasChild[x] === c) }; });
    codes.forEach(c => { const d = dl[c], o = ours[c]; if (!o) { const bs2 = branchSum[c];
      if (bs2) { const df2 = R2(bs2.v - d.v); if (Math.abs(df2) < 1) same++; else if (ACCDEP_UI.test(d.name) && Math.abs(bs2.v + d.v) < 1) { signOnly++; rowsH.push(['اختلاف عرض', c, d.name + ' (' + bs2.n + ' حساب فرعي عندنا مجمعة تحت الأب)', bs2.v, d.v, df2, 'مجمع إهلاك مسجل فعلًا: ' + progLabel() + ' يعرضه موجبًا ضمن الخصوم (لأن كوده يبدأ بـ2) ونحن نخصمه من الأصول الثابتة وفق IAS 16، فالأصول والخصوم عندنا أقل بنفس المبلغ والحقوق والربح متطابقان — فرق عرض لا قيد ناقص']); } else { diff++; rowsH.push(['فرق', c, d.name + ' (' + bs2.n + ' حساب فرعي عندنا مجمعة تحت الأب)', bs2.v, d.v, df2, 'مجموع فروعنا تحت ' + c + ' يختلف عن رقم الأب في Daftra بمقدار ' + fmt(Math.abs(df2)) + ' (' + (d.via || '') + ')']); } return; }
      if (Math.abs(d.v) >= 0.5) { onlyD++; rowsH.push(['فقط في ' + progLabel(), c, d.name, '', d.v, '', 'الحساب غير موجود في بنائنا ولا فروع تحته (قد يكون بتصنيف مختلف)']); } return; } const df = R2(o.v - d.v); if (sideOf(o.g) !== d.src && Math.abs(o.v) >= 0.5) { diff++; const dsec = d.sec || (d.src === 'bs' ? 'الميزانية' : 'قائمة الدخل'); clsRows.push([c, o.n, o.g, dsec, o.v]); rowsH.push(['تصنيف مختلف', c, o.n, o.v, d.v, df, '' + progLabel() + ' يعرضه في «' + dsec + '» ونحن صنفناه «' + o.g + '»']); } else if (Math.abs(df) < 1) same++; else if (Math.abs(o.v + d.v) < 1) { signOnly++; const accPres = ACCDEP_UI.test(o.n) && /^2/.test(c); rowsH.push([accPres ? 'اختلاف عرض' : 'اختلاف إشارة', c, o.n, o.v, d.v, df, accPres ? 'مجمع إهلاك مسجل فعلًا: ' + progLabel() + ' يعرضه موجبًا ضمن الخصوم (لأن كوده يبدأ بـ2) ونحن نخصمه من الأصول الثابتة وفق IAS 16 — فرق عرض لا قيد ناقص' : 'نفس الرقم بإشارة معاكسة (مدين/دائن)']); } else { diff++; rowsH.push(['فرق', c, o.n, o.v, d.v, df, 'راجع الفترة أو التصنيف']); } });
    // Group unmatched branches under their parent instead of 100+ loose rows: parent =
    // nearest ancestor code present in Daftra side, else first 3 digits (411/412 -> 41x).
    const grpO = {};
    Object.keys(ours).forEach(c => { if (!dl[c] && !aliasChild[c] && Math.abs(ours[c].v) >= 0.5) { let par = ''; for (let i = c.length - 1; i >= 2; i--) { const a = c.slice(0, i); if (dl[a]) { par = a; break; } }
      if (!par) par = c.length > 3 ? c.slice(0, 3) : c.slice(0, Math.max(2, c.length - 1));
      const g = grpO[par] = grpO[par] || { n: 0, v: 0, names: [], g: ours[c].g }; g.n++; g.v = R2(g.v + ours[c].v); if (g.names.length < 3) g.names.push(c + ' ' + ours[c].n); } });
    Object.keys(grpO).forEach(par => { const g = grpO[par], d = dl[par];
      if (d) return; // parent comparison already done via branchSum above
      onlyO++; rowsH.push(['فقط عندنا', par, (d ? d.name : 'مجموعة حسابات ' + par) + ' (' + g.n + ' حساب فرعي: ' + g.names.join('، ') + (g.n > 3 ? '…' : '') + ')', g.v, d ? d.v : '', d ? R2(g.v - d.v) : '', d ? 'الفروع عندنا مجموعها يختلف عن بند الأب في Daftra (' + (d.via || '') + ')' : 'لا سطر مقابل في تقرير Daftra ولا في ميزان المراجعة المحمّل؛ اسحب ميزان المراجعة أو قائمة الدخل من Daftra']); });
    const key = { 'تصنيف مختلف': -1, 'فرق': 0, 'اختلاف إشارة': 1, 'فقط عندنا': 2, ['فقط في ' + progLabel()]: 3 }; rowsH.sort((a, b2) => key[a[0]] - key[b2[0]] || Math.abs(b2[5] || b2[4] || 0) - Math.abs(a[5] || a[4] || 0));
    out.html = '<div class="card"><h3>المقارنة التلقائية سطرًا بسطر (حسابات الميزانية وقائمة الدخل)</h3><div class="hint">مصدر المقارنة: ميزانية ← ' + esc(out.srcBs || 'غير متاح') + ' · قائمة دخل ← ' + esc(out.srcIs || 'غير متاح') + '. ببساطة: حسابات الميزانية (أصول/خصوم/حقوق) تتقارن بتقرير الميزانية، وحسابات الدخل (إيرادات/تكلفة/مصروفات) تتقارن بقائمة الدخل، وأي حساب مفصل مش ظاهر كسطر في التقريرين يتقارن بميزان المراجعة المحمّل. الفروع المتشابهة مجمعة تحت حسابها الأب بدل مئات السطور. <b>مطابق: ' + same + ' · فرق: ' + diff + ' · إشارة معاكسة: ' + signOnly + ' · فقط عندنا: ' + onlyO + ' · فقط في ' + progLabel() + ': ' + onlyD + '</b>. أسباب الفروق الشائعة: اختلاف تاريخ الفترة، أو التقرير يعرض الأرصدة مدمجة، أو اختلاف التصنيف.' + (out.tot.rev ? '<br><b>فرق الإيرادات:</b> عندنا ' + fmt(R2(F.revenue + F.otherRev)) + ' مقابل ' + progLabel() + ' ' + fmt(out.tot.rev.val) + '، الفرق ' + fmt(R2(F.revenue + F.otherRev - out.tot.rev.val)) + (Math.abs(R2(F.revenue + F.otherRev - out.tot.rev.val)) < 1 ? ' ✓ مطابق' : ' — يعني فيه إيراد في ' + progLabel() + ' مش داخل حسابات الإيراد عندنا بنفس القيمة (حساب إيراد آخر/تسوية/فترة مختلفة)، دور عليه في سطور «فرق/فقط في ' + progLabel() + '» تحت بنفس المبلغ.') : '') + (out.tot.net ? '<br><b>فرق صافي الربح:</b> عندنا ' + fmt(R2(F.net)) + ' مقابل ' + progLabel() + ' ' + fmt(out.tot.net.val) + '، الفرق ' + fmt(R2(F.net - out.tot.net.val)) + (Math.abs(R2(F.net - out.tot.net.val)) < 1 ? ' ✓ مطابق' : '، وهو غالبًا نفس فرق الإيرادات/المصروفات فوق.') : '') + '</div>' + (rowsH.filter(x => x[0] !== 'فقط عندنا').length ? tbl(['النوع', 'الكود', 'الحساب', 'حسب أداتنا', 'حسب ' + progLabel() + '', 'الفرق', 'ملاحظة'], rowsH.filter(x => x[0] !== 'فقط عندنا'), { num: [3, 4, 5], limit: 300 }) : '<div class="hint">✓ كل الحسابات متطابقة.</div>') + (onlyO ?  '<details><summary>' + onlyO + ' مجموعة حسابات عندنا بلا مقابل مباشر (مجمعة تحت الأب، وليست بالضرورة خطأ)</summary>' + tbl(['النوع', 'الكود', 'الحساب', 'حسب أداتنا', 'حسب ' + progLabel() + '', 'الفرق', 'ملاحظة'], rowsH.filter(x => x[0] === 'فقط عندنا'), { num: [3, 4, 5], limit: 300 }) + '</details>' : '') + '</div>';
    // Cause finder for a revenue/liability diff of the same amount (Ahmed's 1,300):
    // a credit classified as liability by us but as revenue by Daftra (e.g. 2212 شركات الشحن).
    let causeDiff = '';
    if (out.tot.rev) { const dRev = R2(F.revenue + F.otherRev - out.tot.rev.val);
      if (Math.abs(dRev) >= 0.5) { const cand = Object.keys(ours).filter(c => (ours[c].g === 'خصوم' || ours[c].g === 'حقوق ملكية') && Math.abs(ours[c].v + dRev) < 1);
        const dCand = codes.filter(c => Math.abs(dl[c].v - dRev) < 1 && !ours[c]);
        const named = cand.concat(dCand.filter(c => !cand.includes(c)));
        if (named.length) { const lines = [];
          named.slice(0, 5).forEach(c => { const o = ours[c], d = dl[c];
            let entry = ''; try { (H().S.ds || []).forEach(ds => { (ds.rows || []).forEach(r => { const t = r.join(' '); if (!entry && t.includes(c) && t.replace(/,/g, '').includes(String(Math.abs(dRev)))) entry = t.slice(0, 140); }); }); } catch (e) { }
            lines.push('• الحساب المسبب غالبًا: <b>' + esc(c) + ' ' + esc((o && o.n) || (d && d.name) || '') + '</b> بمبلغ ' + fmt(Math.abs(dRev)) + (o ? ': عندنا مصنف «' + esc(o.g) + '» بقيمة ' + fmt(o.v) : '') + (d ? '، وفي Daftra يظهر ' + fmt(d.v) + ' ضمن «' + esc(d.sec || (d.src === 'bs' ? 'الميزانية' : 'قائمة الدخل')) + '» (' + esc(d.via || '') + ')' : '') + '. ده يفسر فرق الإيرادات والخصوم وصافي الربح بنفس المبلغ: Daftra يعرضه إيرادًا (أو تخفيض التزام) وإحنا عارضينه التزامًا. راجع طبيعته: لو شحن مبيعات محصل من العميل فهو إيراد، ولو مستحق لشركة شحن فهو التزام وفرق Daftra هو اللي يحتاج تصحيح.' + (entry ? '<br>سطر القيد/الميزان اللي فيه المبلغ: ' + esc(entry) : '')); });
          causeDiff = '<div class="card" style="border:2px solid #b45309"><h3>الـ' + fmt(Math.abs(dRev)) + ' دي إيه؟ الحساب المسبب للفرق</h3>' + lines.map(x => '<div class="hint">' + x + '</div>').join('') + '</div>'; } } }
    Object.keys(aliasChild).forEach(x => { const c = aliasChild[x]; if (Math.abs(ours[x].v - dl[c].v) < 1) causeDiff += '<div class="card" style="border:2px solid #2563eb"><h3>الـ' + fmt(Math.abs(dl[c].v)) + ' دي إيه؟ ' + esc(c) + ' ' + esc(dl[c].name) + '</h3><div class="hint">ده مش التزام مستحق لشركة شحن: رصيده <b>مدين</b> ' + fmt(Math.abs(dl[c].v)) + ' على الحساب الفرعي ' + esc(x) + ' ' + esc(ours[x].n) + '، ودفترة عارضه بالسالب ضمن الخصوم. طبيعته مصروف شحن/رسوم اتسجل على حساب خصوم، فالأداة بتطابقه مع دفترة زي ما هو (الإجماليات متطابقة) وتصحيحه يكون بقيد إعادة تصنيف في دفترة لمصاريف الشحن لو أحمد قرر. كان بيظهر «فقط في Daftra» لأن كود الابن ' + esc(x) + ' مش بيبدأ بكود الأب ' + esc(c) + '.</div></div>'; });
    out.presentationContra = R2(Object.keys(ours).filter(c => /^2/.test(c) && ACCDEP_UI.test(ours[c].n) && ours[c].v < -0.005 && dl[c] && Math.abs(ours[c].v + dl[c].v) < 1).reduce((a, c) => a - ours[c].v, 0));
    out.cls = clsRows; const rc = (ST.built && ST.built.merged ? ST.built.merged.t.rows.filter(r => r.reclass && r.posting && Math.abs(r.net) > 0.005) : []); out.causeDiff = causeDiff; out.reclass = rc.length ? '<div class="card" style="border:2px solid #2563eb"><h3>سبب فرق سابق تم تصحيحه في تصنيف الأداة</h3>' + rc.map(r => '<div class="hint">• الحساب <b>' + esc(r['كود الحساب']) + ' ' + esc(r['اسم الحساب']) + '</b> (' + fmt(Math.abs(r.net)) + '): ' + esc(r.reclass) + '. كان يظهر عندنا ضمن الخصوم لأن كوده يبدأ بـ 2 وليس له مستوى في دليلك، فيرث المستوى السابق له. الآن يُحسب إيرادًا آخر.</div>').join('') + '</div>' : ''; out.cause = clsRows.length ? '<div class="card" style="border:2px solid #b91c1c"><h3>سبب الفرق</h3>' + clsRows.map(r => '<div class="hint">• الحساب <b>' + esc(r[0]) + ' ' + esc(r[1]) + '</b> بمبلغ ' + fmt(Math.abs(r[4])) + ': ' + progLabel() + ' يعرضه في «' + esc(r[3]) + '» ونحن صنفناه «' + esc(r[2]) + '». هذا يفسّر فرق الخصوم والإيرادات وصافي الربح بنفس المبلغ.</div>').join('') + '</div>' : '';
    return out;
  }
  function yearCmpHTML() {
    // IAS 1 comparative columns from each pulled year's trial balance (daftra-trial-balance-YYYY).
    const sets = (H().S.ds || []).map(ds => { const m = /trial-balance-(20\d\d)\.csv$/i.exec(ds.name || ''); return m ? { ds, y: m[1] } : null; }).filter(Boolean).sort((a, b) => a.y < b.y ? -1 : 1);
    if (sets.length < 2) return '<div class="card"><h3>مقارنة السنين (ميزانية وقائمة دخل)</h3><div class="hint">غير متاحة: محتاجة ميزان مراجعة مسحوب لكل سنة (عندك ' + sets.length + ' سنة بس). اسحب من شاشة الربط باختيار سنين المقارنة، ومش هعرض سنة مقارنة بصفر وهمي.</div></div>';
    const agg = (ds, yr) => { const hx = n => ds.headers.indexOf(n);
      const iC = hx('الكود'), iN = hx('الاسم'), iT = hx('نوع الحساب'), iCD = hx('ختامي مدين'), iCC = hx('ختامي دائن'), iMD = hx('حركة مدين'), iMC = hx('حركة دائن');
      const rows = ds.rows.map(r => ({ code: normCode(r[iC]), name: String(r[iN] || ''), leaf: iT < 0 || /فرعي/.test(String(r[iT] || '')), cd: dnum(r[iCD]) || 0, cc: dnum(r[iCC]) || 0, md: iMD >= 0 ? dnum(r[iMD]) || 0 : 0, mc: iMC >= 0 ? dnum(r[iMC]) || 0 : 0 })).filter(r => r.code && r.leaf);
      const net = r => r.cd - r.cc, acc = r => ACCDEP_UI.test(r.name) && /^[12]/.test(r.code);
      const sum = pred => R2(rows.filter(pred).reduce((a, r) => a + net(r), 0));
      const fixedName = r => /معدات|آلات|الات|أثاث|اثاث|سيارات|مركبات|مباني|أراضي|اراضي|أصول ثابتة|اصول ثابتة|equipment|furniture|vehicle|building|land|fixed asset/i.test(r.name) && !/مصروف|إيجار|ايجار|صيانة|expense|rent/i.test(r.name);
      const currName = r => /بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|مدينون|مخزون|بضاعة|مقدم|عهد|bank|cash|receivable|inventory|stock|prepaid|custody/i.test(r.name);
      const isFixed = r => !acc(r) && (fixedName(r) || (/^11/.test(r.code) && !currName(r))); // bank 1101 is current, equipment under 12xx is PPE: substance beats prefix (live trial PPE showed 106,750)
      const fixedCost = sum(isFixed), accDep = R2(-sum(acc));
      const revDr = rows.filter(r => /^4/.test(r.code)).reduce((a, r) => a + r.md, 0), revCr = rows.filter(r => /^4/.test(r.code)).reduce((a, r) => a + r.mc, 0);
      const expDr = rows.filter(r => /^[56]/.test(r.code)).reduce((a, r) => a + r.md, 0), expCr = rows.filter(r => /^[56]/.test(r.code)).reduce((a, r) => a + r.mc, 0);
      let rev = R2(Math.abs(revCr - revDr) < 0.5 && revCr > 0.5 ? revCr : revCr - revDr);
      let exp = R2(Math.abs(expDr - expCr) < 0.5 && expDr > 0.5 ? expDr : expDr - expCr);
      // Closed year: TB movement includes the closing entry (Dr revenue / Cr expenses
      // to retained earnings), so gross movement overstates both and net is wrong
      // (الشركة 2025 showed rev 3,619,983.59 exp 3,641,320.67 loss -21,337.08).
      // Recompute from journal lines excluding closing: rev 3,297,820.56,
      // exp 3,092,537.47, profit +205,283.09.
      let closedYr = false;
      try { const jd = jrnDs(); if (jd) { const jl = parseJournalDs(jd).filter(l => String(l.date || '').startsWith(yr) && !/أرباح وخسائر السنة المالية|closing entr/i.test((l.es || '') + ' ' + (l.ds || '')));
        if (jl.length) { let rD=0,rC=0,eD=0,eC=0; jl.forEach(l => { const c = normCode(l.code); if (/^4/.test(c)) { rD += +l.dr||0; rC += +l.cr||0; } else if (/^[56]/.test(c)) { eD += +l.dr||0; eC += +l.cr||0; } });
          if (rC || eD) { rev = R2(rC - rD); exp = R2(eD - eC); }
          closedYr = Math.abs(rows.filter(r => /^[456]/.test(r.code)).reduce((a,r)=>a+net(r),0)) < 1 && (Math.abs(rev) > 0.5 || Math.abs(exp) > 0.5); } } } catch (e) { }
      const eqBook = R2(-sum(r => /^3/.test(r.code)));
      const assetsTot = R2(sum(r => /^1/.test(r.code)) + sum(r => acc(r) && !/^1/.test(r.code)));
      return { fixedCost, accDep, fixedNet: R2(fixedCost - accDep), currA: R2(assetsTot - R2(fixedCost - accDep) - R2(sum(r => /^1/.test(r.code) && !/^1[12]/.test(r.code) && !isFixed(r)) + sum(r => acc(r) && !/^1/.test(r.code)) + accDep - accDep)),
        otherA: R2(sum(r => /^1/.test(r.code) && !/^1[12]/.test(r.code)) + sum(r => acc(r) && !/^1/.test(r.code)) + accDep - accDep),
        assets: R2(sum(r => /^1/.test(r.code)) + sum(r => acc(r) && !/^1/.test(r.code))),
        liabCurr: R2(-sum(r => /^21/.test(r.code) && !acc(r))), liabLong: R2(-sum(r => /^22/.test(r.code) && !acc(r))),
        liab: R2(-sum(r => /^2/.test(r.code) && !acc(r))), equity: R2(closedYr ? eqBook : eqBook + rev - exp), rev, exp, net: R2(rev - exp) }; };
    let Y = sets.map(x => Object.assign({ y: x.y }, agg(x.ds, x.y)));
    Y = Y.filter(o => Math.abs(o.assets) > 0.5 || Math.abs(o.liab) > 0.5 || Math.abs(o.rev) > 0.5 || Math.abs(o.exp) > 0.5); // drop pre-trading all-zero years (2024) hiding 2025
    const mkTbl = (title, lines) => '<div class="card"><h3>' + title + '</h3>' + tbl(['البند', 'إيضاح'].concat(Y.map(o => o.y)), lines.map(l => [l[0], '__NOTE__' + l[1]].concat(Y.map(o => o[l[2]]))), { num: Y.map((o, i) => i + 2) }).replace(/__NOTE__([^<]*)/g, (m, n) => noteLink(n)) + '</div>';
    return mkTbl('الميزانية — مقارنة سنين (وفق أداتنا، من ميزان كل سنة)', [
      ['الممتلكات والآلات والمعدات (صافي)', '٧', 'fixedNet'], ['الأصول المتداولة', '٤–٦', 'currA'], ['إجمالي الأصول', '', 'assets'],
      ['الخصوم المتداولة', '٩–١٠', 'liabCurr'], ['الخصوم غير المتداولة', '', 'liabLong'], ['إجمالي الخصوم', '', 'liab'],
      ['إجمالي حقوق الملكية (شامل نتيجة السنة)', '١١', 'equity']]) +
      '<div class="hint">إيضاح ٧: تكلفة الأصول الثابتة ' + Y.map(o => o.y + ': ' + fmt(o.fixedCost)).join(' · ') + '، ومجمع الإهلاك المخصوم منها ' + Y.map(o => o.y + ': ' + fmt(o.accDep)).join(' · ') + ' (IAS 16: الصافي في صلب الميزانية والتكلفة والمجمع في الإيضاح).</div>' +
      mkTbl('قائمة الدخل — مقارنة سنين (حركة كل سنة قبل الإقفال)', [
        ['الإيرادات', '١٢', 'rev'], ['المصروفات والتكاليف', '١٣–١٤', 'exp'], ['صافي الربح / (الخسارة)', '١١', 'net']]);
  }
  function cls() {
    if (!need('fin')) return drop() + noData(); const F = ST.built.fin, b = F.bs; ST.dref = ST.dref || {};
    const mk = (title, items) => ({ title, items, total: R2(items.reduce((a, i) => a + i.v, 0)) });
    const fixed = mk('الممتلكات والآلات والمعدات (صافي)', b.assetsFixed.items.filter(i => !ONC.test(i.name))), onc = mk('أصول غير متداولة أخرى', b.assetsFixed.items.filter(i => ONC.test(i.name)));
    const ca = mk('الأصول المتداولة', b.assetsCurrent.items), cl = mk('الخصوم المتداولة', b.liabCurrent.items), ncl = mk('الخصوم غير المتداولة', b.liabLong.items), eq = mk('حقوق الملكية', b.equity.items);
    const ao = mk('أصول أخرى/غير مصنفة', (b.assetsOther || { items: [] }).items), lo = mk('خصوم أخرى/غير مصنفة', (b.liabOther || { items: [] }).items);
    const tA = R2(fixed.total + onc.total + ca.total + ao.total), tL = R2(cl.total + ncl.total + lo.total), tE = R2(eq.total + F.net), chk = R2(tA - tL - tE);
    const sec = x => sectHTML(x); // IAS 1: category totals on the face, leaves in note/drill-down
    const secFixed = x => { const cost = x.items.filter(i => !ACCDEP_UI.test(i.name)).reduce((a, i) => a + i.v, 0), acc = -x.items.filter(i => ACCDEP_UI.test(i.name)).reduce((a, i) => a + i.v, 0);
      return '<tr class="hd"><td colspan="4">الأصول غير المتداولة</td></tr><tr><td></td><td>الممتلكات والآلات والمعدات (صافي)</td><td class="c">' + noteLink('٧') + '</td><td class="n">' + fmt(x.total) + '</td></tr><tr><td colspan="4" class="hint">التكلفة ' + fmt(cost) + ' − مجمع الإهلاك ' + fmt(acc) + ' = الصافي (إيضاح ٧، IAS 16).</td></tr>'; };
    const BS = '<div class="fs"><table><thead><tr><th>الكود</th><th>البند</th><th>إيضاح</th><th>المبلغ</th></tr></thead><tbody>' + secFixed(fixed) + (onc.items.length ? sec(onc) : '') + '<tr class="tot"><td></td><td>إجمالي الأصول غير المتداولة</td><td></td><td class="n">' + fmt(R2(fixed.total + onc.total)) + '</td></tr>' + sec(ca) + (ao.items.length ? sec(ao) : '') + '<tr class="tot big"><td></td><td>إجمالي الأصول</td><td></td><td class="n">' + fmt(tA) + '</td></tr>' + sec(cl) + sec(ncl) + (lo.items.length ? sec(lo) : '') + '<tr class="tot"><td></td><td>إجمالي الخصوم</td><td></td><td class="n">' + fmt(tL) + '</td></tr>' + sec(eq) + '<tr><td></td><td>صافي ربح (خسارة) الفترة</td><td class="c">' + noteLink('١١') + '</td><td class="n">' + fmt(F.net) + '</td></tr><tr class="tot"><td></td><td>إجمالي حقوق الملكية</td><td></td><td class="n">' + fmt(tE) + '</td></tr><tr class="tot big"><td></td><td>إجمالي الخصوم وحقوق الملكية</td><td></td><td class="n">' + fmt(R2(tL + tE)) + '</td></tr></tbody></table></div>';
    const rows = [['إجمالي الأصول', tA, 'assets'], ['إجمالي الخصوم', tL, 'liab'], ['إجمالي حقوق الملكية (شامل ربح الفترة)', tE, 'equity'], ['صافي الربح (الخسارة)', R2(F.net), 'net'], ['إجمالي الإيرادات', R2(F.revenue + F.otherRev), 'rev']];
    const AUTO = autoCompare(F, b);
    const cmp = '<div class="hint" style="font-weight:700;color:#1e3a8a">' + (AUTO.has ? 'المقارنة تلقائية. مصدر الميزانية: ' + esc(AUTO.srcBs || 'غير متاح') + ' · مصدر قائمة الدخل: ' + esc(AUTO.srcIs || 'غير متاح') + '. الخانات الزرقاء احتياطية لما لم يُعثر عليه.' : esc((AUTO.unavail && AUTO.unavail.all) || 'لم أجد تقرير الميزانية أو قائمة الدخل من ' + progLabel() + ' في الملفات المحمّلة: اسحبهما من شاشة الربط أو اكتب الأرقام يدويًا.')) + ' الفرق يظهر فورًا (أخضر = مطابق، أحمر = يوجد فرق).</div>' + ((AUTO.unavail && (AUTO.unavail.bs || AUTO.unavail.is)) ? '<div class="hint" style="color:#b91c1c;font-weight:700">' + esc([AUTO.unavail.bs, AUTO.unavail.is].filter(Boolean).join(' ')) + '</div>' : '') + '<div class="hint">أدخل الأرقام كما تظهر في تقرير ' + progLabel() + ' نفسه (الميزانية وقائمة الدخل) لتظهر الفروقات؛ ولو التقرير محسوب من القيود المسحوبة فالمقارنة للتحقق من التصنيف لا مصدر مستقل.</div><div class="fs"><table><thead><tr><th>البند</th><th>حسب أداتنا (من الميزان)</th><th>حسب تقرير ' + progLabel() + '</th><th>الفرق</th></tr></thead><tbody>' + rows.map(r => { const au = AUTO.tot[r[2]]; if (au) { const d0 = R2(r[1] - au.val), pres = (r[2] === 'assets' || r[2] === 'liab') && AUTO.presentationContra > 0.005 && Math.abs(d0 + AUTO.presentationContra) < 1, ok0 = Math.abs(d0) < 1 || pres; return '<tr><td>' + r[0] + '</td><td class="n">' + fmt(r[1]) + '</td><td class="n">' + fmt(au.val) + '<div class="hint" style="font-size:11px">من ملف ' + progLabel() + ': ' + esc(au.label) + '</div></td><td class="n" style="font-weight:700;color:' + (ok0 ? '#15803d' : '#b91c1c') + '">' + fmt(d0) + (pres ? ' ✓ فرق عرض مفسّر: مجمع إهلاك ' + fmt(AUTO.presentationContra) + ' يعرضه ' + progLabel() + ' موجبًا في الخصوم ونخصمه من الأصول (IAS 16)، فالجانبان عندنا أقل بنفس المبلغ' : ok0 ? ' ✓' : ' ⚠') + '</td></tr>'; } const dv = ST.dref[r[2]]; const has = dv !== undefined && dv !== ''; return '<tr><td>' + r[0] + '</td><td class="n">' + fmt(r[1]) + '</td><td><input type="text" inputmode="decimal" placeholder="اكتب رقم ' + progLabel() + ' هنا" data-dref="' + r[2] + '" data-ours="' + r[1] + '" value="' + (has ? dv : '') + '" style="width:170px;border:2px solid #2563eb"></td><td class="n" data-diff="' + r[2] + '">' + (has ? fmt(R2(r[1] - dnum(dv))) : '—') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    const line = (n, v, c) => '<tr class="' + (c || '') + '"><td></td><td>' + n + '</td><td class="n">' + fmt(v) + '</td></tr>';
    const IS = isHTML(F);
    return (AUTO.causeDiff || '') + '<div class="card"><h3>الميزانية المصنفة (مبنية من ميزان المراجعة)</h3><div class="hint">العرض وفق IAS 1 وIAS 16، والإيراد وفق IFRS 15 (حل محل IAS 18). الإيضاحات المرقمة في صفحة «الإيضاحات» مربوطة بعمود إيضاح في الميزانية وقائمة الدخل.</div>' + coHead() + '<div class="hint">التصنيف من أكواد الحسابات وأسمائها ودليل الحسابات. فحص التوازن (أصول - خصوم - حقوق): <b>' + fmt(chk) + '</b>' + (Math.abs(chk) < 1 ? ' ✓' : ' ⚠ راجع تصنيف الحسابات') + '. بند «أصول غير متداولة أخرى» يعتمد على كلمات في اسم الحساب (استثمار، شهرة، وديعة...) ويحتاج مراجعتك.</div>' + BS + '</div>' + yearCmpHTML() + '<div class="card" data-table-accounting-context><h3>قائمة الدخل المصنفة</h3>' + IS + '</div>' + notesSectionHTML() + '<div class="card"><h3>مقارنة مع تقرير ' + progLabel() + '</h3>' + cmp + '</div>' + (AUTO.reclass || '') + (AUTO.cause || '') + AUTO.html;
  }
  function mgmtHTML(F) { return '<div class="card"><h3>عرض إداري اختياري (ليس نسبة معيارية)</h3><div class="hint">نسبة التداول المعيارية = الأصول المتداولة ÷ الالتزامات المتداولة، بلا أي استبعاد (معيار IAS 1 يعرّف التصنيف، والنسب تحليلية). استبعاد جاري الشركاء تعديل يجريه المحلل أو إدارة الشركة وليس نسبة منصوصًا عليها في IFRS أو US GAAP أو معايير SOCPA المعتمدة.</div>' + tbl(['المؤشر الإداري', 'القيمة'], Object.entries(F.mgmt || {}).map(([k, v]) => [k, v === null ? '' : Math.round(v * 100) / 100]), { num: [1] }) + '</div>'; }
  function sanityHTML(F) {
    const comp = [['أصول متداولة', F.bs.assetsCurrent.total], ['خصوم متداولة', F.bs.liabCurrent.total], ['خصوم طويلة الأجل', F.bs.liabLong.total], ['أصول ثابتة', F.bs.assetsFixed.total], ['أصول أخرى/غير مصنفة', (F.bs.assetsOther || {}).total || 0], ['خصوم أخرى/غير مصنفة', (F.bs.liabOther || {}).total || 0], ['نقدية وبنوك', F.cash], ['مخزون', F.inv], ['جاري الشركاء', F.partners], ['عملاء مدينون', F.ar], ['موردون', F.ap], ['إيرادات', F.revenue], ['تكلفة مبيعات', F.cogs]];
    return (F.sanity && F.sanity.length ? '<div class="card" style="border:2px solid #b45309"><h3>⚠ ملاحظات على معقولية النسب</h3><ul>' + F.sanity.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') + '<div class="card"><h3>المكونات التي بنيت عليها النسب</h3><div class="hint">راجع هذه الأرقام: إذا كان أي مكوّن صفرًا أو غير منطقي فالنسبة المرتبطة به غير موثوقة.</div>' + tbl(['المكوّن', 'المبلغ'], comp.map(c => [c[0], R2(c[1])]), { num: [1] }) + '</div>';
  }
  function ratios() {
    if (!need('fin')) return drop() + noData(); const F = ST.built.fin; const notes = {
      'نسبة التداول (Current ratio)': 'الأصول المتداولة ÷ الخصوم المتداولة', 'نسبة التداول بعد استبعاد جاري الشركاء': '(الأصول المتداولة − جاري الشركاء) ÷ الخصوم المتداولة. مهمة لو جاري الشركاء مدين كبير.', 'النسبة السريعة (Quick ratio)': '(الأصول المتداولة − المخزون − المصروفات والدفعات المقدمة) ÷ الخصوم المتداولة', 'نسبة النقدية (Cash ratio)': 'النقدية والبنك ÷ الخصوم المتداولة', 'رأس المال العامل (Working capital)': 'الأصول المتداولة − الخصوم المتداولة',
      'هامش مجمل الربح %': 'مجمل الربح ÷ الإيرادات', 'هامش صافي الربح %': 'صافي الربح ÷ الإيرادات', 'العائد على الأصول ROA %': 'صافي الربح ÷ إجمالي الأصول', 'العائد على حقوق الملكية ROE %': 'صافي الربح ÷ (حقوق الملكية + ربح الفترة)'
    };
    let h = sanityHTML(F) + '<div class="card"><div class="row"><label>عدد أيام فترة الميزان الفعلية (لـ DSO وDPO وDIO؛ بدونها غير متاحة)' + inp('r_days', ST.pdays === undefined ? '' : ST.pdays, 90) + '</label><label>نسبة الضريبة الفعلية على المبيعات % (لـ DSO)' + inp('r_vat', ST.vatPct === undefined ? 15 : ST.vatPct, 90) + '</label></div></div><div class="card"><h3>النسب المالية</h3>' + tbl(['النسبة', 'القيمة', 'طريقة الحساب'], Object.keys(F.ratios).map(k => [k, F.ratios[k] === null ? 'غير متاح — انظر ملاحظات المعقولية فوق' : R2(F.ratios[k]), (notes[k] || '') + (/ROA|ROE/.test(k) ? ' (' + (F.periodLabel || '') + '، غير محوّلة لسنوي ولا درجة سنوية)' : '')]), { num: [1] }) + '</div>';
    h += '<div class="card"><h3>تحليل رأسي لقائمة الدخل (٪ من الإيرادات)</h3>' + tbl(['البند', 'المبلغ', '% من الإيرادات'], [['الإيرادات', F.revenue], ['تكلفة المبيعات', F.cogs], ['مجمل الربح', F.gross], ['مصروفات إدارية وعمومية', F.adminExp], ...(Math.abs(F.finC) > 0.005 ? [['تكاليف التمويل', F.finC]] : []), ['مصروفات بيعية وتسويقية', F.sellExp], ['مصروفات الإهلاك', F.dep], ['مصروفات أخرى/غير مصنفة', F.otherExpOnly || 0], ['إيرادات أخرى', F.otherRev], [F.opProfit >= 0 ? 'الربح من التشغيل' : 'الخسارة من التشغيل', F.opProfit], ['صافي الربح', F.net]].map(r => [r[0], R2(r[1]), F.revenue ? R2(r[1] / F.revenue * 100) : '']), { num: [1, 2] }) + '</div>';
    h += '<div class="card"><h3>تحليل رأسي للميزانية (٪ من إجمالي الأصول)</h3>' + tbl(['البند', 'المبلغ', '% من الأصول'], [['الأصول الثابتة', F.bs.assetsFixed.total], ['الأصول المتداولة', F.bs.assetsCurrent.total], ['الخصوم المتداولة', F.bs.liabCurrent.total], ['الخصوم طويلة الأجل', F.bs.liabLong.total], ['أصول أخرى/غير مصنفة', (F.bs.assetsOther || {}).total || 0], ['خصوم أخرى/غير مصنفة', (F.bs.liabOther || {}).total || 0], ['حقوق الملكية', F.bs.equity.total + F.net]].map(r => [r[0], R2(r[1]), F.tot.assets ? R2(r[1] / F.tot.assets * 100) : '']), { num: [1, 2] }) + '</div>';
    const B = ST.built; if (B.cust) { const top = B.cust.filter(c => c.balance > 0); const tot = top.reduce((a, c) => a + c.balance, 0); h += '<div class="card"><h3>تركّز العملاء</h3>' + bars(top.slice(0, 8).map(c => [c.name, c.balance])) + '<div class="hint">أكبر 5 عملاء = ' + pct(tot ? top.slice(0, 5).reduce((a, c) => a + c.balance, 0) / tot * 100 : 0) + ' من أرصدة العملاء المدينة.</div></div>'; }
    return h + mgmtHTML(F);
  }

  // ------------------------------------------------------------ depreciation
  const DEPDEF = { 'الأثاث': 10, 'أثاث وتجهيزات': 10, 'معدات وآلات': 10, 'الأجهزة والمعدات': 10, 'أجهزة حاسب وطابعات': 25, 'وسائل النقل': 20, 'سيارات': 20, 'هواتف': 20, 'مباني': 3.03, 'أراضي': 0, 'أعمال تحت التنفيذ': 0 }; // rates = 100/life: car/phone 5y, computer 4y, equip/furniture 10y, building 33y
  const IN_VAT_RE = /ضريب[ةه].{0,30}مدخلات|مدخلات.{0,20}ضريب|input vat|vat (receivable|recoverable|input)|ضريبة القيمة المضافة (على )?المشتريات/i, VAT_ANY_RE = /ضريب[ةه]\s*(ال)?(قيمة)?\s*(ال)?م?ضاف|\bvat\b|value added/i;

  // ------------------------------------------------------------ budget vs actual (free planning tool; budget typed or imported, actual from the loaded books)
  const BT = (a, e) => window.I18N && I18N.en && I18N.en() ? e : a;
  const budKey = () => 'rh-bud:' + ((window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || '');
  function budLoad() { if (ST.bud && ST.budFor === budKey()) return ST.bud; try { ST.bud = JSON.parse(localStorage.getItem(budKey()) || '{}') || {}; } catch (e) { ST.bud = {}; } ST.budFor = budKey(); return ST.bud; }
  function budSave() { try { localStorage.setItem(budKey(), JSON.stringify(ST.bud || {})); } catch (e) { } }
  function bvaRows() {
    const F = ST.built.fin, bud = budLoad(), out = [], seen = {};
    [['rev', BT('إيراد', 'Revenue'), F.items.rev], ['cogs', BT('تكلفة', 'Cost'), F.items.cogs], ['exp', BT('مصروف', 'Expense'), F.items.exp]].forEach(([g, lab, sec]) => (sec.items || []).forEach(i => { const k = String(i.code || i.name); seen[k] = 1; out.push({ k, code: i.code || '', name: i.name, kind: g === 'rev' ? 'rev' : 'cost', lab, actual: R2(i.v), budget: bud[k] === undefined || bud[k] === '' ? null : +bud[k] }); }));
    Object.keys(bud).forEach(k => { if (!seen[k] && bud[k] !== '' && +bud[k]) out.push({ k, code: /^\d/.test(k) ? k : '', name: bud['n:' + k] || k, kind: bud['t:' + k] || 'cost', lab: (bud['t:' + k] === 'rev' ? BT('إيراد', 'Revenue') : BT('مصروف', 'Expense')), actual: 0, budget: +bud[k] }); });
    return out.filter(r => !/^[nt]:/.test(r.k));
  }
  function bvaCalc(r) { if (r.budget === null) return { v: null, pct: null, st: BT('بلا موازنة', 'No budget') }; const v = R2(r.kind === 'rev' ? r.actual - r.budget : r.budget - r.actual); const pct = Math.abs(r.budget) > 0.005 ? R2(v / Math.abs(r.budget) * 100) : null; return { v, pct, st: Math.abs(pct === null ? (v === 0 ? 0 : 100) : pct) <= 5 ? BT('قريب من الموازنة', 'On budget') : v > 0 ? (r.kind === 'rev' ? BT('أعلى من المستهدف', 'Above target') : BT('وفّرت عن الموازنة', 'Under budget')) : (r.kind === 'rev' ? BT('أقل من المستهدف', 'Below target') : BT('تجاوزت الموازنة', 'Over budget')) }; }
  function bva() {
    if (!need('fin')) return drop() + noData(); const rows = bvaRows(); const has = rows.some(r => r.budget !== null);
    const tot = k => rows.filter(r => r.kind === k).reduce((a, r) => ({ a: a.a + r.actual, b: a.b + (r.budget || 0) }), { a: 0, b: 0 }); const rv = tot('rev'), cs = tot('cost');
    let h = '<div class="card"><h3>' + BT('الموازنة مقابل الفعلي', 'Budget vs actual') + '</h3>' + coHead() + '<div class="hint">' + BT('اكتب الموازنة لكل بند (للفترة المحمّلة نفسها)، أو نزّل القالب واملأه في Excel ثم ارفعه، أو اضغط «املأ من الفعلي» لتبدأ من أرقام الفعلي مع نسبة نمو. الفعلي يأتي من دفترك المحمّل. الموازنة تُحفظ في هذا المتصفح فقط. الفرق موجب = في صالحك (إيراد أعلى أو مصروف أقل).', 'Enter a budget per line (for the same loaded period), or download the template, fill it in Excel and upload it, or press Fill from actual to start from actual figures with a growth rate. Actuals come from your loaded books. The budget is saved in this browser only. A positive variance is in your favour (higher revenue or lower expense).') + '</div>' +
      '<div class="row"><button class="b" id="bva-tpl">' + BT('⬇ قالب الموازنة (Excel)', '⬇ Budget template (Excel)') + '</button><label class="b" style="cursor:pointer">' + BT('⬆ رفع الموازنة (Excel)', '⬆ Upload budget (Excel)') + '<input type="file" id="bva-up" accept=".xlsx,.xls,.csv" style="display:none"></label><label>' + BT('نسبة النمو %', 'Growth %') + '<input type="number" id="bva-g" value="' + (ST.bvaG === undefined ? 0 : ST.bvaG) + '" step="1" style="max-width:90px"></label><button class="b" id="bva-fill">' + BT('املأ من الفعلي', 'Fill from actual') + '</button><button class="b" id="bva-clr">' + BT('مسح الموازنة', 'Clear budget') + '</button></div></div>';
    if (!rows.length) return h + noData(BT('لا توجد حسابات إيرادات أو مصروفات في الدفتر المحمّل.', 'No revenue or expense accounts in the loaded books.'));
    h += '<div class="kpis">' + kpi(BT('إيراد فعلي', 'Actual revenue'), fmt(R2(rv.a))) + kpi(BT('إيراد موازنة', 'Budget revenue'), has ? fmt(R2(rv.b)) : '—') + kpi(BT('مصروف وتكلفة فعلي', 'Actual costs'), fmt(R2(cs.a))) + kpi(BT('مصروف وتكلفة موازنة', 'Budget costs'), has ? fmt(R2(cs.b)) : '—') + kpi(BT('صافي الفعلي', 'Actual net'), fmt(R2(rv.a - cs.a)), rv.a - cs.a >= 0 ? 'ok' : 'bad') + kpi(BT('صافي الموازنة', 'Budget net'), has ? fmt(R2(rv.b - cs.b)) : '—') + '</div>';
    h += '<div class="card"><div class="tbl"><table><thead><tr><th>' + BT('كود', 'Code') + '</th><th>' + BT('البند', 'Item') + '</th><th>' + BT('النوع', 'Type') + '</th><th>' + BT('المبلغ الفعلي', 'Actual') + '</th><th>' + BT('مبلغ الموازنة', 'Budget') + '</th><th>' + BT('الفرق (+ لصالحك)', 'Variance (+ favourable)') + '</th><th>%</th><th>' + BT('الحالة', 'Status') + '</th></tr></thead><tbody>' +
      rows.map(r => { const c = bvaCalc(r); return '<tr><td>' + esc(r.code) + '</td><td>' + esc(r.name) + '</td><td>' + r.lab + '</td><td class="n">' + fmt(r.actual) + '</td><td><input type="number" data-bud="' + esc(r.k) + '" value="' + (r.budget === null ? '' : r.budget) + '" step="any" style="min-width:90px"></td><td class="n" style="color:' + (c.v === null ? '#555' : c.v >= 0 ? '#0b6e4f' : '#c0392b') + '">' + (c.v === null ? '' : fmt(c.v)) + '</td><td class="n">' + (c.pct === null ? '' : c.pct + '%') + '</td><td>' + c.st + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    const over = rows.filter(r => r.budget !== null).map(r => ({ r, c: bvaCalc(r) })).filter(x => x.c.v !== null && x.c.v < 0 && Math.abs(x.c.pct || 100) > 5).sort((a, b) => a.c.v - b.c.v).slice(0, 5);
    if (has) h += '<div class="card"><h3>' + BT('أكبر الانحرافات ضد الموازنة', 'Biggest unfavourable variances') + '</h3>' + (over.length ? '<ul>' + over.map(x => '<li>' + esc(x.r.name) + ': ' + (x.r.kind === 'rev' ? BT('أقل من المستهدف بمقدار ', 'Below target by ') : BT('أعلى من الموازنة بمقدار ', 'Over budget by ')) + fmt(-x.c.v) + (x.c.pct === null ? '' : ' (' + Math.abs(x.c.pct) + '%)') + '</li>').join('') + '</ul>' : '<div class="hint">' + BT('لا انحرافات سلبية تتجاوز 5%.', 'No unfavourable variances above 5%.') + '</div>') + '</div>';
    return h;
  }
  function bvaSheet() { const rows = bvaRows(); if (!rows.some(r => r.budget !== null)) return null; const hd = ['كود', 'البند', 'النوع', 'الفعلي', 'الموازنة', 'الفرق (+ لصالحك)', 'الفرق %', 'الحالة']; return ['الموازنة مقابل الفعلي', [hd].concat(rows.map(r => { const c = bvaCalc(r); return [r.code, r.name, r.lab, r.actual, r.budget === null ? '' : r.budget, c.v === null ? '' : c.v, c.pct === null ? '' : c.pct, c.st]; })), [10, 40, 10, 16, 16, 18, 10, 20]]; }
  function bvaBind() {
    const bud = budLoad(); document.querySelectorAll('input[data-bud]').forEach(i => i.onchange = () => { const k = i.dataset.bud; if (i.value === '') delete bud[k]; else bud[k] = +i.value; budSave(); window.__render(); });
    const g = $('bva-g'); if (g) g.onchange = () => { ST.bvaG = +g.value || 0; };
    const fill = $('bva-fill'); if (fill) fill.onclick = () => { const k = 1 + (+($('bva-g').value) || 0) / 100; ST.bvaG = +($('bva-g').value) || 0; bvaRows().forEach(r => { if (r.actual) bud[r.k] = R2(r.actual * k); }); budSave(); window.__render(); };
    const clr = $('bva-clr'); if (clr) clr.onclick = () => { ST.bud = {}; budSave(); window.__render(); };
    const tpl = $('bva-tpl'); if (tpl) tpl.onclick = () => { const rows = bvaRows(); H().download([['الموازنة', [['كود الحساب', 'اسم الحساب', 'النوع (إيراد / مصروف)', 'الفعلي (للعلم)', 'الموازنة']].concat(rows.map(r => [r.code, r.name, r.lab, r.actual, r.budget === null ? '' : r.budget])), [14, 40, 20, 16, 16]]], 'قالب-الموازنة.xlsx'); };
    const up = $('bva-up'); if (up) up.onchange = async () => { const f = up.files[0]; if (!f) return; try { const buf = await f.arrayBuffer(); const wb = XLSX.read(new Uint8Array(buf), { type: 'array' }); const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); const hi = aoa.findIndex(r => r.some(c => /الموازنة|budget/i.test(String(c)))); if (hi < 0) { H().toast('لم أجد عمود «الموازنة» في الملف.'); return; } const hr = aoa[hi].map(String); const ci = hr.findIndex(c => /كود|code/i.test(c)), ni = hr.findIndex(c => /اسم|البند|name|account/i.test(c)), ti = hr.findIndex(c => /النوع|type/i.test(c)), bi = hr.findIndex(c => /^\s*(الموازنة|budget)/i.test(c)); const rows = bvaRows(); let hit = 0, miss = []; aoa.slice(hi + 1).forEach(r => { const v = r[bi]; if (v === '' || v === null || isNaN(+String(v).replace(/,/g, ''))) return; const val = +String(v).replace(/,/g, ''); const code = String(ci >= 0 ? r[ci] : '').trim(), nm = String(ni >= 0 ? r[ni] : '').trim(); const m = rows.find(x => (code && x.code === code) || (!code && nm && x.name === nm)) || rows.find(x => nm && x.name === nm); if (m) { bud[m.k] = val; hit++; } else { const k = code || nm; if (!k) return; bud[k] = val; bud['n:' + k] = nm || k; bud['t:' + k] = /إيراد|revenue|income|sales/i.test(String(ti >= 0 ? r[ti] : '')) ? 'rev' : 'cost'; miss.push(k); } }); budSave(); H().toast('تم استيراد ' + (hit + miss.length) + ' بند' + (miss.length ? ' (' + miss.length + ' غير موجود في الدفتر وأُضيف بفعلي صفر)' : '') + '.'); window.__render(); } catch (e) { H().toast('تعذّر قراءة الملف.'); } };
  }
  const depGroupOf = (name, code, l3) => { const n = String(name || '');
    if (/أراضي|اراضي|land/i.test(n)) return 'أراضي';
    if (/تحت التنفيذ|under construction|wip/i.test(n)) return 'أعمال تحت التنفيذ';
    if (/سيار|مركب|vehicle|\bcar\b|truck|شاحن/i.test(n) || /^113/.test(code || '')) return 'وسائل النقل';
    if (/تليفون|تلفون|هاتف|جوال|mobile|phone/i.test(n)) return 'هواتف';
    if (/حاسب|كمبيوتر|لابتوب|طابع|printer|computer|laptop|server|سيرفر/i.test(n)) return 'أجهزة حاسب وطابعات';
    if (/مباني|مبنى|عقار|building/i.test(n) || /^114/.test(code || '')) return 'مباني';
    if (/أثاث|اثاث|furniture|ديكور|تجهيز/i.test(n) || /^111/.test(code || '')) return 'الأثاث';
    if (/معدات|آلات|الات|أجهزة|اجهزة|تكييف|مكيف|equipment|machin|device/i.test(n) || /^112/.test(code || '')) return 'معدات وآلات';
    return l3 || 'أخرى'; };
  function depData() {
    const B = ST.built; const isAccDep = r => /^116/.test(r['كود الحساب']) || /مجمع\s*(ال)?(إهلاك|اهلاك)|accum.*depre/i.test(String(r['اسم الحساب'] || ''));
    const isFx = r => isAccDep(r) || r['المستوى الثاني'] === 'الأصول الثابتة' || (/^11/.test(r['كود الحساب']) && !/بنك|مصرف|نقد|صندوق|خزين|عملاء|مخزون|مقدم|عهد|bank|cash/i.test(String(r['اسم الحساب'] || '')));
    const rows = B.merged.t.rows.filter(r => r.posting && !IN_VAT_RE.test(String(r['اسم الحساب'] || '')) && isFx(r) && (Math.abs(r.net) > 0.001 || isAccDep(r)));
    const out = []; rows.forEach(r => { const acc = isAccDep(r); out.push({ code: r['كود الحساب'], name: r['اسم الحساب'], group: acc ? 'مجمع الإهلاك' : depGroupOf(r['اسم الحساب'], r['كود الحساب'], r['المستوى الثالث']), cost: acc ? 0 : r.net, acc: acc ? -r.net : 0, isAcc: acc }); });
    return out;
  }
  function dep() {
    if (!need('merged')) return drop() + noData(); const D = depData(); const groups = {};
    D.forEach(d => { const g = /مجمع/.test(d.name) || /^116/.test(d.code) ? 'مجمع' : d.group; (groups[g] || (groups[g] = { cost: 0, acc: 0, items: [] })); groups[g].cost += d.cost; groups[g].acc += d.acc; groups[g].items.push(d); });
    const accTotal = D.reduce((a, d) => a + d.acc, 0); const costGroups = Object.keys(groups).filter(g => g !== 'مجمع'); const costTotal = costGroups.reduce((a, g) => a + groups[g].cost, 0);
    let h = '<div class="card"><h3>جدول الأصول الثابتة والإهلاك</h3><div class="hint">التكلفة من أرصدة حسابات الأصول الثابتة (11) ومجمع الإهلاك (116) في الميزان. النسب افتراضية حسب فئة الأصل زي جدول الإهلاك (سيارات/هواتف 20% = 5 سنين، حاسب 25% = 4 سنين، معدات/أثاث 10% = 10 سنين، مباني 3.03% = 33 سنة، أراضي/تحت التنفيذ صفر) وقابلة للتعديل، وتحسب إهلاك القسط الثابت على التكلفة. اعتمد نسب الإهلاك المحاسبية المعتمدة في شركتك.</div>';
    const rows = costGroups.map(g => { const r = ST.dep[g] === undefined ? (DEPDEF[g] !== undefined ? DEPDEF[g] : 10) : ST.dep[g]; const annual = groups[g].cost * r / 100; return { g, cost: groups[g].cost, r, annual }; });
    h += '<div class="tbl"><table><thead><tr><th>المجموعة</th><th>التكلفة</th><th>نسبة الإهلاك السنوية %</th><th>إهلاك السنة (محسوب)</th></tr></thead><tbody>' + rows.map(x => '<tr><td>' + esc(x.g) + '</td><td class="n">' + fmt(x.cost) + '</td><td><input type="number" data-dep="' + esc(x.g) + '" value="' + x.r + '" min="0" max="100" step="0.5" style="min-width:80px"></td><td class="n">' + fmt(x.annual) + '</td></tr>').join('') + '</tbody></table></div>';
    const annualTotal = rows.reduce((a, x) => a + x.annual, 0);
    h += '<div class="kpis">' + kpi('إجمالي التكلفة', fmt(costTotal)) + kpi('مجمع الإهلاك (من الميزان)', fmt(accTotal)) + kpi('صافي القيمة الدفترية', fmt(costTotal - accTotal), 'ok') + kpi('إهلاك سنوي متوقع', fmt(annualTotal)) + '</div>';
    const sched = []; let nbv = costTotal - accTotal, acc = accTotal; for (let y = 1; y <= 5; y++) { const d = Math.min(annualTotal, Math.max(nbv, 0)); acc += d; nbv -= d; sched.push(['السنة ' + y, R2(d), R2(acc), R2(nbv)]); }
    h += '<h3 style="margin-top:12px">جدول الإهلاك للسنوات القادمة</h3>' + tbl(['السنة', 'إهلاك السنة', 'المجمع', 'صافي القيمة الدفترية'], sched, { num: [1, 2, 3] }) + '</div>';
    h += '<div class="card"><h3>تفصيل الأصول</h3>' + tbl(['الكود', 'الحساب', 'النوع', 'التكلفة', 'مجمع الإهلاك'], D.filter(d => !d.isAcc).concat(D.filter(d => d.isAcc)).map(d => [d.code, d.name, d.isAcc ? 'مجمع إهلاك (يُخصم من الأصول، ليس أصلًا)' : 'أصل ثابت: ' + d.group, d.isAcc ? '' : R2(d.cost), d.isAcc ? R2(d.acc) : '']).concat([['', 'الإجمالي', '', R2(costTotal), R2(accTotal)], ['', 'صافي القيمة الدفترية (التكلفة − المجمع)', '', R2(costTotal - accTotal), '']]), { num: [3, 4] }) + '</div>';
    return h;
  }
  function depSummary() { const D = depData(); const cost = D.reduce((a, d) => a + d.cost, 0), acc = D.reduce((a, d) => a + d.acc, 0); return { cost, acc, nbv: cost - acc }; }

  // ------------------------------------------------------------ notes to the financial statements
  function notesData() {
    const B = ST.built, F = B.fin, M = B.merged, N = []; const co = ST.co.name || 'المنشأة';
    const lst = (nm, rows) => rows.filter(r => Math.abs(r.net) > 0.005).map(r => [(r['كود الحساب'] ? r['كود الحساب'] + ' — ' : '') + r['اسم الحساب'], R2(r.net)]);
    const faceItems = []; [['assetsFixed', F.bs.assetsFixed], ['assetsCurrent', F.bs.assetsCurrent], ['assetsOther', F.bs.assetsOther], ['liabCurrent', F.bs.liabCurrent], ['liabLong', F.bs.liabLong], ['liabOther', F.bs.liabOther], ['equity', F.bs.equity]].forEach(([k, sec]) => { if (sec) (sec.items || []).forEach(i => { const cat = bsCategory(i, sec.title); faceItems.push(Object.assign({}, i, { sec: sec.title, secKey: k, cat: cat[0], note: cat[1] })); }); });
    const faceNote = num => faceItems.filter(i => i.note === num);
    const faceRows = items => items.map(i => [(i.code ? i.code + ' — ' : '') + i.name, R2(i.v)]);
    const faceTot = items => R2(items.reduce((a, i) => a + i.v, 0)); // z100 notes tie to face groups, any chart/program
    N.push(['١. معلومات عامة', 'text', co + (ST.co.vat ? ' (الرقم الضريبي ' + ST.co.vat + ')' : '') + ' منشأة تعمل في المملكة العربية السعودية. القوائم المالية عن الفترة: ' + (ST.co.period || '(حدد الفترة في صفحة الميزانية)') + '. العملة الوظيفية وعملة العرض هي الريال السعودي.', 'حدّث بيانات المنشأة والفترة والرقم الضريبي قبل اعتماد القوائم، واذكر أي تغيير في النشاط أو الشكل القانوني إن وُجد.']);
    N.push(['٢. أساس الإعداد', 'text', 'أُعدت هذه القوائم من ميزان المراجعة المصدّر من النظام المحاسبي على أساس الاستحقاق والتكلفة التاريخية، والعرض والتصنيف متداول/غير متداول وأرقام المقارنة والإيضاحات وفق IAS 1، والأصول الثابتة وفق IAS 16، والإيراد من العقود مع العملاء وفق IFRS 15 (الذي حل محل IAS 18 من 2018، فلا يُستشهد بـ IAS 18). هذه مسودة مساعدة للإعداد ولا تغني عن مراجعة المحاسب القانوني أو اعتماد المعايير الدولية للتقرير المالي المعتمدة في المملكة (SOCPA).', 'اعتمد إطار التقرير المناسب لحجم المنشأة (IFRS أو IFRS للمنشآت الصغيرة والمتوسطة المعتمد في المملكة) وثبّته من فترة لأخرى.']);
    N.push(['٣. السياسات المحاسبية الهامة', 'text', 'الممتلكات والآلات والمعدات تظهر في صلب الميزانية بصافي القيمة الدفترية (التكلفة − مجمع الإهلاك) وفق IAS 16، والتكلفة والمجمع وحركة السنة في إيضاح ٧، ويُحمّل الإهلاك بطريقة القسط الثابت على العمر الإنتاجي. الذمم المدينة تظهر بالصافي بعد مخصص الديون المشكوك فيها إن وُجد. المخزون يُقيّم بالتكلفة أو صافي القيمة البيعية أيهما أقل. تُثبت الإيرادات وفق IFRS 15 عند وفاء التزام الأداء بنقل السيطرة على البضاعة أو الخدمة للعميل (نقطة زمنية أو على مدى زمني حسب العقد)، بالمبلغ المتوقع استحقاقه بعد خصم المرتجعات والخصومات المتغيرة، وتُعرض صافية. المصروفات تُثبت عند حدوثها.', 'راجع السياسات سنويًا خاصة الأعمار الإنتاجية وطريقة تقييم المخزون وسياسة مخصص الديون، وأفصح عن أي تغيير وأثره.']);
    const cashItems = faceNote('٤'); const cash = cashItems.map(i => ({ 'كود الحساب': i.code, 'اسم الحساب': i.name, net: i.v }));
    const cashNeg = cash.filter(r => r.net < -0.005);
    N.push(['٤. النقد وما في حكمه', 'table', ['البند', 'المبلغ (ريال)'], faceRows(cashItems).concat([['الإجمالي (في صلب الميزانية)', faceTot(cashItems)]]),
      'يمثل هذا البند النقدية بالصندوق والأرصدة لدى البنوك القابلة للسحب الفوري، وهي أكثر الأصول سيولة وتُستخدم لسداد الالتزامات قصيرة الأجل. التفصيل أعلاه من أرصدة حسابات الصندوق والبنوك في ميزان المراجعة، وإجماليه هو الرقم الظاهر ضمن الأصول المتداولة في قائمة المركز المالي.' + (cashNeg.length ? ' تنبيه: توجد أرصدة سالبة (' + cashNeg.map(r => r['كود الحساب'] + ' ' + r['اسم الحساب'] + ': ' + fmt(R2(r.net))).join('، ') + ')، والرصيد السالب في حساب نقدي/بنكي لا يُعرض عادة ضمن النقدية بل يُراجع: إما سحب على المكشوف يُعرض ضمن الخصوم، أو قيد/تسوية ناقصة.' : ''),
      'طابق كل حساب بنكي مع كشف البنك بتاريخ القوائم (تسوية بنكية) وعالج الفروقات المعلقة، وراجع أي رصيد سالب أو صغير متبقٍ في الصندوق، وافصل العهد والسلف عن النقدية لأنها ليست نقدًا متاحًا.']);
    if (B.cust) { const rec = B.cust.filter(c => c.balance > 0.005); const tot = rec.reduce((a, c) => a + c.balance, 0); const recFace = faceItems.filter(i => i.note === '٥' && /الذمم المدينة/.test(i.cat)); const otherFace5 = faceItems.filter(i => i.note === '٥' && !/الذمم المدينة/.test(i.cat)); const bk = ['b0', 'b1', 'b2', 'b3'].map(k => R2(rec.reduce((a, c) => a + c[k], 0))); N.push(['٥. الذمم المدينة التجارية (العملاء)', 'table', ['البند', 'المبلغ'], faceRows(recFace).concat([['إجمالي الذمم المدينة (في صلب الميزانية)', faceTot(recFace)], ['أرصدة العملاء المدينة من كشف العملاء (' + rec.length + ' عميل)', R2(tot)], ['فرق كشف العملاء عن الميزان', R2(tot - faceTot(recFace))], ['منها: 0-30 يوم', bk[0]], ['31-60 يوم', bk[1]], ['61-90 يوم', bk[2]], ['أكثر من 90 يوم', bk[3]], ['دفعات مقدمة من عملاء (أرصدة دائنة)', R2(-B.cust.filter(c => c.balance < 0).reduce((a, c) => a + c.balance, 0))]]).concat(faceRows(otherFace5)).concat(otherFace5.length ? [['إجمالي مدفوعات مقدمة وذمم أخرى (في صلب الميزانية)', faceTot(otherFace5)]] : []), 'تمثل الذمم المدينة التجارية مستحقات المنشأة لدى العملاء مقابل بضاعة أو خدمات قُدمت ولم تُحصّل بعد، وهي أصل متداول يُتوقع تحصيله خلال دورة التشغيل. أعمار الديون أعلاه توزع الأرصدة المدينة حسب قدمها، وكلما زاد عمر الرصيد زاد خطر عدم التحصيل. الدفعات المقدمة من العملاء التزام على المنشأة (إيراد لم يُكتسب بعد) ولا تُخصم من الذمم المدينة إلا إذا وُجد حق قانوني للمقاصة ونوّت المنشأة التسوية بالصافي.', 'ركّز التحصيل على شريحة أكثر من 90 يومًا، وطابق أرصدة العملاء الكبيرة بمصادقات أو كشوف حساب، وقدّر مخصص خسائر ائتمانية متوقعة وفق IFRS 9 للذمم المشكوك فيها بدل تركها بكامل قيمتها، وراجع الدفعات المقدمة القديمة: إما تنفيذ الالتزام أو ردها.']); }
    else { const recFace = faceItems.filter(i => i.note === '٥' && /الذمم المدينة/.test(i.cat)); const otherFace5 = faceItems.filter(i => i.note === '٥' && !/الذمم المدينة/.test(i.cat)); N.push(['٥. الذمم المدينة التجارية (العملاء)', 'table', ['البند', 'المبلغ (ريال)'], faceRows(recFace).concat([['إجمالي الذمم المدينة (في صلب الميزانية)', faceTot(recFace)]]).concat(faceRows(otherFace5)).concat(otherFace5.length ? [['إجمالي مدفوعات مقدمة وذمم أخرى (في صلب الميزانية)', faceTot(otherFace5)]] : []), 'تمثل الذمم المدينة مستحقات المنشأة لدى العملاء مقابل مبيعات أو خدمات لم تُحصّل بعد. لا تتوفر هنا أعمار ديون لأن كشف حساب العملاء غير محمّل، فالرقم من ميزان المراجعة فقط. الدفعات المقدمة التزام لا يُخصم من الذمم إلا بحق مقاصة قانوني.', 'حمّل كشف حساب العملاء لعرض أعمار الديون، وطابق الأرصدة الكبيرة، وقدّر مخصص خسائر ائتمانية متوقعة وفق IFRS 9، وتابع التحصيل خاصة الأرصدة القديمة.']); }
    { const nonAR = r => !/عميل|عملاء|customer|receivable|مدينون/i.test(String(r['اسم الحساب'] || '') + ' ' + String(r['المستوى الثالث'] || '')); let ir = M.t.rows.filter(r => r.posting && /^(1203|1213)/.test(r['كود الحساب']) && nonAR(r)); const l3 = M.t.rows.filter(r => r.posting && /المخ|inventor|stock/i.test(String(r['المستوى الثالث'] || '')) && nonAR(r)); if (l3.length) ir = ir.concat(l3.filter(r => !ir.includes(r))); if (!ir.length) ir = M.t.rows.filter(r => r.posting && /مخزون|بضاع|inventory|stock/i.test(String(r['اسم الحساب'] || '')) && nonAR(r)); const invNeg = ir.filter(r => r.net < -0.005);
    N.push(['٦. المخزون وأعمال تحت التنفيذ', 'table', ['البند', 'المبلغ (ريال)'], faceRows(faceNote('٦')).concat([['الإجمالي (في صلب الميزانية)', faceTot(faceNote('٦'))]]),
      'يمثل المخزون البضاعة والمواد المحتفظ بها للبيع أو للاستخدام في تنفيذ المشاريع، والأعمال تحت التنفيذ تكاليف مشاريع لم تُسلّم أو لم يُعترف بإيرادها بعد. يُقاس المخزون بالتكلفة أو صافي القيمة البيعية أيهما أقل وفق IAS 2، وتشمل التكلفة ثمن الشراء والتكاليف المباشرة للوصول بالمخزون إلى حالته ومكانه الحاليين. التفصيل أعلاه من حسابات المخزون في ميزان المراجعة وإجماليه ضمن الأصول المتداولة.' + (invNeg.length ? ' تنبيه: توجد أرصدة مخزون سالبة (' + invNeg.map(r => r['كود الحساب'] + ' ' + r['اسم الحساب'] + ': ' + fmt(R2(r.net))).join('، ') + ') وهي مؤشر على صرف/بيع قبل إثبات الشراء أو خطأ ترحيل يجب تصحيحه.' : '') + (!faceNote('٦').length ? ' لا توجد أرصدة مخزون ظاهرة في البيانات المحمّلة؛ إن كان لدى المنشأة مخزون فعلي فهو غير مسجل ويجب إثباته بعد الجرد.' : ''),
      'اعمل جردًا فعليًا دوريًا وطابقه بالدفاتر وعالج الفروقات، وراجع الأصناف بطيئة الحركة أو التالفة واخفضها لصافي القيمة البيعية، واربط صرف المواد بالمشاريع/مراكز التكلفة حتى لا تبقى تكلفة مشروع في المخزون أو العكس.']); }
    const dd = depSummary(); const depRows = depData().filter(d => Math.abs(d.cost) > 0.005 || Math.abs(d.acc) > 0.005).map(d => [d.code + ' ' + d.name + (d.isAcc ? ' (مجمع إهلاك يُخصم من الأصول)' : ''), R2(d.isAcc ? -d.acc : d.cost)]);
    N.push(['٧. الممتلكات والآلات والمعدات (IAS 16)', 'table', ['البند', 'المبلغ'], depRows.concat([['إجمالي التكلفة', R2(dd.cost)], ['مجمع الإهلاك (يُخصم)', R2(-dd.acc)], ['صافي القيمة الدفترية (تفصيل الإيضاح)', R2(dd.nbv)], ['الأصول الثابتة في صلب الميزانية', R2(F.bs.assetsFixed.total)], ['فرق الإيضاح عن صلب الميزانية', R2(dd.nbv - F.bs.assetsFixed.total)], ['مصروف الإهلاك للفترة', R2(F.dep)]]), 'تظهر الممتلكات والآلات والمعدات في صلب الميزانية بصافي القيمة الدفترية (التكلفة − مجمع الإهلاك) وفق IAS 16، والتفصيل أعلاه يبين تكلفة كل أصل ومجمع إهلاكه. مجمع الإهلاك حساب مقابل للأصول يُخصم من التكلفة ولا يظهر ضمن الخصوم مهما كان كوده في دليل الحسابات (حتى لو بدأ بـ2). تشمل التكلفة ثمن الشراء والتكاليف المباشرة اللازمة لتشغيل الأصل في الغرض المقصود.', 'راجع أن كل أصل مسجل موجود فعليًا وله مستند شراء، وأن مصاريف التشغيل والصيانة العادية لا تُرسمل، وأن التكاليف المباشرة للاقتناء (نقل، تركيب، رسوم تسجيل) داخلة في التكلفة لا مصروفة، وحدّث الأعمار الإنتاجية ونسب الإهلاك وطابق مصروف إهلاك الفترة مع حركة المجمع.']);
    N.push(['٨. الأطراف ذات العلاقة (جاري الشركاء)', 'table', ['الحساب', 'الرصيد (مدين + / دائن −)'], faceNote('٨').map(i => [(i.code ? i.code + ' — ' : '') + i.name, R2(/^assets/.test(i.secKey) ? i.v : -i.v)]).concat([['الصافي (مدين + / دائن −)', R2(faceNote('٨').reduce((a, i) => a + (/^assets/.test(i.secKey) ? i.v : -i.v), 0))]]), 'أرصدة جاري الشركاء تمثل معاملات المنشأة مع ملاكها وأطراف ذات علاقة وتُفصح وفق IAS 24. الرصيد المدين يعني مستحقًا على الشريك (سحوبات أو رأس مال غير مسدد)، والدائن يعني مستحقًا للشريك على المنشأة.', 'وثّق طبيعة كل رصيد (رأس مال غير مسدد، سحوبات، تمويل شريك) لأنها تؤثر على الزكاة والسيولة، واعتمد شروط السداد كتابة، وراجع الحركات الكبيرة أو غير المعتادة.']);
    N.push(['٩. الموردون والذمم الدائنة والخصوم المتداولة', 'table', ['البند', 'المبلغ (ريال)'], F.bs.liabCurrent.items.map(i => [i.code + ' — ' + i.name, R2(i.v)]).concat([['إجمالي الخصوم المتداولة (في صلب الميزانية)', R2(F.bs.liabCurrent.total)]]), 'تمثل الذمم الدائنة التزامات المنشأة مقابل بضاعة وخدمات استلمتها ولم تسدد قيمتها بعد، وهي خصوم متداولة تستحق خلال سنة أو دورة التشغيل.', 'طابق أرصدة الموردين الكبيرة بكشوفهم، وراجع الأرصدة القديمة أو المدينة ضمن الموردين (دفعات مقدمة تُعرض أصلًا)، وخطط السداد بما يحافظ على السيولة دون تأخير يضر بالعلاقة أو يرتب غرامات.']);
    const vatAcc = M.t.rows.filter(r => r.posting && (/^215/.test(r['كود الحساب']) || IN_VAT_RE.test(String(r['اسم الحساب'] || '')) || /\bvat\b|value added/i.test(String(r['اسم الحساب'] || '')) || (VAT_ANY_RE.test(String(r['اسم الحساب'] || '')) && /^[12]/.test(r['كود الحساب'] || '')))); N.push(['١٠. ضريبة القيمة المضافة', 'table', ['كود الحساب', 'البند', 'المبلغ'], vatAcc.filter(r => Math.abs(r.net) > 0.005).map(r => [String(r['كود الحساب'] || ''), r['اسم الحساب'], R2(r.net)]).concat([['', 'ضريبة مستحقة في صلب الميزانية', faceTot(faceNote('١٠'))], ['', 'الصافي (دائن = مستحق للهيئة)', R2(-sumNet(vatAcc))]]), 'يمثل هذا البند ضريبة القيمة المضافة المحصلة من العملاء والمدفوعة للموردين وصافي المستحق لهيئة الزكاة والضريبة والجمارك أو المسترد منها عن الفترة.', 'طابق الصافي مع إقرار الفترة وقيود التسوية والسداد، وراجع الفواتير ذات الضريبة غير القابلة للخصم، ولا تترك رصيدًا مرحلًا دون تفسير.']);
    N.push(['١١. رأس المال وحقوق الملكية', 'table', ['البند', 'المبلغ'], F.bs.equity.items.map(i => [i.name, R2(i.v)]).concat([['صافي ربح (خسارة) الفترة', R2(F.net)], ['إجمالي حقوق الملكية', R2(F.bs.equity.total + F.net)]]), 'تمثل حقوق الملكية حق الشركةك المتبقي في أصول المنشأة بعد خصم الخصوم، وتشمل رأس المال والاحتياطيات والأرباح المرحلة ونتيجة الفترة الحالية لأن الميزان لم يُقفل بعد.', 'تأكد أن رأس المال المسجل مطابق لعقد التأسيس والسجل التجاري وأن المسدد منه موثق، وراجع توزيعات الأرباح والسحوبات وأثرها على السيولة والزكاة.']);
    N.push(['١٢. الإيرادات', 'table', ['البند', 'المبلغ (ريال)'], F.items.rev.items.map(i => [i.name, R2(i.v)]).concat([['الإجمالي', R2(F.items.rev.total)]]), 'تُثبت الإيرادات وفق IFRS 15 عند وفاء التزام الأداء بنقل السيطرة على البضاعة أو الخدمة للعميل، بالمبلغ المتوقع استحقاقه صافيًا بعد المرتجعات والخصومات، ولا تشمل ضريبة القيمة المضافة المحصلة لحساب الهيئة.', 'اربط الإيراد بالمستخلصات والفواتير والعقود، وراجع الإيرادات غير المفوترة أو المفوترة مقدمًا، وتأكد من قطع الفترة (لا إيراد قبل التسليم/الإنجاز).']);
    N.push(['١٣. تكلفة المبيعات', 'table', ['البند', 'المبلغ (ريال)'], F.items.cogs.items.map(i => [i.name, R2(i.v)]).concat([['الإجمالي', R2(F.cogs)]]), 'تمثل تكلفة المبيعات التكاليف المباشرة للبضاعة المباعة أو المشاريع المنفذة (مواد، عمالة مباشرة، مقاولو باطن) المقابلة لإيرادات الفترة، والفرق بينها وبين الإيرادات هو مجمل الربح.', 'اربط التكلفة بالمشاريع ومراكز التكلفة، وراجع هامش كل مشروع: هامش سالب أو مرتفع جدًا غالبًا خطأ ربط أو تكلفة ناقصة، وطابق صرف المواد بالمخزون.']);
    N.push(['١٤. المصروفات الإدارية والعمومية والبيعية', 'table', ['البند', 'المبلغ (ريال)'], F.items.exp.items.map(i => [(i.code ? i.code + ' — ' : '') + i.name, R2(i.v)]).concat([['الإجمالي (كل المصروفات عدا تكلفة المبيعات)', R2(F.items.exp.total)]]), 'تشمل المصروفات التشغيلية غير المباشرة اللازمة لإدارة المنشأة وبيع منتجاتها وخدماتها، وتُثبت عند حدوثها بصرف النظر عن السداد، مع تحميل الفترة بما يخصها من مصروفات مقدمة ومستحقة.', 'راجع المصروفات الكبيرة أو غير المتكررة، وتأكد من إثبات المستحقات (رواتب، إيجارات، خدمات) واستبعاد المصروفات الشخصية أو الرأسمالية من مصروفات الفترة.']);
    N.push(['١٥. الزكاة وضريبة الدخل', 'text', 'تُحتسب الزكاة وفق لائحة جباية الزكاة الصادرة من هيئة الزكاة والضريبة والجمارك. انظر ورقة العمل في صفحة «الضريبة والزكاة». المبلغ المحتسب مسودة ولا يمثل إقرارًا مقدمًا.', 'طابق الوعاء مع القوائم المعتمدة وأرصدة تاريخ الإقرار، ووثّق طبيعة جاري الشركاء ورأس المال غير المسدد قبل التقديم.']);
    N.push(['١٦. الأحداث اللاحقة والالتزامات المحتملة', 'text', 'لا توجد أحداث لاحقة أو التزامات محتملة جوهرية معروفة للإدارة حتى تاريخ إعداد هذه القوائم. (يعدّل هذا النص حسب الواقع.)', 'اسأل الإدارة والمستشار القانوني عن القضايا والضمانات والارتباطات الرأسمالية قبل اعتماد القوائم وعدّل النص حسب الواقع.']);
    return N;
  }
  function noteHTML(N) { return N.map(n => { const num = String(n[0]).replace(/[^0-9٠-٩].*$/, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const expl = n[1] === 'text' ? n[2] : n[4], rec = n[1] === 'text' ? n[3] : n[5];
    return '<section class="note rh-note" id="rh-note-' + num + '"><h4>' + esc(n[0]) + '</h4>' +
      (expl ? '<p class="rh-note-text">' + esc(expl) + '</p>' : '') +
      (n[1] === 'table' ? tbl(n[2], n[3], { num: n[2].map((h, i) => i).filter(i => i > 0 && /مبلغ|رصيد/.test(n[2][i])), limit: 200 }) : '') +
      (rec ? '<div class="rh-note-rec"><b>توصية / ملاحظة مراجعة:</b> ' + esc(rec) + '</div>' : '') + '</section>'; }).join(''); }
  function notesSectionHTML() { try { return '<div class="card rh-notes-card"><h3>الإيضاحات المتممة للقوائم المالية</h3><div class="hint">اضغط رقم الإيضاح في القائمة للوصول إلى شرحه وتفصيله وتوصية المراجعة هنا. الأرقام من نفس بيانات القوائم أعلاه.</div>' + noteHTML(notesData()) + '</div>'; } catch (e) { return '<div class="card rh-notes-card"><h3>الإيضاحات المتممة للقوائم المالية</h3><div class="hint" style="color:#b91c1c;font-weight:700">تعذّر توليد الإيضاحات من البيانات المحمّلة: ' + esc(e && e.message || e) + ' — حدّث البيانات من ' + progLabel() + ' ثم أعد المحاولة.</div></div>'; } }
  function notes() { if (!need('fin')) return drop() + noData(); return '<div class="card"><h3>الإيضاحات المتممة للقوائم المالية</h3>' + coHead() + '<div class="hint">تتولد تلقائيًا من بياناتك: شرح كامل وتفصيل بالأرقام وتوصية مراجعة لكل إيضاح. عدّل النص في Excel/Word بعد التصدير لو احتجت.</div>' + noteHTML(notesData()) + '</div>'; }

  // ------------------------------------------------------------ customers / suppliers
  function custRows() {
    const B = ST.built; const cl = {}; const nn = x => String(x || '').replace(/[()\-]/g, ' ').replace(/\s+/g, ' ').trim(); const clN = {}; if (B.clients) B.clients.t.rows.forEach(r => { cl[A.custAcc(r['الكود'])] = r; clN[nn(r['اسم العميل'] || r['الاسم'])] = r; }); const tbm = {}; if (B.merged) B.merged.t.rows.forEach(r => tbm[r['كود الحساب']] = r);
    const rows = (B.cust || []).map(c => { const k = clN[nn(c.name)] || cl[c.code] || {}; const t = tbm[c.code]; const tbBal = t ? t.net : null; return { c, kind: k['نوع العميل'] || '', vat: k['الرقم الضريبي'] || '', region: k['المنطقة'] || '', tbBal, diff: tbBal === null ? null : R2(c.balance - tbBal) }; });
    return rows;
  }
  function cust() {
    const B = ST.built; if (!B || (!B.cust && !B.clients)) return drop() + noData('ارفع كشف حساب العميل (وقائمة العملاء لإضافة الرقم الضريبي والنوع).');
    const rows = custRows(); let h = '';
    if (B.cust) {
      const pos = B.cust.filter(c => c.balance > 0.005), neg = B.cust.filter(c => c.balance < -0.005); const sum = k => R2(pos.reduce((a, c) => a + c[k], 0));
      h += '<div class="kpis">' + kpi('عدد العملاء', B.cust.length) + kpi('أرصدة مدينة', fmt(pos.reduce((a, c) => a + c.balance, 0)), 'bad') + kpi('دفعات مقدمة (دائنة)', fmt(-neg.reduce((a, c) => a + c.balance, 0)), 'ok') + kpi('متأخرات أكثر من 90 يوم', fmt(sum('b3')), 'bad') + kpi('إجمالي الفواتير', fmt(B.cust.reduce((a, c) => a + c.invoiced, 0))) + kpi('إجمالي التحصيل', fmt(B.cust.reduce((a, c) => a + c.collected, 0)), 'ok') + '</div>';
      const diffs = rows.filter(r => r.diff !== null && Math.abs(r.diff) > 0.5);
      h += '<div class="card"><h3>أرصدة العملاء وأعمار الديون</h3><div class="hint">العمر: يوزع الرصيد المدين على أحدث الفواتير للخلف، بتاريخ آخر حركة في الكشف. عمود «فرق الميزان» يقارن رصيد الكشف برصيد حساب العميل في ميزان المراجعة' + (diffs.length ? ': <b>' + diffs.length + ' عميل بفرق</b>' : ': لا توجد فروق') + '.</div>' +
        tbl(['كود', 'العميل', 'النوع', 'الرقم الضريبي', 'رصيد الكشف', 'رصيد الميزان', 'فرق الميزان', 'فواتير', 'تحصيل', 'مرتجع', '0-30', '31-60', '61-90', '+90', 'آخر دفعة'], rows.map(r => [r.c.code, r.c.name, r.kind, r.vat, R2(r.c.balance), r.tbBal === null ? '' : R2(r.tbBal), r.diff === null ? '' : r.diff, R2(r.c.invoiced), R2(r.c.collected), R2(r.c.returns), R2(r.c.b0), R2(r.c.b1), R2(r.c.b2), R2(r.c.b3), r.c.lastPay]), { num: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13], limit: 300 }) + '</div>';
      if (B.merged) { const have = {}; B.cust.forEach(c => have[c.code] = 1); const miss = T3(B.merged, 'العملاء').filter(r => !have[r['كود الحساب']] && Math.abs(r.net) > 0.5); if (miss.length) h += '<div class="card"><h3>عملاء في الميزان بلا كشف حساب (' + miss.length + ')</h3>' + tbl(['الكود', 'العميل', 'الرصيد'], miss.map(r => [r['كود الحساب'], r['اسم الحساب'], R2(r.net)]), { num: [2] }) + '</div>'; }
    } else h += '<div class="card"><h3>قائمة العملاء</h3>' + tbl(B.clients.t.cols, B.clients.t.rows.map(r => B.clients.t.cols.map(c => r[c])), { limit: 300 }) + '</div>';
    return h;
  }
  function sup() {
    const B = ST.built; if (!B || !B.sup) return drop() + noData('ارفع قائمة الموردين.'); const tbm = {}; if (B.merged) B.merged.t.rows.forEach(r => tbm[r['كود الحساب']] = r);
    const nn = x => String(x || '').replace(/[()\-]/g, ' ').replace(/\s+/g, ' ').trim(), tbn = {}; if (B.merged) B.merged.t.rows.forEach(r => { if (/^2211\d{3}$/.test(String(r['كود الحساب']))) tbn[nn(r['اسم الحساب'])] = r; });
    const rows = B.sup.t.rows.map(r => { const t = tbn[nn(r['اسم المورد'])] || tbm[A.supAcc(r['الكود'])]; return [r['الكود'], r['اسم المورد'], r['الرقم الضريبي'], r['رقم تعريف التسجيل'], t ? R2(-t.net) : '', r['العنوان']]; });
    const nov = B.sup.t.rows.filter(r => !r['الرقم الضريبي']).length; const bal = rows.reduce((a, r) => a + (r[4] || 0), 0);
    const pipe = (B.pipes || []).find(x => x.key === 'sup'), raw = pipe && pipe.raw || [], hr = raw.findIndex(r => (r || []).some(c => String(c).trim() === 'الكود')), hd = hr >= 0 ? raw[hr].map(c => String(c).trim()) : [], iC = hd.indexOf('الكود'), iT = hd.indexOf('الهاتف'), iM = hd.findIndex(c => /جوال|موبايل/.test(c)), ph = {}; if (hr >= 0) raw.slice(hr + 1).forEach(r => { ph[String(r[iC]).trim()] = [iT >= 0 ? r[iT] : '', iM >= 0 ? r[iM] : ''].map(x => String(x || '').trim()).filter(Boolean).join(' / '); });
    const deb = rows.filter(r => r[4] !== '' && r[4] < -0.005).map(r => [r[0], r[1], ph[String(r[0]).trim()] || 'غير مسجل', r[2] || '', Math.abs(r[4])]).sort((a, b) => b[4] - a[4]); const debT = R2(deb.reduce((a, r) => a + r[4], 0)), noPh = deb.filter(r => r[2] === 'غير مسجل').length;
    const debCard = '<div class="card" style="border:2px solid #b45309"><h3>موردون برصيد مدين</h3><div class="hint"><b>العدد: ' + deb.length + ' · الإجمالي: ' + fmt(debT) + '</b>' + (noPh ? ' · بدون رقم هاتف مسجل: ' + noPh + ' من ' + deb.length : '') + '.</div>' + (deb.length ? tbl(['الكود', 'المورد', 'الهاتف / الجوال', 'الرقم الضريبي', 'الرصيد المدين'], deb, { num: [4], limit: 300 }) : '<div class="hint">لا يوجد.</div>') + '</div>';
    return debCard + '<div class="kpis">' + kpi('عدد الموردين', rows.length) + kpi('إجمالي المستحق للموردين (دائن +)', fmt(bal)) + kpi('بدون رقم ضريبي', nov, nov ? 'bad' : 'ok') + '</div><div class="card"><h3>الموردون</h3><div class="hint">الرصيد من ميزان المراجعة (الربط بالاسم أولًا، ثم بالكود: حساب 2211 + آخر 3 أرقام، لأن أكواد ملف الموردين لا تطابق أكواد الحسابات لبعض الموردين). الرصيد الموجب = مستحق لك عليه سداده، السالب = رصيد مدين.</div>' + tbl(['كود', 'المورد', 'الرقم الضريبي', 'رقم التسجيل', 'الرصيد', 'العنوان'], rows, { num: [4], limit: 300 }) + '</div>';
  }

  // ------------------------------------------------------------ projects
  function projData() {
    const B = ST.built || {};
    let base = B.proj;
    if (!base || !base.length) {
      // journal cost-center data (same source as comprehensive report profitability)
      try { const pp = window.__CONTRACTS && window.__CONTRACTS.profitability();
        if (pp && pp.rows && pp.rows.length) base = pp.rows.map(r => ({ project: r.project, sales: r.billed, cost: r.cost, byAcc: {}, customer: r.client || '', invoiced: r.billed, collected: r.collected, custBalance: null, contract: r.contract, margin: r.margin }));
      } catch (e) { }
    }
    if (!base || !base.length) {
      const D = ccData();
      if (D && D.names.length) base = D.names.map(n => { const L = D.L.filter(l => l.cc === n);
        return { project: n, sales: R2(L.reduce((t, l) => t + (/^4/.test(l.code) ? l.cr - l.dr : 0), 0)),
          cost: R2(L.reduce((t, l) => t + (/^[5-9]/.test(l.code) ? l.dr - l.cr : 0), 0)), byAcc: {} }; });
    }
    if (!base) return [];
    const names = (B.cust || []).map(c => c.name); const links = A.linkProjects(base, names, ST.link);
    const baseMap = {}; base.forEach(x => baseMap[x.project] = x);
    return A.profitability(base, links, B.cust || []).map(p => { const bx = baseMap[p.project] || {}; if (!p.customer && bx.customer) p.customer = bx.customer; if (p.invoiced === null && bx.invoiced !== undefined) p.invoiced = bx.invoiced; if (p.collected === null && bx.collected !== undefined) p.collected = bx.collected; const ex = +ST.extra[p.project] || 0; const cost = p.cost + ex; return Object.assign(p, { extra: ex, costAll: cost, profitAll: p.sales - cost, marginAll: p.sales ? (p.sales - cost) / p.sales * 100 : null }); });
  }
  // ------------------------------------------------------------ cost-center report from journal lines
  function ccSharesOf(l) { const raw = String(l.ccpct || '');
    if (raw.includes('%')) { const parts = []; const re = /([^,()]+?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\)/g; let m;
      while ((m = re.exec(raw))) if (m[1].trim()) parts.push([m[1].trim(), +m[2] / 100]);
      const tot = parts.reduce((a, p) => a + p[1], 0); if (parts.length && tot > 0) return parts.map(p => [p[0], p[1] / tot]); }
    const names = String(l.cc || '').split(' + ').map(x => x.trim()).filter(Boolean);
    return names.map(n => [n, 1 / names.length]); }
  function ccData() {
    const S = H().S; const d = (S.ds || []).find(x => x.headers.includes('مركز التكلفة') && x.headers.includes('مدين') && x.headers.includes('دائن') && x.headers.includes('كود الحساب')); if (!d) return null;
    const hx = n => d.headers.indexOf(n), n = x => parseFloat(String(x).replace(/,/g, '')) || 0;
    const dt = x => { if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x))) return new Date(Math.round((+x - 25569) * 86400000)).toISOString().slice(0, 10); return String(x || '').slice(0, 10); };
    const allL = d.rows.map(r => ({ date: dt(r[hx('التاريخ')]), no: hx('رقم القيد') >= 0 ? r[hx('رقم القيد')] : '', ds: String(r[Math.max(hx('بيان السطر'), hx('بيان القيد'))] || ''), code: String(r[hx('كود الحساب')] || ''), acct: hx('الحساب') >= 0 ? String(r[hx('الحساب')] || '') : '', dr: n(r[hx('مدين')]), cr: n(r[hx('دائن')]), cc: String(r[hx('مركز التكلفة')] || '').trim(), ccpct: hx('نسبة مركز التكلفة') >= 0 ? String(r[hx('نسبة مركز التكلفة')] || '').trim() : '', src: hx('نوع المصدر') >= 0 ? String(r[hx('نوع المصدر')] || '') : '' }));
    // unified period filter (same state as customer/supplier statements); no filter = labelled cumulative
    const PF = window.__STMTST || {}, from = PF.from || '', to = PF.to || '';
    const L = allL.filter(l => (!from || l.date >= from) && (!to || l.date <= to));
    const names = {}; L.forEach(l => { ccSharesOf(l).forEach(([c]) => { names[c] = (names[c] || 0) + 1; }); });
    const unalloc = { rev: 0, cost: 0 }; L.forEach(l => { if (!ccSharesOf(l).length) { if (/^4/.test(l.code)) unalloc.rev += l.cr - l.dr; else if (/^[5-9]/.test(l.code)) unalloc.cost += l.dr - l.cr; } });
    return { L, unalloc, from, to, periodLabel: (from || to) ? ('الفترة ' + (from || 'من البداية') + ' → ' + (to || 'للنهاية') + ' (نفس فلتر كشوف العملاء والموردين)') : 'تراكمي: كل القيود المحمّلة (لا فلتر فترة مختار)', names: Object.keys(names).sort((a, b) => names[b] - names[a]), counts: names, untagged: L.filter(l => !l.cc).length };
  }
  function ccFile() {
    const B = ST.built, rows = B.cc.t.rows, P = B.proj || []; const names = P.map(p => p.project); const cur = names.includes(ST.ccSelF) ? ST.ccSelF : names[0]; ST.ccSelF = cur; const p = P.find(x => x.project === cur) || {};
    const L = rows.filter(r => r['Project Name'] === cur); let h = '<div class="card"><h3>تقرير مركز التكلفة (من ملف تقرير دفترة المرفوع — تراكمي كما في الملف، لا يخضع لفلتر الفترة)</h3><div class="row"><label>مركز التكلفة<select id="ccselF">' + names.map(x => '<option value="' + esc(x) + '"' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label></div>';
    h += (ccWarn || unWarn ? '<div class="hint" style="border:2px solid #b45309;padding:6px">' + [ccWarn, unWarn].filter(Boolean).join('<br>') + '</div>' : '') + '<div class="kpis">' + kpi('عدد السطور', L.length) + kpi('مبيعات', fmt(R2(p.sales || 0))) + kpi('تكاليف', fmt(R2(p.cost || 0))) + kpi('الربح / (الخسارة)', fmt(R2((p.sales || 0) - (p.cost || 0)))) + '</div>';
    const cols = Object.keys(L[0] || {}).filter(k => !/^(Index|Month|Year)$/.test(k)); h += tbl(cols, L.slice(0, 1000).map(r => cols.map(k => r[k])), { limit: 1000 });
    return h + '<div class="hint">المصدر: ملف «تقرير مراكز التكلفة» من دفترة (التقارير > الحسابات العامة). لم يُختبر على ملفه الحقيقي بعد إلا بنفس تنسيق العينة.</div></div>';
  }
  function ccrep() {
    const B0 = ST.built, hasF = !!(B0 && B0.cc && B0.proj && B0.proj.length); const D = ccData(); let h = drop();
    if (hasF && (!D || ST.ccSrc === 'file')) { return h + '<div class="card"><div class="row"><button class="b" data-ccs="j"' + (D ? '' : ' disabled') + '>المصدر: قيود اليومية</button><button class="b g" data-ccs="f">المصدر: ملف تقرير دفترة</button></div></div>' + ccFile(); }
    if (hasF) h += '<div class="card"><div class="row"><button class="b g" data-ccs="j">المصدر: قيود اليومية</button><button class="b" data-ccs="f">المصدر: ملف تقرير دفترة (مرفوع)</button></div></div>'; if (!D) return h + noData('لا توجد قيود يومية بعمود «مركز التكلفة». اسحب القيود من دفترة أو ارفع ملف القيود (يجب أن يحوي: التاريخ، كود الحساب، مدين، دائن، مركز التكلفة).');
    if (!D.names.length) return h + noData('القيود المحمّلة لا تحمل أي مركز تكلفة (' + D.untagged + ' سطر بلا مركز).');
    const cur = ST.ccSel && D.names.includes(ST.ccSel) ? ST.ccSel : D.names[0]; ST.ccSel = cur;
    const share = l => { const p = ccSharesOf(l).find(x => x[0] === cur); return p ? p[1] : 0; };
    const L = D.L.filter(l => share(l) > 0), sum = f => L.reduce((t, l) => t + f(l) * share(l), 0);
    const rev = sum(l => /^4/.test(l.code) ? l.cr - l.dr : 0), cost = sum(l => /^[5-9]/.test(l.code) ? l.dr - l.cr : 0), td = sum(l => l.dr), tc = sum(l => l.cr);
    const margin = rev > 0.01 ? (rev - cost) / rev * 100 : null;
    const ccWarn = (rev > 0.01 && cost <= 0.01) ? '⚠ إيراد بلا تكلفة مسجلة على المركز: الربح والهامش وهميان، التكلفة غالبًا بدون مركز أو على مركز تاني.'
      : (margin !== null && margin >= 50) ? '⚠ هامش مسجل ' + margin.toFixed(1) + '% غير معقول: تكلفة المركز ناقصة غالبًا، وده ربح مسجل قبل التكاليف غير الموزعة مش ربح حقيقي.' : '';
    const unWarn = (Math.abs(D.unalloc.rev) > 0.01 || Math.abs(D.unalloc.cost) > 0.01) ? '⚠ غير موزع على مراكز في الفترة: إيراد ' + fmt(R2(D.unalloc.rev)) + ' وتكلفة ' + fmt(R2(D.unalloc.cost)) + ' — ربحية أي مركز ناقصة بمقدار نصيبه منها.' : '';
    h += '<div class="card"><h3>تقرير مركز التكلفة — ' + esc(D.periodLabel) + '</h3><div class="row"><label>مركز التكلفة<select id="ccsel">' + D.names.map(x => '<option value="' + esc(x) + '"' + (x === cur ? ' selected' : '') + '>' + esc(x) + ' (' + D.counts[x] + ' سطر)</option>').join('') + '</select></label><button class="b g" id="ccx">تحميل Excel لهذا المركز</button></div>';
    h += '<div class="kpis">' + kpi('عدد السطور', L.length) + kpi('إجمالي المدين', fmt(R2(td))) + kpi('إجمالي الدائن', fmt(R2(tc))) + kpi('إيرادات (حسابات 4)', fmt(R2(rev))) + kpi('تكاليف ومصروفات (حسابات 5 إلى 9)', fmt(R2(cost))) + kpi('الربح المسجل / (الخسارة)', fmt(R2(rev - cost))) + '</div>';
    const by = {}; L.forEach(l => { const k = l.code + ' - ' + l.acct; const o = by[k] || (by[k] = { dr: 0, cr: 0, n: 0 }); o.dr += l.dr * share(l); o.cr += l.cr * share(l); o.n++; });
    h += '<h4>حسب الحساب</h4>' + tbl(['الحساب', 'عدد السطور', 'مدين', 'دائن', 'الصافي (مدين − دائن)'], Object.keys(by).sort().map(k => [k, by[k].n, R2(by[k].dr), R2(by[k].cr), R2(by[k].dr - by[k].cr)]), { num: [1, 2, 3, 4] });
    h += '<h4>قيود اليومية لهذا المركز (' + L.length + ')</h4>' + tbl(['التاريخ', 'رقم القيد', 'الحساب', 'البيان', 'مدين', 'دائن', 'نوع المصدر'], L.slice().sort((a, b) => a.date.localeCompare(b.date)).map(l => [l.date, l.no, l.code + ' - ' + l.acct, l.ds, R2(l.dr), R2(l.cr), l.src]), { num: [4, 5], limit: 1000 });
    const B = ST.built; if (B && B.sales && B.sales.rows.length) { const ks = Object.keys(B.sales.rows[0]).filter(k => /مشروع|مركز|project|cost/i.test(k)); const inv = ks.length ? B.sales.rows.filter(r => ks.some(k => String(r[k]).trim() === cur)) : [];
      h += '<h4>فواتير مبيعات مرتبطة بالمركز (' + inv.length + ')</h4>' + (ks.length ? tbl(Object.keys(B.sales.rows[0]).slice(0, 10), inv.slice(0, 500).map(r => Object.keys(B.sales.rows[0]).slice(0, 10).map(k => r[k])), {}) : '<div class="hint">تقرير المبيعات المحمّل لا يحوي عمود مشروع أو مركز تكلفة.</div>'); }
    h += '<div class="hint">المصدر: عمود مركز التكلفة في قيود اليومية. سطور بلا مركز تكلفة: ' + D.untagged + ' (غير مشمولة). الإيرادات والتكاليف تُحسب بأول رقم من كود الحساب (4 إيرادات، 5 إلى 9 تكاليف ومصروفات) وهذا افتراض راجعه. ملاحظة: واجهة دفترة لا تُرجع مركز التكلفة داخل سطور القيد، فإن ظهرت أعمدة المركز فارغة فاسحب بأرقام المراكز من شاشة الاتصال أو ارفع تقرير مراكز التكلفة من دفترة. لم يُختبر على قيود دفترة الحقيقية بعد.</div></div>';
    return h;
  }
  function ccExport() { const D = ccData(); if (!D) return; const L = D.L.filter(l => l.cc === ST.ccSel); H().download([['قيود المركز', [['التاريخ', 'رقم القيد', 'كود الحساب', 'الحساب', 'البيان', 'مدين', 'دائن', 'نوع المصدر']].concat(L.map(l => [l.date, l.no, l.code, l.acct, l.ds, R2(l.dr), R2(l.cr), l.src])), [14, 12, 12, 26, 36, 14, 14, 14]]], 'مركز-تكلفة-' + String(ST.ccSel).replace(/[\\/:*?"<>|]/g, '_') + '.xlsx'); }
  function proj() {
    const B = ST.built || {}; const P = projData(); if (!P.length) return drop() + noData('ارفع تقرير مراكز التكلفة أو قيود يومية فيها مركز تكلفة.'); const names = (B.cust || []).map(c => c.name).sort();
    const tot = k => P.reduce((a, p) => a + (p[k] || 0), 0); const win = P.filter(p => p.profitAll > 0).length;
    let h = '<div class="kpis">' + kpi('عدد المشاريع', P.length) + kpi('إجمالي المبيعات', fmt(tot('sales'))) + kpi('إجمالي التكاليف', fmt(tot('costAll'))) + kpi('صافي الربح', fmt(tot('profitAll')), tot('profitAll') >= 0 ? 'ok' : 'bad') + kpi('هامش الربح', pct(tot('sales') ? tot('profitAll') / tot('sales') * 100 : null)) + kpi('رابحة / خاسرة', win + ' / ' + (P.length - win)) + '</div>';
    h += '<div class="card"><h3>لوحة ربحية المشاريع</h3><div class="hint">⚠ ربح المشروع هنا مسجل على مركزه فقط: أي إيراد أو تكلفة بدون مركز تكلفة مش داخلين، فالهامش العالي (٥٠٪ فأكثر) أو إيراد بلا تكلفة علامة تكلفة ناقصة مش ربح حقيقي. المبيعات والتكاليف من أستاذ مراكز التكلفة (حسابات 4 مبيعات و5 تكاليف). ربط المشروع بالعميل يتم تلقائيًا بتشابه الاسم ويمكنك تغييره. «تكاليف غير مسجلة» تضيفها يدويًا مثل ورقتك (تكاليف لم تسجل تخص الشركة).</div>';
    h += '<div class="tbl"><table><thead><tr><th>المشروع</th><th>العميل (ربط)</th><th>مبيعات</th><th>تكاليف مسجلة</th><th>تكاليف غير مسجلة</th><th>صافي الربح</th><th>هامش %</th><th>فواتير العميل</th><th>تحصيل</th><th>رصيد العميل</th></tr></thead><tbody>' + P.map((p, i) => '<tr class="' + (p.profitAll < 0 ? 'neg' : '') + '"><td>' + esc(p.project) + ((p.sales > 0.01 && p.cost <= 0.01) ? '<div style="color:#b45309;font-size:11px">⚠ إيراد بلا تكلفة مسجلة: الهامش وهمي</div>' : (p.marginAll !== null && p.marginAll >= 50) ? '<div style="color:#b45309;font-size:11px">⚠ هامش غير معقول: التكلفة ناقصة غالبًا</div>' : '') + '</td><td><select data-lk="' + i + '" style="min-width:150px;max-width:220px"><option value="">—</option>' + names.map(n => '<option' + (n === p.customer ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></td><td class="n">' + fmt(p.sales) + '</td><td class="n">' + fmt(p.cost) + '</td><td><input type="number" data-ex="' + i + '" value="' + (p.extra || '') + '" style="min-width:90px"></td><td class="n">' + fmt(p.profitAll) + '</td><td class="n">' + (p.marginAll === null ? '' : p.marginAll.toFixed(1)) + '</td><td class="n">' + (p.invoiced === null ? '' : fmt(p.invoiced)) + '</td><td class="n">' + (p.collected === null ? '' : fmt(p.collected)) + '</td><td class="n">' + (p.custBalance === null ? '' : fmt(p.custBalance)) + '</td></tr>').join('') + '</tbody></table></div></div>';
    h += '<div class="grid2"><div class="card"><h3>أعلى المشاريع ربحًا</h3>' + bars(P.slice().sort((a, b) => b.profitAll - a.profitAll).slice(0, 8).map(p => [p.project, p.profitAll])) + '</div><div class="card"><h3>أضعف المشاريع</h3>' + bars(P.slice().sort((a, b) => a.profitAll - b.profitAll).slice(0, 8).map(p => [p.project, p.profitAll])) + '</div></div>';
    h += '<div class="card"><h3>تكلفة المشروع حسب البند</h3><div class="row"><label>المشروع<select id="pj">' + P.map((p, i) => '<option value="' + i + '"' + (+ST.pj === i ? ' selected' : '') + '>' + esc(p.project) + '</option>').join('') + '</select></label></div>' + tbl(['البند', 'المبلغ'], Object.entries((P[+ST.pj || 0] || {}).byAcc || {}).sort((a, b) => b[1] - a[1]).map(x => [x[0], R2(x[1])]), { num: [1] }) + '</div>';
    return h;
  }
  window.__projData = () => projData();

  // ------------------------------------------------------------ sales
  function groupSum(rows, kf, vf) { const m = {}; rows.forEach(r => { const k = kf(r) || '—'; const o = m[k] || (m[k] = { k, v: 0, n: 0 }); o.v += vf(r); o.n++; }); return Object.values(m).sort((a, b) => b.v - a.v); }
  function sales() {
    const B = ST.built; if (!B || !B.sales) return drop() + noData('ارفع تقرير مبيعات البنود (xls).'); const rows = B.sales.rows; const tot = rows.reduce((a, r) => a + r['قبل الضريبة'], 0);
    let h = '<div class="kpis">' + kpi('سطور', rows.length) + kpi('إجمالي قبل الضريبة', fmt(tot)) + kpi('الضريبة', fmt(rows.reduce((a, r) => a + r['الضرائب'], 0))) + kpi('المرتجعات', fmt(rows.filter(r => r['نوع'] === 'مرتجع').reduce((a, r) => a + r['قبل الضريبة'], 0)), 'bad') + '</div>' + (B.sales.dup ? '<div class="card">ملفات المبيعات المرفوعة تحتوي نفس الفواتير. حذفت ' + B.sales.dup + ' سطرًا مكررًا بين الملفات.</div>' : '') + (B.sales.rep ? '<div class="card" style="border:2px solid #d9822b">⚠ <b>' + B.sales.rep + '</b> سطر مكرر حرفيًا داخل نفس الملف (نفس الفاتورة والبند والإجمالي والتاريخ). تُركت محسوبة لأن تكرار بند في الفاتورة قد يكون صحيحًا، لكن راجعها: قد تكون تصديرًا مكررًا.</div>' : '');
    const top = (title, arr) => '<div class="card"><h3>' + title + '</h3>' + bars(arr.slice(0, 10).map(x => [x.k, x.v])) + '</div>';
    h += '<div class="grid2">' + top('حسب العميل', groupSum(rows, r => r['Customer Name'], r => r['قبل الضريبة'])) + top('حسب البند', groupSum(rows, r => r.Item, r => r['قبل الضريبة'])) + top('حسب الموظف / المدخل', groupSum(rows, r => r.Employee || r.Owner, r => r['قبل الضريبة'])) + top('حسب الشهر', groupSum(rows, r => r.Date && r.Date.slice(0, 7), r => r['قبل الضريبة']).sort((a, b) => a.k < b.k ? -1 : 1)) + '</div>';
    if (B.stmt) { const si = {}; B.stmt.t.rows.forEach(r => { if (r['رقم الفاتورة']) si[String(r['رقم الفاتورة']).replace(/^0+/, '')] = r; }); const sl = {}; rows.filter(r => r['نوع'] === 'فاتورة').forEach(r => sl[String(r['Invoice Number']).replace(/^0+/, '')] = r);
      const onlyS = Object.keys(si).filter(k => !sl[k]), onlyL = Object.keys(sl).filter(k => !si[k]);
      h += '<div class="card"><h3>مطابقة الفواتير: المبيعات مقابل كشوف العملاء</h3><div class="hint">فواتير في كشوف العملاء ولا تظهر في تقرير المبيعات: <b>' + onlyS.length + '</b>. فواتير في المبيعات ولا تظهر في الكشوف: <b>' + onlyL.length + '</b>.</div>' + tbl(['رقم الفاتورة', 'العميل', 'التاريخ', 'المبلغ', 'الجهة'], onlyS.map(k => [k, si[k]['Customer Name'], si[k].Date, R2(si[k]['مدين']), 'كشف العميل فقط']).concat(onlyL.map(k => [k, sl[k]['Customer Name'], sl[k].Date, R2(sl[k]['الإجمالي']), 'المبيعات فقط'])), { num: [3], limit: 200 }) + '</div>'; }
    return h;
  }

  // ------------------------------------------------------------ tax: VAT return + report, zakat
  const inp = (id, v, w) => '<input type="number" id="' + id + '" value="' + (v === null || v === undefined ? '' : v) + '" step="0.01" style="min-width:' + (w || 110) + 'px">';
  // VAT from journal lines (when sales invoices are missing or the company books sales/purchases by journal): revenue 4xxx, output VAT 215001, input VAT 215002
  const SETL = /تسوية|تسويه|إقفال|اقفال|سداد|هيئة الزكاة|zatca|settle/i;
  function jrnDs() { const S = window.__H.S, ds = S.ds || []; const has = (d, ar, en) => d.headers.includes(ar) || d.headers.some(h => en.test(String(h).trim())); const ok = d => has(d, 'مدين', /^debit$/i) && has(d, 'دائن', /^credit$/i) && has(d, 'التاريخ', /^date$/i) && (has(d, 'كود الحساب', /^account code$/i) || has(d, 'الحساب', /^account name$/i)); return ds.find(d => d.name === 'daftra-api-journals' && ok(d)) || ds.find(ok); }
  function parseJournalDs(d) { // Arabic or English journal headers (z61 full-chart scenario is English)
    const ix = (ar, en) => { const i = d.headers.indexOf(ar); return i >= 0 ? i : d.headers.findIndex(h => en.test(String(h).trim())); };
    const iD = ix('التاريخ', /^date$/i), iNo = ix('رقم القيد', /^journal no\.?$/i), iC = ix('كود الحساب', /^account code$/i), iN = ix('الحساب', /^account name$/i),
      iDb = ix('مدين', /^debit$/i), iCr = ix('دائن', /^credit$/i), iDs = ix('بيان القيد', /^description$/i), iLs = ix('بيان السطر', /^line description$/i), iCc = ix('مركز التكلفة', /^cost center$/i);
    const n = x => Core.toNum(x) || 0;
    return d.rows.map(r => ({ date: String(r[iD] || '').slice(0, 10), no: iNo >= 0 ? r[iNo] : '', code: iC >= 0 ? String(r[iC] ?? '').trim() : '', acct: iN >= 0 ? String(r[iN] ?? '').trim() : '', ds: iLs >= 0 ? String(r[iLs] ?? '') : (iDs >= 0 ? String(r[iDs] ?? '') : ''), es: iDs >= 0 ? String(r[iDs] ?? '') : '', dr: n(r[iDb]), cr: n(r[iCr]), cc: iCc >= 0 ? String(r[iCc] ?? '').trim() : '' })).filter(l => l.date && (l.dr || l.cr));
  }
  function vatJournals(from, to) {
    const d = jrnDs(); if (!d) return null; const hx = (ar, en) => { const i = d.headers.indexOf(ar); return i >= 0 ? i : (en ? d.headers.findIndex(h => en.test(String(h).trim())) : -1); }, iD = hx('التاريخ', /^date$/i), iC = hx('كود الحساب', /^account code$/i), iN = hx('الحساب', /^account name$/i), iDb = hx('مدين', /^debit$/i), iCr = hx('دائن', /^credit$/i), iNo = hx('رقم القيد', /^journal no\.?$/i), iDs = hx('بيان القيد', /^description$/i), iLs = hx('بيان السطر'), iSrc = hx('نوع المصدر'), iEid = hx('رقم المصدر'), iT = hx('نوع الحساب');
    const typeByCode = {}; (window.__H.S.ds || []).forEach(x => { if (x === d) return; const ic = x.headers.findIndex(h => /^(كود الحساب|الكود|code|account code)$/i.test(String(h).trim())), it = x.headers.findIndex(h => /^(نوع الحساب|type|account_type)$/i.test(String(h).trim())); if (ic < 0 || it < 0) return; x.rows.forEach(r => { const c = String(r[ic] ?? '').trim(), t = String(r[it] ?? '').trim(); if (c && /^(asset_|liability_|equity|income|expense|current assets|fixed assets|current liabilities|cost of revenue|other income|depreciation)/i.test(t)) typeByCode[c] = t; }); }); // Odoo nature from chart: 400xxx cost must not enter VAT sales base
    let bad = 0; const badEx = [];
    const n = x => { const v = Core.toNum(x); if (v === null && String(x === undefined || x === null ? '' : x).trim() !== '' && !/^[-–—_.]+$/.test(String(x).trim())) { bad++; if (badEx.length < 5) badEx.push(String(x)); } return v || 0; };
    const dt = x => { if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x))) return new Date(Math.round((+x - 25569) * 86400000)).toISOString().slice(0, 10); const s = String(Core.normDigits ? Core.normDigits(x) : x || '').trim(); const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); if (m) { let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) { const t = d; d = mo; mo = t; } return (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) ? m[3] + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0') : ''; } const iso = s.slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : ''; };
    const lines = d.rows.map(r => ({ date: dt(r[iD]), code: iC >= 0 ? String(Core.normDigits ? Core.normDigits(r[iC] || '') : r[iC] || '') : '', acct: iN >= 0 ? String(r[iN] || '') : '', dr: n(r[iDb]), cr: n(r[iCr]), no: iNo >= 0 ? r[iNo] : '', src: iSrc >= 0 ? String(r[iSrc] || '') : '', eid: iEid >= 0 ? String(r[iEid] || '') : '', ds: [iDs >= 0 ? r[iDs] : '', iLs >= 0 ? r[iLs] : ''].filter(Boolean).join(' — '), eds: iDs >= 0 ? String(r[iDs] || '') : '', acctType: (iT >= 0 ? String(r[iT] || '') : '') || typeByCode[String(r[iC] || '').trim()] || '' })).filter(l => l.date);
    const R = A.vatJournalCalc(lines, { from, to, dedupe: ST.vat.dedupe }); R.bad = bad; R.badEx = badEx; return R;
  }
  function taxRepDs() { const ds = (window.__H.S && window.__H.S.ds) || []; const d = ds.find(x => /daftra-taxrep/i.test(x.name || '') && x.headers.includes('القسم')); if (!d) return null; const hx = n => d.headers.indexOf(n); return d.rows.map(r => ({ 'من تاريخ': r[hx('من تاريخ')], 'إلى تاريخ': r[hx('إلى تاريخ')], 'القسم': r[hx('القسم')], 'اسم الضريبة': r[hx('اسم الضريبة')], 'النسبة': r[hx('النسبة')], 'المبلغ': r[hx('المبلغ')], 'التعديلات': r[hx('التعديلات')], 'الضريبة': r[hx('الضريبة')] })); }
  function vatCompute() {
    const B = ST.built, V = ST.vat;
    // No period (الإجمالي) or a full calendar year = total of the SELECTED
    // year only: sum of that year's pulled Daftra quarters. The old
    // no-period view summed every journal of every year (Ahmed screenshot:
    // sales VAT 1,818,222.14 / purchases VAT 1,224,344.28 / net 593,877.86).
    const taxRows = taxRepDs();
    const jrYear = (() => { try { const j = vatJournals(V.from, V.to); return j ? j.year : ''; } catch (e) { return ''; } })();
    const salesYear = (B.sales && B.sales.rows.map(r => r.Date).filter(Boolean).sort().pop() || '').slice(0, 4);
    const taxYear = (V.from || V.to || '').slice(0, 4) || jrYear || salesYear || String(new Date().getFullYear());
    const yearTotal = (!V.from && !V.to) || (V.from === taxYear + '-01-01' && V.to === taxYear + '-12-31');
    let dfr = yearTotal ? A.taxDeclarationYearCalc(taxRows, taxYear) : A.taxDeclarationCalc(taxRows, V.from, V.to);
    const effFrom = yearTotal ? (dfr ? dfr.from : taxYear + '-01-01') : V.from;
    const effTo = yearTotal ? (dfr ? dfr.to : taxYear + '-12-31') : V.to;
    const rep = A.vatReport(B.sales ? B.sales.rows : [], B.clients ? B.clients.t.rows : [], effFrom, effTo);
    const tv = (() => { if (!B.merged) return { out: 0, inn: 0, byName: false }; const rows = B.merged.t.rows.filter(r => r.posting && Math.abs(r.net) > 0.005); const cd = r => String(r['كود الحساب'] || '').replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[^0-9]/g, ''); const code = re => rows.filter(r => re.test(cd(r)));
      const c1 = code(/^215001/), c2 = code(/^215002/); let out = -sumNet(c1), inn = sumNet(c2), byName = false;
      // Each side falls back on its own: a missing 215002 must not leave input VAT
      // a false zero when the input account carries another code/name (and vice versa).
      const vr = rows.filter(r => c1.indexOf(r) < 0 && c2.indexOf(r) < 0 && ((/^215/.test(cd(r)) || /^2212/.test(cd(r))) || (/ضريب[ةه]\s*(ال)?(قيمة)?\s*(ال)?م?ضاف|\bvat\b|value added/i.test(String(r['اسم الحساب'] || '')) && /^[12]/.test(cd(r) || '1'))));
      vr.forEach(r => { const nm = String(r['اسم الحساب'] || ''); if (/مدخلات|مشتريات|input|recover|مستردة|قابلة للاسترداد/i.test(nm)) { if (!c2.length) { inn += r.net; byName = true; } } else if (/مخرجات|مبيعات|مستحق|payable|output/i.test(nm)) { if (!c1.length) { out += -r.net; byName = true; } } else if (!c1.length && !c2.length) { if (r.net < 0) out += -r.net; else inn += r.net; byName = true; } });
      return { out: out || 0, inn: inn || 0, byName }; })();
    const tbIn = tv.inn, tbOut = tv.out, tbByName = tv.byName;
    const jr = vatJournals(effFrom, effTo); const jc = jr && jr.cur; const useJ = jr && !rep.count && jc && (jc.salesBase || jc.outVat || jc.zeroBase || jc.exportBase || jc.exemptBase); const jIn = jr && (useJ || (effFrom && effTo)) ? jc.inVat : null;
    // Daftra exact-period declaration is authoritative for the net. Its
    // purchases section is zero when purchases are booked by journal/
    // expense/asset: Daftra nets them inside 'others / تمت التسوية' with
    // manual output VAT and settlement clearing. Split journal purchases
    // (215002) into box 7/12 and leave the residual on the other line;
    // the net stays exactly Daftra's. Manual box-7 edits still override.
    const dfrPurchZero = !!(dfr && Math.abs(dfr.inVat) <= 0.005 && Math.abs(dfr.purchBase) <= 0.005);
    const disp = dfr ? A.declDisplay(dfr, jIn, jc && jc.inBase) : null;
    const inVat = V.b7v === null ? (disp ? disp.purchVat : jIn !== null ? jIn : tbIn) : V.b7v;
    const inBase = V.b7 === null ? (disp ? disp.purchBase : useJ && jc.inBase ? jc.inBase : inVat / 0.15) : V.b7;
    const inAdj = disp && V.b7 === null && V.b7v === null ? disp.purchAdj : 0;
    const tbOnly = !dfr && !useJ && !rep.count && tbOut > 0.005; const b1 = dfr ? { amount: dfr.salesBase, adj: dfr.salesAdj, vat: dfr.outVat } : useJ ? { amount: jc.salesBase || jc.outVat / 0.15, adj: 0, vat: jc.outVat } : tbOnly ? { amount: tbOut / 0.15, adj: 0, vat: tbOut } : rep.b1;
    const auto = k => (!dfr && useJ) ? (k === 3 ? jc.zeroBase : k === 4 ? jc.exportBase : k === 5 ? jc.exemptBase : 0) : 0;
    const other = disp ? { amount: disp.otherBase, adj: disp.otherAdj || 0, vat: disp.otherVat } : { amount: 0, adj: 0, vat: 0 };
    const ret = A.vatReturn({ b1, b2: { amount: V.b2 }, b3: { amount: V.b3 || auto(3) }, b4: { amount: V.b4 || auto(4) }, b5: { amount: V.b5 || auto(5) }, b7: { amount: inBase, adj: inAdj, vat: inVat }, other, b8: { amount: V.b8, vat: V.b8v }, b9: { amount: V.b9, vat: V.b9v }, b10: { amount: V.b10 }, b11: { amount: V.b11 }, corrections: V.corr, credit: V.credit || (!dfr && useJ && jc.carryIn ? jc.carryIn : 0) });
    const credit = V.credit || (!dfr && useJ && jc.carryIn ? jc.carryIn : 0);
    const periodLbl = yearTotal ? 'إجمالي سنة ' + taxYear + ' (' + effFrom + ' إلى ' + effTo + ')' : 'الفترة ' + (effFrom || '...') + ' إلى ' + (effTo || '...');
    const srcTxt = (dfr ? (yearTotal ? 'إجمالي سنة ' + taxYear + ' من تقرير الإقرار الضريبي في دفترة (new_taxes، accrual): مجموع الأرباع المسحوبة (' + dfr.quarters.map(q => 'ربع ' + q).join(' + ') + ') للفترة ' + effFrom + ' إلى ' + effTo + (dfr.missing.length ? '؛ ' + dfr.missing.map(q => 'ربع ' + q).join(' و') + ' غير مسحوب فمش داخل في الإجمالي' : '') + '، وإجمالي دفترة ' : 'تقرير الإقرار الضريبي من دفترة (new_taxes، أساس الاستحقاق accrual) لنفس الفترة بالظبط ' + effFrom + ' إلى ' + effTo + ' كما هو: المبيعات والمشتريات و«أخرى/تمت التسوية» وإجمالي دفترة ') + (dfr.netTax === null ? 'غير مذكور' : fmt(R2(dfr.netTax))) + (dfrPurchZero && disp && disp.reclass ? '؛ خانة مشتريات دفترة صفر لأن المشتريات مسجلة بقيود ومصروفات وأصول مش فواتير شراء، فدفترة حاطط صافيها في «أخرى/تمت التسوية»؛ فصلنا مشتريات القيود (215002) في خانة 7 وإجمالي المشتريات 12، والباقي (مخرجات يدوية وقيود تسوية) سطر تسوية مستقل، والصافي زي دفترة بالظبط' : '') : useJ ? 'قيود اليومية (المبيعات والمشتريات معًا) — ' + periodLbl + ' بس، مش كل السنين' : tbOnly ? 'ميزان المراجعة فقط (تقدير)' : 'تقرير مبيعات البنود للمبيعات، و' + (jIn !== null ? 'قيود اليومية' : 'الميزان (215002)') + ' للمشتريات — ' + periodLbl + ' بس');
    return { dfr, disp, dfrPurchZero, srcTxt, periodLbl, yearTotal, taxYear, effFrom, effTo, tbOnly, credit, jIn, other, auto: { 3: V.b3 || auto(3), 4: V.b4 || auto(4), 5: V.b5 || auto(5) }, rep, ret, tbIn, tbOut, tbByName, inVat, inBase, jr, useJ };
  }
  const BOXN = { 1: 'المبيعات الخاضعة للنسبة الأساسية', 2: 'مبيعات التعليم الأهلي / الرعاية الصحية الأهلية / المسكن الأول للمواطنين', 3: 'المبيعات المحلية الخاضعة لنسبة الصفر', 4: 'الصادرات', 5: 'المبيعات المعفاة', 6: 'إجمالي المبيعات', 7: 'المشتريات المحلية الخاضعة للنسبة الأساسية', 8: 'الواردات الخاضعة للضريبة المدفوعة في الجمارك', 9: 'الواردات الخاضعة لآلية الاحتساب العكسي', 10: 'المشتريات الخاضعة لنسبة الصفر', 11: 'المشتريات المعفاة', 12: 'إجمالي المشتريات' };
  function tax() {
    const B = ST.built; let h = drop(); if (!B || (!B.sales && !B.fin)) return h + noData('ارفع تقرير مبيعات البنود وميزان المراجعة لتُبنى الإقرار والتقرير.');
    h += '<div class="card"><div class="hint"><b>مسودة مساعدة وليست إقرارًا مقدّمًا.</b> تخطيط إقرار ضريبة القيمة المضافة (16 خانة) مبني على نموذج الإقرار المنشور من هيئة الزكاة والضريبة والجمارك، وورقة الزكاة على لائحة جباية الزكاة. راجع المحاسب القانوني وقدّم الإقرار من بوابة الهيئة (zatca.gov.sa).</div></div>';
    if (B.sales || B.merged) {
      const C = vatCompute(), V = ST.vat, rt = C.ret; const bx = k => rt.boxes[k];
      h += '<div class="card"><h3>إقرار ضريبة القيمة المضافة (مسودة) — ' + esc(C.periodLbl) + '</h3><div class="row"><label>من تاريخ<input type="text" id="vf" value="' + esc(V.from) + '" placeholder="YYYY-MM-DD"></label><label>إلى تاريخ<input type="text" id="vt" value="' + esc(V.to) + '" placeholder="YYYY-MM-DD"></label><button class="b l" id="vq" data-q="1">ربع 1</button><button class="b l" id="vq2" data-q="2">ربع 2</button><button class="b l" id="vq3" data-q="3">ربع 3</button><button class="b l" id="vq4" data-q="4">ربع 4</button><button class="b l" id="vqall">إجمالي السنة</button></div><div class="hint">الإجمالي = مجموع أرباع سنة ' + esc(C.taxYear) + ' المسحوبة من دفترة بس (' + esc(C.effFrom) + ' إلى ' + esc(C.effTo) + ')، مش كل القيود وكل السنين.</div>';
      h += '<div class="tbl vatbox"><table><thead><tr><th>الخانة</th><th>البند</th><th>المبلغ (بدون ضريبة)</th><th>التعديلات</th><th>مبلغ الضريبة</th><th>مصدر / معادلة</th></tr></thead><tbody>';
      const src = { 1: (C.dfr ? 'من تقرير الإقرار الضريبي في دفترة لنفس الفترة (مبيعات وتعديلات وضريبة مبيعات فقط؛ «أخرى» سطر مستقل تحت)' : C.tbOnly ? 'تقدير من رصيد ضريبة المخرجات في ميزان المراجعة (الضريبة ÷ 15%)، وليس من فواتير أو قيود. راجع قبل الاعتماد' : C.useJ ? 'من قيود اليومية: دائن − مدين لحسابات الإيرادات (4xxx) والضريبة من حسابات ضريبة القيمة المضافة (215001 أو الحساب العام 215/2212) خلال الفترة (لا توجد فواتير مبيعات محمّلة)' : 'من سطور المبيعات: مجموع قبل الضريبة للفواتير، والمرتجعات في التعديلات'), 7: (C.dfr ? (C.disp && C.disp.reclass ? 'مشتريات مسجلة بقيود ومصروفات وأصول (ضريبة مدخلات 215002) لنفس الفترة؛ دفترة حاطط صافيها في «أخرى/تمت التسوية» وخانة مشترياته صفر لأنها مش فواتير شراء، ففصلناها هنا في المشتريات والباقي سطر تسوية تحت، والصافي زي دفترة. قابل للتعديل يدويًا' : 'من تقرير الإقرار الضريبي في دفترة لنفس الفترة كما هو (مشتريات وتعديلات وضريبة مدفوعة). قابل للتعديل يدويًا') : C.jr ? 'من قيود اليومية: حساب ضريبة المدخلات (215002 أو العام 215) خلال الفترة، والمبلغ = الضريبة ÷ 15%. قابل للتعديل' : 'من ميزان المراجعة: حساب 215002 (ضريبة مدفوعة)، والمبلغ = الضريبة ÷ 15%. قابل للتعديل'), 6: 'مجموع الخانات 1 إلى 5', 12: 'مجموع الخانات 7 إلى 11' };
      const editable = { 2: 'b2', 3: 'b3', 4: 'b4', 5: 'b5', 10: 'b10', 11: 'b11' };
      for (let k = 1; k <= 12; k++) {
        const b = bx(k), tot = k === 6 || k === 12;
        h += '<tr class="' + (tot ? 'tot' : '') + '"><td>' + k + '</td><td>' + BOXN[k] + '</td><td class="n">' + (editable[k] ? inp('v_' + editable[k], k >= 3 && k <= 5 ? R2(C.auto[k]) : V[editable[k]]) : k === 7 ? inp('v_b7', R2(C.inBase)) : k === 8 ? inp('v_b8', V.b8) : k === 9 ? inp('v_b9', V.b9) : fmt(b.amount)) + '</td><td class="n">' + fmt(b.adj) + '</td><td class="n">' + (k === 7 ? inp('v_b7v', R2(C.inVat)) : k === 8 ? inp('v_b8v', V.b8v) : k === 9 ? inp('v_b9v', V.b9v) : fmt(b.vat)) + '</td><td class="hint">' + (src[k] || '') + '</td></tr>';
      }
      if (C.dfr && (Math.abs(C.other.vat) > 0.005 || Math.abs(C.other.amount) > 0.005)) h += '<tr><td>—</td><td>' + (C.disp && C.disp.reclass === 'journal' ? 'أخرى / تسوية متبقية بعد فصل مشتريات القيود (مخرجات يدوية وقيود تسوية داخل قسم دفترة)' : 'أخرى / تمت التسوية (قسم مستقل في إقرار دفترة)') + '</td><td class="n">' + fmt(C.other.amount) + '</td><td class="n">' + fmt(C.other.adj) + '</td><td class="n">' + fmt(C.other.vat) + '</td><td class="hint">' + (C.disp && C.disp.reclass === 'journal' ? 'قسم «أخرى» في دفترة كان صافي مشتريات القيود مع مخرجات يدوية وقيود تسوية؛ المشتريات اتفصلت في خانة 7 وده الباقي، ويدخل خانة 13 مرة واحدة والصافي زي دفترة' : 'من تقرير دفترة لنفس الفترة، يدخل إجمالي خانة 13 مرة واحدة ولا يدخل المبيعات ولا المشتريات') + '</td></tr>';
      h += '<tr class="tot"><td>13</td><td>إجمالي ضريبة القيمة المضافة المستحقة للفترة الحالية</td><td></td><td></td><td class="n">' + fmt(rt.b13) + '</td><td class="hint">ضريبة المبيعات (6) − ضريبة المشتريات (12) + التسوية المتبقية من قسم دفترة</td></tr>' +
        '<tr><td>14</td><td>التصحيحات من الفترات السابقة (بين ±5,000 و±15,000 حسب إرشاد الهيئة الحالي، راجع البوابة)</td><td></td><td></td><td class="n">' + inp('v_corr', V.corr) + '</td><td></td></tr>' +
        '<tr><td>15</td><td>رصيد دائن مرحل من فترة سابقة</td><td></td><td></td><td class="n">' + inp('v_credit', R2(C.credit)) + '</td><td></td></tr>' +
        '<tr class="tot big"><td>16</td><td>صافي الضريبة المستحقة (أو المستردة)</td><td></td><td></td><td class="n">' + fmt(rt.b16) + '</td><td class="hint">(13) + (14) − (15). السالب = رصيد مستحق الاسترداد أو الترحيل</td></tr></tbody></table></div>';
      h += '<div class="hint" style="margin:4px 0">مصدر أرقام الإقرار: <b>' + esc(C.srcTxt) + '</b>' + (ST.built.derived ? ' — الميزان مشتق من القيود' : '') + '</div>';
      if (C.jr && C.jr.settleRecon && C.jr.settleEntries && C.jr.settleEntries.length) { const SR = C.jr.settleRecon; h += '<div class="hint" style="margin:4px 0"><b>مطابقة قيود التسوية مع حسابات الضريبة (كل القيود):</b> مخرجات محسوبة ' + fmt(R2(SR.outVat)) + ' مقابل مخرجات قيد التسوية ' + fmt(R2(SR.settleOut)) + ' — الفرق <b>' + fmt(R2(SR.diffOut)) + '</b>؛ مدخلات محسوبة ' + fmt(R2(SR.inVat)) + '، سوّي منها ' + fmt(R2(SR.settleIn)) + ' والباقي بعد التسوية ' + fmt(R2(SR.remainingIn)) + '؛ صافي ' + (SR.receivable > 0.005 ? 'مسترد/مرحل <b>' + fmt(R2(SR.receivable)) + '</b>' : 'مستحق <b>' + fmt(R2(SR.payable)) + '</b>') + '.</div>'; }
      if (C.dfr) h += '<div class="hint" style="margin:4px 0"><b>مقارنة تقرير دفترة (new_taxes، accrual) لنفس الفترة:</b> مبيعات ' + fmt(R2(C.dfr.salesBase)) + '، تعديلات ' + fmt(R2(C.dfr.salesAdj)) + '، ضريبة مبيعات ' + fmt(R2(C.dfr.outVat)) + '؛ مشتريات ' + fmt(R2(C.dfr.purchBase)) + '، تعديلات ' + fmt(R2(C.dfr.purchAdj)) + '، ضريبة مدفوعة ' + fmt(R2(C.dfr.inVat)) + '؛ أخرى ' + fmt(R2(C.dfr.otherVat)) + '؛ صافي دفترة ' + (C.dfr.netTax === null ? 'غير مذكور' : fmt(R2(C.dfr.netTax))) + '. الإقرار فوق صافي ' + fmt(R2(rt.b16)) + (C.disp && C.disp.reclass === 'journal' ? ' <b>فصل المشتريات:</b> ضريبة مدخلات القيود (215002) لنفس الفترة ' + fmt(R2(C.jIn)) + ' دخلت خانة 7، والباقي من قسم «أخرى» في دفترة ' + fmt(R2(C.other.vat)) + ' سطر تسوية (مخرجات يدوية وقيود تسوية)، فالصافي ما اتغيرش.' : '') + '</div>';
      if (C.jr) h += '<div class="hint" style="margin:4px 0"><b>صافي ضريبة كل ربع في سنة ' + esc(C.jr.year) + ' (مخرجات القيود − مدخلات القيود):</b> ' + C.jr.qs.map(q => 'ربع ' + q.q + ' (' + q.a + ' إلى ' + q.b + '): مخرجات ' + fmt(R2(q.c.outVat)) + ' − مدخلات ' + fmt(R2(q.c.inVat)) + ' = صافي محسوب <b>' + fmt(R2(q.net)) + '</b>' + (q.hasSettle ? ' | قيد التسوية الفعلي <b>' + fmt(R2(q.settleNet)) + '</b> | الفرق <b>' + fmt(R2(q.diffNet)) + '</b>' : ' | لا يوجد قيد تسوية منسوب لهذا الربع')).join(' | ') + '. الإقرار فوق لـ' + esc(C.periodLbl) + ' فقط، اضغط ربع 1 أو ربع 2 لعرض إقرار الربع لوحده، أو «إجمالي السنة» لمجموع أرباع السنة.</div>';
      if (C.tbOnly) h += '<div class="card" style="border:2px solid #d9822b">⚠ <b>الإقرار هنا مبني على ميزان المراجعة فقط:</b> ضريبة المبيعات (خانة 1 و6) تقدير من رصيد ضريبة المخرجات في الميزان (' + fmt(C.tbOut) + ') والمبلغ = الضريبة ÷ 15%، وليس من فواتير أو قيود. الميزان يغطي فترة الميزان لا فترة الإقرار. راجع قبل الاعتماد.</div>';
      h += '<div class="hint">مطابقة مع الميزان: ضريبة المخرجات في الميزان (215001/215) = ' + fmt(C.tbOut) + ' مقابل ضريبة مبيعات الإقرار ' + fmt(bx(6).vat) + '. ضريبة المدخلات في الميزان (215002/215) = ' + fmt(C.tbIn) + '. أرصدة الميزان تراكمية حتى تاريخه، والإقرار حركة الفترة المختارة فقط، فلا يلزم تطابقهما.</div>';
      if (C.jr) { const M = C.jr.cur; h += '<div class="hint">حركة حسابات الضريبة في قيود الفترة المختارة: مخرجات 215001 صافي دائن ' + fmt(R2(M.moveOut)) + '، مدخلات 215002 صافي مدين ' + fmt(R2(M.moveIn)) + '، الحساب العام 215 صافي مدين ' + fmt(R2(M.moveGen)) + '. الإقرار أخذ مخرجات ' + fmt(R2(M.outVat)) + ' ومدخلات ' + fmt(R2(M.inVat)) + '، واستبعد قيود التسوية من مخرجات الفترة ومدخلاتها: صافي التسوية في الفترة ' + fmt(R2(M.settleNet)) + ' والسداد الفعلي ' + fmt(R2(M.settlePay)) + ' (يظهران في جدول مطابقة الأرباع مع قيود التسوية).</div>'; }
      h += '</div>';
      if (C.jr) { const J = C.jr, L2 = J.cur; const w2 = [];
        if (J.dups) w2.push('<b>' + J.dups + '</b> سطر قيد مكرر حرفيًا (نفس رقم القيد والتاريخ والحساب والمبلغ) ' + (J.dedupe ? 'وقد استُبعد.' : 'وهو محسوب مرتين في الأرقام. ') + (J.dedupe ? '' : '<button class="b l" id="vdedupe">استبعد المكرر</button>') + (J.dupEx.length ? ' أمثلة: ' + J.dupEx.map(esc).join(' ، ') : ''));
        if (J.dedupe) w2.push('وضع استبعاد المكرر مفعّل. <button class="b l" id="vdedupe">ألغِ الاستبعاد</button>');
        if (J.bad) w2.push('<b>' + J.bad + '</b> خلية مبلغ غير مقروءة كرقم في ملف القيود (عُدّت صفرًا): ' + J.badEx.map(esc).join(' ، '));
        if (L2.salesBase && Math.abs(L2.outVat - L2.salesBase * 0.15) > Math.max(1, L2.salesBase * 0.005)) w2.push('ضريبة المخرجات (' + fmt(R2(L2.outVat)) + ') لا تساوي 15% من مبيعات الخانة 1 (' + fmt(R2(L2.salesBase * 0.15)) + '): قد تكون بين حسابات الإيراد مبيعات صفرية أو معفاة أو بنسبة مختلفة، راجع حسابات الإيراد المستخدمة.');
        if (L2.inBaseRaw && Math.abs(L2.inVat - L2.inBaseRaw * 0.15) > Math.max(1, Math.abs(L2.inBaseRaw) * 0.005)) w2.push('ضريبة المدخلات (' + fmt(R2(L2.inVat)) + ') لا تساوي 15% من أساس المشتريات في القيود (' + fmt(R2(L2.inBaseRaw)) + '): أساس القيود يشمل مبالغ غير خاضعة أو صفرية أو معفاة، فخانة 7 تعرض الأساس الخاضع المستنتج من الضريبة ÷ 15% (' + fmt(R2(L2.inBase)) + ').');
        if (J.prior.length) w2.push('مدفوعات ضريبة لفترات سابقة لا تظهر في الأرباع المعروضة (لا تخصم من ضريبة أي ربع هنا): ' + J.prior.map(p => esc(p.date) + ' (' + fmt(R2(p.amount)) + ')').join(' ، '));
        const cause = q => { const ret = [q.c.retOutVat > 0.005 ? 'مرتجعات مبيعات خفضت المخرجات بـ ' + fmt(R2(q.c.retOutVat)) + ' (أساس ' + fmt(R2(q.c.retSalesBase)) + ')' : '', q.c.retInVat > 0.005 ? 'مرتجعات مشتريات خفضت المدخلات بـ ' + fmt(R2(q.c.retInVat)) + ' (أساس ' + fmt(R2(q.c.retPurchBase)) + ')' : ''].filter(Boolean).join('؛ ');
          if (!q.hasSettle) return 'لسه مفيش قيد تسوية لربع ' + q.q + '، فالصافي المحسوب ده تقدير من القيود لحد ما الفترة تتقفل ويتسجل قيد التسوية — ده مش غلط' + (ret ? '؛ ' + ret : '');
          if (Math.abs(q.diffNet) <= 1) return 'تمام: المحسوب من القيود يساوي قيد التسوية، الفرق صفر' + (ret ? '؛ ' + ret : '');
          return 'الفرق جاي من: ' + [q.diffOut !== null && Math.abs(q.diffOut) > 1 ? 'مخرجات القيود ' + (q.diffOut > 0 ? 'أكبر' : 'أصغر') + ' من مخرجات قيد التسوية بـ ' + fmt(R2(Math.abs(q.diffOut))) : '', q.diffIn !== null && Math.abs(q.diffIn) > 1 ? 'مدخلات القيود ' + (q.diffIn > 0 ? 'أكبر' : 'أصغر') + ' من مدخلات قيد التسوية بـ ' + fmt(R2(Math.abs(q.diffIn))) + (q.diffIn > 0 ? ' (فيه مدخلات في قيود الربع ما دخلتش التسوية: مرتجع أو فترة تانية أو تكرار)' : ' (التسوية طالبت بمدخلات مش موجودة في قيود الربع: غالبًا فواتير اتسجلت في ربع تاني)') : '', q.diffOut === null ? 'قيد سداد مباشر بلا مكوّنات محصلة/مدفوعة للمقارنة' : '', ret].filter(Boolean).join('، و') + '. راجع قيود الربع تحت أو أعد سحب القيود من دفترة.'; };
        h += '<div class="card"><h3>ضريبة القيمة المضافة من قيود اليومية: سنة ' + esc(J.year) + '</h3>' + (w2.length ? w2.map(x => '<div class="hint" style="border:2px solid #d9822b;padding:6px;margin:4px 0">⚠ ' + x + '</div>').join('') : '') + '<div class="hint">الحسابات المستخدمة (راجعها): ' + (L2.accts.length ? L2.accts.map(esc).join(' ، ') : 'لا توجد قيود على 4xxx أو حسابات ضريبة القيمة المضافة في هذه الفترة') + '. المبيعات = دائن − مدين على حسابات تبدأ بـ 4 (الاسم الذي فيه «صادر» يذهب للخانة 4، «صفري» للخانة 3، «معفى» للخانة 5). المخرجات = 215001 والمدخلات = 215002، والحساب العام (215/2212) يُنسب مخرجات في قيد بيع ومدخلات في قيد شراء. قيود تسوية ضريبة القيمة المضافة (من حـ/ المحصلة إلى حـ/ المدفوعة وإلى حـ/ تحت التسوية) هي مرجع صافي كل ربع: تُستبعد مكوّناتها من مخرجات الفترة ومدخلاتها حتى لا تُحسب مرتين، ويُعرض مبلغها الفعلي مقابل الصافي المحسوب والفرق وسببه. قيد السداد (من حـ/ تحت التسوية إلى البنك) يُعرض مسددًا مرة واحدة فقط. المرتجعات منفصلة: مرتجع المبيعات يقلل ضريبة المخرجات ومرتجع المشتريات يقلل ضريبة المدخلات، مرة واحدة فقط، ولا يُحسب بيعًا/شراءً جديدًا ولا تسوية — وتظهر قيوده في تفاصيل الفترة تحت.</div>' +
          '<h4>مطابقة كل ربع لوحده: المحسوب من القيود مقابل قيد التسوية</h4><div class="hint">الصافي المحسوب = ضريبة المخرجات − ضريبة المدخلات من قيود الربع. صافي قيد التسوية = اللي اتسجل فعليًا في قيد تسوية الربع. الفرق لازم يبقى صفر؛ لو مش صفر، عمود التفسير بيقول جاي من المخرجات ولا المدخلات وبكام.</div>' +
          tbl(['الربع', 'من', 'إلى', 'مبيعات 15%', 'ضريبة المخرجات', 'ضريبة المدخلات', 'الصافي المحسوب من القيود', 'صافي قيد التسوية', 'الفرق (محسوب − تسوية)', 'التفسير بجملة بسيطة'], J.qs.map(q => ['ربع ' + q.q, q.a, q.b, R2(q.c.salesBase), R2(q.c.outVat), R2(q.c.inVat), R2(q.net), q.hasSettle ? R2(q.settleNet) : 'لسه مفيش قيد تسوية', q.hasSettle ? R2(q.diffNet) : '—', cause(q)]), { num: [3, 4, 5, 6, 7, 8], rowCls: r => typeof r[8] === 'number' && Math.abs(r[8]) > 1 ? 'stR' : typeof r[8] === 'number' ? 'stG' : 'stO' }) +
          '<h4>السداد والمتبقي لكل ربع</h4>' + tbl(['الربع', 'مدخلات مرحلة من الربع اللي فات', 'مستحق التسوية', 'المسدد فعليًا', 'تواريخ السداد', 'المتبقي', 'الحالة'], J.qs.map(q => ['ربع ' + q.q, R2(q.carryIn || 0), R2(q.due), R2(q.paid || 0), (q.pays || []).map(p => p.date + ': ' + fmt(R2(p.amount))).join(' ، '), R2(Math.max(q.rem || 0, 0)), q.st]), { num: [1, 2, 3, 5] }) +
          '<h4>قيود تسوية وسداد ضريبة القيمة المضافة (دليل المطابقة، كل السنوات المحمّلة) (' + (J.settleEntries || []).length + ')</h4><div class="hint">«تسوية ربعية» تخص ربعها بس. «تسوية متراكمة» تشمل أرباع قبلها، فما تتجمعش فوقها؛ الإجمالي تحت محسوب من الأرباع لوحدها بعد اشتقاق حصة الربع من القيد المتراكم، والسداد إجماليه لوحده.</div>' + tbl(['التاريخ', 'رقم القيد', 'النوع', 'البيان', 'منسوب لربع', 'مدين المحصلة (مخرجات التسوية)', 'دائن المدفوعة (مدخلات التسوية)', 'صافي التسوية', 'المسدد فعليًا في القيد', 'غرامات ضمن القيد'], (J.settleEntries || []).map(e => [e.date, e.no, e.scope === 'cumulative' ? 'تسوية متراكمة (تشمل أرباع قبلها؛ حصة ربعها: مخرجات ' + fmt(R2(e.derivedOut || 0)) + '، مدخلات ' + fmt(R2(e.derivedIn || 0)) + '، صافي ' + fmt(R2(e.derivedNet || 0)) + ')' : e.scope === 'quarterly' ? 'تسوية ربعية' : 'سداد', e.desc, e.evQ ? e.evQ.y + ' ربع ' + e.evQ.q : '', e.settleOut ? R2(e.settleOut) : '', e.settleIn ? R2(e.settleIn) : '', R2(e.settleNet), R2(e.pay), R2(e.fine || 0)]), { num: [5, 6, 7, 8, 9], limit: 200, totals: [R2((J.settleTotals || {}).out || 0), R2((J.settleTotals || {}).inn || 0), R2((J.settleTotals || {}).net || 0), R2((J.settleTotals || {}).pay || 0), R2((J.settleTotals || {}).fine || 0)] }) + '<div class="hint">إجمالي التسويات الربعية (بعد اشتقاق المتراكم): مخرجات ' + fmt(R2((J.settleTotals || {}).out || 0)) + '، مدخلات ' + fmt(R2((J.settleTotals || {}).inn || 0)) + '، صافي ' + fmt(R2((J.settleTotals || {}).net || 0)) + '. إجمالي السداد لوحده: ' + fmt(R2((J.settleTotals || {}).pay || 0)) + '.</div></div>';
        // Amount columns come BEFORE the narration: with بيان in the middle
        // the wide text pushed مدين/دائن off-screen and Ahmed saw only the
        // opposite-side 0.00 column (input table debit total 692,202.57 with
        // every visible line 0.00). Net is labelled by direction, never a
        // bare negative. Visible subtotal is shown when the table is capped.
        const ln = (arr, t) => { const td = arr.reduce((a, l) => a + (+l.dr || 0), 0), tc = arr.reduce((a, l) => a + (+l.cr || 0), 0), vis = arr.slice(0, 400), vd = vis.reduce((a, l) => a + (+l.dr || 0), 0), vc = vis.reduce((a, l) => a + (+l.cr || 0), 0), net = tc - td; return '<h4>' + t + ' (' + arr.length + ' سطر) — إجمالي مدين ' + fmt(R2(td)) + ' | إجمالي دائن ' + fmt(R2(tc)) + ' | الصافي ' + fmt(R2(Math.abs(net))) + (net >= 0 ? ' دائن' : ' مدين') + (arr.length > 400 ? ' | المعروض أول 400 سطر: مدين ' + fmt(R2(vd)) + ' ودائن ' + fmt(R2(vc)) + '، والإجمالي لكل السطور' : ' | مجموع السطور الظاهرة يساوي الإجمالي') + '</h4>' + tbl(['التاريخ', 'رقم القيد', 'الحساب', 'مدين', 'دائن', 'البيان'], arr.map(l => [l.date, l.no, l.code + ' - ' + l.acct + (l.cls && l.cls !== 'std' ? ' [' + ({ zero: 'صفري', export: 'صادرات', exempt: 'معفى' })[l.cls] + ']' : ''), R2(l.dr), R2(l.cr), l.ds]), { num: [3, 4], limit: 400, totals: [R2(td), R2(tc)] }); };
        const sl = J.settlements.filter(e => (!C.effFrom || e.date >= C.effFrom) && (!C.effTo || e.date <= C.effTo));
        const retTbl = (arr, t, baseF, vatF) => { const tb = arr.reduce((a, e) => a + (+baseF(e) || 0), 0), tv = arr.reduce((a, e) => a + (+vatF(e) || 0), 0); return '<h4>' + t + ' (' + arr.length + ') — إجمالي الأساس ' + fmt(R2(tb)) + ' | إجمالي ضريبة المرتجع ' + fmt(R2(tv)) + '</h4>' + tbl(['التاريخ', 'رقم القيد', 'أساس المرتجع (بدون ضريبة)', 'ضريبة المرتجع (تُخصم مرة واحدة)', 'البيان'], arr.map(e => [e.date, e.no, R2(baseF(e)), R2(vatF(e)), e.desc]), { num: [2, 3], limit: 200, totals: [R2(tb), R2(tv)] }); };
        h += '<div class="card"><h3>تفاصيل ' + esc(C.periodLbl) + '</h3><div class="hint">مبيعات 15%: ' + fmt(R2(L2.salesBase)) + ' | صفرية: ' + fmt(R2(L2.zeroBase)) + ' | صادرات: ' + fmt(R2(L2.exportBase)) + ' | معفاة: ' + fmt(R2(L2.exemptBase)) + ' | أساس المشتريات: ' + fmt(R2(L2.inBase)) + ' | مخرجات قبل المرتجعات: ' + fmt(R2(L2.outGross || 0)) + ' − مرتجعات مبيعات: ' + fmt(R2(L2.retOutVat || 0)) + ' = ' + fmt(R2(L2.outVat)) + ' | مدخلات قبل المرتجعات: ' + fmt(R2(L2.inGross || 0)) + ' − مرتجعات مشتريات: ' + fmt(R2(L2.retInVat || 0)) + ' = ' + fmt(R2(L2.inVat)) + (L2.carryIn ? ' | مدخلات مرحلة من الربع اللي فات: ' + fmt(R2(L2.carryIn)) : '') + '</div>' + ln(L2.rev, 'قيود الإيرادات') + ln(L2.out, 'قيود ضريبة المخرجات — 215001 القيمة المضافة المحصلة، دائنة غالبًا ومرتجعها مدين (بدون التسويات)') + ln(L2.inn, 'قيود ضريبة المدخلات — 215002 القيمة المضافة المدفوعة، مدينة غالبًا ومرتجعها دائن (بدون التسويات)') + retTbl(L2.retSalesEntries || [], 'مرتجعات المبيعات (تقلل ضريبة المخرجات)', e => e.retSalesBase, e => e.retOutVat) + retTbl(L2.retPurchEntries || [], 'مرتجعات المشتريات (تقلل ضريبة المدخلات)', e => e.retPurchBase, e => e.retInVat) + '<h4>تسويات وسداد الضريبة في الفترة (' + sl.length + ')</h4>' + tbl(['التاريخ', 'رقم القيد', 'النوع', 'صافي التسوية (دليل صافي الربع)', 'المسدد فعليًا (سالب = مسترد)', 'غرامات / رسوم ضمن القيد (ليست ضريبة)'], sl.map(e => [e.date, e.no, e.kind === 'settlement' ? 'تسوية' : 'سداد', R2(e.settleNet), R2(e.pay), R2(e.fine || 0)]), { num: [3, 4, 5], totals: [R2(sl.reduce((a,e)=>a+(+e.settleNet||0),0)), R2(sl.reduce((a,e)=>a+(+e.pay||0),0)), R2(sl.reduce((a,e)=>a+(+e.fine||0),0))] }) + '</div>'; }
      const rep = C.rep;
      { const w = [];
        if (C.tbByName) w.push('حسابات ضريبة القيمة المضافة في الميزان عُرفت بالاسم لا بالكود (مخرجات ' + fmt(R2(C.tbOut)) + '، مدخلات ' + fmt(R2(C.tbIn)) + '). راجع أنها الحسابات الصحيحة.');
        if (!rep.count && !C.useJ && !C.tbOnly) w.push('خانة 1 وكل خانات المبيعات فارغة لأن لا توجد فواتير مبيعات محمّلة ولا قيود يومية: الميزان وحده يعطي أرصدة إجمالية فقط ولا يحمل تفصيل الفواتير أو الفترة. ارفع «تقرير مبيعات البنود» أو «قيود اليومية» لتُبنى الخانات. المعروض في الميزان: ضريبة المخرجات ' + fmt(C.tbOut) + '، المدخلات ' + fmt(C.tbIn) + '.');
        if (rep.undated) w.push('<b>' + rep.undated + '</b> سطر مبيعات بلا تاريخ استُبعد من الإقرار والتقرير (لا يمكن نسبه لفترة). أصلح التواريخ وأعد الرفع.');
        if (rep.zeroRated && rep.zeroRated.n) w.push('<b>' + rep.zeroRated.n + '</b> فاتورة بلا ضريبة (مجموعها ' + fmt(R2(rep.zeroRated.base)) + ') لم تدخل خانة 1: هي صفرية أو معفاة أو صادرات (تقرير المبيعات لا يفرّق بينها). أدخلها يدويًا في الخانة 3 أو 4 أو 5 حسب نوعها.');
        if (w.length) h += '<div class="card" style="border:2px solid #d9822b"><h3>تنبيهات الإقرار</h3>' + w.map(x => '<div class="hint">⚠ ' + x + '</div>').join('') + '</div>'; }
      if (rep.count) {
        h += '<div class="card"><h3>التقرير الضريبي التفصيلي (مبيعات)</h3>' + tbl(['الشهر', 'عدد الفواتير', 'مبيعات قبل الضريبة', 'ضريبة المبيعات', 'مرتجعات قبل الضريبة', 'ضريبة المرتجعات', 'صافي الضريبة'], rep.months.map(m => [m.month, m.n, R2(m.base), R2(m.vat), R2(m.retBase), R2(m.retVat), R2(m.vat + m.retVat)]), { num: [1, 2, 3, 4, 5, 6], totals: [rep.months.reduce((a,m)=>a+(+m.n||0),0), R2(rep.months.reduce((a,m)=>a+(+m.base||0),0)), R2(rep.months.reduce((a,m)=>a+(+m.vat||0),0)), R2(rep.months.reduce((a,m)=>a+(+m.retBase||0),0)), R2(rep.months.reduce((a,m)=>a+(+m.retVat||0),0)), R2(rep.months.reduce((a,m)=>a+(+m.vat||0)+(+m.retVat||0),0))] }) + '</div>';
        h += '<div class="card"><h3>ملاحظات التدقيق الضريبي</h3><div class="hint">فواتير بنسبة ضريبة غير 15%: <b>' + rep.odd.length + '</b>. فواتير بقيمة 1,000 ريال فأكثر لعملاء بلا رقم ضريبي في قائمة العملاء (تحقق من نوع الفاتورة، ضريبية أو مبسطة): <b>' + rep.noVat.length + '</b>.</div>' + tbl(['الفاتورة', 'التاريخ', 'العميل', 'الرقم الضريبي', 'قبل الضريبة', 'الضريبة', 'النسبة %', 'ملاحظة'], rep.invs.filter(o => o.odd || (o.type !== 'مرتجع' && !o.vatNo && o.base >= 1000)).map(o => [o.no, o.date, o.customer, o.vatNo, R2(o.base), R2(o.vat), R2(o.rate), o.odd ? 'نسبة غير 15%' : 'بلا رقم ضريبي']), { num: [4, 5, 6], limit: 150 }) + '</div>';
      }
    }
    if (B.fin) {
      const Z = zk(); h += '<div class="card"><h3>ورقة عمل الزكاة وضريبة الدخل (مسودة)</h3><div class="hint">الطريقة غير المباشرة (مصادر التمويل) بشكل مبسط حسب لائحة جباية الزكاة: الوعاء = إضافات − حسميات، والمصادر الخارجية لا تتجاوز الأصول المحسومة، والوعاء لا يتجاوز مصادر الأموال الداخلية. لو حقوق الملكية شاملة ربح السنة تُعدَّل بفرق الربح المعدل عن الدفتري فقط. المعدل 2.5% للسنة الهجرية (354 يوم) ويُعدَّل بالأيام الفعلية: 2.5% ÷ 354 × أيام السنة المالية. الحصة غير السعودية/الخليجية تخضع لضريبة دخل 20% على الربح المعدل. هذه ورقة مساعدة وبنود الإضافات والحسميات الدقيقة تُراجع مع المحاسب.</div>' +
        '<div class="row"><label>أيام السنة المالية' + inp('z_days', ST.zk.days, 90) + '</label><label>نسبة الملكية السعودية/الخليجية %' + inp('z_saudi', ST.zk.saudi, 90) + '</label><label>تعديلات تضاف للربح (مصروفات غير مقبولة)' + inp('z_add', ST.zk.addBack, 130) + '</label><label>مخصصات إضافية يدوية (غير اللي في الميزان)' + inp('z_prov', ST.zk.prov, 110) + '</label><label>إضافات أخرى' + inp('z_oadd', ST.zk.otherAdd, 110) + '</label><label>حسميات أخرى (استثمارات...)' + inp('z_oded', ST.zk.otherDed, 130) + '</label><label>خسائر مدورة' + inp('z_loss', ST.zk.priorLoss, 100) + '</label><label><input type="checkbox" id="z_eqincl"' + (ST.zk.eqIncl !== false ? ' checked' : '') + '> حقوق الملكية شاملة ربح السنة</label></div>' +
        tbl(['البند', 'المبلغ', 'المعادلة / المصدر'], [['حقوق الملكية (رأس المال + احتياطيات + جاري الشركاء الدائن...)', R2(Z.equity), 'الميزان: المستوى الأول = حقوق الملكية']].concat(Z.unpaidCapital > 0.005 ? [['يخصم: رأس مال غير مسدد', R2(-Z.unpaidCapital), 'رأس مال مسجل في حقوق الملكية لكنه لم يُدفع فعليًا فلا يدخل الوعاء' + (Z.unpaidEvidence.length ? ' — دليل: ' + Z.unpaidEvidence.map(e => 'قيد ' + (e.no || '؟') + ' بتاريخ ' + (e.date || '؟') + ' (مدين ' + (e.code ? e.code + ' ' : '') + e.acct + ' / دائن ' + (e.capitalCode ? e.capitalCode + ' ' : '') + e.capitalAcct + ')').join('؛ ') : '')]] : []).concat([['مصادر الأموال الداخلية (حقوق ملكية معدلة)', R2(Z.internal), Z.includesProfit ? 'حقوق الملكية + (الربح المعدل − الربح الدفتري) فقط، لأنها شاملة ربح السنة' : 'حقوق الملكية + الربح المعدل، لأنها لا تشمل ربح السنة'], ['خصوم طويلة الأجل (قبل السقف)', R2(Z.lt), 'الميزان: المستوى الثاني = الخصوم طويلة الأجل'], ['مصادر خارجية مضافة بعد السقف', R2(Z.external), 'لا تتجاوز الأصول المحسومة (' + fmt(R2(Z.externalCap)) + ')'], ['مخصصات', R2((ST.built.fin.provisions || 0) + ST.zk.prov), 'من الميزان تلقائيًا (حسابات مخصصات في الخصوم ' + fmt(R2(ST.built.fin.provisions || 0)) + ') + إدخال يدوي إضافي'], ['صافي الربح المحاسبي', R2(Z.fin), 'من قائمة الدخل'], ['الربح المعدل = الربح المحاسبي + التعديلات', R2(Z.adjProfit), 'فرقه عن الدفتري فقط يدخل حقوق الملكية الشاملة للربح'], ['إجمالي الإضافات', R2(Z.additions), 'مصادر داخلية + مصادر خارجية بعد السقف + مخصصات'], ['صافي الممتلكات والأصول الثابتة (حسم)', R2(Z.fixed), 'الميزان: الأصول الثابتة بعد مجمع الإهلاك'], ['حسميات أخرى + خسائر مدورة', R2(Z.deductions - Z.fixed), 'إدخال يدوي'], ['الوعاء قبل سقف المصادر الداخلية', R2(Z.raw), 'الإضافات − الحسميات'], ['سقف الوعاء (مصادر الأموال الداخلية)', R2(Z.internalCap), 'الوعاء لا يتجاوز المصادر الداخلية'], ['الوعاء الزكوي', R2(Z.base), 'الأصغر من الوعاء قبل السقف وسقف المصادر الداخلية'], ['معدل الزكاة', (Z.rate * 100).toFixed(4) + '%', '2.5% ÷ 354 × ' + Z.days], ['الزكاة المستحقة (حصة سعودية/خليجية ' + (Z.saudi * 100).toFixed(1) + '%)', R2(Z.zakat), 'الوعاء × المعدل × الحصة'], ['ضريبة الدخل (حصة غير سعودية 20% من الربح المعدل)', R2(Z.cit), 'الربح المعدل × 20% × (1 − الحصة)'], ['الإجمالي', R2(Z.total), '']]), { num: [1], limit: 40 }) + (Z.partnersDebitUnexplained > 1 ? '<div class="hint" style="border:3px solid ' + (Z.blocked ? '#b91c1c' : '#d9822b') + ';padding:8px;margin:6px 0"><b>' + (Z.blocked ? 'مانع اعتماد: ' : 'تنبيه: ') + 'رصيد مدين في جاري الشركاء قدره ' + fmt(Z.partnersDebitUnexplained) + (Z.unpaidCapital > 0.005 ? ' (بعد خصم رأس المال غير المسدد المثبت ' + fmt(Z.unpaidCapital) + ')' : '') + '.</b> لو كان رأس مال غير مسدد أو مسحوبات، فحقوق الملكية والوعاء مضخّمة بهذا المبلغ. الزكاة مؤقتة وغير معتمدة. سؤال لأحمد: طبيعة الرصيد ده ايه بالضبط — رأس مال غير مسدد، ولا مسحوبات شريك، ولا قرض/تمويل من الشركة للشريك؟ لا تعتمد الوعاء ولا الزكاة قبل إجابته.</div>' : '') + '</div>' + ((Z.notes || []).length ? '<div class="hint" style="border:2px solid #2e7d32;padding:6px">ℹ ' + Z.notes.map(esc).join('<br>ℹ ') + '</div>' : '') + (Z.warn.length ? '<div class="hint" style="border:2px solid ' + (Z.blocked ? '#b91c1c' : '#d9822b') + ';padding:6px">⚠ ' + Z.warn.map(esc).join('<br>⚠ ') + '</div>' : '');
    }
    return h;
  }
  function zk() { const F = ST.built.fin; let jl = null; try { const d = jrnDs(); if (d) jl = parseJournalDs(d); } catch (e) { jl = null; }
    const bals = (ST.built.merged && ST.built.merged.t ? ST.built.merged.t.rows : []).map(r => ({ code: String(r['كود الحساب'] || '').trim(), name: String(r['اسم الحساب'] || ''), net: (r.net !== undefined ? r.net : (+r['مدين (SAR)'] || 0) - (+r['دائن (SAR)'] || 0)) }));
    const z = A.zakatWorksheet(F, { days: ST.zk.days, saudiPct: ST.zk.saudi, addBack: ST.zk.addBack, provisions: (F.provisions || 0) + ST.zk.prov, otherAdd: ST.zk.otherAdd, otherDed: ST.zk.otherDed, priorLoss: ST.zk.priorLoss, equityIncludesProfit: ST.zk.eqIncl !== false, journalLines: jl, balances: bals }); z.fin = F.net; return z; }

  // ------------------------------------------------------------ export
  function sheetsAll() {
    const B = ST.built, S = []; const rn = x => typeof x === 'number' ? R2(x) : x;
    if (B.merged) S.push(['ميزان المراجعة المدمج', [['كود الحساب', 'اسم الحساب', 'نوع الحساب', 'مستوى الحساب', 'مدين', 'دائن', 'نشط', 'المستوى الأول', 'المستوى الثاني', 'المستوى الثالث']].concat(B.merged.t.rows.map(r => [r['كود الحساب'], r['اسم الحساب'], r['نوع الحساب'] || '', r['مستوى الحساب'] || '', rn(r['مدين (SAR)']), rn(r['دائن (SAR)']), r['Yes / No'], r['المستوى الأول'], r['المستوى الثاني'], r['المستوى الثالث']])), [14, 40, 10, 14, 16, 16, 8, 16, 24, 20]]);
    if (B.fin) {
      const F = B.fin; const bsr = [['البند', 'المبلغ']]; const add = (sec) => { bsr.push([sec.title, '']); sec.items.forEach(i => bsr.push(['   ' + i.code + ' ' + i.name, rn(i.v)])); bsr.push(['إجمالي ' + sec.title, rn(sec.total)]); };
      bsr.push(['الأصول', '']); add(F.bs.assetsFixed); add(F.bs.assetsCurrent); if (F.bs.assetsOther && F.bs.assetsOther.items.length) add(F.bs.assetsOther); bsr.push(['إجمالي الأصول', rn(F.tot.assets)]); bsr.push(['الخصوم وحقوق الملكية', '']); add(F.bs.liabCurrent); add(F.bs.liabLong); if (F.bs.liabOther && F.bs.liabOther.items.length) add(F.bs.liabOther); add(F.bs.equity); bsr.push(['صافي ربح (خسارة) الفترة', rn(F.net)]); bsr.push(['إجمالي الخصوم وحقوق الملكية', rn(F.tot.liab + F.bs.equity.total + F.net)]);
      S.push(['الميزانية', bsr, [52, 18]]);
      const isr = [['البند', 'المبلغ']]; ['sales', 'cogs'].forEach(k => { const sec = F.items[k] || F.items.rev; isr.push([sec.title, '']); sec.items.forEach(i => isr.push(['   ' + i.code + ' ' + i.name, rn(i.v)])); isr.push([k === 'sales' ? 'إجمالي إيرادات المبيعات' : 'إجمالي تكلفة المبيعات', rn(k === 'sales' ? F.revenue : F.cogs)]); });
      { const U = F.unclassified || { exp: 0, rev: 0, rows: [] }; isr.push(['مجمل الربح (المبيعات - التكلفة)', rn(F.gross)], ['مصروفات إدارية وعمومية', rn(F.adminExp)], ['مصروفات بيعية وتسويقية', rn(F.sellExp)], ['مصروفات الإهلاك', rn(F.dep)], ['مصروفات تشغيلية أخرى', rn(F.operatingExp || 0)], ['مصروفات غير مصنفة', rn(U.exp)], [F.opProfit >= 0 ? 'الربح من التشغيل' : 'الخسارة من التشغيل', rn(F.opProfit)], ['(-) تكاليف التمويل', rn(-F.finC)], ['(-) مصروفات أخرى/غير مصنفة', rn(-(F.otherExpOnly || 0))]); if (F.items.otherRev) F.items.otherRev.items.forEach(i => isr.push(['   ' + i.code + ' ' + i.name, rn(i.v)])); isr.push(['(+) إيرادات أخرى (تشمل غير مصنفة)', rn(F.otherRev + U.rev)], [F.net >= 0 ? 'صافي الربح' : 'صافي الخسارة', rn(F.net)]); if (Math.abs(U.exp) > 0.5 || Math.abs(U.rev) > 0.5) isr.push(['تنبيه: حسابات غير مصنفة أُدرجت في الأسطر أعلاه. راجع تصنيفها: ' + U.rows.slice(0, 6).map(r => r.code + ' ' + r.name).join('، '), '']); } S.push(['قائمة الدخل', isr, [52, 18]]);
      S.push(['النسب المالية', [['النسبة', 'القيمة', 'ملاحظة']].concat(Object.keys(F.ratios).map(k => [k, F.ratios[k] === null ? 'غير متاح' : rn(F.ratios[k]), /ROA|ROE/.test(k) ? (F.periodLabel || '') + '، غير محوّلة لسنوي' : F.ratios[k] === null ? 'انظر ملاحظات المعقولية في صفحة النسب' : ''])), [60, 16, 40]]);
      const D = depData(); S.push(['الإهلاك', [['الكود', 'الحساب', 'النوع', 'التكلفة', 'مجمع الإهلاك']].concat(D.filter(d => !d.isAcc).concat(D.filter(d => d.isAcc)).map(d => [d.code, d.name, d.isAcc ? 'مجمع إهلاك (يُخصم من الأصول)' : 'أصل ثابت: ' + d.group, d.isAcc ? '' : rn(d.cost), d.isAcc ? rn(d.acc) : '']), [['', 'الإجمالي', '', rn(D.reduce((x, d) => x + d.cost, 0)), rn(D.reduce((x, d) => x + d.acc, 0))]]), [12, 40, 20, 16, 16]]);
      const N = notesData(); const nr = [['الإيضاح', 'البند', 'المبلغ']]; N.forEach(n => { if (n[1] === 'text') nr.push([n[0], n[2], '']); else { nr.push([n[0], '', '']); n[3].forEach(r => nr.push(['', r[0], r[1]])); } }); S.push(['الإيضاحات', nr, [34, 70, 16]]);
    }
    { const bs_ = bvaSheet(); if (bs_) S.push(bs_); }
    if (B.cust) S.push(['العملاء', [['كود', 'العميل', 'رصيد', 'فواتير', 'تحصيل', 'مرتجع', '0-30', '31-60', '61-90', '+90', 'آخر دفعة']].concat(B.cust.map(c => [c.code, c.name, rn(c.balance), rn(c.invoiced), rn(c.collected), rn(c.returns), rn(c.b0), rn(c.b1), rn(c.b2), rn(c.b3), c.lastPay])), [14, 40, 14, 14, 14, 14, 12, 12, 12, 12, 14]]);
    if (B.sup) S.push(['الموردون', [['كود', 'المورد', 'الرقم الضريبي', 'رقم التسجيل']].concat(B.sup.t.rows.map(r => [r['الكود'], r['اسم المورد'], r['الرقم الضريبي'], r['رقم تعريف التسجيل']])), [10, 40, 20, 20]]);
    if (B.proj) S.push(['ربحية المشاريع', [['المشروع', 'العميل', 'مبيعات', 'تكاليف مسجلة', 'تكاليف غير مسجلة', 'صافي الربح', 'هامش %', 'فواتير العميل', 'تحصيل', 'رصيد العميل']].concat(projData().map(p => [p.project, p.customer, rn(p.sales), rn(p.cost), rn(p.extra), rn(p.profitAll), p.marginAll === null ? '' : rn(p.marginAll), p.invoiced === null ? '' : rn(p.invoiced), p.collected === null ? '' : rn(p.collected), p.custBalance === null ? '' : rn(p.custBalance)])), [34, 36, 14, 14, 14, 14, 10, 14, 14, 14]]);
    const clean = (nm, p, cols) => { if (!p) return; const c = cols || p.t.cols.filter(x => !['posting', 'net', '_key'].includes(x)); S.push([nm, [c].concat(p.t.rows.map(r => c.map(k => rn(r[k])))), c.map(() => 18)]); };
    clean('كشف العملاء (نظيف)', B.stmt); clean('مراكز التكلفة (نظيف)', B.cc);
    if (B.sales) S.push(['المبيعات (نظيف)', [['Item', 'Code Item', 'Date', 'Invoice Number', 'Customer Name', 'Customer Code', 'Employee', 'Owner', 'سعر الوحدة', 'الكمية', 'الخصم', 'الضرائب', 'الإجمالي', 'قبل الضريبة', 'نوع']].concat(B.sales.rows.map(r => ['Item', 'Code Item', 'Date', 'Invoice Number', 'Customer Name', 'Customer Code', 'Employee', 'Owner', 'سعر الوحدة', 'الكمية', 'الخصم', 'الضرائب', 'الإجمالي', 'قبل الضريبة', 'نوع'].map(k => rn(r[k])))), new Array(15).fill(18)]);
    if (B.sales || B.merged) { const C = vatCompute(); const vr = [['الخانة', 'البند', 'المبلغ', 'التعديلات', 'الضريبة']]; for (let k = 1; k <= 12; k++) { const b = C.ret.boxes[k]; vr.push([k, BOXN[k], rn(b.amount), rn(b.adj), rn(b.vat)]); } if (C.other && (C.other.vat || C.other.amount)) vr.push(['—', 'أخرى / تمت التسوية (دفترة)', rn(C.other.amount), rn(C.other.adj), rn(C.other.vat)]); vr.push([13, 'إجمالي الضريبة المستحقة للفترة', '', '', rn(C.ret.b13)], [14, 'التصحيحات', '', '', rn(C.ret.b14)], [15, 'رصيد مرحل', '', '', rn(C.ret.b15)], [16, 'صافي الضريبة', '', '', rn(C.ret.b16)], ['', 'مسودة مساعدة وليست إقرارًا مقدمًا', '', '', '']); S.push(['إقرار الضريبة (مسودة)', vr, [8, 60, 18, 16, 16]]); if (C.rep.count) S.push(['تقرير ضريبة المبيعات', [['الفاتورة', 'النوع', 'التاريخ', 'العميل', 'الرقم الضريبي', 'قبل الضريبة', 'الضريبة', 'النسبة %']].concat(C.rep.invs.map(o => [o.no, o.type, o.date, o.customer, o.vatNo, rn(o.base), rn(o.vat), rn(o.rate)])), [12, 10, 12, 36, 18, 14, 14, 10]]); }
    if (B.fin) { const Z = zk(); S.push(['ورقة الزكاة (مسودة)', [['البند', 'المبلغ'], ['حقوق الملكية', rn(Z.equity)]].concat(Z.unpaidCapital > 0.005 ? [['يخصم: رأس مال غير مسدد', rn(-Z.unpaidCapital)]] : []).concat([['مصادر الأموال الداخلية', rn(Z.internal)], ['خصوم طويلة الأجل', rn(Z.lt)], ['الربح المعدل', rn(Z.adjProfit)], ['إجمالي الإضافات', rn(Z.additions)], ['حسميات', rn(Z.deductions)], ['الوعاء بعد الحسم', rn(Z.raw)], ['الحد الأدنى', rn(Z.minBase)], ['الوعاء الزكوي', rn(Z.base)], ['معدل الزكاة %', rn(Z.rate * 100)], ['الزكاة', rn(Z.zakat)], ['ضريبة الدخل', rn(Z.cit)], ['الإجمالي', rn(Z.total)]]).concat((Z.notes || []).map(w => ['ملحوظة: ' + w, ''])).concat(Z.warn.map(w => ['تنبيه: ' + w, ''])), [46, 18]]); }
    const stp = [['الاستعلام', 'رقم الخطوة', 'الخطوة', 'صيغة M', 'عدد الصفوف']]; B.pipes.forEach(pp => pp.p.steps.forEach((s, i) => stp.push([pp.title, i + 1, s.label, s.m, s.rows]))); S.push(['خطوات Power Query', stp, [30, 10, 40, 100, 12]]);
    const cal = [['Date', 'Year', 'Month', 'Day']]; for (let d = new Date(Date.UTC(2025, 0, 1)); d <= new Date(Date.UTC(2027, 11, 31)); d = new Date(d.getTime() + 864e5)) cal.push([d.toISOString().slice(0, 10), d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]); S.push(['Calendar', cal, [12, 8, 8, 8]]);
    return S;
  }
  function reportHTML() {
    const B = ST.built, F = B.fin; const co = ST.co.name || 'المنشأة';
    const today = new Date().toLocaleDateString('ar-SA-u-ca-gregory', { year: 'numeric', month: 'long', day: 'numeric' });
    const metaRow = (k, v) => '<div class="rh-meta-row"><span>' + k + '</span><b>' + esc(v) + '</b></div>';
    const meta = '<div class="rh-print-meta">' + metaRow('المنشأة', co) + metaRow('الفترة', ST.co.period || '—') + metaRow('الرقم الضريبي', ST.co.vat || '—') + metaRow('تاريخ الإعداد', today) + metaRow('عملة العرض', 'الريال السعودي') + metaRow('الحالة', 'مسودة للمراجعة والاعتماد') + '</div>';
    let h = '<div class="rp rh-report" dir="rtl"><div class="cover"><div class="rh-cover-brand">النخبة — مطابقة وتحليل</div><h1>' + esc(co) + '</h1><h2>القوائم المالية والإيضاحات المتممة</h2>' + meta + '<p class="rh-cover-note">أُعد هذا التقرير من بيانات النظام المحاسبي المحمّلة في الأداة. الأرقام بالريال السعودي ما لم يُذكر خلاف ذلك، والإيضاحات المرقمة جزء لا يتجزأ من القوائم. مسودة تحتاج مراجعة واعتماد المحاسب المسؤول قبل الاستخدام الرسمي.</p></div>' +
      '<div class="rh-print-head"><span>' + esc(co) + '</span><span>' + esc(ST.co.period || '') + '</span></div>';
    if (F) h += '<h3 class="pb rh-report-title">قائمة المركز المالي</h3><p class="rh-report-sub">' + esc(co) + ' — ' + esc(ST.co.period || '') + ' — بالريال السعودي</p>' + bsHTML(F) + '<h3 class="pb rh-report-title">قائمة الدخل</h3><p class="rh-report-sub">' + esc(co) + ' — ' + esc(ST.co.period || '') + ' — بالريال السعودي</p>' + isHTML(F) + '<h3 class="pb rh-report-title">الإيضاحات المتممة للقوائم المالية</h3><p class="rh-report-sub">شرح وتفصيل وتوصية مراجعة لكل إيضاح — أرقام الإيضاحات في القوائم مربوطة بعناوينها هنا</p>' + noteHTML(notesData()) + '<h3 class="pb">النسب المالية</h3>' + tbl(['النسبة', 'القيمة'], Object.keys(F.ratios).map(k => [k, F.ratios[k] === null ? '' : R2(F.ratios[k])]), { num: [1] });
    if (B.sales || B.merged) { const C = vatCompute(); h += '<h3 class="pb">إقرار ضريبة القيمة المضافة (مسودة) — ' + esc(C.periodLbl) + '</h3>' + tbl(['الخانة', 'البند', 'المبلغ', 'التعديلات', 'الضريبة'], Array.from({ length: 12 }, (_, i) => { const b = C.ret.boxes[i + 1]; return [i + 1, BOXN[i + 1], R2(b.amount), R2(b.adj), R2(b.vat)]; }).concat([[13, 'إجمالي الضريبة المستحقة للفترة', '', '', R2(C.ret.b13)], [14, 'التصحيحات', '', '', R2(C.ret.b14)], [15, 'رصيد مرحل', '', '', R2(C.ret.b15)], [16, 'صافي الضريبة المستحقة (المستردة)', '', '', R2(C.ret.b16)]]), { num: [2, 3, 4], limit: 40 }); }
    if (F) { const Z = zk(); h += '<h3 class="pb">ورقة عمل الزكاة (مسودة)</h3>' + tbl(['البند', 'المبلغ'], [['حقوق الملكية', R2(Z.equity)]].concat(Z.unpaidCapital > 0.005 ? [['يخصم: رأس مال غير مسدد', R2(-Z.unpaidCapital)]] : []).concat([['مصادر الأموال الداخلية', R2(Z.internal)], ['الربح المعدل', R2(Z.adjProfit)], ['إجمالي الإضافات', R2(Z.additions)], ['الحسميات', R2(Z.deductions)], ['الوعاء الزكوي', R2(Z.base)], ['معدل الزكاة %', (Z.rate * 100).toFixed(4)], ['الزكاة', R2(Z.zakat)], ['ضريبة الدخل', R2(Z.cit)]]), { num: [1] }); }
    return h + (window.__RPFOOT ? window.__RPFOOT() : '') + '</div>';
  }
  function gateBlock() { const cm = ST.built && ST.built.chartMap; const b = cm && !cm.gate.ok ? cm.gate.blockers.slice() : []; try { if (window.__RH_INCOMPLETE) b.push('مصدر ناقص: ' + window.__RH_INCOMPLETE); } catch (e) {} return b.length ? b : null; } // z80 incompletePull blocks export/print
  function exp() {
    const B = ST.built; if (!B || (!B.fin && !B.cust && !B.proj)) return drop() + noData();
    const gb = gateBlock();
    if (gb) return '<div class="card" style="border:2px solid #c0392b"><h3>⛔ التصدير موقوف — بوابة قبول الدليل</h3>' + gb.map(w => '<div style="color:#b91c1c;font-weight:700">' + esc(w) + '</div>').join('') + '<div class="hint">ارجع لتبويب المحاسبة، راجع بطاقة «تهيئة الدليل والبرنامج» (يدويًا أو باقتراح الذكاء الاصطناعي بمفتاحك ثم اعتمادك)، وبعد ما البوابة تعدي هيتفتح التصدير. ده مقصود عشان تقرير غلط ما يوصلش لعميل.</div></div>';
    return '<div class="card"><h3>تصدير كل شيء</h3><div class="hint">Excel: ملف واحد فيه ميزان المراجعة المدمج، الميزانية، قائمة الدخل، النسب، الإهلاك، الإيضاحات، العملاء، الموردين، ربحية المشاريع، الجداول النظيفة، إقرار الضريبة (مسودة) وورقة الزكاة، وخطوات Power Query، وجدول Calendar جاهز لـ Power BI. PDF: يفتح نافذة الطباعة، اختر «حفظ كـ PDF».</div>' + coHead() +
      '<div class="row"><button class="b g" id="xall">تحميل Excel كامل</button><button class="b" id="xpdf">تحميل PDF (القوائم + الإيضاحات + الضريبة والزكاة)</button></div></div>';
  }
  function printPDF() { const gb = gateBlock(); if (gb) { H().toast('⛔ الطباعة موقوفة: ' + gb[0]); return; } const r = $('printroot'); r.innerHTML = reportHTML(); if (window.I18N && I18N.en()) { /* keep Arabic in PDF but translate via apply */ } document.body.classList.add('printing'); setTimeout(() => { window.print(); }, 150); }
  window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); const r = $('printroot'); if (r) r.innerHTML = ''; });

  // ------------------------------------------------------------ bind

  // ------------------------------------------------------------ payments -> invoices -> projects
  function payData() {
    const B = ST.built; if (!B || !B.stmt) return null; const P = projData ? projData() : [];
    return A.allocatePayments(B.stmt.t.rows, P, ST.payman);
  }
  function pay() {
    const R = payData(); if (!R) return drop() + noData('ارفع كشف حساب العملاء (والمشاريع من مراكز التكلفة) أولًا.');
    const S = R.stat, P = projData(); const names = P.map(p => p.project);
    const conf = { high: 'عالية', med: 'متوسطة', low: 'منخفضة (راجعها)', manual: 'يدوي' };
    let h = '<div class="card"><h3>ربط المدفوعات والتحويلات بالعملاء والمشاريع</h3><div class="hint">لكل دفعة دائنة في كشف العميل: (١) رقم الفاتورة المذكور في الوصف، (٢) مطابقة المبلغ لفاتورة مفتوحة، (٣) وإلا تخصيص FIFO على الأقدم. ثم يُحدَّد المشروع من كلمات الوصف أو اسم العميل أو الفاتورة المسددة. أي ربط تراه خطأ غيّره يدويًا من القائمة وتتحدث الأرقام فورًا.</div></div>';
    h += '<div class="kpis">' + kpi('عدد المدفوعات', S.payments) + kpi('إجمالي المحصّل', fmt(S.total)) + kpi('ثقة عالية', S.high, 'ok') + kpi('ثقة منخفضة', S.low, S.low ? 'bad' : '') + kpi('مرتبطة بمشروع', S.withProject + ' / ' + S.payments) + kpi('فواتير مفتوحة', S.openInvoices, '', fmt(S.openAmt)) + '</div>';
    h += '<div class="card"><h3>المحصّل حسب المشروع</h3>' + tbl(['المشروع', 'عدد الدفعات', 'المحصّل', 'المفوتر (فواتير مرتبطة)', 'المتبقي'], R.byProject.map(x => [x.project, x.n, R2(x.collected), R2(x.invoiced || 0), R2(x.open || 0)]), { num: [1, 2, 3, 4], limit: 100 }) + '</div>';
    h += '<div class="card"><h3>كل دفعة وتخصيصها</h3><div class="tbl"><table><thead><tr><th>التاريخ</th><th>العميل</th><th>المبلغ</th><th>الوصف</th><th>الفواتير المسددة</th><th>طريقة الربط</th><th>الثقة</th><th>المشروع (قابل للتعديل)</th></tr></thead><tbody>';
    R.payments.slice(0, 400).forEach((p, i) => {
      h += '<tr class="' + (p.conf === 'low' ? 'warn' : '') + '"><td>' + esc(p.date) + '</td><td>' + esc(p.cust) + '</td><td class="n">' + fmt(p.amount) + '</td><td>' + esc((p.text || '').slice(0, 90)) + '</td><td>' + esc(p.alloc.map(a => a.inv).join('، ')) + '</td><td>' + esc(p.rule || '') + '</td><td>' + (conf[p.conf] || '') + '</td><td><select data-pm="' + esc(p.key) + '"><option value="">' + (p.project ? '' : '(غير محدد)') + '</option>' + (p.project && names.indexOf(p.project) < 0 ? '<option selected>' + esc(p.project) + '</option>' : '') + names.map(n => '<option' + (n === p.project ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></td></tr>';
    });
    h += '</tbody></table></div><div style="margin-top:8px"><button class="btn" id="payx">تحميل Excel (المدفوعات + الفواتير + حسب المشروع)</button></div></div>';
    return h;
  }
  function payBind() {
    document.querySelectorAll('select[data-pm]').forEach(s => s.onchange = () => { ST.payman[s.dataset.pm] = s.value; const y = window.scrollY; window.__render(); window.scrollTo(0, y); });
    const b = $('payx'); if (b) b.onclick = () => { const R = payData(); H().download([['المدفوعات', [['التاريخ', 'العميل', 'المبلغ', 'الوصف', 'الفواتير', 'الطريقة', 'الثقة', 'المشروع']].concat(R.payments.map(p => [p.date, p.cust, p.amount, p.text, p.alloc.map(a => a.inv).join(' '), p.rule, p.conf, p.project])), [12, 30, 14, 60, 20, 28, 10, 30]], ['الفواتير', [['العميل', 'الفاتورة', 'التاريخ', 'المبلغ', 'المتبقي', 'المشروع']].concat(R.invoices.map(v => [v.cust, v.label, v.date, v.amount, v.open, v.project])), [30, 12, 12, 14, 14, 30]], ['حسب المشروع', [['المشروع', 'عدد الدفعات', 'المحصّل', 'المفوتر', 'المتبقي']].concat(R.byProject.map(x => [x.project, x.n, x.collected, x.invoiced || 0, x.open || 0])), [34, 12, 14, 14, 14]]], 'مدفوعات-العملاء-والمشاريع.xlsx'); };
  }
  function bind() {
    payBind();
    document.querySelectorAll('[data-dref]').forEach(i => i.oninput = () => { ST.dref = ST.dref || {}; ST.dref[i.dataset.dref] = i.value; const c = document.querySelector('[data-diff="' + i.dataset.dref + '"]'); if (!c) return; if (String(i.value).trim() === '' || isNaN(dnum(i.value))) { c.textContent = '—'; c.style.color = ''; return; } const d = R2(+i.dataset.ours - dnum(i.value)); c.textContent = fmt(d) + (Math.abs(d) < 1 ? ' ✓' : ' ⚠'); c.style.color = Math.abs(d) < 1 ? '#15803d' : '#b91c1c'; c.style.fontWeight = '700'; });
    document.querySelectorAll('[data-ccs]').forEach(b => b.onclick = () => { ST.ccSrc = b.dataset.ccs === 'f' ? 'file' : 'j'; window.__render(); }); if ($('ccselF')) $('ccselF').onchange = e => { ST.ccSelF = e.target.value; window.__render(); };
    if ($('ccsel')) $('ccsel').onchange = e => { ST.ccSel = e.target.value; window.__render(); }; if ($('ccx')) $('ccx').onclick = ccExport;
    document.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { ST.sub = b.dataset.sub; window.__render(); });
    const dz = $('adrop'), fi = $('afi');
    if (dz) { dz.onclick = () => fi.click(); fi.onchange = () => addFiles([...fi.files]); dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); addFiles([...e.dataTransfer.files]); }; }
    document.querySelectorAll('select[data-k]').forEach(s => s.onchange = () => { ST.files[+s.dataset.k].kind = s.value; build(); window.__render(); });
    document.querySelectorAll('select[data-n]').forEach(s => s.onchange = () => { if (A.L2_CATS.includes(s.value)) ST.unclass[s.dataset.n] = s.value; build(); window.__render(); });
    if ($('named-ok')) $('named-ok').onclick = () => { document.querySelectorAll('select[data-n]').forEach(x => { if (A.L2_CATS.includes(x.value)) ST.unclass[x.dataset.n] = x.value; }); build(); window.__render(); };
    document.querySelectorAll('select[data-u]').forEach(s => s.onchange = () => { if (s.value) { ST.unclass[s.dataset.u] = s.value; build(); window.__render(); } });
    if ($('cm-ok')) $('cm-ok').onclick = () => { const approvals = {}; document.querySelectorAll('select[data-cm]').forEach(x => { if (A.L2_CATS.includes(x.value)) { const t = document.querySelector('input[data-cmt="' + CSS.escape(x.dataset.cm) + '"]'); approvals[x.dataset.cm] = t && t.value.trim() ? { cat: x.value, targetCode: t.value.trim() } : x.value; } }); const co = window.__RHCO && window.__RHCO.active ? window.__RHCO.active() : null; const prev = window.ChartMap ? ChartMap.loadSaved(null, co ? co.id : 'default') : null; const map = Object.assign({}, prev ? prev.map : {}, approvals); Object.keys(approvals).forEach(k => { ST.unclass[k] = typeof approvals[k] === 'string' ? approvals[k] : approvals[k].cat; }); if (window.ChartMap) ChartMap.saveSaved(null, co ? co.id : 'default', ST.built && ST.built.chartMap ? ST.built.chartMap.detection.program : 'generic', map); build(); window.__render(); H().toast('اتحفظ ربط الدليل لهذه الشركة واتطبق على التقارير'); };
    if ($('cm-ai')) $('cm-ai').onclick = async () => { const out = $('cm-ai-out'); if (!window.__AIASK || !(window.__AIKEY && __AIKEY())) { if (out) out.innerHTML = '<div class="hint">⚠️ الذكاء الاصطناعي الخارجي موقوف لحد ما تدخل مفتاحك من شريط المفاتيح. التصنيف المحلي بالطبيعة والاسم والكود شغال من غيره.</div>'; return; } if (!confirm('سيُرسل للذكاء الاصطناعي (بمفتاحك) الحسابات الغامضة فقط (كود واسم وطبيعة وصافي) لاقتراح تصنيفها، ولن يُطبق شيء إلا بعد اعتمادك. متابعة؟')) return; if (out) out.textContent = 'بيقترح…'; try { const res = await window.__AIASK((ChartMap.aiReviewPrompt ? ChartMap.aiReviewPrompt(ST.built.chartMap) : ChartMap.aiPrompt(ST.built.chartMap))); const sugg = ChartMap.parseAiSuggestions(res, ST.built.chartMap); sugg.forEach(sg => { const sel = document.querySelector('select[data-cm="' + CSS.escape(sg.code || sg.name) + '"]'); if (sel) sel.value = sg.cat; }); if (out) out.innerHTML = '<div class="hint">🤖 اقترح ' + sugg.length + ' تصنيف وملأ القوائم: ' + sugg.map(sg => esc((sg.code + ' ' + sg.name + ' ← ' + sg.cat + (sg.why ? ' (' + sg.why + ')' : ''))).join('، ')) + '. راجعها ثم اضغط «اعتماد وحفظ».</div>'; } catch (e) { if (out) out.innerHTML = '<div class="hint">⚠️ تعذر اقتراح الذكاء الاصطناعي: ' + esc(e.message) + '</div>'; } };
    document.querySelectorAll('.stp').forEach(b => b.onclick = () => { ST.step[b.dataset.pk] = +b.dataset.si; const y = window.scrollY; window.__render(); window.scrollTo(0, y); });
    const hold = (id, fn) => { const e = $(id); if (e) e.onchange = () => { fn(e); window.__render(); }; };
    hold('r_days', e => { ST.pdays = e.value === '' ? undefined : (+e.value || undefined); build(); }); hold('r_vat', e => { ST.vatPct = e.value === '' ? 15 : +e.value; build(); });
    hold('coName', e => ST.co.name = e.value); hold('coPeriod', e => ST.co.period = e.value); hold('coVat', e => ST.co.vat = e.value);
    document.querySelectorAll('input[data-dep]').forEach(i => i.onchange = () => { ST.dep[i.dataset.dep] = +i.value; window.__render(); });
    document.querySelectorAll('input[data-ex]').forEach(i => i.onchange = () => { const P = projData(); ST.extra[P[+i.dataset.ex].project] = +i.value || 0; const y = window.scrollY; window.__render(); window.scrollTo(0, y); });
    document.querySelectorAll('select[data-lk]').forEach(s => s.onchange = () => { const P = projData(); ST.link[P[+s.dataset.lk].project] = s.value; const y = window.scrollY; window.__render(); window.scrollTo(0, y); });
    const pj = $('pj'); if (pj) pj.onchange = () => { ST.pj = +pj.value; window.__render(); };
    const V = ST.vat; const resetVatManual = () => { V.b7 = null; V.b7v = null; V.b2 = V.b3 = V.b4 = V.b5 = V.b8 = V.b8v = V.b9 = V.b9v = V.b10 = V.b11 = V.corr = V.credit = 0; };
    hold('vf', e => { V.from = e.value; resetVatManual(); }); hold('vt', e => { V.to = e.value; resetVatManual(); });
    if ($('vdedupe')) $('vdedupe').onclick = () => { V.dedupe = V.dedupe === false ? true : false; window.__render(); };
    [1, 2, 3, 4].forEach(q => { const b = $(q === 1 ? 'vq' : 'vq' + q); if (b) b.onclick = () => { const jy = (() => { try { const j = vatJournals('', ''); return j ? j.year : ''; } catch (e) { return ''; } })(); const sy = (ST.built && ST.built.sales && ST.built.sales.rows.map(r => r.Date).filter(Boolean).sort().pop() || '').slice(0, 4); const y = (V.from || '').slice(0, 4) || jy || sy || String(new Date().getFullYear()); V.from = y + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01'; V.to = new Date(Date.UTC(+y, q * 3, 0)).toISOString().slice(0, 10); resetVatManual(); window.__render(); }; });
    if ($('vqall')) $('vqall').onclick = () => { const jy = (() => { try { const j = vatJournals('', ''); return j ? j.year : ''; } catch (e) { return ''; } })(); const sy = (ST.built && ST.built.sales && ST.built.sales.rows.map(r => r.Date).filter(Boolean).sort().pop() || '').slice(0, 4); const y = (V.from || V.to || '').slice(0, 4) || jy || sy || String(new Date().getFullYear()); V.from = y + '-01-01'; V.to = y + '-12-31'; resetVatManual(); window.__render(); };
    [['v_b2', 'b2'], ['v_b3', 'b3'], ['v_b4', 'b4'], ['v_b5', 'b5'], ['v_b10', 'b10'], ['v_b11', 'b11'], ['v_b7', 'b7'], ['v_b7v', 'b7v'], ['v_b8', 'b8'], ['v_b8v', 'b8v'], ['v_b9', 'b9'], ['v_b9v', 'b9v'], ['v_corr', 'corr'], ['v_credit', 'credit']].forEach(([id, k]) => hold(id, e => V[k] = e.value === '' ? (k === 'b7' || k === 'b7v' ? null : 0) : +e.value));
    hold('z_eqincl', e => ST.zk.eqIncl = !!e.checked); [['z_days', 'days'], ['z_saudi', 'saudi'], ['z_add', 'addBack'], ['z_prov', 'prov'], ['z_oadd', 'otherAdd'], ['z_oded', 'otherDed'], ['z_loss', 'priorLoss']].forEach(([id, k]) => hold(id, e => ST.zk[k] = +e.value || 0));
    bvaBind();
    const xa = $('xall'); if (xa) xa.onclick = () => H().download(sheetsAll(), 'تقارير-المحاسبة.xlsx');
    const xp = $('xpdf'); if (xp) xp.onclick = printPDF;
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['acct', '٨. المحاسبة والتقارير']); EXT.views.acct = view; EXT.binds.acct = bind;
  window.__ACCT = ST; window.__DAFCMP = { dafSet, parseRepDs, trialFallback, autoCompare, normCode }; window.__acctBuild = build; window.__acctSheets = () => sheetsAll(); window.__acctAdd = addFiles;
})();
