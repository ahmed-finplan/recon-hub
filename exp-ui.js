/* exp-ui.js - colored expenses report + dashboard from the loaded journal lines: totals, partners, custodies, cost centers, charts; print/PDF + Excel. Runs only in this browser. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const COL = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#17becf', '#bcbd22', '#0b6e4f', '#c2185b', '#7f7f7f'];
  const F = { from: '', to: '' };
  let TWO = true; // every report shows both prepared-by names
  const isExp = l => /^[56]/.test(l.code) || (!/^[1-4]/.test(l.code) && /مصروف|مصاريف|تكلفة|expense|cost/i.test(l.acct));
  // capital purchase: net debit on an asset account (1xxx) that carries a cost center, excluding cash/bank/custody/partner/receivable/VAT/inventory-type accounts
  const isCap = l => !!l.cc && /^1/.test(l.code) && !isCust(l) && !isPartner(l) && !/بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|مدين|ذمم|ضريب|مخزون|bank|cash|treasury|receivable|vat|tax|inventory/i.test(l.acct);
  const isCust = l => /عهد|custody|petty/i.test(l.acct);
  const isPartner = l => !isCust(l) && /شريك|شركاء|partner|owner|مالك/i.test(l.acct); // an account matching both (e.g. "عهدة الشريك") is a custody, counted once
  const PH = () => { try { return localStorage.getItem('rh-photo') || ''; } catch (e) { return ''; } };
  const foot = () => '<div style="margin-top:22px;border-top:2px solid #14285a;padding-top:12px;display:flex;align-items:center;gap:12px;page-break-inside:avoid">' + (PH() ? '<img src="' + PH() + '" style="width:70px;height:70px;border-radius:50%;object-fit:cover">' : '') + '<div><div style="font-size:11px;color:#555">' + T('إعداد', 'Prepared by') + '</div><div style="font-size:16px;font-weight:700;color:#14285a">' + (TWO ? T('أحمد المغازي ومحمد اللواتي', 'Ahmed El-Moghazy and Mohamed Al-Lawati') : T('أحمد المغازي', 'Ahmed El-Moghazy')) + '</div></div></div>';
  const photoBtn = () => '<label class="btn" style="cursor:pointer">📷 ' + (PH() ? T('تغيير صورتي', 'Change my photo') : T('إضافة صورتي', 'Add my photo')) + '<input type="file" id="ex-ph" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0"></label>';
  function bindPhoto() { const i = document.getElementById('ex-ph'); if (i) i.addEventListener('change', () => { const f = i.files[0]; if (!f) return; const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, 240 / Math.min(im.width, im.height)); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); try { localStorage.setItem('rh-photo', c.toDataURL('image/jpeg', 0.85)); } catch (e) { } window.__render(); }; im.src = URL.createObjectURL(f); }); }
  const printNow = html => { const r = document.getElementById('printroot'); r.innerHTML = html; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  const NOCC = () => T('بدون مركز تكلفة', 'No cost center');
  const C100 = x => (Math.round(x) / 100) || 0;
  const nz = l => ((l.drc || 0) !== 0 || (l.crc || 0) !== 0);
  // largest-remainder split of an integer total over integer weights
  function alloc(total, w) { const sw = w.reduce((t, x) => t + x, 0); if (!sw || !total) return w.map(() => 0); const q = w.map(x => Math.floor(total * x / sw)); let rest = total - q.reduce((t, x) => t + x, 0); w.map((x, i) => [total * x / sw - q[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([r, i]) => { if (rest > 0) { q[i]++; rest--; } }); return q; }
  function data() {
    const S = window.__STMT; if (!S || !S.lines) return null; let L0; try { L0 = S.lines(); } catch (e) { L0 = null; } if (!L0 || !L0.length) return null;
    L0 = L0.filter(nz); if (!L0.length) return null;
    const META = window.__STMTMETA || {};
    const inP = d => (!F.from || d >= F.from) && (!F.to || d <= F.to);
    // entries grouped by full key on ALL data; an entry is used for matching if any of its lines is in the period.
    // Headline numbers (totals, accounts, months, cost centers, list, dates) use ONLY the lines inside the period.
    const all = {}; L0.forEach(l => { (all[l.ek] = all[l.ek] || []).push(l); });
    const ent = {}; let hidden = 0;
    Object.keys(all).forEach(k => { const es = all[k]; if (es.some(l => inP(l.date))) { ent[k] = es; if (es.some(l => !inP(l.date))) hidden++; } });
    const L = L0.filter(l => inP(l.date)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row);
    const opn = F.from ? L0.filter(l => l.date < F.from) : []; // opening = every custody/partner line before the period start, whatever its entry
    const D = { total: 0, n: 0, byAcct: {}, byMonth: {}, byCC: {}, partners: {}, custodies: {}, big: [], paidOther: 0, from: '', to: '', warn: [], hidden, empty: !L.length };
    const ds = L.map(l => l.date).sort(); D.from = ds[0] || F.from || ''; D.to = ds[ds.length - 1] || F.to || '';
    if (D.empty) D.warn.push(T('لا توجد قيود داخل الفترة المختارة. المعروض الأرصدة الافتتاحية فقط.', 'No entries inside the selected period. Only opening balances are shown.'));
    if (META.blankNo) D.warn.push(T(META.blankNo + ' سطر بلا رقم قيد: لا يمكن ربطه بباقي أسطر قيده، ويُعامل كل سطر كقيد مستقل (قد يؤثر على تقدير العهد والشركاء والتكرارات).', META.blankNo + ' lines have no entry number: they cannot be tied to their entry and each is treated as its own entry (this can affect the custody/partner estimate and repeat checks).'));
    if (META.noCur) D.warn.push(T('الملف لا يحتوي عمود العملة: تُفترض عملة واحدة لكل الأسطر، فإن كانت هناك عملات متعددة فالمجاميع غير موثوقة.', 'The file has no currency column: one currency is assumed for all lines. If several currencies exist, totals are not reliable.'));
    if (META.badDates) D.warn.push(T(META.badDates + ' سطر بتاريخ غير مفهوم تم استبعاده. التواريخ تُقرأ بصيغة يوم/شهر/سنة أو سنة-شهر-يوم.', META.badDates + ' lines with an unreadable date were excluded. Dates are read as day/month/year or year-month-day.'));
    if (hidden) D.warn.push(T(hidden + ' قيد تمتد أسطره على حدّ الفترة: الأرقام الرئيسية تحسب الأسطر داخل الفترة فقط، وأسطر ما قبل الفترة تدخل الرصيد الافتتاحي، وباقي القيد يُستخدم لمطابقة العهد والشركاء فقط.', hidden + ' entries have lines across the period edge: headline numbers count only lines inside the period, earlier lines go to the opening balance, and the whole entry is used only to match custody/partner.'));
    let tot = 0; const exA = {}, exM = {}, exC = {};
    L.forEach(l => { if (isExp(l)) { const v = (l.drc || 0) - (l.crc || 0); tot += v; D.n++; const a = l.code + ' - ' + l.acct; exA[a] = (exA[a] || 0) + v; const m = String(l.date).slice(0, 7); exM[m] = (exM[m] || 0) + v; const c = l.cc || NOCC(); exC[c] = (exC[c] || 0) + v; D.big.push({ date: l.date, no: l.no || '', acct: a, ds: l.ds, cc: l.cc || '', v: v / 100, row: l.row, src: l.src }); } });
    D.total = C100(tot); [[exA, D.byAcct], [exM, D.byMonth], [exC, D.byCC]].forEach(([f, t]) => Object.keys(f).forEach(k => t[k] = C100(f[k])));
    const P = (o, l) => { const k = l.code || l.acct; return o[k] = o[k] || { name: l.acct, code: l.code, odr: 0, ocr: 0, dr: 0, cr: 0, expP: 0, expN: 0 }; };
    const bucket = l => isCust(l) ? D.custodies : isPartner(l) ? D.partners : null; // one rule, used everywhere
    opn.forEach(l => { const t = bucket(l); if (t) { const p = P(t, l); p.odr += l.drc; p.ocr += l.crc; } });
    L.forEach(l => { const t = bucket(l); if (t) { const p = P(t, l); p.dr += l.drc; p.cr += l.crc; } });
    let attributed = 0;
    Object.keys(ent).forEach(k => {
      const es = ent[k], ex = es.filter(isExp).reduce((t, l) => t + (l.drc || 0) - (l.crc || 0), 0), src = es.filter(l => bucket(l));
      // estimate: positive net expense matched to credits of custody/partner lines in the same entry; negative (credit note) to their debits
      const side = ex > 0 ? 'crc' : 'drc'; if (ex === 0) return; const pool = src.reduce((t, l) => t + (l[side] || 0), 0); if (pool <= 0) return;
      const used = Math.min(Math.abs(ex), pool), inl = src.filter(l => l[side] > 0 && inP(l.date)), full = src.filter(l => l[side] > 0);
      const sh = alloc(used, full.map(l => l[side])); full.forEach((l, i) => { if (!inP(l.date)) return; const p = P(bucket(l), l); if (ex > 0) { p.expP += sh[i]; attributed += sh[i]; } else { p.expN += sh[i]; attributed -= sh[i]; } });
    });
    D.paidOther = C100(tot - attributed);
    [D.partners, D.custodies].forEach((o, ix) => Object.keys(o).forEach(k => { const p = o[k], sg = ix === 0 ? -1 : 1; // partner: cr-dr ; custody: dr-cr
      p.open = C100(sg * (p.odr - p.ocr)); p.move = C100(sg * (p.dr - p.cr)); p.close = C100(sg * ((p.odr - p.ocr) + (p.dr - p.cr)));
      p.unexCr = C100(p.cr - p.expP); p.nonExpDr = C100(p.dr - p.expN); p.exp = C100(p.expP - p.expN); p.dr = C100(p.dr); p.cr = C100(p.cr); p.hasOpenEntries = (p.odr + p.ocr) !== 0; p.expP = C100(p.expP); p.expN = C100(p.expN); }));
    D.L = L; D.big.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)); return D;
  }
  window.__EXPDATA = data; window.__RPFOOT = () => foot();
  const tieBox = D => { if (!D || !D.L) return ''; let dr = 0, cr = 0; D.L.forEach(l => { dr += l.dr || 0; cr += l.cr || 0; }); const ok = Math.abs(dr - cr) < 0.01, rej = (META && META.badDates) || 0; return '<div style="margin:6px 0;font-size:12px;color:' + (ok ? '#0b6e4f' : '#c2185b') + '">' + T('مطابقة البيانات: عدد الأسطر ' + D.L.length + '، المدين ' + fmt(dr) + '، الدائن ' + fmt(cr) + (ok ? ' (متوازن)' : ' (فرق ' + fmt(dr - cr) + ': راجع الملف أو الفترة)') + '، أسطر مستبعدة بسبب التاريخ: ' + rej, 'Tie-out: ' + D.L.length + ' lines, debit ' + fmt(dr) + ', credit ' + fmt(cr) + (ok ? ' (balanced)' : ' (difference ' + fmt(dr - cr) + ')') + ', rows rejected for date: ' + rej) + '</div>'; };
  const warnBox0 = D => (D && D.warn && D.warn.length) ? '<div style="margin:8px 0;padding:6px 8px;background:#fff3e0;border:1px solid #ff9800;border-radius:6px;font-size:12px;line-height:1.7">' + D.warn.map(w => '⚠ ' + esc(w)).join('<br>') + '</div>' : '';
  const warnBox = D => tieBox(D) + warnBox0(D);
  const sorted = o => Object.keys(o).map(k => [k, +o[k] || 0]).sort((a, b) => b[1] - a[1]);
  const pct = (v, t) => t ? (100 * v / t).toFixed(1) + '%' : '0%';
  const card = (t, v, c) => '<div style="flex:1;min-width:150px;background:' + c + ';color:#fff;border-radius:10px;padding:12px 14px"><div style="font-size:12px;opacity:.9">' + t + '</div><div style="font-size:22px;font-weight:700">' + v + '</div></div>';
  function hbars(items, total) { const mx = Math.max.apply(null, items.map(x => x[1]).concat([1])); return items.map((x, i) => '<div style="display:flex;align-items:center;gap:8px;margin:3px 0"><div style="width:42%;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x[0]) + '</div><div style="flex:1;background:#eef1f6;border-radius:4px"><div style="height:16px;width:' + Math.max(1, 100 * x[1] / mx) + '%;background:' + COL[i % COL.length] + ';border-radius:4px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div></div><div style="width:120px;font-size:12px;text-align:end">' + fmt(x[1]) + (total ? ' · ' + pct(x[1], total) : '') + '</div></div>').join(''); }
  function vbars(items) { const mx = Math.max.apply(null, items.map(x => x[1]).concat([1])); return '<div style="display:flex;align-items:flex-end;gap:8px;height:170px;border-bottom:1px solid #999;padding-top:8px">' + items.map((x, i) => '<div style="flex:1;text-align:center;font-size:10px"><div>' + fmt(x[1]) + '</div><div style="height:' + Math.max(2, 130 * x[1] / mx) + 'px;background:' + COL[i % COL.length] + ';border-radius:4px 4px 0 0;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div></div>').join('') + '</div><div style="display:flex;gap:8px">' + items.map(x => '<div style="flex:1;text-align:center;font-size:10px">' + esc(x[0]) + '</div>').join('') + '</div>'; }
  function donut(items, total) { let off = 0; const R = 70, C = 2 * Math.PI * R; const arcs = items.map((x, i) => { const len = total ? C * x[1] / total : 0; const s = '<circle r="' + R + '" cx="90" cy="90" fill="none" stroke="' + COL[i % COL.length] + '" stroke-width="34" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 90 90)"/>'; off += len; return s; }).join(''); return '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><svg width="180" height="180" viewBox="0 0 180 180" style="-webkit-print-color-adjust:exact;print-color-adjust:exact">' + arcs + '<text x="90" y="95" text-anchor="middle" font-size="13" fill="#14285a">' + fmt(total) + '</text></svg><div style="font-size:12px">' + items.map((x, i) => '<div><span style="display:inline-block;width:11px;height:11px;background:' + COL[i % COL.length] + ';border-radius:2px;margin-inline-end:6px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></span>' + esc(x[0]) + ' · ' + pct(x[1], total) + '</div>').join('') + '</div></div>'; }
  const tbl = (head, rows) => '<table style="width:100%;border-collapse:collapse;font-size:12px"><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:6px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + h + '</th>').join('') + '</tr>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:5px 6px;border-bottom:1px solid #e3e7f0">' + c + '</td>').join('') + '</tr>').join('') + '</table>';
  const sec = (t, b) => '<div style="margin:14px 0;page-break-inside:avoid"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  function byAccount(D) {
    const G = {}; D.big.forEach(x => { (G[x.acct] = G[x.acct] || []).push(x); });
    const ks = Object.keys(G).map(k => [k, G[k].reduce((t, x) => t + x.v, 0)]).sort((p, q) => q[1] - p[1]);
    const row = 'display:flex;gap:10px;align-items:center;padding:6px 8px;border-bottom:1px solid #e3e7f0;font-size:13px';
    let h = '<div style="border:1px solid #d5dbe8;border-radius:8px;overflow:hidden"><div style="' + row + ';background:#14285a;color:#fff;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact"><div style="flex:1">' + T('الحساب', 'Account') + '</div><div style="width:60px;text-align:center">' + T('العدد', 'Count') + '</div><div style="width:120px;text-align:end">' + T('الإجمالي', 'Total') + '</div><div style="width:70px;text-align:end">' + T('النسبة', 'Share') + '</div></div>';
    ks.forEach(k => {
      const es = G[k[0]].slice().sort((p, q) => String(p.date).localeCompare(String(q.date))), seen = {}; let dup = 0; es.forEach(x => { const id = [x.date, x.no, x.v, x.cc, x.ds].join('|'); if (seen[id]) dup++; seen[id] = 1; });
      h += '<details style="border-bottom:1px solid #e3e7f0"><summary style="' + row + ';cursor:pointer;border:0"><div style="flex:1;font-weight:600">' + esc(k[0]) + (dup ? ' <span style="color:#c2185b;font-size:11px;font-weight:400" title="">⚠ ' + T(dup + ' سطر متطابق في (التاريخ، القيد، البيان، المبلغ). قد يكون سطرين حقيقيين في نفس القيد، راجع القيد في البرنامج. أرقام الأسطر والمصدر داخل التفاصيل', dup + ' line(s) identical in date, entry, description, amount. May be two real lines of the same entry, check the entry in the program. Row and source numbers are in the details') + '</span>' : '') + '</div><div style="width:60px;text-align:center">' + es.length + '</div><div style="width:120px;text-align:end;font-weight:600">' + fmt(k[1]) + '</div><div style="width:70px;text-align:end">' + pct(k[1], D.total) + '</div></summary>'
        + '<div style="padding:4px 10px 10px">' + tbl([T('التاريخ', 'Date'), T('القيد', 'Entry'), T('البيان', 'Description'), T('مركز التكلفة', 'Cost center'), T('المبلغ', 'Amount'), T('سطر الملف', 'File row'), T('رقم المصدر', 'Source no.')], es.map(x => [esc(x.date), esc(x.no), esc(x.ds), esc(x.cc), fmt(x.v), esc(x.row || ''), esc(x.src || '')])) + '</div></details>';
    });
    return h + '<div style="' + row + ';background:#eef1f6;font-weight:700"><div style="flex:1">' + T('إجمالي المصروفات', 'Total expenses') + '</div><div style="width:60px;text-align:center">' + D.n + '</div><div style="width:120px;text-align:end">' + fmt(D.total) + '</div><div style="width:70px;text-align:end">100%</div></div></div>';
  }
  const anchor = () => { try { const L = window.__STMT.lines(); return L.map(l => l.date).sort().pop() || ''; } catch (e) { return ''; } };
  const addM = (d, m) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + m); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  const D0from = () => { try { return window.__STMT.lines().map(l => l.date).sort()[0] || '-'; } catch (e) { return '-'; } };
  function periodBar() {
    const a = anchor(), act = p => { if (p === 'all') return !F.from && !F.to; return !!(a && F.to === a && F.from === addM(a, -(+p))); };
    const b = (p, t) => '<button class="btn ex-pre" data-p="' + p + '" style="font-size:14px;padding:6px 12px;' + (act(p) ? 'background:#14285a;color:#fff;font-weight:700' : '') + '">' + t + '</button> ';
    return '<div style="background:#fff8e1;border:2px solid #ff9800;border-radius:10px;padding:10px 12px;margin-bottom:10px"><div style="font-weight:700;color:#14285a;margin-bottom:6px">📅 ' + T('اختر الفترة (كل الأرقام والنسب والرسوم والتحليل أدناه تخص هذه الفترة فقط)', 'Choose the period (all totals, %, charts and analysis below are for this period only)') + '</div><div class="row" style="flex-wrap:wrap;gap:8px;align-items:center"><label><b>' + T('من تاريخ', 'From date') + '</b> <input type="date" id="ex-f" value="' + F.from + '" style="font-size:14px"></label><label><b>' + T('إلى تاريخ', 'To date') + '</b> <input type="date" id="ex-t" value="' + F.to + '" style="font-size:14px"></label>' + b('all', T('مسح الفترة (الكل)', 'Clear (all)')) + '</div><div style="font-size:11px;color:#555;margin-top:4px">' + T('البيانات المحمّلة من ' + esc(D0from()) + ' إلى ' + esc(a || '-') + '.', 'Loaded data: ' + esc(D0from()) + ' to ' + esc(a || '-') + '.') + '</div></div>';
  }
  function bindPeriod() {
    document.querySelectorAll('.ex-pre').forEach(bn => bn.onclick = () => { const p = bn.dataset.p, a = anchor(); if (p === 'all' || !a) { F.from = ''; F.to = ''; } else { F.to = a; F.from = addM(a, -(+p)); } window.__render(); });
    const f = document.getElementById('ex-f'), t = document.getElementById('ex-t'); if (f) f.onchange = () => { F.from = f.value; window.__render(); }; if (t) t.onchange = () => { F.to = t.value; window.__render(); };
  }
  function report(D) {
    const ccs = sorted(D.byCC), accs = sorted(D.byAcct), mon = Object.keys(D.byMonth).sort().map(k => [k, D.byMonth[k]]);
    const pa = Object.keys(D.partners).map(k => [k, D.partners[k]]), cu = Object.keys(D.custodies).map(k => [k, D.custodies[k]]);
    const pTot = pa.reduce((t, x) => t + x[1].exp, 0), cTot = cu.reduce((t, x) => t + x[1].exp, 0);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif">';
    h += '<h2 style="color:#14285a;margin:0">' + T('تقرير المصروفات', 'Expenses report') + '</h2><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('إجمالي المصروفات', 'Total expenses'), fmt(D.total), '#d62728') + card(T('عدد بنود المصروف', 'Expense lines'), D.n, '#1f77b4') + card(T('مصروفات عن طريق الشركاء', 'Paid via partners'), fmt(pTot), '#9467bd') + card(T('مصروفات من العهد', 'Paid from custodies'), fmt(cTot), '#2ca02c') + card(T('أكبر مركز تكلفة', 'Top cost center'), ccs[0] ? esc(ccs[0][0]) : '-', '#ff7f0e') + '</div>';
    if (mon.length) h += sec(T('المصروفات الشهرية', 'Monthly expenses'), vbars(mon));
    h += sec(T('مراكز التكلفة (المبلغ والنسبة)', 'Cost centers (amount and share)'), '<div style="display:flex;gap:16px;flex-wrap:wrap"><div style="flex:1;min-width:300px">' + tbl([T('مركز التكلفة', 'Cost center'), T('المبلغ', 'Amount'), T('النسبة', 'Share')], ccs.map(x => [esc(x[0]), fmt(x[1]), pct(x[1], D.total)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(D.total) + '</b>', '100%']])) + '</div><div>' + donut(ccs.slice(0, 10), D.total) + '</div></div>');
    h += sec(T('المصروفات حسب الحساب', 'Expenses by account'), hbars(accs.slice(0, 15), D.total));
    const nm = x => esc(x[1].name) + (x[1].code ? ' <span style="color:#777">(' + esc(x[1].code) + ')</span>' : '');
    const vcol = (v, kind) => Math.abs(v) < 0.005 ? '<b style="color:#0b6e4f">' + T('مسوّى (لا شيء)', 'Settled (nil)') + '</b>' : kind === 'c' ? (v > 0 ? '<b style="color:#c2185b">' + T('عليه ' + fmt(v) + ' (لم يُسوِّها بعد)', 'He owes ' + fmt(v)) + '</b>' : '<b style="color:#1f77b4">' + T('له ' + fmt(-v) + ' (صرف أكثر مما استلم)', 'Owed to him ' + fmt(-v)) + '</b>') : (v > 0 ? '<b style="color:#1f77b4">' + T('له ' + fmt(v) + ' (الشركة مدينة للشريك)', 'Owed to partner ' + fmt(v)) + '</b>' : '<b style="color:#c2185b">' + T('عليه ' + fmt(-v) + ' (الشريك مدين للشركة)', 'Partner owes ' + fmt(-v)) + '</b>');
    const heads = (a, b) => [a, T('رصيد افتتاحي', 'Opening'), T('إجمالي مدين', 'Total debit'), T('إجمالي دائن', 'Total credit'), T('حركة الفترة', 'Movement'), T('رصيد ختامي', 'Closing'), T('مصروف منها (تقدير)', 'Expense of it (estimate)'), T('دائن غير مفسَّر', 'Unexplained credit'), T('مدين غير مصروف', 'Non-expense debit'), b];
    const rowsOf = (arr, k) => arr.map(x => [nm(x), fmt(x[1].open), fmt(x[1].dr), fmt(x[1].cr), fmt(x[1].move), fmt(x[1].close), fmt(x[1].exp), fmt(x[1].unexCr), fmt(x[1].nonExpDr), vcol(x[1].close, k)]);
    const est = T('التقسيم تقدير: يُنسب صافي مصروف القيد إلى الطرف الدائن من العهدة/الشريك في نفس القيد (وإلى الطرف المدين إن كان صافي المصروف سالبًا كإشعار دائن). دائن غير مفسَّر = دائن لم يقابله مصروف (ضريبة، أصول، تسويات). مدين غير مصروف = مدين ليس مرتجع مصروف. مدين + رصيد افتتاحي − دائن = الرصيد الختامي.', 'The split is an estimate: the net expense of an entry is matched to the credit side of the custody/partner in the same entry (or to the debit side when the net expense is negative, e.g. a credit note). Unexplained credit = credit not matched to an expense (tax, assets, settlements). Non-expense debit = debit that is not an expense refund. Opening + movement = closing.');
    h += sec(T('المصروفات لكل شريك (تقدير)', 'Expenses per partner (estimate)'), pa.length ? tbl(heads(T('الشريك', 'Partner'), T('الخلاصة (الرصيد دائن−مدين)', 'Verdict (credit−debit)')), rowsOf(pa, 'p')) + '<div style="margin-top:6px;font-size:11px;color:#555;line-height:1.7">' + est + ' ' + T('رصيد الشريك موجب = له على الشركة.', 'Positive partner balance = the company owes him.') + '</div><div style="margin-top:8px">' + hbars(pa.map(x => [x[1].name, x[1].exp]), pTot) + '</div>' : '<div style="color:#777;font-size:12px">' + T('لا توجد حسابات شركاء ظاهرة (اسم الحساب يحتوي "شريك" أو "partner").', 'No partner accounts found (account name containing "شريك" or "partner").') + '</div>');
    const cNeg = cu.filter(x => x[1].close < -0.005 && x[1].odr + x[1].dr === 0);
    h += sec(T('العهد (تقدير)', 'Custodies (estimate)'), cu.length ? tbl(heads(T('العهدة', 'Custody'), T('الخلاصة', 'Verdict')), rowsOf(cu, 'c')) + '<div style="margin-top:6px;font-size:11px;color:#555;line-height:1.7">' + est + ' ' + T('رصيد العهدة موجب = عليه (بحوزته مال للشركة)، سالب = له.', 'Positive custody balance = he owes the company; negative = the company owes him.') + '</div>' + (cNeg.length ? '<div style="margin-top:6px;padding:6px 8px;background:#fff3e0;border:1px solid #ff9800;border-radius:6px;font-size:12px">⚠ ' + T('تنبيه: لا يوجد في القيود المحمّلة أي تسليم (مدين) أو رصيد افتتاحي للعهدة: ' + cNeg.map(x => esc(x[1].name)).join('، ') + '. رصيد "له" صحيح فقط إذا كانت كل القيود محمّلة، فحمّل قيد التسليم أو الفترة السابقة.', 'Note: no issue (debit) or opening entry is loaded for: ' + cNeg.map(x => esc(x[1].name)).join(', ') + '. An "owed to him" balance is only right if all entries are loaded; load the issue entry or the earlier period.') + '</div>' : '') + '<div style="margin-top:8px">' + hbars(cu.map(x => [x[1].name, x[1].close]), 0) + '</div>' : '<div style="color:#777;font-size:12px">' + T('لا توجد حسابات عهد ظاهرة (اسم الحساب يحتوي "عهدة" أو "custody").', 'No custody accounts found (account name containing "عهدة" or "custody").') + '</div>');
    if (D.paidOther) h += '<div style="font-size:12px;margin:6px 0">' + T('مصروفات غير مرتبطة بشريك/عهدة (تقدير): ', 'Expenses not linked to a partner/custody (estimate): ') + '<b>' + fmt(D.paidOther) + '</b></div>';
    h += sec(T('إجمالي المصروفات لكل حساب', 'Totals per account'), byAccount(D));
    h += '<div style="font-size:10px;color:#777;margin-top:10px">' + T('طريقة الحساب: المصروف = بنود حسابات تبدأ بـ 5 أو 6 (أو اسمها مصروف/تكلفة). الشريك = حساب اسمه شريك/مالك. العهدة = حساب اسمه عهدة. المصروف يُنسب للشريك أو العهدة إذا كان في نفس القيد وكان الطرف الدائن. الأرقام من الملفات المحمّلة فقط وفق المعايير الدولية للتقرير المالي (IFRS) كما تنطبق في المملكة (SOCPA).', 'Method: expense = lines of accounts starting with 5 or 6 (or named expense/cost). Partner = account named partner/owner. Custody = account named custody. An expense is credited to a partner or custody when they are the credit side of the same entry. Figures come only from the loaded files, presented under IFRS as endorsed in KSA (SOCPA).') + '</div>' + foot() + '</div>';
    return h;
  }

  // ---- comprehensive report: income statement, balance sheet, dashboard, projects achievement + all expense sections
  function fin(D) {
    const g = (re, sgn) => { const o = {}; let t = 0; D.L.forEach(l => { if (re.test(l.code)) { const v = sgn * ((l.dr || 0) - (l.cr || 0)); const k = l.code + ' - ' + l.acct; o[k] = (o[k] || 0) + v; t += v; } }); return { o, t }; };
    const rev = g(/^4/, -1), exp = { o: D.byAcct, t: D.total }, as = g(/^1/, 1), li = g(/^2/, -1), eq = g(/^3/, -1);
    return { rev, exp, as, li, eq, ni: rev.t - exp.t };
  }
  function projects(D) {
    const P = {}; D.L.forEach(l => { const c = l.cc || NOCC(); const p = P[c] = P[c] || { rev: 0, cost: 0, cap: 0, items: [] }; if (/^4/.test(l.code)) { const v = (l.cr || 0) - (l.dr || 0); p.rev += v; p.items.push({ ds: l.ds || l.acct, v, date: l.date }); } else if (isExp(l)) p.cost += (l.dr || 0) - (l.cr || 0); else if (isCap(l)) p.cap += (l.dr || 0) - (l.cr || 0); });
    return Object.keys(P).map(k => [k, P[k]]).filter(x => x[1].rev || x[1].cost || x[1].cap).sort((a, b) => (b[1].rev + b[1].cost + Math.abs(b[1].cap)) - (a[1].rev + a[1].cost + Math.abs(a[1].cap)));
  }
  function analysis(F2, D, PR, sumRev, sumCost, sumProf, posProf) {
    const L = [], rev = F2.rev.t, ni = F2.ni, ok = (a, b) => b ? a / b : null, f1 = v => v == null ? '-' : v.toFixed(1);
    L.push(T('هامش صافي الربح = ' + f1(rev ? 100 * ni / rev : null) + '% (كل 100 ريال إيراد يتبقى منها ' + f1(rev ? 100 * ni / rev : null) + ' ريال ربح).', 'Net margin = ' + f1(rev ? 100 * ni / rev : null) + '%.'));
    L.push(T('المصروفات تمثل ' + f1(rev ? 100 * D.total / rev : null) + '% من الإيراد.', 'Expenses are ' + f1(rev ? 100 * D.total / rev : null) + '% of revenue.'));
    const top = PR.filter(x => x[1].rev - x[1].cost > 0).sort((a, b) => (b[1].rev - b[1].cost) - (a[1].rev - a[1].cost))[0];
    if (top && sumProf > 0) L.push(T('أكبر مشروع ربحًا: ' + esc(top[0]) + ' بربح ' + fmt(top[1].rev - top[1].cost) + ' (' + f1(100 * (top[1].rev - top[1].cost) / sumProf) + '% من إجمالي الربح).', 'Most profitable project: ' + esc(top[0]) + '.'));
    const loss = PR.filter(x => x[1].rev - x[1].cost < 0);
    if (loss.length) L.push(T('مشاريع خاسرة (' + loss.length + '): ' + loss.slice(0, 5).map(x => esc(x[0]) + ' (' + fmt(x[1].rev - x[1].cost) + ')').join('، ') + '. راجع تكلفتها.', 'Loss-making projects: ' + loss.length));
    const nr = PR.filter(x => !x[1].rev && x[1].cost > 0);
    if (nr.length) L.push(T('مراكز عليها تكلفة بدون إيراد مفوتر (' + nr.length + ')، قد تكون مشاريع لم تُفوتر بعد أو مصروفات عامة.', 'Cost centers with cost and no billed revenue: ' + nr.length));
    if (F2.li.t || F2.as.t) L.push(T('نسبة الالتزامات إلى الأصول = ' + f1(F2.as.t ? 100 * F2.li.t / F2.as.t : null) + '%.', 'Liabilities to assets = ' + f1(F2.as.t ? 100 * F2.li.t / F2.as.t : null) + '%.'));
    const ac = sorted(D.byAcct)[0]; if (ac && D.total) L.push(T('أكبر بند مصروف: ' + esc(ac[0]) + ' (' + f1(100 * ac[1] / D.total) + '% من المصروفات).', 'Largest expense: ' + esc(ac[0])));
    const nb = Math.abs(F2.as.t - F2.li.t - (F2.eq.t + ni)); if (nb > 1) L.push(T('تنبيه: المركز المالي غير متوازن بفرق ' + fmt(nb) + ' لأن القيود المحمّلة للفترة فقط وليست من بداية الدفاتر (بدون أرصدة افتتاحية).', 'Warning: balance sheet differs by ' + fmt(nb) + ' (period entries only, no opening balances).'));
    return sec(T('التحليل المالي (تلقائي من بياناتك)', 'Financial analysis (automatic)'), '<ul style="font-size:13px;line-height:1.9;margin:0;padding-inline-start:20px">' + L.map(x => '<li>' + x + '</li>').join('') + '</ul><div style="font-size:11px;color:#555;margin-top:4px">' + T('تحليل آلي مبني على القيود المحمّلة، راجعه قبل الاعتماد.', 'Automatic analysis from the loaded entries; review before relying on it.') + '</div>');
  }
  function fullReport(D) { TWO = true; try { return fullReport0(D); } finally { TWO = true; } }
  function fullReport0(D) {
    const F2 = fin(D), PR = projects(D), rows = o => sorted(o).map(x => [esc(x[0]), fmt(x[1])]);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('التقرير الشامل', 'Comprehensive report') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('الإيرادات', 'Revenue'), fmt(F2.rev.t), '#2ca02c') + card(T('المصروفات', 'Expenses'), fmt(D.total), '#d62728') + card(T('صافي الربح', 'Net profit'), fmt(F2.ni), F2.ni >= 0 ? '#0b6e4f' : '#c2185b') + card(T('هامش الربح', 'Profit margin'), pct(F2.ni, F2.rev.t), '#1f77b4') + card(T('إجمالي الأصول', 'Total assets'), fmt(F2.as.t), '#9467bd') + '</div>';
    h += sec(T('قائمة الدخل', 'Income statement'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [['<b>' + T('الإيرادات', 'Revenue') + '</b>', '']].concat(rows(F2.rev.o), [['<b>' + T('إجمالي الإيرادات', 'Total revenue') + '</b>', '<b>' + fmt(F2.rev.t) + '</b>'], ['<b>' + T('المصروفات', 'Expenses') + '</b>', '']], rows(D.byAcct), [['<b>' + T('إجمالي المصروفات', 'Total expenses') + '</b>', '<b>' + fmt(D.total) + '</b>'], ['<b>' + T('صافي الربح / (الخسارة)', 'Net profit / (loss)') + '</b>', '<b>' + fmt(F2.ni) + '</b>']])));
    const eqT = F2.eq.t + F2.ni;
    h += sec(T('المركز المالي (من حركة القيود المحمّلة)', 'Balance sheet (from the loaded entries)'), tbl([T('البند', 'Item'), T('المبلغ', 'Amount')], [['<b>' + T('الأصول', 'Assets') + '</b>', '<b>' + fmt(F2.as.t) + '</b>'], ['<b>' + T('الالتزامات', 'Liabilities') + '</b>', '<b>' + fmt(F2.li.t) + '</b>'], ['<b>' + T('حقوق الملكية (شاملة ربح الفترة)', 'Equity (incl. period profit)') + '</b>', '<b>' + fmt(eqT) + '</b>'], [T('فرق التوازن (يجب أن يكون صفرًا)', 'Balance check (should be zero)'), fmt(F2.as.t - F2.li.t - eqT)]]) + '<div style="margin-top:8px">' + hbars([[T('الأصول', 'Assets'), F2.as.t], [T('الالتزامات', 'Liabilities'), F2.li.t], [T('حقوق الملكية', 'Equity'), eqT]], 0) + '</div>');
    const sumRev = PR.reduce((a, x) => a + x[1].rev, 0), sumCost = PR.reduce((a, x) => a + x[1].cost, 0), sumCap = PR.reduce((a, x) => a + x[1].cap, 0), sumProf = sumRev - sumCost, posProf = PR.reduce((a, x) => a + Math.max(0, x[1].rev - x[1].cost), 0);
    const pshare = v => sumProf > 0 ? pct(v, sumProf) : '-';
    h += sec(T('إنجاز المشاريع / مراكز التكلفة', 'Project achievement / cost centers'), tbl([T('المشروع / المركز', 'Project / center'), T('المفوتر (الإيراد)', 'Billed (revenue)'), T('التكلفة', 'Cost'), T('مشتريات أصول/رأسمالية', 'Asset / capital purchases'), T('الربح', 'Profit'), T('هامش الربح (الربح ÷ الإيراد)', 'Margin (profit ÷ revenue)'), T('حصته من إجمالي الربح', 'Share of total profit'), T('نسبة من المصروف', 'Share of expenses'), T('أبرز الأعمال المفوترة', 'Main billed work')], PR.map(x => { const p = x[1], top = p.items.sort((a, b) => b.v - a.v).slice(0, 3).map(i => esc(i.ds) + ' (' + fmt(i.v) + ')').join('<br>'); return [esc(x[0]), fmt(p.rev), fmt(p.cost), p.cap ? fmt(p.cap) : '-', fmt(p.rev - p.cost), p.rev ? pct(p.rev - p.cost, p.rev) : '-', pshare(p.rev - p.cost), pct(p.cost, sumCost), top || '-']; }).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + fmt(sumRev) + '</b>', '<b>' + fmt(sumCost) + '</b>', '<b>' + fmt(sumCap) + '</b>', '<b>' + fmt(sumProf) + '</b>', '<b>' + (sumRev ? pct(sumProf, sumRev) : '-') + '</b>', '<b>' + (sumProf > 0 ? '100%' : '-') + '</b>', '<b>100%</b>', '']])) + '<div style="margin-top:6px;font-size:11px;color:#555;line-height:1.7">' + T('مشتريات الأصول/الرأسمالية (مثل السيارات) ليست مصروفًا: تُسجَّل أصلًا، لذلك تظهر في عمودها الخاص ولا تدخل في التكلفة ولا في الربح، ومجموعها ' + fmt(sumCap) + '. طريقة الحساب: الربح = الإيراد − التكلفة لكل مشروع. هامش الربح = الربح ÷ إيراد المشروع نفسه. حصته من إجمالي الربح = ربح المشروع ÷ مجموع أرباح كل المشاريع (قد تزيد عن 100% أو تكون سالبة إذا كانت بعض المشاريع خاسرة). نسبة من المصروف = تكلفة المشروع ÷ مجموع تكلفة المشاريع. المشاريع هنا هي مراكز التكلفة؛ ما لا يخص مركزًا يظهر تحت "بدون مركز".', 'Asset / capital purchases (for example cars) are not expenses: they are recorded as assets, so they show in their own column and are excluded from cost and profit; total ' + fmt(sumCap) + '. Method: profit = revenue − cost per project. Margin = profit ÷ the project own revenue. Share of total profit = project profit ÷ sum of all project profits (can exceed 100% or be negative if some projects lose money). Share of expenses = project cost ÷ sum of project costs. Projects are cost centers; amounts without a center show under "no center".') + '</div><div style="margin-top:8px">' + donut(PR.filter(x => x[1].cost > 0).map(x => [x[0], x[1].cost]).slice(0, 10), sumCost) + '</div>');
    h += analysis(F2, D, PR, sumRev, sumCost, sumProf, posProf);
    return h + dpSchedule(D) + '</div>' + report(D);
  }
  function viewFull() {
    const D = data(); if (!D) return '<div class="card"><h3>' + T('📘 التقرير الشامل', '📘 Comprehensive report') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file (or pull it from Daftra), then open this report.') + '</p></div>';
    return '<div class="card">' + periodBar() + '<div class="row"><button class="btn" id="fx-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="fx-xl">⬇ Excel</button> <button class="btn" id="fx-pp">📊 PowerPoint</button> ' + photoBtn() + '</div></div><div class="card" id="ex-body">' + fullReport(D) + '</div>';
  }
  function bindFull() {
    bindPhoto();
    bindPeriod();
    const p = document.getElementById('fx-pdf'); if (p) p.onclick = () => { const D = data(); if (!D) return; printNow(fullReport(D)); };
    const x = document.getElementById('fx-xl'); if (x) x.onclick = () => { const D = data(); if (D) xl(D); };
    const pp = document.getElementById('fx-pp'); if (pp) pp.onclick = () => { const D = data(); if (D) ppt(D); };
  }
  function expSheets(D) {
    const cc = sorted(D.byCC), ac = sorted(D.byAcct), mo = Object.keys(D.byMonth).sort();
    return [
        ['الملخص', [['تقرير المصروفات'], ['من', D.from, 'إلى', D.to], ['إجمالي المصروفات', D.total], ['عدد البنود', D.n]], [24, 16, 10, 16]],
        ['مراكز التكلفة', [['مركز التكلفة', 'المبلغ', 'النسبة %']].concat(cc.map(r => [r[0], r[1], D.total ? +(100 * r[1] / D.total).toFixed(2) : 0])), [34, 16, 12]],
        ['حسب الحساب', [['الحساب', 'المبلغ', 'النسبة %']].concat(ac.map(r => [r[0], r[1], D.total ? +(100 * r[1] / D.total).toFixed(2) : 0])), [40, 16, 12]],
        ['شهري', [['الشهر', 'المصروفات']].concat(mo.map(k => [k, D.byMonth[k]])), [14, 16]],
        ['الشركاء', [['الشريك', 'الكود', 'رصيد افتتاحي', 'مدين', 'دائن', 'حركة الفترة', 'رصيد ختامي', 'مصروف منها (تقدير)', 'دائن غير مفسَّر', 'مدين غير مصروف']].concat(Object.keys(D.partners).map(k => { const p = D.partners[k]; return [p.name, String(p.code), p.open, p.dr, p.cr, p.move, p.close, p.exp, p.unexCr, p.nonExpDr]; })), [30, 10, 14, 14, 14, 14, 14, 16, 16, 16]],
        ['العهد', [['حساب العهدة', 'الكود', 'رصيد افتتاحي', 'مدين', 'دائن', 'حركة الفترة', 'رصيد ختامي', 'مصروف منها (تقدير)', 'دائن غير مفسَّر', 'مدين غير مصروف']].concat(Object.keys(D.custodies).map(k => { const p = D.custodies[k]; return [p.name, String(p.code), p.open, p.dr, p.cr, p.move, p.close, p.exp, p.unexCr, p.nonExpDr]; })), [30, 10, 14, 14, 14, 14, 14, 16, 16, 16]],
        ['كل بنود المصروف', [['التاريخ', 'القيد', 'الحساب', 'البيان', 'مركز التكلفة', 'المبلغ']].concat(D.big.map(x => [x.date, x.no, x.acct, x.ds, x.cc, x.v])), [12, 10, 36, 40, 26, 14]]]
  }

  // ---- real Excel workbook: Data sheet + live formulas (SUMIFS) + filters + dashboard sheet. Cached values are included so any viewer shows numbers.
  // PowerPoint export (free library, runs in the browser). Branding: only the two prepared-by names.
  function ppt(D) {
    if (!window.PptxGenJS) { alert(T('مكتبة العرض لم تُحمَّل. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.', 'Presentation library not loaded.')); return; }
    const F2 = fin(D), PR = projects(D), by = 'إعداد: أحمد المغازي ومحمد اللواتي', NAVY = '14285A', ORG = 'FF7F0E', FONT = 'Tahoma';
    const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.rtlMode = true; p.author = 'أحمد المغازي ومحمد اللواتي'; p.company = ' '; p.title = 'التقرير المالي'; p.subject = ' ';
    const W = 13.33, num2 = v => (+v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const base = (title) => { const s = p.addSlide(); s.background = { color: 'FFFFFF' }; s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.9, fill: { color: NAVY }, line: { color: NAVY } }); s.addShape(p.ShapeType.rect, { x: 0, y: 0.9, w: W, h: 0.06, fill: { color: ORG }, line: { color: ORG } }); s.addText(title, { x: 0.5, y: 0.1, w: W - 1, h: 0.7, fontFace: FONT, fontSize: 26, bold: true, color: 'FFFFFF', align: 'right', rtlMode: true }); s.addText(by, { x: 0.5, y: 7.05, w: W - 1, h: 0.35, fontFace: FONT, fontSize: 11, color: '555555', align: 'center', rtlMode: true }); return s; };
    const per = D.from + ' → ' + D.to;
    // 1 title
    let s = p.addSlide(); s.background = { color: NAVY }; s.addShape(p.ShapeType.rect, { x: 0, y: 4.1, w: W, h: 0.08, fill: { color: ORG }, line: { color: ORG } });
    s.addText('التقرير المالي الشامل', { x: 0.7, y: 2.0, w: W - 1.4, h: 1.3, fontFace: FONT, fontSize: 48, bold: true, color: 'FFFFFF', align: 'center', rtlMode: true });
    s.addText('الفترة: ' + per, { x: 0.7, y: 3.3, w: W - 1.4, h: 0.6, fontFace: FONT, fontSize: 22, color: 'DDE3F0', align: 'center', rtlMode: true });
    s.addText(by, { x: 0.7, y: 4.5, w: W - 1.4, h: 0.6, fontFace: FONT, fontSize: 20, color: 'FFFFFF', align: 'center', rtlMode: true });
    // 2 key figures
    s = base('الأرقام الرئيسية'); const cards = [['الإيرادات', F2.rev.t, '2CA02C'], ['المصروفات', D.total, 'D62728'], ['صافي الربح', F2.ni, F2.ni >= 0 ? '0B6E4F' : 'C2185B'], ['هامش الربح', F2.rev.t ? (100 * F2.ni / F2.rev.t).toFixed(1) + '%' : '-', '1F77B4'], ['إجمالي الأصول', F2.as.t, '9467BD']];
    cards.forEach((c, i) => { const x = W - 0.5 - (i + 1) * 2.4 - i * 0.12 + 0.0; s.addShape(p.ShapeType.roundRect, { x, y: 1.6, w: 2.4, h: 1.7, fill: { color: c[2] }, line: { color: c[2] }, rectRadius: 0.1 }); s.addText(c[0], { x, y: 1.7, w: 2.4, h: 0.5, fontFace: FONT, fontSize: 16, color: 'FFFFFF', align: 'center', rtlMode: true }); s.addText(typeof c[1] === 'string' ? c[1] : num2(c[1]), { x, y: 2.3, w: 2.4, h: 0.8, fontFace: FONT, fontSize: 26, bold: true, color: 'FFFFFF', align: 'center' }); });
    s.addText('الأرقام بالريال وتحسب من القيود المحمّلة للفترة فقط. المركز المالي بدون أرصدة افتتاحية إن لم تُحمَّل.', { x: 0.6, y: 3.8, w: W - 1.2, h: 0.8, fontFace: FONT, fontSize: 16, color: '444444', align: 'right', rtlMode: true });
    s.addChart(p.charts.BAR, [{ name: 'المبلغ', labels: ['الإيرادات', 'المصروفات', 'صافي الربح'], values: [F2.rev.t, D.total, F2.ni] }], { x: 2.5, y: 4.4, w: 8.3, h: 2.6, barDir: 'col', chartColors: ['2CA02C', 'D62728', '1F77B4'], showValue: true, valAxisLabelFormatCode: '#,##0', dataLabelFormatCode: '#,##0', showLegend: false, catAxisLabelFontFace: FONT, catAxisLabelFontSize: 12, valAxisLabelFontSize: 10 });
    // 3 monthly
    const mo = Object.keys(D.byMonth).sort(); if (mo.length) { s = base('المصروفات الشهرية'); s.addChart(p.charts.BAR, [{ name: 'المصروف', labels: mo, values: mo.map(m => D.byMonth[m]) }], { x: 0.6, y: 1.3, w: W - 1.2, h: 5.1, barDir: 'col', chartColors: ['1F4E79'], showValue: true, dataLabelFormatCode: '#,##0', valAxisLabelFormatCode: '#,##0', showLegend: false, catAxisLabelFontFace: FONT }); const mx = mo.reduce((a, m) => D.byMonth[m] > D.byMonth[a] ? m : a, mo[0]); s.addText('أعلى شهر في المصروفات: ' + mx + ' بمبلغ ' + num2(D.byMonth[mx]) + '.', { x: 0.6, y: 6.45, w: W - 1.2, h: 0.5, fontFace: FONT, fontSize: 16, color: '333333', align: 'right', rtlMode: true }); }
    // 4 accounts
    const ac = sorted(D.byAcct); if (ac.length) { s = base('توزيع المصروفات حسب الحساب'); const top = ac.slice(0, 8), rest = ac.slice(8).reduce((t, x) => t + x[1], 0), it = top.concat(rest > 0 ? [['أخرى', rest]] : []); s.addChart(p.charts.PIE, [{ name: 'المصروف', labels: it.map(x => x[0]), values: it.map(x => Math.max(0, x[1])) }], { x: 0.5, y: 1.2, w: 7.2, h: 5.6, showPercent: true, showLegend: true, legendPos: 'r', legendFontFace: FONT, legendFontSize: 11, dataLabelColor: 'FFFFFF', dataLabelFontSize: 11, chartColors: ['1F4E79', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '264478', '9E480E', '636363'] });
      s.addTable([[{ text: 'الحساب', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }, { text: 'المبلغ', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }]].concat(top.slice(0, 7).map(x => [{ text: x[0] }, { text: num2(x[1]) }])), { x: 7.9, y: 1.4, w: 4.9, colW: [3.3, 1.6], fontFace: FONT, fontSize: 12, rtlMode: true, align: 'right', border: { type: 'solid', color: 'DDDDDD', pt: 0.5 } }); }
    // 5 cost centers
    if (PR.length) { s = base('مراكز التكلفة والمشاريع'); const H0 = ['المركز', 'الإيراد', 'التكلفة', 'مشتريات أصول', 'الربح'].map(t => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY }, align: 'center' } })); s.addTable([H0].concat(PR.slice(0, 11).map(x => [{ text: x[0], options: { align: 'right' } }, num2(x[1].rev), num2(x[1].cost), x[1].cap ? num2(x[1].cap) : '-', num2(x[1].rev - x[1].cost)].map(c => typeof c === 'string' ? { text: c, options: { align: 'center' } } : c))), { x: 0.6, y: 1.3, w: W - 1.2, colW: [4.2, 2, 2, 2, 1.93], fontFace: FONT, fontSize: 14, rtlMode: true, border: { type: 'solid', color: 'DDDDDD', pt: 0.5 } }); s.addText('مشتريات الأصول (مثل السيارات) ليست مصروفًا، لذلك لا تدخل في التكلفة أو الربح وتظهر في عمود مستقل.', { x: 0.6, y: 6.4, w: W - 1.2, h: 0.55, fontFace: FONT, fontSize: 14, color: '555555', align: 'right', rtlMode: true }); }
    // 6 custody and partners
    const cp = Object.keys(D.custodies).map(k => ['عهدة: ' + D.custodies[k].name, D.custodies[k].close]).concat(Object.keys(D.partners).map(k => ['شريك: ' + D.partners[k].name, D.partners[k].close])); if (cp.length) { s = base('العهد والشركاء'); s.addTable([[{ text: 'الحساب', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }, { text: 'الرصيد الختامي', options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }]].concat(cp.slice(0, 12).map(x => [{ text: x[0] }, { text: num2(x[1]) }])), { x: 1.5, y: 1.3, w: W - 3, colW: [7.5, 3.3], fontFace: FONT, fontSize: 14, rtlMode: true, align: 'right', border: { type: 'solid', color: 'DDDDDD', pt: 0.5 } }); s.addText('العهدة: الموجب "عليه" والسالب "له". الشريك العكس: الموجب "له".', { x: 0.6, y: 6.4, w: W - 1.2, h: 0.5, fontFace: FONT, fontSize: 14, color: '555555', align: 'right', rtlMode: true }); }
    // 7 analysis in plain Arabic
    const sumRev = PR.reduce((a, x) => a + x[1].rev, 0), sumCost = PR.reduce((a, x) => a + x[1].cost, 0), sumProf = sumRev - sumCost, posProf = PR.reduce((a, x) => a + Math.max(0, x[1].rev - x[1].cost), 0);
    const L = (analysis(F2, D, PR, sumRev, sumCost, sumProf, posProf).match(/<li>[\s\S]*?<\/li>/g) || []).map(x => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()).filter(Boolean);
    s = base('التحليل بلغة بسيطة'); s.addText(L.slice(0, 7).map(t => ({ text: t, options: { bullet: true, breakLine: true, paraSpaceAfter: 10 } })), { x: 0.7, y: 1.3, w: W - 1.4, h: 5.2, fontFace: FONT, fontSize: 18, color: '222222', align: 'right', valign: 'top', rtlMode: true });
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
    const n = D.L.length, last = n + 1, R = c => 'Data!$' + c + '$2:$' + c + '$' + last, FM = (f, v) => ({ t: 'n', f, v: +v || 0 });
    const cls = c => /^[56]/.test(c) ? 'مصروف' : /^4/.test(c) ? 'إيراد' : /^1/.test(c) ? 'أصل' : /^2/.test(c) ? 'التزام' : 'ملكية';
    const hd = ['التاريخ', 'رقم القيد', 'كود الحساب', 'الحساب', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الفئة', 'مبلغ المصروف', 'الشهر', 'مبلغ الإيراد'];
    const data = [hd]; D.L.forEach((l, i) => { const r = i + 2, cl = isExp(l) ? 'مصروف' : cls(l.code), ex = cl === 'مصروف' ? (l.dr || 0) - (l.cr || 0) : 0, rv = cl === 'إيراد' ? (l.cr || 0) - (l.dr || 0) : 0; data.push([String(l.date), String(l.no || ''), String(l.code), String(l.acct), String(l.ds || ''), l.cc || NOCC(), +l.dr || 0, +l.cr || 0, { t: 's', f: 'IF(OR(LEFT(C' + r + ',1)="5",LEFT(C' + r + ',1)="6"),"مصروف",IF(LEFT(C' + r + ',1)="4","إيراد",IF(LEFT(C' + r + ',1)="1","أصل",IF(LEFT(C' + r + ',1)="2","التزام","ملكية"))))', v: cl }, FM('IF(I' + r + '="مصروف",G' + r + '-H' + r + ',0)', ex), { t: 's', f: 'LEFT(A' + r + ',7)', v: String(l.date).slice(0, 7) }, FM('IF(I' + r + '="إيراد",H' + r + '-G' + r + ',0)', rv)]); });
    const F2 = fin(D), PR = projects(D), cc = sorted(D.byCC), mo = Object.keys(D.byMonth).sort(), ac = sorted(D.byAcct);
    const dash = [['لوحة التحكم - تقرير شامل'], ['من', D.from, 'إلى', D.to], [], ['الإيرادات', FM('SUM(' + R('L') + ')', F2.rev.t)], ['المصروفات', FM('SUM(' + R('J') + ')', D.total)], ['صافي الربح', FM('B4-B5', F2.ni)], ['هامش الربح', FM('IF(B4=0,0,B6/B4)', F2.rev.t ? F2.ni / F2.rev.t : 0)], [], ['مراكز التكلفة', 'المصروف', 'الإيراد', 'الربح', 'نسبة من المصروفات']];
    cc.forEach(x => { const r = dash.length + 1, rv = (PR.find(p => p[0] === x[0]) || [0, { rev: 0 }])[1].rev; dash.push([x[0], FM('SUMIFS(' + R('J') + ',' + R('F') + ',A' + r + ')', x[1]), FM('SUMIFS(' + R('L') + ',' + R('F') + ',A' + r + ')', rv), FM('C' + r + '-B' + r, rv - x[1]), FM('IF($B$5=0,0,B' + r + '/$B$5)', D.total ? x[1] / D.total : 0)]); });
    const ccR = [10, 9 + cc.length]; dash.push([], ['الشهر', 'المصروف']); const moR0 = dash.length + 1; mo.forEach(m => { const r = dash.length + 1; dash.push([m, FM('SUMIFS(' + R('J') + ',' + R('K') + ',A' + r + ')', D.byMonth[m])]); });
    const moR = [moR0, dash.length]; dash.push([], ['الحساب', 'المصروف', 'النسبة']); const acR0 = dash.length + 1; ac.slice(0, 20).forEach(x => { const r = dash.length + 1, code = x[0].split(' - ')[0]; dash.push([x[0], FM('SUMIFS(' + R('J') + ',' + R('C') + ',"' + code + '")', x[1]), FM('IF($B$5=0,0,B' + r + '/$B$5)', D.total ? x[1] / D.total : 0)]); });
    const acR = [acR0, dash.length];
    dash.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']);
    const inc = [['قائمة الدخل'], ['كود', 'الحساب', 'المبلغ'], ['', 'الإيرادات']]; sorted(F2.rev.o).forEach(x => { const r = inc.length + 1, cd = x[0].split(' - ')[0]; inc.push([cd, x[0].slice(cd.length + 3), FM('SUMIFS(' + R('L') + ',' + R('C') + ',A' + r + ')', x[1])]); });
    const r1 = inc.length + 1; inc.push(['', 'إجمالي الإيرادات', FM('SUM(C4:C' + (r1 - 1) + ')', F2.rev.t)], ['', 'المصروفات']); const s0 = inc.length + 1; ac.forEach(x => { const r = inc.length + 1, cd = x[0].split(' - ')[0]; inc.push([cd, x[0].slice(cd.length + 3), FM('SUMIFS(' + R('J') + ',' + R('C') + ',A' + r + ')', x[1])]); });
    const r2 = inc.length + 1; inc.push(['', 'إجمالي المصروفات', FM('SUM(C' + s0 + ':C' + (r2 - 1) + ')', D.total)], ['', 'صافي الربح / الخسارة', FM('C' + r1 + '-C' + r2, F2.ni)]);
    const sg = (c, sg2) => FM('SUMIFS(' + R('G') + ',' + R('I') + ',"' + c + '")-SUMIFS(' + R('H') + ',' + R('I') + ',"' + c + '")', 0);
    const bs = [['المركز المالي (من القيود المحمّلة)'], ['البند', 'المبلغ'], ['الأصول', FM('SUMIFS(' + R('G') + ',' + R('I') + ',"أصل")-SUMIFS(' + R('H') + ',' + R('I') + ',"أصل")', F2.as.t)], ['الالتزامات', FM('SUMIFS(' + R('H') + ',' + R('I') + ',"التزام")-SUMIFS(' + R('G') + ',' + R('I') + ',"التزام")', F2.li.t)], ['حقوق الملكية (قبل ربح الفترة)', FM('SUMIFS(' + R('H') + ',' + R('I') + ',"ملكية")-SUMIFS(' + R('G') + ',' + R('I') + ',"ملكية")', F2.eq.t)], ['ربح الفترة', FM('Dashboard!B6', F2.ni)], ['فرق التوازن (صفر)', FM('B3-B4-B5-B6', F2.as.t - F2.li.t - F2.eq.t - F2.ni)]];
    const pj = [['المشروع / المركز', 'المفوتر', 'التكلفة', 'الربح', 'هامش الربح (الربح ÷ الإيراد)', 'حصته من إجمالي الربح (الربح ÷ مجموع الأرباح)', 'مشتريات أصول/رأسمالية (خارج التكلفة والربح)']], tp = PR.reduce((t, x) => t + x[1].rev - x[1].cost, 0); PR.forEach(x => { const r = pj.length + 1; pj.push([x[0], FM('SUMIFS(' + R('L') + ',' + R('F') + ',A' + r + ')', x[1].rev), FM('SUMIFS(' + R('J') + ',' + R('F') + ',A' + r + ')', x[1].cost), FM('B' + r + '-C' + r, x[1].rev - x[1].cost), FM('IF(B' + r + '=0,0,D' + r + '/B' + r + ')', x[1].rev ? (x[1].rev - x[1].cost) / x[1].rev : 0), FM('IF(SUM(D$2:D$' + (PR.length + 1) + ')<=0,0,D' + r + '/SUM(D$2:D$' + (PR.length + 1) + '))', tp > 0 ? (x[1].rev - x[1].cost) / tp : 0), x[1].cap]); });
    const pc = (O, lab, sg) => { const t = [[lab, 'الكود', 'رصيد افتتاحي', 'مدين', 'دائن', 'حركة الفترة', 'رصيد ختامي', 'مصروف منها (تقدير)', 'دائن غير مفسَّر', 'مدين غير مصروف']]; Object.keys(O).forEach(k => { const r = t.length + 1, p = O[k]; t.push([p.name, String(p.code || ''), p.open, FM('SUMIFS(' + R('G') + ',' + R('C') + ',B' + r + ')', p.dr), FM('SUMIFS(' + R('H') + ',' + R('C') + ',B' + r + ')', p.cr), FM(sg > 0 ? 'D' + r + '-E' + r : 'E' + r + '-D' + r, p.move), FM('C' + r + '+F' + r, p.close), p.exp, p.unexCr, p.nonExpDr]); }); return t; };
    const wb = XLSX.utils.book_new(), add = (name, aoa, w, filt) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = w.map(x => ({ wch: x })); if (filt) ws['!autofilter'] = { ref: filt }; ws['!freeze'] = { xSplit: 0, ySplit: 1 }; XLSX.utils.book_append_sheet(wb, ws, name); };
    add('Dashboard', dash, [34, 18, 18, 18, 18]); add('IncomeStatement', inc, [14, 40, 18]); add('BalanceSheet', bs, [36, 18]); add('Projects', pj, [34, 16, 16, 16, 18, 22], 'A1:F' + pj.length);
    add('Partners', pc(D.partners, 'الشريك', -1), [30, 10, 14, 14, 14, 14, 14, 16, 16, 16]); add('Custodies', pc(D.custodies, 'حساب العهدة', 1), [30, 10, 14, 14, 14, 14, 14, 16, 16, 16]);
    add('Data', data, [12, 10, 12, 34, 40, 26, 14, 14, 10, 14, 10, 14], 'A1:L' + last); try { add('Depreciation', dpAoa(D), [34, 14, 40, 20, 16, 16, 16, 18, 18, 30]); } catch (e) { }
    // navigation links between the sheets (internal links, no external address)
    [['A3', 'قائمة الدخل', 'IncomeStatement'], ['B3', 'المركز المالي', 'BalanceSheet'], ['C3', 'المشاريع', 'Projects'], ['D3', 'الشركاء', 'Partners'], ['E3', 'العهد', 'Custodies'], ['F3', 'البيانات', 'Data']].forEach(x => { wb.Sheets.Dashboard[x[0]] = { t: 's', v: '◀ ' + x[1], l: { Target: '#' + x[2] + '!A1', Tooltip: x[1] } }; });
    { const W = wb.Sheets.Dashboard; Object.keys(W).forEach(k => { const m = /^([A-Z]+)(\d+)$/.exec(k); if (!m || typeof W[k] !== 'object' || W[k].t !== 'n') return; const c = m[1], r = +m[2]; W[k].z = (r === 7 || (c === 'E' && r >= ccR[0] && r <= ccR[1]) || (c === 'C' && r >= acR[0] && r <= acR[1])) ? '0.0%' : '#,##0.00'; }); }
    const rg = (c, r) => 'Dashboard!$' + c + '$' + r[0] + ':$' + c + '$' + r[1], col = (c, r) => { const o = []; for (let i = r[0]; i <= r[1]; i++) { const v = dash[i - 1] && dash[i - 1][c]; o.push(v && typeof v === 'object' ? v.v : (v == null ? '' : v)); } return o; };
    const charts = [];
    if (mo.length) charts.push({ type: 'col', title: 'المصروفات الشهرية', name: 'المصروف', cat: rg('A', moR), val: rg('B', moR), cats: col(0, moR), vals: col(1, moR), anchor: [6, 2, 14, 19] });
    if (cc.length) charts.push({ type: 'bar', title: 'المصروف حسب مركز التكلفة', name: 'المصروف', cat: rg('A', ccR), val: rg('B', ccR), cats: col(0, ccR), vals: col(1, ccR), anchor: [6, 20, 14, 38] });
    if (ac.length) charts.push({ type: 'pie', title: 'توزيع المصروفات حسب الحساب', name: 'المصروف', cat: rg('A', acR), val: rg('B', acR), cats: col(0, acR), vals: col(1, acR), anchor: [15, 2, 23, 19] });
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' }; (window.__xlsave ? window.__xlsave(wb, 'comprehensive-report.xlsx', charts) : XLSX.writeFile(wb, 'comprehensive-report.xlsx'));
  }
  function view() {
    const D = data(); const bar = '<div class="card">' + periodBar() + '<div class="row"><button class="btn" id="ex-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="ex-xl">⬇ Excel</button> ' + photoBtn() + '</div></div>';
    if (!D) return '<div class="card"><h3>' + T('🧾 تقرير المصروفات', '🧾 Expenses report') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file (or pull it from Daftra), then open this report.') + '</p></div>';
    return bar + '<div class="card" id="ex-body">' + report(D) + '</div>';
  }
  function bind() {
    bindPhoto();
    bindPeriod();
    const p = document.getElementById('ex-pdf'); if (p) p.onclick = () => { const D = data(); if (!D) return; printNow(report(D)); };
    const x = document.getElementById('ex-xl'); if (x) x.onclick = () => { const D0 = data(); if (D0) return xl(D0);
      const D = data(); if (!D) return; const cc = sorted(D.byCC), ac = sorted(D.byAcct), mo = Object.keys(D.byMonth).sort();
      H().download(expSheets(D), 'expenses-report.xlsx');
    };
  }
  E.tabs.push(['full', '📘 التقرير الشامل']); E.views.full = viewFull; E.binds.full = bindFull;
  E.tabs.push(['expr', '🧾 تقرير المصروفات']); E.views.expr = view; E.binds.expr = bind;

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
    lv.forEach(([k, lab, key]) => {
      const G = {}; L.forEach((l, i) => { if (rev.has(i)) return; (G[key(l)] = G[key(l)] || []).push(i); });
      Object.keys(G).forEach(g => { const ix = G[g]; if (ix.length < 2) return; if (k !== 'A' && new Set(ix.map(i => L[i].ek)).size < 2) return; const f = L[ix[0]], debit = f.drc > 0, amt = (debit ? f.drc : f.crc) / 100, low = k === 'C' && ix.every(i => !L[i].src); out.push({ k, lab, low, lines: ix.map(i => L[i]), n: ix.length, date: f.date, acct: f.code + ' - ' + f.acct, ds: (low ? T('⚠ ثقة منخفضة (لا مرجع): ', 'Low confidence (no reference): ') : '') + f.ds, amt, side: debit ? T('مدين', 'Debit') : T('دائن', 'Credit'), debit, stake: Math.round(amt * 100 * (ix.length - 1)) / 100 }); });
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
  const ASSETW = /سيار|مركب|معدات|آلات|الات|اجهز|أجهز|حاسب|كمبيوتر|لابتوب|اثاث|أثاث|عقار|مبنى|مباني|اراضي|أراضي|vehicle|\bcar\b|equipment|machin|furniture|computer|laptop|building/i;
  const RUNW = /صيانة|صيانه|اصلاح|إصلاح|قطع|وقود|بنزين|تأمين|تامين|ايجار|إيجار|رخصة|استمارة|غسيل|تأجير|maintenance|repair|fuel|insurance|rent|licen|spare/i;
  const isAcc = l => /مجمع|accumulated/i.test(l.acct) && /إهلاك|اهلاك|استهلاك|deprec/i.test(l.acct);
  const isDepE = l => !isAcc(l) && /إهلاك|اهلاك|استهلاك|deprec|amortiz/i.test(l.acct) && !/^[1-3]/.test(l.code);
  const isFix = l => /^1/.test(l.code) && !isAcc(l) && !isCust(l) && !isPartner(l) && (/أصول ثابتة|اصول ثابتة|أصل ثابت|اصل ثابت|fixed asset/i.test(l.acct) || (ASSETW.test(l.acct) && !/بنك|نقد|صندوق|عملاء|مخزون|ضريب/i.test(l.acct)));
  const lifeOf = n => /سيار|مركب|vehicle|car/i.test(n) ? 5 : /اجهز|أجهز|حاسب|كمبيوتر|لابتوب|computer|laptop/i.test(n) ? 4 : /اثاث|أثاث|furniture/i.test(n) ? 10 : /مباني|مبنى|عقار|building/i.test(n) ? 33 : 10;
  function depChecks(D) {
    const L = D.L || [], out = [], r2 = v => Math.round(v * 100) / 100, net = l => (l.dr || 0) - (l.cr || 0);
    const key = l => (l.no || ('سطر ' + l.row)) + ' | ' + l.date + ' | ' + l.code + ' - ' + l.acct;
    // 1) bought as an expense
    const g1 = {}; L.forEach(l => { if (!isExp(l) || isDepE(l) || net(l) < 1000) return; const t = l.acct + ' ' + (l.ds || ''); if (ASSETW.test(t) && !RUNW.test(t)) { const k = key(l); g1[k] = (g1[k] || 0) + net(l); } });
    Object.keys(g1).forEach(k => out.push({ lvl: 'warn', t: T('أصل محتمل مسجل كمصروف', 'Possible asset booked as expense'), d: k, a: r2(g1[k]), n: T('يبدو شراء أصل (سيارة أو معدات...) لكنه مسجل في حساب مصروف. الأصل يُسجَّل في حساب الأصول الثابتة ثم يُهلَك على سنوات عمره.', 'Looks like an asset purchase booked in an expense account.') }));
    // 2) bought under a non-fixed-asset balance sheet account
    const g2 = {}; L.forEach(l => { if (!/^1/.test(l.code) || isFix(l) || isAcc(l) || isCust(l) || isPartner(l) || net(l) < 1000) return; if (/بنك|مصرف|نقد|صندوق|خزين|عملاء|عميل|ذمم|ضريب|مخزون|bank|cash|receivable|vat|tax|inventory/i.test(l.acct)) return; const t = l.acct + ' ' + (l.ds || ''); if (ASSETW.test(t) && !RUNW.test(t)) { const k = key(l); g2[k] = (g2[k] || 0) + net(l); } });
    Object.keys(g2).forEach(k => out.push({ lvl: 'warn', t: T('أصل محتمل تحت حساب غير الأصول الثابتة', 'Possible asset under a non-fixed-asset account'), d: k, a: r2(g2[k]), n: T('الشراء ظاهر لكن ليس تحت حساب أصول ثابتة معروف. انقله إلى حساب الأصول الثابتة المناسب.', 'Purchase is not under a recognised fixed-asset account.') }));
    // 3) fixed assets and depreciation
    const fix = {}, acc = {}; let depE = 0, accCr = 0, accNet = 0; L.forEach(l => { if (isFix(l)) { const k = l.code + ' - ' + l.acct; fix[k] = (fix[k] || 0) + net(l); } else if (isAcc(l)) { const k = l.code + ' - ' + l.acct; acc[k] = (acc[k] || 0) + net(l); accCr += (l.cr || 0) - (l.dr || 0); accNet += net(l); } else if (isDepE(l)) depE += net(l); });
    const fixT = r2(Object.keys(fix).reduce((t, k) => t + Math.max(0, fix[k]), 0));
    if (fixT > 0 && depE <= 0 && accCr <= 0) out.push({ lvl: 'bad', t: T('أصول ثابتة بدون أي إهلاك مسجل في الفترة', 'Fixed assets with no depreciation recorded'), d: Object.keys(fix).filter(k => fix[k] > 0).join('، '), a: fixT, n: T('لا يوجد قيد إهلاك (مصروف إهلاك / مجمع إهلاك) داخل الفترة المحمّلة. قد يكون مسجلًا في فترة أخرى لم تُحمَّل.', 'No depreciation entry inside the loaded period.') });
    if (depE > 0 && accCr <= 0) out.push({ lvl: 'bad', t: T('مصروف إهلاك بدون مجمع إهلاك', 'Depreciation expense with no accumulated depreciation'), d: T('مصروف الإهلاك ', 'Expense ') + fmt(depE), a: r2(depE), n: T('الإهلاك يجب أن يقابله دائن في حساب "مجمع الإهلاك" وليس في حساب آخر.', 'The credit must go to an accumulated depreciation account.') });
    Object.keys(acc).forEach(k => { if (acc[k] > 0.005) out.push({ lvl: 'bad', t: T('مجمع الإهلاك رصيده مدين (إشارة معكوسة)', 'Accumulated depreciation has a debit balance (wrong sign)'), d: k, a: r2(acc[k]), n: T('مجمع الإهلاك حساب دائن بطبيعته. رصيد مدين يعني أن القيد معكوس.', 'It should normally carry a credit balance.') }); });
    if (fixT > 0 && accCr > fixT + 0.005) out.push({ lvl: 'bad', t: T('مجمع الإهلاك أكبر من تكلفة الأصول', 'Accumulated depreciation exceeds asset cost'), d: T('المجمع ', 'Accumulated ') + fmt(accCr) + T(' مقابل تكلفة ', ' vs cost ') + fmt(fixT), a: r2(accCr - fixT), n: T('لا يمكن أن يزيد المجمع عن التكلفة. راجع المبلغ.', 'Cannot exceed cost.') });
    // 4) per entry: wrong credit account / unequal amounts
    const ent = {}; L.forEach(l => { const k = l.ek || l.no; (ent[k] = ent[k] || []).push(l); });
    Object.keys(ent).forEach(k => { const es = ent[k], de = es.filter(isDepE).reduce((t, l) => t + net(l), 0); if (de <= 0) return; const toAcc = es.filter(isAcc).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0), toFix = es.filter(isFix).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0), no = es[0].no || ('سطر ' + es[0].row);
      if (toFix > 0.005 && toAcc <= 0.005) out.push({ lvl: 'bad', t: T('الإهلاك مُقيَّد على حساب الأصل نفسه وليس مجمع الإهلاك', 'Depreciation credited to the asset account itself'), d: T('قيد ', 'Entry ') + no + ' | ' + es[0].date, a: r2(toFix), n: T('الأفضل إبقاء تكلفة الأصل كما هي وتسجيل الإهلاك في "مجمع الإهلاك".', 'Better to keep cost and use an accumulated depreciation account.') });
      else if (toAcc > 0.005 && Math.abs(toAcc - de) > 0.01) out.push({ lvl: 'bad', t: T('مبلغ مصروف الإهلاك لا يساوي مجمع الإهلاك في نفس القيد', 'Depreciation expense differs from accumulated in the same entry'), d: T('قيد ', 'Entry ') + no + ' | ' + es[0].date, a: r2(Math.abs(toAcc - de)), n: T('المصروف ' + fmt(de) + ' والمجمع ' + fmt(toAcc) + '.', 'Expense ' + fmt(de) + ' vs accumulated ' + fmt(toAcc) + '.') }); });
    // proposal: depreciation entry per fixed asset account, only for assets with no depreciation in the period
    const m0 = D.from ? new Date(D.from) : null, m1 = D.to ? new Date(D.to) : null, months = (m0 && m1 && !isNaN(m0) && !isNaN(m1)) ? Math.max(1, (m1.getFullYear() - m0.getFullYear()) * 12 + m1.getMonth() - m0.getMonth() + 1) : 1;
    const prop = []; if (depE <= 0 && accCr <= 0) Object.keys(fix).filter(k => fix[k] > 0).forEach(k => { const life = lifeOf(k), amt = r2(fix[k] / (life * 12) * months); const nm = k.replace(/^\S+ - /, ''); prop.push({ asset: k, cost: r2(fix[k]), life, months, amt, dr: T('مصروف إهلاك ' + nm, 'Depreciation expense - ' + nm), cr: T('مجمع إهلاك ' + nm, 'Accumulated depreciation - ' + nm) }); });
    return { items: out, prop, fixT, depE: r2(depE), accCr: r2(accCr), months };
  }
  window.__DEPCHK = depChecks;
  function depSection(D) {
    const R = depChecks(D), lc = { bad: '#c2185b', warn: '#ff7f0e' };
    let b = '';
    if (!R.items.length && !R.prop.length) b = '<p style="color:#0b6e4f;font-weight:700;margin:0">' + T('لم أجد ملاحظات على الأصول الثابتة والإهلاك في الفترة المحمّلة (فحص آلي على الأسماء والأكواد، وليس بديلًا عن مراجعتك).', 'No fixed-asset or depreciation findings in the loaded period.') + '</p>';
    else {
      if (R.items.length) b += tbl([T('الملاحظة', 'Finding'), T('القيد / الحساب', 'Entry / account'), T('المبلغ', 'Amount'), T('الشرح', 'Explanation')], R.items.map(x => ['<b style="color:' + lc[x.lvl] + '">' + esc(x.t) + '</b>', esc(x.d), fmt(x.a), esc(x.n)]));
      R.prop.forEach(p => { b += '<div style="margin-top:10px;border:1px dashed #14285a;border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.9"><b>' + T('هل تعمل إهلاك؟', 'Record depreciation?') + '</b> ' + T('الأصل: ', 'Asset: ') + esc(p.asset) + T(' (التكلفة ', ' (cost ') + fmt(p.cost) + ')<br>' + T('قيد مقترح عن ', 'Proposed entry for ') + p.months + T(' شهر: مدين ', ' month(s): debit ') + esc(p.dr) + ' ' + fmt(p.amt) + T(' / دائن ', ' / credit ') + esc(p.cr) + ' ' + fmt(p.amt) + '<br><small>' + T('افتراضات: قسط ثابت، عمر ' + p.life + ' سنوات، بدون قيمة متبقية. قل لي العمر الصحيح لأعدّل المبلغ. لن أسجّل أي شيء بدون موافقتك الصريحة.', 'Assumptions: straight line, ' + p.life + ' years, no residual value. Nothing is posted without your explicit yes.') + '</small></div>'; });
    }
    return sec(T('فحص الأصول الثابتة والإهلاك', 'Fixed assets and depreciation check'), b + '<div style="font-size:11px;color:#555;margin-top:6px;line-height:1.7">' + T('الفحص يعتمد على أسماء الحسابات والبيان داخل الفترة المحمّلة فقط. هذه تنبيهات للمراجعة وليست أخطاء مؤكدة.', 'The check relies on account names and narration inside the loaded period only. These are review flags, not confirmed errors.') + '</div>');
  }
  // ---- mini balance sheet for one activity (cost center and/or keyword), built from the loaded journal lines
  const ACT = { cc: '', kw: '', pp: '', inc: '' };
  const nrm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const roleOf = l => { const a = l.acct || ''; return isAcc(l) ? 'مجمع إهلاك' : /مدير|manager/i.test(a) && !/^[4-6]/.test(l.code) ? 'مدير' : isCust(l) ? 'عهدة' : isPartner(l) ? 'شريك' : (/^1/.test(l.code) && /بنك|مصرف|نقد|صندوق|خزين|bank|cash|treasury/i.test(a)) ? 'نقد/بنك' : /^4/.test(l.code) ? 'إيراد' : isExp(l) ? 'مصروف' : /^1/.test(l.code) ? 'أصل' : /^2/.test(l.code) ? 'التزام' : /^3/.test(l.code) ? 'ملكية' : 'أخرى'; };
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
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13px;line-height:1.9;margin:8px 0"><b>' + T('بالكلام العادي: ', 'In plain words: ') + '</b>' + T('الصرف الفعلي للنشاط: مصروفات ' + fmt(R.exp) + (R.cap ? ' + شراء أصول ' + fmt(R.cap) + ' (ليست مصروفًا)' : '') + '. جدول "ملخص فني" تحت يجمع المدين والدائن لكل أسطر القيود، فرقمه أكبر بكثير ولا يعني أنه صُرف.', 'Actual spend of the activity: expenses ' + fmt(R.exp) + '. The technical summary below adds debit and credit of whole entries, so it is much bigger and is not spend.') + '</div>';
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
    sm.push(['الإجمالي', FM('SUM(B5:B15)', R.dr), FM('SUM(C5:C15)', R.cr), FM('B16-C16', R.dr - R.cr)], [], ['صافي النشاط (إيراد − مصروف لأسطر النشاط)', FM('SUMIFS(' + RG('I') + ',' + RG('E') + ',"إيراد",' + RG('J') + ',"نعم")-SUMIFS(' + RG('H') + ',' + RG('E') + ',"إيراد",' + RG('J') + ',"نعم")-(SUMIFS(' + RG('H') + ',' + RG('E') + ',"مصروف",' + RG('J') + ',"نعم")-SUMIFS(' + RG('I') + ',' + RG('E') + ',"مصروف",' + RG('J') + ',"نعم"))', R.rev - R.exp)], [], ['إعداد: أحمد المغازي ومحمد اللواتي']);
    const wb = XLSX.utils.book_new(), w1 = XLSX.utils.aoa_to_sheet(sm), w2 = XLSX.utils.aoa_to_sheet(rows); w1['!cols'] = [40, 16, 16, 20].map(x => ({ wch: x })); w2['!cols'] = [12, 10, 12, 34, 12, 40, 22, 14, 14, 12].map(x => ({ wch: x }));
    XLSX.utils.book_append_sheet(wb, w1, 'Summary'); XLSX.utils.book_append_sheet(wb, w2, 'Lines'); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'activity-report.xlsx') : XLSX.writeFile(wb, 'activity-report.xlsx'));
  }
  function viewAct() {
    const D = data(); if (!D) return '<div class="card"><h3>' + T('🧊 ميزانية مصغرة لنشاط', 'Activity mini balance sheet') + '</h3><p>' + T('ارفع ملف القيود أو اسحبه من دفترة أولًا.', 'Load the journal entries first.') + '</p></div>';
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
  function notesReport(D) {
    const G = dupGroups(D.L), DT = dupTotals(G), lines = DT.lines;
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('تقرير الملاحظات (تكرارات محتملة، وليست أخطاء مؤكدة)', 'Review report (possible repeats, not confirmed errors)') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + card(T('عدد المجموعات المشتبه بها', 'Suspected groups'), G.length, '#c2185b') + card(T('عدد الأسطر داخلها', 'Lines inside them'), lines, '#1f77b4') + card(T('المعرّض للتكرار: طرف المدين', 'At stake: debit side'), fmt(DT.dr), '#d62728') + card(T('المعرّض للتكرار: طرف الدائن', 'At stake: credit side'), fmt(DT.cr), '#ff7f0e') + '</div>';
    const DEP = depSection(D);
    if (!G.length) return h + DEP + '<p style="color:#0b6e4f;font-weight:700">' + T('لا توجد تكرارات مشتبه بها في الفترة المحمّلة.', 'No suspected repeats in the loaded period.') + '</p>' + foot() + '</div>';
    [['A', '#c2185b'], ['B', '#ff7f0e'], ['C', '#7f7f7f']].forEach(([k, col]) => {
      const gs = G.filter(g => g.k === k); if (!gs.length) return;
      h += sec(gs[0].lab + ' (' + gs.length + ')', tbl([T('القيد', 'Entry'), T('التاريخ', 'Date'), T('الحساب', 'Account'), T('البيان', 'Narration'), T('الطرف', 'Side'), T('المبلغ', 'Amount'), T('عدد التكرار', 'Count'), T('سطر الملف', 'File rows'), T('المبلغ المعرّض', 'At stake')], gs.map(g => [esc(g.lines.map(l => l.no || ('سطر ' + l.row)).filter((v, i, a) => a.indexOf(v) === i).join('، ')), esc(g.date), esc(g.acct), esc(g.ds), g.side, fmt(g.amt), g.n, esc(g.lines.map(l => l.row).join('، ')), fmt(g.stake)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '', '', '', '', '', '<b>' + gs.reduce((t, g) => t + g.n, 0) + '</b>', '', '<b>' + T('مدين ', 'Dr ') + fmt(gs.filter(g => g.debit).reduce((t, g) => t + g.stake, 0)) + ' / ' + T('دائن ', 'Cr ') + fmt(gs.filter(g => !g.debit).reduce((t, g) => t + g.stake, 0)) + '</b>']])));
    });
    return h + DEP + '<div style="font-size:11px;color:#555;line-height:1.7;margin-top:8px">' + T('طريقة القراءة: كل صف مجموعة أسطر متشابهة. المبلغ المعرّض = المبلغ × (عدد التكرار − 1)، ويظهر طرف المدين وطرف الدائن منفصلين لأن القيد المزدوج يظهر على الطرفين. كل مستوى (أ/ب/ج) يُفحص بشكل مستقل وقد يتكرر السطر نفسه في أكثر من مستوى، لكن الأرقام الإجمالية في الأعلى تعدّ كل سطر مرة واحدة. استُبعدت أزواج العكس (نفس المبلغ بطرف معاكس). هذه تكرارات محتملة وليست خطأ مؤكدًا: قد يكون السطران حقيقيين، راجع القيد.', 'How to read: each row is a group of similar lines. At stake = amount × (count − 1), debit and credit sides are shown separately because a doubled entry appears on both. Each level (A/B/C) is checked independently and a line can appear in more than one level, but the headline totals count each line once. Reversal pairs (same amount, opposite side) are excluded. These are possible repeats, not confirmed errors: both lines may be genuine; check the entry.') + '</div>' + foot() + '</div>';
  }
  function notesXl(D) {
    const G = dupGroups(D.L), hd = ['النوع', 'القيد', 'التاريخ', 'الحساب', 'البيان', 'الطرف', 'المبلغ', 'عدد التكرار', 'سطر الملف', 'المبلغ المعرّض (مبلغ × (عدد − 1))'];
    const rows = [['تقرير الملاحظات (تكرارات مشتبه بها)'], ['من', D.from, 'إلى', D.to], [], hd];
    G.forEach(g => { const r = rows.length + 1; rows.push([g.lab, g.lines.map(l => l.no || ('سطر ' + l.row)).filter((v, i, a) => a.indexOf(v) === i).join(', '), g.date, g.acct, g.ds, g.side, g.amt, g.n, g.lines.map(l => l.row).join(', '), { t: 'n', f: 'G' + r + '*(H' + r + '-1)', v: g.stake }]); });
    const last = rows.length, DT = dupTotals(G);
    rows.push([], ['المعرّض للتكرار: طرف المدين (كل سطر مرة واحدة)', '', '', '', '', '', '', '', '', DT.dr], ['المعرّض للتكرار: طرف الدائن (كل سطر مرة واحدة)', '', '', '', '', '', '', '', '', DT.cr], ['ملاحظة: تكرارات محتملة وليست أخطاء مؤكدة. المستويات أ/ب/ج مستقلة وقد تتداخل.'], [], ['إعداد: أحمد المغازي ومحمد اللواتي']);
    const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [34, 12, 12, 36, 40, 8, 14, 10, 16, 20].map(x => ({ wch: x }));
    const det = [['النوع', 'القيد', 'التاريخ', 'الحساب', 'البيان', 'مدين', 'دائن', 'سطر الملف', 'المصدر']]; G.forEach(g => g.lines.forEach(l => det.push([g.lab, l.no, l.date, l.code + ' - ' + l.acct, l.ds, +l.dr || 0, +l.cr || 0, l.row || '', l.src || ''])));
    det.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); const w2 = XLSX.utils.aoa_to_sheet(det); w2['!cols'] = [34, 12, 12, 36, 40, 12, 12, 10, 14].map(x => ({ wch: x }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Notes'); XLSX.utils.book_append_sheet(wb, w2, 'Lines'); { const R = depChecks(D), dp = [['فحص الأصول الثابتة والإهلاك (تنبيهات للمراجعة، لا تسجيل)'], ['الملاحظة', 'القيد / الحساب', 'المبلغ', 'الشرح']]; R.items.forEach(x => dp.push([x.t, x.d, x.a, x.n])); dp.push([], ['قيد إهلاك مقترح (لا يُسجَّل بدون موافقتك)', 'مدين', 'دائن', 'المبلغ', 'العمر (سنة)', 'الأشهر']); R.prop.forEach(p => dp.push([p.asset, p.dr, p.cr, p.amt, p.life, p.months])); dp.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); const w3 = XLSX.utils.aoa_to_sheet(dp); w3['!cols'] = [44, 40, 30, 14, 12, 10].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w3, 'Depreciation'); } wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' }; (window.__xlsave ? window.__xlsave(wb, 'review-notes.xlsx') : XLSX.writeFile(wb, 'review-notes.xlsx'));
  }
  function viewNotes() {
    const D = data(); if (!D) return '<div class="card"><h3>' + T('🔎 تقرير الملاحظات', '🔎 Review report') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم افتح هذا التقرير.', 'Upload the journal entries file (or pull it from Daftra), then open this report.') + '</p></div>';
    return '<div class="card">' + periodBar() + '<div class="row"><button class="btn" id="nt-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="nt-xl">⬇ Excel</button></div></div><div class="card" id="ex-body">' + notesReport(D) + '</div>';
  }
  function bindNotes() {
    bindPeriod();
    const p = document.getElementById('nt-pdf'); if (p) p.onclick = () => { const D = data(); if (D) printNow(notesReport(D)); };
    const x = document.getElementById('nt-xl'); if (x) x.onclick = () => { const D = data(); if (D) notesXl(D); };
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
    const S = { n: keys.length, rev: 0, exp: 0, cap: 0, vat: 0, liab: 0, pay: {}, oth: 0, move: 0 };
    keys.forEach(k => by[k].forEach(l => { const r = roleOf(l), n = (l.dr || 0) - (l.cr || 0); S.move += l.dr || 0;
      if (r === 'مصروف') S.exp += n; else if (r === 'إيراد') S.rev -= n; else if (r === 'أصل') { if (isVat(l)) S.vat += n; else S.cap += n; } else if (r === 'التزام') S.liab -= n;
      else if (PAYR.includes(r)) { const a = l.code + ' - ' + l.acct; S.pay[a] = S.pay[a] || { r, v: 0 }; S.pay[a].v -= n; } else S.oth += n; }));
    return S;
  }
  const uniq = a => a.filter((v, i) => a.indexOf(v) === i);
  function dvWords(es) {
    const what = [], pay = {}, liab = []; let amt = 0, rv = 0;
    es.forEach(l => { const r = roleOf(l), n = (l.dr || 0) - (l.cr || 0);
      if (r === 'مصروف' || (r === 'أصل' && !isVat(l))) { amt += n; if (n > 0) what.push(l.acct); } else if (r === 'إيراد') rv -= n;
      else if (PAYR.includes(r)) { if (Math.abs(n) > 0.004) pay[l.acct] = (pay[l.acct] || 0) - n; } else if (r === 'التزام' && n < 0) liab.push(l.acct); });
    const d = (es.find(l => l.ds) || {}).ds || '', p = [];
    if (Math.abs(rv) > 0.004) p.push(T('إيراد ', 'Revenue ') + fmt(rv));
    if (Math.abs(amt) > 0.004) p.push(T('صُرف ', 'Spent ') + fmt(amt) + T(' على ', ' on ') + uniq(what).slice(0, 3).join('، '));
    const pk = Object.keys(pay); if (pk.length) p.push(T('الحركة من/إلى: ', 'Via: ') + pk.slice(0, 3).map(a => a + ' (' + (pay[a] >= 0 ? T('دفع ', 'paid ') : T('استلم ', 'received ')) + fmt(Math.abs(pay[a])) + ')').join('، '));
    if (liab.length) p.push(T('آجل على ', 'On credit with ') + uniq(liab).slice(0, 2).join('، '));
    return p.join(' | ') + (d ? ' | ' + String(d).slice(0, 90) : '');
  }
  const mainAcct = es => { let b = null, bv = -1; es.forEach(l => { const r = roleOf(l); if (['مصروف', 'أصل', 'إيراد', 'التزام'].includes(r) && !isVat(l)) { const v = (l.dr || 0) + (l.cr || 0); if (v > bv) { bv = v; b = l; } } }); if (!b) es.forEach(l => { const v = (l.dr || 0) + (l.cr || 0); if (v > bv) { bv = v; b = l; } }); return b ? b.code + ' - ' + b.acct : '-'; };
  const dvEntNo = es => es[0].no || ('سطر ' + es[0].row);
  const dvStat = (S) => ({ spent: S.exp + S.cap + S.vat });
  function dvTie(D, A) {
    const L = D.L || [], all = dvStats(A.keys, A.by), rows = [], tot = { n: 0, exp: 0, cap: 0, vat: 0, rev: 0 };
    DV.divs.forEach(d => { const ks = A.keys.filter(k => A.asg[k] === d.id), S = dvStats(ks, A.by); rows.push({ name: d.name, S }); });
    const un = dvStats(A.un, A.by), cf = dvStats(A.conf.map(c => c.k), A.by); rows.push({ name: T('غير موزّع', 'Unassigned'), S: un, warn: A.un.length > 0 }); rows.push({ name: T('متعارض (أكثر من نشاط)', 'Conflicting'), S: cf, warn: A.conf.length > 0 });
    rows.forEach(r => ['n', 'exp', 'cap', 'vat', 'rev'].forEach(f => tot[f] += r.S[f]));
    const seen = new Set(); let dup = 0; A.keys.forEach(k => { const c = (A.asg[k] ? 1 : 0) + (A.conf.some(x => x.k === k) ? 1 : 0) + (A.un.includes(k) ? 1 : 0); if (c !== 1) dup++; seen.add(k); });
    const close = f => Math.abs(tot[f] - all[f]) < 0.01, ok = tot.n === all.n && close('exp') && close('cap') && close('vat') && close('rev') && dup === 0;
    return { rows, all, tot, ok, dup, lines: L.length };
  }
  const dvCards = S => '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">' + card(T('الإيراد', 'Revenue'), fmt(S.rev), '#2ca02c') + card(T('المصروفات', 'Expenses'), fmt(S.exp), '#d62728') + card(T('صافي النتيجة', 'Net'), fmt(S.rev - S.exp), S.rev - S.exp >= 0 ? '#0b6e4f' : '#c2185b') + card(T('أصول (ليست مصروفًا)', 'Assets (not expense)'), fmt(S.cap), '#1f77b4') + card(T('ضريبة مدخلات', 'Input VAT'), fmt(S.vat), '#7f7f7f') + '</div>';
  function dvDivReport(d, A, D) {
    const ks = A.keys.filter(k => A.asg[k] === d.id), S = dvStats(ks, A.by), tt = S.exp + S.cap + S.vat;
    let h = '<div style="margin:16px 0;page-break-before:always"><h2 style="color:#14285a;margin:0">' + T('ميزانية مصغرة: ', 'Mini balance sheet: ') + esc(d.name) + '</h2><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + T(' | عدد القيود: ', ' | entries: ') + S.n + '</div>';
    if (!S.n) return h + '<p>' + T('لا توجد قيود موزّعة على هذا النشاط بعد. أضف قواعد في الأعلى.', 'No entries assigned yet.') + '</p></div>';
    h += dvCards(S);
    h += '<div style="background:#f1f5f9;border-radius:8px;padding:10px;font-size:13px;line-height:1.9;margin:8px 0"><b>' + T('بالكلام العادي: ', 'In plain words: ') + '</b>' + T('النشاط صرف فعليًا ' + fmt(S.exp) + ' مصروفات' + (S.cap ? ' + ' + fmt(S.cap) + ' شراء أصول (ليست مصروفًا)' : '') + (S.vat ? ' + ' + fmt(S.vat) + ' ضريبة قيمة مضافة مدخلات (تُسترد وليست مصروفًا)' : '') + '. إجمالي ما خرج للأطراف الخارجية ' + fmt(tt) + '.' + (S.rev ? ' وإيراد النشاط ' + fmt(S.rev) + '.' : ' ولا يوجد إيراد مسجّل على هذا النشاط.') + ' الأرقام هنا هي المصروف الفعلي فقط، وليست مجاميع المدين والدائن للقيود.', 'The division actually spent the amounts above. These are real spend figures, not debit/credit totals.') + '</div>';
    const pr = Object.keys(S.pay).map(a => [esc(a), esc(S.pay[a].r), S.pay[a].v >= 0 ? fmt(S.pay[a].v) : '', S.pay[a].v < 0 ? fmt(-S.pay[a].v) : '']);
    if (S.liab || pr.length) h += sec(T('من أين دُفع؟ (المدفوع من كل حساب)', 'Who paid'), tbl([T('الحساب', 'Account'), T('النوع', 'Type'), T('دفع لصالح النشاط', 'Paid for the activity'), T('استلم / سحب', 'Received / withdrew')], pr.concat(S.liab ? [[T('موردون (آجل، لم يُسدد في هذه القيود)', 'Suppliers (on credit)'), '', fmt(S.liab), '']] : [])) + '<p style="font-size:11px;color:#555;margin:4px 0">' + T('"دفع لصالح النشاط" يعني أن هذا الحساب (بنك أو شريك أو عهدة) خرجت منه الفلوس للنشاط. لو الحساب شريك فهذا مبلغ له عند الشركة.', 'Credit side = money came out of that account.') + '</p>');
    const bars0 = [[T('الإيراد', 'Revenue'), S.rev, '#2ca02c'], [T('المصروفات', 'Expenses'), S.exp, '#d62728'], [T('أصول', 'Assets'), S.cap, '#1f77b4']].concat(Object.keys(S.pay).slice(0, 6).map(a => [a, S.pay[a].v, '#ff7f0e'])); h += '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin:8px 0">' + bars(bars0) + '</div>';
    h += sec(T('كل قيد بالكلام (' + S.n + ')', 'Entries in words'), tbl([T('التاريخ', 'Date'), T('القيد', 'No.'), T('ماذا حدث', 'What happened')], ks.slice(0, 500).map(k => [esc(A.by[k][0].date), esc(dvEntNo(A.by[k])), esc(dvWords(A.by[k]))])));
    return h + '</div>';
  }
  function dvReport(D, pr) {
    const A = dvAssign(D.L || []), TI = dvTie(D, A);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('فصل الأنشطة: ميزانية مصغرة لكل نشاط', 'Division split: mini balance sheet per division') + '</h1><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + '</div>' + warnBox(D);
    h += sec(T('مطابقة: مجموع الأنشطة = كل دفتر الأستاذ', 'Tie-out: divisions add up to the whole ledger'), tbl([T('النشاط', 'Division'), T('عدد القيود', 'Entries'), T('مصروفات', 'Expenses'), T('أصول', 'Assets'), T('ضريبة مدخلات', 'Input VAT'), T('إيراد', 'Revenue')], TI.rows.map(r => [(r.warn ? '<b style="color:#c2185b">' : '') + esc(r.name) + (r.warn ? '</b>' : ''), r.S.n, fmt(r.S.exp), fmt(r.S.cap), fmt(r.S.vat), fmt(r.S.rev)]).concat([['<b>' + T('مجموع الأنشطة', 'Sum of divisions') + '</b>', '<b>' + TI.tot.n + '</b>', '<b>' + fmt(TI.tot.exp) + '</b>', '<b>' + fmt(TI.tot.cap) + '</b>', '<b>' + fmt(TI.tot.vat) + '</b>', '<b>' + fmt(TI.tot.rev) + '</b>'], ['<b>' + T('كل الدفتر', 'Whole ledger') + '</b>', '<b>' + TI.all.n + '</b>', '<b>' + fmt(TI.all.exp) + '</b>', '<b>' + fmt(TI.all.cap) + '</b>', '<b>' + fmt(TI.all.vat) + '</b>', '<b>' + fmt(TI.all.rev) + '</b>']])) + '<div style="font-size:12px;margin-top:6px;color:' + (TI.ok ? '#0b6e4f' : '#c2185b') + '">' + (TI.dup ? T('تحذير: ' + TI.dup + ' قيد محسوب أكثر من مرة أو لا مكان له.', 'Warning: some entries counted twice or nowhere.') : T('كل قيد محسوب في مكان واحد فقط.', 'Every entry is counted in exactly one place.')) + ' ' + (TI.ok ? T('المجاميع تطابق الدفتر كله.', 'Totals match the whole ledger.') : T('المجاميع لا تطابق: راجع.', 'Totals do not match.')) + (A.un.length ? T(' المبلغ غير الموزّع ' + fmt(TI.rows[DV.divs.length].S.exp + TI.rows[DV.divs.length].S.cap) + ' (' + A.un.length + ' قيد) يحتاج قرارك.', ' Unassigned amounts need your decision.') : T(' لا توجد قيود غير موزّعة.', ' Nothing unassigned.')) + '</div>');
    DV.divs.forEach(d => { h += dvDivReport(d, A, D); });
    h += '<div style="font-size:11px;color:#555;line-height:1.7;margin-top:8px">' + T('طريقة التوزيع: كل قيد يذهب إلى نشاط واحد حسب القواعد المحفوظة (مركز التكلفة أقوى، ثم الحساب، ثم الكلمة). لو تعارضت قاعدتان من نفس القوة يظهر القيد في "متعارض". ما لا تنطبق عليه قاعدة يظهر في "غير موزّع".', 'Each entry goes to one division by saved rules.') + '</div>';
    return h + foot() + '</div>';
  }
  function dvXl(D) {
    const A = dvAssign(D.L || []), TI = dvTie(D, A), wb = XLSX.utils.book_new(), sm = [['فصل الأنشطة'], ['من', D.from, 'إلى', D.to], [], ['النشاط', 'عدد القيود', 'مصروفات', 'أصول', 'ضريبة مدخلات', 'إيراد']];
    TI.rows.forEach(r => sm.push([r.name, r.S.n, r.S.exp, r.S.cap, r.S.vat, r.S.rev])); sm.push(['مجموع الأنشطة', TI.tot.n, TI.tot.exp, TI.tot.cap, TI.tot.vat, TI.tot.rev], ['كل الدفتر', TI.all.n, TI.all.exp, TI.all.cap, TI.all.vat, TI.all.rev], [], ['إعداد: أحمد المغازي ومحمد اللواتي']);
    const w0 = XLSX.utils.aoa_to_sheet(sm); w0['!cols'] = [30, 12, 16, 16, 16, 16].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w0, 'Summary');
    const sheet = (nm, ks) => { const rows = [['التاريخ', 'القيد', 'ماذا حدث', 'مصروفات', 'أصول', 'ضريبة مدخلات', 'إيراد']]; ks.forEach(k => { const S = dvStats([k], A.by); rows.push([String(A.by[k][0].date), String(dvEntNo(A.by[k])), dvWords(A.by[k]), S.exp, S.cap, S.vat, S.rev]); }); const w = XLSX.utils.aoa_to_sheet(rows); w['!cols'] = [12, 10, 90, 14, 14, 14, 14].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, w, nm.replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 28)); };
    DV.divs.forEach((d, i) => sheet(d.name, A.keys.filter(k => A.asg[k] === d.id))); sheet('غير موزّع', A.un); if (A.conf.length) sheet('متعارض', A.conf.map(c => c.k));
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'activities-split.xlsx') : XLSX.writeFile(wb, 'activities-split.xlsx'));
  }
  function viewDv() {
    const D = data(); if (!D) return '<div class="card"><h3>' + T('🏢 فصل الأنشطة', 'Division split') + '</h3><p>' + T('ارفع ملف القيود أو اسحبه من دفترة أولًا.', 'Load the journal entries first.') + '</p></div>';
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
    ['أجهزة حاسب وطابعات', /حاسب|كمبيوتر|لابتوب|طابع|طباع|printer|computer|laptop|server|سيرفر/i, 4], ['معدات وآلات وأجهزة', /معدات|آلات|الات|اجهز|أجهز|تكييف|مكيف|equipment|machin|device/i, 10],
    ['أثاث وتجهيزات', /اثاث|أثاث|furniture|ديكور|تجهيز/i, 10], ['مباني', /مباني|مبنى|عقار|building/i, 33]];
  let DPS = (() => { try { const j = JSON.parse(localStorage.getItem(DPK)); if (j && j.life) return j; } catch (e) { } return { life: {}, cap: 1000, dec: {} }; })();
  const dpSave = () => { try { localStorage.setItem(DPK, JSON.stringify(DPS)); } catch (e) { } };
  const dpLife = c => { if (DPS.life[c] != null && DPS.life[c] !== '') return +DPS.life[c]; const d = DPCLS.find(x => x[0] === c); return d ? d[2] : 10; };
  const mi = d => { const p = String(d).slice(0, 7).split('-'); return (+p[0]) * 12 + (+p[1]) - 1; };
  const miStr = x => Math.floor(x / 12) + '-' + String(x % 12 + 1).padStart(2, '0');
  function dpData(D) {
    const S = window.__STMT; if (!S || !S.lines || !D) return null; let L0; try { L0 = S.lines(); } catch (e) { return null; } if (!L0) return null;
    L0 = L0.filter(l => /^\d{4}-\d{2}/.test(String(l.date))); const from = D.from || '', to = D.to || '';
    if (!from || !to) return null; const m0 = mi(from), m1 = mi(to), net = l => (l.dr || 0) - (l.cr || 0), r2 = v => Math.round(v * 100) / 100;
    const items = [], disp = []; let bookedOpen = 0, bookedPer = 0; const bookedM = {};
    L0.forEach(l => {
      if (isFix(l)) { const n = net(l), t = l.acct + ' ' + (l.ds || ''); if (n > 0.004) { const cls = (DPCLS.find(x => x[1].test(t)) || [lifeOf(l.acct) ? 'أصول ثابتة أخرى' : ''])[0]; items.push({ key: [l.no || l.row, l.date, l.code, n].join('|'), date: l.date, no: l.no || ('سطر ' + l.row), acct: l.code + ' - ' + l.acct, desc: l.ds || '', cost: n, cls }); } else if (n < -0.004) disp.push({ date: l.date, no: l.no || ('سطر ' + l.row), acct: l.code + ' - ' + l.acct, v: -n }); }
      else if (isAcc(l)) { const c = (l.cr || 0) - (l.dr || 0); if (l.date < from) bookedOpen += c; else if (l.date <= to) bookedPer += c; }
      if (isDepE(l)) { const k = String(l.date).slice(0, 7); bookedM[k] = (bookedM[k] || 0) + net(l); }
    });
    const accAt = (it, m) => { const life = dpLife(it.cls); if (!life || it.state !== 'dep') return 0; const el = m - mi(it.date) + 1; return Math.min(it.cost, Math.max(0, it.cost / (life * 12) * el)); };
    const mths = []; for (let m = m0; m <= m1; m++) mths.push(m);
    items.forEach(it => { const life = dpLife(it.cls), dec = DPS.dec[it.key]; it.life = life;
      it.state = !life ? 'no' : dec || (DPS.cap > 0 && it.cost < DPS.cap ? 'no' : 'dep');
      it.why = !life ? T('لا يُهلك (' + it.cls + ')', 'Not depreciated') : (dec === 'no' ? T('استبعدته أنت', 'Excluded by you') : dec === 'dep' ? T('أهلكته بقرارك', 'Depreciated by your decision') : (it.state === 'no' ? T('أقل من حد الرسملة ' + fmt(DPS.cap) + ': يُعامل كمصروف محتمل، راجعه', 'Below capitalisation limit') : ''));
      it.inOpen = mi(it.date) < m0; it.inPer = !it.inOpen && mi(it.date) <= m1; it.future = mi(it.date) > m1;
      it.openAcc = it.inOpen ? accAt(it, m0 - 1) : 0; it.closeAcc = it.future ? 0 : accAt(it, m1); it.charge = it.closeAcc - it.openAcc; it.full = it.state === 'dep' && it.life && it.closeAcc >= it.cost - 0.005; it.nbv = it.future ? 0 : it.cost - it.closeAcc; });
    const live = items.filter(i => !i.future), cls = {};
    live.forEach(i => { const o = cls[i.cls] = cls[i.cls] || { cls: i.cls, life: i.life, openCost: 0, add: 0, openAcc: 0, charge: 0, closeAcc: 0 }; if (i.inOpen) o.openCost += i.cost; else o.add += i.cost; o.openAcc += i.openAcc; o.charge += i.charge; o.closeAcc += i.closeAcc; });
    const dispT = disp.filter(x => x.date >= from && x.date <= to).reduce((t, x) => t + x.v, 0), dispPrev = disp.filter(x => x.date < from).reduce((t, x) => t + x.v, 0);
    const T0 = { openCost: 0, add: 0, openAcc: 0, charge: 0, closeAcc: 0 }; Object.keys(cls).forEach(k => Object.keys(T0).forEach(f => T0[f] += cls[k][f]));
    const monthly = mths.map(m => { const calc = live.reduce((t, i) => t + (i.state === 'dep' && i.life && mi(i.date) <= m ? Math.max(0, accAt(i, m) - (mi(i.date) <= m - 1 ? accAt(i, m - 1) : 0)) : 0), 0), bk = bookedM[miStr(m)] || 0; return { m: miStr(m), calc, bk, diff: calc - bk }; });
    const closeBooked = bookedOpen + bookedPer, unbookedClose = T0.closeAcc - closeBooked;
    return { items: live, future: items.filter(i => i.future), cls: Object.keys(cls).map(k => cls[k]), T: T0, disp, dispT, dispPrev, bookedOpen, bookedPer, closeBooked, unbookedClose, openGap: T0.openAcc - bookedOpen, perGap: T0.charge - bookedPer, monthly, from, to, nItems: items.length, full: live.filter(i => i.full).length, small: live.filter(i => i.state === 'no' && i.life).length, hasAssets: items.length > 0 };
  }
  function dpHtml(D, edit) {
    const P = dpData(D); if (!P) return '';
    let h = '<div style="margin:16px 0"><h2 style="color:#14285a;margin:0 0 4px">' + T('إيضاح: جدول الإهلاك (الأصول الثابتة)', 'Note: Depreciation schedule (fixed assets)') + '</h2><div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(P.from) + ' → ' + esc(P.to) + '</div>';
    if (!P.hasAssets) return h + '<p>' + T('لم أجد في الدفتر المحمّل أي شراء أصول ثابتة. لا يوجد جدول إهلاك.', 'No fixed-asset purchases found.') + '</p></div>';
    const tb = P.T, nb = tb.openCost + tb.add - tb.openAcc - tb.charge;
    h += tbl([T('الفئة', 'Class'), T('العمر (سنة)', 'Life'), T('تكلفة أول الفترة', 'Opening cost'), T('إضافات', 'Additions'), T('تكلفة آخر الفترة', 'Closing cost'), T('مجمع إهلاك أول الفترة', 'Opening acc.'), T('إهلاك الفترة', 'Charge'), T('مجمع إهلاك آخر الفترة', 'Closing acc.'), T('صافي القيمة الدفترية', 'Net book value')], P.cls.map(c => [esc(c.cls), c.life || '-', fmt(c.openCost), fmt(c.add), fmt(c.openCost + c.add), fmt(c.openAcc), fmt(c.charge), fmt(c.closeAcc), fmt(c.openCost + c.add - c.closeAcc)]).concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '', '<b>' + fmt(tb.openCost) + '</b>', '<b>' + fmt(tb.add) + '</b>', '<b>' + fmt(tb.openCost + tb.add) + '</b>', '<b>' + fmt(tb.openAcc) + '</b>', '<b>' + fmt(tb.charge) + '</b>', '<b>' + fmt(tb.closeAcc) + '</b>', '<b>' + fmt(nb) + '</b>']]));
    h += sec(T('المحسوب مقابل المسجّل في الدفاتر', 'Computed vs booked'), tbl([T('البند', 'Item'), T('المحسوب', 'Computed'), T('المسجّل', 'Booked'), T('غير مسجّل بعد', 'Not booked yet')], [[T('مجمع الإهلاك أول الفترة', 'Opening accumulated'), fmt(tb.openAcc), fmt(P.bookedOpen), '<b>' + fmt(P.openGap) + '</b>'], [T('إهلاك الفترة', 'Period charge'), fmt(tb.charge), fmt(P.bookedPer), '<b>' + fmt(P.perGap) + '</b>'], ['<b>' + T('مجمع الإهلاك آخر الفترة', 'Closing accumulated') + '</b>', '<b>' + fmt(tb.closeAcc) + '</b>', '<b>' + fmt(P.closeBooked) + '</b>', '<b style="color:' + (Math.abs(P.unbookedClose) < 0.01 ? '#0b6e4f' : '#c2185b') + '">' + fmt(P.unbookedClose) + '</b>']]));
    h += sec(T('الإهلاك الشهري: المحسوب مقابل المسجّل', 'Monthly'), tbl([T('الشهر', 'Month'), T('المحسوب', 'Computed'), T('المسجّل (مصروف إهلاك)', 'Booked'), T('غير مسجّل', 'Not booked')], P.monthly.map(m => [m.m, fmt(m.calc), fmt(m.bk), Math.abs(m.diff) < 0.01 ? '-' : '<b>' + fmt(m.diff) + '</b>'])));
    if (Math.abs(P.unbookedClose) >= 0.01 && P.unbookedClose > 0) h += '<div style="font-size:12px;background:#fff3e0;border:1px solid #ff9800;border-radius:6px;padding:8px;margin:6px 0"><b>' + T('قيد إهلاك مقترح (للمراجعة فقط، لم يُسجَّل شيء): ', 'Proposed entry (review only): ') + '</b>' + T('من حـ/ مصروف الإهلاك ' + fmt(P.unbookedClose) + ' إلى حـ/ مجمع الإهلاك ' + fmt(P.unbookedClose) + '. هذا هو الفرق بين مجمع الإهلاك المحسوب والمسجّل. وزّعه على الفترات حسب جدول الشهور فوق.', 'Dr depreciation expense / Cr accumulated depreciation for the difference.') + '</div>';
    const it = P.items.slice().sort((a, b) => a.date < b.date ? -1 : 1);
    h += sec(T('تفصيل كل أصل', 'Asset detail'), tbl([T('تاريخ الشراء', 'Date'), T('القيد', 'No.'), T('الأصل (الحساب / البيان)', 'Asset'), T('الفئة', 'Class'), T('التكلفة', 'Cost'), T('العمر', 'Life'), T('إهلاك الفترة', 'Charge'), T('المجمع', 'Acc.'), T('الصافي', 'NBV'), T('الحالة', 'Status')], it.map(i => [esc(i.date), esc(i.no), esc(i.acct + (i.desc ? ' / ' + String(i.desc).slice(0, 50) : '')), esc(i.cls || '-'), fmt(i.cost), i.life || '-', fmt(i.charge), fmt(i.closeAcc), fmt(i.nbv), (i.full ? T('مهلك بالكامل', 'Fully depreciated') + ' ' : '') + esc(i.why || (i.state === 'dep' ? T('يُهلك', 'Depreciated') : '')) + (edit ? ' <button class="btn" data-dpk="' + esc(i.key) + '" data-dpd="' + (i.state === 'dep' ? 'no' : 'dep') + '">' + (i.state === 'dep' ? T('لا تُهلكه', 'Do not depreciate') : T('أهلكه', 'Depreciate')) + '</button>' : '')])));
    if (P.future.length) h += '<p style="font-size:12px;color:#555">' + T(P.future.length + ' أصل اشتُري بعد نهاية الفترة ولم يدخل الجدول.', 'Assets bought after the period are excluded.') + '</p>';
    h += '<div style="font-size:12px;line-height:1.9;background:#f1f5f9;border-radius:8px;padding:10px;margin-top:8px"><b>' + T('إيضاحات بالكلام العادي:', 'Notes in plain words:') + '</b><ol style="margin:4px 0">' +
      '<li>' + T('طريقة الإهلاك: القسط الثابت. تكلفة كل أصل ÷ (عمره بالسنوات × 12) = قسط الشهر. يبدأ الإهلاك من شهر الشراء ويتوقف عند وصول المجمع إلى التكلفة، فلا يُهلك أصل مهلك بالكامل مرة ثانية. القيمة المتبقية صفر.', 'Straight line, from the month of purchase, stops at full cost, no residual value.') + '</li>' +
      '<li>' + T('الأعمار: ' + P.cls.map(c => c.cls + ' ' + (c.life ? c.life + ' سنة' : 'لا يُهلك')).join('، ') + '. هذه أعمار افتراضية حسب نوع الأصل ويمكن تغييرها.', 'Default lives by class, editable.') + '</li>' +
      (P.small ? '<li>' + T(P.small + ' بند قيمته أقل من حد الرسملة (' + fmt(DPS.cap) + ') أو استبعدته أنت، فلم يُهلك وقد يكون مكانه المصروف (مثل الطابعات الرخيصة). راجعه في جدول التفصيل واضغط "أهلكه" لو تراه أصلًا.', 'Small items are not depreciated.') + '</li>' : '') +
      (P.full ? '<li>' + T(P.full + ' أصل مهلك بالكامل: لا إهلاك عليه في الفترة.', 'Fully depreciated assets carry no charge.') + '</li>' : '') +
      (P.dispT || P.dispPrev ? '<li>' + T('يوجد استبعاد أصول في الدفتر (' + fmt(P.dispT + P.dispPrev) + ') لم يُربط بأصل محدد، فراجع أن التكلفة وإهلاك الأصول المستبعدة مضبوطان يدويًا.', 'Disposals found, not matched to specific assets.') + '</li>' : '') +
      '<li>' + T('"غير مسجّل بعد" هو الفرق بين الإهلاك المحسوب هنا وما سُجّل فعلًا في الدفتر. لا شيء يُسجَّل في الدفتر من هذه الأداة.', 'Not booked yet = computed minus what the ledger shows. Nothing is posted.') + '</li></ol></div></div>';
    return h;
  }
  function dpAoa(D) {
    const P = dpData(D); if (!P || !P.hasAssets) return [['جدول الإهلاك'], ['لا توجد أصول ثابتة في الدفتر المحمّل'], [], ['إعداد: أحمد المغازي ومحمد اللواتي']];
    const a = [['إيضاح: جدول الإهلاك'], ['من', P.from, 'إلى', P.to], [], ['الفئة', 'العمر', 'تكلفة أول الفترة', 'إضافات', 'تكلفة آخر الفترة', 'مجمع أول الفترة', 'إهلاك الفترة', 'مجمع آخر الفترة', 'صافي القيمة الدفترية']];
    P.cls.forEach(c => a.push([c.cls, c.life, c.openCost, c.add, c.openCost + c.add, c.openAcc, c.charge, c.closeAcc, c.openCost + c.add - c.closeAcc]));
    const t = P.T; a.push(['الإجمالي', '', t.openCost, t.add, t.openCost + t.add, t.openAcc, t.charge, t.closeAcc, t.openCost + t.add - t.closeAcc], [], ['البند', 'المحسوب', 'المسجّل', 'غير مسجّل بعد'], ['مجمع أول الفترة', t.openAcc, P.bookedOpen, P.openGap], ['إهلاك الفترة', t.charge, P.bookedPer, P.perGap], ['مجمع آخر الفترة', t.closeAcc, P.closeBooked, P.unbookedClose], [], ['الشهر', 'المحسوب', 'المسجّل', 'غير مسجّل']);
    P.monthly.forEach(m => a.push([m.m, m.calc, m.bk, m.diff])); a.push([], ['تاريخ الشراء', 'القيد', 'الأصل', 'الفئة', 'التكلفة', 'العمر', 'إهلاك الفترة', 'المجمع', 'الصافي', 'الحالة']);
    P.items.forEach(i => a.push([i.date, String(i.no), i.acct + (i.desc ? ' / ' + String(i.desc).slice(0, 50) : ''), i.cls || '', i.cost, i.life, i.charge, i.closeAcc, i.nbv, (i.full ? 'مهلك بالكامل ' : '') + (i.why || (i.state === 'dep' ? 'يُهلك' : ''))]));
    a.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); return a;
  }
  const dpSchedule = D => { try { return dpHtml(D, false); } catch (e) { return ''; } };
  function viewDp() {
    const D = data(); if (!D) return '<div class="card"><h3>' + T('📉 جدول الإهلاك', 'Depreciation schedule') + '</h3><p>' + T('ارفع ملف القيود أو اسحبه من دفترة أولًا.', 'Load the journal entries first.') + '</p></div>';
    return '<div class="card">' + periodBar() + '<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><b>' + T('أعمار الفئات (سنة، 0 = لا يُهلك):', 'Class lives (0 = none):') + '</b>' + DPCLS.map(c => '<label style="font-size:12px">' + esc(c[0]) + ' <input data-dpl="' + esc(c[0]) + '" value="' + dpLife(c[0]) + '" style="width:44px"></label>').join(' ') + ' <label style="font-size:12px">' + T('حد الرسملة', 'Capitalisation limit') + ' <input id="dp-cap" value="' + DPS.cap + '" style="width:70px"></label> <button class="btn" id="dp-go">' + T('تطبيق', 'Apply') + '</button> <button class="btn" id="dp-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="dp-xl">⬇ Excel</button></div></div><div class="card" id="ex-body">' + warnBox(D) + dpHtml(D, true) + foot() + '</div>';
  }
  function bindDp() {
    bindPeriod(); const $d = id => document.getElementById(id);
    if ($d('dp-go')) $d('dp-go').onclick = () => { document.querySelectorAll('[data-dpl]').forEach(i => { const v = String(i.value).trim(); if (v !== '' && !isNaN(+v)) DPS.life[i.dataset.dpl] = +v; }); const c = +$d('dp-cap').value; DPS.cap = isNaN(c) ? 1000 : c; dpSave(); window.__render(); };
    document.querySelectorAll('[data-dpk]').forEach(b => b.onclick = () => { DPS.dec[b.dataset.dpk] = b.dataset.dpd; dpSave(); window.__render(); });
    if ($d('dp-pdf')) $d('dp-pdf').onclick = () => { const D = data(); if (D) printNow('<div class="rp" style="font-family:Tahoma,Arial,sans-serif">' + warnBox(D) + dpHtml(D, false) + foot() + '</div>'); };
    if ($d('dp-xl')) $d('dp-xl').onclick = () => { const D = data(); if (!D) return; const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(dpAoa(D)); ws['!cols'] = [34, 14, 40, 20, 16, 16, 16, 18, 18, 30].map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, 'Depreciation'); wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' }; (window.__xlsave ? window.__xlsave(wb, 'depreciation-schedule.xlsx') : XLSX.writeFile(wb, 'depreciation-schedule.xlsx')); };
  }
  window.__DPS = { data: () => dpData(data()), html: () => dpHtml(data(), false), aoa: () => dpAoa(data()), reset: () => { DPS = { life: {}, cap: 1000, dec: {} }; } };
  E.tabs.push(['dep', '📉 جدول الإهلاك']); E.views.dep = viewDp; E.binds.dep = bindDp;
  E.tabs.push(['act', '🧊 ميزانية مصغرة لنشاط']); E.views.act = viewAct; E.binds.act = bindAct;
  E.tabs.push(['notes', '🔎 تقرير الملاحظات']); E.views.notes = viewNotes; E.binds.notes = bindNotes;
})();
