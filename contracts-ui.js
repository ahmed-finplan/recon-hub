/* contracts-ui.js - contracts page + dashboard, linked to customers and cost centers (from journal lines) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), fmt = n => H().fmt(n), tbl = (a, b, c) => H().tbl(a, b, c);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const KEY = 'rh_contracts_v2', LKEY = 'rh_linkmap_v1';
  // Contracts + manual links are per company: scoped storage key, reloaded
  // whenever the selected company changes (legacy unscoped = no company).
  const coId = () => (window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || '';
  const coKey = b => coId() ? b + ':' + coId() : b;
  let C = { vat: 15, items: [], basis: 'contract', year: '' }, LM = [], loadedFor = null;
  let projMode = 'search'; // 'search' existing project (default) | 'add' new project name
  function ensureCo() { const id = coId(); if (id === loadedFor) return; loadedFor = id;
    C = { vat: 15, items: [], basis: 'contract', year: '' }; LM = [];
    try { const j = JSON.parse(localStorage.getItem(coKey(KEY)) || 'null'); if (j && Array.isArray(j.items)) C = Object.assign(C, j); } catch (e) { }
    try { const j = JSON.parse(localStorage.getItem(coKey(LKEY)) || '[]'); if (Array.isArray(j)) LM = j; } catch (e) { } }
  const save = () => { ensureCo(); try { localStorage.setItem(coKey(KEY), JSON.stringify(C)); } catch (e) { } };
  const saveLM = () => { ensureCo(); try { localStorage.setItem(coKey(LKEY), JSON.stringify(LM)); } catch (e) { } };
  const normA = s => String(s || '').toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  const clientMatch = (m, acct, code) => { const a = normA(acct), mc = normA(m.client); return mc && (a.indexOf(mc) >= 0 || mc.indexOf(a) >= 0 || (code && mc.indexOf(String(code)) === 0)); };
  const ccForEntry = entryLines => { const m = LM.find(m => m.cc && entryLines.some(l => clientMatch(m, l.acct, l.code))); return m ? m.cc : ''; };
  const exVat = c => c.mode === 'inc' ? R2(c.value / (1 + C.vat / 100)) : R2(c.value);
  const incVat = c => c.mode === 'inc' ? R2(c.value) : R2(c.value * (1 + C.vat / 100));
  const num = v => { const t = String(v == null ? '' : v).replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632).replace(/[,\s\u066c]/g, '').replace(/\u066b/g, '.'); return t === '' ? NaN : +t; };

  // ---- data from the journal lines (via the statements module)
  function data() { ensureCo();
    const S = window.__STMT; if (!S) return null;
    let D = null; try { D = S.build('cust'); } catch (e) { }
    if (!D || !D.L) return null;
    // One source, classified by substance: a true closing entry (P&L zeroed
    // against equity / expense credits) or an opening-balance entry is not
    // project revenue/cost even when tagged with a cost center. A mid-year
    // cost-of-sales entry merely NAMED closing against inventory stays in.
    const byEk0 = {}; D.L.forEach(l => { const k = l.ek || (l.date + '|' + l.no); (byEk0[k] = byEk0[k] || []).push(l); });
    const excludedEk = new Set();
    Object.entries(byEk0).forEach(([k, es]) => {
      const txt = es.map(l => String(l.es || '') + ' ' + String(l.ds || '')).join(' ');
      const equity = es.some(l => /^3/.test(l.code) || /رأس المال|أرباح مرحلة|احتياطي|retained|equity/i.test(l.acct || ''));
      const revDr = es.filter(l => /^4/.test(l.code)).reduce((t, l) => t + (l.dr || 0), 0);
      const expCr = es.filter(l => /^[56]/.test(l.code)).reduce((t, l) => t + (l.cr || 0), 0);
      const closing = /إقفال|اقفال|إغلاق|اغلاق|closing/i.test(txt) && revDr > 0.005 && (equity || expCr > 0.005);
      const opening = /رصيد افتتاحي|أرصدة افتتاحية|قيد افتتاحي|opening balance/i.test(txt) && !/فاتورة|invoice|bill/i.test(txt);
      if (closing || opening) excludedEk.add(k);
    });
    const L = D.L.filter(l => !excludedEk.has(l.ek || (l.date + '|' + l.no))), ccOf = l => String(l.cc || '').split(' + ').map(x => x.trim()).filter(Boolean); // z76 own line tag only, no entry inheritance
    // shares: Daftra percentages when stored, else equal split (never full amount per center)
    const ccShares = l => { const raw = String(l.ccpct || '');
      if (raw.includes('%')) { const parts = []; const re = /([^,()]+?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\)/g; let m;
        while ((m = re.exec(raw))) if (m[1].trim()) parts.push([m[1].trim(), +m[2] / 100]);
        const tot = parts.reduce((a, p) => a + p[1], 0); if (parts.length && tot > 0) return parts.map(p => [p[0], p[1] / tot]); }
      const names = ccOf(l); return names.map(n => [n, 1 / names.length]); };
    const shareOf = (l, name) => { const s = ccShares(l).find(p => p[0] === name); return s ? s[1] : 0; };
    const ccs = {}; L.forEach(l => ccShares(l).forEach(([c, share]) => { ccs[c] = ccs[c] || { name: c, rev: 0, cost: 0 }; if (/^4/.test(l.code)) ccs[c].rev += (l.cr - l.dr) * share; else if (/^[56]/.test(l.code)) ccs[c].cost += (l.dr - l.cr) * share; }));
    Object.values(ccs).forEach(x => { x.rev = R2(x.rev); x.cost = R2(x.cost); });
    const custs = {}; D.rows.forEach(r => { custs[r.key] = r; });
    return { D, L, ccs, custs, ccOf, ccShares, shareOf, excludedEntries: excludedEk.size };
  }
  function yearOf(d) { return String(d || '').slice(0, 4); }
  function actualFor(c, X) {
    const map = LM.find(m => (c.cc && m.cc === c.cc) || (c.customer && normA(m.client) && normA(c.customer).indexOf(normA(m.client)) >= 0) || (c.project && m.contract === c.project));
    const ccName = c.cc || (map && map.cc) || '', client = c.customer || (map && map.client) || '';
    const cu = client && X.custs[client] ? X.custs[client] : Object.values(X.custs).find(r => client && normA(r.key) === normA(client)) || Object.values(X.custs).find(r => client && normA(r.key).split(' - ').slice(1).join(' ') === normA(client)) || null;
    const cc = ccName && X.ccs[ccName] ? X.ccs[ccName] : null;
    // revenue: lines on the linked cost center + revenue lines with no cc in entries touching the linked client (sales invoice client-only)
    let ccRev = 0; const revLines = []; const byEk = {}; X.L.forEach(l => { const k = l.ek || (l.date + '|' + l.no); (byEk[k] = byEk[k] || []).push(l); });
    X.L.forEach(l => { if (!/^4/.test(l.code)) return; const ccs = X.ccOf(l);
      if (ccName && ccs.indexOf(ccName) >= 0) { ccRev += (l.cr - l.dr) * X.shareOf(l, ccName); revLines.push(l); }
      else if (!ccs.length && client) { const k = l.ek || (l.date + '|' + l.no); if ((byEk[k] || []).some(q => clientMatch({ client }, q.acct, q.code))) { ccRev += l.cr - l.dr; revLines.push(l); } } });
    // shared cost center (other customers also post to it): attribute only this client's own invoiced
    // revenue, not the whole center revenue. Cost stays the full center cost, flagged as unallocated.
    const sharedWith = ccName ? Object.values(X.custs).filter(r => r !== cu && (r.ccs || []).indexOf(ccName) >= 0).map(r => r.key) : [];
    const shared = sharedWith.length > 0;
    const ownRev = cu ? cu.rev : null;
    const rev = shared && ownRev !== null ? ownRev : ccRev;
    const invoiced = cu ? cu.rev : rev, invInc = cu ? cu.dr : null, paid = cu ? cu.cr : null;
    const costLines = ccName ? X.L.filter(l => /^[56]/.test(l.code) && X.ccOf(l).indexOf(ccName) >= 0) : [];
    const payLines = cu ? (cu.lines || []).filter(l => (l.cr || 0) > 0) : [];
    const billLines = shared && client ? revLines.filter(l => { const k = l.ek || (l.date + '|' + l.no); return (byEk[k] || []).some(q => clientMatch({ client }, q.acct, q.code)); }) : revLines;
    return { invoiced: R2(invoiced), invInc: invInc === null ? null : R2(invInc), paid: paid === null ? null : R2(paid), cost: R2(cc ? cc.cost : 0), rev: R2(rev), ccRev: R2(ccRev), ownRev: ownRev === null ? null : R2(ownRev), shared, sharedWith, ccName, client, mapped: !!map, revLines: billLines, costLines, payLines };
  }

  // Project/contract profitability: ONE source for comprehensive report + financial analysis.
  // Contract value ex-VAT (saved contracts only, never invented); billed = invoiced revenue ex-VAT;
  // collected = client-account credits (deposits/collections, VAT-inclusive cash); cost = cost-center expenses.
  function profitability() {
    const X = data(); if (!X) return { rows: [], total: null };
    const mk = o => { o.billed = R2(o.billed || 0); o.cost = R2(o.cost || 0); o.collected = o.collected === null || o.collected === undefined ? null : R2(o.collected);
      o.costKnown = !(o.billed > 0.01 && o.cost <= 0.01); o.profit = o.costKnown ? R2(o.billed - o.cost) : null; o.margin = o.profit !== null && o.billed ? R2(o.profit / o.billed * 100) : null;
      o.warn = o.billed > 0.01 && o.cost <= 0.01 ? 'إيراد بلا تكلفة مسجلة على المركز: الهامش وهمي ومش ربح حقيقي' : (o.margin !== null && o.margin >= 50 ? 'هامش مسجل غير معقول: التكلفة المسجلة ناقصة غالبًا وباقيها بدون مركز' : '');
      o.remaining = o.contract === null || o.contract === undefined ? null : R2(o.contract - o.billed);
      o.progress = o.contract ? R2(o.billed / o.contract * 100) : null;
      o.spendPct = o.contract ? R2(o.cost / o.contract * 100) : (o.billed ? R2(o.cost / o.billed * 100) : null);
      return o; };
    const rows = [], coveredCc = new Set();
    C.items.forEach(c => { const a = actualFor(c, X); if (a.ccName) coveredCc.add(a.ccName);
      rows.push(mk({ project: c.project, client: a.client || c.customer || '', cc: a.ccName || c.cc || '', contract: exVat(c), contractInc: incVat(c),
        billed: a.rev, collected: a.paid, cost: a.cost, shared: a.shared, sharedWith: a.sharedWith,
        revLines: a.revLines || [], costLines: a.costLines || [], payLines: a.payLines || [] })); });
    Object.values(X.ccs).forEach(cc => { if (coveredCc.has(cc.name)) return;
      const map = LM.find(m => m.cc === cc.name);
      const clients = Object.values(X.custs).filter(r => (r.ccs || []).indexOf(cc.name) >= 0);
      const cu = map ? Object.values(X.custs).find(r => normA(r.key).indexOf(normA(map.client)) >= 0) : (clients.length === 1 ? clients[0] : null);
      rows.push(mk({ project: (map && map.contract) || cc.name, client: cu ? cu.key : (map ? map.client : ''), cc: cc.name, contract: null, contractInc: null,
        billed: cc.rev, collected: cu ? cu.cr : null, cost: cc.cost, shared: clients.length > 1, sharedWith: clients.map(r => r.key),
        revLines: X.L.filter(l => /^4/.test(l.code) && X.ccOf(l).indexOf(cc.name) >= 0),
        costLines: X.L.filter(l => /^[56]/.test(l.code) && X.ccOf(l).indexOf(cc.name) >= 0),
        payLines: cu ? (cu.lines || []).filter(l => (l.cr || 0) > 0) : [] })); });
    rows.sort((a, b) => (b.billed + b.cost) - (a.billed + a.cost));
    const sum = k => R2(rows.reduce((t, r) => t + (r[k] || 0), 0));
    const reg = rows.filter(r => r.contract !== null && r.contract !== undefined);
    const regBilled = R2(reg.reduce((t, r) => t + (r.billed || 0), 0)), regCost = R2(reg.reduce((t, r) => t + (r.cost || 0), 0));
    const total = mk({ project: 'الإجمالي', client: '', cc: '', contract: reg.length ? sum('contract') : null,
      billed: sum('billed'), collected: rows.some(r => r.collected !== null) ? sum('collected') : null, cost: sum('cost') });
    // Completion % and remaining compare contract value with the billed of
    // REGISTERED contracts only; unregistered centers stay in billed/cost
    // totals but must not inflate completion or eat the remaining amount.
    total.regBilled = regBilled; total.regCost = regCost; total.regCount = reg.length;
    total.progress = total.contract ? R2(regBilled / total.contract * 100) : null;
    total.remaining = total.contract === null ? null : R2(total.contract - regBilled);
    total.spendPct = total.contract ? R2(regCost / total.contract * 100) : total.spendPct;
    return { rows, total };
  }
  const noData = () => '<div class="card"><h3>لا توجد بيانات بعد</h3><div class="hint">ارفع ملف قيود اليومية (أو اسحبه من Daftra) ثم عُد إلى هنا. الأرقام الفعلية تؤخذ من قيود اليومية: الإيراد والتكلفة حسب مركز التكلفة، والفوترة والمدفوعات حسب حساب العميل.</div></div>';

  // ---- contracts page
  function viewContracts() { ensureCo();
    const X = data();
    const custOpts = X ? Object.keys(X.custs).sort() : [], ccOpts = X ? Object.keys(X.ccs).sort() : [];
    const sel = (id, arr, cur) => '<select id="' + id + '" data-searchable><option value="">— اختر —</option>' + arr.map(o => '<option value="' + esc(o) + '"' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
    const projOpts = [...new Set(ccOpts.concat(C.items.map(c => c.project)).concat(custOpts))].sort();
    let h = '<div class="card"><h3>📑 العقود</h3><div class="hint">كل عقد يُربط بعميل و/أو مركز تكلفة. قيمة العقد تُعرض في كل التقارير <b>بدون ضريبة القيمة المضافة</b>. إذا أدخلتها شاملة الضريبة تُحسب قيمتها بدون ضريبة تلقائيًا، وقيمة العقد الشاملة تُستخدم فقط لمطابقة الفواتير.</div>' +
      '<div class="row"><label>نسبة ضريبة القيمة المضافة %<input type="text" inputmode="decimal" id="ct-vat" value="' + C.vat + '" style="width:80px"></label></div></div>';
    if (!X) h += noData();
    h += '<div class="card"><h4>إضافة عقد</h4>' +
      '<div class="ct-mode-tabs"><button type="button" data-ct-mode="search" class="' + (projMode === 'search' ? 'on' : '') + '">🔍 البحث عن مشروع موجود</button><button type="button" data-ct-mode="add" class="' + (projMode === 'add' ? 'on' : '') + '">➕ إضافة مشروع جديد</button></div>' +
      '<div class="row"><label id="ct-proj-search-wrap" style="' + (projMode === 'search' ? '' : 'display:none') + '">المشروع (اكتب وستظهر النتائج فورًا)' + sel('ct-proj-sel', projOpts, '') + '</label>' +
      '<label id="ct-proj-add-wrap" style="' + (projMode === 'add' ? '' : 'display:none') + '">اسم المشروع الجديد<input type="text" id="ct-proj" placeholder="اكتب اسم المشروع الجديد" style="min-width:220px"></label>' +
      '<label>العميل (اكتب وستظهر النتائج فورًا)' + (X ? sel('ct-cust', custOpts, '') : '<input type="text" id="ct-cust">') + '</label><label>مركز التكلفة (اكتب وستظهر النتائج فورًا)' + (X ? sel('ct-cc', ccOpts, '') : '<input type="text" id="ct-cc">') + '</label></div>' +
      '<div class="row"><label>قيمة العقد<input type="text" inputmode="decimal" id="ct-val" style="width:150px"></label><label>القيمة<select id="ct-mode"><option value="ex">بدون ضريبة</option><option value="inc">شاملة الضريبة</option></select></label><label>بداية<input type="date" id="ct-from"></label><label>نهاية<input type="date" id="ct-to"></label></div>' +
      '<div class="row"><label>الشروط الأساسية (دفعات، ضمان، غرامات...)<input type="text" id="ct-terms" style="min-width:320px"></label><button class="b g" id="ct-add">➕ حفظ العقد</button></div></div>';
    if (X) { const linkedCc = new Set(C.items.map(c => c.cc).concat(LM.map(m => m.cc))), unlinked = Object.keys(X.ccs).filter(k => !linkedCc.has(k));
      const sug = suggestLinks(X);
      h += '<div class="card"><h4>ربط العقود بمراكز التكلفة والعملاء</h4><div class="hint">الربط اليدوي من صفحة «الإعدادات والمفاتيح» (قسم ربط العميل ومركز التكلفة والعقد) ويُستخدم هنا حتى لو فاتورة المبيعات في دفترة بدون مركز تكلفة. مراكز تكلفة غير مربوطة بأي عقد: <b>' + unlinked.length + '</b>' + (unlinked.length ? ' (' + unlinked.slice(0, 8).map(esc).join('، ') + ')' : '') + '.</div>' +
      (sug.length ? '<div class="hint">اقتراحات ربط (تشابه أسماء، لا تُطبق إلا بتأكيدك):</div>' + sug.map((g, i) => '<div style="margin:4px 0">' + esc(g.client) + ' ↔ ' + esc(g.cc) + ' <button class="b g" data-sug="' + i + '">تأكيد الربط</button></div>').join('') : '') + '</div>';
      window.__SUG = sug; }
    if (!C.items.length) return h + '<div class="card"><div class="hint">لا توجد عقود محفوظة بعد. تُحفظ في متصفحك فقط ولا تُرفع لأي خادم.</div></div>';
    const rows = C.items.map((c, i) => { const a = X ? actualFor(c, X) : { invoiced: 0, cost: 0, rev: 0, paid: null, invInc: null }; const ex = exVat(c); const pl = R2(a.rev - a.cost); return [i + 1, c.project, c.customer || '', c.cc || '', ex, incVat(c), a.invoiced, ex ? R2(a.invoiced / ex * 100) : '', a.cost, pl, R2(ex - a.cost), c.from || '', c.to || '', c.terms || '']; });
    const tot = k => R2(rows.reduce((t, r) => t + (+r[k] || 0), 0));
    const sharedActs = X ? C.items.map(c => actualFor(c, X)).filter(a => a.shared) : [];
    if (sharedActs.length) h += '<div class="hint" style="border:2px solid #b45309;padding:6px;margin:4px 0">⚠ مركز تكلفة مشترك: ' + sharedActs.map(a => esc(a.ccName) + ' (يشاركه أيضًا: ' + a.sharedWith.map(esc).join('، ') + ')').join('؛ ') + '. الإيراد لكل عقد هو إيراد عميله نفسه فقط، والتكلفة كاملة غير موزعة.</div>';
    h += '<div class="card"><h3>العقود المسجلة</h3><div class="kpis"><div class="kpi"><small>عدد العقود</small><div>' + rows.length + '</div></div><div class="kpi ok"><small>إجمالي قيمة العقود (بدون ضريبة)</small><div>' + fmt(tot(4)) + '</div></div><div class="kpi"><small>المفوتر (بدون ضريبة)</small><div>' + fmt(tot(6)) + '</div></div><div class="kpi bad"><small>التكلفة الفعلية</small><div>' + fmt(tot(8)) + '</div></div></div>' +
      tbl(['#', 'المشروع', 'العميل', 'مركز التكلفة', 'قيمة العقد (بدون ضريبة)', 'قيمة العقد (شاملة)', 'المفوتر (بدون ضريبة)', 'نسبة الإنجاز % (مفوتر ÷ عقد)', 'التكلفة الفعلية', 'ربح/خسارة فعلي (إيراد − تكلفة)', 'هامش متوقع (عقد − تكلفة)', 'من', 'إلى', 'الشروط'], rows.concat([['', 'الإجمالي (العقود المسجلة فقط)', '', '', tot(4), tot(5), tot(6), tot(4) ? R2(tot(6) / tot(4) * 100) : '', tot(8), tot(9), tot(10), '', '', 'المتبقي من العقود: ' + fmt(R2(tot(4) - tot(6)))]]), { num: [4, 5, 6, 7, 8, 9, 10], limit: 301 }) +
      '<div class="row" style="margin-top:8px">' + C.items.map((c, i) => '<span style="margin:2px"><button class="b" data-ct-open="' + i + '">كشف: ' + esc(c.project) + '</button> <button class="b r" data-ct-del="' + i + '">حذف</button></span>').join('') + '</div>' +
      '<div class="hint">الإيراد والتكلفة من قيود اليومية حسب مركز التكلفة (إن كان السطر موزعًا على عدة مراكز تُقسم قيمته بنسب دفترة ولا تتكرر كاملة). لو مركز التكلفة مشترك بين أكثر من عميل، الإيراد المعروض للعقد هو إيراد عميله نفسه فقط من فواتيره، أما التكلفة فهي سطور المركز الفعلية بنسبها، ولا تُجمع مراكز أخرى لمجرد ورودها في قيود تحصيل العميل. المفوتر = إيراد حسابات 4 المرتبط بقيود العميل، والتكلفة من حسابات 5 و6. قيود الإقفال الحقيقية (تصفير إيراد/مصروف مقابل حقوق ملكية) والافتتاحي مستبعدة حتى لو موسومة بمركز تكلفة' + (X && X.excludedEntries ? ' (استُبعد ' + X.excludedEntries + ' قيد)' : '') + '. لم يُختبر على بيانات دفترة الحقيقية بعد.</div></div>';
    return h;
  }
  function bindContracts() {
    const g = id => document.getElementById(id);
    const vat = g('ct-vat'); if (vat) vat.onchange = () => { const v = num(vat.value); if (!isNaN(v) && v >= 0 && v < 100) { C.vat = v; save(); window.__render(); } };
    document.querySelectorAll('[data-ct-mode]').forEach(b => b.onclick = () => { projMode = b.dataset.ctMode;
      document.querySelectorAll('[data-ct-mode]').forEach(x => x.classList.toggle('on', x === b));
      const sw = g('ct-proj-search-wrap'), aw = g('ct-proj-add-wrap');
      if (sw) sw.style.display = projMode === 'search' ? '' : 'none';
      if (aw) aw.style.display = projMode === 'add' ? '' : 'none';
      const f = projMode === 'search' ? document.querySelector('#ct-proj-search-wrap .rh-combo-inp') : g('ct-proj'); if (f) f.focus(); });
    const projSel = g('ct-proj-sel');
    if (projSel) projSel.onchange = () => { const v = projSel.value; if (!v) return;
      const ccEl = g('ct-cc'), cuEl = g('ct-cust');
      const setSel = (el, val) => { if (el && val && [...el.options].some(o => o.value === val)) { el.value = val; el.dispatchEvent(new Event('change', { bubbles: true })); } };
      setSel(ccEl, v); setSel(cuEl, v);
      const m = LM.find(m => m.contract === v || m.cc === v); if (m) { setSel(ccEl, m.cc); setSel(cuEl, m.client); }
      const sug = (window.__SUG || []).find(x => x.cc === v); if (sug) setSel(cuEl, sug.client); };
    const add = g('ct-add'); if (add) add.onclick = () => {
      const v = num(g('ct-val').value), p = (projMode === 'search' ? (g('ct-proj-sel') ? g('ct-proj-sel').value : '') : g('ct-proj').value).trim();
      if (!p || isNaN(v) || v <= 0) return H().toast(projMode === 'search' ? 'ابحث عن المشروع واختره من القائمة، واكتب قيمة العقد' : 'اكتب اسم المشروع الجديد وقيمة العقد');
      const cu = g('ct-cust').value, cc = g('ct-cc').value; if (!cu && !cc) return H().toast('اختر العميل أو مركز التكلفة');
      C.items.push({ project: p, customer: cu, cc, value: v, mode: g('ct-mode').value, from: g('ct-from').value, to: g('ct-to').value, terms: g('ct-terms').value.trim() }); save(); window.__render();
    };
    document.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => { const g = (window.__SUG || [])[+b.dataset.sug]; if (g) { LM.push(g); saveLM(); H().toast('تم حفظ الربط'); window.__render(); } });
    document.querySelectorAll('[data-ct-del]').forEach(b => b.onclick = () => { if (confirm('حذف هذا العقد؟')) { C.items.splice(+b.dataset.ctDel, 1); save(); window.__render(); } });
    document.querySelectorAll('[data-ct-open]').forEach(b => b.onclick = () => { const c = C.items[+b.dataset.ctOpen], S = window.__STMTST; if (S) { S.kind = 'cust'; S.sel = c.customer || ''; } window.__H.S.tab = 'pinc'; window.__render(); window.scrollTo(0, 0); });
  }

  // ---- dashboard
  function viewDash() { ensureCo();
    const X = data(); if (!X) return '<div class="card"><h3>📊 لوحة التحكم</h3></div>' + noData();
    const years = [...new Set(X.L.map(l => yearOf(l.date)).filter(Boolean))].sort(); if (!C.year || (C.year !== 'all' && !years.includes(C.year))) C.year = years[years.length - 1] || 'all';
    const inY = l => C.year === 'all' || yearOf(l.date) === C.year;
    const cc = {}; X.L.filter(inY).forEach(l => X.ccOf(l).forEach(c => { cc[c] = cc[c] || { rev: 0, cost: 0 }; if (/^4/.test(l.code)) cc[c].rev += l.cr - l.dr; else if (/^[56]/.test(l.code)) cc[c].cost += l.dr - l.cr; }));
    const list = Object.keys(cc).map(k => ({ name: k, rev: R2(cc[k].rev), cost: R2(cc[k].cost) }));
    const contractOf = n => C.items.find(c => c.cc === n) || null;
    list.forEach(p => { p.profit = R2(p.rev - p.cost); const c = contractOf(p.name); p.contract = c ? exVat(c) : null; p.cust = c && c.customer && X.custs[c.customer] ? X.custs[c.customer] : null; p.pct = null; if (C.basis === 'contract') { if (p.contract) p.pct = R2(p.rev / p.contract * 100); } else if (p.cust && p.cust.dr > 0) p.pct = R2(p.cust.cr / p.cust.dr * 100); });
    const totRev = R2(list.reduce((t, p) => t + p.rev, 0)), totCost = R2(list.reduce((t, p) => t + p.cost, 0));
    const top = list.slice().sort((a, b) => b.cost - a.cost).slice(0, 10), topP = list.slice().sort((a, b) => b.profit - a.profit).slice(0, 10);
    const max = Math.max(1, ...top.map(p => p.cost)), bar = (v, m, col) => '<div style="background:#e5e7eb;border-radius:6px;height:14px;min-width:120px"><div style="width:' + Math.max(0, Math.min(100, v / m * 100)) + '%;background:' + col + ';height:14px;border-radius:6px"></div></div>';
    let h = '<div class="card"><h3>📊 لوحة التحكم (Dashboard)</h3><div class="row"><label>السنة<select id="db-year">' + years.concat(['all']).map(y => '<option value="' + y + '"' + (y === C.year ? ' selected' : '') + '>' + (y === 'all' ? 'كل السنوات' : y) + '</option>').join('') + '</select></label>' +
      '<label>أساس نسبة الإنجاز<select id="db-basis"><option value="contract"' + (C.basis === 'contract' ? ' selected' : '') + '>المفوتر ÷ قيمة العقد (الأفضل)</option><option value="pay"' + (C.basis === 'pay' ? ' selected' : '') + '>المدفوعات ÷ الفواتير (للعميل)</option></select></label></div>' +
      '<div class="kpis"><div class="kpi ok"><small>إجمالي الإيرادات (بدون ضريبة)</small><div>' + fmt(totRev) + '</div></div><div class="kpi bad"><small>تكاليف المشاريع</small><div>' + fmt(totCost) + '</div></div><div class="kpi ' + (totRev - totCost >= 0 ? 'ok' : 'bad') + '"><small>الربح (إيراد − تكلفة المشاريع)</small><div>' + fmt(R2(totRev - totCost)) + '</div></div><div class="kpi"><small>عدد المشاريع / مراكز التكلفة</small><div>' + list.length + '</div></div></div>' +
      '<div class="hint">الربح هنا للمشاريع فقط (إيرادات وتكاليف الأسطر التي عليها مركز تكلفة)، وليس صافي ربح الشركة. للشركة افتح «الميزانية وقائمة الدخل».' + (C.basis === 'contract' ? ' نسبة الإنجاز تحتاج عقدًا مربوطًا بمركز التكلفة في صفحة العقود.' : '') + '</div></div>';
    h += '<div class="card"><h3>أعلى 10 مشاريع بالتكلفة</h3>' + top.map(p => '<div style="display:grid;grid-template-columns:minmax(120px,1.2fr) 2fr 100px;gap:8px;align-items:center;margin:4px 0"><span>' + esc(p.name) + '</span>' + bar(p.cost, max, '#b45309') + '<b style="text-align:left">' + fmt(p.cost) + '</b></div>').join('') + '</div>';
    h += '<div class="card"><h3>أعلى 10 مشاريع بالربح</h3>' + tbl(['المشروع / مركز التكلفة', 'الإيراد', 'التكلفة', 'الربح'], topP.map(p => [p.name, p.rev, p.cost, p.profit]), { num: [1, 2, 3], limit: 20 }) + '</div>';
    const regList = list.filter(p => p.contract), regContract = R2(regList.reduce((t, p) => t + p.contract, 0)), regRev = R2(regList.reduce((t, p) => t + p.rev, 0));
    h += '<div class="card"><h3>نسبة الإنجاز لكل مشروع</h3>' + tbl(['المشروع / مركز التكلفة', 'قيمة العقد (بدون ضريبة)', 'الإيراد الفعلي', 'نسبة الإنجاز %', 'التكلفة', 'الربح'], list.slice().sort((a, b) => (b.pct || -1) - (a.pct || -1)).map(p => [p.name, p.contract === null ? '' : p.contract, p.rev, p.pct === null ? 'بدون عقد' : p.pct, p.cost, p.profit]).concat([['الإجمالي (الإنجاز والمتبقي للمسجلة فقط: متبقي ' + fmt(R2(regContract - regRev)) + ')', regContract || '', totRev, regContract ? R2(regRev / regContract * 100) : 'بدون عقد', totCost, R2(totRev - totCost)]]), { num: [1, 2, 3, 4, 5], limit: 501 }) + '<div class="hint">كل جدول فيه زر Excel وبحث. لم يُختبر على بيانات دفترة الحقيقية بعد.</div></div>';
    return h;
  }
  function bindDash() {
    const y = document.getElementById('db-year'); if (y) y.onchange = () => { C.year = y.value; save(); window.__render(); };
    const b = document.getElementById('db-basis'); if (b) b.onchange = () => { C.basis = b.value; save(); window.__render(); };
  }

  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['pinct', '⭐ العقود']); E.views.pinct = viewContracts; E.binds.pinct = bindContracts;
  E.tabs.push(['pindb', '⭐ لوحة التحكم (Dashboard)']); E.views.pindb = viewDash; E.binds.pindb = bindDash;
  if (false) { const i = E.menu.findIndex(m => m[0] === 'pincc'); E.menu.splice(i < 0 ? 1 : i + 1, 0, ['pinct', '⭐ العقود', '⭐ Contracts'], ['pindb', '⭐ لوحة التحكم', '⭐ Dashboard']); }
  function suggestLinks(X) { const out = [], toks = s => normA(s).split(' ').filter(t => t.length >= 4 && !/شركه|مؤسسه|مركز|تكلفه|مشروع|عقد/.test(t));
    Object.keys(X.custs).forEach(cu => { const ct = toks(cu); Object.keys(X.ccs).forEach(cc => { if (LM.some(m => m.cc === cc)) return; const hit = toks(cc).some(t => ct.indexOf(t) >= 0); if (hit) out.push({ client: cu, cc, contract: '' }); }); });
    return out.slice(0, 10); }
  window.__LINKMAP = { list: () => { ensureCo(); return LM.slice(); }, add: m => { ensureCo(); LM.push(m); saveLM(); }, del: i => { ensureCo(); LM.splice(i, 1); saveLM(); }, ccForEntry, normA };
  window.__CONTRACTS = { get: () => { ensureCo(); return C; }, exVat, incVat, data, actualFor, profitability, suggestLinks, lists: () => { const X = data(); return X ? { clients: Object.keys(X.custs).sort(), ccs: Object.keys(X.ccs).sort(), contracts: C.items.map(c => c.project) } : { clients: [], ccs: [], contracts: C.items.map(c => c.project) }; } };
})();
