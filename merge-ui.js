/* merge-ui.js - generic merge/join page (Power Query "Merge queries" style) for any files */
(function () {
  'use strict';
  const H = () => window.__H, $ = id => document.getElementById(id), esc = s => H().esc(s);
  const M = { ds: [], L: 0, R: 1, lk: [0], rk: [0], type: 'left', trim: true, ci: true, zeros: true, num: true, hdr: {}, res: null, name: '' };
  const TYPES = [['inner', 'Inner: المتطابق فقط'], ['left', 'Left Outer: كل الأول + المتطابق من الثاني'], ['right', 'Right Outer: كل الثاني + المتطابق من الأول'], ['full', 'Full Outer: الكل'], ['leftanti', 'Left Anti: في الأول وليس في الثاني'], ['rightanti', 'Right Anti: في الثاني وليس في الأول']];
  function mk(name, aoa, hr) {
    aoa = aoa.filter(r => r.some(c => String(c).trim() !== '')); hr = hr || 0;
    const isNum = c => typeof c === 'number' || /^-?[\d,.]+$/.test(String(c).trim());
    let top = (aoa[hr] || []).map(c => String(c).trim()), start = hr + 1;
    const nx = aoa[hr + 1];
    if (nx && nx.some(c => String(c).trim() !== '') && !nx.some(c => isNum(c) && String(c).trim() !== '') && nx.filter(c => String(c).trim() !== '').length < top.length) {
      let carry = ''; const sub = nx.map(c => String(c).trim());
      top = top.map((t, i) => { if (t) carry = t; const u = t || (sub[i] ? carry : ''); return u && sub[i] && u !== sub[i] ? u + ' / ' + sub[i] : (u || sub[i]); });
      start = hr + 2;
    }
    let rows = aoa.slice(start); let keep = top.map((h, i) => !(h === '' && rows.every(r => String(r[i] === undefined ? '' : r[i]).trim() === '')));
    const idx = keep.map((k, i) => k ? i : -1).filter(i => i >= 0);
    const seen = {}; const heads = idx.map(i => { let h = top[i] || ('Column' + (i + 1)); seen[h] = (seen[h] || 0) + 1; return seen[h] > 1 ? h + '.' + seen[h] : h; });
    rows = rows.map(r => idx.map(i => r[i] === undefined ? '' : r[i]));
    return { name, aoa, hr, heads, rows };
  }
  async function add(files) {
    for (const f of files) {
      const buf = await f.arrayBuffer();
      if (/\.(csv|txt)$/i.test(f.name)) { let t = new TextDecoder('utf-8').decode(buf); if (/\uFFFD/.test(t.slice(0, 4000))) t = new TextDecoder('windows-1256').decode(buf); M.ds.push(mk(f.name, window.Acct.parseCSV(t))); }
      else { const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: false }); wb.SheetNames.forEach(sn => { const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' }); if (aoa.length > 1) M.ds.push(mk(f.name + ' / ' + sn, aoa)); }); }
    }
    if (M.ds.length > 1 && M.R === M.L) M.R = 1; M.res = null; window.__render();
  }
  function norm(v) {
    let s = v === null || v === undefined ? '' : String(v);
    if (M.trim) s = s.replace(/[\u200E\u200F\u00A0]/g, ' ').replace(/\s+/g, ' ').trim();
    if (M.ci) s = s.toLowerCase();
    if (M.zeros && /^0*\d+(\.0+)?$/.test(s)) s = s.replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
    else if (M.num && /^-?\d+\.\d+$/.test(s)) s = String(+s);
    return s;
  }
  const key = (row, idx) => idx.map(i => norm(row[i])).join('\u0001');
  function run() {
    const A = M.ds[M.L], B = M.ds[M.R]; if (!A || !B) return null;
    const lk = M.lk.slice(0, 3), rk = M.rk.slice(0, 3); const idx = new Map(); B.rows.forEach((r, i) => { const k = key(r, rk); if (!k.replace(/\u0001/g, '')) return; (idx.get(k) || idx.set(k, []).get(k)).push(i); });
    const usedB = new Set(); const out = []; const nb = B.heads.length, na = A.heads.length; const emptyA = Array(na).fill(''), emptyB = Array(nb).fill('');
    let matched = 0;
    A.rows.forEach(r => { const k = key(r, lk); const hit = k.replace(/\u0001/g, '') ? idx.get(k) : null; if (hit) { matched++; hit.forEach(j => usedB.add(j)); if (!/anti/.test(M.type)) hit.forEach(j => out.push(r.concat(B.rows[j]))); } else if (M.type === 'left' || M.type === 'full') out.push(r.concat(emptyB)); else if (M.type === 'leftanti') out.push(r); });
    if (M.type === 'right' || M.type === 'full') B.rows.forEach((r, j) => { if (!usedB.has(j)) out.push(emptyA.concat(r)); });
    if (M.type === 'right') { /* matched rows already added; keep */ }
    let heads = M.type === 'leftanti' ? A.heads.slice() : M.type === 'rightanti' ? B.heads.slice() : A.heads.concat(B.heads.map(h => A.heads.includes(h) ? h + '.2' : h));
    let rows = out; if (M.type === 'rightanti') rows = B.rows.filter((r, j) => !usedB.has(j));
    return { heads, rows, matched, total: A.rows.length, unmatchedA: A.rows.length - matched, unmatchedB: B.rows.length - usedB.size, dupB: [...idx.values()].filter(x => x.length > 1).length };
  }
  const sel = (id, ds, v) => '<select id="' + id + '">' + ds.map((d, i) => '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + esc(nameOf(d)) + ' (' + d.rows.length + ')</option>').join('') + '</select>';
  const cols = (id, d, vals, n) => [0, 1, 2].slice(0, n).map(k => '<select data-c="' + id + k + '"><option value="">' + (k ? '(عمود إضافي اختياري)' : '') + '</option>' + d.heads.map((h, i) => '<option value="' + i + '"' + (vals[k] === i ? ' selected' : '') + '>' + esc(h) + '</option>').join('') + '</select>').join(' ');

  // ---- append (stack files with the same structure) and suggested join pairs
  const sig = d => d.heads.map(h => String(h).trim().toLowerCase()).join('|');
  function groups() { const g = {}; M.ds.forEach((d, i) => { (g[sig(d)] = g[sig(d)] || []).push(i); }); return Object.values(g).filter(a => a.length > 1); }
  let sgCache = { n: -1, v: [] };
  function suggest() {
    const n = M.ds.map(d => d.rows.length).join(','); if (sgCache.n === n) return sgCache.v; const sets = M.ds.slice(0, 14).map(d => d.heads.slice(0, 14).map((h, c) => { const s = new Set(); d.rows.slice(0, 3000).forEach(r => { const v = norm(r[c]); if (v) s.add(v); }); return s; }));
    const out = []; for (let a = 0; a < sets.length; a++) for (let b = a + 1; b < sets.length; b++) sets[a].forEach((sa, ca) => sets[b].forEach((sb, cb) => { if (sa.size < 3 || sb.size < 3) return; let m = 0; sa.forEach(v => { if (sb.has(v)) m++; }); const r = m / Math.min(sa.size, sb.size); if (m >= 3 && r >= 0.4) out.push({ a, b, ca, cb, m, r }); }));
    out.sort((x, y) => y.r * Math.log(y.m + 1) - x.r * Math.log(x.m + 1)); const seen = new Set(), v = []; out.forEach(o => { const k = o.a + '-' + o.b; if (!seen.has(k) || v.filter(x => x.a === o.a && x.b === o.b).length < 2) { seen.add(k); v.push(o); } }); sgCache = { n, v: v.slice(0, 10) }; return sgCache.v;
  }
  function appendCard() {
    const G = groups(); let h = '<div class="card"><h3>١. إلحاق (ملفات بنفس الهيكل، واحد تحت الآخر)</h3>';
    if (!G.length) return h + '<div class="hint">لا توجد ملفات محمّلة بنفس الأعمدة بالضبط. الملفات المختلفة الهيكل تبقى منفصلة ولا تُلحق. إن كانت أعمدتها متشابهة لكن بأسماء مختلفة عدّل صف العناوين أدناه.</div></div>';
    h += '<div class="hint">الملفات التالية لها نفس الأعمدة تمامًا ويمكن إلحاقها. تُضاف عمود «المصدر» باسم الملف.</div>' + G.map((g, k) => '<div class="qs"><b>' + g.map(i => esc(M.ds[i].name)).join(' + ') + '</b> <span>' + g.reduce((t, i) => t + M.ds[i].rows.length, 0) + ' صف <button class="btn sm" data-ap="' + k + '">إلحاق وإضافة كجدول جديد</button></span></div>').join('') + '</div>';
    return h;
  }

  const KINDS = [
    [h => h.includes('الحساب الفرعي') && h.includes('نسبة'), 'تقرير مراكز التكلفة'],
    [h => h.includes('رقم القيد') && (h.some(x => /معّ?رف|تحويل/.test(x)) || h.some(x => /موظف/.test(x))) && h.some(x => /الرصيد/.test(x)), 'تقرير كشف حساب العملاء'],
    [h => ['التاريخ', 'كود الحساب', 'مدين', 'دائن'].every(x => h.includes(x)), 'تقرير قيود اليومية'],
    [h => h.includes('الكود') && h.some(x => /الأرصدة/.test(x)), 'تقرير ميزان مراجعة أرصدة'],
    [h => h.includes('مدين الفترة') || (h.includes('الكود') && h.includes('الاسم') && h.some(x => /^مدين/.test(x)) && h.some(x => /^دائن/.test(x)) && !h.includes('التاريخ')), 'تقرير ميزان مراجعة أرصدة'],
    [h => h.includes('كود الحساب') && h.includes('اسم الحساب'), 'دليل الحسابات'],
    [h => h.includes('نوع العميل') || h.includes('جهة حكومية'), 'بيانات العملاء'],
    [h => h.includes('الرقم الضريبي') && h.some(x => /تعريف التسجيل/.test(x)), 'بيانات الموردين']
  ];
  const NK = [[/invoice_?pay|payments/i, 'مدفوعات الفواتير'], [/invoices/i, 'الفواتير'], [/treasur/i, 'الخزائن والبنوك'], [/product/i, 'المنتجات'], [/stock/i, 'حركات المخزون'], [/stores/i, 'المخازن'], [/expenses/i, 'المصروفات'], [/incomes/i, 'الإيرادات'], [/income-statement|isr/i, 'تقرير قائمة الدخل'], [/balance-sheet|bsr/i, 'تقرير الميزانية العمومية'], [/clients/i, 'بيانات العملاء'], [/suppliers/i, 'بيانات الموردين'], [/coa|journal_accounts/i, 'دليل الحسابات'], [/trial/i, 'تقرير ميزان مراجعة أرصدة'], [/journals/i, 'تقرير قيود اليومية']];
  function kindOf(name, heads) { if (/مورد/.test(String(name)) && /كشف/.test(String(name))) return 'تقرير كشف حساب الموردين'; if (/ميزان/.test(String(name)) && /مجاميع/.test(String(name))) return 'تقرير ميزان مراجعة مجاميع وأرصدة'; const h = (heads || []).map(x => String(x).trim()); for (const k of KINDS) { try { if (k[0](h)) return k[1]; } catch (e) { } } for (const k of NK) if (k[0].test(String(name))) return k[1]; return ''; }
  const nameOf = d => { const k = kindOf(d.name, d.heads || d.headers); return k ? k + ' — ' + d.name : d.name; };
  window.__arKind = kindOf;
  const PAIRS = [
    ['تقرير ميزان مراجعة أرصدة', 'بيانات العملاء', 'الاسم ↔ الاسم'], ['تقرير ميزان مراجعة أرصدة', 'بيانات الموردين', 'الاسم ↔ الاسم'], ['تقرير ميزان مراجعة أرصدة', 'دليل الحسابات', 'الكود ↔ كود الحساب'],
    ['تقرير قيود اليومية', 'دليل الحسابات', 'كود الحساب ↔ كود الحساب'], ['بيانات العملاء', 'الفواتير', 'الكود ↔ معرف العميل'], ['تقرير كشف حساب العملاء', 'تقرير مراكز التكلفة', 'لا يوجد عمود مشترك: الربط عبر اسم العميل واسم المشروع (زر التنظيف الجاهز)']
  ];
  function pairsCard() {
    const ks = M.ds.map(d => kindOf(d.name, d.heads)).filter(Boolean); if (ks.length < 2) return '';
    const ok = PAIRS.filter(p => ks.includes(p[0]) && ks.includes(p[1])); if (!ok.length) return '';
    return '<div class="card" style="border:2px solid #16a34a"><h3>ما الذي يرتبط بماذا (حسب الملفات التي رفعتها)</h3>' + ok.map(p => '<div class="qs"><b>' + esc(p[0]) + ' ↔ ' + esc(p[1]) + '</b> <span>' + esc(p[2]) + '</span></div>').join('') + '</div>';
  }
  function suggestCard() {
    if (M.ds.length < 2) return ''; const S = suggest(); let h = '<div class="card"><h3>٢. روابط مقترحة (أعمدة متشابهة القيم بين ملفاتك)</h3>';
    if (!S.length) return h + '<div class="hint">لم أجد أعمدة مشتركة القيم بوضوح. اختر الملفين والأعمدة يدويًا بالأسفل.</div></div>';
    return h + '<div class="hint">اضغط رابطًا لضبط الدمج تلقائيًا ثم راجع النتيجة. لربط 3 أو 4 جداول: ادمج اثنين، اضغط «إضافة النتيجة كجدول جديد»، ثم اربط الناتج بالثالث.</div>' + S.map((o, k) => '<div class="qs"><b>' + esc(nameOf(M.ds[o.a])) + ' [' + esc(M.ds[o.a].heads[o.ca]) + '] ↔ ' + esc(nameOf(M.ds[o.b])) + ' [' + esc(M.ds[o.b].heads[o.cb]) + ']</b> <span>' + o.m + ' قيمة مشتركة (' + Math.round(o.r * 100) + '%) <button class="btn sm" data-sp="' + k + '">استخدم هذا الربط</button></span></div>').join('') + '</div>';
  }
  function view() {
    let h = '<div class="card"><h3>دمج وربط الملفات (مثل Merge Queries في Power Query)</h3><div class="hint">ارفع أي ملفات CSV أو Excel (كل ورقة تظهر كجدول مستقل). اختر الملفين وعمود الربط (حتى 3 أعمدة)، ونوع الدمج، وشاهد النتيجة ثم حمّلها. النتيجة يمكن إضافتها كجدول جديد لدمجها مع ملف ثالث. كل شيء داخل المتصفح.</div><div class="drop" id="mdrop">اسحب الملفات هنا أو اضغط للاختيار</div><input type="file" id="mfi" multiple accept=".csv,.txt,.xls,.xlsx" hidden></div>';
    h = '<div class="card" style="border:2px solid #16a34a"><h3>الأسهل: ربط جاهز بدون اختيار أعمدة</h3><div class="row"><button class="btn big" data-goto="flat">تنظيف الكشفين الخام وربطهما (كشف حساب العميل + تقرير مراكز التكلفة) + محوري</button><button class="btn big" data-goto="cclink">كشف العميل / المورد + مراكز التكلفة (مجمّع بالعميل وبنود المصروفات)</button></div></div>' + h;
    h += pairsCard() + appendCard() + suggestCard();
    if (M.ds.length < 2) return h + '<div class="card">' + (M.ds.length ? 'ملف واحد محمّل: ' + esc(M.ds[0].name) + '. ارفع ملفًا ثانيًا للدمج.' : 'لم يتم رفع ملفات بعد.') + '</div>';
    const A = M.ds[M.L], B = M.ds[M.R];
    h += '<div class="card"><h3>الجداول المحمّلة</h3>' + M.ds.map((d, i) => '<div class="qs"><i>' + (i + 1) + '</i><b>' + esc(nameOf(d)) + '</b><span>' + d.rows.length + ' صف، ' + d.heads.length + ' عمود. صف العناوين رقم <input type="number" min="1" data-hr="' + i + '" value="' + (d.hr + 1) + '" style="width:60px"> <button class="btn sm" data-rm="' + i + '">حذف</button></span></div>').join('') + '</div>';
    h += '<div class="card"><div class="grid2"><div><label>الجدول الأول (الأساس)</label>' + sel('mL', M.ds, M.L) + '<br><label>عمود الربط</label><br>' + cols('l', A, M.lk, 3) + '</div><div><label>الجدول الثاني</label>' + sel('mR', M.ds, M.R) + '<br><label>عمود الربط</label><br>' + cols('r', B, M.rk, 3) + '</div></div>';
    h += '<div style="margin-top:8px"><label>نوع الدمج</label> <select id="mT">' + TYPES.map(t => '<option value="' + t[0] + '"' + (M.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>').join('') + '</select></div>';
    h += '<div style="margin-top:8px">تنظيف قيمة الربط قبل المقارنة: <label><input type="checkbox" id="mtr"' + (M.trim ? ' checked' : '') + '> حذف المسافات</label> <label><input type="checkbox" id="mci"' + (M.ci ? ' checked' : '') + '> تجاهل حالة الأحرف</label> <label><input type="checkbox" id="mz"' + (M.zeros ? ' checked' : '') + '> تجاهل الأصفار البادئة (0004 = 4)</label> <label><input type="checkbox" id="mn"' + (M.num ? ' checked' : '') + '> توحيد الأرقام العشرية</label></div></div>';
    const R = run(); M.res = R;
    if (R) {
      if (R.total && (R.matched === 0 || R.matched / R.total < 0.05)) h += '<div class="card" style="border:2px solid #dc2626;background:#fef2f2"><b>تنبيه: لا يوجد تطابق تقريبًا (' + R.matched + ' من ' + R.total + ').</b> غالبًا الملفان لا يشتركان في هذا العمود (مثلاً مراكز التكلفة مع العملاء). جرّب عمودًا آخر، أو استخدم الأزرار الجاهزة في أعلى الصفحة: تنظيف كشف العميل ومراكز التكلفة، أو كشف العميل/المورد + مراكز التكلفة. ربط مراكز التكلفة يكون عبر اسم المشروع أو العميل وليس عبر الكود.</div>';
      h += '<div class="kpis"><div class="kpi"><small>صفوف النتيجة</small><div>' + R.rows.length + '</div></div><div class="kpi ok"><small>صفوف الأول لها مطابق</small><div>' + R.matched + ' / ' + R.total + '</div></div><div class="kpi ' + (R.unmatchedA ? 'bad' : '') + '"><small>الأول بلا مطابق</small><div>' + R.unmatchedA + '</div></div><div class="kpi ' + (R.unmatchedB ? 'bad' : '') + '"><small>الثاني بلا مطابق</small><div>' + R.unmatchedB + '</div></div><div class="kpi"><small>مفاتيح مكررة في الثاني</small><div>' + R.dupB + '</div></div></div>';
      h += '<div class="card"><h3>معاينة النتيجة</h3><div class="tbl"><table><thead><tr>' + R.heads.map(x => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>' + R.rows.slice(0, 50).map(r => '<tr>' + r.map(v => '<td>' + esc(typeof v === 'number' ? Math.round(v * 100) / 100 : v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div><div class="hint">تظهر أول 50 صفًا من ' + R.rows.length + '. التحميل يحتوي كل الصفوف.</div><div style="margin-top:8px"><button class="btn" id="mx">تحميل Excel</button> <button class="btn" id="mc">تحميل CSV</button> <button class="btn" id="ma">إضافة النتيجة كجدول جديد</button></div></div>';
    }
    return h;
  }
  function bind() {
    document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { window.__S.tab = b.dataset.goto; window.__render(); });
    const dz = $('mdrop'), fi = $('mfi'); if (dz) { dz.onclick = () => fi.click(); fi.onchange = () => add([...fi.files]); dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); add([...e.dataTransfer.files]); }; }
    const on = (id, fn) => { const e = $(id); if (e) e.onchange = () => { fn(e); window.__render(); }; };
    on('mL', e => { M.L = +e.value; M.lk = [0]; }); on('mR', e => { M.R = +e.value; M.rk = [0]; }); on('mT', e => M.type = e.value);
    on('mtr', e => M.trim = e.checked); on('mci', e => M.ci = e.checked); on('mz', e => M.zeros = e.checked); on('mn', e => M.num = e.checked);
    document.querySelectorAll('select[data-c]').forEach(s => s.onchange = () => { const side = s.dataset.c[0], k = +s.dataset.c[1]; const arr = side === 'l' ? M.lk : M.rk; if (s.value === '') arr.splice(k, 1); else arr[k] = +s.value; window.__render(); });
    document.querySelectorAll('input[data-hr]').forEach(i => i.onchange = () => { const d = M.ds[+i.dataset.hr]; M.ds[+i.dataset.hr] = Object.assign(mk(d.name, d.aoa, Math.max(0, (+i.value || 1) - 1))); window.__render(); });
    document.querySelectorAll('button[data-rm]').forEach(b => b.onclick = () => { M.ds.splice(+b.dataset.rm, 1); M.L = 0; M.R = Math.min(1, M.ds.length - 1); M.lk = [0]; M.rk = [0]; window.__render(); });
    document.querySelectorAll('button[data-ap]').forEach(b => b.onclick = async () => { const g = groups()[+b.dataset.ap]; if (!g) return; const heads = M.ds[g[0]].heads.concat(['المصدر']); const rows = []; g.forEach(i => M.ds[i].rows.forEach(r => rows.push(r.concat([M.ds[i].name])))); const esc2 = v => { let s = String(v === null || v === undefined ? '' : v); if (typeof v === 'string') s = s.replace(/^([=+\-@\t\r])(?![\d.,]+$)/, "'$1"); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; const csv = '\ufeff' + [heads].concat(rows).map(r => r.map(esc2).join(',')).join('\n'); await window.__INTAKE.intake([new File([csv], 'ملحق-' + g.length + '-ملفات-' + Date.now().toString(36) + '.csv', { type: 'text/csv' })]); H().toast('تم الإلحاق وأضيف الجدول لكل التقارير'); });
    document.querySelectorAll('button[data-sp]').forEach(b => b.onclick = () => { const o = suggest()[+b.dataset.sp]; if (!o) return; M.L = o.a; M.R = o.b; M.lk = [o.ca]; M.rk = [o.cb]; M.type = 'left'; window.__render(); window.scrollTo(0, 400); });
    const aoa = () => [M.res.heads].concat(M.res.rows);
    const x = $('mx'); if (x) x.onclick = () => H().download([['النتيجة', aoa()]], 'merge-result.xlsx');
    const c = $('mc'); if (c) c.onclick = () => { const csv = '\ufeff' + aoa().map(r => r.map(v => { const s = String(v === null || v === undefined ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'merge-result.csv'; a.click(); };
    const ad = $('ma'); if (ad) ad.onclick = () => { M.ds.push(mk('نتيجة دمج ' + (M.ds.length + 1), aoa())); M.L = M.ds.length - 1; M.R = 0; M.lk = [0]; M.rk = [0]; H().toast('أضيفت النتيجة كجدول جديد'); window.__render(); };
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['merge', '🔗 ربط بين الملفات (إلحاق / دمج)']); EXT.views.merge = view; EXT.binds.merge = bind; window.__MERGE = M; window.__mergeAdd = add;
})();
