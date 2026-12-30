/* exp-ui.js - colored expenses report + dashboard from the loaded journal lines: totals, partners, custodies, cost centers, charts; print/PDF + Excel. Runs only in this browser. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const COL = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#17becf', '#bcbd22', '#0b6e4f', '#c2185b', '#7f7f7f'];
  const F = { from: '', to: '' }; try { const pd = localStorage.getItem('rh_period_default'); const y = new Date().getFullYear(); if (pd === 'year') { F.from = y + '-01-01'; F.to = y + '-12-31'; } else if (pd === 'lastyear') { F.from = (y - 1) + '-01-01'; F.to = (y - 1) + '-12-31'; } } catch (e) { }
  let TWO = true; // every report shows both prepared-by names
  const natOf = l => String((l && l.acctType) || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const isRevL = l => /^(income|income_other|other_income)$/.test(natOf(l)) ? true : /^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/.test(natOf(l)) ? false : /^4/.test(l.code); // Odoo nature beats Daftra code prefix
  const grpL = l => { const t = natOf(l); if (/^(asset_|current_assets|fixed_assets|non_current_assets|bank_and_cash|receivable|prepayments)/.test(t)) return '1'; if (/^(liability_|current_liabilities|non_current_liabilities|payable|credit_card)/.test(t)) return '2'; if (/^(equity|equity_unaffected|current_year_earnings)$/.test(t)) return '3'; if (isRevL(l)) return '4'; if (/^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/.test(t)) return '5'; return String(l.code || '')[0] || ''; };
  const isExp = l => /^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/.test(natOf(l)) ? true : /^(income|income_other|other_income)$/.test(natOf(l)) ? false : /^[56]/.test(l.code) || (!/^[1-4]/.test(l.code) && /مصروف|مصاريف|تكلفة|expense|cost/i.test(l.acct));
  // Operating vs other: operating revenue 41x, operating expenses 5xx. Other = 42x-49x revenue,
  // 6xx expenses, or accounts named أخرى/تمويل/فوائد/بيع أصول. Net = operating result + other net.
  const isOtherRev = l => isRevL(l) && (/^4[2-9]/.test(l.code) || /أخرى|اخرى|تمويل|فوائد|بيع أصول|بيع اصول|other|finance|interest/i.test(l.acct || ''));
  const isOtherExp = l => isExp(l) && (/^6/.test(l.code) || /أخرى|اخرى|تمويل|فوائد|بيع أصول|بيع اصول|other|finance|interest/i.test(l.acct || ''));
  const opSplit = lines => { let oR=0,oE=0,xR=0,xE=0; (lines||[]).forEach(l=>{ const dr=(l.dr!==undefined?l.dr:(l.drc||0)/100), cr=(l.cr!==undefined?l.cr:(l.crc||0)/100);
    if (isRevL(l)) { if (isOtherRev(l)) xR+=cr-dr; else oR+=cr-dr; }
    else if (isExp(l)) { if (isOtherExp(l)) xE+=dr-cr; else oE+=dr-cr; } });
    const r2=v=>Math.round(v*100)/100; return { opRev:r2(oR), opExp:r2(oE), opProfit:r2(oR-oE), otherRev:r2(xR), otherExp:r2(xE), otherNet:r2(xR-xE) }; };
  // capital purchase: net debit on an asset account (1xxx) that carries a cost center, excluding cash/bank/custody/partner/receivable/VAT/inventory-type accounts
  const isCap = l => !!l.cc && /^1/.test(l.code) && !isCust(l) && !isPartner(l) && !/بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|مدين|ذمم|ضريب|مخزون|bank|cash|treasury|receivable|vat|tax|inventory/i.test(l.acct);
  const isCust = l => /عهد|custody|petty/i.test(l.acct);
  const hasJari = s => /(^|[\s\-:()\/])(ال)?جاري(?=$|[\s\-:()\/])/.test(String(s || '')); // whole word جاري/الجاري only: التجارية/تجاري must never match
  const isPartner = l => !isCust(l) && !(/^(2211|12041)/.test(String(l.code || '')) && !/جاري\s+(الشريك|الشركاء)/.test(l.acct || '')) && (/شريك|شركاء|partner|owner|مالك/i.test(l.acct) || /^1212/.test(String(l.code || '')) || (hasJari(l.acct) && /^(33|34)/.test(String(l.code || '')))); // name, chart code 1212, or جاري under partner equity codes // an account matching both (e.g. "عهدة الشريك") is a custody, counted once

  // STRICT year-end closing verdict — the ONLY entries excluded from headline income.
  // A mid-year entry merely NAMED قيد إقفال (e.g. COGS/inventory settlement 0249 on 2026-06-08,
  // 409,936.20) is OPERATING and stays in expenses. Exclusion requires ALL of: year-end date,
  // explicit closing text or zeroing pattern, equity/retained-earnings counter, revenue AND
  // expense lines, no operating counter (cash/bank/inventory/supplier/customer), and the entry
  // actually zeroes >=90% of its P&L accounts in scope. Uncertain => not excluded.
  const closingVerdict = (es, plTotals) => {
    const val = l => (l.drc !== undefined || l.crc !== undefined) ? ((l.drc || 0) - (l.crc || 0)) : (((l.dr || 0) - (l.cr || 0)) * 100);
    const date = String((es[0] || {}).date || '');
    const yearEnd = /-12-(?:2[8-9]|3[01])$/.test(date) || /-01-01$/.test(date);
    const name = es.map(l => String(l.es || '')).join(' '), txt = es.map(l => String(l.es || '') + ' ' + String(l.ds || '')).join(' ');
    const explicit = /(قيد\s+(?:ال)?إقفال|إقفال\s+(?:السنة|نهاية\s+السنة|الحسابات)|إغلاق\s+(?:السنة|نهاية\s+السنة)|ترحيل\s+(?:الأرباح|الارباح|الخسائر)|closing\s+entry|year[- ]end\s+closing)/i.test(txt) || /^\s*(?:قيد\s+)?(?:ال)?(?:إقفال|اقفال)(?:\s|$|[-:])/.test(name);
    const eqLines = es.filter(l => /^3/.test(l.code) || /أرباح\s+(?:مبقاة|محتجزة|مرحلة)|retained\s+earnings/i.test(l.acct || ''));
    const eqAmt = eqLines.reduce((t, l) => t + Math.abs(val(l)), 0);
    const pl = es.filter(l => isRevL(l) || isExp(l));
    const hasRev = pl.some(l => isRevL(l)), hasExp = pl.some(l => isExp(l));
    const opCounter = es.filter(l => /^[12]/.test(l.code) && Math.abs(val(l)) > 50);
    const ac = {}; pl.forEach(x => { ac[x.code] = (ac[x.code] || 0) + val(x); });
    const cs = Object.keys(ac).filter(c => Math.abs(ac[c]) >= 10000);
    const zeroed = cs.length ? cs.filter(c => Math.abs((plTotals || {})[c] || 0) <= 500).length / cs.length : 0;
    const reasons = [];
    if (!yearEnd) reasons.push('تاريخه ' + date + ' مش نهاية سنة');
    if (!eqAmt) reasons.push('مفيش طرف حقوق ملكية/أرباح مرحلة');
    if (opCounter.length) reasons.push('طرفه المقابل تشغيلي (' + opCounter.map(l => l.code + ' ' + l.acct).join('، ') + ')');
    if (!hasRev && !hasExp) reasons.push('مفيش حسابات دخل بيقفلها');
    if (!cs.length || zeroed < 0.9) reasons.push('مش بيصفّر حسابات الدخل');
    if (!explicit && cs.length < 3) reasons.push('مش مذكور إقفال ومش نمط تصفير كامل');
    const oppositeSide = pl.every(l => isRevL(l) ? val(l) >= -50 : val(l) <= 50); // closing debits revenue / credits expenses
    const close = yearEnd && eqAmt > 50 && (hasRev || hasExp) && !opCounter.length && cs.length >= 1 && oppositeSide && (explicit ? true : (zeroed >= 0.9 && cs.length >= 3 && hasRev && hasExp));
    return { close, explicit, yearEnd, date, zeroed, accounts: cs.length,
      reason: close ? 'إقفال نهاية سنة مؤكد: تاريخ ' + date + '، يصفّر الإيرادات والمصروفات ويرحّل لحقوق الملكية/الأرباح المرحلة، وبدون طرف تشغيلي'
        : 'مش إقفال نهاية سنة (' + reasons.join('؛ ') + ') فهو تشغيلي ويدخل المصروفات' };
  };
  const PH = () => { try { return localStorage.getItem('rh-photo') || ''; } catch (e) { return ''; } };
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const foot = () => '<div style="margin-top:22px;border-top:2px solid #14285a;padding-top:12px;display:flex;align-items:center;gap:12px;page-break-inside:avoid">' + (PH() ? '<img src="' + PH() + '" style="width:70px;height:70px;border-radius:50%;object-fit:cover">' : '') + '<div>' + (CO() ? '<div style="font-size:13px;font-weight:700;color:#14285a;margin-bottom:6px">' + T('الشركة: ', 'Company: ') + esc(CO()) + '</div>' : '') + '<div style="font-size:11px;color:#555">' + T('إعداد', 'Prepared by') + '</div><div style="font-size:16px;font-weight:700;color:#14285a">' + (TWO ? T('أحمد المغازي ومحمد اللواتي', 'Ahmed El-Moghazy and Mohamed Al-Lawati') : T('أحمد المغازي', 'Ahmed El-Moghazy')) + '</div></div></div>';
  const photoBtn = () => '<label class="btn" style="cursor:pointer">📷 ' + (PH() ? T('تغيير صورتي', 'Change my photo') : T('إضافة صورتي', 'Add my photo')) + '<input type="file" id="ex-ph" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0"></label>';
  try { document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('.rh-class-review'); if (!b) return; try { window.__S.tab = 'notes'; window.__render(); window.scrollTo(0, 0); } catch (er) { } }); } catch (e) { }
  function bindPhoto() { const i = document.getElementById('ex-ph'); if (i) i.addEventListener('change', () => { const f = i.files[0]; if (!f) return; const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, 240 / Math.min(im.width, im.height)); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); try { localStorage.setItem('rh-photo', c.toDataURL('image/jpeg', 0.85)); } catch (e) { } window.__render(); }; im.src = URL.createObjectURL(f); }); }
  const printNow = html => { const r = document.getElementById('printroot'); if (!r || !html) { H().toast(T('لا توجد بيانات للطباعة / PDF', 'No data to print / PDF')); return; } r.innerHTML = html; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); H().toast(T('جارٍ فتح نافذة الطباعة: اختر «حفظ كـ PDF» لحفظ التقرير. لو لم تظهر النافذة، اسمح بالنوافذ المنبثقة أو جرّب Excel.', 'Opening print dialog: choose Save as PDF. If nothing appears, allow popups or use Excel.')); let done = false; const back = () => { if (done) return; done = true; document.title = t0; document.body.classList.remove('printing'); window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => { try { window.print(); } catch (e) { back(); H().toast(T('المتصفح منع الطباعة. جرّب Excel أو اسمح بالنوافذ المنبثقة.', 'Browser blocked printing. Try Excel or allow popups.')); } setTimeout(back, 60000); }, 150); };
  const NOCC = () => T('بدون مركز تكلفة', 'No cost center');
  const C100 = x => (x / 100) || 0; // cents (possibly fractional from sub-cent lines) -> currency, exact; rounding is display-only via fmt
  const nz = l => ((l.drc || 0) !== 0 || (l.crc || 0) !== 0);
  let _rdCache = null;
  function reportData() {
    const S = window.__STMT; if (!S || !S.lines) return null; let L0; try { L0 = S.lines(); } catch (e) { L0 = null; } if (!L0 || !L0.length) return null;
    // Same parsed lines + same period = same report data. Recomputing this on
    // every page/render (grouping, closing verdicts, partners) froze the tab
    // (Chrome "wait or exit") on large journals.
    if (_rdCache && _rdCache.lines === L0 && _rdCache.from === F.from && _rdCache.to === F.to) return _rdCache.D;
    const _Lsrc = L0; // z124: cache key must be the SOURCE array identity; L0 is reassigned by filter below, storing the filtered array made the cache never hit and every analysis recomputed everything (>10 min hang)
    const reportRows = L0;
    const jkey = l => l.reportKey || 'source-row:' + l.row;
    L0 = L0.filter(nz);
    const META = window.__STMTMETA || {};
    const inP = d => (!F.from || d >= F.from) && (!F.to || d <= F.to);
    // entries grouped by full key on ALL data; an entry is used for matching if any of its lines is in the period.
    // Headline numbers (totals, accounts, months, cost centers, list, dates) use ONLY the lines inside the period.
    const all = {}; L0.forEach(l => { (all[jkey(l)] = all[jkey(l)] || []).push(l); });
    const ent = {}; let hidden = 0;
    Object.keys(all).forEach(k => { const es = all[k]; if (es.some(l => inP(l.date))) { ent[k] = es; if (es.some(l => !inP(l.date))) hidden++; } });
    let L = L0.filter(l => inP(l.date)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row);
    // Candidate year-end closing entries (pattern only, never confirmed here). Booked P&L stays exactly as recorded; an adjusted preview is shown beside it.
    const closing = [];
    { const isPL = l => isRevL(l) || isExp(l), cn = {}, inPeriodEntries=new Map();
      for(const l of L){const k=jkey(l);if(!inPeriodEntries.has(k))inPeriodEntries.set(k,[]);inPeriodEntries.get(k).push(l);}
      L.forEach(l => { if (isPL(l)) { const y=String(l.date).slice(0,4); cn[y]=cn[y]||{}; cn[y][l.code]=(cn[y][l.code]||0)+(l.drc||0)-(l.crc||0); } });
      inPeriodEntries.forEach((es,k) => { const d0=String(es[0].date||''); const y=/ -01-01$/.test(' '+d0)?String(+d0.slice(0,4)-1):d0.slice(0,4); const v = closingVerdict(es, cn[y]||{}); if (!v.close) return;
        const g = es.filter(isPL).reduce((t,x)=>t+(x.drc||0)+(x.crc||0),0);
        closing.push({ key: k, no: es[0].no || '', date: es[0].date, gross: C100(g / 2), accounts: v.accounts, reason: v.reason }); }); }
    const opn = F.from ? L0.filter(l => l.date < F.from) : []; // opening = every custody/partner line before the period start, whatever its entry
    const D = { closing, total: 0, n: 0, byAcct: {}, byMonth: {}, byCC: {}, partners: {}, custodies: {}, big: [], from: '', to: '', warn: [], hidden, empty: !L.length };
    const ds = L.map(l => l.date).sort(); D.from = F.from || ds[0] || ''; D.to = F.to || ds[ds.length - 1] || '';
    { const today = new Date().toISOString().slice(0,10); D.asOf = F.to || (D.to && (Date.parse(today)-Date.parse(D.to)) <= 45*86400000 && today > D.to ? today : D.to); } // z62: recent open period ages to today; stale historical export ages to its last journal
    if (closing.length) D.warn.push(T('يوجد ' + closing.length + ' قيد مرشّح أن يكون إقفال نهاية سنة (' + closing.map(c => (c.no || 'بدون رقم') + ' بتاريخ ' + c.date).join('، ') + ') — ' + closing.map(c=>c.reason).join('؛ ') + '. قائمة الدخل الرئيسية تعرض نتيجة التشغيل قبل الإقفال (بدون قيد الإقفال)، ومطابقة الإقفال منفصلة تحت قائمة الدخل. لم يتغير أي قيد.', closing.length + ' entry may be a year-end closing entry (' + closing.map(c => (c.no || 'no number') + ' dated ' + c.date).join(', ') + ') because it zeroes the income and expense accounts. The headline income statement shows the pre-closing operating result (excluding the closing entry); the closing reconciliation sits separately under it. No entry was changed.'));
    if (D.empty) D.warn.push(T('لا توجد قيود داخل الفترة المختارة. المعروض الأرصدة الافتتاحية فقط.', 'No entries inside the selected period. Only opening balances are shown.'));
    if (META.blankNo) D.warn.push(T(META.blankNo + ' سطر بلا رقم قيد: لا يمكن ربطه بباقي أسطر قيده، ويُعامل كل سطر كقيد مستقل (قد يؤثر على تقدير العهد والشركاء والتكرارات).', META.blankNo + ' lines have no entry number: they cannot be tied to their entry and each is treated as its own entry (this can affect the custody/partner estimate and repeat checks).'));
    if (META.noCur) D.warn.push(T('الملف لا يحتوي عمود العملة: تُفترض عملة واحدة لكل الأسطر، فإن كانت هناك عملات متعددة فالمجاميع غير موثوقة.', 'The file has no currency column: one currency is assumed for all lines. If several currencies exist, totals are not reliable.'));
    if (META.badDates) D.warn.push(T(META.badDates + ' سطر بتاريخ غير مفهوم تم استبعاده. التواريخ تُقرأ بصيغة يوم/شهر/سنة أو سنة-شهر-يوم.', META.badDates + ' lines with an unreadable date were excluded. Dates are read as day/month/year or year-month-day.'));
    if (META.unclassified) D.warn.push(T('تنبيه: ' + META.unclassified + ' سطر بدون كود حساب مصنّف (الكود لازم يبدأ بـ 1 أصول، 2 التزامات، 3 حقوق ملكية، 4 إيرادات، 5 أو 6 مصروفات). الأعمدة المعتمدة: التاريخ، رقم القيد، كود الحساب، الحساب، مدين، دائن، مركز التكلفة.', 'Warning: ' + META.unclassified + ' lines have no classified account code (codes start 1 assets, 2 liabilities, 3 equity, 4 revenue, 5/6 expenses). Expected columns: date, entry no., account code, account, debit, credit, cost center.'));
    if (hidden) D.warn.push(T(hidden + ' قيد تمتد أسطره على حدّ الفترة: الأرقام الرئيسية تحسب الأسطر داخل الفترة فقط، وأسطر ما قبل الفترة تدخل الرصيد الافتتاحي؛ نطاق التقرير لا يثبت اكتمال المصدر.', hidden + ' entries have lines across the period edge: headline numbers count only lines inside the period, earlier lines go to the opening balance; the period does not establish completeness.'));
    let tot = 0; const exA = {}, exM = {}, exC = {}, exK = { op: 0, close: 0, adj: 0 }, exMK = {}; let noCCv = 0, noCCn = 0;
    // Expense kind: OPERATING IS THE DEFAULT. A credit expense line (discount, allocation, partner-paid,
    // accrual reversal inside a normal entry) stays operating net. Closing is ONLY an entry explicitly
    // named/described as closing (قيد إقفال / إغلاق السنة / ترحيل الأرباح) with an equity/retained-earnings
    // counter at year end, or an entry whose name itself is closing. Settlements/reversals are separate
    // ONLY when explicitly described عكسي/تسوية/إلغاء. Evidence phrase is kept for the drill-down.
    const entKind = {};
    { const byEnt = {}; L.forEach(l => { (byEnt[jkey(l)] = byEnt[jkey(l)] || []).push(l); });
      const closeNameRe = /^\s*(?:قيد\s+)?(?:ال)?(?:إقفال|اقفال)(?:\s|$|[-:])|^\s*(?:closing(?:\s+entry)?|year[- ]end\s+closing)\s*$/i;
      const closeTxtRe = /(قيد\s+(?:ال)?إقفال|إقفال\s+(?:السنة|نهاية\s+السنة|الحسابات)|إغلاق\s+(?:السنة|نهاية\s+السنة)|ترحيل\s+(?:الأرباح|الارباح|الخسائر)|closing\s+entry|year[- ]end\s+closing)/i;
      const adjTxtRe = /(عكسي|تسوية|إلغاء|الغاء|\breversal\b|\bcancel(?:lation|led)?\b)/i;
      const plTotAll = {}; L.forEach(l => { if (isRevL(l) || isExp(l)) { const y=String(l.date).slice(0,4); plTotAll[y]=plTotAll[y]||{}; plTotAll[y][l.code]=(plTotAll[y][l.code]||0)+(l.drc||0)-(l.crc||0); } });
      Object.keys(byEnt).forEach(k => { const es = byEnt[k];
        const entryName = es.map(l => String(l.es || '')).join(' ');
        const allTxt = es.map(l => String(l.es || '') + ' ' + String(l.ds || '')).join(' ');
        const counterEquity = es.some(l => /^3/.test(l.code) || /أرباح\s+(?:مبقاة|محتجزة|مرحلة)|retained\s+earnings/i.test(l.acct || ''));
        const yearEnd = es.some(l => /-12(?:-|$)/.test(String(l.date || '')) || /-01-01$/.test(String(l.date || '')));
        const nameHit = entryName.match(closeNameRe), txtHit = allTxt.match(closeTxtRe), adjHit = allTxt.match(adjTxtRe);
        const d0=String(es[0].date||''); const vy=/-01-01$/.test(d0)?String(+d0.slice(0,4)-1):d0.slice(0,4); const verdict = closingVerdict(es, plTotAll[vy]||{});
        if (verdict.close) entKind[k] = ['close', 'closeStrict', verdict.reason];
        else if (nameHit || txtHit) entKind[k] = ['op', 'midyearClosingOp', verdict.reason]; // named closing but not year-end: operating (COGS/inventory settlement)
        else if (adjHit) entKind[k] = ['adj', 'adjTxt', adjHit[1]];
        else entKind[k] = ['op', 'op', ''];
      }); }
    const expKindOf = l => { const kd = entKind[jkey(l)] || ['op', 'op', ''];
      if (kd[0] === 'op' && ((l.drc || 0) - (l.crc || 0)) < 0) return ['op', 'opCredit', ''];
      return kd; };
    L.forEach(l => { if (isExp(l)) { const v = (l.drc || 0) - (l.crc || 0); tot += v; D.n++; const a = l.code + ' - ' + l.acct; exA[a] = (exA[a] || 0) + v; const m = String(l.date).slice(0, 7); exM[m] = (exM[m] || 0) + v; const c = l.cc || NOCC(); exC[c] = (exC[c] || 0) + v;
      const kd = expKindOf(l); if (!l.cc && kd[0] === 'op') { noCCv += v; noCCn++; } // no-cost-center share is about operating spend, closing/settlement lines excluded
      exK[kd[0]] += v; const mk = exMK[m] = exMK[m] || { op: 0, close: 0, adj: 0 }; mk[kd[0]] += v;
      D.big.push({ date: l.date, no: l.no || '', acct: a, ds: l.ds, es: l.es || '', cc: l.cc || '', v: v / 100, row: l.row, src: l.src, kind: kd[0], why: kd[1], ev: kd[2] || '' }); } });
    D.expKind = { op: C100(exK.op), close: C100(exK.close), adj: C100(exK.adj), net: C100(exK.op + exK.close + exK.adj) };
    D.byMonthKind = {}; Object.keys(exMK).forEach(m => D.byMonthKind[m] = { op: C100(exMK[m].op), close: C100(exMK[m].close), adj: C100(exMK[m].adj), net: C100(exMK[m].op + exMK[m].close + exMK[m].adj) });
    D.noCC = { amt: C100(noCCv), n: noCCn };
    { // Closing entries (explicit قيد إقفال OR candidate that zeroes P&L) are EXCLUDED from the headline
      // income statement: filtering a closed year must show pre-closing revenue/expenses/result, not zeros.
      // Booked (post-closing) figures stay in the reconciliation below the income statement.
      const ck = new Set(closing.map(c => c.key));
      Object.keys(entKind).forEach(k => { if (entKind[k][0] === 'close') ck.add(k); });
      D.closeKeys = ck;
      let ar = 0, ae = 0, br = 0; const incA = {};
      L.forEach(l => { if (isRevL(l)) br += (l.crc || 0) - (l.drc || 0);
        if (ck.has(jkey(l))) return;
        if (isRevL(l)) ar += (l.crc || 0) - (l.drc || 0);
        else if (isExp(l)) { const v = (l.drc || 0) - (l.crc || 0); ae += v; const a = l.code + ' - ' + l.acct; incA[a] = (incA[a] || 0) + v; } });
      D.incByAcct = {}; Object.keys(incA).forEach(k => D.incByAcct[k] = C100(incA[k]));
      const cent = [...ck].map(k => { const es = L.filter(l => jkey(l) === k); if (!es.length) return null; const c0 = closing.find(c => c.key === k); return { key: k, no: es[0].no || '', date: es[0].date, explicit: true, reason: (entKind[k] && entKind[k][2]) || (c0 && c0.reason) || '', gross: c0 ? c0.gross : C100(es.filter(l=>isRevL(l)||isExp(l)).reduce((t,x)=>t+(x.drc||0)+(x.crc||0),0)/2) }; }).filter(Boolean);
      const osp = opSplit(L.filter(l => !ck.has(jkey(l))));
      D.income = { ...osp, rev: C100(ar), exp: C100(ae), ni: C100(ar - ae), bookedRev: C100(br), bookedExp: C100(tot), bookedNi: C100(br - tot),
        closeRev: C100(br - ar), closeExp: C100(tot - ae), entries: cent };
      D.adj = cent.length ? { rev: D.income.rev, exp: D.income.exp, ni: D.income.ni, bookedRev: D.income.bookedRev, bookedExp: D.income.bookedExp, bookedNi: D.income.bookedNi, entries: cent } : null; }
    D.total = C100(tot); [[exA, D.byAcct], [exM, D.byMonth], [exC, D.byCC]].forEach(([f, t]) => Object.keys(f).forEach(k => t[k] = C100(f[k])));
    const accountKey = l => JSON.stringify([l.reportCompany || '', l.code, l.acct]);
    D.accountKey = accountKey;
    const P = (o, l) => { const k = accountKey(l); return o[k] = o[k] || { name: l.acct, code: l.code, odr: 0, ocr: 0, dr: 0, cr: 0 }; };
    const bucket = l => isCust(l) ? D.custodies : isPartner(l) ? D.partners : null; // one rule, used everywhere
    opn.forEach(l => { const t = bucket(l); if (t) { const p = P(t, l); p.odr += l.drc; p.ocr += l.crc; } });
    L.forEach(l => { const t = bucket(l); if (t) { const p = P(t, l); p.dr += l.drc; p.cr += l.crc; } });
    [D.partners, D.custodies].forEach((o, ix) => Object.keys(o).forEach(k => { const p = o[k], sg = ix === 0 ? -1 : 1; // partner: cr-dr ; custody: dr-cr
      p.open = C100(sg * (p.odr - p.ocr)); p.move = C100(sg * (p.dr - p.cr)); p.close = C100(sg * ((p.odr - p.ocr) + (p.dr - p.cr)));
      p.dr = C100(p.dr); p.cr = C100(p.cr); p.hasOpenEntries = (p.odr + p.ocr) !== 0; }));
    D.opnAll = F.from ? L0.filter(l => l.date < F.from) : []; D.L = L; D.reportRows = reportRows; D.jkey = jkey; D.big.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    _rdCache = { lines: _Lsrc, from: F.from, to: F.to, D }; return D;
  }
  function data() { const D = reportData(); return scopeIssue(D) ? null : D; }
  // Audit/notes must run ON dirty data: unbalanced or unclassified entries are findings, not blockers.
  function dataAudit() { const D = reportData(); if (!D) return null; scopeIssue(D); return D; } // audit runs on dirty data: findings are warnings, never blockers
  window.__EXPDATA = dataAudit; window.__FU = { data: () => { const D = data(); return D && fuData(D); } }; window.__RHRESETPERIOD = () => { F.from = ''; F.to = ''; }; window.__RPFOOT = () => foot();
  const tieBox = D => { if (!D || !D.L) return ''; const META = window.__STMTMETA || {}; let dr = 0, cr = 0; const tieEntries = new Set(D.L.map(l => (l.date || '') + '|' + (l.no || ''))).size; D.L.forEach(l => { dr += l.dr || 0; cr += l.cr || 0; }); const ok = Math.abs(dr - cr) < 0.01, rej = (META && META.badDates) || 0; return '<div style="margin:6px 0;font-size:12px;color:' + (ok ? '#0b6e4f' : '#c2185b') + '">' + T('مطابقة البيانات: عدد الأسطر ' + D.L.length + ' في ' + tieEntries + ' قيد' + '، المدين ' + fmt(dr) + '، الدائن ' + fmt(cr) + (ok ? ' (متوازن)' : ' (فرق ' + fmt(dr - cr) + ': راجع الملف أو الفترة)') + '، أسطر مستبعدة بسبب التاريخ: ' + rej, 'Tie-out: ' + D.L.length + ' lines in ' + tieEntries + ' entries, debit ' + fmt(dr) + ', credit ' + fmt(cr) + (ok ? ' (balanced)' : ' (difference ' + fmt(dr - cr) + ')') + ', rows rejected for date: ' + rej) + '</div>'; };
  const warnBox0 = D => { const w = D && D.warn ? D.warn.slice() : []; if (D && D.gateWarnings) D.gateWarnings.forEach(x => { if (!w.includes(x)) w.push(x); }); if (D && D.unverifiedClass) w.push(T('تنبيه بسيط: ' + D.unverifiedClass + ' سطر تصنيفه من كود الحساب بس (مش معتمد من الدليل). الأرقام شغالة، راجع التصنيف قبل الاعتماد النهائي.', 'Note: ' + D.unverifiedClass + ' lines are classified by account code only. Figures work; verify classification before final reliance.')); return w.length ? '<div style="margin:8px 0;padding:6px 8px;background:#fff3e0;border:1px solid #ff9800;border-radius:6px;font-size:12px;line-height:1.7">' + w.map(x => '⚠ ' + esc(x)).join('<br>') + (D && D.unverifiedClass ? ' <button type="button" class="btn rh-class-review" style="font-size:12px;padding:2px 10px">🔎 ' + T('مراجعة التصنيف (تقارير Audit)', 'Review classification (Audit)') + '</button>' : '') + '</div>' : ''; };
  const warnBox = D => tieBox(D) + warnBox0(D);
  const sorted = o => Object.keys(o).map(k => [k, +o[k] || 0]).sort((a, b) => b[1] - a[1]);
  const pct = (v, t) => t > 0 ? (100 * v / t).toFixed(1) + '%' : T('غير متاح','Not available');
  const isoNum = v => '<bdi dir="ltr">'+v+'</bdi>';
  const isoCell = v => /^-?[0-9][0-9,.]*%?$/.test(String(v).replace(/<\/?b>/g,'')) ? isoNum(v) : v;
  const card = (t,v,c) => '<div class="rh-review-kpi" style="--rh-kpi-accent:'+c+'"><div>'+t+'</div><strong>'+isoCell(v)+'</strong></div>';
  function hbars(items, total) { const mx = Math.max.apply(null, items.map(x => x[1]).concat([1])); return items.map((x, i) => '<div style="display:flex;align-items:center;gap:8px;margin:3px 0"><div style="width:42%;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x[0]) + '</div><div style="flex:1;background:#eef1f6;border-radius:4px"><div style="height:16px;width:' + Math.max(1, 100 * x[1] / mx) + '%;background:' + COL[i % COL.length] + ';border-radius:4px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div></div><div style="width:120px;font-size:12px;text-align:end">' + fmt(x[1]) + (total ? ' · ' + pct(x[1], total) : '') + '</div></div>').join(''); }
  function vbars(items) { const mx = Math.max.apply(null, items.map(x => x[1]).concat([1])); return '<div style="display:flex;align-items:flex-end;gap:8px;height:170px;border-bottom:1px solid #999;padding-top:8px">' + items.map((x, i) => '<div style="flex:1;text-align:center;font-size:10px"><div>' + fmt(x[1]) + '</div><div style="height:' + Math.max(2, 130 * x[1] / mx) + 'px;background:' + COL[i % COL.length] + ';border-radius:4px 4px 0 0;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div></div>').join('') + '</div><div style="display:flex;gap:8px">' + items.map(x => '<div style="flex:1;text-align:center;font-size:10px">' + esc(x[0]) + '</div>').join('') + '</div>'; }
  function donut(items, total) { let off = 0; const R = 70, C = 2 * Math.PI * R; const arcs = items.map((x, i) => { const len = total ? C * x[1] / total : 0; const s = '<circle r="' + R + '" cx="90" cy="90" fill="none" stroke="' + COL[i % COL.length] + '" stroke-width="34" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 90 90)"/>'; off += len; return s; }).join(''); return '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><svg width="180" height="180" viewBox="0 0 180 180" style="-webkit-print-color-adjust:exact;print-color-adjust:exact">' + arcs + '<text x="90" y="95" text-anchor="middle" font-size="13" fill="#14285a">' + fmt(total) + '</text></svg><div style="font-size:12px">' + items.map((x, i) => '<div><span style="display:inline-block;width:11px;height:11px;background:' + COL[i % COL.length] + ';border-radius:2px;margin-inline-end:6px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></span>' + esc(x[0]) + ' · ' + isoNum(pct(x[1], total)) + '</div>').join('') + '</div></div>'; }
  const tbl = (head, rows, cls) => '<table' + (cls ? ' class="' + cls + '"' : '') + ' style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:6px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:5px 6px;border-bottom:1px solid #e3e7f0">' + isoCell(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  const sec = (t, b) => '<div style="margin:14px 0;page-break-inside:avoid"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  function byAccount(D) {
    const G = {}; D.big.forEach(x => { (G[x.acct] = G[x.acct] || []).push(x); });
    const ks = Object.keys(G).map(k => [k, G[k].reduce((t, x) => t + x.v, 0)]).sort((p, q) => q[1] - p[1]);
    const row = 'display:flex;gap:10px;align-items:center;padding:6px 8px;border-bottom:1px solid #e3e7f0;font-size:13px';
    let h = '<div style="border:1px solid #d5dbe8;border-radius:8px;overflow:hidden"><div style="' + row + ';background:#14285a;color:#fff;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact"><div style="flex:1">' + T('الحساب', 'Account') + '</div><div style="width:60px;text-align:center">' + T('العدد', 'Count') + '</div><div style="width:120px;text-align:end">' + T('الإجمالي', 'Total') + '</div><div style="width:70px;text-align:end">' + T('النسبة', 'Share') + '</div></div>';
    ks.forEach(k => {
      const es = G[k[0]].slice().sort((p, q) => String(p.date).localeCompare(String(q.date))), seen = {}; let dup = 0; es.forEach(x => { const id = [x.date, x.no, x.v, x.cc, x.ds].join('|'); if (seen[id]) dup++; seen[id] = 1; });
      h += '<details data-expense-account style="border-bottom:1px solid #e3e7f0"><summary style="' + row + ';cursor:pointer;border:0"><div style="flex:1;font-weight:600">' + esc(k[0]) + (dup ? ' <span style="color:#c2185b;font-size:11px;font-weight:400" title="">⚠ ' + T(dup + ' سطر متطابق في (التاريخ، القيد، البيان، المبلغ). قد يكون سطرين حقيقيين في نفس القيد، راجع القيد في البرنامج. أرقام الأسطر والمصدر داخل التفاصيل', dup + ' line(s) identical in date, entry, description, amount. May be two real lines of the same entry, check the entry in the program. Row and source numbers are in the details') + '</span>' : '') + '</div><div style="width:60px;text-align:center">' + es.length + '</div><div style="width:120px;text-align:end;font-weight:600">' + fmt(k[1]) + '</div><div style="width:70px;text-align:end">' + pct(k[1], D.total) + '</div></summary>'
        + '<div style="padding:4px 10px 10px">' + tbl([T('التاريخ', 'Date'), T('القيد', 'Entry'), T('البيان', 'Description'), T('مركز التكلفة', 'Cost center'), T('المبلغ', 'Amount'), T('سطر الملف', 'File row'), T('رقم المصدر', 'Source no.')], es.map(x => [esc(x.date), esc(x.no), esc(x.ds), esc(x.cc), fmt(x.v), esc(x.row || ''), esc(x.src || '')])) + '</div></details>';
    });
    return h + '<div style="' + row + ';background:#eef1f6;font-weight:700"><div style="flex:1">' + T('إجمالي المصروفات', 'Total expenses') + '</div><div style="width:60px;text-align:center">' + D.n + '</div><div style="width:120px;text-align:end">' + fmt(D.total) + '</div><div style="width:70px;text-align:end">' + (D.total > 0 ? '100%' : T('غير متاح','Not available')) + '</div></div></div>';
  }
  const anchor = () => { try { const L = window.__STMT.lines(); return L.map(l => l.date).sort().pop() || ''; } catch (e) { return ''; } };
  const D0from = () => { try { return window.__STMT.lines().map(l => l.date).sort()[0] || '-'; } catch (e) { return '-'; } };
  function periodBar(D, full = false) {
    const a=anchor(), first=D0from();
    const firstYear=Number(first.slice(0,4)), lastYear=Number(a.slice(0,4)), years=lastYear>=firstYear && firstYear>0 ? Array.from({length:lastYear-Math.max(firstYear,lastYear-24)+1},(_,i)=>lastYear-i) : [];
    const chosen = years.find(y=>F.from===y+'-01-01' && F.to===y+'-12-31');
    const yearSelect = full && years.length ? '<label><b>'+T('سنة ميلادية','Calendar year')+'</b> <select id="ex-year"><option value="">'+T('اختر سنة','Choose a year')+'</option>'+years.map(y=>'<option value="'+y+'"'+(chosen===y?' selected':'')+'>'+y+'</option>').join('')+'</select></label> ' : '';
    const boundary=(F.from && first!=='-' && F.from<first)||(F.to && a && F.to>a);
    const incomplete=window.__DFSRC && (window.__DFP?.sourceListIncomplete || (!window.__DFP?.incAuto && window.__DFP?.src?.na));
    const coverageStatus=incomplete?T('التغطية: ناقصة حسب حالة الاستيراد', 'Coverage: import marked incomplete'):T('التغطية: غير مؤكدة', 'Coverage: unverified');
    const info=full ? '<div id="ex-coverage" style="font-size:12px;line-height:1.7;margin-top:5px"><strong data-coverage-status="'+(incomplete?'incomplete':'unverified')+'">'+coverageStatus+'</strong><br><b>'+T('نطاق تواريخ القيود المحمّلة:', 'Observed loaded journal dates:')+'</b> <bdi dir="ltr">'+esc(first)+' → '+esc(a||'-')+'</bdi><br>'+T('الفترة المختارة: ', 'Selected dates: ')+'<bdi dir="ltr">'+esc(F.from||first)+' → '+esc(F.to||a||'-')+'</bdi>'+(D?' | '+T('سطور الحركة داخل الفترة: ', 'Movement lines in period: ')+D.L.length:'')+'<br>'+(boundary?'<b>'+T('الفترة المختارة تمتد خارج تواريخ القيود الموجودة. ', 'Selected dates extend beyond the observed journal dates. ')+'</b>':'')+T('أول وآخر تاريخ لا يثبتان اكتمال الدفتر. التقرير لا يسحب قيودًا جديدة عند تغيير الفترة.', 'First and last dates do not prove ledger completeness. Changing the period does not fetch new journal lines.')+'</div>' : '<div style="font-size:11px;color:#555;margin-top:4px">'+T('البيانات المحمّلة من ','Loaded data: ')+esc(first)+' → '+esc(a||'-')+'</div>';
    return '<div style="background:#fff8e1;border:2px solid #ff9800;border-radius:10px;padding:10px 12px;margin-bottom:10px"><div style="font-weight:700;color:#14285a;margin-bottom:6px">📅 ' + T('اختر الفترة (كل الأرقام والنسب والرسوم والتحليل أدناه تخص هذه الفترة فقط)', 'Choose the period (all totals, %, charts and analysis below are for this period only)') + '</div><div class="row" style="flex-wrap:wrap;gap:8px;align-items:center"><label><b>' + T('من تاريخ', 'From date') + '</b> <input type="date" id="ex-f" value="' + F.from + '" style="font-size:14px"></label><label><b>' + T('إلى تاريخ', 'To date') + '</b> <input type="date" id="ex-t" value="' + F.to + '" style="font-size:14px"></label>' + yearSelect + '<button type="button" class="btn ex-pre" data-p="all"' + (!F.from&&!F.to?' aria-pressed="true"':' aria-pressed="false"') + '>'+T('مسح الفترة (الكل المحمّل)', 'Clear (all loaded)')+'</button></div>'+info+'</div>';
  }
  const syncPeriod = () => { // one chosen period across journal reports (comprehensive/expenses/cash flow/loss bridge/statements)
    try { if (window.__CFS) { window.__CFS.from = F.from; window.__CFS.to = F.to; } } catch (e) { }
    try { if (window.__LOSSB && window.__LOSSB.LB) { window.__LOSSB.LB.from = F.from; window.__LOSSB.LB.to = F.to; } } catch (e) { }
    try { if (window.__STMTST) { window.__STMTST.from = F.from; window.__STMTST.to = F.to; } } catch (e) { }
  };
  window.__RHPERIOD = () => ({ from: F.from, to: F.to });
  function bindPeriod() {
    document.querySelectorAll('.ex-pre').forEach(b=>b.onclick=()=>{F.from='';F.to='';syncPeriod();window.__render();});
    const y=document.getElementById('ex-year'); if(y)y.onchange=()=>{const yr=y.value;if(!/^\d{4}$/.test(yr))return;F.from=yr+'-01-01';F.to=yr+'-12-31';syncPeriod();window.__render();};
    const f = document.getElementById('ex-f'), t = document.getElementById('ex-t'); if (f) f.onchange = () => { F.from = f.value; syncPeriod(); window.__render(); }; if (t) t.onchange = () => { F.to = t.value; syncPeriod(); window.__render(); };
  }
  function report(D) {
    const ccs = sorted(D.byCC), accs = sorted(D.byAcct), mon = Object.keys(D.byMonth).sort().map(k => [k, D.byMonth[k]]);
    const pa = Object.keys(D.partners).map(k => [k, D.partners[k]]), cu = Object.keys(D.custodies).map(k => [k, D.custodies[k]]);

    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif">';
    h += '<h2 style="color:#14285a;margin:0">' + T('تقرير المصروفات', 'Expenses report') + '</h2><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + isoNum(esc(D.from)+' → '+esc(D.to)) + '</div>' + warnBox(D);
    const EK = D.expKind || { op: D.total, close: 0, adj: 0, net: D.total }, MK = D.byMonthKind || {};
    const WHY = { closeStrict: T('إقفال نهاية سنة مؤكد بالشروط كلها', 'Confirmed year-end closing (all conditions)'), midyearClosingOp: T('اسمه إقفال لكنه مش نهاية سنة: تشغيلي ويدخل المصروفات', 'Named closing but not year-end: operating, stays in expenses'), closeName: T('اسم القيد نفسه إقفال', 'Entry name is closing'), closeExplicit: T('بيانه إقفال/إغلاق سنة/ترحيل أرباح وطرفه المقابل حقوق ملكية آخر السنة', 'Explicit closing text with equity counter at year end'), adjTxt: T('بيانه صراحة عكسي/تسوية/إلغاء', 'Explicitly described reversal/settlement/cancellation'), opCredit: T('سطر دائن عادي بيقلل المصروف (خصم/توزيع/دفعه الشريك/عكس استحقاق) ويفضل تشغيلي صافي', 'Ordinary credit line reducing expense; stays operating net'), op: T('مصروف تشغيلي عادي (الأصل)', 'Normal operating expense (default)') };
    const noCCpct = EK.op > 0 && D.noCC ? Math.round(1000 * D.noCC.amt / EK.op) / 10 : null;
    const monK = Object.keys(MK).sort().map(m => [m, MK[m]]);
    const topOpMon = monK.length ? monK.reduce((a, x) => x[1].op > a[1].op ? x : a, monK[0]) : null;
    const negMon = monK.filter(x => x[1].net < -0.005);
    let sum = '<div style="background:#eef6ff;border:1px solid #93c5fd;border-radius:10px;padding:10px 12px;margin:10px 0;font-size:13.5px;line-height:2"><b>🧾 ' + T('الخلاصة ببساطة', 'In plain words') + '</b><ul style="margin:4px 0;padding-inline-start:20px">';
    sum += '<li>' + T('مصروفاتك التشغيلية الحقيقية في الفترة <b>' + fmt(EK.op) + '</b> في ' + D.n + ' بند مصروف. التشغيلية هي الأصل: أي سطر دائن عادي (خصم أو توزيع أو مصروف دفعه الشريك) بيقلل التشغيلية ويفضل جواها.', 'Real operating expenses <b>' + fmt(EK.op) + '</b> across ' + D.n + ' expense lines. Operating is the default; ordinary credit lines stay inside it.') + '</li>';
    if (Math.abs(EK.close || 0) > 0.005) sum += '<li>' + T('قيود <b>إقفال</b> صريحة بصافي <b>' + fmt(EK.close) + '</b>: دي مش مصروف جديد، دي بتصفّر حسابات المصروفات آخر السنة. الإقفال ما بيتحسبش إلا لو اسم القيد أو بيانه إقفال صراحة وطرفه حقوق ملكية آخر السنة.', 'Explicit <b>closing</b> entries net <b>' + fmt(EK.close) + '</b>; not new spending.') + '</li>';
    if (Math.abs(EK.adj) > 0.005) sum += '<li>' + T('قيود <b>تسويات وعكس</b> مكتوب في بيانها صراحة عكسي/تسوية/إلغاء بصافي <b>' + fmt(EK.adj) + '</b>.', 'Explicit <b>settlement/reversal</b> entries net <b>' + fmt(EK.adj) + '</b>.') + '</li>';
    sum += '<li>' + T('الصافي اللي بيظهر في التقرير <b>' + fmt(EK.net) + '</b> = تشغيلية + إقفال + تسويات وعكس.', 'Reported net <b>' + fmt(EK.net) + '</b> = operating + closing + settlements/reversals.') + '</li>';
    if (topOpMon) sum += '<li>' + T('أعلى شهر مصروفات تشغيلية: <b>' + esc(topOpMon[0]) + '</b> بمبلغ <b>' + fmt(topOpMon[1].op) + '</b>.', 'Highest operating month: <b>' + esc(topOpMon[0]) + '</b> at <b>' + fmt(topOpMon[1].op) + '</b>.') + '</li>';
    negMon.forEach(x => { sum += '<li>⚠ ' + T('شهر <b>' + esc(x[0]) + '</b> صافيّه سالب <b>' + fmt(x[1].net) + '</b> لأن الإقفال فيه <b>' + fmt(x[1].close || 0) + '</b> والتسويات والعكس <b>' + fmt(x[1].adj) + '</b> أكبر من مصروفاته التشغيلية <b>' + fmt(x[1].op) + '</b>. ده طبيعي مع قيد إقفال، مش معناه إنك كسبت مصروفات. دوس على مبلغ الشهر في الجدول تحت عشان تشوف القيود ودليل تصنيف كل قيد.', 'Month <b>' + esc(x[0]) + '</b> is negative (<b>' + fmt(x[1].net) + '</b>) because closing (<b>' + fmt(x[1].close || 0) + '</b>) and settlements (<b>' + fmt(x[1].adj) + '</b>) exceed operating (<b>' + fmt(x[1].op) + '</b>).') + '</li>'; });
    if (D.noCC && D.noCC.n) sum += '<li>' + T('مصروفات <b>بدون مركز تكلفة</b>: <b>' + fmt(D.noCC.amt) + '</b>' + (noCCpct != null ? ' (' + noCCpct + '% من التشغيلية)' : '') + ' في ' + D.noCC.n + ' بند. دي مش هتظهر في ربحية أي مشروع. الإجراء: اربط العميل بمركز التكلفة والعقد من صفحة العقود/الإعدادات، أو راجع القيود دي في دفترة وحط لها مركز تكلفة.', 'Expenses <b>without a cost center</b>: <b>' + fmt(D.noCC.amt) + '</b>' + (noCCpct != null ? ' (' + noCCpct + '% of operating)' : '') + ' in ' + D.noCC.n + ' lines. Link client/cost center/contract, or add cost centers in Daftra.') + '</li>';
    sum += '</ul></div>';
    h += sum;
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('مصروفات تشغيلية', 'Operating expenses'), fmt(EK.op), '#d62728') + card(T('قيود إقفال', 'Closing entries'), fmt(EK.close || 0), '#7c3aed') + card(T('تسويات وعكس', 'Settlements / reversals'), fmt(EK.adj), '#0b6e4f') + card(T('صافي المصروفات (الإجمالي)', 'Net expenses (total)'), fmt(EK.net), '#14285a') + card(T('بدون مركز تكلفة', 'No cost center'), D.noCC ? fmt(D.noCC.amt) + (noCCpct != null ? ' · ' + noCCpct + '%' : '') : '-', '#ff7f0e') + card(T('عدد بنود المصروف', 'Expense lines'), D.n, '#1f77b4') + '</div>';
    if (monK.length) {
      const drill = (m, kind, val) => { const es = D.big.filter(x => String(x.date).slice(0, 7) === m && (kind === 'net' || x.kind === kind)).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
        const shown = es.slice(0, 60), totEs = Math.round(es.reduce((t, x) => t + x.v, 0) * 100) / 100;
        return '<details data-exp-drill="' + esc(m) + '-' + kind + '"><summary style="cursor:pointer;font-weight:700;color:#14285a" title="' + T('دوس عشان تشوف القيود', 'Tap to see entries') + '">' + fmt(val) + ' ▾</summary>'
          + '<div style="font-size:12px;margin:6px 0">' + T('قيود ' + m + ' (' + es.length + ' بند، مجموعها ' + fmt(totEs) + (Math.abs(totEs - val) < 0.01 ? ' ✔ مطابق للمبلغ' : ' ⚠ لا يطابق') + '). دليل التصنيف مكتوب جنب كل قيد.', 'Entries for ' + m + ' (' + es.length + ' lines, total ' + fmt(totEs) + '). Classification evidence shown per entry.') + (es.length > shown.length ? T(' معروضة أكبر ' + shown.length + ' بند.', ' Largest ' + shown.length + ' shown.') : '') + '</div>'
          + '<div style="overflow-x:auto">' + tbl([T('التاريخ', 'Date'), T('القيد', 'Entry'), T('الحساب', 'Account'), T('البيان', 'Description'), T('مركز التكلفة', 'Cost center'), T('المبلغ', 'Amount'), T('ليه؟ (دليل التصنيف)', 'Why? (evidence)')], shown.map(x => [esc(x.date), esc(x.no), esc(x.acct), esc(x.ds || x.es || ''), esc(x.cc || NOCC()), fmt(x.v), esc((WHY[x.why] || WHY.op) + (x.ev ? ' — «' + x.ev + '»' : ''))])) + '</div></details>'; };
      const mrows = monK.map(x => [esc(x[0]), drill(x[0], 'op', x[1].op), drill(x[0], 'close', x[1].close || 0), drill(x[0], 'adj', x[1].adj), drill(x[0], 'net', x[1].net)]);
      mrows.push(['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(EK.op) + '</b>', '<b>' + fmt(EK.close || 0) + '</b>', '<b>' + fmt(EK.adj) + '</b>', '<b>' + fmt(EK.net) + '</b>']);
      h += sec(T('المصروفات الشهرية: تشغيلية وإقفال وتسويات وعكس وصافي (دوس على أي مبلغ عشان تشوف قيوده)', 'Monthly expenses: operating, closing, settlements/reversals, net (tap any amount for its entries)'), '<div style="overflow-x:auto">' + tbl([T('الشهر', 'Month'), T('مصروفات تشغيلية', 'Operating'), T('قيود إقفال', 'Closing'), T('تسويات وعكس', 'Settlements / reversals'), T('الصافي', 'Net')], mrows) + '</div>'
        + '<div style="font-size:12px;color:#555;margin-top:6px">' + T('الصافي = التشغيلية + الإقفال + التسويات والعكس. التشغيلية هي الأصل، والإقفال للقيود الصريحة بس، والتسويات للي مكتوب في بيانها عكسي/تسوية/إلغاء بس. الشهر السالب معناه إقفال أكبر من مصروفات الشهر، مش ربح.', 'Net = operating + closing + settlements/reversals. Operating is the default; closing and settlements require explicit wording.') + '</div>');
    }
    h += sec(T('مراكز التكلفة (المبلغ والنسبة)', 'Cost centers (amount and share)'), '<div style="display:flex;gap:16px;flex-wrap:wrap"><div style="flex:1;min-width:300px">' + tbl([T('مركز التكلفة', 'Cost center'), T('المبلغ', 'Amount'), T('النسبة', 'Share')], ccs.map(x => [esc(x[0]), fmt(x[1]), pct(x[1], D.total)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(D.total) + '</b>', D.total > 0 ? '100%' : T('غير متاح','Not available')]])) + '</div><div>' + (D.total > 0 && ccs.every(x=>x[1]>=0) ? donut(ccs.slice(0, 10), D.total) : '') + '</div></div>');
    if (D.total > 0 && accs.every(x=>x[1]>=0)) h += sec(T('المصروفات حسب الحساب', 'Expenses by account'), hbars(accs.slice(0, 15), D.total));
    const nm = x => esc(x[1].name) + (x[1].code ? ' <span style="color:#777">(' + esc(x[1].code) + ')</span>' : '');
    const accountHeads = [T('الحساب', 'Account'), T('رصيد افتتاحي', 'Opening'), T('مصدر الرصيد الافتتاحي', 'Opening source'), T('إجمالي مدين (حركة حقيقية)', 'Debit (real movement)'), T('إجمالي دائن (حركة حقيقية)', 'Credit (real movement)'), T('حركة الفترة', 'Period movement'), T('إقفال مستبعد من الحركة', 'Closing excluded'), T('ختامي محسوب', 'Calculated closing')];
    const movementRows = (obj, sg) => acctMovement(D, obj, sg).map(x => [esc(x.name) + (x.code ? ' <span style="color:#777">(' + esc(x.code) + ')</span>' : ''), fmt(x.open), esc(x.src), fmt(x.dr), fmt(x.cr), fmt(x.move), fmt(x.excl), fmt(x.close)]);
    const movementNote = '<div style="font-size:12px;color:#555;margin-top:6px;line-height:1.9">' + T('الختامي = الافتتاحي + حركة الفترة + الإقفال المستبعد. الافتتاحي مصدره مكتوب جنب كل حساب: قيد رصيد افتتاحي، أو قيود قبل بداية الفترة، أو ميزان المراجعة (افتتاحي سنة الفترة أو ختامي السنة اللي قبلها). قيود الإقفال والرصيد الافتتاحي مستبعدة من مجاميع المدين والدائن عشان ما تنفخش الحركة ولا تتضاعف. لو مكتوب «افترضنا صفرًا» فمفيش مصدر افتتاحي محمّل والختامي حركة الفترة بس لحد ما تسحب الميزان أو قيود أقدم.', 'Closing = opening + period movement + excluded closing. Opening source is labelled per account (opening entry, pre-period entries, or trial balance). Opening/closing entries are excluded from gross debit/credit so movement is never doubled. Assumed zero means no opening source was loaded.') + '</div>';
    h += '<p role="note">' + T('وجود حساب شريك أو عهدة في نفس قيد المصروف لا يثبت مين دفع. أي تقسيم تقديري للمصروفات حسب الدافع موقوف.', 'A partner or custody account in an expense journal does not establish who paid. Estimated allocation by payer is withheld.') + '</p>';
    if (pa.length) h += sec(T('حركة حسابات الشركاء من القيود', 'Partner account movements from journals'), '<div style="overflow-x:auto">' + tbl(accountHeads, movementRows(D.partners, -1)) + '</div>' + movementNote);
    if (cu.length) h += sec(T('حركة حسابات العهد من القيود', 'Custody account movements from journals'), '<div style="overflow-x:auto">' + tbl(accountHeads, movementRows(D.custodies, 1)) + '</div>' + movementNote);
    h += sec(T('إجمالي المصروفات لكل حساب', 'Totals per account'), byAccount(D));
    h += '<div style="font-size:10px;color:#777;margin-top:10px">' + T('الأرقام من القيود المحمّلة للفترة، والتصنيف من كود الحساب (مع تنبيه أعلى التقرير لو فيه سطور بدون تصنيف معتمد). حركة الحساب لوحدها مش إثبات دفع أو تسوية.', 'Figures use the loaded journal lines for the period, classified by account code (with a warning above if lines lack verified classification). Account movements alone do not prove payment or settlement.') + '</div>' + foot() + '</div>';
    return h;
  }

  // ---- comprehensive report: income statement, balance sheet, dashboard, projects achievement + all expense sections
  function fin(D) {
    // Income = period lines only. Balance sheet = opening (pre-period) + period movement, so a single-year
    // filter shows closing assets/liabilities/equity instead of negative period movements.
    const g = (re, sgn, lines) => { const o = {}; let t = 0; (lines || D.L).forEach(l => { if (re.test(l.code)) { const v = sgn * ((l.dr || 0) - (l.cr || 0)); const k = l.code + ' - ' + l.acct; o[k] = (o[k] || 0) + v; t += v; } }); return { o, t }; };
    const bsLines = (D.opnAll || []).concat(D.L);
    const ck = D.closeKeys || new Set(), jk = D.jkey || (l => l.reportKey || 'source-row:' + l.row);
    const incLines = (D.L || []).filter(l => !ck.has(jk(l))); // pre-closing operating lines only
    const gP = (pred, sgn, lines) => { const o = {}; let t = 0; (lines || D.L).forEach(l => { if (pred(l)) { const v = sgn * ((l.dr || 0) - (l.cr || 0)); const k = l.code + ' - ' + l.acct; o[k] = (o[k] || 0) + v; t += v; } }); return { o, t }; };
    const rev = gP(isRevL, -1, incLines), exp = { o: D.incByAcct || D.byAcct, t: D.income ? D.income.exp : D.total };
    const as = gP(l => grpL(l) === '1' || isAccDep(l), 1, bsLines), li = gP(l => grpL(l) === '2' && !isAccDep(l), -1, bsLines);
    // Equity: cumulative, but the period closing entry's transfer to retained earnings is removed because
    // ni (pre-closing result) is added back by callers — otherwise the result would count twice.
    const eqLines = (D.opnAll || []).concat((D.L || []).filter(l => !(grpL(l) === '3' && ck.has(jk(l)))));
    const eq = gP(l => grpL(l) === '3', -1, eqLines);
    // as/li/eq totals are cumulative balances to period end (opening + movement); *Mv is the in-period movement only
    const asMv = gP(l => grpL(l) === '1', 1).t, liMv = gP(l => grpL(l) === '2', -1).t, eqMv = gP(l => grpL(l) === '3', -1, (D.L || []).filter(l => !ck.has(jk(l)))).t;
    return { rev, exp, as, li, eq, asMv, liMv, eqMv, ni: rev.t - exp.t, ...opSplit(incLines) };
  }
  function mappedCc(D, l) { try { if (!window.__LINKMAP) return ''; const k = l.ek || (l.date + '|' + l.no);
    if (!D._entMap) { D._entMap = {}; (D.L || []).forEach(q => { const kk = q.ek || (q.date + '|' + q.no); (D._entMap[kk] = D._entMap[kk] || []).push(q); }); }
    return window.__LINKMAP.ccForEntry(D._entMap[k] || [l]) || ''; } catch (e) { return ''; } }
  // Cost-center shares of one line: Daftra raw "name (pct%), name (pct%)" keeps its
  // percentages; a stored pull without percentages splits equally and is flagged approx.
  // A line tagged to several centers is NEVER its own fake center ("A + B").
  function ccSplit(D, l, entLines) {
    const raw = String(l.ccpct || '');
    if (raw && raw.includes('%')) { const parts = []; const re = /([^,()]+?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\)/g; let m;
      while ((m = re.exec(raw))) { const nm = m[1].trim(); if (nm) parts.push([nm, +m[2] / 100]); }
      const tot = parts.reduce((a, p) => a + p[1], 0);
      if (parts.length && tot > 0) return parts.map(p => [p[0], p[1] / tot, false]); }
    const cc = String(l.cc || '').trim();
    if (cc) { const names = cc.split(' + ').map(x => x.trim()).filter(Boolean);
      if (names.length > 1) return names.map(n => [n, 1 / names.length, true]);
      if (names.length) return [[names[0], 1, false]]; }
    let mapped = '';
    try { if (window.__LINKMAP) mapped = window.__LINKMAP.ccForEntry(entLines || [l]) || ''; } catch (e) { }
    if (!mapped && D) mapped = mappedCc(D, l);
    if (mapped) return [[mapped, 1, false]];
    return [[NOCC(), 1, false]];
  }
  const isAccDep = l => /مجمع\s*(ال)?(إهلاك|اهلاك)|accumulated\s+depreciation/i.test(String(l.acct || '')) && /^[12]/.test(String(l.code || ''));
  function projects(D) {
    const P = {}; const byEntP = {}; D.L.forEach(l => { const k = l.ek || (l.date + '|' + l.no); (byEntP[k] = byEntP[k] || []).push(l); });
    // Purchases (50/510) + COGS (511) both in project cost = double count:
    // purchases flow into inventory/COGS, so when COGS lines exist the
    // purchases account is excluded from project cost (drill stays in GL).
    const isCogsL = l => /^511/.test(l.code) || /تكلفة المبيعات|تكلفة البضاعة|cogs|cost of (sales|goods)/i.test(l.acct || '');
    const isPurchL = l => (/^50$|^510$/.test(l.code) || /^(المشتريات|مردودات المشتريات|purchases|purchase returns)$/i.test(String(l.acct || '').trim())) && !isCogsL(l);
    const hasCogs = D.L.some(l => isExp(l) && isCogsL(l));
    D.L.forEach(l => { if (D.closeKeys && D.jkey && D.closeKeys.has(D.jkey(l))) return; if (hasCogs && isPurchL(l)) return; const rev=isRevL(l), exp=isExp(l), cap=isCap(l); if(!rev && !exp && !cap) return;
      const net=l.drc-l.crc;
      ccSplit(D, l, byEntP[l.ek || (l.date + '|' + l.no)]).forEach(([c0, share, approx]) => { const c = c0 === NOCC() ? (rev ? T('بدون مركز تكلفة — إيراد غير مربوط بمشروع','No cost center — revenue not linked to a project') : /^5[26]/.test(l.code) ? T('مصروفات عامة/إدارية (لا تخص مشروعًا)','General/admin expenses (not a project)') : T('بدون مركز تكلفة — تكلفة مشروع غير مربوطة','No cost center — unlinked project cost')) : c0; const p = P[c] = P[c] || { rev: 0, cost: 0, cap: 0, items: [], lines: [], approx: false }; if (approx) p.approx = true;
        p.lines.push({ date: l.date, no: l.no, code: l.code, acct: l.acct, ds: l.ds || '', es: l.es || '', kind: rev ? 'rev' : exp ? 'cost' : 'cap', revAmt: rev ? C100(-net * share) : 0, costAmt: exp ? C100(net * share) : 0, capAmt: cap ? C100(net * share) : 0, dr: C100((l.drc || 0) * share), cr: C100((l.crc || 0) * share) }); // drc/crc are cents; drill amounts are currency
        if (rev) { p.rev -= net * share; p.items.push({ ds: l.ds || l.acct, v: C100(-net * share), date: l.date }); } else if (exp) p.cost += net * share; else p.cap += net * share; });
    });
    // A project with qualifying posted activity is retained even if every bucket nets to zero.
    return Object.entries(P).map(([k,p])=>[k,{...p,rev:C100(p.rev),cost:C100(p.cost),cap:C100(p.cap)}]).sort((a,b)=>(b[1].rev+b[1].cost+Math.abs(b[1].cap))-(a[1].rev+a[1].cost+Math.abs(a[1].cap)));
  }
  function analysis(F2, D, PR, sumRev, sumCost, sumProf, posProf) {
    const L = [], rev = F2.rev.t, ni = F2.ni, ok = (a, b) => b ? a / b : null, f1 = v => v == null ? '-' : v.toFixed(1);
    L.push(rev > 0.01 ? T('هامش صافي النتيجة: ', 'Net result margin: ')+isoNum(f1(100*ni/rev)+'%') : T('هامش صافي النتيجة غير محسوب: الإيراد المسجل صفر.', 'Net result margin is unavailable because recorded revenue is zero.'));
    if(rev > 0.01) L.push(T('المصروفات كنسبة من الإيراد المسجل: ', 'Expenses as a share of recorded revenue: ')+isoNum(f1(100*F2.exp.t/rev)+'%'));
    const top = PR.filter(x => !/^(بدون مركز|مصروفات عامة)/.test(x[0]) && x[1].rev - x[1].cost > 0).sort((a, b) => (b[1].rev - b[1].cost) - (a[1].rev - a[1].cost))[0];
    if (top && sumProf > 0) L.push(T('أكبر مشروع ربحًا: ' + esc(top[0]) + ' بربح ' + fmt(top[1].rev - top[1].cost) + ' (' + f1(100 * (top[1].rev - top[1].cost) / sumProf) + '% من إجمالي الربح).', 'Most profitable project: ' + esc(top[0]) + '.'));
    const loss = PR.filter(x => x[1].rev - x[1].cost < 0);
    if (loss.length) L.push(T('مراكز بتكلفة مسجلة أعلى من الإيراد المسجل (' + loss.length + '): ' + loss.slice(0, 5).map(x => esc(x[0]) + ' (' + fmt(x[1].rev - x[1].cost) + ')').join('، ') + '. دي نتيجة السطور المحمّلة فقط، مش حكم على نتيجة المشروع بالكامل.', 'Centers with recorded costs above recorded revenue: ' + loss.length));
    const nr = PR.filter(x => !x[1].rev && x[1].cost > 0);
    if (nr.length) L.push(T('مراكز عليها تكلفة بدون إيراد مسجل (' + nr.length + ')، القيود وحدها ما بتحددش إذا كان فيه فوترة أو لا.', 'Cost centers with cost and no recorded revenue: ' + nr.length));

    const ac = sorted(F2.exp.o)[0]; if (ac && F2.exp.t > 0.01) L.push(T('أكبر بند مصروف: ' + esc(ac[0]) + ' (' + f1(100 * ac[1] / F2.exp.t) + '% من المصروفات).', 'Largest expense: ' + esc(ac[0])));
    const nb = Math.abs(F2.as.t - F2.li.t - (F2.eq.t + ni)); if (nb > 0.005) L.push(T('تنبيه: أرصدة حسابات المركز المالي فيها فرق ' + fmt(nb) + '؛ راجع اكتمال السطور والتصنيف قبل تفسير الفرق.', 'Warning: balance sheet differs by ' + fmt(nb) + '; verify source completeness and classification before interpreting it.'));
    return sec(T('التحليل المالي (تلقائي من بياناتك)', 'Financial analysis (automatic)'), '<ul style="font-size:13px;line-height:1.9;margin:0;padding-inline-start:20px">' + L.map(x => '<li>' + x + '</li>').join('') + '</ul><div style="font-size:11px;color:#555;margin-top:4px">' + T('تحليل آلي مبني على القيود المحمّلة، راجعه قبل الاعتماد.', 'Automatic analysis from the loaded entries; review before relying on it.') + '</div>');
  }
  // Automatic financial analysis for the guide page: SAME reportData()/fin() source and period as the comprehensive report.
  let _anaCache = null;
  function rhAnalysis() {
    const D = dataAudit(); if (!D) return null;
    let _fp = ''; try { _fp = (window.__LINKMAP && window.__LINKMAP.list ? JSON.stringify(window.__LINKMAP.list()) : '') + '|' + (localStorage.getItem('rh-contracts') || '') + '|' + ((H().S && H().S.ds) || []).length; } catch (e) { }
    if (_anaCache && _anaCache.D === D && _anaCache.fp === _fp) return _anaCache.A;
    const r2 = v => Math.round((+v || 0) * 100) / 100, F2 = fin(D), O = ownerData(D);
    const bs = (D.opnAll || []).concat(D.L || []);
    const bal = {}; bs.forEach(l => { const k = l.code + '|' + l.acct; const o = bal[k] = bal[k] || { code: String(l.code || ''), acct: String(l.acct || ''), v: 0 }; o.v += (l.dr || 0) - (l.cr || 0); });
    const isInv = o => /^1/.test(o.code) && /مخزون|بضاع|inventory|stock|merchandise/i.test(o.acct) && !/مجمع|مخصص|مصروف|تكلفة/i.test(o.acct);
    const isAR = o => /^1/.test(o.code) && (/^1204/.test(o.code) || /عملاء|عميل|ذمم مدينة|مدينون|receivable/i.test(o.acct)) && !isPartner(o) && !isCust(o);
    const isCash = o => /^1/.test(o.code) && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(o.acct) && !/عملاء|عميل|مدين|ذمم|أصول|اصول/i.test(o.acct);
    const isAccO = o => /مجمع\s*(ال)?(إهلاك|اهلاك)|accumulated\s+depreciation/i.test(o.acct) && /^[12]/.test(o.code);
    const isFixed = o => isAccO(o) || (/^1/.test(o.code) && !isCash(o) && !isAR(o) && !isInv(o) && (/^11/.test(o.code) || /^13/.test(o.code) || /سيار|معدات|أثاث|اثاث|مباني|أراضي|اراضي|أجهزة|اجهزة|حاسب|طابع|هاتف|تليفون|جوال|أصول ثابتة|اصول ثابتة|مجمع إهلاك|مجمع اهلاك|vehicle|equipment|furniture|building|land|computer|printer|phone/i.test(o.acct)));
    const isCurrA = o => /^1/.test(o.code) && !isFixed(o) && (isCash(o) || isAR(o) || isInv(o) || isCust(o) || isPartner(o) || /^12/.test(o.code) || /مقدم|عهد|مدين|ذمم|prepaid|advance|custody/i.test(o.acct));
    const isLongL = o => /^2/.test(o.code) && (/طويل|قرض|قروض|تمويل|سندات|long|loan|financ/i.test(o.acct) || (/^22/.test(o.code) && !/^الالتزامات$|^التزامات$|^liabilities$/i.test(o.acct.trim()))) && !/مورد|ضريب|مستحق|supplier|vat|accrued/i.test(o.acct);
    const isCurrL = o => /^2/.test(o.code) && !isAccO(o) && !isLongL(o) && (/^21/.test(o.code) || /مورد|ضريب|مستحق|دائنون|ذمم دائنة|supplier|payable|vat|accrued|tax/i.test(o.acct));
    const sum = pred => r2(Object.values(bal).filter(pred).reduce((t, o) => t + o.v, 0));
    const currA = sum(isCurrA), fixedA = sum(isFixed), invBal = sum(isInv), arBal = sum(isAR), cashBal = sum(isCash);
    const prepaidBal = sum(o => isCurrA(o) && /مقدم|prepaid/i.test(o.acct)); // مصروفات/دفعات مقدمة: خدمة/بضاعة جاية، لا تدخل النسبة السريعة
    const currL = r2(-sum(isCurrL)), longL = r2(-sum(isLongL));
    const isAP = o => /^2/.test(o.code) && /مورد|دائنون|ذمم دائنة|supplier|payable|vendor/i.test(o.acct) && !/ضريب|vat|tax/i.test(o.acct);
    const apBal = r2(-sum(isAP));
    const pDays = (D.from && D.to && /^\d{4}-\d{2}-\d{2}$/.test(D.from) && /^\d{4}-\d{2}-\d{2}$/.test(D.to)) ? Math.round((Date.parse(D.to) - Date.parse(D.from)) / 86400000) + 1 : null;
    const unclA = r2(F2.as.t - currA - fixedA), unclL = r2(F2.li.t - currL - longL);
    const rev = r2(F2.rev.t), exp = r2(F2.exp.t), ni = r2(F2.ni), assets = r2(F2.as.t), liab = r2(F2.li.t), equity = r2(F2.eq.t + F2.ni);
    const opProfit = r2(F2.opProfit || 0), otherNet = r2(F2.otherNet || 0), otherRev = r2(F2.otherRev || 0), otherExp = r2(F2.otherExp || 0);
    const ratio = (a, b) => b > 0 ? r2(a / b) : null, pctOf = (a, b) => b > 0.01 ? r2(a / b * 100) : null; // margin suppressed when revenue is zero (or displays as zero)
    // COGS for inventory turnover: expense accounts named cost of sales/COGS, else null
    let cogs = 0, hasCogs = false; (D.L || []).forEach(l => { if (D.closeKeys && D.jkey && D.closeKeys.has(D.jkey(l))) return; if (isExp(l) && /تكلفة المبيعات|تكلفة البضاعة|تكلفة بضاعة|COGS|cost of (sales|goods)/i.test(l.acct)) { cogs += (l.dr || 0) - (l.cr || 0); hasCogs = true; } }); cogs = r2(cogs);
    const invTurn = hasCogs && invBal > 0 ? r2(cogs / invBal) : null;
    let finExp = 0; (D.L || []).forEach(l => { if (D.closeKeys && D.jkey && D.closeKeys.has(D.jkey(l))) return; if (isExp(l) && /فوائد|مصروفات تمويل|تكلفة تمويل|أعباء تمويل|مرابحة|interest|finance cost|financing cost/i.test(l.acct)) finExp += (l.dr || 0) - (l.cr || 0); }); finExp = r2(finExp);
    const arTurn = arBal > 0 && rev > 0 ? r2(rev / arBal) : null;
    const apTurn = hasCogs && apBal > 0 ? r2(cogs / apBal) : null;
    const dso = pDays && arBal >= 0 && rev > 0 ? Math.round(arBal / rev * pDays) : null;
    const dio = pDays && hasCogs && invBal >= 0 && cogs > 0 ? Math.round(invBal / cogs * pDays) : null;
    const dpo = pDays && hasCogs && apBal >= 0 && cogs > 0 ? Math.round(apBal / cogs * pDays) : null;
    // monthly trend from period lines
    const mon = {}; (D.L || []).forEach(l => { if (D.closeKeys && D.jkey && D.closeKeys.has(D.jkey(l))) return; const m = String(l.date || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) return; const o = mon[m] = mon[m] || { m, rev: 0, exp: 0 }; if (isRevL(l)) o.rev += (l.cr || 0) - (l.dr || 0); if (isExp(l)) o.exp += (l.dr || 0) - (l.cr || 0); });
    const months = Object.values(mon).sort((a, b) => a.m < b.m ? -1 : 1).map(o => ({ m: o.m, rev: r2(o.rev), exp: r2(o.exp), ni: r2(o.rev - o.exp) }));
    const PR = projects(D).filter(x => !/^(بدون مركز|مصروفات عامة)/.test(x[0])).map(x => ({ name: x[0], rev: r2(x[1].rev), cost: r2(x[1].cost), cap: r2(x[1].cap), profit: r2(x[1].rev - x[1].cost) }));
    const ccTop = PR.slice().sort((a, b) => b.profit - a.profit)[0] || null, ccBot = PR.slice().sort((a, b) => a.profit - b.profit)[0] || null;
    let PD = null; try { PD = partnerData(D); } catch (e) { }
    let DC = null; try { DC = depCalc(D); } catch (e) { }
    const depMissing = DC ? r2(DC.accts.reduce((t, o) => t + (o.missing || 0), 0)) : null;
    const warnings = [].concat(D.warn || [], D.gateWarnings || []);
    let dr = 0, cr = 0; (D.L || []).forEach(l => { dr += l.dr || 0; cr += l.cr || 0; });
    // Year comparison (auto-detected): income per year, balance sheet CLOSING at each year end (cumulative to 31 Dec / last loaded date), ratios, cost centers. Partial year labelled, never annualised.
    const allL = (D.reportRows || []).filter(l => (l.drc || 0) !== 0 || (l.crc || 0) !== 0);
    const yList = [...new Set(allL.map(l => String(l.date || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y)))].sort();
    const years = {};
    // Closing entries per year (explicit قيد إقفال or candidate zeroing P&L): excluded from year income,
    // and their equity transfer excluded from year-end equity (cumNi added back) to avoid double counting.
    const jkA = l => l.reportKey || 'source-row:' + l.row;
    const closeKeysYear = yl => { const byE = {}; yl.forEach(l => { (byE[jkA(l)] = byE[jkA(l)] || []).push(l); });
      const isPL = l => isRevL(l) || isExp(l), cn = {};
      yl.forEach(l => { if (isPL(l)) cn[l.code] = (cn[l.code] || 0) + ((l.dr || 0) - (l.cr || 0)) * 100; });
      const out = new Set();
      Object.keys(byE).forEach(k => { if (closingVerdict(byE[k], cn).close) out.add(k); });
      return out; };
    const allCloseKeys = new Set(); yList.forEach(y => closeKeysYear(allL.filter(l => String(l.date).slice(0, 4) === y)).forEach(k => allCloseKeys.add(k)));
    yList.forEach(y => {
      const ylAll = allL.filter(l => String(l.date).slice(0, 4) === y);
      const yl = ylAll.filter(l => !allCloseKeys.has(jkA(l))); // pre-closing income lines
      const yRev = r2(yl.filter(l => isRevL(l)).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0));
      const yExp = r2(yl.filter(isExp).reduce((t, l) => t + (l.dr || 0) - (l.cr || 0), 0));
      const upto = allL.filter(l => String(l.date) <= y + '-12-31' && !(/^[3456]/.test(l.code) && allCloseKeys.has(jkA(l)))); // BS cumulative; closing P&L+equity transfer excluded, cumNi added back
      const balY = re => r2(upto.filter(l => re.test(l.code)).reduce((t, l) => t + (l.dr || 0) - (l.cr || 0), 0));
      const accY = r2(upto.filter(isAccDep).reduce((t, l) => t + (l.dr || 0) - (l.cr || 0), 0));
      const yAs = r2(balY(/^1/) + upto.filter(l => isAccDep(l) && !/^1/.test(l.code)).reduce((t, l) => t + (l.dr || 0) - (l.cr || 0), 0)), yLi = r2(-balY(/^2/) + upto.filter(l => isAccDep(l) && /^2/.test(l.code)).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0)), yEq0 = r2(-balY(/^3/));
      const cumNi = r2(upto.filter(l => isRevL(l)).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0) - upto.filter(isExp).reduce((t, l) => t + (l.dr || 0) - (l.cr || 0), 0));
      const monthsY = [...new Set(ylAll.map(l => String(l.date).slice(0, 7)))].sort();
      const lastD = ylAll.map(l => l.date).sort().pop() || '';
      const byEntY = {}; yl.forEach(l => { const k = jkA(l); (byEntY[k] = byEntY[k] || []).push(l); });
      const ccY = {}; let ccApprox = false;
      yl.forEach(l => { const isR = isRevL(l); if (!isR && !isExp(l)) return;
        ccSplit(null, l, byEntY[jkA(l)]).forEach(([c, share, approx]) => { if (approx) ccApprox = true; const o = ccY[c] = ccY[c] || { name: c, rev: 0, cost: 0 };
          if (isR) o.rev += ((l.cr || 0) - (l.dr || 0)) * share; else o.cost += ((l.dr || 0) - (l.cr || 0)) * share; }); });
      const ccListY = Object.values(ccY).map(o => ({ name: o.name, rev: r2(o.rev), cost: r2(o.cost), profit: r2(o.rev - o.cost) })).sort((a, b) => b.profit - a.profit);
      const unallocY = ccListY.find(o => o.name === NOCC()) || { rev: 0, cost: 0, profit: 0 };
      const ccCheckY = { revTotal: r2(ccListY.reduce((a, o) => a + o.rev, 0)), costTotal: r2(ccListY.reduce((a, o) => a + o.cost, 0)),
        unallocRev: unallocY.rev, unallocCost: unallocY.cost,
        unallocRevPct: yRev > 0.01 ? r2(unallocY.rev / yRev * 100) : null, unallocCostPct: yExp > 0.01 ? r2(unallocY.cost / yExp * 100) : null,
        approxSplit: ccApprox, tieRev: r2(ccListY.reduce((a, o) => a + o.rev, 0) - yRev), tieCost: r2(ccListY.reduce((a, o) => a + o.cost, 0) - yExp),
        reclassN: yl.filter(l => l.ccNote).length, reclassAmt: r2(yl.filter(l => l.ccNote).reduce((a, l) => a + (l.dr || 0) - (l.cr || 0), 0)) };
      const yNi = r2(yRev - yExp), yEq = r2(yEq0 + cumNi), yOsp = opSplit(yl);
      years[y] = { y, rev: yRev, exp: yExp, ni: yNi, opProfit: yOsp.opProfit, otherNet: yOsp.otherNet, otherRev: yOsp.otherRev, otherExp: yOsp.otherExp, margin: pctOf(yNi, yRev), expRatio: pctOf(yExp, yRev),
        assets: yAs, liab: yLi, equity: yEq, liabAssets: yAs > 0 ? pctOf(yLi, yAs) : null,
        roa: yAs ? pctOf(yNi, yAs) : null, roe: yEq ? pctOf(yNi, yEq) : null,
        months: monthsY.length, lastDate: lastD, partial: lastD < y + '-12-01',
        cc: ccListY, ccCheck: ccCheckY, accDep: r2(-accY) };
    });
    // Year income fallback: journal pull may contain only cumulative/2026-dated summary P&L,
    // leaving an earlier year at 0 while its balance sheet exists. Use that year's trial
    // balance movement (or ISR file) instead of showing a fake zero; label the source.
    // If truly absent, mark income n/a with reason rather than 0.
    try {
      const dsAll = (H().S && H().S.ds) || [];
      const num = v => { const n = +String(v === null || v === undefined ? '' : v).replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632).replace(/[,\s]/g, ''); return isNaN(n) ? 0 : n; };
      const normC = c => String(c || '').trim().replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
      const alt = {};
      dsAll.filter(d => /trial-balance-(20\d\d)\.csv$/i.test(d.name || '')).forEach(d => {
        const yr = d.name.match(/-(20\d\d)\.csv$/i)[1];
        const hx = res => (d.headers || []).findIndex(h => res.some(re => re.test(String(h).trim())));
        const iC = hx([/^الكود$/, /^كود الحساب$/, /^code$/i]), iMDr = hx([/^حركة مدين$/, /^مدين الفترة$/]), iMCr = hx([/^حركة دائن$/, /^دائن الفترة$/]);
        const iDr = hx([/^ختامي مدين$/, /^مدين$/]), iCr = hx([/^ختامي دائن$/, /^دائن$/]);
        if (iC < 0 || (iMDr < 0 && iDr < 0)) return;
        const raw = (d.rows || []).map(r => ({ code: normC(r[iC]), mdr: iMDr >= 0 ? num(r[iMDr]) : num(r[iDr]), mcr: iMCr >= 0 ? num(r[iMCr]) : (iCr >= 0 ? num(r[iCr]) : 0) })).filter(r => r.code);
        const codes = raw.map(r => r.code), leaves = raw.filter(r => !codes.some(c => c !== r.code && c.startsWith(r.code)));
        const agg = pred => leaves.filter(pred).reduce((a, r) => ({ dr: a.dr + r.mdr, cr: a.cr + r.mcr }), { dr: 0, cr: 0 });
        const R = agg(r => isRevL(r)), X = agg(r => /^[56]/.test(r.code));
        // closed year: movement net ~0 but gross large (closing is opposite side) -> pre-closing gross side
        const revA = Math.abs(R.cr - R.dr) < 0.5 && R.cr > 0.5 ? R.cr : R.cr - R.dr;
        const expA = Math.abs(X.dr - X.cr) < 0.5 && X.dr > 0.5 ? X.dr : X.dr - X.cr;
        if (Math.abs(revA) > 0.5 || Math.abs(expA) > 0.5) alt[yr] = { rev: r2(revA), exp: r2(expA), src: T('ميزان مراجعة ' + yr + ' (حركة السنة)', 'Trial balance ' + yr + ' (year movement)') };
      });
      dsAll.filter(d => /-isr-(20\d\d)\.csv$/i.test(d.name || '')).forEach(d => {
        const yr = d.name.match(/-(20\d\d)\.csv$/i)[1]; if (alt[yr]) return;
        const hx = res => (d.headers || []).findIndex(h => res.some(re => re.test(String(h).trim())));
        const iC = hx([/^الكود$/, /^كود الحساب$/, /^code$/i]), iV = hx([/^القيمة$/, /^المبلغ$/, /^الرصيد$/, /^value$/i, /^amount$/i, /^balance$/i]);
        const iDr = hx([/^مدين$/, /^debit$/i]), iCr = hx([/^دائن$/, /^credit$/i]);
        if (iC < 0 || (iV < 0 && iDr < 0)) return;
        const raw = (d.rows || []).map(r => { const code = normC(r[iC]); let v = iV >= 0 ? num(r[iV]) : 0; if (!v && (iDr >= 0 || iCr >= 0)) v = /^[234]/.test(code) ? num(r[iCr]) - num(r[iDr]) : num(r[iDr]) - num(r[iCr]); return { code, v }; }).filter(r => r.code);
        const codes = raw.map(r => r.code), leaves = raw.filter(r => !codes.some(c => c !== r.code && c.startsWith(r.code)));
        const revA = leaves.filter(r => isRevL(r)).reduce((a, r) => a + r.v, 0);
        const expA = leaves.filter(r => /^[56]/.test(r.code)).reduce((a, r) => a + r.v, 0);
        if (Math.abs(revA) > 0.5 || Math.abs(expA) > 0.5) alt[yr] = { rev: r2(revA), exp: r2(expA), src: T('قائمة دخل ' + yr + ' من البرنامج', 'Income statement ' + yr + ' from program') };
      });
      Object.keys(alt).forEach(yr => { if (!years[yr]) { years[yr] = { y: yr, rev: 0, exp: 0, ni: 0, margin: null, expRatio: null, assets: null, liab: null, equity: null, liabAssets: null, roa: null, roe: null, months: 12, lastDate: yr + '-12-31', partial: false, cc: [] }; if (!yList.includes(yr)) yList.push(yr); } });
      yList.sort();
      yList.forEach(yr => {
        const Y = years[yr]; if (!Y) return;
        const hasPL = allL.some(l => String(l.date).slice(0, 4) === yr && (isRevL(l) || isExp(l)));
        if (Math.abs(Y.rev || 0) < 0.005 && Math.abs(Y.exp || 0) < 0.005) {
          if (alt[yr]) { Y.rev = alt[yr].rev; Y.exp = alt[yr].exp; Y.ni = r2(Y.rev - Y.exp); Y.opProfit = Y.ni; Y.otherNet = 0; Y.otherRev = 0; Y.otherExp = 0; Y.margin = pctOf(Y.ni, Y.rev); Y.expRatio = pctOf(Y.exp, Y.rev); Y.src = alt[yr].src; Y.partial = false; Y.months = 12; Y.roa = Y.assets ? pctOf(Y.ni, Y.assets) : null; Y.roe = Y.equity ? pctOf(Y.ni, Y.equity) : null; }
          else if (!hasPL && (Math.abs(Y.assets || 0) > 0.5 || yList.some(o => o !== yr && Math.abs(years[o].rev || 0) > 0.5))) { Y.rev = null; Y.exp = null; Y.ni = null; Y.margin = null; Y.expRatio = null; Y.roa = null; Y.roe = null; Y.naReason = T('غير متاح: لا توجد قيود إيرادات/مصروفات بتاريخ ' + yr + ' في البيانات المحمّلة، ولا ميزان/قائمة دخل ' + yr + ' بديلة. اسحب ميزان ' + yr + ' من البرنامج.', 'n/a: no ' + yr + ' revenue/expense entries loaded and no ' + yr + ' trial balance/income statement. Pull the ' + yr + ' trial balance.'); }
        } else Y.src = Y.src || T('قيود ' + yr + ' قبل الإقفال', yr + ' entries pre-closing');
      });
    } catch (e) { }
    const _A = { from: D.from, to: D.to, lines: (D.L || []).length, rev, exp, ni, opProfit, otherNet, otherRev, otherExp, margin: pctOf(ni, rev), expRatio: pctOf(exp, rev),
      years, yearList: yList, ccList: PR, wc: r2(currA - currL), debtEquity: equity ? r2(liab / equity) : null,
      assetTurn: assets > 0 ? r2(rev / assets) : null, cashRatio: currL > 0 ? r2(cashBal / currL) : null,
      gross: cogs !== null && hasCogs ? r2(rev - cogs) : null, grossMargin: hasCogs && rev ? pctOf(rev - cogs, rev) : null,
      assets, liab, equity, assetsMv: r2(F2.asMv), liabMv: r2(F2.liMv), currA, fixedA, currL, longL, unclA, unclL,
      inventory: invBal, prepaid: prepaidBal, receivables: arBal, cash: cashBal, cogs: hasCogs ? cogs : null,
      currentRatio: currL > 0 && Math.abs(unclA) < 0.01 ? ratio(currA, currL) : null,
      quickRatio: currL > 0 && Math.abs(unclA) < 0.01 ? ratio(currA - invBal - prepaidBal, currL) : null,
      liabAssets: assets > 0 ? pctOf(liab, assets) : null, roa: assets ? pctOf(ni, assets) : null, roe: equity ? pctOf(ni, equity) : null,
      arDays: dso, invTurn, invDays: dio, payables: apBal, finExp, pDays,
      arTurn, apTurn, dso, dio, dpo,
      opCycle: dio !== null && dso !== null ? dio + dso : null,
      ccc: dio !== null && dso !== null && dpo !== null ? dio + dso - dpo : null,
      fixedTurn: fixedA > 0 ? r2(rev / fixedA) : null,
      currATurn: currA > 0 ? r2(rev / currA) : null,
      wcTurn: (currA - currL) > 0 ? r2(rev / (currA - currL)) : null,
      equityMult: equity > 0 ? r2(assets / equity) : null,
      equityRatio: assets > 0 ? pctOf(equity, assets) : null,
      longDebtEquity: equity > 0 ? r2(longL / equity) : null,
      opMargin: pctOf(opProfit, rev),
      interestCover: finExp > 0 ? r2((opProfit + finExp) / finExp) : null,
      months, ccTop, ccBot, ccCount: PR.length,
      projects: (() => { try { const pp = window.__CONTRACTS && window.__CONTRACTS.profitability(); return pp ? pp.rows.map(r => ({ project: r.project, client: r.client, contract: r.contract, billed: r.billed, collected: r.collected, cost: r.cost, profit: r.profit, margin: r.margin, remaining: r.remaining, progress: r.progress, spendPct: r.spendPct })) : []; } catch (e) { return []; } })(),
      partners: PD ? PD.rows.map(x => ({ name: x.p.name, open: r2(x.openDisp), openSrc: x.openSrc, openNone: x.openNone, close: r2(x.p.close) })) : [],
      partnerTotal: PD ? r2(PD.tot.close) : null, depMissing,
      audit: { bad: O.bad, warnings: warnings.length, warnList: warnings.slice(0, 8), balanceDiff: O.nb, tieDiff: r2(dr - cr), cliOverdue: O.cliOd, supOverdue: O.supOd, clients: O.cliT, suppliers: O.supT } };
    _anaCache = { D, fp: _fp, A: _A }; return _A;
  }
  window.__RHANALYSIS = rhAnalysis;
  function fullReport(D) { TWO = true; try { return FULLV.v === 'owner' ? ownerReport(D) : fullReport0(D); } finally { TWO = true; } }
  const FULLV = { v: 'owner' }; window.__FULLV = FULLV;
  let DDN = 0; const DDS = window.__DDS = window.__DDS || {};
  const lr = (arr, f, pn) => arr.map(d => ({ d: d.d, no: d.no, en: [d.en, d.ds].filter(Boolean).join(' — ') || '', cp: d.cp || '', amt: f(d), dr: d.dr || 0, cr: d.cr || 0, reason: d.why || '', pn: pn || '' }));
  const ddL = (txt, title, rows, expected, note) => { if (!(rows && rows.length) && !note) return txt; const k = ++DDN; DDS[k] = { title, rows: rows || [], expected, note }; const ks = Object.keys(DDS); if (ks.length > 4000) delete DDS[ks[0]]; return '<button type="button" class="ddl" data-report-drill="' + k + '" aria-haspopup="dialog" style="border:0;background:none;padding:0;font:inherit;color:inherit;text-decoration:underline dotted;cursor:pointer">' + txt + '</button>'; };
  document.addEventListener('click', e => { const a=e.target.closest?.('[data-report-drill]'); if(!a)return;e.preventDefault();window.__ddo(+a.dataset.reportDrill,a); });
  window.__ddo = (k, trigger) => {
    const Q = DDS[k]; if (!Q) return; const r2 = v => Math.round(v * 100) / 100, tot = r2(Q.rows.reduce((t, r) => t + r.amt, 0)), hasPn = Q.rows.some(r => r.pn);
    let m = document.getElementById('dd-modal'); if (m) m.remove(); m = document.createElement('div'); m.id = 'dd-modal'; m.className = 'no-print'; m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:12px';
    const ok = Q.expected == null ? '' : Math.abs(tot - Q.expected) < 0.005 ? '<span style="color:#0b6e4f">✔ ' + T('المجموع يطابق الرقم', 'Matches') + '</span>' : '<span style="color:#be123c">⚠ ' + T('فرق عن الرقم المعروض: ', 'Difference: ') + fmt(r2(tot - Q.expected)) + '</span>'; const rich = Q.rows.some(r => r.reason);
    m.innerHTML = '<div dir="rtl" style="background:#fff;border-radius:10px;max-width:960px;width:100%;max-height:88vh;overflow:auto;padding:12px 14px"><div style="display:flex;justify-content:space-between;gap:8px"><b style="color:#14285a;font-size:15px">' + esc(Q.title) + '</b><button class="btn" id="dd-x">✕ ' + T('إغلاق', 'Close') + '</button></div>' + (Q.note ? '<p style="font-size:13px;line-height:1.9">' + esc(Q.note) + '</p>' : '') + (Q.rows.length ? '<div style="overflow-x:auto">' + tbl((hasPn ? [T('الشريك', 'Partner')] : []).concat(rich ? [T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('البيان', 'Description'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الصافي (+ للشريك / - عليه)', 'Net'), T('ليه اتعمل القيد ده؟', 'Why was this entry made?')] : [T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('الوصف', 'Description'), T('الحساب المقابل', 'Counter account'), T('المبلغ', 'Amount')]), Q.rows.map(r => (hasPn ? [esc(r.pn)] : []).concat(rich ? [esc(r.d), esc(r.no), esc(r.en || '-'), r.dr ? fmt(r.dr) : '', r.cr ? fmt(r.cr) : '', fmt(r.amt), esc(r.reason)] : [esc(r.d), esc(r.no), esc(r.en || '-'), esc(r.cp || '-'), fmt(r.amt)])).concat([(hasPn ? [''] : []).concat(rich ? ['', '', '<b>' + T('المجموع الصافي (' + Q.rows.length + ' قيد)', 'Net total') + '</b>', '<b>' + fmt(r2(Q.rows.reduce((t, r) => t + (r.dr || 0), 0))) + '</b>', '<b>' + fmt(r2(Q.rows.reduce((t, r) => t + (r.cr || 0), 0))) + '</b>', '<b>' + fmt(tot) + '</b>', ''] : ['', '', '<b>' + T('المجموع (' + Q.rows.length + ' سطر)', 'Total') + '</b>', '', '<b>' + fmt(tot) + '</b>'])])) + '</div><div style="margin-top:6px;font-size:13px">' + ok + '</div>' : '') + '</div>';
    const origin=trigger || document.activeElement; document.body.appendChild(m); m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); const close=()=>{m.remove(); if(origin?.isConnected)origin.focus({preventScroll:true});}; m.onclick=e=>{if(e.target===m)close();}; m.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Tab'){e.preventDefault();m.querySelector('#dd-x')?.focus();}}; const x=document.getElementById('dd-x'); if(x){x.onclick=close;x.focus({preventScroll:true});}
  };
  // One journal line can settle several things at once (expense + custody against a partner
  // credit, bank + expense reversal against a partner debit). det keeps the gross line for
  // balances; splits carry the allocated part per counterpart account/type, and every
  // category total/drill below is built from splits so no single type swallows the rest.
  const splitRows = (x, tys) => (x.det || []).reduce((a, d) => a.concat((d.splits && d.splits.length ? d.splits : [{ ty: d.ty, amt: d.cr - d.dr, cp: d.cp }]).filter(q => !tys || tys.includes(q.ty)).map(q => ({ d: d.d, no: d.no, en: d.en, ds: d.ds, ek: d.ek, ty: q.ty, cp: q.cp || d.cp || '', dr: q.amt < 0 ? -q.amt : 0, cr: q.amt > 0 ? q.amt : 0, amt: q.amt, why: q.why || d.why || '', al: [{ acct: q.cp || d.cp || '', amt: Math.abs(q.amt) }], oc: d.oc }))), []);
  const pAll = x => ddL(fmt(x.aCr), x.p.name + ': ' + T('إيداع نقدي', 'cash deposits'), lr(splitRows(x, ['dep']), d => d.cr), x.aCr);
  const pDep = x => ddL(fmt(x.aCr), x.p.name + ': ' + T('إيداع نقدي (بنك/نقدية)', 'cash deposits'), lr(splitRows(x, ['dep']), d => d.cr), x.aCr);
  const pWd = x => ddL(fmt(x.aDr), x.p.name + ': ' + T('سحب نقدي (بنك/نقدية)', 'cash withdrawals'), lr(splitRows(x, ['wd']), d => d.dr), x.aDr);
  const pNcDr = x => ddL(fmt(x.ncDr), x.p.name + ': ' + T('حركات غير نقدية مصنفة (مدين)', 'classified non-cash debits'), lr(x.det.filter(d => d.nc && d.dr > 0.005), d => d.dr), x.ncDr);
  const pNcCr = x => ddL(fmt(x.ncCr), x.p.name + ': ' + T('حركات غير نقدية مصنفة (دائن)', 'classified non-cash credits'), lr(x.det.filter(d => d.nc && d.cr > 0.005), d => d.cr), x.ncCr);
  const pOpen = x => x.openNone ? ddL(T('لا يوجد رصيد افتتاحي في البيانات المحملة', 'No opening balance in the loaded data'), x.p.name + ': ' + T('الرصيد الافتتاحي', 'opening'), [], null, T('لا يوجد رصيد افتتاحي في البيانات المحملة: مفيش قيود قبل بداية الفترة، ولا قيد «الرصيد الافتتاحي»، ولا رصيد أول مدة في ميزان المراجعة لهذا الحساب. عشان كده الختامي = حركة الفترة بس. لو فيه رصيد افتتاحي في دفترة، اسحب القيود من أول تاريخ أو ارفع ميزان مراجعة فيه «مدين قبل/دائن قبل».', 'No opening balance in the loaded data.'))
    : ddL(fmt(x.openDisp), x.p.name + ': ' + T('الرصيد الافتتاحي', 'opening') + ' (' + x.openSrc + ')', lr((x.preDet || []).concat(x.openDet || []), d => d.cr - d.dr), x.tbOnly ? null : x.openDisp, T('الرصيد الافتتاحي مصدره: ', 'Opening source: ') + x.openSrc + '. ' + (x.tbOnly ? T('الافتتاحي ده من ميزان المراجعة ومش موجود كقيد في القيود المحملة، ففيه سطر «فرق افتتاحي من الميزان» في المطابقة. راجع إن قيد الافتتاحي ناقص من السحب.', 'From the trial balance; no opening entry in the loaded journal.') : T('دي القيود اللي كوّنته واحد واحد.', 'These are the entries making it up.')) + (x.tbClose != null ? ' ' + T('رصيد الحساب في ميزان المراجعة المحمّل (ختامي): ', 'Trial-balance closing: ') + fmt(x.tbClose) + '.' : ''));
  const pClose = x => ddL(fmt(x.p.close), x.p.name + ': ' + T('الرصيد الختامي = الافتتاحي + حركة الفترة', 'closing'), lr(x.det, d => d.cr - d.dr), Math.round((x.p.close - x.p.open) * 100) / 100, 'الختامي ' + fmt(x.p.close) + ' = الافتتاحي ' + fmt(x.openDisp) + ' (' + x.openSrc + ') + الحركة الحقيقية ' + fmt(x.realNet) + ' + صافي قيود الإقفال المستبعدة من الحركة ' + fmt(x.closeNet) + '.');
  const catDrill = (x, tys, label, display, expected) => ddL(fmt(display), x.p.name + ': ' + label + ' — ' + T('القيود المكونة للمبلغ', 'entries making up this amount'), lr(splitRows(x, tys), d => d.cr - d.dr), expected, T('دي كل القيود اللي كوّنت الرقم، بالتاريخ ورقم القيد والبيان والمدين والدائن وسبب كل قيد. المجموع الصافي (دائن موجب، مدين سالب) لازم يطابق الرقم اللي دوست عليه.', 'Every entry making up this amount, with date, entry no., description, debit, credit and the reason for each entry.'));
  const realDrill = (x, display, expected, side) => ddL(fmt(display), x.p.name + ': ' + T(side === 'dr' ? 'إجمالي المدين الحقيقي — القيود المكونة للمبلغ' : side === 'cr' ? 'إجمالي الدائن الحقيقي — القيود المكونة للمبلغ' : 'الحركة الحقيقية — القيود المكونة للمبلغ', 'real movement entries'), lr(x.det.filter(d => !d.oc && (side === 'dr' ? d.dr > 0.005 : side === 'cr' ? d.cr > 0.005 : true)), d => side === 'dr' ? d.dr : side === 'cr' ? d.cr : d.cr - d.dr), expected, T('الحركة الحقيقية مستبعد منها قيود الإقفال والرصيد الافتتاحي. السبب مكتوب جنب كل قيد.', 'Real movement excludes closing/opening entries.'));
  const ocDrill = (x, display, expected, side) => ddL(fmt(display), x.p.name + ': ' + T('إقفال مستبعد من الحركة — القيود المكونة للمبلغ', 'excluded closing entries'), lr(x.det.filter(d => d.ty === 'close' && (side === 'dr' ? d.dr > 0.005 : side === 'cr' ? d.cr > 0.005 : true)), d => side === 'dr' ? d.dr : side === 'cr' ? d.cr : d.cr - d.dr), expected, T('قيود إقفال نهاية السنة بس، مستبعدة من مجاميع الحركة عشان ما تنفخش المدين والدائن. قيد «الرصيد الافتتاحي» مش هنا: هو الرصيد الافتتاحي نفسه ومعروض فوق بمصدره وتاريخه.', 'Year-end closing entries only; the opening-balance entry is shown as the opening balance above.'));
  const verifiedCash = l => /^1/.test(l?.code || '') && (/^(cash|cash equivalents|bank|نقدية|بنك|نقد وما في حكمه)$/i.test(l.reportCashClass || '') || (!String(l.reportCashClass || '').trim() && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(l.acct || '') && !/عملاء|عميل|مدين|ذمم|قرض|receivable|loan/i.test(l.acct || '')));
  const isOpeningEntry = l => /^(?:opening(?: balance| entry)?|افتتاحي|قيد افتتاحي|رصيد افتتاحي|رصيد أول المدة)$/i.test(String(l.reportType || '').trim());
  const tbForCash = (label, D) => { // trial balance for a cash account; cash sign = debit - credit
    try {
      const code = String(label.code || '').trim(), ds = (H().S && H().S.ds) || [], cand = [];
      for (const d of ds) { const hd = d.headers || [], ix = n => hd.findIndex(h => String(h).trim() === n);
        const iB = Math.max(ix('مدين قبل'), ix('افتتاحي مدين')), iBC = Math.max(ix('دائن قبل'), ix('افتتاحي دائن'));
        const iCode = Math.max(ix('الكود'), ix('كود الحساب')), iName = Math.max(ix('الاسم'), ix('اسم الحساب')), iYr = ix('سنة الميزان');
        const iD = Math.max(ix('ختامي مدين'), ix('مدين')), iC = Math.max(ix('ختامي دائن'), ix('دائن'));
        if (iCode < 0 && iName < 0) continue;
        const nameYr = String(d.name || '').match(/(20\d\d)/);
        for (const r of (d.rows || [])) { const c = iCode >= 0 ? String(r[iCode] == null ? '' : r[iCode]).trim() : '', nm = iName >= 0 ? String(r[iName] || '').trim() : '';
          if ((code && c === code) || (!code && nm && nm === label.acct)) { const yr = (iYr >= 0 && +r[iYr]) || (nameYr ? +nameYr[1] : 0);
            cand.push({ year: yr, open: (iB >= 0 && iBC >= 0) ? Math.round(((+r[iB] || 0) - (+r[iBC] || 0)) * 100) / 100 : null,
              close: (iD >= 0 && iC >= 0) ? Math.round(((+r[iD] || 0) - (+r[iC] || 0)) * 100) / 100 : null }); break; } } }
      if (!cand.length) return null;
      const fy = D.from ? +D.from.slice(0, 4) : 0, ty = D.to ? +D.to.slice(0, 4) : 0;
      let pick = fy ? cand.find(c => c.year === fy && c.open !== null) : null;
      if (pick) return { open: pick.open, src: T('ميزان ' + pick.year + ' (افتتاحي مدين/دائن قبل)', 'trial balance ' + pick.year + ' opening') };
      pick = fy ? cand.find(c => c.year === fy - 1 && c.close !== null) : null;
      if (pick) return { open: pick.close, src: T('ميزان ' + pick.year + ' (ختامي = افتتاحي ' + fy + ')', 'trial balance ' + pick.year + ' closing') };
      pick = cand.find(c => !c.year && c.open !== null);
      if (pick) return { open: pick.open, src: T('ميزان المراجعة التراكمي (مدين قبل/دائن قبل)', 'cumulative trial balance opening') };
      pick = cand.filter(c => c.close !== null && (!ty || !c.year || c.year >= ty)).sort((a, b) => (b.year || 9999) - (a.year || 9999))[0];
      if (pick) return { closeTb: pick.close, src: T('ميزان ' + (pick.year || 'المراجعة التراكمي') + ' (ختامي، والافتتاحي مشتق منه)', 'trial balance closing, opening derived') };
      return null;
    } catch (e) { return null; }
  };
  const reportCashMovements = D => {
    const keyOf=l=>JSON.stringify([l.code,l.acct]), groups = new Map();
    const pack=(lines,k)=>{for(const l of lines){const key=keyOf(l);if(!groups.has(key))groups.set(key,{rows:[],pre:[]});groups.get(key)[k].push(l);}};
    pack(D.L,'rows');pack(D.opnAll||[],'pre');
    return [...groups.values()].filter(({rows,pre})=>rows.every(verifiedCash)&&pre.every(verifiedCash)).map(({rows,pre})=>{
      const label=rows[0]||pre[0], sumL = a => a.reduce((n,l)=>n+l.drc-l.crc,0);
      const exp = rows.filter(isOpeningEntry), mov = rows.filter(l=>!isOpeningEntry(l));
      const typed = exp.concat(pre.filter(isOpeningEntry)), earlier = pre.filter(l=>!isOpeningEntry(l)), mv = sumL(mov);
      const debits=C100(mov.reduce((n,l)=>n+l.drc,0)),credits=C100(mov.reduce((n,l)=>n+l.crc,0));
      let open, st, src;
      if (typed.length && !earlier.length) { open = C100(sumL(typed)); st = 'verified'; src = T('قيد الرصيد الافتتاحي في القيود', 'opening entry in journal'); }
      else if (earlier.length || typed.length) { open = C100(sumL(pre)); st = 'partial'; src = T('قيود قبل بداية الفترة المحمّلة', 'loaded entries before period start'); }
      else { const tb = tbForCash(label, D);
        if (tb && tb.open !== undefined && tb.open !== null) { open = tb.open; st = 'tb'; src = tb.src; }
        else if (tb && tb.closeTb !== undefined) { open = Math.round((tb.closeTb - mv / 100) * 100) / 100; st = 'tbclose'; src = tb.src; }
        else { open = 0; st = 'assumed0'; src = T('لا مصدر افتتاحي محمّل: افترضنا صفرًا، فالختامي = حركة الفترة فقط. لو كان فيه رصيد قبل الفترة اسحب ميزان ' + (D.from ? D.from.slice(0, 4) : '') + ' أو القيود من أول تاريخ وهيتعدل الرقم', 'no opening source loaded: assumed zero, closing = period movement only; pull the trial balance or earlier entries to correct it'); } }
      return [label.code+' - '+label.acct, open, C100(mv), Math.round((open + debits - credits) * 100) / 100, st, debits, credits, src];
    });
  };

  // Generic movement table (partners / custodies / any account group): SAME opening logic as cash.
  // Opening = opening entry inside the period, or loaded entries before the period, or the trial
  // balance (period-year opening, prior-year closing, cumulative). Opening/closing entries are
  // excluded from gross debit/credit so they never double the movement (الحوت debit was 28m).
  // Closing = opening + real movement + excluded closing net, with the opening source labelled.
  const ocKindOf = (l, D) => { const txt = String(l.es || '') + ' ' + String(l.ds || '');
    if ((D && D.closeKeys && D.jkey && D.closeKeys.has(D.jkey(l))) || (/(?:قيد\s+(?:ال)?إقفال|إقفال\s+(?:السنة|نهاية|الحسابات)|إغلاق\s+(?:السنة|نهاية)|closing\s+entry|year[- ]end\s+closing)/i.test(txt) && /-12-(?:2[8-9]|3[01])$|-01-01$/.test(String(l.date||'')))) return 'close'; // year-end balance transfer only; mid-year named closing is real movement
    if (isOpeningEntry(l) || /الرصيد الافتتاحي|قيد افتتاحي|رصيد أول المدة|opening balance/i.test(txt)) return 'open';
    return ''; };
  function acctMovement(D, obj, sg) {
    const r2 = v => Math.round(v * 100) / 100;
    return Object.keys(obj || {}).map(k => { const p = obj[k];
      const inP = (D.L || []).filter(l => D.accountKey(l) === k), pre = (D.opnAll || []).filter(l => D.accountKey(l) === k);
      const net = a => sg * a.reduce((t, l) => t + (l.drc || 0) - (l.crc || 0), 0) / 100;
      const openEnt = inP.filter(l => ocKindOf(l, D) === 'open'), closeEnt = inP.filter(l => ocKindOf(l, D) === 'close');
      const real = inP.filter(l => !ocKindOf(l, D));
      const dr = r2(real.reduce((t, l) => t + (l.drc || 0), 0) / 100), cr = r2(real.reduce((t, l) => t + (l.crc || 0), 0) / 100);
      const move = r2(sg * (dr - cr)), excl = r2(net(closeEnt));
      const srcs = []; let open = 0, tbOnly = false;
      if (pre.length) { open = r2(open + net(pre)); srcs.push(T('قيود قبل بداية الفترة المحمّلة', 'loaded entries before period start')); }
      if (openEnt.length) { open = r2(open + net(openEnt)); srcs.push(T('قيد الرصيد الافتتاحي بتاريخ ', 'opening entry dated ') + [...new Set(openEnt.map(l => l.date))].join('، ')); }
      const tb = tbForPartner(p, sg);
      if (!srcs.length && tb && tb.open != null && Math.abs(tb.open) > 0.005) { open = tb.open; tbOnly = true; srcs.push(tb.src || T('ميزان المراجعة', 'trial balance')); }
      else if (tb && tb.open != null && Math.abs(tb.open) > 0.005) srcs.push(Math.abs(tb.open - open) <= 0.01 ? T('ومطابق لافتتاحي ', 'matches opening of ') + (tb.src || T('ميزان المراجعة', 'trial balance')) + ' ' + fmt(tb.open) : T('تنبيه: افتتاحي الميزان ', 'Warning: TB opening ') + fmt(tb.open) + T(' مختلف عن افتتاحي القيود ', ' differs from journal opening ') + fmt(open));
      if (!srcs.length) srcs.push(T('لا مصدر افتتاحي محمّل: افترضنا صفرًا، فالختامي = حركة الفترة فقط. اسحب ميزان سنة الفترة أو قيودًا أقدم وهيتعدل الرقم', 'no opening source loaded: assumed zero, closing = period movement only; pull the trial balance or earlier entries'));
      return { name: p.name, code: p.code, open: r2(open), dr, cr, move, excl, close: r2(open + move + excl), src: srcs.join(' + '), tbOnly };
    });
  }
  function tbForPartner(p, sg) { // trial balances by year: opening/closing per account; sg=-1 partner (credit-debit), sg=+1 custody/cash (debit-credit)
    const sgn = sg || -1;
    try {
      const code = String(p.code || '').trim(), ds = (H().S && H().S.ds) || [], cand = [];
      for (const d of ds) { const hd = d.headers || [], ix = n => hd.findIndex(h => String(h).trim() === n);
        const iB = Math.max(ix('مدين قبل'), ix('افتتاحي مدين')), iBC = Math.max(ix('دائن قبل'), ix('افتتاحي دائن')); if (iB < 0 || iBC < 0) continue;
        const iCode = Math.max(ix('الكود'), ix('كود الحساب')), iName = Math.max(ix('الاسم'), ix('اسم الحساب')), iYr = ix('سنة الميزان'), iD = Math.max(ix('مدين'), ix('ختامي مدين')), iC = Math.max(ix('دائن'), ix('ختامي دائن'));
        const nameYr = String(d.name || '').match(/(20\d\d)/);
        for (const r of (d.rows || [])) { const c = iCode >= 0 ? String(r[iCode] == null ? '' : r[iCode]).trim() : '', nm = iName >= 0 ? String(r[iName] || '').trim() : '';
          if ((code && c === code) || (!code && nm && nm === p.name)) { const yr = (iYr >= 0 && +r[iYr]) || (nameYr ? +nameYr[1] : 0);
            cand.push({ year: yr, open: Math.round(sgn * ((+r[iB] || 0) - (+r[iBC] || 0)) * 100) / 100, close: (iD >= 0 && iC >= 0) ? Math.round(sgn * ((+r[iD] || 0) - (+r[iC] || 0)) * 100) / 100 : null }); break; } } }
      if (!cand.length) { const AC = window.__ACCT, rows = AC && AC.built && AC.built.merged && AC.built.merged.t && AC.built.merged.t.rows; let close = null;
        if (rows) { const x = rows.find(r => String(r['كود الحساب']).trim() === code); if (x) close = Math.round(sgn * (x.net || 0) * 100) / 100; }
        return close == null ? null : { open: null, close, years: [] }; }
      const fy = F.from ? +F.from.slice(0, 4) : 0;
      let pick = null, pickKind = '';
      if (fy) { pick = cand.find(c => c.year === fy); if (pick) pickKind = 'open'; else { pick = cand.find(c => c.year === fy - 1); if (pick) pickKind = 'prevClose'; } }
      if (!pick) { const dated = cand.filter(c => c.year).sort((a, b) => a.year - b.year); pick = dated[0] || cand[0]; pickKind = 'open'; }
      const open = pickKind === 'prevClose' ? pick.close : pick.open;
      const src = pick.year ? ('ميزان ' + pick.year + (pickKind === 'prevClose' ? ' (ختامي = افتتاحي ' + fy + ')' : ' (افتتاحي مدين/دائن قبل)')) : 'ميزان المراجعة (مدين قبل/دائن قبل)';
      const latest = cand.filter(c => c.year).sort((a, b) => b.year - a.year)[0];
      return { open, close: latest ? latest.close : pick.close, src, year: pick.year, years: cand.map(c => c.year).filter(Boolean) };
    } catch (e) { return null; }
  }
  function partnerData(D) {
    const r2 = v => Math.round(v * 100) / 100, P = D.partners || {}, keys = Object.keys(P), lines = {};
    (D.L || []).forEach(l => { if (isPartner(l) && !isCust(l)) { const k = D.accountKey(l); (lines[k] = lines[k] || []).push(l); } });
    const TRX = /إقفال|اقفال|إغلاق|اغلاق|ترحيل|تحويل|نقل رصيد|رصيد افتتاحي|رصيد مرحل|closing|transfer|opening|carry/i, EP = {}; (D.reportRows || D.L || []).filter(nz).forEach(l => { const k0 = D.jkey(l), e = EP[k0] = EP[k0] || { n: 0, a: {}, cash: false, oth: false, ls: [] }; e.ls.push({ acct: l.acct, code: l.code, es: String(l.es || '').trim(), date: l.date, reportCashClass:l.reportCashClass, dr: l.dr || 0, cr: l.cr || 0 }); if (isPartner(l) && !isCust(l)) { if (!e.a[l.code || l.acct]) { e.a[l.code || l.acct] = 1; e.n++; } } else if (verifiedCash(l)) e.cash = true; else if (!/^3/.test(String(l.code || ''))) e.oth = true; });
    const isTr = (l, e) => { e = e || {}; return !e.cash && (TRX.test(String(l.es || '') + ' ' + String(l.ds || '')) || e.n > 1 || (!e.oth && e.n >= 1)); };
    const rows = keys.map(k => { const p = P[k], Ls = (lines[k] || []).slice().sort((a, b) => String(a.date) < String(b.date) ? -1 : String(a.date) > String(b.date) ? 1 : String(a.no || '') < String(b.no || '') ? -1 : 1); let run = p.open; const det = Ls.map(l => { const cr = l.cr || 0, dr = l.dr || 0; run = r2(run + cr - dr); const ek = D.jkey(l), tr = isTr(l, EP[ek]), ee = EP[ek] || {}, net = r2(cr - dr), opp = (ee.ls || []).filter(q => q.code && String(q.code) !== String(l.code || '') && (net > 0 ? q.dr > 0 && !q.cr : q.cr > 0 && !q.dr));
      const known = l.reportKey && l.code && Math.abs(net) > 0.005 && ee.ls?.length === 2 && opp.length === 1 && opp[0].acct && Math.abs((net > 0 ? opp[0].dr : opp[0].cr) - Math.abs(net)) < 0.005;
      const ocTy = ((D.closeKeys && D.jkey && D.closeKeys.has(D.jkey(l))) || (/(?:قيد\s+(?:ال)?إقفال|إقفال\s+(?:السنة|نهاية|الحسابات)|closing\s+entry)/i.test(String(l.es||'')+' '+String(l.ds||'')) && /-12-(?:2[8-9]|3[01])$|-01-01$/.test(String(l.date||'')))) ? 'close' : /الرصيد الافتتاحي|قيد افتتاحي|افتتاحي|رصيد أول المدة|opening/i.test(String(l.es || '') + ' ' + String(l.ds || '')) ? 'open' : '';
      const cpsAll = (ee.ls || []).filter(q => !(String(q.code) === String(l.code || '') && q.acct === l.acct));
      // Same entry number reused for two different entries (same date, different entry
      // name, different partner): each partner line only takes counterparts from ITS entry.
      const myEs = String(l.es || '').trim(), sameEs = myEs ? cpsAll.filter(q => q.es === myEs) : [];
      const cps = sameEs.length ? sameEs : cpsAll, oppCps = cps.filter(q => net > 0 ? q.dr > 0 : q.cr > 0);
      const cp = known ? opp[0].acct : oppCps.length ? oppCps.map(q => (q.code ? q.code + ' - ' : '') + q.acct).join(' + ') : T('غير محدد', 'Unassigned');
      const txt = String(l.es || '') + ' ' + String(l.ds || '') + ' ' + cps.map(q => q.acct).join(' ');
      // Classify EACH counterpart account on its own: a compound entry is split across its
      // opposite-side accounts (allocated by amount, shared pro-rata when several partner
      // lines sit on the same side), never dumped whole into the first matching type.
      const splitTy = q => {
        const code = String(q.code || ''), acct = String(q.acct || '');
        if (/رأس ?(?:ال)?مال|راس ?(?:ال)?مال|capital/i.test(acct) && !/شريك|شركاء|partner/i.test(acct)) return 'capital';
        if (isPartner(q) && !isCust(q)) return 'tr';
        if (/أرباح\s+(?:مرحلة|محتجزة|مبقاة)|ملخص\s+(?:الأرباح|الارباح)|retained\s+earnings|profit\s+summary/i.test(acct)) return 'profit';
        if (verifiedCash(q) || (/^1/.test(code) && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(acct) && !/عملاء|عميل|مدين|ذمم|قرض/i.test(acct))) return net > 0 ? 'dep' : 'wd';
        if (/^1205/.test(code) || /^12041/.test(code) || /عهد/.test(acct) || (/^1/.test(code) && /عميل|عملاء|customer|receivable/i.test(acct))) return 'settle';
        if (/^[56]/.test(code) || /مصروف|مصاريف|تكلفة/.test(acct)) return 'paid';
        if (net > 0 && (/^2/.test(code) || /مورد|supplier|ضريب|مدخلات|vat|tax/i.test(acct))) return 'paid'; // partner settled a liability/tax for the company
        if (/^4/.test(code)) return net < 0 ? 'settle' : 'other'; // partner took revenue/collections
        if (/^3/.test(code)) return 'tr';
        return 'other';
      };
      const whyOf = (ty, qcp) => ty === 'dep' ? 'إيداع نقدي: مقابلها بنك/نقدية (' + qcp + ') فزاد رصيد الشريك عند الشركة.'
        : ty === 'wd' ? 'سحب نقدي: مقابلها بنك/نقدية (' + qcp + ') فنقص رصيد الشريك عند الشركة.'
        : ty === 'paid' ? (net > 0 ? 'مصروف أو فاتورة أو التزام دفعها الشريك من جيبه (المقابل: ' + qcp + ')، فالشركة مدينة له بالمبلغ.' : 'مصروف اتحمّل على الشريك أو عكس مصروف (المقابل: ' + qcp + ')، فنقص رصيده.')
        : ty === 'profit' ? 'توزيع أرباح: نصيب الشريك من الربح اتسجل في جاريه (المقابل: ' + qcp + ').'
        : ty === 'settle' ? 'تقفيل عهدة أو فاتورة عميل على حساب الشريك (المقابل: ' + qcp + ').'
        : ty === 'capital' ? 'رأس مال: مقابلها حساب رأس المال (' + qcp + ')، فالجزء ده من حركة الجاري سببه رأس المال مش نقدية.'
        : ty === 'close' ? 'قيد إقفال نهاية سنة: ترحيل رصيد، مش حركة حقيقية، فمستبعد من مجاميع الحركة.'
        : ty === 'open' ? 'رصيد افتتاحي: ده رصيد أول المدة نفسه، معروض كرصيد افتتاحي بمصدره وتاريخه، مش حركة فترة.'
        : ty === 'tr' ? 'ترحيل/تحويل بين الحسابات (المقابل: ' + qcp + ')، راجع بيانه.'
        : 'حركة أخرى (المقابل: ' + qcp + ')، بيانها مش واضح كفاية للتصنيف، راجعها.';
      let splits;
      if (ocTy || !oppCps.length || Math.abs(net) < 0.005) {
        let ty0 = ocTy || 'other';
        if (!ocTy) {
          if (/رأس المال غير المسدد|راس المال غير المسدد|إثبات رأس المال|اثبات رأس المال|رأس مال غير مسدد|unpaid capital/i.test(txt)) ty0 = 'capital';
          else if (/توزيع.*أرباح|توزيعات الأرباح|توزيع ارباح|حصة.*أرباح|أرباح موزعة|profit distribution|dividend/i.test(txt)) ty0 = 'profit';
          else if (/إيداع|ايداع|سحب|تحويل من الشريك|تحويل إلى الشريك|تحويل الى الشريك|دفعة نقدية|deposit|withdraw/i.test(txt)) ty0 = net > 0 ? 'dep' : 'wd';
          else if (tr) ty0 = 'tr';
        }
        splits = [{ ty: ty0, amt: net, cp, why: whyOf(ty0, cp) }];
      } else {
        const sameSide = (ee.ls || []).filter(q => isPartner(q) && !isCust(q) && (!sameEs.length || q.es === myEs)).reduce((t, q) => t + (net > 0 ? (q.cr || 0) : (q.dr || 0)), 0);
        const share = sameSide > 0.005 ? Math.abs(net) / sameSide : 1;
        const raw = oppCps.map(q => ({ q, amt: (net > 0 ? q.dr : q.cr) * share }));
        const rawT = raw.reduce((t, x) => t + x.amt, 0), scale = rawT > 0.005 ? Math.abs(net) / rawT : 0, merged = {};
        raw.forEach(x => { const ty0 = splitTy(x.q), qcp = (x.q.code ? x.q.code + ' - ' : '') + x.q.acct, k = ty0 + '|' + qcp;
          const o = merged[k] = merged[k] || { ty: ty0, amt: 0, cp: qcp, why: whyOf(ty0, qcp) + (oppCps.length > 1 ? ' القيد مركّب: المبلغ موزّع على أطراف القيد كل طرف بحسابه.' : '') };
          o.amt += Math.sign(net) * x.amt * scale; });
        splits = Object.keys(merged).map(k => merged[k]);
        splits.forEach(q => q.amt = r2(q.amt));
        const diff = r2(net - splits.reduce((t, q) => t + q.amt, 0));
        if (Math.abs(diff) > 0.004 && splits.length) splits.sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt))[0].amt = r2(splits[0].amt + diff);
        splits = splits.filter(q => Math.abs(q.amt) > 0.004);
        if (!splits.length) splits = [{ ty: 'other', amt: net, cp, why: whyOf('other', cp) }];
      }
      const ty = splits.slice().sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt))[0].ty;
      const nc = splits.some(q => q.ty !== 'dep' && q.ty !== 'wd' && q.ty !== 'open' && q.ty !== 'close');
      const al = splits.map(q => ({ acct: q.cp, amt: Math.abs(q.amt) }));
      const why = splits.map(q => q.why).join(' ');
      return { line: l, ek, d: l.date, no: String(l.no || ''), en: String(l.es || '').trim(), ds: String(l.ds || '').trim(), dr, cr, bal: run, tr: !!ocTy || ty === 'tr', nc, ty, splits, oc: !!ocTy, al, cp, why } });
      { const cnt = {}; det.forEach(d => { const k = JSON.stringify([d.ek,d.ds,d.dr,d.cr]); cnt[k] = (cnt[k] || 0) + 1; }); det.forEach(d => { d.dup = cnt[JSON.stringify([d.ek,d.ds,d.dr,d.cr])]; }); }
      det.forEach((d, i) => { const am = d.dr || d.cr, opp = d.oc ? [] : det.filter((e2, j) => j !== i && !e2.oc && ((d.dr && e2.cr) || (d.cr && e2.dr)) && Math.abs((e2.dr || e2.cr) - am) < 0.005); d.mir = am > 0.005 && opp.length > 0; d.mir90 = opp.some(e2 => Math.abs(Date.parse(e2.d) - Date.parse(d.d)) <= 90 * 864e5); d.mirFar = d.mir && !d.mir90; });
      const rtP = []; { const dp = splitRows({ det }, ['dep']), wp = splitRows({ det }, ['wd']), used = new Set(); dp.forEach(a => { const m = wp.find(b => !used.has(b) && Math.abs(b.dr - a.cr) < 0.005 && Math.abs(Date.parse(b.d) - Date.parse(a.d)) <= 90 * 864e5); if (m) { used.add(m); a.rt = m.rt = true; rtP.push([a, m]); } }); }
      const rtAmt = r2(rtP.reduce((t, p) => t + p[0].cr, 0)), trDr = r2(det.filter(d => d.oc).reduce((t, d) => t + d.dr, 0)), trCr = r2(det.filter(d => d.oc).reduce((t, d) => t + d.cr, 0)), big = det.slice().sort((a, b) => Math.max(b.dr, b.cr) - Math.max(a.dr, a.cr)).slice(0, 10), dupN = det.filter(d => d.dup > 1).length, nEnt = new Set(det.map(d => d.ek)).size, mirN = det.filter(d => d.mir).length, mirDr = r2(det.filter(d => d.mir).reduce((t, d) => t + d.dr, 0)), mirCr = r2(det.filter(d => d.mir).reduce((t, d) => t + d.cr, 0)); const ncSplits = splitRows({ det }).filter(q => q.ty !== 'dep' && q.ty !== 'wd' && q.ty !== 'open' && q.ty !== 'close'), ncCr = r2(ncSplits.reduce((t, d) => t + d.cr, 0)), ncDr = r2(ncSplits.reduce((t, d) => t + d.dr, 0)), aCr = r2(splitRows({ det }, ['dep']).reduce((t, d) => t + d.cr, 0)), aDr = r2(splitRows({ det }, ['wd']).reduce((t, d) => t + d.dr, 0)), realDr = r2(det.filter(d => !d.oc).reduce((t, d) => t + d.dr, 0)), realCr = r2(det.filter(d => !d.oc).reduce((t, d) => t + d.cr, 0)), realNet = r2(realCr - realDr), cats = (() => { const C = {}; splitRows({ det }).forEach(d => { const c = C[d.ty] = C[d.ty] || { dr: 0, cr: 0, net: 0, n: 0 }; c.dr = r2(c.dr + d.dr); c.cr = r2(c.cr + d.cr); c.net = r2(c.net + d.cr - d.dr); c.n++; }); return C; })(), ocCr = r2(det.filter(d => d.oc).reduce((t, d) => t + d.cr, 0)), ocDr = r2(det.filter(d => d.oc).reduce((t, d) => t + d.dr, 0)), ocNet = r2(ocCr - ocDr), mirFarN = det.filter(d => d.mirFar).length, dupOC = (() => { const cl = det.filter(d => d.ty === 'close'), op = det.filter(d => d.ty === 'open'); const hit = cl.find(a => op.some(b => Math.sign(a.cr - a.dr) === Math.sign(b.cr - b.dr) && Math.abs(Math.abs(a.cr - a.dr) - Math.abs(b.cr - b.dr)) < 0.005)); return hit ? Math.abs(hit.cr - hit.dr) : 0; })(); return { k, p, det, rtAmt, rtP, trDr, trCr, ncCr, ncDr, aCr, aDr, realDr, realCr, realNet, cats, ocCr, ocDr, ocNet, dupOC, mirFarN, big, dupN, nEnt, mirN, mirDr, mirCr, ...(() => {
      const openDet = det.filter(d => d.ty === 'open'), closeDet = det.filter(d => d.ty === 'close');
      const openEntryNet = r2(openDet.reduce((t, d) => t + d.cr - d.dr, 0)), closeNet = r2(closeDet.reduce((t, d) => t + d.cr - d.dr, 0));
      const preDet = (D.opnAll || []).filter(l => isPartner(l) && !isCust(l) && D.accountKey(l) === k).map(l => ({ d: l.date, no: String(l.no || ''), en: String(l.es || '').trim(), ds: String(l.ds || '').trim(), dr: l.dr || 0, cr: l.cr || 0, isOpenE: /الرصيد الافتتاحي|قيد افتتاحي|^افتتاحي$|opening/i.test(String(l.es || '') + ' ' + String(l.ds || '')), why: /الرصيد الافتتاحي|قيد افتتاحي|^افتتاحي$|opening/i.test(String(l.es || '') + ' ' + String(l.ds || '')) ? 'قيد رصيد افتتاحي قبل بداية الفترة، وهو جزء من الرصيد الافتتاحي.' : 'قيد قبل بداية الفترة المختارة، داخل في الرصيد الافتتاحي.' }));
      const tb = tbForPartner(p), tbOpen = tb ? tb.open : null, tbClose = tb ? tb.close : null;
      const srcs = [];
      if (preDet.length) srcs.push('قيود قبل بداية الفترة' + (preDet.some(d => d.isOpenE) ? ' منها قيد افتتاحي بتاريخ ' + [...new Set(preDet.filter(d => d.isOpenE).map(d => d.d))].join('، ') : ''));
      if (openDet.length) srcs.push('قيد الرصيد الافتتاحي بتاريخ ' + [...new Set(openDet.map(d => d.d))].join('، '));
      let openDisp = r2(p.open + openEntryNet), tbOnly = false;
      if (!srcs.length && tbOpen != null && Math.abs(tbOpen) > 0.005) { openDisp = tbOpen; tbOnly = true; srcs.push(tb && tb.src ? tb.src : 'ميزان المراجعة (مدين قبل/دائن قبل)'); }
      else if (tbOpen != null && Math.abs(tbOpen) > 0.005) srcs.push(Math.abs(tbOpen - openDisp) <= 0.01 ? 'ومطابق لافتتاحي ' + (tb && tb.src ? tb.src : 'ميزان المراجعة') + ' ' + fmt(tbOpen) : 'تنبيه: افتتاحي الميزان ' + fmt(tbOpen) + ' مختلف عن افتتاحي القيود ' + fmt(openDisp));
      const openNone = !srcs.length;
      return { openDet, closeDet, openEntryNet, closeNet, preDet, tbOpen, tbClose, openDisp, tbOnly, openNone, openSrc: openNone ? 'لا يوجد رصيد افتتاحي في البيانات المحملة' : srcs.join(' + ') };
    })(), grp: /^2/.test(p.code) ? 'الالتزامات' : /^3/.test(p.code) ? 'حقوق الملكية' : 'أخرى', end: run }; });
    rows.forEach(x => { const close = r2(x.openDisp + x.realNet + x.closeNet); x.p = Object.assign({}, x.p, { open: x.openDisp, close }); x.end = close; }); // one closing everywhere, incl TB-only opening
    const tot = { open: r2(rows.reduce((t, x) => t + x.openDisp, 0)), closeNet: r2(rows.reduce((t, x) => t + x.closeNet, 0)), dr: r2(rows.reduce((t, x) => t + x.p.dr, 0)), cr: r2(rows.reduce((t, x) => t + x.p.cr, 0)), close: r2(rows.reduce((t, x) => t + x.p.close, 0)) };
    tot.rt = r2(rows.reduce((t, x) => t + x.rtAmt, 0)); tot.ncCr = r2(rows.reduce((t, x) => t + x.ncCr, 0)); tot.ncDr = r2(rows.reduce((t, x) => t + x.ncDr, 0)); tot.aCr = r2(rows.reduce((t, x) => t + x.aCr, 0)); tot.aDr = r2(rows.reduce((t, x) => t + x.aDr, 0)); tot.trCr = r2(rows.reduce((t, x) => t + x.trCr, 0)); tot.trDr = r2(rows.reduce((t, x) => t + x.trDr, 0)); tot.ocCr = r2(rows.reduce((t, x) => t + x.ocCr, 0)); tot.ocDr = r2(rows.reduce((t, x) => t + x.ocDr, 0)); tot.ocNet = r2(tot.ocCr - tot.ocDr); tot.realDr = r2(rows.reduce((t, x) => t + x.realDr, 0)); tot.realCr = r2(rows.reduce((t, x) => t + x.realCr, 0)); tot.realNet = r2(tot.realCr - tot.realDr);
    const excl = []; rows.forEach(x => x.det.forEach(d => { if (d.oc) excl.push({ a: x.p.name, d: d.d, no: d.no, en: d.en, dr: d.dr, cr: d.cr }); }));
    const uncl = {}; (D.L || []).forEach(l => { const code = String(l.code || ''); if (hasJari(l.acct) && !isPartner(l) && !isCust(l) && !/^(2211|12041|1204|221)/.test(code) && !/عميل|عملاء|مورد|supplier|customer/i.test(l.acct)) uncl[l.code + ' - ' + l.acct] = 1; }); return { rows, tot, r2, excl, uncl: Object.keys(uncl) };
  }
  const whoOwes = c => c > 0.005 ? T('الشركة مدينة للشريك', 'Company owes partner') : c < -0.005 ? T('الشريك مدين للشركة', 'Partner owes company') : T('متسوّى', 'Settled');
  const catNet = (x, ty) => x.cats && x.cats[ty] ? x.cats[ty].net : 0;
  const partnerNote = x => {
    const parts = [], cap = catNet(x, 'capital'), oth = Math.round((catNet(x, 'other') + catNet(x, 'tr')) * 100) / 100;
    if (cap < -0.005) parts.push('الرصيد المدين سببه رأس مال غير مسدد بمبلغ ' + fmt(-cap) + '، مش سحب نقدي.');
    if (x.openNone) parts.push('لا يوجد رصيد افتتاحي في البيانات المحملة لهذا الشريك، فالختامي = حركة الفترة بس.');
    else parts.push('الرصيد الافتتاحي ' + fmt(x.openDisp) + ' مصدره: ' + x.openSrc + '.');
    if (x.closeDet && x.closeDet.length) parts.push('قيود الإقفال مستبعدة من الحركة بصافي ' + fmt(x.closeNet) + ' فمش بتنفخ مجاميع المدين والدائن.');
    if (x.tbOnly) parts.push('الافتتاحي من ميزان المراجعة ومش موجود كقيد في القيود المحملة: راجع إن قيد الافتتاحي ناقص من السحب.');
    if (x.dupOC) parts.push('تنبيه ازدواج محتمل: قيد إقفال وقيد رصيد افتتاحي بنفس المبلغ ونفس الجانب ' + fmt(x.dupOC) + ' (المجموع ' + fmt(x.dupOC * 2) + '). راجع قبل الاعتماد.');
    if (Math.abs(oth) > 0.005) parts.push('فيه حركة أخرى/ترحيل بصافي ' + fmt(oth) + ' تحتاج مراجعة بيانها.');
    if (!parts.length) parts.push(whoOwes(x.p.close) + '.');
    return parts.join(' ');
  };
  function partnersOwner(D, noMov) {
    const PD = partnerData(D); if (!PD.rows.length) return '<h2 style="color:#14285a;margin:14px 0 4px">★ ' + T('جاري الشركاء', 'Partners current accounts') + '</h2><p style="font-size:13px;color:#555">' + T('مفيش حسابات شركاء ظاهرة في القيود (الحساب لازم يكون اسمه فيه شريك/شركاء/مالك).', 'No partner accounts found.') + '</p>';
    const unclHtml = PD.uncl && PD.uncl.length ? '<div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:8px 10px;margin:6px 0;font-size:12.5px;line-height:1.9"><b>تنبيه:</b> حسابات اسمها فيه كلمة «جاري» كاملة ولم تُصنَّف كشركاء (راجع دليل الحسابات، قد تكون جاري شريك بدون كلمة شريك): ' + PD.uncl.map(esc).join('، ') + '. لم تدخل في أرقام الشركاء أعلاه.</div>' : '';
    const cards = PD.rows.map(x => {
      const oth = Math.round((catNet(x, 'other') + catNet(x, 'tr')) * 100) / 100;
      const rows = [[T('رصيد افتتاحي', 'Opening') + (x.openNone ? '' : ' (' + esc(x.openSrc) + ')'), pOpen(x)], [T('أضاف (إيداع نقدي)', 'Added (cash in)'), catDrill(x, ['dep'], T('أضاف (إيداع نقدي)', 'cash in'), x.aCr, x.aCr)], [T('سحب (سحب نقدي)', 'Withdrew (cash out)'), catDrill(x, ['wd'], T('سحب (سحب نقدي)', 'cash out'), x.aDr, -x.aDr)]];
      if (Math.abs(catNet(x, 'paid')) > 0.005) rows.push([T('مصروفات دفعها الشريك (صافي)', 'Expenses paid by partner (net)'), catDrill(x, ['paid'], T('مصروفات دفعها الشريك (صافي)', 'Expenses paid by partner (net)'), catNet(x, 'paid'), catNet(x, 'paid'))]);
      if (Math.abs(catNet(x, 'profit')) > 0.005) rows.push([T('توزيعات أرباح (صافي)', 'Profit distributions (net)'), catDrill(x, ['profit'], T('توزيعات أرباح (صافي)', 'Profit distributions (net)'), catNet(x, 'profit'), catNet(x, 'profit'))]);
      if (Math.abs(catNet(x, 'settle')) > 0.005) rows.push([T('تقفيل عهدة/عميل (صافي)', 'Custody/client settlement (net)'), catDrill(x, ['settle'], T('تقفيل عهدة/عميل (صافي)', 'Custody/client settlement (net)'), catNet(x, 'settle'), catNet(x, 'settle'))]);
      if (Math.abs(catNet(x, 'capital')) > 0.005) rows.push([T('رأس مال غير مسدد (صافي)', 'Unpaid capital (net)'), catDrill(x, ['capital'], T('رأس مال غير مسدد (صافي)', 'Unpaid capital (net)'), catNet(x, 'capital'), catNet(x, 'capital'))]);
      if (Math.abs(oth) > 0.005) rows.push([T('أخرى/ترحيل (صافي)', 'Other/transfer (net)'), catDrill(x, ['other', 'tr'], T('أخرى/ترحيل (صافي)', 'other/transfer (net)'), oth, oth)]);
      if (x.closeDet && x.closeDet.length) rows.push([T('إقفال مستبعد من الحركة (صافي)', 'Closing excluded (net)'), ocDrill(x, x.closeNet, x.closeNet)]);
      rows.push([T('ختامي', 'Closing'), '<b>' + pClose(x) + '</b>']);
      const recon = T('المطابقة: رصيد افتتاحي ', 'Reconciliation: opening ') + pOpen(x) + (x.openNone ? '' : ' (' + esc(x.openSrc) + ')') + ' + ' + T('حركة الفترة الحقيقية ', 'real period movement ') + realDrill(x, x.realNet, x.realNet) + (x.closeDet && x.closeDet.length ? ' + ' + T('إقفال مستبعد ', 'excluded closing ') + ocDrill(x, x.closeNet, x.closeNet) : '') + ' = ' + T('ختامي ', 'closing ') + pClose(x) + '. ' + T('الحركة الحقيقية: مدين ', 'Real movement: debit ') + realDrill(x, x.realDr, x.realDr, 'dr') + '، ' + T('دائن ', 'credit ') + realDrill(x, x.realCr, x.realCr, 'cr') + '. ' + T('دوس على أي مبلغ عشان تشوف قيوده وسبب كل قيد.', 'Tap any amount to see its entries and why each was made.');
      return '<div data-partner-card="' + esc(x.p.name) + '" style="border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;background:#fff;min-width:260px;flex:1 1 300px"><div style="font-weight:700;color:#14285a;font-size:14px">' + esc(x.p.name) + '</div><div style="font-size:12.5px;color:#555">' + whoOwes(x.p.close) + ' · ' + T('ختامي ', 'Closing ') + '<b>' + pClose(x) + '</b></div><div style="margin:6px 0">' + tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], rows) + '</div><div style="font-size:12.5px;line-height:1.9">' + recon + '</div><div style="font-size:12.5px;line-height:1.9;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:6px 8px;margin-top:6px"><b>' + T('ملاحظة: ', 'Note: ') + '</b>' + esc(partnerNote(x)) + '</div></div>';
    }).join('');
    const body = PD.rows.map(x => [esc(x.p.name), pOpen(x), pDep(x), pWd(x), catDrill(x, ['paid'], T('مصروفات دفعها الشريك (صافي)', 'paid expenses (net)'), catNet(x, 'paid'), catNet(x, 'paid')), catDrill(x, ['profit'], T('توزيعات أرباح (صافي)', 'distributions (net)'), catNet(x, 'profit'), catNet(x, 'profit')), catDrill(x, ['settle', 'capital', 'other', 'tr'], T('تقفيل/رأس مال/أخرى (صافي)', 'settlement/capital/other (net)'), Math.round((catNet(x, 'settle') + catNet(x, 'capital') + catNet(x, 'other') + catNet(x, 'tr')) * 100) / 100, Math.round((catNet(x, 'settle') + catNet(x, 'capital') + catNet(x, 'other') + catNet(x, 'tr')) * 100) / 100), ocDrill(x, x.closeNet, x.closeNet), pClose(x), '<b style="color:' + (x.p.close > 0.005 ? '#b45309' : x.p.close < -0.005 ? '#c2185b' : '#0b6e4f') + '">' + whoOwes(x.p.close) + '</b>']);
    const catTot = ty => Math.round(PD.rows.reduce((t, x) => t + catNet(x, ty), 0) * 100) / 100;
    const totDrill = (tys, label, expected, display) => ddL(fmt(display == null ? expected : display), T('الإجمالي: ', 'Total: ') + label + ' — ' + T('القيود المكونة للمبلغ', 'entries making up this amount'), PD.rows.reduce((a, x) => a.concat(lr(splitRows(x, tys), d => d.cr - d.dr, x.p.name)), []), expected, T('كل القيود اللي كوّنت الإجمالي، وسبب كل قيد مكتوب جنبه.', 'Every entry making up the total, with its reason.'));
    body.push(['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(PD.tot.open) + '</b>', '<b>' + totDrill(['dep'], T('أضاف (إيداع نقدي)', 'cash in'), PD.tot.aCr) + '</b>', '<b>' + totDrill(['wd'], T('سحب (سحب نقدي)', 'cash out'), -PD.tot.aDr, PD.tot.aDr) + '</b>', '<b>' + totDrill(['paid'], T('مصروفات دفعها الشريك (صافي)', 'paid expenses (net)'), catTot('paid')) + '</b>', '<b>' + totDrill(['profit'], T('توزيعات أرباح (صافي)', 'distributions (net)'), catTot('profit')) + '</b>', '<b>' + totDrill(['settle', 'capital', 'other', 'tr'], T('تقفيل/رأس مال/أخرى (صافي)', 'settlement/capital/other (net)'), Math.round((catTot('settle') + catTot('capital') + catTot('other') + catTot('tr')) * 100) / 100) + '</b>', '<b>' + totDrill(['close'], T('إقفال مستبعد (صافي)', 'excluded closing (net)'), PD.tot.closeNet) + '</b>', '<b>' + fmt(PD.tot.close) + '</b>', '<b>' + whoOwes(PD.tot.close) + '</b>']);
    const search = '<div style="margin:6px 0"><input type="search" placeholder="' + T('ابحث عن شريك بالكتابة…', 'Search partner…') + '" oninput="var q=this.value;document.querySelectorAll(\'[data-partner-card]\').forEach(function(e){e.style.display=e.getAttribute(\'data-partner-card\').indexOf(q)>=0?\'\':\'none\';});" style="min-width:240px;padding:6px 8px"></div>';
    return '<h2 style="color:#14285a;margin:14px 0 4px">★ ' + T('جاري الشركاء', 'Partners current accounts') + '</h2><div style="font-size:12.5px;line-height:1.9;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px 10px;margin:6px 0">' + T('بطاقة بسيطة لكل شريك تحت: افتتاحي، أضاف، سحب، مصروفات دفعها، توزيعات، ختامي وملاحظة. قيد الرصيد الافتتاحي معروض كرصيد افتتاحي بمصدره وتاريخه، وقيود الإقفال بس مستبعدة من الحركة فمش بتنفخ الأرقام.', 'A simple card per partner below. Closing/opening entries are excluded from movement.') + '</div>' + search + '<div style="display:flex;flex-wrap:wrap;gap:10px">' + cards + '</div>' + unclHtml + '<details style="margin:8px 0;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px"><summary style="cursor:pointer;font-weight:700;color:#14285a">' + T('جدول المقارنة بين الشركاء (تفاصيل)', 'Partner comparison table (details)') + '</summary><div style="overflow-x:auto">' + tbl([T('الشريك', 'Partner'), T('افتتاحي', 'Opening'), T('أضاف (إيداع نقدي)', 'Cash in'), T('سحب (سحب نقدي)', 'Cash out'), T('مصروفات دفعها (صافي)', 'Paid expenses (net)'), T('توزيعات أرباح (صافي)', 'Distributions (net)'), T('تقفيل/رأس مال/أخرى (صافي)', 'Settlement/capital/other (net)'), T('إقفال مستبعد (صافي)', 'Excluded closing (net)'), T('ختامي', 'Closing'), T('مين مدين لمين', 'Who owes whom')], body) + '</div>' + (PD.tot.rt > 0.005 ? '<div style="font-size:12.5px;line-height:1.9;background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:8px 10px;margin:6px 0"><b>' + T('دوران في الإيداع والسحب النقدي: ', 'Cash round trips: ') + '</b>' + T('مبالغ دخلت وخرجت نقديًا بنفس القيمة خلال 90 يومًا بإجمالي ' + fmt(PD.tot.rt) + '، بتنفخ الإيداع والسحب من غير ما تغيّر الرصيد.', 'Equal cash in/out within 90 days.') + '</div>' : '') + '</details>' + (noMov ? '' : movBlock(PD, D));
  }
  const TYL = { dep: ['إيداع نقدي', 'إيداع نقدي'], wd: ['سحب نقدي', 'سحب نقدي'], paid: ['مصروف دفعه الشريك', 'عكس مصروف / مصروف على الشريك'], profit: ['توزيع أرباح', 'توزيع أرباح (مدين)'], settle: ['تقفيل عهدة/عميل', 'تقفيل عهدة/عميل (مدين)'], capital: ['رأس مال غير مسدد', 'رأس مال غير مسدد'], open: ['رصيد افتتاحي', 'رصيد افتتاحي'], close: ['قيد إقفال مستبعد من الحركة', 'قيد إقفال مستبعد من الحركة'], tr: ['ترحيل / تحويل بين الحسابات', 'ترحيل / تحويل بين الحسابات'], other: ['حركة أخرى تحتاج مراجعة', 'حركة أخرى تحتاج مراجعة'] };
  function stmtModel(x, D) {
    const r2 = v => Math.round(v * 100) / 100, G = {}, order = [];
    splitRows(x).forEach(d => {
      let sec, lab, key;
      sec = d.ty === 'open' ? 'open' : d.ty === 'close' ? 'oc' : d.ty; lab = (TYL[d.ty] || TYL.other)[d.cr > 0.005 ? 0 : 1];
      const cpn = d.cp || 'غير محدد'; key = sec + '|' + lab; if (!G[key]) { G[key] = { sec, lab, cp: cpn, n: 0, cr: 0, dr: 0, it: [], sm: {} }; order.push(key); }
      const g = G[key]; g.n++; g.cr = r2(g.cr + d.cr); g.dr = r2(g.dr + d.dr); g.it.push(d); if (sec !== 'dep' && sec !== 'wd') { const sg = d.cr - d.dr >= 0 ? 1 : -1; d.al.forEach(q => { const z = g.sm[q.acct] = g.sm[q.acct] || { acct: q.acct, amt: 0, en: new Set(), it: [], rw: [] }; z.amt = r2(z.amt + sg * q.amt); z.en.add(d.ek); z.it.push(d); z.rw.push({ d: d.d, no: d.no, en: d.en || d.ds || '', cp: q.acct, amt: sg * q.amt }); }); }
    });
    const gs = order.map(k => G[k]); gs.forEach(g => { g.net = r2(g.cr - g.dr); g.sub = Object.keys(g.sm).map(k => g.sm[k]).sort((p, q) => Math.abs(q.amt) - Math.abs(p.amt)); if (g.sec !== 'dep' && g.sec !== 'wd') g.cp = g.sub.length === 1 ? g.sub[0].acct : g.sub.length ? 'التفصيل بالأسفل (' + g.sub.length + ' حساب)' : g.cp; const nn = []; if (g.cp === 'غير محدد') nn.push('بدون حساب مقابل واضح'); if (g.it.some(d => d.dup > 1)) nn.push('فيه سطر مكرر'); if (g.it.some(d => d.mir)) nn.push('فيه مبلغ متطابق عكسيًا'); if (/أرباح/.test(g.lab)) nn.push('قارن بالنسبة المتفق عليها'); if (g.sec === 'oc') nn.push('مستبعد من مجاميع الحركة'); g.note = nn.join('، '); });
    const sum = sec => r2(gs.filter(g => g.sec === sec).reduce((t, g) => t + g.net, 0)), dep = sum('dep'), wd = sum('wd'), paid = sum('paid'), profit = sum('profit'), settle = sum('settle'), capital = sum('capital'), other = r2(sum('other') + sum('tr')), nc = r2(paid + profit + settle + capital + other), oc = sum('oc'), open = x.openDisp, calc = r2(open + dep + wd + nc + oc + (x.tbOnly ? -x.openDisp : 0)), close = x.end;
    const tot = r2(x.det.reduce((t, d) => t + Math.max(d.dr, d.cr), 0)), notes = [], top = x.big[0];
    const noCp = x.det.filter(d => !d.cp); if (noCp.length) notes.push('فيه ' + noCp.length + ' قيد من غير حساب مقابل واضح. راجعهم.');
    if (x.dupN) notes.push('فيه ' + x.dupN + ' سطر مكرر بالكامل (نفس التاريخ ورقم القيد والمبلغ). ممكن يكون تكرار في الملف.');
    if (x.mirN) notes.push('فيه ' + x.mirN + ' حركة بنفس المبلغ بالظبط عكس بعض (مدين ' + fmt(x.mirDr) + ' ودائن ' + fmt(x.mirCr) + '). التساوي وحده لا يثبت أنه عكس أو نقل رصيد.');
    if (top && x.det.length > 2 && Math.max(top.dr, top.cr) >= 0.25 * tot) notes.push('أكبر قيد (رقم ' + (top.no || '-') + ' بتاريخ ' + top.d + ' بمبلغ ' + fmt(Math.max(top.dr, top.cr)) + ') يمثل ' + Math.round(100 * Math.max(top.dr, top.cr) / tot) + '% من إجمالي حركة الحساب. اتأكد منه.');
    x.rtP.forEach(p => notes.push('دوران: إيداع رقم ' + (p[0].no || '-') + ' بتاريخ ' + p[0].d + ' وسحب رقم ' + (p[1].no || '-') + ' بتاريخ ' + p[1].d + ' بنفس المبلغ ' + fmt(p[0].cr) + '. بيلغوا بعض وبينفخوا الإيداعات والسحوبات. اتأكد إنه حقيقي.'));
    const late = x.det.filter(d => d.ty === 'tr' && D && D.to && d.d === D.to); if (late.length) notes.push('فيه ' + late.length + ' حركة بتاريخ آخر الفترة (' + D.to + '). راجع ليه اتعمل.');
    if (gs.some(g => g.sec === 'profit')) notes.push('فيه أرباح محتسبة أو موزعة على الشريك. قارن نسبته بالنسبة المتفق عليها في العقد (تبويب تصفية الشركاء).');
    if (capital < -0.005) notes.push('الرصيد المدين سببه رأس مال غير مسدد بمبلغ ' + fmt(-capital) + '، مش سحب نقدي.');
    if (x.closeDet && x.closeDet.length) notes.push('قيود الإقفال مستبعدة من مجاميع الحركة بصافي ' + fmt(oc) + '، فالحركة الحقيقية مدين ' + fmt(x.realDr) + ' ودائن ' + fmt(x.realCr) + ' بس. الرصيد الافتتاحي ' + fmt(open) + ' مصدره: ' + x.openSrc + '.');
    if (Math.abs(other) > 0.005) notes.push('فيه حركة أخرى/ترحيل بصافي ' + fmt(other) + ' تحتاج مراجعة بيانها.');
    if (x.dupOC) notes.push('تنبيه ازدواج محتمل: فيه قيد إقفال وقيد رصيد افتتاحي بنفس المبلغ ' + fmt(x.dupOC) + ' (المجموع ' + fmt(x.dupOC * 2) + '). لو الاتنين بيمثلوا نفس الرصيد فالرصيد متكرر مرتين، راجع قبل الاعتماد.');
    if (x.mirFarN) notes.push('فيه ' + x.mirFarN + ' حركة متطابقة عكسيًا لكن بعد أكثر من 90 يوم، فلا تُحسب دورانًا ولا تُستبعد من الإيداعات/السحوبات.');
    if (dep > 0.005 && wd < -0.005 && Math.abs(dep + wd) <= 0.5 && nc < -0.5) notes.push('توضيح: الإيداع والسحب النقدي بيلغوا بعض (صافيهم صفر تقريبًا)، والرصيد المدين الختامي جاي من حركة غير نقدية مصنفة بمبلغ ' + fmt(-nc) + '، مش من سحب نقدي إضافي.');
    if (close < -0.005) notes.push('الرصيد الختامي سالب: الشريك مدين للشركة بمبلغ ' + fmt(-close) + '.');
    if (Math.abs(calc - close) > 0.005) notes.push('تنبيه: الكشف مش مطابق للرصيد بفرق ' + fmt(r2(calc - close)) + '. راجع الملف.');
    const nct = gs.filter(g => g.sec !== 'dep' && g.sec !== 'wd' && g.sec !== 'oc').map(g => g.lab + ' ' + fmt(g.net)).join('، ');
    const who = close > 0.005 ? 'الشركة مدينة للشريك ' + x.p.name + ' بمبلغ ' + fmt(close) : close < -0.005 ? 'الشريك ' + x.p.name + ' مدين للشركة بمبلغ ' + fmt(-close) : 'حساب الشريك ' + x.p.name + ' متسوّى';
    const terms = [['إيداع نقدي', dep], ['سحب نقدي', wd], ['مصروفات دفعها الشريك', paid], ['توزيعات أرباح', profit], ['تقفيل عهدة/عميل', settle], ['رأس مال غير مسدد', capital], ['أخرى/ترحيل', other]].filter(t => Math.abs(t[1]) > 0.005);
    const sentence = who + ' لأن: افتتاحي ' + fmt(open) + terms.map(t => ' + ' + t[0] + ' ' + fmt(t[1])).join('') + (x.ocDr || x.ocCr ? ' + إقفال مستبعد من الحركة ' + fmt(oc) : '') + ' = ختامي ' + fmt(close) + '. الحركة الحقيقية بدون الإقفال/الافتتاحي: مدين ' + fmt(x.realDr) + ' ودائن ' + fmt(x.realCr) + '.';
    const sec2 = k => lr([].concat.apply([], gs.filter(g => g.sec === k).map(g => g.it)), d => d.cr - d.dr), L2 = (v, t, k) => ddL(fmt(Math.abs(v)), x.p.name + ': ' + t, sec2(k), v);
    const termHtml = [['dep', 'إيداع نقدي', dep], ['wd', 'سحب نقدي', wd], ['paid', 'مصروفات دفعها الشريك', paid], ['profit', 'توزيعات أرباح', profit], ['settle', 'تقفيل عهدة/عميل', settle], ['capital', 'رأس مال غير مسدد', capital]].filter(t => Math.abs(t[2]) > 0.005).map(t => ' + ' + esc(t[1]) + ' ' + ddL(fmt(t[2]), x.p.name + ': ' + t[1], sec2(t[0]), t[2])).join('') + (Math.abs(other) > 0.005 ? ' + ' + esc('أخرى/ترحيل') + ' ' + ddL(fmt(other), x.p.name + ': أخرى/ترحيل', sec2('other').concat(sec2('tr')), other) : '');
    const sentenceHtml = esc(who) + ' ' + esc('لأن: افتتاحي') + ' ' + ddL(x.openNone ? 'لا يوجد رصيد افتتاحي في البيانات المحملة' : fmt(open), x.p.name + ': رصيد افتتاحي (' + x.openSrc + ')', lr((x.preDet || []).concat(x.openDet || []), d => d.cr - d.dr), x.tbOnly || x.openNone ? null : open, 'مصدر الرصيد الافتتاحي: ' + x.openSrc + '.') + termHtml + (x.ocDr || x.ocCr ? ' + ' + esc('إقفال مستبعد من الحركة') + ' ' + ddL(fmt(oc), x.p.name + ': إقفال مستبعد من الحركة', sec2('oc'), oc) : '') + ' = ' + esc('ختامي') + ' ' + ddL(fmt(close), x.p.name + ': ختامي', lr(x.det, d => d.cr - d.dr), r2(close - open), 'ختامي ' + fmt(close) + ' = رصيد افتتاحي ' + fmt(open) + ' (' + x.openSrc + ') + حركة حقيقية ' + fmt(x.realNet) + ' + إقفال مستبعد ' + fmt(oc) + '.') + '.';
    return { openSrc: x.openSrc, openNone: x.openNone, tbOnly: x.tbOnly, openRows: lr((x.preDet || []).concat(x.openDet || []), d => d.cr - d.dr), gs, rt: x.rtAmt, rtP: x.rtP, dep, wd, paid, profit, settle, capital, other, nc, oc, cats: x.cats, realDr: x.realDr, realCr: x.realCr, realNet: x.realNet, dupOC: x.dupOC, mirFarN: x.mirFarN, totDr: x.realDr, totCr: x.realCr, open, close, calc, notes, sentence, sentenceHtml, px: 1, all: lr(x.det, d => d.cr - d.dr), name: x.p.name };
  }
  function stmtHtml(M, full, D) {
    const sgn = v => (v < 0 ? '-' : '') + fmt(Math.abs(v)), TD = 'padding:5px 8px;border:1px solid #cbd5e1';
    const line = (a, b, c, d, e, bold) => '<tr style="' + (bold ? 'background:#e8edf8;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact' : '') + '"><td style="' + TD + '">' + a + '</td><td style="' + TD + '">' + (b || '') + '</td><td style="' + TD + ';text-align:center">' + (c === '' || c == null ? '' : c) + '</td><td style="' + TD + ';text-align:end;white-space:nowrap">' + d + '</td><td style="' + TD + ';font-size:12px">' + (e || '') + '</td></tr>';
    const sec = (t, key) => { const g = M.gs.filter(q => q.sec === key); if (!g.length) return ''; return '<tr style="background:#14285a;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact"><td colspan="5" style="padding:5px 8px;font-weight:700">' + t + '</td></tr>' + g.map(q => line(full ? esc(q.lab) : '<details><summary style="cursor:pointer">' + esc(q.lab) + '</summary><div style="overflow-x:auto">' + tbl([T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('الوصف', 'Description'), T('الحساب المقابل', 'Counter'), T('مدين', 'Dr'), T('دائن', 'Cr')], q.it.map(d => [esc(d.d), esc(d.no), esc(d.en || d.ds || '-'), esc(d.cp || '-'), d.dr ? fmt(d.dr) : '', d.cr ? fmt(d.cr) : ''])) + '</div></details>', esc(q.cp), q.n, ddL(sgn(q.net), q.lab + ' - ' + q.cp, lr(q.it, d => d.cr - d.dr), q.net), esc(q.note)) + (q.sec !== 'dep' && q.sec !== 'wd' && q.sub.length > 1 ? q.sub.map(z => line(full ? '&nbsp;&nbsp;↳ ' + T('تفصيل', 'detail') : '<details><summary style="cursor:pointer">&nbsp;&nbsp;↳ ' + T('تفصيل', 'detail') + '</summary><div style="overflow-x:auto">' + tbl([T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('الوصف', 'Description'), T('مدين', 'Dr'), T('دائن', 'Cr')], z.it.map(d => [esc(d.d), esc(d.no), esc(d.en || d.ds || '-'), d.dr ? fmt(d.dr) : '', d.cr ? fmt(d.cr) : ''])) + '</div></details>', esc(z.acct), z.en.size, ddL(sgn(z.amt), q.lab + ' - ' + z.acct, z.rw, z.amt), '')).join('') : '')).join(''); };
    return '<div style="font-size:14px;line-height:2;background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:8px 12px;margin:6px 0"><b>' + M.sentenceHtml + '</b></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="background:#14285a;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact"><th style="' + TD + ';text-align:start">' + T('البند', 'Item') + '</th><th style="' + TD + ';text-align:start">' + T('الحساب المقابل', 'Counter account') + '</th><th style="' + TD + '">' + T('عدد القيود', 'Entries') + '</th><th style="' + TD + '">' + T('المبلغ (+ للشريك / - عليه)', 'Amount') + '</th><th style="' + TD + ';text-align:start">' + T('ملاحظة', 'Note') + '</th></tr>' + line(T('رصيد افتتاحي', 'Opening') + (M.openNone ? '' : ' (' + esc(M.openSrc) + ')'), '', '', M.px ? ddL(M.openNone ? T('لا يوجد رصيد افتتاحي في البيانات المحملة', 'No opening balance in the loaded data') : sgn(M.open), M.name + ': ' + T('الرصيد الافتتاحي', 'opening') + ' (' + M.openSrc + ')', M.openRows || [], M.tbOnly || M.openNone ? null : M.open, T('مصدر الرصيد الافتتاحي: ', 'Opening source: ') + M.openSrc + '.') : sgn(M.open), M.openNone ? T('الختامي = حركة الفترة بس', 'Closing = period movement only') : '', 1) + sec(T('إيداع نقدي', 'Cash deposits'), 'dep') + sec(T('سحب نقدي', 'Cash withdrawals'), 'wd') + sec(T('مصروفات دفعها الشريك', 'Expenses paid by partner'), 'paid') + sec(T('توزيعات أرباح', 'Profit distributions'), 'profit') + sec(T('تقفيل عهدة/عميل', 'Custody/client settlement'), 'settle') + sec(T('رأس مال غير مسدد', 'Unpaid capital'), 'capital') + sec(T('ترحيل / تحويل بين الحسابات', 'Transfers'), 'tr') + sec(T('حركة أخرى تحتاج مراجعة', 'Other movements to review'), 'other') + sec(T('إقفال مستبعد من الحركة', 'Closing excluded from movement'), 'oc') + (M.rt > 0.005 ? line('<i>' + T('منها دوران (إيداع وسحب بنفس المبلغ، مش بيغيّر الرصيد)', 'of which round trips') + '</i>', '', M.rtP.length, ddL(fmt(M.rt), M.name + ': ' + T('دوران', 'round trips'), [].concat.apply([], M.rtP.map(p => lr([p[0]], d => d.cr).concat(lr([p[1]], d => -d.dr)))), null, 'كل زوج إيداع وسحب بنفس المبلغ في تواريخ متقاربة؛ مجموعهم صفر. المبلغ المنسوب للدوران ' + fmt(M.rt) + '.'), 'الصافي بعد الاستبعاد: إيداع نقدي ' + fmt(Math.round((M.dep - M.rt) * 100) / 100) + ' | سحب نقدي ' + fmt(Math.round((-M.wd - M.rt) * 100) / 100)) : '') + line(T('الرصيد الختامي', 'Closing'), '', '', ddL(sgn(M.close), M.name + ': ' + T('الرصيد الختامي = الافتتاحي + حركة الفترة', 'closing'), M.all, Math.round((M.close - M.open) * 100) / 100, 'الختامي ' + fmt(M.close) + ' = الافتتاحي ' + fmt(M.open) + ' + مجموع حركة الفترة (دائن موجب، مدين سالب).'), esc(M.close > 0.005 ? 'الشركة مدينة للشريك' : M.close < -0.005 ? 'الشريك مدين للشركة' : 'متسوّى'), 1) + '</table></div>' + '<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:8px 12px;margin:8px 0;font-size:13px;line-height:1.9"><b>' + T('ملحوظات للمراجعة', 'Review notes') + '</b>' + (M.notes.length ? '<ul style="margin:4px 0;padding-inline-start:20px">' + M.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '<div>' + T('مفيش ملحوظات تستدعي المراجعة.', 'Nothing to review.') + '</div>') + '</div>';
  }
  function stmtSection(D) {
    const PD = partnerData(D); if (!PD.rows.length) return '';
    return '<h3 style="color:#14285a;margin:16px 0 4px">' + T('كشف توضيحي لكل شريك', 'Partner statements') + '</h3>' + PD.rows.map(x => '<div style="margin:10px 0;page-break-inside:avoid"><h4 style="margin:6px 0;color:#14285a">' + esc(x.p.name) + '</h4>' + stmtHtml(stmtModel(x, D), true, D) + '</div>').join('');
  }
  function movBlock(PD, D) {
    window.__PM = PD.rows.map(x => stmtModel(x, D));
    const hdp = (M) => '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('كشف توضيحي لحساب الشريك: ', 'Partner statement: ') + esc(M.name) + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>';
    window.__pmP = i => { const M = window.__PM[i]; if (M) printNow(hdp(M) + stmtHtml(M, true, D) + foot() + '</div>'); };
    window.__pmX = i => {
      const M = window.__PM[i]; if (!M) return; const a = [['كشف توضيحي لحساب الشريك: ' + M.name], ['من', D.from, 'إلى', D.to], ['إعداد: أحمد المغازي ومحمد اللواتي'], CO() ? ['الشركة: ' + CO()] : [], [], [M.sentence], [], ['البند', 'الحساب المقابل', 'عدد القيود', 'المبلغ (+ للشريك / - عليه)', 'ملاحظة'], ['رصيد أول الفترة', '', '', M.open, '']];
      [['dep', 'إيداع نقدي'], ['wd', 'سحب نقدي'], ['paid', 'مصروفات دفعها الشريك'], ['profit', 'توزيعات أرباح'], ['settle', 'تقفيل عهدة/عميل'], ['capital', 'رأس مال غير مسدد'], ['tr', 'ترحيل / تحويل'], ['other', 'حركة أخرى تحتاج مراجعة'], ['oc', 'إقفال/افتتاحي مستبعد من الحركة']].forEach(p => { const g = M.gs.filter(q => q.sec === p[0]); if (g.length) { a.push([p[1]]); g.forEach(q => { a.push(['   ' + q.lab, q.cp, q.n, q.net, q.note]); if (q.sec !== 'dep' && q.sec !== 'wd' && q.sub.length > 1) q.sub.forEach(z => a.push(['         ↳ تفصيل', z.acct, z.en.size, z.amt, ''])); }); } });
      a.push(['الرصيد الختامي', '', '', M.close, M.close > 0.005 ? 'الشركة مدينة للشريك' : M.close < -0.005 ? 'الشريك مدين للشركة' : 'متسوّى'], [], ['ملحوظات للمراجعة']); (M.notes.length ? M.notes : ['مفيش ملحوظات']).forEach(n => a.push([n]));
      const b = [['البند', 'التاريخ', 'رقم القيد', 'اسم القيد', 'بيان السطر', 'الحساب المقابل', 'مدين', 'دائن']]; M.gs.forEach(q => q.it.forEach(d => b.push([q.lab, d.d, d.no, d.en, d.ds, d.cp, d.dr || '', d.cr || ''])));
      const ws = XLSX.utils.aoa_to_sheet(a), w2 = XLSX.utils.aoa_to_sheet(b); ws['!cols'] = [44, 36, 12, 22, 40].map(w => ({ wch: w })); w2['!cols'] = [44, 12, 10, 28, 36, 30, 14, 14].map(w => ({ wch: w }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Statement'); XLSX.utils.book_append_sheet(wb, w2, 'Entries'); wb.Workbook = { Views: [{ RTL: true }] };
      (window.__xlsave ? window.__xlsave(wb, 'partner-statement.xlsx') : XLSX.writeFile(wb, 'partner-statement.xlsx'));
    };
    let h = '<div style="margin:8px 0"><b>' + T('كشف توضيحي للشريك:', 'Partner statement:') + '</b> ' + PD.rows.map((x, i) => '<a href="#pm-' + i + '" onclick="var e=document.getElementById(\'pm-' + i + '\');if(e){e.open=true;e.scrollIntoView({behavior:\'smooth\'});}return false" style="display:inline-block;background:#14285a;color:#fff;border-radius:8px;padding:4px 10px;margin:2px;text-decoration:none;font-size:12.5px">' + T('عرض القيود', 'View entries') + ' - ' + esc(x.p.name) + '</a>').join('') + '</div>';
    PD.rows.forEach((x, i) => { const M = window.__PM[i]; h += '<details id="pm-' + i + '" style="margin:6px 0;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px"><summary style="cursor:pointer;font-weight:700;color:#14285a">' + esc(x.p.name) + ' | ' + T('ختامي ', 'Closing ') + fmt(M.close) + '</summary><div style="margin:6px 0"><button class="btn" onclick="window.__pmP(' + i + ')">🖨 PDF</button> <button class="btn" onclick="window.__pmX(' + i + ')">⬇ Excel</button></div>' + stmtHtml(M, false, D) + '<div style="font-size:11.5px;color:#555">' + T('دوس على أي بند عشان تشوف القيود اللي جواه. التصنيف تلقائي من اسم القيد والحساب المقابل، راجعه قبل ما تسلمه للشريك.', 'Tap an item to see its entries.') + '</div></details>'; });
    return h;
  }
  function partnerSourceView(D) {
    const grouped = new Map();
    for (const l of D.reportRows || []) {
      if (!l.reportKey) continue;
      if (!grouped.has(l.reportKey)) grouped.set(l.reportKey, []);
      grouped.get(l.reportKey).push(l);
    }
    return l => {
      if (!l) return '';
      const rows = grouped.get(l.reportKey) || [l], active = rows.filter(q => q.sourceDebit !== 0 || q.sourceCredit !== 0);
      const pureSide = q => q.sourceDebit > 0 && q.sourceCredit === 0 ? 1 : q.sourceCredit > 0 && q.sourceDebit === 0 ? -1 : 0;
      const side = pureSide(l), opposite = active.filter(q => pureSide(q) === -side && side !== 0);
      const oppositeAccounts = new Set(opposite.filter(q => q.code && q.code !== l.code).map(q => q.code));
      const balanced = active.reduce((n, q) => n + q.sourceDebit - q.sourceCredit, 0) === 0;
      // Do not assign any compound entry's opposite-side amount to a partner line.
      const twoSides = l.reportKey && active.length === 2 && balanced && opposite.length === 1 && !!l.code && oppositeAccounts.size === 1 && !!opposite[0].acct;
      const status = twoSides ? 'single' : !l.reportKey || active.length < 2 || !balanced || !opposite.length ? 'unknown' : 'compound';
      const title = status === 'single' ? T('المقابل الوحيد في السطور المتاحة: ', 'Only counterpart in the available lines: ') + [opposite[0].code, opposite[0].acct].join(' - ') : status === 'compound' ? T('قيد مركّب: المقابل مش محدد لكل سطر', 'Compound entry: no line-level counterpart') : T('المقابل غير مؤكد من البيانات', 'Counterpart not established from the data');
      const msg = !l.reportKey ? T('السطر من غير رقم أو معرّف قيد؛ مفيش تجميع تلقائي.', 'This line has no entry number or ID; no other lines were grouped.') : T('السطور المتاحة في المصدر. كلمة «طرف عكسي» بتوضح الجانب المحاسبي، مش تخصيص المبلغ للسطر.', 'Available source lines. Opposite side indicates the accounting side, not an allocation to this line.');
      const label = [l.reportCompany, l.reportBranch, l.reportType, l.reportId ? T('معرّف: ', 'ID: ') + l.reportId : ''].filter(Boolean).join(' | ');
      return '<details data-report-row="' + esc(JSON.stringify([l.reportKey,l.row])) + '" data-partner-source="' + status + '" style="min-width:220px"><summary style="cursor:pointer;font-weight:700">' + esc(title) + '</summary><div style="font-size:11px;padding:4px 0">' + esc(msg) + (label ? '<br>' + esc(label) : '') + '</div>' + '<div role="table" style="border:1px solid #cbd5e1;min-width:315px">' + [ [T('سطر', 'Row'), T('الحساب والكود', 'Account and code'), T('مدين', 'Debit'), T('دائن', 'Credit')] ].concat(rows.map(q => [esc(String(q.row || '')), esc([q.code,q.acct].filter(Boolean).join(' - ')) + (q === l ? '<br><b>' + T('سطر الحساب المعروض', 'Selected account line') + '</b>' : side && pureSide(q) === -side ? '<br>' + T('طرف عكسي في القيد', 'Opposite side in journal') : '') + (q.ds ? '<br>' + esc(q.ds) : ''), q.sourceDebit ? fmt(q.sourceDebit / 100) : '', q.sourceCredit ? fmt(q.sourceCredit / 100) : ''])).map((cells, i) => '<div role="row" style="display:grid;grid-template-columns:32px minmax(110px,1fr) 68px 68px;border-bottom:1px solid #e2e8f0;' + (i ? '' : 'font-weight:700;background:#e2e8f0') + '">' + cells.map(v => '<span role="' + (i ? 'cell' : 'columnheader') + '" style="padding:4px;overflow-wrap:anywhere">' + v + '</span>').join('') + '</div>').join('') + '</div>'  + '</details>';
    };
  }
  function partnersAcct(D) {
    const PD = partnerData(D), tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>'; if (!PD.rows.length) return partnersOwner(D);
    let h = partnersOwner(D, true);
    const sourceView = partnerSourceView(D);
    h += '<details style="margin:8px 0;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px"><summary style="cursor:pointer;font-weight:700;color:#14285a">' + T('تفاصيل المحاسب: حركة حسابات الشركاء والمطابقة', 'Accountant details: partner movements and reconciliation') + '</summary><section id="partner-journal-movement"><h4 style="margin:10px 0 4px">' + T('حركة حسابات الشركاء من القيود المحمّلة', 'Partner account movements from loaded journal lines') + '</h4>' + tw([T('الشريك', 'Partner'), T('كود الحساب', 'Code'), T('مجموعة الحساب', 'Account group'), T('افتتاحي', 'Opening'), T('حركة الفترة الحقيقية', 'Real period movement'), T('إقفال مستبعد', 'Excluded closing'), T('ختامي', 'Closing'), T('فحص المطابقة', 'Reconciliation check')], PD.rows.map(x => [esc(x.p.name), esc(String(x.p.code)), esc(x.grp), pOpen(x), realDrill(x, x.realNet, x.realNet), ocDrill(x, x.closeNet, x.closeNet), pClose(x), fmt(PD.r2(x.openDisp + x.realNet + x.closeNet + (x.tbOnly ? -x.openDisp : 0) - x.p.close))])) + '<div style="font-size:11.5px;color:#555;margin:4px 0">' + T('المطابقة: رصيد افتتاحي (بمصدره: قبل الفترة أو قيد افتتاحي أو ميزان المراجعة) + حركة الفترة الحقيقية + إقفال مستبعد = ختامي، وفحص المطابقة لازم صفر.', 'Opening (with source) + real movement + excluded closing = closing; check must be zero.') + '</div></section>';
    h += '<h4 style="margin:10px 0 4px">' + T('قيود الإقفال/الافتتاحي المستبعدة من الحركة (للمراجعة)', 'Closing/opening entries excluded from movement (for review)') + '</h4>' + (PD.excl.length ? tw([T('الحساب', 'Account'), T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('اسم القيد', 'Entry name'), T('مدين', 'Debit'), T('دائن', 'Credit')], PD.excl.map(z => [esc(z.a), esc(z.d), esc(z.no), esc(z.en || '-'), z.dr ? fmt(z.dr) : '', z.cr ? fmt(z.cr) : ''])) + '<div style="font-size:11.5px;color:#555">' + T('دي قيود اسمها/بيانها قيد إقفال أو رصيد افتتاحي. مستبعدة من مجاميع الحركة الحقيقية وتظهر صافيها في المطابقة بس، عشان ما تنفخش المدين والدائن (زي 14 مليون إقفال + 14 مليون افتتاحي).', 'Closing/opening entries are excluded from real movement totals and shown only as a net in the reconciliation.') + '</div>' : '<p style="font-size:13px">' + T('مفيش قيود إقفال/افتتاحي مستبعدة.', 'None.') + '</p>');
    h += '<h4 style="margin:10px 0 4px">' + T('مجاميع حركة الفترة الحقيقية لكل شريك', 'Real period movement totals per partner') + '</h4>' + tw([T('الحساب', 'Account'), T('عدد السطور', 'Lines'), T('عدد القيود', 'Entries'), T('افتتاحي', 'Opening'), T('مجموع المدين الحقيقي', 'Real total debit'), T('مجموع الدائن الحقيقي', 'Real total credit'), T('إقفال مستبعد (مدين | دائن)', 'Excluded closing (debit | credit)'), T('الختامي', 'Closing'), T('سطور متشابهة تحتاج مراجعة', 'Similar rows to review')], PD.rows.map(x => [esc(x.p.name + ' (' + x.p.code + ')'), x.det.length, x.nEnt, pOpen(x), realDrill(x, x.realDr, x.realDr, 'dr'), realDrill(x, x.realCr, x.realCr, 'cr'), ocDrill(x, (x.cats.close || {}).dr || 0, (x.cats.close || {}).dr || 0, 'dr') + ' | ' + ocDrill(x, (x.cats.close || {}).cr || 0, (x.cats.close || {}).cr || 0, 'cr'), pClose(x), x.dupN ? '<b style="color:#be123c">' + x.dupN + '</b>' : '0'])) + '<div style="font-size:11.5px;color:#555">' + T('مجاميع الحركة مستبعد منها قيود الإقفال بس؛ قيد الرصيد الافتتاحي معروض في عمود الافتتاحي بمصدره. لو قارنت بميزان المراجعة، ضيف الإقفال والافتتاحي للمدين والدائن عشان توصل لمجاميع الدفتر الخام.', 'Movement totals exclude closing entries only; the opening entry is in the opening column with its source.') + '</div>';
    h += '<h4 style="margin:10px 0 4px">' + T('أكبر ١٠ حركات على كل حساب شريك (مع تفاصيل القيد وتنبيه التطابق)', 'Largest 10 movements per partner account (with source lines and mirror flag)') + '</h4>' + PD.rows.filter(x => x.mirN).map(x => '<div style="background:#fff1f2;border:1px solid #fda4af;border-radius:8px;padding:6px 10px;margin:4px 0;font-size:12.5px;line-height:1.9"><b>' + esc(x.p.name) + ':</b> ' + T('فيه ' + x.mirN + ' حركة بنفس المبلغ بالظبط عكس بعض (مدين ' + fmt(x.mirDr) + ' ودائن ' + fmt(x.mirCr) + '). التنبيه بيقارن المبالغ والجانب في نفس حساب الشريك. مش دليل إن القيد كله اتعكس أو اتكرر، ومش بيغيّر الرصيد.', x.mirN + ' movements have an exact opposite match') + '</div>').join('') + tw([T('الحساب', 'Account'), T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('اسم القيد', 'Entry name'), T('المقابل / سطور القيد', 'Counterpart / source lines'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('تنبيه', 'Flag')], PD.rows.reduce((a, x) => a.concat(x.big.map(d => [esc(x.p.name), esc(d.d), esc(d.no), esc(d.en || '-'), sourceView(d.line), d.dr ? fmt(d.dr) : '', d.cr ? fmt(d.cr) : '', (d.mir ? '<b style="color:#be123c">' + T('متطابق عكسيًا', 'mirror') + '</b> ' : '') + (d.oc ? T('إقفال/افتتاحي مستبعد من الحركة', 'excluded closing/opening') : esc((TYL[d.ty] || TYL.other)[d.cr > 0.005 ? 0 : 1]))])), []));
    h += '<div style="font-size:12px;color:#555;margin:6px 0">' + T('حركات كل شريك مطوية: الإجماليات بس. اضغط على اسم الشريك لعرض الحركات.', 'Movements are collapsed (totals only). Click a partner to expand.') + '</div>'; PD.rows.forEach(x => { h += '<details style="margin:6px 0;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px"><summary style="cursor:pointer;font-weight:700;color:#14285a">' + esc(x.p.name) + ' | ' + T('رصيد افتتاحي ', 'Opening ') + (x.openNone ? T('لا يوجد في البيانات المحملة', 'none in loaded data') : fmt(x.openDisp) + ' (' + esc(x.openSrc) + ')') + ' | ' + T('ختامي ', 'Closing ') + fmt(x.p.close) + ' | ' + whoOwes(x.p.close) + '</summary>' + tw([T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('اسم القيد', 'Entry name'), T('بيان السطر', 'Line text'), T('التصنيف', 'Category'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الرصيد بعد الحركة', 'Balance')], [['', '', '<b>' + T('رصيد افتتاحي', 'Opening') + (x.openNone ? '' : ' (' + esc(x.openSrc) + ')') + '</b>', x.openNone ? T('لا يوجد رصيد افتتاحي في البيانات المحملة', 'No opening balance in the loaded data') : '', '', '', '', '<b>' + (x.openNone ? '-' : fmt(x.openDisp)) + '</b>']].concat(x.det.map(d => [esc(d.d), esc(d.no), esc(d.en || '-') + (d.dup > 1 ? ' <span style="background:#fecdd3;border-radius:6px;padding:0 5px;font-size:11px">' + T('مكرر ×' + d.dup, 'dup') + '</span>' : '') + (d.mir ? ' <span style="background:#fde68a;border-radius:6px;padding:0 5px;font-size:11px">' + T('متطابق عكسيًا', 'mirror') + '</span>' : ''), esc(d.ds || '-'), esc((TYL[d.ty] || TYL.other)[d.cr > 0.005 ? 0 : 1]), d.dr ? fmt(d.dr) : '', d.cr ? fmt(d.cr) : '', fmt(d.bal)]), [['', '', '<b>' + T('إجمالي حركة الفترة الحقيقية', 'Real period movement total') + '</b>', '', '', '<b>' + realDrill(x, x.realDr, x.realDr, 'dr') + '</b>', '<b>' + realDrill(x, x.realCr, x.realCr, 'cr') + '</b>', ''], ['', '', '<b>' + T('إقفال مستبعد من الحركة', 'Excluded closing') + '</b>', '', '', '<b>' + ocDrill(x, (x.cats.close || {}).dr || 0, (x.cats.close || {}).dr || 0, 'dr') + '</b>', '<b>' + ocDrill(x, (x.cats.close || {}).cr || 0, (x.cats.close || {}).cr || 0, 'cr') + '</b>', ''], ['', '', '<b>' + T('الختامي', 'Closing') + '</b>', '', '', '', '', '<b>' + pClose(x) + '</b>']])) + '</details>'; });
    return h + '</details>';
  }
  function partnerSheets(D) {
    const PD = partnerData(D), hd = t => [[t], ['من', D.from, 'إلى', D.to], ['إعداد: أحمد المغازي ومحمد اللواتي'], CO() ? ['الشركة: ' + CO()] : [], []], a = hd('جاري الشركاء: ملخص');
    a[4]=[T('الأرقام من القيود المحمّلة فقط؛ لا تثبت رصيدًا كاملاً أو التزامًا بالسداد.','Loaded entries only; they do not establish a complete balance or an amount due.')];
    a.push(['الشريك', 'كود الحساب', 'بند الميزانية', 'رصيد افتتاحي', 'أضاف (إيداع نقدي)', 'سحب (سحب نقدي)', 'مصروفات دفعها الشريك (صافي)', 'توزيعات أرباح (صافي)', 'تقفيل عهدة/عميل (صافي)', 'رأس مال غير مسدد (صافي)', 'أخرى/ترحيل (صافي)', 'إقفال مستبعد (صافي)', 'حركة حقيقية (مدين)', 'حركة حقيقية (دائن)', 'ختامي', 'مين مدين لمين', 'ملاحظة']); PD.rows.forEach(x => a.push([x.p.name, String(x.p.code), x.grp, x.openNone ? 'لا يوجد رصيد افتتاحي في البيانات المحملة' : x.openDisp, x.aCr, x.aDr, catNet(x, 'paid'), catNet(x, 'profit'), catNet(x, 'settle'), catNet(x, 'capital'), PD.r2(catNet(x, 'other') + catNet(x, 'tr')), x.closeNet, x.realDr, x.realCr, x.p.close, whoOwes(x.p.close), partnerNote(x)])); a.push(['الإجمالي', '', '', PD.tot.open, PD.tot.aCr, PD.tot.aDr, '', '', '', '', '', PD.tot.closeNet, PD.tot.realDr, PD.tot.realCr, PD.tot.close]);
    const b = hd('جاري الشركاء: كل الحركات'); b.push(['الشريك', 'التاريخ', 'رقم القيد', 'اسم القيد', 'بيان السطر', 'التصنيف', 'مدين', 'دائن', 'الرصيد بعد الحركة']); PD.rows.forEach(x => { b.push([x.p.name, '', '', 'رصيد افتتاحي (' + x.openSrc + ')', x.openNone ? 'لا يوجد رصيد افتتاحي في البيانات المحملة' : '', '', '', '', x.openNone ? '' : x.openDisp]); x.det.forEach(d => b.push([x.p.name, d.d, d.no, d.en, d.ds, (TYL[d.ty] || TYL.other)[d.cr > 0.005 ? 0 : 1], d.dr || '', d.cr || '', d.bal])); b.push([x.p.name, '', '', 'إجمالي حركة الفترة الحقيقية', '', '', x.realDr, x.realCr, '']); b.push([x.p.name, '', '', 'إقفال مستبعد من الحركة', '', '', (x.cats.close || {}).dr || 0, (x.cats.close || {}).cr || 0, '']); b.push([x.p.name, '', '', 'الختامي', '', '', '', '', x.end]); });
    return [['PartnersSummary', a, [30, 10, 14, 14, 16, 16, 20, 18, 20, 20, 16, 22, 18, 18, 14, 20, 50]], ['PartnersDetail', b, [30, 12, 10, 30, 40, 28, 14, 14, 16]]];
  }
  function ownerData(D) {
    const r2 = v => Math.round(v * 100) / 100, F2 = fin(D); let U = null; try { U = fuData(D); } catch (e) { U = null; }
    const inv = {}; (D.L || []).forEach(l => { if (/بضاع|مخزون|inventory|stock/i.test(l.acct) && /^1/.test(l.code) && (!D.to || String(l.date) <= D.to)) { const k = l.code + ' - ' + l.acct; inv[k] = (inv[k] || 0) + (l.dr || 0) - (l.cr || 0); } });
    const invT = r2(Object.keys(inv).reduce((t, k) => t + inv[k], 0)), sup = U ? U.sup : [], cli = U ? U.cli : [], supT = r2(sup.reduce((t, x) => t + x.bal, 0)), cliT = r2(cli.reduce((t, x) => t + x.bal, 0)), supOd = r2(sup.reduce((t, x) => t + (x.odA || 0), 0)), cliOd = r2(cli.reduce((t, x) => t + (x.odA || 0), 0));
    let dm = 0, dn = 0; if (U && U.AS) U.AS.as.forEach(a => { const x = assetStat(a, U.AS); dm += x.miss; dn++; }); dm = r2(dm);
    const pp = U ? U.rows.filter(x => x.type === 'مصروف مقدم') : [], ac = U ? U.rows.filter(x => x.type === 'مصروف مستحق') : [], cu = U ? U.rows.filter(x => x.type === 'عهدة') : [];
    const bad = U ? U.bad : 0, nb = r2(Math.abs(F2.as.t - F2.li.t - (F2.eq.t + F2.ni)));
    const gp = a => r2(a.reduce((t, x) => t + (x.bal > 0.005 ? x.bal : 0), 0)), gn = a => r2(a.reduce((t, x) => t + (x.bal < -0.005 ? -x.bal : 0), 0)), supG = gp(sup), supC = gn(sup), cliG = gp(cli), cliC = gn(cli);
    return { F2, U, inv, invT, sup, cli, supT, cliT, supOd, cliOd, supG, supC, cliG, cliC, dm, dn, pp, ac, cu, bad, nb, r2 };
  }
  const ageHold = () => T('أعمار الديون تقديرية من القيود المحمّلة؛ طابقها مع الفواتير والاستحقاقات وتسوياتها. المعروض أرصدة من القيود، مش كشف فواتير.', 'Aging is estimated from the loaded journal; reconcile invoices, due dates and allocations. Shown are journal balances, not an invoice listing.');
  const cashHold = () => T('تقسيم التدفق إلى تشغيلي واستثماري وتمويلي تقديري: راجع القيود غير النقدية والتمويل المباشر. المعروض حركة الحسابات المصنفة نقدية بالتصنيف المعتمد، أو باسم الحساب (بنك/نقد/صندوق) عند غياب التصنيف المعتمد مع التنبيه أعلى التقرير.', 'Operating, investing and financing splits are estimated; review noncash and directly financed entries. Cash accounts are identified by verified classification, or by account name when that is absent (see the warning above).');
  const depHold = () => T('تقدير الإهلاك يعتمد على سجل الأصول والأعمار المختارة؛ طابقه مع سجل الأصول والاستبعادات قبل الاعتماد.', 'Depreciation estimates use the asset register and chosen lives; reconcile disposals before relying on them.');
  const REPORT_EXPORTS_ENABLED = true;
  const reportExportHold = () => T('التصدير والطباعة متاحان من أزرار التقرير.', 'Export and print are available from the report buttons.');
  const fullReviewNote = () => T('الأرقام من القيود المحمّلة فقط؛ طابقها مع ميزان المراجعة ودليل الحسابات قبل العرض أو الاعتماد.', 'Figures use the loaded entries only; reconcile to the trial balance and chart before presenting or relying on them.');
  const reportSourceClass = raw => {
    const s=String(raw || '').trim().toLowerCase();
    return (/^(?:asset|assets|current asset|fixed asset|non-current asset|cash|cash equivalents|bank|أصل|أصول|نقدية|بنك|نقد وما في حكمه)$/.test(s) ? 'asset' : /^(?:liability|liabilities|current liability|non-current liability|التزام|التزامات|خصوم)$/.test(s) ? 'liability' : /^(?:equity|capital|حقوق الملكية|ملكية|رأس المال)$/.test(s) ? 'equity' : /^(?:income|revenue|revenues|sales|إيراد|إيرادات|ايراد|ايرادات)$/.test(s) ? 'revenue' : /^(?:expense|expenses|cost|cost of sales|cost of goods sold|مصروف|مصروفات|تكلفة|تكاليف)$/.test(s) ? 'expense' : '');
  };
  const reportCodeClass = l => ({'1':'asset','2':'liability','3':'equity','4':'revenue','5':'expense','6':'expense'}[grpL(l)] || (isExp(l) ? 'expense' : ''));
  function clearingCreditNotice(D) {
    const groups = new Map();
    for(const l of D.L){const k=D.jkey(l);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);}
    const exceptions=[];
    for(const lines of groups.values()){
      const debit=lines.reduce((n,l)=>n+l.sourceDebit,0), credit=lines.reduce((n,l)=>n+l.sourceCredit,0);
      if(debit===credit)continue;
      for(const l of lines){if(l.sourceCredit>0 && l.sourceDebit===0 && /\bclearing\b|حساب.{0,12}(?:معلق|وسيط|تسوية)|حسابات.{0,12}معلقة/i.test(l.acct))exceptions.push(l);}
    }
    if(!exceptions.length)return '';
    const msg=T('رصيد دائن مرصود في سطر قيد غير مكتمل أو غير متوازن. لا يثبت مبلغًا مستحقًا أو مين مدين لمين. الحساب المقابل وطبيعة العملية والتسوية غير مؤكدة. قبل أي حكم، راجع القيد كاملًا وطرفه المقابل، وتصنيف الحساب في الدليل، وكشف الحساب أو الفاتورة أو الاتفاق، ودفتر الطرف والتسوية الفعلية. حقوق الملكية والحسابات المقابلة للأصول برضه ممكن تكون دائنة من غير ما تكون التزامًا بالسداد.', 'Observed credit on a line from an incomplete or unbalanced entry. This does not establish an amount due or who owes whom. The offset, economic nature and settlement are unverified. Review the full journal and offset, chart mapping, a statement, invoice or agreement, the subledger and settlement evidence. Equity and contra-asset credits are not payment obligations by themselves.');
    return '<div class="rh-review-note" data-clearing-credit-note><p>'+msg+'</p>'+tbl([T('الحساب','Account'),T('رقم القيد','Journal no.'),T('التاريخ','Date'),T('دائن مرصود (مش مبلغ مستحق)','Observed credit (not an amount due)')],exceptions.slice(0,12).map(l=>[esc(l.acct),esc(l.no||'-'),esc(l.date),fmt(C100(l.sourceCredit))]))+(exceptions.length>12?'<p>'+T('معروضة أول ١٢ حالة من ','First 12 shown out of ')+exceptions.length+'</p>':'')+'</div>';
  }
  const scopeIssue = D => {
    // Data-quality gates NEVER block a report: they become visible warnings and the report renders.
    // Only genuine no-data / mixed-company / reversed-period states stop rendering (clear empty state).
    const L = D?.reportRows || [], M = window.__STMTMETA || {}, W = [];
    if (D) D.gateWarnings = W;
    const microFmt = m => { const v = (m || 0) / 1e6; return String(Math.round(v * 1e6) / 1e6); };
    if ((window.__STMT?.reportSourceCount?.() || 0)>1) W.push(T('تنبيه: فيه أكتر من ملف قيود مفتوح؛ التقرير بيحسب من ملف القيود الأول. سيب ملف قيود واحد عشان الأرقام تبقى نظيفة.', 'Warning: more than one journal file is loaded; the report uses the first journal file. Keep one journal file for clean figures.'));
    if (window.__DFSRC && (window.__DFP?.sourceListIncomplete || (!window.__DFP?.incAuto && window.__DFP?.src?.na))) W.push(T('تنبيه: قراءة دفترة دي ممكن ما تكونش دفتر كامل (قيود تلقائية أو سطور مستبعدة). الأرقام من السطور المحمّلة فقط؛ للاعتماد استخدم تصدير كامل للقيود المرحلة.', 'Warning: this Daftra load may not be a complete ledger. Figures use loaded lines only.'));
    if (M.badDates) W.push(T('تنبيه: ' + M.badDates + ' سطر بتاريخ ناقص أو غير صحيح تم استبعاده من الحساب، وباقي التقرير شغال.', 'Warning: ' + M.badDates + ' lines with missing/invalid dates were excluded; the rest of the report is shown.'));
    if (M.badAmounts) W.push(T('تنبيه: ' + M.badAmounts + ' سطر بمبلغ غير واضح أو مسجل مدين ودائن معًا؛ اتحسب بالصافي وراجع السطور دي.', 'Warning: ' + M.badAmounts + ' lines have unclear amounts or both sides; they were netted, please review them.'));
    if (M.subcent) W.push(T('تنبيه مبالغ صغيرة: ' + M.subcent + ' سطر بمبلغ غير صفري أصغر من دقة العرض (إجمالي مدين صغير ' + microFmt(M.subcentDebitMicro) + ' ودائن صغير ' + microFmt(M.subcentCreditMicro) + '). المبالغ محفوظة في الحسابات كما هي، والتقريب للعرض فقط، والتقرير شغال.', 'Tiny-amount warning: ' + M.subcent + ' rows are below display precision (tiny debit total ' + microFmt(M.subcentDebitMicro) + ', tiny credit total ' + microFmt(M.subcentCreditMicro) + '). Amounts are preserved in calculations; rounding is display-only.'));
    const cs=new Set(L.map(l=>l.reportCompany).filter(Boolean)), vs=new Set(L.filter(nz).map(l=>l.reportCurrency || ''));
    if (cs.size>1 || (cs.size===1 && L.some(l=>!l.reportCompany))) return scopeHold();
    if (!M.noCur && L.length && vs.size===1 && vs.has('')) W.push(T('تنبيه عملة: عمود العملة موجود لكن مفيش عملة محددة؛ التقرير شغال بافتراض عملة واحدة.', 'Currency warning: currency column has no values; assuming one currency.'));
    if (vs.size>1) W.push(T('تنبيه عملة: فيه مبالغ بعملات مختلفة أو عملة ناقصة في بعض السطور؛ المجاميع مخلوطة وراجع العملات قبل الاعتماد.', 'Currency warning: mixed or partially missing currencies; totals are mixed, verify before relying on them.'));
    if (F.from && F.to && F.from>F.to) return T('تاريخ البداية بعد تاريخ النهاية. عدّل الفترة وهيظهر التقرير.', 'Start date is after end date. Fix the period and the report will show.');
    if (M.chartIssue) W.push(T('تنبيه تصنيف: تعذّر ربط دليل الحسابات المعتمد بالكامل؛ الأرقام محسوبة من كود الحساب. راجع الشركة ومعرّفات وأكواد الحسابات.', 'Classification warning: the verified chart could not be fully joined; figures use account codes.'));
    const active = L.filter(nz), journals = new Map();
    for (const l of active) { const k=l.reportKey || 'row:'+l.row, sums=journals.get(k) || [0,0]; sums[0]+=(l.exactDebitMicro ?? (l.sourceDebit||0)*10000); sums[1]+=(l.exactCreditMicro ?? (l.sourceCredit||0)*10000); journals.set(k,sums); }
    const unbalanced=[...journals.values()].filter(([dr,cr])=>dr!==cr).length;
    if (unbalanced && D) D.hasUnbalanced=true;
    if (unbalanced) W.push(T('تنبيه: فيه ' + unbalanced + ' قيد ناقص أو غير متوازن في السطور المحمّلة؛ التقرير شغال بالأرقام كما هي وراجع القيود دي في الشركةحظات.', 'Warning: ' + unbalanced + ' incomplete or unbalanced entries in the loaded lines; figures are shown as booked.'));
    const unknown=active.filter(l=>!l.code || !l.acct || !reportCodeClass(l));
    if (unknown.length) { const ud=unknown.reduce((t,l)=>t+(l.exactDebitMicro ?? (l.sourceDebit||0)*10000),0), uc=unknown.reduce((t,l)=>t+(l.exactCreditMicro ?? (l.sourceCredit||0)*10000),0);
      W.push(T('تنبيه تصنيف: حسابات غير مصنفة في ' + unknown.length + ' سطر (مدين ' + microFmt(ud) + ' ودائن ' + microFmt(uc) + ')؛ التقرير شغال والسطور دي بره مجاميع الإيراد والمصروف والمركز المالي لحد ما تتصنف. راجع دليل الحسابات.', 'Classification warning: unclassified accounts on ' + unknown.length + ' lines (debit ' + microFmt(ud) + ', credit ' + microFmt(uc) + '); report is shown and those lines stay outside the totals until classified.')); }
    const conflict=active.filter(l=>{const v=reportSourceClass(l.reportCashClass), c=reportSourceClass(l.reportClaimedClass), expected=reportCodeClass(l);return (v && v!==expected) || (c && c!==expected);});
    if (conflict.length) W.push(T('تنبيه تصنيف: تصنيف المصدر يتعارض مع كود الحساب في ' + conflict.length + ' سطر؛ الأرقام محسوبة من الكود وراجع التصنيف.', 'Classification warning: source classification conflicts with account codes on ' + conflict.length + ' lines; figures use the codes.'));
    const missing=active.filter(l=>!reportSourceClass(l.reportCashClass));
    if (D) D.unverifiedClass = missing.length;
    return '';
  };
  const scopeHold = () => T('الملف فيه أكتر من شركة. افتح قيود شركة واحدة لتجنب خلط الأرصدة.', 'This file contains more than one company. Load a single company to avoid mixing balances.');
  const movementNote = () => '<p class="rh-review-note">' + T('الأرصدة دي تراكمية حتى نهاية الفترة (ما قبل الفترة من القيود المحمّلة + حركة الفترة)، وحركة الفترة لوحدها معروضة في الكروت أعلى التقرير. لو القيود المحمّلة لا تشمل الافتتاحي كاملًا فالرصيد التراكمي ناقص بقدره. الفرق الصفري فحص حسابي داخلي، وليس مطابقة مستقلة مع الدفاتر.', 'These balances are cumulative to period end (pre-period loaded lines + period movement); the in-period movement alone is shown in the cards above. If the loaded journal lacks a complete opening, the cumulative balance is understated by that amount. Zero difference is an internal arithmetic check, not an independent reconciliation.') + '</p>';
  const reviewLabel = D => {
    const cur=[...new Set(D.L.map(l=>l.reportCurrency).filter(Boolean))];
    const status=cur.length===1 ? T('العملة في القيود: ', 'Journal currency: ')+esc(cur[0]) : T('العملة غير مؤكدة من السطور المحمّلة.', 'Currency is not confirmed by the loaded lines.');
    return '<div class="rh-review-banner" role="note"><strong>'+T('من القيود المحمّلة فقط • غير مدقق', 'Loaded journals only • Not audited')+'</strong><div>'+T('الفترة المختارة: ', 'Selected dates: ')+isoNum(esc(D.from)+' → '+esc(D.to))+' | '+status+'</div><div>'+esc(fullReviewNote())+'</div></div>';
  };
  const sectionSlot = (k, h) => '<section data-report-section="' + k + '" style="scroll-margin-top:155px;outline:none" tabindex="-1">' + h + '</section>';
  function ownerLines(O, D) {
    const F2 = O.F2, L = [];
    L.push([T('النتيجة', 'Result'), F2.ni >= 0 ? T('ربح ' + fmt(F2.ni) + ' (إيرادات ' + fmt(F2.rev.t) + ' - مصروفات ' + fmt(F2.exp.t) + ')', 'Profit') : T('خسارة ' + fmt(-F2.ni) + ' (إيرادات ' + fmt(F2.rev.t) + ' - مصروفات ' + fmt(F2.exp.t) + ')', 'Loss')]);
    L.push([T('أرصدة حسابات المركز المالي (تراكمية حتى نهاية الفترة)', 'Balance-sheet balances (cumulative to period end)'), T('إجمالي الأصول ' + isoNum(fmt(F2.as.t)) + ' (حركة الفترة ' + isoNum(fmt(F2.asMv)) + ') | إجمالي الالتزامات ' + isoNum(fmt(F2.li.t)) + ' (حركة الفترة ' + isoNum(fmt(F2.liMv)) + ') | حقوق الملكية ' + isoNum(fmt(F2.eq.t + F2.ni)) + (O.nb > 0.005 ? ' | تنبيه: فرق ' + isoNum(fmt(O.nb)) + ' يحتاج مراجعة اكتمال السطور وتصنيف الحسابات' : ''), 'Assets / liabilities / equity')]);
    { const PD = partnerData(D); if (!PD.rows.length) L.push([T('جاري الشركاء', 'Partners'), T('مفيش حسابات شركاء ظاهرة', 'No partner accounts')]); else { PD.rows.forEach(x => { const bits = [T('ختامي ', 'Closing ') + fmt(x.p.close) + ' (' + whoOwes(x.p.close) + ')']; if (x.aCr) bits.push(T('أضاف نقدي ', 'Cash in ') + fmt(x.aCr)); if (x.aDr) bits.push(T('سحب نقدي ', 'Cash out ') + fmt(x.aDr)); if (Math.abs(catNet(x, 'paid')) > 0.005) bits.push(T('مصروفات دفعها ', 'Expenses he paid ') + fmt(catNet(x, 'paid'))); if (Math.abs(catNet(x, 'profit')) > 0.005) bits.push(T('توزيعات أرباح ', 'Profit distributions ') + fmt(catNet(x, 'profit'))); L.push([T('جاري الشركاء: ', 'Partner: ') + x.p.name, bits.join('، ') + '. ' + partnerNote(x)]); }); if (PD.rows.length > 1) L.push([T('جاري الشركاء: الإجمالي', 'Partners: total'), T('ختامي ', 'Closing ') + fmt(PD.tot.close) + ' (' + whoOwes(PD.tot.close) + ')']); } }
    L.push([T('العملاء (أرصدة من القيود)', 'Customer ledger balances'), T('مجموع الأرصدة المدينة ' + fmt(O.cliG) + ' | الدائنة ' + fmt(O.cliC) + ' | الصافي ' + fmt(O.cliT), 'Debit ' + fmt(O.cliG) + ' | credit ' + fmt(O.cliC) + ' | net ' + fmt(O.cliT))]);
    L.push([T('الموردون (أرصدة من القيود)', 'Supplier ledger balances'), T('مجموع الأرصدة الدائنة ' + fmt(O.supG) + ' | المدينة ' + fmt(O.supC) + ' | الصافي ' + fmt(O.supT), 'Credit ' + fmt(O.supG) + ' | debit ' + fmt(O.supC) + ' | net ' + fmt(O.supT))]);
    L.push([T('المخزون', 'Inventory'), Object.keys(O.inv).length ? T('صافي حركة حسابات المخزون خلال الفترة ' + fmt(O.invT), 'Inventory movement') : T('مفيش حساب مخزون ظاهر في القيود', 'No inventory account found')]);
    L.push([T('الإهلاك', 'Depreciation'), depHold()]);
    L.push([T('المصروفات المقدمة والمستحقة والعهد', 'Prepaid, accrued, custodies'), O.U ? T('مقدمة ' + O.pp.length + ' | مستحقة ' + O.ac.length + ' | عهد ' + O.cu.length, 'Counts') : T('تعذر الحساب من المصدر المتاح.', 'Could not calculate from source.')]);
    L.push([T('بنود المتابعة', 'Follow-up'), T(O.bad + ' بند يحتاج مراجعة', O.bad + ' items')]);
    return L;
  }
  function resultSourceRows(D) {
    const ledgers = new Map(); let rev=0, exp=0;
    for(const l of D.L){if(D.closeKeys&&D.closeKeys.has(D.jkey(l)))continue;const revenue=isRevL(l); if(!revenue && !isExp(l)) continue;
      const k=D.jkey(l), net=l.drc-l.crc;
      if(!ledgers.has(k))ledgers.set(k,{date:l.date,no:l.no||T('بلا رقم','No entry no.'),rev:0,exp:0,count:0});
      const e=ledgers.get(k);e.count++;
      if(revenue){e.rev-=net;rev-=net;}else{e.exp+=net;exp+=net;}
    }
    const list=[...ledgers.values()].sort((a,b)=>Math.max(Math.abs(b.rev),Math.abs(b.exp))-Math.max(Math.abs(a.rev),Math.abs(a.exp))||a.date.localeCompare(b.date));
    return {list,rev,exp};
  }
  function resultSources(D) {
    const {list,rev,exp}=resultSourceRows(D);
    const total=[T('إجمالي كل القيود المساهمة في المصدر','Total from all contributing loaded entries'),'',fmt(C100(rev)),fmt(C100(exp)),fmt(C100(rev-exp))];
    const headers=[T('القيد','Entry'),T('التاريخ','Date'),T('صافي الإيراد','Net revenue'),T('صافي المصروف','Net expenses'),T('الأثر على الربح','Effect on profit')];
    const rows=list.map(r=>[esc(r.no),esc(r.date),fmt(C100(r.rev)),fmt(C100(r.exp)),fmt(C100(r.rev-r.exp))]);
    const rest=list.length-12;
    const notice=rest>0?'<p>'+T('معروض أكبر ١٢ قيد حسب قيمة التأثير من أصل ', 'Showing the 12 largest contributions out of ')+list.length+'. '+T('الإجمالي يشمل كل القيود، بما فيها القيود غير المعروضة في الجدول الأول.', 'The total includes all entries, including those not shown in the first table.')+'</p>':'';
    return '<details class="rh-review-note" data-result-sources data-noflt><summary>'+T('أرقام قائمة الدخل جاية منين؟', 'Where do the income statement figures come from?')+'</summary><p>'+T('الإيراد = الدائن ناقص المدين في حسابات الإيراد. المصروف = المدين ناقص الدائن في حسابات المصروف. صافي الربح = الإيراد ناقص المصروف. الجدول يوضح مساهمة سطور القيود المحمّلة داخل الفترة، وليس مطابقة مع ميزان المراجعة.', 'Revenue is credits less debits on revenue accounts. Expenses are debits less credits on expense accounts. Net result is revenue less expenses. These are contributions from loaded journal lines in the selected period, not a trial balance reconciliation.')+'</p>'+notice+tbl(headers,rows.slice(0,12).concat([total]))+(rest>0?'<details data-result-more><summary>'+T('عرض باقي القيود: ', 'Show the remaining entries: ')+rest+'</summary>'+tbl(headers,rows.slice(12))+'</details>':'')+'</details>';
  }

  function depSummaryHtml(D) {
    let DC = null; try { DC = depCalc(D); } catch (e) { DC = null; }
    if (!DC || !DC.accts.length) return '<p style="font-size:13px;color:#555;margin:0">' + T('لم أجد أصولًا ثابتة قابلة للإهلاك في القيود المحمّلة داخل الفترة. لو اشتريت أصلًا، تأكد أن حسابه أصول ثابتة (كود يبدأ بـ 1 واسم واضح مثل سيارات/معدات) وأن قيد الشراء داخل الفترة أو قبلها.', 'No depreciable fixed assets found in the loaded journal for this period.') + '</p><p>' + esc(depHold()) + '</p>';
    const rows = DC.accts.map(o => { const mon = o.life > 0 ? o.cost / (o.life * 12) : 0; return [esc(o.key) + (o.dispCost > 0.005 ? '<div style="font-size:11px;color:#8a6d00">' + T('استُبعد منها ' + fmt(o.dispCost) + ' من أصل ' + fmt(o.costOrig), 'disposed ' + fmt(o.dispCost)) + '</div>' : ''), fmt(o.cost), o.life || '-', fmt(mon), fmt(o.closeAcc), fmt(o.cost - o.closeAcc), fmt(o.recorded), fmt(o.missing)]; });
    const tot = k => DC.accts.reduce((t, o) => t + (o[k] || 0), 0);
    rows.push(['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(tot('cost')) + '</b>', '', '<b>' + fmt(DC.accts.reduce((t, o) => t + (o.life > 0 ? o.cost / (o.life * 12) : 0), 0)) + '</b>', '<b>' + fmt(tot('closeAcc')) + '</b>', '<b>' + fmt(tot('cost') - tot('closeAcc')) + '</b>', '<b>' + fmt(tot('recorded')) + '</b>', '<b>' + fmt(tot('missing')) + '</b>']);
    return tbl([T('الأصل', 'Asset'), T('التكلفة', 'Cost'), T('العمر (سنة)', 'Life (yrs)'), T('القسط الشهري', 'Monthly'), T('المجمع المفروض', 'Accumulated due'), T('صافي القيمة الدفترية', 'NBV'), T('المسجّل', 'Recorded'), T('غير مسجّل', 'Not recorded')], rows) + '<p style="font-size:12px;color:#555;line-height:1.8">' + esc(depHold()) + '</p>';
  }

  function projectProfitHtml(D) {
    let P = null; try { P = window.__CONTRACTS && window.__CONTRACTS.profitability(); } catch (e) { }
    const addBtn = '<button type="button" class="btn noprint" onclick="window.__H.S.tab=\'pinct\';window.__render();window.scrollTo(0,0)">' + T('➕ إضافة عقد / قيمة عقد', '➕ Add contract / contract value') + '</button>';
    if (!P || !P.rows.length) return sec(T('ربحية المشاريع والعقود', 'Project and contract profitability'),
      '<p style="font-size:13px;line-height:1.9">' + T('لا توجد مشاريع أو مراكز تكلفة أو عقود محفوظة بعد. سجّل العقد بقيمته واربطه بالعميل ومركز التكلفة، وستظهر هنا قيمة العقد والفوترة والإيداعات والمصروف عليه والربح وهامش الربح.', 'No projects, cost centers or saved contracts yet. Save a contract with its value linked to client and cost center.') + '</p>' + addBtn);
    const dl = (v, title, lines, amt) => ddL(fmt(v), title, (lines || []).map(l => ({ d: l.date, no: l.no, en: [l.es, l.ds].filter(Boolean).join(' — ') || l.acct, cp: l.code + ' - ' + l.acct, amt: amt(l), dr: l.dr || 0, cr: l.cr || 0, reason: '' })), v);
    const pc = v => v === null || v === undefined ? '-' : isoNum(v.toFixed(1) + '%');
    const row = r => [esc(r.project) + (r.cc && r.cc !== r.project ? '<div style="font-size:11px;color:#555">' + esc(r.cc) + '</div>' : '') + (r.warn ? '<div style="font-size:11px;color:#b45309">⚠ ' + esc(r.warn) + '</div>' : ''),
      esc(r.client || '-'),
      r.contract === null ? '<span style="color:#b45309">' + T('غير مسجلة', 'Not recorded') + '</span> ' + addBtn : fmt(r.contract),
      dl(r.billed, r.project + ': ' + T('الفوترة / الإيراد (قيود الإيراد)', 'billed revenue entries'), r.revLines, l => (l.cr || 0) - (l.dr || 0)),
      r.collected === null ? '-' : dl(r.collected, r.project + ': ' + T('الإيداعات / التحصيلات من العميل', 'client deposits/collections'), r.payLines, l => l.cr || 0),
      dl(r.cost, r.project + ': ' + T('المصروف عليه (تكلفة مركز التكلفة)', 'project cost entries'), r.costLines, l => (l.dr || 0) - (l.cr || 0)),
      '<b>' + fmt(r.profit) + '</b>', pc(r.margin),
      r.remaining === null ? '-' : fmt(r.remaining),
      (r.progress === null ? T('إنجاز غير محسوب (لا عقد)', 'progress n/a (no contract)') : T('إنجاز ', 'progress ') + pc(r.progress)) + ' · ' + T('صرف ', 'spend ') + pc(r.spendPct)];
    const t = P.total;
    const tot = ['<b>' + T('الإجمالي', 'Total') + '</b>', '', t.contract === null ? T('غير مسجلة', 'Not recorded') : '<b>' + fmt(t.contract) + '</b>',
      '<b>' + fmt(t.billed) + '</b>', t.collected === null ? '-' : '<b>' + fmt(t.collected) + '</b>', '<b>' + fmt(t.cost) + '</b>',
      '<b>' + fmt(t.profit) + '</b>', '<b>' + pc(t.margin) + '</b>', t.remaining === null ? '-' : '<b>' + fmt(t.remaining) + '</b>',
      (t.progress === null ? '-' : T('إنجاز ', 'progress ') + pc(t.progress)) + ' · ' + T('صرف ', 'spend ') + pc(t.spendPct)];
    const heads = [T('المشروع / العقد', 'Project / contract'), T('العميل', 'Client'), T('قيمة العقد (بدون ضريبة)', 'Contract value (ex-VAT)'), T('الفوترة / الإيراد', 'Billed / revenue'), T('الإيداعات / التحصيلات', 'Deposits / collections'), T('المصروف عليه (تكلفة)', 'Spent (cost)'), T('الربح', 'Profit'), T('هامش الربح %', 'Margin %'), T('المتبقي من العقد', 'Remaining of contract'), T('نسبة الإنجاز / الصرف', 'Progress / spend')];
    return sec(T('ربحية المشاريع والعقود', 'Project and contract profitability'),
      '<div style="overflow-x:auto">' + tbl(heads, P.rows.map(row).concat([tot])) + '</div>' +
      '<div style="font-size:11.5px;color:#555;margin-top:4px;line-height:1.9">' + T('قيمة العقد من العقود المحفوظة في صفحة العقود (بدون ضريبة) ولا تُخترع: «غير مسجلة» تعني أضف العقد. الفوترة = إيراد حسابات 4 المرتبط بمركز التكلفة أو بقيود العميل عبر الربط اليدوي، والإيداعات = دائن حساب العميل (تحصيلات نقدية شاملة الضريبة)، والمصروف عليه = تكلفة مركز التكلفة، والربح = الفوترة − التكلفة، والهامش = الربح ÷ الفوترة، والمتبقي = قيمة العقد − الفوترة، والإنجاز = الفوترة ÷ قيمة العقد، والصرف = التكلفة ÷ قيمة العقد. دوس على الفوترة أو الإيداعات أو المصروف لعرض القيود المكونة للمبلغ.', 'Contract value comes from saved contracts (ex-VAT) and is never invented. Billed = revenue linked to the cost center or client entries, deposits = client-account credits, spent = cost-center cost, profit = billed − cost, margin = profit ÷ billed, remaining = contract − billed. Click billed/deposits/spent for the underlying entries.') + '</div>');
  }
  function ownerReport(D) {
    const O = ownerData(D), F2 = O.F2, L = ownerLines(O, D), tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>', rows = o => sorted(o).map(x => [esc(x[0]), fmt(x[1])]);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('التقرير الشامل: ملخص لصاحب المال', 'Comprehensive report: owner summary') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + isoNum(esc(D.from)+' → '+esc(D.to)) + '</div>' + reviewLabel(D) + warnBox(D);
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('الإيرادات المسجلة', 'Recorded revenue'), fmt(F2.rev.t), '#2ca02c') + card(T('المصروفات (قبل الإقفال)', 'Expenses (pre-closing)'), fmt(F2.exp.t), '#d62728') + card((F2.opProfit<0?T('الخسارة من التشغيل','Operating loss'):T('الربح من التشغيل','Operating profit')), fmt(F2.opProfit), F2.opProfit >= 0 ? '#0b6e4f' : '#c2185b') + card((F2.ni<0?T('صافي الخسارة','Net loss'):T('صافي الربح','Net profit')), fmt(F2.ni), F2.ni >= 0 ? '#0b6e4f' : '#c2185b') + card(T('إجمالي الأصول (تراكمي حتى نهاية الفترة)', 'Total assets (cumulative to period end)'), fmt(F2.as.t), '#1f77b4') + card(T('صافي حركة الأصول في الفترة', 'Net asset movement in period'), fmt(F2.asMv), '#17becf') + card(T('إجمالي الالتزامات (تراكمي حتى نهاية الفترة)', 'Total liabilities (cumulative to period end)'), fmt(F2.li.t), '#7f7f7f') + card(T('صافي حركة الالتزامات في الفترة', 'Net liability movement in period'), fmt(F2.liMv), '#9467bd') + card(T('بنود تحتاج مراجعة', 'Items to review'), O.bad, O.bad ? '#c2185b' : '#0b6e4f') + '</div>';
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13.5px;line-height:2;margin:8px 0"><b>' + T('الخلاصة بالكلام العادي:', 'In plain words:') + '</b><ul style="margin:4px 0;padding-inline-start:20px">' + L.map(x => '<li><b>' + x[0] + ':</b> ' + x[1] + '</li>').join('') + '</ul></div>';
    h += sectionSlot('partners',partnersOwner(D));
    h += sectionSlot('income', sec('١. ' + T('النتائج (قائمة الدخل)', 'Results'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [['<b>' + T('الإيرادات', 'Revenue') + '</b>', '<b>' + fmt(F2.rev.t) + '</b>'], ['<b>' + T('المصروفات (قبل الإقفال)', 'Expenses (pre-closing)') + '</b>', '<b>' + fmt(F2.exp.t) + '</b>'], ['<b>' + (F2.opProfit<0?T('الخسارة من التشغيل','Operating loss'):T('الربح من التشغيل','Operating profit')) + '</b>', '<b>' + fmt(F2.opProfit) + '</b>'], [T('إيرادات أخرى', 'Other income'), fmt(F2.otherRev)], [T('مصروفات أخرى', 'Other expenses'), fmt(F2.otherExp)], ['<b>' + T('صافي الربح / (الخسارة)', 'Net profit / (loss)') + '</b>', '<b>' + fmt(F2.ni) + '</b>']].concat(Math.abs(F2.otherNet)<0.005 ? [[T('ملحوظة', 'Note'), T('مفيش إيرادات أو مصروفات أخرى، فالربح/الخسارة من التشغيل = صافي الربح/الخسارة.', 'No other income/expenses, so operating result = net result.')]] : [])) + '<div style="font-size:12px;color:#555;margin-top:4px">' + T('تفاصيل كل حساب في عرض المحاسب.', 'Account detail is in the accountant view.') + '</div>' + resultSources(D)));
    h += adjPreview(D);
    h += sectionSlot('projects', projectProfitHtml(D));
    h += sectionSlot('position', sec('٢. ' + T('أرصدة حسابات المركز المالي (تراكمية: افتتاحي + حركة الفترة)', 'Balance-sheet balances (cumulative: opening + period movement)'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [[T('الأصول', 'Assets'), fmt(F2.as.t)], [T('الالتزامات', 'Liabilities'), fmt(F2.li.t)], [T('حقوق الملكية (شاملة ربح الفترة)', 'Equity incl. profit'), fmt(F2.eq.t + F2.ni)]]) + movementNote() + (O.nb > 0.005 ? '<div style="font-size:12px;color:#c2185b;margin-top:4px">' + T('تنبيه: فرق في حركة الحسابات ' + fmt(O.nb) + '؛ راجع اكتمال السطور وتصنيف الحسابات.', 'Movement difference: verify source completeness and account classification.') + '</div>' : '')));
    const cash = reportCashMovements(D);
    const cashText = '<p>' + esc(cashHold()) + '</p><p>' + T('الفترة:', 'Period:') + ' <bdi dir="ltr">' + esc(D.from) + ' → ' + esc(D.to) + '</bdi></p>' + (cash.length ? tw([T('حساب نقدية (حسب التصنيف المعتمد، أو اسم الحساب عند غيابه)', 'Cash account (per verified classification, or account name when absent)'),T('الرصيد الافتتاحي', 'Opening balance'),T('صافي القيود المحمّلة داخل الفترة', 'Net of loaded in-period postings'),T('الرصيد الختامي بحسب الدفاتر', 'Closing per books'),T('مدين نقدية في الفترة','Cash debits in period'),T('دائن نقدية في الفترة','Cash credits in period'),T('مصدر الرصيد الافتتاحي','Opening source')],cash.map(([k,o,m,c,b,dr,cr,src])=>[esc(k),fmt(o),fmt(m),fmt(c),fmt(dr),fmt(cr),esc(src||'')])) + '<p class="rh-review-note">' + T('الختامي = الافتتاحي + مدين الفترة − دائن الفترة. مصدر الافتتاحي مكتوب جنب كل حساب: قيد افتتاحي، أو قيود قبل الفترة، أو ميزان المراجعة. لو مكتوب «افترضنا صفرًا» فده معناه إن مفيش مصدر افتتاحي محمّل، والختامي وقتها حركة الفترة بس لحد ما تسحب الميزان أو قيود أقدم. ده رصيد الدفاتر، مش رصيد كشف البنك.', 'Closing = opening + period debits - period credits. The opening source is shown per account; assumed zero means no opening source was loaded. Book balance, not bank statement.') + '</p>' : '<p>' + T('مفيش حساب نقدية ظاهر بالتصنيف المعتمد ولا باسم الحساب (بنك/نقد/صندوق). راجع أسماء وأكواد حسابات النقدية في القيود.', 'No cash account identified by verified classification or account name (bank/cash). Check cash account names and codes in the journal.') + '</p>');
    h += sectionSlot('cash',sec('٣. ' + T('حركة حسابات النقدية', 'Cash account movements'),cashText));
    const top = a => a.slice(0, 10).map(x=>[esc(x.k),fmt(x.bal)]), hd=[T('الحساب','Account'),T('صافي الرصيد من المصدر','Net balance from source')];
    const arapRows=a=>a.length?tw(hd,top(a)):'<p class="hint">'+T('مفيش رصيد ظاهر في القيود المحمّلة.','No balance shown in the loaded entries.')+'</p>';
    h += sectionSlot('arap',sec('٤. ' + T('العملاء والموردون','Customers and suppliers'),'<p>' + esc(ageHold()) + '</p><h4>' + T('العملاء (موجب = مدين)','Customers (positive = debit)') + '</h4>' + arapRows(O.cli) + '<h4>' + T('الموردون (موجب = دائن)','Suppliers (positive = credit)')+'</h4>'+arapRows(O.sup)));
    h += sectionSlot('inventory', sec('٥. ' + T('المخزون', 'Inventory'), Object.keys(O.inv).length ? tbl([T('الحساب', 'Account'), T('صافي الحركة', 'Net movement')], Object.keys(O.inv).map(k => [esc(k), fmt(O.r2(O.inv[k]))])) + '<div style="font-size:11.5px;color:#555;margin-top:4px">' + T('دي حركة الحسابات خلال الفترة، مش رصيد المخزون آخر المدة. تحليل الأصناف (أعلى شهر وأقل سعر مورد وتنبيه النقص) محتاج فواتير المشتريات والمبيعات بالبنود وهي غير محمّلة.', 'This is ledger movement in the selected period, not ending stock. Item analysis requires invoice line items that are not loaded.') + '</div>' : '<p style="font-size:13px;color:#555;margin:0">' + T('مفيش حركة مخزون ظاهرة في الفترة المختارة. ده مش معناه إن الرصيد الافتتاحي أو الختامي صفر.', 'No inventory movement appeared in the selected period. This does not mean opening or closing inventory is zero.') + '</p>'));
    h += sectionSlot('dep', sec('٦. ' + T('الأصول الثابتة والإهلاك', 'Fixed assets and depreciation'), depSummaryHtml(D)));
    const gt = (a, nm) => a.length ? tw([T('الحساب', 'Account'), T('الرصيد في نهاية الفترة', 'Closing'), T('آخر حركة', 'Last'), T('الحالة', 'Status')], a.map(x => [esc(x.acct), fmt(x.bal), x.last || '-', esc(x.st)])) : '<p style="font-size:13px;color:#555;margin:0">-</p>';
    h += sectionSlot('other', sec('٧. ' + T('المصروفات المقدمة والمستحقة والعهد', 'Prepaid, accrued, custodies'), '<h4 style="margin:4px 0">' + T('مقدمة', 'Prepaid') + '</h4>' + gt(O.pp) + '<h4 style="margin:8px 0 4px">' + T('مستحقة', 'Accrued') + '</h4>' + gt(O.ac) + '<h4 style="margin:8px 0 4px">' + T('عهد', 'Custodies') + '</h4>' + gt(O.cu)));
    const iss = O.U ? O.U.rows.filter(x => x.bad).slice(0, 15).map(x => [esc(x.type), esc(x.acct), fmt(x.bal), esc(x.nt)]) : [];
    h += sectionSlot('follow', sec('٨. ' + T('مشاكل المتابعة', 'Follow-up issues'), iss.length ? tw([T('النوع', 'Type'), T('الحساب', 'Account'), T('الرصيد', 'Balance'), T('الشركةحظة', 'Note')], iss) : '<p style="font-size:13px;color:#0b6e4f;margin:0">' + (O.U ? T('الفحص المحدود للقواعد الحالية لم يحدد بند متابعة. مش إثبات إن كل البنود سليمة.', 'The limited rule check did not flag an item. This does not verify all balances.') : T('تعذر حساب قسم المتابعة من المصدر المتاح.', 'Follow-up could not be calculated from the available source.')) + '</p>'));
    return h + foot() + '</div>';
  }
  const adjPreview = D => D.adj ? sec(T('مطابقة قيد الإقفال: نتيجة التشغيل قبل الإقفال مقابل المسجل بعد الإقفال', 'Closing-entry reconciliation: pre-closing operating result vs booked after closing'), tbl([T('البند', 'Item'), T('مسجل بعد الإقفال', 'Booked after closing'), T('قبل الإقفال (أرقام التقرير)', 'Pre-closing (report figures)'), T('أثر قيد الإقفال', 'Closing entry effect')], [[T('الإيرادات', 'Revenue'), fmt(D.adj.bookedRev), fmt(D.adj.rev), fmt(C100(Math.round((D.adj.rev - D.adj.bookedRev) * 100)))], [T('المصروفات', 'Expenses'), fmt(D.adj.bookedExp), fmt(D.adj.exp), fmt(C100(Math.round((D.adj.exp - D.adj.bookedExp) * 100)))], [T('صافي الربح / (الخسارة)', 'Net profit / (loss)'), fmt(D.adj.bookedNi), fmt(D.adj.ni), fmt(C100(Math.round((D.adj.ni - D.adj.bookedNi) * 100)))]].concat(D.adj.entries.map(c => [T('قيد إقفال مستبعد: ', 'Excluded closing entry: ') + esc((c.no || '') + ' ' + c.date) + ' — ' + esc(c.reason || ''), '', '', fmt(c.gross)]))) + '<p style="font-size:12px;color:#8a4b00;margin:6px 0 0">' + T('قائمة الدخل الرئيسية تعرض نتيجة التشغيل قبل الإقفال، وقيد الإقفال معروض هنا منفصلًا للمطابقة فقط فمش بيصفّر الإيرادات والمصروفات. حقوق الملكية شاملة نتيجة الفترة مرة واحدة بدون ازدواج مع ترحيل الإقفال.', 'The headline income statement shows the pre-closing operating result; the closing entry is shown here separately for reconciliation so it does not zero revenue and expenses. Equity includes the period result once, with no double count from the closing transfer.') + '</p>') : '';
  function fullReport0(D) {
    const F2 = fin(D), PR = projects(D), rows = o => sorted(o).map(x => [esc(x[0]), fmt(x[1])]);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('التقرير الشامل', 'Comprehensive report') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + isoNum(esc(D.from)+' → '+esc(D.to)) + '</div>' + reviewLabel(D) + warnBox(D);
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('الإيرادات المسجلة', 'Recorded revenue'), fmt(F2.rev.t), '#2ca02c') + card(T('المصروفات (قبل الإقفال)', 'Expenses (pre-closing)'), fmt(F2.exp.t), '#d62728') + card((F2.opProfit<0?T('الخسارة من التشغيل','Operating loss'):T('الربح من التشغيل','Operating profit')), fmt(F2.opProfit), F2.opProfit >= 0 ? '#0b6e4f' : '#c2185b') + card((F2.ni<0?T('صافي الخسارة','Net loss'):T('صافي الربح','Net profit')), fmt(F2.ni), F2.ni >= 0 ? '#0b6e4f' : '#c2185b') + card(T('هامش الربح', 'Profit margin'), F2.rev.t > 0.01 ? pct(F2.ni,F2.rev.t) : T('غير متاح','Not available'), '#1f77b4') + card(T('إجمالي الأصول (تراكمي حتى نهاية الفترة)', 'Total assets (cumulative to period end)'), fmt(F2.as.t), '#9467bd') + card(T('صافي حركة الأصول في الفترة', 'Net asset movement in period'), fmt(F2.asMv), '#17becf') + card(T('إجمالي الالتزامات (تراكمي حتى نهاية الفترة)', 'Total liabilities (cumulative to period end)'), fmt(F2.li.t), '#7f7f7f') + card(T('صافي حركة الالتزامات في الفترة', 'Net liability movement in period'), fmt(F2.liMv), '#8c564b') + '</div>';
    h += sectionSlot('income', sec(T('قائمة الدخل', 'Income statement'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [['<b>' + T('الإيرادات', 'Revenue') + '</b>', '']].concat(rows(F2.rev.o), [['<b>' + T('إجمالي الإيرادات', 'Total revenue') + '</b>', '<b>' + fmt(F2.rev.t) + '</b>'], ['<b>' + T('المصروفات', 'Expenses') + '</b>', '']], rows(F2.exp.o), [['<b>' + T('إجمالي المصروفات (قبل الإقفال)', 'Total expenses (pre-closing)') + '</b>', '<b>' + fmt(F2.exp.t) + '</b>'], ['<b>' + (F2.opProfit<0?T('الخسارة من التشغيل','Operating loss'):T('الربح من التشغيل','Operating profit')) + '</b>', '<b>' + fmt(F2.opProfit) + '</b>'], [T('إيرادات أخرى', 'Other income'), fmt(F2.otherRev)], [T('مصروفات أخرى', 'Other expenses'), fmt(F2.otherExp)], ['<b>' + T('صافي الربح / (الخسارة)', 'Net profit / (loss)') + '</b>', '<b>' + fmt(F2.ni) + '</b>']]))));
    if (Math.abs(F2.otherNet) < 0.005) h += '<div style="font-size:12px;color:#555;margin-top:4px">' + T('مفيش إيرادات أو مصروفات أخرى، فالربح/الخسارة من التشغيل = صافي الربح/الخسارة.', 'No other income/expenses, so operating result = net result.') + '</div>';
    h += adjPreview(D);
    const eqT = F2.eq.t + F2.ni;
    h += sectionSlot('position', sec(T('أرصدة حسابات المركز المالي (تراكمية: افتتاحي + حركة الفترة)', 'Balance-sheet balances (cumulative: opening + period movement)'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [['<b>' + T('الأصول', 'Assets') + '</b>', '<b>' + fmt(F2.as.t) + '</b>'], ['<b>' + T('الالتزامات', 'Liabilities') + '</b>', '<b>' + fmt(F2.li.t) + '</b>'], ['<b>' + T('حقوق الملكية (شاملة ربح الفترة)', 'Equity (incl. period profit)') + '</b>', '<b>' + fmt(eqT) + '</b>'], [T('فرق حسابي من السطور المحمّلة', 'Arithmetic difference in loaded lines'), fmt(F2.as.t - F2.li.t - eqT)]]) + movementNote()));
    const sumRev = PR.reduce((a, x) => a + x[1].rev, 0), sumCost = PR.reduce((a, x) => a + x[1].cost, 0), sumCap = PR.reduce((a, x) => a + x[1].cap, 0), sumProf = sumRev - sumCost, posProf = PR.reduce((a, x) => a + Math.max(0, x[1].rev - x[1].cost), 0);
    const pshare = v => sumProf > 0 ? pct(v, sumProf) : '-';
    const label=T('المشروع / المركز','Project / center');
    const pRows=(p,kind)=> (p.lines||[]).filter(l=>kind?l.kind===kind:l.kind!=='cap').slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.no).localeCompare(String(b.no))).map(l=>({d:l.date,no:l.no,en:[l.es,l.ds].filter(Boolean).join(' — ')||l.acct,cp:l.code+' - '+l.acct,amt:kind==='rev'?l.revAmt:kind==='cost'?l.costAmt:l.revAmt-l.costAmt,dr:l.dr,cr:l.cr,reason:''}));
    const pDrill=(txt,name,p,kind,expected)=>ddL(txt,name+' — '+T(kind==='rev'?'قيود الإيراد المكونة للمبلغ':kind==='cost'?'قيود التكلفة المكونة للمبلغ':'كل القيود المكونة للنتيجة (إيراد موجب وتكلفة سالبة)','entries making up this amount'),pRows(p,kind),expected,T('دوس على أي فئة أو رقم عشان تشوف القيود والفواتير المسجلة جواه بالتاريخ ورقم القيد والحساب والبيان. المجموع لازم يطابق الرقم اللي دوست عليه.','Click a category or figure to see its journal entries and recorded invoices.'));
    const summary=tbl([label,T('الإيراد المسجل','Recorded revenue'),T('التكلفة المسجلة','Recorded cost'),T('صافي النتيجة','Net result'),T('الهامش','Margin')],PR.map(([name,p])=>[pDrill(esc(name)+' ▾',name,p,'',p.rev-p.cost),pDrill(fmt(p.rev),name,p,'rev',p.rev),pDrill(fmt(p.cost),name,p,'cost',p.cost),pDrill(fmt(p.rev-p.cost),name,p,'',p.rev-p.cost),p.rev?pct(p.rev-p.cost,p.rev):'-']).concat([[T('الإجمالي','Total'),fmt(sumRev),fmt(sumCost),fmt(sumProf),sumRev?pct(sumProf,sumRev):'-']]));
    const allocations=tbl([label,T('مشتريات رأسمالية','Capital purchases'),T('حصة صافي النتيجة','Share of net result'),T('حصة التكلفة','Share of costs')],PR.map(([name,p])=>[esc(name),fmt(p.cap),pshare(p.rev-p.cost),sumCost?pct(p.cost,sumCost):'-']).concat([[T('الإجمالي','Total'),fmt(sumCap),sumProf>0?'100%':'-',sumCost?'100%':'-']]));
    const details=PR.flatMap(([name,p])=>p.items.slice().sort((a,b)=>b.v-a.v).slice(0,3).map(i=>[esc(name),isoNum(esc(i.date)),esc(i.ds),fmt(i.v)]));
    const evidence=details.length?tbl([label,T('التاريخ','Date'),T('البيان من القيد','Journal narration'),T('الإيراد المسجل','Recorded revenue')],details):'<p>'+T('لا توجد سطور إيراد في هذا الملحق.','No revenue lines in this appendix.')+'</p>';
    h += sectionSlot('projects', projectProfitHtml(D));
    h += sectionSlot('projects-detail', sec(T('المشاريع / مراكز التكلفة — تفاصيل إضافية', 'Projects / cost centers — extra detail'), '<p class="rh-review-note">'+T('الربح هنا = الإيراد المسجل ناقص التكلفة المسجلة. الهامش = النتيجة ÷ الإيراد. الشرطة تعني أن النسبة غير محسوبة. دوس على اسم الفئة أو أي رقم عشان تظهر القيود والفواتير اللي جواه.', 'Profit here is recorded revenue less recorded cost. Margin is result ÷ revenue. A dash means the ratio was not calculated.')+'</p><div class="rh-project-table">'+summary+'</div><section class="rh-project-appendix" data-project-appendix><h4>'+T('ملحق المشاريع: توزيع التكلفة ومشتريات الأصول','Project appendix: cost allocation and asset purchases')+'</h4><p>'+T('حصة صافي النتيجة ليست نسبة إنجاز أو فوترة. المشتريات الرأسمالية لا تدخل في تكلفة المشروع أو نتيجته هنا.','Share of net result is not a completion or invoicing percentage. Capital purchases are outside project cost and result here.')+'</p><div class="rh-project-table">'+allocations+'</div><h4>'+T('ملحق المشاريع: عينة من سطور الإيراد','Project appendix: sample revenue lines')+'</h4><p>'+T('حتى ثلاثة سطور بأكبر قيمة مسجلة لكل مركز. هذه ليست قائمة فواتير ولا مجموع إيراد المركز.','Up to three largest recorded lines per center. Not an invoice list or a center revenue total.')+'</p><div class="rh-project-table rh-project-evidence">'+evidence+'</div></section>'));
    h += analysis(F2, D, PR, sumRev, sumCost, sumProf, posProf);
    let pa = ''; try { pa = partnersAcct(D); } catch (e) { pa = ''; }
    return h + sectionSlot('partners',pa) + sectionSlot('dep',sec(T('الإهلاك', 'Depreciation'),depSummaryHtml(D))) + '</div>' + '<div class="rh-expense-break">' + sectionSlot('expenses',report(D)) + '</div>';
  }
  // ---- local question answering over the loaded numbers (no data leaves the browser)
  const QA = { ai: false };
  function qaAsk(q, D) {
    const ar = /[\u0600-\u06FF]/.test(q), A = (a, e) => ar ? a : e, n = nrmA(q).replace(/[?؟!.,،:;]/g, ' '), has = re => re.test(n), r2 = v => Math.round(v * 100) / 100;
    const STOP = /^(كام|كم|ايه|ما|ماهو|هو|هي|في|من|علي|على|عن|ده|دي|هل|ليه|لماذا|لما|how|much|what|is|the|of|for|why|does|do|owe|owes|balance|رصيد|حساب|account|show|me|اعرض|اعطني|عايز|عاوز|اريد)$/;
    const tok = n.split(/\s+/).filter(t => t.length >= 3 && !STOP.test(t)), match = nm => { const nt = nrmA(nm).replace(GEN, ' ').split(/\s+/).filter(t => t.length >= 3); return nt.some(t => tok.some(u => u === t || (u.length >= 4 && (t.indexOf(u) >= 0 || u.indexOf(t) >= 0)))); };
    const O = ownerData(D), F2 = O.F2, out = [], row = (k, v) => '<tr><td style="padding:3px 8px;color:#555">' + k + '</td><td style="padding:3px 8px;font-weight:700">' + v + '</td></tr>', tb = rs => '<table style="font-size:13px;border-collapse:collapse"><tbody>' + rs.join('') + '</tbody></table>';
    if (has(/شريك|شركاء|partner|capital|drawing|سحب|ايداع|مالك|owner/) || hasJari(n)) {
      const PD = partnerData(D); if (!PD.rows.length) out.push(A('مفيش حسابات شركاء ظاهرة في القيود المحمّلة.', 'No partner accounts in the loaded entries.')); else {
        let sel = PD.rows.filter(x => match(x.p.name)); const all = !sel.length; if (all) sel = PD.rows;
        sel.forEach(x => out.push('<b>' + esc(x.p.name) + '</b>' + tb([row(A('رصيد افتتاحي', 'Opening') + (x.openNone ? '' : ' (' + esc(x.openSrc) + ')'), pOpen(x)), row(A('أضاف (إيداع نقدي)', 'Cash in'), catDrill(x, ['dep'], A('أضاف (إيداع نقدي)', 'cash in'), x.aCr, x.aCr)), row(A('سحب (سحب نقدي)', 'Cash out'), catDrill(x, ['wd'], A('سحب (سحب نقدي)', 'cash out'), x.aDr, -x.aDr)), row(A('مصروفات دفعها الشريك (صافي)', 'Paid expenses (net)'), catDrill(x, ['paid'], A('مصروفات دفعها الشريك (صافي)', 'paid expenses (net)'), catNet(x, 'paid'), catNet(x, 'paid'))), row(A('توزيعات أرباح (صافي)', 'Distributions (net)'), catDrill(x, ['profit'], A('توزيعات أرباح (صافي)', 'distributions (net)'), catNet(x, 'profit'), catNet(x, 'profit'))), row(A('إقفال مستبعد من الحركة (صافي)', 'Excluded closing (net)'), ocDrill(x, x.closeNet, x.closeNet)), row(A('ملاحظة', 'Note'), esc(partnerNote(x))), row(A('الختامي', 'Closing'), pClose(x) + ' (' + whoOwes(x.p.close) + ')')]) + (x.det.length ? '<div style="font-size:12px;color:#555">' + A('آخر حركات: ', 'Last movements: ') + x.det.slice(-3).map(d => esc(d.d) + ' ' + (d.cr ? '+' + fmt(d.cr) : '-' + fmt(d.dr))).join('، ') + '</div>' : '')));
        if (all && PD.rows.length > 1) out.push(A('الإجمالي: ', 'Total: ') + fmt(PD.tot.close) + ' (' + whoOwes(PD.tot.close) + ')'); } }
    else if (has(/اهلاك|استهلاك|اصول ثابته|اصل|deprec|asset|amortiz/)) {
      let U = O.U; if (!U || !U.AS || !U.AS.as.length) out.push(A('البيانات المتاحة لا تكفي لتأكيد الإهلاك المحمّلة.', 'No depreciable assets in the loaded period.')); else {
        const AS = U.AS, st = AS.as.map(a => [a, assetStat(a, AS)]); let sel = st.filter(x => match(x[0].name)); const all = !sel.length; if (all) sel = st; const why = has(/ليه|لماذا|لما|ناقص|مش مسجل|why|missing|not recorded/);
        sel.forEach(x => { const a = x[0], t = x[1]; out.push('<b>' + esc(shortNm(a)) + '</b>: ' + A('التكلفة ', 'cost ') + fmt(a.cost) + A('، العمر ', ', life ') + a.life + A(' سنة، القسط الشهري ', ' yrs, monthly ') + fmt(a.monthly) + A('، المفروض حتى ' + AS.to + ' = ', ', due to ' + AS.to + ' = ') + fmt(t.e) + A('، المسجّل = ', ', recorded = ') + fmt(t.r) + A('، الناقص = ', ', missing = ') + '<b>' + fmt(t.miss) + '</b>' + (why || t.miss > 0.5 ? '<div style="font-size:12.5px;color:#555">' + (t.r <= 0.005 ? A('السبب: مفيش أي قيد إهلاك مسجّل ليه. سجّل قيد: من ' + t.expN + ' إلى ' + t.accN + ' بمبلغ ' + fmt(t.miss), 'Reason: no depreciation entry recorded. Suggested: Dr ' + t.expN + ' / Cr ' + t.accN + ' ' + fmt(t.miss)) : t.miss > 0.5 ? A('السبب: المسجّل بيغطي ' + (Math.round(t.covered * 10) / 10) + ' شهر من ' + (Math.round(t.needM * 10) / 10) + ' شهر مفروضين. القيد المقترح: من ' + t.expN + ' إلى ' + t.accN + ' بمبلغ ' + fmt(t.miss), 'Recorded covers ' + (Math.round(t.covered * 10) / 10) + ' of ' + (Math.round(t.needM * 10) / 10) + ' months. Suggested: Dr ' + t.expN + ' / Cr ' + t.accN + ' ' + fmt(t.miss)) : A('الإهلاك مسجّل بالكامل.', 'Fully recorded.')) + '</div>' : '')); });
        if (all) out.push(A('إجمالي الإهلاك اللي الفرق التقديري: ', 'Total not yet recorded: ') + '<b>' + fmt(O.dm) + '</b>'); } }
    else if (has(/عميل|عملاء|مدينين|customer|receivable|client/)) { const sel = O.cli.filter(x => match(x.k)), L = sel.length ? sel : O.cli.slice(0, 5); out.push(A('إجمالي أرصدة العملاء: ', 'Total receivables: ') + '<b>' + fmt(O.cliT) + '</b>' + A('، متأخر عن المدة ', ', overdue ') + fmt(O.cliOd)); L.forEach(x => out.push(esc(x.k) + ': ' + fmt(x.bal) + (x.odA ? A(' (متأخر ' + fmt(x.odA) + ')', ' (overdue ' + fmt(x.odA) + ')') : '')));
    } else if (has(/مورد|موردين|دائنين|supplier|payable|vendor/)) { const sel = O.sup.filter(x => match(x.k)), L = sel.length ? sel : O.sup.slice(0, 5); out.push(A('إجمالي أرصدة الموردين: ', 'Total payables: ') + '<b>' + fmt(O.supT) + '</b>' + A('، متأخر عن المدة ', ', overdue ') + fmt(O.supOd)); L.forEach(x => out.push(esc(x.k) + ': ' + fmt(x.bal) + (x.odA ? A(' (متأخر ' + fmt(x.odA) + ')', ' (overdue ' + fmt(x.odA) + ')') : '')));
    } else if (has(/ربح|خساره|صافي|profit|loss|net income|netincome/)) out.push(F2.ni >= 0 ? A('صافي الربح: ', 'Net profit: ') + '<b>' + fmt(F2.ni) + '</b>' : A('صافي الخسارة: ', 'Net loss: ') + '<b>' + fmt(-F2.ni) + '</b>', A('الإيرادات ', 'Revenue ') + fmt(F2.rev.t) + A(' والمصروفات (قبل الإقفال) ', ' and expenses (pre-closing) ') + fmt(F2.exp.t));
    else if (has(/ايراد|مبيعات|revenue|sales|income/)) out.push(A('إجمالي الإيرادات: ', 'Total revenue: ') + '<b>' + fmt(F2.rev.t) + '</b>');
    else if (has(/مصروف|مصاريف|expense|cost/) && !tok.some(t => O.F2 && false)) { const top = sorted(D.byAcct).slice(0, 5); out.push(A('إجمالي المصروفات: ', 'Total expenses: ') + '<b>' + fmt(D.total) + '</b>', A('أكبر البنود: ', 'Top items: ') + top.map(x => esc(x[0]) + ' ' + fmt(x[1])).join('، ')); }
    else if (has(/اصول|التزام|حقوق|ميزاني|مركز مالي|assets|liabilit|equity|balance sheet/)) out.push(A('الأصول ', 'Assets ') + fmt(F2.as.t) + A(' | الالتزامات ', ' | Liabilities ') + fmt(F2.li.t) + A(' | حقوق الملكية ', ' | Equity ') + fmt(F2.eq.t + F2.ni) + (O.nb > 0.005 ? A(' | تنبيه: فرق ' + fmt(O.nb) + ' (السبب محتاج مراجعة)', ' | note: difference ' + fmt(O.nb)) : ''));
    else if (has(/مخزون|بضاع|inventory|stock/)) out.push(Object.keys(O.inv).length ? A('صافي حركة حسابات المخزون خلال الفترة: ', 'Inventory movement: ') + '<b>' + fmt(O.invT) + '</b> (' + Object.keys(O.inv).map(esc).join('، ') + ')' : A('مفيش حساب مخزون ظاهر. تحليل الأصناف محتاج فواتير بالبنود.', 'No inventory account. Item analysis needs invoice lines.'));
    else if (has(/عهد|custod/)) { const L = O.cu.filter(x => !tok.length || match(x.acct)).slice(0, 8); out.push(A('عدد العهد: ', 'Custodies: ') + O.cu.length); (L.length ? L : O.cu.slice(0, 8)).forEach(x => out.push(esc(x.acct) + ': ' + fmt(x.bal) + ' (' + esc(x.st) + ')')); }
    else if (has(/مقدم|prepaid/)) { out.push(A('مصروفات مقدمة: ', 'Prepaid: ') + O.pp.length); O.pp.slice(0, 8).forEach(x => out.push(esc(x.acct) + ': ' + fmt(x.bal) + ' (' + esc(x.st) + ')')); }
    else if (has(/مستحق|accrued/)) { out.push(A('مصروفات مستحقة: ', 'Accrued: ') + O.ac.length); O.ac.slice(0, 8).forEach(x => out.push(esc(x.acct) + ': ' + fmt(x.bal) + ' (' + esc(x.st) + ')')); }
    else if (has(/مشاكل|مراجعه|تنبيه|issue|problem|review|alert/)) { const b = O.U ? O.U.rows.filter(x => x.bad) : []; out.push(A('بنود تحتاج مراجعة: ', 'Items to review: ') + b.length); b.slice(0, 8).forEach(x => out.push(esc(x.acct) + ': ' + fmt(x.bal) + ' - ' + esc(x.nt))); }
    if (!out.length && tok.length) { const bal = {}; (D.L || []).forEach(l => { if (match(l.acct)) { const k = l.code + ' - ' + l.acct; bal[k] = (bal[k] || 0) + (l.dr || 0) - (l.cr || 0); } }); const ks = Object.keys(bal).slice(0, 6); if (ks.length) { out.push(A('لقيت حسابات بالاسم ده (مدين - دائن لحركة الفترة): ', 'Matching accounts (debit - credit, period movement): ')); ks.forEach(k => out.push(esc(k) + ': ' + fmt(r2(bal[k])))); } }
    return out.length ? { ok: true, html: out.map(x => '<div style="margin:5px 0;line-height:1.9">' + x + '</div>').join('') } : { ok: false, html: A('ماقدرتش أفهم السؤال ده من الأرقام المحمّلة. جرّب أسئلة عن: الشركاء، الإهلاك، العملاء، الموردين، الربح، المصروفات، الأصول والالتزامات، المخزون، العهد، المصروفات المقدمة/المستحقة، أو اسم حساب.', 'I could not answer that from the loaded numbers. Try: partners, depreciation, customers, suppliers, profit, expenses, assets/liabilities, inventory, custodies, prepaid/accrued, or an account name.') };
  }
  function qaPanel() {
    return '<div class="card" style="border:2px solid #14285a"><b>💬 ' + T('اسأل عن بياناتك (بالعربي أو English)', 'Ask about your data (Arabic or English)') + '</b><div class="row" style="margin-top:6px"><input id="qa-in" style="flex:1;min-width:220px" placeholder="' + T('مثلًا: رصيد الشريك أحمد كام؟ / ليه الإهلاك ناقص؟ / مين العملاء المتأخرين؟', 'e.g. partner balance? / why is depreciation missing?') + '"> <button class="btn" id="qa-go">' + T('اسأل', 'Ask') + '</button></div><div id="qa-out" style="font-size:13px"></div></div>';
  }
  function qaBind() {
    const go = document.getElementById('qa-go'), inp = document.getElementById('qa-in'), out = document.getElementById('qa-out'); if (!go || !inp || !out) return;
    const run = () => { const q = inp.value.trim(); if (!q) return; const D = data(); if (!D) { out.innerHTML = T('ارفع ملف القيود أولًا.', 'Upload the journal first.'); return; }
      let res; try { res = qaAsk(q, D); } catch (e) { res = { ok: false, html: T('حصل خطأ في الحساب: ', 'Error: ') + esc(String(e && e.message || e)) }; }
      out.innerHTML = '<div style="background:#f1f5f9;border-radius:8px;padding:8px">' + res.html + '</div>';
    };
    go.onclick = run; inp.onkeydown = e => { if (e.key === 'Enter') run(); };
  }
  function viewFull() {
    const D = reportData(), block = scopeIssue(D); if(block) return '<div class="card">' + periodBar(null,true) + '<p role="alert">' + esc(block) + '</p>' + (D?.hasUnbalanced ? clearingCreditNotice(D) : '') + '</div>'; if (!D) return '<div class="card"><h3>' + T('📘 التقرير الشامل', '📘 Comprehensive report') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file (or pull it from Daftra), then open this report.') + '</p></div>';
    return '<div class="card">' + periodBar(block?null:D,true) + '<div class="row"><button class="btn" id="fv-o" style="' + (FULLV.v === 'owner' ? 'background:#ff7f0e' : '') + '">👤 ' + T('ملخص لصاحب المال', 'Owner summary') + '</button> <button class="btn" id="fv-a" style="' + (FULLV.v === 'acct' ? 'background:#ff7f0e' : '') + '">🧮 ' + T('تفصيل المحاسب', 'Accountant detail') + '</button> <span role="note">' + esc(reportExportHold()) + '</span> ' + photoBtn() + '</div></div>' + reportNav() + qaPanel() + '<div class="card" id="ex-body" data-report-export-scope="' + esc(D.from+' → '+D.to) + '" data-report-export-company="' + esc(CO()) + '">' + fullReport(D) + '</div>';
  }
  const NAVS = {income:['قائمة الدخل','Results'],position:['حركة الحسابات','Account movements'],cash:['التدفق النقدي','Cash flow'],partners:['جاري الشركاء','Partners'],arap:['العملاء والموردين','Customers and suppliers'],inventory:['المخزون','Inventory'],dep:['الإهلاك','Depreciation'],other:['المقدمة والمستحقة والعهد','Prepaid, accrued and custody'],follow:['المتابعة','Follow-up'],projects:['ربحية المشاريع والعقود','Project profitability'],expenses:['المصروفات','Expenses']};
  const reportSection = {owner:'income',acct:'income'}, reportOpen = {owner:new Set(),acct:new Set()};
  const reportNav = () => '<div role="navigation" class="card noprint" id="rh-report-nav" aria-label="' + T('أقسام التقرير','Report sections') + '" style="position:sticky;top:65px;z-index:5;display:flex;flex-wrap:wrap;gap:6px;padding:8px;background:#fff">' + (FULLV.v==='owner'?['income','projects','position','cash','partners','arap','inventory','dep','other','follow']:['income','position','projects','partners','dep','expenses']).map(k => '<button type="button" class="btn" data-report-jump="' + k + '" aria-current="' + (reportSection[FULLV.v]===k?'location':'false') + '">' + T(...NAVS[k]) + '</button>').join('') + '</div>';
  function reportJump(k, move) {
    const target = document.querySelector ? document.querySelector('[data-report-section="' + k + '"]') : null; if (!target) { reportSection[FULLV.v]=k; return; }
    reportSection[FULLV.v] = k;
    document.querySelectorAll('[data-report-jump]').forEach(b => { const on=b.dataset.reportJump===k; b.setAttribute('aria-current',on?'location':'false'); b.style.fontWeight=on?'700':''; b.style.borderColor=on?'#146d56':''; });
    if(move) { target.focus({preventScroll:true}); target.scrollIntoView({block:'start'}); }
  }
  // This switch stays off. A disposable synthetic fixture copy exercises the print path.
  const FULL_REVIEW_PRINT_ENABLED = true;
  function fullReviewPrint() {
    if(!FULL_REVIEW_PRINT_ENABLED || H().S.tab!=='full' || document.getElementById('rh-full-review-print'))return;
    const D=reportData(), issue=scopeIssue(D); if(!D||issue)return;
    const live=document.getElementById('ex-body'); if(!live)return;
    const root=document.createElement('article');root.id='rh-full-review-print';root.dir=en()?'ltr':'rtl';
    root.innerHTML=fullReport(D);
    if(FULLV.v==='acct')root.querySelector('[data-report-section=income]')?.insertAdjacentHTML('beforeend',resultSources(D));
    root.querySelectorAll('button[data-report-drill]').forEach(b=>b.replaceWith(document.createTextNode(b.textContent)));
    root.querySelectorAll('details[data-expense-account]').forEach(d=>{const summary=d.querySelector('summary');if(summary){const row=document.createElement('div');row.className='rh-print-expense-row';row.setAttribute('style',summary.getAttribute('style'));row.append(...summary.childNodes);d.replaceWith(row);}});
    root.querySelectorAll('details[data-result-sources],details[data-result-more]').forEach(e=>e.open=true);
    root.querySelectorAll('button, input, select, [role=dialog], [hidden], [aria-hidden=true], script, img, details:not([data-result-sources],[data-result-more]), .rh-review-extra').forEach(x=>x.remove());
    const context=root.querySelector('.rh-review-banner');if(context){const cv=document.createElement('div');cv.textContent=T('التغطية: غير مؤكدة','Coverage: unverified');context.append(cv);}
    const sections=[...root.querySelectorAll('[data-report-section]')];
    const partners=root.querySelector('[data-report-section=partners]');if(partners?.querySelectorAll('tbody tr').length>12)partners.classList.add('rh-print-new-page');
    const index=document.createElement('nav');index.className='rh-print-index';
    const ih=document.createElement('h2'), list=document.createElement('ol');ih.textContent=T('محتويات التقرير','Contents');index.append(ih,list);
    sections.forEach((x,i)=>{const h=x.querySelector('h2,h3,h4');if(!h)return;const key='rh-print-section-'+(i+1);x.id=key;const li=document.createElement('li'),link=document.createElement('a');link.href='#'+key;link.textContent=h.textContent.replace(/^\s*(?:[٠-٩0-9]+[.،)]|★)\s*/,'');li.append(link);list.append(li);});
    root.querySelector('.rh-review-banner')?.after(index);
    document.body.append(root);document.body.classList.add('rh-print-full-review');
    const clean=()=>{root.remove();document.body.classList.remove('rh-print-full-review');};
    window.addEventListener('afterprint',clean,{once:true});
    requestAnimationFrame(()=>{try{window.print();}catch(e){clean();}});
  }
  function bindFull() {
    if(FULL_REVIEW_PRINT_ENABLED && !document.getElementById('rh-synthetic-full-print') && document.getElementById('ex-body')) { const b=document.createElement('button');b.id='rh-synthetic-full-print';b.textContent=T('🖨 PDF / طباعة التقرير الشامل','🖨 PDF / Print comprehensive report');b.onclick=fullReviewPrint;document.querySelector('#fv-a')?.after(b); }
    bindPhoto();
    bindPeriod();
    qaBind();
    const vo = document.getElementById('fv-o'), va = document.getElementById('fv-a');
    const change = v => { const before=FULLV.v, sameSection=reportSection[before]; FULLV.v=v; const move=sameSection!=='income' && ['position','partners','dep'].includes(sameSection); if (move) reportSection[v]=sameSection; window.__render(); if (move || reportSection[v]!=='income') reportJump(reportSection[v],true); };
    if(vo) vo.onclick = () => change('owner'); if(va) va.onclick = () => change('acct');
    document.querySelectorAll('[data-report-jump]').forEach(b => b.onclick = () => reportJump(b.dataset.reportJump,true));
    reportJump(reportSection[FULLV.v],false);
    const mode=FULLV.v;
    document.querySelectorAll('#view details[data-partner-source]').forEach(d=>{ if(reportOpen[mode].has(d.dataset.reportRow))d.open=true; d.ontoggle=()=>{if(d.open)reportOpen[mode].add(d.dataset.reportRow);else reportOpen[mode].delete(d.dataset.reportRow);}; });

  }
  function expSheets(D) {
    const cc = sorted(D.byCC), ac = sorted(D.byAcct), mo = Object.keys(D.byMonth).sort();
    return [
        ['الملخص', [['تقرير المصروفات'], ['من', D.from, 'إلى', D.to], ['إجمالي المصروفات', D.total], ['عدد البنود', D.n]], [24, 16, 10, 16]],
        ['مراكز التكلفة', [['مركز التكلفة', 'المبلغ', 'النسبة %']].concat(cc.map(r => [r[0], r[1], D.total ? +(100 * r[1] / D.total).toFixed(2) : 0])), [34, 16, 12]],
        ['حسب الحساب', [['الحساب', 'المبلغ', 'النسبة %']].concat(ac.map(r => [r[0], r[1], D.total ? +(100 * r[1] / D.total).toFixed(2) : 0])), [40, 16, 12]],
        ['شهري', [['الشهر', 'المصروفات']].concat(mo.map(k => [k, D.byMonth[k]])), [14, 16]],
        ['الشركاء', [['الشريك', 'الكود', 'رصيد افتتاحي', 'مصدر الافتتاحي', 'مدين', 'دائن', 'حركة الفترة', 'إقفال مستبعد', 'رصيد ختامي']].concat(acctMovement(D, D.partners, -1).map(p => [p.name, String(p.code), p.open, p.src, p.dr, p.cr, p.move, p.excl, p.close])), [30, 10, 14, 34, 14, 14, 14, 14, 14]],
        ['العهد', [['حساب العهدة', 'الكود', 'رصيد افتتاحي', 'مصدر الافتتاحي', 'مدين', 'دائن', 'حركة الفترة', 'إقفال مستبعد', 'رصيد ختامي']].concat(acctMovement(D, D.custodies, 1).map(p => [p.name, String(p.code), p.open, p.src, p.dr, p.cr, p.move, p.excl, p.close])), [30, 10, 14, 34, 14, 14, 14, 14, 14]],
        ['كل بنود المصروف', [['التاريخ', 'القيد', 'الحساب', 'البيان', 'مركز التكلفة', 'المبلغ']].concat(D.big.map(x => [x.date, x.no, x.acct, x.ds, x.cc, x.v])), [12, 10, 36, 40, 26, 14]]]
  }

  // ---- real Excel workbook: Data sheet + live formulas (SUMIFS) + filters + dashboard sheet. Cached values are included so any viewer shows numbers.
  // PowerPoint export (free library, runs in the browser). Branding: only the two prepared-by names.
  function ppt(D) {
    if (!REPORT_EXPORTS_ENABLED) return;
    if (!D || scopeIssue(D)) return;
    if (!window.PptxGenJS) { if (window.__RHLIB) { window.__RHLIB('pptx').then(() => ppt(D)).catch(() => alert(T('مكتبة العرض لم تُحمَّل. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.', 'Presentation library not loaded.'))); } else alert(T('مكتبة العرض لم تُحمَّل. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.', 'Presentation library not loaded.')); return; }
    const F2 = fin(D), PR = projects(D), by = 'إعداد: أحمد المغازي ومحمد اللواتي', NAVY = '14285A', ORG = 'FF7F0E', FONT = 'Tahoma';
    const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.rtlMode = true; p.author = 'أحمد المغازي ومحمد اللواتي'; p.company = ' '; p.title = 'التقرير المالي'; p.subject = ' ';
    const W = 13.33, num2 = v => (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const base = (title) => { const s = p.addSlide(); s.background = { color: 'FFFFFF' }; s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.9, fill: { color: NAVY }, line: { color: NAVY } }); s.addShape(p.ShapeType.rect, { x: 0, y: 0.9, w: W, h: 0.06, fill: { color: ORG }, line: { color: ORG } }); s.addText(title, { x: 0.5, y: 0.1, w: W - 1, h: 0.7, fontFace: FONT, fontSize: 26, bold: true, color: 'FFFFFF', align: 'right', rtlMode: true }); s.addText(by, { x: 0.5, y: 7.05, w: W - 1, h: 0.35, fontFace: FONT, fontSize: 11, color: '555555', align: 'center', rtlMode: true }); return s; };
    const ltr=x=>'\u2066'+x+'\u2069', per = ltr(D.from+' → '+D.to);
    // 1 title
    let s = p.addSlide(); s.background = { color: NAVY }; s.addShape(p.ShapeType.rect, { x: 0, y: 4.1, w: W, h: 0.08, fill: { color: ORG }, line: { color: ORG } });
    s.addText('التقرير المالي الشامل', { x: 0.7, y: 2.0, w: W - 1.4, h: 1.3, fontFace: FONT, fontSize: 48, bold: true, color: 'FFFFFF', align: 'center', rtlMode: true });
    s.addText('الفترة: ' + per, { x: 0.7, y: 3.3, w: W - 1.4, h: 0.6, fontFace: FONT, fontSize: 22, color: 'DDE3F0', align: 'center', rtlMode: true });
    s.addText('من القيود المحمّلة فقط • غير مدقق • التغطية غير مؤكدة' + (CO()?'\nالشركة: '+CO():''), {x:.7,y:5.4,w:W-1.4,h:.9,fontFace:FONT,fontSize:17,color:'DDE3F0',align:'center',rtlMode:true});
    s.addText(by, { x: 0.7, y: 4.5, w: W - 1.4, h: 0.6, fontFace: FONT, fontSize: 20, color: 'FFFFFF', align: 'center', rtlMode: true });
    // 2 key figures
    s = base('الأرقام الرئيسية'); const cards = [['الإيرادات', F2.rev.t, '2CA02C'], ['المصروفات (قبل الإقفال)', F2.exp.t, 'D62728'], [F2.opProfit<0?'الخسارة من التشغيل':'الربح من التشغيل', F2.opProfit, F2.opProfit >= 0 ? '0B6E4F' : 'C2185B'], [F2.ni<0?'صافي الخسارة':'صافي الربح', F2.ni, F2.ni >= 0 ? '0B6E4F' : 'C2185B'], ['هامش الربح', F2.rev.t > 0.01 ? (100 * F2.ni / F2.rev.t).toFixed(1) + '%' : 'غير متاح', '1F77B4'], ['إجمالي الأصول (تراكمي)', F2.as.t, '9467BD']];
    cards.forEach((c, i) => { const x = W - 0.5 - (i + 1) * 2.4 - i * 0.12 + 0.0; s.addShape(p.ShapeType.roundRect, { x, y: 1.6, w: 2.4, h: 1.7, fill: { color: c[2] }, line: { color: c[2] }, rectRadius: 0.1 }); s.addText(c[0], { x, y: 1.7, w: 2.4, h: 0.5, fontFace: FONT, fontSize: 16, color: 'FFFFFF', align: 'center', rtlMode: true }); s.addText(typeof c[1] === 'string' ? c[1] : num2(c[1]), { x, y: 2.3, w: 2.4, h: 0.8, fontFace: FONT, fontSize: 26, bold: true, color: 'FFFFFF', align: 'center' }); });
    s.addText('الإيرادات والمصروفات والربح للفترة فقط. إجمالي الأصول تراكمي حتى نهاية الفترة (افتتاحي محمّل + حركة الفترة).', { x: 0.6, y: 3.8, w: W - 1.2, h: 0.8, fontFace: FONT, fontSize: 16, color: '444444', align: 'right', rtlMode: true });
    s.addChart(p.charts.BAR, [{ name: 'المبلغ', labels: ['الإيرادات', 'المصروفات', F2.ni<0?'صافي الخسارة':'صافي الربح'], values: [F2.rev.t, F2.exp.t, F2.ni] }], { x: 2.5, y: 4.4, w: 8.3, h: 2.6, barDir: 'col', chartColors: ['2CA02C', 'D62728', '1F77B4'], showValue: true, valAxisLabelFormatCode: '#,##0.00', dataLabelFormatCode: '#,##0.00', showLegend: false, catAxisLabelFontFace: FONT, catAxisLabelFontSize: 12, valAxisLabelFontSize: 10 });
    // 3 monthly
    const mo = Object.keys(D.byMonth).sort(); if (mo.length) { s = base('المصروفات الشهرية'); s.addChart(p.charts.BAR, [{ name: 'المصروف', labels: mo, values: mo.map(m => D.byMonth[m]) }], { x: 0.6, y: 1.3, w: W - 1.2, h: 5.1, barDir: 'col', chartColors: ['1F4E79'], showValue: true, dataLabelFormatCode: '#,##0.00', valAxisLabelFormatCode: '#,##0.00', showLegend: false, catAxisLabelFontFace: FONT }); const mx = mo.reduce((a, m) => D.byMonth[m] > D.byMonth[a] ? m : a, mo[0]); s.addText('أعلى شهر في المصروفات: ' + ltr(mx) + ' بمبلغ ' + ltr(num2(D.byMonth[mx])) + '.', { x: 0.6, y: 6.45, w: W - 1.2, h: 0.5, fontFace: FONT, fontSize: 16, color: '333333', align: 'right', rtlMode: true }); }
    const coverageNote=(slide,shown,count,label,extra='')=>{if(shown<count||extra)slide.addText((shown<count?'يعرض '+ltr(shown)+' من '+ltr(count)+' '+label+' من القيود المحمّلة. ':'')+extra,{x:.6,y:5.8,w:W-1.2,h:.5,fontFace:FONT,fontSize:14,color:'555555',align:'right',rtlMode:true});};
    // 4 accounts
    const ac = sorted(D.byAcct); if (ac.length) { s = base('توزيع المصروفات حسب الحساب'); const top = ac.slice(0, 8), rest = ac.slice(8).reduce((t, x) => t + x[1], 0), it = top.concat(rest > 0 ? [['أخرى', rest]] : []); if (ac.every(x=>x[1]>=0)&&D.total>0) s.addChart(p.charts.PIE, [{ name: 'المصروف', labels: it.map(x => x[0]), values: it.map(x => Math.max(0, x[1])) }], { x: 0.5, y: 1.2, w: 7.2, h: 5.6, showPercent: it.every(x=>x[1]/D.total>=.04), showLegend: true, legendPos: 'r', legendFontFace: FONT, legendFontSize: 10, dataLabelColor: 'FFFFFF', dataLabelFontSize: 11, chartColors: ['1F4E79', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '264478', '9E480E', '636363'] });
      s.addTable([[{ text: 'الحساب', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }, { text: 'المبلغ', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }]].concat(top.slice(0, 6).map(x => [{ text: x[0] }, { text: num2(x[1]) }])), { x: 7.9, y: 1.4, w: 4.9, colW: [3.3, 1.6], fontFace: FONT, fontSize: 12, rtlMode: true, align: 'right', border: { type: 'solid', color: 'DDDDDD', pt: 0.5 } }); coverageNote(s,Math.min(ac.length,6),ac.length,'حسابات في الجدول',ac.some(x=>x[1]<0)?'الرسم الدائري موقوف لوجود مبالغ سالبة.':(ac.length>8?'الرسم يجمع ما بعد أكبر 8 في «أخرى».':'')); }
    // 5 cost centers
    if (PR.length) { s = base('مراكز التكلفة والمشاريع'); const H0 = ['المركز', 'الإيراد', 'التكلفة', 'مشتريات أصول', 'الربح'].map(t => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY }, align: 'center' } })); s.addTable([H0].concat(PR.slice(0, 7).map(x => [{ text: x[0], options: { align: 'right' } }, num2(x[1].rev), num2(x[1].cost), x[1].cap ? num2(x[1].cap) : '-', num2(x[1].rev - x[1].cost)].map(c => typeof c === 'string' ? { text: c, options: { align: 'center' } } : c))), { x: 0.6, y: 1.3, w: W - 1.2, colW: [4.2, 2, 2, 2, 1.93], fontFace: FONT, fontSize: 14, rtlMode: true, border: { type: 'solid', color: 'DDDDDD', pt: 0.5 } }); s.addText('مشتريات الأصول (مثل السيارات) ليست مصروفًا، لذلك لا تدخل في التكلفة أو الربح وتظهر في عمود مستقل.', { x: 0.6, y: 6.4, w: W - 1.2, h: 0.55, fontFace: FONT, fontSize: 14, color: '555555', align: 'right', rtlMode: true }); coverageNote(s,Math.min(PR.length,7),PR.length,'مراكز تكلفة ومشاريع'); }
    // 6 custody and partners
    const cp = Object.keys(D.custodies).map(k => ['عهدة: ' + D.custodies[k].name, D.custodies[k].close]).concat(Object.keys(D.partners).map(k => ['شريك: ' + D.partners[k].name, D.partners[k].close])); if (cp.length) { s = base('العهد والشركاء'); s.addTable([[{ text: 'الحساب', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }, { text: 'صافي القيود حتى نهاية الفترة', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }]].concat(cp.slice(0, 7).map(x => [{ text: x[0] }, { text: num2(x[1]) }])), { x: 1.5, y: 1.3, w: W - 3, colW: [7.5, 3.3], fontFace: FONT, fontSize: 14, rtlMode: true, align: 'right', border: { type: 'solid', color: 'DDDDDD', pt: 0.5 } }); s.addText('القيود المحمّلة لا تثبت رصيدًا كاملاً أو التزامًا بالسداد.', { x: 0.6, y: 6.4, w: W - 1.2, h: 0.5, fontFace: FONT, fontSize: 14, color: '555555', align: 'right', rtlMode: true }); coverageNote(s,Math.min(cp.length,7),cp.length,'حسابات عهد وشركاء'); }
    const cashRows=reportCashMovements(D), chunks=(arr,n)=>Array.from({length:Math.max(1,Math.ceil(arr.length/n))},(_,i)=>arr.slice(i*n,(i+1)*n));
    const grid=(slide,head,rows,w)=>slide.addTable([head.map(text=>({text,options:{bold:true,color:'FFFFFF',fill:{color:NAVY}}})),...rows],{x:.55,y:1.4,w:W-1.1,colW:w,fontFace:FONT,fontSize:13,rtlMode:true,align:'right',border:{type:'solid',color:'D9E2EE',pt:.5}});
    for(const [i,rows] of chunks(cashRows,8).entries()){
      s=base('حركة النقدية بحسب الدفاتر'+(i?' ('+(i+1)+')':''));
      if(rows.length)grid(s,['الحساب','افتتاحي','صافي القيود','ختامي','مدين نقدية','دائن نقدية'],rows.map(([k,o,m,c,b,dr,cr,src])=>[k,num2(o),num2(m),num2(c),num2(dr),num2(cr)]),[3.9,1.65,1.65,1.65,1.69,1.69]);
      else s.addText('لا توجد حسابات نقدية مؤكدة من المصدر.',{x:.6,y:1.6,w:W-1.2,h:.6,fontFace:FONT,fontSize:18,align:'right',rtlMode:true});
      s.addText('الختامي = الافتتاحي + مدين − دائن، ومصدر الافتتاحي في التقرير. ليست مطابقة مع كشف البنك.',{x:.6,y:6.25,w:W-1.2,h:.6,fontFace:FONT,fontSize:15,align:'right',rtlMode:true});
    }
    const trace=resultSourceRows(D);
    for(const [i,rows] of chunks(trace.list.slice(0,12),6).entries()){
      s=base('مصدر الأرقام المسجلة'+(i?' ('+(i+1)+')':''));
      grid(s,['القيد','التاريخ','صافي الإيراد','صافي المصروف','الأثر على الربح'],[...rows.map(r=>[r.no,r.date,num2(C100(r.rev)),num2(C100(r.exp)),num2(C100(r.rev-r.exp))]),['الإجمالي من كل القيود','',num2(C100(trace.rev)),num2(C100(trace.exp)),num2(C100(trace.rev-trace.exp))]],[3.4,1.8,2.2,2.2,2.63]);
      s.addText('هذه مساهمات من القيود المحمّلة وليست مطابقة مع ميزان المراجعة. عدد القيود المساهمة: '+trace.list.length+(trace.list.length>12?'؛ أكبر 12 فقط في الشرائح.':''),{x:.6,y:6.25,w:W-1.2,h:.57,fontFace:FONT,fontSize:15,align:'right',rtlMode:true});
    }
    if(D.adj){const q=D.adj;s=base('معاينة إقفال غير مؤكدة');grid(s,['البند','مسجل بعد الإقفال','قبل الإقفال (أرقام التقرير)','أثر قيد الإقفال'],[['الإيرادات',q.bookedRev,q.rev],['المصروفات',q.bookedExp,q.exp],['صافي النتيجة',q.bookedNi,q.ni]].map(([k,v,w])=>[k,num2(v),num2(w),num2(w-v)]),[4.13,2.7,2.7,2.7]);s.addText('الأرقام المسجلة لم تتغير. قيد الإقفال منفصل للمطابقة ولا يصفّر قائمة الدخل الرئيسية. عدد القيود: '+q.entries.length,{x:.6,y:5.55,w:W-1.2,h:.8,fontFace:FONT,fontSize:16,align:'right',rtlMode:true});}
    // 7 analysis in plain Arabic
    const sumRev = PR.reduce((a, x) => a + x[1].rev, 0), sumCost = PR.reduce((a, x) => a + x[1].cost, 0), sumProf = sumRev - sumCost, posProf = PR.reduce((a, x) => a + Math.max(0, x[1].rev - x[1].cost), 0);
    const L = (analysis(F2, D, PR, sumRev, sumCost, sumProf, posProf).match(/<li>[\s\S]*?<\/li>/g) || []).map(x => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim().replace(/[0-9][0-9,.]*%/g,ltr)).filter(Boolean);
    s = base('التحليل بلغة بسيطة'); s.addText(L.slice(0, 7).map(t => ({ text: t, options: { breakLine: true, paraSpaceAfter: 10, rtlMode:true } })), { x: 0.7, y: 1.3, w: W - 1.4, h: 5.2, fontFace: FONT, fontSize: 18, color: '222222', align: 'right', valign: 'top', rtlMode: true });
    s.addText('تحليل آلي مبني على القيود المحمّلة، راجعه قبل الاعتماد.', { x: 0.7, y: 6.5, w: W - 1.4, h: 0.4, fontFace: FONT, fontSize: 12, color: '777777', align: 'right', rtlMode: true });
    // 8 close
    s = p.addSlide(); s.background = { color: NAVY }; s.addText('شكرًا', { x: 0.7, y: 2.6, w: W - 1.4, h: 1.2, fontFace: FONT, fontSize: 54, bold: true, color: 'FFFFFF', align: 'center', rtlMode: true }); s.addText(by, { x: 0.7, y: 4.2, w: W - 1.4, h: 0.6, fontFace: FONT, fontSize: 20, color: 'FFFFFF', align: 'center', rtlMode: true });
    const AU = 'أحمد المغازي ومحمد اللواتي', fixCore = t => t.replace(/<dc:creator>[^<]*<\/dc:creator>/, '<dc:creator>' + AU + '</dc:creator>').replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy>' + AU + '</cp:lastModifiedBy>');
    const save = bytes => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })); a.download = 'presentation.pptx'; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 3000); };
    p.write({ outputType: 'uint8array' }).then(raw => {
      let out = raw; try { // the chart data workbooks inside the file carry the library name as author: neutralise them too
        const z = XLSX.CFB.read(new Uint8Array(raw), { type: 'array' }); let ch = 0;
        z.FullPaths.forEach((pa, i) => { if (/embeddings\/[^/]+\.xlsx$/.test(pa)) { const f = z.FileIndex[i], zz = XLSX.CFB.read(new Uint8Array(f.content), { type: 'array' }), j = zz.FullPaths.findIndex(q => /docProps\/core\.xml$/.test(q)); if (j >= 0) { const c = new TextEncoder().encode(fixCore(new TextDecoder().decode(new Uint8Array(zz.FileIndex[j].content)))); zz.FileIndex[j].content = c; zz.FileIndex[j].size = c.length; f.content = XLSX.CFB.write(zz, { fileType: 'zip', type: 'array' }); f.size = f.content.length; ch++; } } });
        if (ch) out = XLSX.CFB.write(z, { fileType: 'zip', type: 'array' });
      } catch (x) { out = raw; }
      save(out);
    });
  }
  function xl(D) {
    if (!REPORT_EXPORTS_ENABLED || !D || scopeIssue(D)) return;
    const n = D.L.length, last = Math.max(2,n + 1), R = c => 'Data!$' + c + '$2:$' + c + '$' + last, FM = (f, v) => ({ t: 'n', f, v: +v || 0 });
    const na=T('غير متاح','Not available');
    const ratio=(cond, expr, valid, value, z='0.0%')=>({t:valid?'n':'s',f:'IF('+cond+',"'+na+'",'+expr+')',v:valid?value:na,z});
    const criteria=r=>'"="&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(A'+r+',"~","~~"),"*","~*"),"?","~?")';
    const cls = c => /^4/.test(c) ? 'إيراد' : /^1/.test(c) ? 'أصل' : /^2/.test(c) ? 'التزام' : /^3/.test(c) ? 'ملكية' : 'غير مصنف';
    const hd = ['التاريخ', 'رقم القيد', 'كود الحساب', 'الحساب', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الفئة', 'مبلغ المصروف', 'الشهر', 'مبلغ الإيراد'];
    const data = [hd]; D.L.forEach((l, i) => { const r = i + 2, cl = isExp(l) ? 'مصروف' : cls(l.code), ex = cl === 'مصروف' ? (l.dr || 0) - (l.cr || 0) : 0, rv = cl === 'إيراد' ? (l.cr || 0) - (l.dr || 0) : 0; data.push([String(l.date), String(l.no || ''), String(l.code), String(l.acct), String(l.ds || ''), l.cc || NOCC(), +l.dr || 0, +l.cr || 0, cl, FM('IF(I' + r + '="مصروف",G' + r + '-H' + r + ',0)', ex), { t: 's', f: 'LEFT(A' + r + ',7)', v: String(l.date).slice(0, 7) }, FM('IF(I' + r + '="إيراد",H' + r + '-G' + r + ',0)', rv)]); });
    const F2 = fin(D), PR = projects(D), cc = PR.map(x=>[x[0],x[1].cost]), mo = Object.keys(D.byMonth).sort(), ac = sorted(F2.exp.o);
    const dash = [['لوحة التحكم - تقرير شامل'], ['من', D.from, 'إلى', D.to], [], ['الإيرادات', FM('SUM(' + R('L') + ')', F2.rev.t)], ['المصروفات (قبل الإقفال)', F2.exp.t], ['الربح / (الخسارة) من التشغيل', F2.opProfit], ['إيرادات أخرى', F2.otherRev], ['مصروفات أخرى', F2.otherExp], ['صافي الربح / (الخسارة)', FM('B4-B5', F2.ni)], ['هامش الربح', ratio('B4<=0.01','B9/B4',F2.rev.t>0.01,F2.rev.t>0.01?F2.ni/F2.rev.t:null)], [], ['مراكز التكلفة', 'المصروف', 'الإيراد', 'الربح', 'نسبة من المصروفات']];
    cc.forEach(x => { const r = dash.length + 1, rv = (PR.find(p => p[0] === x[0]) || [0, { rev: 0 }])[1].rev; dash.push([x[0], FM('SUMIFS(' + R('J') + ',' + R('F') + ',' + criteria(r) + ')', x[1]), FM('SUMIFS(' + R('L') + ',' + R('F') + ',' + criteria(r) + ')', rv), FM('C' + r + '-B' + r, rv - x[1]), ratio('$B$5<=0.01','B'+r+'/$B$5',F2.exp.t>0.01,F2.exp.t>0.01?x[1]/F2.exp.t:null)]); });
    const ccR = [10, 9 + cc.length]; dash.push([], ['الشهر', 'المصروف']); const moR0 = dash.length + 1; mo.forEach(m => { const r = dash.length + 1; dash.push([m, FM('SUMIFS(' + R('J') + ',' + R('K') + ',A' + r + ')', D.byMonth[m])]); });
    const moR = [moR0, dash.length]; dash.push([], ['الحساب', 'المصروف', 'النسبة']); const acR0 = dash.length + 1; ac.slice(0, 20).forEach(x => { const r = dash.length + 1; dash.push([x[0], x[1], ratio('$B$5<=0.01','B'+r+'/$B$5',F2.exp.t>0.01,F2.exp.t>0.01?x[1]/F2.exp.t:null)]); });
    const acR = [acR0, dash.length];
    dash.push([], [T('التغطية: غير مؤكدة','Coverage: unverified')], [fullReviewNote()], [depHold()], [ageHold()], [cashHold()], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (CO()) dash.push(['الشركة: ' + CO()]);
    const inc = [['قائمة الدخل'], ['كود', 'الحساب', 'المبلغ'], ['', 'الإيرادات']]; sorted(F2.rev.o).forEach(x => { const r = inc.length + 1, cd = x[0].split(' - ')[0]; inc.push([cd, x[0].slice(cd.length + 3), x[1]]); });
    const r1 = inc.length + 1; inc.push(['', 'إجمالي الإيرادات', FM(r1>4 ? 'SUM(C4:C' + (r1 - 1) + ')' : '0', F2.rev.t)], ['', 'المصروفات']); const s0 = inc.length + 1; ac.forEach(x => { const r = inc.length + 1, cd = x[0].split(' - ')[0]; inc.push([cd, x[0].slice(cd.length + 3), x[1]]); });
    const r2 = inc.length + 1; inc.push(['', 'إجمالي المصروفات', F2.exp.t], ['', 'الربح / (الخسارة) من التشغيل', F2.opProfit], ['', 'إيرادات أخرى', F2.otherRev], ['', 'مصروفات أخرى', F2.otherExp], ['', 'صافي الربح / (الخسارة)', FM('C' + r1 + '-C' + r2, F2.ni)]);
    const sg = (c, sg2) => FM('SUMIFS(' + R('G') + ',' + R('I') + ',"' + c + '")-SUMIFS(' + R('H') + ',' + R('I') + ',"' + c + '")', 0);
    const bs = [['أرصدة حسابات المركز المالي (تراكمية حتى نهاية الفترة) وحركة الفترة'], ['البند', 'المبلغ'], ['إجمالي الأصول (تراكمي حتى نهاية الفترة)', F2.as.t], ['صافي حركة الأصول في الفترة', FM('SUMIFS(' + R('G') + ',' + R('I') + ',"أصل")-SUMIFS(' + R('H') + ',' + R('I') + ',"أصل")', F2.asMv)], ['إجمالي الالتزامات (تراكمي حتى نهاية الفترة)', F2.li.t], ['صافي حركة الالتزامات في الفترة', FM('SUMIFS(' + R('H') + ',' + R('I') + ',"التزام")-SUMIFS(' + R('G') + ',' + R('I') + ',"التزام")', F2.liMv)], ['حقوق الملكية (قبل ربح الفترة، تراكمية)', F2.eq.t], ['ربح الفترة', FM('Dashboard!B9', F2.ni)], ['فرق حسابي داخلي (ليس مطابقة)', FM('B3-B5-B7-B8', F2.as.t - F2.li.t - F2.eq.t - F2.ni)]];
    const pj = [['المشروع / المركز', 'الإيراد المسجل', 'التكلفة', 'الربح', 'هامش الربح (الربح ÷ الإيراد)', 'حصته من إجمالي الربح (الربح ÷ مجموع الأرباح)', 'مشتريات أصول/رأسمالية (خارج التكلفة والربح)']], tp = PR.reduce((t, x) => t + x[1].rev - x[1].cost, 0); PR.forEach(x => { const r = pj.length + 1; pj.push([x[0], FM('SUMIFS(' + R('L') + ',' + R('F') + ',' + criteria(r) + ')', x[1].rev), FM('SUMIFS(' + R('J') + ',' + R('F') + ',' + criteria(r) + ')', x[1].cost), FM('B' + r + '-C' + r, x[1].rev - x[1].cost), ratio('B'+r+'=0','D'+r+'/B'+r,!!x[1].rev,(x[1].rev-x[1].cost)/x[1].rev), ratio('SUM(D$2:D$'+(PR.length+1)+')<=0','D'+r+'/SUM(D$2:D$'+(PR.length+1)+')',tp>0,(x[1].rev-x[1].cost)/tp), x[1].cap]); });
    const pc = (O, lab, sg) => { const t = [[lab, 'الكود', 'رصيد افتتاحي', 'مصدر الافتتاحي', 'مدين', 'دائن', 'حركة الفترة', 'إقفال مستبعد', 'رصيد ختامي']]; acctMovement(D, O, sg).forEach(p => { const r = t.length + 1; t.push([p.name, String(p.code || ''), p.open, p.src, p.dr, p.cr, FM(sg > 0 ? 'E' + r + '-F' + r : 'F' + r + '-E' + r, p.move), p.excl, FM('C' + r + '+G' + r + '+H' + r, p.close)]); }); return t; };
    const wb = XLSX.utils.book_new(), add = (name, aoa, w, filt) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = w.map(x => ({ wch: x })); if (filt) ws['!autofilter'] = { ref: filt }; ws['!freeze'] = { xSplit: 0, ySplit: 1 }; XLSX.utils.book_append_sheet(wb, ws, name); };
    add('Dashboard', dash, [34, 18, 18, 18, 18]); add('IncomeStatement', inc, [14, 40, 18]); add('BalanceSheet', bs, [36, 18]); add('Projects', pj, [34, 16, 16, 16, 18, 22, 20], 'A1:G' + pj.length);
    add('Partners', pc(D.partners, 'الشريك', -1), [30, 10, 14, 34, 14, 14, 14, 14, 14]); add('Custodies', pc(D.custodies, 'حساب العهدة', 1), [30, 10, 14, 34, 14, 14, 14, 14, 14]);
    add('Data', data, [12, 10, 12, 34, 40, 26, 14, 14, 10, 14, 10, 14], 'A1:L' + last); add('ReviewNotes', [[T('التغطية: غير مؤكدة','Coverage: unverified')], [fullReviewNote()], [depHold()], [ageHold()], [cashHold()], [T('الأعمدة المصنفة حسب العرض ثابتة؛ أعد تصدير التقرير لو تغيّر المصدر.', 'Source classifications are fixed to match this report; re-export if source data changes.')]], [95]); try { partnerSheets(D).filter(x => x[0] !== 'PartnersDetail').forEach(x => add(x[0], x[1], x[2])); } catch (e) { } try { const O = ownerData(D), oa = [['ملخص لصاحب المال'], ['من', D.from, 'إلى', D.to], ['إعداد: أحمد المغازي ومحمد اللواتي'], CO() ? ['الشركة: ' + CO()] : [], []].concat(ownerLines(O, D).map(x => [String(x[0]).replace(/<[^>]*>/g, ''), String(x[1]).replace(/<[^>]*>/g, '')])); oa.push([], [ageHold()], ['العملاء', 'الرصيد من المصدر']); O.cli.forEach(x => oa.push([x.k,x.bal])); oa.push([], ['الموردون', 'الرصيد من المصدر']); O.sup.forEach(x => oa.push([x.k,x.bal])); oa.push([], ['حسابات المخزون', 'صافي حركة الفترة']); Object.keys(O.inv).forEach(k => oa.push([k, O.r2(O.inv[k])])); oa.push([], [cashHold()]); oa.push([], ['النوع', 'الحساب', 'الرصيد', 'الحالة', 'الشركةحظة']); if (O.U) O.U.rows.forEach(x => oa.push([x.type, x.acct, x.bal, x.st, x.nt])); add('OwnerSummary', oa, [34, 60, 18, 18, 50]); } catch (e) { }
    const cashRows=reportCashMovements(D);
    const cashStatus={verified:T('قيد افتتاحي','Opening entry'),partial:T('قيود قبل الفترة','Pre-period entries'),tb:T('ميزان مراجعة (افتتاحي)','Trial balance opening'),tbclose:T('ميزان مراجعة (ختامي مشتق)','Trial balance closing derived'),assumed0:T('افتراض صفر لعدم وجود مصدر','Assumed zero, no source')};
    add('CashMovements',[[T('حركة نقدية من القيود؛ ليست مطابقة مع كشف البنك','Cash movements from journals; not a bank reconciliation')],['من',D.from,'إلى',D.to],[cashHold()],[T('لو الافتتاحي غير مؤكد، صافي القيود قد يشمل قيودًا افتتاحية لم يصنفها المصدر. المدين والدائن قد يشملان تحويلات.','When opening is unverified, net postings can include unidentified openings. Gross debits and credits may include transfers.')],[],['الحساب','افتتاحي','صافي القيود المحمّلة داخل الفترة','ختامي بحسب الدفاتر','حالة الافتتاحي','مدين نقدية','دائن نقدية'],...cashRows.map(([k,o,m,c,b,dr,cr,src])=>[k,o,m,c,(cashStatus[b]||b)+' — '+(src||''),dr,cr]),...(cashRows.length?[]:[[T('لا توجد حسابات نقدية مؤكدة من المصدر','No verified cash accounts identified')]])],[54,19,29,21,39,18,18]);
    const trace=resultSourceRows(D);
    add('ResultSources',[[T('مساهمات القيود المحمّلة في صافي الربح المسجل؛ ليست مطابقة مع ميزان المراجعة','Loaded journal contributions to booked profit; not a trial balance reconciliation')],['من',D.from,'إلى',D.to],[],['رقم القيد','التاريخ','صافي الإيراد','صافي المصروف','الأثر على الربح'],...trace.list.map(r=>[r.no,r.date,C100(r.rev),C100(r.exp),C100(r.rev-r.exp)]),[T('الإجمالي','Total'),'',C100(trace.rev),C100(trace.exp),C100(trace.rev-trace.exp)]],[36,17,19,19,19]);
    if(D.adj){const q=D.adj;add('ClosingReconciliation',[[T('مطابقة قيد الإقفال؛ أرقام التقرير قبل الإقفال','Unconfirmed adjusted preview; booked figures are unchanged')],[T('قيد الإقفال منفصل للمطابقة ولا يصفّر قائمة الدخل الرئيسية','Do not rely on this preview before checking candidate journals')],[],['البند','مسجل بعد الإقفال','قبل الإقفال (أرقام التقرير)','أثر قيد الإقفال'],...[[T('الإيراد','Revenue'),q.bookedRev,q.rev],[T('المصروف','Expenses'),q.bookedExp,q.exp],[T('صافي النتيجة','Net result'),q.bookedNi,q.ni]].map(([label,booked,adj])=>[label,booked,adj,C100(Math.round((adj-booked)*100))]),[],['قيد الإقفال','التاريخ'],...q.entries.map(e=>[e.no,e.date])],[61,20,20,20]);}
    // navigation links between the sheets (internal links, no external address)
    [['A3', 'قائمة الدخل', 'IncomeStatement'], ['B3', 'حركة الحسابات', 'BalanceSheet'], ['C3', 'المشاريع', 'Projects'], ['D3', 'الشركاء', 'Partners'], ['E3', 'العهد', 'Custodies'], ['F3', 'البيانات', 'Data']].forEach(x => { wb.Sheets.Dashboard[x[0]] = { t: 's', v: '◀ ' + x[1], l: { Target: '#' + x[2] + '!A1', Tooltip: x[1] } }; });
    { const W = wb.Sheets.Dashboard; Object.keys(W).forEach(k => { const m = /^([A-Z]+)(\d+)$/.exec(k); if (!m || typeof W[k] !== 'object' || W[k].t !== 'n') return; const c = m[1], r = +m[2]; W[k].z = (r === 7 || (c === 'E' && r >= ccR[0] && r <= ccR[1]) || (c === 'C' && r >= acR[0] && r <= acR[1])) ? '0.0%' : '#,##0.00'; }); }
    const rg = (c, r) => 'Dashboard!$' + c + '$' + r[0] + ':$' + c + '$' + r[1], col = (c, r) => { const o = []; for (let i = r[0]; i <= r[1]; i++) { const v = dash[i - 1] && dash[i - 1][c]; o.push(v && typeof v === 'object' ? v.v : (v == null ? '' : v)); } return o; };
    const charts = [];
    if (mo.length) charts.push({ type: 'col', title: 'المصروفات الشهرية', name: 'المصروف', cat: rg('A', moR), val: rg('B', moR), cats: col(0, moR), vals: col(1, moR), anchor: [6, 2, 14, 19] });
    if (cc.length) charts.push({ type: 'bar', title: 'المصروف حسب مركز التكلفة', name: 'المصروف', cat: rg('A', ccR), val: rg('B', ccR), cats: col(0, ccR), vals: col(1, ccR), anchor: [6, 20, 14, 38] });
    if (ac.length) charts.push({ type: 'pie', title: 'توزيع المصروفات حسب الحساب', name: 'المصروف', cat: rg('A', acR), val: rg('B', acR), cats: col(0, acR), vals: col(1, acR), anchor: [15, 2, 23, 19] });
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' }; (window.__xlsave ? window.__xlsave(wb, 'comprehensive-report.xlsx', charts, {fitPrintWidth:true}) : XLSX.writeFile(wb, 'comprehensive-report.xlsx'));
  }
  function view() {
    const D = reportData(), block=scopeIssue(D);
    if (block) return '<div class="card">'+periodBar()+'<p role="alert">'+esc(block)+'</p></div>';
    if (!D) return '<div class="card"><h3>' + T('تقرير المصروفات', 'Expenses report') + '</h3><p>' + T('حمّل القيود ودليل الحسابات المعتمد.', 'Load the journals and verified chart.') + '</p></div>';
    return '<div class="card">'+periodBar()+'</div><div class="card" id="ex-body">'+report(D)+'</div>';
  }
  function bind() { bindPeriod(); }
  E.tabs.push(['full', '📘 التقرير الشامل']); E.views.full = viewFull; E.binds.full = bindFull;
  E.tabs.push(['expr', '🧾 تقرير المصروفات']); E.views.expr = view; E.binds.expr = bind;
  // ---- partner settlement / liquidation report (تصفية الشركاء)
  const SP = { v: 'acct', pct: {} };
  const spKey = n => String(n || '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').toLowerCase().replace(/(^|\s)(ال)?جاري(?=\s|$)|راس ?(?:ال)?مال|حساب|الشركاء|الشريك|شريك|partners?|current|capital|account|owner|مالك|[-:\/()]/g, ' ').replace(/\s+/g, ' ').trim(); // '' = generic account (رأس المال / جاري الشركاء) with no named owner
  const spIsCap = n => /رأس ?(?:ال)?مال|راس ?(?:ال)?مال|capital/i.test(String(n || ''));
  function settleData(D) {
    const PD = partnerData(D), r2 = PD.r2, F2 = fin(D), P = {}, ambiguous = [];
    const addRow = (k, x, isCap) => { const o = P[k] = P[k] || { k, name: k ? (String(x.p.name).replace(/(^|\s)(ال)?جاري(?=\s|$)|رأس ?(?:ال)?مال|راس ?(?:ال)?مال|capital|current/gi, '').replace(/\s+/g, ' ').trim() || k) : T('رأس المال (غير موزع على شريك)', 'Capital (not allocated to a partner)'), caps: [], curs: [], unalloc: !k };
      (isCap ? o.caps : o.curs).push(x); return o; };
    PD.rows.forEach(x => addRow(spKey(x.p.name), x, spIsCap(x.p.name)));
    // Capital accounts whose name carries no partner word (رأس المال - أحمد, رأس المال العام)
    // never reach partnerData, so settlement used to drop the capital entirely. Pull every
    // capital account from the loaded lines and give it to its named owner; a generic
    // capital account stays its own unallocated row instead of swallowing the profit share.
    { const known = new Set(PD.rows.map(x => x.k)), byEnt = {}, groups = {};
      (D.reportRows || (D.opnAll || []).concat(D.L || [])).forEach(l => { const ek = D.jkey ? D.jkey(l) : l.no; (byEnt[ek] = byEnt[ek] || []).push(l); });
      const inP = l => (!D.from || l.date >= D.from) && (!D.to || l.date <= D.to);
      (D.opnAll || []).concat(D.L || []).forEach(l => {
        if (!spIsCap(l.acct) || isCust(l)) return;
        const k = D.accountKey(l); if (known.has(k)) return;
        const g = groups[k] = groups[k] || { p: { name: l.acct, code: l.code, open: 0, close: 0 }, det: [], aCr: 0, aDr: 0, openDisp: 0 };
        const net = (l.cr || 0) - (l.dr || 0);
        if (!inP(l)) { g.p.open = r2(g.p.open + net); g.openDisp = g.p.open; }
        else {
          const es = byEnt[D.jkey ? D.jkey(l) : l.no] || [], opp = es.filter(q => !(String(q.code) === String(l.code) && q.acct === l.acct) && (net > 0 ? (q.dr || 0) > 0 : (q.cr || 0) > 0));
          const cashOpp = opp.filter(q => verifiedCash(q) || (/^1/.test(String(q.code || '')) && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(q.acct || '')));
          const oppT = opp.reduce((t, q) => t + (net > 0 ? q.dr : q.cr), 0), cashT = cashOpp.reduce((t, q) => t + (net > 0 ? q.dr : q.cr), 0);
          const cashAmt = oppT > 0.005 ? Math.abs(net) * cashT / oppT : 0;
          const ty = cashAmt > 0.005 && Math.abs(cashAmt - Math.abs(net)) < 0.01 ? (net > 0 ? 'dep' : 'wd') : 'other';
          if (net > 0) g.aCr = r2(g.aCr + cashAmt); else g.aDr = r2(g.aDr + cashAmt);
          g.det.push({ d: l.date, no: String(l.no || ''), en: String(l.es || '').trim(), ds: String(l.ds || '').trim(), dr: l.dr || 0, cr: l.cr || 0, ty, cp: opp.map(q => q.acct).join(' + '), why: 'حساب رأس مال: ' + (cashAmt > 0.005 ? 'الجزء النقدي منه ' + fmt(r2(cashAmt)) + ' مقابل بنك/نقدية.' : 'حركته مش نقدية (ترحيل/إثبات).'),
            splits: [{ ty, amt: net, cp: opp.map(q => (q.code ? q.code + ' - ' : '') + q.acct).join(' + ') }] });
        }
        g.p.close = r2(g.p.close + net);
      });
      Object.keys(groups).forEach(k => addRow(spKey(groups[k].p.name), groups[k], true));
    }
    // Merge a short name into the one longer name that contains it (رأس مال أحمد with
    // جاري الشريك أحمد محمد). If it fits two different partners it stays separate and is
    // flagged, never guessed into one of them.
    { const keys = Object.keys(P).filter(k => k), toks = k => k.split(' ').filter(Boolean);
      keys.slice().forEach(k => { if (!P[k]) return; const tk = toks(k);
        const supers = keys.filter(o => o !== k && P[o] && tk.every(t => toks(o).includes(t)) && toks(o).length > tk.length);
        if (supers.length === 1) { const dst = P[supers[0]]; dst.caps = dst.caps.concat(P[k].caps); dst.curs = dst.curs.concat(P[k].curs); delete P[k]; }
        else if (supers.length > 1) ambiguous.push(k);
      }); }
    const rows = Object.keys(P).map(k => P[k]);
    rows.forEach(o => { o.cap = r2(o.caps.reduce((t, x) => t + x.p.close, 0)); o.cur = r2(o.curs.reduce((t, x) => t + x.p.close, 0));
      o.dep = r2(o.caps.concat(o.curs).reduce((t, x) => t + (x.aCr || 0), 0)); o.wd = r2(o.caps.concat(o.curs).reduce((t, x) => t + (x.aDr || 0), 0));
      o.open = r2(o.caps.concat(o.curs).reduce((t, x) => t + (x.openDisp != null ? x.openDisp : x.p.open), 0)); });
    // Default profit % follows NAMED capital only; unallocated capital gets 0% until Ahmed
    // allocates it (or edits the %), so one generic account cannot take everyone's share.
    const named = rows.filter(o => !o.unalloc), capT = r2(named.reduce((t, o) => t + Math.max(o.cap, 0), 0)); let acc = 0;
    named.forEach((o, i) => { const def = capT > 0 ? r2(100 * Math.max(o.cap, 0) / capT) : r2(100 / (named.length || 1));
      o.defPct = i === named.length - 1 ? r2(100 - acc) : def; acc = r2(acc + def); });
    rows.forEach(o => { if (o.unalloc) o.defPct = 0; o.pct = SP.pct[o.k] != null ? SP.pct[o.k] : o.defPct; o.edited = SP.pct[o.k] != null; });
    const pctSum = r2(rows.reduce((t, o) => t + (+o.pct || 0), 0)), ni = r2(F2.ni);
    rows.forEach(o => { o.shareRaw = ni * (o.edited ? (+o.pct || 0) / 100 : o.unalloc ? 0 : capT > 0 ? Math.max(o.cap, 0) / capT : 1 / (named.length || 1)); o.share = r2(o.shareRaw); }); // exact capital fraction, not the rounded % shown
    if (Math.abs(pctSum - 100) < 0.005 && rows.length) { // shares must add back to the result to the cent
      let diff = Math.round((ni - rows.reduce((t, o) => t + o.share, 0)) * 100);
      const order = rows.slice().sort((a, b) => Math.abs((b.shareRaw - b.share) * 100) - Math.abs((a.shareRaw - a.share) * 100));
      for (let i = 0; diff !== 0 && i < order.length * 4; i++) { const o = order[i % order.length], step = diff > 0 ? 0.01 : -0.01; o.share = r2(o.share + step); diff += diff > 0 ? -1 : 1; }
    }
    rows.forEach(o => { o.claim = r2(o.cap + o.cur + o.share); });
    const tot = { cap: r2(rows.reduce((t, o) => t + o.cap, 0)), cur: r2(rows.reduce((t, o) => t + o.cur, 0)), dep: r2(rows.reduce((t, o) => t + o.dep, 0)), wd: r2(rows.reduce((t, o) => t + o.wd, 0)), share: r2(rows.reduce((t, o) => t + o.share, 0)), claim: r2(rows.reduce((t, o) => t + o.claim, 0)), pay: r2(rows.reduce((t, o) => t + Math.max(o.claim, 0), 0)), recv: r2(rows.reduce((t, o) => t + Math.max(-o.claim, 0), 0)) };
    const unallocCap = r2(rows.filter(o => o.unalloc).reduce((t, o) => t + o.cap, 0));
    // proposed entries (draft, never posted): clear every partner account to zero against cash/bank.
    // Unallocated capital is not paid to anyone until it is allocated to a named partner.
    const CASH = T('النقدية / البنك (اختر الحساب من دليلك)', 'Cash / bank (choose from your chart)'), PL = T('ملخص الأرباح والخسائر (اختر الحساب من دليلك)', 'Profit and loss summary (choose from your chart)');
    const alloc = []; if (Math.abs(ni) > 0.004 && Math.abs(pctSum - 100) < 0.005) { const ls = []; rows.forEach(o => { if (Math.abs(o.share) < 0.005) return; const a = (o.curs[0] || o.caps[0]); const nm = a ? a.p.name + ' (' + a.p.code + ')' : o.name; ls.push(o.share > 0 ? { acct: nm, dr: 0, cr: o.share } : { acct: nm, dr: -o.share, cr: 0 }); }); const sumCr = r2(ls.reduce((t, l) => t + l.cr, 0)), sumDr = r2(ls.reduce((t, l) => t + l.dr, 0)); if (sumDr > sumCr) ls.unshift({ acct: PL, dr: 0, cr: r2(sumDr - sumCr) }); else if (sumCr > sumDr) ls.unshift({ acct: PL, dr: r2(sumCr - sumDr), cr: 0 }); alloc.push({ title: T('قيد ١: توزيع ربح/خسارة الفترة على الشركاء', 'Entry 1: allocate period profit/loss to partners'), lines: ls }); }
    const clr = []; if (Math.abs(pctSum - 100) < 0.005) rows.forEach(o => { if (o.unalloc && !o.edited) return; const ls = []; let net = 0; o.caps.concat(o.curs).forEach((x, i) => { let b = x.p.close; if (o.curs.length ? (o.curs[0] === x) : (i === 0)) b = r2(b + o.share); if (Math.abs(b) < 0.005) return; ls.push(b > 0 ? { acct: x.p.name + ' (' + x.p.code + ')', dr: b, cr: 0 } : { acct: x.p.name + ' (' + x.p.code + ')', dr: 0, cr: -b }); net = r2(net + b); }); if (Math.abs(net) >= 0.005) ls.push(net > 0 ? { acct: CASH, dr: 0, cr: net } : { acct: CASH, dr: -net, cr: 0 }); if (ls.length) clr.push({ title: T('قيد تصفية: ', 'Settlement entry: ') + o.name + ' (' + (o.claim > 0.005 ? T('الشركة تدفع للشريك', 'company pays partner') : o.claim < -0.005 ? T('الشريك يسدد للشركة', 'partner pays company') : T('متسوّى', 'settled')) + ')', lines: ls }); });
    return { rows, tot, ni, pctSum, r2, PD, entries: alloc.concat(clr), F2, unallocCap, ambiguous };
  }
  window.__SETTLE = { data: () => settleData(data()) };
  const spStat = c => c > 0.005 ? T('الشركة تدفع للشريك', 'Company pays partner') : c < -0.005 ? T('الشريك يسدد للشركة', 'Partner pays company') : T('متسوّى', 'Settled');
  const spCol = c => c > 0.005 ? '#b45309' : c < -0.005 ? '#c2185b' : '#0b6e4f';
  function settleEntriesHtml(S) {
    if (Math.abs(S.pctSum - 100) >= 0.005) return '<p style="color:#c2185b;font-weight:700">' + T('نسب الأرباح مجموعها ' + S.pctSum + '% مش 100%، عدّلها الأول وبعدها تظهر القيود المقترحة.', 'Profit shares total ' + S.pctSum + '%, not 100%. Fix them to see the entries.') + '</p>';
    if (!S.entries.length) return '<p style="font-size:13px">' + T('كل الحسابات متسوّية، مفيش قيود مقترحة.', 'Everything is settled, no entries proposed.') + '</p>';
    return S.entries.map(e => { const d = S.r2(e.lines.reduce((t, l) => t + l.dr, 0)), c = S.r2(e.lines.reduce((t, l) => t + l.cr, 0)); return '<div style="margin:8px 0;page-break-inside:avoid"><b>' + esc(e.title) + '</b>' + tbl([T('الحساب', 'Account'), T('مدين', 'Debit'), T('دائن', 'Credit')], e.lines.map(l => [esc(l.acct), l.dr ? fmt(l.dr) : '', l.cr ? fmt(l.cr) : '']).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(d) + '</b>', '<b>' + fmt(c) + '</b>']])) + '</div>'; }).join('') + '<div style="font-size:11.5px;color:#555">' + T('مسودة مقترحة بالريال، لا يتم ترحيلها لأي برنامج. اختر حساب النقدية/البنك من دليلك قبل أي ترحيل.', 'Proposed drafts in SAR; nothing is posted anywhere. Choose the cash/bank account before any posting.') + '</div>';
  }
  function settleReport(D, acct) {
    const S = settleData(D), tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>';
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('تصفية الشركاء: ', 'Partner settlement: ') + (acct ? T('تفصيل المحاسب', 'accountant detail') : T('ملخص لصاحب المال', 'owner summary')) + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    if (!S.rows.length) return h + '<p style="font-size:13px;color:#555">' + T('مفيش حسابات شركاء ظاهرة في القيود (اسم الحساب لازم يحتوي شريك/شركاء/مالك، ورأس المال يحتوي رأس المال).', 'No partner accounts found.') + '</p>' + foot() + '</div>';
    const ok = Math.abs(S.pctSum - 100) < 0.005;
    if (Math.abs(S.unallocCap || 0) > 0.005) h += '<div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px 10px;margin:6px 0;font-size:12.5px;line-height:1.9"><b>' + T('تنبيه: رأس مال غير موزع على شريك بمبلغ ' + fmt(S.unallocCap) + '. ', 'Unallocated capital: ' + fmt(S.unallocCap) + '. ') + '</b>' + T('ظهر في كشف التصفية كسطر مستقل بنسبته صفر من الربح، ومش داخل في قيود التصفية المقترحة، لحد ما يتوزع على الشركاء من عقد الشراكة أو تعدّل نسبته بنفسك. لو الحساب ده أب لحسابات رأس مال الشركاء الفرعية ففيه ازدواج محتمل: راجع دليل الحسابات قبل الاعتماد.', 'Shown as its own line at 0% profit share and excluded from the proposed entries until allocated. If it is a parent of the partners capital sub-accounts there may be double counting.') + '</div>';
    if (S.ambiguous && S.ambiguous.length) h += '<div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:8px 10px;margin:6px 0;font-size:12.5px;line-height:1.9"><b>' + T('تنبيه: اسم شريك مختصر ينطبق على أكثر من شريك (' + S.ambiguous.map(esc).join('، ') + ') ففضل سطر مستقل وماتدمجش مع حد. راجع أسماء الحسابات.', 'Ambiguous short partner name kept separate.') + '</b></div>';
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('ربح / خسارة الفترة', 'Period result'), fmt(S.ni), S.ni >= 0 ? '#0b6e4f' : '#c2185b') + card(T('إجمالي مستحقات الشركاء', 'Total partner claims'), fmt(S.tot.claim), '#1f77b4') + card(T('تدفعه الشركة للشركاء', 'Company pays'), fmt(S.tot.pay), '#b45309') + card(T('يسدده الشركاء للشركة', 'Partners repay'), fmt(S.tot.recv), '#c2185b') + '</div>';
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13.5px;line-height:2;margin:8px 0"><b>' + T('الخلاصة بالكلام العادي:', 'In plain words:') + '</b><ul style="margin:4px 0;padding-inline-start:20px">' + S.rows.map(o => '<li><b>' + esc(o.name) + ':</b> ' + T('رأس المال ' + fmt(o.cap) + '، الجاري ' + fmt(o.cur) + '، نصيبه من ' + (S.ni >= 0 ? 'الربح ' : 'الخسارة ') + fmt(o.share) + ' ← إجمالي ' + fmt(o.claim) + ' (' + spStat(o.claim) + ')', 'Capital ' + fmt(o.cap) + ', current ' + fmt(o.cur) + ', share ' + fmt(o.share) + ' = ' + fmt(o.claim)) + '</li>').join('') + '</ul></div>';
    h += '<h2 style="color:#14285a;margin:14px 0 4px">★ ' + T('كشف التصفية', 'Settlement statement') + '</h2>' + (ok ? '' : '<p style="color:#c2185b;font-weight:700">' + T('نسب الأرباح مجموعها ' + S.pctSum + '% مش 100%.', 'Shares total ' + S.pctSum + '%, not 100%.') + '</p>');
    const body = S.rows.map(o => [esc(o.name), ddL(fmt(o.cap), o.name + ': ' + T('رأس المال', 'capital'), lr([].concat.apply([], o.caps.map(x => x.det.map(d => Object.assign({}, d, { en: (d.en || d.ds || '') })))), d => d.cr - d.dr), Math.round((o.cap - o.caps.reduce((t, x) => t + (x.openDisp != null ? x.openDisp : x.p.open), 0)) * 100) / 100, 'رصيد رأس المال ' + fmt(o.cap) + ' = الافتتاحي + حركة الفترة (الجدول).'), ddL(fmt(o.cur), o.name + ': ' + T('الجاري (ختامي)', 'current'), lr([].concat.apply([], o.curs.map(x => x.det)), d => d.cr - d.dr), Math.round((o.cur - o.curs.reduce((t, x) => t + (x.openDisp != null ? x.openDisp : x.p.open), 0)) * 100) / 100, 'الجاري الختامي ' + fmt(o.cur) + ' = الافتتاحي + حركة الفترة (الجدول).'), ddL(fmt(o.dep), o.name + ': ' + T('أضاف (إيداع نقدي) — القيود المكونة للمبلغ', 'cash in entries'), lr([].concat.apply([], o.caps.concat(o.curs).map(x => splitRows(x, ['dep']))), d => d.cr), o.dep), ddL(fmt(o.wd), o.name + ': ' + T('سحب (سحب نقدي) — القيود المكونة للمبلغ', 'cash out entries'), lr([].concat.apply([], o.caps.concat(o.curs).map(x => splitRows(x, ['wd']))), d => d.dr), o.wd), '<span class="sp-pc">' + (+o.pct) + '%</span>' + (o.edited ? '' : ' <small>' + T('(تقديري، على رأس المال)', '(estimate, by capital)') + '</small>'), fmt(o.share), '<b>' + fmt(o.claim) + '</b>', '<b style="color:' + spCol(o.claim) + '">' + spStat(o.claim) + '</b>']);
    body.push(['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(S.tot.cap) + '</b>', '<b>' + fmt(S.tot.cur) + '</b>', '<b>' + fmt(S.tot.dep) + '</b>', '<b>' + fmt(S.tot.wd) + '</b>', '<b>' + S.pctSum + '%</b>', '<b>' + fmt(S.tot.share) + '</b>', '<b>' + fmt(S.tot.claim) + '</b>', '']);
    h += tw([T('الشريك', 'Partner'), T('رأس المال', 'Capital'), T('الجاري (ختامي)', 'Current acct'), T('أضاف (إيداع نقدي)', 'Cash in'), T('سحب (سحب نقدي)', 'Cash out'), T('نسبة الربح', 'Profit %'), T('نصيبه من الربح/الخسارة', 'Profit/loss share'), T('إجمالي المستحق', 'Total claim'), T('المطلوب', 'Action')], body);
    h += '<div style="font-size:12px;color:#555;line-height:1.8;margin:6px 0">' + T('إجمالي المستحق = رأس المال + رصيد الجاري + نصيب الربح (أو - الخسارة). الموجب تدفعه الشركة للشريك والسالب يسدده الشريك للشركة. نصيب الربح هنا محاكاة تقديرية غير معتمدة: النسب الافتراضية على قدر رأس المال (أو بالتساوي لو مفيش رأس مال ظاهر) والنسب المعتمدة بتيجي من عقد الشراكة وقرار التوزيع، عدّلها من خانات النسب. رأس المال حق ملكية ومش بالضرورة واجب السداد فورًا، فـ"إجمالي المستحق" هو أرصدة الحسابات + نصيب الربح، وليس صافي أصول التصفية الفعلي. لو الربح اتوزع فعلًا في دفاترك على جاري الشركاء فنصيب الربح هنا هيتكرر، راجع قبل الاعتماد.', 'Total claim = capital + current account + profit share. Default shares follow capital (equal if none) and are an assumption: edit them.') + '</div>';
    h += stmtSection(D);
    if (!acct) return h + foot() + '</div>';
    h += '<h3 style="color:#14285a;margin:12px 0 4px">' + T('تسوية الأرقام', 'Tie-out') + '</h3>' + tw([T('البند', 'Item'), T('المبلغ', 'Amount')], [[T('رأس المال + الجاري (ختامي)', 'Capital + current'), fmt(S.r2(S.tot.cap + S.tot.cur))], [T('+ ربح/خسارة الفترة الموزّع', '+ allocated result'), fmt(S.tot.share)], [T('= إجمالي المستحقات', '= total claims'), fmt(S.tot.claim)], [T('فرق التسوية (المفروض صفر لما النسب 100%)', 'Check (zero when shares are 100%)'), fmt(S.r2(S.tot.claim - S.tot.cap - S.tot.cur - S.ni))], [T('الصافي النقدي (تدفع - تستلم)', 'Net cash (pay - receive)'), fmt(S.r2(S.tot.pay - S.tot.recv))]]);
    { let cash = 0; (D.L || []).forEach(l => { if (/^1/.test(String(l.code || '')) && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(l.acct || '') && !isPartner(l) && !isCust(l) && (!D.to || String(l.date) <= D.to)) cash += (l.dr || 0) - (l.cr || 0); }); cash = S.r2(cash); const li = S.r2(S.F2.li.t), av = S.r2(cash - li), need = S.r2(S.tot.pay - S.tot.recv), gap = S.r2(av - need);
      h += '<h3 style="color:#14285a;margin:12px 0 4px">' + T('اختبار القدرة على السداد قبل التصفية', 'Liquidity test before settlement') + '</h3>' + tw([T('البند', 'Item'), T('المبلغ', 'Amount')], [[T('النقدية والبنوك (من القيود المحمّلة)', 'Cash and bank'), fmt(cash)], [T('- الالتزامات لغير الشركاء (تُسدد قبل الشركاء)', '- Liabilities to others'), fmt(li)], [T('= المتاح للشركاء قبل بيع أي أصل', '= available to partners'), '<b>' + fmt(av) + '</b>'], [T('الصافي المستحق للشركاء (تدفع - تستلم)', 'Net owed to partners'), fmt(need)], ['<b>' + (gap >= 0 ? T('فائض بعد السداد', 'Surplus') : T('عجز: الأصول غير النقدية لازم تتباع أو الشركاء يسددوا', 'Shortfall')) + '</b>', '<b style="color:' + (gap >= 0 ? '#0b6e4f' : '#c2185b') + '">' + fmt(gap) + '</b>']]) + '<div style="font-size:11.5px;color:#555">' + T('ده اختبار سيولة نقدية فورية بس، مش حكم على إمكانية التصفية: مش داخل فيه الذمم القابلة للتحصيل ولا المخزون ولا بيع الأصول ولا مصروفات التصفية ولا الزكاة والضريبة. الأرقام من قيود الفترة المحمّلة فقط (من غير أرصدة افتتاحية لو مش محمّلة) فالنقدية قد تكون ناقصة. التصفية الفعلية: تحصيل وبيع الأصول، سداد الدائنين، ثم الشركاء. مراجعة محاسب قانوني مطلوبة.', 'Loaded-period figures only; opening balances may be missing.') + '</div>'; }
    h += '<h3 style="color:#14285a;margin:12px 0 4px">' + T('حسابات كل شريك', 'Accounts per partner') + '</h3>' + tw([T('الشريك', 'Partner'), T('الحساب', 'Account'), T('النوع', 'Type'), T('افتتاحي', 'Opening'), T('أضاف (إيداع نقدي)', 'Cash in'), T('سحب (سحب نقدي)', 'Cash out'), T('ختامي', 'Closing')], S.rows.reduce((a, o) => a.concat(o.caps.map(x => [esc(o.name), esc(x.p.name + ' (' + x.p.code + ')'), T('رأس مال', 'Capital'), fmt(x.openDisp != null ? x.openDisp : x.p.open), fmt(x.aCr), fmt(x.aDr), fmt(x.p.close)]), o.curs.map(x => [esc(o.name), esc(x.p.name + ' (' + x.p.code + ')'), T('جاري', 'Current'), fmt(x.openDisp != null ? x.openDisp : x.p.open), fmt(x.aCr), fmt(x.aDr), fmt(x.p.close)])), []));
    S.rows.forEach(o => o.curs.concat(o.caps).forEach(x => { const R = S.PD.rows.find(r => r.p === x.p); if (!R) return; h += '<details style="margin:6px 0;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px"><summary style="cursor:pointer;font-weight:700;color:#14285a">' + esc(o.name) + ' | ' + esc(x.p.name) + ' | ' + T('ختامي ', 'Closing ') + fmt(x.p.close) + '</summary>' + tw([T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('اسم القيد', 'Entry name'), T('بيان السطر', 'Line text'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الرصيد', 'Balance')], [['', '', '<b>' + T('رصيد افتتاحي', 'Opening') + '</b>', '', '', '', '<b>' + fmt(x.p.open) + '</b>']].concat(R.det.map(d => [esc(d.d), esc(d.no), esc(d.en || '-'), esc(d.ds || '-'), d.dr ? fmt(d.dr) : '', d.cr ? fmt(d.cr) : '', fmt(d.bal)]))) + '</details>'; }));
    h += '<h2 style="color:#14285a;margin:14px 0 4px">★ ' + T('قيود التصفية المقترحة (مسودة)', 'Proposed settlement entries (draft)') + '</h2>' + settleEntriesHtml(S);
    return h + foot() + '</div>';
  }
  function settleSheets(D) {
    const S = settleData(D), hd = t => [[t], ['من', D.from, 'إلى', D.to], ['إعداد: أحمد المغازي ومحمد اللواتي'], CO() ? ['الشركة: ' + CO()] : [], []];
    const a = hd('تصفية الشركاء: كشف التصفية'); a.push(['الشريك', 'رأس المال', 'الجاري (ختامي)', 'أضاف (إيداع نقدي)', 'سحب (سحب نقدي)', 'نسبة الربح %', 'نصيبه من الربح/الخسارة', 'إجمالي المستحق', 'المطلوب']);
    S.rows.forEach(o => a.push([o.name, o.cap, o.cur, o.dep, o.wd, +o.pct, o.share, o.claim, o.claim > 0.005 ? 'الشركة تدفع للشريك' : o.claim < -0.005 ? 'الشريك يسدد للشركة' : 'متسوّى']));
    a.push(['الإجمالي', S.tot.cap, S.tot.cur, S.tot.dep, S.tot.wd, S.pctSum, S.tot.share, S.tot.claim, '']); a.push([], ['ربح/خسارة الفترة', S.ni], ['تدفعه الشركة', S.tot.pay], ['يسدده الشركاء', S.tot.recv]);
    const b = hd('تصفية الشركاء: الحسابات'); b.push(['الشريك', 'الحساب', 'الكود', 'النوع', 'افتتاحي', 'دائن (إيداع)', 'مدين (سحب)', 'ختامي']); S.rows.forEach(o => o.caps.concat(o.curs).forEach(x => b.push([o.name, x.p.name, String(x.p.code), spIsCap(x.p.name) ? 'رأس مال' : 'جاري', (x.openDisp != null ? x.openDisp : x.p.open), x.aCr, x.aDr, x.p.close])));
    const c = hd('تصفية الشركاء: قيود مقترحة (مسودة، لا ترحيل)'); c.push(['القيد', 'الحساب', 'مدين', 'دائن']); S.entries.forEach(e => { e.lines.forEach(l => c.push([e.title, l.acct, l.dr || '', l.cr || ''])); c.push([]); });
    return [['SettleStatement', a, [26, 16, 16, 16, 16, 12, 20, 18, 24]], ['SettleAccounts', b, [26, 36, 12, 12, 14, 14, 14, 14]], ['SettleEntries', c, [48, 46, 16, 16]]];
  }
  function viewSettle() {
    const D = data(); if (!D) return '<div class="card"><h3>' + T('🤝 تصفية الشركاء', '🤝 Partner settlement') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file first.') + '</p></div>';
    const S = settleData(D);
    const inp = S.rows.length ? '<div class="row" style="margin-top:8px;font-size:13px"><b>' + T('نسب الأرباح %:', 'Profit shares %:') + '</b> ' + S.rows.map(o => esc(o.name) + ' <input type="number" step="0.01" class="sp-pct" data-k="' + esc(o.k) + '" value="' + (+o.pct) + '" style="width:80px">').join(' &nbsp; ') + ' <button class="btn" id="sp-def">' + T('رجّع الافتراضي', 'Reset') + '</button></div>' : '';
    return '<div class="card">' + periodBar() + '<div class="row"><button class="btn" id="sp-o" style="' + (SP.v === 'owner' ? 'background:#ff7f0e' : '') + '">👤 ' + T('ملخص لصاحب المال', 'Owner summary') + '</button> <button class="btn" id="sp-a" style="' + (SP.v === 'acct' ? 'background:#ff7f0e' : '') + '">🧮 ' + T('تفصيل المحاسب', 'Accountant detail') + '</button> <button class="btn" id="sp-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="sp-xl">⬇ Excel</button> ' + photoBtn() + '</div>' + inp + '</div><div class="card" id="ex-body">' + settleReport(D, SP.v === 'acct') + '</div>';
  }
  function bindSettle() {
    bindPhoto(); bindPeriod();
    const g = id => document.getElementById(id);
    if (g('sp-o')) g('sp-o').onclick = () => { SP.v = 'owner'; window.__render(); }; if (g('sp-a')) g('sp-a').onclick = () => { SP.v = 'acct'; window.__render(); };
    if (g('sp-def')) g('sp-def').onclick = () => { SP.pct = {}; window.__render(); };
    document.querySelectorAll('.sp-pct').forEach(i => { i.onchange = () => { const v = parseFloat(i.value); SP.pct[i.getAttribute('data-k')] = isFinite(v) ? v : 0; window.__render(); }; });
    if (g('sp-pdf')) g('sp-pdf').onclick = () => { const D = data(); if (D) printNow(settleReport(D, true)); };
    if (g('sp-xl')) g('sp-xl').onclick = () => { const D = data(); if (D) H().download(settleSheets(D), 'partner-settlement.xlsx'); };
  }
  E.tabs.push(['settle', '🤝 تصفية الشركاء']); E.views.settle = viewSettle; E.binds.settle = bindSettle;

  // ---- review / exceptions report: suspected repeated lines
  const nn = x => String(x == null ? '' : x).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[\u0622\u0623\u0625]/g, '\u0627').replace(/\s+/g, ' ').trim().toLowerCase();
  const dayN = d => Date.parse(d + 'T00:00:00Z') / 86400000;
  function dupGroups(L) {
    L = L.filter(nz);
    // reversal pairs: same account, same amount, opposite side, tied by the SAME non-empty reference, or (within 31 days) by the same entry or the same non-empty narration. Closest date wins.
    const rev = new Set(), side = {};
    L.forEach((l, i) => { const a = l.drc > 0 ? l.drc : l.crc, k = l.code + '|' + a + '|' + (l.drc > 0 ? 'd' : 'c'); (side[k] = side[k] || []).push(i); });
    Object.keys(side).filter(k => /\|d$/.test(k)).forEach(k => { const ck = k.replace(/d$/, 'c'); (side[ck] || []).forEach(j => { if (rev.has(j)) return; const c = L[j]; let best = -1, bd = 1e9;
      side[k].forEach(i => { if (rev.has(i)) return; const d = L[i], gap = Math.abs(dayN(d.date) - dayN(c.date)); const tie = (d.src && d.src === c.src) || (gap <= 31 && (d.ek === c.ek || (nn(d.ds) && nn(d.ds) === nn(c.ds)))); if (tie && gap < bd) { bd = gap; best = i; } });
      if (best >= 0) { rev.add(best); rev.add(j); } }); });
    const lv = [
      ['A', T('سطر مكرر داخل نفس القيد', 'Line repeated inside the same entry'), l => [l.ek, l.date, l.code, nn(l.ds), l.cc, l.src, l.drc, l.crc].join('|')],
      ['B', T('نفس الحساب والتاريخ والبيان والمبلغ ومركز التكلفة والمرجع في قيود مختلفة', 'Same account, date, narration, amount, cost center and reference in different entries'), l => [l.date, l.code, nn(l.ds), l.cc, l.src, l.drc, l.crc].join('|')],
      ['C', T('نفس الحساب والتاريخ والمبلغ ومركز التكلفة والمرجع (بيان مختلف) في قيود مختلفة', 'Same account, date, amount, cost center and reference (different narration) in different entries'), l => [l.date, l.code, l.cc, l.src, l.drc, l.crc].join('|')]
    ], out = [];
    const doneB = new Set();
    lv.forEach(([k, lab, key]) => {
      const G = {}; L.forEach((l, i) => { if (rev.has(i) || (k === 'C' && doneB.has(i))) return; (G[key(l)] = G[key(l)] || []).push(i); });
      Object.keys(G).forEach(g => { const ix = G[g]; if (ix.length < 2) return; if (k !== 'A' && new Set(ix.map(i => L[i].ek)).size < 2) return; const f = L[ix[0]], debit = f.drc > 0, amt = (debit ? f.drc : f.crc) / 100, low = k === 'C' && ix.every(i => !L[i].src); if (k === 'B') ix.forEach(i => doneB.add(i)); out.push({ k, lab, low, lines: ix.map(i => L[i]), n: ix.length, date: f.date, acct: f.code + ' - ' + f.acct, ds: (low ? T('⚠ ثقة منخفضة (لا مرجع): ', 'Low confidence (no reference): ') : '') + f.ds, amt, side: debit ? T('مدين', 'Debit') : T('دائن', 'Credit'), debit, stake: Math.round(amt * 100 * (ix.length - 1)) / 100 }); });
    });
    out.sort((a, b) => (a.k > b.k ? 1 : a.k < b.k ? -1 : b.stake - a.stake)); out.rev = rev.size; return out;
  }
  // headline totals count each file line once, so a line caught by A, B and C is not added three times
  function dupTotals(G) {
    const seen = new Set(); let dr = 0, cr = 0;
    G.forEach(g => { const nw = g.lines.filter(l => !seen.has(l.id)); if (!nw.length) return; const any = nw.length < g.lines.length, st = Math.round(g.amt * 100 * (any ? nw.length : nw.length - 1)) / 100; if (g.debit) dr += st; else cr += st; nw.forEach(l => seen.add(l.id)); });
    return { dr: Math.round(dr * 100) / 100, cr: Math.round(cr * 100) / 100, lines: seen.size };
  }
  // ---- fixed assets and depreciation checks (suggestions only; nothing is posted)
  const ASSETW = /سيار|مركب|معدات|آلات|اجهز|أجهز|حاسب|كمبيوتر|لابتوب|اثاث|أثاث|عقار|مبنى|مباني|اراضي|أراضي|تليفون|تلفون|هاتف|جوال|طابع|تحت التنفيذ|رأسمال|راسمال|vehicle|\bcar\b|equipment|machin|furniture|computer|laptop|building|mobile|phone|printer|under construction|\bwip\b|capital asset/i;
  const RUNW = /صيانة|صيانه|اصلاح|إصلاح|قطع|وقود|بنزين|تأمين|تامين|ايجار|إيجار|رخصة|استمارة|غسيل|تأجير|مكالمات|شحن رصيد|فاتورة (تليفون|هاتف|جوال)|maintenance|repair|fuel|insurance|rent|licen|spare|phone bill/i;
  // asset-expensed flags need real purchase evidence, never operating accounts:
  // salaries/wages/COGS/materials/subscriptions/transport/fees are never assets,
  // and a bare asset word in narration of such accounts must not flag.
  const OPERW = /رواتب|أجور|اجور|تكلفة المبيعات|تكلفة مواد|مواد وخامات|مواد خام|اشتراك|نقل وتجهيز|نقل مواد|مصاريف نقل|أتعاب|اتعاب|تأمينات اجتماعية|تامينات|بدل|مكافأة|مكافات|سفر|إيجار|ايجار|كهرباء|مياه|اتصالات|بنزين|وقود|صيانة|دعاية|تسويق|عمولة|عمولات|فوائد|رسوم|غرامة|زكاة|ضريبة|salary|salaries|wage|payroll|cost of sales|cogs|subscription|transport|freight|professional fees/i;
  const BUYW = /(شراء|اشتراء|اقتناء|توريد وتركيب|purchase|bought|acquisition)/i;
  const ASSETNOUN = /(سيارة|سيارات|مركبة|معدات|آلات|أجهزة|اجهزة|حاسب آلي|كمبيوتر|لابتوب|أثاث|اثاث|عقار|مبنى|طابعة|هاتف|جوال|تليفون|أصل ثابت|اصل ثابت|أصول ثابتة|vehicle|equipment|machinery|furniture|computer|laptop|printer|fixed asset)/i;
  function assetEvidence(l) { // returns keyword evidence or ''
    if (OPERW.test(l.acct)) return '';
    const ds = String(l.ds || ''), t = l.acct + ' ' + ds;
    if (RUNW.test(t)) return '';
    const m = ds.match(ASSETNOUN);
    if (m && (BUYW.test(ds) || !OPERW.test(ds))) return m[1];
    const ma = String(l.acct).match(ASSETNOUN);
    if (ma && BUYW.test(ds)) return ma[1];
    return '';
  }
  const isAcc = l => /مجمع|accumulated/i.test(l.acct) && /إهلاك|اهلاك|استهلاك|deprec/i.test(l.acct);
  const isDepE = l => !isAcc(l) && /إهلاك|اهلاك|استهلاك|deprec|amortiz/i.test(l.acct) && !/^[1-3]/.test(l.code);
  let FXP = { ds: null, v: '' };
  function fixPfx() { try { const ds = (window.__H.S.ds || []).find(d => d.headers.includes('كود الحساب') && d.headers.includes('اسم الحساب') && !d.headers.includes('مدين') && !d.headers.includes('دائن') && d.rows.length > 3); if (!ds) return ''; if (FXP.ds === ds) return FXP.v; const ic = ds.headers.indexOf('كود الحساب'), inm = ds.headers.indexOf('اسم الحساب'), codes = ds.rows.map(r => String(r[ic]).trim()).filter(Boolean), cand = ds.rows.map(r => [String(r[ic]).trim(), String(r[inm]).trim()]).filter(a => a[0] && /^(ال)?أصول ثابتة$|^(ال)?اصول ثابتة$|الأصول الثابتة|الاصول الثابتة|fixed assets|property.*equipment/i.test(a[1]) && !/مجمع|إهلاك|اهلاك/.test(a[1]) && codes.some(c => c !== a[0] && c.startsWith(a[0]))).sort((a, b) => a[0].length - b[0].length); FXP = { ds, v: cand.length ? cand[0][0] : '' }; return FXP.v; } catch (e) { return ''; } }
  const isPartyAcc = l => /^12041/.test(l.code) || /^2211/.test(l.code) || (typeof stP === 'function' && ((stP('pc') && String(l.code).startsWith(stP('pc'))) || (stP('ps') && String(l.code).startsWith(stP('ps')))));
  const isFix = l => /^1/.test(l.code) && !isAcc(l) && !isCust(l) && !isPartner(l) && !isPartyAcc(l) && ((fixPfx() && String(l.code).startsWith(fixPfx())) || /أصول ثابتة|اصول ثابتة|أصل ثابت|اصل ثابت|بنود رأسمالية|بنود راسمالية|أعمال تحت التنفيذ|اعمال تحت التنفيذ|fixed asset|capital asset/i.test(l.acct) || (ASSETW.test(l.acct) && !/بنك|نقد|صندوق|عملاء|مخزون|ضريب/i.test(l.acct)));
  const lifeOf = n => /اراضي|أراضي|تحت التنفيذ|land|under construction|\bwip\b/i.test(n) ? 0 : /سيار|مركب|vehicle|car|تليفون|تلفون|هاتف|جوال|mobile|phone/i.test(n) ? 5 : /حاسب|كمبيوتر|لابتوب|طابع|printer|computer|laptop|server|سيرفر/i.test(n) ? 4 : /مباني|مبنى|عقار|building/i.test(n) ? 33 : 10; // equip/furniture/other = 10, matching DPCLS
  // depreciation engine shared by the check section and monthly follow-up:
  // expected charge per asset item (straight line, purchase month full, capped at cost,
  // capitalisation limit honoured) and recorded depreciation allocated to the RIGHT asset
  // by keyword group (phone entries never land on the car), unmatched stays unmatched.
  const DEPG = [['wip', /تحت التنفيذ|under construction|\bwip\b/i], ['land', /اراضي|أراضي|\bland\b/i], ['phone', /تليفون|تلفون|هاتف|جوال|mobile|phone/i], ['car', /سيار|مركب|vehicle|\bcar\b|truck|شاحن/i], ['printer', /طابع|طباع|printer/i], ['computer', /حاسب|كمبيوتر|لابتوب|computer|laptop|server|سيرفر/i], ['furniture', /اثاث|أثاث|furniture|ديكور|تجهيز/i], ['building', /مباني|مبنى|عقار|building/i], ['equipment', /معدات|آلات|اجهز|أجهز|تكييف|مكيف|equipment|machin|device/i]];
  const depGroup = t => { const g = DEPG.find(x => x[1].test(String(t || ''))); return g ? g[0] : ''; };
  const depMi = d => { const p = String(d).slice(0, 7).split('-'); return (+p[0]) * 12 + (+p[1]) - 1; };
  // ---- disposal + accumulated-balance engine shared by depCalc/dpData/fuData ----
  // A credit on a fixed-asset account removes that much cost (sale/disposal/scrap/return):
  // the removed portion stops depreciating, its accumulated depreciation leaves with it,
  // and the entry's proceeds vs net book value give the gain/loss on disposal.
  const isOpenTxt = l => /الرصيد الافتتاحي|قيد افتتاحي|رصيد أول المدة|opening balance|opening entry/i.test(String(l.es || '') + ' ' + String(l.ds || ''));
  const gainLossOf = l => /أرباح.*(بيع|استبعاد)|خسائر.*(بيع|استبعاد)|ربح بيع|خسارة بيع|gain on (sale|disposal)|loss on (sale|disposal)/i.test(String(l.acct || ''));
  const entryGroups = A => { const by = {}; (A || []).forEach(l => { const k = l.ek || ((l.no || ('r' + l.row)) + '|' + l.date); (by[k] = by[k] || []).push(l); }); return by; };
  function disposalEvents(A, to) {
    const by = entryGroups(A), out = [];
    (A || []).forEach(l => { if (!isFix(l) || l.date > to) return; const n = (l.dr || 0) - (l.cr || 0); if (n > -0.004) return;
      const es = by[l.ek || ((l.no || ('r' + l.row)) + '|' + l.date)] || [l];
      const accRemoved = es.filter(isAcc).reduce((t, q) => t + Math.max(0, (q.dr || 0) - (q.cr || 0)), 0);
      const gainBooked = es.filter(gainLossOf).reduce((t, q) => t + (q.cr || 0) - (q.dr || 0), 0);
      const proceeds = es.filter(q => q !== l && !isFix(q) && !isAcc(q) && !gainLossOf(q) && ((q.dr || 0) - (q.cr || 0)) > 0.004 && (/^1/.test(String(q.code || '')) || /^2/.test(String(q.code || '')) || isPartner(q) || isCust(q))).reduce((t, q) => t + (q.dr || 0) - (q.cr || 0), 0);
      const txt = es.map(q => String(q.es || '') + ' ' + String(q.ds || '')).join(' ');
      out.push({ date: l.date, no: String(l.no || ''), code: l.code, acct: l.acct, key: l.code + ' - ' + l.acct, cost: -n, accRemoved, proceeds, gainBooked,
        hasGainLine: es.some(gainLossOf), kind: /بيع|استبعاد|تخريد|شطب|sale|dispos|scrap/i.test(txt) || accRemoved > 0.004 || es.some(gainLossOf) ? 'disposal' : 'costReduction', matched: 0, allocs: [] });
    });
    return out.sort((a, b) => a.date < b.date ? -1 : 1);
  }
  function matchDisposals(items, events, keyOf) {
    items.forEach(it => { it.costOrig = it.cost; it.remainCost = it.cost; it.dispEvents = []; });
    const sorted = items.slice().sort((a, b) => a.date < b.date ? -1 : 1);
    events.forEach((ev, evIx) => { ev.id = evIx; let left = ev.cost;
      const cand = sorted.filter(it => keyOf(it) === ev.key && it.date <= ev.date && it.remainCost > 0.004)
        .sort((a, b) => (Math.abs(b.remainCost - left) < 0.01) - (Math.abs(a.remainCost - left) < 0.01));
      cand.forEach(it => { if (left <= 0.004) return; const alloc = Math.min(it.remainCost, left);
        it.remainCost = Math.round((it.remainCost - alloc) * 100) / 100; left = Math.round((left - alloc) * 100) / 100;
        const rec = { date: ev.date, no: ev.no, cost: alloc, evId: ev.id }; it.dispEvents.push(rec); ev.allocs.push({ item: it, cost: alloc }); ev.matched += alloc; });
      ev.unmatched = Math.round(left * 100) / 100;
    });
    return events;
  }
  // Straight-line figures for one item after disposals. Depreciation runs from the start
  // month; a disposed portion earns depreciation up to the month before disposal (the
  // disposal month itself only when disposal is at month end, day >= 28), never after.
  function depItemCalc(it, m0, m1, from) {
    const life = it.life || 0, on = it.depOn && life > 0, sm = depMi(it.start || it.date);
    const lastDepM = d => depMi(d) - (+String(d).slice(8, 10) >= 28 ? 0 : 1);
    const accPortion = (portion, m) => { if (!on || portion <= 0) return 0; const months = Math.max(0, Math.min(m - sm + 1, life * 12)); return Math.min(portion, portion / (life * 12) * months); };
    const accThrough = m => accPortion(it.remainCost, m) + (it.dispEvents || []).reduce((t, e) => t + accPortion(e.cost, Math.min(m, lastDepM(e.date))), 0);
    it.dispCost = (it.dispEvents || []).reduce((t, e) => t + e.cost, 0);
    it.dispCostPer = (it.dispEvents || []).filter(e => !from || e.date >= from).reduce((t, e) => t + e.cost, 0);
    it.dispAcc = (it.dispEvents || []).filter(e => !from || e.date >= from).reduce((t, e) => t + accPortion(e.cost, lastDepM(e.date)), 0);
    it.dispAccAll = (it.dispEvents || []).reduce((t, e) => t + accPortion(e.cost, lastDepM(e.date)), 0);
    (it.dispEvents || []).forEach(e => { e.accCalc = accPortion(e.cost, lastDepM(e.date)); });
    const aliveAtOpen = it.remainCost + it.dispCostPer;
    it.openAcc = m0 === null ? 0 : accPortion(aliveAtOpen, m0 - 1);
    it.closeAcc = accPortion(it.remainCost, m1);
    it.charge = it.closeAcc + it.dispAcc - it.openAcc;
    it.nbv = it.remainCost - it.closeAcc;
    it.expMonth = m => Math.max(0, accThrough(m) - accThrough(m - 1));
    it.accThrough = accThrough;
    it.mPer = 0; if (m0 !== null) for (let m = m0; m <= m1 && m - m0 < 1200; m++) if (it.expMonth(m) > 0.004) it.mPer++;
    it.disposedFull = it.costOrig > 0.004 && it.remainCost <= 0.004 && it.dispCost > 0.004;
    it.dispDate = it.dispEvents && it.dispEvents.length ? it.dispEvents[it.dispEvents.length - 1].date : '';
    it.dispLastM = it.dispDate ? lastDepM(it.dispDate) : null;
    it.full = on && it.remainCost > 0.004 && it.closeAcc >= it.remainCost - 0.005;
    return it;
  }
  // Accumulated depreciation per account, opening-entry aware: an opening entry RESTATES
  // the balance, it does not add on top of the movement it summarises. Only the excess
  // over the balance already recorded counts, once, as opening (or as a period catch-up
  // when in-period movement already exists). Disposal debits leave as `disp`, not as
  // negative period charge, so open + charge - disp = closing always.
  function accBalances(A, from, to) {
    const by = entryGroups(A), map = {};
    const isDispEntry = l => { const es = by[l.ek || ((l.no || ('r' + l.row)) + '|' + l.date)] || []; return es.some(q => isFix(q) && (q.cr || 0) - (q.dr || 0) > 0.004); };
    (A || []).filter(l => isAcc(l) && l.date <= to).slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.row || 0) - (b.row || 0)).forEach(l => {
      const k = l.code + ' - ' + l.acct, g = map[k] = map[k] || { name: l.acct, code: l.code, key: k, open: 0, charge: 0, disp: 0, dispPrev: 0, close: 0, by: {}, bal: 0, seenPer: false, openDup: 0 };
      const amt = (l.cr || 0) - (l.dr || 0), inPer = !from || l.date >= from;
      if (isOpenTxt(l)) {
        const delta = amt - g.bal; g.openDup += amt - delta;
        if (!inPer || l.date === from || !g.seenPer) { g.open += delta; const oy = String(+String(l.date).slice(0, 4) - (String(l.date).slice(5, 7) === '01' ? 1 : 0)); g.by[oy] = (g.by[oy] || 0) + delta; }
        else { g.charge += delta; g.by[String(l.date).slice(0, 4)] = (g.by[String(l.date).slice(0, 4)] || 0) + delta; }
        g.bal = amt; return;
      }
      if (amt < -0.004 && isDispEntry(l)) { if (inPer) g.disp += -amt; else { g.open += amt; g.dispPrev += -amt; } }
      else if (!inPer) { g.open += amt; g.by[String(l.date).slice(0, 4)] = (g.by[String(l.date).slice(0, 4)] || 0) + amt; }
      else { g.charge += amt; g.by[String(l.date).slice(0, 4)] = (g.by[String(l.date).slice(0, 4)] || 0) + amt; }
      if (inPer) g.seenPer = true;
      g.bal += amt;
    });
    Object.keys(map).forEach(k => { const g = map[k]; g.close = g.open + g.charge - g.disp; });
    return map;
  }
  function depCalc(D) {
    const r2 = v => Math.round(v * 100) / 100, net = l => (l.dr || 0) - (l.cr || 0);
    let A = null; try { A = window.__STMT && window.__STMT.lines(); } catch (e) { A = null; }
    if (!A || !A.length) A = (D && D.L) || [];
    const from = (D && D.from) || '', to = (D && D.to) || '9999-12-31';
    const m0 = from ? depMi(from) : null, m1 = depMi(to);
    let cap = 1000; try { if (typeof DPS !== 'undefined' && DPS && DPS.cap != null) cap = +DPS.cap; } catch (e) { }
    const items = [];
    A.forEach(l => { if (!isFix(l) || !/^\d{4}-\d{2}/.test(String(l.date))) return; const n = net(l); if (n <= 0.004) return;
      const t = l.acct + ' ' + (l.ds || ''), grp = depGroup(t), life = lifeOf(t);
      items.push({ key: l.code + ' - ' + l.acct, code: l.code, acct: l.acct, desc: l.ds || '', date: l.date, no: l.no || '', cost: n, grp, life, dep: life > 0 && !(cap > 0 && n < cap) }); });
    const dispEvents = matchDisposals(items, disposalEvents(A, to), it => it.key);
    items.forEach(it => { it.future = depMi(it.date) > m1; it.depOn = it.dep; depItemCalc(it, m0, m1, from); it.months = it.mPer; it.recorded = 0; });
    // live = bought by period end and not already fully disposed before the period;
    // an asset disposed DURING the period stays, with remaining cost/accumulated removed.
    const live = items.filter(i => !i.future && !(i.disposedFull && i.dispDate < from));
    // Recorded = closing accumulated balance per account (opening entries counted once,
    // disposal removals subtracted), allocated to the RIGHT asset group. Over-recording
    // on one asset never scales down another asset's missing depreciation.
    const accBal = accBalances(A, from, to), accList = Object.keys(accBal).map(k => accBal[k]);
    let recordedTotal = 0, unmatched = 0, matchedTotal = 0;
    const allocRec = (amt, txt) => { recordedTotal += amt; const g = depGroup(txt);
      const gmap = { equipment: ['equipment', 'phone', 'computer', 'printer'], computer: ['computer', 'printer'] };
      const cand = g ? live.filter(i => (gmap[g] || [g]).indexOf(i.grp) >= 0) : live.slice();
      const tw = cand.reduce((t, i) => t + Math.max(0, i.accThrough(m1)), 0);
      if (!cand.length || tw <= 0.004) { unmatched += amt; return; }
      matchedTotal += amt;
      cand.forEach(i => { i.recorded += amt * Math.max(0, i.accThrough(m1)) / tw; }); };
    if (accList.length) accList.forEach(g => allocRec(g.close, g.name));
    else A.filter(l => isDepE(l) && l.date <= to).forEach(l => allocRec(net(l), l.acct + ' ' + (l.ds || '')));
    const byAcct = {};
    live.forEach(it => { const o = byAcct[it.key] = byAcct[it.key] || { key: it.key, code: it.code, acct: it.acct, grp: it.grp, life: it.life, cost: 0, costOrig: 0, dispCost: 0, closeAcc: 0, openAcc: 0, charge: 0, recorded: 0, months: 0 };
      o.cost += it.remainCost; o.costOrig += it.costOrig; o.dispCost += it.dispCostPer; o.closeAcc += it.closeAcc; o.openAcc += it.openAcc; o.charge += it.charge; o.recorded += it.recorded; o.months = Math.max(o.months, it.months); if (it.life) o.life = it.life; });
    const accts = Object.keys(byAcct).map(k => byAcct[k]);
    accts.forEach(o => { o.missing = Math.max(0, o.closeAcc - o.recorded); o.over = Math.max(0, o.recorded - o.closeAcc); });
    const totalClose = live.reduce((t, i) => t + i.closeAcc, 0);
    const totalMissing = accts.reduce((t, o) => t + o.missing, 0); // sum of per-asset gaps, never netted/scaled
    const monthly = {}; // expected charge per month 'YYYY-MM' inside the period (stops at disposal)
    if (m0 !== null) for (let m = m0; m <= m1; m++) { const k = Math.floor(m / 12) + '-' + String(m % 12 + 1).padStart(2, '0');
      monthly[k] = r2(live.reduce((t, i) => t + i.expMonth(m), 0)); }
    // per-asset monthly recorded (depreciation expense entries, strict group match) for follow-up detail
    const depAssets = accts.map(o => ({ key: o.key, acct: o.acct, grp: o.grp, life: o.life, cost: r2(o.cost), costOrig: r2(o.costOrig), dispCost: r2(o.dispCost), closeAcc: r2(o.closeAcc), recorded: r2(o.recorded), missing: r2(o.missing), over: r2(o.over), months: {}, expected: {} }));
    A.filter(l => isDepE(l) && (!from || l.date >= from) && l.date <= to).forEach(l => { const g = depGroup(l.acct + ' ' + (l.ds || '')); if (!g) return;
      const cand = depAssets.filter(o => o.grp === g); if (!cand.length) return; const m = String(l.date).slice(0, 7);
      const wOf = o => Math.max(0, live.filter(i => i.key === o.key).reduce((t, i) => t + i.expMonth(depMi(m)), 0));
      const tw = cand.reduce((t, o) => t + wOf(o), 0);
      cand.forEach(o => { const w = tw > 0.004 ? wOf(o) / tw : 1 / cand.length; o.months[m] = r2((o.months[m] || 0) + net(l) * w); }); });
    live.forEach(it => { const o = depAssets.find(x => x.key === it.key); if (!o) return;
      if (m0 !== null) for (let m = m0; m <= m1; m++) { const k = Math.floor(m / 12) + '-' + String(m % 12 + 1).padStart(2, '0');
        const v = it.expMonth(m); if (v > 0.004) o.expected[k] = r2((o.expected[k] || 0) + v); } });
    // gain/loss per disposal event: proceeds - net book value of the disposed portion
    dispEvents.forEach(ev => { ev.dispAccCalc = ev.allocs.reduce((t, a) => { const e = a.item.dispEvents.find(x => x.evId === ev.id); return t + (e ? e.accCalc || 0 : 0); }, 0);
      ev.nbvDisp = ev.matched - ev.dispAccCalc;
      ev.gainCalc = ev.unmatched > 0.004 ? null : ev.proceeds - ev.nbvDisp; });
    return { items: live, accts, depAssets, monthly, totalClose: r2(totalClose), recordedTotal: r2(recordedTotal), unmatched: r2(unmatched), totalMissing: r2(totalMissing), from, to, dispEvents: dispEvents.map(ev => ({ ...ev, allocs: ev.allocs.map(a => ({ key: a.item.key, cost: a.cost })) })), accBal };
  }
  window.__DEPCALC = () => depCalc(dataAudit());
  function depChecks(D) {
    const L = D.L || [], out = [], r2 = v => Math.round(v * 100) / 100, net = l => (l.dr || 0) - (l.cr || 0);
    const key = l => (l.no || ('سطر ' + l.row)) + ' | ' + l.date + ' | ' + l.code + ' - ' + l.acct;
    // 1) bought as an expense
    let capT = 1000; try { if (typeof DPS !== 'undefined' && DPS && DPS.cap != null) capT = Math.max(0, +DPS.cap); } catch (e) { }
    const recur = {}; L.forEach(l => { if (isExp(l) && net(l) > 0) { const k = l.code + '|' + Math.round(net(l)); recur[k] = (recur[k] || 0) + 1; } });
    const g1 = {}; L.forEach(l => { if (!isExp(l) || isDepE(l) || gainLossOf(l) || net(l) < Math.max(1000, capT)) return; if ((recur[l.code + '|' + Math.round(net(l))] || 0) >= 3 && !BUYW.test(l.ds || '')) return; const ev = assetEvidence(l); if (ev) { const k = key(l); const o = g1[k] = g1[k] || { amt: 0, ev, ds: l.ds || '' }; o.amt += net(l); } });
    Object.keys(g1).forEach(k => out.push({ lvl: 'warn', sev: T('متوسطة', 'Medium'), t: T('أصل محتمل مسجل كمصروف', 'Possible asset booked as expense'), d: k, a: r2(g1[k].amt), ev: g1[k].ev, n: T('الدليل: كلمة «' + g1[k].ev + '» في بيان القيد' + (g1[k].ds ? ' («' + g1[k].ds + '»)' : '') + ' والمبلغ فوق حد الرسملة، لكنه مسجل في حساب مصروف. لو ده شراء أصل فعلًا يُسجَّل في الأصول الثابتة ويُهلَك على عمره؛ لو مصروف تشغيل تجاهل التنبيه.', 'Evidence: keyword in narration, amount above capitalisation threshold, booked as expense.') }));
    // 2) bought under a non-fixed-asset balance sheet account
    const g2 = {}; L.forEach(l => { if (!/^1/.test(l.code) || isFix(l) || isAcc(l) || isCust(l) || isPartner(l) || net(l) < Math.max(1000, capT)) return; if (/بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|ذمم|ضريب|مخزون|bank|cash|receivable|vat|tax|inventory/i.test(l.acct)) return; const ev = assetEvidence(l); if (ev) { const k = key(l); const o = g2[k] = g2[k] || { amt: 0, ev, ds: l.ds || '' }; o.amt += net(l); } });
    Object.keys(g2).forEach(k => out.push({ lvl: 'warn', sev: T('متوسطة', 'Medium'), t: T('أصل محتمل تحت حساب غير الأصول الثابتة', 'Possible asset under a non-fixed-asset account'), d: k, a: r2(g2[k].amt), ev: g2[k].ev, n: T('الدليل: كلمة «' + g2[k].ev + '» في بيان القيد. الشراء ظاهر لكن ليس تحت حساب أصول ثابتة معروف؛ انقله إلى حساب الأصول الثابتة المناسب لو كان أصلًا فعلًا.', 'Evidence keyword in narration; not under a recognised fixed-asset account.') }));
    // 3) fixed assets and depreciation: balances to period end from ALL loaded lines
    // (an asset bought before the period still needs depreciation), accumulated from the
    // opening-aware balance engine (opening counted once, disposal removals separate).
    const DC = depCalc(D);
    let Aall = []; try { Aall = window.__STMT.lines(); } catch (e) { Aall = L; }
    const fix = {}; let depE = 0;
    (Aall || []).forEach(l => { if (l.date > (D.to || '9999-12-31')) return; if (isFix(l)) { const k = l.code + ' - ' + l.acct; fix[k] = (fix[k] || 0) + net(l); } });
    L.forEach(l => { if (isDepE(l)) depE += net(l); });
    const accBal = DC.accBal || {}, accList = Object.keys(accBal).map(k => accBal[k]);
    const accCr = accList.reduce((t, g) => t + g.charge, 0), accClose = accList.reduce((t, g) => t + g.close, 0);
    Object.keys(fix).filter(k => fix[k] > 0.005 && !/^1[1-5]/.test(k) && !(fixPfx() && k.startsWith(fixPfx()))).forEach(k => out.push({ lvl: 'warn', t: T('أصل ثابت بكود خارج مجموعة 11', 'Fixed asset with a code outside group 11'), d: k, a: r2(fix[k]), n: T('الحساب اتعرّف أصل ثابت من اسمه مش من كوده. اتحسب في جدول الإهلاك وإيضاح الأصول الثابتة، فراجع الكود أو انقله لمجموعة الأصول الثابتة.', 'Recognised as a fixed asset by name, not by code.') }));
    const fixT = r2(Object.keys(fix).reduce((t, k) => t + fix[k], 0));
    const chargeDue = DC.accts.reduce((t, o) => t + o.charge, 0);
    if (chargeDue > 0.5 && depE <= 0 && accCr <= 0) out.push({ lvl: 'bad', t: T('أصول ثابتة بدون أي إهلاك مسجل في الفترة', 'Fixed assets with no depreciation recorded'), d: DC.accts.filter(o => o.charge > 0.005).map(o => o.key).join('، '), a: r2(chargeDue), n: T('الإهلاك المفروض في الفترة ' + fmt(chargeDue) + ' ولا يوجد قيد إهلاك (مصروف إهلاك / مجمع إهلاك) داخل الفترة المحمّلة. قد يكون مسجلًا في فترة أخرى لم تُحمَّل.', 'No depreciation entry inside the loaded period.') });
    if (depE > 0 && accCr <= 0 && !accList.length) out.push({ lvl: 'bad', t: T('مصروف إهلاك بدون مجمع إهلاك', 'Depreciation expense with no accumulated depreciation'), d: T('مصروف الإهلاك ', 'Expense ') + fmt(depE), a: r2(depE), n: T('الإهلاك يجب أن يقابله دائن في حساب "مجمع الإهلاك" وليس في حساب آخر.', 'The credit must go to an accumulated depreciation account.') });
    accList.forEach(g => { if (g.close < -0.005) out.push({ lvl: 'bad', t: T('مجمع الإهلاك رصيده مدين (إشارة معكوسة)', 'Accumulated depreciation has a debit balance (wrong sign)'), d: g.key, a: r2(-g.close), n: T('مجمع الإهلاك حساب دائن بطبيعته، ورصيده الختامي مدين ' + fmt(-g.close) + '. ده بيحصل لو قيد معكوس، أو لو استُبعد أصل وشلت مجمعه قبل ما تسجل إهلاكه لحد تاريخ الاستبعاد.', 'Credit-nature account with a debit closing balance: reversed entry, or disposal removed before booking depreciation to the disposal date.') }); });
    if (fixT > 0 && accClose > fixT + 0.005) out.push({ lvl: 'bad', t: T('مجمع الإهلاك أكبر من تكلفة الأصول', 'Accumulated depreciation exceeds asset cost'), d: T('المجمع ', 'Accumulated ') + fmt(accClose) + T(' مقابل تكلفة متبقية ', ' vs remaining cost ') + fmt(fixT), a: r2(accClose - fixT), n: T('لا يمكن أن يزيد المجمع عن تكلفة الأصول المتبقية بعد الاستبعادات. راجع المبلغ.', 'Cannot exceed remaining cost.') });
    // 4) disposals: cost and accumulated removed, gain/loss agreed to proceeds - NBV
    (DC.dispEvents || []).filter(ev => !D.from || ev.date >= D.from).forEach(ev => {
      const where = T('قيد ', 'Entry ') + (ev.no || '-') + ' | ' + ev.date + ' | ' + ev.key;
      if (ev.unmatched > 0.004) out.push({ lvl: 'bad', t: T('استبعاد أصل أكبر من تكلفته المسجلة', 'Disposal exceeds recorded cost'), d: where, a: r2(ev.unmatched), n: T('الدائن على حساب الأصل ' + fmt(ev.cost) + ' لكن التكلفة المطابقة لأصول مسجلة في نفس الحساب ' + fmt(ev.matched) + ' بس، ففيه ' + fmt(ev.unmatched) + ' مش مربوط بأصل. راجع قيد الشراء أو مبلغ الاستبعاد قبل الاعتماد.', 'Credit on the asset account exceeds matched purchase cost.') });
      if (ev.kind === 'disposal' && ev.matched > 0.004 && Math.abs(ev.accRemoved - ev.dispAccCalc) > 0.01) out.push({ lvl: 'warn', t: T('مجمع إهلاك الأصل المستبعد مش مطابق للمحسوب', 'Disposed asset accumulated depreciation differs'), d: where, a: r2(Math.abs(ev.accRemoved - ev.dispAccCalc)), n: T('شلت من المجمع ' + fmt(ev.accRemoved) + ' والمحسوب لحد تاريخ الاستبعاد ' + fmt(ev.dispAccCalc) + ' (تكلفة مستبعدة ' + fmt(ev.matched) + '). الفرق ' + fmt(ev.accRemoved - ev.dispAccCalc) + ': سجّل إهلاك لحد الاستبعاد الأول أو صحح مبلغ الشطب.', 'Accumulated removed differs from computed to disposal date.') });
      if (ev.gainCalc !== null && ev.kind === 'disposal' && (ev.hasGainLine || ev.proceeds > 0.004) && Math.abs(ev.gainBooked - ev.gainCalc) > 0.01) out.push({ lvl: 'bad', t: ev.hasGainLine ? T('ربح/خسارة استبعاد الأصل مش مطابقة', 'Gain/loss on disposal differs') : T('ربح/خسارة استبعاد الأصل مش مسجلة', 'Gain/loss on disposal not recorded'), d: where, a: r2(Math.abs(ev.gainBooked - ev.gainCalc)), n: T('المتحصلات ' + fmt(ev.proceeds) + ' - صافي القيمة الدفترية المستبعدة ' + fmt(ev.nbvDisp) + ' (تكلفة ' + fmt(ev.matched) + ' - مجمع ' + fmt(ev.dispAccCalc) + ') = ' + (ev.gainCalc >= 0 ? 'ربح ' : 'خسارة ') + fmt(Math.abs(ev.gainCalc)) + '، والمسجل في القيد ' + fmt(ev.gainBooked) + ' (الموجب ربح والسالب خسارة).', 'Proceeds minus net book value disposed differs from the booked gain/loss.') });
    });
    // 5) per entry: wrong credit account / unequal amounts (disposal entries excluded:
    // crediting the asset account there is the disposal itself, not depreciation)
    const ent = {}; L.forEach(l => { const k = l.ek || l.no; (ent[k] = ent[k] || []).push(l); });
    Object.keys(ent).forEach(k => { const es = ent[k], de = es.filter(isDepE).reduce((t, l) => t + net(l), 0); if (de <= 0) return; const toAcc = es.filter(isAcc).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0), toFix = es.filter(isFix).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0), no = es[0].no || ('سطر ' + es[0].row);
      if (toFix > 0.005 && toAcc <= 0.005) out.push({ lvl: 'bad', t: T('الإهلاك مُقيَّد على حساب الأصل نفسه وليس مجمع الإهلاك', 'Depreciation credited to the asset account itself'), d: T('قيد ', 'Entry ') + no + ' | ' + es[0].date, a: r2(toFix), n: T('الأفضل إبقاء تكلفة الأصل كما هي وتسجيل الإهلاك في "مجمع الإهلاك".', 'Better to keep cost and use an accumulated depreciation account.') });
      else if (toAcc > 0.005 && Math.abs(toAcc - de) > 0.01) out.push({ lvl: 'bad', t: T('مبلغ مصروف الإهلاك لا يساوي مجمع الإهلاك في نفس القيد', 'Depreciation expense differs from accumulated in the same entry'), d: T('قيد ', 'Entry ') + no + ' | ' + es[0].date, a: r2(Math.abs(toAcc - de)), n: T('المصروف ' + fmt(de) + ' والمجمع ' + fmt(toAcc) + '.', 'Expense ' + fmt(de) + ' vs accumulated ' + fmt(toAcc) + '.') }); });
    // proposal: matches the depreciation schedule (computed accumulated minus recorded,
    // recorded allocated to the right asset); partial recording proposes the missing difference
    const months = (D.from && D.to) ? Math.max(1, depMi(D.to) - depMi(D.from) + 1) : 1;
    const prop = DC.accts.filter(o => o.missing > 0.005).map(o => { const nm = o.acct; return { asset: o.key, cost: Math.round(o.costOrig * 100) / 100, remainCost: Math.round(o.cost * 100) / 100, dispCost: Math.round(o.dispCost * 100) / 100, life: o.life, months: o.months || months, amt: Math.round(o.missing * 100) / 100, recorded: Math.round(o.recorded * 100) / 100, expected: Math.round(o.closeAcc * 100) / 100, dr: T('مصروف إهلاك ' + nm, 'Depreciation expense - ' + nm), cr: T('مجمع إهلاك ' + nm, 'Accumulated depreciation - ' + nm) }; });
    return { items: out, prop, fixT, depE: r2(depE), accCr: r2(accCr), accClose: r2(accClose), chargeDue: r2(chargeDue), dispEvents: DC.dispEvents, months };
  }
  window.__DEPCHK = depChecks;
  function depSection(D) {
    const R = depChecks(D), lc = { bad: '#c2185b', warn: '#ff7f0e' };
    let b = '';
    if (!R.items.length && !R.prop.length) b = '<p style="color:#0b6e4f;font-weight:700;margin:0">' + T('لم أجد ملاحظات على الأصول الثابتة والإهلاك في الفترة المحمّلة (فحص آلي على الأسماء والأكواد، وليس بديلًا عن مراجعتك).', 'No fixed-asset or depreciation findings in the loaded period.') + '</p>';
    else {
      if (R.items.length) { const cnt = {}; R.items.forEach(x => cnt[x.t] = (cnt[x.t] || 0) + 1);
        b += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0">' + Object.keys(cnt).map(t => '<span style="border:1px solid #c7d2fe;background:#f5f7ff;border-radius:20px;padding:2px 10px;font-size:12px"><b>' + esc(t) + '</b>: ' + cnt[t] + '</span>').join('') + '</div>'
        + '<div class="row" data-noflt="1" style="margin:6px 0"><input type="search" placeholder="' + T('ابحث في الشركةحظات: اكتب نوع الشركةحظة أو الحساب...', 'Filter notes: type note type or account...') + '" style="flex:1;min-width:220px;padding:8px" oninput="var q=this.value.trim();this.closest(\'section,div\').parentElement.querySelectorAll(\'.dep-note-row\').forEach(function(r){r.style.display=(!q||r.textContent.indexOf(q)>=0)?\'\':\'none\'})"></div>'
        + '<div class="audit-scroll"><table class="audit-tbl"><thead><tr><th>' + T('الشركةحظة', 'Finding') + '</th><th>' + T('الخطورة', 'Severity') + '</th><th>' + T('رقم القيد / الحساب', 'Entry no. / account') + '</th><th>' + T('المبلغ', 'Amount') + '</th><th>' + T('رأي المراجع والدليل', 'Reviewer note & evidence') + '</th></tr></thead><tbody>'
        + R.items.map(x => '<tr class="dep-note-row"><td><b style="color:' + lc[x.lvl] + '">' + esc(x.t) + '</b></td><td>' + esc(x.sev || (x.lvl === 'bad' ? T('عالية', 'High') : T('متوسطة', 'Medium'))) + '</td><td>' + esc(x.d) + '</td><td>' + fmt(x.a) + '</td><td>' + esc(x.n) + '</td></tr>').join('') + '</tbody></table></div>'; }
      R.prop.forEach(p => { b += '<div style="margin-top:10px;border:1px dashed #14285a;border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.9"><b>' + T('هل تعمل إهلاك؟', 'Record depreciation?') + '</b> ' + T('الأصل: ', 'Asset: ') + esc(p.asset) + T(' (التكلفة ', ' (cost ') + fmt(p.cost) + (p.dispCost > 0.005 ? T('، استُبعد منها ' + fmt(p.dispCost) + ' فالمتبقي ' + fmt(p.remainCost) + '، والإهلاك محسوب لحد تاريخ الاستبعاد بس ومش مطلوب بعده', ', disposed ' + fmt(p.dispCost)) : '') + ')<br>' + T('قيد مقترح عن ', 'Proposed entry for ') + p.months + T(' شهر: مدين ', ' month(s): debit ') + esc(p.dr) + ' ' + fmt(p.amt) + T(' / دائن ', ' / credit ') + esc(p.cr) + ' ' + fmt(p.amt) + '<br><small>' + T('افتراضات: قسط ثابت، عمر ' + p.life + ' سنوات، بدون قيمة متبقية. قل لي العمر الصحيح لأعدّل المبلغ. لن أسجّل أي شيء بدون موافقتك الصريحة.', 'Assumptions: straight line, ' + p.life + ' years, no residual value. Nothing is posted without your explicit yes.') + '</small></div>'; });
    }
    return sec(T('فحص الأصول الثابتة والإهلاك', 'Fixed assets and depreciation check'), b + '<div style="font-size:11px;color:#555;margin-top:6px;line-height:1.7">' + T('الفحص يعتمد على أسماء الحسابات والبيان داخل الفترة المحمّلة فقط. هذه تنبيهات للمراجعة وليست أخطاء مؤكدة.', 'The check relies on account names and narration inside the loaded period only. These are review flags, not confirmed errors.') + '</div>');
  }
  // ---- mini balance sheet for one activity (cost center and/or keyword), built from the loaded journal lines
  const ACT = { cc: '', kw: '', pp: '', inc: '' };
  const nrm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const roleOf = l => { const a = l.acct || ''; return isAcc(l) ? 'مجمع إهلاك' : /مدير|manager/i.test(a) && !/^[4-6]/.test(l.code) ? 'مدير' : isCust(l) ? 'عهدة' : isPartner(l) ? 'شريك' : (/^1/.test(l.code) && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(a)) ? 'نقد/بنك' : isRevL(l) ? 'إيراد' : isExp(l) ? 'مصروف' : /^1/.test(l.code) ? 'أصل' : /^2/.test(l.code) ? 'التزام' : /^3/.test(l.code) ? 'ملكية' : 'أخرى'; };
  function actData(D) {
    const L = D.L || [], kws = String(ACT.kw || '').split(/[,،;؛]/).map(nrm).filter(Boolean), kw = kws.join(','), ccl = String(ACT.cc || '').split('|').filter(Boolean), hit = l => (ccl.length && ccl.includes(l.cc)) || (kws.length && kws.some(k => nrm((l.cc || '') + ' ' + l.acct + ' ' + (l.ds || '')).includes(k)));
    const by = {}; L.forEach(l => { const k = l.ek || l.no || ('r' + l.row); (by[k] = by[k] || []).push(l); });
    const R = { entries: [], lines: [], amb: [], roles: {}, people: {}, cashIn: 0, cashOut: 0, dr: 0, cr: 0, sel: !!(ACT.cc || kw), pers: {}, persAmb: [] };
    if (!R.sel) return R;
    const roles = ['إيراد', 'مصروف', 'نقد/بنك', 'شريك', 'مدير', 'عهدة', 'أصل', 'مجمع إهلاك', 'التزام', 'ملكية', 'أخرى']; roles.forEach(r => R.roles[r] = { dr: 0, cr: 0 });
    const incP = String(ACT.inc || '').split('|').filter(Boolean), ppsA = String(ACT.pp || '').split('|').filter(Boolean), pkA = l => l.code + ' - ' + l.acct, INC = new Set(), ekOf = l => l.ek || l.no || ('r' + l.row);
    R.pgroups = {}; R.pinc = {};
    ppsA.forEach(p => { R.pgroups[p] = { n: 0, amt: 0, from: '', to: '' }; R.pinc[p] = { n: 0, amt: 0 }; });
    Object.keys(by).forEach(k => { const es = by[k]; if (es.some(hit)) return; const pl = es.filter(l => ppsA.includes(pkA(l))); pl.forEach(l => { const p = pkA(l), tgt = incP.includes(p) ? R.pinc[p] : R.pgroups[p]; tgt.n++; tgt.amt += (l.dr || 0) + (l.cr || 0); if (!incP.includes(p)) { const d = String(l.date || ''); if (!tgt.from || d < tgt.from) tgt.from = d; if (!tgt.to || d > tgt.to) tgt.to = d; } }); if (pl.some(l => incP.includes(pkA(l)))) INC.add(k); });
    const hitE = l => hit(l) || INC.has(ekOf(l));
    Object.keys(by).forEach(k => {
      const es = by[k]; if (!es.some(hitE)) return; R.entries.push(k);
      const other = es.filter(l => !hitE(l) && ['مصروف', 'إيراد', 'أصل', 'التزام'].includes(roleOf(l)));
      const ccs = new Set(es.map(l => l.cc || '').filter(Boolean));
      if (other.length && es.some(l => hitE(l) && ['مصروف', 'إيراد', 'أصل'].includes(roleOf(l)))) R.amb.push({ no: es[0].no || ('سطر ' + es[0].row), date: es[0].date, why: T('القيد يمس النشاط وأيضًا بنودًا أخرى بدون نفس المركز/الكلمة: ' + other.map(l => l.acct).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join('، '), 'Entry touches the activity and other lines'), amt: other.reduce((t, l) => t + Math.max(l.dr || 0, l.cr || 0), 0) });
      else if (ccs.size > 1) R.amb.push({ no: es[0].no || ('سطر ' + es[0].row), date: es[0].date, why: T('القيد يضم أكثر من مركز تكلفة: ' + Array.from(ccs).join('، '), 'Entry has several cost centers'), amt: es.reduce((t, l) => t + Math.max(l.dr || 0, l.cr || 0), 0) / 2 });
      es.forEach(l => { const r = roleOf(l), o = R.roles[r]; o.dr += l.dr || 0; o.cr += l.cr || 0; R.dr += l.dr || 0; R.cr += l.cr || 0; R.lines.push({ l, r, hit: hitE(l) });
        if (r === 'نقد/بنك') { R.cashIn += l.dr || 0; R.cashOut += l.cr || 0; }
        if (['شريك', 'مدير', 'عهدة'].includes(r)) { const kk = r + '|' + l.code + ' - ' + l.acct; const p = R.people[kk] = R.people[kk] || { r, name: l.code + ' - ' + l.acct, dr: 0, cr: 0 }; p.dr += l.dr || 0; p.cr += l.cr || 0; } });
    });
    const pps = String(ACT.pp || '').split('|').filter(Boolean), pk = l => l.code + ' - ' + l.acct;
    if (pps.length) Object.keys(by).forEach(k => { const es = by[k], pl = es.filter(l => pps.includes(pk(l))); if (!pl.length) return;
      if (R.entries.includes(k)) pl.forEach(l => { const p = R.pers[pk(l)] = R.pers[pk(l)] || { name: pk(l), r: roleOf(l), dr: 0, cr: 0 }; p.dr += l.dr || 0; p.cr += l.cr || 0; });
      else { /* grouped in R.pgroups */ } });
    R.rev = R.lines.filter(x => x.hit && x.r === 'إيراد').reduce((t, x) => t + (x.l.cr || 0) - (x.l.dr || 0), 0);
    R.exp = R.lines.filter(x => x.hit && x.r === 'مصروف').reduce((t, x) => t + (x.l.dr || 0) - (x.l.cr || 0), 0);
    R.cap = R.lines.filter(x => x.hit && x.r === 'أصل').reduce((t, x) => t + (x.l.dr || 0) - (x.l.cr || 0), 0);
    return R;
  }
  function bars(a) { const mx = Math.max(1, ...a.map(x => Math.abs(x[1]))); return '<div>' + a.map(x => '<div style="display:flex;align-items:center;gap:6px;margin:3px 0;font-size:12px"><span style="width:150px">' + esc(x[0]) + '</span><span style="display:inline-block;height:14px;border-radius:3px;background:' + x[2] + ';width:' + Math.max(2, Math.round(Math.abs(x[1]) / mx * 260)) + 'px"></span><b>' + fmt(x[1]) + '</b></div>').join('') + '</div>'; }
  function actReport(D, pr) {
    const R = actData(D), pc = new Set((D.L || []).map(l => l.cc).filter(Boolean));
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('ميزانية مصغرة لنشاط: ', 'Activity mini balance sheet: ') + esc((ACT.cc ? ACT.cc.split('|').join('، ') : '') + (ACT.cc && ACT.kw ? ' + ' : '') + (ACT.kw || '') || '-') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    h += '<div style="font-size:12px;margin:6px 0">' + T('تعريف النشاط المستخدم: ', 'Activity defined by: ') + (ACT.cc ? T('مركز التكلفة "' + esc(ACT.cc.split('|').join('، ')) + '"', 'cost center "' + esc(ACT.cc.split('|').join('، ')) + '"') : '') + (ACT.cc && ACT.kw ? T(' أو ', ' or ') : '') + (ACT.kw ? T('كلمة "' + esc(ACT.kw) + '" في المركز أو الحساب أو البيان', 'keyword "' + esc(ACT.kw) + '" in center, account or narration') : '') + (ACT.pp ? T('. الأشخاص المرتبطون: ' + esc(ACT.pp.split('|').join('، ')) + ' (يُحسب قيدهم فقط إذا كان فيه بند يخص النشاط، وغير ذلك يظهر في النقاط غير الواضحة)', '. People tied: ' + esc(ACT.pp.split('|').join(', '))) : '') + '</div>';
    if (!R.sel) return h + '<p>' + T('اختر مركز تكلفة أو اكتب كلمة (مثل "تكييف") ثم اضغط عرض.', 'Pick a cost center or type a keyword, then press Show.') + '</p></div>';
    if (!R.entries.length) return h + '<p style="color:#c2185b;font-weight:700">' + T('لم أجد أي قيد لهذا النشاط في الفترة المحمّلة. جرّب كلمة أخرى أو وسّع الفترة. المراكز المتاحة: ', 'No entries found. Available centers: ') + esc(Array.from(pc).slice(0, 15).join('، ')) + '</p>' + foot() + '</div>';
    const net = R.rev - R.exp;
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('الإيراد', 'Revenue'), fmt(R.rev), '#2ca02c') + card(T('المصروف', 'Expenses'), fmt(R.exp), '#d62728') + card(T('صافي النشاط', 'Net'), fmt(net), net >= 0 ? '#0b6e4f' : '#c2185b') + card(T('داخل للبنك/النقد', 'Cash in'), fmt(R.cashIn), '#1f77b4') + card(T('خارج من البنك/النقد', 'Cash out'), fmt(R.cashOut), '#9467bd') + '</div>';
    h += '<div style="margin:10px 0;border:1px solid #cbd5e1;border-radius:8px;padding:8px">' + bars([[T('الإيراد', 'Revenue'), R.rev, '#2ca02c'], [T('المصروف', 'Expenses'), R.exp, '#d62728'], [T('الصافي', 'Net'), net, net >= 0 ? '#0b6e4f' : '#c2185b'], [T('داخل بنك/نقد', 'Cash in'), R.cashIn, '#1f77b4'], [T('خارج بنك/نقد', 'Cash out'), R.cashOut, '#ff7f0e']]) + '</div>';
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13px;line-height:1.9;margin:8px 0"><b>' + T('بالكلام العادي: ', 'In plain words: ') + '</b>' + T('المصروف المستحق على النشاط (ليس بالضرورة مدفوعًا بعد، والدفع الفعلي في قسم الحركة): مصروفات ' + fmt(R.exp) + (R.cap ? ' + شراء أصول ' + fmt(R.cap) + ' (ليست مصروفًا)' : '') + '. جدول "ملخص فني" تحت يجمع المدين والدائن لكل أسطر القيود، فرقمه أكبر بكثير ولا يعني أنه صُرف.', 'Actual spend of the activity: expenses ' + fmt(R.exp) + '. The technical summary below adds debit and credit of whole entries, so it is much bigger and is not spend.') + '</div>';
    const ps = Object.keys(R.pers).map(k => R.pers[k]); if (ps.length) { h += sec(T('الأشخاص المرتبطون بالنشاط: دفعوا / سحبوا (من قيود النشاط فقط)', 'People tied to the activity: contributed / withdrew'), tbl([T('الحساب', 'Account'), T('دفع لصالح النشاط (دائن)', 'Contributed (credit)'), T('سحب / استلم (مدين)', 'Withdrew (debit)'), T('الصافي (دائن − مدين)', 'Net (credit − debit)')], ps.map(p => [esc(p.name), fmt(p.cr), fmt(p.dr), fmt(p.cr - p.dr)]))); h += bars(ps.map(p => [p.name, p.cr - p.dr, p.cr - p.dr >= 0 ? '#1f77b4' : '#ff7f0e'])); }
    if (!R.cashIn && !R.cashOut) h += '<div style="font-size:12px;color:#555;margin:6px 0">' + T('لا توجد حركة بنك أو نقد في قيود النشاط، فأرقام البنك صفر. هذا طبيعي لو المصروفات اتدفعت من حسابات الشركاء الجارية أو العهد بدل البنك. تجدها في جدول الأشخاص تحت.', 'No bank or cash lines in the activity entries, so bank numbers are zero. Expected when partners or custodies paid.') + '</div>';
    h += sec(T('حركة النقد والبنك (للقيود التي تمس النشاط)', 'Cash and bank movement'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [[T('داخل (مدين)', 'In (debit)'), fmt(R.cashIn)], [T('خارج (دائن)', 'Out (credit)'), fmt(R.cashOut)], ['<b>' + T('الصافي', 'Net') + '</b>', '<b>' + fmt(R.cashIn - R.cashOut) + '</b>']]));
    const pp = Object.keys(R.people).map(k => R.people[k]); h += sec(T('المدير والشركاء والعهد (حركة هذا النشاط فقط)', 'Manager, partners and custodies'), pp.length ? tbl([T('النوع', 'Type'), T('الحساب', 'Account'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الصافي', 'Net'), T('الوضع', 'Position')], pp.map(p => { const n = p.dr - p.cr; return [esc(p.r), esc(p.name), fmt(p.dr), fmt(p.cr), fmt(n), n > 0 ? T('عليه', 'owes') : n < 0 ? T('له', 'owed to') : '-']; })) + '<div style="font-size:11px;color:#555;margin-top:4px">' + T('الصافي = مدين − دائن: الموجب "عليه" والسالب "له". هذه حركة قيود النشاط فقط وليست الرصيد الكلي للحساب.', 'Net = debit − credit: positive owes, negative owed to. Activity entries only, not the full account balance.') + '</div>' : '<p style="margin:0">' + T('لا توجد حركة مدير أو شريك أو عهدة في قيود هذا النشاط.', 'No manager/partner/custody movement.') + '</p>');
    const order = ['إيراد', 'مصروف', 'نقد/بنك', 'أصل', 'مجمع إهلاك', 'التزام', 'ملكية', 'شريك', 'مدير', 'عهدة', 'أخرى']; h += sec(T('ملخص فني حسب نوع الحساب: مجاميع المدين والدائن لكل أسطر القيود، وليست مبلغًا مصروفًا', 'Summary by account type'), tbl([T('النوع', 'Type'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الصافي (مدين − دائن)', 'Net (Dr − Cr)')], order.filter(r => R.roles[r].dr || R.roles[r].cr).map(r => [esc(r), fmt(R.roles[r].dr), fmt(R.roles[r].cr), fmt(R.roles[r].dr - R.roles[r].cr)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(R.dr) + '</b>', '<b>' + fmt(R.cr) + '</b>', '<b>' + fmt(R.dr - R.cr) + '</b>']])));
    h += '<div style="font-size:12px;margin:4px 0;color:' + (Math.abs(R.dr - R.cr) < 0.01 ? '#0b6e4f' : '#c2185b') + '">' + T('مطابقة: عدد القيود ' + R.entries.length + '، عدد الأسطر ' + R.lines.length + '، المدين ' + fmt(R.dr) + '، الدائن ' + fmt(R.cr) + (Math.abs(R.dr - R.cr) < 0.01 ? ' (متوازن)' : ' (غير متوازن: بعض القيود تمتد خارج الفترة)'), 'Tie-out: ' + R.entries.length + ' entries, ' + R.lines.length + ' lines') + '</div>';
    if (R.cap) h += '<div style="font-size:12px;color:#555">' + T('مشتريات أصول مرتبطة بالنشاط: ', 'Asset purchases linked to the activity: ') + fmt(R.cap) + T(' (لا تدخل في المصروف). هذا الرقم من أسطر النشاط نفسها، أما سطر "أصل" في ملخص النوع فيشمل كل أسطر القيود فقد يختلف عنه.', ' (not expenses).') + '</div>';
    { const pg = Object.keys(R.pgroups || {}), incP = String(ACT.inc || '').split('|').filter(Boolean);
      const rows = []; pg.forEach(p => { const g = R.pgroups[p], gi = R.pinc[p], on = incP.includes(p); if (!g.n && !gi.n) return;
        rows.push([esc(p), on ? gi.n : g.n, fmt(on ? gi.amt : g.amt), on ? '' : esc(g.from + ' → ' + g.to), on ? '<b style="color:#0b6e4f">' + T('محسوبة على النشاط', 'Counted') + '</b>' + (pr ? '' : ' <button class="btn" data-pg="' + esc(p) + '" data-d="out">' + T('استبعدها', 'Exclude') + '</button>') : '<b style="color:#c2185b">' + T('غير محسوبة', 'Not counted') + '</b>' + (pr ? '' : ' <button class="btn" data-pg="' + esc(p) + '" data-d="in">' + T('احسبها كلها على النشاط', 'Count all') + '</button>')]); });
      if (rows.length) h += sec(T('قيود الشركاء/العهد المختارين التي ليس فيها أي بند للنشاط (مجمّعة)', 'Selected people entries with no activity line (grouped)'), '<p style="font-size:12px;margin:0 0 6px">' + T('كل صف هو شخص واحد: عدد أسطره وإجمالي حركته ومدى تواريخه. غالبًا هذه مصروفات شخصية أو لأنشطة أخرى، لذلك الأصل أنها غير محسوبة. اضغط "احسبها كلها" فقط لو متأكد أنها كلها للنشاط. القرار يغيّر كل أرقام التقرير فورًا.', 'One row per person. Not counted by default. Press Count all only if they all belong to the activity.') + '</p>' + tbl([T('الحساب', 'Account'), T('عدد الأسطر', 'Lines'), T('إجمالي الحركة', 'Total movement'), T('من → إلى', 'From → to'), T('القرار', 'Decision')], rows)); }
    h += sec(T('نقاط غير واضحة (' + R.amb.length + ')', 'Ambiguous items (' + R.amb.length + ')'), R.amb.length ? tbl([T('القيد', 'Entry'), T('التاريخ', 'Date'), T('السبب', 'Why'), T('المبلغ', 'Amount')], R.amb.slice(0, 40).map(a => [esc(a.no), esc(a.date), esc(a.why), fmt(a.amt)])) : '<p style="margin:0;color:#0b6e4f">' + T('لا توجد قيود مختلطة ظاهرة.', 'No mixed entries found.') + '</p>');
    h += sec(T('كل حركات النشاط', 'All activity movements'), tbl([T('التاريخ', 'Date'), T('القيد', 'Entry'), T('الحساب', 'Account'), T('النوع', 'Type'), T('البيان', 'Narration'), T('المركز', 'Center'), T('مدين', 'Debit'), T('دائن', 'Credit')], R.lines.slice(0, 400).map(x => [esc(x.l.date), esc(x.l.no || ''), esc(x.l.code + ' - ' + x.l.acct), esc(x.r), esc(x.l.ds || ''), esc(x.l.cc || ''), fmt(x.l.dr || 0), fmt(x.l.cr || 0)])) + (R.lines.length > 400 ? '<div style="font-size:11px;color:#555">' + T('عُرض أول 400 سطر، والباقي في ملف Excel.', 'First 400 lines shown; all in Excel.') + '</div>' : ''));
    h += '<div style="font-size:12px;line-height:1.8;margin-top:8px">' + T('كيف تقرأ التقرير: الإيراد هو ما دخل للنشاط والمصروف ما خرج عليه، والفرق بينهما صافي النشاط. "داخل" و"خارج" هما حركة البنك والنقد في نفس قيود النشاط. جدول المدير والشركاء يبيّن من دفع أو استلم نيابة عن النشاط، وإن كان الصافي موجبًا فالحساب مدين وإن كان سالبًا فهو دائن. القيود في "نقاط غير واضحة" تخلط النشاط مع غيره، راجعها وقرر بنفسك.', 'How to read: revenue came in, expenses went out, the difference is net. Cash in/out is bank movement of the same entries. The manager/partner table shows who paid or received for the activity. Ambiguous entries mix the activity with others, review them.') + '</div>';
    return h + '<div style="font-size:11px;color:#555;line-height:1.7;margin-top:8px">' + T('طريقة الحساب: نأخذ كل قيد فيه سطر يخص النشاط، ثم نجمع كل أسطر القيد حسب نوع الحساب. الإيراد والمصروف يخصان أسطر النشاط نفسها فقط. حركة النقد والمدير والشركاء تشمل أسطر تلك القيود. تقرير آلي من القيود المحمّلة، راجعه قبل الاعتماد.', 'Method: every entry with a line tied to the activity is taken whole.') + '</div>' + foot() + '</div>';
  }
  function actXl(D) {
    const R = actData(D); if (!R.entries.length) return;
    const hd = ['التاريخ', 'القيد', 'كود الحساب', 'الحساب', 'النوع', 'البيان', 'المركز', 'مدين', 'دائن', 'يخص النشاط'], rows = [hd]; R.lines.forEach(x => rows.push([String(x.l.date), String(x.l.no || ''), String(x.l.code), String(x.l.acct), x.r, String(x.l.ds || ''), x.l.cc || '', +x.l.dr || 0, +x.l.cr || 0, x.hit ? 'نعم' : 'لا']));
    const n = rows.length, RG = c => 'Lines!$' + c + '$2:$' + c + '$' + n, FM = (f, v) => ({ t: 'n', f, v: +v || 0 });
    const sm = [['ميزانية مصغرة لنشاط: ' + ((ACT.cc || '').split('|').join('، ') + ' ' + (ACT.kw || '')).trim()], ['من', D.from, 'إلى', D.to], [], ['النوع', 'مدين', 'دائن', 'الصافي (مدين − دائن)']]; ['إيراد', 'مصروف', 'نقد/بنك', 'أصل', 'مجمع إهلاك', 'التزام', 'ملكية', 'شريك', 'مدير', 'عهدة', 'أخرى'].forEach(r => { const i = sm.length + 1; sm.push([r, FM('SUMIFS(' + RG('H') + ',' + RG('E') + ',A' + i + ')', R.roles[r].dr), FM('SUMIFS(' + RG('I') + ',' + RG('E') + ',A' + i + ')', R.roles[r].cr), FM('B' + i + '-C' + i, R.roles[r].dr - R.roles[r].cr)]); });
    sm.push(['الإجمالي', FM('SUM(B5:B15)', R.dr), FM('SUM(C5:C15)', R.cr), FM('B16-C16', R.dr - R.cr)], [], ['صافي النشاط (إيراد − مصروف لأسطر النشاط)', FM('SUMIFS(' + RG('I') + ',' + RG('E') + ',"إيراد",' + RG('J') + ',"نعم")-SUMIFS(' + RG('H') + ',' + RG('E') + ',"إيراد",' + RG('J') + ',"نعم")-(SUMIFS(' + RG('H') + ',' + RG('E') + ',"مصروف",' + RG('J') + ',"نعم")-SUMIFS(' + RG('I') + ',' + RG('E') + ',"مصروف",' + RG('J') + ',"نعم"))', R.rev - R.exp)], [], ['إعداد: أحمد المغازي ومحمد اللواتي'], ...(CO() ? [['الشركة: ' + CO()]] : []));
    const wb = XLSX.utils.book_new(), w1 = XLSX.utils.aoa_to_sheet(sm), w2 = XLSX.utils.aoa_to_sheet(rows); w1['!cols'] = [40, 16, 16, 20].map(x => ({ wch: x })); w2['!cols'] = [12, 10, 12, 34, 12, 40, 22, 14, 14, 12].map(x => ({ wch: x }));
    XLSX.utils.book_append_sheet(wb, w1, 'Summary'); XLSX.utils.book_append_sheet(wb, w2, 'Lines'); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    const RN = ['إيراد', 'مصروف', 'نقد/بنك', 'أصل', 'مجمع إهلاك', 'التزام', 'ملكية', 'شريك', 'مدير', 'عهدة', 'أخرى'], charts = [
      { type: 'col', title: 'الصافي حسب النوع (مدين − دائن)', name: 'الصافي', cat: 'Summary!$A$5:$A$15', val: 'Summary!$D$5:$D$15', cats: RN, vals: RN.map(r => R.roles[r].dr - R.roles[r].cr), anchor: [5, 2, 13, 19] },
      { type: 'col', title: 'إجمالي المدين حسب النوع', name: 'مدين', cat: 'Summary!$A$5:$A$15', val: 'Summary!$B$5:$B$15', cats: RN, vals: RN.map(r => R.roles[r].dr), anchor: [5, 20, 13, 37] }];
    (window.__xlsave ? window.__xlsave(wb, 'activity-report.xlsx', charts) : XLSX.writeFile(wb, 'activity-report.xlsx'));
  }
  function viewAct() {
    const D = data(); if (!D) { const D0 = reportData(), iss = D0 ? scopeIssue(D0) : ''; return '<div class="card"><h3>' + T('🧊 ميزانية مصغرة لنشاط', 'Activity mini balance sheet') + '</h3><p>' + (iss ? esc(iss) : T('ارفع ملف القيود أو اسحبه من دفترة أولًا.', 'Load the journal entries first.')) + '</p></div>'; }
    const ccs = Array.from(new Set((D.L || []).map(l => l.cc).filter(Boolean))).sort();
    const pps = Array.from(new Set((D.L || []).filter(l => ['شريك', 'مدير', 'عهدة'].includes(roleOf(l))).map(l => l.code + ' - ' + l.acct))).sort();
    return '<div class="card">' + periodBar() + '<div class="row" style="gap:8px;align-items:center"><label>' + T('مراكز التكلفة (اختر واحد أو أكثر)', 'Cost centers (pick one or more)') + ' <select id="ac-cc" multiple size="' + Math.min(6, Math.max(2, ccs.length)) + '">' + ccs.map(c => '<option value="' + esc(c) + '"' + (ACT.cc.split('|').includes(c) ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label> <label>' + T('أشخاص/شركاء مرتبطون بالنشاط', 'People tied to the activity') + ' <select id="ac-pp" multiple size="' + Math.min(6, Math.max(2, pps.length)) + '">' + pps.map(c => '<option value="' + esc(c) + '"' + (ACT.pp.split('|').includes(c) ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label> <label>' + T('أو كلمة', 'or keyword') + ' <input id="ac-kw" value="' + esc(ACT.kw) + '" placeholder="' + T('مثال: تكييف، تبريد (افصل بفاصلة)', 'e.g. AC, cooling (comma-separated)') + '"></label> <button class="btn" id="ac-go">' + T('عرض', 'Show') + '</button> <button class="btn" id="ac-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="ac-xl">⬇ Excel</button></div></div><div class="card" id="ex-body">' + actReport(D) + '</div>';
  }
  function bindAct() {
    bindPeriod(); const g = document.getElementById('ac-go'); if (g) g.onclick = () => { const c = document.getElementById('ac-cc'), k = document.getElementById('ac-kw'); ACT.cc = c ? Array.from(c.selectedOptions).map(o => o.value).join('|') : ''; ACT.kw = k ? k.value.trim() : ''; const q = document.getElementById('ac-pp'); ACT.pp = q ? Array.from(q.selectedOptions).map(o => o.value).join('|') : ''; window.__render(); };
    document.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { const p = b.dataset.pg, cur = String(ACT.inc || '').split('|').filter(Boolean).filter(x => x !== p); if (b.dataset.d === 'in') cur.push(p); ACT.inc = cur.join('|'); window.__render(); });
    const p = document.getElementById('ac-pdf'); if (p) p.onclick = () => { const D = data(); if (D) printNow(actReport(D, 1)); }; const x = document.getElementById('ac-xl'); if (x) x.onclick = () => { const D = data(); if (D) actXl(D); };
  }
  window.__ACTRPT = { set: (cc, kw, pp, inc) => { ACT.cc = cc || ''; ACT.kw = kw || ''; ACT.pp = pp || ''; ACT.inc = inc || ''; }, data: () => actData(data()), html: () => actReport(data()) };

  // ---- reviewer note per flagged group: checks the entry, the reference and the uploaded invoices, then gives a plain verdict
  function reviewCtx(D) {
    const ent = {}; (D.L || []).filter(nz).forEach(l => { (ent[l.ek] = ent[l.ek] || []).push(l); });
    const sig = ek => (ent[ek] || []).map(l => l.code + ':' + l.drc + ':' + l.crc).sort().join(',');
    let inv = null; try { const B = window.__ACCT && window.__ACCT.built; if (B && B.sales && B.sales.rows && B.sales.rows.length) { inv = {}; B.sales.rows.forEach(r => { const k = String(r['Invoice Number'] == null ? '' : r['Invoice Number']).trim(); if (!k) return; (inv[k] = inv[k] || { n: 0, tot: 0 }); inv[k].n++; inv[k].tot += +r['الإجمالي'] || 0; }); } } catch (e) { inv = null; }
    return { ent, sig, inv };
  }
  function reviewNote(g, X) {
    const eks = [...new Set(g.lines.map(l => l.ek))], nos = [...new Set(g.lines.map(l => l.no || ('سطر ' + l.row)))].join(' و');
    const src = [...new Set(g.lines.map(l => String(l.src || '').trim()).filter(Boolean))];
    const out = []; let score = 0; const amtTxt = fmt(g.amt);
    if (g.k === 'A') {
      const E = X.ent[eks[0]] || [], d = E.reduce((a, l) => a + (l.drc || 0), 0), c = E.reduce((a, l) => a + (l.crc || 0), 0);
      const bal = Math.abs(d - c) < 2;
      out.push(T('السطر ظهر ' + g.n + ' مرات جوه نفس القيد (' + nos + ') بنفس الحساب والمبلغ والبيان.', 'The line appears ' + g.n + ' times inside the same entry.'));
      if (bal) { const opp = E.filter(l => (g.debit ? (l.crc || 0) > 0 : (l.drc || 0) > 0)); out.push(T('القيد متزن، يعني الطرف التاني متكرر معاه أو في سطور تعوّضه: ممكن يكون بند اتكرر فعلًا (مثلًا نفس الصنف مرتين) أو القيد اتصدّر مرتين.', 'The entry balances, so the other side repeats too or compensates: either a genuine repeated item or a double export.')); score += 1; }
      else { out.push(T('والقيد مش متزن بعد التكرار: التكرار ده غالبًا هو سبب الخلل.', 'The entry is unbalanced with the repeat: the repeat is the likely cause.')); score += 3; }
    } else {
      const ds = [...new Set(g.lines.map(l => l.date))];
      out.push(T('نفس الحساب والمبلغ والتاريخ اتسجلوا في ' + eks.length + ' قيود مختلفة (' + nos + ').', 'Same account, amount and date were posted in ' + eks.length + ' different entries.'));
      const sg = [...new Set(eks.map(X.sig))];
      const noOf = ek => { const l = g.lines.find(x => x.ek === ek); return l ? (l.no || ('سطر ' + l.row)) : ek; };
      if (eks.length > 1 && sg.length === 1) { out.push(T('القيود دي متطابقة بالكامل سطر بسطر (نفس كل الحسابات والمبالغ): ده مؤشر قوي على تسجيل مزدوج.', 'These entries are identical line by line: strong sign of double posting.')); score += 3; }
      else if (eks.length > 1) { const bySig = {}; eks.forEach(k => { (bySig[X.sig(k)] = bySig[X.sig(k)] || []).push(noOf(k)); }); const grp = Object.values(bySig), same = grp.filter(x => x.length > 1), alone = grp.filter(x => x.length === 1).map(x => x[0]);
        if (same.length) { out.push(T('القيود ' + same.map(x => x.join(' و ')).join(' / ') + ' متطابقة سطر بسطر (مؤشر على تسجيل مزدوج)، لكن ' + alone.join(' و ') + ' مختلف في باقي السطور (حسابات أو مبالغ تانية)، فمش كلهم نفس العملية.', 'Entries ' + same.map(x => x.join(', ')).join(' / ') + ' match line by line, but ' + alone.join(', ') + ' differ in the other lines.')); score += 2; }
        else out.push(T('باقي سطور القيود مش متطابقة، فممكن تكون عمليات مختلفة وصدف إن نفس السطر اتكرر.', 'The rest of the entries differ, so they may be different operations.')); }
      if (src.length === 1 && g.k === 'B') { out.push(T('ونفس المرجع (' + src[0] + ') مسجّل في كل القيود دي: نفس المستند اتسجل أكتر من مرة.', 'The same reference (' + src[0] + ') is on all of them: the same document was posted more than once.')); score += 3; }
      else if (!src.length) out.push(T('مفيش رقم مرجع على السطور، فمفيش دليل يربطهم بمستند واحد.', 'No reference number, so nothing ties them to one document.'));
    }
    // uploaded invoices
    const cand = [...new Set(src.concat(g.lines.map(l => String(l.ds || '')).join(' ').match(/\d{3,}/g) || []))];
    if (X.inv) {
      const hit = cand.filter(k => X.inv[k]);
      if (hit.length) { const k = hit[0], iv = X.inv[k]; if (iv.n >= g.n) { out.push(T('الفاتورة ' + k + ' في ملف الفواتير المرفوع ظهرت ' + iv.n + ' مرات برضه، يعني العملية نفسها متكررة في المصدر: اتأكد من الفاتورة الأصلية.', 'Invoice ' + k + ' also appears ' + iv.n + ' times in the uploaded invoices file: the repeat exists in the source.')); score += 0; } else { out.push(T('الفاتورة ' + k + ' موجودة ' + iv.n + ' مرة بس في ملف الفواتير المرفوع بينما القيد ظهر ' + g.n + ' مرات: الزيادة غالبًا تكرار في القيود.', 'Invoice ' + k + ' appears only ' + iv.n + ' time(s) in the uploaded invoices file while the entry appears ' + g.n + ' times: the excess is likely a repeat in the ledger.')); score += 3; } }
      else out.push(T('مفيش فاتورة مرفوعة بأي رقم من السطور دي (' + (cand.slice(0, 3).join('، ') || 'لا أرقام') + ') للمقارنة.', 'No uploaded invoice matches any number on these lines.'));
    } else out.push(T('مفيش ملف فواتير مرفوع للمقارنة.', 'No invoices file uploaded to compare.'));
    const v = score >= 3 ? T('الخلاصة: غالبًا تكرار، راجع القيد وامسح الزايد. المبلغ الزايد المحتمل ' + fmt(g.stake) + '.', 'Verdict: likely a duplicate; check and remove the excess. Possible excess ' + fmt(g.stake) + '.') : score >= 1 ? T('الخلاصة: محتمل ومحتاج مراجعة الأصل قبل أي تعديل. المبلغ الزايد المحتمل ' + fmt(g.stake) + '.', 'Verdict: possible; check the original before changing anything. Possible excess ' + fmt(g.stake) + '.') : T('الخلاصة: غالبًا عمليات حقيقية مختلفة، مفيش دليل كفاية على التكرار. راجع المستند لو حابب.', 'Verdict: probably genuine separate operations; not enough evidence of a repeat.');
    return { text: out.join(' ') + ' ' + v, score };
  }
  const expl = g => T('محتمل: نفس الحساب والمبلغ والطرف ظهر ' + g.n + ' مرات؛ لو كانت مكررة فالمبلغ الزايد ' + fmt(g.stake) + '؛ راجع القيد الأصلي.', 'Possible: same account, amount and side shown ' + g.n + ' times; if repeated, the excess is ' + fmt(g.stake) + '; check the original entry.');
  const legend = () => '<div style="border:1px solid #c7d2fe;background:#f5f7ff;border-radius:8px;padding:8px 12px;margin:10px 0;font-size:12px;line-height:1.8"><b>' + T('شرح سريع', 'Quick legend') + '</b><br>' + T('<b>عدد مرات الظهور</b>: كم مرة ظهر نفس السطر (نفس الحساب والمبلغ والطرف). <b>المبلغ اللي ممكن يكون زايد</b>: لو السطور دي تكرار بالغلط فده المبلغ الزايد = المبلغ × (عدد المرات − 1). <b>رأي المراجع</b>: خلاصة بتقارن القيد والمرجع وملف الفواتير المرفوع (لو موجود) وتقول الأرجح تكرار ولا عمليات حقيقية. <b>أ / ب / ج</b>: ثلاث درجات تشابه من الأقوى للأضعف. كل ده احتمال وليس خطأ مؤكدًا، ممكن السطرين حقيقيين، راجع القيد الأصلي.', '<b>Times shown</b>: how many times the same line (same account, amount, side) appears. <b>Possibly excess amount</b>: if the lines are an accidental repeat, the excess = amount × (times − 1). <b>A / B / C</b>: three similarity levels, strongest to weakest. All of this is a possibility, not a confirmed error; both lines may be genuine.') + '</div>';

  // ---- entries with no attachment: uses an attachments column when the journal file has one, and/or a list of entry numbers that do have attachments
  const ATT = { list: null, hideAuto: false };
  try { const q = JSON.parse(localStorage.getItem('rh-attlist') || 'null'); if (Array.isArray(q)) ATT.list = q; } catch (e) { }
  const attSave = () => { try { if (ATT.list) localStorage.setItem('rh-attlist', JSON.stringify(ATT.list)); else localStorage.removeItem('rh-attlist'); } catch (e) { } };
  function attEntries(D) {
    const ent = {}, order = []; (D.L || []).forEach(l => { if (!ent[l.ek]) { ent[l.ek] = []; order.push(l.ek); } ent[l.ek].push(l); });
    const hasCol = (D.L || []).some(l => l.att !== undefined), lst = ATT.list && ATT.list.length ? new Set(ATT.list.map(String)) : null;
    if (!hasCol && !lst) return { mode: 'none', hasCol };
    const rows = []; let withAtt = 0, hid = 0;
    order.forEach(k => { const es = ent[k], no = es[0].no || '', lab = no || ('سطر ' + es[0].row); let has = false; if (hasCol) has = es.some(l => l.att > 0); if (!has && lst && no && lst.has(String(no))) has = true; if (has) { withAtt++; return; }
      const auto = es.some(l => l.src); if (ATT.hideAuto && auto) { hid++; return; }
      rows.push({ no: lab, date: es[0].date, ds: (es.find(l => l.ds) || {}).ds || '', amt: Math.round(es.reduce((t, l) => t + (l.dr || 0), 0) * 100) / 100, n: es.length, src: (es.find(l => l.src) || {}).src || '', auto }); });
    rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.no).localeCompare(String(b.no), undefined, { numeric: true }));
    return { mode: hasCol && lst ? 'both' : hasCol ? 'col' : 'list', rows, total: order.length, withAtt, hid, hasCol };
  }
  function attSection(D) {
    const A = attEntries(D); if (A.mode === 'none') return '';
    const srcTxt = A.mode === 'col' ? T('المصدر: عمود المرفقات في ملف القيود.', 'Source: the attachments column in the journal file.') : A.mode === 'list' ? T('المصدر: قائمة أرقام القيود اللي لها مرفقات والتي أدخلتها (الملف نفسه لا يحمل معلومة المرفقات). القيد الغايب عن القائمة يُعد بلا مرفق، فتأكد إن القائمة كاملة.', 'Source: the list of entry numbers with attachments that you supplied (the file itself carries no attachment data). An entry missing from the list counts as having none, so make sure the list is complete.') : T('المصدر: عمود المرفقات في الملف، مع قائمة أرقام القيود التي أدخلتها.', 'Source: the file attachments column plus the list you supplied.');
    let b = '<div style="font-size:12px;color:#555;margin-bottom:6px">' + srcTxt + '</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">' + card(T('عدد القيود في الفترة', 'Entries in period'), A.total, '#1f77b4') + card(T('لها مرفقات', 'With attachments'), A.withAtt, '#2ca02c') + card(T('بلا مرفقات', 'Without attachments'), A.rows.length + A.hid, '#c2185b') + '</div>';
    if (A.hid) b += '<div style="font-size:12px;color:#555;margin-bottom:6px">' + T(A.hid + ' قيد ناتج تلقائيًا من مستند مصدر (فاتورة...) مُخفى من القائمة.', A.hid + ' auto-generated entries (from a source document) are hidden from the list.') + '</div>';
    b += A.rows.length ? tbl([T('رقم القيد', 'Entry no.'), T('التاريخ', 'Date'), T('البيان', 'Narration'), T('إجمالي المدين', 'Total debit'), T('عدد الأسطر', 'Lines'), T('مصدر القيد', 'Source')], A.rows.map(r => [esc(r.no), esc(r.date), esc(r.ds), fmt(r.amt), r.n, esc(r.src ? (r.src + (r.auto ? '' : '')) : T('يدوي', 'Manual'))])) : '<p style="color:#0b6e4f;font-weight:700">' + T('كل القيود في الفترة لها مرفقات.', 'Every entry in the period has an attachment.') + '</p>';
    return sec(T('قيود بلا مرفقات (للمراجعة)', 'Entries without attachments (for review)'), b);
  }
  function attControls(D) {
    const A = attEntries(D); const st = A.hasCol ? T('✓ الملف يحمل عمود مرفقات، والتحليل تلقائي.', '✓ The file has an attachments column; the analysis is automatic.') : T('الملف لا يحمل معلومة المرفقات (دفترة لا تعرضها في تصدير القيود). الصق هنا أرقام القيود اللي لها مرفقات، وأنا أطلّع القيود الباقية.', 'The file carries no attachment data. Paste the entry numbers that do have attachments and the rest are listed.');
    return '<div class="card" data-noflt="1"><h3>' + T('📎 تحليل المرفقات', '📎 Attachments check') + '</h3><div class="hint">' + st + '</div><div class="row"><textarea id="att-txt" rows="3" style="flex:1;min-width:220px" placeholder="' + T('أرقام القيود اللي لها مرفقات: مفصولة بمسافة أو فاصلة أو سطر جديد', 'Entry numbers that have attachments: separated by space, comma or new line') + '">' + esc((ATT.list || []).join(' ')) + '</textarea></div><div class="row"><button class="btn" id="att-go">' + T('حلّل', 'Analyse') + '</button><label class="btn" style="cursor:pointer">' + T('⬆ رفع قائمة (Excel / CSV)', '⬆ Upload list (Excel / CSV)') + '<input type="file" id="att-up" accept=".xlsx,.xls,.csv,.txt" style="display:none"></label><label style="font-size:13px"><input type="checkbox" id="att-auto"' + (ATT.hideAuto ? ' checked' : '') + '> ' + T('أخفِ القيود الناتجة تلقائيًا من فواتير ومستندات', 'Hide entries generated automatically from invoices and documents') + '</label><button class="btn" id="att-clr">' + T('مسح القائمة', 'Clear list') + '</button></div></div>';
  }
  function attBind() {
    const g = document.getElementById('att-go'); if (g) g.onclick = () => { const t = document.getElementById('att-txt').value; ATT.list = [...new Set(t.split(/[\s,;،]+/).map(x => x.trim()).filter(Boolean))]; attSave(); window.__render(); };
    const c = document.getElementById('att-clr'); if (c) c.onclick = () => { ATT.list = null; attSave(); window.__render(); };
    const a = document.getElementById('att-auto'); if (a) a.onchange = () => { ATT.hideAuto = a.checked; window.__render(); };
    const u = document.getElementById('att-up'); if (u) u.onchange = async () => { const f = u.files[0]; if (!f) return; try { const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' }); const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); const hi = aoa.findIndex(r => r.some(x => /رقم القيد|entry|journal/i.test(String(x)))); let col = 0, from = 0; if (hi >= 0) { col = aoa[hi].findIndex(x => /رقم القيد|entry|journal/i.test(String(x))); from = hi + 1; } const set = new Set(ATT.list || []); aoa.slice(from).forEach(r => { const v = String(r[col] == null ? '' : r[col]).trim(); if (v) set.add(v); }); ATT.list = [...set]; attSave(); window.__render(); } catch (e) { window.__H && __H.toast('تعذّر قراءة الملف.'); } };
  }
  window.__ATTCHK = attEntries;
  function notesReport(D) {
    const G = dupGroups(D.L), DT = dupTotals(G), lines = DT.lines, RX = reviewCtx(D);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('تقرير الشركةحظات (تكرارات محتملة، وليست أخطاء مؤكدة)', 'Review report (possible repeats, not confirmed errors)') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D) + legend();
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('عدد المجموعات المشتبه بها', 'Suspected groups'), G.length, '#c2185b') + card(T('عدد الأسطر داخلها', 'Lines inside them'), lines, '#1f77b4') + card(T('اللي ممكن يكون زايد: طرف المدين', 'Possibly excess: debit side'), fmt(DT.dr), '#d62728') + card(T('اللي ممكن يكون زايد: طرف الدائن', 'Possibly excess: credit side'), fmt(DT.cr), '#ff7f0e') + '</div>';
    const DEP = depSection(D) + attSection(D);
    if (!G.length) return h + DEP + '<p style="color:#0b6e4f;font-weight:700">' + T('لا توجد تكرارات مشتبه بها في الفترة المحمّلة.', 'No suspected repeats in the loaded period.') + '</p>' + foot() + '</div>';
    [['A', '#c2185b'], ['B', '#ff7f0e'], ['C', '#7f7f7f']].forEach(([k, col]) => {
      const gs = G.filter(g => g.k === k); if (!gs.length) return;
      h += sec(gs[0].lab + ' (' + gs.length + ')', '<div class="audit-scroll">' + tbl([T('رقم القيد', 'Entry no.'), T('التاريخ', 'Date'), T('الحساب', 'Account'), T('البيان', 'Narration'), T('الطرف', 'Side'), T('المبلغ', 'Amount'), T('عدد مرات الظهور', 'Times shown'), T('سطر الملف', 'File rows'), T('المبلغ اللي ممكن يكون زايد', 'Possibly excess amount'), T('رأي المراجع', 'Reviewer note')], gs.map(g => ['<b>🧾 ' + esc(g.lines.map(l => l.no || ('سطر ' + l.row)).filter((v, i, a) => a.indexOf(v) === i).join('، ')) + '</b>', esc(g.date), esc(g.acct), esc(g.ds), g.side, fmt(g.amt), g.n, esc(g.lines.map(l => l.row).join('، ')), fmt(g.stake), esc(reviewNote(g, RX).text)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '', '', '', '', '', '<b>' + gs.reduce((t, g) => t + g.n, 0) + '</b>', '', '<b>' + T('مدين ', 'Dr ') + fmt(gs.filter(g => g.debit).reduce((t, g) => t + g.stake, 0)) + ' / ' + T('دائن ', 'Cr ') + fmt(gs.filter(g => !g.debit).reduce((t, g) => t + g.stake, 0)) + '</b>', '']]), 'audit-tbl dup-tbl') + '</div>');
    });
    return h + DEP + '<div style="font-size:11px;color:#555;line-height:1.7;margin-top:8px">' + T('طريقة القراءة: كل صف مجموعة أسطر متشابهة. المبلغ اللي ممكن يكون زايد = المبلغ × (عدد مرات الظهور − 1)، ويظهر طرف المدين وطرف الدائن منفصلين لأن القيد المزدوج يظهر على الطرفين. كل مستوى (أ/ب/ج) يُفحص بشكل مستقل وقد يتكرر السطر نفسه في أكثر من مستوى، لكن الأرقام الإجمالية في الأعلى تعدّ كل سطر مرة واحدة. استُبعدت أزواج العكس (نفس المبلغ بطرف معاكس). هذه تكرارات محتملة وليست خطأ مؤكدًا: قد يكون السطران حقيقيين، راجع القيد.', 'How to read: each row is a group of similar lines. Possibly excess = amount × (times shown − 1), debit and credit sides are shown separately because a doubled entry appears on both. Each level (A/B/C) is checked independently and a line can appear in more than one level, but the headline totals count each line once. Reversal pairs (same amount, opposite side) are excluded. These are possible repeats, not confirmed errors: both lines may be genuine; check the entry.') + '</div>' + foot() + '</div>';
  }
  function notesXl(D) {
    const RX = reviewCtx(D), G = dupGroups(D.L), hd = ['النوع', 'القيد', 'التاريخ', 'الحساب', 'البيان', 'الطرف', 'المبلغ', 'عدد مرات الظهور', 'سطر الملف', 'المبلغ اللي ممكن يكون زايد (مبلغ × (عدد − 1))', 'رأي المراجع'];
    const rows = [['تقرير الشركةحظات (تكرارات مشتبه بها)'], ['من', D.from, 'إلى', D.to], [], hd];
    G.forEach(g => { const r = rows.length + 1; rows.push([g.lab, g.lines.map(l => l.no || ('سطر ' + l.row)).filter((v, i, a) => a.indexOf(v) === i).join(', '), g.date, g.acct, g.ds, g.side, g.amt, g.n, g.lines.map(l => l.row).join(', '), { t: 'n', f: 'G' + r + '*(H' + r + '-1)', v: g.stake }, reviewNote(g, RX).text]); });
    const last = rows.length, DT = dupTotals(G);
    rows.push([], ['اللي ممكن يكون زايد: طرف المدين (كل سطر مرة واحدة)', '', '', '', '', '', '', '', '', DT.dr], ['اللي ممكن يكون زايد: طرف الدائن (كل سطر مرة واحدة)', '', '', '', '', '', '', '', '', DT.cr], ['ملاحظة: تكرارات محتملة وليست أخطاء مؤكدة. المستويات أ/ب/ج مستقلة وقد تتداخل.'], [], ['إعداد: أحمد المغازي ومحمد اللواتي'], ...(CO() ? [['الشركة: ' + CO()]] : []));
    const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [34, 12, 12, 36, 40, 8, 14, 10, 16, 20].map(x => ({ wch: x }));
    const det = [['النوع', 'القيد', 'التاريخ', 'الحساب', 'البيان', 'مدين', 'دائن', 'سطر الملف', 'المصدر']]; G.forEach(g => g.lines.forEach(l => det.push([g.lab, l.no, l.date, l.code + ' - ' + l.acct, l.ds, +l.dr || 0, +l.cr || 0, l.row || '', l.src || ''])));
    det.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (CO()) det.push(['الشركة: ' + CO()]); const w2 = XLSX.utils.aoa_to_sheet(det); w2['!cols'] = [34, 12, 12, 36, 40, 12, 12, 10, 14].map(x => ({ wch: x }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Notes'); XLSX.utils.book_append_sheet(wb, w2, 'Lines'); { const A = attEntries(D); if (A.mode !== 'none') { const at = [['قيود بلا مرفقات'], ['من', D.from, 'إلى', D.to], [], ['رقم القيد', 'التاريخ', 'البيان', 'إجمالي المدين', 'عدد الأسطر', 'مصدر القيد']]; A.rows.forEach(r => at.push([r.no, r.date, r.ds, r.amt, r.n, r.src || 'يدوي'])); at.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (CO()) at.push(['الشركة: ' + CO()]); const wa = XLSX.utils.aoa_to_sheet(at); wa['!cols'] = [14, 12, 44, 14, 10, 16].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, wa, 'NoAttachments'); } } { const R = depChecks(D), dp = [['فحص الأصول الثابتة والإهلاك (تنبيهات للمراجعة، لا تسجيل)'], ['الشركةحظة', 'القيد / الحساب', 'المبلغ', 'الشرح']]; R.items.forEach(x => dp.push([x.t, x.d, x.a, x.n])); dp.push([], ['قيد إهلاك مقترح (لا يُسجَّل بدون موافقتك)', 'مدين', 'دائن', 'المبلغ', 'العمر (سنة)', 'الأشهر']); R.prop.forEach(p => dp.push([p.asset, p.dr, p.cr, p.amt, p.life, p.months])); dp.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (CO()) dp.push(['الشركة: ' + CO()]); const w3 = XLSX.utils.aoa_to_sheet(dp); w3['!cols'] = [44, 40, 30, 14, 12, 10].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w3, 'Depreciation'); } wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' }; (window.__xlsave ? window.__xlsave(wb, 'review-notes.xlsx') : XLSX.writeFile(wb, 'review-notes.xlsx'));
  }
  function viewNotes() {
    const D = dataAudit(); if (!D) return '<div class="card"><h3>' + T('🔎 تقرير الشركةحظات', '🔎 Review report') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file (or pull it from Daftra), then open this report.') + '</p></div>';
    return '<div class="card">' + periodBar() + '<div class="row"><button class="btn" id="nt-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="nt-xl">⬇ Excel</button></div></div>' + attControls(D) + '<div class="card" id="ex-body">' + notesReport(D) + '</div>';
  }
  function bindNotes() {
    bindPeriod(); attBind();
    const p = document.getElementById('nt-pdf'); if (p) p.onclick = () => { const D = dataAudit(); if (D) printNow(notesReport(D)); };
    const x = document.getElementById('nt-xl'); if (x) x.onclick = () => { const D = dataAudit(); if (D) notesXl(D); };
  }
  // ===== Division split: one ledger that holds several companies. Rules assign each entry to exactly one division.
  const DVK = 'rh_divs_v1', DV_DEF = { divs: [{ id: 'ad', name: 'الدعاية والإعلان' }, { id: 'ac', name: 'التكييفات' }, { id: 'ct', name: 'المقاولات' }], rules: [] };
  let DV = (() => { try { const j = JSON.parse(localStorage.getItem(DVK)); if (j && Array.isArray(j.divs) && Array.isArray(j.rules)) return j; } catch (e) { } return JSON.parse(JSON.stringify(DV_DEF)); })();
  const dvSave = () => { try { localStorage.setItem(DVK, JSON.stringify(DV)); } catch (e) { } };
  const ekOf2 = l => l.ek || l.no || ('r' + l.row), dvName = id => (DV.divs.find(d => d.id === id) || {}).name || id, TIER = { ent: 4, cc: 3, acct: 2, kw: 1 };
  const isVat = l => /ضريب|vat/i.test(l.acct || ''), PAYR = ['نقد/بنك', 'شريك', 'مدير', 'عهدة'];
  const dvMatch = (r, l) => r.t === 'ent' ? ekOf2(l) === r.v : r.t === 'cc' ? l.cc === r.v : r.t === 'acct' ? (l.code + ' - ' + l.acct) === r.v : nrm((l.cc || '') + ' ' + l.acct + ' ' + (l.ds || '')).includes(nrm(r.v));
  const RT = { ent: 'قيد محدد', cc: 'مركز تكلفة', acct: 'حساب', kw: 'كلمة' };
  function dvAssign(L) {
    const by = {}; L.forEach(l => { const k = ekOf2(l); (by[k] = by[k] || []).push(l); });
    const A = { by, asg: {}, conf: [], un: [], keys: Object.keys(by) };
    A.keys.forEach(k => { const es = by[k]; let best = 0, set = new Set();
      DV.rules.forEach(r => { const t = TIER[r.t] || 1; if (!es.some(l => dvMatch(r, l))) return; if (t > best) { best = t; set = new Set(); } if (t === best) set.add(r.d); });
      if (set.size === 1) A.asg[k] = Array.from(set)[0]; else if (set.size > 1) A.conf.push({ k, ds: Array.from(set).sort() }); else A.un.push(k); });
    return A;
  }
  function dvStats(keys, by) {
    const S = { n: keys.length, rev: 0, exp: 0, cap: 0, vat: 0, payNew: 0, paySet: 0, cashOut: 0, cashIn: 0, partner: 0, mgr: 0, trans: 0, nTrans: 0, nMixed: 0, pay: {}, oth: 0, move: 0, liab: 0, cash: 0 };
    keys.forEach(k => { let cost = 0, liab = 0, oth = 0, mv = 0;
      by[k].forEach(l => { const r = roleOf(l), n = (l.dr || 0) - (l.cr || 0); S.move += l.dr || 0; mv += l.dr || 0;
        if (r === 'مصروف') { S.exp += n; cost += Math.abs(n); } else if (r === 'إيراد') { S.rev -= n; cost += Math.abs(n); } else if (r === 'أصل') { if (isVat(l)) S.vat += n; else S.cap += n; cost += Math.abs(n); }
        else if (r === 'التزام') { liab += Math.abs(n); if (n < 0) S.payNew -= n; else S.paySet += n; }
        else if (r === 'نقد/بنك') { if (n < 0) S.cashOut -= n; else S.cashIn += n; }
        else if (r === 'شريك') S.partner -= n; else if (r === 'مدير' || r === 'عهدة') S.mgr -= n; else { oth += n; S.oth += n; }
        if (PAYR.includes(r)) { const a = l.code + ' - ' + l.acct; S.pay[a] = S.pay[a] || { r, v: 0 }; S.pay[a].v -= n; } });
      if (!cost && !liab) { S.trans += mv; S.nTrans++; } else if (cost && Math.abs(oth) > 0.004) S.nMixed++; });
    S.liab = S.payNew - S.paySet; S.cash = S.cashOut - S.cashIn; return S;
  }
  const uniq = a => a.filter((v, i) => a.indexOf(v) === i);
  function dvWords(es) {
    const what = [], pay = [], liab = []; let amt = 0, rv = 0, cost = 0, lb = 0;
    es.forEach(l => { const r = roleOf(l), n = (l.dr || 0) - (l.cr || 0);
      if (r === 'مصروف' || (r === 'أصل' && !isVat(l))) { amt += n; cost++; if (n > 0) what.push(l.acct); } else if (r === 'إيراد') { rv -= n; cost++; } else if (r === 'أصل') cost++;
      else if (r === 'التزام') { lb++; liab.push((n < 0 ? T('التزام مستحق للمورد ', 'Payable to ') : T('سداد للمورد ', 'Payment to supplier ')) + l.acct + ' ' + fmt(Math.abs(n))); }
      else if (PAYR.includes(r) && Math.abs(n) > 0.004) pay.push(n < 0 ? (r === 'نقد/بنك' ? T('دُفع نقدًا فعليًا من ', 'Cash paid from ') : r === 'شريك' ? T('دُفع من حساب الشريك ', 'Paid from partner account ') : T('دُفع من العهدة/المدير ', 'Paid from custody ')) + l.acct + ' ' + fmt(-n) : (r === 'نقد/بنك' ? T('دخل إلى ', 'Received in ') : T('استلم/سحب ', 'Received by ')) + l.acct + ' ' + fmt(n)); });
    const d = (es.find(l => l.ds) || {}).ds || '', p = [];
    if (!cost && !lb) p.push(T('تحويل غير مصنّف (ليس مصروفًا)', 'Unclassified transfer (not an expense)'));
    if (Math.abs(rv) > 0.004) p.push(T('إيراد ', 'Revenue ') + fmt(rv));
    if (Math.abs(amt) > 0.004) p.push(T('مصروف مستحق/مشتريات ', 'Expense incurred ') + fmt(amt) + T(' على ', ' on ') + uniq(what).slice(0, 3).join('، '));
    liab.slice(0, 2).forEach(x => p.push(x)); pay.slice(0, 3).forEach(x => p.push(x));
    return p.join(' | ') + (d ? ' | ' + String(d).slice(0, 90) : '');
  }
  const mainAcct = es => { let b = null, bv = -1; es.forEach(l => { const r = roleOf(l); if (['مصروف', 'أصل', 'إيراد', 'التزام'].includes(r) && !isVat(l)) { const v = (l.dr || 0) + (l.cr || 0); if (v > bv) { bv = v; b = l; } } }); if (!b) es.forEach(l => { const v = (l.dr || 0) + (l.cr || 0); if (v > bv) { bv = v; b = l; } }); return b ? b.code + ' - ' + b.acct : '-'; };
  const dvEntNo = es => es[0].no || ('سطر ' + es[0].row);
  const dvStat = (S) => ({ spent: S.exp + S.cap + S.vat });
  function dvTie(D, A) {
    const L = D.L || [], all = dvStats(A.keys, A.by), rows = [], tot = { n: 0, exp: 0, cap: 0, vat: 0, rev: 0 };
    DV.divs.forEach(d => { const ks = A.keys.filter(k => A.asg[k] === d.id), S = dvStats(ks, A.by); rows.push({ name: d.name, S }); });
    const un = dvStats(A.un, A.by), cf = dvStats(A.conf.map(c => c.k), A.by); rows.push({ name: T('غير موزّع', 'Unassigned'), S: un, warn: A.un.length > 0 }); rows.push({ name: T('متعارض (أكثر من نشاط)', 'Conflicting'), S: cf, warn: A.conf.length > 0 });
    rows.forEach(r => ['n', 'exp', 'cap', 'vat', 'rev', 'liab', 'cash', 'partner'].forEach(f => tot[f] = (tot[f] || 0) + r.S[f]));
    const seen = new Set(); let dup = 0; A.keys.forEach(k => { const c = (A.asg[k] ? 1 : 0) + (A.conf.some(x => x.k === k) ? 1 : 0) + (A.un.includes(k) ? 1 : 0); if (c !== 1) dup++; seen.add(k); });
    const close = f => Math.abs((tot[f] || 0) - all[f]) < 0.01, ok = tot.n === all.n && ['exp', 'cap', 'vat', 'rev', 'liab', 'cash', 'partner'].every(close) && dup === 0;
    return { rows, all, tot, ok, dup, lines: L.length };
  }
  const dvCards = S => '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">' + card(T('مصروف مستحق', 'Expense incurred'), fmt(S.exp), '#d62728') + card(T('مشتريات أصول (ليست مصروفًا)', 'Asset purchases'), fmt(S.cap), '#1f77b4') + card(T('التزام موردين متبقٍ', 'Supplier payable'), fmt(S.liab), '#9467bd') + card(T('نقد دُفع فعليًا', 'Cash actually paid'), fmt(S.cash), '#0b6e4f') + card(T('مدفوع من حسابات الشركاء', 'Paid from partner accounts'), fmt(S.partner), '#ff7f0e') + card(T('الإيراد', 'Revenue'), fmt(S.rev), '#2ca02c') + '</div>';
  function dvDivReport(d, A, D) {
    const ks = A.keys.filter(k => A.asg[k] === d.id), S = dvStats(ks, A.by);
    let h = '<div style="margin:16px 0;page-break-before:always"><h2 style="color:#14285a;margin:0">' + T('ميزانية مصغرة: ', 'Mini balance sheet: ') + esc(d.name) + '</h2><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + T(' | عدد القيود: ', ' | entries: ') + S.n + '</div>';
    if (!S.n) return h + '<p>' + T('لا توجد قيود موزّعة على هذا النشاط بعد. أضف قواعد في الأعلى.', 'No entries assigned yet.') + '</p></div>';
    h += dvCards(S);
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13px;line-height:1.9;margin:8px 0"><b>' + T('بالكلام العادي: ', 'In plain words: ') + '</b>' + T('النشاط تحمّل مصروفًا مستحقًا ' + fmt(S.exp) + (S.cap ? ' وشراء أصول ' + fmt(S.cap) + ' (ليس مصروفًا)' : '') + (S.vat ? ' وضريبة مدخلات ' + fmt(S.vat) + ' (تُسترد)' : '') + '. المصروف المستحق لا يعني أنه دُفع: المتبقي على الموردين ' + fmt(S.liab) + '. الذي خرج فعليًا من البنك والنقد ' + fmt(S.cash) + '. والمدفوع من حسابات الشركاء ' + fmt(S.partner) + ' (هذا تمويل من الشركاء وليس خروج نقد من الشركة)' + (S.mgr ? '، والمدفوع من العهد والمدير ' + fmt(S.mgr) : '') + '.' + (S.rev ? ' وإيراد النشاط ' + fmt(S.rev) + '.' : ' ولا يوجد إيراد مسجّل.') + ' هذه ليست مجاميع المدين والدائن للقيود.', 'Expense incurred is not necessarily paid. Cash paid, supplier payable and partner-funded amounts are shown separately.') + '</div>';
    const pr = Object.keys(S.pay).map(a => [esc(a), esc(S.pay[a].r), S.pay[a].v >= 0 ? fmt(S.pay[a].v) : '', S.pay[a].v < 0 ? fmt(-S.pay[a].v) : '']);
    h += sec(T('كيف سُدّد؟ وما الذي لم يُسدَّد؟', 'How was it settled?'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [[T('مصروف مستحق', 'Expense incurred'), fmt(S.exp)], [T('مشتريات أصول', 'Asset purchases'), fmt(S.cap)], [T('ضريبة مدخلات', 'Input VAT'), fmt(S.vat)], [T('التزام موردين جديد (فواتير آجلة)', 'New supplier payable'), fmt(S.payNew)], [T('سُدد للموردين (من هذه القيود)', 'Paid to suppliers'), fmt(S.paySet)], ['<b>' + T('رصيد الموردين المتبقي', 'Supplier payable left') + '</b>', '<b>' + fmt(S.liab) + '</b>'], ['<b>' + T('نقد/بنك دُفع فعليًا (صافي)', 'Cash actually paid (net)') + '</b>', '<b>' + fmt(S.cash) + '</b>'], [T('مدفوع من حسابات الشركاء', 'Paid from partner accounts'), fmt(S.partner)], [T('مدفوع من العهد/المدير', 'Paid from custody/manager'), fmt(S.mgr)], [T('تحويلات غير مصنّفة (' + S.nTrans + ' قيد، ليست مصروفًا)', 'Unclassified transfers'), fmt(S.trans)], [T('قيود مختلطة غير مطابقة (' + S.nMixed + ')', 'Unreconciled mixed entries'), S.nMixed ? '<b style="color:#c2185b">' + S.nMixed + '</b>' : '0']]) + (pr.length ? '<div style="height:8px"></div>' + tbl([T('الحساب', 'Account'), T('النوع', 'Type'), T('دفع / موّل النشاط', 'Paid / funded'), T('استلم / سحب', 'Received / withdrew')], pr) : '') + '<p style="font-size:11px;color:#555;margin:4px 0">' + T('"نقد دُفع فعليًا" يخص البنك والنقد فقط. أي دفع من حساب شريك يظهر في سطر الشركاء لأن الشريك هو من دفع وله مبلغ عند الشركة. فاتورة المورد غير المسددة تظهر مصروفًا والتزامًا ولا تظهر نقدًا.', 'Cash covers bank/cash only. Partner payments are partner funding.') + '</p>');
    h += '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin:8px 0">' + bars([[T('مصروف مستحق', 'Expense incurred'), S.exp, '#d62728'], [T('أصول', 'Assets'), S.cap, '#1f77b4'], [T('التزام موردين', 'Supplier payable'), S.liab, '#9467bd'], [T('نقد دُفع', 'Cash paid'), S.cash, '#0b6e4f'], [T('من الشركاء', 'Partners'), S.partner, '#ff7f0e'], [T('الإيراد', 'Revenue'), S.rev, '#2ca02c']]) + '</div>';
    h += sec(T('كل قيد بالكلام (' + S.n + ')', 'Entries in words'), tbl([T('التاريخ', 'Date'), T('القيد', 'No.'), T('ماذا حدث', 'What happened')], ks.slice(0, 500).map(k => [esc(A.by[k][0].date), esc(dvEntNo(A.by[k])), esc(dvWords(A.by[k]))])));
    return h + '</div>';
  }
  function dvReport(D, pr) {
    const A = dvAssign(D.L || []), TI = dvTie(D, A);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('فصل الأنشطة: ميزانية مصغرة لكل نشاط', 'Division split: mini balance sheet per division') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    h += sec(T('مطابقة: مجموع الأنشطة = كل دفتر الأستاذ', 'Tie-out: divisions add up to the whole ledger'), tbl([T('النشاط', 'Division'), T('عدد القيود', 'Entries'), T('مصروف مستحق', 'Expense incurred'), T('أصول', 'Assets'), T('ضريبة مدخلات', 'Input VAT'), T('التزام موردين', 'Supplier payable'), T('نقد دُفع', 'Cash paid'), T('من الشركاء', 'Partners'), T('إيراد', 'Revenue')], TI.rows.map(r => [(r.warn ? '<b style="color:#c2185b">' : '') + esc(r.name) + (r.warn ? '</b>' : ''), r.S.n, fmt(r.S.exp), fmt(r.S.cap), fmt(r.S.vat), fmt(r.S.liab), fmt(r.S.cash), fmt(r.S.partner), fmt(r.S.rev)]).concat([['<b>' + T('مجموع الأنشطة', 'Sum of divisions') + '</b>', '<b>' + TI.tot.n + '</b>', '<b>' + fmt(TI.tot.exp) + '</b>', '<b>' + fmt(TI.tot.cap) + '</b>', '<b>' + fmt(TI.tot.vat) + '</b>', '<b>' + fmt(TI.tot.liab) + '</b>', '<b>' + fmt(TI.tot.cash) + '</b>', '<b>' + fmt(TI.tot.partner) + '</b>', '<b>' + fmt(TI.tot.rev) + '</b>'], ['<b>' + T('كل الدفتر', 'Whole ledger') + '</b>', '<b>' + TI.all.n + '</b>', '<b>' + fmt(TI.all.exp) + '</b>', '<b>' + fmt(TI.all.cap) + '</b>', '<b>' + fmt(TI.all.vat) + '</b>', '<b>' + fmt(TI.all.liab) + '</b>', '<b>' + fmt(TI.all.cash) + '</b>', '<b>' + fmt(TI.all.partner) + '</b>', '<b>' + fmt(TI.all.rev) + '</b>']])) + '<div style="font-size:12px;margin-top:6px;color:' + (TI.ok ? '#0b6e4f' : '#c2185b') + '">' + (TI.dup ? T('تحذير: ' + TI.dup + ' قيد محسوب أكثر من مرة أو لا مكان له.', 'Warning: some entries counted twice or nowhere.') : T('كل قيد محسوب في مكان واحد فقط.', 'Every entry is counted in exactly one place.')) + ' ' + (TI.ok ? T('المجاميع تطابق الدفتر كله.', 'Totals match the whole ledger.') : T('المجاميع لا تطابق: راجع.', 'Totals do not match.')) + (A.un.length ? T(' المبلغ غير الموزّع ' + fmt(TI.rows[DV.divs.length].S.exp + TI.rows[DV.divs.length].S.cap) + ' (' + A.un.length + ' قيد) يحتاج قرارك.', ' Unassigned amounts need your decision.') : T(' لا توجد قيود غير موزّعة.', ' Nothing unassigned.')) + '</div>');
    DV.divs.forEach(d => { h += dvDivReport(d, A, D); });
    h += '<div style="font-size:11px;color:#555;line-height:1.7;margin-top:8px">' + T('طريقة التوزيع: كل قيد يذهب إلى نشاط واحد حسب القواعد المحفوظة (مركز التكلفة أقوى، ثم الحساب، ثم الكلمة). لو تعارضت قاعدتان من نفس القوة يظهر القيد في "متعارض". ما لا تنطبق عليه قاعدة يظهر في "غير موزّع".', 'Each entry goes to one division by saved rules.') + '</div>';
    return h + foot() + '</div>';
  }
  function dvXl(D) {
    const A = dvAssign(D.L || []), TI = dvTie(D, A), wb = XLSX.utils.book_new(), sm = [['فصل الأنشطة'], ['من', D.from, 'إلى', D.to], [], ['النشاط', 'عدد القيود', 'مصروف مستحق', 'مشتريات أصول', 'ضريبة مدخلات', 'التزام موردين', 'نقد دُفع فعليًا', 'مدفوع من حسابات الشركاء', 'إيراد']];
    TI.rows.forEach(r => sm.push([r.name, r.S.n, r.S.exp, r.S.cap, r.S.vat, r.S.liab, r.S.cash, r.S.partner, r.S.rev])); sm.push(['مجموع الأنشطة', TI.tot.n, TI.tot.exp, TI.tot.cap, TI.tot.vat, TI.tot.liab, TI.tot.cash, TI.tot.partner, TI.tot.rev], ['كل الدفتر', TI.all.n, TI.all.exp, TI.all.cap, TI.all.vat, TI.all.liab, TI.all.cash, TI.all.partner, TI.all.rev], [], ['إعداد: أحمد المغازي ومحمد اللواتي'], ...(CO() ? [['الشركة: ' + CO()]] : []));
    const w0 = XLSX.utils.aoa_to_sheet(sm); w0['!cols'] = [30, 12, 16, 16, 16, 16, 16, 20, 16].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w0, 'Summary');
    const sheet = (nm, ks) => { const rows = [['التاريخ', 'القيد', 'ماذا حدث', 'مصروف مستحق', 'مشتريات أصول', 'ضريبة مدخلات', 'التزام موردين', 'نقد دُفع فعليًا', 'من حسابات الشركاء', 'إيراد']]; ks.forEach(k => { const S = dvStats([k], A.by); rows.push([String(A.by[k][0].date), String(dvEntNo(A.by[k])), dvWords(A.by[k]), S.exp, S.cap, S.vat, S.liab, S.cash, S.partner, S.rev]); }); const w = XLSX.utils.aoa_to_sheet(rows); w['!cols'] = [12, 10, 90, 14, 14, 14, 14, 14, 16, 14].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w, nm.replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 28)); };
    DV.divs.forEach((d, i) => sheet(d.name, A.keys.filter(k => A.asg[k] === d.id))); sheet('غير موزّع', A.un); if (A.conf.length) sheet('متعارض', A.conf.map(c => c.k));
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'activities-split.xlsx') : XLSX.writeFile(wb, 'activities-split.xlsx'));
  }
  function viewDv() {
    const D = data(); if (!D) { const D0 = reportData(), iss = D0 ? scopeIssue(D0) : ''; return '<div class="card"><h3>' + T('🏢 فصل الأنشطة', 'Division split') + '</h3><p>' + (iss ? esc(iss) : T('ارفع ملف القيود أو اسحبه من دفترة أولًا.', 'Load the journal entries first.')) + '</p></div>'; }
    const A = dvAssign(D.L || []), ccs = uniq((D.L || []).map(l => l.cc).filter(Boolean)).sort(), accs = uniq((D.L || []).map(l => l.code + ' - ' + l.acct)).sort();
    const dsel = id => '<select id="' + id + '">' + DV.divs.map(d => '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('') + '</select>';
    let h = '<div class="card">' + periodBar() + '<p style="font-size:13px;line-height:1.8;margin:6px 0">' + T('الدفتر عندك فيه أكثر من شركة (دعاية، تكييفات، مقاولات). هنا تعرّف الأداة كيف تفصل بينها بقواعد بسيطة، وكل قيد يذهب لنشاط واحد فقط. القواعد تُحفظ في متصفحك وتتعلم مما تقرره.', 'One ledger, several divisions. Define simple rules; each entry goes to exactly one division.') + '</p>';
    h += '<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><b>' + T('أضف قاعدة:', 'Add rule:') + '</b><select id="dv-t"><option value="kw">' + T('كلمة (في المركز أو الحساب أو البيان)', 'Keyword') + '</option><option value="cc">' + T('مركز تكلفة', 'Cost center') + '</option><option value="acct">' + T('حساب (مثل حساب شريك)', 'Account') + '</option></select><input id="dv-v" list="dv-dl" placeholder="' + T('مثال: فيلا 101 أو Sci-fi', 'e.g. Villa 101') + '" style="min-width:220px"><datalist id="dv-dl">' + ccs.concat(accs).map(x => '<option value="' + esc(x) + '">').join('') + '</datalist> ' + T('تخص:', 'belongs to:') + ' ' + dsel('dv-d') + ' <button class="btn" id="dv-add">' + T('إضافة', 'Add') + '</button></div>';
    h += '<div style="margin:8px 0;font-size:12px">' + (DV.rules.length ? DV.rules.map((r, i) => '<span style="display:inline-block;background:#eef2ff;border-radius:12px;padding:3px 10px;margin:2px">' + esc(RT[r.t] || r.t) + ': <b>' + esc(r.t === 'ent' ? 'قيد ' + r.v : r.v) + '</b> ← ' + esc(dvName(r.d)) + ' <a href="#" data-dvdel="' + i + '" style="color:#c2185b">✕</a></span>').join('') : T('لا توجد قواعد بعد.', 'No rules yet.')) + '</div>';
    h += '<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><input id="dv-nn" placeholder="' + T('اسم نشاط جديد', 'New division') + '"> <button class="btn" id="dv-nadd">' + T('إضافة نشاط', 'Add division') + '</button> <button class="btn" id="dv-exp">' + T('تصدير القواعد', 'Export rules') + '</button> <label class="btn" style="cursor:pointer">' + T('استيراد قواعد', 'Import rules') + '<input type="file" id="dv-imp" accept=".json" style="display:none"></label> <button class="btn" id="dv-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="dv-xl">⬇ Excel</button></div></div>';
    // unassigned groups
    const g = {}; A.un.forEach(k => { const m = mainAcct(A.by[k]); const o = g[m] = g[m] || { n: 0, amt: 0, ex: '' }; const S = dvStats([k], A.by); o.n++; o.amt += S.exp + S.cap + Math.max(0, S.rev); if (!o.ex) o.ex = dvWords(A.by[k]); });
    const gk = Object.keys(g).sort((a, b) => g[b].amt - g[a].amt);
    if (gk.length) h += '<div class="card"><h3>' + T('غير موزّع (' + A.un.length + ' قيد): اختر النشاط لكل مجموعة', 'Unassigned: pick a division per group') + '</h3><p style="font-size:12px;margin:0 0 6px">' + T('كل صف مجموعة قيود تشترك في نفس الحساب الرئيسي. اختر النشاط واضغط "اعتمد": تُحفظ قاعدة "كل قيد فيه هذا الحساب يخص هذا النشاط" وتتعلمها الأداة.', 'Each row groups entries by main account.') + '</p>' + tbl([T('الحساب الرئيسي', 'Main account'), T('القيود', 'Entries'), T('المبلغ', 'Amount'), T('مثال', 'Example'), T('القرار', 'Decision')], gk.slice(0, 60).map((a, i) => [esc(a), g[a].n, fmt(g[a].amt), esc(g[a].ex.slice(0, 120)), '<select data-dvgs="' + i + '">' + DV.divs.map(d => '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('') + '</select> <button class="btn" data-dvga="' + i + '">' + T('اعتمد', 'Apply') + '</button>'])) + '</div>';
    if (A.conf.length) h += '<div class="card"><h3>' + T('متعارض (' + A.conf.length + ' قيد): ينطبق عليه أكثر من نشاط', 'Conflicts') + '</h3>' + tbl([T('القيد', 'No.'), T('الأنشطة المتنافسة', 'Competing'), T('ماذا حدث', 'What'), T('القرار', 'Decision')], A.conf.slice(0, 80).map((c, i) => [esc(dvEntNo(A.by[c.k])), esc(c.ds.map(dvName).join(' / ')), esc(dvWords(A.by[c.k]).slice(0, 140)), '<select data-dvcs="' + i + '">' + c.ds.map(x => '<option value="' + esc(x) + '">' + esc(dvName(x)) + '</option>').join('') + '</select> <button class="btn" data-dvca="' + i + '">' + T('اعتمد', 'Apply') + '</button>'])) + '</div>';
    DV._A = A; return h + '<div class="card" id="ex-body">' + dvReport(D) + '</div>';
  }
  function bindDv() {
    bindPeriod(); const $d = id => document.getElementById(id), re = () => { dvSave(); window.__render(); };
    if ($d('dv-add')) $d('dv-add').onclick = () => { const v = $d('dv-v').value.trim(); if (!v) return; DV.rules.push({ t: $d('dv-t').value, v, d: $d('dv-d').value }); re(); };
    document.querySelectorAll('[data-dvdel]').forEach(a => a.onclick = e => { e.preventDefault(); DV.rules.splice(+a.dataset.dvdel, 1); re(); });
    if ($d('dv-nadd')) $d('dv-nadd').onclick = () => { const n = $d('dv-nn').value.trim(); if (!n) return; DV.divs.push({ id: 'd' + Date.now().toString(36), name: n }); re(); };
    if ($d('dv-exp')) $d('dv-exp').onclick = () => { const b = new Blob([JSON.stringify({ divs: DV.divs, rules: DV.rules }, null, 1)], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'قواعد-الأنشطة.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
    if ($d('dv-imp')) $d('dv-imp').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const j = JSON.parse(r.result); if (j && Array.isArray(j.divs) && Array.isArray(j.rules)) { DV.divs = j.divs; DV.rules = j.rules; re(); } } catch (x) { } }; r.readAsText(f); };
    const A = DV._A; const gk = () => { const g = {}; A.un.forEach(k => { const m = mainAcct(A.by[k]); const o = g[m] = g[m] || { amt: 0 }; const S = dvStats([k], A.by); o.amt += S.exp + S.cap + Math.max(0, S.rev); }); return Object.keys(g).sort((a, b) => g[b].amt - g[a].amt); };
    document.querySelectorAll('[data-dvga]').forEach(b => b.onclick = () => { const i = +b.dataset.dvga, k = gk()[i], s = document.querySelector('[data-dvgs="' + i + '"]'); if (k && s) { DV.rules.push({ t: 'acct', v: k, d: s.value }); re(); } });
    document.querySelectorAll('[data-dvca]').forEach(b => b.onclick = () => { const i = +b.dataset.dvca, c = A.conf[i], s = document.querySelector('[data-dvcs="' + i + '"]'); if (c && s) { DV.rules.push({ t: 'ent', v: c.k, d: s.value }); re(); } });
    if ($d('dv-pdf')) $d('dv-pdf').onclick = () => { const D = data(); if (D) printNow(dvReport(D, 1)); };
    if ($d('dv-xl')) $d('dv-xl').onclick = () => { const D = data(); if (D) dvXl(D); };
  }
  window.__DIVRPT = { reset: () => { DV = JSON.parse(JSON.stringify(DV_DEF)); }, add: (t, v, d) => DV.rules.push({ t, v, d }), assign: () => dvAssign(data().L), tie: () => dvTie(data(), dvAssign(data().L)), html: () => dvReport(data()), view: () => viewDv() };
  E.tabs.push(['div', '🏢 فصل الأنشطة']); E.views.div = viewDv; E.binds.div = bindDv;
  // ===== Depreciation schedule (notes): straight line per asset item, by class, with booked vs computed
  const DPK = 'rh_dep_v1', DPCLS = [
    ['أراضي', /اراضي|أراضي|land/i, 0], ['أعمال تحت التنفيذ', /تحت التنفيذ|under construction|wip/i, 0], ['سيارات', /سيار|مركب|vehicle|\bcar\b|truck|شاحن/i, 5],
    ['هواتف', /تليفون|تلفون|هاتف|جوال|mobile|phone/i, 5], ['أجهزة حاسب وطابعات', /حاسب|كمبيوتر|لابتوب|طابع|طباع|printer|computer|laptop|server|سيرفر/i, 4], ['معدات وآلات وأجهزة', /معدات|آلات|اجهز|أجهز|تكييف|مكيف|equipment|machin|device/i, 10],
    ['أثاث وتجهيزات', /اثاث|أثاث|furniture|ديكور|تجهيز/i, 10], ['مباني', /مباني|مبنى|عقار|building/i, 33]];
  let DPS = (() => { try { const j = JSON.parse(localStorage.getItem(DPK)); if (j && j.life) return j; } catch (e) { } return { life: {}, cap: 1000, dec: {}, off: {}, view: '', q: '', avail: {} }; })();
  const dpSave = () => { try { localStorage.setItem(DPK, JSON.stringify(DPS)); } catch (e) { } };
  const dpLife = c => { if (DPS.off && DPS.off[c]) return 0; if (DPS.life[c] != null && DPS.life[c] !== '') return +DPS.life[c]; const d = DPCLS.find(x => x[0] === c); return d ? d[2] : 10; }; // class lives: car/phone 5, computer 4, equip/furniture 10, building 33, land/WIP 0
  const mi = d => { const p = String(d).slice(0, 7).split('-'); return (+p[0]) * 12 + (+p[1]) - 1; };
  const miStr = x => Math.floor(x / 12) + '-' + String(x % 12 + 1).padStart(2, '0');
  const DEPRECIATION_REVIEW_ENABLED = true;
  function dpData(D) {
    if (!DEPRECIATION_REVIEW_ENABLED || scopeIssue(D)) return null;
    const S = window.__STMT; if (!S || !S.lines || !D) return null; let L0; try { L0 = S.lines(); } catch (e) { return null; } if (!L0) return null;
    L0 = L0.filter(l => /^\d{4}-\d{2}/.test(String(l.date))); const from = F.from || D.from || '', to = F.to || D.to || '';
    if (!from || !to) return null; const m0 = mi(from), m1 = mi(to), net = l => (l.dr || 0) - (l.cr || 0), r2 = v => Math.round(v * 100) / 100;
    const items = [], disp = []; const bookedM = {}, fixLed = {}, accG = {}; const stripA = n => String(n || '').replace(/مجمع|إهلاك|اهلاك|استهلاك|accumulated|depreciation|deprec|[-–:()\/]/gi, ' ').replace(/\s+/g, ' ').trim();
    L0.forEach(l => {
      if (isFix(l) && l.date <= to) { const k = l.code + ' - ' + l.acct; fixLed[k] = (fixLed[k] || 0) + net(l); }
      if (isFix(l)) { const n = net(l), t = l.acct + ' ' + (l.ds || ''); if (n > 0.004) { const cls = (DPCLS.find(x => x[1].test(t)) || [lifeOf(l.acct) ? 'أصول ثابتة أخرى' : ''])[0]; items.push({ key: [l.no || l.row, l.date, l.code, n].join('|'), ek: l.ek, date: l.date, no: l.no || ('سطر ' + l.row), acct: l.code + ' - ' + l.acct, desc: l.ds || '', cost: n, cls }); } else if (n < -0.004) disp.push({ date: l.date, no: l.no || ('سطر ' + l.row), acct: l.code + ' - ' + l.acct, v: -n }); }
      if (isDepE(l)) { const k = String(l.date).slice(0, 7); bookedM[k] = (bookedM[k] || 0) + net(l); }
    });
    // booked accumulated: opening entry counted once, disposal removals separate
    const accBal = accBalances(L0, from, to);
    Object.keys(accBal).forEach(k => { const g = accBal[k]; accG[g.name] = { name: g.name, key: stripA(g.name), open: g.open, per: g.charge, disp: g.disp, close: g.close, by: g.by, openDup: g.openDup }; });
    const bookedOpen = Object.keys(accBal).reduce((t, k) => t + accBal[k].open, 0),
      bookedPer = Object.keys(accBal).reduce((t, k) => t + accBal[k].charge, 0),
      bookedDisp = Object.keys(accBal).reduce((t, k) => t + accBal[k].disp, 0),
      openDup = Object.keys(accBal).reduce((t, k) => t + accBal[k].openDup, 0);
    const dispEvents = matchDisposals(items, disposalEvents(L0, to), it => it.acct);
    const mths = []; for (let m = m0; m <= m1; m++) mths.push(m);
    items.forEach(it => { const life = (DPS.alife && DPS.alife[it.key] != null && DPS.alife[it.key] !== '') ? Math.max(0, +DPS.alife[it.key] || 0) : dpLife(it.cls), dec = DPS.dec[it.key]; it.life = life; DPS.avail = DPS.avail || {}; it.start = /^\d{4}-\d{2}/.test(DPS.avail[it.key] || '') ? DPS.avail[it.key] : it.date; it.proxy = it.start === it.date && !DPS.avail[it.key];
      it.state = !life ? 'no' : dec || (DPS.cap > 0 && it.cost < DPS.cap ? 'no' : 'dep');
      it.why = !life ? T('لا يُهلك (' + it.cls + ')', 'Not depreciated') : (dec === 'no' ? T('استبعدته أنت', 'Excluded by you') : dec === 'dep' ? T('أهلكته بقرارك', 'Depreciated by your decision') : (it.state === 'no' ? T('أقل من حد الرسملة ' + fmt(DPS.cap) + ': يُعامل كمصروف محتمل، راجعه', 'Below capitalisation limit') : ''));
      it.inOpen = mi(it.date) < m0; it.inPer = !it.inOpen && mi(it.date) <= m1; it.future = mi(it.date) > m1;
      it.depOn = it.state === 'dep'; depItemCalc(it, m0, m1, from);
      if (it.future) { it.closeAcc = 0; it.charge = 0; it.nbv = 0; }
      const sm = mi(it.start); it.annual = it.state === 'dep' && life ? it.cost / life : 0; it.monthly = it.annual / 12; it.endm = life ? sm + life * 12 - 1 : null;
      if (it.disposedFull && it.dispLastM !== null && it.endm !== null) it.endm = Math.min(it.endm, it.dispLastM);
      const plen = m1 - m0 + 1;
      it.due = it.state !== 'dep' ? 'no' : it.future ? 'no' : it.mPer > 0 ? 'yes' : 'no'; it.availLater = mi(it.start) > mi(it.date);
      const pxN = it.proxy ? T(' (تاريخ الجاهزية تقديري = تاريخ الشراء، عدّله لو التركيب أو التشغيل متأخر)', ' (availability date estimated = purchase date)') : '', avM = miStr(sm);
      it.dueWhy = (it.dispCostPer > 0.004 && it.state === 'dep' ? T('استُبعد ' + fmt(it.dispCostPer) + ' من تكلفته بتاريخ ' + it.dispDate + ': الإهلاك محسوب لحد الاستبعاد بس (' + it.mPer + ' شهر في الفترة) ومفيش إهلاك مطلوب بعد الاستبعاد، والتكلفة والمجمع المتبقيين ' + fmt(it.remainCost) + ' / ' + fmt(it.closeAcc), 'Disposed in period; depreciation only to disposal') : it.state !== 'dep' ? (it.why || T('لا يُهلك', 'Not depreciated')) : it.future ? T('اشتُري في ' + it.date + ' بعد نهاية الفترة، فيبدأ الإهلاك من شهر ' + avM + ' (السنة القادمة)', 'Bought after the period end') : sm > m1 ? T('اشتُري في ' + it.date + ' لكنه جاهز للاستخدام في ' + it.start + ' بعد نهاية الفترة: يظهر كإضافة ولا إهلاك عليه هذه الفترة، ويبدأ من ' + avM, 'Not yet available for use') : it.mPer === 0 ? T('مهلك بالكامل قبل الفترة (انتهى عمره)', 'Fully depreciated before the period') : it.mPer === plen ? T('نعم: ' + it.mPer + ' شهر كاملة', 'Full period') : sm >= m0 ? T('نعم: من شهر الجاهزية ' + avM + ' فقط، ' + it.mPer + ' من ' + plen + ' شهر (تناسبي)', 'Prorated from availability month') : T('نعم: ' + it.mPer + ' شهر وانتهى عمره الإنتاجي خلالها', 'Life ends in period')) + (it.state === 'dep' && !it.future && sm >= m0 ? pxN : '');
    });
    dispEvents.forEach(ev => { ev.dispAccCalc = ev.allocs.reduce((t, x) => { const e = x.item.dispEvents.find(q => q.evId === ev.id); return t + (e ? e.accCalc || 0 : 0); }, 0);
      ev.nbvDisp = ev.matched - ev.dispAccCalc; ev.gainCalc = ev.unmatched > 0.004 ? null : ev.proceeds - ev.nbvDisp; });
    const grpKeys = Object.keys(accG).map(k => accG[k]), nm = a => String(a).replace(/^\S+\s-\s/, ''), gOf = it => grpKeys.find(g => g.key && (nm(it.acct).includes(g.key) || g.key.includes(nm(it.acct)) || (it.cls && (it.cls.includes(g.key) || g.key.includes(it.cls)))));
    items.forEach(it => { const g = gOf(it); it.grp = g ? g.name : ''; });
    grpKeys.forEach(g => { g.items = items.filter(i => !i.future && !(i.disposedFull && i.dispDate < from) && i.grp === g.name); g.sumCh = g.items.reduce((t, i) => t + i.charge, 0); });
    const yMin = items.length ? Math.min(...items.map(i => Math.floor(mi(i.date) / 12))) : 0, yMax = Math.floor(m1 / 12), years = []; for (let y = yMin; y <= yMax; y++) years.push(y);
    items.forEach(it => { it.ye = {}; years.forEach(y => { let e = 0; for (let m = y * 12; m <= Math.min(y * 12 + 11, m1); m++) e += it.expMonth(m); it.ye[y] = e; }); });
    grpKeys.forEach(g => { g.yExp = {}; years.forEach(y => { g.yExp[y] = g.items.reduce((t, i) => t + (i.ye[y] || 0), 0); }); });
    items.forEach(it => { const g = it.grp ? accG[it.grp] : null; it.yr = {}; years.forEach(y => { const gs = g ? g.yExp[y] : 0, rec = g ? (g.by[String(y)] || 0) : null; it.yr[y] = { exp: it.ye[y], rec: g ? (gs > 0 ? rec * it.ye[y] / gs : 0) : null, alloc: !!g && g.items.length > 1 }; }); });
    items.forEach(it => { const g = it.grp ? accG[it.grp] : null; it.recAlloc = !!g && g.items.length > 1; it.recPer = g && !it.future ? (g.sumCh > 0 ? g.per * it.charge / g.sumCh : (g.items.length ? g.per / g.items.length : 0)) : null; it.recDiff = it.recPer == null ? null : it.charge - it.recPer; });
    const live = items.filter(i => !i.future && !(i.disposedFull && i.dispDate < from)), cls = {};
    live.forEach(i => { const o = cls[i.cls] = cls[i.cls] || { cls: i.cls, life: i.life, openCost: 0, add: 0, disp: 0, dispAcc: 0, openAcc: 0, charge: 0, closeAcc: 0 }; if (i.inOpen) o.openCost += i.remainCost + i.dispCostPer; else o.add += i.costOrig; o.disp += i.dispCostPer; o.dispAcc += i.dispAcc; o.openAcc += i.openAcc; o.charge += i.charge; o.closeAcc += i.closeAcc; });
    const dispT = disp.filter(x => x.date >= from && x.date <= to).reduce((t, x) => t + x.v, 0), dispPrev = disp.filter(x => x.date < from).reduce((t, x) => t + x.v, 0);
    const T0 = { openCost: 0, add: 0, disp: 0, dispAcc: 0, openAcc: 0, charge: 0, closeAcc: 0 }; Object.keys(cls).forEach(k => Object.keys(T0).forEach(f => T0[f] += cls[k][f])); T0.closeCost = T0.openCost + T0.add - T0.disp; Object.keys(cls).forEach(k => cls[k].closeCost = cls[k].openCost + cls[k].add - cls[k].disp);
    const monthly = mths.map(m => { const calc = live.reduce((t, i) => t + i.expMonth(m), 0), bk = bookedM[miStr(m)] || 0; return { m: miStr(m), calc, bk, diff: calc - bk }; });
    const closeBooked = bookedOpen + bookedPer - bookedDisp, unbookedClose = T0.closeAcc - closeBooked;
    return { items: live, future: items.filter(i => i.future), cls: Object.keys(cls).map(k => cls[k]), T: T0, disp, dispEvents: dispEvents.map(ev => ({ ...ev, allocs: ev.allocs.map(a => ({ key: a.item.acct, cost: a.cost })) })), dispT, dispPrev, bookedOpen, bookedPer, bookedDisp, openDup, closeBooked, unbookedClose, openGap: T0.openAcc - bookedOpen, perGap: T0.charge - bookedPer, monthly, years, from, to, fixLed, accG: grpKeys, nItems: items.length, full: live.filter(i => i.full).length, small: live.filter(i => i.state === 'no' && i.life).length, hasAssets: items.length > 0 };
  }
  function dpHtml(D, edit) {
    const P = dpData(D); if (!P) return '';
    let h = '<div style="margin:16px 0"><h2 style="color:#14285a;margin:0 0 4px">' + T('إيضاح: جدول الإهلاك (الأصول الثابتة)', 'Note: Depreciation schedule (fixed assets)') + '</h2><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(P.from) + ' → ' + esc(P.to) + '</div>';
    if (!P.hasAssets) return h + '<p>' + T('لم أجد في الدفتر المحمّل أي شراء أصول ثابتة. لا يوجد جدول إهلاك.', 'No fixed-asset purchases found.') + '</p></div>';
    const tb = P.T, nb = tb.closeCost - tb.closeAcc;
    const vw = DPS.view || '', qq = String(DPS.q || '').trim().toLowerCase();
    h += '<div style="font-size:12px;line-height:1.9;background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:6px 0"><b>' + T('الجدول ده بيعرض إيه؟ ', 'What this shows: ') + '</b>' + T('كل فئة من الأصول الثابتة وكام اتهلك منها. العمر = سنين الاستفادة. تكلفة أول الفترة = أصول اتشرت قبل بداية الفترة. إضافات = أصول اتشرت خلال الفترة. مجمع أول الفترة = إهلاك متراكم لحد أول الفترة. إهلاك الفترة = قسط الفترة. مجمع آخر الفترة = المتراكم لحد نهايتها. صافي القيمة الدفترية = التكلفة ناقص المجمع.', 'Per class of fixed assets.') + '</div>';
    h += tbl([T('الفئة', 'Class'), T('العمر (سنة)', 'Life'), T('تكلفة أول الفترة', 'Opening cost'), T('إضافات', 'Additions'), T('استبعادات', 'Disposals'), T('تكلفة آخر الفترة', 'Closing cost'), T('مجمع إهلاك أول الفترة', 'Opening acc.'), T('إهلاك الفترة', 'Charge'), T('مجمع إهلاك آخر الفترة', 'Closing acc.'), T('صافي القيمة الدفترية', 'Net book value')], P.cls.filter(c => !vw || c.cls === vw).map(c => [esc(c.cls), c.life || '-', fmt(c.openCost), fmt(c.add), fmt(c.disp), fmt(c.closeCost), fmt(c.openAcc), fmt(c.charge), fmt(c.closeAcc), fmt(c.closeCost - c.closeAcc)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '', '<b>' + fmt(tb.openCost) + '</b>', '<b>' + fmt(tb.add) + '</b>', '<b>' + fmt(tb.disp) + '</b>', '<b>' + fmt(tb.closeCost) + '</b>', '<b>' + fmt(tb.openAcc) + '</b>', '<b>' + fmt(tb.charge) + '</b>', '<b>' + fmt(tb.closeAcc) + '</b>', '<b>' + fmt(nb) + '</b>']]));
    h += sec(T('المحسوب مقابل المسجّل في الدفاتر', 'Computed vs booked'), tbl([T('البند', 'Item'), T('المحسوب', 'Computed'), T('المسجّل', 'Booked'), T('غير مسجّل بعد', 'Not booked yet')], [[T('مجمع الإهلاك أول الفترة', 'Opening accumulated'), fmt(tb.openAcc), fmt(P.bookedOpen), '<b>' + fmt(P.openGap) + '</b>'], [T('إهلاك الفترة', 'Period charge'), fmt(tb.charge), fmt(P.bookedPer), '<b>' + fmt(P.perGap) + '</b>'].concat((tb.dispAcc > 0.005 || P.bookedDisp > 0.005) ? [[T('مجمع أصول مستبعدة (يُشطب من المجمع)', 'Accumulated on disposed assets (removed)'), fmt(-tb.dispAcc), fmt(-P.bookedDisp), '<b>' + fmt(P.bookedDisp - tb.dispAcc) + '</b>']] : []), ['<b>' + T('مجمع الإهلاك آخر الفترة', 'Closing accumulated') + '</b>', '<b>' + fmt(tb.closeAcc) + '</b>', '<b>' + fmt(P.closeBooked) + '</b>', '<b style="color:' + (Math.abs(P.unbookedClose) < 0.01 ? '#0b6e4f' : '#c2185b') + '">' + fmt(P.unbookedClose) + '</b>']]));
    h += sec(T('الإهلاك الشهري: المحسوب مقابل المسجّل', 'Monthly'), tbl([T('الشهر', 'Month'), T('المحسوب', 'Computed'), T('المسجّل (مصروف إهلاك)', 'Booked'), T('غير مسجّل', 'Not booked')], P.monthly.map(m => [m.m, fmt(m.calc), fmt(m.bk), Math.abs(m.diff) < 0.01 ? '-' : '<b>' + fmt(m.diff) + '</b>'])));
    if (Math.abs(P.unbookedClose) >= 0.01 && P.unbookedClose > 0) h += '<div style="font-size:12px;background:#fff3e0;border:1px solid #ff9800;border-radius:6px;padding:8px;margin:6px 0"><b>' + T('قيد إهلاك مقترح (للمراجعة فقط، لم يُسجَّل شيء): ', 'Proposed entry (review only): ') + '</b>' + T('من حـ/ مصروف الإهلاك ' + fmt(P.unbookedClose) + ' إلى حـ/ مجمع الإهلاك ' + fmt(P.unbookedClose) + '. هذا هو الفرق بين مجمع الإهلاك المحسوب والمسجّل. وزّعه على الفترات حسب جدول الشهور فوق.', 'Dr depreciation expense / Cr accumulated depreciation for the difference.') + '</div>';
    const it = P.items.filter(i => (!vw || i.cls === vw) && (!qq || (i.acct + ' ' + i.desc + ' ' + i.no).toLowerCase().includes(qq))).sort((a, b) => a.date < b.date ? -1 : 1);
    if (vw || qq) { const f = it.reduce((o, i) => { o.c += i.cost; o.ch += i.charge; o.a += i.closeAcc; o.n += i.nbv; return o; }, { c: 0, ch: 0, a: 0, n: 0 }); h += '<div style="font-size:13px;background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:8px 10px;margin:6px 0"><b>' + T('إجمالي المعروض (' + it.length + ' أصل' + (vw ? ' من فئة ' + vw : '') + (qq ? ' يطابق "' + qq + '"' : '') + '): ', 'Shown total: ') + '</b>' + T('التكلفة ', 'Cost ') + fmt(f.c) + ' | ' + T('إهلاك الفترة ', 'Charge ') + fmt(f.ch) + ' | ' + T('المجمع ', 'Acc. ') + fmt(f.a) + ' | ' + T('الصافي ', 'NBV ') + fmt(f.n) + '</div>'; }
    const recT = it.reduce((o, i) => { if (i.recPer != null) { o.r += i.recPer; o.c += i.charge; } return o; }, { r: 0, c: 0 });
    h += sec(T('تفصيل كل أصل: متى يبدأ إهلاكه وهل يُهلك هذه الفترة', 'Asset detail'), '<div style="font-size:12px;line-height:1.8;background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:4px 0">' + T('كل صف أصل واحد. "تاريخ الجاهزية" = أول يوم الأصل يكون فيه جاهز للاستخدام فعلًا (التركيب أو التشغيل)، وهو اللي بيبدأ منه الإهلاك حسب معيار IAS 16 فقرة 55. لو ما عندكش غير تاريخ الشراء بيتاخد تاريخ الشراء كتقدير مؤقت ومكتوب "تقديري"، وتقدر تعدّله. تاريخ الشراء يفضل هو تاريخ الإضافة للتكلفة. "يُهلك هذه الفترة؟" يقول نعم أو لا مع السبب. القسط السنوي = التكلفة ÷ العمر، والشهري = السنوي ÷ 12. "أشهر الفترة" = عدد الأشهر اللي تتهلك فعلًا من الفترة (أصل اتشرى في منتصف السنة = أشهر من الشراء بس). "المسجّل" = مجمع الإهلاك في الدفتر لحساب الأصل (لو الحساب فيه أكتر من أصل يتوزّع بالتناسب وبيتعلّم بنجمة *). "الفرق" = المحسوب ناقص المسجّل.', 'Per asset.') + '</div>' + tbl([T('تاريخ الشراء (الإضافة)', 'Purchase date'), T('تاريخ الجاهزية للاستخدام (بداية الإهلاك)', 'Available for use'), T('القيد', 'No.'), T('الأصل (الحساب / البيان)', 'Asset'), T('الفئة', 'Class'), T('التكلفة', 'Cost'), T('العمر (سنة)', 'Life'), T('يُهلك هذه الفترة؟ والسبب', 'Due this period?'), T('أشهر الفترة', 'Months'), T('القسط السنوي المتوقع', 'Annual'), T('القسط الشهري المتوقع', 'Monthly'), T('إهلاك الفترة المحسوب', 'Computed'), T('المسجّل في الدفتر', 'Booked'), T('الفرق', 'Diff'), T('المجمع', 'Acc.'), T('الصافي', 'NBV'), T('ملاحظة', 'Note')], it.map(i => [esc(i.date), edit ? '<input type="date" data-dpa="' + esc(i.key) + '" value="' + esc(i.start) + '" style="width:130px">' + (i.proxy ? '<div style="font-size:11px;color:#8a6d00">' + T('تقديري = تاريخ الشراء', 'estimate') + '</div>' : '<div style="font-size:11px;color:#0b6e4f">' + T('معدّل', 'edited') + '</div>') : esc(i.start) + (i.proxy ? ' ' + T('(تقديري)', '(est.)') : ''), esc(i.no), esc(i.acct + (i.desc ? ' / ' + String(i.desc).slice(0, 50) : '')), esc(i.cls || '-'), fmt(i.cost), i.life || '-', '<b style="color:' + (i.due === 'yes' ? '#0b6e4f' : '#8a6d00') + '">' + (i.due === 'yes' ? T('نعم', 'Yes') : T('لا', 'No')) + '</b> ' + esc(i.dueWhy), i.mPer, fmt(i.annual), fmt(i.monthly), fmt(i.charge), i.recPer == null ? '<span style="color:#c2185b">' + T('لا يوجد حساب مجمع مطابق', 'no matching account') + '</span>' : fmt(i.recPer) + (i.recAlloc ? '*' : ''), i.recDiff == null ? '-' : (Math.abs(i.recDiff) < 0.01 ? '-' : '<b>' + fmt(i.recDiff) + '</b>'), fmt(i.closeAcc), fmt(i.nbv), (i.full ? T('مهلك بالكامل', 'Fully depreciated') + ' ' : '') + (edit ? ' <button class="btn" data-dpk="' + esc(i.key) + '" data-dpd="' + (i.state === 'dep' ? 'no' : 'dep') + '">' + (i.state === 'dep' ? T('لا تُهلكه', 'Do not depreciate') : T('أهلكه', 'Depreciate')) + '</button>' : '')])));
    if (P.future.length) h += sec(T('أصول تبدأ بعد نهاية الفترة (لا إهلاك عليها هذه الفترة)', 'Assets starting later'), tbl([T('تاريخ الشراء', 'Date'), T('الأصل', 'Asset'), T('التكلفة', 'Cost'), T('العمر', 'Life'), T('القسط الشهري المتوقع', 'Monthly'), T('القسط السنوي المتوقع', 'Annual'), T('السبب', 'Reason')], P.future.map(i => [esc(i.date), esc(i.acct + (i.desc ? ' / ' + String(i.desc).slice(0, 40) : '')), fmt(i.cost), i.life || '-', fmt(i.monthly), fmt(i.annual), esc(i.dueWhy)])));
    const yS = P.years, yok = (e, r) => r == null ? '<span style="color:#c2185b">؟</span>' : Math.abs(e - r) < 0.01 ? '<span style="color:#0b6e4f">✓</span>' : '<b style="color:#c2185b">' + fmt(e - r) + '</b>';
    h += sec(T('سجل الإهلاك بالسنين: المحسوب مقابل المسجّل لكل أصل', 'Depreciation by year per asset'), '<div style="font-size:12px;line-height:1.8;background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:4px 0">' + T('عشان تراجع الإهلاك اللي اتسجّل في السنين اللي فاتت: لكل أصل وكل سنة: كام كان المفروض يتهلك وكام اتسجّل فعلًا في حساب مجمع الإهلاك بتاريخ قيد السنة دي، وعلامة ✓ لو متطابق أو الفرق بالأحمر. المسجّل بيتحسب من تاريخ القيد (مثلًا قيد إهلاك 2025 مسجّل بتاريخ 31/12/2025). لو الحساب فيه أكتر من أصل المسجّل بيتوزّع بالتناسب (*). السنة اللي ما اتسجّلش فيها إهلاك لأصل كان لازم يتهلك بتظهر فرق.', 'Yearly trail.') + '</div>' + tbl([T('الأصل', 'Asset'), T('حساب المجمع', 'Acc. account')].concat(yS.map(y => String(y) + ' ' + T('(محسوب | مسجّل | فرق)', '(exp|rec|diff)'))), it.map(i => [esc(i.acct), esc(i.grp || T('لا يوجد', 'none'))].concat(yS.map(y => { const c = i.yr[y]; return c.exp === 0 && (c.rec == null || Math.abs(c.rec) < 0.01) ? '-' : fmt(c.exp) + ' | ' + (c.rec == null ? '؟' : fmt(c.rec) + (c.alloc ? '*' : '')) + ' | ' + yok(c.exp, c.rec); })))) + tbl([T('حساب المجمع', 'Account')].concat(yS.map(y => String(y))), P.accG.map(g => [esc(g.name)].concat(yS.map(y => { const e = g.yExp[y] || 0, r = g.by[String(y)] || 0; return e === 0 && Math.abs(r) < 0.01 ? '-' : fmt(e) + ' | ' + fmt(r) + ' | ' + yok(e, r); })))));
    const addRows = P.items.concat(P.future).slice().sort((a, b) => a.date < b.date ? -1 : 1), yAdd = {}; addRows.forEach(i => { const y = String(i.date).slice(0, 4); yAdd[y] = yAdd[y] || { n: 0, c: 0 }; yAdd[y].n++; yAdd[y].c += i.cost; });
    h += sec(T('إضافات الأصول في كل سنة وكيف طُبّق الإهلاك عليها', 'Additions per year'), '<div style="font-size:12px;line-height:1.8;background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:4px 0">' + T('كل أصل اتشرى في سنة بيبدأ إهلاكه من شهر الشراء، فأول سنة بتاخد أشهر من الشراء لآخر السنة بس (تناسبي). الجدول بيوضح لكل إضافة: أشهر أول سنة، قسط أول سنة المفروض، والمسجّل فعلًا في دفتر نفس السنة.', 'Additions.') + '</div>' + tbl([T('السنة', 'Year'), T('عدد الإضافات', 'Count'), T('تكلفة الإضافات', 'Additions cost')], Object.keys(yAdd).sort().map(y => [y, yAdd[y].n, fmt(yAdd[y].c)])) + tbl([T('سنة الإضافة', 'Year'), T('تاريخ الشراء', 'Date'), T('الأصل', 'Asset'), T('التكلفة', 'Cost'), T('أشهر أول سنة', 'First-year months'), T('قسط أول سنة المفروض', 'First-year charge'), T('المسجّل في نفس السنة', 'Booked that year'), T('الفرق', 'Diff'), T('ماذا حدث', 'What')], addRows.map(i => { const y0 = Math.floor(mi(i.date) / 12), c = i.yr && i.yr[y0], e = c ? c.exp : 0, mo = i.monthly ? Math.round(e / i.monthly) : 0, r = c ? c.rec : null; return [y0, esc(i.date), esc(i.acct), fmt(i.cost), i.future ? '-' : mo, i.future ? '-' : fmt(e), i.future || r == null ? '-' : fmt(r) + (c.alloc ? '*' : ''), i.future || r == null ? '-' : Math.abs(e - r) < 0.01 ? '✓' : '<b>' + fmt(e - r) + '</b>', esc(i.future ? i.dueWhy : i.state !== 'dep' ? i.dueWhy : r == null ? T('لا يوجد حساب مجمع مطابق للمقارنة', 'no account') : Math.abs(e - r) < 0.01 ? T('الإهلاك سُجّل صح من شهر الشراء', 'booked correctly') : r < e ? T('المسجّل أقل من المفروض: إهلاك ناقص أو غير مسجّل', 'under-booked') : T('المسجّل أكثر من المفروض', 'over-booked'))]; })));
    // reconciliation to the balance sheet
    const ac = {}; P.items.forEach(i => { ac[i.acct] = (ac[i.acct] || 0) + i.remainCost; }); Object.keys(P.fixLed).forEach(k => { ac[k] = ac[k] || 0; });
    const ledCost = Object.keys(P.fixLed).reduce((t, k) => t + P.fixLed[k], 0), schCost = P.items.reduce((t, i) => t + i.remainCost, 0), nbvSch = schCost - P.T.closeAcc, nbvLed = ledCost - P.closeBooked, nbvDiff = nbvSch - nbvLed, costDiff = ledCost - schCost;
    h += sec(T('تسوية صافي القيمة الدفترية مع الميزانية', 'Net book value vs balance sheet'), '<div style="font-size:12px;line-height:1.8;background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:4px 0">' + T('الميزانية بتعرض الأصول بتكلفتها ناقص مجمع الإهلاك المسجّل في الدفتر. الجدول هنا بيحسب الإهلاك المفروض. الفرق بينهم لازم يتفسّر قبل ما تعرضه على المراجع القانوني.', 'Balance sheet shows cost less booked accumulated depreciation.') + '</div>' + tbl([T('البند', 'Item'), T('حسب الجدول (المحسوب)', 'Schedule'), T('حسب الميزانية (الدفتر)', 'Balance sheet'), T('الفرق', 'Difference')], [[T('تكلفة الأصول الثابتة في ' + P.to, 'Cost'), fmt(schCost), fmt(ledCost), '<b>' + fmt(schCost - ledCost) + '</b>'], [T('مجمع الإهلاك في ' + P.to, 'Accumulated'), fmt(P.T.closeAcc), fmt(P.closeBooked), '<b>' + fmt(P.unbookedClose) + '</b>'], ['<b>' + T('صافي القيمة الدفترية', 'NBV') + '</b>', '<b>' + fmt(nbvSch) + '</b>', '<b>' + fmt(nbvLed) + '</b>', '<b style="color:' + (Math.abs(nbvDiff) < 0.01 ? '#0b6e4f' : '#c2185b') + '">' + fmt(nbvDiff) + '</b>']]) + '<div style="font-size:13px;border-radius:8px;padding:8px 10px;margin:6px 0;background:' + (Math.abs(nbvDiff) < 0.01 ? '#ecfdf5' : '#fff3e0') + ';border:1px solid ' + (Math.abs(nbvDiff) < 0.01 ? '#6ee7b7' : '#ff9800') + '">' + (Math.abs(nbvDiff) < 0.01 ? T('الصافي في الجدول يساوي الصافي في الميزانية.', 'NBV agrees with the balance sheet.') : '<b>' + T('تنبيه: الصافي في الجدول يختلف عن الميزانية بمقدار ' + fmt(nbvDiff) + '. ', 'Difference: ') + '</b>' + T('السبب: ' + (Math.abs(P.unbookedClose) >= 0.01 ? 'إهلاك محسوب ' + fmt(P.unbookedClose) + ' لم يُسجَّل بعد في الدفتر (يحتاج قيد إهلاك بعد موافقتك)' : '') + (Math.abs(costDiff) >= 0.01 ? (Math.abs(P.unbookedClose) >= 0.01 ? '، و' : '') + 'فرق في تكلفة الأصول ' + fmt(costDiff) + ' (استبعاد أو بيع أصل أو قيد دائن على حساب الأصل)' : '') + '. لا تعرض الميزانية على المراجع قبل تسجيل القيد أو شرح الفرق.', 'Explain before showing the auditor.')) + '</div>' + tbl([T('حساب الأصل', 'Asset account'), T('تكلفته في الجدول', 'Schedule'), T('رصيده في الدفتر', 'Ledger'), T('الفرق', 'Diff')], Object.keys(ac).sort().map(k => [esc(k), fmt(ac[k]), fmt(P.fixLed[k] || 0), Math.abs(ac[k] - (P.fixLed[k] || 0)) < 0.01 ? '-' : '<b style="color:#c2185b">' + fmt(ac[k] - (P.fixLed[k] || 0)) + '</b>'])) + (P.accG.length ? tbl([T('حساب مجمع الإهلاك', 'Accumulated account'), T('رصيد أول الفترة', 'Opening'), T('إهلاك الفترة المسجل', 'Period charge booked'), T('مجمع مستبعد مشطوب', 'Disposed removed'), T('رصيد آخر الفترة', 'Closing'), T('المحسوب لأصوله المتبقية', 'Computed'), T('الفرق', 'Diff')], P.accG.map(g => { const comp = g.items.reduce((t, i) => t + i.closeAcc, 0); return [esc(g.name), fmt(g.open), fmt(g.per), fmt(-(g.disp || 0)), fmt(g.close), fmt(comp), Math.abs(comp - g.close) < 0.01 ? '-' : '<b>' + fmt(comp - g.close) + '</b>']; })) : '<p style="font-size:12px">' + T('لا يوجد حساب مجمع إهلاك في الدفتر.', 'No accumulated depreciation account.') + '</p>'));
    h += '<div style="font-size:12px;line-height:1.9;background:#f1f5f9;border-radius:8px;padding:10px;margin-top:8px"><b>' + T('إيضاحات بالكلام العادي:', 'Notes in plain words:') + '</b><ol style="margin:4px 0">' +
      '<li>' + T('طريقة الإهلاك: القسط الثابت. تكلفة كل أصل ÷ (عمره بالسنوات × 12) = قسط الشهر. يبدأ الإهلاك من شهر الشراء ويتوقف عند وصول المجمع إلى التكلفة، فلا يُهلك أصل مهلك بالكامل مرة ثانية. القيمة المتبقية صفر.', 'Straight line, from the month of purchase, stops at full cost, no residual value.') + '</li>' +
      '<li>' + T('الأعمار: ' + P.cls.map(c => c.cls + ' ' + (c.life ? c.life + ' سنة' : 'لا يُهلك')).join('، ') + '. هذه أعمار افتراضية حسب نوع الأصل ويمكن تغييرها.', 'Default lives by class, editable.') + '</li>' +
      (P.small ? '<li>' + T(P.small + ' بند قيمته أقل من حد الرسملة (' + fmt(DPS.cap) + ') أو استبعدته أنت، فلم يُهلك وقد يكون مكانه المصروف (مثل الطابعات الرخيصة). راجعه في جدول التفصيل واضغط "أهلكه" لو تراه أصلًا.', 'Small items are not depreciated.') + '</li>' : '') +
      (P.full ? '<li>' + T(P.full + ' أصل مهلك بالكامل: لا إهلاك عليه في الفترة.', 'Fully depreciated assets carry no charge.') + '</li>' : '') +
      ((P.dispEvents || []).filter(ev => ev.date >= P.from).map(ev => '<li>' + T('استبعاد بتاريخ ' + ev.date + ' قيد ' + (ev.no || '-') + ' من حساب ' + esc(ev.key) + ': تكلفة مستبعدة ' + fmt(ev.matched) + (ev.unmatched > 0.004 ? ' وفيه ' + fmt(ev.unmatched) + ' غير مربوطة بأصل مسجل' : '') + '، مجمعها المحسوب لحد الاستبعاد ' + fmt(ev.dispAccCalc || 0) + ' والمشطوب في الدفتر ' + fmt(ev.accRemoved) + '، متحصلات ' + fmt(ev.proceeds) + '، صافي قيمتها الدفترية ' + fmt(ev.nbvDisp || 0) + '، فالربح/الخسارة المحسوبة ' + fmt(ev.gainCalc || 0) + ' (الموجب ربح والسالب خسارة) والمسجلة ' + fmt(ev.gainBooked) + '. التكلفة والمجمع اتشالوا من الجدول ومفيش إهلاك مطلوب بعد الاستبعاد.', 'Disposal in period; cost and accumulated removed, no depreciation after disposal.') + '</li>').join('')) +
      (P.openDup > 0.005 ? '<li>' + T('فيه قيد رصيد افتتاحي لمجمع الإهلاك بمبلغ ' + fmt(P.openDup) + ' بيعيد إثبات رصيد مسجل أصلًا بحركة قبل الفترة، فاتحسب مرة واحدة بس كرصيد افتتاحي وماتكررش مع إهلاك الفترة.', 'Opening accumulated entry counted once.') + '</li>' : '') +
      '<li>' + T('"غير مسجّل بعد" هو الفرق بين الإهلاك المحسوب هنا وما سُجّل فعلًا في الدفتر. لا شيء يُسجَّل في الدفتر من هذه الأداة.', 'Not booked yet = computed minus what the ledger shows. Nothing is posted.') + '</li></ol></div></div>';
    return h;
  }
  function dpAoa(D) {
    if (!DEPRECIATION_REVIEW_ENABLED || scopeIssue(D)) return null;
    const P = dpData(D); if (!P || !P.hasAssets) return [['جدول الإهلاك'], ['لا توجد أصول ثابتة في الدفتر المحمّل'], [], ['إعداد: أحمد المغازي ومحمد اللواتي'], ...(CO() ? [['الشركة: ' + CO()]] : [])];
    const a = [['إيضاح: جدول الإهلاك'], ['من', P.from, 'إلى', P.to], [], ['الفئة', 'العمر', 'تكلفة أول الفترة', 'إضافات', 'استبعادات', 'تكلفة آخر الفترة', 'مجمع أول الفترة', 'إهلاك الفترة', 'مجمع أصول مستبعدة', 'مجمع آخر الفترة', 'صافي القيمة الدفترية']];
    P.cls.forEach(c => a.push([c.cls, c.life, c.openCost, c.add, c.disp, c.closeCost, c.openAcc, c.charge, -c.dispAcc, c.closeAcc, c.closeCost - c.closeAcc]));
    const t = P.T; a.push(['الإجمالي', '', t.openCost, t.add, t.disp, t.closeCost, t.openAcc, t.charge, -t.dispAcc, t.closeAcc, t.closeCost - t.closeAcc], [], ['البند', 'المحسوب', 'المسجّل', 'غير مسجّل بعد'], ['مجمع أول الفترة', t.openAcc, P.bookedOpen, P.openGap], ['إهلاك الفترة', t.charge, P.bookedPer, P.perGap], ['مجمع أصول مستبعدة (مشطوب)', -t.dispAcc, -P.bookedDisp, P.bookedDisp - t.dispAcc], ['مجمع آخر الفترة', t.closeAcc, P.closeBooked, P.unbookedClose], [], ['الشهر', 'المحسوب', 'المسجّل', 'غير مسجّل']);
    P.monthly.forEach(m => a.push([m.m, m.calc, m.bk, m.diff])); a.push([], ['تاريخ الشراء', 'القيد', 'الأصل', 'الفئة', 'التكلفة', 'العمر', 'إهلاك الفترة', 'المجمع', 'الصافي', 'الحالة']);
    a[a.length - 1] = ['تاريخ الشراء', 'تاريخ الجاهزية للاستخدام', 'تقدير؟', 'القيد', 'الأصل', 'الفئة', 'التكلفة', 'العمر', 'يُهلك هذه الفترة؟', 'السبب', 'أشهر الفترة', 'القسط السنوي', 'القسط الشهري', 'المحسوب', 'المسجّل', 'الفرق', 'المجمع', 'الصافي'];
    P.items.forEach(i => a.push([i.date, i.start, i.proxy ? 'تقديري: تاريخ الجاهزية = تاريخ الشراء' : 'مُدخل يدويًا', String(i.no), i.acct + (i.desc ? ' / ' + String(i.desc).slice(0, 50) : ''), i.cls || '', i.cost, i.life, i.due === 'yes' ? 'نعم' : 'لا', i.dueWhy, i.mPer, i.annual, i.monthly, i.charge, i.recPer == null ? '' : i.recPer, i.recDiff == null ? '' : i.recDiff, i.closeAcc, i.nbv]));
    if (P.items.some(i => i.proxy && i.state === 'dep')) a.push([], ['ملاحظة: تاريخ الجاهزية للاستخدام تقديري (= تاريخ الشراء) للأصول المعلّمة "تقدير"، ويُفضّل إدخال تاريخ التركيب/التشغيل الفعلي (IAS 16 فقرة 55).']);
    if (P.future.length) { a.push([], ['أصول تبدأ بعد نهاية الفترة'], ['تاريخ الشراء', 'الأصل', 'التكلفة', 'العمر', 'القسط الشهري', 'القسط السنوي', 'السبب']); P.future.forEach(i => a.push([i.date, i.acct, i.cost, i.life, i.monthly, i.annual, i.dueWhy])); }
    a.push([], ['سجل الإهلاك بالسنين (محسوب / مسجّل / فرق)'], ['الأصل', 'حساب المجمع'].concat(P.years.map(String))); P.items.forEach(i => a.push([i.acct, i.grp || ''].concat(P.years.map(y => { const c = i.yr[y]; return fmt(c.exp) + ' / ' + (c.rec == null ? '؟' : fmt(c.rec)) + ' / ' + (c.rec == null ? '' : fmt(c.exp - c.rec)); }))));
    { const sc = P.items.reduce((t, i) => t + i.remainCost, 0), lc = Object.keys(P.fixLed).reduce((t, k) => t + P.fixLed[k], 0); a.push([], ['تسوية صافي القيمة الدفترية مع الميزانية'], ['البند', 'الجدول', 'الميزانية', 'الفرق'], ['التكلفة', sc, lc, sc - lc], ['مجمع الإهلاك', P.T.closeAcc, P.closeBooked, P.unbookedClose], ['صافي القيمة الدفترية', sc - P.T.closeAcc, lc - P.closeBooked, (sc - P.T.closeAcc) - (lc - P.closeBooked)]); }
    a.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (CO()) a.push(['الشركة: ' + CO()]); return a;
  }
  const dpSchedule = D => { try { return dpHtml(D, false); } catch (e) { return ''; } };
  function viewDp() {
    const D = data(); if (!D) { const D0 = reportData(), iss = D0 ? scopeIssue(D0) : ''; return '<div class="card"><h3>' + T('📉 جدول الإهلاك', 'Depreciation schedule') + '</h3><p>' + (iss ? esc(iss) : T('ارفع ملف القيود أو اسحبه من دفترة أولًا.', 'Load the journal entries first.')) + '</p></div>'; }
    return '<div class="card">' + periodBar() + '<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><b>' + T('أعمار الفئات (سنة، 0 = لا يُهلك):', 'Class lives (0 = none):') + '</b>' + DPCLS.map(c => '<label style="font-size:12px">' + esc(c[0]) + ' <input data-dpl="' + esc(c[0]) + '" value="' + dpLife(c[0]) + '" style="width:44px"></label>').join(' ') + ' <label style="font-size:12px">' + T('حد الرسملة', 'Capitalisation limit') + ' <input id="dp-cap" value="' + DPS.cap + '" style="width:70px"></label> <button class="btn" id="dp-go">' + T('تطبيق', 'Apply') + '</button> <button class="btn" id="dp-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="dp-xl">⬇ Excel</button></div></div><div class="card" id="ex-body">' + warnBox(D) + dpHtml(D, true) + foot() + '</div>';
  }
  function bindDp() {
    bindPeriod(); const $d = id => document.getElementById(id);
    if ($d('dp-go')) $d('dp-go').onclick = () => { document.querySelectorAll('[data-dpl]').forEach(i => { const v = String(i.value).trim(); if (v !== '' && !isNaN(+v)) DPS.life[i.dataset.dpl] = +v; }); const c = +$d('dp-cap').value; DPS.cap = isNaN(c) ? 1000 : c; dpSave(); window.__render(); };
    document.querySelectorAll('[data-dpk]').forEach(b => b.onclick = () => { DPS.dec[b.dataset.dpk] = b.dataset.dpd; dpSave(); window.__render(); });
    if ($d('dp-pdf')) $d('dp-pdf').onclick = () => { const D = data(); if (D) printNow('<div class="rp" style="font-family:Tahoma,Arial,sans-serif">' + warnBox(D) + dpHtml(D, false) + foot() + '</div>'); };
    if ($d('dp-xl')) $d('dp-xl').onclick = () => { const D = data(); if (!D) return; const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(dpAoa(D)); ws['!cols'] = [34, 14, 40, 20, 16, 16, 16, 18, 18, 30].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, 'Depreciation'); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' }; (window.__xlsave ? window.__xlsave(wb, 'depreciation-schedule.xlsx') : XLSX.writeFile(wb, 'depreciation-schedule.xlsx')); };
  }
  window.__DPS = { data: () => dpData(data()), html: () => dpHtml(data(), false), aoa: () => dpAoa(data()), reset: () => { DPS = { life: {}, cap: 1000, dec: {}, off: {}, view: '', q: '', avail: {} }; } };
  E.tabs.push(['dep', '📉 جدول الإهلاك']); E.views.dep = viewDp; E.binds.dep = bindDp;
  E.tabs.push(['act', '🧊 ميزانية مصغرة لنشاط']); E.views.act = viewAct; E.binds.act = bindAct;
  E.tabs.push(['notes', '🔎 تقرير الشركةحظات']); E.views.notes = viewNotes; E.binds.notes = bindNotes;
  // ===== Follow-up report: depreciation by month, prepaid, accrued, custodies (balances that sit unreviewed)
  const FU = { days: 30, terms: 60, asset: '', view: 'det', q: '' };
  const isPre = l => /^1/.test(l.code) && !isCust(l) && !isPartner(l) && /مقدم|prepaid|مدفوع مسبق/i.test(l.acct);
  const stP = k => { const v = String((window.__STMTST || {})[k] || ''); return v.length >= 4 ? v : ''; };
  const isSup = l => /^2211/.test(l.code) || (stP('ps') && String(l.code).startsWith(stP('ps')) && !/ضريب|vat|tax|زكاة/i.test(l.acct)) || (/^2/.test(l.code) && /مورد|supplier|vendor/i.test(l.acct) && !/مستحق|ضريب/i.test(l.acct));
  const isCli = l => /^1/.test(l.code) && !/ضريب|vat|tax|مخصص|مجمع|عهد|شريك/i.test(l.acct) && (/^12041/.test(l.code) || (stP('pc') && String(l.code).startsWith(stP('pc'))) || /عميل|عملاء|ذمم مدينة|customer|receivable/i.test(l.acct));
  const isAccr = l => /^2/.test(l.code) && /مستحق|accrued/i.test(l.acct) && !/ضريب|vat|tax|زكاة/i.test(l.acct);
  const dDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const mAdd = (m, k) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };

  const nrmA = x => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '').replace(/\s+/g, ' ').trim();
  const GEN = /اصول|ثابته|ثابت|مصروف|مصروفات|اهلاك|استهلاك|مجمع|حساب|deprec|expense|fixed|assets?/g;
  function fuAssets(D, months, A, inP, net) {
    let P = null; try { P = dpData(D); } catch (e) { P = null; } if (!P || !P.items || !months.length) return null;
    const r2 = v => Math.round(v * 100) / 100, items = P.items.filter(i => !i.future && i.state === 'dep' && i.life && i.monthly > 0);
    const byEk = {}; A.forEach(l => { if (l.ek) { (byEk[l.ek] = byEk[l.ek] || []).push(l.es, l.ds); } });
    const mm = m => mi(m + '-01'), as = items.map((i, ix) => { const nm = String(i.acct).replace(/^\S+\s-\s/, ''), code = String(i.acct).split(' - ')[0]; const tok = nrmA(nm).replace(GEN, ' ').split(' ').filter(t => t.length >= 4);
      const SUPR = /شركة|مؤسسة|مصنع|محلات|مكتب|co\.|ltd|llc/i, sib = [i.desc, ...(byEk[i.ek] || [])].map(x => String(x || '').trim()).filter((x, k, ar) => x && !/^[\d\s\-\/.#]+$/.test(x) && ar.indexOf(x) === k), good = sib.find(x => !SUPR.test(x)), man = ((DPS.names || {})[i.key] || '').trim(), pick = man || good || sib[0] || '', sup = !man && !good && !!sib[0];
      return { id: ix, key: i.key, grp: i.grp || '', cls: i.cls, closeAcc: i.closeAcc, openAcc: i.openAcc, charge: i.charge, inOpen: i.inOpen, remainCost: i.remainCost, dispCost: i.dispCostPer, dispDate: i.dispDate, disposedFull: i.disposedFull, expM: Object.fromEntries(months.map(m => [m, r2(i.expMonth(mi(m + '-01')))])), manual: !!man, supplier: SUPR.test(sib.find(x => SUPR.test(x)) || '') ? (sib.find(x => SUPR.test(x)) || '').slice(0, 60) : '', name: nm + ' / ' + (pick ? pick.slice(0, 70) + (sup ? ' (بيان القيد)' : '') : 'قيد ' + i.no + ' بتاريخ ' + i.date), acctName: nm, code, date: i.date, start: i.start, buyNo: String(i.no), buyDesc: String(i.desc || '').trim().slice(0, 90), cost: i.cost, life: i.life, monthly: r2(i.monthly), sm: mi(i.start), em: i.endm, dn: nrmA(pick || i.desc), tok, dgrp: depGroup(nm + ' ' + pick + ' ' + (i.cls || '')), rows: {}, ents: {} }; });
    const itemOf = l => nrmA(String(l.acct || '')).replace(GEN, ' ').replace(/\s+/g, ' ').trim(), itokOf = l => itemOf(l).split(' ').filter(t => t.length >= 3);
    { const g = {}; A.filter(l => inP(l) && isDepE(l)).forEach(l => { (g[l.code] = g[l.code] || []).push(l); });
      Object.keys(g).forEach(code => { const L = g[code], l0 = L[0], it = itokOf(l0); if (!it.length) return;
        const txt0 = nrmA((l0.ds || '') + ' ' + l0.acct), g0 = depGroup(l0.acct + ' ' + (l0.ds || '')), has = (g0 && as.some(a => a.dgrp === g0)) || as.some(a => (a.dn.length >= 3 && txt0.indexOf(a.dn) >= 0) || a.tok.some(t => it.indexOf(t) >= 0) || it.some(t => a.dn.indexOf(t) >= 0)); if (has) return;
        const am = L.map(l => Math.abs(net(l))).filter(v => v > 0.005).sort((x, y) => x - y); if (!am.length) return; const med = r2(am[Math.floor(am.length / 2)]); if (am.filter(v => Math.abs(v - med) < 0.015).length < Math.max(2, Math.ceil(am.length * 0.6))) return; const ds = L.map(l => l.date).sort(), key = 'inf:' + code, life = (DPS.alife && DPS.alife[key] != null && DPS.alife[key] !== '') ? +DPS.alife[key] : 5, av = (DPS.avail && /^\d{4}-\d{2}/.test(DPS.avail[key] || '')) ? DPS.avail[key] : ds[0], sm = mi(av.slice(0, 7) + '-01'), nmI = String(l0.acct).replace(/^\s*[^\-]*\s-\s/, '').replace(/^مصروف\s+(اهلاك|إهلاك)\s*-?\s*/, '').trim() || String(l0.acct);
        as.push({ id: as.length, key, grp: '', cls: '', closeAcc: 0, openAcc: 0, charge: 0, inOpen: false, manual: false, inf: true, supplier: '', name: nmI + ' (من قيود الإهلاك)', acctName: nmI, code, date: ds[0], start: av.slice(0, 7) + '-01', buyNo: String(L[0].no || ''), buyDesc: '', cost: r2(med * life * 12), life, monthly: med, sm, em: sm + life * 12 - 1, dn: nrmA(nmI), tok: it, dgrp: depGroup(nmI), rows: {}, ents: {} }); }); }
    const expBy = {}, recBy = {}, unal = {}, lines = A.filter(l => inP(l) && isDepE(l)), depAcc = {};
    months.forEach(m => { const k = mm(m); as.forEach(a => { a.rows[m] = { exp: a.expM ? (a.expM[m] || 0) : (k >= a.sm && k <= a.em ? a.monthly : 0), rec: 0 }; a.ents[m] = []; }); expBy[m] = r2(as.reduce((t, a) => t + a.rows[m].exp, 0)); recBy[m] = 0; });
    lines.forEach(l => { const m = l.date.slice(0, 7); if (!(m in expBy)) return; const amt = net(l), txt = nrmA((l.ds || '') + ' ' + l.acct), no = String(l.no || 'سطر ' + l.row); recBy[m] += amt; depAcc[l.code + ' - ' + l.acct] = (depAcc[l.code + ' - ' + l.acct] || 0) + 1;
      const dg = depGroup(l.acct + ' ' + (l.ds || '')), gmap = { equipment: ['equipment', 'phone', 'computer', 'printer'], computer: ['computer', 'printer'] }, pool = dg ? as.filter(a => (gmap[dg] || [dg]).indexOf(a.dgrp) >= 0) : as;
      let c = pool.filter(a => a.dn.length >= 3 && txt.indexOf(a.dn) >= 0), kind = 'direct', w = null;
      if (!c.length && dg) { c = pool.filter(a => a.rows[m].exp > 0); kind = 'class'; w = a => a.rows[m].exp; }
      if (!c.length && !dg) { const it = itokOf(l); c = as.filter(a => a.rows[m].exp > 0 && a.tok.some(t => txt.indexOf(t) >= 0) && (!it.length || a.tok.some(t => it.indexOf(t) >= 0) || it.some(t => a.dn.indexOf(t) >= 0))); kind = 'class'; w = a => a.rows[m].exp; }
      if (!c.length) { (unal[m] = unal[m] || []).push({ d: l.date, no, a: amt, acct: l.code + ' - ' + l.acct }); return; }
      const tw = w ? c.reduce((t, a) => t + w(a), 0) : c.length; c.forEach(a => { const sh = amt * (w ? w(a) / tw : 1 / c.length); a.rows[m].rec += sh; a.ents[m].push({ d: l.date, no, a: sh, full: amt, kind, acct: l.code + ' - ' + l.acct, nm: String(l.es || l.ds || '').trim().slice(0, 90) }); }); });
    const topAcc = Object.keys(depAcc).sort((a, b) => depAcc[b] - depAcc[a])[0] || '';
    as.forEach(a => { months.forEach(m => { const r = a.rows[m]; r.rec = r2(r.rec); r.diff = r2(r.exp - r.rec); r.st = r.exp <= 0.005 ? (r.rec > 0.005 ? 'high' : 'na') : r.rec <= 0.005 ? 'miss' : r.rec < r.exp - 0.5 ? 'low' : r.rec > r.exp + 0.5 ? 'high' : 'ok'; }); a.hasExp = months.some(m => a.rows[m].exp > 0); });
    as.forEach(a => { const ys = {}; months.forEach(m => { const y = m.slice(0, 4), q = a.rows[m], o = ys[y] = ys[y] || { y, e: 0, r: 0, ents: [], nm: 0 }; o.e += q.exp; o.r += q.rec; if (a.ents[m].length) { o.nm++; a.ents[m].forEach(x => o.ents.push(x)); } });
      const yk = Object.keys(ys).sort(), mx = Math.max(0, ...yk.map(y => ys[y].nm)), any = yk.some(y => ys[y].ents.length); a.pat = mx >= 3 ? 'monthly' : any ? 'yearly' : 'none';
      yk.forEach((y, i) => { const o = ys[y]; o.e = r2(o.e); o.r = r2(o.r); const prev = i > 0 ? ys[yk[i - 1]] : null; o.st = o.e <= 0.005 ? 'na' : o.r > o.e + 0.5 ? 'high' : o.r >= o.e - 0.5 ? (a.pat === 'yearly' ? 'okyr' : 'ok') : o.r <= 0.005 ? (prev && prev.r > 0.005 ? 'lapsed' : 'miss') : 'part'; });
      a.yr = ys; a.yk = yk;
      if (a.pat !== 'monthly') months.forEach(m => { const q = a.rows[m], o = ys[m.slice(0, 4)]; if (q.exp > 0.005 && (o.st === 'okyr' || o.st === 'ok')) q.st = 'yr'; });
    });
    const keep = new Set(as.filter(a => a.hasExp).map(a => a.key)), toL = P.to || '9999-12-31', nmOf = i => String(i.acct).replace(/^\S+\s-\s/, '') + ' / ' + (String(i.desc || '').trim().slice(0, 70) || ('قيد ' + i.no + ' بتاريخ ' + i.date));
    const nd = P.items.concat(P.future).filter(i => !keep.has(i.key)).map(i => ({ name: nmOf(i), date: i.date, no: String(i.no), cost: i.cost, why: i.dueWhy || i.why || '' }));
    const ledAcc = {}; { const ab = accBalances(A, P.from, toL); Object.keys(ab).forEach(k => ledAcc[ab[k].name] = ab[k].close); } // opening counted once, disposal removals subtracted
    const grpC = {}; P.items.forEach(i => { const g = i.grp || ''; const o = grpC[g] = grpC[g] || { cost: 0, calc: 0, n: 0 }; o.cost += i.remainCost; o.calc += i.closeAcc; o.n++; });
    const mv = A.filter(l => isFix(l) && l.date <= toL).sort((x, y) => x.date < y.date ? -1 : 1).map(l => ({ d: l.date, no: String(l.no || 'سطر ' + l.row), code: l.code, ds: l.ds || '', es: l.es || '', dr: l.dr || 0, cr: l.cr || 0 }));
    return { as: as.filter(a => a.hasExp), expBy, recBy, unal, topAcc, months, nd, ledAcc, grpC, mv, cls: P.cls, T: P.T, closeBooked: P.closeBooked, unbookedClose: P.unbookedClose, to: toL };
  }
  function fuData(D) {
    const S = window.__STMT; let A = []; try { A = S.lines().filter(nz); } catch (e) { }
    const to = F.to || D.to || '9999-12-31', from = F.from || D.from || '', r2 = v => Math.round(v * 100) / 100, net = l => (l.dr || 0) - (l.cr || 0);
    const up = A.filter(l => l.date <= to), inP = l => (!from || l.date >= from) && l.date <= to;
    const grp = (pred, tag) => { const m = {}; up.filter(pred).forEach(l => { const k = l.code + ' - ' + l.acct; const o = m[k] = m[k] || { k, tag, bal: 0, dr: 0, cr: 0, lastDr: '', lastCr: '', n: 0 }; o.bal += net(l); if (inP(l)) { o.dr += l.dr || 0; o.cr += l.cr || 0; o.n++; } if ((l.dr || 0) > 0 && l.date > o.lastDr) o.lastDr = l.date; if ((l.cr || 0) > 0 && l.date > o.lastCr) o.lastCr = l.date; }); return Object.keys(m).map(k => m[k]); };
    const rows = [], cut = to === '9999-12-31' ? (D.to || '') : to, since = d => d && cut ? dDiff(d, cut) : null;
    grp(isPre, 'مصروف مقدم').forEach(o => { if (Math.abs(o.bal) < 0.005 && !o.n) return; const bal = r2(o.bal); let st, nt;
      if (Math.abs(bal) < 0.005) { st = 'سُوّي'; nt = 'الرصيد صفر في القيود المحمّلة. راجع نوع الحركة الدائنة قبل اعتبارها مصروفًا.'; }
      else if (o.cr <= 0.005) { st = 'لم يُحمَّل'; nt = 'مدفوع مقدمًا ولم يُحمَّل أي جزء منه على المصروف خلال الفترة. راجع هل انقضت مدته وتحتاج قيد تحميل (مدين مصروف / دائن ' + o.k.replace(/^\S+ - /, '') + ').'; }
      else { st = 'عليه حركة دائنة'; nt = 'الحركة الدائنة ' + fmt(o.cr) + ' خلال الفترة وباقي ' + fmt(bal) + '. راجع هل الباقي ما زال يخص فترات قادمة.'; }
      rows.push({ type: 'مصروف مقدم', acct: o.k, bal, dr: r2(o.dr), cr: r2(o.cr), last: o.lastCr, days: since(o.lastCr), st, nt, bad: st !== 'سُوّي' }); });
    grp(isAccr, 'مصروف مستحق').forEach(o => { const bal = r2(-o.bal); if (Math.abs(bal) < 0.005 && !o.n) return; let st, nt;
      if (Math.abs(bal) < 0.005) { st = 'سُوّي'; nt = 'الرصيد صفر في القيود المحمّلة. المدين ممكن يكون سداد أو عكس أو إعادة تصنيف.'; }
      else if (o.dr <= 0.005) { st = 'لم يُراجع'; nt = 'مستحق ' + fmt(bal) + ' ومفيش حركة مدينة عليه في الفترة' + (o.lastDr ? ' (آخر حركة مدينة ' + o.lastDr + ')' : ' (لا توجد حركة مدينة مسجلة)') + '. راجع هل ما زال التزامًا قائمًا أو يحتاج عكس.'; }
      else { st = 'عليه حركة مدينة'; nt = 'الحركة المدينة ' + fmt(o.dr) + ' خلال الفترة وباقي ' + fmt(bal) + '. راجع الباقي.'; }
      rows.push({ type: 'مصروف مستحق', acct: o.k, bal, dr: r2(o.dr), cr: r2(o.cr), last: o.lastDr, days: since(o.lastDr), st, nt, bad: st !== 'سُوّي' }); });
    grp(isCust, 'عهدة').forEach(o => { const bal = r2(o.bal); if (Math.abs(bal) < 0.005 && !o.n) return; let st, nt; const dd = since(o.lastCr);
      if (Math.abs(bal) < 0.005) { st = 'سُوّيت'; nt = 'رصيد العهدة صفر.'; }
      else if (bal < 0) { st = 'رصيد دائن'; nt = 'العهدة رصيدها دائن ' + fmt(-bal) + ' (له). راجع القيد، العهدة عادة رصيدها مدين.'; }
      else if (!o.lastCr || dd > FU.days) { st = 'لم تُراجع'; nt = 'عليه ' + fmt(bal) + (o.lastCr ? ' وآخر تسوية بتاريخ ' + o.lastCr + ' (قبل ' + dd + ' يوم)' : ' ولا توجد أي تسوية مسجلة') + '. اطلب كشف تسوية العهدة.'; }
      else { st = 'سُوّيت حديثًا'; nt = 'آخر تسوية ' + o.lastCr + ' (قبل ' + dd + ' يوم) والرصيد المتبقي ' + fmt(bal) + '.'; }
      rows.push({ type: 'عهدة', acct: o.k, bal, dr: r2(o.dr), cr: r2(o.cr), last: o.lastCr, days: dd, st, nt, bad: st === 'لم تُراجع' || st === 'رصيد دائن' }); });
    // suppliers: FIFO ageing of unpaid invoices (credits) against payments (debits)
    const sup = {}; up.filter(isSup).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).forEach(l => { const k = l.code + ' - ' + l.acct, o = sup[k] = sup[k] || { k, inv: [], pay: 0 }; if ((l.cr || 0) > 0) o.inv.push({ d: l.date, a: l.cr, no: l.no }); if ((l.dr || 0) > 0) o.pay += l.dr; });
    const supRows = Object.keys(sup).map(k => { const o = sup[k]; let p = o.pay; const open = []; o.inv.forEach(i => { let a = i.a; const t = Math.min(a, p); a -= t; p -= t; if (a > 0.005) open.push({ d: i.d, a, no: i.no }); }); const bal = r2(open.reduce((t, i) => t + i.a, 0) - p), od = open.filter(i => cut && dDiff(i.d, cut) > FU.terms), odA = r2(od.reduce((t, i) => t + i.a, 0)), mx = od.length ? Math.max.apply(null, od.map(i => dDiff(i.d, cut) - FU.terms)) : 0; if (Math.abs(bal) < 0.005 && !open.length) return null;
      let st, nt; if (bal < -0.005) { st = 'رصيد مدين'; nt = 'دفعنا للمورد أكثر من فواتيره بمبلغ ' + fmt(-bal) + ' (دفعة مقدمة أو خطأ). راجع.'; } else if (odA > 0.005) { st = 'متأخر'; nt = 'عدّت فترة السداد (' + FU.terms + ' يوم) على ' + fmt(odA) + ' من أصل ' + fmt(bal) + '، وأقدم حركة مفتوحة تقديريًا بتاريخ ' + od[0].d + ' (تأخير ' + mx + ' يوم). لم نسدد.'; } else { st = 'ضمن المدة'; nt = 'المستحق ' + fmt(bal) + ' ولم تعدّ فترة السداد بعد.'; }
      return { k, bal, odA, mx, oldest: open.length ? open[0].d : '', st, nt, bad: st !== 'ضمن المدة' }; }).filter(Boolean).sort((a, b) => b.odA - a.odA);
    const cli = {}; up.filter(isCli).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).forEach(l => { const k = l.code + ' - ' + l.acct, o = cli[k] = cli[k] || { k, inv: [], pay: 0 }; if ((l.dr || 0) > 0) o.inv.push({ d: l.date, a: l.dr, no: l.no }); if ((l.cr || 0) > 0) o.pay += l.cr; });
    const cliRows = Object.keys(cli).map(k => { const o = cli[k]; let p = o.pay; const open = []; o.inv.forEach(i => { let a = i.a; const t = Math.min(a, p); a -= t; p -= t; if (a > 0.005) open.push({ d: i.d, a, no: i.no }); }); const bal = r2(open.reduce((t, i) => t + i.a, 0) - p), od = open.filter(i => cut && dDiff(i.d, cut) > FU.terms), odA = r2(od.reduce((t, i) => t + i.a, 0)), mx = od.length ? Math.max.apply(null, od.map(i => dDiff(i.d, cut) - FU.terms)) : 0; if (Math.abs(bal) < 0.005 && !open.length) return null;
      let st, nt; if (bal < -0.005) { st = 'رصيد دائن'; nt = 'العميل دفع أكثر من فواتيره بمبلغ ' + fmt(-bal) + ' (دفعة مقدمة أو خطأ). راجع.'; } else if (odA > 0.005) { st = 'متأخر'; nt = 'عدّت فترة السداد (' + FU.terms + ' يوم) على ' + fmt(odA) + ' من أصل ' + fmt(bal) + '، وأقدم حركة مفتوحة تقديريًا بتاريخ ' + od[0].d + ' (تأخير ' + mx + ' يوم). لم يسدد العميل.'; } else { st = 'ضمن المدة'; nt = 'المستحق على العميل ' + fmt(bal) + ' ولم تعدّ فترة السداد بعد.'; }
      return { k, bal, odA, mx, oldest: open.length ? open[0].d : '', st, nt, bad: st !== 'ضمن المدة' }; }).filter(Boolean).sort((a, b) => b.odA - a.odA);
    // depreciation by month: expected from the depreciation engine (per asset, capped at
    // cost, so fully-depreciated assets expect 0); a month counts as recorded only when the
    // recorded amount covers the expected within tolerance, partial shows the difference.
    const R = depChecks(D), fix = {}; up.filter(isFix).forEach(l => { const k = l.code + ' - ' + l.acct; fix[k] = (fix[k] || 0) + net(l); });
    const fixT = r2(Object.keys(fix).reduce((t, k) => t + Math.max(0, fix[k]), 0));
    const m0 = ((F.from || D.from || '')).slice(0, 7), m1 = ((F.to || D.to || '')).slice(0, 7), dm = {}, am = {};
    A.filter(l => inP(l) && isDepE(l)).forEach(l => { const m = l.date.slice(0, 7); dm[m] = (dm[m] || 0) + net(l); });
    A.filter(l => inP(l) && isAcc(l) && !isOpenTxt(l)).forEach(l => { const m = l.date.slice(0, 7); am[m] = (am[m] || 0) + (l.cr || 0) - (l.dr || 0); }); // opening restatement is not period movement
    const months = []; if (m0 && m1) for (let m = m0, i = 0; m <= m1 && i < 120; m = mAdd(m, 1), i++) months.push(m);
    const DC = depCalc(D);
    const AS = fuAssets(D, months, A, inP, net);
    const dep = months.map(m => { const e = r2(dm[m] || 0), a = r2(am[m] || 0), expect = r2((AS ? (AS.expBy[m] || 0) : DC.monthly[m] || 0)), gap = r2(Math.max(0, expect - e)), ok = expect <= 0.5 || e >= expect - 0.5;
      return { m, exp: e, acc: a, ok, expect, gap, partial: !ok && e > 0.005 }; });
    const depTot = r2(dep.reduce((t, x) => t + x.exp, 0)), expTot = r2(dep.reduce((t, x) => t + x.expect, 0)), miss = dep.filter(x => !x.ok).map(x => x.m), missTot = r2(dep.filter(x => !x.ok).reduce((t, x) => t + x.gap, 0));
    const monthly = dep.length ? Math.max.apply(null, dep.map(x => x.expect)) : 0;
    let dnote = '';
    if (fixT <= 0.005) dnote = 'لا توجد أصول ثابتة في الدفتر المحمّل حتى نهاية الفترة، فلا إهلاك مطلوب.';
    else if (expTot <= 0.5) dnote = 'لا إهلاك مطلوب في الفترة: الأصول مهلكة بالكامل أو لا تُهلك (أراضي/أعمال تحت التنفيذ/أقل من حد الرسملة).';
    else if (depTot <= 0.005) dnote = 'تنبيه: سجّل الإهلاك (الأداة لا تسجله). لم يُسجَّل أي إهلاك في أي شهر من الفترة. المتوقع بالقسط الثابت ' + fmt(monthly) + ' شهريًا (إجمالي ' + fmt(expTot) + ' عن ' + months.length + ' شهر).';
    else if (miss.length) dnote = 'تنبيه: إهلاك ناقص في ' + miss.length + ' شهر (' + miss.slice(0, 6).join('، ') + (miss.length > 6 ? ' …' : '') + ') بإجمالي فرق ' + fmt(missTot) + '. المسجل ' + fmt(depTot) + ' مقابل متوقع ' + fmt(expTot) + '. الشهر المسجل جزئيًا يظهر بفرقه، فراجع كل شهر. إن كان الإهلاك يُسجَّل دفعة واحدة (أول السنة أو شهر معين) فتأكد أن مجموعه يغطي الفترة كلها.';
    else dnote = 'الإهلاك مسجل في كل شهور الفترة. المسجل ' + fmt(depTot) + ' مقابل متوقع تقريبي ' + fmt(expTot) + (Math.abs(depTot - expTot) > Math.max(1, expTot * 0.1) ? ' (فرق ' + fmt(depTot - expTot) + '، راجع الأعمار أو الإضافات)' : '') + '.';
    const how = 'طريقة الحساب: قسط ثابت = تكلفة كل أصل ÷ (العمر بالسنوات × 12) لكل شهر، بدون قيمة متبقية، ويتوقف عند وصول المجمع إلى التكلفة. الأعمار المفترضة: سيارات وهواتف 5، أجهزة حاسب وطابعات 4، أثاث ومعدات 10، مباني 33، أراضي وأعمال تحت التنفيذ لا تُهلك. تقدير للمراجعة وليس قيدًا مسجلًا.';
    const bad = rows.filter(x => x.bad).length + supRows.filter(x => x.bad).length + cliRows.filter(x => x.bad).length + (miss.length ? 1 : 0);
    return { rows, sup: supRows, cli: cliRows, dep, depAssets: DC.depAssets, AS, fixT, monthly, depTot, expTot, miss, missTot, dnote, how, bad, from: D.from, to: D.to, prop: R.prop };
  }
  const depGap = x => Math.round(Math.max(0, x.expect - (x.exp || 0)) * 100) / 100;
  const depMean = x => x.expect <= 0.5 ? '<b style="color:#0b6e4f">' + T('لا إهلاك مطلوب لهذا الشهر (مهلك بالكامل أو لا يُهلك).', 'No depreciation due this month.') + '</b>' : x.ok ? '<b style="color:#0b6e4f">' + T('تم تسجيل الإهلاك. لا يلزم شيء.', 'Recorded. Nothing to do.') + '</b>' : (!(x.exp > 0) ? '<b style="color:#c2185b">' + T('القيد ناقص: لم يُسجَّل إهلاك لهذا الشهر. سجّل قيد إهلاك بمبلغ ' + fmt(depGap(x)) + ' (مدين: مصروف الإهلاك، دائن: مجمع الإهلاك).', 'Missing: record ' + fmt(depGap(x))) + '</b>' : '<b style="color:#b45309">' + T('المسجل جزئي (' + fmt(x.exp) + ' من ' + fmt(x.expect) + '). سجّل الفرق ' + fmt(depGap(x)) + '.', 'Partially recorded; record the difference ' + fmt(depGap(x))) + '</b>');
  function depSum(F2) { const miss = F2.dep.filter(x => !x.ok), tot = Math.round(miss.reduce((t, x) => t + depGap(x), 0) * 100) / 100, rec = F2.dep.length - miss.length, ex = F2.dep.length ? Math.max.apply(null, F2.dep.map(x => x.expect)) : 0; return '<div style="background:#fff8e1;border-radius:8px;padding:9px 11px;font-size:12.5px;line-height:1.9;margin:0 0 8px"><b>' + T('الخلاصة: ', 'Summary: ') + '</b>' + T('الإهلاك المتوقع ' + fmt(ex) + ' كل شهر. اتسجل في ' + rec + ' شهر من ' + F2.dep.length + '، وناقص ' + miss.length + ' شهر بإجمالي ' + fmt(tot) + '. «المتوقع» حسبناه من الأصول الثابتة (التكلفة ÷ العمر)، و«المسجل» هو اللي موجود فعلاً في الدفتر كمصروف إهلاك. الفرق يعني قيد إهلاك لم يُسجَّل بعد: راجع المحاسب وسجّله (الأداة لا تسجل شيئًا). ولو الإهلاك بيتسجل دفعة واحدة في آخر السنة، فالأشهر دي ممكن تكون عادية: قارن بإجمالي السنة.', 'Expected ' + fmt(ex) + ' per month; missing ' + miss.length + ' months, total ' + fmt(tot) + '.') + '</div>'; }

  const cellW = h => '<div style="min-width:240px;max-width:420px;white-space:normal;line-height:1.7;word-break:break-word">' + h + '</div>';
  const stMean = (a, m, r) => { const nm = '«' + esc(a.name) + '»', g = Math.round((r.exp - r.rec) * 100) / 100;
    if (r.st === 'yr') return '<span style="color:#0b6e4f">' + T('مغطّى بقيد إهلاك سنوي لـ' + nm + ' (الإهلاك بيتسجل دفعة واحدة للسنة). لا يُعتبر ناقصًا.', 'Covered by a yearly entry.') + '</span>';
    return r.st === 'ok' ? '<b style="color:#0b6e4f">' + T('تم تسجيل إهلاك ' + nm + ' لشهر ' + m + '. لا يلزم شيء.', 'Recorded.') + '</b>' : r.st === 'miss' ? '<b style="color:#c2185b">' + T('لم يُسجَّل إهلاك ' + nm + ' لشهر ' + m + '. سجّل قيد إهلاك بمبلغ ' + fmt(g) + ' (مدين: مصروف الإهلاك، دائن: مجمع الإهلاك).', 'Missing: ' + fmt(g)) + '</b>' : r.st === 'low' ? '<b style="color:#b45309">' + T('المسجّل لـ' + nm + ' أقل من المتوقع. سجّل الفرق ' + fmt(g) + '.', 'Lower by ' + fmt(g)) + '</b>' : '<b style="color:#b45309">' + T('المسجّل لـ' + nm + ' أكثر من المتوقع بمبلغ ' + fmt(-g) + '. راجع القيد.', 'Higher by ' + fmt(-g)) + '</b>'; };
  const entTxt = (a, m) => { const e = a.ents[m]; if (!e.length) return '<span style="color:#c2185b">' + T('غير مسجّل', 'Not recorded') + '</span>'; return e.map(x => esc(x.d) + ' | ' + T('قيد رقم ', 'JE ') + esc(x.no) + ' | ' + fmt(x.a) + (x.kind === 'direct' ? '' : '<br><span style="font-size:11px;color:#555">' + T(x.kind === 'class' ? 'من قيد إهلاك واحد بقيمة ' + fmt(x.full) + ' لفئة الأصول، موزّع على أصولها بنسبة القسط' : 'من قيد إهلاك عام بقيمة ' + fmt(x.full) + '، موزّع على كل الأصول بنسبة القسط', 'allocated') + '</span>')).join('<hr style="margin:3px 0;border:0;border-top:1px dashed #ccc">'); };

  const yrTxt = { ok: ['سليم: الإهلاك مسجّل شهريًا ويغطي السنة', '#0b6e4f'], okyr: ['سليم: مسجّل كقيد سنوي واحد يغطي السنة (ليس نقصًا شهريًا)', '#0b6e4f'], miss: ['لم يُسجَّل أي إهلاك في هذه السنة', '#c2185b'], lapsed: ['سُجّل في السنة السابقة ولم يُسجَّل هذه السنة بعد', '#c2185b'], part: ['مسجّل جزئيًا: ناقص عن المتوقع', '#b45309'], high: ['المسجّل أكثر من المتوقع: راجع', '#b45309'], na: ['لا إهلاك متوقع في هذه السنة', '#555'] };
  function yearBlock(a, AS) {
    const pt = a.pat === 'monthly' ? T('نمط التسجيل: شهري', 'Pattern: monthly') : a.pat === 'yearly' ? T('نمط التسجيل: قيد سنوي دفعة واحدة', 'Pattern: yearly lump') : T('نمط التسجيل: لا يوجد إهلاك مسجّل', 'Pattern: none recorded');
    return '<div style="font-size:12px;margin:4px 0;font-weight:700">' + pt + ' | ' + T('بدأ إهلاكه من شهر ', 'Starts ') + esc(String(a.start).slice(0, 7)) + '</div><div style="overflow-x:auto">' + tbl([T('السنة', 'Year'), T('المتوقع', 'Expected'), T('المسجل', 'Recorded'), T('القيود (تاريخ | رقم | مبلغ)', 'Entries'), T('الحالة', 'Status')], a.yk.map(y => { const o = a.yr[y], t = yrTxt[o.st]; return ['<b>' + y + '</b>', fmt(o.e), fmt(o.r), cellW(o.ents.length ? o.ents.map(x => esc(x.d) + ' | ' + esc(x.no) + ' | ' + fmt(x.a)).join('<br>') : '<span style="color:#c2185b">' + T('غير مسجّل', 'Not recorded') + '</span>'), cellW('<b style="color:' + t[1] + '">' + T(t[0], t[0]) + '</b>')]; })) + '</div>';
  }

  const MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], mLab = m => MN[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  const chip = (t, c) => '<span style="display:inline-block;padding:2px 9px;border-radius:12px;font-weight:700;font-size:12px;color:#fff;background:' + c + ';white-space:nowrap">' + t + '</span>';
  function depRows(a, rs) {
    const r2 = v => Math.round(v * 100) / 100, out = []; let i = 0;
    while (i < rs.length) { const m = rs[i], q = a.rows[m];
      if (q.st === 'miss' && !a.ents[m].length) { let k = i, e = 0; while (k < rs.length && a.rows[rs[k]].st === 'miss' && !a.ents[rs[k]].length) { e += a.rows[rs[k]].exp; k++; } const n = k - i, lab = n === 1 ? mLab(m) : mLab(m) + ' ← ' + mLab(rs[k - 1]) + ' (' + n + ' شهر)';
        out.push(['<b>' + lab + '</b>', fmt(r2(e)), fmt(0), fmt(r2(e)), '-', '-', '-', chip(T('غير مسجّل: سجّل ', 'Not recorded: ') + fmt(r2(e)), '#c2185b')]); i = k; continue; }
      const en = a.ents[m], g = r2(q.exp - q.rec), c = q.st === 'ok' ? chip(T('سليم', 'OK'), '#0b6e4f') : q.st === 'yr' ? chip(T('مغطّى بقيد سنوي', 'Yearly entry'), '#0b6e4f') : q.st === 'low' ? chip(T('أقل: سجّل ', 'Lower: ') + fmt(g), '#b45309') : q.st === 'high' ? chip(T('أكثر بـ ', 'Higher by ') + fmt(-g), '#b45309') : chip(T('ناقص: سجّل ', 'Missing: ') + fmt(g), '#c2185b');
      const sub = en.some(x => x.kind !== 'direct') ? '<div style="font-size:11px;color:#555">' + T('موزّع من قيد عام بنسبة القسط', 'allocated') + '</div>' : '';
      out.push([mLab(m), fmt(q.exp), fmt(q.rec), fmt(g), en.length ? en.map(x => esc(x.d)).join('<br>') : '-', en.length ? en.map(x => esc(x.no)).join('<br>') : '-', en.length ? en.map(x => esc(x.nm || '-')).join('<br>') : '-', c + sub]); i++; }
    return out;
  }
  function assetNote(a, AS) {
    const r2 = v => Math.round(v * 100) / 100, mo = AS.months, last = mo[mo.length - 1], n = Math.max(0, Math.min(a.em, mi(last + '-01')) - a.sm + 1), acc = r2(Math.min(a.cost, a.monthly * n)), rec = r2(mo.reduce((t, m) => t + a.rows[m].rec, 0)), rate = Math.round(10000 / a.life) / 100;
    const yrs = a.yk.map(y => y + ': ' + fmt(a.yr[y].r) + ' من ' + fmt(a.yr[y].e)).join(' | ');
    return '<div style="font-size:12.5px;line-height:1.95;background:#f8fafc;border-radius:6px;padding:7px 9px;margin:4px 0">' + T('<b>ملاحظة عن الأصل:</b> التكلفة ' + fmt(a.cost) + '، العمر ' + a.life + ' سنة، نسبة الإهلاك السنوية ' + rate + '% من التكلفة. <b>الإهلاك الشهري المفروض = ' + fmt(a.monthly) + '</b> (التكلفة ÷ ' + (a.life * 12) + ' شهر). يبدأ من شهر ' + String(a.start).slice(0, 7) + '. المجمع المفروض حتى ' + last + ' (' + n + ' شهر) = ' + fmt(acc) + '. المسجّل فعلاً في الفترة المعروضة = ' + fmt(rec) + '، والفرق ' + fmt(r2(acc - rec)) + '. المسجّل لكل سنة (المسجّل من المتوقع): ' + yrs + '.', 'Asset note') + '</div>';
  }

  function depSumHtml(F2) {
    const AS = F2.AS, r2 = v => Math.round(v * 100) / 100, tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>', T0 = AS.T;
    let h = '<div style="font-size:12.5px;line-height:1.9;background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:6px 0"><b>' + T('الجدول (ب): ملخص الفئات ومجمع الإهلاك مقابل الميزانية. ', 'Table B: category summary vs balance sheet. ') + '</b>' + T('الجدول الأول يجمع الأصول حسب الفئة (التكلفة والإضافات والإهلاك المفروض). الجدول الثاني يقارن مجمع الإهلاك المفروض بالمسجّل فعلاً في حسابات مجمع الإهلاك بالدفتر، وهي نفس الأرقام اللي بتظهر في الميزانية. الفرق = إهلاك لم يُسجَّل بعد.', 'Computed vs ledger accumulated depreciation.') + '</div>';
    h += '<h4 style="margin:8px 0 4px">' + T('١. حسب فئة الأصل', '1. By class') + '</h4>' + tw([T('الفئة', 'Class'), T('العمر', 'Life'), T('تكلفة أول الفترة', 'Opening cost'), T('إضافات الفترة', 'Additions'), T('التكلفة نهاية الفترة', 'Closing cost'), T('إهلاك الفترة (المفروض)', 'Charge'), T('المجمع المفروض نهاية الفترة', 'Closing acc.'), T('صافي القيمة', 'NBV')], AS.cls.map(c => [esc(c.cls), c.life || '-', fmt(c.openCost), fmt(c.add), fmt(c.openCost + c.add), fmt(c.charge), fmt(c.closeAcc), fmt(c.openCost + c.add - c.closeAcc)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '', '<b>' + fmt(T0.openCost) + '</b>', '<b>' + fmt(T0.add) + '</b>', '<b>' + fmt(T0.openCost + T0.add) + '</b>', '<b>' + fmt(T0.charge) + '</b>', '<b>' + fmt(T0.closeAcc) + '</b>', '<b>' + fmt(T0.openCost + T0.add - T0.closeAcc) + '</b>']]));
    const names = Object.keys(AS.ledAcc).concat(Object.keys(AS.grpC).filter(g => g && !(g in AS.ledAcc))), rows = names.map(g => { const c = AS.grpC[g] || { cost: 0, calc: 0, n: 0 }, led = r2(AS.ledAcc[g] || 0); return [esc(g), c.n, fmt(c.cost), fmt(r2(c.calc)), fmt(led), fmt(r2(c.calc - led))]; });
    const un = AS.grpC['']; if (un) rows.push([T('أصول بلا حساب مجمع مطابق بالاسم', 'No matching acc. account'), un.n, fmt(un.cost), fmt(r2(un.calc)), fmt(0), fmt(r2(un.calc))]);
    const tl = r2(Object.keys(AS.ledAcc).reduce((t, g) => t + AS.ledAcc[g], 0)), tc = r2(T0.closeAcc);
    rows.push(['<b>' + T('الإجمالي', 'Total') + '</b>', '', '', '<b>' + fmt(tc) + '</b>', '<b>' + fmt(tl) + '</b>', '<b style="color:' + (Math.abs(tc - tl) < 0.01 ? '#0b6e4f' : '#c2185b') + '">' + fmt(r2(tc - tl)) + '</b>']);
    h += '<h4 style="margin:10px 0 4px">' + T('٢. مجمع الإهلاك: المفروض مقابل المسجّل في الدفتر (الميزانية) حتى ' + AS.to, '2. Accumulated depreciation vs ledger') + '</h4>' + tw([T('حساب مجمع الإهلاك', 'Accumulated account'), T('عدد الأصول', 'Assets'), T('تكلفة الأصول', 'Cost'), T('المجمع المفروض', 'Computed'), T('المجمع المسجّل (الميزانية)', 'Recorded (balance sheet)'), T('الفرق (غير مسجّل)', 'Not recorded')], rows);
    return h;
  }
  function ndHtml(AS) { if (!AS.nd || !AS.nd.length) return ''; const tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>'; return '<h4 style="margin:12px 0 4px">' + T('أصول مسجّلة في القيود ولا إهلاك متوقع عليها في الفترة (' + AS.nd.length + ')', 'Assets with no expected depreciation') + '</h4>' + tw([T('الأصل', 'Asset'), T('تاريخ القيد', 'Date'), T('رقم القيد', 'JE'), T('التكلفة', 'Cost'), T('السبب', 'Reason')], AS.nd.map(x => [esc(x.name), esc(x.date), esc(x.no), fmt(x.cost), cellW(esc(x.why))])); }
  function mvHtml(a, AS) { const l = (AS.mv || []).filter(x => x.code === a.code); if (!l.length) return ''; const n = AS.as.filter(x => x.code === a.code).length; return '<details style="margin:4px 0"><summary style="cursor:pointer;font-size:12.5px;color:#14285a">' + T('كل حركات حساب الأصل (' + l.length + ')' + (n > 1 ? ': الحساب فيه ' + n + ' أصول' : ''), 'Account movements') + '</summary><div style="overflow-x:auto">' + tbl([T('التاريخ', 'Date'), T('رقم القيد', 'JE'), T('البيان', 'Text'), T('مدين', 'Debit'), T('دائن', 'Credit')], l.map(x => [esc(x.d), esc(x.no), esc(x.es || x.ds), fmt(x.dr), fmt(x.cr)])) + '</div></details>'; }

  function lifeTable(a) {
    const r2 = v => Math.round(v * 100) / 100, sy = +String(a.start).slice(0, 4), sm0 = +String(a.start).slice(5, 7) - 1, tot = a.life * 12, rows = []; let left = tot, acc = 0;
    for (let y = sy, k = 0; left > 0 && k < 60; y++, k++) { const n = Math.min(left, k === 0 ? 12 - sm0 : 12), d = r2(a.monthly * n), last = left - n <= 0, dd = last ? r2(a.cost - acc) : d; acc = r2(acc + dd); left -= n; const rc = a.yr && a.yr[String(y)] ? a.yr[String(y)] : null;
      rows.push([String(y), n, fmt(dd), fmt(acc), fmt(r2(a.cost - acc)), rc ? fmt(rc.r) : '-', rc ? fmt(r2(dd - rc.r)) : '-']); }
    return '<div style="font-size:12px;font-weight:700;margin:6px 0 2px">' + T('الإهلاك المفروض لكل سنة (من شهر الشراء، العمر ' + a.life + ' سنة، ' + tot + ' شهر)', 'Yearly schedule') + '</div><div style="overflow-x:auto">' + tbl([T('السنة', 'Year'), T('عدد الشهور', 'Months'), T('الإهلاك المفروض', 'Depreciation'), T('المجمع', 'Accumulated'), T('صافي القيمة', 'NBV'), T('المسجّل (في الفترة)', 'Recorded'), T('الفرق', 'Diff')], rows) + '</div>';
  }
  function assetStat(a, AS) {
    const r2 = v => Math.round(v * 100) / 100, mo = AS.months, rs = mo.filter(m => a.rows[m].exp > 0.005 || a.rows[m].rec > 0.005), e = r2(rs.reduce((t, m) => t + a.rows[m].exp, 0)), r = r2(rs.reduce((t, m) => t + a.rows[m].rec, 0)), miss = r2(Math.max(0, e - r)), ent1 = [].concat(...mo.map(m => a.ents[m]))[0];
    return { e, r, miss, covered: a.monthly > 0 ? r / a.monthly : 0, needM: a.monthly > 0 ? e / a.monthly : 0, expN: (ent1 && ent1.acct) || AS.topAcc || 'مصروف الإهلاك', accN: Object.keys(AS.ledAcc || {})[0] || 'مجمع الإهلاك' };
  }
  function schedRows(a, AS) {
    const r2 = v => Math.round(v * 100) / 100, toM = mi(String(AS.to || '').slice(0, 7) + '-01'), last = Math.min(a.em, toM), out = []; let acc = 0;
    for (let ix = a.sm; ix <= last; ix++) { const y = String(Math.floor(ix / 12)), mm = y + '-' + String(ix % 12 + 1).padStart(2, '0'), q = a.rows[mm], dep = ix === a.em ? r2(a.cost - acc) : a.monthly; acc = r2(acc + dep); out.push({ y, m: mm, dep, acc, nbv: a.disposedFull && ix >= last ? 0 : r2(a.cost - acc), rec: q ? q.rec : 0 }); }
    return out;
  }
  function fullDep(D) {
    let F2 = null; try { F2 = fuData(D); } catch (e) { F2 = null; } if (!F2 || !F2.AS || !F2.AS.as.length) return '';
    const AS = F2.AS, r2 = v => Math.round(v * 100) / 100, st = AS.as.map(a => [a, assetStat(a, AS)]), tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>';
    const tot = r2(st.reduce((t, x) => t + x[1].miss, 0)), expN = st.map(x => x[1].expN)[0], accN = st.map(x => x[1].accN)[0];
    let h = '<h2 style="color:#14285a;margin:14px 0 4px">' + T('الأصول الثابتة والإهلاك', 'Fixed assets and depreciation') + '</h2><div style="font-size:12px;color:#555;margin-bottom:6px">' + T('الفترة: ', 'Period: ') + esc(AS.from || D.from) + ' → ' + esc(AS.to) + '</div>';
    h += depSumHtml(F2);
    h += '<h4 style="margin:12px 0 4px">' + T('قيود الإقفال المقترحة للإهلاك (تقدير، مفيش ترحيل)', 'Suggested closing entries (estimate)') + '</h4>' + tw([T('الأصل', 'Asset'), T('التكلفة', 'Cost'), T('العمر', 'Life'), T('المفروض حتى نهاية الفترة', 'Due'), T('المسجّل', 'Recorded'), T('المطلوب تسجيله', 'To record'), T('القيد', 'Entry')], st.map(x => [esc(shortNm(x[0])), fmt(x[0].cost), x[0].life, fmt(x[1].e), fmt(x[1].r), '<b>' + fmt(x[1].miss) + '</b>', x[1].miss > 0.005 ? T('من ح/ ', 'Dr ') + esc(x[1].expN) + '<br>' + T('إلى ح/ ', 'Cr ') + esc(x[1].accN) : '-']).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '', '', '', '', '<b>' + fmt(tot) + '</b>', tot > 0.005 ? T('من ح/ ', 'Dr ') + esc(expN) + ' ' + fmt(tot) + '<br>' + T('إلى ح/ ', 'Cr ') + esc(accN) + ' ' + fmt(tot) : '-']]));
    h += cardsHtml(AS.as, AS);
    return h.replace(/<details/g, '<details open');
  }
  function fullDepSheets(D) {
    let F2 = null; try { F2 = fuData(D); } catch (e) { F2 = null; } if (!F2 || !F2.AS || !F2.AS.as.length) return [];
    const AS = F2.AS, r2 = v => Math.round(v * 100) / 100, hd = t => [[t], ['من', AS.from || D.from, 'إلى', AS.to], ['إعداد: أحمد المغازي ومحمد اللواتي'].concat([]), CO() ? ['الشركة: ' + CO()] : [], []];
    const a1 = hd('الأصول الثابتة: بطاقات الأصول'); a1.push(['الأصل', 'المصدر', 'رقم قيد الشراء', 'تاريخ الشراء', 'اسم القيد', 'شهر بداية الإهلاك', 'التكلفة', 'العمر (سنة)', 'النسبة السنوية %', 'القسط الشهري', 'المفروض حتى نهاية الفترة', 'المسجّل', 'عدد الشهور المغطاة', 'الناقص', 'القيمة الدفترية (التكلفة - المسجّل)', 'القيمة الدفترية لو الإهلاك كامل', 'القيد المقترح: مدين', 'القيد المقترح: دائن', 'عمر 3: المطلوب', 'عمر 3: صافي القيمة', 'عمر 5: المطلوب', 'عمر 5: صافي القيمة']);
    const toM = mi(String(AS.to || '').slice(0, 7) + '-01');
    AS.as.forEach(a => { const x = assetStat(a, AS), el = Math.max(0, toM - a.sm + 1), c = L => { const acc = r2(Math.min(el, L * 12) * a.cost / (L * 12)); return [r2(Math.max(0, acc - x.r)), r2(a.cost - Math.max(acc, x.r))]; }, c3 = c(3), c5 = c(5);
      a1.push([shortNm(a), a.inf ? 'مستنتج من قيود الإهلاك (تكلفة تقديرية)' : 'قيد يومية', a.buyNo, a.date, a.buyDesc || '', String(a.start).slice(0, 7), a.cost, a.life, r2(100 / a.life), a.monthly, x.e, x.r, r2(x.covered), x.miss, r2(a.cost - x.r), r2(a.cost - x.e), x.miss > 0.005 ? x.expN : '', x.miss > 0.005 ? x.accN : '', c3[0], c3[1], c5[0], c5[1]]); });
    a1.push([], ['طريقة الحساب: القسط الثابت. شهر الشراء أو شهر الجاهزية للاستخدام يُحسب شهرًا كاملًا. القيمة المتبقية صفر. القيد المقترح تقدير يتغير بشهر الجاهزية والعمر والقيمة المتبقية.']);
    const a2 = hd('جدول الإهلاك الشهري لكل أصل'); a2.push(['الأصل', 'السنة', 'الشهر', 'إهلاك الشهر', 'المجمع', 'صافي القيمة', 'المسجّل', 'الحالة']);
    AS.as.forEach(a => { const rr = schedRows(a, AS), byY = {}; rr.forEach(q => { (byY[q.y] = byY[q.y] || []).push(q); }); Object.keys(byY).sort().forEach(y => { const L = byY[y], tD = r2(L.reduce((t, q) => t + q.dep, 0)), tR = r2(L.reduce((t, q) => t + q.rec, 0)), tM = r2(Math.max(0, tD - tR)); L.forEach(q => a2.push([shortNm(a), q.y, q.m, q.dep, q.acc, q.nbv, q.rec, tM > 0.5 && Math.max(0, q.dep - q.rec) > 0.5 ? 'غير مسجّل' : 'مسجّل'])); a2.push([shortNm(a), 'إجمالي ' + y, '', tD, L[L.length - 1].acc, L[L.length - 1].nbv, tR, tM > 0.5 ? 'ناقص ' + tM : '']); }); });
    const a3 = hd('ملخص الإهلاك مقابل الميزانية'); a3.push(['الفئة', 'العمر', 'تكلفة أول الفترة', 'إضافات الفترة', 'التكلفة نهاية الفترة', 'إهلاك الفترة', 'المجمع المفروض', 'صافي القيمة']);
    (AS.cls || []).forEach(c => a3.push([c.cls, c.life || '', r2(c.openCost), r2(c.add), r2(c.openCost + c.add), r2(c.charge), r2(c.closeAcc), r2(c.openCost + c.add - c.closeAcc)]));
    a3.push([], ['حساب مجمع الإهلاك', 'عدد الأصول', 'تكلفة الأصول', 'المجمع المفروض', 'المسجّل في الدفتر', 'الفرق (غير مسجّل)']);
    const nm = Object.keys(AS.ledAcc).concat(Object.keys(AS.grpC).filter(g => g && !(g in AS.ledAcc))); nm.forEach(g => { const c = AS.grpC[g] || { cost: 0, calc: 0, n: 0 }, led = r2(AS.ledAcc[g] || 0); a3.push([g, c.n, r2(c.cost), r2(c.calc), led, r2(c.calc - led)]); });
    return [['DepAssets', a1, [30, 24, 12, 12, 30, 12, 14, 10, 12, 14, 16, 14, 14, 14, 18, 18, 30, 30, 14, 14, 14, 14]], ['DepSchedule', a2, [30, 14, 10, 14, 14, 14, 14, 14]], ['DepSummary', a3, [34, 12, 16, 16, 18, 16, 16, 16]]];
  }
  function depSel(F2) { return (F2.AS ? F2.AS.as : []).filter(a => (!FU.asset || String(a.id) === String(FU.asset)) && (!FU.q || nrmA(a.name + ' ' + a.code).indexOf(nrmA(FU.q)) >= 0)); }
  function shortNm(a) { const p = String(a.name).split(' / '), it = p.length > 1 ? p.slice(1).join(' / ') : p[0]; let t = it.split(/\s+(?:شراء|من شركة|من مؤسسة|فاتورة|\|)\s*/)[0].trim(); if (t.length > 48) t = t.slice(0, 48).trim() + '…'; return t || it.slice(0, 48); }
  function schedHtml(a, AS) {
    const r2 = v => Math.round(v * 100) / 100, toM = mi(String(AS.to || '').slice(0, 7) + '-01'), last = Math.min(a.em, toM), ent1 = [].concat(...AS.months.map(m => a.ents[m]))[0];
    const accN = Object.keys(AS.ledAcc || {})[0] || 'مجمع الإهلاك', expN = (ent1 && ent1.acct) || AS.topAcc || 'مصروف الإهلاك';
    const yrs = {}; let acc = 0;
    for (let ix = a.sm; ix <= last; ix++) { const y = String(Math.floor(ix / 12)), mm = y + '-' + String(ix % 12 + 1).padStart(2, '0'), q = a.rows[mm], dep = ix === a.em ? r2(a.cost - acc) : a.monthly, rec = q ? q.rec : 0;
      acc = r2(acc + dep); (yrs[y] = yrs[y] || []).push({ m: mm, dep, acc, nbv: a.disposedFull && ix >= last ? 0 : r2(a.cost - acc), rec, miss: r2(Math.max(0, dep - rec)) }); }
    const head = '<div style="font-size:13px;margin:8px 0 2px;line-height:1.9"><b>' + T('جدول الإهلاك الشهري', 'Monthly schedule') + '</b> | ' + T('الطريقة: القسط الثابت', 'Method: straight-line') + ' | ' + T('عمر الأصل: ', 'Life: ') + '<b>' + a.life + T(' سنة', ' years') + '</b> | ' + T('المصدر: قيد يومية', 'Source: journal entry') + ' | ' + T('التكلفة ', 'Cost ') + fmt(a.cost) + '</div>';
    return head + Object.keys(yrs).sort().map(y => { const rs = yrs[y], tD = r2(rs.reduce((t, x) => t + x.dep, 0)), tR = r2(rs.reduce((t, x) => t + x.rec, 0)), tM = r2(Math.max(0, tD - tR)), lastR = rs[rs.length - 1];
      const body = rs.map(x => [mLab(x.m), fmt(x.dep), fmt(x.acc), fmt(x.nbv), fmt(x.rec), x.miss > 0.5 && tM > 0.5 ? '<b style="color:#c2185b">' + T('غير مسجّل ', 'Not recorded ') + fmt(x.miss) + '</b>' : '<b style="color:#0b6e4f">' + T('مسجّل', 'Recorded') + '</b>']);
      body.push(['<b>' + T('إجمالي ' + y, 'Total ' + y) + '</b>', '<b>' + fmt(tD) + '</b>', '<b>' + fmt(lastR.acc) + '</b>', '<b>' + fmt(lastR.nbv) + '</b>', '<b>' + fmt(tR) + '</b>', '<b>' + fmt(tM) + '</b>']);
      return '<details style="margin:4px 0"><summary style="cursor:pointer;font-weight:700;color:#14285a">' + T('سنة ' + y + ' | الإهلاك ' + fmt(tD) + ' | المجمع آخر السنة ' + fmt(lastR.acc) + ' | صافي القيمة ' + fmt(lastR.nbv) + (tM > 0.5 ? ' | غير مسجّل ' + fmt(tM) : ''), 'Year ' + y) + '</summary><div style="overflow-x:auto">' + tbl([T('الشهر', 'Month'), T('إهلاك الشهر', 'Monthly dep.'), T('المجمع (تراكمي)', 'Accumulated'), T('صافي القيمة (التكلفة - المجمع)', 'NBV'), T('المسجّل', 'Recorded'), T('الحالة', 'Status')], body) + '</div>'
        + (tM > 0.5 ? '<div style="font-size:12.5px;background:#fff7ed;border:1px solid #fdba74;border-radius:6px;padding:6px 8px;margin:4px 0;line-height:1.9"><b>' + T('قيد مقترح لإقفال سنة ' + y + ' (للمراجعة فقط، مفيش ترحيل): ', 'Suggested closing entry ' + y + ': ') + '</b><br>' + T('من ح/ ', 'Dr ') + esc(expN) + ' ' + fmt(tM) + '<br>' + T('إلى ح/ ', 'Cr ') + esc(accN) + ' ' + fmt(tM) + '<br>' + T('الأشهر: ', 'Months: ') + rs.filter(x => x.miss > 0.5 && x.rec <= 0.005).map(x => MN[+x.m.slice(5, 7) - 1]).join('، ') + '</div>' : '') + '</details>'; }).join('');
  }
  function sugHtml(a, AS, r) {
    const r2 = v => Math.round(v * 100) / 100, toM = Math.min(mi(String(AS.to || '').slice(0, 7) + '-01'), a.em), el = Math.max(0, toM - a.sm + 1), ent1 = [].concat(...AS.months.map(m => a.ents[m]))[0];
    const accN = Object.keys(AS.ledAcc || {})[0] || 'مجمع الإهلاك', expN = (ent1 && ent1.acct) || AS.topAcc || 'مصروف الإهلاك';
    const col = L => { const mo = a.cost / (L * 12), acc = r2(Math.min(el, L * 12) * mo), need = r2(Math.max(0, acc - r)), nbv = r2(a.cost - Math.max(acc, r)); return { L, mo: r2(mo), acc, need, nbv }; };
    const c3 = col(3), c5 = col(5), cur = a.life, hl = L => cur === L ? 'background:#fef9c3' : '';
    const td = (v, L) => '<td style="padding:3px 8px;' + hl(L) + '">' + v + '</td>';
    const row = (k, f) => '<tr><td style="padding:3px 8px;color:#555;white-space:nowrap">' + k + '</td>' + td(f(c3), 3) + td(f(c5), 5) + '</tr>';
    const en = c => c.need > 0.005 ? T('من ح/ ', 'Dr ') + esc(expN) + ' ' + fmt(c.need) + '<br>' + T('إلى ح/ ', 'Cr ') + esc(accN) + ' ' + fmt(c.need) : T('لا يوجد قيد مطلوب', 'No entry needed');
    return '<div style="font-size:12px;color:#555;margin:6px 0 2px">' + T('اقتراح القيد وصافي القيمة في نهاية الفترة (' + esc(AS.to) + ') بعمر 3 وعمر 5 سنوات (المظلّل = العمر المختار حاليًا). مجرد اقتراح، مفيش ترحيل:', 'Suggested entry and NBV at period end for 3 vs 5 years (shaded = current). Suggestion only:') + '</div><div style="overflow-x:auto"><table style="font-size:12.5px;border-collapse:collapse;border:1px solid #cbd5e1"><thead><tr><th></th><th style="padding:3px 8px">' + T('عمر 3 سنوات', '3 years') + '</th><th style="padding:3px 8px">' + T('عمر 5 سنوات', '5 years') + '</th></tr></thead><tbody>'
      + row(T('القسط الشهري', 'Monthly'), c => fmt(c.mo)) + row(T('المجمع المفروض حتى نهاية الفترة', 'Accumulated due'), c => fmt(c.acc)) + row(T('المسجّل', 'Recorded'), c => fmt(r)) + row(T('المطلوب تسجيله', 'To record'), c => '<b>' + fmt(c.need) + '</b>') + row(T('القيد المقترح', 'Suggested entry'), en) + row(T('صافي القيمة الدفترية بعد القيد', 'NBV after entry'), c => '<b>' + fmt(c.nbv) + '</b>') + '</tbody></table></div>';
  }
  function cardsHtml(sel, AS) {
    const r2 = v => Math.round(v * 100) / 100, mo = AS.months, f1 = v => String(Math.round(v * 10) / 10);
    return '<h4 style="margin:10px 0 4px;color:#14285a">' + T('بطاقة كل أصل (ملخص بسيط)', 'Asset cards') + '</h4>' + '<div style="font-size:12.5px;line-height:1.9;background:#eff6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px 10px;margin:8px 0"><b>' + T('طريقة الحساب: ', 'Method: ') + '</b>' + T('القسط الثابت. شهر الشراء (أو شهر "جاهز للاستخدام" لو عدّلته في خانة شهر البداية) بيتحسب شهر كامل مهما كان يوم الشراء. القيمة المتبقية (الخردة) = صفر. القسط الشهري = التكلفة ÷ (العمر × 12). القيد المقترح وصافي القيمة تقدير: بيتغيّروا لو غيّرت شهر الجاهزية أو العمر أو لو فيه قيمة متبقية، فراجعهم قبل التسجيل. ملخصات السنة والأصل كلها بتستخدم شهر البداية المعدّل.', 'Straight-line. The purchase month (or the available-for-use month you set) counts as a full month. Residual value is zero. The suggested entry and NBV are estimates that depend on that month, the life and any residual value.') + '</div>' + sel.map(a => {
      const rs = mo.filter(m => a.rows[m].exp > 0.005 || a.rows[m].rec > 0.005), e = r2(rs.reduce((t, m) => t + a.rows[m].exp, 0)), r = r2(rs.reduce((t, m) => t + a.rows[m].rec, 0)), miss = r2(Math.max(0, e - r)), has = r > 0.005;
      const covered = a.monthly > 0 ? r / a.monthly : 0, needM = a.monthly > 0 ? e / a.monthly : 0, missM = a.monthly > 0 ? miss / a.monthly : 0;
      const recY = (a.yk || []).filter(y => a.yr[y].r > 0.005).map(y => { const ms = mo.filter(m => m.slice(0, 4) === y && a.ents[m].length).map(m => MN[+m.slice(5, 7) - 1]); return y + (ms.length ? ' (' + ms.join('، ') + ')' : '') + ' = ' + fmt(a.yr[y].r); });
      const bad = (a.yk || []).filter(y => a.yr[y].e > 0.005 && a.yr[y].r < a.yr[y].e - 0.5).map(y => y + (a.yr[y].r <= 0.005 ? ' (ولا قيد)' : ' (ناقص ' + fmt(r2(a.yr[y].e - a.yr[y].r)) + ')'));
      const mvs = [].concat(...mo.map(m => a.ents[m].map(x => [esc(x.d), esc(x.no), esc(x.nm || '-'), fmt(r2(x.a))])));
      const row = (k, v) => '<tr><td style="padding:2px 8px;color:#555;white-space:nowrap">' + k + '</td><td style="padding:2px 8px;font-weight:700">' + v + '</td></tr>';
      return '<div class="asset-card" style="border:2px solid ' + (miss > 0.5 ? '#c2185b' : '#0b6e4f') + ';border-radius:10px;padding:8px 10px;margin:8px 0;background:#fff"><div style="font-weight:700;color:#14285a;margin-bottom:2px" title="' + esc(a.name) + '">' + esc(shortNm(a)) + '</div><div style="font-size:11px;color:#777;margin-bottom:4px">' + esc(a.name) + (a.inf ? ' | ' + T('الأصل مُستنتج من قيود الإهلاك (قيد الشراء مش ظاهر كأصل ثابت): التكلفة تقديرية = القسط × مدة العمر', 'Inferred from depreciation entries; cost estimated') : '') + '</div>'
        + '<div style="font-size:13px;line-height:1.9"><div>' + (a.inf ? T('١) قيد الشراء مش موجود: أول قيد إهلاك رقم ', '1) No purchase entry: first depreciation entry ') : T('١) الشراء: قيد رقم ', '1) Purchase: entry ')) + esc(a.buyNo) + T(' بتاريخ ', ' on ') + esc(a.date) + (a.buyDesc ? T(' | اسم القيد: ', ' | name: ') + esc(a.buyDesc) : '') + T(' | الإهلاك بيبدأ من ', ' | depreciation starts ') + esc(String(a.start).slice(0, 7)) + '</div>'
        + '<div>' + T('٢) اتسجّل إهلاك؟ ', '2) Depreciation recorded? ') + (has ? '<b style="color:#0b6e4f">' + T('نعم', 'Yes') + '</b>' : '<b style="color:#c2185b">' + T('لا', 'No') + '</b>') + '</div>'
        + '<div>' + T('٣) المسجّل ', '3) Recorded ') + fmt(r) + T(' ÷ القسط الشهري ', ' / monthly ') + fmt(a.monthly) + T(' = بيغطي ', ' = covers ') + '<b>' + f1(covered) + '</b>' + T(' شهر من ', ' months of ') + '<b>' + f1(needM) + '</b>' + T(' شهر مفروضين لحد نهاية الفترة', ' due to period end') + '</div>'
        + '<div>' + T('٤) سنوات/شهور اتسجّل فيها: ', '4) Recorded in: ') + (recY.length ? esc(recY.join(' ؛ ')) : '<b style="color:#c2185b">' + T('ولا سنة', 'none') + '</b>') + '</div>'
        + '<div style="color:' + (miss > 0.5 ? '#c2185b' : '#0b6e4f') + '"><b>' + (miss > 0.5 ? T('الفرق التقديري: ', 'Not yet recorded: ') + fmt(miss) + T(' (حوالي ' + f1(missM) + ' شهر)', ' (about ' + f1(missM) + ' months)') + (bad.length ? ' | ' + esc(bad.join('، ')) : '') : T('مفيش ناقص في الفترة', 'Nothing missing in the period')) + '</b></div></div>'
        + sugHtml(a, AS, r) + schedHtml(a, AS)
        + '<div style="font-size:12px;color:#555;margin:6px 0 2px">' + T('حركات الإهلاك المسجّلة:', 'Recorded movements:') + '</div><div style="overflow-x:auto">' + (mvs.length ? tbl([T('التاريخ', 'Date'), T('رقم القيد', 'Entry'), T('اسم القيد', 'Entry name'), T('المبلغ', 'Amount')], mvs) : '<span style="font-size:12px;color:#c2185b">' + T('لا توجد', 'None') + '</span>') + '</div>'
        + '<div style="font-size:12px;color:#555;margin:6px 0 2px">' + T('بيانات الأصل (زي سجل الأصول):', 'Asset register data:') + '</div><div style="overflow-x:auto"><table style="font-size:12.5px;border-collapse:collapse"><tbody>'
        + row(T('الاسم', 'Name'), esc(a.name)) + row(T('تاريخ الشراء', 'Purchase date'), esc(a.date)) + row(T('التكلفة', 'Cost'), fmt(a.cost)) + row(T('العمر', 'Life'), a.life + T(' سنة', ' yrs')) + row(T('النسبة السنوية', 'Annual rate'), f1(100 / a.life) + '%') + row(T('القسط الشهري', 'Monthly'), fmt(a.monthly)) + row(T('المجمع المسجّل', 'Recorded accumulated'), fmt(r)) + row(T('القيمة الدفترية (التكلفة - المسجّل)', 'Book value'), fmt(r2(a.cost - r))) + row(T('القيمة الدفترية لو الإهلاك كامل', 'Book value if fully booked'), fmt(r2(a.cost - e))) + row(T('سنوات مسجّلة', 'Recorded years'), esc((a.yk || []).filter(y => a.yr[y].r > 0.005).join('، ') || '-')) + row(T('الناقص', 'Missing'), fmt(miss))
        + '</tbody></table></div><div style="font-size:11px;color:#777;margin-top:3px">' + T('الحساب خلال الفترة المحددة فوق (من/إلى).', 'Calculated within the selected period.') + '</div></div>';
    }).join('');
  }
  function depAssetHtml(F2, ui) {
    const AS = F2.AS, sel = depSel(F2), mo = AS.months, r2 = v => Math.round(v * 100) / 100, tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>';
    const tot = {}; mo.forEach(m => { tot[m] = { e: 0, r: 0 }; sel.forEach(a => { tot[m].e += a.rows[m].exp; tot[m].r += a.rows[m].rec; }); tot[m].e = r2(tot[m].e); tot[m].r = r2(tot[m].r); });
    const stT = (e, r) => e <= 0.005 && r <= 0.005 ? '-' : r <= 0.005 ? '<b style="color:#c2185b">' + T('ناقص', 'Missing') + '</b>' : r < e - 0.5 ? '<b style="color:#b45309">' + T('أقل', 'Lower') + '</b>' : r > e + 0.5 ? '<b style="color:#b45309">' + T('أكثر', 'Higher') + '</b>' : '<b style="color:#0b6e4f">' + T('سليم', 'OK') + '</b>';
    let h = '<div style="font-size:12px;color:#555;margin:4px 0">' + T('الأصل = كل قيد شراء في حساب أصول ثابتة (القسط الثابت من تاريخ الجاهزية). العرض: ', 'View: ') + (FU.asset ? T('أصل واحد', 'one asset') : T('كل الأصول (' + sel.length + ')', 'all assets')) + '</div>';
    if (FU.view === 'sum') return depSumHtml(F2);
    if (FU.view !== 'tot') h += cardsHtml(sel, AS);
    if (FU.view === 'tot') {
      h += '<h4 style="margin:8px 0 4px">' + T('إجمالي الإهلاك لكل شهر', 'Monthly totals') + '</h4>' + tw([T('الشهر', 'Month'), T('المتوقع', 'Expected'), T('المسجل', 'Recorded'), T('الفرق', 'Difference'), T('الحالة', 'Status')], mo.filter(m => tot[m].e > 0.005 || tot[m].r > 0.005).map(m => [m, fmt(tot[m].e), fmt(tot[m].r), fmt(r2(tot[m].e - tot[m].r)), stT(tot[m].e, tot[m].r)]));
      const ys = {}; mo.forEach(m => { const y = m.slice(0, 4); ys[y] = ys[y] || { e: 0, r: 0 }; ys[y].e += tot[m].e; ys[y].r += tot[m].r; }); const yk = Object.keys(ys).sort(), te = r2(yk.reduce((t, y) => t + ys[y].e, 0)), tr = r2(yk.reduce((t, y) => t + ys[y].r, 0));
      h += '<h4 style="margin:10px 0 4px">' + T('إجمالي كل سنة', 'Yearly totals') + '</h4>' + tw([T('السنة', 'Year'), T('المتوقع', 'Expected'), T('المسجل', 'Recorded'), T('الفرق', 'Difference')], yk.map(y => [y, fmt(r2(ys[y].e)), fmt(r2(ys[y].r)), fmt(r2(ys[y].e - ys[y].r))]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(te) + '</b>', '<b>' + fmt(tr) + '</b>', '<b>' + fmt(r2(te - tr)) + '</b>']]));
      h += '<h4 style="margin:10px 0 4px">' + T('إجمالي كل أصل', 'Totals per asset') + '</h4>' + tw([T('الأصل', 'Asset'), T('الكود', 'Code'), T('التكلفة', 'Cost'), T('القسط الشهري', 'Monthly'), T('المتوقع', 'Expected'), T('المسجل', 'Recorded'), T('الفرق', 'Difference')], sel.map(a => { const e = r2(mo.reduce((t, m) => t + a.rows[m].exp, 0)), r = r2(mo.reduce((t, m) => t + a.rows[m].rec, 0)); return [esc(a.name), esc(a.code), fmt(a.cost), fmt(a.monthly), fmt(e), fmt(r), fmt(r2(e - r))]; }));
    } else {
      sel.forEach(a => { const rs = mo.filter(m => a.rows[m].exp > 0.005 || a.rows[m].rec > 0.005), e = r2(rs.reduce((t, m) => t + a.rows[m].exp, 0)), r = r2(rs.reduce((t, m) => t + a.rows[m].rec, 0));
        h += '<details' + (!ui || FU.asset || sel.length <= 3 ? ' open' : '') + ' style="margin:8px 0;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px"><summary style="cursor:pointer;font-weight:700;color:#14285a;line-height:1.8" title="' + esc(a.name) + '">' + esc(shortNm(a)) + ' | ' + T('الكود ', 'Code ') + esc(a.code) + ' | ' + T('التكلفة ', 'Cost ') + fmt(a.cost) + ' | ' + T('العمر ', 'Life ') + a.life + ' | ' + T('القسط الشهري ', 'Monthly ') + fmt(a.monthly) + ' | ' + T('متوقع ', 'Expected ') + fmt(e) + ' | ' + T('مسجل ', 'Recorded ') + fmt(r) + ' | ' + T('فرق ', 'Diff ') + fmt(r2(e - r)) + '</summary><div style="font-size:11.5px;color:#555;margin:3px 0;line-height:1.9">' + T('قيد الشراء رقم ' + a.buyNo + ' بتاريخ ' + a.date + (a.supplier ? ' (البيان/المورد: ' + a.supplier + ')' : '') + '. بداية الإهلاك المستخدمة ' + String(a.start).slice(0, 7) + ' (من تاريخ القيد ما لم تعدّلها). حساب الإهلاك: ' + (AS.topAcc || 'غير محدد') + '. ', 'Purchase JE ' + a.buyNo) + '<label>' + T('اسم الأصل (عدّله لو غلط): ', 'Asset name: ') + '<input class="fu-nm" data-k="' + esc(a.key) + '" value="' + esc(a.manual ? a.name.split(' / ').slice(1).join(' / ') : '') + '" placeholder="' + T('مثلًا: Infinix Note 256GB', 'e.g. Infinix Note') + '" style="min-width:160px"></label> <label>' + T('عدّل شهر البداية: ', 'Start month: ') + '<input type="month" class="fu-st" data-k="' + esc(a.key) + '" value="' + esc(String(a.start).slice(0, 7)) + '"></label> <label style="font-size:12px">' + T('العمر (سنوات)', 'Life (years)') + ' <input type="number" min="1" max="60" class="fu-lf" data-k="' + esc(a.key) + '" value="' + esc(String(a.life)) + '" style="width:60px"></label></div>' + assetNote(a, AS) + lifeTable(a) + mvHtml(a, AS)
          + yearBlock(a, AS) + tw([T('الشهر', 'Month'), T('المتوقع', 'Expected'), T('المسجل', 'Recorded'), T('الفرق', 'Difference'), T('تاريخ القيد', 'Entry date'), T('رقم القيد', 'Entry no.'), T('اسم القيد', 'Entry name'), T('الحالة', 'Status')], depRows(a, rs)) + '</details>'; });
    }
    if (FU.view !== 'tot') h += ndHtml(AS);
    const un = Object.keys(AS.unal || {}).sort(); if (un.length) h += '<h4 style="margin:10px 0 4px">' + T('قيود إهلاك مسجّلة لا يقابلها أصل في الفترة', 'Recorded depreciation with no matching asset') + '</h4>' + tw([T('الشهر', 'Month'), T('تاريخ القيد', 'Date'), T('رقم القيد', 'JE'), T('الحساب', 'Account'), T('المبلغ', 'Amount')], [].concat(...un.map(m => AS.unal[m].map(x => [m, esc(x.d), esc(x.no), esc(x.acct), fmt(x.a)]))));
    return h;
  }
  function fuHtml(D, ui) {
    const tw = (h, r) => '<div style="overflow-x:auto">' + tbl(h, r) + '</div>';
    const F2 = fuData(D), cls = { 'سُوّي': '#0b6e4f', 'سُوّيت': '#0b6e4f', 'سُوّيت حديثًا': '#0b6e4f' };
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('المتابعة والشركةحظات والمشاكل', 'Follow-up, notes and issues') + '</h1><div style="font-size:12px;color:#555;margin-bottom:6px">' + T('الفترة: من ', 'Period: ') + esc(D.from) + T(' إلى ', ' to ') + esc(D.to) + '</div>';
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13px;line-height:1.9;margin:8px 0"><b>' + T('بالكلام العادي: ', 'In plain words: ') + '</b>' + T('هذا التقرير يجمع الأرصدة اللي بتفضل مفتوحة بدون متابعة: الإهلاك، المصروفات المقدمة، المستحقة، والعهد. فيه ' + F2.bad + ' بند يحتاج مراجعة. كل صف يوضح الرصيد من أين جاء (حركة الفترة وآخر حركة تسوية) وماذا تفعل.', 'Balances that stay open without follow-up: depreciation, prepaid, accrued and custodies. ' + F2.bad + ' item(s) need review.') + '</div>';
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('بنود تحتاج مراجعة', 'Items to review'), F2.bad, F2.bad ? '#c2185b' : '#0b6e4f') + card(T('مصروفات مقدمة', 'Prepaid'), F2.rows.filter(x => x.type === 'مصروف مقدم').length, '#1f77b4') + card(T('مصروفات مستحقة', 'Accrued'), F2.rows.filter(x => x.type === 'مصروف مستحق').length, '#ff7f0e') + card(T('عهد', 'Custodies'), F2.rows.filter(x => x.type === 'عهدة').length, '#7f7f7f') + '</div>';
    h += sec(T('١. الإهلاك شهرًا بشهر', '1. Depreciation by month'), '<p style="font-size:13px;line-height:1.8;margin:0 0 6px;color:' + (F2.miss.length || (F2.fixT > 0.005 && !F2.dep.some(x => x.ok)) ? '#c2185b' : '#0b6e4f') + ';font-weight:700">' + esc(F2.dnote) + '</p>' + (F2.dep.length && F2.fixT > 0.005 ? depSum(F2) + (F2.AS && F2.AS.as.length ? depAssetHtml(F2, ui) : tw([T('الشهر', 'Month'), T('المتوقع', 'Expected'), T('المسجل', 'Recorded'), T('الفرق (الناقص)', 'Difference'), T('المعنى وماذا تفعل', 'Meaning and action')], F2.dep.map(x => [x.m, fmt(x.expect), fmt(x.exp), fmt(depGap(x)), depMean(x)]))) : '') + '<div style="font-size:11px;color:#555;margin-top:6px;line-height:1.7">' + esc(F2.how) + '</div>');
    const grpT = [['مصروف مقدم', '٢. المصروفات المقدمة', '2. Prepaid expenses'], ['مصروف مستحق', '٣. المصروفات المستحقة', '3. Accrued expenses'], ['عهدة', '٤. العهد', '4. Custodies']];
    grpT.forEach(g => { const rs = F2.rows.filter(x => x.type === g[0]); h += sec(T(g[1], g[2]), rs.length ? tw([T('الحساب', 'Account'), T('الرصيد في نهاية الفترة', 'Closing balance'), T('مدين الفترة', 'Period debit'), T('دائن الفترة', 'Period credit'), T('آخر تسوية/حركة', 'Last settlement'), T('أيام منذ آخر حركة', 'Days since'), T('الحالة', 'Status'), T('الشركةحظة', 'Note')], rs.map(x => [esc(x.acct), fmt(x.bal), fmt(x.dr), fmt(x.cr), x.last || '-', x.days === null ? '-' : x.days, '<b style="color:' + (cls[x.st] || (x.bad ? '#c2185b' : '#ff7f0e')) + '">' + esc(x.st) + '</b>', esc(x.nt)])) : '<p style="font-size:13px;color:#555;margin:0">' + T('لا توجد حسابات من هذا النوع في الدفتر المحمّل.', 'No accounts of this type in the loaded ledger.') + '</p>'); });
    h += sec(T('٥. الموردون المتأخرون عن فترة السداد', '5. Suppliers past payment terms'), F2.sup.length ? tw([T('المورد', 'Supplier'), T('الرصيد المستحق', 'Balance due'), T('المتأخر عن المدة', 'Overdue'), T('أقدم حركة مفتوحة تقديريًا', 'Oldest open invoice'), T('أيام التأخير', 'Days late'), T('الحالة', 'Status'), T('الشركةحظة', 'Note')], F2.sup.map(x => [esc(x.k), fmt(x.bal), fmt(x.odA), x.oldest || '-', x.mx || '-', '<b style="color:' + (x.bad ? '#c2185b' : '#0b6e4f') + '">' + esc(x.st) + '</b>', esc(x.nt)])) : '<p style="font-size:13px;color:#555;margin:0">' + T('لا توجد أرصدة موردين في الدفتر المحمّل.', 'No supplier balances in the loaded ledger.') + '</p>');
    h += sec(T('٦. العملاء المتأخرون عن السداد', '6. Customers past due'), F2.cli.length ? tw([T('العميل', 'Customer'), T('الرصيد المستحق', 'Balance receivable'), T('المتأخر عن المدة', 'Overdue'), T('أقدم حركة مفتوحة تقديريًا', 'Oldest open invoice'), T('أيام التأخير', 'Days late'), T('الحالة', 'Status'), T('الشركةحظة', 'Note')], F2.cli.map(x => [esc(x.k), fmt(x.bal), fmt(x.odA), x.oldest || '-', x.mx || '-', '<b style="color:' + (x.bad ? '#c2185b' : '#0b6e4f') + '">' + esc(x.st) + '</b>', esc(x.nt)])) : '<p style="font-size:13px;color:#555;margin:0">' + T('لا توجد أرصدة عملاء في الدفتر المحمّل.', 'No customer balances in the loaded ledger.') + '</p>');
    h += '<div style="font-size:11px;color:#555;line-height:1.7;margin-top:8px">' + T('الفحص يعتمد على أسماء الحسابات وحركة الدفتر المحمّل (الأرصدة تراكمية حتى نهاية الفترة). تنبيهات للمراجعة وليست أخطاء مؤكدة. العهدة تُعتبر "لم تُراجع" إذا مرّ أكثر من ' + FU.days + ' يومًا على آخر تسوية.', 'Based on account names and the loaded ledger. Review flags, not confirmed errors.') + '</div>';
    return h + foot() + '</div>';
  }
  function fuXl(D) {
    const F2 = fuData(D), by = ['إعداد: أحمد المغازي ومحمد اللواتي'], co = CO() ? [['الشركة: ' + CO()]] : [];
    const a = [['المتابعة والشركةحظات والمشاكل'], ['من', D.from, 'إلى', D.to], [], ['النوع', 'الحساب', 'الرصيد في نهاية الفترة', 'مدين الفترة', 'دائن الفترة', 'آخر تسوية/حركة', 'أيام منذ آخر حركة', 'الحالة', 'الشركةحظة']];
    F2.rows.forEach(x => a.push([x.type, x.acct, x.bal, x.dr, x.cr, x.last || '', x.days === null ? '' : x.days, x.st, x.nt])); a.push([], ['الموردون المتأخرون', 'الرصيد المستحق', 'المتأخر عن المدة', 'أقدم حركة تقديريًا', 'أيام التأخير', 'الحالة', 'الشركةحظة']); F2.sup.forEach(x => a.push([x.k, x.bal, x.odA, x.oldest, x.mx, x.st, x.nt])); a.push([], ['العملاء المتأخرون', 'الرصيد المستحق', 'المتأخر عن المدة', 'أقدم حركة تقديريًا', 'أيام التأخير', 'الحالة', 'الشركةحظة']); F2.cli.forEach(x => a.push([x.k, x.bal, x.odA, x.oldest, x.mx, x.st, x.nt])); a.push([], ['الإهلاك', F2.dnote], ['طريقة الحساب', F2.how], [], by, ...co);
    const d = [['الإهلاك شهرًا بشهر'], ['الشهر', 'المتوقع', 'المسجل', 'الفرق (الناقص)', 'زيادة مجمع الإهلاك', 'المعنى وماذا تفعل']]; F2.dep.forEach(x => d.push([x.m, x.expect, x.exp, depGap(x), x.acc, x.expect <= 0.5 ? 'لا إهلاك مطلوب' : x.ok ? 'تم تسجيل الإهلاك' : (!(x.exp > 0) ? 'القيد ناقص: سجّل قيد إهلاك بمبلغ ' + depGap(x) : 'المسجل جزئي: سجّل الفرق ' + depGap(x))])); d.push([], ['ملاحظة', F2.dnote], [], by, ...co);
    const wb = XLSX.utils.book_new(), w1 = XLSX.utils.aoa_to_sheet(a), w2 = XLSX.utils.aoa_to_sheet(d); w1['!cols'] = [14, 40, 18, 14, 14, 14, 12, 14, 80].map(x => ({ wch: x })); w2['!cols'] = [12, 18, 18, 16, 14].map(x => ({ wch: x }));
    XLSX.utils.book_append_sheet(wb, w1, 'FollowUp'); XLSX.utils.book_append_sheet(wb, w2, 'Depreciation');
    if (F2.AS && F2.AS.as.length) { const e = [['الإهلاك لكل أصل'], ['الأصل', 'الكود', 'حساب الإهلاك', 'الشهر', 'المتوقع', 'المسجل', 'الفرق', 'تاريخ القيد المسجل', 'رقم القيد', 'مبلغ القيد (حصة الأصل)', 'الحالة']]; const stx = { ok: 'سليم', miss: 'ناقص', low: 'أقل من المتوقع', high: 'أكثر من المتوقع', na: '' }; F2.AS.as.forEach(a => F2.AS.months.forEach(m => { const q = a.rows[m]; if (q.exp <= 0.005 && q.rec <= 0.005) return; const en = a.ents[m]; e.push([a.name, a.code, (en[0] || {}).acct || F2.AS.topAcc, m, q.exp, q.rec, Math.round((q.exp - q.rec) * 100) / 100, en.map(x => x.d).join(' ; '), en.map(x => x.no).join(' ; '), en.map(x => Math.round(x.a * 100) / 100).join(' ; ') || 'غير مسجّل', stx[q.st]]); })); e.push([], ['إجمالي كل شهر'], ['الشهر', 'المتوقع', 'المسجل', 'الفرق']); F2.AS.months.forEach(m => e.push([m, F2.AS.expBy[m], Math.round(F2.AS.recBy[m] * 100) / 100, Math.round((F2.AS.expBy[m] - F2.AS.recBy[m]) * 100) / 100])); e.push([], by, ...co); const w3 = XLSX.utils.aoa_to_sheet(e); w3['!cols'] = [34, 12, 28, 10, 12, 12, 12, 22, 16, 18, 16].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w3, 'DepByAsset'); }
 wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'follow-up.xlsx') : XLSX.writeFile(wb, 'follow-up.xlsx'));
  }
  function fuCtl() { let F2 = null; try { const D = data(); F2 = D && fuData(D); } catch (e) { } if (!F2 || !F2.AS || !F2.AS.as.length) return ''; return '<label>' + T('ابحث عن أصل', 'Find asset') + '<input id="fu-q" value="' + esc(FU.q || '') + '" placeholder="' + T('مثلًا: جوال', 'e.g. phone') + '" style="min-width:120px"></label> <label>' + T('الأصل', 'Asset') + '<select id="fu-as" style="min-width:200px"><option value="">' + T('كل الأصول', 'All assets') + '</option>' + F2.AS.as.map(a => '<option value="' + a.id + '"' + (String(FU.asset) === String(a.id) ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></label> <button class="btn" id="fu-v1" style="' + (FU.view === 'det' ? 'background:#14285a;color:#fff' : '') + '">' + T('تفصيل لكل أصل', 'Per asset') + '</button> <button class="btn" id="fu-l5">' + T('طبّق عمر 5 سنوات على كل الأصول', 'Set 5y life on all') + '</button> <button class="btn" id="fu-v3" style="' + (FU.view === 'sum' ? 'background:#14285a;color:#fff' : '') + '">' + T('ملخص الفئات (الميزانية)', 'Category summary') + '</button> <button class="btn" id="fu-v2" style="' + (FU.view === 'tot' ? 'background:#14285a;color:#fff' : '') + '">' + T('إجمالي', 'Total') + '</button> '; }
  function viewFu() {
    const D = dataAudit(); if (!D) return '<div class="card"><h3>' + T('المتابعة والشركةحظات والمشاكل', 'Follow-up and issues') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file (or pull it from Daftra), then open this report.') + '</p></div>';
    return '<div class="card">' + periodBar() + '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><label>' + T('فترة السداد للموردين والعملاء (يوم)', 'Supplier terms (days)') + '<input type="number" id="fu-t" min="1" value="' + FU.terms + '" style="min-width:80px"></label> <label>' + T('تنبيه العهدة بعد (يوم من آخر تسوية)', 'Flag custody after (days)') + '<input type="number" id="fu-d" min="1" value="' + FU.days + '" style="min-width:80px"></label> ' + fuCtl() + ' <button class="btn" id="fu-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="fu-xl">⬇ Excel</button></div></div><div class="card" id="ex-body">' + fuHtml(D, true) + '</div>';
  }
  function bindFu() {
    bindPeriod(); const $ = id => document.getElementById(id), rr = () => { if (window.__render) window.__render(); };
    if ($('fu-d')) $('fu-d').onchange = () => { FU.days = Math.max(1, +$('fu-d').value || 30); rr(); };
    if ($('fu-t')) $('fu-t').onchange = () => { FU.terms = Math.max(1, +$('fu-t').value || 60); rr(); };
    if ($('fu-pdf')) $('fu-pdf').onclick = () => { const D = dataAudit(); if (D) printNow(fuHtml(D)); };
    if ($('fu-xl')) $('fu-xl').onclick = () => { const D = dataAudit(); if (D) fuXl(D); };
    if ($('fu-q')) $('fu-q').oninput = () => { FU.q = $('fu-q').value; rr(); const q = $('fu-q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };
    if ($('fu-as')) $('fu-as').onchange = () => { FU.asset = $('fu-as').value; rr(); };
    [['fu-v1','det'],['fu-v2','tot'],['fu-v3','sum']].forEach(([id,v]) => { if ($(id)) $(id).onclick = () => { FU.view = v; rr(); }; });
    if ($('fu-l5')) $('fu-l5').onclick = () => { DPS.life = DPS.life || {}; DPCLS.forEach(c => { if (c[2] > 0) DPS.life[c[0]] = 5; }); dpSave(); rr(); };
    document.querySelectorAll('.fu-nm').forEach(i => i.onchange = () => { DPS.names = DPS.names || {}; DPS.names[i.dataset.k] = i.value.trim(); dpSave(); rr(); });
    document.querySelectorAll('.fu-st').forEach(i => i.onchange = () => { DPS.avail = DPS.avail || {}; DPS.avail[i.dataset.k] = i.value; dpSave(); rr(); });
    document.querySelectorAll('.fu-lf').forEach(i => i.onchange = () => { DPS.alife = DPS.alife || {}; DPS.alife[i.dataset.k] = i.value; dpSave(); rr(); });
  }
  window.__FU = { data: () => { const D = dataAudit(); return D && fuData(D); }, html: () => { const D = dataAudit(); return D && fuHtml(D); } };
  E.tabs.push(['fu', '📌 المتابعة والشركةحظات والمشاكل']); E.views.fu = viewFu; E.binds.fu = bindFu;

  // keep the same tab / sub-view / open sections / scroll after a refresh (per browser tab; data persistence unchanged)
  (function () {
    const K = 'rh_nav', S0 = () => window.__S; let userNav = false, restoring = true;
    const save = () => { if (restoring) return; try { const S = S0(); if (!S) return; sessionStorage.setItem(K, JSON.stringify({ tab: S.tab, acct: window.__ACCT && window.__ACCT.sub, fv: FULLV.v, sp: SP.v, open: [].slice.call(document.querySelectorAll('#view details[id]')).filter(d => d.open).map(d => d.id), y: window.scrollY || 0 })); } catch (e) { } };
    const apply = () => {
      let n = null; try { n = JSON.parse(sessionStorage.getItem(K) || 'null'); } catch (e) { } const S = S0(); if (!n || !S || !n.tab) return false;
      if (n.fv) FULLV.v = n.fv; if (n.sp) SP.v = n.sp; if (n.acct && window.__ACCT) window.__ACCT.sub = n.acct; S.tab = n.tab; window.__render();
      setTimeout(() => { (n.open || []).forEach(id => { const d = document.getElementById(id); if (d) d.open = true; }); window.scrollTo(0, n.y || 0); }, 400); return true;
    };
    document.addEventListener('DOMContentLoaded', () => {
      const tabs = document.getElementById('tabs'); if (tabs) tabs.addEventListener('click', () => { userNav = true; }, true);
      setTimeout(() => { apply(); setTimeout(() => { restoring = false; save(); }, 900); }, 600);
      setTimeout(() => { if (!userNav) { const n0 = S0() && S0().tab; let n = null; try { n = JSON.parse(sessionStorage.getItem(K) || 'null'); } catch (e) { } if (n && n.tab && n0 !== n.tab) { restoring = true; apply(); setTimeout(() => { restoring = false; }, 900); } } }, 2500);
    });
    const o = window.__render; if (o) window.__render = function () { const r = o.apply(this, arguments); setTimeout(save, 100); return r; };
    window.addEventListener&&window.addEventListener('scroll', () => { clearTimeout(window.__rhsv); window.__rhsv = setTimeout(save, 250); }, { passive: true });
    document.addEventListener('toggle', () => { setTimeout(save, 50); }, true);
    window.addEventListener&&window.addEventListener('beforeunload', () => { restoring = false; save(); });
  })();

  // ===== share for review: one self-contained read-only HTML file, chosen sections only =====
  const SHR = { sec: { partners: 1, settle: 0, cf: 0, full: 0, notes: 0, fu: 0 }, anon: false, extra: '' };
  const SHR_SEC = [['partners', 'جاري الشركاء والكشف التوضيحي لكل شريك'], ['settle', 'تصفية الشركاء'], ['cf', 'قائمة التدفقات النقدية'], ['full', 'التقرير الشامل (ملخص لصاحب المال)'], ['notes', 'تقرير الشركةحظات'], ['fu', 'المتابعة والشركةحظات والمشاكل']];
  const htmlHold = () => T('تصدير HTML للمشاركة موقوف. إخفاء الأسماء لم يُتحقق منه، وقد يحتوي الملف على بيانات خاصة.', 'Shareable HTML export is paused. De-identification is not verified and the file may contain private data.');
  window.__shrBuild = () => ({err: htmlHold()});
  function viewShr() { return '<div class="card"><p role="alert">' + esc(htmlHold()) + '</p></div>'; }
  function bindShr() {}
  E.tabs.push(['shr', '📤 مشاركة للمراجعة']); E.views.shr = viewShr; E.binds.shr = bindShr;

  // ===== VAT reconciliation by authority counterpart (Rawnq company07 API facts) =====
  // Radical model, replacing the old "settlement components are the quarter" model:
  //  * Summarised authority accrual Dr 215002 / Cr 217001: the 215002 debit is NOT
  //    input VAT (it would double-count inputs already booked on purchases); the
  //    217001 credit is the quarter's settlement due. Payment is Dr 217001 / Cr bank.
  //  * A cumulative clearing (J0709: Dr 215001 564,966.61 / Cr 215002 544,937.03 /
  //    Cr 217001 20,029.58) clears cumulative account balances; its authority credit
  //    is the CURRENT quarter's due only. It is never added on top of Q1+Q2, and the
  //    quarter due is never derived as cumulative-net minus prior dues (that invented
  //    a 5,477.46 Q3 settlement that does not exist).
  //  * Unclaimed-input carry: due = calculated - carryIn + carryOut. CarryOut is
  //    derived from claimed inputs vs journal inputs (or a documented carry balance
  //    via opt.documentedCarry), bounded by available inputs; anything that cannot
  //    be explained by carry stays visible as diffAfterCarry, never hidden in carry.
  //  * Authority entries are classified by counterpart account: 215xxx VAT accounts
  //    => VAT; 216/5234 => income tax (separate); zakat payable/expense => zakat
  //    (separate). Overpayments stay a separate debit balance on 217001.
  //  * Draft-marked entries are excluded entirely.
  // acct.js/acct-ui.js are untouched: exp-ui loads after them, so wrapping
  // Acct.vatJournalCalc here is the single intervention point.
  const TAXR = (function () {
    const r2 = x => Math.round((+x || 0) * 100) / 100;
    const ard = x => String(x == null ? '' : x).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776));
    const norm = l => {
      let code = ard(l.code || '').trim(), acct = String(l.acct || '').trim();
      const cm = code.match(/^([1-6]\d*)/); code = cm ? cm[1] : '';
      if (!code && acct) { const m = ard(acct).match(/^\s*([1-6]\d{0,9})\s*[-–—:]?\s+(.+)$/); if (m) { code = m[1]; acct = m[2].trim() || acct; } }
      let date = ard(l.date || '').trim().slice(0, 10);
      const dm = date.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
      if (dm) { let d = +dm[1], m = +dm[2]; if (m > 12 && d <= 12) { const t = d; d = m; m = t; } date = (m >= 1 && m <= 12 && d >= 1 && d <= 31) ? dm[3] + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : ''; }
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = '';
      return Object.assign({}, l, { date, code, acct, src: String(l.src || l.source || ''), eid: String(l.eid || l.entity_id || ''), ds: String(l.ds || ''), eds: String(l.eds || ''), dr: +l.dr || 0, cr: +l.cr || 0 });
    };
    const sum = (arr, f) => arr.reduce((a, l) => a + f(l), 0);
    const nm = l => String(l.acct || '');
    const isDraft = e => e.lines.some(l => {
      const marks = [l.status, l.state, l.posted, l.draft, l.isDraft, l['حالة'], l['الحالة'], l.ds, l.eds, l.src].map(x => String(x == null ? '' : x)).join(' ');
      return l.draft === true || l.isDraft === true || /مسودة|غير\s*مرحّ?ل|unposted|\bdraft\b/i.test(marks);
    });
    const isAuth = l => /^217/.test(l.code) && (/^217001/.test(l.code) || /هيئة|قيمة\s*مضافة|zatca|\bvat\b/i.test(nm(l)));
    const isInter = l => (/^215003/.test(l.code) || /تحت\s*التسوية|under\s*settlement/i.test(nm(l))) && /^[12]/.test(l.code || '2');
    const isOutA = l => /^2150+1/.test(l.code) || (/^215/.test(l.code) && /محصلة|مخرجات|output/i.test(nm(l)));
    const isInA = l => /^2150+2/.test(l.code) || (/^215/.test(l.code) && /مدفوعة|مدخلات|input|recoverable/i.test(nm(l)));
    const isVatA = l => /^215/.test(l.code) || isOutA(l) || isInA(l);
    const isIncomeAcct = l => (/^216/.test(l.code) && /دخل|income/i.test(nm(l))) || /ضريب[ةه]\s*(ال)?دخل\s*(المستحقة|مستحقة)/i.test(nm(l));
    const isIncomeExp = l => /^5234/.test(l.code) || (/^[56]/.test(l.code) && /ضريب[ةه]\s*(ال)?دخل|income\s*tax/i.test(nm(l)));
    // 217001 is the VAT authority account even when its name says هيئة الزكاة
    // والضريبة والجمارك; zakat payable is another account (e.g. 217002).
    const isZakatPay = l => !/^217001/.test(l.code) && (/زكاة\s*(المستحقة|مستحقة)/i.test(nm(l)) || (/^217/.test(l.code) && /زكاة/.test(nm(l)) && !/قيمة\s*مضافة/.test(nm(l))));
    const isZakatExp = l => /^[56]/.test(l.code) && /زكاة/.test(nm(l)) && !/هيئة/.test(nm(l));
    const isBank = l => /بنك|مصرف|نقد|صندوق|bank|cash/i.test(nm(l)) || /^120[12]/.test(l.code);
    const isFine = l => /^[56]/.test(l.code) && /غرام|fine|penalt/i.test(nm(l));
    const qOf = date => { const y = +String(date).slice(0, 4), mo = +String(date).slice(5, 7); return { y, q: Math.floor((mo - 1) / 3) + 1, mo, dy: +String(date).slice(8, 10) }; };
    const qKey = (y, q) => y + 'Q' + q;
    function explicitQ(desc, date) {
      const m = String(desc || '').match(/الربع\s*(الأول|الاول|1|الثاني|2|الثالث|3|الرابع|4)/) || String(desc || '').match(/\bQ([1-4])\b/i);
      if (!m || !date) return null;
      const qq = /الأول|الاول|^1$/.test(m[1]) ? 1 : /الثاني|^2$/.test(m[1]) ? 2 : /الثالث|^3$/.test(m[1]) ? 3 : 4;
      const ym = String(desc || '').match(/\b(20\d{2})\b/);
      const dq = qOf(date);
      return { y: ym ? +ym[1] : (qq > dq.q ? dq.y - 1 : dq.y), q: qq };
    }
    function evQuarter(desc, date) {
      const ex = explicitQ(desc, date); if (ex) return ex;
      const d = qOf(date);
      if (d.mo % 3 === 1) return d.q === 1 ? { y: d.y - 1, q: 4 } : { y: d.y, q: d.q - 1 }; // month after quarter-end: settles previous quarter
      return { y: d.y, q: d.q };
    }
    function groupEntries(lines) {
      const ent = {};
      lines.forEach((l, i) => { const k = l.eid ? [l.src, 'e' + l.eid].join('|') : (l.no !== '' && l.no !== null && l.no !== undefined) ? [l.src, l.date, 'n' + l.no, l.eds].join('|') : l.ds ? l.date + '|d' + l.ds : 'x' + i; (ent[k] || (ent[k] = { key: k, lines: [], date: l.date, no: l.no })).lines.push(l); });
      const out = [];
      Object.values(ent).forEach(g => {
        const chunks = []; let cur = [], bal = 0;
        g.lines.forEach(l => { cur.push(l); bal += l.dr - l.cr; if (cur.length >= 2 && Math.abs(bal) < 0.005) { chunks.push(cur); cur = []; bal = 0; } });
        if (!cur.length && chunks.length > 1) chunks.forEach((c, i) => out.push({ key: g.key + '#' + i, lines: c, date: g.date, no: g.no }));
        else out.push(g);
      });
      out.forEach(e => { e.date = e.lines.map(l => l.date).filter(Boolean).sort()[0] || e.date; e.desc = e.lines.map(l => l.eds || l.ds).filter(Boolean).join(' — '); });
      return out;
    }
    let last = null;
    function calc(origVat, lines, opt) {
      opt = opt || {};
      const entries = groupEntries((lines || []).map(norm).filter(l => l.date));
      const accruals = [], payments = [], incomeTax = [], zakat = [], kept = [];
      let draftEntries = 0, draftLines = 0;
      entries.forEach(e => {
        const L = e.lines;
        if (isDraft(e)) { draftEntries++; draftLines += L.length; return; }
        const hasVat = L.some(isVatA), hasAuth = L.some(isAuth), hasInter = L.some(isInter);
        const hasRev = L.some(l => isRevL(l));
        const hasParty = L.some(l => /^2211/.test(l.code) || /^1204/.test(l.code) || /مورد|عميل|عملاء|supplier|customer/i.test(nm(l)));
        const purchBase = L.filter(l => /^[56]/.test(l.code) && !isFine(l) && !isIncomeExp(l) && !isZakatExp(l));
        const fine = sum(L.filter(isFine), l => l.dr - l.cr);
        const descVat = /قيمة\s*مضافة|value\s*added|\bvat\b/i.test(e.desc);
        // Income tax / zakat: classified by counterpart, never in the VAT table.
        if ((L.some(isIncomeAcct) || L.some(isIncomeExp)) && !hasVat && !hasAuth) {
          const acc = sum(L.filter(isIncomeAcct), l => l.cr - l.dr), pay = sum(L.filter(isIncomeAcct), l => l.dr - l.cr);
          const exp = sum(L.filter(isIncomeExp), l => l.dr - l.cr);
          if (acc > 0.005) incomeTax.push({ date: e.date, no: e.no, desc: e.desc, kind: 'accrual', amount: r2(acc), expense: r2(exp) });
          else if (pay > 0.005) incomeTax.push({ date: e.date, no: e.no, desc: e.desc, kind: 'payment', amount: r2(pay) });
          else if (exp > 0.005 && L.some(isBank)) incomeTax.push({ date: e.date, no: e.no, desc: e.desc, kind: 'payment', amount: r2(exp) });
          return;
        }
        if ((L.some(isZakatPay) || (L.some(isZakatExp) && (hasAuth || L.some(isBank)))) && !hasVat && !descVat) {
          const acc = sum(L.filter(l => isZakatPay(l) || isAuth(l)), l => l.cr - l.dr), pay = sum(L.filter(l => isZakatPay(l) || isAuth(l)), l => l.dr - l.cr);
          const exp = sum(L.filter(isZakatExp), l => l.dr - l.cr);
          if (acc > 0.005) zakat.push({ date: e.date, no: e.no, desc: e.desc, kind: 'accrual', amount: r2(acc), expense: r2(exp) });
          else if (pay > 0.005) zakat.push({ date: e.date, no: e.no, desc: e.desc, kind: 'payment', amount: r2(pay) });
          else if (exp > 0.005 && L.some(isBank)) zakat.push({ date: e.date, no: e.no, desc: e.desc, kind: 'payment', amount: r2(exp) });
          return;
        }
        const outDr = sum(L.filter(isOutA), l => l.dr), inCr = sum(L.filter(isInA), l => l.cr), inDr = sum(L.filter(isInA), l => l.dr);
        const authCr = sum(L.filter(isAuth), l => l.cr - l.dr), interCr = sum(L.filter(isInter), l => l.cr - l.dr);
        const authDr = sum(L.filter(isAuth), l => l.dr - l.cr), interDr = sum(L.filter(isInter), l => l.dr - l.cr);
        const bankCr = sum(L.filter(isBank), l => l.cr - l.dr);
        const clean = !hasRev && !hasParty && purchBase.length === 0;
        if (clean && outDr > 0.005 && inCr > 0.005 && (authCr + interCr > 0.005 || bankCr > 0.005) && (hasAuth || hasInter || descVat)) {
          // Clearing: gross components may be cumulative; authority/intermediary
          // credit (or bank credit) is the due. Never derive due from gross net
          // minus prior quarters.
          const due = authCr + interCr > 0.005 ? authCr + interCr : outDr - inCr;
          accruals.push({ date: e.date, no: e.no, desc: e.desc, kind: 'clearing', due: r2(due), grossOut: r2(outDr), grossIn: r2(inCr), fine: r2(fine), payDirect: authCr + interCr > 0.005 ? 0 : r2(due) });
          return;
        }
        if (clean && inDr > 0.005 && authCr + interCr > 0.005) {
          // Summarised accrual Dr 215002 / Cr 217001: exclude the 215002 debit
          // from calculated inputs; due is the authority credit.
          accruals.push({ date: e.date, no: e.no, desc: e.desc, kind: 'summarised', due: r2(authCr + interCr), grossOut: null, grossIn: null, fine: r2(fine), payDirect: 0 });
          return;
        }
        if (clean && (authDr + interDr) > 0.005 && bankCr > 0.005) {
          payments.push({ date: e.date, no: e.no, desc: e.desc, amount: r2(authDr + interDr), fine: r2(fine), hint: explicitQ(e.desc, e.date) });
          return;
        }
        if (clean && inDr > 0.005 && bankCr > 0.005 && descVat && /استحقاق|سداد|تسوية/.test(e.desc)) {
          accruals.push({ date: e.date, no: e.no, desc: e.desc, kind: 'summarised', due: r2(inDr), grossOut: null, grossIn: null, fine: r2(fine), payDirect: r2(inDr) });
          return;
        }
        kept.push(e);
      });
      const base = origVat(kept.flatMap(e => e.lines), opt);
      const qsAll = base.qsAll || [];
      const ensureQ = (y, q) => {
        let Q = qsAll.find(x => x.y === y && x.q === q);
        if (!Q) {
          const a = y + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01', b = new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10);
          Q = { y, q, a, b, c: { salesBase: 0, outVat: 0, inVat: 0, inBase: 0, retOutVat: 0, retInVat: 0, retSalesBase: 0, retPurchBase: 0, moveOut: 0, moveIn: 0, moveGen: 0, settlePay: 0, settleNet: 0, out: [], inn: [], rev: [], accts: [] }, net: 0, paid: 0, pays: [], settleNet: 0, settleOut: 0, settleIn: 0, settleEntries: [], payEntries: [], hasSettle: false, diffNet: null, diffOut: null, diffIn: null };
          qsAll.push(Q); qsAll.sort((x, z) => x.a < z.a ? -1 : 1);
        }
        return Q;
      };
      // Attribute accruals. Cumulative clearing: gross output far above the
      // date-quarter's journal output and close to cumulative journal output
      // through that quarter => date quarter, due = authority credit itself.
      accruals.forEach(ac => {
        const dq = qOf(ac.date);
        ac.cumulative = false;
        if (ac.kind === 'clearing' && ac.grossOut) {
          const Qd = qsAll.find(x => x.y === dq.y && x.q === dq.q);
          const cumOut = qsAll.filter(x => x.y === dq.y && x.q <= dq.q).reduce((a, x) => a + (x.c.outVat || 0), 0);
          if (Qd && ac.grossOut > Math.max(Qd.c.outVat, 1) * 1.3 && Math.abs(ac.grossOut - cumOut) <= Math.max(1000, cumOut * 0.02)) ac.cumulative = true;
        }
        ac.evQ = ac.cumulative ? { y: dq.y, q: dq.q } : evQuarter(ac.desc, ac.date);
        ac.scope = ac.cumulative ? 'cumulative' : 'quarterly';
        ensureQ(ac.evQ.y, ac.evQ.q);
      });
      payments.forEach(p => { if (p.hint) ensureQ(p.hint.y, p.hint.q); });
      // Original-engine payments/settlements on kept lines (direct shapes with
      // no authority account) still count once.
      (base.settleEntries || []).filter(e => e.kind === 'payment' && Math.abs(e.pay) > 0.005).forEach(e => {
        payments.push({ date: e.date, no: e.no, desc: e.desc, amount: r2(e.pay), fine: r2(e.fine || 0), hint: e.evQ || explicitQ(e.desc, e.date), fromBase: true });
      });
      const docCarry = opt.documentedCarry || opt.carryOut || {};
      let carry = 0, priorUnsettled = 0;
      qsAll.forEach((Q, idx) => {
        const out = r2(Q.c.outVat || 0), inn = r2(Q.c.inVat || 0), calcNet = r2(out - inn);
        const mine = accruals.filter(ac => ac.evQ.y === Q.y && ac.evQ.q === Q.q);
        let due = null, claimedOut = null, claimedIn = null, hasGross = false;
        if (mine.length) {
          due = r2(sum(mine, ac => ac.due));
          const gross = mine.filter(ac => ac.kind === 'clearing' && !ac.cumulative);
          if (gross.length && gross.length === mine.length) { hasGross = true; claimedOut = r2(sum(gross, ac => ac.grossOut)); claimedIn = r2(sum(gross, ac => ac.grossIn)); }
          else { claimedOut = out; claimedIn = r2(out - due); }
        } else if (Q.hasSettle) {
          due = r2(Q.settleNet || 0);
          if (Q.settleEntries && Q.settleEntries.length) { hasGross = true; claimedOut = r2(Q.settleOut || 0); claimedIn = r2(Q.settleIn || 0); }
          else { claimedOut = out; claimedIn = r2(out - due); }
        }
        const carryIn = r2(carry);
        const documented = docCarry[qKey(Q.y, Q.q)] !== undefined ? r2(docCarry[qKey(Q.y, Q.q)]) : null;
        let carryOut, carrySource, diffAfter = null;
        // A summarised accrual whose due equals this quarter plus earlier
        // unsettled quarters covers those quarters too (Rawnq 2025Q2 due
        // 1,214.78 = Q1 calc 1,642.92 + Q2 calc -428.14). Deriving unclaimed
        // inputs from it invented a phantom 1,642.93 carry that then rode
        // through every later quarter. It is not unclaimed input VAT.
        const coversPrior = due !== null && !hasGross && Math.abs(priorUnsettled) > 0.005 && Math.abs(due - (calcNet + priorUnsettled - carryIn)) <= 0.01;
        if (due !== null) {
          const implied = hasGross ? r2(inn + carryIn - claimedIn) : r2(due - calcNet + carryIn);
          const available = r2(inn + carryIn);
          if (coversPrior) { carryOut = carryIn; carrySource = 'covers-prior-unsettled'; }
          else if (documented !== null) { carryOut = documented; carrySource = 'documented'; }
          else if (Math.abs(implied) <= 0.01) { carryOut = 0; carrySource = 'none'; }
          else if (implied < 0) { carryOut = 0; carrySource = 'none-negative-implied'; }
          else if (implied > available + 0.005) { carryOut = Math.max(available, 0); carrySource = 'capped-available-inputs'; }
          else { carryOut = implied; carrySource = hasGross ? 'claimed-inputs-diff' : 'due-vs-calculated'; }
          diffAfter = r2(calcNet + (coversPrior ? priorUnsettled : 0) - carryIn + carryOut - due);
          if (!hasGross) claimedIn = r2(inn + carryIn - carryOut);
        } else if (documented !== null) { carryOut = documented; carrySource = 'documented'; }
        else if (Math.abs(out) < 0.005 && Math.abs(inn) < 0.005) { carryOut = carryIn; carrySource = 'pass-through'; }
        else { carryOut = 0; carrySource = 'unknown-no-settlement'; }
        carry = carryOut;
        Q.priorUnsettled = coversPrior ? r2(priorUnsettled) : 0;
        priorUnsettled = due === null ? r2(priorUnsettled + calcNet) : 0;
        Q.net = calcNet; Q.carryIn = carryIn; Q.carryOut = r2(carryOut); Q.carrySource = carrySource;
        Q.dueSettle = due; Q.hasSettle = due !== null; Q.settleNet = due === null ? 0 : due;
        Q.claimedOut = claimedOut; Q.claimedIn = claimedIn;
        Q.settleOut = claimedOut === null ? 0 : claimedOut; Q.settleIn = claimedIn === null ? 0 : claimedIn;
        Q.diffAfterCarry = diffAfter; Q.diffNet = diffAfter;
        Q.diffOut = hasGross ? r2(out - claimedOut) : (due === null ? null : 0);
        Q.diffIn = due === null ? null : r2((inn + carryIn - carryOut) - claimedIn);
        Q.due = due !== null ? due : r2(calcNet - carryIn + carryOut);
        Q.credit = Q.due < 0 ? r2(-Q.due) : 0;
        Q.paid = 0; Q.pays = []; Q.over = 0;
        Q.recon = { y: Q.y, q: Q.q, a: Q.a, b: Q.b, out, inn, calc: calcNet, carryIn, due, carryOut: Q.carryOut, diffAfterCarry: diffAfter, claimedOut, claimedIn, carrySource, priorUnsettled: Q.priorUnsettled, cumulative: mine.some(ac => ac.cumulative), settleRefs: mine.map(ac => ({ no: ac.no, date: ac.date, due: ac.due, cumulative: !!ac.cumulative })), reportNetAfterSettlement: due === null ? null : r2(calcNet - due) };
        Q._accruals = mine; Q._idx = idx;
      });
      // Explanations (plain, one sentence each; no مرحل داخل/خارج jargon).
      qsAll.forEach((Q, i) => {
        const R = Q.recon;
        let s;
        if (R.due === null) s = Math.abs(R.calc) < 0.005 && !R.carryIn ? 'لا ضريبة محسوبة ولا قيد تسوية في الربع ده.' : 'لسه مفيش قيد تسوية للربع ده، فصافي قيوده ' + fmt(R.calc) + (R.carryIn > 0.005 ? ' ناقص مدخلات مرحلة من الربع اللي فات ' + fmt(R.carryIn) + ' (مدخلات قيود الربع اللي فات اللي ما دخلتش تسويته، وبتتخصم هنا مرة واحدة بس) = مستحق تقديري ' + fmt(R.calc - R.carryIn) : ' مستحق تقديري من القيود') + '، والربع لسه مفتوح فالرقم بيتغير مع أي فاتورة جديدة.';
        else if (R.diffAfterCarry !== null && Math.abs(R.diffAfterCarry) > 1) s = 'فيه فرق حقيقي ' + fmt(R.diffAfterCarry) + ' بين مخرجات القيود والمدخلات اللي دخلت التسوية والمستحق، ما اتخفاش؛ راجع قيود الربع مقابل قيد التسوية.';
        else if (R.priorUnsettled) s = 'قيد التسوية ده غطى الربع ده والأرباع اللي قبله اللي ما اتسوّتش (' + fmt(R.priorUnsettled) + ')، فمفيش مدخلات مرحلة للربع اللي بعده.';
        else if (R.carryOut > 0.005) s = 'دخل التسوية ' + fmt(R.claimedIn) + ' من مدخلات ' + fmt(R.inn + R.carryIn) + (R.carryIn > 0.005 ? ' (منها ' + fmt(R.carryIn) + ' مرحلة من الربع اللي فات)' : '') + '، والباقي ' + fmt(R.carryOut) + ' مدخلات مرحلة للربع اللي بعده، فالمستحق ' + fmt(R.due) + '.';
        else if (R.carryIn > 0.005) s = 'مدخلات الربع ' + fmt(R.inn) + ' ومدخلات مرحلة من الربع اللي فات ' + fmt(R.carryIn) + ' دخلت التسوية كلها (' + fmt(R.claimedIn) + ')، ومفيش مدخلات مرحلة للربع اللي بعده.';
        else s = 'كل مدخلات الربع ' + fmt(R.inn) + ' دخلت التسوية، ومفيش مدخلات مرحلة للربع اللي بعده' + (R.diffAfterCarry && Math.abs(R.diffAfterCarry) <= 0.01 && Math.abs(R.diffAfterCarry) > 0.001 ? '، وفرق ' + fmt(R.diffAfterCarry) + ' تقريب بس.' : '.');
        if (R.cumulative) s += ' إجماليات قيد التسوية متراكمة من أول السنة، لكن مستحق الربع ده لوحده هو ' + fmt(R.due) + '.';
        if (R.due !== null && R.carryOut > 0.005) {
          const refs = (R.settleRefs || []).map(x => 'قيد ' + (x.no == null ? '؟' : x.no) + ' بتاريخ ' + x.date).join('، ');
          s += ' مصدر المرحّل بالأرقام: مدخلات قيود الربع ' + fmt(R.inn) + (R.carryIn > 0.005 ? ' + مرحّل داخل ' + fmt(R.carryIn) : '') + ' − مدخلات دخلت التسوية ' + fmt(R.claimedIn) + ' = مرحّل ' + fmt(R.carryOut) + (refs ? '، ودليل التسوية ' + refs + ' بمستحق ' + fmt(R.due) : '') + '. ولو تقرير دفترة أظهر صافي الربع ' + fmt(R.reportNetAfterSettlement) + ' فده مش صافي الربع ولا هو المرحّل لوحده: ده صافي القيود ' + fmt(R.calc) + ' ناقص مستحق التسوية ' + fmt(R.due) + '، لأن قسم «أخرى/تمت التسوية» في دفترة بيشمل قيد التسوية نفسه، فما يتخصمش مرة تانية.';
        }
        R.explain = s; Q.explain = s;
      });
      // Payments allocate only to accrued dues (oldest first); excess is a
      // separate carried overpayment debit on the authority account.
      const overpayments = [];
      payments.slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(p => {
        let amt = r2(p.amount);
        if (amt <= 0) { overpayments.push({ date: p.date, no: p.no, amount: amt, desc: p.desc }); return; }
        // Only ended quarters (or the quarter named in the narration): an
        // overpayment must stay a separate debit balance, not be absorbed by
        // a later quarter that had not ended when the payment was made.
        let cand = qsAll.filter(Q => Q.hasSettle && (Q.b < p.date || (p.hint && Q.y === p.hint.y && Q.q === p.hint.q)) && Q.dueSettle - Q.paid > 0.005);
        if (p.hint) { const h = cand.find(Q => Q.y === p.hint.y && Q.q === p.hint.q); if (h) cand = [h].concat(cand.filter(Q => Q !== h)); }
        cand.forEach(Q => { if (amt <= 0.005) return; const t = Math.min(r2(Q.dueSettle - Q.paid), amt); Q.paid = r2(Q.paid + t); Q.pays.push({ date: p.date, no: p.no, amount: t }); amt = r2(amt - t); });
        if (amt > 0.005) overpayments.push({ date: p.date, no: p.no, amount: amt, desc: p.desc });
        p.allocated = r2(p.amount - Math.max(amt, 0)); p.excess = Math.max(amt, 0);
      });
      accruals.forEach(ac => { if (ac.payDirect > 0.005) { const Q = ensureQ(ac.evQ.y, ac.evQ.q); const t = Math.min(ac.payDirect, Math.max(r2(Q.dueSettle - Q.paid), 0)); Q.paid = r2(Q.paid + t); Q.pays.push({ date: ac.date, no: ac.no, amount: t }); } });
      qsAll.forEach(Q => {
        Q.rem = Q.hasSettle ? Math.max(r2(Q.dueSettle - Q.paid), 0) : Math.max(Q.due, 0);
        Q.setl = Q.paid;
        Q.st = Q.hasSettle && Q.diffAfterCarry !== null && Math.abs(Q.diffAfterCarry) > 1 ? 'يوجد فرق حقيقي بعد المرحل — راجع الفرق'
          : !Q.hasSettle && Math.abs(Q.net) < 0.5 && !Q.carryIn ? 'لا ضريبة'
          : !Q.hasSettle ? 'رصيد مستحق محسوب — لسه مفيش قيد تسوية'
          : Q.rem < 1 && Q.paid > 0.5 ? 'تم تسويته وسداده'
          : Q.rem < 1 ? 'تمت التسوية'
          : Q.paid > 0.5 ? 'تسوية جزئية — بانتظار باقي السداد'
          : 'تمت التسوية — بانتظار السداد';
        Q.recon.paid = Q.paid; Q.recon.rem = Q.rem; Q.recon.status = Q.st;
      });
      const settleEntries = [];
      accruals.forEach(ac => {
        const Q = ensureQ(ac.evQ.y, ac.evQ.q);
        settleEntries.push({ date: ac.date, no: ac.no, desc: ac.desc, kind: 'settlement', scope: ac.scope, cumulative: ac.cumulative, evQ: ac.evQ, settleOut: ac.grossOut || 0, settleIn: ac.grossIn || 0, settleNet: ac.due, pay: ac.payDirect || 0, fine: ac.fine || 0, derivedOut: Q.claimedOut, derivedIn: Q.claimedIn, derivedNet: ac.due, authorityKind: ac.kind });
      });
      payments.forEach(p => settleEntries.push({ date: p.date, no: p.no, desc: p.desc, kind: 'payment', scope: 'payment', evQ: p.hint || evQuarter(p.desc, p.date), settleOut: 0, settleIn: 0, settleNet: 0, pay: p.amount, fine: p.fine || 0, excess: p.excess || 0 }));
      (base.settleEntries || []).filter(e => e.kind !== 'payment').forEach(e => settleEntries.push(e));
      settleEntries.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      const dueQs = qsAll.filter(Q => Q.hasSettle);
      base.settleEntries = settleEntries;
      base.settlements = settleEntries.filter(e => e.kind === 'settlement');
      base.settleTotals = { out: r2(sum(dueQs, Q => Q.claimedOut || 0)), inn: r2(sum(dueQs, Q => Q.claimedIn || 0)), net: r2(sum(dueQs, Q => Q.dueSettle || 0)), pay: r2(sum(payments, p => p.amount) + sum(accruals, ac => ac.payDirect || 0)), fine: r2(sum(settleEntries, e => e.fine || 0)) };
      const y0 = base.year;
      base.qs = [1, 2, 3, 4].map(q => qsAll.find(Q => String(Q.y) === String(y0) && Q.q === q) || (() => {
        const a = y0 + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01', b = new Date(Date.UTC(+y0, q * 3, 0)).toISOString().slice(0, 10);
        const Q = { y: +y0, q, a, b, c: { salesBase: 0, outVat: 0, inVat: 0, inBase: 0, retOutVat: 0, retInVat: 0, retSalesBase: 0, retPurchBase: 0, moveOut: 0, moveIn: 0, moveGen: 0, settlePay: 0, settleNet: 0, out: [], inn: [], rev: [], accts: [] }, net: 0, paid: 0, pays: [], carryIn: 0, carryOut: 0, due: 0, dueSettle: null, rem: 0, setl: 0, st: 'لا ضريبة', settleNet: 0, settleOut: 0, settleIn: 0, hasSettle: false, diffNet: null, diffAfterCarry: null, diffOut: null, diffIn: null, explain: 'لا ضريبة محسوبة ولا قيد تسوية في الربع ده.' };
        Q.recon = { y: Q.y, q, a, b, out: 0, inn: 0, calc: 0, carryIn: 0, due: null, carryOut: 0, diffAfterCarry: null, explain: Q.explain, paid: 0, rem: 0, status: Q.st };
        return Q;
      })());
      const inPeriod = qsAll.filter(Q => (!opt.from || Q.b >= opt.from) && (!opt.to || Q.a <= opt.to));
      if (base.cur) {
        base.cur.carryIn = inPeriod.length ? inPeriod[0].carryIn : 0;
        base.cur.carryOut = inPeriod.length ? inPeriod[inPeriod.length - 1].carryOut : 0;
        base.cur.settleNet = r2(sum(inPeriod.filter(Q => Q.hasSettle), Q => Q.dueSettle || 0));
        base.cur.settlePay = r2(sum(payments.filter(p => (!opt.from || p.date >= opt.from) && (!opt.to || p.date <= opt.to)), p => p.amount));
        base.cur.diffAfterCarry = inPeriod.length && inPeriod.every(Q => Q.hasSettle) ? r2(sum(inPeriod, Q => Q.diffAfterCarry || 0)) : null;
      }
      const side = arr => ({ entries: arr, accrual: r2(sum(arr.filter(x => x.kind === 'accrual'), x => x.amount)), paid: r2(sum(arr.filter(x => x.kind === 'payment'), x => x.amount)), balance: r2(sum(arr.filter(x => x.kind === 'accrual'), x => x.amount) - sum(arr.filter(x => x.kind === 'payment'), x => x.amount)) });
      base.recon = { quarters: base.qs.map(Q => Q.recon), quartersAll: qsAll.map(Q => Q.recon), incomeTax: side(incomeTax), zakat: side(zakat), overpayments, authorityDebitBalance: r2(sum(overpayments, x => x.amount)), draftEntries, draftLines, accruals, payments };
      base.incomeTax = base.recon.incomeTax; base.zakatAuthority = base.recon.zakat;
      base.overpayments = overpayments; base.authorityDebitBalance = base.recon.authorityDebitBalance;
      base.draftEntries = draftEntries;
      last = base;
      return base;
    }
    function html(R) {
      R = R || last; if (!R || !R.recon) return '';
      const rows = R.recon.quarters.map(x => '<tr><td>ربع ' + x.q + ' (' + esc(x.a) + ' إلى ' + esc(x.b) + ')</td><td class="n">' + fmt(x.out) + '</td><td class="n">' + fmt(x.inn) + '</td><td class="n">' + (x.due === null ? '— لسه ما اتسوّاش' : fmt(x.claimedIn)) + '</td><td class="n">' + (x.due === null ? '—' : fmt(x.carryOut)) + '</td><td class="n">' + (x.due === null ? '— لا تسوية بعد' : fmt(x.due)) + '</td><td class="n">' + (x.diffAfterCarry === null ? '—' : fmt(x.diffAfterCarry)) + '</td><td>' + esc(x.explain || '') + '</td></tr>').join('');
      const dueQs = R.recon.quarters.filter(x => x.due !== null);
      const tot = '<tr class="tot"><td>إجمالي الأرباع المسوّاة</td><td class="n">' + fmt(r2(sum(dueQs, x => x.out))) + '</td><td class="n">' + fmt(r2(sum(dueQs, x => x.inn))) + '</td><td class="n">' + fmt(r2(sum(dueQs, x => x.claimedIn || 0))) + '</td><td class="n">' + fmt(dueQs.length ? dueQs[dueQs.length - 1].carryOut : 0) + '</td><td class="n">' + fmt(r2(sum(dueQs, x => x.due))) + '</td><td class="n">' + fmt(r2(sum(dueQs, x => x.diffAfterCarry || 0))) + '</td><td>المدخلات المرحلة في الإجمالي هي اللي لسه مرحلة بعد آخر ربع مسوّى، مش مجموع كل ربع.</td></tr>';
      let h = '<div id="rh-tax-recon"><h4>مطابقة ضريبة القيمة المضافة: ايه دخل التسوية وايه اترحل</h4>'
        + '<div class="hint">لكل ربع: مخرجات القيود − المدخلات اللي دخلت التسوية فعلًا = مستحق التسوية. المدخلات اللي ما دخلتش تسوية الربع بتترحل للربع اللي بعده. الفرق لازم يبقى صفر أو تقريب؛ أي فرق حقيقي بيظهر زي ما هو.</div>'
        + '<div class="tbl"><table><thead><tr><th>الربع</th><th>مخرجات القيود</th><th>مدخلات القيود</th><th>مدخلات دخلت التسوية فعلًا</th><th>مدخلات مرحلة للربع اللي بعده</th><th>مستحق التسوية</th><th>الفرق</th><th>تفسير بجملة</th></tr></thead><tbody>' + rows + tot + '</tbody></table></div>';
      const sideHtml = (title, S) => S && S.entries.length ? '<h4>' + title + ' (منفصلة، لا تدخل جدول القيمة المضافة)</h4><div class="tbl"><table><thead><tr><th>التاريخ</th><th>رقم القيد</th><th>النوع</th><th>المبلغ</th><th>البيان</th></tr></thead><tbody>'
        + S.entries.map(x => '<tr><td>' + esc(x.date) + '</td><td>' + esc(String(x.no == null ? '' : x.no)) + '</td><td>' + (x.kind === 'accrual' ? 'استحقاق' : 'سداد') + '</td><td class="n">' + fmt(x.amount) + '</td><td>' + esc(x.desc || '') + '</td></tr>').join('')
        + '<tr class="tot"><td colspan="3">الرصيد المستحق</td><td class="n">' + fmt(S.balance) + '</td><td>استحقاق ' + fmt(S.accrual) + ' − سداد ' + fmt(S.paid) + '</td></tr></tbody></table></div>' : '';
      h += sideHtml('ضريبة الدخل', R.recon.incomeTax) + sideHtml('الزكاة', R.recon.zakat);
      if (R.recon.overpayments.length) h += '<h4>زيادة سداد الهيئة المرحّلة (رصيد مدين منفصل)</h4><div class="hint">دي مبالغ اتسددت زيادة عن مستحق الأرباع المسوّاة، فهي رصيد مدين على حساب الهيئة ومش بتقلل مستحق ربع لسه ما اتسوّاش: '
        + R.recon.overpayments.map(x => esc(x.date) + ' قيد ' + esc(String(x.no == null ? '' : x.no)) + ' زيادة ' + fmt(x.amount)).join('، ')
        + '. إجمالي الرصيد المدين المرحّل: <b>' + fmt(R.recon.authorityDebitBalance) + '</b>. ده مش مدخلات مرحلة ومش بيقلل صافي إقرار الربع المفتوح في الجدول؛ بيقلل المبلغ اللي يتدفع فعليًا عند سداد الربع المفتوح لو رصيد الهيئة لسه مدين بنفس المبلغ.</div>';
      if (R.recon.draftEntries) h += '<div class="hint">استُبعدت ' + R.recon.draftEntries + ' قيود مسودة موسومة من كل أرقام الضريبة.</div>';
      return h + '</div>';
    }
    return { calc, html, last: () => last };
  })();
  window.__RHTAX = TAXR;
  if (window.Acct && window.Acct.vatJournalCalc && !window.Acct.__rhTaxReconWrapped) {
    const origVatJournalCalc = window.Acct.vatJournalCalc;
    window.Acct.vatJournalCalc = function (lines, opt) { return TAXR.calc(origVatJournalCalc, lines, opt); };
    window.Acct.__rhTaxReconWrapped = true;
  }
  // Replace acct-ui's old quarter table (computed vs settlement, no carry) with
  // the reconciliation table above, in place, whenever the tax page renders.
  try {
    if (typeof MutationObserver !== 'undefined' && document.body) {
      let busy = false;
      const paint = () => {
        if (busy || document.getElementById('rh-tax-recon')) return;
        const tables = document.querySelectorAll('table');
        for (const t of tables) {
          if (/الصافي المحسوب من القيود/.test(t.textContent || '') && TAXR.last()) {
            busy = true;
            const wrap = document.createElement('div'); wrap.innerHTML = TAXR.html();
            const box = t.parentElement && t.parentElement.classList && t.parentElement.classList.contains('tbl') ? t.parentElement : t;
            // Drop the old heading/hint that described the no-carry model.
            let prev = box.previousElementSibling;
            if (prev && /الصافي المحسوب = ضريبة المخرجات/.test(prev.textContent || '')) { const p2 = prev.previousElementSibling; prev.remove(); prev = p2; }
            if (prev && /مطابقة كل ربع لوحده/.test(prev.textContent || '')) prev.remove();
            box.replaceWith(wrap.firstChild);
            busy = false;
            break;
          }
        }
      };
      new MutationObserver(() => setTimeout(paint, 0)).observe(document.body, { childList: true, subtree: true });
    }
  } catch (e) { }
})();
