/* automation-ui.js - invoice automation + financial analysis actions.
   Ideas adapted from Sleem's AI Marketplace skill catalogue (invoice
   automation: creation, payment tracking, reminders, bookkeeping;
   financial analysis: ratios, variance, forecasts, expense tracking),
   rebuilt on Recon Hub's own loaded entries: billing/collections come
   from __COLL (same source as the collections page) and ratios from
   __RHANALYSIS (same source/period as the comprehensive report).
   Nothing is sent or posted anywhere: reminders and invoice drafts are
   copy/download only, for Ahmed to review and send himself. */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const H = () => window.__H, en = () => !!(window.I18N && window.I18N.en && window.I18N.en()), T = (a, e) => en() ? e : a;
  const esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const ST = { terms: 30, cust: '', amt: '', vat: 15, days: 30, desc: '' };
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
  function compute(rows, terms, today) {
    const now = today ? Date.parse(today) : Date.now();
    const items = [];
    (rows || []).forEach(r => {
      (r.inv || []).forEach(i => {
        if (!(i.rem > 0.5)) return;
        const t = i.date ? Date.parse(i.date) : NaN;
        const due = isNaN(t) ? null : t + terms * dayMs;
        const over = due === null ? null : Math.floor((now - due) / dayMs);
        items.push({ cust: r.key, date: i.date || '', no: i.no || '', ds: i.ds || '', amt: R2(i.amt), paid: R2(i.paid), rem: R2(i.rem),
          due: due === null ? '' : new Date(due).toISOString().slice(0, 10), over,
          bucket: over === null ? 'nodate' : over > 90 ? 'b90' : over > 60 ? 'b60' : over > 30 ? 'b30' : over > 0 ? 'b0' : over >= -7 ? 'soon' : 'ok' });
      });
      if (r.openItem && r.openItem.rem > 0.5) items.push({ cust: r.key, date: '', no: '', ds: 'رصيد افتتاحي', amt: R2(r.openItem.amt), paid: R2(r.openItem.paid), rem: R2(r.openItem.rem), due: '', over: null, bucket: 'nodate' });
    });
    items.sort((a, b) => (b.over === null ? -1e9 : b.over) - (a.over === null ? -1e9 : a.over) || b.rem - a.rem);
    const sum = f => R2(items.filter(f).reduce((t, x) => t + x.rem, 0));
    const billed = R2((rows || []).reduce((t, r) => t + (r.billed || 0) + Math.max(r.opening || 0, 0), 0));
    const collected = R2((rows || []).reduce((t, r) => t + (r.collected || 0) + (r.credit || 0), 0));
    return { items, billed, collected, rate: billed > 0.5 ? R2(collected / billed * 100) : null,
      open: sum(() => true), overdue: sum(x => x.over !== null && x.over > 0), soon: sum(x => x.bucket === 'soon'),
      buckets: { ok: sum(x => x.bucket === 'ok'), soon: sum(x => x.bucket === 'soon'), b0: sum(x => x.bucket === 'b0'),
        b30: sum(x => x.bucket === 'b30'), b60: sum(x => x.bucket === 'b60'), b90: sum(x => x.bucket === 'b90'), nodate: sum(x => x.bucket === 'nodate') } };
  }
  function analysis() { try { return window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { return null; } }
  function forecast(A) {
    if (!A || !A.from || !A.to) return null;
    const days = Math.round((Date.parse(A.to) - Date.parse(A.from)) / dayMs) + 1;
    if (!(days > 0)) return null;
    const per = v => R2((+v || 0) / days * 30);
    return { days, rev30: per(A.rev), exp30: per(A.exp), net30: per(A.ni) };
  }
  function reminderText(x) {
    return T('السلام عليكم، تذكير بسداد المستحق: ' + x.cust + ' — فاتورة/مستخلص ' + (x.no || '') + ' بتاريخ ' + (x.date || '') +
      '، المتبقي ' + fmt(x.rem) + '، الاستحقاق ' + (x.due || '—') + (x.over > 0 ? ' (متأخر ' + x.over + ' يوم)' : '') + '. شكرًا لكم.',
      'Reminder: ' + x.cust + ' invoice ' + (x.no || '') + ' dated ' + (x.date || '') + ', remaining ' + fmt(x.rem) + ', due ' + (x.due || '—') + '.');
  }
  function draft() {
    const amt = parseFloat(String(ST.amt).replace(/,/g, '')) || 0;
    const vat = R2(amt * (+ST.vat || 0) / 100);
    const due = new Date(Date.now() + (+ST.days || 0) * dayMs).toISOString().slice(0, 10);
    return { amt: R2(amt), vat, total: R2(amt + vat), due };
  }
  const kpi = (t, v, c) => '<div class="kpi" style="border-top:4px solid ' + c + '"><small>' + t + '</small><div>' + v + '</div></div>';
  function view() {
    const rows = collRows(), A = analysis();
    let h = '<div class="card"><h3>⚡ ' + T('أتمتة الفواتير والتحليل المالي', 'Invoice automation & financial analysis') + '</h3>' +
      '<p class="muted">' + T('من نفس قيودك المحمّلة: تتبّع الفواتير والمستخلصات، المتأخرات، تذكيرات جاهزة للنسخ، مسودة فاتورة، ونسب وتوقّع من نفس أرقام التقرير الشامل. لا شيء يُرسل أو يُرحَّل تلقائيًا؛ التذكير والمسودة للمراجعة والإرسال بنفسك.', 'From your loaded entries: invoice tracking, overdue list, copy-ready reminders, an invoice draft, and ratios/forecast from the comprehensive report figures. Nothing is sent or posted automatically.') + '</p></div>';
    if (!rows || !rows.length) {
      h += '<div class="card"><p>' + T('حمّل قيودك أو اسحب من دفترة أولًا، وستظهر الفواتير المفتوحة والمتأخرات هنا تلقائيًا.', 'Load your entries or pull from Daftra first; open invoices and overdue items will appear here.') + '</p>' +
        '<button class="btn" data-auto-go="conn">☁ ' + T('سحب من دفترة', 'Pull from Daftra') + '</button> <button class="btn" data-auto-go="files">📁 ' + T('الملفات', 'Files') + '</button></div>';
    } else {
      const C = compute(rows, ST.terms);
      h += '<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><label>' + T('أجل السداد (يوم من تاريخ الفاتورة)', 'Payment terms (days from invoice date)') +
        ' <input type="number" id="au-terms" min="0" value="' + ST.terms + '" style="min-width:80px"></label>' +
        '<button class="btn" id="au-xl">⬇ Excel</button></div>' +
        '<div class="row" style="margin-top:10px">' +
        kpi(T('المفوتر + الافتتاحي', 'Billed + opening'), fmt(C.billed), '#2563eb') +
        kpi(T('المحصّل + الإشعارات', 'Collected + credit notes'), fmt(C.collected), '#0a7d33') +
        kpi(T('نسبة التحصيل', 'Collection rate'), C.rate === null ? '—' : C.rate + '%', '#7c3aed') +
        kpi(T('المفتوح', 'Open'), fmt(C.open), '#b45309') +
        kpi(T('المتأخر عن الاستحقاق', 'Overdue'), fmt(C.overdue), '#b00020') +
        kpi(T('يستحق خلال 7 أيام', 'Due within 7 days'), fmt(C.soon), '#a66b00') + '</div>' +
        '<div style="overflow:auto;margin-top:8px"><table class="t"><tr><th>' + T('العمر', 'Ageing') + '</th><th>' + T('غير مستحق', 'Not due') + '</th><th>' + T('خلال 7 أيام', '≤7 days') + '</th><th>1–30</th><th>31–60</th><th>61–90</th><th>90+</th><th>' + T('بدون تاريخ', 'No date') + '</th></tr>' +
        '<tr><td>' + T('المتبقي', 'Remaining') + '</td>' + ['ok', 'soon', 'b0', 'b30', 'b60', 'b90', 'nodate'].map(k => '<td>' + fmt(C.buckets[k]) + '</td>').join('') + '</tr></table></div></div>';
      h += '<div class="card"><h3>🔔 ' + T('التذكيرات — الأقدم تأخيرًا أولًا', 'Reminders — most overdue first') + '</h3>' +
        (C.items.length ? '<div style="overflow:auto;max-height:460px"><table class="t"><tr><th>' + T('العميل', 'Customer') + '</th><th>' + T('الفاتورة/القيد', 'Invoice/entry') + '</th><th>' + T('التاريخ', 'Date') + '</th><th>' + T('الاستحقاق', 'Due') + '</th><th>' + T('التأخير (يوم)', 'Overdue days') + '</th><th>' + T('المتبقي', 'Remaining') + '</th><th></th></tr>' +
          C.items.slice(0, 200).map((x, i) => '<tr><td>' + esc(x.cust) + '</td><td>' + esc(x.no) + (x.ds ? ' · ' + esc(String(x.ds).slice(0, 40)) : '') + '</td><td>' + esc(x.date) + '</td><td>' + esc(x.due) + '</td><td style="color:' + (x.over > 0 ? '#b00020' : '#0a7d33') + ';font-weight:700">' + (x.over === null ? '—' : x.over) + '</td><td>' + fmt(x.rem) + '</td><td><button class="btn" data-au-copy="' + i + '">📋 ' + T('نسخ التذكير', 'Copy reminder') + '</button></td></tr>').join('') +
          '<tr style="font-weight:800;background:#eef2ff"><td colspan="5">' + T('إجمالي المفتوح', 'Total open') + '</td><td>' + fmt(C.open) + '</td><td></td></tr></table></div>' +
          (C.items.length > 200 ? '<p class="muted">' + T('المعروض أول 200، والإكسل فيه الكل.', 'Showing first 200; Excel has all.') + '</p>' : '')
          : '<p>✅ ' + T('لا فواتير مفتوحة.', 'No open invoices.') + '</p>') + '</div>';
      window.__AUTO_LAST = C;
    }
    const d = draft();
    h += '<div class="card"><h3>🧾 ' + T('مسودة فاتورة سريعة', 'Quick invoice draft') + '</h3>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<label>' + T('العميل', 'Customer') + ' <input id="au-cust" value="' + esc(ST.cust) + '" style="min-width:200px"></label>' +
      '<label>' + T('البيان', 'Description') + ' <input id="au-desc" value="' + esc(ST.desc) + '" style="min-width:200px"></label>' +
      '<label>' + T('المبلغ بدون ضريبة', 'Amount ex-VAT') + ' <input id="au-amt" type="number" value="' + esc(ST.amt) + '" style="min-width:120px"></label>' +
      '<label>' + T('الضريبة %', 'VAT %') + ' <input id="au-vat" type="number" value="' + ST.vat + '" style="min-width:70px"></label>' +
      '<label>' + T('الأجل (يوم)', 'Terms (days)') + ' <input id="au-days" type="number" value="' + ST.days + '" style="min-width:70px"></label></div>' +
      '<p>' + T('بدون ضريبة', 'Ex-VAT') + ': <b>' + fmt(d.amt) + '</b> · ' + T('الضريبة', 'VAT') + ': <b>' + fmt(d.vat) + '</b> · ' + T('الإجمالي', 'Total') + ': <b>' + fmt(d.total) + '</b> · ' + T('الاستحقاق', 'Due') + ': <b>' + d.due + '</b></p>' +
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
    document.querySelectorAll('[data-au-copy]').forEach(b => b.onclick = () => {
      const C = window.__AUTO_LAST, x = C && C.items[+b.dataset.auCopy]; if (!x) return;
      copyText(reminderText(x)).then(() => H().toast(T('اتنسخ التذكير، ابعته بنفسك.', 'Reminder copied; send it yourself.')));
    });
    [['au-cust', 'cust'], ['au-desc', 'desc'], ['au-amt', 'amt'], ['au-vat', 'vat'], ['au-days', 'days']].forEach(([id, k]) => {
      const i = $(id); if (i) i.onchange = () => { ST[k] = i.value; window.__render(); };
    });
    const dc = $('au-draft-copy'); if (dc) dc.onclick = () => { const d = draft();
      copyText(T('فاتورة — العميل: ', 'Invoice — customer: ') + ST.cust + ' | ' + ST.desc + ' | ' + T('بدون ضريبة ', 'ex-VAT ') + fmt(d.amt) +
        ' | ' + T('ضريبة ', 'VAT ') + fmt(d.vat) + ' | ' + T('الإجمالي ', 'total ') + fmt(d.total) + ' | ' + T('الاستحقاق ', 'due ') + d.due)
        .then(() => H().toast(T('اتنسخت المسودة.', 'Draft copied.'))); };
    const dx = $('au-draft-xl'); if (dx) dx.onclick = () => { const d = draft();
      H().download([[T('مسودة فاتورة', 'Invoice draft'), [[T('العميل', 'Customer'), T('البيان', 'Description'), T('بدون ضريبة', 'Ex-VAT'), T('الضريبة', 'VAT'), T('الإجمالي', 'Total'), T('الاستحقاق', 'Due')],
        [ST.cust, ST.desc, d.amt, d.vat, d.total, d.due]], [28, 36, 16, 16, 16, 14]]], 'invoice-draft.xlsx'); };
    const xl = $('au-xl'); if (xl) xl.onclick = () => {
      const C = window.__AUTO_LAST; if (!C) return;
      H().download([[T('تذكيرات الفواتير', 'Invoice reminders'),
        [[T('العميل', 'Customer'), T('الفاتورة/القيد', 'Invoice/entry'), T('البيان', 'Description'), T('التاريخ', 'Date'), T('الاستحقاق', 'Due'), T('التأخير (يوم)', 'Overdue days'), T('المبلغ', 'Amount'), T('المسدد', 'Settled'), T('المتبقي', 'Remaining'), T('نص التذكير', 'Reminder text')]]
          .concat(C.items.map(x => [x.cust, x.no, x.ds, x.date, x.due, x.over === null ? '' : x.over, x.amt, x.paid, x.rem, reminderText(x)]))
          .concat([['', '', T('إجمالي المفتوح', 'Total open'), '', '', '', '', '', C.open, '']]),
        [30, 16, 36, 12, 12, 14, 16, 16, 16, 60]]], 'invoice-reminders.xlsx');
    };
  }
  E.tabs.push(['auto', '⚡ أتمتة الفواتير والتحليل']);
  E.views.auto = view; E.binds.auto = bind;
  window.__AUTO = { compute, forecast, reminderText, draft: () => draft() };
})();
