/* coll-ui.js - billing vs collections: every customer invoice / progress billing linked to the collections (oldest first) */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const ST = { sel: '', q: '' };
  function data() {
    const J = window.__JST, S = window.__STMTST; if (!J || !S) return null;
    const old = S.kind; S.kind = 'cust'; let B; try { B = J.build(); } catch (e) { B = null; } finally { S.kind = old; }
    if (!B) return null;
    const CT = window.__CONTRACTS && __CONTRACTS.get ? __CONTRACTS : null; const items = CT ? (CT.get().items || []) : [];
    return B.rows.map(r => {
      const inv = r.all.filter(l => l.dr > 0).map(l => ({ date: l.date, no: l.no, ds: l.ds, amt: l.dr, paid: 0 })), pays = r.all.filter(l => l.cr > 0).map(l => ({ date: l.date, no: l.no, ds: l.ds, amt: l.cr }));
      let pool = pays.reduce((t, p) => t + p.amt, 0); const tot = pool;
      inv.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(i => { const x = Math.min(pool, i.amt); i.paid = x; pool -= x; });
      inv.forEach(i => { i.rem = i.amt - i.paid; i.st = i.rem <= 0.5 ? 'paid' : i.paid > 0.5 ? 'part' : 'unpaid'; });
      const billed = inv.reduce((t, i) => t + i.amt, 0), nm = norm(String(r.key).split(' - ').slice(1).join(' '));
      let contract = 0; try { items.forEach(c => { if (c.customer && nm && (norm(c.customer).includes(nm) || nm.includes(norm(c.customer)))) contract += CT.exVat(c) || 0; }); } catch (e) { }
      return { key: r.key, inv, pays, billed, collected: tot, advance: Math.max(0, pool), balance: billed - tot, contract, st: billed - tot <= 0.5 ? 'paid' : tot > 0.5 ? 'part' : 'unpaid' };
    }).filter(x => x.billed > 0 || x.collected > 0);
  }
  const LBL = { paid: ['✅ مدفوع', '✅ Paid', '#0a7d33'], part: ['🟡 مدفوع جزئيًا', '🟡 Partly paid', '#a66b00'], unpaid: ['🔴 غير مدفوع', '🔴 Unpaid', '#b00020'] };
  const badge = s => '<b style="color:' + LBL[s][2] + '">' + T(LBL[s][0], LBL[s][1]) + '</b>';
  function view() {
    const D = data();
    if (!D) return '<div class="card"><h3>' + T('التحصيل والمستخلصات', 'Billing & collections') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم عُد إلى هنا. سأربط كل مستخلص/فاتورة بالتحصيل الموجود وأقول: مدفوع، جزئي، أو غير مدفوع.', 'Upload the journal entries file (or pull it from Daftra) and come back. I will link each billing/invoice to the collections that exist: paid, partly paid or unpaid.') + '</p></div>';
    const q = norm(ST.q), L = D.filter(x => !q || norm(x.key).includes(q)).sort((a, b) => b.balance - a.balance);
    const sum = k => D.reduce((t, x) => t + x[k], 0);
    let h = '<div class="card"><h3>' + T('💰 التحصيل والمستخلصات', '💰 Billing & collections') + '</h3><p class="muted">' + T('كل مستخلص أو فاتورة على العميل يُربط بالتحصيلات من الأقدم إلى الأحدث. قيمة العقد تأتي من تبويب العقود إن كتبتها.', 'Each billing or invoice is matched with that customer\'s collections, oldest first. Contract value comes from the Contracts tab if you entered it.') + '</p>' +
      '<div class="row"><div class="kpi"><small>' + T('المستخلصات (مدين)', 'Billed') + '</small><div>' + fmt(sum('billed')) + '</div></div><div class="kpi"><small>' + T('المحصّل', 'Collected') + '</small><div>' + fmt(sum('collected')) + '</div></div><div class="kpi"><small>' + T('رصيد العملاء', 'Customer balance') + '</small><div>' + fmt(sum('balance')) + '</div></div><div class="kpi"><small>' + T('غير مدفوع / جزئي / مدفوع', 'Unpaid / partly / paid') + '</small><div>' + ['unpaid', 'part', 'paid'].map(s => D.filter(x => x.st === s).length).join(' / ') + '</div></div></div>' +
      '<div style="margin:8px 0"><input id="cl-q" placeholder="🔍 ' + T('ابحث عن عميل بالاسم أو الكود', 'Find a customer by name or code') + '" value="' + esc(ST.q) + '" style="min-width:280px"></div>' +
      '<div style="overflow:auto;max-height:420px"><table class="t"><tr><th>' + T('العميل', 'Customer') + '</th><th>' + T('قيمة العقد', 'Contract') + '</th><th>' + T('المستخلصات', 'Billed') + '</th><th>' + T('المحصّل', 'Collected') + '</th><th>' + T('الرصيد', 'Balance') + '</th><th>%</th><th>' + T('الحالة', 'Status') + '</th><th></th></tr>' +
      L.map((x, i) => '<tr><td>' + esc(x.key) + '</td><td>' + (x.contract ? fmt(x.contract) : '') + '</td><td>' + fmt(x.billed) + '</td><td>' + fmt(x.collected) + '</td><td>' + fmt(x.balance) + '</td><td>' + (x.billed ? Math.round(x.collected / x.billed * 100) : 0) + '%</td><td>' + badge(x.st) + '</td><td><button data-cl="' + esc(x.key) + '">' + T('التفاصيل', 'Details') + '</button></td></tr>').join('') + '</table></div></div>';
    const s = D.find(x => x.key === ST.sel);
    if (s) h += '<div class="card"><h3>' + esc(s.key) + '</h3>' + (s.contract ? '<p>' + T('قيمة العقد', 'Contract value') + ': <b>' + fmt(s.contract) + '</b> · ' + T('المتبقي من العقد', 'Left on contract') + ': <b>' + fmt(s.contract - s.billed) + '</b></p>' : '') +
      '<table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('المبلغ', 'Amount') + '</th><th>' + T('المحصّل منه', 'Paid') + '</th><th>' + T('المتبقي', 'Remaining') + '</th><th>' + T('الحالة', 'Status') + '</th></tr>' +
      s.inv.map(i => '<tr><td>' + esc(i.date) + '</td><td>' + esc(i.no) + '</td><td>' + esc(i.ds) + '</td><td>' + fmt(i.amt) + '</td><td>' + fmt(i.paid) + '</td><td>' + fmt(i.rem) + '</td><td>' + badge(i.st) + '</td></tr>').join('') + '</table>' +
      '<h4>' + T('التحصيلات الموجودة', 'Collections found') + '</h4><table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('المبلغ', 'Amount') + '</th></tr>' + (s.pays.map(p => '<tr><td>' + esc(p.date) + '</td><td>' + esc(p.no) + '</td><td>' + esc(p.ds) + '</td><td>' + fmt(p.amt) + '</td></tr>').join('') || '<tr><td colspan="4">' + T('لا توجد تحصيلات', 'No collections') + '</td></tr>') + '</table>' +
      (s.advance > 0.5 ? '<p>' + T('تحصيل زائد عن المستخلصات (دفعة مقدمة)', 'Collected more than billed (advance)') + ': <b>' + fmt(s.advance) + '</b></p>' : '') + '</div>';
    return h;
  }
  function bind() {
    const q = $('cl-q'); if (q) q.oninput = () => { ST.q = q.value; const p = q.selectionStart; window.__render(); const n = $('cl-q'); if (n) { n.focus(); n.setSelectionRange(p, p); } };
    document.querySelectorAll('[data-cl]').forEach(b => b.onclick = () => { ST.sel = b.dataset.cl; window.__render(); const c = document.querySelectorAll('#view .card'); if (c.length > 1) c[c.length - 1].scrollIntoView({ behavior: 'smooth' }); });
  }
  E.tabs.push(['coll', 'التحصيل والمستخلصات']); E.views.coll = view; E.binds.coll = bind;
})();
