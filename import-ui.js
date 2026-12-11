/* import-ui.js - flexible Excel/CSV import: map the columns of any program's export into the journal-lines layout */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s);
  const IM = { ds: -1, m: {}, mode: 'dc', fmt: 'dmy', msg: '' }; window.__IMP = IM;
  const FIELDS = [['date', 'التاريخ', 'Date', /date|تاريخ|day/i, 1], ['code', 'كود الحساب', 'Account code', /code|كود|رقم الحساب|acc.*no|account.?id/i, 0], ['acct', 'اسم الحساب', 'Account name', /account|حساب|اسم|name|ledger/i, 0], ['dr', 'مدين', 'Debit', /debit|مدين|\bdr\b/i, 1], ['cr', 'دائن', 'Credit', /credit|دائن|\bcr\b/i, 1], ['amt', 'مبلغ واحد (بإشارة أو نوع)', 'Single amount', /^(amount|المبلغ|قيمة|value)$/i, 0], ['typ', 'عمود النوع (مدين/دائن)', 'Type column', /type|نوع|dr\/cr|side|طرف/i, 0], ['no', 'رقم القيد', 'Entry no.', /entry|journal|voucher|قيد|سند|ref|reference|number|no\b|مرجع|رقم/i, 0], ['ds', 'البيان', 'Description', /desc|narr|memo|بيان|وصف|details|note|ملاحظ/i, 0], ['cc', 'مركز التكلفة', 'Cost center', /cost\s*center|مركز التكلفة|المشروع|project/i, 0]];
  const norm = s => String(s == null ? '' : s).trim();
  const isStd = d => ['التاريخ', 'كود الحساب', 'مدين', 'دائن'].every(h => d.headers.includes(h));
  const cands = () => (H().S.ds || []).map((d, i) => [i, d]).filter(x => x[1] && x[1].headers && x[1].rows && x[1].rows.length && !x[1].__imp);
  function guess(d) { const m = {}; const used = new Set(); FIELDS.forEach(f => { let j = d.headers.findIndex((h, k) => !used.has(k) && f[3].test(norm(h)) && !(f[0] === 'acct' && /code|كود|رقم/i.test(norm(h))) && !(f[0] === 'no' && /account|حساب/i.test(norm(h)))); if (f[0] === 'dr' || f[0] === 'cr') { if (j < 0) j = -1; } if (j >= 0) { m[f[0]] = j; used.add(j); } });
    if (m.dr === undefined && m.cr === undefined && m.amt === undefined) { const j = d.headers.findIndex(h => /amount|مبلغ|قيمة/i.test(norm(h))); if (j >= 0) m.amt = j; } return m; }
  const AR = s => norm(s).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 1776)).replace(/\u066B/g, '.').replace(/[\u066C\u060C]/g, ',');
  const num = x => { if (typeof x === 'number') return isFinite(x) ? x : 0; let t = AR(x), neg = /^\(.*\)$/.test(t) || /-\s*$/.test(t); t = t.replace(/[^0-9.\-]/g, ''); const v = parseFloat(t); return isFinite(v) ? (neg && v > 0 ? -v : v) : 0; };
  function iso(x, f) { if (x instanceof Date) return isNaN(x) ? '' : x.toISOString().slice(0, 10); if (typeof x === 'number' || /^\d{5}(\.\d+)?$/.test(String(x))) return new Date(Math.round((+x - 25569) * 86400000)).toISOString().slice(0, 10); const s = AR(x); let m = s.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0'); m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) { let y = m[3].length === 2 ? '20' + m[3] : m[3], a = m[1], b = m[2]; if (f === 'mdy') { const t = a; a = b; b = t; } if (+b > 12 && +a <= 12) { const t = a; a = b; b = t; } return y + '-' + b.padStart(2, '0') + '-' + a.padStart(2, '0'); } return ''; }
  function convert(d, m, o) { const out = [], bad = { date: 0, amt: 0 }; const g = (r, k) => m[k] === undefined || m[k] === '' ? '' : r[m[k]];
    d.rows.forEach(r => { const date = iso(g(r, 'date'), o.fmt); if (!date) { bad.date++; return; } let dr = 0, cr = 0;
      if (o.mode === 'dc') { dr = num(g(r, 'dr')); cr = num(g(r, 'cr')); if (dr < 0 && cr === 0) { cr = -dr; dr = 0; } if (cr < 0 && dr === 0) { dr = -cr; cr = 0; } }
      else { const a = num(g(r, 'amt')), ty = norm(g(r, 'typ')); if (ty) { const isDr = /مدين|debit|^dr$|^d$/i.test(ty); const isCr = /دائن|credit|^cr$|^c$/i.test(ty); if (isDr) dr = Math.abs(a); else if (isCr) cr = Math.abs(a); else { bad.amt++; return; } } else if (a >= 0) dr = a; else cr = -a; }
      if (Math.abs(dr) < 0.005 && Math.abs(cr) < 0.005) { bad.amt++; return; }
      let _c = norm(g(r, 'code')), _a = norm(g(r, 'acct')); if (!_c && _a) { const _m = AR(_a).match(/^\s*([1-9]\d{2,})\s*[-–—:]?\s+(.+)$/); if (_m) { _c = _m[1]; _a = _m[2].trim() || _a; } } out.push([date, _c, _a || _c, dr, cr, norm(g(r, 'no')), norm(g(r, 'ds')), norm(g(r, 'cc'))]); });
    return { rows: out, bad }; }
  function view() {
    const C = cands(); let h = '<div class="card"><h3>' + T('📥 استيراد إكسيل عام (أي برنامج)', '📥 General Excel import (any program)') + '</h3><div class="hint">' + T('ارفع ملف إكسيل/CSV مصدّر من أي برنامج محاسبي من شريط «البيانات المحمّلة»، ثم اختر هنا الملف وحدد أي عمود يمثل ماذا. الأداة تحوله إلى قيود يومية وتبني عليه كل التقارير (المتابعة، الإهلاك، الموردين والعملاء، المطابقة، القوائم). الربط المباشر بقاعدة بيانات مرحلة لاحقة.', 'Upload an Excel/CSV export from any accounting program, pick the file here and map the columns. It becomes journal lines that every report uses. Direct database connection is a later phase.') + '</div>';
    if (!C.length) return h + '<p>' + T('لا توجد ملفات محمّلة بعد. ارفع الملف من «البيانات المحمّلة» أعلى الصفحة ثم ارجع هنا.', 'No files loaded yet. Upload one from the loaded-data bar, then come back.') + '</p></div>';
    if (!C.some(x => x[0] === IM.ds)) { IM.ds = C[0][0]; IM.m = guess(C[0][1]); }
    const d = H().S.ds[IM.ds]; const std = isStd(d);
    h += '<div class="row"><label>' + T('الملف', 'File') + '<select id="im-ds">' + C.map(x => '<option value="' + x[0] + '"' + (x[0] === IM.ds ? ' selected' : '') + '>' + esc(x[1].name || ('ملف ' + (x[0] + 1))) + ' (' + x[1].rows.length + ')</option>').join('') + '</select></label></div>';
    if (std) h += '<div class="hint" style="color:#0b6e4f">' + T('هذا الملف بصيغة القيود المعتمدة بالفعل، لا يحتاج تحويل. اختر ملفًا آخر إن أردت.', 'This file already has the journal layout.') + '</div>';
    h += '<div class="row"><label>' + T('شكل المبلغ', 'Amount layout') + '<select id="im-mode"><option value="dc"' + (IM.mode === 'dc' ? ' selected' : '') + '>' + T('عمودان: مدين ودائن', 'Two columns: debit and credit') + '</option><option value="amt"' + (IM.mode === 'amt' ? ' selected' : '') + '>' + T('عمود واحد (موجب مدين، سالب دائن) أو مع عمود نوع', 'One column (+ debit, - credit) or with a type column') + '</option></select></label><label>' + T('صيغة التاريخ', 'Date format') + '<select id="im-fmt"><option value="dmy"' + (IM.fmt === 'dmy' ? ' selected' : '') + '>' + T('يوم/شهر/سنة', 'day/month/year') + '</option><option value="mdy"' + (IM.fmt === 'mdy' ? ' selected' : '') + '>' + T('شهر/يوم/سنة', 'month/day/year') + '</option></select></label></div><div class="row">';
    FIELDS.filter(f => IM.mode === 'dc' ? !['amt', 'typ'].includes(f[0]) : !['dr', 'cr'].includes(f[0])).forEach(f => { h += '<label>' + T(f[1], f[2]) + (f[4] ? ' *' : '') + '<select data-imf="' + f[0] + '"><option value="">—</option>' + d.headers.map((x, j) => '<option value="' + j + '"' + (IM.m[f[0]] === j ? ' selected' : '') + '>' + esc(norm(x) || ('عمود ' + (j + 1))) + '</option>').join('') + '</select></label>'; });
    h += '</div>';
    const ok = IM.m.date !== undefined && (IM.mode === 'dc' ? (IM.m.dr !== undefined || IM.m.cr !== undefined) : IM.m.amt !== undefined);
    if (!ok) h += '<div class="hint" style="color:#b45309">' + T('حدد على الأقل عمود التاريخ وأعمدة المبلغ.', 'Pick at least the date and amount columns.') + '</div>';
    else { const P = convert(d, IM.m, IM); const sd = P.rows.reduce((t, r) => t + r[3], 0), sc = P.rows.reduce((t, r) => t + r[4], 0);
      h += '<div class="hint" style="background:#f1f5ff;padding:8px;border-radius:8px"><b>' + T('المعاينة: ', 'Preview: ') + '</b>' + T('أسطر مقروءة ', 'Lines read ') + '<b>' + P.rows.length + '</b>' + T(' من ', ' of ') + d.rows.length + (P.bad.date ? T(' | تاريخ غير مقروء: ', ' | bad dates: ') + P.bad.date : '') + (P.bad.amt ? T(' | مبلغ صفر أو غير مقروء: ', ' | zero/unreadable amount: ') + P.bad.amt : '') + T(' | إجمالي المدين ', ' | total debit ') + H().fmt(sd) + T(' | إجمالي الدائن ', ' | total credit ') + H().fmt(sc) + (Math.abs(sd - sc) > 0.01 ? ' <b style="color:#b91c1c">' + T('(غير متوازن، فرق ', '(unbalanced, diff ') + H().fmt(sd - sc) + ')</b>' : ' <b style="color:#0b6e4f">✓ ' + T('متوازن', 'balanced') + '</b>') + '</div>';
      h += H().tbl(['التاريخ', 'كود الحساب', 'الحساب', 'مدين', 'دائن', 'رقم القيد', 'بيان القيد', 'مركز التكلفة'], P.rows.slice(0, 8), { num: [3, 4] });
      h += '<div class="row"><button class="b g" id="im-go">' + T('تحويل واستخدامه كقيود يومية', 'Convert and use as journal lines') + '</button></div>'; }
    if (IM.msg) h += '<div class="hint" style="color:#0b6e4f;font-size:15px">' + esc(IM.msg) + '</div>';
    return h + '</div>';
  }
  function bind() {
    const $ = id => document.getElementById(id), S = H().S;
    if ($('im-ds')) $('im-ds').onchange = e => { IM.ds = +e.target.value; IM.m = guess(S.ds[IM.ds]); IM.msg = ''; window.__render(); };
    if ($('im-mode')) $('im-mode').onchange = e => { IM.mode = e.target.value; window.__render(); };
    if ($('im-fmt')) $('im-fmt').onchange = e => { IM.fmt = e.target.value; window.__render(); };
    document.querySelectorAll('[data-imf]').forEach(s => s.onchange = () => { if (s.value === '') delete IM.m[s.dataset.imf]; else IM.m[s.dataset.imf] = +s.value; window.__render(); });
    if ($('im-go')) $('im-go').onclick = () => { const d = S.ds[IM.ds], P = convert(d, IM.m, IM); if (!P.rows.length) return H().toast(T('لا توجد أسطر مقروءة', 'No readable lines')); const nd = { name: (d.name || 'ملف') + ' (قيود محوّلة)', headers: ['التاريخ', 'كود الحساب', 'الحساب', 'مدين', 'دائن', 'رقم القيد', 'بيان القيد', 'مركز التكلفة'], rows: P.rows, __imp: 1 }; S.ds = S.ds.filter(x => !(x.__imp && x.name === nd.name)); S.ds.push(nd); IM.msg = T('تم: ' + P.rows.length + ' سطر أضيفت كقيود يومية. افتح أي تقرير (المتابعة، الإهلاك، الموردين، المطابقة) وستجده مبنيًا عليها.', 'Done: ' + P.rows.length + ' lines added as journal lines.'); H().toast(T('تم التحويل', 'Converted')); window.__render(); };
  }
  window.__IMPCONV = convert; window.__IMPGUESS = guess;
  E.tabs.push(['imp', '📥 استيراد إكسيل عام']); E.views.imp = view; E.binds.imp = bind;
})();
