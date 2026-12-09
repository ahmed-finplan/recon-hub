/* migrate-ui.js - program-to-program migration (first version, file based): account mapping and recoding, trial-balance tie-out, export. Nothing is pushed anywhere. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const MG = { tgt: -1, from: '', to: '', ov: {}, q: '' }; window.__MIG = MG;
  const norm = s => String(s == null ? '' : s).trim(), r2 = v => Math.round(v * 100) / 100;
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const AR = s => norm(s).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 1776));
  const nn = s => AR(s).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^0-9a-z\u0621-\u064A ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const toks = s => nn(s).split(' ').map(w => w.replace(/^ال/, '')).filter(w => w.length > 1 || /\d/.test(w));
  const sim = (a, b) => { const x = toks(a), y = toks(b); if (!x.length || !y.length) return 0; const sy = new Set(y); const i = x.filter(w => sy.has(w)).length; return i / (x.length + y.length - i); };
  const cls = c => { const f = String(c).charAt(0); return f === '1' ? 'أصول' : f === '2' ? 'التزامات' : f === '3' ? 'حقوق ملكية' : f === '4' ? 'إيرادات' : /[5-9]/.test(f) ? 'مصروفات' : '?'; };
  const cands = () => (H().S.ds || []).map((d, i) => [i, d]).filter(x => x[1] && x[1].headers && x[1].rows && x[1].rows.length);
  // target chart from any loaded file that has a code column and a name column
  function tgtChart() {
    if (MG.tgt < 0) return null; const d = H().S.ds[MG.tgt]; if (!d) return null;
    const hi = re => d.headers.findIndex(h => re.test(norm(h)));
    const RC = /^(كود الحساب|الكود|رقم الحساب|code|account code|account_code|account number|code_account)$/i, RN = /^(اسم الحساب|الاسم|الحساب|name|account name|account_name)$/i;
    const ic = hi(RC) >= 0 ? hi(RC) : hi(/كود|code|رقم/i), inm = hi(RN) >= 0 ? hi(RN) : hi(/اسم|name/i);
    if (ic < 0 || inm < 0) return { err: T('ما قدرتش أعرف عمود الكود وعمود الاسم في الملف المختار.', 'Could not find code and name columns.'), cols: d.headers.slice(0, 12).map(norm) };
    const out = [], seen = {}; d.rows.forEach(r => { const c = AR(r[ic]).replace(/\.0+$/, ''), n = norm(r[inm]); if (!c || !n || seen[c]) return; seen[c] = 1; out.push({ code: c, name: n }); }); return { list: out, byCode: seen };
  }
  function build() {
    const S = window.__STMT; if (!S || !S.lines) return null; let L; try { L = S.lines(); } catch (e) { return null; } if (!L || !L.length) return null;
    const inP = d => (!MG.from || d >= MG.from) && (!MG.to || d <= MG.to);
    const src = {}, ent = {}; let n = 0;
    L.forEach(l => { const o = src[l.code] = src[l.code] || { code: l.code, name: l.acct, dr: 0, cr: 0, n: 0 }; if (!inP(l.date)) return; n++; o.dr += +l.dr || 0; o.cr += +l.cr || 0; o.n++; const e = ent[l.ek] = ent[l.ek] || { ek: l.ek, no: l.no, date: l.date, dr: 0, cr: 0 }; e.dr += +l.dr || 0; e.cr += +l.cr || 0; });
    const accts = Object.keys(src).map(k => src[k]).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
    const T0 = tgtChart(), tl = T0 && T0.list ? T0.list : null;
    accts.forEach(a => {
      a.dr = r2(a.dr); a.cr = r2(a.cr); a.cls = cls(a.code); a.auto = null; a.conf = ''; a.why = '';
      if (!tl) { a.auto = a.code; a.conf = 'keep'; a.why = T('نفس الكود (مفيش دليل هدف)', 'same code (no target chart)'); return; }
      const nm = nn(a.name); let best = null, bs = 0;
      tl.forEach(t => { if (nn(t.name) === nm) { if (!best || bs < 1 || t.code === a.code) { best = t; bs = 1; } } });
      if (!best) tl.forEach(t => { const s = sim(a.name, t.name) + (t.code === a.code ? 0.15 : 0); if (s > bs) { bs = s; best = t; } });
      if (best && bs >= 0.99) { a.auto = best.code; a.conf = 'high'; a.why = T('اسم متطابق', 'same name'); }
      else if (best && bs >= 0.6) { a.auto = best.code; a.conf = 'mid'; a.why = T('اسم متشابه (' + Math.round(bs * 100) + '%)', 'similar name'); }
      else { a.auto = null; a.conf = 'none'; a.why = T('ما لقيتش حساب شبهه في الهدف', 'no match'); }
    });
    const tcls = {}; if (tl) tl.forEach(t => tcls[t.code] = t);
    accts.forEach(a => { const o = MG.ov[a.code]; a.sel = o !== undefined ? o : (a.auto !== null ? a.auto : 'NEW'); a.manual = o !== undefined; a.warn = ''; if (a.sel !== 'NEW' && a.sel !== 'SKIP' && tl) { const t = tcls[a.sel]; if (!t) a.warn = T('الكود مش موجود في دليل الهدف', 'code not in target'); else if (cls(t.code) !== a.cls && a.cls !== '?' && cls(t.code) !== '?') a.warn = T('تصنيف مختلف: ' + a.cls + ' ← ' + cls(t.code), 'class differs'); } });
    // tie-out
    const tg = {}; let skipDr = 0, skipCr = 0;
    accts.forEach(a => { if (a.sel === 'SKIP') { skipDr += a.dr; skipCr += a.cr; return; } const tc = a.sel === 'NEW' ? a.code : a.sel, nm = a.sel === 'NEW' ? a.name : ((tcls[a.sel] && tcls[a.sel].name) || a.name), o = tg[tc] = tg[tc] || { code: tc, name: nm, dr: 0, cr: 0, from: [], isNew: a.sel === 'NEW' }; o.dr += a.dr; o.cr += a.cr; o.from.push(a.code + ' ' + a.name); });
    const tgl = Object.keys(tg).map(k => tg[k]).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true })); tgl.forEach(t => { t.dr = r2(t.dr); t.cr = r2(t.cr); t.net = r2(t.dr - t.cr); });
    const sDr = r2(accts.reduce((t, a) => t + a.dr, 0)), sCr = r2(accts.reduce((t, a) => t + a.cr, 0)), tDr = r2(tgl.reduce((t, a) => t + a.dr, 0)), tCr = r2(tgl.reduce((t, a) => t + a.cr, 0));
    const unb = Object.keys(ent).map(k => ent[k]).filter(e => Math.abs(e.dr - e.cr) > 0.005).map(e => ({ no: e.no, date: e.date, d: r2(e.dr - e.cr) }));
    const merged = tgl.filter(t => t.from.length > 1);
    // source trial-balance file check
    let tbChk = null; { const f = cands().find(x => /trial/i.test(x[1].name || '') || (x[1].headers.indexOf('مدين الفترة') >= 0)); if (f) { const d = f[1], ic = d.headers.indexOf('الكود'), idr = d.headers.indexOf('مدين'), icr = d.headers.indexOf('دائن'); if (ic >= 0 && idr >= 0 && icr >= 0) { let a = 0, b = 0; d.rows.forEach(r => { const x = parseFloat(String(AR(r[idr])).replace(/,/g, '')), y = parseFloat(String(AR(r[icr])).replace(/,/g, '')); a += isFinite(x) ? x : 0; b += isFinite(y) ? y : 0; }); tbChk = { file: d.name, dr: r2(a), cr: r2(b) }; } } }
    return { n, accts, tgl, sDr, sCr, tDr, tCr, skipDr: r2(skipDr), skipCr: r2(skipCr), unb, merged, T0, tbChk, nNew: accts.filter(a => a.sel === 'NEW').length, nSkip: accts.filter(a => a.sel === 'SKIP').length, nWarn: accts.filter(a => a.warn).length, L, inP };
  }
  const tbl = (head, rows) => '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:6px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + h + '</th>').join('') + '</tr>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:5px 6px;border-bottom:1px solid #e3e7f0">' + c + '</td>').join('') + '</tr>').join('') + '</table></div>';
  const sec = (t, b) => '<div style="margin:14px 0"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  const box = (b, c) => '<div style="margin:8px 0;padding:9px 12px;border-radius:8px;line-height:1.9;font-size:13px;background:' + c + '">' + b + '</div>';
  const confTxt = a => a.manual ? '<span style="color:#1d4ed8">' + T('يدوي', 'manual') + '</span>' : a.conf === 'high' ? '<span style="color:#15803d">' + T('عالية', 'high') + '</span>' : a.conf === 'mid' ? '<span style="color:#b45309">' + T('متوسطة، راجعها', 'medium') + '</span>' : a.conf === 'keep' ? T('نفس الكود', 'same code') : '<span style="color:#b91c1c">' + T('بدون مطابقة', 'none') + '</span>';
  function html(B, forPrint) {
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('ترحيل البيانات بين البرامج: ربط الحسابات ومطابقة ميزان المراجعة', 'Migration: account mapping and trial balance tie-out') + '</h1>';
    h += box('<b>' + T('بيعمل إيه؟ ', 'What it does: ') + '</b>' + T('بياخد قيود وحسابات البرنامج المصدر (المحمّلة هنا من ملفات)، ويربط كل حساب بحساب في دليل البرنامج الهدف، ويعيد ترميز القيود، ويطابق ميزان المراجعة قبل وبعد الربط ويشرح أي فرق. النسخة دي بتجهّز ملفات تصدير بس: ما بيترفعش أي حاجة لأي برنامج.', 'Maps accounts, recodes entries, ties out trial balances. Export only, nothing is pushed.'), '#f1f5f9');
    if (!B) return h + '<p style="font-size:13px">' + T('حمّل ملف القيود اليومية (وميزان المراجعة ودليل الحسابات لو متاحين) من دفترة أو أي برنامج، وبعدها يظهر الربط هنا.', 'Load the journal first.') + '</p></div>';
    const ok = Math.abs(B.sDr - B.sCr) < 0.5, ok2 = Math.abs(B.tDr - B.tCr) < 0.5 && !B.skipDr && !B.skipCr;
    h += sec(T('١. مطابقة ميزان المراجعة', '1. Trial balance tie-out'), tbl([T('البند', 'Item'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الفرق', 'Diff')], [[T('المصدر (محسوب من القيود)', 'Source (from entries)'), fmt(B.sDr), fmt(B.sCr), fmt(r2(B.sDr - B.sCr))]].concat(B.tbChk ? [[T('ملف ميزان المراجعة المحمّل (' + esc(B.tbChk.file) + ')', 'Source TB file'), fmt(B.tbChk.dr), fmt(B.tbChk.cr), fmt(r2(B.tbChk.dr - B.tbChk.cr))]] : [], [[T('الهدف بعد الربط وإعادة الترميز', 'Target after mapping'), fmt(B.tDr), fmt(B.tCr), fmt(r2(B.tDr - B.tCr))], [T('حسابات تم تخطيها', 'Skipped accounts'), fmt(B.skipDr), fmt(B.skipCr), fmt(r2(B.skipDr - B.skipCr))]])));
    const ex = []; if (!ok) ex.push(T('المصدر نفسه غير متوازن بفرق ' + fmt(r2(B.sDr - B.sCr)) + ': ' + (B.unb.length ? 'فيه ' + B.unb.length + ' قيد غير متوازن (تحت).' : 'غالبًا فترة مقطوعة أو سطور ناقصة.'), 'Source unbalanced.'));
    if (B.tbChk && (Math.abs(B.tbChk.dr - B.sDr) > 0.5)) ex.push(T('إجمالي المدين في ملف ميزان المراجعة (' + fmt(B.tbChk.dr) + ') غير إجمالي القيود (' + fmt(B.sDr) + '): فترة مختلفة أو قيود ناقصة. حدّد من/إلى نفس فترة الميزان.', 'TB file differs from entries.'));
    if (B.skipDr || B.skipCr) ex.push(T('تم تخطي حسابات بمدين ' + fmt(B.skipDr) + ' ودائن ' + fmt(B.skipCr) + ': ده سبب فرق الهدف عن المصدر.', 'Skipped accounts explain the gap.'));
    if (B.merged.length) ex.push(T(B.merged.length + ' حساب في الهدف اتجمّع فيه أكتر من حساب من المصدر (الرصيد صحيح لكن التفصيل بيضيع).', 'Merged accounts.'));
    if (B.nWarn) ex.push(T(B.nWarn + ' ربط بتصنيف مختلف (مثلًا أصل ← مصروف): راجعهم، ممكن يغيّروا الميزانية.', 'Class mismatches.'));
    if (B.nNew) ex.push(T(B.nNew + ' حساب بدون مقابل في الهدف: هيتعمل لهم حساب جديد بنفس الكود والاسم (قد يتعارض مع ترقيم الهدف).', 'New accounts.'));
    h += box(ok2 && !ex.length ? '✅ ' + T('ميزان المصدر والهدف متطابقين حساب بحساب، بدون تخطي.', 'Tied out.') : (ex.length ? '⚠️ ' + ex.map(x => esc(x)).join('<br>⚠️ ') : '✅'), ok2 && !ex.length ? '#e6f4ea' : '#fff3e0');
    if (B.T0 && B.T0.err) h += box(esc(B.T0.err) + '<br>' + T('الأعمدة: ', 'Columns: ') + esc(B.T0.cols.join(' | ')), '#fee2e2');
    // mapping table
    const q = nn(MG.q), rows = B.accts.filter(a => !q || nn(a.code + ' ' + a.name).indexOf(q) >= 0);
    h += sec(T('٢. ربط الحسابات (' + B.accts.length + ' حساب)', '2. Account mapping'), '<div style="font-size:12px;color:#444;margin-bottom:6px">' + T('بيعرض: حساب المصدر ورصيده، والحساب المقابل في الهدف (اكتب أو اختار من القائمة، أو NEW لإنشاء حساب جديد، أو SKIP لتخطيه)، ودرجة الثقة. المتطابق بالاسم عالي الثقة، والمتشابه محتاج مراجعتك.', 'Mapping.') + '</div>' + (forPrint ? '' : '<div class="row" style="margin-bottom:6px"><label>' + T('بحث', 'Search') + ' <input id="mg-q" value="' + esc(MG.q) + '" style="min-width:200px"></label></div>') + tbl([T('كود المصدر', 'Src code'), T('اسم الحساب', 'Account'), T('مدين', 'Dr'), T('دائن', 'Cr'), T('الحساب في الهدف', 'Target account'), T('الثقة', 'Confidence'), T('ملاحظة', 'Note')], rows.slice(0, forPrint ? 400 : 150).map(a => [esc(a.code), esc(a.name), fmt(a.dr), fmt(a.cr), forPrint ? esc(String(a.sel)) : '<input list="mg-dl" data-mg="' + esc(a.code) + '" value="' + esc(String(a.sel)) + '" style="width:110px;direction:ltr">', confTxt(a), esc(a.warn || a.why)])) + (rows.length > 150 && !forPrint ? '<div class="hint">' + T('معروض أول 150، استخدم البحث. كل الحسابات في Excel.', 'First 150 shown.') + '</div>' : ''));
    if (!forPrint) h += '<datalist id="mg-dl">' + ['NEW', 'SKIP'].map(x => '<option value="' + x + '">').join('') + (B.T0 && B.T0.list ? B.T0.list.map(t => '<option value="' + esc(t.code) + '" label="' + esc(t.name) + '">').join('') : '') + '</datalist>';
    h += sec(T('٣. الميزان بعد الربط (حساب الهدف: مدين ودائن ومن أي حسابات)', '3. Target trial balance'), tbl([T('كود الهدف', 'Target code'), T('الاسم', 'Name'), T('مدين', 'Dr'), T('دائن', 'Cr'), T('الصافي', 'Net'), T('من حسابات المصدر', 'From source')], B.tgl.slice(0, forPrint ? 400 : 150).map(t => [esc(t.code) + (t.isNew ? ' <b style="color:#b45309">' + T('جديد', 'new') + '</b>' : ''), esc(t.name), fmt(t.dr), fmt(t.cr), fmt(t.net), esc(t.from.slice(0, 4).join(' ، ') + (t.from.length > 4 ? ' ... (+' + (t.from.length - 4) + ')' : ''))])));
    if (B.unb.length) h += sec(T('٤. قيود غير متوازنة في المصدر', '4. Unbalanced source entries'), tbl([T('رقم القيد', 'No.'), T('التاريخ', 'Date'), T('الفرق (مدين - دائن)', 'Diff')], B.unb.slice(0, 50).map(u => [esc(u.no), u.date, fmt(u.d)])) + box(T('القيد غير المتوازن بيترفض عادة في برامج الهدف. لازم يتصلح في المصدر قبل الترحيل.', 'Unbalanced entries are usually rejected by targets.'), '#fff8e1'));
    if (window.__MIGX) { try { h += window.__MIGX.html(B, forPrint); } catch (e) { h += box('تعذر قراءة باقي الأنواع: ' + esc(e.message), '#fee2e2'); } }
    h += box('<b>' + T('مهم: ', 'Important: ') + '</b>' + T('النسخة دي بتجهّز الملفات وتطابق الأرصدة فقط، وما بتكتبش في أي برنامج. صيغة استيراد قيود قيود (Qoyod) نفسها ما اتأكدتش منها بعد، فالملف المُصدَّر عام (حساب، تاريخ، بيان، مدين، دائن) ويحتاج مطابقة مع قالب الاستيراد أو واجهة الـ API قبل الرفع. العملاء والموردين ملف منفصل. أي رفع فعلي يحتاج موافقتك الصريحة وبيتعمل مسودة.', 'Export only. Target import format not verified.'), '#eef6ff');
    return h + '<div style="font-size:11px;color:#555;margin-top:10px">' + esc('إعداد: أحمد المغازي ومحمد اللواتي') + (CO() ? '<br>' + esc('الشركة: ' + CO()) : '') + '</div></div>';
  }
  const printNow = h => { const r = document.getElementById('printroot'); r.innerHTML = h; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  function view() {
    const C = cands();
    return '<div class="card"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><label>' + T('ملف دليل حسابات الهدف (اختياري)', 'Target chart file (optional)') + ' <select id="mg-t" style="min-width:240px"><option value="-1">— ' + T('بدون: ابقِ نفس الأكواد', 'none: keep codes') + ' —</option>' + C.map(x => '<option value="' + x[0] + '"' + (x[0] === MG.tgt ? ' selected' : '') + '>' + esc(x[1].name || ('ملف ' + (x[0] + 1))) + ' (' + x[1].rows.length + ')</option>').join('') + '</select></label><label>' + T('من', 'From') + ' <input type="date" id="mg-f" value="' + esc(MG.from) + '"></label><label>' + T('إلى', 'To') + ' <input type="date" id="mg-to" value="' + esc(MG.to) + '"></label><button class="btn" id="mg-pdf">🖨 PDF</button> <button class="btn" id="mg-xl">⬇ Excel</button></div><div class="hint">' + T('ارفع دليل حسابات البرنامج الهدف (إكسيل/CSV فيه عمود كود وعمود اسم) من «البيانات المحمّلة» واختاره هنا. من غير ملف، الأداة بتحافظ على نفس أكواد المصدر.', 'Upload the target chart then pick it.') + '</div></div><div class="card" id="mg-body">' + html(build(), false) + '</div>';
  }
  function xl() {
    const B = build(); if (!B) return; const wb = XLSX.utils.book_new(), by = [[], ['إعداد: أحمد المغازي ومحمد اللواتي']]; if (CO()) by.push(['الشركة: ' + CO()]);
    const add = (n, a) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n);
    add('Mapping', [['كود المصدر', 'اسم الحساب', 'مدين', 'دائن', 'كود الهدف (NEW=جديد، SKIP=تخطي)', 'درجة الثقة', 'ملاحظة']].concat(B.accts.map(a => [a.code, a.name, a.dr, a.cr, a.sel, a.manual ? 'يدوي' : a.conf, a.warn || a.why])).concat(by));
    add('TrialBalance', [['كود الهدف', 'الاسم', 'مدين', 'دائن', 'الصافي', 'من حسابات المصدر', 'حساب جديد']].concat(B.tgl.map(t => [t.code, t.name, t.dr, t.cr, t.net, t.from.join(' ، '), t.isNew ? 'نعم' : ''])).concat([[], ['إجمالي المصدر', '', B.sDr, B.sCr], ['إجمالي الهدف', '', B.tDr, B.tCr], ['تخطي', '', B.skipDr, B.skipCr]]).concat(by));
    const mp = {}; B.accts.forEach(a => mp[a.code] = a.sel);
    const J = [['التاريخ', 'رقم القيد', 'كود الحساب (الهدف)', 'كود الحساب (المصدر)', 'اسم حساب المصدر', 'البيان', 'مدين', 'دائن']]; B.L.forEach(l => { if (!B.inP(l.date)) return; const t = mp[l.code]; if (t === 'SKIP') return; J.push([l.date, l.no, t === 'NEW' ? l.code : t, l.code, l.acct, l.ds, +l.dr || 0, +l.cr || 0]); });
    add('Journal', J.concat(by));
    // customers / suppliers from loaded files
    const cs = [['النوع', 'الكود', 'الاسم', 'الرقم الضريبي', 'الهاتف']]; cands().forEach(([i, d]) => { const kind = /client|عميل|عملاء/i.test(d.name || '') ? 'عميل' : /supplier|مورد/i.test(d.name || '') ? 'مورد' : null; if (!kind) return; const hx = re => d.headers.findIndex(h => re.test(norm(h))); const ic = hx(/^(الكود|code|Client\.client_number|Supplier\.supplier_number)$/i), inm = hx(/^(الاسم|name|Client\.business_name|Supplier\.business_name)$/i), it = hx(/^(الرقم الضريبي|tax)/i), ip = hx(/^(الهاتف|جوال|Client\.phone1|Supplier\.phone1)$/i); d.rows.forEach(r => cs.push([kind, ic >= 0 ? norm(r[ic]) : '', inm >= 0 ? norm(r[inm]) : '', it >= 0 ? norm(r[it]) : '', ip >= 0 ? norm(r[ip]) : ''])); });
    if (window.__MIGX) { try { window.__MIGX.sheets(B).forEach(x => add(x[0], x[1].concat(by))); } catch (e) { } } else add('Parties', cs.concat(by));
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'migration.xlsx') : XLSX.writeFile(wb, 'migration.xlsx'));
  }
  function bind() {
    const $ = id => document.getElementById(id), rr = () => { if (window.__render) window.__render(); };
    if ($('mg-t')) $('mg-t').onchange = e => { MG.tgt = +e.target.value; MG.ov = {}; rr(); };
    if ($('mg-f')) $('mg-f').onchange = e => { MG.from = e.target.value; rr(); };
    if ($('mg-to')) $('mg-to').onchange = e => { MG.to = e.target.value; rr(); };
    if ($('mg-q')) $('mg-q').onchange = e => { MG.q = e.target.value; rr(); };
    document.querySelectorAll('[data-mg]').forEach(i => i.onchange = () => { const v = norm(i.value); if (v === '') delete MG.ov[i.dataset.mg]; else MG.ov[i.dataset.mg] = v.toUpperCase() === 'NEW' ? 'NEW' : v.toUpperCase() === 'SKIP' ? 'SKIP' : v; rr(); });
    if ($('mg-pdf')) $('mg-pdf').onclick = () => printNow(html(build(), true));
    if ($('mg-xl')) $('mg-xl').onclick = xl;
  }
  window.__MIGB = build;
  E.tabs.push(['mig', '🔁 ترحيل بين البرامج']); E.views.mig = view; E.binds.mig = bind;
})();

/* qoyod write side: dry-run first, nothing is sent without a typed confirmation. API key is kept in memory only (never stored). */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const Q = { key: '', acc: null, byCode: {}, log: [], tested: false, busy: false, base: 'https://www.qoyod.com/2.0' }; window.__QYD = Q;
  const r2 = v => Math.round(v * 100) / 100;
  const sentKey = 'rh_qy_sent';
  const sent = () => { try { return JSON.parse(sessionStorage.getItem(sentKey) || '[]'); } catch (e) { return []; } };
  const markSent = k => { try { const a = sent(); a.push(k); sessionStorage.setItem(sentKey, JSON.stringify(a)); } catch (e) { } };
  const box = (b, c) => '<div style="margin:8px 0;padding:9px 12px;border-radius:8px;line-height:1.9;font-size:13px;background:' + c + '">' + b + '</div>';
  // build the entries to send from the migration mapping (source code -> target code -> target account id)
  function plan() {
    const B = window.__MIGB && window.__MIGB(); if (!B) return null;
    const map = {}; B.accts.forEach(a => { map[a.code] = a.sel; });
    const ents = {}, order = [];
    B.L.forEach(l => { if (!B.inP(l.date)) return; const e = ents[l.ek] = ents[l.ek] || (order.push(l.ek), { ek: l.ek, no: l.no, date: l.date, ds: '', lines: [], bad: [] }); if (!e.ds && l.ds) e.ds = String(l.ds); e.lines.push(l); });
    const ready = [], blocked = []; let tDr = 0, tCr = 0;
    order.forEach(k => {
      const e = ents[k], dr = [], cr = []; let sd = 0, sc = 0, why = [];
      e.lines.forEach(l => {
        const t = map[l.code]; const d = r2(+l.dr || 0), c = r2(+l.cr || 0); if (!d && !c) return;
        if (t === 'SKIP') { why.push(T('سطر على حساب مستبعد (' + l.code + ')', 'skipped account line')); return; }
        if (t === 'NEW' || t === undefined) { why.push(T('حساب ' + l.code + ' لسه ملوش مقابل في قيود (NEW)', 'unmapped account')); return; }
        const id = Q.byCode[String(t)]; if (!id) { why.push(T('كود قيود ' + t + ' مش موجود في حسابات قيود المسحوبة', 'target code not in Qoyod accounts')); return; }
        const cm = (l.ds ? String(l.ds) : '').slice(0, 120);
        if (d) { dr.push({ account_id: id, amount: d, comment: cm }); sd += d; } if (c) { cr.push({ account_id: id, amount: c, comment: cm }); sc += c; }
      });
      if (Math.abs(sd - sc) > 0.005) why.push(T('القيد مش متوازن بعد الربط (فرق ' + fmt(r2(sd - sc)) + ')', 'unbalanced'));
      if (!dr.length || !cr.length) why.push(T('القيد من غير طرف مدين أو دائن', 'one side empty'));
      const p = { journal_entry: { description: (T('قيد ', 'Entry ') + e.no + (e.ds ? ' - ' + e.ds : '')).slice(0, 250), date: e.date, debit_amounts: dr, credit_amounts: cr } };
      if (why.length) blocked.push({ ek: k, no: e.no, date: e.date, why: Array.from(new Set(why)) }); else { ready.push({ ek: k, no: e.no, p, d: r2(sd) }); tDr += sd; tCr += sc; }
    });
    return { B, ready, blocked, total: order.length, tDr: r2(tDr), tCr: r2(tCr) };
  }
  const items = j => Array.isArray(j) ? j : (j && (j.accounts || j.data || j.items)) || [];
  async function pullAccounts() {
    Q.log = []; const hdr = { headers: { 'API-KEY': Q.key, 'Accept': 'application/json' } };
    try { const r = await fetch(Q.base + '/accounts', hdr); if (!r.ok) { Q.log.push('GET accounts: HTTP ' + r.status); return; } const j = await r.json(); const a = items(j); Q.acc = a; Q.byCode = {}; a.forEach(x => { const c = String(x.code != null ? x.code : x.account_code != null ? x.account_code : '').trim(); if (c && x.id != null) Q.byCode[c] = x.id; }); Q.log.push('GET accounts: ' + a.length + ' حساب، منهم ' + Object.keys(Q.byCode).length + ' بكود'); }
    catch (e) { Q.log.push(T('المتصفح ما قدرش يتصل بقيود مباشرة (غالبًا منع CORS أو المفتاح غلط): ' + e.message + '. استخدم ملف الاستيراد بدل الإرسال المباشر.', 'Browser could not reach Qoyod (CORS?): ' + e.message)); }
  }
  async function post(item) {
    const r = await fetch(Q.base + '/journal_entries', { method: 'POST', headers: { 'API-KEY': Q.key, 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(item.p) });
    let t = ''; try { t = (await r.text()).slice(0, 200); } catch (e) { } return { ok: r.ok, st: r.status, t };
  }
  function dl(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  const csvq = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function csv(P) { const rows = [['رقم القيد', 'التاريخ', 'البيان', 'كود الحساب (الهدف)', 'اسم الحساب', 'مدين', 'دائن']]; const map = {}; P.B.accts.forEach(a => { map[a.code] = a; }); P.B.L.forEach(l => { if (!P.B.inP(l.date)) return; const a = map[l.code]; if (!a || a.sel === 'SKIP') return; const tc = a.sel === 'NEW' ? a.code : a.sel; rows.push([l.no, l.date, l.ds || '', tc, a.name, r2(+l.dr || 0) || '', r2(+l.cr || 0) || '']); }); return rows.map(r => r.map(csvq).join(',')).join('\r\n'); }
  function view() {
    const P = plan(); const okc = document.getElementById('qy-ok') ? 1 : 0;
    let h = '<div class="card"><h3>' + T('إرسال القيود إلى قيود (Qoyod)', 'Send journal entries to Qoyod') + '</h3>';
    h += box('<b>' + T('مهم قبل أي إرسال: ', 'Before sending: ') + '</b>' + T('الأداة بترسل بس بعد ما تكتب جملة التأكيد بنفسك. توثيق قيود (apidoc.qoyod.com) ما بيذكرش خيار "مسودة" لقيود اليومية، فالقيد ممكن يتسجل نهائي مباشرة، وما اتأكدتش من ده. جرّب قيد واحد على شركة تجريبية الأول. مفتاح الـ API بيتحفظ في ذاكرة الصفحة بس وبيضيع لما تقفلها.', 'Nothing is sent until you type the confirmation. Qoyod docs do not mention a draft status, so entries may be posted directly (unverified).'), '#fff3e0');
    h += '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><label>API-KEY <input type="password" id="qy-key" autocomplete="off" style="min-width:260px" value="' + esc(Q.key) + '"></label><button class="btn" id="qy-acc">' + T('١. اسحب حسابات قيود (قراءة فقط)', '1. Read Qoyod accounts') + '</button></div>';
    if (Q.log.length) h += box(Q.log.map(esc).join('<br>'), '#f1f5f9');
    if (!P) return h + box(T('حمّل ملف القيود وافتح تبويب الترحيل وظبّط ربط الحسابات الأول.', 'Load journals and set the account mapping in the migration tab first.'), '#fee2e2') + '</div>';
    h += '<div style="font-size:13px;line-height:1.9">' + T('قيود في الفترة: ', 'Entries: ') + '<b>' + P.total + '</b> | ' + T('جاهزة للإرسال: ', 'ready: ') + '<b style="color:#15803d">' + P.ready.length + '</b> | ' + T('متوقفة: ', 'blocked: ') + '<b style="color:#be123c">' + P.blocked.length + '</b> | ' + T('إجمالي المدين = الدائن للجاهزة: ', 'ready totals: ') + fmt(P.tDr) + ' / ' + fmt(P.tCr) + '</div>';
    if (!Object.keys(Q.byCode).length) h += box(T('لسه ما سحبتش حسابات قيود، فكل القيود هتبان متوقفة. اسحب الحسابات بالخطوة ١، أو نزّل ملف الاستيراد (٣) وارفعه يدويًا.', 'Pull the Qoyod accounts first.'), '#fff7ed');
    if (P.blocked.length) h += '<details><summary style="cursor:pointer">' + T('القيود المتوقفة وأسبابها (' + P.blocked.length + ')', 'Blocked entries') + '</summary><div style="max-height:260px;overflow:auto;font-size:12px">' + P.blocked.slice(0, 200).map(b => esc(String(b.no)) + ' | ' + esc(b.date) + ' | ' + b.why.map(esc).join('؛ ')).join('<br>') + '</div></details>';
    if (P.ready.length) h += '<details><summary style="cursor:pointer">' + T('معاينة أول قيد جاهز (بالشكل اللي هيتبعت)', 'Preview first ready payload') + '</summary><pre dir="ltr" style="font-size:11px;background:#f8fafc;padding:8px;overflow:auto">' + esc(JSON.stringify(P.ready[0].p, null, 2)) + '</pre></details>';
    h += '<div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="qy-json">' + T('٢. تنزيل كل القيود الجاهزة JSON (تشغيل جاف، بدون إرسال)', '2. Download JSON (dry run)') + '</button><button class="btn" id="qy-csv">' + T('٣. تنزيل ملف استيراد CSV (البديل الأضمن)', '3. Import CSV') + '</button></div>';
    const left = P.ready.filter(x => sent().indexOf(x.ek) < 0).length;
    h += '<div style="margin-top:10px;border:2px solid #be123c;border-radius:8px;padding:10px"><b>' + T('الإرسال الفعلي إلى قيود', 'Actual send') + '</b><br>' + T('اكتب كلمة: أوافق (بالظبط) علشان تفعّل الأزرار:', 'Type the confirmation word:') + ' <input id="qy-ok" style="width:120px" value="' + esc(Q.ok || '') + '"> <button class="btn" id="qy-one"' + (Q.ok === 'أوافق' && left ? '' : ' disabled') + '>' + T('٤. أرسل قيد واحد تجريبي', '4. Send ONE test entry') + '</button> <button class="btn" id="qy-all"' + (Q.ok === 'أوافق' && Q.tested && left ? '' : ' disabled') + '>' + T('٥. أرسل الباقي (' + left + ')', '5. Send the rest') + '</button><div style="font-size:12px;color:#555">' + T('زر الباقي بيشتغل بعد نجاح القيد التجريبي، ويقف عند أول خطأ، ومش بيعيد قيد اتبعت قبل كده في نفس الجلسة.', 'Stops at first error; skips entries already sent in this session.') + '</div></div>';
    return h + '</div>';
  }
  function bind() {
    const $ = id => document.getElementById(id), rr = () => { if (window.__render) window.__render(); };
    if ($('qy-key')) $('qy-key').onchange = e => { Q.key = e.target.value.trim(); };
    if ($('qy-acc')) $('qy-acc').onclick = async () => { Q.key = ($('qy-key').value || '').trim(); if (!Q.key) { Q.log = [T('اكتب مفتاح الـ API الأول.', 'Enter the API key.')]; rr(); return; } Q.log = [T('بقرأ حسابات قيود...', 'Reading...')]; rr(); await pullAccounts(); rr(); };
    if ($('qy-ok')) $('qy-ok').oninput = e => { const v = e.target.value.trim(); const was = Q.ok === 'أوافق'; Q.ok = v; if ((v === 'أوافق') !== was) { rr(); const n = $('qy-ok'); if (n) { n.focus(); n.setSelectionRange(v.length, v.length); } } };
    if ($('qy-json')) $('qy-json').onclick = () => { const P = plan(); if (P) dl('journal-entries-dryrun.json', JSON.stringify(P.ready.map(x => x.p), null, 1), 'application/json'); };
    if ($('qy-csv')) $('qy-csv').onclick = () => { const P = plan(); if (P) dl('journal-import.csv', csv(P), 'text/csv'); };
    const run = async all => {
      if (Q.ok !== 'أوافق' || Q.busy) return; const P = plan(); if (!P) return; const todo = P.ready.filter(x => sent().indexOf(x.ek) < 0); if (!todo.length) return; Q.busy = true; Q.log = [];
      const list = all ? todo : todo.slice(0, 1);
      for (const it of list) { try { const r = await post(it); if (!r.ok) { Q.log.push(T('توقف عند القيد ' + it.no + ': HTTP ' + r.st + ' ' + r.t, 'Stopped at ' + it.no + ': HTTP ' + r.st)); break; } markSent(it.ek); Q.log.push('OK ' + it.no); if (!all) Q.tested = true; } catch (e) { Q.log.push(T('توقف عند القيد ' + it.no + ': ' + e.message, 'Stopped: ' + e.message)); break; } await new Promise(r => setTimeout(r, 700)); }
      Q.busy = false; rr();
    };
    if ($('qy-one')) $('qy-one').onclick = () => run(false);
    if ($('qy-all')) $('qy-all').onclick = () => run(true);
  }
  window.__QYDP = plan;
  E.tabs.push(['qyd', '⬆ إرسال القيود إلى قيود']); E.views.qyd = view; E.binds.qyd = bind;
})();
