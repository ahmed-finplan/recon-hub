/* cashflow-ui.js - cash flow statement (indirect method) built from the loaded journal lines, reconciled to the cash accounts */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const ST = { from: '', to: '' }; window.__CFS = ST;
  const defPeriod = o => { try { const pd = localStorage.getItem('rh_period_default'), y = new Date().getFullYear(); if (pd === 'year') { o.from = y + '-01-01'; o.to = y + '-12-31'; } else if (pd === 'lastyear') { o.from = (y - 1) + '-01-01'; o.to = (y - 1) + '-12-31'; } } catch (e) { } };
  defPeriod(ST); window.__RHDEFPERIOD = defPeriod;
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const r2 = v => Math.round(v * 100) / 100;
  const RX_CASH = /نقد|صندوق|خزين|خزنة|بنك|مصرف|عهدة نقد|cash|bank|treasury|petty/i;
  const RX_ACC = /مجمع|اهلاك|إهلاك|استهلاك|accumulated|acc\.? ?dep/i;
  const RX_FIX = /أصول ثابتة|اصول ثابتة|أصل ثابت|معدات|آلات|الات|ماكينات|سيارات|مركبات|أثاث|اثاث|مباني|مبانى|أراضي|اراضي|عقار|أجهزة|اجهزة|حاسب|برمجيات|تحسينات|fixed|equipment|vehicle|machinery|furniture|building|land|property|plant|computer|software/i;
  const RX_LOAN = /قرض|قروض|تمويل|سلفة بنك|loan|borrow|financ/i;
  const RX_PART = /شريك|شركاء|مالك|(^|[\s\-:()\/])(ال)?جاري(?=$|[\s\-:()\/])|سحوبات|توزيعات|partner|owner|drawing|dividend/i; // whole word جاري only, never التجارية
  // ---- robust cash/bank detection: user list (names or codes), known bank names, and the parent group in the chart of accounts
  const RX_BANKN = /الراجحي|الراجحى|rajhi|الأهلي|الاهلي|الإنماء|الانماء|alinma|سامبا|samba|البلاد|الجزيرة|الرياض|(?:^|\s)ساب(?:\s|$)|الفرنسي|SNB|مدى|mada/i;
  const RX_LIKE = /منصة|منصه|محفظة|محفظه|wallet|paypal|stripe|بوابة|بوابه|gateway|stc ?pay|تمارا|تابي|tabby|tamara|نقاط بيع|pos|شبكة|حوالة|حواله|تحصيل|payment|pay\b|فاي|fi$/i;
  const RXB = /بنك|بنوك|مصرف|bank|الراجحي|الراجحى|rajhi|الأهلي|الاهلي|الإنماء|الانماء|alinma|سامبا|samba|البلاد|الجزيرة|الرياض|(?:^|\s)ساب(?:\s|$)|SNB|مدى|mada/i;
  const RX_AUTO = /منصة|منصه|محفظة|محفظه|wallet|paypal|stripe|بوابة دفع|بوابه دفع|gateway|stc ?pay|تمارا|تابي|tabby|tamara|نقاط بيع|\bpos\b|فاي/i;
  const LSN = 'rh_cashno'; const coKey = b => { const id = (window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || ''; return id ? b + ':' + id : b; };
  const nox = () => { try { return String(localStorage.getItem(coKey(LSN)) || '').split(/[\n,،;]+/).map(x => x.trim()).filter(Boolean); } catch (e) { return []; } };
  const noxSave = a => { try { localStorage.setItem(coKey(LSN), a.join('\n')); } catch (e) { } };
  const autoHit = (code, name) => RX_AUTO.test(name) && !RX_ACC.test(name) && !/ذمم|عملاء|مدين|receiv|مخزون|قرض|loan|إيراد|ايراد/i.test(name) && !nox().includes(String(code));
  const LS = 'rh_cashx';
  const ux = () => { try { return String(localStorage.getItem(coKey(LS)) || '').split(/[\n,،;]+/).map(x => x.trim()).filter(Boolean); } catch (e) { return []; } };
  const uxSave = a => { try { localStorage.setItem(coKey(LS), a.join('\n')); } catch (e) { } };
  const norm = x => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  let PARS = null;
  const chain = code => { const c = String(code || ''); if (!PARS) { try { const k = window.__JSTCOA && window.__JSTCOA(); PARS = (k && k.parents) || []; } catch (e) { PARS = []; } } return PARS.filter(p => p.code && p.code !== c && c.startsWith(p.code)); };
  function userHit(code, name) { const U = ux(); if (!U.length) return false; const nn = norm(name), c = String(code || ''); const ch = chain(c); return U.some(u => /^\d+$/.test(u) ? c.startsWith(u) : (nn.includes(norm(u)) || ch.some(p => norm(p.name).includes(norm(u))))); }
  // classify one account into a cash-flow bucket
  function bucket(code, name) {
    const c = String(code || ''), f = c.charAt(0);
    if ((f === '1' || f === '2') && /(^|[\s\-:()\/])جاري\s+(ال)?(شريك|شركاء|مالك)|حساب\s*(ال)?(شريك|شركاء)|مسحوبات|partner.{0,12}(current|drawing)|drawings?/i.test(name)) return 'fin_e';
    if (f === '1') {
      if (userHit(c, name) && !RX_ACC.test(name)) return 'cash';
      if (autoHit(c, name)) return 'cash';
      if ((RX_CASH.test(name) || RX_BANKN.test(name) || chain(c).some(p => /^(ال)?(بنك|بنوك|مصارف|نقد|نقدية|خزائن|خزينة|الخزينة)|bank|cash/i.test(p.name) && !/ذمم|عملاء|مدين/.test(p.name))) && !RX_ACC.test(name) && !/مدين|ذمم|عملاء|receiv|قرض|loan/i.test(name)) return 'cash';
      if (RX_ACC.test(name)) return 'accdep';
      if (RX_FIX.test(name)) return 'invest';
      return 'wc_a';
    }
    if (f === '2') return RX_LOAN.test(name) ? 'fin_l' : 'wc_l';
    if (f === '3') return 'fin_e';
    return 'pl';
  }
  // ---- single source of truth for entry substance (closing / opening), shared with the loss bridge below.
  // Year-end closing = explicit closing text OR a zeroing pattern, with an equity/retained counter,
  // P&L lines on the closing side, no operating counter (cash/bank/inventory/customer/supplier),
  // and the entry actually zeroes its P&L accounts for that year. A mid-year entry merely NAMED
  // إقفال with an operating counter (COGS/inventory settlement) stays operating.
  // Opening = explicit opening-balance entry with balance-sheet lines only; it is opening position,
  // never period financing/working-capital movement.
  const entryKinds = L => {
    const key = l => l.reportKey || l.ek || ('row' + (l.row || ''));
    const by = {}; L.forEach(l => { const k = key(l); (by[k] = by[k] || []).push(l); });
    const plYear = {}; L.forEach(l => { if (/^[4-9]/.test(String(l.code || ''))) { const y = String(l.date || '').slice(0, 4); (plYear[y] = plYear[y] || {})[l.code] = (plYear[y][l.code] || 0) + (+l.dr || 0) - (+l.cr || 0); } });
    const kinds = {};
    Object.keys(by).forEach(k => {
      const es = by[k], date = String((es[0] || {}).date || '');
      const txt = es.map(l => String(l.es || '') + ' ' + String(l.ds || '') + ' ' + String(l.reportType || '')).join(' ');
      const isPL = l => /^[4-9]/.test(String(l.code || ''));
      const pl = es.filter(isPL), eq = es.filter(l => /^3/.test(String(l.code || '')) || /أرباح\s+(?:مبقاة|محتجزة|مرحلة)|retained\s+earnings/i.test(l.acct || ''));
      const opCounter = es.filter(l => /^[12]/.test(String(l.code || '')) && Math.abs((+l.dr || 0) - (+l.cr || 0)) > 0.005);
      const explicit = /(قيد\s+(?:ال)?إقفال|إقفال\s+(?:السنة|نهاية\s+السنة|الحسابات)|إغلاق\s+(?:السنة|نهاية\s+السنة)|ترحيل\s+(?:الأرباح|الارباح|الخسائر)|closing\s+entry|year[- ]end\s+closing)/i.test(txt) || /^\s*(?:قيد\s+)?(?:ال)?(?:إقفال|اقفال)(?:\s|$|[-:])/.test(es.map(l => String(l.es || '')).join(' '));
      const yearEnd = /-12-(?:2[8-9]|3[01])$/.test(date) || /-01-01$/.test(date);
      const vy = /-01-01$/.test(date) ? String(+date.slice(0, 4) - 1) : date.slice(0, 4);
      const ac = {}; pl.forEach(l => { ac[l.code] = (ac[l.code] || 0) + (+l.dr || 0) - (+l.cr || 0); });
      const codes = Object.keys(ac).filter(c => Math.abs(ac[c]) > 0.005);
      const zeroed = codes.length ? codes.filter(c => Math.abs((plYear[vy] || {})[c] || 0) <= Math.max(0.5, Math.abs(ac[c]) * 0.02)).length / codes.length : 0;
      const opposite = pl.length && pl.every(l => /^4/.test(String(l.code || '')) ? (+l.dr || 0) - (+l.cr || 0) >= -0.005 : (+l.dr || 0) - (+l.cr || 0) <= 0.005);
      const hasRev = pl.some(l => /^4/.test(String(l.code || ''))), hasExp = pl.some(l => /^[5-9]/.test(String(l.code || '')));
      if (eq.length && pl.length && opposite && !opCounter.length && zeroed >= 0.9 && (explicit || (yearEnd && codes.length >= 3 && hasRev && hasExp))) { kinds[k] = 'close'; return; }
      const openingTxt = /(الرصيد\s+الافتتاحي|قيد\s+افتتاحي|رصيد\s+أول\s+المدة|opening\s+(?:balance|entry))/i.test(txt) || /^\s*(?:افتتاحي|opening)\s*$/i.test(es.map(l => String(l.es || '')).join(' ').trim());
      if (openingTxt && !pl.length && es.length) kinds[k] = 'open';
    });
    return { kinds, key };
  };
  window.__RHENTRYKINDS = entryKinds;
  function build(period = ST) {
    const S = window.__STMT; if (!S || !S.lines) return null; let L; try { L = S.lines(); } catch (e) { return null; } if (!L || !L.length) return null;
    PARS = null; const from = period.from, to = period.to, inP = d => (!from || d >= from) && (!to || d <= to);
    const R = { from, to, ni: 0, rev: 0, exp: 0, accdep: 0, depExp: 0, wc: {}, inv: {}, fin: {}, cashO: 0, cashC: 0, cashMv: 0, cashAcc: {}, maybe: {}, auto: {}, other: 0, n: 0, noCash: false, excludedClose: [], excludedOpen: [] }; const EK = entryKinds(L);
    const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    L.forEach(l => {
      const dr = +l.dr || 0, cr = +l.cr || 0, code = String(l.code || ''), nm = String(l.acct || ''), b = bucket(code, nm), key = code + ' - ' + nm;
      const kind = EK.kinds[EK.key(l)];
      if (kind === 'close') { if (inP(l.date) && !R.excludedClose.some(x => x.key === EK.key(l))) R.excludedClose.push({ key: EK.key(l), no: l.no || '', date: l.date }); return; }
      if (kind === 'open') { if (inP(l.date) && !R.excludedOpen.some(x => x.key === EK.key(l))) R.excludedOpen.push({ key: EK.key(l), no: l.no || '', date: l.date }); if (b === 'cash') { if (!to || l.date <= to) { R.cashO += dr - cr; R.cashC += dr - cr; } } return; }
      if (b === 'cash' && !RXB.test(nm) && !RX_CASH.test(nm) && autoHit(code, nm)) R.auto[key] = 1;
      if (b === 'cash') { if (from && l.date < from) R.cashO += dr - cr; if (!to || l.date <= to) R.cashC += dr - cr; if (inP(l.date)) { R.cashMv += dr - cr; add(R.cashAcc, key, dr - cr); } return; }
      if (code.charAt(0) === '1' && (b === 'wc_a' || b === 'invest') && (RX_LIKE.test(nm) || RXB.test(nm) || chain(code).some(p => RX_LIKE.test(p.name))) && !/ذمم|عملاء|مدين|receiv|مخزون/i.test(nm)) { const m = R.maybe[key] = R.maybe[key] || { mv: 0, bal: 0, par: (chain(code).slice(-1)[0] || {}).name || '' }; if (!to || l.date <= to) m.bal += dr - cr; if (inP(l.date)) m.mv += dr - cr; }
      if (!inP(l.date)) return; R.n++;
      if (b === 'pl') { const v = cr - dr; R.ni += v; if (code.charAt(0) === '4') R.rev += v; else { R.exp -= v; if (/إهلاك|اهلاك|استهلاك|depreciation|amortization/i.test(nm)) R.depExp -= v; } }
      else if (b === 'accdep') R.accdep += cr - dr;
      else if (b === 'wc_a') add(R.wc, key, -(dr - cr));
      else if (b === 'wc_l') add(R.wc, key, cr - dr);
      else if (b === 'invest') add(R.inv, key, -(dr - cr));
      else if (b === 'fin_l' || b === 'fin_e') add(R.fin, key, cr - dr);
    });
    R.noCash = !Object.keys(R.cashAcc).length && !R.cashC && !R.cashO;
    const sum = o => r2(Object.keys(o).reduce((t, k) => t + o[k], 0));
    R.wcT = sum(R.wc); R.invT = sum(R.inv); R.finT = sum(R.fin);
    R.opT = r2(R.ni + R.accdep + R.wcT);
    R.calc = r2(R.opT + R.invT + R.finT); R.cashMv = r2(R.cashMv); R.cashO = r2(R.cashO); R.cashC = r2(R.cashC);
    R.diff = r2(R.calc - R.cashMv);
    R.ni = r2(R.ni); R.accdep = r2(R.accdep);
    return R;
  }
  const tbl = (head, rows) => '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:6px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + h + '</th>').join('') + '</tr>' + rows.map((r, i) => '<tr style="background:' + (r.b ? '#e8edf8' : i % 2 ? '#f4f6fb' : '#fff') + ';' + (r.b ? 'font-weight:700' : '') + '">' + r.c.map((c, j) => '<td style="padding:5px 6px;border-bottom:1px solid #e3e7f0;' + (j && !r.t ? 'direction:ltr;text-align:end' : '') + '">' + c + '</td>').join('') + '</tr>').join('') + '</table></div>';
  const sec = (t, b) => '<div style="margin:14px 0"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  const sorted = o => Object.keys(o).filter(k => Math.abs(o[k]) >= 0.005).map(k => [k, o[k]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const row = (t, v, b) => ({ c: [t, fmt(v)], b });
  function rows(R) {
    const out = [];
    out.push({ c: [T('أولًا: التدفقات النقدية من الأنشطة التشغيلية', 'A. Operating activities'), ''], b: 1, t: 1 });
    out.push(row(T('صافي ربح (خسارة) الفترة', 'Net profit (loss)'), R.ni));
    out.push(row(T('يضاف: إهلاك الفترة (مصروف غير نقدي، من حركة مجمع الإهلاك)', 'Add: depreciation (non-cash)'), R.accdep));
    sorted(R.wc).forEach(x => out.push(row('&nbsp;&nbsp;' + T('تغير في: ', 'Change in: ') + esc(x[0]), x[1])));
    out.push(row(T('صافي النقد من الأنشطة التشغيلية', 'Net cash from operating activities'), R.opT, 1));
    out.push({ c: [T('ثانيًا: التدفقات النقدية من الأنشطة الاستثمارية', 'B. Investing activities'), ''], b: 1, t: 1 });
    if (!sorted(R.inv).length) out.push({ c: [T('لا حركة على الأصول الثابتة في الفترة', 'No fixed-asset movement'), '-'] });
    sorted(R.inv).forEach(x => out.push(row('&nbsp;&nbsp;' + esc(x[0]) + ' (' + (x[1] < 0 ? T('شراء', 'purchase') : T('بيع/استبعاد', 'disposal')) + ')', x[1])));
    out.push(row(T('صافي النقد من الأنشطة الاستثمارية', 'Net cash from investing activities'), R.invT, 1));
    out.push({ c: [T('ثالثًا: التدفقات النقدية من الأنشطة التمويلية', 'C. Financing activities'), ''], b: 1, t: 1 });
    if (!sorted(R.fin).length) out.push({ c: [T('لا حركة على القروض أو حقوق الملكية أو جاري الشركاء', 'No financing movement'), '-'] });
    sorted(R.fin).forEach(x => out.push(row('&nbsp;&nbsp;' + esc(x[0]), x[1])));
    out.push(row(T('صافي النقد من الأنشطة التمويلية', 'Net cash from financing activities'), R.finT, 1));
    out.push(row(T('صافي التغير في النقد (أولًا + ثانيًا + ثالثًا)', 'Net change in cash'), R.calc, 1));
    out.push(row(T('رصيد النقد أول الفترة', 'Opening cash'), R.cashO));
    out.push(row(T('رصيد النقد آخر الفترة (محسوب)', 'Closing cash (computed)'), r2(R.cashO + R.calc), 1));
    return out;
  }
  // group the cash accounts: banks / cash & treasuries / others, each with its own total; bank-like names under a platform parent still count as banks
  function cashRows(R) {
    const G = { b: [], c: [], o: [] }; sorted(R.cashAcc).forEach(x => { const nm = x[0].split(' - ').slice(1).join(' - '), code = x[0].split(' - ')[0], ch = chain(code), par = (ch.slice(-1)[0] || {}).name || ''; const isB = RXB.test(nm) || autoHit(code, nm) || ch.some(p => /بنك|بنوك|bank/i.test(p.name)); const isC = !isB && /نقد|صندوق|خزين|خزنة|cash|treasury|petty/i.test(nm); (isB ? G.b : isC ? G.c : G.o).push([x[0] + (par && /منصة|محفظة|wallet|فاي|pay/i.test(par) ? '  (تحت: ' + par + ')' : ''), x[1]]); });
    const out = [], sum = a => r2(a.reduce((t, x) => t + x[1], 0)); const lab = [[G.b, T('إجمالي البنوك', 'Total banks')], [G.c, T('إجمالي النقدية والخزائن', 'Total cash and treasuries')], [G.o, T('إجمالي حسابات نقدية أخرى (مضافة يدويًا / منصات)', 'Total other cash-equivalent accounts')]];
    lab.forEach(g => { if (!g[0].length) return; g[0].forEach(x => out.push({ c: [esc(x[0]), fmt(x[1])] })); out.push(row(g[1], sum(g[0]), 1)); });
    return out;
  }
  // warning + editor for bank-like accounts that are not counted as cash
  function maybeBox(R) {
    const k = Object.keys(R.maybe || {}); let h = '<div style="border:1px solid #fb923c;background:#fff7ed;border-radius:8px;padding:10px;margin:8px 0;font-size:13px;line-height:1.9"><b>' + T('حسابات شبه بنكية (بنك / منصة / محفظة) ', 'Bank-like accounts ') + '</b>';
    if (k.length) { h += '<div style="color:#9a3412">⚠️ ' + T('الحسابات دي شكلها بنك أو منصة دفع لكنها مش محسوبة ضمن النقدية/إجمالي البنوك. لو هي فلوس فعلية اضغط «احسبه نقدية»:', 'These look like bank/platform accounts but are not counted as cash:') + '</div><table style="border-collapse:collapse;width:100%">' + k.map(x => '<tr><td style="border:1px solid #ddd;padding:3px 6px">' + esc(x) + (R.maybe[x].par ? ' <small>(تحت: ' + esc(R.maybe[x].par) + ')</small>' : '') + '</td><td style="border:1px solid #ddd;padding:3px 6px">' + fmt(r2(R.maybe[x].bal)) + '</td><td class="no-print" style="border:1px solid #ddd;padding:3px 6px"><button class="btn" data-cx="' + esc(x.split(' - ')[0]) + '">' + T('احسبه نقدية', 'Count as cash') + '</button></td></tr>').join('') + '</table>'; }
    else h += '<div style="color:#166534">✅ ' + T('مفيش حساب شبه بنكي خارج النقدية.', 'No bank-like account is outside cash.') + '</div>';
    const au = Object.keys(R.auto || {}); if (au.length) h += '<div style="color:#166534;margin-top:6px">✅ ' + T('اتحسبت بنك/نقدية تلقائيًا (من اسم المنصة/المحفظة أو الأب في الدليل). لو غلط استبعدها:', 'Counted automatically:') + ' ' + au.map(x => esc(x) + ' <button class="btn no-print" data-cn="' + esc(x.split(' - ')[0]) + '">' + T('استبعد', 'Exclude') + '</button>').join(' ، ') + '</div>';
    const U = ux(); h += '<div class="no-print" style="margin-top:6px">' + T('قائمة حسابات النقدية الإضافية (اسم أو كود، واحد في كل سطر؛ الكود يشمل اللي تحته):', 'Extra cash-equivalent accounts (name or code per line):') + '<br><textarea id="cf-ux" rows="3" style="width:100%" dir="rtl">' + esc(U.join('\n')) + '</textarea><button class="btn" id="cf-uxs">' + T('حفظ القائمة', 'Save list') + '</button></div></div>'; return h;
  }
  function html() {
    const R = build();
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('قائمة التدفقات النقدية (الطريقة غير المباشرة)', 'Cash flow statement (indirect method)') + '</h1>';
    if (R) h += '<div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(R.from || T('من أول قيد', 'first entry')) + ' → ' + esc(R.to || T('آخر قيد', 'last entry')) + '</div>';
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13px;line-height:1.9;margin:8px 0"><b>' + T('بتعرض إيه؟ ', 'What it shows: ') + '</b>' + T('النقد دخل منين وخرج فين في الفترة: من التشغيل (الربح بعد تعديل الإهلاك وتغير العملاء والموردين والمخزون)، ومن شراء وبيع الأصول، ومن القروض ورأس المال وجاري الشركاء. وفي الآخر بنقارن الناتج برصيد حسابات النقدية والبنوك في الدفتر.', 'Where cash came from and where it went.') + '</div>';
    if (!R) return h + '<p style="font-size:13px">' + T('حمّل ملف القيود اليومية (أو دفتر الأستاذ) من تبويب القيود، وبعدها تظهر القائمة هنا.', 'Load the journal file first.') + '</p></div>';
    if (R.noCash) return h + '<div style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;border-radius:8px;padding:10px 12px;line-height:1.9"><b>' + T('ما لقيتش حسابات نقدية في القيود.', 'No cash accounts found.') + '</b> ' + T('بدور على حسابات أصول (كود يبدأ بـ 1) اسمها فيه نقد أو صندوق أو خزينة أو بنك. لو حساباتك بأسماء تانية قولّي.', 'Looking for asset accounts named cash/bank.') + '</div></div>';
    const ok = Math.abs(R.diff) < 0.5;
    h += '<div style="margin:8px 0;padding:8px 10px;border-radius:8px;line-height:1.9;font-size:13px;background:' + (ok ? '#e6f4ea' : '#fff3e0') + ';border:1px solid ' + (ok ? '#34a853' : '#ff9800') + '">' + (ok ? '✅ ' + T('القائمة متطابقة مع حركة حسابات النقدية والبنوك في الدفتر: التغير ' + fmt(R.cashMv) + '.', 'Reconciles to the cash accounts movement: ' + fmt(R.cashMv)) : '⚠️ ' + T('فيه فرق ' + fmt(R.diff) + ' بين القائمة (' + fmt(R.calc) + ') وحركة النقدية في الدفتر (' + fmt(R.cashMv) + '). غالبًا بسبب قيود غير متوازنة أو بنود في الفترة من غير الطرف المقابل في الملف المحمّل، أو قيود إقفال سنة.', 'Difference vs ledger: ' + fmt(R.diff))) + '</div>';
    if (R.excludedClose.length || R.excludedOpen.length) h += '<div style="margin:8px 0;padding:8px 10px;border-radius:8px;background:#eef2ff;border:1px solid #818cf8;font-size:13px;line-height:1.9">' + (R.excludedClose.length ? T('استُبعد قيد إقفال نهاية السنة بالجوهر (يصفّر الإيرادات والمصروفات ويرحّل للأرباح المبقاة/حقوق الملكية) من صافي الربح ومن التمويل: ', 'Year-end closing excluded from profit and financing: ') + R.excludedClose.map(x => esc((x.no ? T('قيد ', 'entry ') + x.no + ' · ' : '') + x.date)).join('، ') + '. ' : '') + (R.excludedOpen.length ? T('قيد الرصيد الافتتاحي داخل الفترة عُرض كرصيد أول مدة، وليس تمويلًا ولا حركة تشغيل: ', 'Opening entry shown as opening position, not financing: ') + R.excludedOpen.map(x => esc((x.no ? T('قيد ', 'entry ') + x.no + ' · ' : '') + x.date)).join('، ') + '.' : '') + '</div>';
    h += sec(T('القائمة', 'Statement'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], rows(R)));
    h += sec(T('تسوية مع الدفتر', 'Reconciliation to the ledger'), tbl([T('حساب النقدية / البنك', 'Cash / bank account'), T('حركة الفترة', 'Period movement')], cashRows(R).concat([row(T('إجمالي حركة النقدية في الدفتر', 'Total cash movement'), R.cashMv, 1), row(T('رصيد النقد أول الفترة', 'Opening cash'), R.cashO), row(T('رصيد النقد آخر الفترة (من الدفتر)', 'Closing cash (ledger)'), R.cashC, 1), row(T('الفرق بين القائمة والدفتر', 'Difference'), R.diff)])));
    h += '<div style="font-size:12px;color:#444;line-height:1.8;margin-top:8px"><b>' + T('طريقة التصنيف: ', 'Method: ') + '</b>' + T('النقدية = أصول (كود 1) اسمها نقد/صندوق/خزينة/بنك. الأصول الثابتة = أصول اسمها معدات/سيارات/أثاث/مباني... وتغيرها استثماري. القروض وحقوق الملكية (كود 2 قرض، كود 3) تمويلي. باقي الأصول والالتزامات (عملاء، موردين، مخزون، مقدم، مستحق) تغيرها ضمن التشغيل. الإهلاك مأخوذ من حركة حسابات «مجمع الإهلاك». أرقام الفترة من القيود المحمّلة فقط. راجع التصنيف قبل الاعتماد، ولو حساب اتصنف غلط قولّي اسمه.', 'Classification is by account code and name; review before relying on it.') + '</div>';
    return h + '<div style="font-size:11px;color:#555;margin-top:10px">' + esc('إعداد: أحمد المغازي ومحمد اللواتي') + (CO() ? '<br>' + esc('الشركة: ' + CO()) : '') + '</div></div>';
  }
  const printNow = h => { const r = document.getElementById('printroot'); r.innerHTML = h; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  function view() { return '<div class="card"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><label>' + T('من', 'From') + ' <input type="date" id="cf-from" value="' + esc(ST.from) + '"></label><label>' + T('إلى', 'To') + ' <input type="date" id="cf-to" value="' + esc(ST.to) + '"></label><button class="btn" id="cf-pdf">🖨 PDF / ' + T('طباعة', 'Print') + '</button> <button class="btn" id="cf-xl">⬇ Excel</button></div></div>' + (function () { const R = build(); return R ? '<div class="card">' + maybeBox(R) + '</div>' : ''; })() + '<div class="card" id="cf-body">' + html() + '</div>'; }
  function xl() {
    const R = build(); const wb = XLSX.utils.book_new(); const a = [['قائمة التدفقات النقدية (الطريقة غير المباشرة)'], ['الفترة', (R && R.from) || '', (R && R.to) || '']];
    if (R) { a.push([], ['البند', 'المبلغ']); rows(R).forEach(r => a.push([String(r.c[0]).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'), r.c[1] === '' ? '' : (r.c[1] === '-' ? 0 : null)])); }
    // numeric values: rebuild without formatting
    if (R) { a.length = 2; a.push([], ['البند', 'المبلغ']); const nm = s => String(s).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
      a.push(['أولًا: التشغيل']); a.push(['صافي ربح الفترة', R.ni], ['إهلاك الفترة', R.accdep]); sorted(R.wc).forEach(x => a.push(['تغير في: ' + x[0], r2(x[1])])); a.push(['صافي النقد من التشغيل', R.opT]);
      a.push(['ثانيًا: الاستثمار']); sorted(R.inv).forEach(x => a.push([x[0], r2(x[1])])); a.push(['صافي النقد من الاستثمار', R.invT]);
      a.push(['ثالثًا: التمويل']); sorted(R.fin).forEach(x => a.push([x[0], r2(x[1])])); a.push(['صافي النقد من التمويل', R.finT]);
      a.push(['صافي التغير في النقد', R.calc], ['رصيد النقد أول الفترة', R.cashO], ['رصيد النقد آخر الفترة (محسوب)', r2(R.cashO + R.calc)], [], ['تسوية مع الدفتر'], ['حركة النقدية في الدفتر', R.cashMv], ['رصيد النقد آخر الفترة (الدفتر)', R.cashC], ['الفرق', R.diff]); void nm; }
    a.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (CO()) a.push(['الشركة: ' + CO()]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), 'CashFlow'); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'cashflow.xlsx') : XLSX.writeFile(wb, 'cashflow.xlsx'));
  }
  function bind() {
    const $ = id => document.getElementById(id), rr = () => { if (window.__render) window.__render(); };
    if ($('cf-from')) $('cf-from').onchange = e => { ST.from = e.target.value; rr(); };
    if ($('cf-to')) $('cf-to').onchange = e => { ST.to = e.target.value; rr(); };
    if ($('cf-pdf')) $('cf-pdf').onclick = () => printNow(html());
    if ($('cf-xl')) $('cf-xl').onclick = xl;
    document.querySelectorAll('[data-cn]').forEach(b => b.onclick = () => { const U = nox(); U.push(b.dataset.cn); noxSave(U); rr(); });
    document.querySelectorAll('[data-cx]').forEach(b => b.onclick = () => { const U = ux(); U.push(b.dataset.cx); uxSave(U); rr(); });
    if ($('cf-uxs')) $('cf-uxs').onclick = () => { uxSave(String($('cf-ux').value).split(/\n+/).map(x => x.trim()).filter(Boolean)); rr(); };
  }
  window.__CF = { build, html, bucket, cashRows, entryKinds };
  E.tabs.push(['cfs', '💵 التدفقات النقدية']); E.views.cfs = view; E.binds.cfs = bind;
})();

