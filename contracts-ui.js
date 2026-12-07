/* contracts-ui.js - contracts page + dashboard, linked to customers and cost centers (from journal lines) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), fmt = n => H().fmt(n), tbl = (a, b, c) => H().tbl(a, b, c);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const KEY = 'rh_contracts_v2';
  let C = { vat: 15, items: [], basis: 'contract', year: '' };
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && Array.isArray(j.items)) C = Object.assign(C, j); } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) { } };
  const exVat = c => c.mode === 'inc' ? R2(c.value / (1 + C.vat / 100)) : R2(c.value);
  const incVat = c => c.mode === 'inc' ? R2(c.value) : R2(c.value * (1 + C.vat / 100));
  const num = v => { const t = String(v == null ? '' : v).replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632).replace(/[,\s\u066c]/g, '').replace(/\u066b/g, '.'); return t === '' ? NaN : +t; };

  // ---- data from the journal lines (via the statements module)
  function data() {
    const S = window.__STMT; if (!S) return null;
    let D = null; try { D = S.build('cust'); } catch (e) { }
    if (!D || !D.L) return null;
    const L = D.L, ccOf = l => D.effCc(l) ? D.effCc(l).split(' + ').filter(Boolean) : [];
    const ccs = {}; L.forEach(l => ccOf(l).forEach(c => { ccs[c] = ccs[c] || { name: c, rev: 0, cost: 0 }; if (/^4/.test(l.code)) ccs[c].rev += l.cr - l.dr; else if (/^5/.test(l.code)) ccs[c].cost += l.dr - l.cr; }));
    Object.values(ccs).forEach(x => { x.rev = R2(x.rev); x.cost = R2(x.cost); });
    const custs = {}; D.rows.forEach(r => { custs[r.key] = r; });
    return { D, L, ccs, custs, ccOf };
  }
  function yearOf(d) { return String(d || '').slice(0, 4); }
  function actualFor(c, X) {
    const cu = c.customer && X.custs[c.customer] ? X.custs[c.customer] : null, cc = c.cc && X.ccs[c.cc] ? X.ccs[c.cc] : null;
    const invoiced = cu ? cu.rev : (cc ? cc.rev : 0), invInc = cu ? cu.dr : null, paid = cu ? cu.cr : null;
    const cost = cc ? cc.cost : 0, rev = cc ? cc.rev : (cu ? cu.rev : 0);
    return { invoiced: R2(invoiced), invInc: invInc === null ? null : R2(invInc), paid: paid === null ? null : R2(paid), cost: R2(cost), rev: R2(rev) };
  }
  const noData = () => '<div class="card"><h3>لا توجد بيانات بعد</h3><div class="hint">ارفع ملف قيود اليومية (أو اسحبه من Daftra) ثم عُد إلى هنا. الأرقام الفعلية تؤخذ من قيود اليومية: الإيراد والتكلفة حسب مركز التكلفة، والفوترة والمدفوعات حسب حساب العميل.</div></div>';

  // ---- contracts page
  function viewContracts() {
    const X = data();
    const custOpts = X ? Object.keys(X.custs).sort() : [], ccOpts = X ? Object.keys(X.ccs).sort() : [];
    const sel = (id, arr, cur) => '<select id="' + id + '"><option value="">— اختر —</option>' + arr.map(o => '<option value="' + esc(o) + '"' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
    let h = '<div class="card"><h3>📑 العقود</h3><div class="hint">كل عقد يُربط بعميل و/أو مركز تكلفة. قيمة العقد تُعرض في كل التقارير <b>بدون ضريبة القيمة المضافة</b>. إذا أدخلتها شاملة الضريبة تُحسب قيمتها بدون ضريبة تلقائيًا، وقيمة العقد الشاملة تُستخدم فقط لمطابقة الفواتير.</div>' +
      '<div class="row"><label>نسبة ضريبة القيمة المضافة %<input type="text" inputmode="decimal" id="ct-vat" value="' + C.vat + '" style="width:80px"></label></div></div>';
    if (!X) h += noData();
    h += '<div class="card"><h4>إضافة عقد</h4><div class="row"><label>اسم المشروع<input type="text" id="ct-proj" style="min-width:200px"></label><label>العميل' + (X ? sel('ct-cust', custOpts, '') : '<input type="text" id="ct-cust">') + '</label><label>مركز التكلفة' + (X ? sel('ct-cc', ccOpts, '') : '<input type="text" id="ct-cc">') + '</label></div>' +
      '<div class="row"><label>قيمة العقد<input type="text" inputmode="decimal" id="ct-val" style="width:150px"></label><label>القيمة<select id="ct-mode"><option value="ex">بدون ضريبة</option><option value="inc">شاملة الضريبة</option></select></label><label>بداية<input type="date" id="ct-from"></label><label>نهاية<input type="date" id="ct-to"></label></div>' +
      '<div class="row"><label>الشروط الأساسية (دفعات، ضمان، غرامات...)<input type="text" id="ct-terms" style="min-width:320px"></label><button class="b g" id="ct-add">➕ حفظ العقد</button></div></div>';
    if (!C.items.length) return h + '<div class="card"><div class="hint">لا توجد عقود محفوظة بعد. تُحفظ في متصفحك فقط ولا تُرفع لأي خادم.</div></div>';
    const rows = C.items.map((c, i) => { const a = X ? actualFor(c, X) : { invoiced: 0, cost: 0, rev: 0, paid: null, invInc: null }; const ex = exVat(c); const pl = R2(a.rev - a.cost); return [i + 1, c.project, c.customer || '', c.cc || '', ex, incVat(c), a.invoiced, ex ? R2(a.invoiced / ex * 100) : '', a.cost, pl, R2(ex - a.cost), c.from || '', c.to || '', c.terms || '']; });
    const tot = k => R2(rows.reduce((t, r) => t + (+r[k] || 0), 0));
    h += '<div class="card"><h3>العقود المسجلة</h3><div class="kpis"><div class="kpi"><small>عدد العقود</small><div>' + rows.length + '</div></div><div class="kpi ok"><small>إجمالي قيمة العقود (بدون ضريبة)</small><div>' + fmt(tot(4)) + '</div></div><div class="kpi"><small>المفوتر (بدون ضريبة)</small><div>' + fmt(tot(6)) + '</div></div><div class="kpi bad"><small>التكلفة الفعلية</small><div>' + fmt(tot(8)) + '</div></div></div>' +
      tbl(['#', 'المشروع', 'العميل', 'مركز التكلفة', 'قيمة العقد (بدون ضريبة)', 'قيمة العقد (شاملة)', 'المفوتر (بدون ضريبة)', 'نسبة الإنجاز % (مفوتر ÷ عقد)', 'التكلفة الفعلية', 'ربح/خسارة فعلي (إيراد − تكلفة)', 'هامش متوقع (عقد − تكلفة)', 'من', 'إلى', 'الشروط'], rows, { num: [4, 5, 6, 7, 8, 9, 10], limit: 300 }) +
      '<div class="row" style="margin-top:8px">' + C.items.map((c, i) => '<span style="margin:2px"><button class="b" data-ct-open="' + i + '">كشف: ' + esc(c.project) + '</button> <button class="b r" data-ct-del="' + i + '">حذف</button></span>').join('') + '</div>' +
      '<div class="hint">الإيراد والتكلفة من قيود اليومية حسب مركز التكلفة (إن كان القيد موزعًا على عدة مراكز تُحسب الأسطر كاملة لكل مركز مذكور). المفوتر = إيراد حسابات 4 المرتبط بقيود العميل. لم يُختبر على بيانات دفترة الحقيقية بعد.</div></div>';
    return h;
  }
  function bindContracts() {
    const g = id => document.getElementById(id);
    const vat = g('ct-vat'); if (vat) vat.onchange = () => { const v = num(vat.value); if (!isNaN(v) && v >= 0 && v < 100) { C.vat = v; save(); window.__render(); } };
    const add = g('ct-add'); if (add) add.onclick = () => {
      const v = num(g('ct-val').value), p = g('ct-proj').value.trim();
      if (!p || isNaN(v) || v <= 0) return H().toast('اكتب اسم المشروع وقيمة العقد');
      const cu = g('ct-cust').value, cc = g('ct-cc').value; if (!cu && !cc) return H().toast('اختر العميل أو مركز التكلفة');
      C.items.push({ project: p, customer: cu, cc, value: v, mode: g('ct-mode').value, from: g('ct-from').value, to: g('ct-to').value, terms: g('ct-terms').value.trim() }); save(); window.__render();
    };
    document.querySelectorAll('[data-ct-del]').forEach(b => b.onclick = () => { if (confirm('حذف هذا العقد؟')) { C.items.splice(+b.dataset.ctDel, 1); save(); window.__render(); } });
    document.querySelectorAll('[data-ct-open]').forEach(b => b.onclick = () => { const c = C.items[+b.dataset.ctOpen], S = window.__STMTST; if (S) { S.kind = 'cust'; S.sel = c.customer || ''; } window.__H.S.tab = 'pinc'; window.__render(); window.scrollTo(0, 0); });
  }

  // ---- dashboard
  function viewDash() {
    const X = data(); if (!X) return '<div class="card"><h3>📊 لوحة التحكم</h3></div>' + noData();
    const years = [...new Set(X.L.map(l => yearOf(l.date)).filter(Boolean))].sort(); if (!C.year || (C.year !== 'all' && !years.includes(C.year))) C.year = years[years.length - 1] || 'all';
    const inY = l => C.year === 'all' || yearOf(l.date) === C.year;
    const cc = {}; X.L.filter(inY).forEach(l => X.ccOf(l).forEach(c => { cc[c] = cc[c] || { rev: 0, cost: 0 }; if (/^4/.test(l.code)) cc[c].rev += l.cr - l.dr; else if (/^5/.test(l.code)) cc[c].cost += l.dr - l.cr; }));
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
    h += '<div class="card"><h3>نسبة الإنجاز لكل مشروع</h3>' + tbl(['المشروع / مركز التكلفة', 'قيمة العقد (بدون ضريبة)', 'الإيراد الفعلي', 'نسبة الإنجاز %', 'التكلفة', 'الربح'], list.slice().sort((a, b) => (b.pct || -1) - (a.pct || -1)).map(p => [p.name, p.contract === null ? '' : p.contract, p.rev, p.pct === null ? 'بدون عقد' : p.pct, p.cost, p.profit]), { num: [1, 2, 3, 4, 5], limit: 500 }) + '<div class="hint">كل جدول فيه زر Excel وبحث. لم يُختبر على بيانات دفترة الحقيقية بعد.</div></div>';
    return h;
  }
  function bindDash() {
    const y = document.getElementById('db-year'); if (y) y.onchange = () => { C.year = y.value; save(); window.__render(); };
    const b = document.getElementById('db-basis'); if (b) b.onchange = () => { C.basis = b.value; save(); window.__render(); };
  }

  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['pinct', '⭐ العقود']); E.views.pinct = viewContracts; E.binds.pinct = bindContracts;
  E.tabs.push(['pindb', '⭐ لوحة التحكم (Dashboard)']); E.views.pindb = viewDash; E.binds.pindb = bindDash;
  if (E.menu) { const i = E.menu.findIndex(m => m[0] === 'pincc'); E.menu.splice(i < 0 ? 1 : i + 1, 0, ['pinct', '⭐ العقود', '⭐ Contracts'], ['pindb', '⭐ لوحة التحكم', '⭐ Dashboard']); }
  window.__CONTRACTS = { get: () => C, exVat, incVat };
})();
