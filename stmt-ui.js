/* stmt-ui.js - customer / supplier statements and the merged report, derived from journal lines (no invoices needed) */
(function () {
  'use strict';
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s), fmt = n => H().fmt(n), tbl = (a, b, c) => H().tbl(a, b, c);
  const R2 = x => Math.round(x * 100) / 100;
  const ST = { kind: 'cust', from: '', to: '', pc: '12041', ps: '2211', sel: '' }; window.__STMTST = ST;
  try { const pd = localStorage.getItem('rh_period_default'), y = new Date().getFullYear(); if (pd === 'year') { ST.from = y + '-01-01'; ST.to = y + '-12-31'; } else if (pd === 'lastyear') { ST.from = (y - 1) + '-01-01'; ST.to = (y - 1) + '-12-31'; } } catch (e) { }
  const num = x => parseFloat(String(x).replace(/,/g, '')) || 0;
  const dt = x => {
    const s = String(x ?? '').trim().replace(/[٠-٩۰-۹]/g, d=>String(d.charCodeAt(0)-(d<='٩'?0x660:0x6f0)));
    if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(s)) {
      const serial=Number(s); if (!Number.isFinite(serial) || serial<61 || serial>=2958466) return '';
      return new Date((Math.floor(serial)-25569)*86400000).toISOString().slice(0,10);
    }
    const eu=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if (eu) return eu[3]+'-'+eu[2].padStart(2,'0')+'-'+eu[1].padStart(2,'0');
    const iso=s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?)?$/);
    return iso ? iso[1] : '';
  };
  // ---- classify from the chart of accounts hierarchy (parent / sub-account), not from fixed code guesses
  function coaInfo() {
    const d = (H().S.ds || []).find(x => x.headers.includes('كود الحساب') && x.headers.includes('اسم الحساب') && !x.headers.includes('مدين') && !x.headers.includes('دائن') && x.rows.length > 3); if (!d) return null;
    const ic = d.headers.indexOf('كود الحساب'), inm = d.headers.indexOf('اسم الحساب'), il = d.headers.indexOf('مستوى الحساب');
    const ie = d.headers.findIndex(h => /entity_type|نوع الكيان/i.test(String(h)));
    const acc = d.rows.map(r => ({ code: String(r[ic]).trim(), name: String(r[inm]).trim(), main: il >= 0 && /رئيسي/.test(String(r[il])), entity: ie >= 0 ? String(r[ie] || '').trim().toLowerCase() : '' })).filter(a => a.code);
    const codes = acc.map(a => a.code); const kids = a => codes.filter(c => c !== a.code && c.startsWith(a.code)).length;
    const parents = acc.filter(a => (a.main || kids(a) > 0) && kids(a) >= 0).map(a => Object.assign({ n: kids(a) }, a));
    const pick = (re1, re2, dig) => { const ps = parents.filter(p => p.code[0] === dig && p.n > 0); const ex = ps.filter(p => re1.test(p.name)).sort((a, b) => a.code.length - b.code.length || b.n - a.n)[0]; return (ex || ps.filter(p => re2.test(p.name)).sort((a, b) => a.code.length - b.code.length || b.n - a.n)[0] || {}).code || ''; };
    const common = codes2 => { if (!codes2.length) return ''; let x = codes2[0]; codes2.forEach(c => { while (x && !c.startsWith(x)) x = x.slice(0, -1); }); return x; };
    const byEntity = t => common(acc.filter(a => a.entity === t).map(a => a.code));
    // Daftra Rawnq: 12041=clients, 12043=custodies/other debit, 12044=advances.
    // A broad 1204 prefix must never turn custodies/advances into clients.
    const implicitCust = acc.some(a => /^12041\d/.test(a.code)) ? '12041' : '';
    const implicitSup = acc.some(a => /^2211\d/.test(a.code)) ? '2211' : '';
    return { acc, parents, cust: implicitCust || (byEntity('client').length < Math.min(...acc.filter(a=>a.entity==='client').map(a=>a.code.length), 99) ? byEntity('client') : '') || pick(/^(ال)?عملاء$/, /عملاء|مدينون|ذمم\s*مدين|receivable|customer/i, '1') || implicitCust, sup: implicitSup || (byEntity('supplier').length < Math.min(...acc.filter(a=>a.entity==='supplier').map(a=>a.code.length), 99) ? byEntity('supplier') : '') || pick(/^(ال)?موردون$/, /موردون|دائنون|ذمم\s*دائن|payable|supplier/i, '2') || implicitSup };
  }
  function ensurePrefix() { const c = coaInfo(); ST.coa = c; if (c) { if (!ST.pcSet && c.cust) ST.pc = c.cust; if (!ST.psSet && c.sup) ST.ps = c.sup; } }
  // z62: journal datasets in Arabic OR English headers (scenario-journals.csv: Date/Journal No./Debit/Credit...)
  // are the same source for Audit/reports as a Daftra pull — never Daftra-named only.
  const JH = { date:['التاريخ','Date','date','Journal Date'], no:['رقم القيد','Journal No.','Journal No','Journal Number','Entry No.','Entry No','journal_no'], ds:['بيان السطر','Line Description','Description','description'], es:['بيان القيد','Journal Description','Description','description'], code:['كود الحساب','Account Code','account_code','Code'], acct:['الحساب','اسم الحساب','Account Name','Account','account_name'], dr:['مدين','Debit','debit'], cr:['دائن','Credit','credit'], cc:['مركز التكلفة','Cost Center','cost_center','Analytic Account'], src:['رقم المصدر','Source No.','Source'] };
  const jHas = (d,a) => a.some(h=>d.headers.includes(h));
  const journalFile = d => jHas(d,JH.date) && jHas(d,JH.code) && jHas(d,JH.dr) && jHas(d,JH.cr) && (jHas(d,JH.no) || jHas(d,JH.es));
  const reportSources = () => { const ds=H().S.ds || []; const df = window.__DFSRC ? ds.filter(d=>d.name==='daftra-api-journals') : []; return df.length ? df : ds.filter(journalFile); };
  const realDate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d=new Date(s+'T00:00:00Z'); return !isNaN(d.getTime()) && d.toISOString().slice(0,10)===s; };
  function jds() { const ds0 = H().S.ds || []; if (window.__DFSRC) { const A = ds0.find(d => d.name === 'daftra-api-journals'); if (A) return A; } return ds0.find(journalFile) || ds0.find(d => jHas(d,JH.date) && jHas(d,JH.dr) && jHas(d,JH.cr) && (jHas(d,JH.code) || jHas(d,JH.acct)) && (jHas(d,JH.no) || jHas(d,JH.es) || jHas(d,JH.cc))); }
  const ARD = x => String(x == null ? '' : x).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 1776)).replace(/\u066B/g, '.').replace(/[\u066C\u060C]/g, ',');
  // amount -> integer halalas, once at import (100, "100", 99.99999999 all give 10000)
  const cents = x => { if (typeof x === 'number') return isFinite(x) ? Math.round(x * 100 + (x < 0 ? -1e-7 : 1e-7)) : 0; let t = ARD(x).trim(), neg = /^\(.*\)$/.test(t) || /-\s*$/.test(t); t = t.replace(/[^0-9.\-]/g, ''); const v = parseFloat(t); return isFinite(v) ? Math.round((neg && v > 0 ? -v : v) * 100 + (v < 0 ? -1e-7 : 1e-7)) : 0; };
  // exact amount in micro-units (1e-6) so sub-cent lines are preserved in calculations; display rounds only
  const micro = x => { if (typeof x === 'number') return isFinite(x) ? Math.round(x * 1e6) : 0; let t = ARD(x).trim(); if (!t) return 0; let neg = /^\(.*\)$/.test(t) || /-\s*$/.test(t); t = t.replace(/[^0-9.\-]/g, ''); if (t.startsWith('-')) { neg = true; t = t.slice(1); } const parts = t.split('.'); if (parts.length > 2) return 0; const ip = parts[0] || '0', fp = (parts[1] || ''); let frac = Number((fp + '000000').slice(0, 6) || 0); if (fp.length > 6 && fp[6] >= '5') frac++; const v = Number(ip) * 1e6 + frac; return isFinite(v) ? (neg ? -v : v) : 0; };
  const validReportAmount = x => {
    if (typeof x === 'number') return Number.isFinite(x) && x >= 0 && Number.isSafeInteger(Math.round(x * 100));
    const t=ARD(x).trim(); if (!t) return true;
    return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(t) && Number.isSafeInteger(Math.round(Number(t.replace(/,/g,''))*100));
  };
  const J_COMPANY=['معرف الشركة','Company ID','company_id'], J_ACCOUNT=['معرف الحساب','Account ID','account_id','journal_account_id'], J_CODE=['كود الحساب','Account Code','account_code'], J_VERIFIED=['تصنيف الحساب المعتمد','Verified Account Classification','verified_account_classification'];
  const col=(d,a)=>a.map(k=>d.headers.indexOf(k)).find(i=>i>=0) ?? -1;
  const field=(r,i)=>i<0?'':String(r[i] ?? '').trim();
  function reportChart(ds, source) {
    const files=ds.filter(x=>x!==source && !journalFile(x) && col(x,J_VERIFIED)>=0);
    if (!files.length) return null;
    if (files.length!==1) return {bad:true};
    const f=files[0], indexes=[J_COMPANY,J_ACCOUNT,J_CODE,J_VERIFIED].map(a=>col(f,a));
    if(indexes.some(i=>i<0) || !f.rows.length) return {bad:true};
    const byId=new Map(), byCode=new Set(), companies=new Set();
    for(const row of f.rows){
      const [company,id,code,verified]=indexes.map(i=>field(row,i)); if(!company||!id||!code||!verified)return {bad:true};
      companies.add(company); if(byId.has(id)||byCode.has(code))return {bad:true};
      byId.set(id,{company,code,verified}); byCode.add(code);
    }
    return companies.size===1 ? {byId} : {bad:true};
  }
  const META = { blankNo: 0, badDates: 0, badAmounts: 0, subcent: 0, subcentDebitMicro: 0, subcentCreditMicro: 0, noCur: false, n: 0, ccReclassN: 0, ccReclassAmt: 0 };
  // Documented cost-center reclassification (2026-12-13, Rawnq case-by-case API review).
  // A cost line moves ONLY on evidence in the line itself, never on name similarity:
  // (a) its narration explicitly says «مشروع <distinctive name of a center that exists
  //     in the loaded data>» while it is tagged to another center or none — e.g. Afnan
  //     invoice 124 (entry 0301, 58,960) tagged Watan, narration «مشروع التربية الاسلامية»;
  //     the reverse too (entry 0357 lines tagged Tarbiya, narration فن المدائن النزهة).
  // (b) exact documented rules below: entry number + date + account + amount + supplier
  //     invoice number must ALL match, and the target center must exist in the data.
  //     Ibrahim Fahd vinyl contract (invoices 1850/1862/1873/1885, cost 528,240, no
  //     center): Polyflor English 2mm, advance 2026-05-23 after Tarbiya vinyl samples
  //     2026-05-18, entry 0256 also carries the Tarbiya vinyl shipment customs/transport
  //     from the UAE, client invoices 0041/0062 — no other 2026 center can absorb it.
  // Original tag is kept on l.ccOrig and the reason on l.ccNote; totals never change.
  const CC_DOC_RULES = [
    { no: '239', date: '2026-05-23', code: '511', amt: 264120, inv: '1850', to: 'مدارس التربية الاسلامية' },
    { no: '248', date: '2026-06-06', code: '511', amt: 105648, inv: '1862', to: 'مدارس التربية الاسلامية' },
    { no: '256', date: '2026-06-13', code: '511', amt: 105648, inv: '1873', to: 'مدارس التربية الاسلامية' },
    { no: '273', date: '2026-06-28', code: '511', amt: 52824, inv: '1885', to: 'مدارس التربية الاسلامية' }
  ];
  const normCcTxt = s => String(s || '').toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  function reclassCc(out) {
    META.ccReclassN = 0; META.ccReclassAmt = 0;
    const centers = [...new Set(out.map(l => String(l.cc || '').trim()).filter(c => c && c.indexOf(' + ') < 0))];
    if (!centers.length) return out;
    const generic = new Set(['مشروع', 'شركه', 'مؤسسه', 'مدارس', 'مركز', 'تكلفه', 'للمقاولات']);
    const phrase = {};
    centers.forEach(c => { const toks = normCcTxt(c).split(' ').filter(t => t && !generic.has(t)); if (toks.length >= 2) phrase[c] = toks.join(' '); });
    const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out.forEach(l => {
      if (!/^[56]/.test(l.code || '')) return;
      const cur = String(l.cc || '').trim();
      if (cur.indexOf(' + ') >= 0) return; // multi-center lines keep Daftra shares
      const ds = normCcTxt(l.ds), dsAll = normCcTxt((l.ds || '') + ' ' + (l.es || ''));
      let to = '', why = '';
      const rule = CC_DOC_RULES.find(r => String(l.no || '').replace(/^0+/, '') === r.no && l.date === r.date && l.code === r.code && Math.abs((l.dr || 0) - r.amt) < 0.01 && dsAll.indexOf(r.inv) >= 0 && dsAll.indexOf('فينيل') >= 0 && centers.indexOf(r.to) >= 0);
      if (rule) { to = rule.to; why = 'قاعدة موثقة: عقد فينيل إبراهيم فهد فاتورة ' + rule.inv + ' (قيد ' + l.no + ') بلا مركز، وموثق لمدارس التربية الإسلامية بمراجعة API الشركة 2026-12-13'; }
      else {
        const hits = centers.filter(c => phrase[c] && new RegExp('(مشروع|لمشروع|بمشروع|مشروف|موقع|عمال)[^/]{0,30}' + escRe(phrase[c])).test(ds));
        if (hits.length === 1 && hits[0] !== cur && !(cur && phrase[cur] && ds.indexOf(phrase[cur]) >= 0)) { to = hits[0]; why = 'بيان القيد يذكر المشروع صراحة: «' + phrase[to] + '»'; }
      }
      if (to && to !== cur) { l.ccOrig = cur; l.cc = to; l.ccpct = to + ' (100%)'; l.ccNote = why; META.ccReclassN++; META.ccReclassAmt = R2(META.ccReclassAmt + (l.dr || 0) - (l.cr || 0)); }
    });
    return out;
  }
  let _linesCache = null;
  function lines() {
    const d0 = jds(); if (!d0) { _linesCache = null; return null; }
    const dsAll = H().S.ds || [];
    // Cache key: journal dataset + rows identity and every other dataset identity
    // (chart/type files affect classification). Pull/load replaces dataset objects,
    // so identity change = recompute; same objects = same lines, no re-parse.
    if (_linesCache && _linesCache.d === d0 && _linesCache.rows === d0.rows && _linesCache.ds.length === dsAll.length && _linesCache.ds.every((x, i) => x === dsAll[i] && _linesCache.dsRows[i] === x.rows)) {
      Object.assign(META, _linesCache.meta); return _linesCache.out;
    }
    META.badDates=0; META.badAmounts=0; META.subcent=0; META.subcentDebitMicro=0; META.subcentCreditMicro=0; META.noCur=true; META.chartIssue=false;
    const d = d0; const hx = n => d.headers.indexOf(n), hf = a => { for (let i = 0; i < a.length; i++) { const j = hx(a[i]); if (j >= 0) return j; } return -1; };
    const iAt = hf(['المرفقات', 'عدد المرفقات', 'مرفقات', 'مرفق', 'Attachments', 'attachments', 'Attachment', 'Files', 'files']), attN = v => { const t = String(v == null ? '' : v).trim(); if (!t) return 0; if (/^(0|لا|لا يوجد|no|none|false|-)$/i.test(t)) return 0; const n = parseFloat(t.replace(/,/g, '')); return isFinite(n) ? n : 1; };
    const iId = hf(['معرف القيد', 'معرّف القيد', 'الرقم التسلسلي', 'journal_id', 'id', 'ID']), iTy = hf(['نوع القيد', 'نوع المصدر', 'المصدر', 'النوع']), iBr = hf(['الفرع', 'branch']), iCo = hf(['معرف الشركة', 'كود الشركة', 'الشركة', 'اسم الشركة', 'company_id', 'Company ID', 'Company', 'Company Name', 'company']);
    const iClass=hf(['تصنيف الحساب المعتمد','Verified Account Classification','verified_account_classification']);
    const iClaimedClass=hf(['تصنيف الحساب','Account Classification','account_classification','Account Type','account_type']);
    const iCur=hf(['العملة المحلية','عملة الشركة','local_currency_code','base_currency','العملة','عملة القيد','Currency','currency_code']); META.noCur = iCur < 0; META.blankNo = 0; META.badDates = 0;
    const chart=reportChart(H().S.ds || [],d), jCoId=col(d,J_COMPANY), jAccount=col(d,J_ACCOUNT), jCode=col(d,J_CODE);
    // Account nature by code from the loaded chart (Odoo Type/account_type):
    // 400xxx cost, 500xxx sales, 604000 equity — reports must not re-derive
    // the group from Daftra code prefixes when the chart states the nature.
    const typeByCode = {}, typeByCN = {}, _typeCodeN = {};
    (H().S.ds || []).forEach(x => { if (x === d || journalFile(x)) return;
      const ic = x.headers.findIndex(h => /^(كود الحساب|code|account code|account_code)$/i.test(String(h).trim()));
      const inm = x.headers.findIndex(h => /^(اسم الحساب|account name|name)$/i.test(String(h).trim()));
      const it = x.headers.findIndex(h => /^(نوع الحساب|type|account_type|account type)$/i.test(String(h).trim()));
      if (ic < 0 || it < 0) return;
      x.rows.forEach(r => { const c = String(r[ic] ?? '').trim(), t = String(r[it] ?? '').trim(), nm = inm >= 0 ? String(r[inm] ?? '').trim() : '';
        if (c && /^(asset_|liability_|equity|income|expense|current assets|fixed assets|current liabilities|non-current liabilities|cost of revenue|other income|depreciation|prepayments|bank and cash|receivable|payable|credit card|expenses|current year earnings)/i.test(t)) { _typeCodeN[c] = (_typeCodeN[c] || 0) + 1; typeByCode[c] = t; if (nm) typeByCN[c + '|' + nm] = t; } }); });
    Object.keys(_typeCodeN).forEach(c => { if (_typeCodeN[c] > 1) delete typeByCode[c]; }); // z100 mixed charts: duplicate code type is ambiguous
    if(chart && (chart.bad||jCoId<0||jAccount<0||jCode<0)) META.chartIssue=true;
    const out = d.rows.map((r, i) => {
      const date = dt(r[hf(JH.date)]); const iNo = hf(JH.no); const no = iNo >= 0 ? String(r[iNo] == null ? '' : r[iNo]).trim() : '';
      const vd=r[hf(JH.dr)], vc=r[hf(JH.cr)];
      const exactDebitMicro = micro(vd), exactCreditMicro = micro(vc);
      const sourceDebit = Math.round(exactDebitMicro / 10000), sourceCredit = Math.round(exactCreditMicro / 10000);
      if(!validReportAmount(vd) || !validReportAmount(vc) || (exactDebitMicro>0 && exactCreditMicro>0)) META.badAmounts++;
      { const td = exactDebitMicro !== 0 && Math.abs(exactDebitMicro) < 5000, tc = exactCreditMicro !== 0 && Math.abs(exactCreditMicro) < 5000;
        if (td || tc) { META.subcent++; if (td) META.subcentDebitMicro += exactDebitMicro; if (tc) META.subcentCreditMicro += exactCreditMicro; } }
      let drc = exactDebitMicro / 10000, crc = exactCreditMicro / 10000; if (drc > 0 && crc > 0) { const nt = drc - crc; drc = Math.max(nt, 0); crc = Math.max(-nt, 0); } // a line with both sides is netted once, here; fractional cents preserved
      const ek = iId >= 0 && String(r[iId] || '').trim() ? 'id|' + String(r[iId]).trim() : no ? [iTy >= 0 ? String(r[iTy] || '').trim() : '', iBr >= 0 ? String(r[iBr] || '').trim() : '', String(date).slice(0, 4), no].join('|') : '';
      // Report-only journal identity, preserving the established bookkeeping keys elsewhere.
      const meta = j => j < 0 ? '' : String(r[j] ?? '').trim();
      const reportId = meta(iId) || (d.name === 'daftra-api-journals' && /^\d+$/.test(meta(hf(JH.src))) ? meta(hf(JH.src)) : '');
      const reportKey = reportId || no ? JSON.stringify([d.name || d.file || '', meta(iCo), meta(iBr), date, meta(iTy), reportId ? 'id' : 'no', reportId || no]) : '';
      let verified=meta(iClass);
      if(chart && (sourceDebit||sourceCredit)) {
        const mapped=chart.byId?.get(meta(jAccount));
        if(!mapped || mapped.company!==meta(jCoId) || mapped.code!==meta(jCode)) META.chartIssue=true;
        else if(verified && verified.toLowerCase()!==mapped.verified.toLowerCase()) META.chartIssue=true;
        else verified=mapped.verified;
      }
      const iCode = hf(JH.code), iAcct = hf(JH.acct); let _code = iCode >= 0 ? String(r[iCode] || '').trim() : '', _acct = iAcct >= 0 ? String(r[iAcct] || '').trim() : ''; if (!_code && _acct) { const _m = ARD(_acct).match(/^\s*([1-6]\d{0,7})\s*[-–—:]?\s+(.+)$/); if (_m) { _code = _m[1]; _acct = _m[2].trim() || _acct; } }
      return { exactDebitMicro, exactCreditMicro, partner: meta(hf(['العميل/المورد', 'العميل', 'المورد', 'partner', 'Partner'])), acctId: meta(hf(['معرف الحساب', 'account_id', 'معرّف الحساب'])), acctType: typeByCN[_code + '|' + _acct] || typeByCode[_code] || meta(iClaimedClass), reportCashClass:verified, reportClaimedClass:meta(iClaimedClass), reportCurrency:meta(iCur).toUpperCase(), sourceDebit, sourceCredit, reportKey, reportId, reportCompany: meta(iCo), reportBranch: meta(iBr), reportType: meta(iTy), id: (d.name || d.file || 'f') + '#' + (i + 1), row: i + 1, src: hf(JH.src) >= 0 ? String(r[hf(JH.src)] || '').trim() : '', date, no, ek, ds: String(r[Math.max(hf(JH.ds), hf(JH.es))] || '').trim(), es: hf(JH.es) >= 0 ? String(r[hf(JH.es)] || '').trim() : '', code: _code, acct: _acct, drc, crc, dr: drc / 100, cr: crc / 100, cc: hf(JH.cc) >= 0 ? String(r[hf(JH.cc)] || '').trim() : '', ccpct: hx('نسبة مركز التكلفة') >= 0 ? String(r[hx('نسبة مركز التكلفة')] || '').trim() : '', att: iAt >= 0 ? attN(r[iAt]) : undefined };
    }).filter(l => { if (!realDate(l.date)) { META.badDates++; return false; } return true; });
    out.forEach(l => { if (!l.no && !l.ek) META.blankNo++; if (!l.ek) l.ek = 'x' + l.row; }); META.n = out.length; META.unclassified = out.filter(l => !/^[1-6]/.test(l.code || '')).length;
    const finalOut = reclassCc(out);
    _linesCache = { d, rows: d.rows, ds: dsAll.slice(), dsRows: dsAll.map(x => x.rows), out: finalOut, meta: Object.assign({}, META) };
    return finalOut;
  }
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  // FIFO ageing of open items: open side = debits for customers, credits for suppliers
  function ageing(ls, asOf, cust) {
    // Advance payments (credit before any invoice, or overpayment) offset the oldest open
    // items as of the ageing date, whatever their order: buckets are never negative and
    // sum exactly to max(balance, 0); a net advance is a credit balance, not negative overdue.
    const items = [], sorted = ls.slice().sort((a, b) => a.date.localeCompare(b.date));
    let credit = 0;
    sorted.forEach(l => { const inc = cust ? l.dr : l.cr, out = cust ? l.cr : l.dr; if (inc > 0) items.push({ date: l.date, amt: inc }); credit += out; });
    for (let i = 0; i < items.length && credit > 0; i++) { const t = Math.min(items[i].amt, credit); items[i].amt -= t; credit -= t; }
    const b = [0, 0, 0, 0]; items.forEach(o => { if (o.amt <= 0.005) return; const a = days(o.date, asOf); b[a <= 30 ? 0 : a <= 60 ? 1 : a <= 90 ? 2 : 3] += o.amt; }); return b.map(x => R2(Math.max(x, 0)));
  }
  const natCc = l => String((l && l.acctType) || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const isRevCc = l => /^(income|income_other|other_income)$/.test(natCc(l)) ? true : /^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/.test(natCc(l)) ? false : /^4/.test(l.code); // Odoo nature beats code: 400950 contract cost is cost, 500100 sales is revenue
  const isCostCc = l => /^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/.test(natCc(l)) ? true : /^(income|income_other|other_income)$/.test(natCc(l)) ? false : /^[5-9]/.test(l.code);
  // z76: a line belongs ONLY to the center(s) tagged on the line itself (after
  // documented reclassification), split by Daftra percentages. Entry-level
  // inheritance (effCc) linked a client to every center in compound collection
  // entries and credited full cost lines to every center in the entry:
  // Tarbiya showed 6 centers / cost 1,777,551.21 and center cost 899,424.86
  // (= revenue, profit 19.13) instead of its own 752,094.18.
  const ownCcShares = l => { const raw = String(l.ccpct || '');
    if (raw.includes('%')) { const parts = []; const re = /([^,()]+?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\)/g; let m;
      while ((m = re.exec(raw))) if (m[1].trim()) parts.push([m[1].trim(), +m[2] / 100]);
      const tot = parts.reduce((a, x) => a + x[1], 0); if (parts.length && tot > 0) return parts.map(x => [x[0], x[1] / tot]); }
    const names = String(l.cc || '').split(' + ').map(x => x.trim()).filter(Boolean);
    return names.map(n => [n, 1 / names.length]); };
  function build() {
    const L = lines(); if (!L) return null; const cust = ST.kind !== 'sup'; const pre = cust ? ST.pc : ST.ps;
    const ccE = {}; L.forEach(l => { if (l.cc && l.ek) (ccE[l.ek] = ccE[l.ek] || new Set()).add(l.cc); });
    const effCc = l => l.cc || (l.ek && ccE[l.ek] ? [...ccE[l.ek]].join(' + ') : '');
    const dates = L.map(l => l.date).sort(); const from = ST.from || '', to = ST.to || dates[dates.length - 1], asOf = to;
    const by = {}; L.filter(l => l.code.startsWith(pre)).forEach(l => { (by[l.code + ' - ' + l.acct] = by[l.code + ' - ' + l.acct] || []).push(l); });
    const byEntry = {}; L.forEach(l => { if (l.ek) (byEntry[l.ek] = byEntry[l.ek] || []).push(l); });
    const rows = Object.keys(by).sort().map(k => {
      const all = by[k].filter(l => l.date <= to), per = all.filter(l => !from || l.date >= from); const sg = l => cust ? l.dr - l.cr : l.cr - l.dr;
      const open = from ? all.filter(l => l.date < from).reduce((t, l) => t + sg(l), 0) : 0, dr = per.reduce((t, l) => t + l.dr, 0), cr = per.reduce((t, l) => t + l.cr, 0), close = all.reduce((t, l) => t + sg(l), 0);
      const ag = ageing(all, asOf, cust);
      const ccsSet = new Set();
      per.forEach(l => { if (!l.ek) return; (byEntry[l.ek] || []).forEach(x => { if (cust ? isRevCc(x) : isCostCc(x)) ownCcShares(x).forEach(y => ccsSet.add(y[0])); }); });
      const ccs = [...ccsSet];
      let rev = 0; const seen = new Set(); per.forEach(l => { if (l.ek && !seen.has(l.ek)) { seen.add(l.ek); rev += (byEntry[l.ek] || []).filter(x => isRevCc(x)).reduce((t, x) => t + (x.cr - x.dr), 0); } });
      return { key: k, lines: per, all, open: R2(open), dr: R2(dr), cr: R2(cr), close: R2(close), advance: R2(Math.max(-close, 0)), ag, over60: R2(Math.max(ag[2] + ag[3], 0)), ccs, rev: R2(rev), last: all.length ? all[all.length - 1].date : '' };
    });
    return { L, rows, cust, from, to, effCc, byEntry };
  }
  function pfx(id, label, val, dig) { const c = ST.coa; if (!c) return '<label>' + label + ' (كود)<input id="' + id + '" value="' + esc(val) + '" style="min-width:80px"></label>'; const ps = c.parents.filter(p => p.code[0] === dig && p.n > 0); return '<label>' + label + '<select id="' + id + '">' + ps.map(p => '<option value="' + esc(p.code) + '"' + (p.code === val ? ' selected' : '') + '>' + esc(p.code + ' - ' + p.name + ' (' + p.n + ' حساب تحته)') + '</option>').join('') + '</select></label>'; }
  const AGH = ['0-30 يوم', '31-60 يوم', '61-90 يوم', 'أكثر من 90 يوم'];
  // Colour code for every statement row: red = negative (advance/overpayment),
  // yellow = large or old outstanding, faint = settled zero, blue = search hit (shared).
  const balNote = (bal, over60, cust) => bal < -0.005 ? '<span class="noteB noteR">⚠ سالب: ' + (cust ? 'تحصيل زائد / دفعة مقدمة من العميل' : 'دفعة مقدمة / سداد زائد لنا عند المورد') + '</span>'
    : Math.abs(bal) <= 0.005 ? '<span class="noteB noteZ">مسدد</span>'
    : (bal >= 50000 || over60 > 0) ? '<span class="noteB noteO">⚠ مستحق كبير/قديم</span>' : (cust ? 'مستحق لنا' : 'مستحق للمورد');
  const balCls = (bal, over60) => bal < -0.005 ? 'stR' : Math.abs(bal) <= 0.005 ? 'stZero' : (bal >= 50000 || over60 > 0) ? 'stO' : '';
  const legend = cust => '<div class="legend"><span class="lg stR">■ أحمر ⚠: رصيد سالب = ' + (cust ? 'حصّلنا أكتر من الفواتير' : 'دفعنا أكتر من الفواتير (دفعة مقدمة)') + '</span><span class="lg stO">■ أصفر ⚠: مستحق كبير أو متأخر أكثر من 60 يوم</span><span class="lg stGr">■ باهت: مسدد صفر</span><span class="lg rhHit">■ أزرق: صف مطابق لبحثك في الجدول</span></div>';
  function view() {
    ensurePrefix(); const D = build(); let h = '';
    h += '<div class="card"><h3>كشوف العملاء والموردين والتقرير المدمج (من قيود اليومية)</h3><div class="hint">كل الأرقام من قيود اليومية على حسابات العملاء والموردين، حتى لو الموردون مسجلون كقيود وليس فواتير. العميل = كل حساب تحت الحساب الرئيسي ' + esc(ST.pc) + '، المورد = كل حساب تحت ' + esc(ST.ps) + (ST.coa ? ' (مقروءان من هرم دليل الحسابات)' : ' (لا يوجد دليل حسابات محمّل، افتراض مؤقت)') + ' (غيّرهما إن اختلف دليلك). الأعمار بطريقة الأقدم أولًا (FIFO). مسودة مساعدة، راجعها قبل الاعتماد.</div>';
    h += '<div class="sub2">' + [['cust', 'العملاء (مستحق لنا)'], ['sup', 'الموردون (مستحق علينا)'], ['merged', 'التقرير المدمج']].map(x => '<button data-jk="' + x[0] + '" class="' + (ST.kind === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
    h += '<div class="row"><label>من تاريخ<input type="text" id="jf" value="' + esc(ST.from) + '" placeholder="YYYY-MM-DD"></label><label>إلى تاريخ<input type="text" id="jt" value="' + esc(ST.to) + '" placeholder="YYYY-MM-DD"></label>' + pfx('jpc', 'حساب العملاء الرئيسي', ST.pc, '1') + pfx('jps', 'حساب الموردين الرئيسي', ST.ps, '2') + '</div></div>';
    if (!D) return h + '<div class="card">لا توجد قيود يومية محمّلة. اسحبها من دفترة (الصفحة الرئيسية، الخيار ٢) أو ارفع ملف القيود (التاريخ، رقم القيد، كود الحساب، الحساب، مدين، دائن).</div>';
    if (ST.kind === 'merged') return h + merged();
    const label = D.cust ? 'العميل' : 'المورد', Rw = D.rows;
    if (!Rw.length) return h + '<div class="card">لا توجد حركات على حسابات تبدأ بـ ' + esc(D.cust ? ST.pc : ST.ps) + '. غيّر البادئة أعلاه.</div>';
    const tot = f => R2(Rw.reduce((t, r) => t + f(r), 0)), pos = Rw.filter(r => r.close > 0.005), neg = Rw.filter(r => r.close < -0.005);
    h += '<div class="card"><div class="kpis"><div class="kpi"><small>عدد الحسابات</small><div>' + Rw.length + '</div></div><div class="kpi ' + (D.cust ? 'ok' : 'bad') + '"><small>' + (D.cust ? 'إجمالي مستحق لنا' : 'إجمالي مستحق علينا') + '</small><div>' + fmt(R2(pos.reduce((t, r) => t + r.close, 0))) + '</div></div><div class="kpi"><small>أرصدة عكسية</small><div>' + fmt(R2(neg.reduce((t, r) => t + r.close, 0))) + '</div></div><div class="kpi bad"><small>متأخر أكثر من 60 يوم</small><div>' + fmt(tot(r => r.over60)) + '</div></div></div>';
    h += '<div class="row"><label>' + label + '<select id="jsel"><option value="">— كل ' + (D.cust ? 'العملاء' : 'الموردين') + ' (ملخص) —</option>' + Rw.map(r => '<option value="' + esc(r.key) + '"' + (ST.sel === r.key ? ' selected' : '') + '>' + esc(r.key) + '</option>').join('') + '</select></label><button class="b g" id="jx">تحميل Excel</button></div>';
    if (ST.sel && Rw.find(r => r.key === ST.sel)) { const r = Rw.find(x => x.key === ST.sel); let run = r.open;
      h += '<h4>كشف حساب: ' + esc(r.key) + '</h4><div class="kpis"><div class="kpi"><small>رصيد أول المدة</small><div>' + fmt(r.open) + '</div></div><div class="kpi"><small>مدين</small><div>' + fmt(r.dr) + '</div></div><div class="kpi"><small>دائن</small><div>' + fmt(r.cr) + '</div></div><div class="kpi ok"><small>الرصيد الختامي (' + (D.cust ? 'مدين = علينا له؟ لا: مستحق لنا' : 'دائن = مستحق له') + ')</small><div>' + fmt(r.close) + '</div></div></div>';
      const srows = r.lines.slice().sort((a, b) => a.date.localeCompare(b.date)).map(l => { run += D.cust ? l.dr - l.cr : l.cr - l.dr; return [l.date, l.no, l.ds, D.effCc(l), R2(l.dr), R2(l.cr), R2(run), balNote(R2(run), 0, D.cust)]; });
      h += legend(D.cust) + tbl(['التاريخ', 'رقم القيد', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الرصيد', 'ملاحظة'], srows, { num: [4, 5, 6], limit: 1500, raw: [7], totals: [R2(r.dr), R2(r.cr), R2(r.close), ''], rowCls: x => balCls(x[6], 0) });
      h += '<h4>أعمار الرصيد</h4>' + tbl(AGH, [r.ag], { num: [0, 1, 2, 3] });
    } else {
      const AC = window.__ACCT, tbm = {}; if (AC && AC.built && AC.built.merged) AC.built.merged.t.rows.forEach(x => tbm[String(x['كود الحساب'])] = x);
      const hasTb = Object.keys(tbm).length > 0, tbOf = r => { const x = tbm[String(r.key.split(' - ')[0]).trim()]; return x ? R2(D.cust ? x.net : -x.net) : null; };
      const bad = hasTb ? Rw.filter(r => { const t = tbOf(r); return t === null || Math.abs(r.close - t) >= 1; }) : [];
      if (hasTb) h += '<div class="hint" style="font-weight:700;color:' + (bad.length ? '#b91c1c' : '#15803d') + '">مطابقة كشف الحساب مع ميزان المراجعة: ' + (bad.length ? bad.length + ' من ' + Rw.length + ' حسابًا فيها فرق (باللون الأحمر في الجدول). اختر الحساب من القائمة أعلاه لترى حركاته.' : 'كل الأرصدة مطابقة ✓') + '</div>';
      else h += '<div class="hint">ارفع ميزان المراجعة (أو اسحبه من Daftra) لتظهر مطابقة رصيد كل ' + label + ' مع الميزان.</div>';
      h += legend(D.cust) + tbl([label, 'مراكز التكلفة', 'رصيد أول المدة', 'مدين', 'دائن', 'الرصيد الختامي (من القيود)', 'ملاحظة', 'رصيد الميزان', 'الفرق', 'متأخر > 60 يوم', 'آخر حركة'], Rw.map(r => { const t = hasTb ? tbOf(r) : null; return [r.key, r.ccs.join('، '), r.open, r.dr, r.cr, r.close, balNote(r.close, r.over60, D.cust), t === null ? '' : t, t === null ? '' : R2(r.close - t), r.over60, r.last]; }), { num: [2, 3, 4, 5, 7, 8, 9], limit: 1000, raw: [6], totals: [tot(r => r.open), tot(r => r.dr), tot(r => r.cr), tot(r => r.close), '', '', '', tot(r => r.over60), ''], rowCls: r => (r[8] !== '' && Math.abs(r[8]) >= 1) ? 'stR' : balCls(r[5], r[9]) });
    }
    return h + '<div class="hint">المصدر: سطور قيود اليومية. الرصيد الموجب = ' + (D.cust ? 'مستحق لنا على العميل' : 'مستحق علينا للمورد') + '. لم يُختبر على قيود دفترة الحقيقية بعد.</div></div>';
  }
  function merged() {
    const ST0 = ST.kind; ST.kind = 'cust'; const C = build(); ST.kind = 'sup'; const S = build(); ST.kind = ST0;
    const L = C.L, cash = {}; L.filter(l => /^120[12]/.test(l.code)).forEach(l => { const k = l.code + ' - ' + l.acct; cash[k] = (cash[k] || 0) + l.dr - l.cr; });
    const cashTot = R2(Object.values(cash).reduce((t, x) => t + x, 0)), ar = R2(C.rows.reduce((t, r) => t + r.close, 0)), ap = R2(S.rows.reduce((t, r) => t + r.close, 0));
    let h = '<div class="card"><h3>المركز النهائي (أرصدة ختامية تراكمية حتى ' + esc(C.to) + ')</h3><div class="kpis"><div class="kpi"><small>النقد والبنوك (1201/1202)</small><div>' + fmt(cashTot) + '</div></div><div class="kpi ok"><small>مستحق لنا من العملاء</small><div>' + fmt(ar) + '</div></div><div class="kpi bad"><small>مستحق علينا للموردين</small><div>' + fmt(ap) + '</div></div><div class="kpi"><small>الصافي (نقد + عملاء − موردين)</small><div>' + fmt(R2(cashTot + ar - ap)) + '</div></div></div><div class="hint">حتى تاريخ ' + esc(C.to) + '. الأرصدة الجارية من القيود، وليست قائمة مركز مالي كاملة.</div></div>';
    const perL = L.filter(l => (!C.from || l.date >= C.from) && (!C.to || l.date <= C.to));
    const ccs = {}; perL.forEach(l => { const sh = ownCcShares(l); (sh.length ? sh : [['(بدون مركز)', 1]]).forEach(([cc, share]) => { const o = ccs[cc] || (ccs[cc] = { rev: 0, cost: 0, n: 0 }); if (isRevCc(l)) o.rev += (l.cr - l.dr) * share; else if (isCostCc(l)) o.cost += (l.dr - l.cr) * share; o.n++; }); });
    const custCc = {}; C.rows.forEach(r => r.ccs.forEach(c => { (custCc[c] = custCc[c] || []).push(r); }));
    h += '<div class="card"><h3>حسب مركز التكلفة / المشروع — ' + ((C.from || ST.to) ? 'فترة ' + esc(C.from || 'من البداية') + ' → ' + esc(C.to) + ' (نفس فلتر الفترة)' : 'تراكمي: كل القيود المحمّلة (لا فلتر فترة)') + '</h3>' + tbl(['مركز التكلفة', 'إيرادات', 'تكاليف ومصروفات', 'الربح', 'عملاء مرتبطون', 'رصيد هؤلاء العملاء (ختامي تراكمي)'], Object.keys(ccs).sort().map(k => { const o = ccs[k], cl = custCc[k] || []; return [k, R2(o.rev), R2(o.cost), R2(o.rev - o.cost), cl.length, R2(cl.reduce((t, r) => t + r.close, 0))]; }), { num: [1, 2, 3, 4, 5], limit: 500 }) + '<div class="hint">المركز يؤخذ من سطر القيد أو من أي سطر في نفس القيد، وهو وسم على مستوى القيد إن جاء من سحب دفترة. الإيراد والتكلفة بطبيعة الحساب من الدليل (Odoo: 400xxx تكلفة و500xxx مبيعات)، وبدون طبيعة بالكود.</div></div>';
    const sum = (rows, f) => R2(rows.reduce((t, r) => t + f(r), 0));
    h += '<div class="card"><h3>حسب العميل</h3>' + legend(true) + tbl(['العميل', 'مراكز التكلفة', 'مبيعات الفترة (إيراد في نفس القيود)', 'مدين (فواتير)', 'دائن (محصّل)', 'الرصيد', 'ملاحظة', 'متأخر > 60'], C.rows.map(r => [r.key, r.ccs.join('، '), r.rev, r.dr, r.cr, r.close, balNote(r.close, r.over60, true), r.over60]), { num: [2, 3, 4, 5, 7], limit: 1000, raw: [6], totals: [sum(C.rows, r => r.rev), sum(C.rows, r => r.dr), sum(C.rows, r => r.cr), sum(C.rows, r => r.close), '', sum(C.rows, r => r.over60)], rowCls: r => balCls(r[5], r[7]) }) + '</div>';
    h += '<div class="card"><h3>حسب المورد</h3>' + legend(false) + tbl(['المورد', 'مراكز التكلفة', 'مشتريات (دائن)', 'مدفوع (مدين)', 'الرصيد المستحق', 'ملاحظة', 'متأخر > 60'], S.rows.map(r => [r.key, r.ccs.join('، '), r.cr, r.dr, r.close, balNote(r.close, r.over60, false), r.over60]), { num: [2, 3, 4, 6], limit: 1000, raw: [5], totals: [sum(S.rows, r => r.cr), sum(S.rows, r => r.dr), sum(S.rows, r => r.close), '', sum(S.rows, r => r.over60)], rowCls: r => balCls(r[4], r[6]) }) + '</div>';
    h += '<div class="row"><button class="b g" id="jx">تحميل التقرير المدمج Excel</button></div>';
    return h;
  }
  function exportX() {
    const ST0 = ST.kind, sh = [];
    if (ST.kind === 'merged') { ST.kind = 'cust'; const C = build(); ST.kind = 'sup'; const S = build(); ST.kind = ST0;
      sh.push(['العملاء', [['العميل', 'مراكز التكلفة', 'مبيعات الفترة', 'مدين', 'دائن', 'الرصيد', 'متأخر > 60']].concat(C.rows.map(r => [r.key, r.ccs.join('، '), r.rev, r.dr, r.cr, r.close, r.over60])), [34, 24, 16, 16, 16, 16, 16]]);
      sh.push(['الموردون', [['المورد', 'مراكز التكلفة', 'دائن', 'مدين', 'الرصيد المستحق', 'متأخر > 60']].concat(S.rows.map(r => [r.key, r.ccs.join('، '), r.cr, r.dr, r.close, r.over60])), [34, 24, 16, 16, 16, 16]]);
      H().download(sh, 'التقرير-المدمج.xlsx'); return; }
    const D = build(); if (!D) return;
    sh.push(['الملخص', [['الحساب', 'مراكز التكلفة', 'رصيد أول المدة', 'مدين', 'دائن', 'الرصيد الختامي', '0-30', '31-60', '61-90', '+90']].concat(D.rows.map(r => [r.key, r.ccs.join('، '), r.open, r.dr, r.cr, r.close].concat(r.ag))), [34, 24, 16, 14, 14, 16, 12, 12, 12, 12]]);
    const sel = D.rows.find(r => r.key === ST.sel);
    (sel ? [sel] : D.rows.slice(0, 30)).forEach((r, i) => { let run = r.open; sh.push([('كشف ' + (i + 1) + ' ' + r.key).slice(0, 31).replace(/[\\/:*?\[\]]/g, ' '), [['التاريخ', 'رقم القيد', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الرصيد']].concat(r.lines.slice().sort((a, b) => a.date.localeCompare(b.date)).map(l => { run += D.cust ? l.dr - l.cr : l.cr - l.dr; return [l.date, l.no, l.ds, D.effCc(l), R2(l.dr), R2(l.cr), R2(run)]; })), [12, 12, 40, 20, 14, 14, 14]]); });
    H().download(sh, (D.cust ? 'كشوف-العملاء' : 'كشوف-الموردين') + '.xlsx');
  }
  function bind() {
    document.querySelectorAll('[data-jk]').forEach(b => b.onclick = () => { ST.kind = b.dataset.jk; ST.sel = ''; window.__render(); });
    [['jf', 'from'], ['jt', 'to'], ['jpc', 'pc'], ['jps', 'ps']].forEach(([id, k]) => { if ($(id)) $(id).onchange = e => { ST[k] = e.target.value.trim(); if (k === 'pc') ST.pcSet = 1; if (k === 'ps') ST.psSet = 1; ST.sel = ''; window.__render(); }; });
    if ($('jsel')) $('jsel').onchange = e => { ST.sel = e.target.value; window.__render(); };
    if ($('jx')) $('jx').onclick = exportX;
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['jst', 'كشوف العملاء والموردين والمدمج']); EXT.views.jst = view; EXT.binds.jst = bind; window.__JST = { build, ageing }; window.__STMTMETA = META; window.__JSTCOA = () => { ensurePrefix(); return ST.coa ? { cust: ST.coa.cust, sup: ST.coa.sup, acc: ST.coa.acc, parents: ST.coa.parents } : null; }; window.__STMT = { lines, reportSourceCount:()=>reportSources().length, build: k => { ensurePrefix(); const p = ST.kind; ST.kind = k; try { return build(); } finally { ST.kind = p; } } };
  // ---- Daftra trial balance (pulled) vs balances computed from the journal lines
  const TC = { to: '', all: false };
  function tbcView() {
    const A = window.__ACCT, B = A && A.built; let h = '<div class="card"><h3>مقارنة ميزان مراجعة دفترة بأرصدة القيود (تلقائيًا)</h3><div class="hint">العمود الأول من ميزان المراجعة الذي سحبته من دفترة أو رفعته. العمود الثاني محسوب من مجموع قيود اليومية لكل حساب. الفرق يكشف قيدًا ناقصًا في السحب أو ميزانًا بتاريخ مختلف أو خطأ. مقارنة على مستوى الحساب الفرعي.</div>';
    const L = lines(); if (!B || !B.merged || !L) return h + '<div class="hint">يلزم ميزان المراجعة (دليل الحسابات اختياري) وقيود اليومية معًا. اسحبهما من دفترة أو ارفعهما.</div></div>';
    const tb = {}; B.merged.t.rows.filter(r => r.posting).forEach(r => { const c = String(r['كود الحساب']); const o = tb[c] || (tb[c] = { name: r['اسم الحساب'] || '', net: 0 }); o.net += r.net; });
    const jl = {}; L.filter(l => !TC.to || l.date <= TC.to).forEach(l => { const o = jl[l.code] || (jl[l.code] = { name: l.acct, net: 0 }); o.net += l.dr - l.cr; });
    const codes = [...new Set(Object.keys(tb).concat(Object.keys(jl)))].sort();
    const rows = codes.map(c => { const a = tb[c] ? R2(tb[c].net) : null, b = jl[c] ? R2(jl[c].net) : null, d = R2((a || 0) - (b || 0)); return [c, (tb[c] || jl[c]).name, a === null ? 'غير موجود في الميزان' : a, b === null ? 'لا قيود' : b, d, Math.abs(d) < 0.5 ? 'متطابق' : a === null ? 'في القيود فقط' : b === null ? 'في الميزان فقط' : 'فرق']; });
    const bad = rows.filter(r => r[5] !== 'متطابق'), grp = {}; rows.forEach(r => { const g = String(r[0])[0]; const o = grp[g] || (grp[g] = [0, 0]); o[0] += typeof r[2] === 'number' ? r[2] : 0; o[1] += typeof r[3] === 'number' ? r[3] : 0; });
    const GN = { 1: 'الأصول (1)', 2: 'الالتزامات (2)', 3: 'حقوق الملكية (3)', 4: 'الإيرادات (4)', 5: 'التكاليف والمصروفات (5)', 6: 'مصروفات (6)', 7: 'مصروفات (7)', 8: 'أخرى (8)', 9: 'أخرى (9)' };
    h += '<div class="row"><label>قيود حتى تاريخ (اختياري، لمطابقة تاريخ الميزان)<input id="tcto" value="' + esc(TC.to) + '" placeholder="YYYY-MM-DD"></label><button class="b' + (TC.all ? ' g' : '') + '" id="tcall">' + (TC.all ? 'عرض الفروقات فقط' : 'عرض كل الحسابات') + '</button><button class="b g" id="tcx">تحميل Excel</button></div>';
    h += '<div class="kpis"><div class="kpi"><small>حسابات</small><div>' + rows.length + '</div></div><div class="kpi ' + (bad.length ? 'bad' : 'ok') + '"><small>حسابات فيها فرق</small><div>' + bad.length + '</div></div><div class="kpi"><small>إجمالي الفروقات</small><div>' + fmt(R2(rows.reduce((t, r) => t + Math.abs(r[4]), 0))) + '</div></div></div>';
    h += '<h4>إجماليات حسب الفئة (أول رقم من الكود)</h4>' + tbl(['الفئة', 'ميزان دفترة (مدين − دائن)', 'من القيود', 'الفرق'], Object.keys(grp).sort().map(g => [GN[g] || g, R2(grp[g][0]), R2(grp[g][1]), R2(grp[g][0] - grp[g][1])]), { num: [1, 2, 3] });
    h += '<h4>' + (TC.all ? 'كل الحسابات' : 'الحسابات التي فيها فرق') + '</h4>' + tbl(['الكود', 'الحساب', 'ميزان دفترة', 'من القيود', 'الفرق', 'الحالة'], (TC.all ? rows : bad), { num: [2, 3, 4], limit: 1500, rowCls: r => r[5] === 'متطابق' ? 'stG' : 'stR' });
    TC.rows = rows; return h + '<div class="hint">لم يُختبر على بيانات دفترة الحقيقية. إن كان الميزان مسحوبًا بتاريخ غير تاريخ آخر قيد فاكتب التاريخ أعلاه. إشارة الرصيد: موجب = مدين، سالب = دائن.</div></div>';
  }
  function tbcBind() {
    if ($('tcto')) $('tcto').onchange = e => { TC.to = e.target.value.trim(); window.__render(); }; if ($('tcall')) $('tcall').onclick = () => { TC.all = !TC.all; window.__render(); };
    if ($('tcx')) $('tcx').onclick = () => H().download([['مقارنة الميزان بالقيود', [['الكود', 'الحساب', 'ميزان دفترة', 'من القيود', 'الفرق', 'الحالة']].concat(TC.rows || []), [14, 34, 18, 18, 16, 16]]], 'مقارنة-ميزان-دفترة-بالقيود.xlsx');
  }
  EXT.tabs.push(['tbc', 'مقارنة ميزان دفترة بالقيود']); EXT.views.tbc = tbcView; EXT.binds.tbc = tbcBind;


  // ---- project / customer dashboard: contract <-> customer <-> cost centers <-> invoices <-> collections
  const CK = 'rh_contracts_v1', CS = {}; const coIdS = () => (window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || ''; const coKeyS = b => coIdS() ? b + ':' + coIdS() : b; let csFor = null;
  function ensureCS() { const id = coIdS(); if (id === csFor) return; csFor = id; Object.keys(CS).forEach(k => delete CS[k]); PD.sel = ''; PD.note = '';
    try { Object.assign(CS, JSON.parse(localStorage.getItem(coKeyS(CK)) || '{}')); } catch (e) { } }
  const saveC = () => { ensureCS(); try { localStorage.setItem(coKeyS(CK), JSON.stringify(CS)); } catch (e) { } };
  const PD = { sel: '', note: '' };
  const sm = (a, f) => R2(a.reduce((t, x) => t + f(x), 0));
  function pdData() {
    ensureCS(); ensurePrefix(); const prev = ST.kind; ST.kind = 'cust'; const C = build(); ST.kind = prev; if (!C) return null;
    const ccAgg = {}; C.L.forEach(l => { ownCcShares(l).forEach(([cc, share]) => { const o = ccAgg[cc] || (ccAgg[cc] = { rev: 0, cost: 0 }); if (isRevCc(l)) o.rev += (l.cr - l.dr) * share; else if (isCostCc(l)) o.cost += (l.dr - l.cr) * share; }); });
    Object.values(ccAgg).forEach(o => { o.rev = R2(o.rev); o.cost = R2(o.cost); });
    // cost centers shared by more than one customer: their revenue/cost must not be credited in full to each
    const lmFor = key => (window.__LINKMAP ? window.__LINKMAP.list() : []).filter(m => m.cc && m.client && key.indexOf(m.client) >= 0).map(m => m.cc);
    // z77 migration: pre-z76 auto-links were saved into CS.ccs (Watan etc. from
    // collection entries) and kept polluting cost after the fix. A saved center
    // survives only if the user added it explicitly after z77 (ccsManual) or the
    // client's own revenue is tagged to it; stale ones are dropped and persisted.
    let migrated = false;
    const keptSaved = r => { const c0 = CS[r.key] || {}; const saved = c0.ccs || []; if (!saved.length) return [];
      const kept = saved.filter(x => c0.ccsManual || r.ccs.includes(x));
      if (kept.length !== saved.length) { c0.ccs = kept; CS[r.key] = c0; migrated = true; } return kept; };
    const ccOwners = {}; C.rows.forEach(r => { const c0 = CS[r.key] || {}; [...new Set(r.ccs.concat(keptSaved(r)).concat(lmFor(r.key)))].filter(x => !(c0.hide || []).includes(x)).forEach(cc => { (ccOwners[cc] = ccOwners[cc] || []).push(r.key); }); });
    if (migrated) saveC();
    const today = new Date().toISOString().slice(0, 10);
    const isNonClient = k => /عهدة|عهد موظف|سلفة|سلف موظف|custody|employee advance/i.test(k) || /^1204[34]/.test(k) || /^1205/.test(k);
    const rows = C.rows.filter(r => !isNonClient(r.key)).map(r => {
      const c = CS[r.key] || {};
      const ccs = [...new Set(r.ccs.concat(keptSaved(r)).concat(lmFor(r.key)))].filter(x => !(c.hide || []).includes(x));
      const inv = r.all.filter(l => l.dr > 0).map(l => ({ date: l.date, no: l.no, ds: l.ds, gross: R2(l.dr), ex: R2((C.byEntry[l.ek] || []).filter(x => /^4/.test(x.code)).reduce((t, x) => t + (x.cr - x.dr), 0)), cc: C.effCc(l) }));
      const seenE = new Set(); inv.forEach(i => { if (i.no && seenE.has(i.no)) i.ex = 0; seenE.add(i.no); });
      const billed = sm(inv, i => i.gross), billedEx = sm(inv, i => i.ex) > 0 ? sm(inv, i => i.ex) : billed, exFromRev = sm(inv, i => i.ex) > 0;
      const pays0 = r.all.filter(l => l.cr > 0).map(l => ({ date: l.date, no: l.no, ds: l.ds, amt: R2(l.cr) })), collected = sm(pays0, p => p.amt);
      // z78: collections are cash incl. VAT; ex-VAT share uses the invoices' own
      // ex/incl ratio (Tarbiya 899,443.99/1,034,360.59) — never an assumed rate.
      const vatRatio = billed > 0 && exFromRev ? billedEx / billed : null;
      const pays = pays0.map(x => ({ ...x, amtEx: vatRatio === null ? null : R2(x.amt * vatRatio), vat: vatRatio === null ? null : R2(x.amt - x.amt * vatRatio) }));
      const collectedEx = vatRatio === null ? null : R2(collected * vatRatio), vatBilled = exFromRev ? R2(billed - billedEx) : null, vatCollected = collectedEx === null ? null : R2(collected - collectedEx);
      const value = +c.value || 0, pct = c.pct !== undefined && c.pct !== '' && c.pct !== null ? +c.pct : (value > 0 ? R2(billedEx / value * 100) : null);
      const tot = c.start && c.end ? days(c.start, c.end) : 0, el = c.start ? Math.max(0, days(c.start, today)) : 0, tpct = tot > 0 ? Math.min(100, R2(el / tot * 100)) : null;
      const ccRev = sm(ccs, x => (ccAgg[x] || {}).rev || 0), fullCost = sm(ccs, x => (ccAgg[x] || {}).cost || 0);
      const sharedCcs = ccs.filter(x => (ccOwners[x] || []).length > 1);
      const ownRev = exFromRev ? billedEx : 0;
      // Shared center: never sum its full cost into each client. Attribute cost
      // by this client's share of the center's invoiced revenue (ownRev/ccRev),
      // shown explicitly; exclusive center: its actual cost lines in full.
      const ownRevByCc = {}, seenRev = new Set(); r.all.forEach(l => { (C.byEntry[l.ek] || []).forEach(x => { if (seenRev.has(x.id)) return; seenRev.add(x.id); if (isRevCc(x)) ownCcShares(x).forEach(([cc, share]) => { if (ccs.includes(cc)) ownRevByCc[cc] = (ownRevByCc[cc] || 0) + (x.cr - x.dr) * share; }); }); });
      let cost = 0, unallocCost = 0; const ccAlloc = ccs.map(x => { const a = ccAgg[x] || { rev: 0, cost: 0 }; const shared = sharedCcs.includes(x);
        const ratio = !shared ? 1 : (a.rev > 0.005 && ownRevByCc[x] > 0 ? Math.min(1, ownRevByCc[x] / a.rev) : 0);
        const attributed = R2(a.cost * ratio); cost += attributed; if (shared) unallocCost += R2(a.cost - attributed);
        return { cc: x, rev: R2(a.rev), fullCost: R2(a.cost), ownRev: R2(ownRevByCc[x] || 0), ratio: R2(ratio * 10000) / 100, cost: attributed, shared }; });
      cost = R2(cost); unallocCost = R2(unallocCost);
      const costLines = []; C.L.forEach(l => { if (!isCostCc(l)) return; ownCcShares(l).forEach(([cc, share]) => { if (!ccs.includes(cc)) return;
        const al = ccAlloc.find(x => x.cc === cc); const amt = R2((l.dr - l.cr) * share * (al ? al.ratio / 100 : 1));
        costLines.push({ date: l.date, no: l.no, code: l.code, acct: l.acct, ds: l.ds, cc, amt, fullAmt: R2((l.dr - l.cr) * share), ccOrig: l.ccOrig || '', ccNote: l.ccNote || '' }); }); });
      costLines.sort((a, b) => a.date.localeCompare(b.date));
      const rev = exFromRev ? billedEx : ccRev;
      const linked = ccs.length > 0, costKnown = linked && (costLines.length > 0 || Math.abs(fullCost) > 0.005);
      const linkState = !linked && billedEx > 0.005 ? 'unlinked' : !linked ? 'collection-only' : !costKnown && billedEx > 0.005 ? 'linked-no-cost' : 'linked';
      const profit = costKnown ? R2(rev - cost) : null;
      const toks = x => [...new Set(normCcTxt(x).replace(/^(120\d+|221\d+)\s*-?\s*/, '').split(' ').filter(t => t.length > 2 && !['شركه','مؤسسه','مشروع','للمقاولات','المحدوده','العامه','مدارس'].includes(t)))];
      const ct = toks(r.key); const sug = Object.keys(ccAgg).filter(x => !ccs.includes(x)).map(x => ({ cc: x, score: toks(x).filter(t => ct.includes(t)).length })).filter(x => x.score > 0).sort((a,b) => b.score - a.score);
      const suggestedCc = !linked && sug.length && (sug.length === 1 || sug[0].score > sug[1].score) ? sug[0].cc : '';
      const warn0 = linkState === 'unlinked' ? '⚠ إيراد بلا مركز تكلفة مربوط: التكلفة والربح والهامش غير معروفين، مش صفر ومش 100%. اربط مركز التكلفة من الجدول أو صفحة المشروع.' : linkState === 'linked-no-cost' ? '⚠ مركز مربوط لكن لا توجد سطور تكلفة عليه: الربح والهامش غير معروفين.' : linkState === 'collection-only' ? 'تحصيل/دفعة فقط بلا مستخلصات في الفترة: لا ربحية مشروع بعد.' : '';
      const warn = warn0 + (sharedCcs.length ? 'مركز تكلفة مشترك (' + sharedCcs.join('، ') + '): التكلفة المنسوبة لهذا العميل موزعة بنسبة إيراده من إيراد المركز فقط، ولا تُجمع تكلفة المركز كاملة عنده. التكلفة الكاملة للمركز وباقيها غير المنسوب ظاهرين في جدول المراكز.' : '');
      return { key: r.key, linked, costKnown, linkState, suggestedCc, revenue: rev, remainingCollect: R2(billed - collected), c, ccs, ccAlloc, costLines, fullCost, unallocCost, inv, pays, billed, billedEx, exFromRev, collected, collectedEx, vatBilled, vatCollected, value, pct, tot, el, tpct, remDays: c.end ? days(today, c.end) : null, remValue: value ? R2(value - billedEx) : null, balance: R2(billed - collected), rev, ccRev, ownRev, sharedCcs, warn, cost, profit, margin: profit !== null && rev ? R2(profit / rev * 100) : null };
    }).filter(x => x.billed > 0 || x.collected > 0 || x.value > 0 || x.ccs.length);
    return { rows, ccAgg, ccNames: Object.keys(ccAgg).sort(), shared: Object.keys(ccOwners).filter(x => ccOwners[x].length > 1) };
  }
  const bar = p => '<div style="background:#e5e7eb;border-radius:8px;height:18px;overflow:hidden"><div style="background:' + (p > 100 ? '#dc2626' : '#16a34a') + ';height:18px;width:' + Math.max(0, Math.min(100, p || 0)) + '%"></div></div>';
  function pdView() {
    const D = pdData(); let h = '<div class="card"><h3>لوحة العميل / المشروع (عقد، مستخلصات، تحصيل، تكلفة، ربحية)</h3><div class="hint">العقد حقل على العميل تكتبه بنفسك أو تستخرجه من PDF. نسبة الإنجاز = المستخلصات (قبل الضريبة) ÷ قيمة العقد ما لم تكتب نسبة يدوية. التحصيل يُربط بالعميل وليس بمركز التكلفة (حتى لا تختل الحسابات)، ويظهر بجانب المشروع. بيانات العقود تُحفظ في متصفحك فقط ولا تُرفع لأي مكان. مسودة مساعدة.</div></div>';
    if (!D) return h + '<div class="card">لا توجد قيود يومية محمّلة. اسحبها من دفترة أو ارفعها.</div>';
    h += '<div class="card"><div class="row"><label>العميل<select id="pdsel"><option value="">— كل العملاء (ملخص) —</option>' + D.rows.map(r => '<option value="' + esc(r.key) + '"' + (PD.sel === r.key ? ' selected' : '') + '>' + esc(r.key) + '</option>').join('') + '</select></label><button class="b" id="pdexp">حفظ العقود (ملف JSON)</button><button class="b" id="pdimp">فتح ملف عقود</button></div>';
    const cur = D.rows.find(r => r.key === PD.sel);
    if (D.shared && D.shared.length) h += '<div class="hint" style="border:2px solid #b45309;padding:6px;margin:4px 0">⚠ مراكز تكلفة مشتركة بين أكثر من عميل: ' + esc(D.shared.join('، ')) + '. عند المشاركة الإيراد لكل عميل هو إيراده نفسه من فواتيره فقط، والتكلفة تُنسب بنسبة إيراد كل عميل من المركز ولا تتكرر كاملة.</div>';
    if (!cur) {
      const sum = f => R2(D.rows.reduce((t,r)=>t+(f(r)||0),0)), known = D.rows.filter(r=>r.costKnown), un = D.rows.filter(r=>r.linkState==='unlinked'||r.linkState==='linked-no-cost');
      const kRev=sum(r=>r.revenue), kCost=sum(r=>r.costKnown?r.cost:0), kProfit=R2(known.reduce((t,r)=>t+r.profit,0)), kRevKnown=sum(r=>r.costKnown?r.revenue:0);
      const card=(t,v,sub,cls)=>'<div class="kpi '+(cls||'')+'"><small>'+t+'</small><div>'+v+'</div><span class="hint">'+sub+'</span></div>';
      h += '<div class="kpis rh-proj-kpis">'
        + card('الإيراد / المستخلصات قبل الضريبة',fmt(kRev),'شامل الضريبة '+fmt(sum(r=>r.billed)))
        + card('التكاليف المعروفة',fmt(kCost),known.length+' مشروع مربوط بتكلفة','bad')
        + card('التحصيلات / الإيداعات شامل الضريبة',fmt(sum(r=>r.collected)),'قبل الضريبة '+fmt(sum(r=>r.collectedEx||0)),'ok')
        + card('ربح المشاريع المعروفة التكلفة',fmt(kProfit),'هامش '+(kRevKnown?R2(kProfit/kRevKnown*100):'—')+'% على إيرادها '+fmt(kRevKnown),kProfit>=0?'ok':'bad')
        + card('المتبقي من العقود المسجلة',fmt(sum(r=>r.remValue||0)),'رصيد عملاء شامل '+fmt(sum(r=>r.balance)))
        + card('⚠ غير مربوط / بلا تكلفة',un.length+' مشروع','إيرادها '+fmt(sum(r=>un.includes(r)?r.revenue:0))+' — ربحها غير معروف','bad') + '</div>';
      const top=D.rows.slice().sort((a,b)=>b.revenue-a.revenue).slice(0,10), mx=Math.max(1,...top.map(r=>Math.max(r.revenue,r.costKnown?r.cost:0,r.collected)));
      const bar2=(v,col)=>'<div class="rh-bar"><i style="width:'+Math.max(0,Math.min(100,v/mx*100))+'%;background:'+col+'"></i></div>';
      h += '<div class="card"><h4>رسم أكبر المشاريع: إيراد / تكلفة / تحصيل</h4><div class="hint"><span style="color:#2563eb">■ إيراد قبل الضريبة</span> <span style="color:#b45309">■ تكلفة معروفة</span> <span style="color:#16a34a">■ تحصيل شامل</span></div>'
        + top.map(r=>'<div class="rh-chartrow"><span>'+esc(r.key)+'</span><div>'+bar2(r.revenue,'#2563eb')+bar2(r.costKnown?r.cost:0,'#b45309')+bar2(r.collected,'#16a34a')+'</div><b>'+fmt(r.revenue)+' / '+(r.costKnown?fmt(r.cost):'غير مربوطة ⚠')+' / '+fmt(r.collected)+'</b></div>').join('') + '</div>';
      const stateTxt=r=>r.linkState==='linked'?'مربوط ✓':r.linkState==='unlinked'?'⚠ غير مربوط':r.linkState==='linked-no-cost'?'⚠ مربوط بلا تكلفة':'تحصيل فقط';
      h += tbl(['العميل / المشروع','الحالة','مراكز التكلفة / الربط','قيمة العقد','مستخلصات قبل الضريبة','تحصيل شامل','تحصيل قبل الضريبة','رصيد العميل','إنجاز %','المتبقي من العقد','التكلفة','الربح','هامش %'], D.rows.map((r,i)=>[r.key,stateTxt(r),r.ccs.length?r.ccs.join('، '):'__LINK'+i,r.value||'غير مسجل',r.billedEx,r.collected,r.collectedEx===null?'':r.collectedEx,r.balance,r.pct===null?'':r.pct,r.remValue===null?'':r.remValue,r.costKnown?r.cost:'غير معروف ⚠',r.profit===null?'غير معروف ⚠':r.profit,r.margin===null?'—':r.margin]),{num:[4,5,6,7,8,9],limit:500,totals:['','', '',sum(r=>r.value||0),kRev,sum(r=>r.collected),sum(r=>r.collectedEx||0),sum(r=>r.balance),'',sum(r=>r.remValue||0),kCost,kProfit,kRevKnown?R2(kProfit/kRevKnown*100):'']});
      h = h.replace(/__LINK(\d+)/g,(m,i)=>{const r=D.rows[+i];return (r.suggestedCc?'<button class="btn sm" data-pdsug="'+i+'">تأكيد اقتراح: '+esc(r.suggestedCc)+'</button> ':'')+'<select data-pdlink="'+i+'"><option value="">اربط مركز تكلفة…</option>'+D.ccNames.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')+'</select>';});
      return h + '<div class="hint">الإجمالي للربح والهامش للمشاريع معروفة التكلفة فقط؛ غير المربوط لا يدخل بهامش وهمي. الربط اليدوي يُحفظ ويُستخدم في كل الصفحات.</div></div>'; }
    const c = cur.c;
    h += '<h4>' + esc(cur.key) + '</h4>';
    const sumRow = (k, v, cls) => '<div class="rh-sumrow"><span>' + k + '</span><b class="' + (cls || '') + '">' + v + '</b></div>';
    const dcard=(t,v,sub,cls)=>'<div class="kpi '+(cls||'')+'"><small>'+t+'</small><div>'+v+'</div><span class="hint">'+sub+'</span></div>';
    h += '<div class="kpis rh-proj-kpis">' + dcard('الإيراد قبل الضريبة',fmt(cur.revenue),'مستخلصات شامل '+fmt(cur.billed))
      + dcard('التكاليف',cur.costKnown?fmt(cur.cost):'غير معروف ⚠',cur.ccs.join('، ')||'لا مركز مربوط','bad')
      + dcard('التحصيلات / الإيداعات شامل',fmt(cur.collected),'قبل الضريبة '+(cur.collectedEx===null?'غير معروف':fmt(cur.collectedEx)),'ok')
      + dcard('الربح والهامش',cur.profit===null?'غير معروف ⚠':fmt(cur.profit),cur.margin===null?'اربط التكلفة أولًا':'هامش '+cur.margin+'%',cur.profit!==null&&cur.profit>=0?'ok':'bad')
      + dcard('المتبقي من العقد',cur.remValue===null?'العقد غير مسجل':fmt(cur.remValue),'إنجاز '+(cur.pct===null?'—':cur.pct+'%'))
      + dcard('المتبقي تحصيله شامل',fmt(cur.remainingCollect),'رصيد العميل '+fmt(cur.balance)) + '</div>';
    const mx2=Math.max(1,cur.revenue,cur.costKnown?cur.cost:0,cur.collected), brow=(t,v,col)=>'<div class="rh-chartrow"><span>'+t+'</span><div class="rh-bar"><i style="width:'+Math.max(0,Math.min(100,v/mx2*100))+'%;background:'+col+'"></i></div><b>'+fmt(v)+'</b></div>';
    h += '<div class="card"><h4>مقارنة المشروع</h4>'+brow('إيراد قبل الضريبة',cur.revenue,'#2563eb')+(cur.costKnown?brow('تكلفة',cur.cost,'#b45309'):'<div class="hint">⚠ التكلفة غير مربوطة</div>')+brow('تحصيل شامل',cur.collected,'#16a34a')+'</div>';
    h += '<div class="rh-stack">' + sumRow('قيمة العقد (قبل الضريبة)', cur.value ? fmt(cur.value) : 'لم تُدخل')
      + sumRow('المستخلصات شامل الضريبة', fmt(cur.billed))
      + sumRow('ضريبة المستخلصات', cur.vatBilled === null ? 'غير معروفة *' : fmt(cur.vatBilled))
      + sumRow('المستخلصات قبل الضريبة (الإيراد)', fmt(cur.billedEx))
      + sumRow('المتبقي من العقد (قبل الضريبة)', cur.remValue === null ? '—' : fmt(cur.remValue))
      + sumRow('التحصيلات شامل الضريبة (نقد محصّل)', fmt(cur.collected), 'pos')
      + sumRow('ضريبة التحصيلات', cur.vatCollected === null ? 'غير معروفة *' : fmt(cur.vatCollected))
      + sumRow('التحصيلات قبل الضريبة', cur.collectedEx === null ? 'غير معروفة *' : fmt(cur.collectedEx), 'pos')
      + sumRow('رصيد العميل شامل الضريبة (مستخلصات شامل − تحصيلات شامل)', fmt(cur.balance), cur.balance > 0 ? 'neg' : 'pos')
      + sumRow('التكاليف الفعلية قبل الضريبة (سطور مراكز المشروع فقط)', cur.costKnown ? fmt(cur.cost) : 'غير معروف ⚠', 'neg')
      + sumRow('الربح (إيراد قبل الضريبة − تكاليف قبل الضريبة)', cur.profit === null ? 'غير معروف ⚠ — اربط مركز التكلفة' : fmt(cur.profit) + (cur.margin === null ? '' : ' (' + cur.margin + '%)'), cur.profit !== null && cur.profit >= 0 ? 'pos' : 'neg') + '</div>';
    h += '<div>نسبة الإنجاز ' + (cur.pct === null ? '—' : cur.pct + '%') + (c.pct !== undefined && c.pct !== '' ? ' (يدوية)' : '') + bar(cur.pct) + '</div>';
    h += '<div style="margin-top:8px">المدة ' + (cur.tpct === null ? '— (أدخل البداية والنهاية)' : 'مرّ ' + cur.tpct + '% من ' + cur.tot + ' يوم' + (cur.remDays !== null ? '، متبقي ' + cur.remDays + ' يوم' : '')) + (cur.tpct === null ? '' : bar(cur.tpct)) + '</div>';
    if (!cur.exFromRev) h += '<div class="hint">* لم أجد إيرادات 4xxx في قيود الفواتير، فالمستخلصات المعروضة بالشامل. الإنجاز قد يزيد قليلًا عن الحقيقي بقدر الضريبة.</div>';
    h += '<h4>بيانات العقد (محفوظة في متصفحك)</h4><div class="row"><label>قيمة العقد (قبل الضريبة)<input type="number" id="cv" value="' + (c.value || '') + '"></label><label>تاريخ البداية<input id="cs" value="' + esc(c.start || '') + '" placeholder="YYYY-MM-DD"></label><label>تاريخ النهاية<input id="ce" value="' + esc(c.end || '') + '" placeholder="YYYY-MM-DD"></label><label>نسبة إنجاز يدوية % (اختياري)<input type="number" id="cp" value="' + (c.pct === undefined ? '' : c.pct) + '"></label><button class="b" id="cpdf">استخراج من عقد PDF</button></div>' + (PD.note ? '<div class="hint">' + esc(PD.note) + '</div>' : '');
    if (cur.warn) h += '<div class="hint" style="border:2px solid #b45309;padding:6px;margin:4px 0">⚠ ' + esc(cur.warn) + '</div>';
    h += '<h4>مراكز تكلفة المشروع المرتبطة بإيراده فقط</h4><div class="hint">لا تُجمع هنا مراكز ظهرت في قيود تحصيل أو عهد مشتركة. المركز المشترك تُنسب تكلفته بنسبة إيراد هذا العميل من إيراد المركز.</div>' + tbl(['مركز التكلفة', 'إيراد المركز كله', 'إيراد هذا العميل', 'نسبة التوزيع %', 'تكلفة المركز كله', 'التكلفة المنسوبة للمشروع'], (cur.ccAlloc || []).map(a => [a.cc + (a.shared ? ' (مشترك)' : ''), a.rev, a.ownRev, a.ratio, a.fullCost, a.cost]), { num: [1, 2, 3, 4, 5], totals: [R2((cur.ccAlloc || []).reduce((t, a) => t + a.rev, 0)), R2((cur.ccAlloc || []).reduce((t, a) => t + a.ownRev, 0)), '', R2((cur.ccAlloc || []).reduce((t, a) => t + a.fullCost, 0)), cur.cost] }) + '<div class="row">' + cur.ccs.map(x => '<button class="btn sm" data-ccrm="' + esc(x) + '">إزالة ' + esc(x) + '</button>').join(' ') + '</div>';
    h += '<div class="row"><label>إضافة مركز تكلفة<select id="ccadd"><option value="">—</option>' + D.ccNames.filter(x => !cur.ccs.includes(x)).map(x => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join('') + '</select></label></div>';
    h += '<section class="rh-sec"><h4>١) المستخلصات / الفواتير (' + cur.inv.length + ')</h4>' + tbl(['التاريخ', 'رقم القيد', 'البيان', 'شامل الضريبة', 'الضريبة', 'قبل الضريبة', 'مركز التكلفة'], cur.inv.map(i => [i.date, i.no, i.ds, i.gross, R2(i.gross - i.ex), i.ex, i.cc]), { num: [3, 4, 5], limit: 500, totals: [cur.billed, cur.vatBilled === null ? '' : cur.vatBilled, cur.billedEx, ''] }) + '</section>';
    h += '<section class="rh-sec"><h4>٢) التحصيلات (' + cur.pays.length + ') — على حساب العميل</h4>' + tbl(['التاريخ', 'رقم القيد', 'البيان', 'شامل الضريبة', 'الضريبة', 'قبل الضريبة'], cur.pays.map(p => [p.date, p.no, p.ds, p.amt, p.vat === null ? '' : p.vat, p.amtEx === null ? '' : p.amtEx]), { num: [3, 4, 5], limit: 500, totals: [cur.collected, cur.vatCollected === null ? '' : cur.vatCollected, cur.collectedEx === null ? '' : cur.collectedEx] }) + '</section>';
    h += '<section class="rh-sec"><h4>٣) التكاليف الفعلية (' + (cur.costLines || []).length + ' سطر) — من سطور التكلفة الموسومة بمركز المشروع أو المعاد تصنيفها بدليل</h4>' + tbl(['التاريخ', 'رقم القيد', 'الحساب', 'البيان', 'مركز التكلفة', 'المبلغ المنسوب', 'الوسم الأصلي / سبب إعادة التصنيف'], (cur.costLines || []).map(x => [x.date, x.no, x.code + ' - ' + x.acct, x.ds, x.cc, x.amt, x.ccNote ? ((x.ccOrig || 'بدون مركز') + ' ← ' + x.ccNote) : '']), { num: [5], limit: 1000, totals: [cur.cost, ''] }) + '</section>';
    h += '<div class="row"><button class="b g" id="pdx">تحميل Excel لهذا العميل</button></div>';
    return h + '</div>';
  }
  function pdBind() {
    const D = pdData(); const set = (k, v) => { const c = CS[PD.sel] = CS[PD.sel] || {}; if (v === '' || v === null) delete c[k]; else c[k] = v; saveC(); window.__render(); };
    const linkCc = (key, cc) => { if (!key || !cc) return; const c = CS[key] = CS[key] || {}; c.ccs = [...new Set((c.ccs || []).concat([cc]))]; c.ccsManual = true; c.hide = (c.hide || []).filter(x => x !== cc); saveC();
      if (window.__LINKMAP && !window.__LINKMAP.list().some(m => m.cc === cc && m.client === key)) window.__LINKMAP.add({ client: key, cc, contract: '' }); window.__render(); };
    document.querySelectorAll('[data-pdlink]').forEach(sel => sel.onchange = e => { const r = D.rows[+e.target.dataset.pdlink]; if (r) linkCc(r.key, e.target.value); });
    document.querySelectorAll('[data-pdsug]').forEach(b => b.onclick = () => { const r = D.rows[+b.dataset.pdsug]; if (r) linkCc(r.key, r.suggestedCc); });
    if ($('pdsel')) $('pdsel').onchange = e => { PD.sel = e.target.value; PD.note = ''; window.__render(); };
    if ($('cv')) $('cv').onchange = e => set('value', e.target.value === '' ? '' : +e.target.value); if ($('cs')) $('cs').onchange = e => set('start', e.target.value.trim()); if ($('ce')) $('ce').onchange = e => set('end', e.target.value.trim()); if ($('cp')) $('cp').onchange = e => set('pct', e.target.value === '' ? '' : +e.target.value);
    if ($('ccadd')) $('ccadd').onchange = e => { if (!e.target.value) return; const c = CS[PD.sel] = CS[PD.sel] || {}; c.ccs = (c.ccs || []).concat([e.target.value]); c.ccsManual = true; c.hide = (c.hide || []).filter(x => x !== e.target.value); saveC(); window.__render(); };
    document.querySelectorAll('[data-ccrm]').forEach(b => b.onclick = () => { const c = CS[PD.sel] = CS[PD.sel] || {}; c.ccs = (c.ccs || []).filter(x => x !== b.dataset.ccrm); c.hide = (c.hide || []).concat([b.dataset.ccrm]); saveC(); window.__render(); });
    if ($('pdexp')) $('pdexp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(CS, null, 1)], { type: 'application/json' })); a.download = 'contracts.json'; a.click(); };
    if ($('pdimp')) $('pdimp').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { Object.assign(CS, JSON.parse(await i.files[0].text())); saveC(); window.__render(); } catch (e) { H().toast('ملف غير صالح'); } }; i.click(); };
    if ($('cpdf')) $('cpdf').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.pdf'; i.onchange = async () => { try { const f = i.files[0]; await Core.pdfWorker(); const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise; let tx = ''; for (let p = 1; p <= Math.min(doc.numPages, 15); p++) tx += ' ' + (await (await doc.getPage(p)).getTextContent()).items.map(x => x.str).join(' '); const r = contractFromText(tx); if (!r.value && !r.start) { PD.note = 'لم أستطع استخراج قيمة أو تواريخ من الـ PDF (ربما صورة ممسوحة). أدخلها يدويًا.'; } else { const c = CS[PD.sel] = CS[PD.sel] || {}; if (r.value) c.value = r.value; if (r.start) c.start = r.start; if (r.end) c.end = r.end; saveC(); PD.note = 'استُخرج من ' + f.name + ': قيمة ' + (r.value || '—') + '، بداية ' + (r.start || '—') + '، نهاية ' + (r.end || '—') + '. راجعها وصححها.'; } window.__render(); } catch (e) { PD.note = 'تعذر قراءة الـ PDF: ' + e.message; window.__render(); } }; i.click(); };
    if ($('pdx')) $('pdx').onclick = () => { const cur = D.rows.find(r => r.key === PD.sel); if (!cur) return; H().download([['الملخص', [['البند', 'القيمة'], ['العميل', cur.key], ['قيمة العقد', cur.value], ['مستخلصات شامل الضريبة', cur.billed], ['ضريبة المستخلصات', cur.vatBilled], ['مستخلصات قبل الضريبة', cur.billedEx], ['تحصيلات شامل الضريبة', cur.collected], ['ضريبة التحصيلات', cur.vatCollected], ['تحصيلات قبل الضريبة', cur.collectedEx], ['رصيد العميل', cur.balance], ['نسبة الإنجاز %', cur.pct], ['المتبقي من العقد', cur.remValue], ['تكلفة', cur.cost], ['ربح', cur.profit], ['بداية', cur.c.start || ''], ['نهاية', cur.c.end || '']], [26, 22]], ['المستخلصات', [['التاريخ', 'رقم القيد', 'البيان', 'شامل', 'قبل الضريبة', 'مركز التكلفة']].concat(cur.inv.map(i => [i.date, i.no, i.ds, i.gross, i.ex, i.cc])), [12, 12, 40, 14, 14, 20]], ['التحصيلات', [['التاريخ', 'رقم القيد', 'البيان', 'المبلغ']].concat(cur.pays.map(p => [p.date, p.no, p.ds, p.amt])), [12, 12, 40, 14]]], 'لوحة-' + String(cur.key).slice(0, 30).replace(/[\\/:*?"<>|]/g, '_') + '.xlsx'); };
  }
  function contractFromText(t) {
    t = t.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' '); const out = {};
    const m = t.match(/(?:قيمة العقد|مبلغ العقد|إجمالي قيمة العقد|اجمالي قيمة العقد|إجمالي العقد|contract (?:value|sum|price|amount))[^0-9]{0,40}([\d][\d,]*(?:\.\d+)?)/i); if (m) out.value = +m[1].replace(/,/g, '');
    const ds = []; const re = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})|(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/g; let x; while ((x = re.exec(t))) { ds.push(x[1] ? x[1] + '-' + x[2].padStart(2, '0') + '-' + x[3].padStart(2, '0') : x[6] + '-' + x[5].padStart(2, '0') + '-' + x[4].padStart(2, '0')); }
    if (ds.length) { out.start = ds[0]; if (ds.length > 1) out.end = ds[ds.length - 1]; }
    return out;
  }
  EXT.tabs.push(['projd', 'لوحة العميل / المشروع']); EXT.views.projd = pdView; EXT.binds.projd = pdBind; window.__PD = { CS, pdData, contractFromText };
})();

// ===== ready-made link: customer / supplier statement + cost centers, grouped by customer with expense items =====
(function () {
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s), tbl = (a, b, c) => H().tbl(a, b, c);
  const R2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const CL = { kind: 'cust', split: false, only: true };
  const NONCUST=/مدفوع\s*مقد|مقدّ?مًا|مقدما|مصروف(?:ات)?\s*مقد|تأمين[^ ]*\s*(?:ال)?مدفوع|إيجار\s*مقد|عهدة|سلفة|سلف\s|ذمم\s*موظف|مستحق\s*من\s*موظف|تأمينات\s*لدى|prepaid|advance\s*payment/i;
  function ccData() {
    const J = window.__JST; if (!J) return null; const S0 = window.__STMT; if (!S0) return null;
    const D = S0.build(CL.kind); if (!D) return null; const cust = CL.kind === 'cust';
    const inPeriod=l=>(!D.from||l.date>=D.from)&&(!D.to||l.date<=D.to);
    const expLines=D.L.filter(l=>/^[5-9]/.test(l.code)&&inPeriod(l));
    const journalTotal=R2(expLines.reduce((t,l)=>t+l.dr-l.cr,0));
    const excluded=cust?D.rows.filter(r=>NONCUST.test(r.key)).map(r=>({key:r.key,close:r.close,ccs:r.ccs,reason:'حساب مصروف مدفوع مقدمًا/عهدة/سلفة تحت كود العملاء، وليس عميلًا'})):[];
    const eligible=cust?D.rows.filter(r=>!NONCUST.test(r.key)):D.rows;
    // owners of each cost centre among eligible accounts only
    const owners={}; if(cust) eligible.forEach(r=>r.ccs.forEach(c=>{(owners[c]=owners[c]||[]).push(r.key);}));
    const sharedCcs=cust?Object.keys(owners).filter(c=>owners[c].length>1):[];
    const mk=()=>({items:{},total:0}); const addTo=(o,l,cc)=>{const amt=l.dr-l.cr,k=l.code+' - '+l.acct,it=o.items[k]||(o.items[k]={all:0,by:{}});it.all+=amt;it.by[cc||'—']=(it.by[cc||'—']||0)+amt;o.total+=amt;};
    const perKey={}; eligible.forEach(r=>perKey[r.key]=mk());
    const shared=mk(), unlinked=mk(), noCc=mk(); const sharedByCc={};
    if(cust){
      expLines.forEach(l=>{
        const ccs=l.cc?l.cc.split(' + ').map(x=>x.trim()).filter(Boolean):[]; // z76 own tag only
        if(!ccs.length){addTo(noCc,l,'بدون مركز تكلفة');return;}
        if(ccs.length===1 && owners[ccs[0]] && owners[ccs[0]].length===1){addTo(perKey[owners[ccs[0]][0]],l,ccs[0]);return;}
        if(ccs.some(c=>owners[c])){addTo(shared,l,ccs.join(' + '));ccs.forEach(c=>{if(owners[c]&&owners[c].length>1)sharedByCc[c]=(sharedByCc[c]||0)+(l.dr-l.cr);});return;}
        addTo(unlinked,l,ccs.join(' + '));
      });
    }else{
      // supplier: expense belongs to supplier(s) in same entry; multiple suppliers in entry => shared, never duplicated
      const supByEntry={}; eligible.forEach(r=>{const seen=new Set();r.lines.forEach(sl=>{if(sl.ek&&!seen.has(sl.ek)){seen.add(sl.ek);(supByEntry[sl.ek]=supByEntry[sl.ek]||[]).push(r.key);}});});
      expLines.forEach(l=>{const sups=l.ek?(supByEntry[l.ek]||[]):[];const cc=D.effCc(l)||'—';
        if(sups.length===1)addTo(perKey[sups[0]],l,cc);
        else if(sups.length>1)addTo(shared,l,cc);
        else if(D.effCc(l))addTo(unlinked,l,cc); else addTo(noCc,l,'بدون مركز تكلفة');});
    }
    [shared,unlinked,noCc].forEach(o=>o.total=R2(o.total));
    const rows=eligible.map(r=>{const o=perKey[r.key]||mk();const myShared=cust?r.ccs.filter(c=>sharedCcs.includes(c)):[];
      return {key:r.key,ccs:r.ccs,exclusiveCcs:cust?r.ccs.filter(c=>owners[c]&&owners[c].length===1):r.ccs,sharedCcs:myShared,close:r.close,items:o.items,total:R2(o.total),nItems:Object.keys(o.items).length};})
      .filter(x=>x.nItems||x.ccs.length||Math.abs(x.close)>0.005);
    const exclusiveTotal=R2(rows.reduce((t,x)=>t+x.total,0));
    const recon={journalTotal,exclusiveTotal,sharedTotal:shared.total,unlinkedTotal:unlinked.total,noCcTotal:noCc.total,
      check:R2(exclusiveTotal+shared.total+unlinked.total+noCc.total-journalTotal)};
    return {rows,cust,excluded,shared,unlinked,noCc,sharedByCc,recon,from:D.from,to:D.to,
      sharedList:sharedCcs.map(c=>c+' ('+owners[c].length+' حسابات: '+owners[c].slice(0,4).join('، ')+(owners[c].length>4?'…':'')+')')};
  }
  const itemRows=(items,total,split)=>{const ks=Object.keys(items).sort();if(split){const rows=[];ks.forEach(k=>Object.keys(items[k].by).sort().forEach(c=>rows.push([k,c,R2(items[k].by[c])])));return tbl(['البند','مركز التكلفة','المبلغ'],rows,{num:[2]});}
    return tbl(['البند','المبلغ','%'],ks.map(k=>[k,R2(items[k].all),total?R2(items[k].all/total*100)+'%':'']).concat([['الإجمالي',R2(total),'']]),{num:[1]});};
  function view() {
    const D = ccData();
    let h = '<div class="card"><h3>ربط كشف الحساب بمراكز التكلفة</h3>'
      +'<div class="hint" style="font-size:15px;line-height:1.9"><b>إيه الصفحة دي؟</b> بنحاول نعرف مصروفات كل عميل/مشروع من مراكز التكلفة اللي في قيود اليومية.<br>'
      +'<b>إزاي تقرأها؟</b> «رصيد الحساب» هو المستحق على العميل. «مصروفات خاصة» هي مصروفات مركز تكلفة مرتبط بهذا العميل وحده، فتخصه فعلًا.<br>'
      +'<b>المهم:</b> لو مركز التكلفة مشترك بين أكثر من حساب، مصروفاته <b>لا تتكرر تحت كل حساب</b> ولا نوزعها بالتخمين؛ تظهر مرة واحدة تحت «مصروفات مشتركة غير موزعة». ولو الحساب مصروف مدفوع مقدمًا (زي التأمين الطبي المدفوع مقدمًا) فهو مش عميل أصلًا ويُستبعد من العملاء.<br>'
      +'المصدر: سطور المصروفات (حسابات 5 إلى 9) في قيود اليومية، ومركز التكلفة من سطر المصروف نفسه أو من نفس القيد.</div>'
      +'<div class="row"><button class="btn' + (CL.kind === 'cust' ? ' primary' : '') + '" data-ck="cust">العملاء + مراكز التكلفة</button><button class="btn' + (CL.kind === 'sup' ? ' primary' : '') + '" data-ck="sup">الموردون + مراكز التكلفة</button><label><input type="checkbox" id="cksp"' + (CL.split ? ' checked' : '') + '> تفصيل حسب مركز التكلفة</label><button class="btn" id="ckx">⬇ Excel</button></div></div>';
    if (!D) return h + '<div class="card">ارفع ملف قيود اليومية (أو اسحبه من دفترة) أولاً.</div>';
    const R=D.recon;
    h+='<div class="card"><h4>مطابقة الإجماليات (كل مصروف محسوب مرة واحدة فقط)</h4>'
      +tbl(['البند','المبلغ','معناه'],[
        ['إجمالي مصروفات قيود اليومية في الفترة',R.journalTotal,'كل سطور حسابات 5 إلى 9'],
        ['مصروفات خاصة بحساب واحد',R.exclusiveTotal,'موزعة على البطاقات تحت'],
        ['مصروفات مشتركة غير موزعة',R.sharedTotal,'مركزها مشترك، معروضة مرة واحدة تحت'],
        ['مصروفات مركزها غير مرتبط بأي '+(D.cust?'عميل':'مورد'),R.unlinkedTotal,'محتاجة ربط يدوي'],
        ['مصروفات بدون مركز تكلفة',R.noCcTotal,'لا يمكن نسبتها'],
        ['فرق المطابقة (لازم صفر)',R.check,Math.abs(R.check)<0.01?'✓ مطابق':'⚠ يوجد فرق']],{num:[1]})+'</div>';
    if(D.excluded.length)h+='<div class="card" style="border-color:#b45309"><h4>حسابات مستبعدة من العملاء ('+D.excluded.length+')</h4><div class="hint">دي حسابات تحت كود العملاء لكنها ليست عملاء، فلا ننسب لها مصروفات العملاء:</div>'
      +tbl(['الحساب','رصيده','السبب'],D.excluded.map(x=>[x.key,x.close,x.reason]),{num:[1]})+'</div>';
    if(D.sharedList.length)h+='<div class="card" style="border-color:#b45309"><h4>مراكز تكلفة مشتركة</h4><div class="hint">المصروفات دي ظهرت قبل كده مكررة تحت كل حساب؛ دلوقتي تظهر مرة واحدة فقط في قسم المشتركة: '+esc(D.sharedList.slice(0,15).join('؛ '))+'</div></div>';
    if (!D.rows.length && !Object.keys(D.shared.items).length) return h + '<div class="card">لا توجد بيانات.</div>';
    D.rows.forEach(x => {
      h += '<div class="card"><h4>' + esc(x.key) + '</h4><div class="hint">رصيد الحساب (المستحق): ' + H().fmt(x.close)
        + ' · مراكز تكلفة خاصة به وحده: ' + (x.exclusiveCcs.length ? esc(x.exclusiveCcs.join('، ')) : 'لا يوجد')
        + (x.sharedCcs.length?' · مراكز مشتركة مع غيره: '+esc(x.sharedCcs.join('، '))+' (مصروفاتها في قسم المشتركة، غير مضافة هنا)':'')
        + ' · <b>مصروفات خاصة به: ' + H().fmt(x.total) + '</b></div>';
      if (!x.nItems) { h += '<div class="hint">لا توجد مصروفات خاصة بهذا الحساب وحده'+(x.sharedCcs.length?'؛ مصروفات مراكزه المشتركة موجودة مرة واحدة في قسم «مشتركة غير موزعة» تحت':'')+'.</div></div>'; return; }
      h += itemRows(x.items,x.total,CL.split) + '</div>';
    });
    const pool=(title,o,note)=>{if(!Object.keys(o.items).length)return '';return '<div class="card"><h4>'+title+': '+H().fmt(o.total)+'</h4><div class="hint">'+note+'</div>'+itemRows(o.items,o.total,CL.split)+'</div>';};
    h+=pool('مصروفات مشتركة غير موزعة (مرة واحدة فقط)',D.shared,'مركز التكلفة مشترك بين أكثر من حساب، فلا ننسبها لعميل بعينه ولا نكررها. عشان تتوزع صح: افصل مركز تكلفة لكل عميل/مشروع في دفترة، أو اربط العميل بمركزه من الإعدادات.');
    h+=pool('مصروفات مركزها غير مرتبط',D.unlinked,'مركز التكلفة موجود في القيود لكنه غير مرتبط بأي حساب هنا.');
    h+=pool('مصروفات بدون مركز تكلفة',D.noCc,'سطور مصروفات بلا مركز تكلفة، فلا يمكن نسبتها لعميل أو مشروع.');
    return h;
  }
  function bind() {
    document.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => { CL.kind = b.dataset.ck; window.__render(); });
    if ($('cksp')) $('cksp').onchange = e => { CL.split = e.target.checked; window.__render(); };
    if ($('ckx')) $('ckx').onclick = () => { const D = ccData(); if (!D) return; const rows=[['النوع','الحساب','رصيد الحساب','مراكز خاصة','مراكز مشتركة','البند','مركز التكلفة','المبلغ']];
      const push=(type,key,close,ex,sh,items,total)=>{const ks=Object.keys(items).sort();if(!ks.length){rows.push([type,key,close,ex,sh,'','',0]);return;}let first=true;ks.forEach(k=>Object.keys(items[k].by).sort().forEach(c=>{rows.push([first?type:'',first?key:'',first?close:'',first?ex:'',first?sh:'',k,c,R2(items[k].by[c])]);first=false;}));rows.push(['','','','','','إجمالي '+key,'',R2(total)]);};
      D.rows.forEach(x=>push('خاصة',x.key,x.close,x.exclusiveCcs.join('، '),x.sharedCcs.join('، '),x.items,x.total));
      push('مشتركة غير موزعة','مشتركة (مرة واحدة)','','','','',D.shared.items,D.shared.total);
      push('غير مرتبطة','غير مرتبطة','','','','',D.unlinked.items,D.unlinked.total);
      push('بدون مركز','بدون مركز تكلفة','','','','',D.noCc.items,D.noCc.total);
      D.excluded.forEach(x=>rows.push(['مستبعد ليس عميلًا',x.key,x.close,'','',x.reason,'',0]));
      const R=D.recon;rows.push(['مطابقة','إجمالي مصروفات القيود','','','','','',R.journalTotal],['مطابقة','فرق المطابقة (صفر)','','','','','',R.check]);
      H().download([['ربط-مراكز-التكلفة',rows,[20,34,14,24,24,34,20,16]]],(D.cust?'العملاء':'الموردون')+'-ومراكز-التكلفة.xlsx'); };
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['cclink', 'ربط كشف الحساب بمراكز التكلفة']); EXT.views.cclink = view; EXT.binds.cclink = bind; window.__CCL = { ccData, CL };
})();

// ===== clean + flatten (unpivot) + pivot: customer statement and cost-center report in grouped layout =====
(function () {
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s), tbl = (a, b, c) => H().tbl(a, b, c), fmt = n => H().fmt(n);
  const R2 = x => Math.round((+x + Number.EPSILON) * 100) / 100, num = x => parseFloat(String(x).replace(/,/g, '')) || 0;
  const dt = x => { if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x))) return new Date(Math.round((+x - 25569) * 86400000)).toISOString().slice(0, 10); const s = String(x || '').trim(); const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : s.slice(0, 10); };
  const FL = { cust: '', vat: 15, mapKey: 'rh_pcmap_v1', map: {} }; const coIdS = () => (window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || ''; const coKeyS = b => coIdS() ? b + ':' + coIdS() : b; let flFor = null;
  function ensureFL() { const id = coIdS(); if (id === flFor) return; flFor = id; FL.cust = ''; FL.map = {}; try { FL.map = JSON.parse(localStorage.getItem(coKeyS(FL.mapKey)) || '{}'); } catch (e) { } }
  const saveMap = () => { ensureFL(); try { localStorage.setItem(coKeyS(FL.mapKey), JSON.stringify(FL.map)); } catch (e) { } };
  const emp = v => v === '' || v === null || v === undefined;
  const isNum = v => typeof v === 'number' || /^\d+$/.test(String(v).trim());
  function findRaw() {
    const ds = H().S.ds || []; let st = null, cc = null;
    ds.forEach(d => { const r = d.raw; if (!r || !r.length) return; const h = (r[0] || []).map(String);
      if (!cc && h.includes('الحساب الفرعي') && h.includes('نسبة')) cc = d;
      else if (!st && h.includes('رقم القيد') && h.some(x => /موظف/.test(x)) && h.some(x => /معّ?رف|تحويل/.test(x))) st = d; });
    return { st, cc };
  }
  function flatStmt(raw) {
    const out = []; let sec = null;
    raw.forEach(r => {
      const c0 = r[0]; if (emp(c0)) return;
      const rest = r.slice(1).every(emp);
      if (!isNum(c0) && rest) { const s = String(c0).trim(); if (/^(المجموع|الرصيد)/.test(s)) return; const m = s.match(/^(.*?)\s*(\d{4,})\s*$/); sec = m ? { name: m[1].trim(), code: m[2] } : { name: s, code: '' }; return; }
      if (!sec || !isNum(c0) || emp(r[3])) return;
      const ds = String(r[5] || ''), dr = num(r[6]), cr = num(r[7]); const im = ds.match(/فاتور[ةه][^\d]{0,25}(\d{3,})/);
      out.push({ code: sec.code, name: sec.name, idx: +c0, no: String(r[1]), tr: String(r[2]), date: dt(r[3]), emp: String(r[4] || ''), ds, dr: R2(dr), cr: R2(cr), kind: /افتتاح/.test(ds) ? 'رصيد افتتاحي' : cr > 0 && dr === 0 ? 'تحصيل' : 'مستخلص / فاتورة', inv: im ? im[1] : '' });
    });
    out.forEach(x => { x.year = x.date.slice(0, 4); x.month = x.date.slice(5, 7); });
    return out;
  }
  function flatCost(raw) {
    const out = []; let proj = null;
    raw.forEach(r => {
      const c0 = r[0]; if (emp(c0)) return; const rest = r.slice(1).every(emp);
      if (!isNum(c0) && rest) { const s = String(c0).trim(); if (!/^(المجموع|الرصيد)/.test(s)) proj = s; return; }
      if (!proj || !isNum(c0) || emp(r[1])) return;
      const dr = num(r[7]), cr = num(r[8]), code = String(r[2] || '');
      out.push({ proj, id: +c0, date: dt(r[1]), code, acct: String(r[3] || ''), no: String(r[4]), ds: String(r[5] || ''), pct: String(r[6] || ''), dr: R2(dr), cr: R2(cr), net: R2(dr - cr), type: /^4/.test(code) ? 'مبيعات' : 'تكلفة' });
    });
    out.forEach(x => { x.year = x.date.slice(0, 4); x.month = x.date.slice(5, 7); });
    return out;
  }
  const STOP = new Set(['مشروع', 'شركة', 'شركه', 'مؤسسة', 'مؤسسه', 'المحدودة', 'المحدوده', 'محدودة', 'للمقاولات', 'والمقاولات', 'للتجارة', 'التجارية', 'و', 'ال', 'مصنع', 'ش', 'م', 'م.م']);
  const toks = s => String(s || '').replace(/[ًٌٍَُِّْ،,.\-()]/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').split(/\s+/).map(x => x.replace(/^ال/, '')).filter(x => x.length > 1 && !STOP.has(x));
  function guess(proj, custs) { const pt = toks(proj); if (!pt.length) return ''; let best = '', bs = 0; custs.forEach(c => { const ct = new Set(toks(c)); const sc = pt.filter(t => ct.has(t)).length / pt.length; if (sc > bs) { bs = sc; best = c; } }); return bs >= 0.5 ? best : ''; }
  function data() {
    ensureFL(); const f = findRaw(); if (!f.st && !f.cc) return { f };
    const S = f.st ? flatStmt(f.st.raw) : [], C = f.cc ? flatCost(f.cc.raw) : [];
    const custs = [...new Set(S.map(x => x.name))].sort(), projs = [...new Set(C.map(x => x.proj))];
    const pmap = {}; projs.forEach(p => { pmap[p] = FL.map[p] !== undefined ? FL.map[p] : guess(p, custs); });
    C.forEach(x => x.cust = pmap[x.proj] || '');
    const vat = 1 + (+FL.vat || 0) / 100, cs = JSON.parse(localStorage.getItem(coKeyS('rh_contracts_v1')) || '{}');
    const contractOf = n => { const k = Object.keys(cs).find(k => k.includes(n)); return k ? +cs[k].value || 0 : 0; };
    const rows = custs.map(n => {
      const L = S.filter(x => x.name === n), pj = projs.filter(p => pmap[p] === n), CL = C.filter(x => x.cust === n);
      const inv = R2(L.filter(x => x.kind === 'مستخلص / فاتورة').reduce((t, x) => t + x.dr, 0)), col = R2(L.reduce((t, x) => t + x.cr, 0)), open = R2(L.filter(x => x.kind === 'رصيد افتتاحي').reduce((t, x) => t + x.dr - x.cr, 0));
      const bal = R2(L.reduce((t, x) => t + x.dr - x.cr, 0)), cost = R2(CL.filter(x => x.type === 'تكلفة').reduce((t, x) => t + x.net, 0)), sales = R2(CL.filter(x => x.type === 'مبيعات').reduce((t, x) => t - x.net, 0));
      return { name: n, code: (L[0] || {}).code, projs: pj, inv, col, open, bal, cost, sales, contract: contractOf(n), profit: R2(inv / vat - cost) };
    }).filter(r => r.projs.length || Math.abs(r.bal) > 0.005 || r.inv || r.col);
    return { f, S, C, custs, projs, pmap, rows };
  }
  function view() {
    const D = data(); let h = '<div class="card"><h3>تنظيف وتسطيح كشف العميل وتقرير مراكز التكلفة + جدول محوري — تراكمي كما في الملفين المرفوعين (لا يخضع لفلتر الفترة)</h3><div class="hint">ارفع الملفين كما نزلا من البرنامج (كشف حساب العميل، تقرير مراكز التكلفة). البرنامج يحوّل كل ملف إلى جدول مرتب (سطر لكل حركة: العميل أو المشروع في عمود، والبند والمبلغ بجانبه)، ثم يربط المشروع بالعميل ويعرض الملخص والتفاصيل. لا تختار أعمدة.</div>';
    const f = D.f; h += '<div class="row"><span>كشف حساب العميل: <b>' + (f.st ? '✓ ' + esc(f.st.name) : '✗ لم يُرفع') + '</b></span><span>مراكز التكلفة: <b>' + (f.cc ? '✓ ' + esc(f.cc.name) : '✗ لم يُرفع') + '</b></span></div></div>';
    if (!D.rows) return h + '<div class="card">ارفع الملفين في شريط الملفات بالأعلى.</div>';
    h += '<div class="card"><div class="row"><label>ضريبة القيمة المضافة % (لحساب الربح قبل الضريبة)<input id="flvat" type="number" value="' + FL.vat + '" style="width:70px"></label><button class="btn" id="flx">⬇ Excel (الجدولان المسطحان + الملخص + المحوري)</button></div></div>';
    h += '<div class="card"><h4>الملخص لكل عميل</h4><div class="hint">الفواتير والتحصيل من كشف العميل. التكلفة من مراكز مشاريعه. الربح = الفواتير ÷ (1 + الضريبة) − التكلفة. التحصيل مرتبط بالعميل وليس بالمركز.</div>' + tbl(['العميل', 'المشاريع', 'قيمة العقد', 'فواتير', 'تحصيل', 'الرصيد', 'التكلفة', 'الربح'], D.rows.map(r => [r.name, r.projs.join('، '), r.contract || '', r.inv, r.col, r.bal, r.cost, r.profit]), { num: [2, 3, 4, 5, 6, 7] }) + '</div>';
    const sel = FL.cust && D.rows.find(r => r.name === FL.cust) ? FL.cust : ''; FL.cust = sel;
    h += '<div class="card"><h4>اختر عميلًا لرؤية التفاصيل (محوري)</h4><select id="flsel"><option value="">— اختر —</option>' + D.rows.map(r => '<option' + (r.name === sel ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select>';
    if (sel) {
      const r = D.rows.find(x => x.name === sel), CL = D.C.filter(x => x.cust === sel), L = D.S.filter(x => x.name === sel);
      h += '<div class="kpis">' + [['الرصيد', r.bal], ['فواتير', r.inv], ['تحصيل', r.col], ['التكلفة', r.cost], ['الربح', r.profit]].map(k => '<div class="kpi"><b>' + fmt(k[1]) + '</b><br><small>' + k[0] + '</small></div>').join('') + '</div>';
      const items = {}; CL.filter(x => x.type === 'تكلفة').forEach(x => { const k = x.code + ' - ' + x.acct; const o = items[k] || (items[k] = {}); o[x.proj] = (o[x.proj] || 0) + x.net; });
      const ps = r.projs, ks = Object.keys(items).sort();
      h += '<h4>التكلفة حسب البند (والمشروع)</h4>' + (ks.length ? tbl(['البند'].concat(ps, ['الإجمالي']), ks.map(k => [k].concat(ps.map(p => R2(items[k][p] || 0)), [R2(ps.reduce((t, p) => t + (items[k][p] || 0), 0))])).concat([['الإجمالي'].concat(ps.map(p => R2(ks.reduce((t, k) => t + (items[k][p] || 0), 0))), [r.cost])]), { num: ps.map((_, i) => i + 1).concat([ps.length + 1]) }) : '<div class="hint">لا توجد تكاليف مربوطة (اربط المشروع بالعميل بالأسفل).</div>');
      h += '<h4>حركات كشف الحساب</h4>' + tbl(['التاريخ', 'رقم القيد', 'النوع', 'البيان', 'مدين', 'دائن'], L.slice(0, 200).map(x => [x.date, x.no, x.kind, x.ds, x.dr, x.cr]), { num: [4, 5] });
    }
    h += '</div>';
    h += '<div class="card"><details><summary>ربط المشروع بالعميل (تلقائي بتشابه الأسماء، عدّله إن لزم)</summary>' + D.projs.map((p, i) => '<div class="row"><b style="min-width:220px">' + esc(p) + '</b><select data-pm="' + i + '"><option value="">— بدون —</option>' + D.custs.map(c => '<option' + (D.pmap[p] === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></div>').join('') + '</details></div>';
    h += '<div class="card"><h4>معاينة الجدول المسطح: مراكز التكلفة (أول 40 سطرًا)</h4>' + tbl(['المشروع', 'العميل', 'التاريخ', 'الكود', 'البند', 'الوصف', 'مدين', 'دائن'], D.C.slice(0, 40).map(x => [x.proj, x.cust, x.date, x.code, x.acct, x.ds.slice(0, 60), x.dr, x.cr]), { num: [6, 7] }) + '</div>';
    return h;
  }
  function bind() {
    const D = data(); if (!D.rows) return;
    if ($('flvat')) $('flvat').onchange = e => { FL.vat = +e.target.value || 0; window.__render(); };
    if ($('flsel')) $('flsel').onchange = e => { FL.cust = e.target.value; window.__render(); };
    document.querySelectorAll('[data-pm]').forEach(s => s.onchange = () => { FL.map[D.projs[+s.dataset.pm]] = s.value; saveMap(); window.__render(); });
    if ($('flx')) $('flx').onclick = () => {
      const sh = [];
      sh.push(['ملخص العملاء', [['العميل', 'الكود', 'المشاريع', 'قيمة العقد', 'رصيد افتتاحي', 'فواتير', 'تحصيل', 'الرصيد', 'التكلفة', 'الربح']].concat(D.rows.map(r => [r.name, r.code, r.projs.join('، '), r.contract, r.open, r.inv, r.col, r.bal, r.cost, r.profit])), [34, 12, 34, 14, 14, 14, 14, 14, 14, 14]]);
      if (D.S.length) sh.push(['كشف العميل مسطح', [['رقم', 'رقم القيد', 'رقم التحويل', 'التاريخ', 'الموظف', 'الوصف', 'مدين', 'دائن', 'اسم العميل', 'كود العميل', 'النوع', 'السنة', 'الشهر', 'رقم الفاتورة']].concat(D.S.map(x => [x.idx, x.no, x.tr, x.date, x.emp, x.ds, x.dr, x.cr, x.name, x.code, x.kind, x.year, x.month, x.inv])), [6, 10, 10, 12, 22, 50, 14, 14, 30, 12, 16, 8, 8, 14]]);
      if (D.C.length) sh.push(['مراكز التكلفة مسطح', [['م', 'التاريخ', 'الكود', 'البند', 'الوصف', 'النسبة', 'مدين', 'دائن', 'المشروع', 'العميل', 'النوع', 'السنة', 'الشهر', 'رقم القيد']].concat(D.C.map(x => [x.id, x.date, x.code, x.acct, x.ds, x.pct, x.dr, x.cr, x.proj, x.cust, x.type, x.year, x.month, x.no])), [6, 12, 8, 26, 50, 8, 14, 14, 30, 30, 10, 8, 8, 10]]);
      const pv = {}; D.C.filter(x => x.type === 'تكلفة').forEach(x => { const k = x.proj + '|' + x.code + ' - ' + x.acct; pv[k] = (pv[k] || 0) + x.net; });
      sh.push(['محوري تكلفة', [['المشروع', 'البند', 'المبلغ']].concat(Object.keys(pv).sort().map(k => [k.split('|')[0], k.split('|')[1], R2(pv[k])])), [34, 34, 16]]);
      H().download(sh, 'كشف-العميل-ومراكز-التكلفة-مسطح.xlsx');
    };
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['flat', 'تنظيف وتسطيح + محوري']); EXT.views.flat = view; EXT.binds.flat = bind; window.__FLAT = { data, flatStmt, flatCost };
})();

// ===== account statements for any account (bank, cash, custody, customers, suppliers...) built locally from journal lines =====
(function () {
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s), tbl = (a, b, c) => H().tbl(a, b, c), fmt = n => H().fmt(n);
  const R2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const AS = { grp: 'bank', q: '', sel: '', from: '', to: '' };
  const GR = [['bank', 'البنوك'], ['cash', 'النقدية والخزائن'], ['custody', 'العهد'], ['cust', 'العملاء'], ['sup', 'الموردون'], ['all', 'كل الحسابات']];
  function accts() {
    const S0 = window.__STMT; if (!S0) return null; const D = S0.build('cust'); if (!D) return null; const c = (window.__JSTCOA && window.__JSTCOA()) || {};
    const by = {}; D.L.forEach(l => { const k = l.code + ' - ' + l.acct; (by[k] = by[k] || []).push(l); }); const coaAcc = c.acc || []; const have = new Set(Object.keys(by).map(k => k.split(' - ')[0])); const pcodes = new Set((c.parents || []).map(p => p.code)); coaAcc.forEach(a => { if (!have.has(a.code) && !a.main && !pcodes.has(a.code)) by[a.code + ' - ' + a.name] = []; });
    const test = (code, name) => AS.grp === 'all' ? true : AS.grp === 'bank' ? /^1202/.test(code) || /بنك|مصرف/.test(name) : AS.grp === 'cash' ? /^1201/.test(code) || /نقد|خزين|صندوق/.test(name) : AS.grp === 'custody' ? /عهد/.test(name) : AS.grp === 'cust' ? (c.cust ? code.startsWith(c.cust) : /^1204/.test(code)) : (c.sup ? code.startsWith(c.sup) : /^2211/.test(code));
    const keys = Object.keys(by).filter(k => { const [code, ...n] = k.split(' - '); return test(code, n.join(' - ')) && (!AS.q || k.includes(AS.q)); }).sort();
    return { D, by, keys };
  }
  function stmt(ls, code) { const credit = /^[234]/.test(code), sg = l => credit ? l.cr - l.dr : l.dr - l.cr; const o = ls.filter(l => AS.from && l.date < AS.from).reduce((t, l) => t + sg(l), 0); const per = ls.filter(l => (!AS.from || l.date >= AS.from) && (!AS.to || l.date <= AS.to)).sort((a, b) => a.date.localeCompare(b.date)); let run = o; const rows = per.map(l => { run += sg(l); return { l, run: R2(run) }; }); return { open: R2(o), dr: R2(per.reduce((t, l) => t + l.dr, 0)), cr: R2(per.reduce((t, l) => t + l.cr, 0)), close: R2(run), rows, credit }; }
  function view() {
    const A = accts(); let h = '<div class="card"><h3>كشوف الحسابات (بنوك، نقدية، عهد، عملاء، موردون، أي حساب)</h3><div class="hint">كلها تُبنى محليًا من سطور القيود التي سُحبت مرة واحدة (بدون طلب لكل حساب). حسابات الخصوم والإيرادات تُعرض بالرصيد الدائن، والباقي بالرصيد المدين.</div>';
    h += '<div class="row">' + GR.map(g => '<button class="btn' + (AS.grp === g[0] ? ' primary' : '') + '" data-ag="' + g[0] + '">' + g[1] + '</button>').join('') + '</div><div class="row"><label>بحث<input id="asq" value="' + esc(AS.q) + '"></label><label>من<input id="asf" value="' + esc(AS.from) + '" placeholder="2026-01-01" dir="ltr"></label><label>إلى<input id="ast" value="' + esc(AS.to) + '" placeholder="2026-12-31" dir="ltr"></label><button class="btn" id="asx">⬇ Excel (كل الحسابات المعروضة)</button></div></div>';
    if (!A) return h + '<div class="card">ارفع ملف القيود (أو اسحبه من دفترة) أولاً.</div>';
    const sums = A.keys.map(k => { const s = stmt(A.by[k], k.split(' - ')[0]); return { k, s }; });
    h += '<div class="card">' + tbl(['الحساب', 'رصيد أول المدة', 'مدين', 'دائن', 'الرصيد الختامي', 'عدد الحركات'], sums.map(x => [x.k, x.s.open, x.s.dr, x.s.cr, x.s.close, x.s.rows.length]), { num: [1, 2, 3, 4, 5] }) + '</div>';
    const sel = A.keys.includes(AS.sel) ? AS.sel : '';
    h += '<div class="card" style="border:2px solid #2563eb"><h4>📒 اختر الحساب من الدليل المحاسبي</h4><div class="hint">القائمة تضم حسابات الدليل المحاسبي حسب الفئة المختارة بالأعلى (بنوك، نقدية، عهد، عملاء، موردون، أو كل الحسابات). اكتب في خانة البحث لتضييقها ثم اختر الحساب.</div><select id="assel"><option value="">— اختر حسابًا لعرض كشفه —</option>' + A.keys.map(k => '<option' + (k === sel ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select>';
    if (sel) { const s = stmt(A.by[sel], sel.split(' - ')[0]); h += tbl(['التاريخ', 'رقم القيد', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الرصيد'], [['', '', 'رصيد أول المدة', '', '', '', s.open]].concat(s.rows.map(x => [x.l.date, x.l.no, x.l.ds, A.D.effCc(x.l), R2(x.l.dr), R2(x.l.cr), x.run])), { num: [4, 5, 6] }); }
    return h + '</div>';
  }
  function bind() {
    document.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => { AS.grp = b.dataset.ag; AS.sel = ''; window.__render(); });
    const on = (id, f) => { const e = $(id); if (e) e.onchange = () => { f(e.value.trim()); window.__render(); }; };
    on('asq', v => AS.q = v); on('asf', v => AS.from = v); on('ast', v => AS.to = v); on('assel', v => AS.sel = v);
    if ($('asx')) $('asx').onclick = () => { const A = accts(); if (!A) return; const sh = [], sums = A.keys.map(k => ({ k, s: stmt(A.by[k], k.split(' - ')[0]) }));
      sh.push(['الملخص', [['الحساب', 'رصيد أول المدة', 'مدين', 'دائن', 'الرصيد الختامي']].concat(sums.map(x => [x.k, x.s.open, x.s.dr, x.s.cr, x.s.close])), [40, 16, 16, 16, 16]]);
      sums.slice(0, 40).forEach((x, i) => sh.push([(i + 1) + ' ' + x.k.slice(0, 26).replace(/[\\/:*?\[\]]/g, ' '), [['التاريخ', 'رقم القيد', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الرصيد'], ['', '', 'رصيد أول المدة', '', '', '', x.s.open]].concat(x.s.rows.map(r => [r.l.date, r.l.no, r.l.ds, A.D.effCc(r.l), R2(r.l.dr), R2(r.l.cr), r.run])), [12, 12, 44, 20, 14, 14, 14]]));
      H().download(sh, 'كشوف-الحسابات.xlsx'); };
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['acs', 'كشوف الحسابات (بنك، نقدية، عهد...)']); EXT.views.acs = view; EXT.binds.acs = bind;
})();

// ---- pinned shortcuts (top of the menu and home): customer statement, supplier statement, cost centers
(function () {
  const E = window.EXT; if (!E || !E.views.jst || !E.views.cclink) return;
  const ST0 = () => window.__STMTST;
  const setKind = k => { const s = ST0(); if (s) { if (s.kind !== k) s.sel = ''; s.kind = k; } };
  E.tabs.push(['pinc', '⭐ كشف حساب العميل']); E.views.pinc = function () { setKind('cust'); return E.views.jst.apply(this, arguments); }; E.binds.pinc = function () { return E.binds.jst.apply(this, arguments); };
  E.tabs.push(['pins', '⭐ كشف حساب المورد']); E.views.pins = function () { setKind('sup'); return E.views.jst.apply(this, arguments); }; E.binds.pins = function () { return E.binds.jst.apply(this, arguments); };
  E.tabs.push(['pincc', '⭐ مراكز التكلفة (مربوطة بالعملاء)']); E.views.pincc = E.views.cclink; E.binds.pincc = E.binds.cclink;
})();
