/* stmt-ui.js - customer / supplier statements and the merged report, derived from journal lines (no invoices needed) */
(function () {
  'use strict';
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s), fmt = n => H().fmt(n), tbl = (a, b, c) => H().tbl(a, b, c);
  const R2 = x => Math.round(x * 100) / 100;
  const ST = { kind: 'cust', from: '', to: '', pc: '1204', ps: '2211', sel: '' };
  const num = x => parseFloat(String(x).replace(/,/g, '')) || 0;
  const dt = x => { if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x))) return new Date(Math.round((+x - 25569) * 86400000)).toISOString().slice(0, 10); const s = String(x || '').trim(); const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : s.slice(0, 10); };
  // ---- classify from the chart of accounts hierarchy (parent / sub-account), not from fixed code guesses
  function coaInfo() {
    const d = (H().S.ds || []).find(x => x.headers.includes('كود الحساب') && x.headers.includes('اسم الحساب') && !x.headers.includes('مدين') && !x.headers.includes('دائن') && x.rows.length > 3); if (!d) return null;
    const ic = d.headers.indexOf('كود الحساب'), inm = d.headers.indexOf('اسم الحساب'), il = d.headers.indexOf('مستوى الحساب');
    const acc = d.rows.map(r => ({ code: String(r[ic]).trim(), name: String(r[inm]).trim(), main: il >= 0 && /رئيسي/.test(String(r[il])) })).filter(a => a.code);
    const codes = acc.map(a => a.code); const kids = a => codes.filter(c => c !== a.code && c.startsWith(a.code)).length;
    const parents = acc.filter(a => (a.main || kids(a) > 0) && kids(a) >= 0).map(a => Object.assign({ n: kids(a) }, a));
    const pick = (re1, re2, dig) => { const ps = parents.filter(p => p.code[0] === dig && p.n > 0); const ex = ps.filter(p => re1.test(p.name)).sort((a, b) => a.code.length - b.code.length || b.n - a.n)[0]; return (ex || ps.filter(p => re2.test(p.name)).sort((a, b) => a.code.length - b.code.length || b.n - a.n)[0] || {}).code || ''; };
    return { parents, cust: pick(/^(ال)?عملاء$/, /عملاء|مدينون|ذمم\s*مدين|receivable|customer/i, '1'), sup: pick(/^(ال)?موردون$/, /موردون|دائنون|ذمم\s*دائن|payable|supplier/i, '2') };
  }
  function ensurePrefix() { const c = coaInfo(); ST.coa = c; if (c) { if (!ST.pcSet && c.cust) ST.pc = c.cust; if (!ST.psSet && c.sup) ST.ps = c.sup; } }
  function jds() { return (H().S.ds || []).find(d => ['التاريخ', 'كود الحساب', 'مدين', 'دائن'].every(h => d.headers.includes(h)) && (d.headers.includes('رقم القيد') || d.headers.includes('بيان القيد'))); }
  function lines() {
    const d = jds(); if (!d) return null; const hx = n => d.headers.indexOf(n);
    return d.rows.map(r => ({ date: dt(r[hx('التاريخ')]), no: hx('رقم القيد') >= 0 ? String(r[hx('رقم القيد')]) : '', ds: String(r[Math.max(hx('بيان السطر'), hx('بيان القيد'))] || ''), code: String(r[hx('كود الحساب')] || ''), acct: hx('الحساب') >= 0 ? String(r[hx('الحساب')] || '') : '', dr: num(r[hx('مدين')]), cr: num(r[hx('دائن')]), cc: hx('مركز التكلفة') >= 0 ? String(r[hx('مركز التكلفة')] || '').trim() : '' })).filter(l => l.date);
  }
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  // FIFO ageing of open items: open side = debits for customers, credits for suppliers
  function ageing(ls, asOf, cust) {
    const open = []; ls.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(l => { const inc = cust ? l.dr : l.cr, out = cust ? l.cr : l.dr; if (inc > 0) open.push({ date: l.date, amt: inc }); let rest = out; for (let i = 0; i < open.length && rest > 0; i++) { const t = Math.min(open[i].amt, rest); open[i].amt -= t; rest -= t; } if (rest > 0) open.push({ date: l.date, amt: -rest }); });
    const b = [0, 0, 0, 0]; open.forEach(o => { const a = days(o.date, asOf); b[a <= 30 ? 0 : a <= 60 ? 1 : a <= 90 ? 2 : 3] += o.amt; }); return b.map(R2);
  }
  function build() {
    const L = lines(); if (!L) return null; const cust = ST.kind !== 'sup'; const pre = cust ? ST.pc : ST.ps;
    const ccE = {}; L.forEach(l => { if (l.cc && l.no) (ccE[l.no] = ccE[l.no] || new Set()).add(l.cc); });
    const effCc = l => l.cc || (l.no && ccE[l.no] ? [...ccE[l.no]].join(' + ') : '');
    const dates = L.map(l => l.date).sort(); const from = ST.from || '', to = ST.to || dates[dates.length - 1], asOf = to;
    const by = {}; L.filter(l => l.code.startsWith(pre)).forEach(l => { (by[l.code + ' - ' + l.acct] = by[l.code + ' - ' + l.acct] || []).push(l); });
    const byEntry = {}; L.forEach(l => { if (l.no) (byEntry[l.no] = byEntry[l.no] || []).push(l); });
    const rows = Object.keys(by).sort().map(k => {
      const all = by[k].filter(l => l.date <= to), per = all.filter(l => !from || l.date >= from); const sg = l => cust ? l.dr - l.cr : l.cr - l.dr;
      const open = from ? all.filter(l => l.date < from).reduce((t, l) => t + sg(l), 0) : 0, dr = per.reduce((t, l) => t + l.dr, 0), cr = per.reduce((t, l) => t + l.cr, 0), close = all.reduce((t, l) => t + sg(l), 0);
      const ag = ageing(all, asOf, cust), ccs = [...new Set(per.map(effCc).filter(Boolean).flatMap(x => x.split(' + ')))];
      let rev = 0; const seen = new Set(); per.forEach(l => { if (l.no && !seen.has(l.no)) { seen.add(l.no); rev += (byEntry[l.no] || []).filter(x => /^4/.test(x.code)).reduce((t, x) => t + (x.cr - x.dr), 0); } });
      return { key: k, lines: per, all, open: R2(open), dr: R2(dr), cr: R2(cr), close: R2(close), ag, over60: R2(ag[2] + ag[3]), ccs, rev: R2(rev), last: all.length ? all[all.length - 1].date : '' };
    });
    return { L, rows, cust, from, to, effCc, byEntry };
  }
  function pfx(id, label, val, dig) { const c = ST.coa; if (!c) return '<label>' + label + ' (كود)<input id="' + id + '" value="' + esc(val) + '" style="min-width:80px"></label>'; const ps = c.parents.filter(p => p.code[0] === dig && p.n > 0); return '<label>' + label + '<select id="' + id + '">' + ps.map(p => '<option value="' + esc(p.code) + '"' + (p.code === val ? ' selected' : '') + '>' + esc(p.code + ' - ' + p.name + ' (' + p.n + ' حساب تحته)') + '</option>').join('') + '</select></label>'; }
  const AGH = ['0-30 يوم', '31-60 يوم', '61-90 يوم', 'أكثر من 90 يوم'];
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
    h += '<div class="card"><div class="kpis"><div class="kpi"><small>عدد الحسابات</small><div>' + Rw.length + '</div></div><div class="kpi ' + (D.cust ? 'ok' : 'bad') + '"><small>' + (D.cust ? 'إجمالي مستحق لنا' : 'إجمالي مستحق علينا') + '</small><div>' + fmt(R2(pos.reduce((t, r) => t + r.close, 0))) + '</div></div><div class="kpi"><small>أرصدة عكسية (دفعات مقدمة)</small><div>' + fmt(R2(neg.reduce((t, r) => t + r.close, 0))) + '</div></div><div class="kpi bad"><small>متأخر أكثر من 60 يوم</small><div>' + fmt(tot(r => r.over60)) + '</div></div></div>';
    h += '<div class="row"><label>' + label + '<select id="jsel"><option value="">— كل ' + (D.cust ? 'العملاء' : 'الموردين') + ' (ملخص) —</option>' + Rw.map(r => '<option value="' + esc(r.key) + '"' + (ST.sel === r.key ? ' selected' : '') + '>' + esc(r.key) + '</option>').join('') + '</select></label><button class="b g" id="jx">تحميل Excel</button></div>';
    if (ST.sel && Rw.find(r => r.key === ST.sel)) { const r = Rw.find(x => x.key === ST.sel); let run = r.open;
      h += '<h4>كشف حساب: ' + esc(r.key) + '</h4><div class="kpis"><div class="kpi"><small>رصيد أول المدة</small><div>' + fmt(r.open) + '</div></div><div class="kpi"><small>مدين</small><div>' + fmt(r.dr) + '</div></div><div class="kpi"><small>دائن</small><div>' + fmt(r.cr) + '</div></div><div class="kpi ok"><small>الرصيد الختامي (' + (D.cust ? 'مدين = علينا له؟ لا: مستحق لنا' : 'دائن = مستحق له') + ')</small><div>' + fmt(r.close) + '</div></div></div>';
      h += tbl(['التاريخ', 'رقم القيد', 'البيان', 'مركز التكلفة', 'مدين', 'دائن', 'الرصيد'], r.lines.slice().sort((a, b) => a.date.localeCompare(b.date)).map(l => { run += D.cust ? l.dr - l.cr : l.cr - l.dr; return [l.date, l.no, l.ds, D.effCc(l), R2(l.dr), R2(l.cr), R2(run)]; }), { num: [4, 5, 6], limit: 1500 });
      h += '<h4>أعمار الرصيد</h4>' + tbl(AGH, [r.ag], { num: [0, 1, 2, 3] });
    } else {
      h += tbl([label, 'مراكز التكلفة', 'رصيد أول المدة', 'مدين', 'دائن', 'الرصيد الختامي', 'متأخر > 60 يوم', 'آخر حركة'], Rw.map(r => [r.key, r.ccs.join('، '), r.open, r.dr, r.cr, r.close, r.over60, r.last]), { num: [2, 3, 4, 5, 6], limit: 1000, rowCls: r => r[6] > 0 ? 'stO' : '' });
    }
    return h + '<div class="hint">المصدر: سطور قيود اليومية. الرصيد الموجب = ' + (D.cust ? 'مستحق لنا على العميل' : 'مستحق علينا للمورد') + '. لم يُختبر على قيود دفترة الحقيقية بعد.</div></div>';
  }
  function merged() {
    const ST0 = ST.kind; ST.kind = 'cust'; const C = build(); ST.kind = 'sup'; const S = build(); ST.kind = ST0;
    const L = C.L, cash = {}; L.filter(l => /^120[12]/.test(l.code)).forEach(l => { const k = l.code + ' - ' + l.acct; cash[k] = (cash[k] || 0) + l.dr - l.cr; });
    const cashTot = R2(Object.values(cash).reduce((t, x) => t + x, 0)), ar = R2(C.rows.reduce((t, r) => t + r.close, 0)), ap = R2(S.rows.reduce((t, r) => t + r.close, 0));
    let h = '<div class="card"><h3>المركز النهائي</h3><div class="kpis"><div class="kpi"><small>النقد والبنوك (1201/1202)</small><div>' + fmt(cashTot) + '</div></div><div class="kpi ok"><small>مستحق لنا من العملاء</small><div>' + fmt(ar) + '</div></div><div class="kpi bad"><small>مستحق علينا للموردين</small><div>' + fmt(ap) + '</div></div><div class="kpi"><small>الصافي (نقد + عملاء − موردين)</small><div>' + fmt(R2(cashTot + ar - ap)) + '</div></div></div><div class="hint">حتى تاريخ ' + esc(C.to) + '. الأرصدة الجارية من القيود، وليست قائمة مركز مالي كاملة.</div></div>';
    const ccs = {}; L.forEach(l => { const c = C.effCc(l) || '(بدون مركز)'; c.split(' + ').forEach(cc => { const o = ccs[cc] || (ccs[cc] = { rev: 0, cost: 0, n: 0 }); if (/^4/.test(l.code)) o.rev += l.cr - l.dr; else if (/^[5-9]/.test(l.code)) o.cost += l.dr - l.cr; o.n++; }); });
    const custCc = {}; C.rows.forEach(r => r.ccs.forEach(c => { (custCc[c] = custCc[c] || []).push(r); }));
    h += '<div class="card"><h3>حسب مركز التكلفة / المشروع</h3>' + tbl(['مركز التكلفة', 'إيرادات', 'تكاليف ومصروفات', 'الربح', 'عملاء مرتبطون', 'رصيد هؤلاء العملاء'], Object.keys(ccs).sort().map(k => { const o = ccs[k], cl = custCc[k] || []; return [k, R2(o.rev), R2(o.cost), R2(o.rev - o.cost), cl.length, R2(cl.reduce((t, r) => t + r.close, 0))]; }), { num: [1, 2, 3, 4, 5], limit: 500 }) + '<div class="hint">المركز يؤخذ من سطر القيد أو من أي سطر في نفس القيد، وهو وسم على مستوى القيد إن جاء من سحب دفترة. الإيرادات حسابات 4، التكاليف 5 إلى 9.</div></div>';
    h += '<div class="card"><h3>حسب العميل</h3>' + tbl(['العميل', 'مراكز التكلفة', 'مبيعات الفترة (إيراد في نفس القيود)', 'مدين (فواتير)', 'دائن (محصّل)', 'الرصيد', 'متأخر > 60'], C.rows.map(r => [r.key, r.ccs.join('، '), r.rev, r.dr, r.cr, r.close, r.over60]), { num: [2, 3, 4, 5, 6], limit: 1000 }) + '</div>';
    h += '<div class="card"><h3>حسب المورد</h3>' + tbl(['المورد', 'مراكز التكلفة', 'مشتريات (دائن)', 'مدفوع (مدين)', 'الرصيد المستحق', 'متأخر > 60'], S.rows.map(r => [r.key, r.ccs.join('، '), r.cr, r.dr, r.close, r.over60]), { num: [2, 3, 4, 5], limit: 1000 }) + '</div>';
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
  EXT.tabs.push(['jst', 'كشوف العملاء والموردين والمدمج']); EXT.views.jst = view; EXT.binds.jst = bind; window.__JST = { build, ageing };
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

})();
