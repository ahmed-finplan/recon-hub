/* migrate-ent.js - the other data types for the migration tab: customers, suppliers, items, invoices, payments, treasuries, opening balances. Generic readers (any program's export), checks and tie-outs. Export only. */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const norm = s => String(s == null ? '' : s).trim(), r2 = v => Math.round(v * 100) / 100;
  const AR = s => norm(s).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 1776));
  const nn = s => AR(s).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^0-9a-z\u0621-\u064A ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const num = v => { const x = parseFloat(String(AR(v)).replace(/,/g, '')); return isFinite(x) ? x : NaN; };
  const sfx = h => norm(h).replace(/^.*\./, '').toLowerCase();
  const cands = () => (H().S.ds || []).map((d, i) => [i, d]).filter(x => x[1] && x[1].headers && x[1].rows && x[1].rows.length);
  const hasPre = (d, re) => d.headers.some(h => re.test(norm(h)));
  const ENT = [
    { k: 'customers', ar: 'العملاء', en: 'Customers', det: d => hasPre(d, /^Client\./) || /client|عميل|عملاء/i.test(d.name || ''), cols: { id: /^id$/, code: /^(client_number|الكود|code)$/, name: /^(business_name|الاسم|name)$/, tax: /^(bn1|الرقم الضريبي|vat_?number|tax_?number)$/, phone: /^(phone1|الهاتف|جوال|mobile|phone)$/, email: /^email$/, addr: /^address1$/, city: /^city$/, open: /^(starting_balance|opening_balance)$/ } },
    { k: 'suppliers', ar: 'الموردين', en: 'Suppliers', det: d => hasPre(d, /^Supplier\./) || /supplier|مورد/i.test(d.name || ''), cols: { id: /^id$/, code: /^(supplier_number|الكود|code)$/, name: /^(business_name|الاسم|name)$/, tax: /^(bn1|الرقم الضريبي|vat_?number|tax_?number)$/, phone: /^(phone1|الهاتف|جوال|mobile|phone)$/, email: /^email$/, addr: /^address1$/, city: /^city$/, open: /^(starting_balance|opening_balance)$/ } },
    { k: 'items', ar: 'الأصناف', en: 'Items', det: d => (hasPre(d, /^Product\./) && !hasPre(d, /^StockTransaction\./)) || /product|منتج|أصناف|اصناف/i.test(d.name || '') && !/stock/i.test(d.name || ''), cols: { id: /^id$/, code: /^(product_code|code|sku)$/, name: /^(name|اسم الصنف|الصنف)$/, desc: /^description$/, sale: /^unit_price$/, buy: /^buy_price$/, trk: /^track_stock$/, bal: /^stock_balance$/, cat: /^category$/, bar: /^barcode$/ } },
    { k: 'invoices', ar: 'الفواتير', en: 'Invoices', det: d => hasPre(d, /^Invoice\.(id|no)$/) && hasPre(d, /^Invoice\.summary_total$/), cols: { id: /^id$/, no: /^no$/, cid: /^client_id$/, date: /^date$/, type: /^type$/, st: /^payment_status$/, sub: /^summary_subtotal$/, tax: /^summary_tax1$/, total: /^summary_total$/, paid: /^summary_paid$/, unpaid: /^summary_unpaid$/, cur: /^currency_code$/ } },
    { k: 'payments', ar: 'المدفوعات', en: 'Payments', det: d => hasPre(d, /^InvoicePayment\./), cols: { id: /^id$/, inv: /^invoice_id$/, cid: /^client_id$/, date: /^date$/, amt: /^amount$/, meth: /^payment_method$/, cur: /^currency_code$/, tr: /^treasury_id$/ } },
    { k: 'treasuries', ar: 'الخزائن والبنوك', en: 'Treasuries and banks', det: d => hasPre(d, /^Treasury\./), cols: { id: /^id$/, name: /^name$/, type: /^type$/, bal: /^balance$/, cur: /^currency_code$/ } }
  ];
  function read(def) {
    const f = cands().find(x => def.det(x[1])); if (!f) return null; const d = f[1], idx = {};
    Object.keys(def.cols).forEach(k => { const j = d.headers.findIndex(h => def.cols[k].test(sfx(h))); idx[k] = j; });
    const rows = d.rows.map((r, i) => { const o = { _r: i + 2 }; Object.keys(idx).forEach(k => { const v = idx[k] >= 0 ? r[idx[k]] : ''; o[k] = v === undefined || v === null ? '' : v; }); return o; });
    return { file: d.name || ('ملف ' + (f[0] + 1)), rows, idx, miss: Object.keys(idx).filter(k => idx[k] < 0) };
  }
  function check(def, R, all) {
    const iss = [], bad = {}; const add = (r, msg) => { iss.push([r._r, msg]); bad[r._r] = (bad[r._r] ? bad[r._r] + ' ، ' : '') + msg; };
    const k = def.k;
    if (k === 'customers' || k === 'suppliers') {
      const seenN = {}, seenC = {}; R.rows.forEach(r => { const n = nn(r.name); if (!n) add(r, T('بدون اسم', 'no name')); else if (seenN[n]) add(r, T('اسم مكرر مع سطر ' + seenN[n], 'duplicate name')); else seenN[n] = r._r; const c = norm(r.code); if (c) { if (seenC[c]) add(r, T('كود مكرر', 'dup code')); else seenC[c] = 1; } const t = AR(r.tax).replace(/\s/g, ''); if (t && !/^\d{15}$/.test(t)) add(r, T('الرقم الضريبي مش 15 رقم', 'tax no. not 15 digits')); });
    } else if (k === 'items') {
      const seenC = {}; R.rows.forEach(r => { if (!norm(r.name) && !norm(r.desc)) add(r, T('بدون اسم', 'no name')); const c = norm(r.code); if (c) { if (seenC[c]) add(r, T('كود مكرر', 'dup code')); else seenC[c] = 1; } if (num(r.bal) < 0) add(r, T('رصيد مخزون سالب', 'negative stock')); if (norm(r.trk) === '1' && !(num(r.buy) > 0)) add(r, T('بتتبع مخزون وبدون سعر شراء', 'tracked without cost')); });
    } else if (k === 'invoices') {
      const cs = all.customers ? new Set(all.customers.rows.map(r => norm(r.id))) : null;
      R.rows.forEach(r => { if (cs && norm(r.cid) && !cs.has(norm(r.cid))) add(r, T('العميل مش في ملف العملاء', 'client missing')); const t = num(r.total), p = num(r.paid) || 0, u = num(r.unpaid) || 0; if (isFinite(t) && Math.abs(t - p - u) > 0.05) add(r, T('الإجمالي ≠ المدفوع + غير المدفوع', 'total <> paid + unpaid')); });
    } else if (k === 'payments') {
      const iv = all.invoices ? new Set(all.invoices.rows.map(r => norm(r.id))) : null;
      R.rows.forEach(r => { if (!(num(r.amt) > 0)) add(r, T('مبلغ صفر أو سالب', 'amount <= 0')); if (iv && norm(r.inv) && !iv.has(norm(r.inv))) add(r, T('الفاتورة مش في ملف الفواتير', 'invoice missing')); });
    }
    return { iss, bad };
  }
  function ledgerSum(re, prefix, to) {
    const S = window.__STMT; if (!S || !S.lines) return null; let L; try { L = S.lines(); } catch (e) { return null; } if (!L || !L.length) return null;
    let v = 0, n = 0; L.forEach(l => { if (to && l.date > to) return; if (prefix ? String(l.code).indexOf(prefix) === 0 && String(l.code) !== prefix : re.test(l.acct) && /^1/.test(String(l.code))) { v += (+l.dr || 0) - (+l.cr || 0); n++; } }); return n ? { v: r2(v), n } : null;
  }
  function all() {
    const A = {}; ENT.forEach(def => { const R = read(def); if (R) { R.def = def; A[def.k] = R; } });
    Object.keys(A).forEach(k => { const c = check(A[k].def, A[k], A); A[k].iss = c.iss; A[k].bad = c.bad; });
    return A;
  }
  function ties(A, to) {
    const out = [], ST = window.__STMTST || {};
    if (A.invoices) { const un = r2(A.invoices.rows.reduce((t, r) => t + (num(r.unpaid) || 0), 0)); let pc = ''; try { if (window.__JSTCOA) window.__JSTCOA(); pc = String(ST.pc || ''); } catch (e) { } const g = pc.length >= 3 ? ledgerSum(null, pc, to) : null; out.push({ t: T('العملاء: غير المدفوع في الفواتير مقابل حسابات العملاء في الدفتر', 'Customers: unpaid invoices vs ledger'), a: un, b: g ? g.v : null, why: g ? T('الفرق غالبًا من أرصدة افتتاحية أو دفعات مقدمة أو إشعارات دائنة أو قيود يدوية على العملاء.', 'Opening balances, advances, credit notes, manual entries.') : T('ما لقيتش حسابات العملاء في القيود (كود ' + pc + ').', 'customer accounts not found') }); }
    if (A.treasuries) { const s = r2(A.treasuries.rows.reduce((t, r) => t + (num(r.bal) || 0), 0)); const g = ledgerSum(/نقد|صندوق|خزين|خزنة|بنك|مصرف|cash|bank|treasury/i, '', to); out.push({ t: T('الخزائن والبنوك: أرصدة الملف مقابل حسابات النقدية والبنوك في الدفتر', 'Treasuries vs ledger cash'), a: s, b: g ? g.v : null, why: g ? T('الفرق غالبًا من حسابات بنكية مش مربوطة بالخزائن أو قيود يدوية على البنك.', 'Unlinked bank accounts or manual entries.') : T('ما لقيتش حسابات نقدية في القيود.', 'no cash accounts') }); }
    if (A.suppliers && !A.invoices) { }
    return out;
  }
  const tbl = (head, rows) => '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:6px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + h + '</th>').join('') + '</tr>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:5px 6px;border-bottom:1px solid #e3e7f0">' + c + '</td>').join('') + '</tr>').join('') + '</table></div>';
  const sec = (t, b) => '<div style="margin:14px 0"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  const box = (b, c) => '<div style="margin:8px 0;padding:9px 12px;border-radius:8px;line-height:1.9;font-size:13px;background:' + c + '">' + b + '</div>';
  function opening(B) {
    const from = (window.__MIG || {}).from; if (!from) return null; const m = {}; B.accts.forEach(a => m[a.code] = a); const o = {};
    B.L.forEach(l => { if (l.date >= from) return; const a = m[l.code]; if (!a || a.sel === 'SKIP') return; const tc = a.sel === 'NEW' ? a.code : a.sel, e = o[tc] = o[tc] || { code: tc, name: a.name, dr: 0, cr: 0 }; e.dr += +l.dr || 0; e.cr += +l.cr || 0; });
    const rows = Object.keys(o).map(k => o[k]).map(e => ({ code: e.code, name: e.name, bal: r2(e.dr - e.cr) })).filter(e => Math.abs(e.bal) >= 0.005).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
    return { from, rows, dr: r2(rows.filter(r => r.bal > 0).reduce((t, r) => t + r.bal, 0)), cr: r2(-rows.filter(r => r.bal < 0).reduce((t, r) => t + r.bal, 0)) };
  }
  function html(B, forPrint) {
    const A = all(), to = (window.__MIG || {}).to; let h = '';
    const missing = ENT.filter(d => !A[d.k]).map(d => d.ar);
    h += sec(T('٥. باقي أنواع البيانات (عملاء، موردين، أصناف، فواتير، مدفوعات، خزائن)', '5. Other data types'), '<div style="font-size:12px;color:#444;margin-bottom:6px">' + T('بيقرأ الملفات المحمّلة من أي برنامج، ويطلّع لكل نوع: عدد السجلات، أعمدة مش موجودة، ومشاكل لازم تتصلح قبل الترحيل (أسماء مكررة، رقم ضريبي غلط، فاتورة بدون عميل...). كل نوع بيطلع في ورقة Excel لوحده.', 'Per type: counts and problems.') + '</div>' +
      tbl([T('النوع', 'Type'), T('الملف', 'File'), T('عدد السجلات', 'Rows'), T('أعمدة ناقصة', 'Missing columns'), T('مشاكل', 'Issues')], ENT.map(d => { const R = A[d.k]; return R ? [d.ar, esc(R.file), R.rows.length, R.miss.length ? esc(R.miss.join(', ')) : '-', R.iss.length ? '<b style="color:#b45309">' + R.iss.length + '</b>' : '<span style="color:#15803d">0</span>'] : [d.ar, '<span style="color:#b91c1c">' + T('غير محمّل', 'not loaded') + '</span>', '-', '-', '-']; })) +
      (missing.length ? box(T('ملفات ناقصة: ' + missing.join('، ') + '. حمّلها من نفس البرنامج المصدر عشان تدخل في الترحيل.', 'Missing: ') + ' ' + T('بنود الفواتير (الأصناف والكميات) وفواتير الشراء ما بتظهرش من هذه الملفات.', 'Invoice lines and purchase invoices are not in these files.'), '#fff3e0') : '') +
      box(T('اللي مش موجود في أي ملف حاليًا: بنود الفواتير (صنف وكمية وسعر)، فواتير الشراء، وأرصدة المخزون بالتكلفة. لازم تُصدَّر من البرنامج المصدر لو عايز ترحّلها.', 'Not present: invoice lines, purchase invoices.'), '#eef6ff'));
    const T2 = ties(A, to); if (T2.length) h += sec(T('٦. مطابقة الأرصدة الفرعية مع الدفتر', '6. Sub-ledger tie-out'), tbl([T('المطابقة', 'Tie-out'), T('من الملف', 'File'), T('من الدفتر', 'Ledger'), T('الفرق', 'Diff'), T('تفسير', 'Explanation')], T2.map(x => [esc(x.t), fmt(x.a), x.b === null ? '-' : fmt(x.b), x.b === null ? '-' : '<b style="color:' + (Math.abs(x.a - x.b) < 1 ? '#15803d' : '#b45309') + '">' + fmt(r2(x.a - x.b)) + '</b>', esc(Math.abs(x.a - (x.b || 0)) < 1 && x.b !== null ? T('متطابق', 'agrees') : x.why)])));
    const O = opening(B);
    h += sec(T('٧. الأرصدة الافتتاحية', '7. Opening balances'), O ? '<div style="font-size:12px;color:#444;margin-bottom:6px">' + T('أرصدة كل حساب (بعد الربط) قبل ' + esc(O.from) + ': مدين ' + fmt(O.dr) + '، دائن ' + fmt(O.cr) + (Math.abs(O.dr - O.cr) < 0.5 ? ' (متوازنة).' : ' (غير متوازنة بفرق ' + fmt(r2(O.dr - O.cr)) + ').'), 'Opening') + '</div>' + (forPrint ? '' : tbl([T('كود الهدف', 'Code'), T('الحساب', 'Account'), T('الرصيد (مدين + / دائن -)', 'Balance')], O.rows.slice(0, 40).map(r => [esc(r.code), esc(r.name), fmt(r.bal)]))) : box(T('حدد تاريخ «من» (أول فترة الترحيل) فوق، وهيحسب الأداة رصيد كل حساب قبله كأرصدة افتتاحية للهدف، وتطلع في ورقة OpeningBalances.', 'Set From to get opening balances.'), '#fff8e1'));
    ['customers', 'suppliers', 'items', 'invoices', 'payments', 'treasuries'].forEach(k => { const R = A[k]; if (!R || forPrint) return; if (R.iss.length) h += '<details style="margin:6px 0"><summary style="cursor:pointer;font-weight:700">' + (ENT.find(d => d.k === k).ar) + ': ' + R.iss.length + ' ' + T('مشكلة', 'issues') + '</summary>' + tbl([T('سطر', 'Row'), T('المشكلة', 'Issue')], R.iss.slice(0, 40).map(x => [x[0], esc(x[1])])) + '</details>'; });
    return h;
  }
  function sheets(B) {
    const A = all(), out = [];
    out.push(['Summary', [['النوع', 'الملف', 'عدد السجلات', 'عدد المشاكل']].concat(ENT.filter(d => A[d.k]).map(d => [d.ar, A[d.k].file, A[d.k].rows.length, A[d.k].iss.length]))]);
    const cfg = { customers: [['كود', 'code'], ['اسم', 'name'], ['رقم ضريبي', 'tax'], ['هاتف', 'phone'], ['بريد', 'email'], ['عنوان', 'addr'], ['مدينة', 'city'], ['رصيد افتتاحي', 'open']], suppliers: [['كود', 'code'], ['اسم', 'name'], ['رقم ضريبي', 'tax'], ['هاتف', 'phone'], ['بريد', 'email'], ['عنوان', 'addr'], ['مدينة', 'city'], ['رصيد افتتاحي', 'open']], items: [['كود', 'code'], ['اسم', 'name'], ['وصف', 'desc'], ['سعر البيع', 'sale'], ['سعر الشراء', 'buy'], ['تتبع مخزون', 'trk'], ['رصيد المخزون', 'bal'], ['تصنيف', 'cat'], ['باركود', 'bar']], invoices: [['رقم', 'no'], ['معرف العميل', 'cid'], ['التاريخ', 'date'], ['النوع', 'type'], ['الحالة', 'st'], ['قبل الضريبة', 'sub'], ['الضريبة', 'tax'], ['الإجمالي', 'total'], ['المدفوع', 'paid'], ['غير المدفوع', 'unpaid'], ['العملة', 'cur']], payments: [['معرف الفاتورة', 'inv'], ['معرف العميل', 'cid'], ['التاريخ', 'date'], ['المبلغ', 'amt'], ['الطريقة', 'meth'], ['العملة', 'cur'], ['الخزينة', 'tr']], treasuries: [['الاسم', 'name'], ['النوع', 'type'], ['الرصيد', 'bal'], ['العملة', 'cur']] };
    ENT.forEach(d => { const R = A[d.k]; if (!R) return; const c = cfg[d.k]; out.push([({ customers: 'Customers', suppliers: 'Suppliers', items: 'Items', invoices: 'Invoices', payments: 'Payments', treasuries: 'Treasuries' })[d.k], [['معرف المصدر'].concat(c.map(x => x[0]), ['ملاحظات'])].concat(R.rows.map(r => [r.id !== undefined ? r.id : ''].concat(c.map(x => r[x[1]] === undefined ? '' : r[x[1]]), [R.bad[r._r] || ''])))]); });
    const O = opening(B); if (O) out.push(['OpeningBalances', [['كود الهدف', 'الحساب', 'الرصيد (مدين + / دائن -)'], ['', 'قبل تاريخ', O.from]].concat(O.rows.map(r => [r.code, r.name, r.bal]))]);
    return out;
  }
  window.__MIGX = { html, sheets, all, opening };
})();
