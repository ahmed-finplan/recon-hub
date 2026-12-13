/* payroll-ui.js - basic payroll / GOSI / WPS summary tool (Arabic, memory only: salaries are never stored) */
(function () {
  'use strict';
  const H = () => window.__H || {}, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const esc = s => H().esc ? H().esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => H().fmt ? H().fmt(n) : (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  const $ = id => document.getElementById(id);
  // Default GOSI rates (configurable below - verify against current GOSI rules for your case):
  // Saudi: employee 9.75% (9% pension + 0.75% SANED), employer 11.75% (9% + 0.75% SANED + 2% occupational hazards).
  // Non-Saudi: employee 0%, employer 2% (occupational hazards only). Contributory wage = basic + housing, capped (default 45,000; 0 = no cap).
  const D = {
    period: '', cap: 45000,
    rates: { saEmp: 9.75, saEr: 11.75, nsEmp: 0, nsEr: 2 },
    draft: { name: '', idno: '', nat: 'saudi', basic: '', housing: '', other: '', ded: '', bank: '', iban: '' },
    emps: []
  };
  const BANKS = ['الراجحي', 'الأهلي السعودي SNB', 'الرياض', 'الإنماء', 'البلاد', 'الجزيرة', 'العربي الوطني', 'السعودي الفرنسي', 'ساب SABB', 'الاستثمار السعودي', 'الخليج الدولي', 'STC Bank', 'أخرى'];
  function calc(e, rates, cap) {
    rates = rates || D.rates; cap = cap === undefined ? D.cap : cap;
    const basic = Math.max(0, +e.basic || 0), housing = Math.max(0, +e.housing || 0),
      other = Math.max(0, +e.other || 0), ded = Math.max(0, +e.ded || 0);
    const gross = r2(basic + housing + other);
    /* Cap: >0 caps the contributory wage, 0 = explicitly no cap. A negative
       or non-numeric cap is INVALID (flagged in warnings) - never silently
       treated as "no cap". The default value stays as configured in D.cap;
       it is editable and must be verified against current GOSI rules. */
    const capNum = +cap, capInvalid = !isFinite(capNum) || capNum < 0;
    const uncapped = r2(basic + housing);
    let base = uncapped; if (!capInvalid && capNum > 0) base = Math.min(base, capNum);
    const saudi = e.nat !== 'nonsaudi';
    const empRate = saudi ? +rates.saEmp || 0 : +rates.nsEmp || 0;
    const erRate = saudi ? +rates.saEr || 0 : +rates.nsEr || 0;
    const gosiEmp = r2(base * empRate / 100), gosiEr = r2(base * erRate / 100);
    const net = r2(gross - gosiEmp - ded);
    return { basic, housing, other, ded, gross, base: r2(base), uncapped, capped: !capInvalid && capNum > 0 && uncapped > capNum, cap: capInvalid ? cap : capNum, capInvalid, empRate, erRate, gosiEmp, gosiEr, net, cost: r2(gross + gosiEr) };
  }
  // Explicit warnings, never silent: negative net, rates over 100%, duplicate
  // IBAN / ID (same bank account or person paid twice is a classic error).
  const normIban = v => String(v || '').replace(/\s/g, '').toUpperCase();
  const normId = v => String(v || '').replace(/[\s-]/g, '').toUpperCase();
  function warnings(emps, rates, cap) {
    emps = emps || D.emps; rates = rates || D.rates; cap = cap === undefined ? D.cap : cap; const w = [];
    [['saEmp','سعودي موظف','Saudi employee'],['saEr','سعودي صاحب عمل','Saudi employer'],['nsEmp','غير سعودي موظف','Non-Saudi employee'],['nsEr','غير سعودي صاحب عمل','Non-Saudi employer']].forEach(x => {
      const v = +rates[x[0]]; if (!isFinite(v) || v < 0 || v > 100) w.push({ kind: 'rate', msg: T('نسبة GOSI (' + x[1] + ') = ' + rates[x[0]] + '% خارج 0–100%؛ راجعها قبل الاعتماد.', 'GOSI rate (' + x[2] + ') = ' + rates[x[0]] + '% is outside 0-100%; check before relying on it.') });
    });
    const capNum = +cap;
    if (!isFinite(capNum) || capNum < 0) w.push({ kind: 'cap-invalid', msg: T('سقف أجر الاشتراك (' + cap + ') غير صالح (سالب أو غير رقمي)؛ الحساب الحالي من غير سقف ومش معتمد. اكتب سقفًا موجبًا أو 0 لو قصدك فعلًا بدون سقف، وتأكد من الحد الساري من التأمينات الاجتماعية.', 'Contributory cap (' + cap + ') is invalid; current figures are uncapped and not reliable. Enter a positive cap, or 0 only if you really mean no cap, and verify the current GOSI limit.') });
    else if (capNum === 0) w.push({ kind: 'cap-none', msg: T('سقف أجر الاشتراك = 0 يعني بدون سقف: الاشتراك محسوب على الأساسي+السكن كاملًا مهما كبر. لو ده مش قصدك اكتب السقف، وتأكد من الحد الساري من التأمينات الاجتماعية قبل الاعتماد.', 'Cap = 0 means no cap: contributions use full basic+housing however large. Verify the current GOSI limit before relying on this.') });
    emps.forEach(e => { const c = calc(e, rates, cap);
      if (c.capped) w.push({ kind: 'capped', name: e.name, uncapped: c.uncapped, base: c.base,
        msg: T('طُبق سقف أجر الاشتراك على «' + e.name + '»: الأساسي+السكن ' + fmt(c.uncapped) + ' أكبر من السقف ' + fmt(c.cap) + '، فالاشتراك محسوب على ' + fmt(c.base) + ' بس (موظف ' + fmt(c.gosiEmp) + '، صاحب عمل ' + fmt(c.gosiEr) + '). تأكد إن السقف ده هو الحد الساري لحالته.', 'Cap applied for "' + e.name + '": basic+housing ' + fmt(c.uncapped) + ' exceeds cap ' + fmt(c.cap) + ', so contributions use ' + fmt(c.base) + ' only. Verify this is the current limit for their case.') });
      if (c.net < 0) w.push({ kind: 'negative-net', name: e.name, net: c.net,
      msg: T('صافي سالب للموظف «' + e.name + '»: الصافي ' + fmt(c.net) + ' (إجمالي ' + fmt(c.gross) + ' − تأمينات ' + fmt(c.gosiEmp) + ' − خصومات ' + fmt(c.ded) + '). لا يُرفع في WPS كده؛ راجع الخصومات/النسب.', 'Negative net for "' + e.name + '": ' + fmt(c.net) + ' (gross ' + fmt(c.gross) + ' - GOSI ' + fmt(c.gosiEmp) + ' - deductions ' + fmt(c.ded) + '). Do not upload to WPS like this.') }); });
    [['iban', normIban, 'IBAN'], ['idno', normId, T('رقم الهوية/الإقامة', 'ID/Iqama')]].forEach(x => {
      const seen = {}; emps.forEach(e => { const k = x[1](e[x[0]]); if (k) (seen[k] = seen[k] || []).push(e.name); });
      Object.keys(seen).forEach(k => { if (seen[k].length > 1) w.push({ kind: 'dup-' + x[0], value: k, names: seen[k],
        msg: T(x[2] + ' مكرر (' + k + ') عند: ' + seen[k].join('، ') + ' — احتمال دفع مكرر أو خطأ إدخال، راجعه قبل الرفع.', 'Duplicate ' + x[2] + ' (' + k + ') for: ' + seen[k].join(', ') + ' - possible double payment or entry error.') }); });
    });
    return w;
  }
  const totals = () => D.emps.reduce((t, e) => { const c = calc(e); ['gross', 'base', 'gosiEmp', 'gosiEr', 'net', 'cost'].forEach(k => t[k] = r2(t[k] + c[k])); return t; }, { gross: 0, base: 0, gosiEmp: 0, gosiEr: 0, net: 0, cost: 0 });
  const inp = (id, label, val, type, extra) => '<label>' + label + '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + ' style="width:100%"></label>';
  function view() {
    const dr = D.draft, tot = totals();
    let h = '<div class="card"><h3>' + T('💼 الرواتب والتأمينات الاجتماعية GOSI ومسير حماية الأجور WPS', '💼 Payroll, GOSI and WPS summary') + '</h3>' +
      '<div class="hint">' + T('أداة أساسية لحساب صافي الراتب واشتراكات التأمينات الاجتماعية (GOSI) وتجهيز ملخص مسير رواتب (WPS) بصيغة CSV. البيانات في ذاكرة الصفحة فقط ولا تُحفظ. أجر الاشتراك = الأساسي + بدل السكن (بسقف قابل للتعديل). النسب الافتراضية: سعودي موظف 9.75% (معاشات 9% + ساند 0.75%) وصاحب عمل 11.75% (9% + ساند 0.75% + أخطار مهنية 2%)؛ غير سعودي: موظف 0% وصاحب عمل 2% أخطار مهنية فقط. كل النسب قابلة للتعديل — تأكد من النسب السارية لحالتك من التأمينات الاجتماعية قبل الاعتماد (قد تختلف للمشتركين الجدد).', 'Basic net-pay / GOSI calculator and WPS summary CSV. Memory only. Contributory wage = basic + housing (configurable cap). Default rates: Saudi employee 9.75% (9% pension + 0.75% SANED), employer 11.75% (incl. 2% occupational); non-Saudi employee 0%, employer 2%. All rates configurable - verify current GOSI rates.') + '</div>';
    h += '<div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:8px">' +
      inp('pay-period', T('الشهر', 'Month'), D.period, 'month') +
      inp('pay-cap', T('سقف أجر الاشتراك (0 = بدون سقف)', 'Contributory cap (0 = none)'), D.cap, 'number', 'min="0" step="any" data-paycfg="cap"') +
      inp('pay-saEmp', T('سعودي: نسبة الموظف %', 'Saudi employee %'), D.rates.saEmp, 'number', 'min="0" max="100" step="any" data-paycfg="saEmp"') +
      inp('pay-saEr', T('سعودي: نسبة صاحب العمل %', 'Saudi employer %'), D.rates.saEr, 'number', 'min="0" step="any" data-paycfg="saEr"') +
      inp('pay-nsEmp', T('غير سعودي: نسبة الموظف %', 'Non-Saudi employee %'), D.rates.nsEmp, 'number', 'min="0" step="any" data-paycfg="nsEmp"') +
      inp('pay-nsEr', T('غير سعودي: نسبة صاحب العمل %', 'Non-Saudi employer %'), D.rates.nsEr, 'number', 'min="0" step="any" data-paycfg="nsEr"') +
      '</div>' +
      '<div class="hint" style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px;margin-top:8px">⚠ ' + T('تأكد قبل الاعتماد: النسب والسقف اللي فوق قيم قابلة للتعديل ومش تأكيد قانوني؛ راجع النسب وحد أجر الاشتراك الساريين لحالة كل موظف من التأمينات الاجتماعية (قد تختلف للمشتركين الجدد أو فئات معينة). السقف الحالي: ' + (+D.cap > 0 ? fmt(D.cap) : T('بدون سقف (0)', 'none (0)')) + ' — أي موظف أساسيه+سكنه أكبر منه هيتحسب اشتراكه على السقف بس وهيظهر تنبيه باسمه.', 'Verify before relying: the rates and cap above are editable values, not a legal confirmation; check the current GOSI rates and contributory-wage limit for each employee. Current cap: ' + (+D.cap > 0 ? fmt(D.cap) : 'none (0)') + ' - anyone above it is charged on the cap only, with a named warning.') + '</div></div>';
    h += '<div class="card"><h3>' + T('إضافة موظف', 'Add employee') + '</h3><div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' +
      inp('pay-name', T('اسم الموظف *', 'Employee name *'), dr.name) +
      inp('pay-idno', T('رقم الهوية / الإقامة', 'ID / Iqama no.'), dr.idno) +
      '<label>' + T('الجنسية', 'Nationality') + '<select id="pay-nat" style="width:100%"><option value="saudi"' + (dr.nat === 'saudi' ? ' selected' : '') + '>' + T('سعودي', 'Saudi') + '</option><option value="nonsaudi"' + (dr.nat === 'nonsaudi' ? ' selected' : '') + '>' + T('غير سعودي', 'Non-Saudi') + '</option></select></label>' +
      inp('pay-basic', T('الراتب الأساسي *', 'Basic salary *'), dr.basic, 'number', 'min="0" step="any"') +
      inp('pay-housing', T('بدل السكن', 'Housing allowance'), dr.housing, 'number', 'min="0" step="any"') +
      inp('pay-other', T('بدلات أخرى', 'Other allowances'), dr.other, 'number', 'min="0" step="any"') +
      inp('pay-ded', T('خصومات أخرى', 'Other deductions'), dr.ded, 'number', 'min="0" step="any"') +
      '<label>' + T('البنك', 'Bank') + '<select id="pay-bank" style="width:100%"><option value="">—</option>' + BANKS.map(b => '<option value="' + esc(b) + '"' + (dr.bank === b ? ' selected' : '') + '>' + esc(b) + '</option>').join('') + '</select></label>' +
      inp('pay-iban', 'IBAN', dr.iban) +
      '</div><div style="margin-top:8px"><button class="btn" id="pay-add">' + T('➕ إضافة الموظف', '➕ Add employee') + '</button></div></div>';
    const warn0 = warnings(); if (warn0.length) h += '<div class="card" style="border:2px solid #be123c;background:#fff1f2"><h3>⚠ ' + T('تنبيهات رواتب (' + warn0.length + ')', 'Payroll warnings (' + warn0.length + ')') + '</h3>' + warn0.map(x => '<div class="hint" style="font-weight:700">• ' + esc(x.msg) + '</div>').join('') + '</div>';
    if (!D.emps.length) return h + '<div class="card"><p>' + T('لا يوجد موظفون بعد. أضف موظفًا وستظهر الحسابات وملخص WPS هنا.', 'No employees yet.') + '</p></div>';
    const rows = D.emps.map((e, i) => { const c = calc(e); return '<tr><td>' + (i + 1) + '</td><td>' + esc(e.name) + '</td><td>' + esc(e.idno) + '</td><td>' + (e.nat === 'nonsaudi' ? T('غير سعودي', 'Non-Saudi') : T('سعودي', 'Saudi')) + '</td><td>' + fmt(c.basic) + '</td><td>' + fmt(c.housing) + '</td><td>' + fmt(c.other) + '</td><td>' + fmt(c.gross) + '</td><td>' + fmt(c.base) + '</td><td>' + fmt(c.gosiEmp) + ' (' + c.empRate + '%)</td><td>' + fmt(c.ded) + '</td><td><b' + (c.net < 0 ? ' style="color:#be123c"' : '') + '>' + fmt(c.net) + (c.net < 0 ? ' ⚠' : '') + '</b></td><td>' + fmt(c.gosiEr) + ' (' + c.erRate + '%)</td><td>' + fmt(c.cost) + '</td><td>' + esc(e.bank) + '</td><td dir="ltr">' + esc(e.iban) + '</td><td><button data-paydel="' + i + '">' + T('حذف', 'Delete') + '</button></td></tr>'; }).join('');
    h += '<div class="card"><h3>' + T('مسير الرواتب', 'Payroll register') + (D.period ? ' — ' + esc(D.period) : '') + '</h3><div style="overflow:auto"><table class="t"><tr>' +
      (en() ? ['#', 'Employee', 'ID/Iqama', 'Nationality', 'Basic', 'Housing', 'Other allowances', 'Gross', 'GOSI contributory wage', 'Employee GOSI', 'Other deductions', 'Net', 'Employer GOSI', 'Employer cost', 'Bank', 'IBAN', ''] : ['م', 'الموظف', 'الهوية/الإقامة', 'الجنسية', 'الأساسي', 'السكن', 'بدلات أخرى', 'الإجمالي', 'أجر الاشتراك GOSI', 'تأمينات الموظف', 'خصومات أخرى', 'الصافي', 'تأمينات صاحب العمل', 'تكلفة صاحب العمل', 'البنك', 'IBAN', '']).map(x => '<th>' + x + '</th>').join('') +
      '</tr>' + rows +
      '<tr><th colspan="7">' + T('الإجمالي (' + D.emps.length + ' موظف)', 'Total (' + D.emps.length + ' employees)') + '</th><th>' + fmt(tot.gross) + '</th><th>' + fmt(tot.base) + '</th><th>' + fmt(tot.gosiEmp) + '</th><th></th><th>' + fmt(tot.net) + '</th><th>' + fmt(tot.gosiEr) + '</th><th>' + fmt(tot.cost) + '</th><th colspan="3"></th></tr></table></div>' +
      '<div style="margin-top:8px"><button class="btn" id="pay-csv">' + T('⬇ تنزيل ملخص WPS (CSV)', '⬇ Download WPS summary (CSV)') + '</button> <small class="hint">' + T('ملخص للمراجعة والرفع حسب قالب بنكك/منصة حماية الأجور — ليس ملف WPS رسميًا بصيغة بنك محدد. راجع الآيبان والنسب قبل الرفع.', 'A review summary to adapt to your bank/WPS template - not an official bank-format WPS file. Check IBANs and rates before uploading.') + '</small></div></div>';
    return h;
  }
  function saveDraft() {
    const g = id => { const e = $(id); return e ? e.value : ''; };
    D.period = g('pay-period') || D.period;
    D.draft = { name: g('pay-name'), idno: g('pay-idno'), nat: g('pay-nat') || 'saudi', basic: g('pay-basic'), housing: g('pay-housing'), other: g('pay-other'), ded: g('pay-ded'), bank: g('pay-bank'), iban: g('pay-iban').replace(/\s/g, '').toUpperCase() };
  }
  function csv() {
    /* Quote everything AND neutralize spreadsheet formulas: a quoted "=2+2"
       still executes in Excel, so prefix formula-like text with '. Plain
       signed numbers stay numeric. */
    const q = v => { let s = String(v == null ? '' : v); const probe = s.replace(/^[\s\uFEFF]+/, ''); if (/^[=+\-@|%]/.test(probe) && !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(probe.trim())) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [en() ? ['Month', 'Employee', 'ID/Iqama', 'Nationality', 'Bank', 'IBAN', 'Basic', 'Housing', 'Other allowances', 'Gross', 'GOSI contributory wage', 'Employee GOSI', 'Other deductions', 'Net pay', 'Employer GOSI', 'Employer cost'] : ['الشهر', 'اسم الموظف', 'رقم الهوية/الإقامة', 'الجنسية', 'البنك', 'IBAN', 'الأساسي', 'بدل السكن', 'بدلات أخرى', 'الإجمالي', 'أجر اشتراك GOSI', 'تأمينات الموظف', 'خصومات أخرى', 'صافي الراتب', 'تأمينات صاحب العمل', 'تكلفة صاحب العمل']];
    D.emps.forEach(e => { const c = calc(e); rows.push([D.period, e.name, e.idno, e.nat === 'nonsaudi' ? T('غير سعودي', 'Non-Saudi') : T('سعودي', 'Saudi'), e.bank, e.iban, c.basic, c.housing, c.other, c.gross, c.base, c.gosiEmp, c.ded, c.net, c.gosiEr, c.cost]); });
    const t = totals(); rows.push([T('الإجمالي', 'Total'), D.emps.length + T(' موظف', ' employees'), '', '', '', '', '', '', '', t.gross, t.base, t.gosiEmp, '', t.net, t.gosiEr, t.cost]);
    return rows.map(r => r.map(q).join(',')).join('\r\n');
  }
  function bind() {
    ['pay-name', 'pay-idno', 'pay-nat', 'pay-basic', 'pay-housing', 'pay-other', 'pay-ded', 'pay-bank', 'pay-iban', 'pay-period'].forEach(id => { const e = $(id); if (e) { e.oninput = saveDraft; e.onchange = saveDraft; } });
    document.querySelectorAll('[data-paycfg]').forEach(i => { i.onchange = () => { saveDraft(); const v = +i.value; if (!isFinite(v) || v < 0 || (i.dataset.paycfg !== 'cap' && v > 100)) { if (H().toast) H().toast(T('قيمة مرفوضة: النسبة لازم بين 0 و100% والسقف لا يكون سالبًا. رجعت للقيمة السابقة.', 'Rejected: a rate must be 0-100% and the cap cannot be negative. Previous value restored.')); i.value = i.dataset.paycfg === 'cap' ? D.cap : D.rates[i.dataset.paycfg]; return; } if (i.dataset.paycfg === 'cap') D.cap = v; else D.rates[i.dataset.paycfg] = v; if (window.__render) window.__render(); }; });
    const add = $('pay-add');
    if (add) add.onclick = () => {
      saveDraft(); const dr = D.draft;
      if (!String(dr.name).trim() || !(+dr.basic > 0) && !(+dr.housing > 0) && !(+dr.other > 0)) { if (H().toast) H().toast(T('اكتب اسم الموظف وراتبًا أكبر من صفر.', 'Enter a name and a salary above zero.')); return; }
      if ([dr.basic, dr.housing, dr.other, dr.ded].some(x => +x < 0)) { if (H().toast) H().toast(T('المبالغ لا تكون سالبة.', 'Amounts cannot be negative.')); return; }
      const newEmp = { name: String(dr.name).trim(), idno: String(dr.idno).trim(), nat: dr.nat, basic: +dr.basic || 0, housing: +dr.housing || 0, other: +dr.other || 0, ded: +dr.ded || 0, bank: dr.bank, iban: dr.iban };
      D.emps.push(newEmp);
      const wNew = warnings().filter(x => x.kind !== 'rate');
      if (wNew.length && H().toast) H().toast('⚠ ' + wNew.map(x => x.msg).join(' '));
      D.draft = { name: '', idno: '', nat: dr.nat, basic: '', housing: '', other: '', ded: '', bank: dr.bank, iban: '' };
      if (window.__render) window.__render();
    };
    document.querySelectorAll('[data-paydel]').forEach(b => b.onclick = () => { saveDraft(); D.emps.splice(+b.dataset.paydel, 1); if (window.__render) window.__render(); });
    const dl = $('pay-csv');
    if (dl) dl.onclick = () => {
      saveDraft();
      const wDl = warnings(); if (wDl.length && H().toast) H().toast('⚠ ' + T('فيه ' + wDl.length + ' تنبيه رواتب (صافي سالب/تكرار/نسبة) ظاهر في الصفحة؛ الملف نزل للمراجعة بس راجعه قبل الرفع.', wDl.length + ' payroll warning(s) shown on the page; file downloaded for review, check before uploading.'));
      const miss = D.emps.filter(e => !e.iban).length;
      if (miss && H().toast) H().toast(T('تنبيه: ' + miss + ' موظف بدون IBAN في ملخص WPS.', 'Warning: ' + miss + ' employee(s) without IBAN.'));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + csv()], { type: 'text/csv' }));
      a.download = 'wps-summary' + (D.period ? '-' + D.period : '') + '.csv';
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
  }
  window.__PAYROLL = { calc, csv, state: D, warnings, totals };
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  if (!E.tabs.some(t => t[0] === 'payroll')) E.tabs.push(['payroll', T('💼 الرواتب وGOSI وWPS', '💼 Payroll, GOSI & WPS')]);
  E.views.payroll = view; E.binds.payroll = bind;
  if (E.menu && !E.menu.some(m => m[0] === 'payroll')) {
    const i = E.menu.findIndex(m => m[0] === 'staff');
    E.menu.splice(i < 0 ? E.menu.length : i + 1, 0, ['payroll', '💼 الرواتب والتأمينات GOSI وWPS', '💼 Payroll, GOSI & WPS']);
  }
})();
