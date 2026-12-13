(function (root) {
  'use strict';
  const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
  function normDigits(s) {
    return String(s).replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/[۰-۹]/g, d => FA.indexOf(d))
      .replace(/٫/g, '.').replace(/٬/g, ',');
  }
  const AMB = { n: 0, ex: [] };
  function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = normDigits(v).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c\u00a0]/g, '').replace(/[\u2212\u2013\u2014\u2010\u2011]/g, '-').trim().replace(/\s/g, '');
    let neg = false, dr = false, cr = false;
    if (/(DR|CR)$/i.test(s)) { if (/DR$/i.test(s)) dr = true; else cr = true; s = s.slice(0, -2); }
    else if (/^(DR|CR)/i.test(s)) { if (/^DR/i.test(s)) dr = true; else cr = true; s = s.slice(2); }
    s = s.replace(/SAR|SR|ريال|ر\.س/gi, '');
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { neg = !neg; s = s.slice(0, -1); }
    if (/^-/.test(s)) { neg = !neg; s = s.slice(1); }
    if (/^\+/.test(s)) s = s.slice(1);
    const hc = s.indexOf(',') >= 0, hd = s.indexOf('.') >= 0;
    if (hc && hd) { if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); }
    else if (hc) { if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, ''); else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.'); else s = s.replace(/,/g, ''); }
    else if (hd && (s.match(/\./g) || []).length > 1) { if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); else return null; }
    else if (hd && /^\d{1,3}\.\d{3}$/.test(s)) { const A = toNum.AMB; A.n++; if (A.ex.length < 5) A.ex.push(String(v)); }
    if (!/^\d*\.?\d+$/.test(s) && !/^\d+\.?$/.test(s)) return null;
    const n = parseFloat(s);
    if (isNaN(n)) return null;
    let r = neg ? -n : n;
    if (dr) r = -r; // DR = debit: negative, CR = credit: positive (same convention as before)
    return r;
  }
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function hijri(y, m, d) { // tabular Islamic calendar, can differ by 1 day from Umm al-Qura
    const jd = Math.floor((11 * y + 3) / 30) + 354 * y + 30 * m - Math.floor((m - 1) / 2) + d + 1948440 - 385;
    return new Date(Math.round((jd - 2440587.5) * 86400000)).toISOString().slice(0, 10);
  }
  function iso(y, m, d) {
    if (y >= 1300 && y <= 1500 && m >= 1 && m <= 12 && d >= 1 && d <= 30) return hijri(y, m, d);
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
    { const dt = new Date(Date.UTC(y, m - 1, d)); if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null; } // 31/02 is not a date
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function toDate(v, monthFirst) {
    if (v === null || v === undefined || v === '') return null;
    if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10);
    if (typeof v === 'number') {
      if (v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
      return null;
    }
    const s = normDigits(v).trim();
    let m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))) { if (monthFirst || (+m[1] <= 12 && +m[2] > 12)) return iso(+m[3], +m[1], +m[2]); return iso(+m[3], +m[2], +m[1]); }
    if ((m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s,]*(\d{2,4})/))) {
      const mm = MON[m[2].toLowerCase()]; return mm ? iso(+m[3], mm, +m[1]) : null;
    }
    if (/^\d{5}$/.test(s)) return toDate(+s);
    return null;
  }
  function cellStr(v) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function cleanRows(rows) {
    // Single pass: width + non-empty columns found while cleaning (the old
    // version spread 10k lengths into Math.max and rescanned every column).
    const out = []; let w = 0; const colHas = [];
    for (const r0 of rows) {
      const r = (r0 || []).map(c => (typeof c === 'number' ? c : cellStr(c)));
      let any = false;
      for (let j = 0; j < r.length; j++) if (r[j] !== '') { any = true; colHas[j] = 1; }
      if (!any) continue;
      if (r.length > w) w = r.length;
      out.push(r);
    }
    const keep = [];
    for (let j = 0; j < w; j++) if (colHas[j]) keep.push(j);
    if (keep.length === w) return out.map(r => { while (r.length < w) r.push(''); return r; });
    return out.map(r => keep.map(j => (j < r.length ? r[j] : '')));
  }
  // Page window over a full row set: totals/exports always use ALL rows,
  // only the rendered page is sliced. Page is clamped, never silent-truncated.
  function paginate(rows, page, size) {
    const total = rows.length, sz = Math.max(1, size | 0) || 200;
    const pages = Math.max(1, Math.ceil(total / sz));
    const p = Math.min(Math.max(0, page | 0), pages - 1);
    return { page: p, pages, size: sz, total, from: total ? p * sz + 1 : 0, to: Math.min(total, (p + 1) * sz), rows: rows.slice(p * sz, (p + 1) * sz) };
  }
  const KEYS = {
    date: /تاريخ|date|\bday\b|value\s*date|posting/i,
    desc: /بيان|وصف|تفاصيل|ملاحظ|شرح|description|details|narrat|memo|particular|remark/i,
    ref: /مرجع|رقم\s*(ال)?(مستند|قيد|عملية|فاتورة|شيك|حوالة)|reference|ref\b|cheque|check\s*no|voucher|doc\s*no|entry\s*no|number|رقم/i,
    debit: /مدين|سحب|خصم|منصرف|صرف|debit|withdraw|\bdr\b|paid\s*out|مصروف/i,
    credit: /دائن|[اإأ]يداع|اضافة|إضافة|وارد|credit|deposit|\bcr\b|paid\s*in/i,
    amount: /مبلغ|قيمة|amount|value|total|إجمالي|اجمالي/i,
    balance: /رصيد|balance/i,
    supplier: /مورد|supplier|vendor|partner|الطرف|اسم\s*(ال)?(مورد|عميل)|payee|beneficiary|مستفيد/i,
    cc: /مركز\s*(ال)?تكلف|cost\s*cent|analytic|تكلفة|project|مشروع|فرع|branch|cost_center/i,
    account: /حساب|account/i,
    type: /نوع\s*(ال)?(عملية|حركة|قيد)|^\s*type\s*$|transaction\s*type|dr\s*\/\s*cr|d\s*\/\s*c|مدين\s*\/\s*دائن|indicator/i
  };
  function autoMap(headers) {
    const map = {}, used = new Set();
    ['date', 'debit', 'credit', 'supplier', 'cc', 'balance', 'amount', 'type', 'desc', 'ref'].forEach(k => {
      for (let j = 0; j < headers.length; j++) {
        if (used.has(j)) continue;
        if (KEYS[k].test(headers[j])) { map[k] = j; used.add(j); break; }
      }
    });
    return map;
  }
  function detectHeader(rows) {
    let best = 0, bestScore = -1;
    const lim = Math.min(rows.length, 30);
    for (let i = 0; i < lim; i++) {
      const r = rows[i];
      const txt = r.filter(c => typeof c === 'string' && c !== '' && toNum(c) === null && !toDate(c));
      let score = txt.length;
      Object.keys(KEYS).forEach(k => { if (r.some(c => typeof c === 'string' && KEYS[k].test(c))) score += 2; });
      if (i + 1 < rows.length) {
        const nxt = rows[i + 1];
        if (nxt.some(c => typeof c === 'number' || toNum(c) !== null || toDate(c))) score += 1;
      }
      if (score > bestScore + 0.001) { bestScore = score; best = i; }
    }
    return best;
  }
  function uniqueHeaders(r) {
    const seen = {};
    return r.map((h, j) => {
      let n = cellStr(h) || ('عمود ' + (j + 1));
      if (seen[n]) { seen[n]++; n += ' (' + seen[n] + ')'; } else seen[n] = 1;
      return n;
    });
  }
  const r2 = x => Math.round(x * 100) / 100;
  function normalize(ds, map, opt) {
    opt = opt || {};
    let monthFirst = false;
    if (map.date !== undefined && map.date !== '' && map.date !== null) {
      let a = 0, b = 0; ds.rows.forEach(r => { const m = String(normDigits(r[map.date] === undefined ? '' : r[map.date])).trim().match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/); if (m) { if (+m[1] > 12) a++; if (+m[2] > 12) b++; } });
      monthFirst = b > 0 && a === 0;
    }
    const out = []; const skipped = []; Object.defineProperty(out, 'skipped', { value: skipped, enumerable: false }); Object.defineProperty(out, 'monthFirst', { value: monthFirst, enumerable: false });
    ds.rows.forEach((r, i) => {
      const g = k => (map[k] === undefined || map[k] === '' || map[k] === null) ? '' : r[map[k]];
      const date = toDate(g('date'), monthFirst);
      let amt = null;
      const hasDC = (map.debit !== undefined && map.debit !== '') || (map.credit !== undefined && map.credit !== '');
      if (hasDC) {
        const d = toNum(g('debit')) || 0, c = toNum(g('credit')) || 0;
        if (d || c) amt = opt.debitIsIn ? d - c : c - d;
      }
      if (amt === null && map.amount !== undefined && map.amount !== '') { amt = toNum(g('amount')); if (amt !== null && map.type !== undefined && map.type !== '' && !hasDC) { const tv = String(g('type')); const isIn = /دائن|credit|\bcr\b|ايداع|إيداع|deposit|وارد|incoming|received/i.test(tv), isOut = /مدين|debit|\bdr\b|سحب|خصم|withdraw|صادر|outgoing|paid|دفع/i.test(tv); if (isOut && !isIn) amt = -Math.abs(amt); else if (isIn && !isOut) amt = Math.abs(amt); } }
      if (amt === null || amt === 0) { if (g('debit') !== '' || g('credit') !== '' || g('amount') !== '') skipped.push({ row: i + 1, reason: amt === 0 ? 'zero' : 'amount' }); return; }
      if (!date && !opt.allowNoDate) { skipped.push({ row: i + 1, reason: 'date' }); return; }
      if (opt.invert) amt = -amt;
      out.push({ i, row: i + 1, date, desc: cellStr(g('desc')), ref: cellStr(g('ref')), amt: r2(amt),
        supplier: cellStr(g('supplier')), cc: cellStr(g('cc')) });
    });
    return out;
  }
  function balanceCheck(ds, map, opt) {
    const bj = map.balance;
    if (bj === undefined || bj === '' || bj === null) return null;
    const rows = normalize(ds, map, opt);
    const pts = []; rows.forEach(r => { const b = toNum(ds.rows[r.i][bj]); if (b !== null) pts.push({ row: r.row, amt: Math.round(r.amt * 100), bal: Math.round(b * 100) }); });
    if (pts.length < 3) return null;
    const run = (list, sign) => { let ok = 0, br = []; for (let k = 1; k < list.length; k++) { const exp = list[k - 1].bal + sign * list[k].amt; if (exp === list[k].bal) ok++; else br.push({ row: list[k].row, expected: exp / 100, actual: list[k].bal / 100 }); } return { ok, br }; };
    const cand = [run(pts, 1), run(pts, -1), run(pts.slice().reverse(), 1), run(pts.slice().reverse(), -1)].sort((x, y) => y.ok - x.ok)[0];
    return { checked: pts.length - 1, ok: cand.ok, breaks: cand.br.slice(0, 20), nBreaks: cand.br.length };
  }
  const days = (a, b) => (a && b) ? Math.abs((Date.parse(a) - Date.parse(b)) / 86400000) : ((!a && !b) ? 0 : 1e9); // a line with no date never matches a dated line
  // Token sets cached by description: sim() runs inside sort comparators, so
  // rebuilding both sets per comparison made reconcile quadratic in practice.
  const _tokCache = new Map();
  const toks = s => { const k = String(s == null ? '' : s); let v = _tokCache.get(k); if (!v) { if (_tokCache.size > 8000) _tokCache.clear(); v = new Set(normDigits(k).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1)); _tokCache.set(k, v); } return v; };
  function sim(a, b) {
    const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0;
    let n = 0; A.forEach(w => { if (B.has(w)) n++; });
    return n / (A.size + B.size - n);
  }
  function refMatch(a, b) {
    const x = normDigits(a).replace(/\D/g, ''), y = normDigits(b).replace(/\D/g, '');
    return x.length >= 4 && y.length >= 4 && (x === y || x.endsWith(y) || y.endsWith(x));
  }
  function reconcile(bank, led, o) {
    o = Object.assign({ tolDays: 3, tolAmt: 0, combos: true }, o || {});
    const bm = new Array(bank.length).fill(-1), lm = new Array(led.length).fill(-1);
    const matches = [];
    const key = x => Math.round(x * 100);
    const byAmt = new Map();
    led.forEach((l, j) => { const k = key(l.amt); if (!byAmt.has(k)) byAmt.set(k, []); byAmt.get(k).push(j); });
    const add = (bis, ljs, type) => {
      const id = matches.length;
      matches.push({ id, bank: bis, led: ljs, type });
      bis.forEach(b => bm[b] = id); ljs.forEach(l => lm[l] = id);
    };
    // date-sorted index per sign so each bank line only looks at ledger lines inside its date window (fast on 10k+ lines)
    const dN = d => d ? Date.parse(d) / 864e5 : NaN;
    const mkIdx = (arr) => { const o2 = { 1: [], '-1': [], 0: [] }; arr.forEach((x, j) => { const dd = dN(x.date); if (!isNaN(dd)) o2[Math.sign(x.amt) || 0].push([dd, j]); }); Object.keys(o2).forEach(k => o2[k].sort((a, b) => a[0] - b[0])); return o2; };
    const lIdx = mkIdx(led), bIdx = mkIdx(bank);
    const near = (idx, sign, date, tol, taken, lim) => { const A = idx[sign || 0] || [], d0 = dN(date); if (isNaN(d0)) return []; let lo = 0, hi = A.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (A[mid][0] < d0 - tol) lo = mid + 1; else hi = mid; } const out = []; for (let i = lo; i < A.length && A[i][0] <= d0 + tol; i++) if (taken[A[i][1]] < 0) out.push([Math.abs(A[i][0] - d0), A[i][1]]); out.sort((a, b) => a[0] - b[0] || a[1] - b[1]); return out.slice(0, lim).map(x => x[1]); };
    // pass 1: same amount + same reference
    bank.forEach((b, bi) => {
      if (bm[bi] >= 0 || !b.ref) return;
      const c = (byAmt.get(key(b.amt)) || []).filter(j => lm[j] < 0 && (refMatch(b.ref, led[j].ref) || refMatch(b.ref, led[j].desc)) && days(b.date, led[j].date) <= Math.max(45, o.tolDays));
      if (c.length) { c.sort((x, y) => days(b.date, led[x].date) - days(b.date, led[y].date)); add([bi], [c[0]], 'مبلغ + مرجع'); }
    });
    // pass 2: same amount, date within tolerance
    bank.forEach((b, bi) => {
      if (bm[bi] >= 0) return;
      const c = (byAmt.get(key(b.amt)) || []).filter(j => lm[j] < 0 && days(b.date, led[j].date) <= o.tolDays);
      if (c.length) {
        c.sort((x, y) => (days(b.date, led[x].date) - days(b.date, led[y].date)) || (sim(b.desc, led[y].desc) - sim(b.desc, led[x].desc)));
        add([bi], [c[0]], 'مبلغ + تاريخ');
      }
    });
    // pass 3: amount within tolerance
    if (o.tolAmt > 0) {
      bank.forEach((b, bi) => {
        if (bm[bi] >= 0) return;
        let best = -1, bd = 1e9;
        [Math.sign(b.amt), 0].filter((v, i, a) => a.indexOf(v) === i).forEach(sg => near(lIdx, sg, b.date, o.tolDays, lm, 1e9).forEach(j => {
          const l = led[j]; const d = Math.abs(Math.round(l.amt * 100) - Math.round(b.amt * 100)) / 100;
          if (d <= o.tolAmt + 1e-9 && d < bd) { bd = d; best = j; }
        }));
        if (best >= 0) add([bi], [best], 'فرق كسور');
      });
    }
    // pass 4: one bank line = two ledger lines, or two bank lines = one ledger line
    if (o.combos) {
      bank.forEach((b, bi) => {
        if (bm[bi] >= 0) return;
        const c = near(lIdx, Math.sign(b.amt), b.date, o.tolDays + 4, lm, 40); // the 40 NEAREST dates, not the first 40 in file order
        for (let x = 0; x < c.length; x++) for (let y = x + 1; y < c.length; y++) {
          if (lm[c[x]] >= 0 || lm[c[y]] >= 0) continue;
          if (Math.abs(led[c[x]].amt + led[c[y]].amt - b.amt) < 0.005) { add([bi], [c[x], c[y]], 'سطر بنك = سطرين دفاتر'); return; }
        }
      });
      led.forEach((l, lj) => {
        if (lm[lj] >= 0) return;
        const c = near(bIdx, Math.sign(l.amt), l.date, o.tolDays + 4, bm, 40);
        for (let x = 0; x < c.length; x++) for (let y = x + 1; y < c.length; y++) {
          if (bm[c[x]] >= 0 || bm[c[y]] >= 0) continue;
          if (Math.abs(bank[c[x]].amt + bank[c[y]].amt - l.amt) < 0.005) { add([c[x], c[y]], [lj], 'سطرين بنك = سطر دفاتر'); return; }
        }
      });
    }
    matches.forEach(m => { if (m.bank.length === 1 && m.led.length === 1 && (m.type === 'مبلغ + تاريخ' || m.type === 'مبلغ + مرجع')) { const lag = days(bank[m.bank[0]].date, led[m.led[0]].date); if (lag > 0) { m.timing = true; m.lag = lag; m.type = m.type === 'مبلغ + مرجع' ? 'فرق توقيت (بنفس المرجع)' : 'فرق توقيت'; } } });
    const bankOnly = bank.map((b, i) => i).filter(i => bm[i] < 0);
    const ledOnly = led.map((l, i) => i).filter(i => lm[i] < 0);
    const sum = (arr, ix) => r2(ix.reduce((s, i) => s + arr[i].amt, 0));
    const all = n => Array.from({ length: n }, (_, i) => i);
    const summary = {
      bankCount: bank.length, ledCount: led.length, matched: matches.length,
      bankTotal: sum(bank, all(bank.length)), ledTotal: sum(led, all(led.length)),
      bankOnlyCount: bankOnly.length, ledOnlyCount: ledOnly.length,
      bankOnlyTotal: sum(bank, bankOnly), ledOnlyTotal: sum(led, ledOnly)
    };
    { const tm = matches.filter(m => m.timing), am = matches.filter(m => m.type === 'فرق كسور'), em = matches.filter(m => !m.timing && m.type !== 'فرق كسور');
      const sb = (ms, a, k) => r2(ms.reduce((t, m) => t + m[k].reduce((u, i) => u + a[i].amt, 0), 0));
      summary.exactCount = em.length; summary.exactBank = sb(em, bank, 'bank'); summary.exactLed = sb(em, led, 'led');
      summary.timingCount = tm.length; summary.timingBank = sb(tm, bank, 'bank'); summary.timingLed = sb(tm, led, 'led');
      summary.fracCount = am.length; summary.fracBank = sb(am, bank, 'bank'); summary.fracLed = sb(am, led, 'led'); summary.amtDiff = r2(summary.fracBank - summary.fracLed);
      summary.checkBank = r2(summary.exactBank + summary.timingBank + summary.fracBank + summary.bankOnlyTotal - summary.bankTotal);
      summary.checkLed = r2(summary.exactLed + summary.timingLed + summary.fracLed + summary.ledOnlyTotal - summary.ledTotal); }
    summary.diff = r2(summary.bankTotal - summary.ledTotal);
    summary.explained = r2(summary.bankOnlyTotal - summary.ledOnlyTotal);
    summary.unexplained = r2(summary.diff - summary.explained);
    summary.remaining = r2(summary.unexplained - summary.amtDiff);
    return { matches, bm, lm, bankOnly, ledOnly, summary };
  }
  function dupes(recs) {
    const m = new Map(); recs.forEach((r, i) => { const k = r.date + '|' + r.amt + '|' + r.desc; if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
    return [...m.values()].filter(a => a.length > 1);
  }
  function groupBy(recs, field, matchedFlags) {
    const m = new Map();
    recs.forEach((r, i) => {
      const k = r[field] || '(بدون)';
      if (!m.has(k)) m.set(k, { key: k, count: 0, total: 0, matched: 0, unmatched: 0, unmatchedCount: 0 });
      const g = m.get(k); g.count++; g.total += r.amt;
      if (matchedFlags && matchedFlags[i] >= 0) g.matched += r.amt; else { g.unmatched += r.amt; g.unmatchedCount++; }
    });
    return [...m.values()].map(g => (g.total = r2(g.total), g.matched = r2(g.matched), g.unmatched = r2(g.unmatched), g)).sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
  }
  function monthly(recs) {
    const m = new Map();
    recs.forEach(r => {
      const k = (r.date || '').slice(0, 7) || '?';
      if (!m.has(k)) m.set(k, { month: k, inflow: 0, outflow: 0, count: 0 });
      const g = m.get(k); g.count++; if (r.amt > 0) g.inflow += r.amt; else g.outflow += -r.amt;
    });
    return [...m.values()].sort((a, b) => a.month < b.month ? -1 : 1).map(g => (g.inflow = r2(g.inflow), g.outflow = r2(g.outflow), g.net = r2(g.inflow - g.outflow), g));
  }
  // joins on plain tables {headers, rows}
  function nk(v) { return normDigits(cellStr(v)).toLowerCase().replace(/^0+(?=\d)/, ''); }
  function join(A, B, ia, ib, type) {
    const idx = new Map();
    B.rows.forEach((r, j) => { const k = nk(r[ib]); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(j); });
    const bh = B.headers.map(h => A.headers.includes(h) ? h + ' (2)' : h);
    const headers = A.headers.concat(bh), used = new Set(), rows = [];
    const emptyB = B.headers.map(() => ''), emptyA = A.headers.map(() => '');
    A.rows.forEach(r => {
      const js = idx.get(nk(r[ia])) || [];
      if (type === 'anti') { if (!js.length) rows.push(r.concat(emptyB)); return; }
      if (js.length) js.forEach(j => { used.add(j); rows.push(r.concat(B.rows[j])); });
      else if (type !== 'inner') rows.push(r.concat(emptyB));
    });
    if (type === 'full') B.rows.forEach((r, j) => { if (!used.has(j)) rows.push(emptyA.concat(r)); });
    return { headers, rows };
  }
  function compareReports(A, B, ka, kb, va, vb) {
    const agg = (T, k, v) => { const m = new Map(); T.rows.forEach(r => { const key = nk(r[k]); if (!key) return; const o = m.get(key) || { name: cellStr(r[k]), val: 0, n: 0 }; o.val += toNum(r[v]) || 0; o.n++; m.set(key, o); }); return m; };
    const a = agg(A, ka, va), b = agg(B, kb, vb), out = [];
    new Set([...a.keys(), ...b.keys()]).forEach(k => {
      const x = a.get(k), y = b.get(k), xa = x ? r2(x.val) : 0, yb = y ? r2(y.val) : 0;
      const status = !x ? 'موجود في التقرير الثاني فقط' : !y ? 'موجود في التقرير الأول فقط' : Math.abs(xa - yb) < 0.005 ? 'متطابق' : 'فرق في المبلغ';
      out.push({ key: (x || y).name, a: xa, b: yb, diff: r2(xa - yb), status });
    });
    return out.sort((p, q) => Math.abs(q.diff) - Math.abs(p.diff));
  }
  function flatten(o, pre, out) {
    out = out || {}; pre = pre || '';
    Object.keys(o).forEach(k => {
      const v = o[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, pre + k + '.', out);
      else if (!Array.isArray(v)) out[pre + k] = v === null ? '' : v;
    });
    return out;
  }
  function jsonToTable(items) {
    const rows = [];
    (items || []).forEach(it => {
      const base = flatten(it);
      const arrKey = Object.keys(it).find(k => Array.isArray(it[k]) && it[k].length && typeof it[k][0] === 'object');
      if (!arrKey) { rows.push(base); return; }
      Object.keys(it).forEach(k => { if (typeof it[k] === 'object' && !Array.isArray(it[k]) && it[k]) { /* nested already flattened */ } });
      const lines = it[arrKey];
      // siblings of same wrapper (e.g. Journal + JournalTransaction)
      lines.forEach(l => rows.push(Object.assign({}, base, flatten(l, arrKey + '.'))));
    });
    const headers = [...new Set(rows.flatMap(r => Object.keys(r)))];
    return { headers, rows: rows.map(r => headers.map(h => r[h] === undefined ? '' : r[h])) };
  }

  // ---- PDF text items -> table rows ----
  function pdfToRows(pages) {
    const lines = [];
    pages.forEach((items, pi) => {
      const rowsY = [];
      items.filter(t => t.str && t.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x).forEach(t => {
        let L = rowsY.find(l => Math.abs(l.y - t.y) <= 3);
        if (!L) { L = { y: t.y, items: [], page: pi }; rowsY.push(L); }
        L.items.push(t);
      });
      rowsY.sort((a, b) => b.y - a.y).forEach(L => {
        L.items.sort((a, b) => a.x - b.x);
        const cells = [];
        L.items.forEach(t => {
          const last = cells[cells.length - 1];
          if (last && t.x - (last.x + last.w) < 7) { last.str += (t.x - (last.x + last.w) > 1.2 ? ' ' : '') + t.str; last.w = t.x + t.w - last.x; }
          else cells.push({ str: t.str, x: t.x, w: t.w });
        });
        L.cells = cells; lines.push(L);
      });
    });
    const score = L => { let s = 0; const keys = ['date', 'debit', 'credit', 'amount', 'balance', 'desc']; keys.forEach(k => { if (L.cells.some(c => KEYS[k].test(c.str))) s++; }); return s; };
    let H = null, hs = 1;
    lines.forEach(L => { const s = score(L); if (s > hs) { hs = s; H = L; } });
    if (!H) return lines.map(L => L.cells.map(c => normDigits(c.str)));
    const bands = H.cells.map(c => ({ lo: c.x, hi: c.x + c.w, mid: c.x + c.w / 2, str: c.str }));
    const hsig = H.cells.map(c => c.str).join('|');
    const dateCol = bands.findIndex(b => KEYS.date.test(b.str));
    const descCol = bands.findIndex(b => KEYS.desc.test(b.str));
    const out = [bands.map(b => b.str)];
    let started = false;
    lines.forEach(L => {
      if (L === H) { started = true; return; }
      if (!started) return;
      if (L.cells.map(c => c.str).join('|') === hsig) return;
      const row = bands.map(() => '');
      L.cells.forEach(c => {
        let bi = 0, bd = 1e9;
        bands.forEach((b, j) => {
          const gap = Math.max(0, Math.max(b.lo, c.x) - Math.min(b.hi, c.x + c.w));
          const d = gap * 10 + Math.abs(b.mid - (c.x + c.w / 2)) * 0.01;
          if (d < bd) { bd = d; bi = j; }
        });
        row[bi] = (row[bi] ? row[bi] + ' ' : '') + c.str;
      });
      const hasDate = dateCol >= 0 && toDate(row[dateCol]);
      const hasNum = row.some((v, j) => j !== dateCol && j !== descCol && toNum(v) !== null);
      if (!hasDate && !hasNum && out.length > 1 && descCol >= 0) {
        const prev = out[out.length - 1]; prev[descCol] = (prev[descCol] + ' ' + row.filter(Boolean).join(' ')).trim();
      } else if (hasDate || hasNum) out.push(row);
    });
    return out;
  }
  toNum.AMB = AMB;
  let _pw = null;
  const pdfWorker = () => _pw || (_pw = (async () => { const u = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'; const r = await fetch(u, { integrity: 'sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2', mode: 'cors' }); if (!r.ok) throw new Error('pdf worker'); const b = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'text/javascript' })); root.pdfjsLib.GlobalWorkerOptions.workerSrc = b; return b; })().catch(e => { _pw = null; throw e; }));
  root.Core = { pdfWorker, pdfToRows, normDigits, toNum, toDate, cellStr, cleanRows, paginate, autoMap, detectHeader, uniqueHeaders, normalize, balanceCheck, reconcile, dupes, groupBy, monthly, join, compareReports, flatten, jsonToTable, r2, KEYS, nk };
  if (typeof module !== 'undefined') module.exports = root.Core;
})(typeof window !== 'undefined' ? window : globalThis);
