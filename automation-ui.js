/* automation-ui.js - invoice automation + collections intelligence + analysis.
   Same single source as the collections page (__COLL, journal lines) and
   __RHANALYSIS for ratios. Nothing is sent or posted: reminders, statements
   and drafts are copy/download only, Ahmed reviews and sends himself.
   v2: priority action queue, escalating reminder tones, one consolidated
   statement per customer, expected-collections estimate with stated weights,
   concentration + monthly billed/collected, duplicate/missing-date checks,
   multi-line invoice draft with discount. */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const H = () => window.__H, en = () => !!(window.I18N && window.I18N.en && window.I18N.en()), T = (a, e) => en() ? e : a;
  const esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const ST = { terms: 30, cust: '', vat: 15, days: 30, disc: 0, q: '', bucket: 'all',
    lines: [{ desc: '', qty: 1, price: '' }] };
  let cache = { key: '', rows: null };
  function collRows() {
    const S = H() && H().S;
    const key = S && S.ds ? S.ds.map(d => d.name + ':' + (d.rows ? d.rows.length : 0)).join('|') + '#' + (window.__INTAKE ? window.__INTAKE.gen() : 0) : '';
    if (cache.key === key && cache.rows) return cache.rows;
    let rows = null;
    try { rows = window.__COLL && window.__COLL.data(); } catch (e) { rows = null; }
    cache = { key, rows };
    return rows;
  }
  const dayMs = 86400000;
  /* Expected-collection weights by ageing bucket: an explicit estimate,
     shown on screen, never presented as a promise. */
  const WEIGHT = { ok: 0.9, soon: 0.85, b0: 0.7, b30: 0.5, b60: 0.35, b90: 0.2, nodate: 0.3 };
  function tierOf(over) {
    if (over === null) return 'nodate';
    if (over > 90) return 'final';
    if (over > 60) return 'strong';
    if (over > 30) return 'firm';
    if (over > 0) return 'polite';
    return 'soon';
  }
  function compute(rows, terms, today) {
    const now = today ? Date.parse(today) : Date.now();
    const items = [], anomalies = [], seen = {};
    (rows || []).forEach(r => {
      (r.inv || []).forEach(i => {
        const dupKey = r.key + '|' + (i.no || '') + '|' + R2(i.amt) + '|' + (i.date || '');
        if (i.no && seen[dupKey]) anomalies.push({ kind: 'dup', cust: r.key, no: i.no, date: i.date || '', amt: R2(i.amt) });
        seen[dupKey] = 1;
        if (!i.date && i.rem > 0.5) anomalies.push({ kind: 'nodate', cust: r.key, no: i.no || '', date: '', amt: R2(i.rem) });
        if (i.paid > i.amt + 0.5) anomalies.push({ kind: 'overpaid', cust: r.key, no: i.no || '', date: i.date || '', amt: R2(i.paid - i.amt) });
        if (!(i.rem > 0.5)) return;
        const t = i.date ? Date.parse(i.date) : NaN;
        const due = isNaN(t) ? null : t + terms * dayMs;
        const over = due === null ? null : Math.floor((now - due) / dayMs);
        const bucket = over === null ? 'nodate' : over > 90 ? 'b90' : over > 60 ? 'b60' : over > 30 ? 'b30' : over > 0 ? 'b0' : over >= -7 ? 'soon' : 'ok';
        /* Priority: money at risk grows with amount and lateness. */
        const score = R2(i.rem * (1 + Math.max(over || 0, 0) / 30));
        items.push({ cust: r.key, date: i.date || '', no: i.no || '', ds: i.ds || '', amt: R2(i.amt), paid: R2(i.paid), rem: R2(i.rem),
          due: due === null ? '' : new Date(due).toISOString().slice(0, 10), over, bucket, score, tier: tierOf(over) });
      });
      if (r.openItem && r.openItem.rem > 0.5) items.push({ cust: r.key, date: '', no: '', ds: 'رصيد افتتاحي', amt: R2(r.openItem.amt), paid: R2(r.openItem.paid), rem: R2(r.openItem.rem), due: '', over: null, bucket: 'nodate', score: R2(r.openItem.rem), tier: 'nodate' });
    });
    items.sort((a, b) => b.score - a.score);
    const sum = f => R2(items.filter(f).reduce((t, x) => t + x.rem, 0));
    const billed = R2((rows || []).reduce((t, r) => t + (r.billed || 0) + Math.max(r.opening || 0, 0), 0));
    const collected = R2((rows || []).reduce((t, r) => t + (r.collected || 0) + (r.credit || 0), 0));
    const open = sum(() => true);
    /* Per-customer roll-up from the same items + payment history. */
    const custMap = {};
    items.forEach(x => { const c = custMap[x.cust] = custMap[x.cust] || { cust: x.cust, open: 0, overdue: 0, n: 0, oldest: null, items: [] };
      c.open = R2(c.open + x.rem); c.n++; c.items.push(x);
      if (x.over !== null && x.over > 0) { c.overdue = R2(c.overdue + x.rem); c.oldest = Math.max(c.oldest || 0, x.over); } });
    (rows || []).forEach(r => { const c = custMap[r.key]; if (!c) return;
      c.billed = R2((r.billed || 0) + Math.max(r.opening || 0, 0)); c.collected = R2((r.collected || 0) + (r.credit || 0));
      c.rate = c.billed > 0.5 ? R2(c.collected / c.billed * 100) : null;
      const pd = (r.pays || []).map(p => p.date).filter(Boolean).sort();
      c.lastPay = pd.length ? pd[pd.length - 1] : ''; });
    const customers = Object.values(custMap).sort((a, b) => b.open - a.open);
    customers.forEach(c => { c.share = open > 0.5 ? R2(c.open / open * 100) : 0; });
    const top5 = R2(customers.slice(0, 5).reduce((t, c) => t + c.open, 0));
    /* Monthly billed vs collected (invoice date / payment date). */
    const months = {};
    (rows || []).forEach(r => {
      (r.inv || []).forEach(i => { const m = String(i.date || '').slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) { const x = months[m] = months[m] || { m, billed: 0, collected: 0 }; x.billed = R2(x.billed + i.amt); } });
      (r.pays || []).forEach(p => { const m = String(p.date || '').slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) { const x = months[m] = months[m] || { m, billed: 0, collected: 0 }; x.collected = R2(x.collected + p.amt); } });
    });
    const monthly = Object.values(months).sort((a, b) => a.m.localeCompare(b.m)).slice(-12);
    const expected = days => R2(items.filter(x => x.over !== null && x.over > -days)
      .reduce((t, x) => t + x.rem * (WEIGHT[x.bucket] || 0), 0));
    return { items, billed, collected, rate: billed > 0.5 ? R2(collected / billed * 100) : null,
      open, overdue: sum(x => x.over !== null && x.over > 0), soon: sum(x => x.bucket === 'soon'),
      buckets: { ok: sum(x => x.bucket === 'ok'), soon: sum(x => x.bucket === 'soon'), b0: sum(x => x.bucket === 'b0'),
        b30: sum(x => x.bucket === 'b30'), b60: sum(x => x.bucket === 'b60'), b90: sum(x => x.bucket === 'b90'), nodate: sum(x => x.bucket === 'nodate') },
      customers, anomalies, monthly, top5, top5Share: open > 0.5 ? R2(top5 / open * 100) : 0,
      exp7: expected(7), exp30: expected(30) };
  }
  function analysis() { try { return window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { return null; } }
  function forecast(A) {
    if (!A || !A.from || !A.to) return null;
    const days = Math.round((Date.parse(A.to) - Date.parse(A.from)) / dayMs) + 1;
    if (!(days > 0)) return null;
    const per = v => R2((+v || 0) / days * 30);
    return { days, rev30: per(A.rev), exp30: per(A.exp), net30: per(A.ni) };
  }
  const TIER_AR = {
    soon: 'تذكير ودي قبل الاستحقاق', polite: 'تذكير بالسداد', firm: 'تذكير ثانٍ — تأخر السداد',
    strong: 'تذكير عاجل — تأخر طويل', final: 'إشعار أخير قبل التصعيد', nodate: 'تذكير بسداد مستحق' };
  function reminderText(x) {
    if (en()) return 'Reminder: ' + x.cust + ' invoice ' + (x.no || '') + ' dated ' + (x.date || '') + ', remaining ' + fmt(x.rem) + ', due ' + (x.due || '—') + (x.over > 0 ? ' (' + x.over + ' days overdue)' : '') + '. Please pay or contact us to schedule.';
    const head = TIER_AR[x.tier] || TIER_AR.nodate;
    return 'السلام عليكم، ' + head + ': ' + x.cust + ' — فاتورة/مستخلص ' + (x.no || '') + ' بتاريخ ' + (x.date || '—') +
      '، المتبقي ' + fmt(x.rem) + '، الاستحقاق ' + (x.due || '—') + (x.over > 0 ? ' (متأخر ' + x.over + ' يوم)' : '') +
      (x.tier === 'final' || x.tier === 'strong' ? '. نرجو السداد أو التواصل لجدولة المبلغ. شكرًا لكم.' : '. شكرًا لكم.');
  }
  function statementText(c) {
    const lines = c.items.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map(x => '• ' + (x.no || '—') + ' | ' + (x.date || 'بدون تاريخ') + ' | الاستحقاق ' + (x.due || '—') + ' | المتبقي ' + fmt(x.rem));
    return T('السلام عليكم، كشف بالمستحقات المفتوحة: ' + c.cust + '\n' + lines.join('\n') +
      '\nالإجمالي المستحق: ' + fmt(c.open) + (c.overdue > 0.5 ? ' (منه متأخر ' + fmt(c.overdue) + ')' : '') +
      '\nنرجو السداد أو التواصل لجدولة المبلغ. شكرًا لكم.',
      'Open statement: ' + c.cust + '\n' + lines.join('\n') + '\nTotal due: ' + fmt(c.open));
  }
  function draft() {
    const lines = ST.lines.map(l => ({ desc: l.desc, qty: +l.qty || 0, price: parseFloat(String(l.price).replace(/,/g, '')) || 0,
      total: R2((+l.qty || 0) * (parseFloat(String(l.price).replace(/,/g, '')) || 0)) }));
    const subtotal = R2(lines.reduce((t, l) => t + l.total, 0));
    const discount = R2(subtotal * Math.min(Math.max(+ST.disc || 0, 0), 100) / 100);
    const amt = R2(subtotal - discount);
    const vat = R2(amt * (+ST.vat || 0) / 100);
    const due = new Date(Date.now() + (+ST.days || 0) * dayMs).toISOString().slice(0, 10);
    return { lines, subtotal, discount, amt, vat, total: R2(amt + vat), due };
  }
  const kpi = (t, v, c) => '<div class="kpi" style="border-top:4px solid ' + c + '"><small>' + t + '</small><div>' + v + '</div></div>';
  const ACTION = { final: ['🔴 صعّد الآن', '#b00020'], strong: ['🟠 اتصل اليوم', '#c2410c'], firm: ['🟡 ابعت تذكير ثانٍ', '#a66b00'],
    polite: ['🔵 ابعت تذكير', '#2563eb'], soon: ['⚪ ذكّر قبل الاستحقاق', '#555'], nodate: ['⚫ راجع التاريخ', '#333'] };
  function view() {
    const rows = collRows(), A = analysis();
    let h = '<div class="card"><h3>⚡ ' + T('أتمتة الفواتير والتحليل المالي', 'Invoice automation & financial analysis') + '</h3>' +
      '<p class="muted">' + T('من نفس قيودك المحمّلة: قائمة إجراءات بالأولوية (المبلغ × التأخير)، تذكيرات بدرجة تصعيد حسب التأخير، كشف مجمّع لكل عميل، توقّع تحصيل، وكشف تكرار. لا شيء يُرسل أو يُرحَّل تلقائيًا؛ أنت تراجع وتبعت بنفسك.', 'From your loaded entries: priority action queue, escalating reminders, consolidated customer statements, collection outlook and duplicate checks. Nothing is sent or posted automatically.') + '</p></div>';
    if (!rows || !rows.length) {
      h += '<div class="card"><p>' + T('حمّل قيودك أو اسحب من دفترة أولًا، وستظهر الفواتير المفتوحة والمتأخرات هنا تلقائيًا.', 'Load your entries or pull from Daftra first; open invoices and overdue items will appear here.') + '</p>' +
        '<button class="btn" data-auto-go="conn">☁ ' + T('سحب من دفترة', 'Pull from Daftra') + '</button> <button class="btn" data-auto-go="files">📁 ' + T('الملفات', 'Files') + '</button></div>';
    } else {
      const C = compute(rows, ST.terms);
      window.__AUTO_LAST = C;
      h += '<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><label>' + T('أجل السداد (يوم من تاريخ الفاتورة)', 'Payment terms (days from invoice date)') +
        ' <input type="number" id="au-terms" min="0" value="' + ST.terms + '" style="min-width:80px"></label>' +
        '<button class="btn" id="au-xl">⬇ Excel</button></div>' +
        '<div class="row" style="margin-top:10px">' +
        kpi(T('المفوتر + الافتتاحي', 'Billed + opening'), fmt(C.billed), '#2563eb') +
        kpi(T('المحصّل + الإشعارات', 'Collected + credit notes'), fmt(C.collected), '#0a7d33') +
        kpi(T('نسبة التحصيل', 'Collection rate'), C.rate === null ? '—' : C.rate + '%', '#7c3aed') +
        kpi(T('المفتوح', 'Open'), fmt(C.open), '#b45309') +
        kpi(T('المتأخر عن الاستحقاق', 'Overdue'), fmt(C.overdue), '#b00020') +
        kpi(T('يستحق خلال 7 أيام', 'Due within 7 days'), fmt(C.soon), '#a66b00') +
        kpi(T('تحصيل متوقّع 7 أيام (تقدير)', 'Expected 7d (estimate)'), fmt(C.exp7), '#0b6e4f') +
        kpi(T('تحصيل متوقّع 30 يوم (تقدير)', 'Expected 30d (estimate)'), fmt(C.exp30), '#0b6e4f') + '</div>' +
        '<p class="muted">' + T('التوقّع تقدير بأوزان حسب عمر الدين: غير مستحق 90%، خلال 7 أيام 85%، متأخر 1–30 يوم 70%، 31–60: 50%، 61–90: 35%، أكثر من 90: 20%. للمتابعة فقط، مش وعد تحصيل.', 'Estimate weighted by ageing (90/85/70/50/35/20%). For follow-up only.') + '</p>' +
        '<div style="overflow:auto"><table class="t"><tr><th>' + T('العمر', 'Ageing') + '</th>' +
        [['ok', 'غير مستحق'], ['soon', 'خلال 7 أيام'], ['b0', '1–30'], ['b30', '31–60'], ['b60', '61–90'], ['b90', '90+'], ['nodate', 'بدون تاريخ']]
          .map(([k, l]) => '<th><button class="btn" data-au-bucket="' + k + '">' + T(l, k) + '</button></th>').join('') + '</tr>' +
        '<tr><td>' + T('المتبقي', 'Remaining') + '</td>' + ['ok', 'soon', 'b0', 'b30', 'b60', 'b90', 'nodate'].map(k => '<td>' + fmt(C.buckets[k]) + '</td>').join('') + '</tr></table></div>' +
        '<p class="muted">' + T('اضغط أي عمر لتصفية القائمة تحته، واضغطه تاني للإلغاء.', 'Click an ageing bucket to filter; click again to clear.') + '</p></div>';
      /* Action queue: highest money-at-risk first. */
      const queue = C.items.filter(x => x.over === null || x.over > -7).slice(0, 10);
      h += '<div class="card"><h3>🎯 ' + T('اعمل إيه النهاردة — أعلى 10 بالأولوية', 'Today\'s action queue — top 10') + '</h3>' +
        (queue.length ? '<div style="overflow:auto"><table class="t"><tr><th>' + T('الإجراء', 'Action') + '</th><th>' + T('العميل', 'Customer') + '</th><th>' + T('الفاتورة', 'Invoice') + '</th><th>' + T('التأخير', 'Overdue') + '</th><th>' + T('المتبقي', 'Remaining') + '</th><th></th></tr>' +
          queue.map(x => { const i = C.items.indexOf(x), a = ACTION[x.tier] || ACTION.nodate;
            return '<tr><td style="color:' + a[1] + ';font-weight:800">' + a[0] + '</td><td>' + esc(x.cust) + '</td><td>' + esc(x.no) + '</td><td>' + (x.over === null ? '—' : x.over + ' ' + T('يوم', 'd')) + '</td><td>' + fmt(x.rem) + '</td><td><button class="btn" data-au-copy="' + i + '">📋 ' + T('نسخ التذكير', 'Copy') + '</button></td></tr>'; }).join('') + '</table></div>'
          : '<p>✅ ' + T('لا إجراءات عاجلة.', 'No urgent actions.') + '</p>') + '</div>';
      /* Customers: concentration + one consolidated statement each. */
      h += '<div class="card"><h3>👥 ' + T('العملاء — التركيز وكشف مجمّع', 'Customers — concentration & statements') + '</h3>' +
        '<p class="muted">' + T('أعلى 5 عملاء = ' + fmt(C.top5) + ' (' + C.top5Share + '% من المفتوح). كل ما النسبة تعلى، تأخير عميل واحد يوجع أكثر.', 'Top 5 = ' + C.top5Share + '% of open.') + '</p>' +
        '<div style="overflow:auto;max-height:420px"><table class="t"><tr><th>' + T('العميل', 'Customer') + '</th><th>' + T('المفتوح', 'Open') + '</th><th>%</th><th>' + T('المتأخر', 'Overdue') + '</th><th>' + T('أقدم تأخير', 'Oldest') + '</th><th>' + T('نسبة تحصيله', 'His rate') + '</th><th>' + T('آخر سداد', 'Last payment') + '</th><th></th></tr>' +
        C.customers.slice(0, 50).map((c, i) => '<tr><td>' + esc(c.cust) + ' (' + c.n + ')</td><td>' + fmt(c.open) + '</td><td>' + c.share + '%</td><td style="color:' + (c.overdue > 0.5 ? '#b00020' : '#0a7d33') + ';font-weight:700">' + fmt(c.overdue) + '</td><td>' + (c.oldest === null ? '—' : c.oldest + ' ' + T('يوم', 'd')) + '</td><td>' + (c.rate === null || c.rate === undefined ? '—' : c.rate + '%') + '</td><td>' + esc(c.lastPay || '—') + '</td><td><button class="btn" data-au-stmt="' + i + '">📋 ' + T('نسخ الكشف', 'Copy statement') + '</button></td></tr>').join('') +
        '</table></div></div>';
      /* Monthly billed vs collected bars. */
      if (C.monthly.length) {
        const mx = Math.max.apply(null, C.monthly.map(m => Math.max(m.billed, m.collected)).concat([1]));
        h += '<div class="card"><h3>📈 ' + T('شهريًا: مفوتر مقابل محصّل', 'Monthly billed vs collected') + '</h3>' +
          C.monthly.map(m => '<div style="display:flex;gap:8px;align-items:center;margin:3px 0"><span style="min-width:64px">' + m.m + '</span>' +
            '<span style="flex:1"><span style="display:block;height:10px;background:#2563eb;width:' + Math.round(m.billed / mx * 100) + '%"></span>' +
            '<span style="display:block;height:10px;background:#0a7d33;width:' + Math.round(m.collected / mx * 100) + '%"></span></span>' +
            '<span style="min-width:210px">' + fmt(m.billed) + ' / ' + fmt(m.collected) + '</span></div>').join('') +
          '<p class="muted">🔵 ' + T('مفوتر', 'billed') + ' · 🟢 ' + T('محصّل', 'collected') + '</p></div>';
      }
      if (C.anomalies.length) {
        const AN = { dup: T('تكرار محتمل: نفس العميل والرقم والمبلغ والتاريخ', 'Possible duplicate'), nodate: T('فاتورة مفتوحة بدون تاريخ', 'Open invoice without date'), overpaid: T('مسدد أكثر من الفاتورة', 'Paid more than invoiced') };
        h += '<div class="card"><h3>⚠ ' + T('فحص الفواتير — يحتاج مراجعة', 'Invoice checks') + ' (' + C.anomalies.length + ')</h3>' +
          '<div style="overflow:auto;max-height:260px"><table class="t"><tr><th>' + T('الملاحظة', 'Note') + '</th><th>' + T('العميل', 'Customer') + '</th><th>' + T('الفاتورة', 'Invoice') + '</th><th>' + T('التاريخ', 'Date') + '</th><th>' + T('المبلغ', 'Amount') + '</th></tr>' +
          C.anomalies.slice(0, 100).map(a => '<tr><td>' + AN[a.kind] + '</td><td>' + esc(a.cust) + '</td><td>' + esc(a.no) + '</td><td>' + esc(a.date) + '</td><td>' + fmt(a.amt) + '</td></tr>').join('') + '</table></div>' +
          '<p class="muted">' + T('دي ملاحظات مراجعة من القيود، مش حكم نهائي: راجع المستند قبل أي تعديل.', 'Review notes from entries, not a final verdict.') + '</p></div>';
      }
      const q = ST.q.trim().toLowerCase();
      const list = C.items.map((x, i) => ({ x, i })).filter(o =>
        (ST.bucket === 'all' || o.x.bucket === ST.bucket) &&
        (!q || (o.x.cust + ' ' + o.x.no).toLowerCase().includes(q)));
      h += '<div class="card"><h3>🔔 ' + T('كل التذكيرات — بالأولوية', 'All reminders — by priority') + '</h3>' +
        '<input id="au-q" placeholder="🔍 ' + T('ابحث عميل أو رقم فاتورة', 'Search customer or invoice') + '" value="' + esc(ST.q) + '" style="min-width:260px;margin-bottom:8px">' +
        (list.length ? '<div style="overflow:auto;max-height:460px"><table class="t"><tr><th>' + T('العميل', 'Customer') + '</th><th>' + T('الفاتورة/القيد', 'Invoice/entry') + '</th><th>' + T('التاريخ', 'Date') + '</th><th>' + T('الاستحقاق', 'Due') + '</th><th>' + T('التأخير (يوم)', 'Overdue days') + '</th><th>' + T('المتبقي', 'Remaining') + '</th><th></th></tr>' +
          list.slice(0, 200).map(o => '<tr><td>' + esc(o.x.cust) + '</td><td>' + esc(o.x.no) + (o.x.ds ? ' · ' + esc(String(o.x.ds).slice(0, 40)) : '') + '</td><td>' + esc(o.x.date) + '</td><td>' + esc(o.x.due) + '</td><td style="color:' + (o.x.over > 0 ? '#b00020' : '#0a7d33') + ';font-weight:700">' + (o.x.over === null ? '—' : o.x.over) + '</td><td>' + fmt(o.x.rem) + '</td><td><button class="btn" data-au-copy="' + o.i + '">📋 ' + T('نسخ التذكير', 'Copy reminder') + '</button></td></tr>').join('') +
          '<tr style="font-weight:800;background:#eef2ff"><td colspan="5">' + T('إجمالي المفتوح', 'Total open') + '</td><td>' + fmt(C.open) + '</td><td></td></tr></table></div>' +
          (list.length > 200 ? '<p class="muted">' + T('المعروض أول 200، والإكسل فيه الكل.', 'Showing first 200; Excel has all.') + '</p>' : '')
          : '<p>✅ ' + T('لا فواتير مطابقة.', 'No matching invoices.') + '</p>') + '</div>';
    }
    const d = draft();
    h += '<div class="card"><h3>🧾 ' + T('مسودة فاتورة — بنود متعددة', 'Invoice draft — multi-line') + '</h3>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<label>' + T('العميل', 'Customer') + ' <input id="au-cust" value="' + esc(ST.cust) + '" style="min-width:200px"></label>' +
      '<label>' + T('خصم %', 'Discount %') + ' <input id="au-disc" type="number" value="' + ST.disc + '" style="min-width:70px"></label>' +
      '<label>' + T('الضريبة %', 'VAT %') + ' <input id="au-vat" type="number" value="' + ST.vat + '" style="min-width:70px"></label>' +
      '<label>' + T('الأجل (يوم)', 'Terms (days)') + ' <input id="au-days" type="number" value="' + ST.days + '" style="min-width:70px"></label></div>' +
      '<div style="overflow:auto;margin-top:8px"><table class="t"><tr><th>' + T('البيان', 'Description') + '</th><th>' + T('الكمية', 'Qty') + '</th><th>' + T('السعر', 'Price') + '</th><th>' + T('الإجمالي', 'Line total') + '</th><th></th></tr>' +
      ST.lines.map((l, i) => '<tr><td><input data-au-line="' + i + ':desc" value="' + esc(l.desc) + '" style="min-width:220px"></td>' +
        '<td><input data-au-line="' + i + ':qty" type="number" value="' + esc(l.qty) + '" style="width:80px"></td>' +
        '<td><input data-au-line="' + i + ':price" type="number" value="' + esc(l.price) + '" style="width:120px"></td>' +
        '<td>' + fmt(d.lines[i].total) + '</td><td><button class="btn" data-au-del="' + i + '">✖</button></td></tr>').join('') + '</table></div>' +
      '<button class="btn" id="au-add">➕ ' + T('ضيف بند', 'Add line') + '</button>' +
      '<p>' + T('المجموع', 'Subtotal') + ': <b>' + fmt(d.subtotal) + '</b> · ' + T('الخصم', 'Discount') + ': <b>' + fmt(d.discount) + '</b> · ' +
      T('بدون ضريبة', 'Ex-VAT') + ': <b>' + fmt(d.amt) + '</b> · ' + T('الضريبة', 'VAT') + ': <b>' + fmt(d.vat) + '</b> · ' +
      T('الإجمالي', 'Total') + ': <b>' + fmt(d.total) + '</b> · ' + T('الاستحقاق', 'Due') + ': <b>' + d.due + '</b></p>' +
      '<button class="btn" id="au-draft-copy">📋 ' + T('نسخ المسودة', 'Copy draft') + '</button> <button class="btn" id="au-draft-xl">⬇ Excel</button>' +
      '<p class="muted">' + T('مسودة للمراجعة فقط، لا تُصدر ولا تُرحَّل من هنا.', 'Draft for review only; not issued or posted from here.') + '</p></div>';
    if (A) {
      const F = forecast(A);
      const yl = A.yearList || [], Y = A.years || {};
      const y2 = yl[yl.length - 1], y1 = yl.filter(y => y !== y2).pop();
      const varRow = (lab, k, pct) => {
        if (!y1 || !Y[y1] || Y[y1][k] === null || Y[y1][k] === undefined || Y[y2][k] === null || Y[y2][k] === undefined) return '';
        const a = Y[y1][k], b = Y[y2][k], df = R2(b - a), p = a ? R2(df / Math.abs(a) * 100) : null;
        return '<tr><td>' + lab + '</td><td>' + fmt(a) + (pct ? '%' : '') + '</td><td>' + fmt(b) + (pct ? '%' : '') + '</td><td>' + fmt(df) + '</td><td>' + (p === null ? '—' : p + '%') + '</td></tr>';
      };
      h += '<div class="card"><h3>📊 ' + T('التحليل المالي — خلاصة وتوقّع', 'Financial analysis — summary & forecast') + '</h3>' +
        '<p class="muted">' + esc(A.from || '') + ' → ' + esc(A.to || '') + ' · ' + (A.lines || 0) + ' ' + T('سطر، نفس أرقام التقرير الشامل.', 'lines, same figures as the comprehensive report.') + '</p>' +
        '<div class="row">' + kpi(T('الإيرادات', 'Revenue'), fmt(A.rev), '#2ca02c') + kpi(T('المصروفات', 'Expenses'), fmt(A.exp), '#c2185b') +
        kpi(T('صافي الربح/(الخسارة)', 'Net profit/(loss)'), fmt(A.ni), A.ni >= 0 ? '#0b6e4f' : '#b00020') +
        kpi(T('هامش الصافي', 'Net margin'), A.margin === null || A.margin === undefined ? '—' : A.margin + '%', '#7c3aed') +
        kpi(T('نسبة التداول', 'Current ratio'), A.currentRatio === null || A.currentRatio === undefined ? '—' : A.currentRatio, '#2563eb') +
        kpi(T('أيام التحصيل', 'Receivables days'), A.arDays === null || A.arDays === undefined ? '—' : A.arDays, '#b45309') + '</div>' +
        (y1 ? '<div style="overflow:auto;margin-top:8px"><table class="t"><tr><th>' + T('الانحراف', 'Variance') + '</th><th>' + y1 + '</th><th>' + y2 + '</th><th>' + T('الفرق', 'Difference') + '</th><th>%</th></tr>' +
          varRow(T('الإيرادات', 'Revenue'), 'rev') + varRow(T('المصروفات', 'Expenses'), 'exp') + varRow(T('صافي النتيجة', 'Net result'), 'ni') + varRow(T('الهامش', 'Margin'), 'margin', 1) + '</table></div>' : '') +
        (F ? '<p>' + T('توقّع خطي لأقرب 30 يوم بنفس معدل الفترة (' + F.days + ' يوم): إيراد ', 'Linear 30-day forecast at the period rate (' + F.days + ' days): revenue ') +
          '<b>' + fmt(F.rev30) + '</b> · ' + T('مصروف', 'expenses') + ' <b>' + fmt(F.exp30) + '</b> · ' + T('صافي', 'net') + ' <b>' + fmt(F.net30) + '</b>. ' +
          T('تقدير للمتابعة، ليس وعدًا ولا موازنة معتمدة.', 'An estimate for follow-up, not a promise or approved budget.') + '</p>' : '') +
        '<button class="btn" data-auto-go="guide2">📊 ' + T('التحليل المالي الكامل', 'Full financial analysis') + '</button> ' +
        '<button class="btn" data-auto-go="coll">💰 ' + T('التحصيل والمستخلصات', 'Billing & collections') + '</button> ' +
        '<button class="btn" data-auto-go="invread">🧾 ' + T('قراءة الفواتير', 'Invoice reader') + '</button></div>';
    }
    return h;
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { } ta.remove(); return Promise.resolve();
  }
  function bind() {
    document.querySelectorAll('[data-auto-go]').forEach(b => b.onclick = () => { if (window.__RHGO) window.__RHGO(b.dataset.autoGo); });
    const tm = $('au-terms'); if (tm) tm.onchange = () => { ST.terms = Math.max(0, +tm.value || 0); window.__render(); };
    document.querySelectorAll('[data-au-bucket]').forEach(b => b.onclick = () => {
      ST.bucket = ST.bucket === b.dataset.auBucket ? 'all' : b.dataset.auBucket; window.__render(); });
    const q = $('au-q'); if (q) q.oninput = () => { ST.q = q.value; const p = q.selectionStart; window.__render();
      const n = $('au-q'); if (n) { n.focus(); n.setSelectionRange(p, p); } };
    document.querySelectorAll('[data-au-copy]').forEach(b => b.onclick = () => {
      const C = window.__AUTO_LAST, x = C && C.items[+b.dataset.auCopy]; if (!x) return;
      copyText(reminderText(x)).then(() => H().toast(T('اتنسخ التذكير، ابعته بنفسك.', 'Reminder copied; send it yourself.')));
    });
    document.querySelectorAll('[data-au-stmt]').forEach(b => b.onclick = () => {
      const C = window.__AUTO_LAST, c = C && C.customers[+b.dataset.auStmt]; if (!c) return;
      copyText(statementText(c)).then(() => H().toast(T('اتنسخ كشف العميل، ابعته بنفسك.', 'Statement copied; send it yourself.')));
    });
    [['au-cust', 'cust'], ['au-disc', 'disc'], ['au-vat', 'vat'], ['au-days', 'days']].forEach(([id, k]) => {
      const i = $(id); if (i) i.onchange = () => { ST[k] = i.value; window.__render(); };
    });
    document.querySelectorAll('[data-au-line]').forEach(i => i.onchange = () => {
      const [idx, k] = i.dataset.auLine.split(':'); ST.lines[+idx][k] = i.value; window.__render(); });
    const add = $('au-add'); if (add) add.onclick = () => { ST.lines.push({ desc: '', qty: 1, price: '' }); window.__render(); };
    document.querySelectorAll('[data-au-del]').forEach(b => b.onclick = () => {
      if (ST.lines.length > 1) ST.lines.splice(+b.dataset.auDel, 1); window.__render(); });
    const dc = $('au-draft-copy'); if (dc) dc.onclick = () => { const d = draft();
      copyText(T('فاتورة — العميل: ', 'Invoice — customer: ') + ST.cust + '\n' +
        d.lines.filter(l => l.desc || l.total).map(l => '• ' + l.desc + ' × ' + l.qty + ' = ' + fmt(l.total)).join('\n') +
        '\n' + T('المجموع ', 'subtotal ') + fmt(d.subtotal) + ' | ' + T('خصم ', 'discount ') + fmt(d.discount) +
        ' | ' + T('ضريبة ', 'VAT ') + fmt(d.vat) + ' | ' + T('الإجمالي ', 'total ') + fmt(d.total) + ' | ' + T('الاستحقاق ', 'due ') + d.due)
        .then(() => H().toast(T('اتنسخت المسودة.', 'Draft copied.'))); };
    const dx = $('au-draft-xl'); if (dx) dx.onclick = () => { const d = draft();
      H().download([[T('مسودة فاتورة', 'Invoice draft'),
        [[T('العميل', 'Customer'), ST.cust], [T('البيان', 'Description'), T('الكمية', 'Qty'), T('السعر', 'Price'), T('الإجمالي', 'Line total')]]
          .concat(d.lines.map(l => [l.desc, l.qty, l.price, l.total]))
          .concat([[T('المجموع', 'Subtotal'), '', '', d.subtotal], [T('الخصم', 'Discount'), '', '', d.discount],
            [T('بدون ضريبة', 'Ex-VAT'), '', '', d.amt], [T('الضريبة', 'VAT'), '', '', d.vat],
            [T('الإجمالي', 'Total'), '', '', d.total], [T('الاستحقاق', 'Due'), '', '', d.due]]),
        [36, 12, 16, 16]]], 'invoice-draft.xlsx'); };
    const xl = $('au-xl'); if (xl) xl.onclick = () => {
      const C = window.__AUTO_LAST; if (!C) return;
      H().download([
        [T('تذكيرات الفواتير', 'Invoice reminders'),
          [[T('الأولوية (المبلغ × التأخير)', 'Priority score'), T('العميل', 'Customer'), T('الفاتورة/القيد', 'Invoice/entry'), T('البيان', 'Description'), T('التاريخ', 'Date'), T('الاستحقاق', 'Due'), T('التأخير (يوم)', 'Overdue days'), T('المبلغ', 'Amount'), T('المسدد', 'Settled'), T('المتبقي', 'Remaining'), T('نص التذكير', 'Reminder text')]]
            .concat(C.items.map(x => [x.score, x.cust, x.no, x.ds, x.date, x.due, x.over === null ? '' : x.over, x.amt, x.paid, x.rem, reminderText(x)]))
            .concat([['', '', '', T('إجمالي المفتوح', 'Total open'), '', '', '', '', '', C.open, '']]),
          [16, 30, 16, 36, 12, 12, 14, 16, 16, 16, 60]],
        [T('العملاء', 'Customers'),
          [[T('العميل', 'Customer'), T('المفتوح', 'Open'), '%', T('المتأخر', 'Overdue'), T('أقدم تأخير', 'Oldest overdue'), T('نسبة تحصيله', 'Collection rate'), T('آخر سداد', 'Last payment'), T('نص الكشف', 'Statement text')]]
            .concat(C.customers.map(c => [c.cust, c.open, c.share, c.overdue, c.oldest === null ? '' : c.oldest, c.rate === null || c.rate === undefined ? '' : c.rate, c.lastPay || '', statementText(c)])),
          [30, 16, 10, 16, 14, 14, 14, 70]],
        [T('شهريًا', 'Monthly'),
          [[T('الشهر', 'Month'), T('مفوتر', 'Billed'), T('محصّل', 'Collected')]].concat(C.monthly.map(m => [m.m, m.billed, m.collected])),
          [14, 18, 18]]
      ], 'invoice-automation.xlsx');
    };
  }
  E.tabs.push(['auto', '⚡ أتمتة الفواتير والتحليل']);
  E.views.auto = view; E.binds.auto = bind;
  window.__AUTO = { compute, forecast, reminderText, statementText, draft: () => draft(), _ST: ST };
})();
