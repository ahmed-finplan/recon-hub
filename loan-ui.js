/* loan-ui.js - Loans tool: amortization, pro-forma BS/IS/analysis with vs without loan, DSCR, sensitivity.
   Plain-Arabic decision report: where money comes from, where it goes, can the business repay. */
(function () {
  'use strict';
  const r2 = x => Math.round((+x || 0) * 100) / 100;
  const clamp = (v, lo, hi, d) => { v = +v; if (!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); };

  // ---------- pure engine (testable) ----------
  function amortize(raw) {
    raw = raw || {};
    const type = ['declining', 'equalPrincipal', 'equal-principal', 'متناقص'].includes(raw.type || raw.repayType) ? 'declining' : 'annuity';
    const a = {
      amount: clamp(raw.amount, 0, 1e12, 0),
      rate: clamp(raw.rate, 0, 100, 0),
      months: Math.round(clamp(raw.months, 1, 600, 60)),
      grace: Math.round(clamp(raw.grace, 0, 120, 0)),
      feePct: clamp(raw.feePct, 0, 50, 0),
      feeFixed: clamp(raw.feeFixed, 0, 1e12, 0),
      freq: [1, 3, 6, 12].includes(+raw.freq) ? +raw.freq : 1,
      type,
      start: (/^\d{4}-\d{2}-\d{2}$/.test(raw.start || '')) ? raw.start : new Date().toISOString().slice(0, 10)
    };
    if (a.grace >= a.months) a.grace = Math.max(0, a.months - a.freq);
    const per = a.freq, nPay = Math.ceil(a.months / per), gracePay = Math.floor(a.grace / per);
    const i = a.rate / 100 * per / 12;
    const amortN = Math.max(1, nPay - gracePay);
    // exact cent arithmetic: principal sums to the loan amount to the cent, final balance 0.00
    const amtC = Math.round(a.amount * 100);
    const pmtC = amtC <= 0 ? 0 : Math.round(i > 0 ? amtC * i / (1 - Math.pow(1 + i, -amortN)) : amtC / amortN);
    const prinBaseC = Math.floor(amtC / amortN), prinRemC = amtC - prinBaseC * amortN;
    const feesC = Math.round(amtC * a.feePct / 100) + Math.round(a.feeFixed * 100);
    const rows = []; let balC = amtC, totIntC = 0, totPrinC = 0, amortIdx = 0;
    const d0 = new Date(a.start + 'T00:00:00');
    for (let k = 1; k <= nPay && balC > 0; k++) {
      const interestC = Math.round(balC * i);
      let principalC;
      if (k <= gracePay) principalC = 0;
      else if (k === nPay) principalC = balC;
      else if (type === 'declining') { principalC = Math.min(balC, prinBaseC + (amortIdx < prinRemC ? 1 : 0)); }
      else principalC = Math.min(balC, Math.max(0, pmtC - interestC));
      if (k > gracePay) amortIdx++;
      const payC = principalC + interestC;
      balC -= principalC; totIntC += interestC; totPrinC += principalC;
      const d = new Date(d0); d.setMonth(d.getMonth() + k * per);
      rows.push({ n: k, date: d.toISOString().slice(0, 10), pay: payC / 100, principal: principalC / 100, interest: interestC / 100, balance: balC / 100, grace: k <= gracePay });
    }
    const years = [];
    rows.forEach((r, idx) => {
      const y = Math.floor(idx * per / 12);
      years[y] = years[y] || { y: y + 1, pay: 0, principal: 0, interest: 0, balance: r.balance };
      years[y].pay = r2(years[y].pay + r.pay); years[y].principal = r2(years[y].principal + r.principal);
      years[y].interest = r2(years[y].interest + r.interest); years[y].balance = r.balance;
    });
    const first12 = rows.filter((r, idx) => idx * per < 12);
    const currentPortion = r2(first12.reduce((s2, r) => s2 + r.principal, 0));
    let eff = null;
    if (amtC > 0) {
      const net = (amtC - feesC) / 100;
      const f = x => net - rows.reduce((s2, r, idx) => s2 + r.pay / Math.pow(1 + x, idx + 1), 0);
      let lo = -0.9, hi = 5;
      if (f(lo) * f(hi) <= 0) { for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; } eff = (Math.pow(1 + (lo + hi) / 2, 12 / per) - 1) * 100; }
    }
    const amortRows = rows.filter(r => !r.grace);
    const firstInst = amortRows.length ? amortRows[0].pay : 0;
    const lastInst = amortRows.length ? amortRows[amortRows.length - 1].pay : 0;
    return { inputs: a, type, rows, years,
      installment: type === 'annuity' ? pmtC / 100 : firstInst,
      firstInstallment: firstInst, lastInstallment: lastInst,
      totalInterest: totIntC / 100, totalPrincipal: totPrinC / 100,
      totalPay: (totIntC + totPrinC) / 100, fees: feesC / 100, netProceeds: (amtC - feesC) / 100,
      currentPortion, nonCurrent: r2(amtC / 100 - currentPortion), effectiveRate: eff === null ? null : r2(eff),
      termType: a.months <= 12 ? 'short' : 'long', firstYearDebtService: r2(first12.reduce((s2, r) => s2 + r.pay, 0)),
      firstYearInterest: r2(first12.reduce((s2, r) => s2 + r.interest, 0)) };
  }

  // levered feasibility: equity cash flows = project FCF + drawdown - debt service (interest after tax)
  function feasFinancing(feas, loanPct, rate, years, graceMonths, taxPct, type) {
    const capex = feas.capex || 0;
    const amount = capex * clamp(loanPct, 0, 100, 0) / 100;
    const L = amortize({ amount, rate, months: Math.round(clamp(years, 0, 50, 5) * 12), grace: graceMonths || 0, freq: 1, type });
    const Lalt = amortize({ amount, rate, months: Math.round(clamp(years, 0, 50, 5) * 12), grace: graceMonths || 0, freq: 1, type: L.type === 'declining' ? 'annuity' : 'declining' });
    const tax = clamp(taxPct, 0, 100, 0) / 100;
    const horizon = Math.max(0, feas.cf.length - 1); // study years (cf[0] = capex)
    const loanYears = L.years.length;
    // Balance still owed when the study horizon ends: the project cash flows
    // stop there but the debt does not. Deduct it from the final equity cash
    // flow (terminal settlement) so NPV/payback never flatter a long loan,
    // and surface it as an explicit warning with the numbers.
    const remaining = horizon > 0 && loanYears > horizon ? r2(L.years[horizon - 1].balance) : 0;
    const eqCf = feas.cf.map((c, idx) => {
      if (idx === 0) return c + amount - L.fees;
      const y = L.years[idx - 1];
      return c - (y ? y.principal + y.interest * (1 - tax) : 0) - (idx === horizon ? remaining : 0);
    });
    const disc = (feas.inputs && feas.inputs.disc || 12) / 100;
    const npv = eqCf.reduce((s, c, i) => s + c / Math.pow(1 + disc, i), 0);
    let cum = 0, payback = null;
    eqCf.forEach((c, i) => { const prev = cum; cum += c; if (payback === null && i > 0 && cum >= 0 && c > 0) payback = i - 1 + (-prev) / c; });
    const dscrs = feas.rows.slice(1).map((r, idx) => {
      const y = L.years[idx]; if (!y || y.pay <= 0) return null;
      return (r.ebitda - r.tax) / y.pay;
    }).filter(x => x !== null);
    const disc0 = (feas.inputs && feas.inputs.disc || 12) / 100;
    return { amount: r2(amount), equityIn: r2(capex - amount + L.fees), loan: L, loanAlt: Lalt, eqCf: eqCf.map(r2),
      horizonYears: horizon, loanYears, remainingAfterHorizon: remaining,
      remainingPv: remaining ? r2(remaining / Math.pow(1 + disc0, horizon)) : 0,
      horizonWarning: remaining > 0 ? 'تنبيه مانع للاعتماد على NPV وحده: مدة القرض ' + loanYears + ' سنة أطول من أفق الدراسة ' + horizon + ' سنة، ويتبقى رصيد قرض ' + remaining.toLocaleString('en-US') + ' بعد نهاية الأفق. خُصم هذا الرصيد من التدفق النقدي لآخر سنة (قيمته الحالية ' + r2(remaining / Math.pow(1 + disc0, horizon)).toLocaleString('en-US') + ')، فالـ NPV والاسترداد بعد الخصم. مدد أفق الدراسة أو قصر مدة القرض للمقارنة العادلة.' : '',
      equityNpv: r2(npv), equityPayback: payback === null ? null : r2(payback),
      minDscr: dscrs.length ? r2(Math.min.apply(null, dscrs)) : null,
      avgDscr: dscrs.length ? r2(dscrs.reduce((s, x) => s + x, 0) / dscrs.length) : null };
  }

  // expected-revenue estimator: five plain methods, scenarios, ramp to full run-rate
  function estimateRevenue(raw) {
    raw = raw || {};
    const method = ['contracts','units','capacity','growth','clients'].includes(raw.method) ? raw.method : 'contracts';
    const n = (k, lo, hi, d) => clamp(raw[k], lo, hi, d);
    let full = 0;
    if (method === 'contracts') full = n('contractValue',0,1e12,0) * n('execPct',0,100,100)/100 / Math.max(0.25, n('contractYears',0.25,30,1));
    else if (method === 'units') full = n('unitsMonth',0,1e9,0) * n('unitPrice',0,1e9,0) * 12;
    else if (method === 'capacity') full = n('capDay',0,1e9,0) * n('daysMonth',0,31,26) * n('utilPct',0,100,70)/100 * n('capPrice',0,1e9,0) * 12;
    else if (method === 'growth') full = n('currentRev',0,1e12,0) * n('growthPct',-90,500,0)/100;
    else full = n('clients',0,1e9,0) * n('avgInvoice',0,1e9,0) * n('freqYear',0,366,12);
    const rampMonths = Math.round(n('rampMonths',0,36,0)), startPct = n('rampStartPct',0,100,50);
    let rampFactor = 1;
    if (rampMonths > 0 && startPct < 100) {
      const m = Math.min(12, rampMonths);
      // linear ramp startPct -> 100 over rampMonths; average over first 12 months
      const endPct = startPct + (100-startPct) * m / rampMonths;
      rampFactor = (m * (startPct+endPct)/2 + (12-m)*100) / 1200;
    }
    const margin = n('marginPct',-100,100,35);
    const scen = {};
    [['cons', n('consPct',0,200,80)], ['base', 100], ['opt', n('optPct',0,400,120)]].forEach(([k,f]) => {
      const fu = full * f/100, fi = fu * rampFactor;
      scen[k] = { factorPct: f, fullAnnual: r2(fu), firstYear: r2(fi), grossFull: r2(fu*margin/100), grossFirst: r2(fi*margin/100) };
    });
    return { method, fullAnnual: r2(full), firstYear: r2(full*rampFactor), rampFactor: r2(rampFactor*10000)/10000,
      rampMonths, rampStartPct: startPct, marginPct: margin, scenarios: scen };
  }
  const ENGINE = { amortize, feasFinancing, estimateRevenue };
  if (typeof window !== 'undefined') window.__LOAN = ENGINE;
  if (typeof document === 'undefined') return;

  // ---------- UI ----------
  const H = () => window.__H, esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const en = () => !!(window.I18N && I18N.en && I18N.en());
  const T = (a, e) => en() ? e : a;
  const D = { amount: 1000000, rate: 8, years: 5, monthsExtra: 0, term: 'long', repayType: 'annuity', start: new Date().toISOString().slice(0, 10),
    grace: 0, feePct: 1, feeFixed: 0, freq: 1, use: 'assets', useAssetPct: 80,
    extraRev: 600000, marginPct: 35, extraFixed: 60000, depYears: 7, taxPct: 2.5,
    bAssets: 0, bLiab: 0, bEquity: 0, bCurrA: 0, bCurrL: 0, bRev: 0, bExp: 0, bCash: 0, bEbitda: 0, fromData: false, revSource: '',
    est: { method: 'contracts', contractValue: 2000000, execPct: 80, contractYears: 2, unitsMonth: 1000, unitPrice: 50,
      capDay: 100, daysMonth: 26, utilPct: 70, capPrice: 50, currentRev: 0, growthPct: 20,
      clients: 50, avgInvoice: 2000, freqYear: 6, marginPct: 35, rampMonths: 6, rampStartPct: 50, consPct: 80, optPct: 120 } };
  // Per-company state: baseline numbers pulled from one company's reports must
  // never appear under another company. Storage key carries the company id;
  // switching company reloads that company's own slot (or clean defaults).
  const DEFAULTS = JSON.parse(JSON.stringify(D));
  const coId = () => { try { const a = window.__RHCO && window.__RHCO.active(); return a ? a.id : '_none'; } catch (e) { return '_none'; } };
  let curCo = null;
  const slotKey = () => 'rh-loan|' + coId();
  function loadSlot() {
    const est0 = JSON.parse(JSON.stringify(DEFAULTS.est));
    Object.keys(D).forEach(k => delete D[k]); Object.assign(D, JSON.parse(JSON.stringify(DEFAULTS)));
    try { const s = JSON.parse(localStorage.getItem(slotKey()) || 'null');
      if (s && (s.co === undefined || s.co === coId())) { Object.assign(D, s); D.est = Object.assign(est0, s.est || {}); }
    } catch (e) { }
    if (D.fromData && D.baselineCo && D.baselineCo !== coId()) { // belt and braces
      ['bAssets','bLiab','bEquity','bCurrA','bCurrL','bRev','bExp','bCash','bEbitda'].forEach(k => D[k] = 0); D.fromData = false; D.baselineCo = '';
    }
    curCo = coId();
  }
  try { const legacy = localStorage.getItem('rh-loan'); // pre-isolation slot: owner unknown, park under no-company only
    if (legacy) { if (!localStorage.getItem('rh-loan|_none')) localStorage.setItem('rh-loan|_none', legacy); localStorage.removeItem('rh-loan'); } } catch (e) { }
  loadSlot();
  const ensureCo = () => { if (curCo !== coId()) loadSlot(); };
  const save = () => { ensureCo(); D.co = coId(); try { localStorage.setItem(slotKey(), JSON.stringify(D)); } catch (e) { } };
  function loadBaseline() {
    ensureCo();
    try {
      const A = window.__RHANALYSIS && window.__RHANALYSIS();
      if (A && (A.assets || A.rev)) {
        D.bAssets = A.assets || 0; D.bLiab = A.liab || 0; D.bEquity = A.equity || 0;
        D.bCurrA = A.currA || 0; D.bCurrL = A.currL || 0; D.bRev = A.rev || 0; D.bExp = A.exp || 0;
        D.bCash = A.cash || 0; D.bEbitda = Math.max(0, (A.ni || 0)); D.fromData = true; D.baselineCo = coId(); return true;
      }
    } catch (e) { }
    return false;
  }
  const kpi = (l, v, c) => '<div class="kpi ' + (c || '') + '"><small>' + l + '</small><div>' + v + '</div></div>';
  const pct = (n, d) => d ? r2(n / d * 100) + '%' : '-';
  const ratio = (n, d) => d ? r2(n / d) : '-';

  function calc() {
    const months = Math.max(1, Math.round(D.years * 12 + (+D.monthsExtra || 0)));
    const loanArgs = { amount: D.amount, rate: D.rate, months, grace: D.grace, feePct: D.feePct, feeFixed: D.feeFixed, freq: D.freq, start: D.start };
    const L = amortize(Object.assign({}, loanArgs, { type: D.repayType }));
    const Lfixed = amortize(Object.assign({}, loanArgs, { type: 'annuity' }));
    const Ldecl = amortize(Object.assign({}, loanArgs, { type: 'declining' }));
    const net = L.netProceeds;
    const assetUse = D.use === 'assets' ? net * clamp(D.useAssetPct, 0, 100, 80) / 100 : 0;
    const cashUse = net - assetUse; // working capital / project cash stays in current assets at drawdown
    const dep = assetUse > 0 ? assetUse / Math.max(1, D.depYears) : 0;
    const grossAdd = D.extraRev * D.marginPct / 100;
    const ebitdaAdd = grossAdd - D.extraFixed;
    const int1 = L.firstYearInterest;
    const niAddPreTax = ebitdaAdd - dep - int1;
    const taxAdd = Math.max(0, niAddPreTax) * D.taxPct / 100;
    const niAdd = niAddPreTax - taxAdd;
    const ds1 = L.firstYearDebtService;
    const opCashAdd = ebitdaAdd - taxAdd;
    const dscrAdd = ds1 > 0 ? opCashAdd / ds1 : null;
    const baseEbitda = D.bEbitda || Math.max(0, D.bRev - D.bExp);
    const dscrTotal = ds1 > 0 ? (baseEbitda + opCashAdd) / ds1 : null;
    const beExtraRev = D.marginPct > 0 ? (int1 + dep + D.extraFixed) / (D.marginPct / 100) : null;
    const beRevForDs = D.marginPct > 0 ? ds1 / (D.marginPct / 100) : null;
    // balance sheet immediately after drawdown (fees expensed against equity)
    const bs0 = { assets: D.bAssets, liab: D.bLiab, equity: D.bEquity, currA: D.bCurrA, currL: D.bCurrL };
    const bs1 = { assets: D.bAssets + assetUse + cashUse, liab: D.bLiab + D.amount, equity: D.bEquity - L.fees,
      currA: D.bCurrA + cashUse, currL: D.bCurrL + L.currentPortion, nonCurrLoan: L.nonCurrent, currLoan: L.currentPortion };
    // end of year 1
    const bal1 = L.years[0] ? L.years[0].balance : 0;
    const cashChange = opCashAdd - ds1;
    const bsY1 = { assets: bs1.assets - dep + cashChange, liab: D.bLiab + bal1, equity: bs1.equity + niAdd,
      currA: bs1.currA + cashChange, currL: D.bCurrL + (L.years[1] ? L.years[1].principal : bal1) };
    const is0 = { rev: D.bRev, exp: D.bExp, ni: D.bRev - D.bExp };
    const is1 = { rev: D.bRev + D.extraRev, exp: D.bExp + (D.extraRev - grossAdd) + D.extraFixed + dep + int1 + taxAdd, ni: is0.ni + niAdd };
    return { L, Lfixed, Ldecl, months, assetUse, cashUse, dep, grossAdd, ebitdaAdd, int1, taxAdd, niAdd, ds1, opCashAdd,
      dscrAdd, dscrTotal, baseEbitda, beExtraRev, beRevForDs, bs0, bs1, bsY1, is0, is1, bal1 };
  }


  const EST_METHODS = [
    ['contracts', '📄 عقود / مشاريع مؤكدة', '📄 Confirmed contracts / projects', 'قيمة العقود المؤكدة × نسبة التنفيذ المتوقعة ÷ مدة التنفيذ بالسنوات. مثال: عقود 2,000,000 هتنفذ 80% منها على سنتين = 800,000 سنويًا. دي أقوى طريقة لأنها مبنية على شغل موجود فعلًا.', 'Contract value x expected execution % / years. Example: 2,000,000 contracts, 80% executed over 2 years = 800,000/year. Strongest method: based on real signed work.'],
    ['units', '📦 وحدات × سعر', '📦 Units x price', 'عدد الوحدات اللي هتبيعها في الشهر × سعر الوحدة × 12. مثال: 1,000 وحدة × 50 = 600,000 سنويًا. اسأل نفسك: أقدر أبيع العدد ده فعلًا كل شهر؟', 'Units per month x price x 12. Example: 1,000 x 50 = 600,000/year. Ask: can I really sell that many every month?'],
    ['capacity', '🏭 طاقة × تشغيل × سعر', '🏭 Capacity x utilization x price', 'طاقة اليوم × أيام الشغل في الشهر × نسبة التشغيل × السعر × 12. مثال: 100 عميل/يوم × 26 يوم × تشغيل 70% × 50 = 1,092,000 سنويًا. مناسبة للمطاعم والمدارس والعيادات والمصانع.', 'Daily capacity x working days x utilization % x price x 12. Example: 100/day x 26 x 70% x 50 = 1,092,000/year. For restaurants, schools, clinics, factories.'],
    ['growth', '📈 نمو على إيراد حالي', '📈 Growth on current revenue', 'إيرادك الحالي × نسبة النمو اللي القرض هيعملها. مثال: إيراد حالي 5,000,000 ونمو 20% = إيراد إضافي 1,000,000. لازم سبب واضح للنمو: فرع جديد، معدات، مخزون أكتر.', 'Current revenue x growth % the loan creates. Example: 5,000,000 x 20% = 1,000,000 extra. Needs a clear driver: new branch, equipment, more stock.'],
    ['clients', '👥 عملاء × متوسط فاتورة × تكرار', '👥 Clients x average invoice x frequency', 'عدد العملاء × متوسط الفاتورة × كام مرة يشتروا في السنة. مثال: 50 عميل × 2,000 × 6 مرات = 600,000 سنويًا.', 'Clients x average invoice x purchases per year. Example: 50 x 2,000 x 6 = 600,000/year.']
  ];
  function estFormula(E) {
    const x = D.est, f = fmt;
    if (E.method === 'contracts') return f(x.contractValue) + ' × ' + x.execPct + '% ÷ ' + x.contractYears + T(' سنة', ' yr');
    if (E.method === 'units') return f(x.unitsMonth) + ' × ' + f(x.unitPrice) + ' × 12';
    if (E.method === 'capacity') return f(x.capDay) + ' × ' + x.daysMonth + ' × ' + x.utilPct + '% × ' + f(x.capPrice) + ' × 12';
    if (E.method === 'growth') return f(x.currentRev) + ' × ' + x.growthPct + '%';
    return f(x.clients) + ' × ' + f(x.avgInvoice) + ' × ' + x.freqYear;
  }
  function estimatorHtml(C) {
    const E = estimateRevenue(D.est), m = EST_METHODS.find(z => z[0] === D.est.method) || EST_METHODS[0];
    const en_ = (k, label) => '<label>' + label + '<input type="number" step="any" min="0" data-est="' + k + '" value="' + D.est[k] + '"></label>';
    const fields = {
      contracts: en_('contractValue', T('قيمة العقود/المشاريع المؤكدة', 'Confirmed contract value')) + en_('execPct', T('نسبة التنفيذ المتوقعة %', 'Expected execution %')) + en_('contractYears', T('مدة التنفيذ (سنوات)', 'Execution period (years)')),
      units: en_('unitsMonth', T('وحدات هتتباع في الشهر', 'Units sold per month')) + en_('unitPrice', T('سعر الوحدة', 'Unit price')),
      capacity: en_('capDay', T('الطاقة القصوى في اليوم (عميل/وحدة)', 'Max daily capacity')) + en_('daysMonth', T('أيام الشغل في الشهر', 'Working days/month')) + en_('utilPct', T('نسبة التشغيل المتوقعة %', 'Expected utilization %')) + en_('capPrice', T('متوسط سعر العميل/الوحدة', 'Average price')),
      growth: en_('currentRev', T('إيرادك الحالي السنوي', 'Current annual revenue')) + en_('growthPct', T('نسبة النمو بسبب القرض %', 'Growth from the loan %')),
      clients: en_('clients', T('عدد العملاء المتوقعين', 'Expected clients')) + en_('avgInvoice', T('متوسط الفاتورة', 'Average invoice')) + en_('freqYear', T('مرات الشراء في السنة', 'Purchases per year'))
    };
    const scenRows = [['cons', T('متحفظ', 'Conservative')], ['base', T('أساسي', 'Base')], ['opt', T('متفائل', 'Optimistic')]].map(([k, label]) => {
      const sc = E.scenarios[k];
      const dscr = C.ds1 > 0 ? r2((C.baseEbitda + sc.firstYear * D.est.marginPct / 100 - D.extraFixed) / C.ds1) + 'x' : '-';
      return [label + ' (' + sc.factorPct + '%)', sc.fullAnnual, sc.firstYear, sc.grossFirst, dscr,
        '<button class="btn" data-estapply="' + k + '">' + T('استخدم ده', 'Use this') + '</button>'];
    });
    return '<div class="card" style="margin:10px 0"><h4>🧮 ' + T('نعرف الإيراد المتوقع إزاي؟ حاسبة تقدير الإيراد', 'How do we estimate expected revenue? Revenue estimator') + '</h4>'
      + '<div class="hint">' + T('الإيراد المتوقع مش رقم بنخمنه، بيتحسب من مصدره: عقود موقعة، أو وحدات هتتباع، أو طاقة تشغيل، أو نمو على شغلك الحالي، أو عدد عملاء. اختار الطريقة اللي تناسب نشاطك، ودخّل أرقام تقدر تدافع عنها، وخد السيناريو المتحفظ لو هتقرر قرض، عشان القسط ثابت والإيراد مش مضمون.', 'Expected revenue is calculated from its source, not guessed: signed contracts, units, capacity, growth on current business, or clients. Pick your method, enter defensible numbers, and use the conservative scenario for a loan decision: installments are fixed, revenue is not.') + '</div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">' + EST_METHODS.map(z => '<button class="btn" data-estmethod="' + z[0] + '"' + (D.est.method === z[0] ? ' style="outline:3px solid #d4a72c"' : '') + '>' + (en() ? z[2] : z[1]) + '</button>').join('') + '</div>'
      + '<div class="hint">📌 ' + (en() ? m[4] : m[3]) + '</div>'
      + '<div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:8px">' + fields[D.est.method]
      + en_('marginPct', T('هامش مجمل الربح %', 'Gross margin %'))
      + en_('rampMonths', T('شهور الوصول للتشغيل الكامل (تدرج)', 'Months to full run-rate (ramp)'))
      + en_('rampStartPct', T('نسبة التشغيل في البداية %', 'Starting run-rate %'))
      + en_('consPct', T('السيناريو المتحفظ % من الأساسي', 'Conservative % of base'))
      + en_('optPct', T('السيناريو المتفائل % من الأساسي', 'Optimistic % of base'))
      + '</div>'
      + '<div class="hint" style="margin-top:8px">' + T('الحساب: ', 'Calculation: ') + '<b>' + estFormula(E) + ' = ' + fmt(E.fullAnnual) + '</b> ' + T('إيراد سنوي عند التشغيل الكامل، والسنة الأولى مع التدرج (' + E.rampMonths + ' شهر من ' + E.rampStartPct + '%) = ', 'full annual revenue; first year with ramp = ') + '<b>' + fmt(E.firstYear) + '</b>.</div>'
      + H().tbl([T('السيناريو', 'Scenario'), T('إيراد سنوي كامل', 'Full annual revenue'), T('إيراد السنة الأولى', 'First-year revenue'), T('مجمل ربح السنة الأولى', 'First-year gross profit'), 'DSCR', ''], scenRows, { num: [1, 2, 3], raw: [5] })
      + '<div class="hint">' + T('زرار «استخدم ده» بيحط إيراد السنة الأولى في خانة الإيراد الإضافي فوق مع الهامش، وبيكتب مصدر الرقم في الخلاصة. ولو الإيراد جاي من أكتر من مصدر، احسب كل مصدر لوحده واجمعهم يدويًا في الخانة. قارن الإيراد بنقطة التعادل تحت: لو المتحفظ أقل منها القرض خطر.', '“Use this” fills the extra-revenue field with first-year revenue and margin, and records the source in the summary. Multiple sources: estimate each and add manually. Compare with break-even below.') + '</div>'
      + (D.revSource ? '<div class="hint">✅ ' + T('مصدر الإيراد الحالي: ', 'Current revenue source: ') + esc(D.revSource) + '</div>' : '')
      + '<div style="margin-top:8px"><button class="btn" id="est-feas">' + T('📐 ابعت الإيراد ده لدراسة الجدوى', 'Send this revenue to feasibility study') + '</button></div></div>';
  }
  function view() {
    ensureCo();
    const C = calc(), L = C.L, e = en();
    const num = (k, label, step) => '<label>' + label + '<input type="number" step="' + (step || 'any') + '" data-lf="' + k + '" value="' + D[k] + '"></label>';
    let h = '<div class="card"><h3>🏦 ' + T('القروض — أثر القرض على الميزانية وقائمة الدخل والتحليل المالي', 'Loans — effect on balance sheet, income statement and analysis') + '</h3>'
      + '<div class="hint">' + T('دخّل بيانات القرض وفلوسه رايحة فين والإيراد المتوقع منها، والأداة هتوريك الشكل النهائي: الميزانية وقائمة الدخل والتحليل المالي مع القرض مقابل من غيره، وتقدر تسدد ولا لأ. تقدير مساعد للقرار وليس عرض بنك.', 'Enter the loan, where the money goes and expected revenue; see pro-forma statements with vs without the loan and whether you can repay. A decision aid, not a bank offer.') + '</div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><button class="btn" id="loan-load">' + T('📥 هات أرقام شركتي من التقارير المحمّلة', 'Load my company numbers from loaded reports') + '</button>'
      + (D.fromData ? '<span class="hint">' + T('الأرقام الأساسية جاية من تقاريرك المحمّلة، وتقدر تعدلها يدويًا تحت.', 'Baseline numbers come from your loaded reports; edit manually below.') + '</span>' : '<span class="hint">' + T('لو مفيش بيانات محمّلة دخّل أرقام شركتك يدويًا تحت (أو سيبها صفر وشوف أثر القرض لوحده).', 'No loaded data: enter baseline numbers manually below, or leave zero to see the loan alone.') + '</span>') + '</div>'
      + '<h4>' + T('بيانات القرض', 'Loan terms') + '</h4><div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">'
      + num('amount', T('مبلغ القرض', 'Loan amount')) + num('rate', T('نسبة الفائدة السنوية %', 'Annual interest rate %'))
      + num('years', T('المدة (سنوات)', 'Term (years)')) + num('monthsExtra', T('وشهور إضافية', 'Extra months'))
      + '<label>' + T('نوع القرض', 'Loan type') + '<select data-lf="term"><option value="long"' + (D.term === 'long' ? ' selected' : '') + '>' + T('طويل الأجل (أكتر من سنة)', 'Long-term (>1 year)') + '</option><option value="short"' + (D.term === 'short' ? ' selected' : '') + '>' + T('قصير الأجل (سنة أو أقل)', 'Short-term (≤1 year)') + '</option></select></label>'
      + '<label>' + T('نوع السداد', 'Repayment type') + '<select data-lf="repayType"><option value="annuity"' + (D.repayType !== 'declining' ? ' selected' : '') + '>' + T('قسط ثابت (أصل + فوائد ثابت كل قسط)', 'Fixed installment (annuity)') + '</option><option value="declining"' + (D.repayType === 'declining' ? ' selected' : '') + '>' + T('قسط متناقص (أصل ثابت والفوائد تقل)', 'Declining installment (equal principal)') + '</option></select></label>'
      + '<label>' + T('تاريخ البداية', 'Start date') + '<input type="date" data-lf="start" value="' + esc(D.start) + '"></label>'
      + num('grace', T('فترة سماح (شهور، فوائد فقط)', 'Grace (months, interest only)'))
      + '<label>' + T('السداد كل', 'Repayment every') + '<select data-lf="freq">' + [[1, T('شهر', 'Month')], [3, T('3 شهور', 'Quarter')], [6, T('6 شهور', 'Half year')], [12, T('سنة', 'Year')]].map(o => '<option value="' + o[0] + '"' + (+D.freq === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>'
      + num('feePct', T('رسوم إدارية % من القرض', 'Upfront fees %')) + num('feeFixed', T('رسوم ثابتة إضافية', 'Fixed fees'))
      + '</div><h4>' + T('الفلوس رايحة فين؟ والإيراد جاي منين؟', 'Where does the money go? Where does revenue come from?') + '</h4>'
      + '<div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">'
      + '<label>' + T('استخدام القرض', 'Use of proceeds') + '<select data-lf="use">'
      + [['assets', T('أصول ومعدات ومشروع', 'Assets / equipment / project')], ['wc', T('رأس مال عامل ومخزون وسيولة', 'Working capital / inventory / liquidity')], ['refi', T('سداد التزامات وموردين', 'Pay suppliers / refinance')]].map(o => '<option value="' + o[0] + '"' + (D.use === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>'
      + num('useAssetPct', T('نسبة اللي هيروح أصول % (الباقي سيولة)', '% into assets (rest liquidity)'))
      + num('depYears', T('عمر إهلاك الأصول (سنوات)', 'Asset depreciation years'))
      + num('extraRev', T('إيراد سنوي إضافي متوقع من القرض', 'Expected extra annual revenue'))
      + num('marginPct', T('هامش مجمل الربح على الإيراد الإضافي %', 'Gross margin on extra revenue %'))
      + num('extraFixed', T('مصروفات ثابتة إضافية سنويًا', 'Extra annual fixed costs'))
      + num('taxPct', T('ضريبة/زكاة % على الربح الإضافي', 'Tax/zakat % on extra profit'))

      + '</div>' + estimatorHtml(C)
      + '<h4>' + T('أرقام شركتك الحالية (من غير القرض)', 'Your current numbers (without loan)') + '</h4>'
      + '<div class="grid3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">'
      + num('bAssets', T('إجمالي الأصول', 'Total assets')) + num('bLiab', T('إجمالي الالتزامات', 'Total liabilities'))
      + num('bEquity', T('حقوق الملكية', 'Equity')) + num('bCurrA', T('أصول متداولة', 'Current assets'))
      + num('bCurrL', T('التزامات متداولة', 'Current liabilities')) + num('bRev', T('إيرادات سنوية', 'Annual revenue'))
      + num('bExp', T('مصروفات سنوية', 'Annual expenses')) + num('bEbitda', T('تدفق تشغيلي سنوي قبل خدمة الدين (0 = يتحسب من الربح)', 'Operating cash flow before debt service (0 = from profit)'))
      + '</div></div>';

    const canPay = C.dscrTotal === null ? null : C.dscrTotal >= 1.25 ? 'ok' : C.dscrTotal >= 1 ? 'warn' : 'bad';
    h += '<div class="kpis">'
      + kpi(L.type === 'declining' ? T('أول قسط (متناقص)', 'First installment (declining)') : T('القسط الثابت', 'Fixed installment'), fmt(L.firstInstallment)) + (L.type === 'declining' ? kpi(T('آخر قسط', 'Last installment'), fmt(L.lastInstallment)) : '') + kpi(T('إجمالي الفوائد', 'Total interest'), fmt(L.totalInterest), 'bad')
      + kpi(T('إجمالي اللي هتدفعه', 'Total repayment'), fmt(L.totalPay)) + kpi(T('صافي اللي هيوصلك بعد الرسوم', 'Net proceeds after fees'), fmt(L.netProceeds), 'ok')
      + kpi(T('التكلفة الفعلية السنوية', 'Effective annual cost'), L.effectiveRate === null ? '-' : L.effectiveRate + '%')
      + kpi(T('جزء متداول (أصل أول سنة)', 'Current portion (year-1 principal)'), fmt(L.currentPortion))
      + kpi(T('جزء طويل الأجل', 'Non-current portion'), fmt(L.nonCurrent))
      + kpi(T('خدمة الدين أول سنة', 'Year-1 debt service'), fmt(C.ds1))
      + kpi('DSCR ' + T('تغطية خدمة الدين', 'debt service coverage'), C.dscrTotal === null ? '-' : r2(C.dscrTotal) + 'x', canPay || '')
      + '</div>';

    h += '<div class="card"><h3>' + T('مقارنة قسط ثابت ولا متناقص', 'Fixed vs declining installment') + '</h3>'
      + '<div class="hint">' + T('القسط الثابت: نفس المبلغ كل مرة، أخف في الأول وأصله بيتسدد أبطأ ففوائده الإجمالية أعلى. القسط المتناقص: أصل ثابت كل قسط والفوائد تقل، فأول قسط أكبر وآخر قسط أصغر وفوائده الإجمالية أقل، لكنه بيضغط السيولة في الأول. الجداول والتقارير تحت على النوع المختار فوق.', 'Fixed: same payment, lighter at first, principal repaid slower so total interest is higher. Declining: equal principal, interest falls, first payment largest and total interest lower, but heavier on early cash flow. Reports below follow the selected type.') + '</div>'
      + H().tbl([T('المقارنة', 'Comparison'), T('قسط ثابت', 'Fixed'), T('قسط متناقص', 'Declining'), T('الفرق (متناقص − ثابت)', 'Difference (declining - fixed)')],
        [[T('أول قسط', 'First installment'), C.Lfixed.firstInstallment, C.Ldecl.firstInstallment, r2(C.Ldecl.firstInstallment - C.Lfixed.firstInstallment)],
         [T('آخر قسط', 'Last installment'), C.Lfixed.lastInstallment, C.Ldecl.lastInstallment, r2(C.Ldecl.lastInstallment - C.Lfixed.lastInstallment)],
         [T('إجمالي الفوائد', 'Total interest'), C.Lfixed.totalInterest, C.Ldecl.totalInterest, r2(C.Ldecl.totalInterest - C.Lfixed.totalInterest)],
         [T('إجمالي اللي هتدفعه', 'Total repayment'), C.Lfixed.totalPay, C.Ldecl.totalPay, r2(C.Ldecl.totalPay - C.Lfixed.totalPay)],
         [T('خدمة الدين أول سنة', 'Year-1 debt service'), C.Lfixed.firstYearDebtService, C.Ldecl.firstYearDebtService, r2(C.Ldecl.firstYearDebtService - C.Lfixed.firstYearDebtService)],
         [T('أصل مسدد أول سنة (جزء متداول)', 'Year-1 principal (current portion)'), C.Lfixed.currentPortion, C.Ldecl.currentPortion, r2(C.Ldecl.currentPortion - C.Lfixed.currentPortion)]],
        { num: [1, 2, 3] })
      + '<div class="hint"><b>' + T('المختار حاليًا: ', 'Currently selected: ') + (L.type === 'declining' ? T('قسط متناقص', 'Declining installment') : T('قسط ثابت', 'Fixed installment')) + '</b> — ' + T('المتناقص بيوفر فوائد ' + fmt(r2(C.Lfixed.totalInterest - C.Ldecl.totalInterest)) + ' لكن أول قسط أكبر بـ' + fmt(r2(C.Ldecl.firstInstallment - C.Lfixed.firstInstallment)) + '.', 'Declining saves interest ' + fmt(r2(C.Lfixed.totalInterest - C.Ldecl.totalInterest)) + ' but its first installment is higher by ' + fmt(r2(C.Ldecl.firstInstallment - C.Lfixed.firstInstallment)) + '.') + '</div></div>';
    const useTxt = D.use === 'assets' ? T('أصول ومعدات/مشروع بمبلغ ' + fmt(C.assetUse) + ' وسيولة ورأس مال عامل ' + fmt(C.cashUse), 'assets ' + fmt(C.assetUse) + ' and liquidity ' + fmt(C.cashUse))
      : D.use === 'wc' ? T('رأس مال عامل ومخزون وسيولة بمبلغ ' + fmt(C.cashUse), 'working capital ' + fmt(C.cashUse))
      : T('سداد التزامات وموردين وسيولة بمبلغ ' + fmt(C.cashUse) + ' (راجع إن الالتزامات القديمة هتنقص فعلًا)', 'paying suppliers/refinancing ' + fmt(C.cashUse));
    const verdict = C.dscrTotal === null ? T('دخّل مبلغ القرض والإيراد المتوقع عشان الحكم يظهر.', 'Enter loan and expected revenue for a verdict.')
      : C.dscrTotal >= 1.25 && C.niAdd > 0 ? T('القرض قابل للسداد على افتراضاتك: التدفق التشغيلي بيغطي خدمة الدين ' + r2(C.dscrTotal) + ' مرة، والربح السنوي بيزيد ' + fmt(C.niAdd) + ' بعد الفوائد والإهلاك.', 'Repayable on your assumptions: coverage ' + r2(C.dscrTotal) + 'x and annual profit rises ' + fmt(C.niAdd) + '.')
      : C.dscrTotal >= 1 ? T('القرض على الحافة: التغطية ' + r2(C.dscrTotal) + ' مرة بس، أي هبوط إيراد هيضغط السيولة. فكّر في مدة أطول أو مبلغ أقل أو فترة سماح.', 'Marginal: coverage only ' + r2(C.dscrTotal) + 'x. Consider longer term, smaller amount or grace.')
      : T('خطر: التدفق التشغيلي مش بيغطي خدمة الدين (التغطية ' + r2(C.dscrTotal) + ' مرة). القرض بهذه الشروط هياكل السيولة، لازم إيراد أعلى أو مبلغ أقل أو مدة أطول.', 'Risky: operating cash flow does not cover debt service (' + r2(C.dscrTotal) + 'x).');
    h += '<div class="card"><h3>' + T('الخلاصة ببساطة: رايح فين وجاي منين', 'Plain summary: where it goes, where it comes from') + '</h3><b>' + verdict + '</b><ul>'
      + '<li>' + T('الفلوس جاية من البنك: قرض ' + fmt(D.amount) + ' بنسبة ' + D.rate + '% على ' + C.months + ' شهر (' + (L.termType === 'long' ? 'طويل الأجل' : 'قصير الأجل') + '، ' + (L.type === 'declining' ? 'قسط متناقص أوله ' + fmt(L.firstInstallment) + ' وآخره ' + fmt(L.lastInstallment) : 'قسط ثابت ' + fmt(L.installment)) + ')، رسومه ' + fmt(L.fees) + ' فاللي هيوصلك فعليًا ' + fmt(L.netProceeds) + '، وتكلفته الفعلية ' + (L.effectiveRate === null ? '-' : L.effectiveRate + '%') + ' سنويًا.', 'Money comes from the bank: ' + fmt(D.amount) + ' at ' + D.rate + '% over ' + C.months + ' months; net proceeds ' + fmt(L.netProceeds) + '.') + '</li>'
      + '<li>' + T('الفلوس رايحة: ' + useTxt + '.', 'Money goes to: ' + useTxt + '.') + '</li>'
      + '<li>' + T('الإيراد جاي من تشغيل الفلوس دي' + (D.revSource ? ' (' + D.revSource + ')' : '') + ': إيراد إضافي متوقع ' + fmt(D.extraRev) + ' سنويًا بهامش ' + D.marginPct + '% يعني مجمل ربح ' + fmt(C.grossAdd) + '، وبعد مصروفات إضافية ' + fmt(D.extraFixed) + ' وإهلاك ' + fmt(C.dep) + ' وفوائد أول سنة ' + fmt(C.int1) + ' صافي الربح الإضافي ' + fmt(C.niAdd) + '.', 'Extra revenue ' + fmt(D.extraRev) + ' at ' + D.marginPct + '% margin; extra net profit ' + fmt(C.niAdd) + ' after costs, depreciation and interest.') + '</li>'
      + '<li>' + T('السداد جاي من التدفق التشغيلي: خدمة الدين أول سنة ' + fmt(C.ds1) + ' (أصل ' + fmt(L.currentPortion) + ' + فوائد ' + fmt(C.int1) + ')، والتدفق المتاح ' + fmt(C.baseEbitda + C.opCashAdd) + ' فالتغطية DSCR = ' + (C.dscrTotal === null ? '-' : r2(C.dscrTotal) + ' مرة') + ' (المريح فوق 1.25).', 'Year-1 debt service ' + fmt(C.ds1) + '; DSCR ' + (C.dscrTotal === null ? '-' : r2(C.dscrTotal) + 'x') + '.') + '</li>'
      + '<li>' + T('نقطة التعادل: لازم إيراد إضافي على الأقل ' + (C.beExtraRev === null ? '-' : fmt(C.beExtraRev)) + ' سنويًا عشان تغطي الفوائد والإهلاك والمصروفات الإضافية، وإيراد ' + (C.beRevForDs === null ? '-' : fmt(C.beRevForDs)) + ' بهذا الهامش عشان مجمل الربح لوحده يغطي خدمة الدين.', 'Break-even extra revenue ' + (C.beExtraRev === null ? '-' : fmt(C.beExtraRev)) + '.') + '</li>'
      + '<li>' + T('الشكل النهائي: الأصول من ' + fmt(C.bs0.assets) + ' إلى ' + fmt(C.bs1.assets) + '، والالتزامات من ' + fmt(C.bs0.liab) + ' إلى ' + fmt(C.bs1.liab) + ' (منها قرض متداول ' + fmt(L.currentPortion) + ' وطويل الأجل ' + fmt(L.nonCurrent) + ')، وصافي الربح السنوي من ' + fmt(C.is0.ni) + ' إلى ' + fmt(C.is1.ni) + '.', 'Assets ' + fmt(C.bs0.assets) + ' → ' + fmt(C.bs1.assets) + '; liabilities ' + fmt(C.bs0.liab) + ' → ' + fmt(C.bs1.liab) + '; net profit ' + fmt(C.is0.ni) + ' → ' + fmt(C.is1.ni) + '.') + '</li>'
      + '</ul></div>';

    const tbl = (title, heads, rows) => '<div class="card"><h3>' + title + '</h3>' + H().tbl(heads, rows, { num: heads.map((x, i) => i).slice(1) }) + '</div>';
    h += tbl(T('الميزانية مع القرض مقابل من غيره', 'Balance sheet with vs without loan'),
      [T('البند', 'Item'), T('من غير قرض', 'Without'), T('بعد أخذ القرض', 'After drawdown'), T('نهاية السنة الأولى', 'End of year 1'), T('الفرق بعد الأخذ', 'Change')],
      [[T('إجمالي الأصول', 'Total assets'), C.bs0.assets, C.bs1.assets, C.bsY1.assets, C.bs1.assets - C.bs0.assets],
       [T('أصول متداولة', 'Current assets'), C.bs0.currA, C.bs1.currA, C.bsY1.currA, C.bs1.currA - C.bs0.currA],
       [T('إجمالي الالتزامات', 'Total liabilities'), C.bs0.liab, C.bs1.liab, C.bsY1.liab, C.bs1.liab - C.bs0.liab],
       [T('التزامات متداولة (فيها أصل القرض المستحق خلال سنة)', 'Current liabilities (incl. current loan portion)'), C.bs0.currL, C.bs1.currL, C.bsY1.currL, C.bs1.currL - C.bs0.currL],
       [T('قرض طويل الأجل', 'Non-current loan'), 0, L.nonCurrent, Math.max(0, C.bal1 - (L.years[1] ? L.years[1].principal : C.bal1)), L.nonCurrent],
       [T('حقوق الملكية', 'Equity'), C.bs0.equity, C.bs1.equity, C.bsY1.equity, C.bs1.equity - C.bs0.equity]].map(r => [r[0]].concat(r.slice(1).map(x => r2(x)))));
    h += tbl(T('قائمة الدخل مع القرض مقابل من غيره (سنة أولى)', 'Income statement with vs without loan (year 1)'),
      [T('البند', 'Item'), T('من غير قرض', 'Without'), T('مع القرض', 'With loan'), T('الفرق', 'Change')],
      [[T('الإيرادات', 'Revenue'), C.is0.rev, C.is1.rev], [T('المصروفات (فيها فوائد وإهلاك إضافي)', 'Expenses (incl. interest & extra depreciation)'), C.is0.exp, C.is1.exp],
       [T('صافي الربح', 'Net profit'), C.is0.ni, C.is1.ni], [T('هامش صافي الربح %', 'Net margin %'), C.is0.rev ? r2(C.is0.ni / C.is0.rev * 100) : '-', C.is1.rev ? r2(C.is1.ni / C.is1.rev * 100) : '-']]
        .map(r => [r[0], typeof r[1] === 'number' ? r2(r[1]) : r[1], typeof r[2] === 'number' ? r2(r[2]) : r[2], (typeof r[1] === 'number' && typeof r[2] === 'number') ? r2(r[2] - r[1]) : '-']));
    const rat = (bs, is) => [ratio(bs.currA, bs.currL), pct(bs.liab, bs.assets), ratio(bs.liab, bs.equity), pct(is.ni, bs.assets), pct(is.ni, bs.equity)];
    const r0 = rat(C.bs0, C.is0), r1 = rat(C.bs1, C.is1);
    h += tbl(T('التحليل المالي مع القرض مقابل من غيره', 'Financial analysis with vs without loan'),
      [T('النسبة', 'Ratio'), T('من غير قرض', 'Without'), T('مع القرض', 'With loan'), T('التفسير', 'Meaning')],
      [[T('نسبة التداول (سيولة)', 'Current ratio'), r0[0], r1[0], T('أصول متداولة ÷ التزامات متداولة، المريح فوق 1.2', 'Current assets / current liabilities; comfortable >1.2')],
       [T('الالتزامات ÷ الأصول', 'Liabilities / assets'), r0[1], r1[1], T('نسبة تمويل الأصول بالديون، كل ما تعلى المخاطرة تعلى', 'Share of assets funded by debt')],
       [T('الديون ÷ حقوق الملكية', 'Debt / equity'), r0[2], r1[2], T('الرافعة المالية', 'Financial leverage')],
       [T('العائد على الأصول ROA', 'ROA'), r0[3], r1[3], T('صافي الربح ÷ الأصول', 'Net profit / assets')],
       [T('العائد على حقوق الملكية ROE', 'ROE'), r0[4], r1[4], T('صافي الربح ÷ حقوق الملكية، القرض بيرفعه لو العائد أعلى من الفائدة', 'Net profit / equity; leverage helps if return > interest')],
       ['DSCR', '-', C.dscrTotal === null ? '-' : r2(C.dscrTotal) + 'x', T('التدفق التشغيلي ÷ خدمة الدين، المريح فوق 1.25', 'Operating cash flow / debt service; comfortable >1.25')],
       [T('تغطية الفوائد', 'Interest coverage'), '-', C.int1 > 0 ? r2((C.baseEbitda + C.ebitdaAdd) / C.int1) + 'x' : '-', T('التدفق التشغيلي ÷ فوائد أول سنة', 'Operating cash flow / year-1 interest')]]);
    // cash flow year 1
    h += tbl(T('التدفق النقدي أول سنة مع القرض', 'Year-1 cash flow with loan'), [T('البند', 'Item'), T('المبلغ', 'Amount')],
      [[T('قرض مستلم (صافي بعد الرسوم)', 'Loan received (net)'), L.netProceeds], [T('شراء أصول/مشروع', 'Assets/project purchase'), -C.assetUse],
       [T('سيولة ورأس مال عامل متبقية', 'Liquidity / working capital retained'), C.cashUse],
       [T('تدفق تشغيلي إضافي قبل خدمة الدين', 'Extra operating cash flow before debt service'), C.opCashAdd],
       [T('أصل مسدد أول سنة', 'Principal repaid year 1'), -L.currentPortion], [T('فوائد مدفوعة أول سنة', 'Interest paid year 1'), -C.int1],
       [T('صافي تغير النقدية من نشاط القرض أول سنة', 'Net cash change from loan activity year 1'), C.cashUse + C.cashChange ?? 0]].map(r => [r[0], r2(r[1])]));
    // sensitivity
    const sens = [];
    [-2, 0, 2].forEach(dr => [-20, 0, 20].forEach(dv => {
      const Lx = amortize({ amount: D.amount, rate: Math.max(0, D.rate + dr), months: C.months, grace: D.grace, feePct: D.feePct, feeFixed: D.feeFixed, freq: D.freq, start: D.start, type: D.repayType });
      const revX = D.extraRev * (1 + dv / 100), ebX = revX * D.marginPct / 100 - D.extraFixed;
      const niX = ebX - C.dep - Lx.firstYearInterest;
      sens.push([T('فائدة ' + (D.rate + dr) + '% وإيراد ' + (dv >= 0 ? '+' : '') + dv + '%', 'Rate ' + (D.rate + dr) + '%, revenue ' + dv + '%'),
        r2(niX - Math.max(0, niX) * D.taxPct / 100), Lx.firstYearDebtService ? r2((C.baseEbitda + ebX) / Lx.firstYearDebtService) + 'x' : '-']);
    }));
    h += tbl(T('حساسية: فائدة وإيراد', 'Sensitivity: rate and revenue'), [T('السيناريو', 'Scenario'), T('صافي ربح إضافي', 'Extra net profit'), 'DSCR'], sens);
    // yearly + schedule
    h += tbl(T('ملخص سنوي لخدمة الدين', 'Annual debt service summary'), [T('سنة القرض', 'Loan year'), T('إجمالي مدفوع', 'Paid'), T('أصل', 'Principal'), T('فوائد', 'Interest'), T('رصيد متبقي', 'Balance')],
      L.years.map(y => [y.y, y.pay, y.principal, y.interest, y.balance]));
    h += '<div class="card"><h3>' + T('جدول السداد بالتفصيل', 'Amortization schedule') + '</h3><div style="max-height:420px;overflow:auto">'
      + H().tbl(['#', T('التاريخ', 'Date'), T('القسط', 'Payment'), T('أصل', 'Principal'), T('فوائد', 'Interest'), T('الرصيد', 'Balance')],
        L.rows.map(r => [r.n + (r.grace ? ' (' + T('سماح', 'grace') + ')' : ''), r.date, r.pay, r.principal, r.interest, r.balance]), { num: [2, 3, 4, 5] })
      + '</div><div style="margin-top:8px"><button class="btn" id="loan-x">' + T('تحميل Excel', 'Download Excel') + '</button> <button class="btn" id="loan-p">' + T('طباعة / PDF', 'Print / PDF') + '</button> '
      + '<button class="btn" id="loan-feas">' + T('📐 شوف أثر التمويل في دراسة الجدوى', 'See financing in feasibility study') + '</button></div>'
      + '<div class="hint">' + T('منهج: ' + (L.type === 'declining' ? 'قسط متناقص (أصل ثابت)' : 'قسط ثابت') + '، السماح فوائد فقط, الرسوم تُخصم من صافي المستلم وتُحمّل على حقوق الملكية عند الأخذ، أرقام السنة الأولى تقديرية على افتراضاتك. راجع عرض البنك الفعلي (APR والرسوم والتأمين) قبل التوقيع.', ('Method: ' + (L.type === 'declining' ? 'declining installment (equal principal)' : 'fixed installment') + ', interest-only grace, fees deducted from proceeds. Check the bank actual APR/fees/insurance before signing.')) + '</div></div>';
    return h;
  }
  function bind() {
    document.querySelectorAll('[data-lf]').forEach(i => {
      i.onchange = () => {
        const k = i.dataset.lf;
        if (k === 'term') { D.term = i.value; if (i.value === 'short' && D.years * 12 + D.monthsExtra > 12) { D.years = 1; D.monthsExtra = 0; } if (i.value === 'long' && D.years * 12 + D.monthsExtra <= 12) D.years = 5; }
        else if (['use', 'start', 'repayType'].includes(k)) D[k] = i.value;
        else { const v = +i.value; if (!isFinite(v) || v < 0) { H().toast(T('قيمة غير صالحة.', 'Invalid value.')); i.value = D[k]; return; } D[k] = v; if (k === 'years' || k === 'monthsExtra') D.term = (D.years * 12 + D.monthsExtra) <= 12 ? 'short' : 'long'; }
        save(); const y = scrollY; window.__render(); scrollTo(0, y);
      };
    });

    document.querySelectorAll('[data-estmethod]').forEach(b => b.onclick = () => { D.est.method = b.dataset.estmethod; if (b.dataset.estmethod === 'growth' && !D.est.currentRev && D.bRev) D.est.currentRev = D.bRev; save(); const y = scrollY; window.__render(); scrollTo(0, y); });
    document.querySelectorAll('[data-est]').forEach(i => { i.onchange = () => { const v = +i.value; if (!isFinite(v) || v < 0) { H().toast(T('قيمة غير صالحة.', 'Invalid value.')); i.value = D.est[i.dataset.est]; return; } D.est[i.dataset.est] = v; save(); const y = scrollY; window.__render(); scrollTo(0, y); }; });
    document.querySelectorAll('[data-estapply]').forEach(b => b.onclick = () => {
      const E = estimateRevenue(D.est), sc = E.scenarios[b.dataset.estapply];
      const m = EST_METHODS.find(z => z[0] === D.est.method);
      D.extraRev = sc.firstYear; D.marginPct = D.est.marginPct;
      D.revSource = (en() ? m[2] : m[1]) + ': ' + estFormula(E) + ' = ' + fmt(E.fullAnnual) + T(' كامل، سيناريو ', ' full, scenario ') + sc.factorPct + '% ' + T('وسنة أولى بالتدرج ', 'first year ramped ') + fmt(sc.firstYear);
      save(); window.__render(); scrollTo(0, 0);
      H().toast(T('اتحط الإيراد المتوقع ومصدره في حساب القرض.', 'Expected revenue and its source applied.'));
    });
    const ef = $('est-feas'); if (ef) ef.onclick = () => {
      const E = estimateRevenue(D.est);
      try { localStorage.setItem('rh-rev-feas', JSON.stringify({ co: coId(), rev1: E.fullAnnual, ramp1: Math.round(E.rampFactor * 100), varPct: Math.max(0, Math.min(100, 100 - D.est.marginPct)) })); } catch (e) { }
      const b = document.querySelector('#tabs button[data-t="feas"]');
      if (b) { b.click(); H().toast(T('الإيراد راح لدراسة الجدوى: إيراد كامل ونسبة تشغيل سنة أولى وتكاليف متغيرة من الهامش. لو الصفحة كانت مفتوحة قبل كده اعمل تحديث.', 'Revenue sent to feasibility. Refresh if it was already open.')); }
      else H().toast(T('افتح دراسة الجدوى من البحث.', 'Open feasibility from search.'));
    };
    const lb = $('loan-load'); if (lb) lb.onclick = () => { if (loadBaseline()) { save(); window.__render(); H().toast(T('اتجابت أرقام شركتك من التقارير المحمّلة.', 'Loaded your company numbers.')); } else H().toast(T('مفيش بيانات محمّلة لسه: اسحب من البرنامج أو حمّل ملفات، أو دخّل الأرقام يدويًا.', 'No loaded data yet: pull/upload first, or enter manually.')); };
    const fb = $('loan-feas'); if (fb) fb.onclick = () => { try { localStorage.setItem('rh-loan-feas', JSON.stringify({ co: coId(), rate: D.rate, years: Math.max(1, Math.round((D.years * 12 + D.monthsExtra) / 12)), grace: D.grace, type: D.repayType })); } catch (e) { } const b = document.querySelector('#tabs button[data-t="feas"]'); if (b) b.click(); else H().toast(T('افتح دراسة الجدوى من البحث أو كل التقارير.', 'Open feasibility from search.')); };
    const x = $('loan-x'); if (x) x.onclick = () => { const C = calc(), L = C.L;
      H().download([[T('القرض', 'Loan'), [[T('المبلغ', 'Amount'), D.amount], [T('النسبة %', 'Rate %'), D.rate], [T('المدة شهور', 'Months'), C.months], [T('نوع السداد', 'Repayment type'), L.type === 'declining' ? T('قسط متناقص', 'Declining') : T('قسط ثابت', 'Fixed')], [T('أول قسط', 'First installment'), L.firstInstallment], [T('آخر قسط', 'Last installment'), L.lastInstallment], [T('فوائد الثابت', 'Fixed total interest'), C.Lfixed.totalInterest], [T('فوائد المتناقص', 'Declining total interest'), C.Ldecl.totalInterest], [T('إجمالي فوائد', 'Total interest'), L.totalInterest], [T('صافي مستلم', 'Net proceeds'), L.netProceeds], ['DSCR', C.dscrTotal === null ? '' : r2(C.dscrTotal)]]],
        [T('جدول السداد', 'Schedule'), [['#', T('التاريخ', 'Date'), T('القسط', 'Payment'), T('أصل', 'Principal'), T('فوائد', 'Interest'), T('الرصيد', 'Balance')]].concat(L.rows.map(r => [r.n, r.date, r.pay, r.principal, r.interest, r.balance]))],
        [T('ميزانية مع/بدون', 'BS with/without'), [[T('البند', 'Item'), T('بدون', 'Without'), T('بعد الأخذ', 'After'), T('نهاية سنة 1', 'End Y1')],
          [T('أصول', 'Assets'), C.bs0.assets, C.bs1.assets, C.bsY1.assets], [T('التزامات', 'Liabilities'), C.bs0.liab, C.bs1.liab, C.bsY1.liab], [T('حقوق ملكية', 'Equity'), C.bs0.equity, C.bs1.equity, C.bsY1.equity]]],
        [T('تقدير الإيراد', 'Revenue estimate'), [[T('المصدر', 'Source'), D.revSource || '-'], [T('إيراد إضافي سنة أولى', 'Extra revenue year 1'), D.extraRev], [T('الهامش %', 'Margin %'), D.marginPct]]],
        [T('قائمة دخل مع/بدون', 'IS with/without'), [[T('البند', 'Item'), T('بدون', 'Without'), T('مع القرض', 'With')],
          [T('إيرادات', 'Revenue'), C.is0.rev, C.is1.rev], [T('مصروفات', 'Expenses'), C.is0.exp, C.is1.exp], [T('صافي ربح', 'Net profit'), C.is0.ni, C.is1.ni]]]], 'loan.xlsx'); };
    const p = $('loan-p'); if (p) p.onclick = () => { const r = $('printroot'); const v0 = document.getElementById('view'), cl = v0.cloneNode(true), o0 = v0.querySelectorAll('input,select,textarea'), c0 = cl.querySelectorAll('input,select,textarea');
      c0.forEach((el, i) => { const sp = document.createElement('span'); sp.textContent = o0[i] ? (o0[i].tagName === 'SELECT' ? (o0[i].selectedOptions[0] || {}).text || '' : o0[i].value) : ''; el.replaceWith(sp); });
      cl.querySelectorAll('button').forEach(el => el.remove()); r.innerHTML = '<div class="rp">' + cl.innerHTML + (window.__RPFOOT ? window.__RPFOOT() : '') + '</div>';
      document.body.classList.add('printing'); setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 100); };
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['loans', '🏦 القروض']); EXT.views.loans = view; EXT.binds.loans = bind;
  window.__LOANCALC = calc;
})();
