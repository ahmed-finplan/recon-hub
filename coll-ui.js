/* coll-ui.js - billing vs collections: every customer invoice / progress billing linked to the collections (oldest first).
   Classification by substance, one source (journal lines): opening balance is
   neither billing nor collection; a credit note (sales return) reduces
   billing, it is not a collection; a collection needs a cash/bank/partner
   debit in the same entry. Contract (ex-VAT and incl-VAT) and billed
   (incl-VAT gross and ex-VAT revenue) are shown on both bases, never mixed. */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const nameOf = k => norm(String(k || '').split(' - ').slice(1).join(' ') || k);
  const ST = { sel: '', q: '' };
  function entryKind(es, l) {
    const txt = es.map(x => String(x.es || '') + ' ' + String(x.ds || '')).join(' ');
    if (/رصيد افتتاحي|أرصدة افتتاحية|قيد افتتاحي|opening balance/i.test(txt) && !/فاتورة|invoice/i.test(txt)) return 'opening';
    const revDr = es.filter(x => /^4/.test(x.code)).reduce((t, x) => t + (x.dr || 0), 0);
    const revCr = es.filter(x => /^4/.test(x.code)).reduce((t, x) => t + (x.cr || 0), 0);
    if (l.cr > 0 && (/إشعار دائن|اشعار دائن|مرتجع مبيعات|مردودات المبيعات|credit note|sales return/i.test(txt) || (revDr > 0.005 && revCr < 0.005))) return 'credit';
    if (l.dr > 0) return 'bill';
    if (l.cr > 0) {
      const cashDr = es.filter(x => x !== l && (x.dr || 0) > 0 && (/^120[12]/.test(x.code) || /بنك|مصرف|نقد|صندوق|خزين|جاري|شريك|bank|cash|partner/i.test(x.acct || ''))).reduce((t, x) => t + x.dr, 0);
      return cashDr > 0.005 ? 'pay' : 'adjust';
    }
    return 'adjust';
  }
  function data() {
    const J = window.__JST, S = window.__STMTST; if (!J || !S) return null;
    const old = S.kind; S.kind = 'cust'; let B; try { B = J.build(); } catch (e) { B = null; } finally { S.kind = old; }
    if (!B) return null;
    const CT = window.__CONTRACTS && __CONTRACTS.get ? __CONTRACTS : null; const items = CT ? (CT.get().items || []) : [];
    // Assign each contract to ONE customer: exact name first, else the single
    // longest (most specific) containing name; a tie is ambiguous and is
    // assigned to nobody (flagged), never double-counted by substring.
    const custNames = B.rows.map(r => ({ key: r.key, nm: nameOf(r.key) }));
    const assigned = {}; let ambiguous = 0;
    items.forEach(c => {
      if (!c.customer) return; const cn = nameOf(c.customer); if (!cn) return;
      let cand = custNames.filter(x => x.nm === cn);
      if (!cand.length) cand = custNames.filter(x => x.nm && (x.nm.includes(cn) || cn.includes(x.nm)));
      if (!cand.length) return;
      cand.sort((a, b) => b.nm.length - a.nm.length);
      if (cand.length > 1 && cand[0].nm.length === cand[1].nm.length && cand[0].key !== cand[1].key) { ambiguous++; return; }
      const a = assigned[cand[0].key] = assigned[cand[0].key] || { ex: 0, inc: 0, n: 0 };
      a.ex = R2(a.ex + (CT.exVat(c) || 0)); a.inc = R2(a.inc + (CT.incVat(c) || 0)); a.n++;
    });
    const rows = B.rows.map(r => {
      const inv = [], pays = [], credits = [], adjusts = []; let opening = 0;
      (r.all || []).forEach(l => {
        const es = (B.byEntry && l.ek && B.byEntry[l.ek]) || [l];
        const kind = entryKind(es, l);
        const revEx = R2(es.filter(x => /^4/.test(x.code)).reduce((t, x) => t + (x.cr || 0) - (x.dr || 0), 0));
        if (kind === 'opening') opening = R2(opening + (l.dr || 0) - (l.cr || 0));
        else if (kind === 'bill') inv.push({ date: l.date, no: l.no, ds: l.ds, amt: l.dr, ex: revEx > 0.005 ? revEx : null, paid: 0 });
        else if (kind === 'credit') credits.push({ date: l.date, no: l.no, ds: l.ds, amt: l.cr, ex: revEx < -0.005 ? -revEx : null });
        else if (kind === 'pay') pays.push({ date: l.date, no: l.no, ds: l.ds, amt: l.cr });
        else adjusts.push({ date: l.date, no: l.no, ds: l.ds, amt: (l.cr || 0) - (l.dr || 0) });
      });
      const billed = R2(inv.reduce((t, i) => t + i.amt, 0));
      const billedEx = inv.every(i => i.ex !== null) && inv.length ? R2(inv.reduce((t, i) => t + i.ex, 0)) : null;
      const credit = R2(credits.reduce((t, i) => t + i.amt, 0));
      const collected = R2(pays.reduce((t, p) => t + p.amt, 0));
      const adjust = R2(adjusts.reduce((t, p) => t + p.amt, 0));
      // Allocate oldest first: opening receivable, then billings; credits and
      // collections both settle, but stay separate totals above.
      let pool = R2(collected + credit + adjust);
      const openItem = { date: '', no: '', ds: T('رصيد افتتاحي', 'Opening balance'), amt: Math.max(opening, 0), paid: 0, opening: true };
      [openItem].concat(inv.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))).forEach(i => { const x = Math.min(Math.max(pool, 0), i.amt); i.paid = R2(x); pool = R2(pool - x); });
      inv.forEach(i => { i.rem = R2(i.amt - i.paid); i.st = i.rem <= 0.5 ? 'paid' : i.paid > 0.5 ? 'part' : 'unpaid'; });
      openItem.rem = R2(openItem.amt - openItem.paid);
      const a = assigned[r.key] || { ex: 0, inc: 0, n: 0 };
      const balance = R2(opening + billed - credit - collected - adjust);
      return { key: r.key, inv, pays, credits, adjusts, opening, openItem, billed, billedEx, credit, collected, adjust,
        advance: Math.max(0, pool), balance, contract: a.ex, contractInc: a.inc, contractN: a.n,
        st: balance <= 0.5 ? 'paid' : (collected + credit) > 0.5 ? 'part' : 'unpaid' };
    }).filter(x => x.billed > 0 || x.collected > 0 || Math.abs(x.opening) > 0.005 || x.credit > 0);
    rows.ambiguousContracts = ambiguous;
    return rows;
  }
  const LBL = { paid: ['✅ مدفوع', '✅ Paid', '#0a7d33'], part: ['🟡 مدفوع جزئيًا', '🟡 Partly paid', '#a66b00'], unpaid: ['🔴 غير مدفوع', '🔴 Unpaid', '#b00020'] };
  const badge = s => '<b style="color:' + LBL[s][2] + '">' + T(LBL[s][0], LBL[s][1]) + '</b>';
  function view() {
    const D = data();
    if (!D) return '<div class="card"><h3>' + T('التحصيل والمستخلصات', 'Billing & collections') + '</h3><p>' + T('ارفع ملف قيود اليومية (أو اسحبه من دفترة) ثم عُد إلى هنا. سأربط كل مستخلص/فاتورة بالتحصيل الموجود وأقول: مدفوع، جزئي، أو غير مدفوع.', 'Upload the journal entries file (or pull it from Daftra) and come back. I will link each billing/invoice to the collections that exist: paid, partly paid or unpaid.') + '</p></div>';
    const q = norm(ST.q), L = D.filter(x => !q || norm(x.key).includes(q)).sort((a, b) => b.balance - a.balance);
    const sum = k => R2(D.reduce((t, x) => t + (x[k] || 0), 0));
    const billedExTot = D.every(x => x.billedEx !== null || !x.billed) ? R2(D.reduce((t, x) => t + (x.billedEx || 0), 0)) : null;
    const totRow = '<tr style="font-weight:800;background:#eef2ff"><td>' + T('الإجمالي', 'Total') + '</td><td>' + fmt(sum('opening')) + '</td><td>' + (sum('contract') ? fmt(sum('contract')) + ' / ' + fmt(sum('contractInc')) : '') + '</td><td>' + fmt(sum('billed')) + (billedExTot !== null ? ' / ' + fmt(billedExTot) : '') + '</td><td>' + fmt(sum('credit')) + '</td><td>' + fmt(sum('collected')) + '</td><td>' + fmt(sum('balance')) + '</td><td></td><td></td><td></td></tr>';
    let h = '<div class="card"><h3>' + T('💰 التحصيل والمستخلصات', '💰 Billing & collections') + '</h3><p class="muted">' + T('كل مستخلص أو فاتورة على العميل يُربط بالتحصيلات من الأقدم إلى الأحدث. الرصيد الافتتاحي ليس مستخلصًا ولا تحصيلًا، والإشعار الدائن (مرتجع) يقلل المستخلصات وليس تحصيلًا. قيمة العقد والمستخلصات معروضة بالأساسين: بدون ضريبة / شاملة الضريبة، والمقارنة دائمًا بنفس الأساس.', 'Each billing is matched with collections, oldest first. Opening balance is neither billing nor collection; a credit note reduces billing, it is not a collection. Contract and billed are shown ex-VAT / incl-VAT and compared on the same basis.') + '</p>' +
      (D.ambiguousContracts ? '<p style="color:#b45309"><b>⚠ ' + T(D.ambiguousContracts + ' عقد اسمه يحتمل أكثر من عميل بنفس القوة فلم يُنسب لأي عميل حتى لا يتضاعف؛ صحح اسم العميل في العقد ليطابق حسابه بالضبط.', D.ambiguousContracts + ' contract(s) match several customers equally and were assigned to none to avoid double counting.') + '</b></p>' : '') +
      '<div class="row"><div class="kpi"><small>' + T('رصيد افتتاحي', 'Opening') + '</small><div>' + fmt(sum('opening')) + '</div></div><div class="kpi"><small>' + T('المستخلصات (شاملة / بدون ضريبة)', 'Billed (incl / ex VAT)') + '</small><div>' + fmt(sum('billed')) + (billedExTot !== null ? ' / ' + fmt(billedExTot) : ' / ' + T('غير متاح: لا إيراد في قيود بعض المستخلصات', 'n/a')) + '</div></div><div class="kpi"><small>' + T('إشعارات دائنة', 'Credit notes') + '</small><div>' + fmt(sum('credit')) + '</div></div><div class="kpi"><small>' + T('المحصّل فعليًا', 'Collected') + '</small><div>' + fmt(sum('collected')) + '</div></div><div class="kpi"><small>' + T('رصيد العملاء', 'Customer balance') + '</small><div>' + fmt(sum('balance')) + '</div></div><div class="kpi"><small>' + T('غير مدفوع / جزئي / مدفوع', 'Unpaid / partly / paid') + '</small><div>' + ['unpaid', 'part', 'paid'].map(s => D.filter(x => x.st === s).length).join(' / ') + '</div></div></div>' +
      '<div style="margin:8px 0"><input id="cl-q" placeholder="🔍 ' + T('ابحث عن عميل بالاسم أو الكود', 'Find a customer by name or code') + '" value="' + esc(ST.q) + '" style="min-width:280px"></div>' +
      '<div style="overflow:auto;max-height:420px"><table class="t"><tr><th>' + T('العميل', 'Customer') + '</th><th>' + T('افتتاحي', 'Opening') + '</th><th>' + T('قيمة العقد (بدون / شاملة)', 'Contract (ex / incl)') + '</th><th>' + T('المستخلصات (شاملة / بدون)', 'Billed (incl / ex)') + '</th><th>' + T('إشعار دائن', 'Credit notes') + '</th><th>' + T('المحصّل', 'Collected') + '</th><th>' + T('الرصيد', 'Balance') + '</th><th>%</th><th>' + T('الحالة', 'Status') + '</th><th></th></tr>' +
      L.map(x => '<tr><td>' + esc(x.key) + '</td><td>' + fmt(x.opening) + '</td><td>' + (x.contract ? fmt(x.contract) + ' / ' + fmt(x.contractInc) : '') + '</td><td>' + fmt(x.billed) + (x.billedEx !== null ? ' / ' + fmt(x.billedEx) : '') + '</td><td>' + fmt(x.credit) + '</td><td>' + fmt(x.collected) + '</td><td>' + fmt(x.balance) + '</td><td>' + (x.billed + Math.max(x.opening, 0) ? Math.round((x.collected + x.credit) / (x.billed + Math.max(x.opening, 0)) * 100) : 0) + '%</td><td>' + badge(x.st) + '</td><td><button data-cl="' + esc(x.key) + '">' + T('التفاصيل', 'Details') + '</button></td></tr>').join('') + totRow + '</table></div></div>';
    const s = D.find(x => x.key === ST.sel);
    if (s) {
      const remEx = s.contract && s.billedEx !== null ? R2(s.contract - (s.billedEx - R2(s.credits.reduce((t, c) => t + (c.ex || 0), 0)))) : null;
      const remInc = s.contractInc ? R2(s.contractInc - (s.billed - s.credit)) : null;
      h += '<div class="card"><h3>' + esc(s.key) + '</h3>' + (s.contract ? '<p>' + T('قيمة العقد بدون ضريبة', 'Contract ex-VAT') + ': <b>' + fmt(s.contract) + '</b> · ' + T('شاملة', 'incl-VAT') + ': <b>' + fmt(s.contractInc) + '</b> · ' + T('المتبقي من العقد بدون ضريبة', 'Left ex-VAT') + ': <b>' + (remEx === null ? T('غير متاح: مستخلص بلا إيراد في قيده', 'n/a') : fmt(remEx)) + '</b> · ' + T('المتبقي شاملًا', 'Left incl-VAT') + ': <b>' + fmt(remInc) + '</b></p>' : '') +
      '<table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('المبلغ شاملًا', 'Amount incl') + '</th><th>' + T('بدون ضريبة', 'Ex-VAT') + '</th><th>' + T('المسدد منه', 'Settled') + '</th><th>' + T('المتبقي', 'Remaining') + '</th><th>' + T('الحالة', 'Status') + '</th></tr>' +
      (Math.abs(s.opening) > 0.005 ? '<tr><td></td><td></td><td><b>' + T('رصيد افتتاحي (ليس مستخلصًا)', 'Opening balance (not a billing)') + '</b></td><td>' + fmt(s.opening) + '</td><td></td><td>' + fmt(s.openItem.paid) + '</td><td>' + fmt(s.openItem.rem) + '</td><td></td></tr>' : '') +
      s.inv.map(i => '<tr><td>' + esc(i.date) + '</td><td>' + esc(i.no) + '</td><td>' + esc(i.ds) + '</td><td>' + fmt(i.amt) + '</td><td>' + (i.ex === null ? T('غير متاح', 'n/a') : fmt(i.ex)) + '</td><td>' + fmt(i.paid) + '</td><td>' + fmt(i.rem) + '</td><td>' + badge(i.st) + '</td></tr>').join('') +
      '<tr style="font-weight:800;background:#eef2ff"><td colspan="3">' + T('إجمالي المستخلصات', 'Total billed') + '</td><td>' + fmt(s.billed) + '</td><td>' + (s.billedEx === null ? '' : fmt(s.billedEx)) + '</td><td>' + fmt(R2(s.inv.reduce((t, i) => t + i.paid, 0))) + '</td><td>' + fmt(R2(s.inv.reduce((t, i) => t + i.rem, 0))) + '</td><td></td></tr></table>' +
      (s.credits.length ? '<h4>' + T('إشعارات دائنة / مرتجعات (تقلل المستخلصات، ليست تحصيلًا)', 'Credit notes (reduce billing, not collections)') + '</h4><table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('المبلغ', 'Amount') + '</th></tr>' + s.credits.map(p => '<tr><td>' + esc(p.date) + '</td><td>' + esc(p.no) + '</td><td>' + esc(p.ds) + '</td><td>' + fmt(p.amt) + '</td></tr>').join('') + '<tr style="font-weight:800;background:#eef2ff"><td colspan="3">' + T('الإجمالي', 'Total') + '</td><td>' + fmt(s.credit) + '</td></tr></table>' : '') +
      '<h4>' + T('التحصيلات الفعلية (بنك/نقد/شريك)', 'Actual collections (bank/cash/partner)') + '</h4><table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('المبلغ', 'Amount') + '</th></tr>' + (s.pays.map(p => '<tr><td>' + esc(p.date) + '</td><td>' + esc(p.no) + '</td><td>' + esc(p.ds) + '</td><td>' + fmt(p.amt) + '</td></tr>').join('') || '<tr><td colspan="4">' + T('لا توجد تحصيلات', 'No collections') + '</td></tr>') + '<tr style="font-weight:800;background:#eef2ff"><td colspan="3">' + T('إجمالي المحصّل', 'Total collected') + '</td><td>' + fmt(s.collected) + '</td></tr></table>' +
      (s.adjusts.length ? '<p>' + T('تسويات/خصومات أخرى على العميل (ليست تحصيلًا نقديًا): ', 'Other adjustments (not cash collections): ') + '<b>' + fmt(s.adjust) + '</b> (' + s.adjusts.map(p => esc(p.no) + ': ' + fmt(p.amt)).join('، ') + ')</p>' : '') +
      (s.advance > 0.5 ? '<p>' + T('تحصيل زائد عن المستخلصات (دفعة مقدمة)', 'Collected more than billed (advance)') + ': <b>' + fmt(s.advance) + '</b></p>' : '') + '</div>';
    }
    return h;
  }
  function bind() {
    const q = $('cl-q'); if (q) q.oninput = () => { ST.q = q.value; const p = q.selectionStart; window.__render(); const n = $('cl-q'); if (n) { n.focus(); n.setSelectionRange(p, p); } };
    document.querySelectorAll('[data-cl]').forEach(b => b.onclick = () => { ST.sel = b.dataset.cl; window.__render(); const c = document.querySelectorAll('#view .card'); if (c.length > 1) c[c.length - 1].scrollIntoView({ behavior: 'smooth' }); });
  }
  E.tabs.push(['coll', 'التحصيل والمستخلصات']); E.views.coll = view; E.binds.coll = bind;
  window.__COLL = { data };
})();