/* integrity tests + assumptions sheet: local checks on the loaded journal lines. Nothing is sent anywhere. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const r2 = v => Math.round(v * 100) / 100;
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const PREP = 'إعداد: أحمد المغازي ومحمد اللواتي';
  const lines = () => { const S = window.__STMT; if (!S || !S.lines) return null; try { const L = S.lines(); return L && L.length ? L : null; } catch (e) { return null; } };
  const sm = (a, f) => a.slice(0, 6).map(f);
  function tests() {
    const L = lines(); if (!L) return null; const out = [];
    const add = (id, name, why, st, n, sample) => out.push({ id, name, why, st, n, sample: sample || [] });
    const dr = x => +x.dr || 0, cr = x => +x.cr || 0;
    // 1 totals
    const tD = r2(L.reduce((t, l) => t + dr(l), 0)), tC = r2(L.reduce((t, l) => t + cr(l), 0)), dif = r2(tD - tC);
    add(1, T('إجمالي المدين = إجمالي الدائن', 'Total debit = total credit'), T('أي فرق معناه إن في قيود ناقصة أو ملف مقطوع.', 'Any gap means missing entries or a truncated file.'), Math.abs(dif) < 0.005 ? 'pass' : Math.abs(dif) < 1 ? 'warn' : 'fail', Math.abs(dif) < 0.005 ? 0 : 1, [T('المدين ', 'Debit ') + fmt(tD) + T(' | الدائن ', ' | Credit ') + fmt(tC) + T(' | الفرق ', ' | gap ') + fmt(dif)]);
    // 2 unbalanced entries
    const E1 = {}; L.forEach(l => { const e = E1[l.ek] = E1[l.ek] || { no: l.no, date: l.date, d: 0, c: 0 }; e.d += dr(l); e.c += cr(l); });
    const ub = Object.keys(E1).map(k => E1[k]).filter(e => Math.abs(e.d - e.c) > 0.005);
    add(2, T('كل قيد متوازن', 'Every entry balances'), T('القيد لازم يكون مدينه = دائنه.', 'Debit must equal credit in each entry.'), ub.length ? 'fail' : 'pass', ub.length, sm(ub, e => T('قيد ', 'Entry ') + e.no + ' | ' + e.date + T(' | الفرق ', ' | gap ') + fmt(r2(e.d - e.c))));
    // 3 duplicates
    const seen = {}, dup = []; L.forEach(l => { const k = [l.ek, l.code, l.date, r2(dr(l)), r2(cr(l)), l.ds || ''].join('|'); if (seen[k]) dup.push(l); else seen[k] = 1; });
    add(3, T('مفيش سطور مكررة بالكامل', 'No exact duplicate lines'), T('نفس القيد والحساب والمبلغ والبيان مرتين غالبًا تكرار في التصدير. (ممكن يكون حقيقي لو القيد فيه سطرين متشابهين فعلًا.)', 'Same entry, account, amount and text twice usually means an export duplicate.'), dup.length ? 'warn' : 'pass', dup.length, sm(dup, l => T('قيد ', 'Entry ') + l.no + ' | ' + l.code + ' | ' + fmt(dr(l) || cr(l))));
    // 4 lines with both sides or none
    const bad = L.filter(l => (dr(l) && cr(l)) || (!dr(l) && !cr(l)));
    add(4, T('كل سطر له طرف واحد بمبلغ', 'Each line has one side with an amount'), T('سطر فيه مدين ودائن مع بعض أو صفر في الاتنين شكله غلط في الإدخال.', 'A line with both sides or neither looks like a data entry mistake.'), bad.length ? 'warn' : 'pass', bad.length, sm(bad, l => T('قيد ', 'Entry ') + l.no + ' | ' + l.code + ' | ' + fmt(dr(l)) + '/' + fmt(cr(l))));
    // 5 dates
    const today = new Date().toISOString().slice(0, 10), nod = L.filter(l => !l.date), fut = L.filter(l => l.date && l.date > today);
    add(5, T('التواريخ سليمة (مفيش بدون تاريخ أو في المستقبل)', 'Dates are valid'), T('قيد من غير تاريخ أو بتاريخ مستقبلي هيطلع في فترة غلط.', 'Missing or future dates land in the wrong period.'), nod.length || fut.length ? 'warn' : 'pass', nod.length + fut.length, sm(nod.concat(fut), l => T('قيد ', 'Entry ') + l.no + ' | ' + (l.date || T('بدون تاريخ', 'no date'))));
    // 6 account identity
    const noid = L.filter(l => !String(l.code || '').trim() || !String(l.acct || '').trim());
    add(6, T('كل سطر عليه كود واسم حساب', 'Every line has account code and name'), T('سطر من غير كود أو اسم مش هيدخل في أي تقرير صح.', 'Lines without a code or name cannot be reported correctly.'), noid.length ? 'fail' : 'pass', noid.length, sm(noid, l => T('قيد ', 'Entry ') + l.no));
    // 7 same code, different names
    const nm = {}; L.forEach(l => { const c = String(l.code || ''); if (!c) return; (nm[c] = nm[c] || {})[String(l.acct || '')] = 1; });
    const dn = Object.keys(nm).filter(c => Object.keys(nm[c]).length > 1);
    add(7, T('نفس الكود ما عليهوش أكتر من اسم', 'One name per account code'), T('كود واحد بأسماء مختلفة ممكن يخلط حسابين أو يكون تغيير اسم.', 'One code with several names may mix two accounts or be a rename.'), dn.length ? 'warn' : 'pass', dn.length, sm(dn, c => c + ' : ' + Object.keys(nm[c]).slice(0, 3).join(' / ')));
    // 8 abnormal balances
    const B = {}; L.forEach(l => { const k = String(l.code) + ' - ' + l.acct; B[k] = (B[k] || 0) + dr(l) - cr(l); });
    const ab = Object.keys(B).filter(k => { const f = k.charAt(0), v = B[k]; if (Math.abs(v) < 0.5) return false; const c = window.__CF && window.__CF.bucket ? window.__CF.bucket(k.split(' - ')[0], k.split(' - ').slice(1).join(' - ')) : ''; return (f === '1' && v < 0 && !/(^|[\s\-:()\/])(ال)?جاري(?=$|[\s\-:()\/])|شريك/.test(k) && !/مجمع\s*(ال)?(إهلاك|اهلاك)|(إهلاك|اهلاك|استهلاك)\s*(متراكم|مجمع)|accumulated depreciation|allowance for (doubtful|bad)|مخصص (ال)?ديون (الم)?مشكوك/.test(k)) || (f === '2' && v > 0 && !/ضريب[ةه].{0,30}(مدخلات|مستردة|مدينة)|input vat|vat receivable/i.test(k)) || (f === '4' && v > 0); }); // z58: 1502 مجمع إهلاك معدات credit is contra-asset nature, never a reverse-balance warning
    add(8, T('الأرصدة بتتجه الاتجاه الطبيعي', 'Balances in their normal direction'), T('أصل رصيده دائن، أو التزام/إيراد رصيده مدين، يستاهل مراجعة (مثلًا مبالغ مدفوعة زيادة أو قيد معكوس).', 'An asset with a credit balance or a liability/revenue with a debit balance deserves a look.'), ab.length ? 'warn' : 'pass', ab.length, sm(ab, k => k + ' = ' + fmt(r2(B[k]))));
    // 9 cash negative
    const cash = Object.keys(B).filter(k => { const c = k.split(' - ')[0], n = k.split(' - ').slice(1).join(' - '); return window.__CF && window.__CF.bucket && window.__CF.bucket(c, n) === 'cash' && B[k] < -0.5; });
    add(9, T('مفيش بنك أو خزينة رصيدها بالسالب', 'No negative cash or bank'), T('رصيد نقدية سالب مستحيل فعليًا: غالبًا قيد ناقص أو مدخل غلط.', 'A negative cash balance is impossible: usually a missing or wrong entry.'), cash.length ? 'fail' : 'pass', cash.length, sm(cash, k => k + ' = ' + fmt(r2(B[k]))));
    // 10 accounting equation
    const sumF = f => r2(Object.keys(B).filter(k => k.charAt(0) === f).reduce((t, k) => t + B[k], 0));
    const A1 = sumF('1'), L2 = -sumF('2'), E3 = -sumF('3'), rev = -sumF('4'), exp = Object.keys(B).filter(k => /^[5-9]/.test(k)).reduce((t, k) => t + B[k], 0), np = r2(rev - exp), eq = r2(A1 - (L2 + E3 + np));
    add(10, T('الأصول = الالتزامات + الملكية + صافي الربح', 'Assets = liabilities + equity + profit'), T('معادلة الميزانية الأساسية من نفس سطور القيود.', 'The balance sheet equation from the same lines.'), Math.abs(eq) < 0.5 ? 'pass' : 'fail', Math.abs(eq) < 0.5 ? 0 : 1, [T('أصول ', 'Assets ') + fmt(A1) + T(' | التزامات ', ' | liabilities ') + fmt(L2) + T(' | ملكية ', ' | equity ') + fmt(E3) + T(' | صافي الربح ', ' | profit ') + fmt(np) + T(' | الفرق ', ' | gap ') + fmt(eq)]);
    // 11 entry number gaps
    const ns = Object.keys(E1).map(k => E1[k].no).filter(n => /^\d+$/.test(String(n))).map(Number).sort((a, b) => a - b), gaps = []; for (let i = 1; i < ns.length; i++) if (ns[i] - ns[i - 1] > 1) gaps.push(ns[i - 1] + ' → ' + ns[i]);
    add(11, T('أرقام القيود متتالية', 'Entry numbers are consecutive'), T('فجوة في أرقام القيود ممكن تكون قيود محذوفة أو ما اتصدرتش. (لو الملف فترة فقط فالفجوات طبيعية.)', 'Gaps may be deleted or unexported entries.'), gaps.length ? 'warn' : 'pass', gaps.length, sm(gaps, x => x));
    // 12 round-trips: same amount debit and credit on same partner account? skipped; large entries
    const big = Object.keys(E1).map(k => E1[k]).sort((a, b) => b.d - a.d).slice(0, 3);
    add(12, T('أكبر 3 قيود (للاطلاع)', 'Largest 3 entries (info)'), T('بس للتأكد إنها مفهومة ومدعومة بمستند.', 'Just to confirm they are understood and supported.'), 'info', 0, big.map(e => T('قيد ', 'Entry ') + e.no + ' | ' + e.date + ' | ' + fmt(r2(e.d))));
    return { out, n: L.length, ne: Object.keys(E1).length };
  }
  const ICON = { pass: '✅', warn: '⚠️', fail: '❌', info: 'ℹ️' }, COL = { pass: '#e6f4ea', warn: '#fff3e0', fail: '#fee2e2', info: '#eff6ff' };
  function integHtml(forPrint) {
    const R = tests(); let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('اختبارات سلامة البيانات', 'Data integrity tests') + '</h1>';
    if (!R) return h + '<p>' + T('حمّل ملف القيود اليومية الأول.', 'Load the journal file first.') + '</p></div>';
    const c = k => R.out.filter(x => x.st === k).length;
    h += '<div style="font-size:12px;color:#555">' + T('سطور: ', 'Lines: ') + R.n + ' | ' + T('قيود: ', 'Entries: ') + R.ne + '</div><div style="margin:8px 0;font-size:13px">✅ ' + c('pass') + ' &nbsp; ⚠️ ' + c('warn') + ' &nbsp; ❌ ' + c('fail') + '</div>';
    R.out.forEach(x => { h += '<div style="margin:6px 0;padding:8px 10px;border-radius:8px;background:' + COL[x.st] + ';line-height:1.8;font-size:13px"><b>' + ICON[x.st] + ' ' + x.id + '. ' + esc(x.name) + (x.n ? ' (' + x.n + ')' : '') + '</b><br><span style="font-size:12px;color:#444">' + esc(x.why) + '</span>' + (x.sample.length && x.st !== 'pass' ? '<div style="font-size:12px;margin-top:3px">' + x.sample.map(esc).join('<br>') + '</div>' : '') + '</div>'; });
    return h + '<div style="font-size:11px;color:#555;margin-top:10px">' + esc(PREP) + (CO() ? '<br>' + esc('الشركة: ' + CO()) : '') + '</div></div>';
  }
  // ---- assumptions sheet
  function assum() {
    const L = lines(), ls = (() => { try { return String(localStorage.getItem('rh_cashx') || '').split(/\n+/).filter(Boolean); } catch (e) { return []; } })(), no = (() => { try { return String(localStorage.getItem('rh_cashno') || '').split(/\n+/).filter(Boolean); } catch (e) { return []; } })(), ST = window.__STMTST || {}, cf = window.__CFS || {};
    const dates = L ? L.map(l => l.date).filter(Boolean).sort() : [];
    return [
      [T('البيانات', 'Data'), T('سطور القيود المحمّلة: ', 'Journal lines loaded: ') + (L ? L.length : 0) + (dates.length ? T(' | من ', ' | from ') + dates[0] + T(' إلى ', ' to ') + dates[dates.length - 1] : '')],
      [T('الفترة', 'Period'), T('الفترة الافتراضية واحدة لكل تقارير القيود (من الإعدادات: كل البيانات أو السنة الحالية أو الماضية)، وتغيير الفترة في التقرير الشامل/المصروفات بيحدّث التدفقات النقدية وجسر الخسارة وكشوف العملاء والموردين لنفس الفترة. لو الفلتر فاضي بيشمل كل القيود المحمّلة. التدفقات النقدية حاليًا: ', 'One default period for all journal reports (from Settings); changing it in the comprehensive/expenses report updates cash flow, loss bridge and statements to the same period. Empty filter means all loaded entries. Cash flow now: ') + (cf.from || '-') + ' → ' + (cf.to || '-')],
      [T('تصنيف الحسابات', 'Account classes'), T('بالرقم الأول من الكود: 1 أصول، 2 التزامات، 3 حقوق ملكية، 4 إيرادات، 5 وما بعده مصروفات. لو فيه سطور بدون تصنيف معتمد من دليل الحسابات، التقارير بتتحسب من الكود مع تنبيه تصنيف واضح أعلى التقرير (مش بتتوقف)، والتصنيف المعتمد لو موجود ومتعارض مع الكود بيوقف التقرير الشامل لحد المراجعة. العملاء والموردين بيتحددوا من الدليل المحاسبي (الأب والابن) لو الدليل محمّل، وإلا الأكواد ', 'By first digit: 1 assets, 2 liabilities, 3 equity, 4 revenue, 5+ expenses. Lines without verified chart classification are calculated from the code with a clear classification warning on the report (not blocked); a verified classification that conflicts with the code blocks the comprehensive report pending review. Customers/suppliers from chart hierarchy if loaded; otherwise prefixes ') + (ST.pc || '1204') + ' / ' + (ST.ps || '2211')],
      [T('النقدية والبنوك', 'Cash and banks'), T('أصل (كود 1) اسمه فيه نقد/صندوق/خزينة/بنك أو اسم بنك معروف، أو تحت أب بنك/نقد في الدليل، أو اسم منصة/محفظة (يتحسب تلقائيًا ويتعرض للمراجعة). قائمة الإضافة اليدوية: ', 'Asset accounts named cash/bank, a known bank, under a bank/cash parent, or a platform/wallet name (auto, shown for review). Manual list: ') + (ls.length ? ls.join('، ') : T('فاضية', 'empty')) + T(' | المستبعد: ', ' | excluded: ') + (no.length ? no.join('، ') : T('مفيش', 'none'))],
      [T('جاري الشركاء', 'Partner accounts'), T('"فعلي" = قيد فيه طرف نقدية/بنك. القيد من غير طرف نقدي (ترحيل، إقفال، مصروف دفعه الشريك) بيتعرض في عمود منفصل. الرصيد الختامي بيشمل الكل. نفس الشريك لو الاسم اتكتب بطريقتين، بتدمجهم أنت يدويًا لو لزم.', 'Actual = entry with a cash/bank leg; non-cash entries shown separately; closing includes all.')],
      [T('الإهلاك', 'Depreciation'), T('قسط ثابت، شهر الشراء بيتحسب كامل، قيمة الخردة صفر. الأعمار الافتراضية حسب فئة الأصل (قابلة للتعديل): سيارات وهواتف 5 سنين، أجهزة حاسب وطابعات 4 سنين، معدات وآلات وأثاث وتجهيزات 10 سنين، مباني 33 سنة، أراضي وأعمال تحت التنفيذ لا تُهلك. نفس الأعمار في جدول الإهلاك وفي جدول الأصول الثابتة بتبويب المحاسبة (النسبة = 100 ÷ العمر). ربط القيد بالأصل بالاسم/حساب المصروف، مش بتوزيع على الفترات.', 'Straight-line, purchase month in full, residual 0. Default lives by class (editable): cars/phones 5y, computers/printers 4y, equipment/furniture 10y, buildings 33y, land/WIP not depreciated. Same lives in the depreciation schedule and the accounting fixed-asset table.')],
      [T('التدفقات النقدية', 'Cash flow'), T('قائمة متاحة في تبويبها بالطريقة غير المباشرة: صافي الربح + الإهلاك ± تغير رأس المال العامل (عملاء وموردين ومخزون وضريبة ومقدم ومستحق)، والاستثمار (شراء وبيع الأصول الثابتة)، والتمويل (قروض وحقوق ملكية وجاري الشركاء)، ثم مطابقة الناتج مع حركة حسابات النقدية والبنوك في الدفتر وعرض الفرق. قيد إقفال نهاية السنة بالجوهر (يصفّر الإيرادات والمصروفات ويرحّل للأرباح المبقاة) مستبعد من الربح والتمويل، وقيد الرصيد الافتتاحي رصيد أول مدة لا تمويل. التصنيف بالكود واسم الحساب، والقيود غير النقدية (شراء أصل بتمويل مباشر مثلًا) قد تُصنف تقديريًا فراجعها.', 'Available in its tab, indirect method: net profit + depreciation +/- working capital, investing (fixed assets), financing (loans/equity/partners), reconciled to cash/bank ledger movement with the difference shown. Classification by code and account name; non-cash entries may be estimated.')],
      [T('التسامح في المطابقة', 'Tolerance'), T('فرق أقل من 0.5 ريال بيتعتبر مطابق في اختبارات التدفقات والترحيل. فرق ميزان المراجعة الصغير (زي 0.04) بيتعرض ولا بيتخفى.', 'Differences under 0.5 are treated as matching; small trial balance gaps are displayed, not hidden.')],
      [T('العملة', 'Currency'), T('كل الأرقام زي ما هي في الملف (الريال). مفيش تحويل عملة.', 'Amounts as in the file; no currency conversion.')],
      [T('ما تفعله الأداة', 'What the tool does'), T('بتقرا وتحلل وتعرض بس. مفيش تعديل في برنامج المحاسبة. الكتابة في برنامج تاني بتتم فقط بتأكيدك الصريح.', 'Reads and analyses only; writes elsewhere only with your explicit confirmation.')],
      [T('حدود', 'Limits'), T('الأداة بتحلل اللي في الملف المحمّل. لو الملف ناقص (فترة، أرصدة افتتاحية) التقارير هتتأثر. الذكاء الاصطناعي مقفول إلا لو شغّلته.', 'Results depend on the loaded file; AI is off unless enabled.')]
    ];
  }
  function assumHtml() { let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('ورقة الافتراضات', 'Assumptions sheet') + '</h1><div style="font-size:12px;color:#555;margin-bottom:8px">' + T('القواعد والافتراضات اللي بنيت عليها الأرقام في التقارير.', 'The rules and assumptions behind the figures.') + '</div><table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.8">'; assum().forEach(r => { h += '<tr><td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f1f5f9;width:22%;vertical-align:top"><b>' + esc(r[0]) + '</b></td><td style="border:1px solid #cbd5e1;padding:6px 8px">' + esc(r[1]) + '</td></tr>'; }); return h + '</table><div style="font-size:11px;color:#555;margin-top:10px">' + esc(PREP) + (CO() ? '<br>' + esc('الشركة: ' + CO()) : '') + '</div></div>'; }
  const printNow = h => { const r = document.getElementById('printroot'); r.innerHTML = h; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  function save(aoa, sheet, file) { const wb = XLSX.utils.book_new(); aoa.push([], [PREP]); if (CO()) aoa.push(['الشركة: ' + CO()]); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheet); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ' }; (window.__xlsave ? window.__xlsave(wb, file) : XLSX.writeFile(wb, file)); }
  const bar = p => '<div class="card"><button class="btn" id="' + p + '-pdf">🖨 PDF / ' + T('طباعة', 'Print') + '</button> <button class="btn" id="' + p + '-xl">⬇ Excel</button></div>';
  function viewI() { return bar('ig') + '<div class="card">' + integHtml() + '</div>'; }
  function bindI() { const $ = id => document.getElementById(id); if ($('ig-pdf')) $('ig-pdf').onclick = () => printNow(integHtml(true)); if ($('ig-xl')) $('ig-xl').onclick = () => { const R = tests(); if (!R) return; const a = [['اختبارات سلامة البيانات'], ['#', 'الاختبار', 'النتيجة', 'العدد', 'الشرح', 'أمثلة']]; R.out.forEach(x => a.push([x.id, x.name, x.st === 'pass' ? 'سليم' : x.st === 'warn' ? 'تنبيه' : x.st === 'fail' ? 'خطأ' : 'معلومة', x.n, x.why, x.sample.join(' || ')])); save(a, 'Integrity', 'integrity-tests.xlsx'); }; }
  function viewA() { return bar('as') + '<div class="card">' + assumHtml() + '</div>'; }
  function bindA() { const $ = id => document.getElementById(id); if ($('as-pdf')) $('as-pdf').onclick = () => printNow(assumHtml()); if ($('as-xl')) $('as-xl').onclick = () => { const a = [['ورقة الافتراضات'], ['البند', 'الافتراض']]; assum().forEach(r => a.push(r)); save(a, 'Assumptions', 'assumptions.xlsx'); }; }
  window.__INTEG = { tests, assum };
  E.tabs.push(['integ', '🧪 اختبارات السلامة']); E.views.integ = viewI; E.binds.integ = bindI;
  E.tabs.push(['assum', '📋 ورقة الافتراضات']); E.views.assum = viewA; E.binds.assum = bindA;
})();

// ---- loss bridge (general structure; classification: sign/behavior first, name keywords second, user-fixed list remembered)
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const r2 = v => Math.round(v * 100) / 100;
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const PREP = 'إعداد: أحمد المغازي ومحمد اللواتي';
  const lines = () => { const S = window.__STMT; if (!S || !S.lines) return null; try { const L = S.lines(); return L && L.length ? L : null; } catch (e) { return null; } };
  const LB = { from: '', to: '', ref: '', open: {} }; if (window.__RHDEFPERIOD) window.__RHDEFPERIOD(LB);
  const GR = [['cogs', 'تكلفة مباشرة', 'Direct cost'], ['opex', 'مصروفات تشغيلية (نقدية)', 'Operating expenses (cash)'], ['dep', 'الإهلاك (غير نقدي)', 'Depreciation (non-cash)'], ['prov', 'مخصصات وبنود غير نقدية أخرى', 'Provisions and other non-cash'], ['oinc', 'إيرادات أخرى وعكوس مصروفات', 'Other income and expense reversals']];
  const RE = { dep: /إهلاك|اهلاك|استهلاك|depreciat|amortiz/i, prov: /مخصص|ديون معدومة|ديون مشكوك|شطب|انخفاض قيمة|provision|bad debt|impair|write.?off/i, cogs: /تكلفة (المبيعات|البضاعة|البضائع|المشاريع|المشروع|التشغيل|الإنتاج)|مشتريات|مقاول(ين)? (من )?الباطن|مواد خام|cost of (sales|goods|revenue)|cogs|direct cost/i };
  const getMap = () => { try { return JSON.parse(localStorage.getItem(coKey('rh_lbmap')) || '{}'); } catch (e) { return {}; } };
  const setMap = m => { try { localStorage.setItem(coKey('rh_lbmap'), JSON.stringify(m)); } catch (e) { } };
  function calc() {
    const L0 = lines(); if (!L0) return null; const map = getMap();
    const EK = window.__RHENTRYKINDS ? window.__RHENTRYKINDS(L0) : { kinds: {}, key: l => l.ek };
    const excludedClose = [], excludedOpen = [];
    const L = L0.filter(l => (!LB.from || (l.date && l.date >= LB.from)) && (!LB.to || (l.date && l.date <= LB.to))).filter(l => { const kd = EK.kinds[EK.key(l)]; if (kd === 'close' || kd === 'open') { const arr = kd === 'close' ? excludedClose : excludedOpen; if (!arr.some(x => x.key === EK.key(l))) arr.push({ key: EK.key(l), no: l.no || '', date: l.date }); return false; } return true; });
    const acc = {}; L.forEach(l => { const c = String(l.code || ''); if (!/^[4-9]/.test(c)) return; const k = c + ' - ' + (l.acct || ''); const a = acc[k] = acc[k] || { k, code: c, name: l.acct || '', dr: 0, cr: 0, n: 0, ls: [] }; a.dr += +l.dr || 0; a.cr += +l.cr || 0; a.n++; a.ls.push(l); });
    const rev = [], grp = { cogs: [], opex: [], dep: [], prov: [], oinc: [] }, unsure = [];
    Object.keys(acc).forEach(k => { const a = acc[k]; a.net = r2(a.cr - a.dr); // + = income, - = expense
      if (/^4/.test(a.code)) { rev.push(a); return; }
      let g = null, why = '';
      if (map[a.code]) { g = map[a.code]; why = 'user'; }
      else if (a.net > 0.005) { g = 'oinc'; why = 'sign'; }
      else if (RE.dep.test(a.name)) { g = 'dep'; why = 'name'; }
      else if (RE.prov.test(a.name)) { g = 'prov'; why = 'name'; }
      else if (RE.cogs.test(a.name)) { g = 'cogs'; why = 'name'; }
      else { g = 'opex'; why = 'default'; }
      a.g = g; a.why = why; grp[g].push(a); if (why === 'default') unsure.push(a); });
    const sum = (arr, f) => r2(arr.reduce((t, a) => t + f(a), 0));
    const R = sum(rev, a => a.net), G = {}; Object.keys(grp).forEach(g => { G[g] = sum(grp[g], a => g === 'oinc' ? a.net : -a.net); });
    // G: positive = amount of expense (cost) for expense groups, positive = income for 'oinc'... keep sign: expense groups as cost amount, oinc as income amount
    const cost = {}; ['cogs', 'opex', 'dep', 'prov'].forEach(g => { cost[g] = sum(grp[g], a => -a.net); });
    const oinc = sum(grp.oinc, a => a.net);
    const gross = r2(R - cost.cogs), opProfit = r2(gross - cost.opex), preNC = r2(opProfit + oinc), net = r2(preNC - cost.dep - cost.prov);
    const tot = r2(L.reduce((t, l) => /^4/.test(String(l.code || '')) ? t + ((+l.cr || 0) - (+l.dr || 0)) : /^[5-9]/.test(String(l.code || '')) ? t - ((+l.dr || 0) - (+l.cr || 0)) : t, 0));
    return { R, rev, grp, cost, oinc, gross, opProfit, preNC, net, tot, tie: Math.abs(net - tot) < 0.005, unsure, nl: L.length, nonCash: r2(cost.dep + cost.prov), excludedClose, excludedOpen };
  }

  function analysisHtml(C) {
    const L0 = lines() || [];
    const inP = l => (!LB.from || (l.date && l.date >= LB.from)) && (!LB.to || (l.date && l.date <= LB.to));
    const netOf = ls => r2(ls.reduce((t,l)=>{const c=String(l.code||'');return /^4/.test(c)?t+((+l.cr||0)-(+l.dr||0)):/^[5-9]/.test(c)?t-((+l.dr||0)-(+l.cr||0)):t;},0));
    const cur = L0.filter(inP);
    // previous period: equal length before LB.from, else prior 12 months before max date
    let prev=[], prevLab='';
    const dates=cur.map(l=>l.date).filter(Boolean).sort();
    if (dates.length){ const end=new Date((LB.to||dates[dates.length-1])+'T00:00:00'), start=new Date((LB.from||dates[0])+'T00:00:00');
      const len=Math.max(1,Math.round((end-start)/864e5)+1); const pEnd=new Date(start-864e5), pStart=new Date(pEnd-(len-1)*864e5);
      const iso=d=>d.toISOString().slice(0,10); prev=L0.filter(l=>l.date&&l.date>=iso(pStart)&&l.date<=iso(pEnd)); prevLab=iso(pStart)+' → '+iso(pEnd); }
    const prevNet=netOf(prev), delta=r2(C.net-prevNet);
    const byAcc=ls=>{const m={};ls.forEach(l=>{const c=String(l.code||'');if(!/^[4-9]/.test(c))return;const k=c+' - '+(l.acct||'');m[k]=(m[k]||0)+(/^4/.test(c)?(+l.cr||0)-(+l.dr||0):-((+l.dr||0)-(+l.cr||0)));});return m;};
    const ca=byAcc(cur), pa=byAcc(prev);
    const drivers=Object.keys({...ca,...pa}).map(k=>({k,cur:r2(ca[k]||0),prev:r2(pa[k]||0),d:r2((ca[k]||0)-(pa[k]||0))})).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,7);
    const byCc={}; cur.forEach(l=>{const c=String(l.code||'');if(!/^[4-9]/.test(c))return;const k=(l.cc||'بدون مركز/مشروع').trim()||'بدون مركز/مشروع';byCc[k]=byCc[k]||{rev:0,cost:0};if(/^4/.test(c))byCc[k].rev+=(+l.cr||0)-(+l.dr||0);else byCc[k].cost+=(+l.dr||0)-(+l.cr||0);});
    const ccs=Object.keys(byCc).map(k=>({k,rev:r2(byCc[k].rev),cost:r2(byCc[k].cost),net:r2(byCc[k].rev-byCc[k].cost)})).sort((a,b)=>a.net-b.net);
    const byM={}; cur.forEach(l=>{const c=String(l.code||'');if(!/^[4-9]/.test(c)||!l.date)return;const k=l.date.slice(0,7);byM[k]=(byM[k]||0)+(/^4/.test(c)?(+l.cr||0)-(+l.dr||0):-((+l.dr||0)-(+l.cr||0)));});
    const months=Object.keys(byM).sort().map(k=>({k,net:r2(byM[k])}));
    const worstM=months.slice().sort((a,b)=>a.net-b.net)[0], bestM=months.slice().sort((a,b)=>b.net-a.net)[0];
    const gm=C.R?r2(C.gross/C.R*100):0, ox=C.R?r2(C.cost.opex/C.R*100):0;
    const tbl=(head,rows)=>'<div style="overflow:auto;max-width:100%"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr>'+head.map(x=>'<th style="background:#14285a;color:#fff;padding:6px;text-align:start">'+x+'</th>').join('')+'</tr></thead><tbody>'+(Array.isArray(rows)?rows.join(''):rows)+'</tbody></table></div>';
    let h='<h2 style="color:#14285a;margin:16px 0 6px">التحليل اللي يوصل لنتيجة — مش قائمة دخل مصغرة</h2>';
    h+='<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px;line-height:2"><b>خلاصة القرار:</b> '+
      (C.net<0?'النتيجة خسارة '+fmt(-C.net)+'. ':'النتيجة ربح '+fmt(C.net)+'. ')+
      'مجمل الربح '+sg(C.gross)+' ('+gm+'% من الإيرادات)، والمصروفات التشغيلية '+fmt(C.cost.opex)+' ('+ox+'% من الإيرادات). '+
      (C.gross<0?'المشكلة من التكلفة المباشرة نفسها: البيع بيخسر قبل المصروفات، راجع التسعير وتكلفة المشاريع أولًا. ':C.opProfit<0?'المجمل موجب لكن المصروفات التشغيلية بتاكله: راجع أكبر بنود التشغيل تحت. ':'التشغيل موجب، والفرق بييجي من البنود غير النقدية/الأخرى. ')+
      (prev.length?'مقارنة بالفترة السابقة ('+esc(prevLab)+'): النتيجة اتغيرت '+sg(delta)+' (من '+sg(prevNet)+' إلى '+sg(C.net)+'). أكبر أسباب التغير في الجدول تحت. ':'مفيش فترة سابقة في البيانات المحملة للمقارنة — حمّل فترة أطول عشان المقارنة تظهر. ')+
      (worstM?'أضعف شهر '+worstM.k+' ('+sg(worstM.net)+') وأفضل شهر '+bestM.k+' ('+sg(bestM.net)+'). ':'')+
      (ccs.length&&ccs[0].net<0?'أكتر مشروع/مركز خسران: '+esc(ccs[0].k)+' ('+sg(ccs[0].net)+'). ':'')+
      '</div>';
    h+='<h3>أكبر أسباب تغير النتيجة عن الفترة السابقة — حساب حساب</h3>'+(prev.length?tbl(['الحساب','الفترة الحالية','الفترة السابقة','التغير (أثره على النتيجة)'],
      drivers.map(d=>'<tr><td style="padding:5px">'+esc(d.k)+'</td><td dir="ltr" style="padding:5px">'+sg(d.cur)+'</td><td dir="ltr" style="padding:5px">'+sg(d.prev)+'</td><td dir="ltr" style="padding:5px;color:'+(d.d<0?'#b91c1c':'#15803d')+'"><b>'+sg(d.d)+'</b></td></tr>').join(''))
      :'<p>لا فترة سابقة محملة.</p>');
    h+='<h3>كل بند بيتفكك: مشاريع/مراكز تكلفة</h3>'+tbl(['المشروع/المركز','إيرادات','تكاليف ومصروفات','الصافي'],
      ccs.slice(0,15).map(x=>'<tr><td style="padding:5px">'+esc(x.k)+'</td><td dir="ltr" style="padding:5px">'+fmt(x.rev)+'</td><td dir="ltr" style="padding:5px">'+fmt(x.cost)+'</td><td dir="ltr" style="padding:5px;color:'+(x.net<0?'#b91c1c':'#15803d')+'"><b>'+sg(x.net)+'</b></td></tr>').join(''));
    h+='<h3>النتيجة شهر شهر</h3>'+tbl(['الشهر','صافي النتيجة'],months.map(m=>'<tr><td style="padding:5px">'+m.k+'</td><td dir="ltr" style="padding:5px;color:'+(m.net<0?'#b91c1c':'#15803d')+'"><b>'+sg(m.net)+'</b></td></tr>').join(''));
    h+='<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px;line-height:2;margin-top:10px"><b>اللي ناقص/محتاج تأكيد صراحة:</b> '+
      'الإهلاك المسجل في الفترة '+fmt(C.cost.dep)+' بس — لو عندك أصول ثابتة أكبر من كده فالإهلاك ناقص تسجيل ومحتاج سجل أصول بأعمارها، والأداة ما تخترعش إهلاك. '+
      'حسابات بلا دليل تصنيف: '+C.unsure.length+' حساب اتصنفت تشغيلي افتراضيًا (قائمتها تحت، غيّر أي حساب مرة والأداة تفتكره). '+
      (C.tie?'الجسر بيطابق مجموع الحسابات، فالفرق عن أي تقرير خارجي سببه فترة أو ملف أو تصنيف، مش حساب الجسر.':'فيه فرق داخل الجسر نفسه عن مجموع الحسابات — راجع التصنيف.')+
      '</div>';
    return h; }

  // z138: سبب الخسارة أول ما يظهر، بالأرقام، أو صراحة إن البيانات لا تسمح بسبب مؤكد
  function causeHtml(C) {
    const pct = v => C.R ? (v / C.R * 100).toFixed(1) + '%' : '—';
    if (C.net >= -0.005) return '<div style="background:#e6f4ea;border:2px solid #16a34a;border-radius:10px;padding:12px;line-height:2;margin:10px 0"><b>سبب النتيجة أولًا:</b> مفيش خسارة في الفترة دي — النتيجة ربح ' + fmt(C.net) + ' من إيرادات ' + fmt(C.R) + '، بعد تكلفة مباشرة ' + fmt(C.cost.cogs) + ' (' + pct(C.cost.cogs) + ') ومصروفات تشغيلية ' + fmt(C.cost.opex) + ' (' + pct(C.cost.opex) + ').</div>';
    const groups = [['التكلفة المباشرة', C.cost.cogs, 'cogs'], ['المصروفات التشغيلية', C.cost.opex, 'opex'],
      ['الإهلاك', C.cost.dep, 'dep'], ['المخصصات/غير النقدي', C.cost.prov, 'prov']].sort((a, b) => b[1] - a[1]);
    const top = groups[0], topAcc = (C.grp[top[2]] || []).slice().sort((a, b) => a.net - b.net).slice(0, 3);
    const unsureAmt = C.unsure.reduce((t, a) => t + Math.abs(a.net), 0);
    const expTot = C.cost.cogs + C.cost.opex + C.cost.dep + C.cost.prov;
    const uncertain = !C.tie || (expTot && unsureAmt / expTot > 0.2);
    let h = '<div style="background:#fef2f2;border:2px solid #dc2626;border-radius:10px;padding:12px;line-height:2;margin:10px 0">' +
      '<b style="font-size:16px">سبب الخسارة أولًا:</b> الخسارة ' + fmt(-C.net) + ' لأن الإيرادات ' + fmt(C.R) +
      ' ما غطتش المصروفات ' + fmt(expTot) + (C.oinc ? ' رغم إيرادات أخرى ' + fmt(C.oinc) : '') + '. ' +
      (C.gross < 0 ? 'السبب الأول من فوق: التكلفة المباشرة ' + fmt(C.cost.cogs) + ' (' + pct(C.cost.cogs) + ' من الإيرادات) أكبر من الإيرادات نفسها، فمجمل الربح سالب ' + sg(C.gross) + ' قبل أي مصروف تشغيل — المشكلة تسعير/تكلفة مش مصروفات. '
        : C.opProfit < 0 ? 'مجمل الربح موجب ' + fmt(C.gross) + ' (' + pct(C.gross) + ')، لكن المصروفات التشغيلية ' + fmt(C.cost.opex) + ' (' + pct(C.cost.opex) + ' من الإيرادات) أكبر منه، فالخسارة من التشغيل. '
        : 'التشغيل موجب ' + fmt(C.opProfit) + '، والخسارة جت من بنود غير نقدية/أخرى: إهلاك ' + fmt(C.cost.dep) + ' ومخصصات ' + fmt(C.cost.prov) + '. ') +
      'أكبر بند مصروف: ' + top[0] + ' ' + fmt(top[1]) + ' (' + pct(top[1]) + ' من الإيرادات)' +
      (topAcc.length ? '، وأكبر حساباته: ' + topAcc.map(a => esc(a.k) + ' ' + fmt(-a.net)).join('، ') : '') + '.';
    if (uncertain) h += '<br><b>بصراحة:</b> البيانات لا تسمح بسبب مؤكد نهائي لسه — ' +
      (!C.tie ? 'الجسر لا يطابق مجموع الحسابات. ' : '') +
      (expTot && unsureAmt / expTot > 0.2 ? C.unsure.length + ' حساب بلا دليل تصنيف بمبلغ ' + fmt(unsureAmt) + ' اتصنفت تشغيلي افتراضيًا، فتوزيع السبب بين التكلفة والتشغيل ممكن يتغير بعد تصنيفها. ' : '') +
      'السبب فوق هو الأقرب من الأرقام المحملة، مش حكم نهائي.';
    return h + '</div>'; }
  const sg = v => v < -0.005 ? '-' + fmt(-v) : fmt(v);
  function rowsOf(C) {
    const row = (lab, v, key, bold) => ({ lab, v, key, bold });
    return [row(T('الإيرادات', 'Revenue'), C.R, 'rev', 1), row(T('(-) تكلفة مباشرة', '(-) Direct cost'), -C.cost.cogs, 'cogs'), row(T('= مجمل الربح', '= Gross profit'), C.gross, '', 1), row(T('(-) مصروفات تشغيلية نقدية', '(-) Operating expenses (cash)'), -C.cost.opex, 'opex'),
      row(T('= الربح التشغيلي', '= Operating profit'), C.opProfit, '', 1), row(T('(+) إيرادات أخرى وعكوس مصروفات', '(+) Other income and reversals'), C.oinc, 'oinc'), row(T('= النتيجة قبل البنود غير النقدية', '= Result before non-cash items'), C.preNC, '', 1),
      row(T('(-) الإهلاك', '(-) Depreciation'), -C.cost.dep, 'dep'), row(T('(-) مخصصات وبنود غير نقدية أخرى', '(-) Provisions and other non-cash'), -C.cost.prov, 'prov'), row(T('= صافي النتيجة (ربح / خسارة)', '= Net result (profit / loss)'), C.net, '', 1)];
  }
  function accs(C, key) { return key === 'rev' ? C.rev : C.grp[key] || []; }
  function html(forPrint) {
    const C = calc(); let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('جسر الخسارة: من الإيرادات إلى صافي النتيجة', 'Loss bridge: revenue to net result') + '</h1>';
    if (!C) return h + '<p>' + T('حمّل ملف القيود اليومية الأول.', 'Load the journal file first.') + '</p></div>';
    h += '<div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(LB.from || T('من البداية', 'start')) + ' → ' + esc(LB.to || T('للنهاية', 'end')) + ' | ' + T('سطور: ', 'Lines: ') + C.nl + '</div>';
    h += causeHtml(C);
    if (C.excludedClose.length || C.excludedOpen.length) h += '<div style="margin:8px 0;padding:8px 10px;border-radius:8px;background:#eef2ff;border:1px solid #818cf8;font-size:13px;line-height:1.9">' + (C.excludedClose.length ? T('النتيجة قبل قيد إقفال نهاية السنة (مستبعد بالجوهر: يصفّر الإيرادات والمصروفات ويرحّل للأرباح المبقاة): ', 'Result is pre-closing (closing excluded by substance): ') + C.excludedClose.map(x => esc((x.no ? T('قيد ', 'entry ') + x.no + ' · ' : '') + x.date)).join('، ') + '. ' : '') + (C.excludedOpen.length ? T('قيد الرصيد الافتتاحي ليس إيرادًا ولا مصروفًا فاستُبعد: ', 'Opening entry excluded: ') + C.excludedOpen.map(x => esc((x.no ? T('قيد ', 'entry ') + x.no + ' · ' : '') + x.date)).join('، ') + '.' : '') + '</div>';
    h += '<table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13.5px">';
    rowsOf(C).forEach(r => { const col = r.v < -0.005 ? '#b91c1c' : '#14285a'; const can = !forPrint && r.key; h += '<tr style="border-bottom:1px solid #e5e7eb;' + (r.bold ? 'background:#f1f5f9;font-weight:700' : '') + '"><td style="padding:6px 8px">' + esc(r.lab) + (can ? ' <small style="color:#64748b">▾</small>' : '') + '</td><td style="padding:6px 8px;text-align:left;direction:ltr;color:' + col + '">' + (can ? '<a href="#" data-lbk="' + r.key + '" style="color:' + col + ';text-decoration:underline">' + sg(r.v) + '</a>' : sg(r.v)) + '</td></tr>';
      if (!forPrint && r.key && LB.open[r.key]) { h += '<tr><td colspan="2" style="padding:4px 14px;background:#fafafa"><div style="max-height:260px;overflow:auto;font-size:12px">' + accs(C, r.key).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).map(a => '<div style="display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed #e5e7eb"><a href="#" data-lba="' + esc(a.k) + '">' + esc(a.k) + ' (' + a.n + ')</a><span dir="ltr">' + sg(a.net) + '</span></div>' + (LB.open['a|' + a.k] ? '<div style="font-size:11px;color:#444;padding:2px 10px">' + a.ls.slice().sort((x, y) => Math.abs((+y.dr || 0) - (+y.cr || 0)) - Math.abs((+x.dr || 0) - (+x.cr || 0))).slice(0, 12).map(l => esc(T('قيد ', 'Entry ') + (l.no || '') + ' | ' + (l.date || '') + ' | ' + (l.ds || '') + ' | ') + sg(r2((+l.cr || 0) - (+l.dr || 0)))).join('<br>') + '</div>' : '')).join('') + '</div></td></tr>'; } });
    h += '</table>';
    h += '<div style="margin-top:8px;font-size:13px;line-height:1.9">' + T('منها بنود غير نقدية (إهلاك ومخصصات): ', 'Non-cash items (depreciation, provisions): ') + '<b>' + fmt(C.nonCash) + '</b> | ' + T('النتيجة قبل البنود غير النقدية: ', 'Result before non-cash: ') + '<b dir="ltr">' + sg(C.preNC) + '</b></div>';
    h += '<div style="margin-top:6px;padding:8px;border-radius:8px;background:' + (C.tie ? '#e6f4ea' : '#fee2e2') + ';font-size:13px">' + (C.tie ? '✅ ' + T('المجموع بيطابق مجموع حسابات الإيراد والمصروف مباشرة من القيود (', 'Matches revenue minus expense accounts directly from the entries (') + sg(C.tot) + ')' : '❌ ' + T('فرق بين الجسر (' + sg(C.net) + ') ومجموع الحسابات (' + sg(C.tot) + ')', 'Bridge differs from account totals')) + '</div>';
    if (LB.ref !== '') { const rf = parseFloat(String(LB.ref).replace(/,/g, '')); if (!isNaN(rf)) { const d = r2(C.net - rf); h += '<div style="margin-top:6px;padding:8px;border-radius:8px;background:' + (Math.abs(d) < 0.5 ? '#e6f4ea' : '#fff3e0') + ';font-size:13px">' + T('الرقم المرجعي اللي كتبته: ', 'Reference you entered: ') + '<b dir="ltr">' + sg(rf) + '</b> | ' + T('الفرق عن صافي الجسر: ', 'Difference from bridge: ') + '<b dir="ltr">' + sg(d) + '</b>' + (Math.abs(d) < 0.5 ? ' ✅' : ' ⚠️ ' + T('يعني الفترة أو الملف أو التصنيف مختلف عن تقريرك.', 'the period, file or classification differs from your report.')) + '</div>'; } }
    if (!forPrint && C.unsure.length) h += '<details style="margin-top:10px" ' + (LB.open.uns ? 'open' : '') + '><summary data-lbu="1" style="cursor:pointer;font-weight:700">' + T('حسابات صنّفتها تلقائيًا كمصروف تشغيلي بدون دليل (' + C.unsure.length + '): غيّر تصنيف أي حساب مرة واحدة والأداة تفتكره', 'Accounts defaulted to operating expense (' + C.unsure.length + '): change once, remembered') + '</summary><div style="max-height:240px;overflow:auto;font-size:12px">' + C.unsure.sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, 80).map(a => '<div style="display:flex;justify-content:space-between;gap:8px;margin:2px 0"><span>' + esc(a.k) + ' | ' + sg(a.net) + '</span><select data-lbs="' + esc(a.code) + '">' + GR.map(g => '<option value="' + g[0] + '"' + (g[0] === 'opex' ? ' selected' : '') + '>' + T(g[1], g[2]) + '</option>').join('') + '</select></div>').join('') + '</div></details>';
    h += analysisHtml(C); return h + '<div style="font-size:11px;color:#555;margin-top:10px">' + esc(PREP) + (CO() ? '<br>' + esc('الشركة: ' + CO()) : '') + '</div></div>';
  }
  const printNow = h => { const r = document.getElementById('printroot'); r.innerHTML = h; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  function save(aoa, sheet2, aoa2) { const wb = XLSX.utils.book_new(); aoa.push([], [PREP]); if (CO()) aoa.push(['الشركة: ' + CO()]); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'LossBridge'); if (aoa2) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa2), sheet2); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Comments: ' ' }; XLSX.writeFile(wb, 'loss-bridge.xlsx'); }
  function view() {
    return '<div class="card"><div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px;font-size:13px;margin-bottom:8px">⚠️ ' + T('مبني على هيكل عام للحسابات (إيراد، تكلفة، مصروف، إهلاك، غير نقدي) ولسه ما اتجرّبش على أرقامك الحقيقية. اكتب الخسارة المرجعية تحت وقارن.', 'Built on a general structure; not yet tested on your real numbers. Enter the reference loss below to compare.') + '</div><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><label>' + T('من', 'From') + '<br><input type="date" id="lb-f" value="' + esc(LB.from) + '"></label><label>' + T('إلى', 'To') + '<br><input type="date" id="lb-t" value="' + esc(LB.to) + '"></label><label>' + T('الخسارة / الربح المرجعي (اختياري)', 'Reference result (optional)') + '<br><input id="lb-r" value="' + esc(LB.ref) + '" placeholder="-374408.04" style="width:140px" dir="ltr"></label><button class="btn" id="lb-pdf">🖨 PDF / ' + T('طباعة', 'Print') + '</button><button class="btn" id="lb-xl">⬇ Excel</button></div></div><div class="card">' + html() + '</div>';
  }
  function bind() {
    const $ = id => document.getElementById(id), rr = () => window.__render();
    if ($('lb-f')) $('lb-f').onchange = e => { LB.from = e.target.value; rr(); }; if ($('lb-t')) $('lb-t').onchange = e => { LB.to = e.target.value; rr(); }; if ($('lb-r')) $('lb-r').onchange = e => { LB.ref = e.target.value.trim(); rr(); };
    if ($('lb-pdf')) $('lb-pdf').onclick = () => printNow(html(true));
    if ($('lb-xl')) $('lb-xl').onclick = () => { const C = calc(); if (!C) return; const a = [['جسر الخسارة'], ['البند', 'المبلغ']]; rowsOf(C).forEach(r => a.push([r.lab, r.v])); a.push(['منها بنود غير نقدية (إهلاك ومخصصات)', C.nonCash]); const d = [['الحساب', 'المجموعة', 'عدد السطور', 'مدين', 'دائن', 'الصافي (+ إيراد / - مصروف)']]; C.rev.concat(...Object.keys(C.grp).map(g => C.grp[g])).forEach(x => d.push([x.k, /^4/.test(x.code) ? 'إيراد' : (GR.find(g => g[0] === x.g) || [0, ''])[1], x.n, r2(x.dr), r2(x.cr), x.net])); save(a, 'Accounts', d); };
    document.querySelectorAll('[data-lbk]').forEach(el => { el.onclick = e => { e.preventDefault(); const k = el.dataset.lbk; LB.open[k] = !LB.open[k]; rr(); }; });
    document.querySelectorAll('[data-lba]').forEach(el => { el.onclick = e => { e.preventDefault(); const k = 'a|' + el.dataset.lba; LB.open[k] = !LB.open[k]; rr(); }; });
    document.querySelectorAll('[data-lbu]').forEach(el => { el.onclick = () => { LB.open.uns = !LB.open.uns; }; });
    document.querySelectorAll('[data-lbs]').forEach(el => { el.onchange = () => { const m = getMap(); if (el.value === 'opex') delete m[el.dataset.lbs]; else m[el.dataset.lbs] = el.value; setMap(m); LB.open.uns = true; rr(); }; });
  }
  window.__LOSSB = { calc, LB, causeHtml };
  E.tabs.push(['lossb', '📉 جسر الخسارة']); E.views.lossb = view; E.binds.lossb = bind;
})();
