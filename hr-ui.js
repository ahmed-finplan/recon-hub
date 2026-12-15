/* hr-ui.js - HR manager: employees (Excel import/sample), payroll entitlements,
   GOSI, advances, prepared journal entries, receipt/payment vouchers + payslips
   (print to PDF), iqama expiry + OCR (Tesseract in-browser, user confirms),
   Mudad/Qiwa ready files + official links, currencies SAR/USD/EGP and
   tax-by-country notes incl. Egypt withholding. Data stays in this browser
   (localStorage rh_hr_v1); nothing is sent anywhere by this page. */
(function () {
  'use strict';
  const H = () => window.__H || {}, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const esc = s => H().esc ? H().esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => H().fmt ? H().fmt(n) : (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  const $ = id => document.getElementById(id);
  const num = v => { const n = +String(v == null ? '' : v).replace(/[,\s]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); return isFinite(n) ? n : 0; };
  const today = () => new Date().toISOString().slice(0, 10);
  const LS = 'rh_hr_v1';
  const DEF = () => ({ emps: [], period: today().slice(0, 7), advTx: [], vouchers: [], applied: {}, cur: 'SAR', fx: { USD: 3.75, EGP: '' },
    acct: { sal: 'رواتب وأجور', gosiExp: 'تأمينات اجتماعية — حصة صاحب العمل', gosiPay: 'تأمينات اجتماعية مستحقة', salPay: 'رواتب مستحقة', adv: 'سلف موظفين', dedPay: 'خصومات مستحقة للغير', bank: 'البنك / الخزينة' },
    tax: { country: 'SA', kind: 'technical', amount: '', rate: '' }, ocr: null, msg: '', q: '' });
  let S = DEF();
  try { const raw = typeof localStorage !== 'undefined' && localStorage.getItem(LS); if (raw) S = Object.assign(DEF(), JSON.parse(raw)); } catch (e) { /* fresh */ }
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* quota */ } };
  const rerender = () => { save(); if (window.__render) window.__render(); };
  const toast = m => { if (H().toast) H().toast(m); };

  /* ---------- employee calc: reuse payroll GOSI engine/rates when loaded ---------- */
  function calcEmp(e) {
    let c;
    if (window.__PAYROLL && __PAYROLL.calc) c = __PAYROLL.calc(e);
    else { const basic = Math.max(0, num(e.basic)), housing = Math.max(0, num(e.housing)), other = Math.max(0, num(e.other));
      const base = Math.min(basic + housing, 45000), sa = e.nat !== 'nonsaudi';
      c = { basic, housing, other, gross: r2(basic + housing + other), base: r2(base), gosiEmp: r2(base * (sa ? 9.75 : 0) / 100), gosiEr: r2(base * (sa ? 11.75 : 2) / 100), ded: Math.max(0, num(e.ded)) }; }
    const advDed = r2(Math.min(Math.max(0, num(e.advBal)), Math.max(0, num(e.advInst))));
    const net = r2(c.gross - c.gosiEmp - c.ded - advDed);
    return Object.assign({}, c, { advDed, net, cost: r2(c.gross + c.gosiEr), cur: e.cur || 'SAR' });
  }
  function totals(cur) {
    const list = S.emps.filter(e => !cur || (e.cur || 'SAR') === cur);
    return list.reduce((t, e) => { const c = calcEmp(e); ['gross', 'base', 'gosiEmp', 'gosiEr', 'ded', 'advDed', 'net', 'cost'].forEach(k => t[k] = r2(t[k] + c[k])); t.n++; return t; },
      { n: 0, gross: 0, base: 0, gosiEmp: 0, gosiEr: 0, ded: 0, advDed: 0, net: 0, cost: 0 });
  }
  const currencies = () => [...new Set(S.emps.map(e => e.cur || 'SAR'))];
  /* FX: fx.USD = SAR per 1 USD; fx.EGP = EGP per 1 SAR (user-entered, moves daily) */
  function toSAR(amount, cur) {
    if (cur === 'SAR') return r2(amount);
    if (cur === 'USD') return num(S.fx.USD) > 0 ? r2(amount * num(S.fx.USD)) : null;
    if (cur === 'EGP') return num(S.fx.EGP) > 0 ? r2(amount / num(S.fx.EGP)) : null;
    return null;
  }
  function convert(amount, from, to) {
    const sar = toSAR(amount, from); if (sar === null) return null;
    if (to === 'SAR') return sar;
    if (to === 'USD') return num(S.fx.USD) > 0 ? r2(sar / num(S.fx.USD)) : null;
    if (to === 'EGP') return num(S.fx.EGP) > 0 ? r2(sar * num(S.fx.EGP)) : null;
    return null;
  }

  /* ---------- prepared journal entries (balanced, per currency group) ---------- */
  function journal(cur) {
    cur = cur || (currencies().includes(S.cur) ? S.cur : currencies()[0] || 'SAR');
    const t = totals(cur), A = S.acct, P = S.period;
    const L = (entry, acct, dr, cr, note) => ({ entry, acct, dr: r2(dr), cr: r2(cr), note: note || '', cur, period: P });
    const rows = [
      L(T('١) استحقاق رواتب ' + P, '1) Payroll accrual ' + P), A.sal, t.gross, 0, T('إجمالي الاستحقاقات', 'Gross entitlements')),
      L(T('١) استحقاق رواتب ' + P, '1) Payroll accrual ' + P), A.gosiExp, t.gosiEr, 0, T('حصة صاحب العمل GOSI', 'Employer GOSI')),
      L(T('١) استحقاق رواتب ' + P, '1) Payroll accrual ' + P), A.gosiPay, 0, t.gosiEmp + t.gosiEr, T('موظف + صاحب عمل', 'Employee + employer')),
      L(T('١) استحقاق رواتب ' + P, '1) Payroll accrual ' + P), A.adv, 0, t.advDed, T('أقساط سلف مخصومة', 'Advance installments')),
      L(T('١) استحقاق رواتب ' + P, '1) Payroll accrual ' + P), A.dedPay, 0, t.ded, T('خصومات أخرى', 'Other deductions')),
      L(T('١) استحقاق رواتب ' + P, '1) Payroll accrual ' + P), A.salPay, 0, t.net, T('صافي مستحق للموظفين', 'Net payable')),
      L(T('٢) سداد الرواتب', '2) Pay salaries'), A.salPay, t.net, 0, ''),
      L(T('٢) سداد الرواتب', '2) Pay salaries'), A.bank, 0, t.net, T('تحويل بنكي / مدد', 'Bank / Mudad')),
      L(T('٣) سداد التأمينات', '3) Pay GOSI'), A.gosiPay, t.gosiEmp + t.gosiEr, 0, ''),
      L(T('٣) سداد التأمينات', '3) Pay GOSI'), A.bank, 0, t.gosiEmp + t.gosiEr, 'GOSI')
    ].filter(x => x.dr || x.cr);
    const dr = r2(rows.filter(x => x.entry.startsWith('١') || x.entry.startsWith('1')).reduce((a, x) => a + x.dr, 0));
    const cr = r2(rows.filter(x => x.entry.startsWith('١') || x.entry.startsWith('1')).reduce((a, x) => a + x.cr, 0));
    return { rows, totals: t, cur, balanced: Math.abs(dr - cr) < 0.005, dr, cr };
  }

  /* ---------- Excel sample + import ---------- */
  const COLS = [
    ['code', 'كود الموظف', 'Employee code'], ['name', 'اسم الموظف', 'Employee name'], ['idno', 'رقم الهوية/الإقامة', 'ID/Iqama'],
    ['nat', 'الجنسية (سعودي/غير سعودي)', 'Nationality (Saudi/Non-Saudi)'], ['job', 'المسمى الوظيفي', 'Job title'],
    ['dept', 'القسم/مركز التكلفة', 'Department/cost center'], ['hire', 'تاريخ التعيين', 'Hire date'],
    ['basic', 'الراتب الأساسي', 'Basic salary'], ['housing', 'بدل السكن', 'Housing'], ['other', 'بدلات أخرى', 'Other allowances'],
    ['ded', 'خصومات شهرية', 'Monthly deductions'], ['advBal', 'رصيد السلفة القائم', 'Advance balance'],
    ['advInst', 'قسط السلفة الشهري', 'Advance installment'], ['cur', 'العملة (SAR/USD/EGP)', 'Currency'],
    ['bank', 'البنك', 'Bank'], ['iban', 'IBAN', 'IBAN'], ['iqamaExp', 'تاريخ انتهاء الإقامة', 'Iqama expiry'],
    ['contractExp', 'تاريخ انتهاء العقد', 'Contract expiry'], ['phone', 'الجوال', 'Mobile']];
  const SAMPLE = [
    { code: 'E001', name: 'موظف مثال سعودي', idno: '1000000000', nat: 'سعودي', job: 'محاسب', dept: 'الإدارة', hire: '2026-01-01', basic: 8000, housing: 2000, other: 500, ded: 0, advBal: 3000, advInst: 500, cur: 'SAR', bank: 'الراجحي', iban: 'SA0000000000000000000000', iqamaExp: '', contractExp: '2027-01-01', phone: '05xxxxxxxx' },
    { code: 'E002', name: 'موظف مثال غير سعودي', idno: '2000000000', nat: 'غير سعودي', job: 'فني', dept: 'التشغيل', hire: '2026-01-01', basic: 3000, housing: 750, other: 0, ded: 0, advBal: 0, advInst: 0, cur: 'SAR', bank: 'الأهلي السعودي SNB', iban: 'SA0000000000000000000001', iqamaExp: '2027-06-30', contractExp: '2027-01-01', phone: '05xxxxxxxx' }];
  const normH = s => String(s || '').trim().toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\s_\-/()]+/g, '');
  function headerMap(headers) {
    const map = {};
    headers.forEach((h, i) => { const n = normH(h);
      const hit = COLS.find(c => normH(c[1]) === n || normH(c[2]) === n || normH(c[0]) === n) ||
        COLS.find(c => n && (normH(c[1]).includes(n) || n.includes(normH(c[1]).replace(/\(.*/, ''))));
      if (hit && map[hit[0]] === undefined) map[hit[0]] = i; });
    return map;
  }
  const normDate = v => {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.toISOString().slice(0, 10); }
    const s = String(v).trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    let m = s.match(/(20\d\d)[-/](\d{1,2})[-/](\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](20\d\d)/); if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    return s;
  };
  function rowToEmp(r, map) {
    const g = k => map[k] === undefined ? '' : r[map[k]];
    const natRaw = String(g('nat') || '');
    return { code: String(g('code') || '').trim(), name: String(g('name') || '').trim(), idno: String(g('idno') || '').replace(/\.0$/, '').trim(),
      nat: /غير|non/i.test(natRaw) ? 'nonsaudi' : 'saudi', job: String(g('job') || '').trim(), dept: String(g('dept') || '').trim(),
      hire: normDate(g('hire')), basic: num(g('basic')), housing: num(g('housing')), other: num(g('other')), ded: num(g('ded')),
      advBal: num(g('advBal')), advInst: num(g('advInst')), cur: /USD|دولار/i.test(String(g('cur'))) ? 'USD' : /EGP|جنيه/i.test(String(g('cur'))) ? 'EGP' : 'SAR',
      bank: String(g('bank') || '').trim(), iban: String(g('iban') || '').replace(/\s/g, '').toUpperCase(),
      iqamaExp: normDate(g('iqamaExp')), contractExp: normDate(g('contractExp')), phone: String(g('phone') || '').trim() };
  }
  function importRows(rows) { /* rows: array of arrays, first = headers */
    if (!rows || rows.length < 2) return { added: 0, updated: 0, skipped: 0, error: 'empty' };
    const map = headerMap(rows[0]);
    if (map.name === undefined) return { added: 0, updated: 0, skipped: rows.length - 1, error: 'no-name-column' };
    let added = 0, updated = 0, skipped = 0;
    rows.slice(1).forEach(r => { const e = rowToEmp(r, map);
      if (!e.name || (e.basic + e.housing + e.other) <= 0) { skipped++; return; }
      const i = S.emps.findIndex(x => (e.idno && x.idno === e.idno) || (e.code && x.code === e.code));
      if (i >= 0) { S.emps[i] = Object.assign({}, S.emps[i], e); updated++; } else { S.emps.push(e); added++; } });
    return { added, updated, skipped };
  }
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    const s = String(text || '').replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) { const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch !== '\r') cell += ch; }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim()));
  }
  const csvCell = v => { let s = String(v == null ? '' : v); const p = s.replace(/^\s+/, '');
    if (/^[=+\-@|%]/.test(p) && !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(p.trim())) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"'; };
  const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + content], { type: type || 'text/csv' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function downloadXLSX(name, rows, sheet) {
    if (window.XLSX && XLSX.utils && XLSX.writeFile) {
      const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map(() => ({ wch: 20 }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sheet || 'Sheet1');
      XLSX.writeFile(wb, name); return true;
    }
    download(name.replace(/\.xlsx$/i, '.csv'), toCSV(rows)); return false;
  }
  const sampleRows = () => [COLS.map(c => T(c[1], c[2]))].concat(SAMPLE.map(e => COLS.map(c => e[c[0]])));
  const empRows = () => [COLS.map(c => T(c[1], c[2]))].concat(S.emps.map(e => COLS.map(c => c[0] === 'nat' ? (e.nat === 'nonsaudi' ? T('غير سعودي', 'Non-Saudi') : T('سعودي', 'Saudi')) : e[c[0]])));
  function mudadRows() {
    return [[T('الشهر', 'Month'), T('اسم الموظف', 'Employee'), T('رقم الهوية/الإقامة', 'ID/Iqama'), T('البنك', 'Bank'), 'IBAN',
      T('الأساسي', 'Basic'), T('بدل السكن', 'Housing'), T('بدلات أخرى', 'Other'), T('الإجمالي', 'Gross'),
      T('تأمينات الموظف', 'Employee GOSI'), T('قسط سلفة', 'Advance installment'), T('خصومات أخرى', 'Deductions'),
      T('صافي الراتب', 'Net pay'), T('العملة', 'Currency')]]
      .concat(S.emps.map(e => { const c = calcEmp(e); return [S.period, e.name, e.idno, e.bank, e.iban, c.basic, c.housing, c.other, c.gross, c.gosiEmp, c.advDed, c.ded, c.net, c.cur]; }));
  }
  function qiwaRows() {
    return [[T('اسم الموظف', 'Employee'), T('رقم الهوية/الإقامة', 'ID/Iqama'), T('الجنسية', 'Nationality'), T('المسمى', 'Job'),
      T('تاريخ التعيين', 'Hire date'), T('انتهاء العقد', 'Contract expiry'), T('انتهاء الإقامة', 'Iqama expiry'),
      T('الأساسي', 'Basic'), T('السكن', 'Housing'), T('إجمالي الأجر', 'Gross wage'), T('العملة', 'Currency'), T('الجوال', 'Mobile')]]
      .concat(S.emps.map(e => { const c = calcEmp(e); return [e.name, e.idno, e.nat === 'nonsaudi' ? T('غير سعودي', 'Non-Saudi') : T('سعودي', 'Saudi'), e.job, e.hire, e.contractExp, e.iqamaExp, c.basic, c.housing, c.gross, c.cur, e.phone]; }));
  }
  const journalRows = () => [[T('القيد', 'Entry'), T('الشهر', 'Month'), T('الحساب', 'Account'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('العملة', 'Currency'), T('البيان', 'Note')]]
    .concat(journal().rows.map(x => [x.entry, x.period, x.acct, x.dr || '', x.cr || '', x.cur, x.note]));

  /* ---------- iqama expiry + OCR text parsing ---------- */
  function daysLeft(dateStr, from) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return null;
    return Math.round((Date.parse(dateStr + 'T00:00:00Z') - Date.parse((from || today()) + 'T00:00:00Z')) / 864e5);
  }
  function expiryState(e, from) {
    const d = daysLeft(e.iqamaExp, from);
    if (d === null) return { days: null, state: 'unknown' };
    return { days: d, state: d < 0 ? 'expired' : d <= 30 ? 'urgent' : d <= 90 ? 'soon' : 'ok' };
  }
  function parseIqamaText(text) {
    const s = String(text || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
    const ids = s.match(/\b[12]\d{9}\b/g) || [];
    const dates = [];
    let m; const re1 = /\b(20\d\d|14\d\d)[-/](\d{1,2})[-/](\d{1,2})\b/g;
    while ((m = re1.exec(s))) dates.push({ y: +m[1], mo: +m[2], d: +m[3], raw: m[0], hijri: +m[1] < 1500 });
    const re2 = /\b(\d{1,2})[-/](\d{1,2})[-/](20\d\d|14\d\d)\b/g;
    while ((m = re2.exec(s))) dates.push({ y: +m[3], mo: +m[2], d: +m[1], raw: m[0], hijri: +m[3] < 1500 });
    const greg = dates.filter(x => !x.hijri && x.mo >= 1 && x.mo <= 12 && x.d >= 1 && x.d <= 31)
      .map(x => x.y + '-' + String(x.mo).padStart(2, '0') + '-' + String(x.d).padStart(2, '0')).sort();
    const hijri = dates.filter(x => x.hijri).map(x => x.raw);
    return { idno: ids[0] || '', dates: greg, hijriDates: hijri, expiry: greg.length ? greg[greg.length - 1] : '' };
  }

  /* ---------- tax by country + Egypt withholding ---------- */
  const TAX = {
    SA: { name: ['السعودية 🇸🇦', 'Saudi Arabia'], cur: 'SAR', vat: 15, notes: [
      ['قيمة مضافة 15% (ZATCA)، تسجيل إلزامي فوق 375,000 ريال توريدات خاضعة سنويًا، فوترة إلكترونية FATOORA.', 'VAT 15% (ZATCA), mandatory registration above SAR 375,000 taxable supplies, FATOORA e-invoicing.'],
      ['زكاة 2.5% على الوعاء لحصة السعوديين/الخليجيين، وضريبة دخل 20% على حصة غير السعوديين.', 'Zakat 2.5% on the base for Saudi/GCC share; 20% income tax on non-Saudi share.'],
      ['استقطاع على مدفوعات غير المقيمين: فنية/استشارية 5%، إتاوات 15%، أتعاب إدارة 20%، توزيعات/فوائد/إيجار 5%، خدمات أخرى 15% — يورَّد خلال أول 10 أيام من الشهر التالي، والاتفاقيات قد تخفّض.', 'Withholding on non-resident payments: technical/consulting 5%, royalties 15%, management 20%, dividends/interest/rent 5%, other services 15%; remit within 10 days of next month; treaties may reduce.']],
      kinds: [['technical', 'خدمات فنية/استشارية لغير مقيم', 'Technical/consulting (non-resident)', 5], ['royalty', 'إتاوات لغير مقيم', 'Royalties (non-resident)', 15],
        ['management', 'أتعاب إدارة لغير مقيم', 'Management fees (non-resident)', 20], ['dividend', 'توزيعات أرباح', 'Dividends', 5],
        ['interest', 'فوائد/عوائد قروض', 'Interest', 5], ['rent', 'إيجار', 'Rent', 5], ['other', 'خدمات أخرى لغير مقيم', 'Other services (non-resident)', 15]] },
    EG: { name: ['مصر 🇪🇬', 'Egypt'], cur: 'EGP', vat: 14, notes: [
      ['قيمة مضافة 14% سعر عام، تسجيل عند 500,000 جنيه مبيعات سنويًا، فاتورة/إيصال إلكتروني ETA.', 'VAT 14% standard, registration at EGP 500,000 annual sales, ETA e-invoice/e-receipt.'],
      ['ضريبة شركات 22.5% على صافي الربح الضريبي.', 'Corporate tax 22.5% on taxable net profit.'],
      ['خصم تحت حساب الضريبة (محلي): مقاولات/توريدات/مشتريات 1%، خدمات 3%، وكالة/سمسرة ومهن غير تجارية 5% — على الصافي قبل القيمة المضافة، فوق 300 جنيه (100 للمهن غير التجارية)، نموذج 41 ربع سنوي بنهاية أبريل/يوليو/أكتوبر/يناير. بنود خاصة واستثناءات (منها مشروعات قانون 6 لسنة 2025) — راجع القرار الساري وحالة المورد قبل الخصم.', 'Domestic withholding: contracting/supplies/purchases 1%, services 3%, commission/brokerage & non-commercial professions 5% — on net before VAT, above EGP 300 (100 for professions), Form 41 quarterly by end of Apr/Jul/Oct/Jan. Special cases/exemptions exist (incl. Law 6/2025 projects) — verify current decree and supplier status.'],
      ['مدفوعات لغير مقيمين (خدمات/فوائد/إتاوات) غالبًا 20% ما لم تخفّضها اتفاقية.', 'Payments to non-residents (services/interest/royalties) generally 20% unless a treaty reduces it.']],
      kinds: [['contracting', 'مقاولات/توريدات/مشتريات (محلي)', 'Contracting/supplies/purchases (domestic)', 1], ['services', 'خدمات (محلي)', 'Services (domestic)', 3],
        ['commission', 'وكالة بالعمولة/سمسرة', 'Commission/brokerage', 5], ['profession', 'أتعاب مهنة غير تجارية', 'Non-commercial profession fees', 5],
        ['nonresident', 'خدمات/فوائد/إتاوات لغير مقيم', 'Non-resident services/interest/royalties', 20]] },
    US: { name: ['أمريكا 🇺🇸 (عملة فقط)', 'USA (currency only)'], cur: 'USD', vat: 0, notes: [
      ['لا توجد قيمة مضافة فدرالية؛ ضرائب مبيعات ولايات تختلف. الدولار هنا عملة تعامل/تحويل فقط.', 'No federal VAT; state sales taxes vary. USD here is a transaction/conversion currency.']],
      kinds: [['none', 'بدون استقطاع افتراضي', 'No default withholding', 0]] }
  };
  function taxCalc(country, kind, amount, rateOverride) {
    const c = TAX[country] || TAX.SA;
    const k = c.kinds.find(x => x[0] === kind) || c.kinds[0];
    const rate = rateOverride === '' || rateOverride == null ? k[3] : num(rateOverride);
    const amt = Math.max(0, num(amount));
    const vat = r2(amt * c.vat / 100), wht = r2(amt * rate / 100);
    return { country, kind: k[0], kindLabel: T(k[1], k[2]), cur: c.cur, vatRate: c.vat, rate, amount: amt, vat, wht, netPayable: r2(amt + vat - wht) };
  }

  /* ---------- vouchers & payslips (print window -> Save as PDF) ---------- */
  function printDoc(title, bodyHtml) {
    const w = window.open('', '_blank');
    if (!w) { toast(T('المتصفح منع نافذة الطباعة؛ اسمح بالنوافذ المنبثقة ثم حاول تاني.', 'Popup blocked; allow popups and retry.')); return false; }
    w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title>' +
      '<style>body{font-family:Tahoma,Arial,sans-serif;margin:32px;color:#111}h2{text-align:center}.box{border:2px solid #14285a;border-radius:12px;padding:20px}table{width:100%;border-collapse:collapse;margin-top:12px}td,th{border:1px solid #999;padding:8px;text-align:right}.tot{font-weight:800;background:#eef2ff}.sig{display:flex;justify-content:space-between;margin-top:48px}@media print{button{display:none}}</style></head><body>' +
      bodyHtml + '<p style="text-align:center"><button onclick="window.print()">' + T('🖨 طباعة / حفظ PDF', '🖨 Print / Save PDF') + '</button></p></body></html>');
    w.document.close(); return true;
  }
  function voucherHTML(v) {
    const title = v.type === 'receipt' ? T('سند قبض', 'Receipt voucher') : T('سند صرف', 'Payment voucher');
    return '<div class="box"><h2>' + title + ' رقم ' + esc(v.no) + '</h2><table>' +
      '<tr><td>' + T('التاريخ', 'Date') + '</td><td>' + esc(v.date) + '</td><td>' + T('المبلغ', 'Amount') + '</td><td class="tot">' + fmt(v.amount) + ' ' + esc(v.cur || 'SAR') + '</td></tr>' +
      '<tr><td>' + (v.type === 'receipt' ? T('استلمنا من', 'Received from') : T('صرفنا إلى', 'Paid to')) + '</td><td colspan="3">' + esc(v.person) + '</td></tr>' +
      '<tr><td>' + T('وذلك عن', 'For') + '</td><td colspan="3">' + esc(v.purpose) + '</td></tr>' +
      '<tr><td>' + T('طريقة الدفع', 'Method') + '</td><td colspan="3">' + esc(v.method) + '</td></tr></table>' +
      '<div class="sig"><span>' + T('المستلم: __________', 'Receiver: __________') + '</span><span>' + T('المحاسب: __________', 'Accountant: __________') + '</span><span>' + T('المدير: __________', 'Manager: __________') + '</span></div></div>';
  }
  function payslipHTML(e) {
    const c = calcEmp(e);
    const row = (a, v) => '<tr><td>' + a + '</td><td>' + fmt(v) + '</td></tr>';
    return '<div class="box"><h2>' + T('كشف راتب', 'Payslip') + ' — ' + esc(S.period) + '</h2>' +
      '<p><b>' + esc(e.name) + '</b> · ' + esc(e.job || '') + ' · ' + esc(e.dept || '') + ' · ' + T('الهوية/الإقامة', 'ID/Iqama') + ' ' + esc(e.idno || '') + '</p><table>' +
      row(T('الراتب الأساسي', 'Basic'), c.basic) + row(T('بدل السكن', 'Housing'), c.housing) + row(T('بدلات أخرى', 'Other allowances'), c.other) +
      '<tr class="tot"><td>' + T('إجمالي الاستحقاقات', 'Gross') + '</td><td>' + fmt(c.gross) + '</td></tr>' +
      row(T('تأمينات اجتماعية (حصة الموظف)', 'GOSI (employee)'), -c.gosiEmp) + row(T('قسط سلفة', 'Advance installment'), -c.advDed) +
      row(T('خصومات أخرى', 'Other deductions'), -c.ded) +
      '<tr class="tot"><td>' + T('صافي الراتب', 'Net pay') + ' (' + esc(c.cur) + ')</td><td>' + fmt(c.net) + '</td></tr></table>' +
      '<p>' + T('تأمينات صاحب العمل (لا تُخصم منك): ', 'Employer GOSI (not deducted from you): ') + fmt(c.gosiEr) + ' · ' + T('رصيد السلفة بعد خصم الشهر: ', 'Advance balance after this month: ') + fmt(Math.max(0, num(e.advBal) - c.advDed)) + '</p>' +
      '<div class="sig"><span>' + T('توقيع الموظف: __________', 'Employee: __________') + '</span><span>' + T('المحاسب: __________', 'Accountant: __________') + '</span></div></div>';
  }

  /* ---------- view ---------- */
  const inp = (id, label, val, type, extra) => '<label>' + label + '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + ' style="width:100%"></label>';
  const grid = inner => '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' + inner + '</div>';
  const card = (title, inner) => '<div class="card"><h3>' + title + '</h3>' + inner + '</div>';
  function view() {
    const curs = currencies(), mixed = curs.length > 1;
    const expSoon = S.emps.filter(e => ['expired', 'urgent', 'soon'].includes(expiryState(e).state));
    const advTotal = r2(S.emps.reduce((a, e) => a + Math.max(0, num(e.advBal)), 0));
    let h = card(T('👥 الموظفون والموارد البشرية HR', '👥 Employees & HR'),
      '<div class="hint">' + T('كل حاجة في مكان واحد: ارفع أسماء الموظفين من Excel (أو نزّل نموذج جاهز)، احسب الاستحقاقات والتأمينات والسلف، خد القيد جاهز، اعمل سندات قبض/صرف وكشوف رواتب PDF، تابع انتهاء الإقامات (ارفع صورة الإقامة وتتقرأ هنا في متصفحك)، وجهّز ملفات مدد وقوى. البيانات محفوظة في هذا المتصفح فقط ولا تُرسل لأي جهة من هذه الصفحة.', 'One place: import employees from Excel (or download the sample), compute entitlements/GOSI/advances, get ready journal entries, receipt/payment vouchers and payslip PDFs, track iqama expiry (image OCR runs in your browser), and prepare Mudad/Qiwa files. Data stays in this browser only.') + '</div>' +
      grid(inp('hr-period', T('شهر الرواتب', 'Payroll month'), S.period, 'month') +
        '<label>' + T('عملة العرض/القيد', 'Display/journal currency') + '<select id="hr-cur" style="width:100%">' + ['SAR', 'USD', 'EGP'].map(c => '<option' + (S.cur === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></label>' +
        inp('hr-fx-usd', T('سعر الدولار (ريال لكل 1 USD)', 'USD rate (SAR per 1 USD)'), S.fx.USD, 'number', 'step="any" min="0"') +
        inp('hr-fx-egp', T('سعر الجنيه (جنيه لكل 1 ريال) — اكتبه بسعر اليوم', 'EGP rate (EGP per 1 SAR) — enter today\'s rate'), S.fx.EGP, 'number', 'step="any" min="0" placeholder="مثال 13.00"')) +
      '<p><b>' + T('الموظفون: ', 'Employees: ') + S.emps.length + '</b> · ' + T('أرصدة سلف قائمة: ', 'Advance balances: ') + fmt(advTotal) +
      ' · <span style="color:' + (expSoon.length ? '#be123c' : '#15803d') + ';font-weight:800">' + T('إقامات منتهية/قربت تنتهي (≤90 يوم): ', 'Iqamas expired/expiring ≤90d: ') + expSoon.length + '</span></p>' +
      (mixed ? '<div class="hint" style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px">⚠ ' + T('فيه موظفون بعملات مختلفة (' + curs.join('، ') + ')؛ المجاميع والقيد منفصلة لكل عملة ومش مخلوطة.', 'Mixed employee currencies (' + curs.join(', ') + '); totals and journal are separate per currency.') + '</div>' : '') +
      (S.msg ? '<div class="hint" style="background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px;margin-top:8px">' + esc(S.msg) + '</div>' : ''));

    /* Excel */
    h += card(T('📥 رفع الموظفين من Excel', '📥 Import employees from Excel'),
      '<p><button class="btn" id="hr-sample">' + T('⬇ تنزيل نموذج Excel جاهز (Sample)', '⬇ Download Excel sample') + '</button> ' +
      '<button class="btn" id="hr-export">' + T('⬇ تصدير الموظفين الحاليين Excel', '⬇ Export current employees') + '</button></p>' +
      '<label>' + T('ارفع ملف Excel/CSV بعد تعبئة النموذج (الرفع يحدّث الموجود بنفس الهوية/الكود ويضيف الجديد)', 'Upload the filled Excel/CSV (updates by ID/code, adds new)') +
      '<input id="hr-file" type="file" accept=".xlsx,.xls,.csv" style="width:100%"></label>' +
      '<div class="hint">' + T('الأعمدة: ' + COLS.map(c => c[1]).join('، ') + '. الاسم وراتب أكبر من صفر شرط للقبول، والصفوف الناقصة تُتخطى ويتقال عددها.', 'Columns: ' + COLS.map(c => c[2]).join(', ') + '. Name and salary > 0 required; incomplete rows are skipped and counted.') + '</div>');

    /* add employee + table */
    h += card(T('➕ إضافة موظف يدويًا', '➕ Add employee manually'), grid(
      inp('hr-name', T('اسم الموظف *', 'Name *'), '') + inp('hr-idno', T('الهوية/الإقامة', 'ID/Iqama'), '') +
      '<label>' + T('الجنسية', 'Nationality') + '<select id="hr-nat" style="width:100%"><option value="saudi">' + T('سعودي', 'Saudi') + '</option><option value="nonsaudi">' + T('غير سعودي', 'Non-Saudi') + '</option></select></label>' +
      inp('hr-job', T('المسمى', 'Job'), '') + inp('hr-dept', T('القسم/مركز التكلفة', 'Dept/cost center'), '') +
      inp('hr-basic', T('الأساسي *', 'Basic *'), '', 'number', 'min="0" step="any"') + inp('hr-housing', T('بدل السكن', 'Housing'), '', 'number', 'min="0" step="any"') +
      inp('hr-other', T('بدلات أخرى', 'Other'), '', 'number', 'min="0" step="any"') + inp('hr-ded', T('خصومات شهرية', 'Deductions'), '', 'number', 'min="0" step="any"') +
      inp('hr-advbal', T('رصيد سلفة قائم', 'Advance balance'), '', 'number', 'min="0" step="any"') + inp('hr-advinst', T('قسط السلفة الشهري', 'Advance installment'), '', 'number', 'min="0" step="any"') +
      '<label>' + T('العملة', 'Currency') + '<select id="hr-ecur" style="width:100%">' + ['SAR', 'USD', 'EGP'].map(c => '<option>' + c + '</option>').join('') + '</select></label>' +
      inp('hr-bank', T('البنك', 'Bank'), '') + inp('hr-iban', 'IBAN', '') +
      inp('hr-iqama', T('انتهاء الإقامة', 'Iqama expiry'), '', 'date') + inp('hr-contract', T('انتهاء العقد', 'Contract expiry'), '', 'date')) +
      '<p><button class="btn" id="hr-add">' + T('➕ إضافة', '➕ Add') + '</button></p>');

    if (S.emps.length) {
      const q = S.q.toLowerCase();
      const shown = S.emps.map((e, i) => [e, i]).filter(([e]) => !q || (e.name + ' ' + e.idno + ' ' + e.job + ' ' + e.dept).toLowerCase().includes(q));
      const rows = shown.map(([e, i]) => { const c = calcEmp(e), ex = expiryState(e);
        const exTxt = e.iqamaExp ? esc(e.iqamaExp) + (ex.days !== null ? ' (' + (ex.days < 0 ? T('منتهية من ' + (-ex.days) + ' يوم', 'expired ' + (-ex.days) + 'd ago') : T('باقي ' + ex.days + ' يوم', ex.days + 'd left')) + ')' : '') : '—';
        const exCol = ex.state === 'expired' || ex.state === 'urgent' ? '#be123c' : ex.state === 'soon' ? '#b45309' : 'inherit';
        return '<tr><td>' + esc(e.name) + '<br><small>' + esc(e.job || '') + ' · ' + esc(e.dept || '') + '</small></td><td>' + esc(e.idno) + '</td>' +
          '<td>' + (e.nat === 'nonsaudi' ? T('غير سعودي', 'Non-Saudi') : T('سعودي', 'Saudi')) + '</td>' +
          '<td>' + fmt(c.gross) + '</td><td>' + fmt(c.gosiEmp) + '</td><td>' + fmt(c.gosiEr) + '</td><td>' + fmt(c.advDed) + ' / ' + fmt(num(e.advBal)) + '</td>' +
          '<td>' + fmt(c.ded) + '</td><td><b' + (c.net < 0 ? ' style="color:#be123c"' : '') + '>' + fmt(c.net) + (c.net < 0 ? ' ⚠' : '') + '</b> ' + esc(c.cur) + '</td>' +
          '<td style="color:' + exCol + ';font-weight:' + (ex.state === 'ok' || ex.state === 'unknown' ? '400' : '800') + '">' + exTxt + '</td>' +
          '<td><button data-hrslip="' + i + '">' + T('كشف راتب PDF', 'Payslip PDF') + '</button> <button data-hrdel="' + i + '">' + T('حذف', 'Delete') + '</button></td></tr>'; }).join('');
      const totRows = curs.map(cur => { const t = totals(cur);
        const conv = cur !== S.cur ? convert(t.net, cur, S.cur) : null;
        return '<tr><th colspan="3">' + T('الإجمالي ' + cur + ' (' + t.n + ' موظف)', 'Total ' + cur + ' (' + t.n + ')') + '</th><th>' + fmt(t.gross) + '</th><th>' + fmt(t.gosiEmp) + '</th><th>' + fmt(t.gosiEr) + '</th><th>' + fmt(t.advDed) + '</th><th>' + fmt(t.ded) + '</th><th>' + fmt(t.net) + ' ' + cur +
          (conv !== null ? '<br><small>= ' + fmt(conv) + ' ' + S.cur + '</small>' : cur !== S.cur ? '<br><small>' + T('(اكتب سعر الصرف للتحويل)', '(enter FX rate to convert)') + '</small>' : '') +
          '</th><th colspan="2">' + T('تكلفة صاحب العمل: ', 'Employer cost: ') + fmt(t.cost) + '</th></tr>'; }).join('');
      h += card(T('💼 مسير الرواتب والاستحقاقات — ' + S.period, '💼 Payroll & entitlements — ' + S.period),
        '<label>' + T('🔍 بحث بالاسم/الهوية/القسم (اكتب وتظهر النتيجة)', '🔍 Search name/ID/department') + '<input id="hr-q" type="search" value="' + esc(S.q) + '" style="width:100%"></label>' +
        '<div style="overflow:auto;margin-top:8px"><table class="t"><tr>' +
        (en() ? ['Employee', 'ID/Iqama', 'Nationality', 'Gross', 'GOSI employee', 'GOSI employer', 'Advance ded./balance', 'Deductions', 'Net', 'Iqama expiry', '']
          : ['الموظف', 'الهوية/الإقامة', 'الجنسية', 'الإجمالي', 'تأمينات الموظف', 'تأمينات صاحب العمل', 'قسط سلفة/الرصيد', 'خصومات', 'الصافي', 'انتهاء الإقامة', '']).map(x => '<th>' + x + '</th>').join('') +
        '</tr>' + rows + totRows + '</table></div>' +
        '<div class="hint">' + T('التأمينات محسوبة بنفس نسب/سقف صفحة «الرواتب وGOSI وWPS» (عدّلها هناك). قسط السلفة لا يتجاوز رصيدها أبدًا. الصافي السالب ⚠ لا يُرفع لمدد.', 'GOSI uses the rates/cap from the Payroll/GOSI/WPS page. Advance installment never exceeds its balance. Negative net ⚠ must not go to Mudad.') + '</div>' +
        '<p><button class="btn" id="hr-apply-adv">' + T('✔ تطبيق خصم أقساط سلف شهر ' + S.period + ' من الأرصدة', '✔ Apply ' + S.period + ' advance installments to balances') + '</button>' +
        (S.applied[S.period] ? ' <b style="color:#15803d">' + T('مطبق بالفعل لهذا الشهر — لن يتكرر.', 'Already applied for this month — will not repeat.') + '</b>' : '') + '</p>');
    }

    /* journal */
    if (S.emps.length) {
      const j = journal();
      const jrows = j.rows.map(x => '<tr><td>' + esc(x.entry) + '</td><td>' + esc(x.acct) + '</td><td>' + (x.dr ? fmt(x.dr) : '') + '</td><td>' + (x.cr ? fmt(x.cr) : '') + '</td><td>' + esc(x.note) + '</td></tr>').join('');
      h += card(T('🧾 القيد الجاهز — رواتب ' + S.period + ' (' + j.cur + ')', '🧾 Prepared journal — payroll ' + S.period + ' (' + j.cur + ')'),
        '<div class="hint">' + T('أسماء الحسابات قابلة للتعديل تحت الجدول عشان تطابق دليلك (حط الكود قبل الاسم لو تحب). القيد مسودة للترحيل في برنامجك، مش بيترحل لوحده.', 'Account names are editable below to match your chart (prefix codes if you like). Draft only — nothing posts automatically.') + '</div>' +
        '<div style="overflow:auto"><table class="t"><tr><th>' + T('القيد', 'Entry') + '</th><th>' + T('الحساب', 'Account') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th><th>' + T('البيان', 'Note') + '</th></tr>' + jrows +
        '<tr><th colspan="2">' + T('قيد الاستحقاق: مدين = دائن', 'Accrual entry: debit = credit') + '</th><th>' + fmt(j.dr) + '</th><th>' + fmt(j.cr) + '</th><th>' + (j.balanced ? '✅ ' + T('متوازن', 'Balanced') : '⚠') + '</th></tr></table></div>' +
        grid(Object.keys(S.acct).map(k => inp('hr-acct-' + k, k, S.acct[k])).join('')) +
        '<p><button class="btn" id="hr-journal-xlsx">' + T('⬇ تنزيل القيود Excel', '⬇ Download journal Excel') + '</button></p>');
    }

    /* advances + vouchers */
    const empOpts = S.emps.map((e, i) => '<option value="' + i + '">' + esc(e.name) + ' — ' + T('سلفة', 'advance') + ' ' + fmt(num(e.advBal)) + '</option>').join('');
    h += card(T('💸 السلف وسندات القبض/الصرف', '💸 Advances & receipt/payment vouchers'),
      grid('<label>' + T('الموظف', 'Employee') + '<select id="hr-adv-emp" style="width:100%">' + empOpts + '</select></label>' +
        inp('hr-adv-amt', T('مبلغ سلفة جديدة', 'New advance amount'), '', 'number', 'min="0" step="any"') +
        inp('hr-adv-inst', T('قسطها الشهري', 'Monthly installment'), '', 'number', 'min="0" step="any"')) +
      '<p><button class="btn" id="hr-adv-add">' + T('➕ صرف سلفة + سند صرف PDF', '➕ Grant advance + payment voucher PDF') + '</button></p>' +
      '<hr>' + grid(
        '<label>' + T('نوع السند', 'Voucher type') + '<select id="hr-v-type" style="width:100%"><option value="receipt">' + T('سند قبض', 'Receipt') + '</option><option value="payment">' + T('سند صرف', 'Payment') + '</option></select></label>' +
        inp('hr-v-person', T('من / إلى (الاسم)', 'From / to (name)'), '') +
        inp('hr-v-amt', T('المبلغ', 'Amount'), '', 'number', 'min="0" step="any"') +
        '<label>' + T('العملة', 'Currency') + '<select id="hr-v-cur" style="width:100%">' + ['SAR', 'USD', 'EGP'].map(c => '<option>' + c + '</option>').join('') + '</select></label>' +
        inp('hr-v-purpose', T('وذلك عن', 'For'), '') +
        '<label>' + T('طريقة الدفع', 'Method') + '<select id="hr-v-method" style="width:100%"><option>' + T('تحويل بنكي', 'Bank transfer') + '</option><option>' + T('نقدًا', 'Cash') + '</option><option>' + T('شيك', 'Cheque') + '</option></select></label>' +
        inp('hr-v-date', T('التاريخ', 'Date'), today(), 'date')) +
      '<p><button class="btn" id="hr-v-make">' + T('🧾 إصدار السند PDF', '🧾 Issue voucher PDF') + '</button></p>' +
      (S.vouchers.length ? '<div style="overflow:auto"><table class="t"><tr><th>' + T('رقم', 'No.') + '</th><th>' + T('النوع', 'Type') + '</th><th>' + T('التاريخ', 'Date') + '</th><th>' + T('الاسم', 'Name') + '</th><th>' + T('المبلغ', 'Amount') + '</th><th>' + T('البيان', 'Purpose') + '</th><th></th></tr>' +
        S.vouchers.slice().reverse().map(v => '<tr><td>' + esc(v.no) + '</td><td>' + (v.type === 'receipt' ? T('قبض', 'Receipt') : T('صرف', 'Payment')) + '</td><td>' + esc(v.date) + '</td><td>' + esc(v.person) + '</td><td>' + fmt(v.amount) + ' ' + esc(v.cur) + '</td><td>' + esc(v.purpose) + '</td><td><button data-hrv="' + esc(v.no) + '">PDF</button></td></tr>').join('') + '</table></div>' : ''));

    /* iqama OCR */
    h += card(T('🪪 الإقامات — قراءة الصورة وتواريخ الانتهاء', '🪪 Iqamas — image OCR & expiry dates'),
      '<div class="hint">' + T('ارفع صورة الإقامة وهنقرأ رقمها وتاريخ انتهائها هنا داخل متصفحك (الصورة مش بتتبعت لأي خادم؛ مكتبة القراءة بس اللي بتنزل). النتيجة للمراجعة: راجعها وعدّلها قبل ما تحفظها على الموظف — القراءة الآلية ممكن تغلط في رقم.', 'Upload the iqama image; number/expiry are read inside your browser (image is not sent to any server; only the OCR library downloads). Review and correct before saving — OCR can misread a digit.') + '</div>' +
      grid('<label>' + T('صورة الإقامة', 'Iqama image') + '<input id="hr-ocr-file" type="file" accept="image/*" style="width:100%"></label>' +
        '<label>' + T('احفظها على موظف', 'Save to employee') + '<select id="hr-ocr-emp" style="width:100%">' + empOpts + '</select></label>' +
        inp('hr-ocr-idno', T('رقم الإقامة المقروء', 'Iqama no. read'), S.ocr ? S.ocr.idno : '') +
        inp('hr-ocr-exp', T('تاريخ الانتهاء المقروء', 'Expiry read'), S.ocr ? S.ocr.expiry : '', 'date')) +
      '<p><button class="btn" id="hr-ocr-run">' + T('🔎 اقرأ الصورة', '🔎 Read image') + '</button> ' +
      '<button class="btn" id="hr-ocr-save">' + T('✔ اعتماد وحفظ على الموظف', '✔ Confirm & save to employee') + '</button> <span id="hr-ocr-status"></span></p>' +
      (S.ocr && S.ocr.hijriDates && S.ocr.hijriDates.length ? '<div class="hint">⚠ ' + T('لقينا تواريخ هجرية في الصورة (' + S.ocr.hijriDates.join('، ') + ')؛ تاريخ الانتهاء المعتمد هنا ميلادي — لو الإقامة هجرية بس حوّله واكتبه يدويًا.', 'Hijri dates found (' + S.ocr.hijriDates.join(', ') + '); convert manually if the iqama is Hijri-only.') + '</div>' : '') +
      (expSoon.length ? '<div style="overflow:auto"><table class="t"><tr><th>' + T('الموظف', 'Employee') + '</th><th>' + T('الإقامة', 'Iqama') + '</th><th>' + T('الانتهاء', 'Expiry') + '</th><th>' + T('الحالة', 'Status') + '</th></tr>' +
        expSoon.slice().sort((a, b) => String(a.iqamaExp).localeCompare(String(b.iqamaExp))).map(e => { const ex = expiryState(e);
          return '<tr><td>' + esc(e.name) + '</td><td>' + esc(e.idno) + '</td><td>' + esc(e.iqamaExp) + '</td><td style="font-weight:800;color:' + (ex.state === 'soon' ? '#b45309' : '#be123c') + '">' +
            (ex.days < 0 ? T('منتهية من ' + (-ex.days) + ' يوم — جدّد فورًا', 'Expired ' + (-ex.days) + 'd ago — renew now') : T('باقي ' + ex.days + ' يوم', ex.days + ' days left')) + '</td></tr>'; }).join('') + '</table></div>'
        : '<p>✅ ' + T('مفيش إقامات منتهية أو قربت تنتهي خلال 90 يوم (حسب التواريخ المسجلة).', 'No iqamas expired or expiring within 90 days (per recorded dates).') + '</p>'));

    /* Mudad / Qiwa / GOSI */
    h += card(T('🏛 مدد وقوى والتأمينات — ملفات جاهزة وروابط رسمية', '🏛 Mudad, Qiwa & GOSI — ready files & official links'),
      '<div class="hint">' + T('الربط المباشر بمدد/قوى بيتم بحساب المنشأة ونفاذ، ومفيش API عام يسمح للأداة ترفع نيابة عنك؛ فالأداة تجهّز لك الملف من نفس أرقام المسير وانت ترفعه. عقد موثّق في قوى أولًا، وبياناته بتظهر في مدد، وملف الأجور يترفع شهريًا في مدد، واشتراكات التأمينات من GOSI.', 'Direct Mudad/Qiwa access needs the establishment account/Nafath; no public API lets this tool upload for you, so it prepares the file from the same payroll figures for you to upload. Document contracts in Qiwa first, wage file monthly in Mudad, contributions via GOSI.') + '</div>' +
      '<p><button class="btn" id="hr-mudad">' + T('⬇ ملف رواتب مدد/WPS (Excel)', '⬇ Mudad/WPS salary file (Excel)') + '</button> ' +
      '<button class="btn" id="hr-qiwa">' + T('⬇ ملف بيانات عقود قوى (Excel)', '⬇ Qiwa contract data file (Excel)') + '</button></p>' +
      '<p>🔗 <a href="https://qiwa.sa" target="_blank" rel="noopener">' + T('منصة قوى — عقود العمل ورخص العمل', 'Qiwa — contracts & work permits') + '</a> · ' +
      '<a href="https://mudad.com.sa" target="_blank" rel="noopener">' + T('منصة مدد — حماية الأجور', 'Mudad — wage protection') + '</a> · ' +
      '<a href="https://www.gosi.gov.sa" target="_blank" rel="noopener">' + T('التأمينات الاجتماعية GOSI', 'GOSI') + '</a></p>' +
      '<div class="hint">' + T('ملف مدد هنا ملخص بأعمدة واضحة للمراجعة والرفع حسب قالب منصتك/بنكك — راجع الآيبان والصافي قبل الرفع، خصوصًا أول مرة.', 'The Mudad file is a clear-column summary to adapt to your platform/bank template — check IBANs and net pay before uploading, especially the first time.') + '</div>');

    /* currencies + tax by country */
    const tc = taxCalc(S.tax.country, S.tax.kind, S.tax.amount, S.tax.rate);
    h += card(T('💱 العملات وضرائب كل دولة (ريال/دولار/جنيه)', '💱 Currencies & tax by country (SAR/USD/EGP)'),
      '<div class="hint">' + T('سعر الدولار مقابل الريال شبه ثابت (3.75) وقابل للتعديل؛ سعر الجنيه بيتحرك فاكتبه بسعر يوم التعامل. التحويل للعرض والمقارنة، والقيد يفضل بعملة التعامل الأصلية.', 'USD/SAR is near-fixed (3.75, editable); EGP moves, so enter the transaction-day rate. Conversion is for display; journal stays in transaction currency.') + '</div>' +
      Object.keys(TAX).map(cc => { const c = TAX[cc];
        return '<h4>' + T(c.name[0], c.name[1]) + ' — ' + c.cur + (c.vat ? ' · ' + T('قيمة مضافة ', 'VAT ') + c.vat + '%' : '') + '</h4><ul>' +
          c.notes.map(n => '<li>' + T(n[0], n[1]) + '</li>').join('') + '</ul>'; }).join('') +
      '<h4>' + T('حاسبة استقطاع/خصم تحت حساب الضريبة', 'Withholding calculator') + '</h4>' + grid(
        '<label>' + T('الدولة', 'Country') + '<select id="hr-tax-country" style="width:100%">' + Object.keys(TAX).map(cc => '<option value="' + cc + '"' + (S.tax.country === cc ? ' selected' : '') + '>' + T(TAX[cc].name[0], TAX[cc].name[1]) + '</option>').join('') + '</select></label>' +
        '<label>' + T('نوع التعامل', 'Transaction type') + '<select id="hr-tax-kind" style="width:100%">' + TAX[S.tax.country].kinds.map(k => '<option value="' + k[0] + '"' + (S.tax.kind === k[0] ? ' selected' : '') + '>' + T(k[1], k[2]) + ' — ' + k[3] + '%</option>').join('') + '</select></label>' +
        inp('hr-tax-amt', T('المبلغ قبل القيمة المضافة', 'Amount before VAT'), S.tax.amount, 'number', 'min="0" step="any"') +
        inp('hr-tax-rate', T('نسبة الاستقطاع % (فارغ = الافتراضية)', 'Withholding % (blank = default)'), S.tax.rate, 'number', 'min="0" step="any"')) +
      '<div style="overflow:auto;margin-top:8px"><table class="t"><tr><th>' + T('البند', 'Item') + '</th><th>' + T('المبلغ', 'Amount') + ' (' + tc.cur + ')</th></tr>' +
      '<tr><td>' + T('المقابل قبل الضريبة', 'Consideration before tax') + '</td><td>' + fmt(tc.amount) + '</td></tr>' +
      '<tr><td>' + T('قيمة مضافة ', 'VAT ') + tc.vatRate + '%</td><td>' + fmt(tc.vat) + '</td></tr>' +
      '<tr><td>' + T('استقطاع/خصم تحت حساب الضريبة ', 'Withholding ') + tc.rate + '% — ' + esc(tc.kindLabel) + '</td><td>− ' + fmt(tc.wht) + '</td></tr>' +
      '<tr><th>' + T('الصافي المدفوع للمورد', 'Net payable to supplier') + '</th><th>' + fmt(tc.netPayable) + '</th></tr></table></div>' +
      '<div class="hint">' + T('القيد: مدين مصروف/أصل ' + fmt(tc.amount) + ' + مدين قيمة مضافة مدخلات ' + fmt(tc.vat) + ' / دائن ضريبة مستقطعة مستحقة ' + fmt(tc.wht) + ' + دائن مورد/بنك ' + fmt(tc.netPayable) + ' (' + tc.cur + '). النسب إرشادية قابلة للتعديل — تأكد من النسبة السارية وحالة الطرف التاني (مقيم/غير مقيم، اتفاقية، إعفاء) قبل الخصم والتوريد.', 'Entry: Dr expense/asset ' + fmt(tc.amount) + ' + Dr input VAT ' + fmt(tc.vat) + ' / Cr withholding payable ' + fmt(tc.wht) + ' + Cr supplier/bank ' + fmt(tc.netPayable) + ' (' + tc.cur + '). Rates are editable guidance — verify current rate and counterparty status before withholding.') + '</div>');

    h += '<div class="card"><button id="hr-clear">' + T('🗑 مسح بيانات HR من هذا المتصفح', '🗑 Clear HR data from this browser') + '</button></div>';
    return h;
  }

  /* ---------- bind ---------- */
  function bind() {
    const on = (id, ev, fn) => { const e = $(id); if (e) e[ev] = fn; };
    on('hr-period', 'onchange', e => { S.period = e.target.value || S.period; rerender(); });
    on('hr-cur', 'onchange', e => { S.cur = e.target.value; try { localStorage.setItem('rh_currency', S.cur); } catch (x) {} rerender(); });
    on('hr-fx-usd', 'onchange', e => { S.fx.USD = e.target.value; rerender(); });
    on('hr-fx-egp', 'onchange', e => { S.fx.EGP = e.target.value; rerender(); });
    on('hr-q', 'oninput', e => { S.q = e.target.value; const pos = e.target.selectionStart; save(); if (window.__render) window.__render();
      const nq = $('hr-q'); if (nq) { nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (x) {} } });
    on('hr-sample', 'onclick', () => downloadXLSX('نموذج-موظفين-HR.xlsx', sampleRows(), 'الموظفون'));
    on('hr-export', 'onclick', () => downloadXLSX('موظفين-HR.xlsx', empRows(), 'الموظفون'));
    on('hr-mudad', 'onclick', () => { const miss = S.emps.filter(e => !e.iban).length;
      if (miss) toast('⚠ ' + T(miss + ' موظف بدون IBAN في ملف مدد.', miss + ' employee(s) without IBAN.'));
      downloadXLSX('ملف-رواتب-مدد-' + S.period + '.xlsx', mudadRows(), 'Mudad'); });
    on('hr-qiwa', 'onclick', () => downloadXLSX('بيانات-عقود-قوى.xlsx', qiwaRows(), 'Qiwa'));
    on('hr-journal-xlsx', 'onclick', () => downloadXLSX('قيود-رواتب-' + S.period + '.xlsx', journalRows(), 'القيود'));
    Object.keys(S.acct).forEach(k => on('hr-acct-' + k, 'onchange', e => { S.acct[k] = e.target.value; rerender(); }));
    on('hr-file', 'onchange', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const done = rows => { const r = importRows(rows);
        S.msg = r.error === 'no-name-column' ? T('ما لقيناش عمود «اسم الموظف» في الملف؛ نزّل النموذج وعبّيه بنفس الأعمدة.', 'No employee-name column found; use the sample columns.')
          : T('تم الاستيراد: أُضيف ' + r.added + '، حُدّث ' + r.updated + '، تُخطي ' + r.skipped + ' صف ناقص.', 'Imported: ' + r.added + ' added, ' + r.updated + ' updated, ' + r.skipped + ' skipped.');
        rerender(); };
      if (/\.csv$/i.test(f.name)) f.text().then(t => done(parseCSV(t))).catch(() => toast(T('تعذّرت قراءة الملف.', 'Could not read file.')));
      else f.arrayBuffer().then(buf => {
        if (!window.XLSX) { toast(T('مكتبة Excel لسه بتحمّل؛ جرّب تاني بعد ثواني أو ارفع CSV.', 'Excel library still loading; retry or upload CSV.')); return; }
        const wb = XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        done(XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }));
      }).catch(() => toast(T('تعذّرت قراءة ملف Excel.', 'Could not read Excel file.')));
    });
    on('hr-add', 'onclick', () => {
      const g = id => { const e = $(id); return e ? e.value : ''; };
      const e = { code: '', name: g('hr-name').trim(), idno: g('hr-idno').trim(), nat: g('hr-nat'), job: g('hr-job').trim(), dept: g('hr-dept').trim(),
        hire: '', basic: num(g('hr-basic')), housing: num(g('hr-housing')), other: num(g('hr-other')), ded: num(g('hr-ded')),
        advBal: num(g('hr-advbal')), advInst: num(g('hr-advinst')), cur: g('hr-ecur') || 'SAR', bank: g('hr-bank').trim(),
        iban: g('hr-iban').replace(/\s/g, '').toUpperCase(), iqamaExp: g('hr-iqama'), contractExp: g('hr-contract'), phone: '' };
      if (!e.name || (e.basic + e.housing + e.other) <= 0) { toast(T('اكتب اسم الموظف وراتبًا أكبر من صفر.', 'Enter a name and salary above zero.')); return; }
      if (e.idno && S.emps.some(x => x.idno === e.idno)) { toast('⚠ ' + T('رقم الهوية/الإقامة ده موجود لموظف تاني؛ ما أضفناش تكرار.', 'This ID already exists; duplicate not added.')); return; }
      S.emps.push(e); S.msg = T('أُضيف الموظف «' + e.name + '».', 'Added "' + e.name + '".'); rerender();
    });
    document.querySelectorAll('[data-hrdel]').forEach(b => b.onclick = () => { S.emps.splice(+b.dataset.hrdel, 1); rerender(); });
    document.querySelectorAll('[data-hrslip]').forEach(b => b.onclick = () => { const e = S.emps[+b.dataset.hrslip];
      if (e) printDoc(T('كشف راتب ', 'Payslip ') + e.name + ' ' + S.period, payslipHTML(e)); });
    on('hr-apply-adv', 'onclick', () => {
      if (S.applied[S.period]) { toast(T('أقساط شهر ' + S.period + ' مطبقة بالفعل؛ مش هنخصم مرتين.', 'Already applied for ' + S.period + '.')); return; }
      let total = 0; S.emps.forEach(e => { const d = calcEmp(e).advDed; e.advBal = r2(Math.max(0, num(e.advBal) - d)); total = r2(total + d); });
      S.applied[S.period] = { at: today(), total };
      S.msg = T('طُبق خصم أقساط سلف ' + S.period + ' بإجمالي ' + fmt(total) + ' من أرصدة السلف.', 'Applied ' + S.period + ' advance installments totaling ' + fmt(total) + '.');
      rerender();
    });
    const nextNo = type => (type === 'receipt' ? 'RV-' : 'PV-') + String(S.vouchers.filter(v => v.type === type).length + 1).padStart(4, '0');
    on('hr-adv-add', 'onclick', () => {
      const i = +($('hr-adv-emp') || {}).value, amt = num(($('hr-adv-amt') || {}).value), inst = num(($('hr-adv-inst') || {}).value);
      const e = S.emps[i];
      if (!e || amt <= 0) { toast(T('اختر موظفًا ومبلغ سلفة أكبر من صفر.', 'Pick an employee and an amount above zero.')); return; }
      e.advBal = r2(num(e.advBal) + amt); if (inst > 0) e.advInst = inst;
      const v = { no: nextNo('payment'), type: 'payment', date: today(), person: e.name, amount: amt, cur: e.cur || 'SAR',
        purpose: T('سلفة موظف — قسط شهري ' + fmt(e.advInst) + '، الرصيد بعد الصرف ' + fmt(e.advBal), 'Employee advance — installment ' + fmt(e.advInst) + ', balance ' + fmt(e.advBal)),
        method: T('تحويل بنكي', 'Bank transfer') };
      S.vouchers.push(v); S.advTx.push({ date: v.date, name: e.name, amount: amt, inst: e.advInst });
      save(); printDoc(T('سند صرف ', 'Payment voucher ') + v.no, voucherHTML(v)); rerender();
    });
    on('hr-v-make', 'onclick', () => {
      const g = id => { const e = $(id); return e ? e.value : ''; };
      const v = { no: nextNo(g('hr-v-type')), type: g('hr-v-type'), date: g('hr-v-date') || today(), person: g('hr-v-person').trim(),
        amount: num(g('hr-v-amt')), cur: g('hr-v-cur') || 'SAR', purpose: g('hr-v-purpose').trim(), method: g('hr-v-method') };
      if (!v.person || v.amount <= 0) { toast(T('اكتب الاسم ومبلغًا أكبر من صفر.', 'Enter a name and amount above zero.')); return; }
      S.vouchers.push(v); save(); printDoc((v.type === 'receipt' ? T('سند قبض ', 'Receipt ') : T('سند صرف ', 'Payment ')) + v.no, voucherHTML(v)); rerender();
    });
    document.querySelectorAll('[data-hrv]').forEach(b => b.onclick = () => { const v = S.vouchers.find(x => x.no === b.dataset.hrv);
      if (v) printDoc(T('سند ', 'Voucher ') + v.no, voucherHTML(v)); });
    on('hr-ocr-run', 'onclick', () => {
      const f = $('hr-ocr-file') && $('hr-ocr-file').files[0];
      const st = $('hr-ocr-status');
      if (!f) { toast(T('اختر صورة الإقامة الأول.', 'Choose the iqama image first.')); return; }
      if (st) st.textContent = T('⏳ بنقرأ الصورة… أول مرة ممكن تاخد وقت على ما مكتبة القراءة تنزل.', '⏳ Reading… first run downloads the OCR library.');
      const run = () => window.Tesseract.recognize(f, 'ara+eng').then(({ data }) => {
        S.ocr = parseIqamaText(data.text); save();
        if (st) st.textContent = '';
        S.msg = S.ocr.idno || S.ocr.expiry
          ? T('اتقرأت الإقامة: رقم ' + (S.ocr.idno || '؟') + '، انتهاء ' + (S.ocr.expiry || '؟') + ' — راجع الرقم والتاريخ تحت وعدّلهم لو غلط، وبعدين «اعتماد وحفظ».', 'Read: ID ' + (S.ocr.idno || '?') + ', expiry ' + (S.ocr.expiry || '?') + ' — review below, then confirm & save.')
          : T('ما قدرناش نقرأ رقم/تاريخ واضح من الصورة؛ جرّب صورة أوضح وإضاءة أحسن، أو اكتبهم يدويًا تحت.', 'Could not read a clear number/date; try a clearer image or type them below.');
        rerender();
      }).catch(() => { if (st) st.textContent = ''; toast(T('قراءة الصورة فشلت (نت/مكتبة)؛ اكتب الرقم والتاريخ يدويًا تحت واحفظ.', 'OCR failed (network/library); type number/date below and save.')); });
      if (window.Tesseract) run();
      else { const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = run; s.onerror = () => { if (st) st.textContent = ''; toast(T('مكتبة القراءة ما نزلتش؛ اكتب الرقم والتاريخ يدويًا.', 'OCR library failed to load; enter manually.')); };
        document.head.appendChild(s); }
    });
    on('hr-ocr-save', 'onclick', () => {
      const i = +($('hr-ocr-emp') || {}).value, e = S.emps[i];
      const idno = (($('hr-ocr-idno') || {}).value || '').trim(), exp = (($('hr-ocr-exp') || {}).value || '').trim();
      if (!e) { toast(T('أضف/ارفع موظفًا الأول عشان نحفظ عليه.', 'Add/import an employee first.')); return; }
      if (!idno && !exp) { toast(T('مفيش رقم ولا تاريخ للحفظ.', 'Nothing to save.')); return; }
      if (idno) e.idno = idno; if (exp) e.iqamaExp = exp;
      S.msg = T('اتحفظت إقامة «' + e.name + '»: ' + (e.idno || '') + ' تنتهي ' + (e.iqamaExp || '؟') + '.', 'Saved iqama for "' + e.name + '".');
      rerender();
    });
    on('hr-tax-country', 'onchange', e => { S.tax.country = e.target.value; S.tax.kind = TAX[S.tax.country].kinds[0][0]; S.tax.rate = ''; rerender(); });
    on('hr-tax-kind', 'onchange', e => { S.tax.kind = e.target.value; S.tax.rate = ''; rerender(); });
    on('hr-tax-amt', 'onchange', e => { S.tax.amount = e.target.value; rerender(); });
    on('hr-tax-rate', 'onchange', e => { S.tax.rate = e.target.value; rerender(); });
    on('hr-clear', 'onclick', () => { if (window.confirm && !confirm(T('مسح كل بيانات HR من هذا المتصفح؟', 'Clear all HR data from this browser?'))) return;
      S = DEF(); try { localStorage.removeItem(LS); } catch (e) {} rerender(); });
  }

  window.__HR = { state: S, calcEmp, totals, journal, importRows, parseCSV, parseIqamaText, expiryState, daysLeft,
    taxCalc, convert, sampleRows, mudadRows, qiwaRows, journalRows, TAX, COLS,
    _set: s => { S = Object.assign(DEF(), s); window.__HR.state = S; } };
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  if (!E.tabs.some(t => t[0] === 'hr')) E.tabs.push(['hr', T('👥 الموظفون وHR', '👥 Employees & HR')]);
  E.views.hr = view; E.binds.hr = bind;
  if (E.menu && !E.menu.some(m => m[0] === 'hr')) {
    const i = E.menu.findIndex(m => m[0] === 'staff');
    E.menu.splice(i < 0 ? E.menu.length : i + 1, 0, ['hr', '👥 الموظفون والموارد البشرية HR', '👥 Employees & HR']);
  }
})();
