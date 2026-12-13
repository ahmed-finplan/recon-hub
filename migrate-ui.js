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
    if (MG.tgt === -3) { const D = window.__DFT; if (D && D.list && D.list.length) { const seen = {}; D.list.forEach(x => { seen[x.code] = 1; }); return { list: D.list, byCode: seen }; } return null; }
    if (MG.tgt === -2) { const aa = (window.__QYD && window.__QYD.acc) || [], out = [], seen = {}; aa.forEach(x => { const c = AR(x.code != null ? x.code : x.account_code != null ? x.account_code : '').trim(), n = norm(x.name_ar || x.name || x.name_en || x.title); if (!c || !n || seen[c]) return; seen[c] = 1; out.push({ code: c, name: n }); }); return out.length ? { list: out, byCode: seen } : null; }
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
    const B0 = build(); const prev = B0 ? ' (' + B0.tgl.length + ' ' + T('حساب', 'accounts') + ' · ' + T('قيود مدين', 'journals debit') + ' ' + fmt(B0.sDr) + ' = ' + T('دائن', 'credit') + ' ' + fmt(B0.sCr) + ')' : '';
    return '<div class="card"><h3>' + T('ملفات استيراد منفصلة لكل برنامج هدف (ورقة واحدة لكل ملف)', 'Separate single-sheet import files per target program') + prev + '</h3><div class="hint">' + T('مستوردات قيود وZoho وQuickBooks بتقرأ أول ورقة بس، فكل ملف هنا ورقة واحدة: دليل لوحده وقيود لوحدها، بأعمدة البرنامج الهدف وعمود مركز التكلفة/التصنيف.', 'Qoyod/Zoho/QuickBooks importers read only the first sheet: one sheet per file, chart and journals separate, with target headers and cost-center/class/tag column.') + '</div><div class="row" style="gap:6px;flex-wrap:wrap">' + Object.keys(TARGETS).map(k => '<button class="btn" data-mgt="' + k + '-chart">⬇ ' + TARGETS[k].ar + ' — ' + T('الدليل', 'Chart') + '</button><button class="btn" data-mgt="' + k + '-journals">⬇ ' + TARGETS[k].ar + ' — ' + T('القيود', 'Journals') + '</button>' + (k === 'quickbooks' ? '<button class="btn" data-mgt="quickbooks-journals-csv">⬇ QuickBooks — ' + T('القيود CSV (استيراد QB)', 'Journals CSV (QB import)') + '</button><button class="btn" data-mgt="quickbooks-chart-csv">⬇ QuickBooks — ' + T('الدليل CSV', 'Chart CSV') + '</button>' : '')).join('') + '</div></div>' + '<div class="card" style="text-align:center"><button class="btn" id="mg-goq" style="font-size:15px;padding:10px 18px;background:#be123c;color:#fff">⬆ إرسال القيود إلى قيود (Qoyod) + لصق مفتاح API</button></div>' + '<div class="card"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><label>' + T('ملف دليل حسابات الهدف (اختياري)', 'Target chart file (optional)') + ' <select id="mg-t" style="min-width:240px"><option value="-1">— ' + T('بدون: ابقِ نفس الأكواد', 'none: keep codes') + ' —</option>' + (window.__QYD && window.__QYD.acc && window.__QYD.acc.length ? '<option value="-2"' + (MG.tgt === -2 ? ' selected' : '') + '>' + T('حسابات قيود (من الـ API)', 'Qoyod accounts (API)') + ' (' + window.__QYD.acc.length + ')</option>' : '') + C.map(x => '<option value="' + x[0] + '"' + (x[0] === MG.tgt ? ' selected' : '') + '>' + esc(x[1].name || ('ملف ' + (x[0] + 1))) + ' (' + x[1].rows.length + ')</option>').join('') + '</select></label><label>' + T('من', 'From') + ' <input type="date" id="mg-f" value="' + esc(MG.from) + '"></label><label>' + T('إلى', 'To') + ' <input type="date" id="mg-to" value="' + esc(MG.to) + '"></label><button class="btn" id="mg-pdf">🖨 PDF</button> <button class="btn" id="mg-xl">⬇ Excel</button></div><div class="hint">' + T('ارفع دليل حسابات البرنامج الهدف (إكسيل/CSV فيه عمود كود وعمود اسم) من «البيانات المحمّلة» واختاره هنا. من غير ملف، الأداة بتحافظ على نفس أكواد المصدر.', 'Upload the target chart then pick it.') + '</div></div><div class="card" id="mg-body">' + html(build(), false) + '</div>';
  }
  // Target-specific SINGLE-sheet import files: Qoyod/Zoho/QuickBooks importers read
  // only the first sheet, so the multi-sheet workbook (treasuries first) imported
  // nothing useful (live trial). Chart-only and journals-only per target, each with
  // that target's headers incl. cost-center/class/tag column, downloadable separately.
  const TARGETS = {
    qoyod: { ar: 'قيود', chart: ['Account Code', 'Account Name', 'Account Type', 'Parent Code', 'Cost Center'], journal: ['Date', 'Journal Number', 'Account Code', 'Account Name', 'Description', 'Debit', 'Credit', 'Cost Center'] },
    zoho: { ar: 'Zoho', chart: ['Account Code', 'Account Name', 'Account Type', 'Parent Account', 'Tag'], journal: ['Date', 'Journal Number', 'Account Code', 'Account Name', 'Description', 'Debit', 'Credit', 'Project/Tag'] },
    quickbooks: { ar: 'QuickBooks', chart: ['Account Number', 'Account Name', 'Account Type', 'Parent Account', 'Class'], journal: ['Date', 'Journal No.', 'Account Number', 'Account Name', 'Memo', 'Debit', 'Credit', 'Class'] },
    generic: { ar: 'عام', chart: ['كود الحساب', 'اسم الحساب', 'نوع الحساب', 'الحساب الأب', 'مركز التكلفة'], journal: ['التاريخ', 'رقم القيد', 'كود الحساب', 'اسم الحساب', 'البيان', 'مدين', 'دائن', 'مركز التكلفة'] }
  };
  const typeEn = code => ({ 'أصول': 'Asset', 'التزامات': 'Liability', 'حقوق ملكية': 'Equity', 'إيرادات': 'Income', 'مصروفات': 'Expense' })[cls(code)] || 'Expense';
  function targetFile(B, target, kind) {
    const tg = TARGETS[target]; if (!tg || !B) return null;
    const mp = {}; B.accts.forEach(a => mp[a.code] = a);
    if (kind === 'chart') return { name: 'migration-' + target + '-chart.xlsx', aoa: [tg.chart].concat(B.tgl.map(t => [t.code, t.name, target === 'generic' ? cls(t.code) : typeEn(t.code), '', ''])) };
    const J = [tg.journal]; let dr = 0, cr = 0;
    B.L.forEach(l => { if (!B.inP(l.date)) return; const a = mp[l.code]; if (!a || a.sel === 'SKIP') return; const d = r2(+l.dr || 0), c = r2(+l.cr || 0); if (!d && !c) return; dr += d; cr += c; J.push([l.date, l.no, a.sel === 'NEW' ? l.code : a.sel, a.name, l.ds || '', d || '', c || '', l.cc || '']); });
    return { name: 'migration-' + target + '-journals.xlsx', aoa: J, dr: r2(dr), cr: r2(cr) };
  }
  const csvOf = aoa => '\ufeff' + aoa.map(r => r.map(c => { const s = String(c == null ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  function targetCsv(B, target, kind) { const f = targetFile(B, target, kind); return f ? { name: f.name.replace(/\.xlsx$/, '.csv'), csv: csvOf(f.aoa), dr: f.dr, cr: f.cr } : null; } // QuickBooks journal import takes CSV drag/drop or paste, not xlsx (live)
  window.__MIGTARGET = { TARGETS, targetFile, targetCsv, csvOf };
  function xlTarget(target, kind) {
    const B = build(); if (!B) return; const f = targetFile(B, target, kind); if (!f) return;
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(f.aoa), kind === 'chart' ? 'Chart' : 'Journals');
    wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, f.name) : XLSX.writeFile(wb, f.name));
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
  function bind() { if (document.getElementById('mg-goq')) document.getElementById('mg-goq').onclick = () => { window.__S.tab = 'qyd'; window.__render(); window.scrollTo(0, 0); };
    const $ = id => document.getElementById(id), rr = () => { if (window.__render) window.__render(); };
    if ($('mg-t')) $('mg-t').onchange = e => { MG.tgt = +e.target.value; MG.ov = {}; rr(); };
    if ($('mg-f')) $('mg-f').onchange = e => { MG.from = e.target.value; rr(); };
    if ($('mg-to')) $('mg-to').onchange = e => { MG.to = e.target.value; rr(); };
    if ($('mg-q')) $('mg-q').onchange = e => { MG.q = e.target.value; rr(); };
    document.querySelectorAll('[data-mg]').forEach(i => i.onchange = () => { const v = norm(i.value); if (v === '') delete MG.ov[i.dataset.mg]; else MG.ov[i.dataset.mg] = v.toUpperCase() === 'NEW' ? 'NEW' : v.toUpperCase() === 'SKIP' ? 'SKIP' : v; rr(); });
    if ($('mg-pdf')) $('mg-pdf').onclick = () => printNow(html(build(), true));
    if ($('mg-xl')) $('mg-xl').onclick = xl;
    document.querySelectorAll('[data-mgt]').forEach(b => b.onclick = () => { const p = b.dataset.mgt.split('-');
      if (p[2] === 'csv') { const B0 = build(); const f = B0 && targetCsv(B0, p[0], p[1]); if (!f) return;
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([f.csv], { type: 'text/csv;charset=utf-8' })); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return; }
      xlTarget(p[0], p[1]); });
  }
  window.__MIGB = build;
  E.tabs.push(['mig', '🔁 ترحيل بين البرامج']); E.views.mig = view; E.binds.mig = bind;
})();

/* qoyod write side: dry-run first, nothing is sent without a typed confirmation. API key is kept in memory only (never stored). */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const Q = { gk: (function () { try { return localStorage.getItem('rh_gk') || ''; } catch (e) { return ''; } })(), gBusy: false, gModel: '', aiNum: false, ai: false, sug: {}, aiTxt: '', aiMsg: '', tbf: -1, key: '', acc: null, byCode: {}, log: [], tested: false, busy: false, base: 'https://www.qoyod.com/2.0' }; Q.gks = !!Q.gk; Q.rnd = { on: false, acct: '', max: 0.05 }; window.__QYD = Q;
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
        const id = Object.keys(Q.byCode).length ? Q.byCode[String(t)] : String(t); if (!id) { why.push(T('كود قيود ' + t + ' مش موجود في حسابات قيود المسحوبة', 'target code not in Qoyod accounts')); return; }
        const cm = (l.ds ? String(l.ds) : '').slice(0, 120);
        if (d) { dr.push({ account_id: id, amount: d, comment: cm }); sd += d; } if (c) { cr.push({ account_id: id, amount: c, comment: cm }); sc += c; }
      });
      let rnd = null; { const df0 = r2(sd - sc), R0 = Q.rnd; if (R0 && R0.on && R0.acct && !why.length && Math.abs(df0) > 0.0001 && Math.abs(df0) <= R0.max + 1e-9) { const ra = map[R0.acct]; const tgt = (ra && ra !== 'NEW' && ra !== 'SKIP') ? String(ra) : (ra === undefined ? String(R0.acct) : ''); const rid = tgt ? (Object.keys(Q.byCode).length ? Q.byCode[tgt] : tgt) : null; if (rid) { const amt = Math.abs(df0), cmr = 'تسوية فرق تقريب'; if (df0 > 0) { cr.push({ account_id: rid, amount: amt, comment: cmr }); sc += amt; } else { dr.push({ account_id: rid, amount: amt, comment: cmr }); sd += amt; } rnd = { acct: tgt, side: df0 > 0 ? 'cr' : 'dr', amt }; } } }
      if (Math.abs(sd - sc) > 0.005) why.push(T('القيد مش متوازن بعد الربط (فرق ' + fmt(r2(sd - sc)) + ')', 'unbalanced'));
      if (!dr.length || !cr.length) why.push(T('القيد من غير طرف مدين أو دائن', 'one side empty'));
      const p = { journal_entry: { description: (T('قيد ', 'Entry ') + e.no + (e.ds ? ' - ' + e.ds : '')).slice(0, 250), date: e.date, debit_amounts: dr, credit_amounts: cr } };
      if (why.length) blocked.push({ ek: k, no: e.no, date: e.date, sd: r2(sd), sc: r2(sc), why: Array.from(new Set(why)) }); else { ready.push({ ek: k, no: e.no, date: e.date, p, d: r2(sd), rnd }); tDr += sd; tCr += sc; }
    });
    const rn = ready.filter(x => x.rnd); return { B, ready, blocked, rn: rn.length, rnAmt: r2(rn.reduce((t, x) => t + x.rnd.amt, 0)), total: order.length, tDr: r2(tDr), tCr: r2(tCr) };
  }
  const items = j => Array.isArray(j) ? j : (j && (j.accounts || j.data || j.items)) || [];
  async function pullAccounts() {
    Q.log = []; const hdr = { headers: { 'API-KEY': Q.key, 'Accept': 'application/json' } };
    try { const r = await fetch(Q.base + '/accounts', hdr); if (!r.ok) { Q.log.push('GET accounts: HTTP ' + r.status); return; } const j = await r.json(); const a = items(j); Q.acc = a; Q.byCode = {}; a.forEach(x => { const c = String(x.code != null ? x.code : x.account_code != null ? x.account_code : '').trim(); if (c && x.id != null) Q.byCode[c] = x.id; }); if (a.length && window.__MIG) { window.__MIG.tgt = -2; window.__MIG.ov = {}; } Q.log.push('GET accounts: ' + a.length + ' حساب، منهم ' + Object.keys(Q.byCode).length + ' بكود'); }
    catch (e) { Q.log.push(T('المتصفح ما قدرش يتصل بقيود مباشرة (غالبًا منع CORS أو المفتاح غلط): ' + e.message + '. استخدم ملف الاستيراد بدل الإرسال المباشر.', 'Browser could not reach Qoyod (CORS?): ' + e.message)); }
  }
  async function post() { throw new Error('sending disabled'); }
  function dl(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  const csvq = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  // Daftra journal-import file (Accounting > Journal Entries > Import). Only fully mapped, balanced entries; the rest are listed separately.
  function daftraFile(P) {
    const map = {}; P.B.accts.forEach(a => { map[a.code] = a; }); const okEk = {}; P.ready.forEach(x => { okEk[x.ek] = 1; });
    const codeOf = {}, used = {}; let seq = 0; const rows = [['Journal Code', 'Journal Date', 'Currency', 'Journal Description', 'Account Name', 'Transaction Description', 'Debit', 'Credit']];
    let nE = 0, nL = 0, tD = 0, tC = 0; const tl = {}, tnm = {}; (P.B.T0 && P.B.T0.list || []).forEach(t => { tl[String(t.code)] = 1; tnm[String(t.code)] = t.name; }); const missing = {}, ag0 = {}; const agg = (code, name, d, c) => { const g = ag0[code] || (ag0[code] = { name: name || '', n: 0, d: 0, c: 0 }); if (!g.name && name) g.name = name; g.n++; g.d += d; g.c += c; };
    P.B.L.forEach(l => { if (!P.B.inP(l.date) || !okEk[l.ek]) return; const a = map[l.code]; if (!a || a.sel === 'SKIP' || a.sel === 'NEW') return; const d = r2(+l.dr || 0), c = r2(+l.cr || 0); if (!d && !c) return;
      if (!codeOf[l.ek]) { let cd = String(l.no || '').trim(); if (!cd || used[cd]) cd = (cd || 'JRN') + '-' + (++seq); used[cd] = 1; codeOf[l.ek] = cd; nE++; }
      const m = String(l.date || '').match(/^(\d{4})-(\d{2})-(\d{2})/), dt = m ? m[3] + '/' + m[2] + '/' + m[1] : l.date;
      const tc = String(a.sel); if (P.B.T0 && P.B.T0.list && !tl[tc]) missing[tc] = (missing[tc] || 0) + 1;
      const tn = tnm[tc] || a.name || tc; agg(tc, tn, d, c);
      rows.push([codeOf[l.ek], dt, '', (P.ready.find(x => x.ek === l.ek) || {}).p ? P.ready.find(x => x.ek === l.ek).p.journal_entry.description : '', tn, l.ds || '', d || '', c || '']); nL++; tD += d; tC += c; });
    P.ready.forEach(x => { if (!x.rnd || !codeOf[x.ek]) return; const m = String(x.date || '').match(/^(\\d{4})-(\\d{2})-(\\d{2})/), dt = m ? m[3] + '/' + m[2] + '/' + m[1] : x.date; agg(String(x.rnd.acct), tnm[String(x.rnd.acct)] || String(x.rnd.acct), x.rnd.side === 'dr' ? x.rnd.amt : 0, x.rnd.side === 'cr' ? x.rnd.amt : 0); rows.push([codeOf[x.ek], dt, '', x.p.journal_entry.description, tnm[String(x.rnd.acct)] || String(x.rnd.acct), 'تسوية فرق تقريب', x.rnd.side === 'dr' ? x.rnd.amt : '', x.rnd.side === 'cr' ? x.rnd.amt : '']); nL++; if (x.rnd.side === 'dr') tD += x.rnd.amt; else tC += x.rnd.amt; });
    const ex = [['رقم القيد', 'التاريخ', 'إجمالي المدين', 'إجمالي الدائن', 'الفرق (مدين - دائن)', 'السبب']]; let xd = 0, xc = 0; P.blocked.forEach(b => { ex.push([b.no, b.date, b.sd, b.sc, r2((b.sd || 0) - (b.sc || 0)), b.why.join(' | ')]); xd += b.sd || 0; xc += b.sc || 0; }); ex.push(['الإجمالي (' + P.blocked.length + ' قيد)', '', r2(xd), r2(xc), r2(xd - xc), 'ما اتنقلتش - تتسجل يدوي في الشركة الجديدة']);
    const mt = [['كود الحساب (الهدف)', 'اسم الحساب (الهدف)', 'عدد السطور', 'إجمالي المدين', 'إجمالي الدائن', 'الصافي']];
    Object.keys(ag0).sort().forEach(k => mt.push([k, ag0[k].name || '', ag0[k].n, r2(ag0[k].d), r2(ag0[k].c), r2(ag0[k].d - ag0[k].c)])); mt.push(['الإجمالي (' + nE + ' قيد)', '', nL, r2(tD), r2(tC), r2(tD - tC)]);
    return { rows, ex, mt, nE, nL, tD: r2(tD), tC: r2(tC), missing };
  }
  function csv(P) { const rows = [['رقم القيد', 'التاريخ', 'البيان', 'كود الحساب (الهدف)', 'اسم الحساب', 'مدين', 'دائن']]; const map = {}, okEk = {}, tnm = {}; P.B.accts.forEach(a => { map[a.code] = a; }); P.ready.forEach(x => { okEk[x.ek] = x; }); (P.B.T0 && P.B.T0.list || []).forEach(t => { tnm[String(t.code)] = t.name; });
    P.B.L.forEach(l => { if (!P.B.inP(l.date) || !okEk[l.ek]) return; const a = map[l.code]; if (!a || a.sel === 'SKIP' || a.sel === 'NEW') return; const d = r2(+l.dr || 0), c = r2(+l.cr || 0); if (!d && !c) return; rows.push([l.no, l.date, l.ds || '', String(a.sel), tnm[String(a.sel)] || a.name, d || '', c || '']); });
    P.ready.forEach(x => { if (!x.rnd) return; rows.push([x.no, x.date, 'تسوية فرق تقريب', String(x.rnd.acct), tnm[String(x.rnd.acct)] || '', x.rnd.side === 'dr' ? x.rnd.amt : '', x.rnd.side === 'cr' ? x.rnd.amt : '']); });
    return rows.map(r => r.map(csvq).join(',')).join('\r\n'); }
  const nz = v => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '').replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632))); return isNaN(x) ? 0 : x; };
  // read a Qoyod trial balance file (any loaded file with code + debit/credit or balance) -> {code: net debit}
  function readTb() {
    const ds = (H().S.ds || [])[Q.tbf]; if (!ds || !ds.rows) return null; const hi = re => ds.headers.findIndex(h => re.test(String(h).trim()));
    const ic = hi(/كود|code|رقم الحساب/i), idr = hi(/^(مدين|debit|دائن؟)$|مدين|debit/i), icr = hi(/دائن|credit/i), ib = hi(/رصيد|balance|الصافي/i); if (ic < 0 || (idr < 0 && ib < 0)) return { err: T('ما لقيتش عمود الكود أو المدين/الدائن في الملف.', 'Columns not found.') };
    const o = {}; ds.rows.forEach(r => { const c = String(r[ic] == null ? '' : r[ic]).trim().replace(/\.0+$/, ''); if (!c) return; o[c] = (o[c] || 0) + (idr >= 0 && icr >= 0 ? nz(r[idr]) - nz(r[icr]) : nz(r[ib])); }); return { net: o };
  }
  // optional AI suggestions: OFF by default; nothing is sent from this page. The tool only prepares a names/types-only request and reads the answer you paste back.
  function aiPrompt(B) {
    const tl = (B.T0 && B.T0.list) || []; const src = B.accts.map(a => a.code + ' | ' + a.name + ' | ' + a.cls + (Q.aiNum ? ' | Dr ' + a.dr + ' | Cr ' + a.cr : '')).join('\n'); const tg = tl.map(t => t.code + ' | ' + t.name).join('\n');
    return 'You are an accountant. Map each source account to the best target account using names, account class and Arabic/English variants. Use only a code that exists in the target list, or null if none fits. Answer with JSON only: [{"from":"<source code>","to":"<target code or null>"}]\n\nSOURCE (code | name | class' + (Q.aiNum ? ' | debit | credit' : '') + '):\n' + src + '\n\nTARGET (code | name):\n' + tg;
  }
  function parseAi(txt) { const m = String(txt || '').match(/\[[\s\S]*\]/); if (!m) return null; try { const a = JSON.parse(m[0]); const o = {}; a.forEach(x => { if (x && x.from != null) o[String(x.from).trim()] = (x.to == null || x.to === '' ? null : String(x.to).trim()); }); return o; } catch (e) { return null; } }
  const GB = 'https://generativelanguage.googleapis.com/v1beta';
  async function gPickModel() {
    const r = await fetch(GB + '/models?pageSize=200', { headers: { 'x-goog-api-key': Q.gk } }); if (!r.ok) throw new Error('models HTTP ' + r.status);
    const j = await r.json(), ms = (j.models || []).filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0).map(m => String(m.name).replace(/^models\//, ''));
    const fl = ms.filter(n => /^gemini-[\d.]+-flash$/.test(n)).sort((a, b) => parseFloat(b.split('-')[1]) - parseFloat(a.split('-')[1]));
    return fl[0] || ms.filter(n => /flash/.test(n) && !/lite|image|tts|live|thinking/.test(n))[0] || ms[0] || '';
  }
  async function runAI() {
    if (Q.gBusy) return; const B = window.__MIGB(); if (!B || !B.T0 || !B.T0.list) { Q.aiMsg = T('اختار دليل الهدف (اسحب حسابات قيود) الأول.', 'Choose the target chart first.'); window.__render(); return; }
    if (!Q.gk) { Q.aiMsg = T('الصق مفتاح Gemini الأول.', 'Enter the Gemini key.'); window.__render(); return; }
    Q.gBusy = true; Q.aiMsg = T('بشغّل الذكاء الاصطناعي...', 'Running...'); window.__render();
    try {
      Q.gModel = await gPickModel(); if (!Q.gModel) throw new Error('no model');
      const tg = B.T0.list.map(t => t.code + ' | ' + t.name).join('\n'), sug = {}; const A = B.accts.filter(a => a.sel !== 'SKIP'); let done = 0;
      for (let i = 0; i < A.length; i += 50) {
        const part = A.slice(i, i + 50), src = part.map(a => a.code + ' | ' + a.name + ' | ' + a.cls + (Q.aiNum ? ' | Dr ' + a.dr + ' | Cr ' + a.cr : '')).join('\n');
        const txt = 'You are an accountant. Map each source account to the best target account using names, account class and Arabic/English variants. Use only a code that exists in the target list, or null if none fits. Answer with JSON only: [{"from":"<source code>","to":"<target code or null>"}]\n\nSOURCE (code | name | class' + (Q.aiNum ? ' | debit | credit' : '') + '):\n' + src + '\n\nTARGET (code | name):\n' + tg;
        const r = await fetch(GB + '/models/' + Q.gModel + ':generateContent', { method: 'POST', headers: { 'x-goog-api-key': Q.gk, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: txt }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }) });
        if (!r.ok) { throw new Error('HTTP ' + r.status + (r.status === 429 ? ' (حد الاستخدام المجاني، جرّب بعد دقيقة)' : '')); }
        const j = await r.json(), tx = (((j.candidates || [])[0] || {}).content || {}).parts; const o = parseAi((tx || []).map(p => p.text || '').join('')); if (!o) throw new Error('رد غير مقروء'); Object.keys(o).forEach(k => { sug[k] = o[k]; }); done += part.length;
        if (i + 50 < A.length) await new Promise(r => setTimeout(r, 4500));
      }
      Q.sug = sug; Q.aiMsg = T('الذكاء (' + Q.gModel + ') قرا ' + done + ' حساب وقدّم ' + Object.keys(sug).length + ' اقتراح.', 'AI processed accounts.');
    } catch (e) { Q.aiMsg = T('فشل تشغيل الذكاء الاصطناعي: ' + e.message + '. (لو المتصفح منع الاتصال أو المفتاح غلط هتظهر هنا.)', 'AI failed: ' + e.message); }
    Q.gBusy = false; window.__render();
  }
  function finalCsv(B) { const tl = {}; (B.T0 && B.T0.list || []).forEach(t => { tl[t.code] = t.name; }); const rows = [['كود دفترة', 'اسم دفترة', 'الربط بالقواعد', 'اقتراح الذكاء', 'الحالة']]; B.accts.forEach(a => { if (a.sel === 'SKIP') return; const ru = a.sel === 'NEW' ? '' : a.sel, ai = Q.sug[a.code] || ''; const st = !ru && !ai ? 'بدون مقابل' : !Object.prototype.hasOwnProperty.call(Q.sug, a.code) ? 'قواعد فقط' : ai && !tl[ai] ? 'كود الذكاء مش موجود' : ai === ru ? 'اتفاق' : 'اختلاف'; rows.push([a.code, a.name, ru ? ru + ' ' + (tl[ru] || '') : '', ai ? ai + ' ' + (tl[ai] || '') : '', st]); }); rows.push([], ['إعداد: أحمد المغازي ومحمد اللواتي']); if (window.__RHCO && __RHCO.name && __RHCO.name()) rows.push(['الشركة: ' + __RHCO.name()]); return rows.map(r => r.map(csvq).join(',')).join('\r\n'); }
  function aiBox(B) {
    if (!Q.gk && window.__AIGEM) Q.gk = window.__AIGEM() || '';
    let h = '<div style="margin-top:10px;border:1px solid #cbd5e1;border-radius:8px;padding:8px"><label><input type="checkbox" id="qy-ai"' + (Q.ai ? ' checked' : '') + '> <b>' + T('اقتراحات الذكاء الاصطناعي للربط (مقفول افتراضيًا)', 'AI mapping suggestions (off by default)') + '</b></label>';
    if (!Q.ai) return h + '</div>';
    const tl = (B.T0 && B.T0.list) || []; const tcode = {}; tl.forEach(t => { tcode[t.code] = t.name; });
    h += box(T('الأداة نفسها ما بتبعتش حاجة لأي موقع. بتجهّز طلب وإنت اللي تنسخه وتلصقه عند الذكاء الاصطناعي اللي تختاره، وبعدين تلصق الرد (JSON) هنا. مطابقة الميزان بتتم محليًا. الافتراضي: كود واسم ونوع الحساب بس.', 'The tool sends nothing. It prepares a request you copy to your chosen AI, then paste the JSON answer back. Default: names/types only.'), '#eff6ff') + '<label style="display:block;margin:6px 0"><input type="checkbox" id="qy-ain"' + (Q.aiNum ? ' checked' : '') + '> ' + T('ضمّن الأرقام (المدين والدائن لكل حساب) في الطلب. تنبيه: لما تفعّلها، الأرقام دي هتروح للمزوّد اللي إنت تلصق عنده الطلب.', 'Include debit/credit numbers in the request. When ON, those numbers go to whichever AI provider you paste the request into.') + '</label>';
    h += '<div style="border:1px solid #93c5fd;border-radius:8px;padding:8px;margin:6px 0"><b>' + T('تشغيل تلقائي بـ Google Gemini (مجاني)', 'Automatic run with Google Gemini (free)') + '</b><br><small style="color:#0b6e4f">' + T('المفتاح بيتاخد تلقائي من شريط 🔑 اللي فوق لو مدخل هناك.', 'The key is taken from the 🔑 bar above if set there.') + '</small><br><label>' + T('مفتاح Gemini API', 'Gemini API key') + ' <input type="password" id="qy-gk" autocomplete="off" style="min-width:260px" value="' + esc(Q.gk) + '"></label> <label><input type="checkbox" id="qy-gks"' + (Q.gks ? ' checked' : '') + '> ' + T('احفظ المفتاح في المتصفح ده', 'remember in this browser') + '</label><div style="font-size:12px;color:#9a3412;line-height:1.8">' + T('تنبيه: لما تضغط التشغيل، بيانات الربط (أسماء الحسابات وأنواعها' + (Q.aiNum ? ' وأرقامها' : '') + ') بتتبعت لشركة جوجل. جوجل بتذكر إن محتوى الطبقة المجانية ممكن يُستخدم لتحسين منتجاتها. المفتاح بيتحفظ في متصفحك بس.', 'Data goes to Google when you press run. Free tier content may be used by Google.') + '</div><button class="btn primary" id="qy-run"' + (Q.gBusy ? ' disabled' : '') + '>' + T('▶ شغّل القواعد + الذكاء الاصطناعي', 'Run rules + AI') + '</button> <button class="btn" id="qy-bulk">' + T('طبّق كل اقتراحات الذكاء المختلفة', 'Apply all differing AI suggestions') + '</button> <button class="btn" id="qy-rep">' + T('⬇ تقرير الربط النهائي (CSV)', 'Final mapping report') + '</button></div>';
    h += '<div class="row" style="gap:8px"><button class="btn" id="qy-aip">' + T('اعرض الطلب (أسماء وأنواع بس)', 'Show request') + '</button></div>';
    if (Q.aiTxt) h += '<textarea readonly rows="6" style="width:100%;direction:ltr;font-size:11px">' + esc(Q.aiTxt) + '</textarea>';
    h += '<textarea id="qy-air" rows="4" style="width:100%;direction:ltr;font-size:11px" placeholder="[{&quot;from&quot;:&quot;1101&quot;,&quot;to&quot;:&quot;1101&quot;}]"></textarea><button class="btn" id="qy-aia">' + T('طبّق المقارنة', 'Compare') + '</button>';
    if (Q.aiMsg) h += box(esc(Q.aiMsg), '#f1f5f9');
    const ks = Object.keys(Q.sug);
    if (ks.length) {
      const rows = B.accts.filter(a => a.sel !== 'SKIP' && Object.prototype.hasOwnProperty.call(Q.sug, a.code)).map(a => { const ai = Q.sug[a.code], ru = a.sel === 'NEW' ? null : a.sel; const bad = ai && !tcode[ai]; const st = bad ? 'invalid' : (ai || null) === (ru || null) ? 'agree' : 'diff'; return { a, ai, ru, st }; });
      const ag = rows.filter(x => x.st === 'agree').length, df = rows.filter(x => x.st === 'diff'), iv = rows.filter(x => x.st === 'invalid').length;
      h += box(T('اتفاق القواعد والذكاء: ', 'Agree: ') + '<b style="color:#15803d">' + ag + '</b> | ' + T('اختلاف: ', 'differ: ') + '<b style="color:#be123c">' + df.length + '</b> | ' + T('كود غير موجود في الهدف: ', 'invalid code: ') + iv, df.length ? '#fff3e0' : '#e6f4ea');
      h += '<div style="max-height:300px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th style="text-align:start">' + T('حساب دفترة', 'Daftra') + '</th><th style="text-align:start">' + T('القواعد', 'Rules') + '</th><th style="text-align:start">' + T('الذكاء', 'AI') + '</th><th></th></tr>' + rows.filter(x => x.st !== 'agree').slice(0, 300).map(x => '<tr style="border-top:1px solid #e5e7eb"><td>' + esc(x.a.code + ' - ' + x.a.name) + '</td><td>' + esc(x.ru ? x.ru + ' ' + (tcode[x.ru] || '') : T('بدون', 'none')) + '</td><td>' + esc(x.ai ? x.ai + ' ' + (tcode[x.ai] || T('(غير موجود)', '(missing)')) : T('بدون', 'none')) + '</td><td>' + (x.st === 'diff' && x.ai ? '<button class="btn" data-ai="' + esc(x.a.code) + '">' + T('خد الذكاء', 'Use AI') + '</button>' : '') + '</td></tr>').join('') + '</table></div>';
    }
    return h + '</div>';
  }
  function mapReview(P) {
    const B = P.B, mp = B.accts.filter(a => a.sel !== 'SKIP'), un = mp.filter(a => a.sel === 'NEW' || a.warn);
    const nm = {}; (B.T0 && B.T0.list || []).forEach(t => { nm[t.code] = t.name; });
    let h = '<div style="margin-top:10px"><b>' + T('مراجعة الربط: من دفترة إلى قيود', 'Mapping review: Daftra to Qoyod') + '</b> <span style="font-size:12px;color:#555">' + T('(التعديل من تبويب الترحيل، جدول ربط الحسابات)', '(edit in the migration tab)') + '</span>';
    if (!B.T0 || !B.T0.list) h += box(T('اختار دليل الهدف في تبويب الترحيل (أو اسحب حسابات قيود فوق) علشان الأداة تقترح الربط تلقائيًا بالاسم والتشابه.', 'Choose a target chart first.'), '#fff7ed');
    h += box(T('اتربط: ', 'mapped: ') + '<b>' + (mp.length - un.length) + '</b> | ' + T('محتاج مراجعة/من غير مقابل: ', 'needs review: ') + '<b style="color:#be123c">' + un.length + '</b> | ' + T('مستبعد: ', 'skipped: ') + B.nSkip, un.length ? '#fff3e0' : '#e6f4ea');
    h += '<div style="max-height:300px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th style="text-align:start">' + T('حساب دفترة', 'Daftra') + '</th><th style="text-align:start">' + T('حساب قيود المقابل', 'Qoyod') + '</th><th>' + T('الثقة', 'Conf.') + '</th></tr>' + mp.slice().sort((a, b) => (b.sel === 'NEW' || !!b.warn) - (a.sel === 'NEW' || !!a.warn)).slice(0, 400).map(a => '<tr style="border-top:1px solid #e5e7eb' + (a.sel === 'NEW' || a.warn ? ';background:#fff1f2' : '') + '"><td>' + esc(a.code + ' - ' + a.name) + '</td><td>' + (a.sel === 'NEW' ? '<b style="color:#be123c">' + T('بدون مقابل', 'none') + '</b>' : esc(a.sel + (nm[a.sel] ? ' - ' + nm[a.sel] : '')) + (a.warn ? ' <small>⚠ ' + esc(a.warn) + '</small>' : '')) + '</td><td>' + (a.manual ? T('يدوي', 'manual') : a.conf === 'high' ? T('عالية', 'high') : a.conf === 'mid' ? T('متوسطة', 'mid') : a.conf === 'keep' ? '-' : T('لا', 'none')) + '</td></tr>').join('') + '</table></div>';
    h += aiBox(B);
    h += box(T('مطابقة الميزان محليًا بعد الربط: مدين المصدر ', 'Local tie-out: source Dr ') + fmt(B.sDr) + T(' ← مدين بعد الربط ', ' vs mapped Dr ') + fmt(B.tDr) + ' | ' + T('دائن ', 'Cr ') + fmt(B.sCr) + ' ← ' + fmt(B.tCr) + ' ' + (Math.abs(B.sDr - B.tDr - B.skipDr) < 0.5 && Math.abs(B.sCr - B.tCr - B.skipCr) < 0.5 ? '✅' : '⚠️'), '#f1f5f9');
    // trial balance comparison after mapping
    const C = (H().S.ds || []).map((d, i) => [i, d]).filter(x => x[1] && x[1].headers && x[1].rows && x[1].rows.length);
    h += '<div style="margin-top:8px">' + T('قارن مع ميزان مراجعة قيود (ملف محمّل): ', 'Compare with a Qoyod trial balance file: ') + '<select id="qy-tbf"><option value="-1">—</option>' + C.map(x => '<option value="' + x[0] + '"' + (x[0] === Q.tbf ? ' selected' : '') + '>' + esc(x[1].name || ('ملف ' + (x[0] + 1))) + '</option>').join('') + '</select></div>';
    if (Q.tbf >= 0) {
      const R = readTb(); if (R && R.err) h += box(esc(R.err), '#fee2e2'); else if (R) {
        const src = {}; B.tgl.forEach(t => { src[String(t.code)] = t.net; }); const codes = Array.from(new Set(Object.keys(src).concat(Object.keys(R.net)))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        const df = codes.map(c => ({ c, a: r2(src[c] || 0), b: r2(R.net[c] || 0), d: r2((src[c] || 0) - (R.net[c] || 0)) })).filter(x => Math.abs(x.d) > 0.5);
        h += box(T('بعد الربط: حسابات فيها فرق بين دفترة (مربوط) وميزان قيود: ', 'Accounts differing after mapping: ') + '<b>' + df.length + '</b> ' + T('من ' + codes.length, 'of ' + codes.length) + '<br><small>' + T('الفرق = صافي مدين دفترة المربوط - صافي مدين قيود. ممكن يكون طبيعي لو قيود فيه أرصدة سابقة أو الفترة مختلفة.', 'Diff = mapped Daftra net debit minus Qoyod net debit.') + '</small>', df.length ? '#fff3e0' : '#e6f4ea');
        if (df.length) h += '<div style="max-height:240px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th style="text-align:start">' + T('كود قيود', 'Code') + '</th><th>' + T('دفترة (مربوط)', 'Daftra mapped') + '</th><th>' + T('قيود', 'Qoyod') + '</th><th>' + T('الفرق', 'Diff') + '</th></tr>' + df.slice(0, 300).map(x => '<tr style="border-top:1px solid #e5e7eb"><td>' + esc(x.c + (nm[x.c] ? ' - ' + nm[x.c] : '')) + '</td><td>' + fmt(x.a) + '</td><td>' + fmt(x.b) + '</td><td>' + fmt(x.d) + '</td></tr>').join('') + '</table></div>';
      }
    }
    return h + '</div>';
  }
  window.__QPLAN = plan;
  window.__QAIX = { gk: () => Q.gk, model: async () => { Q.gModel = Q.gModel || await gPickModel(); return Q.gModel; }, GB: GB, parse: parseAi };
  function view() {
    // Company isolation: a Qoyod key/accounts pulled under one company must
    // not carry into another. On switch, drop them (Gemini rh_gk is an AI
    // key, not company data, and stays until cleared in Settings).
    const coNow = (() => { try { const a = window.__RHCO && window.__RHCO.active(); return a ? a.id : '_none'; } catch (e) { return '_none'; } })();
    if (Q.co !== undefined && Q.co !== coNow) { Q.key = ''; Q.acc = null; Q.byCode = {}; Q.log = []; Q.tested = false; }
    Q.co = coNow;
    if (!Q.key && window.__QOYKEY) Q.key = window.__QOYKEY() || '';
    const P = plan(); const okc = document.getElementById('qy-ok') ? 1 : 0;
    let h = '<div class="card"><h3>' + T('إرسال القيود إلى قيود', 'Send journal entries to Qoyod') + '</h3>';
    if (Q.log.length) h += box(Q.log.map(esc).join('<br>'), '#f1f5f9');
    if (!P) return h + box(T('حمّل ملف القيود وافتح تبويب الترحيل وظبّط ربط الحسابات الأول.', 'Load journals and set the account mapping in the migration tab first.'), '#fee2e2') + '</div>';
    h += '<div class="row" style="gap:8px;margin-top:8px"><span id="qy-df-hold">' + T('ملف الاستيراد المباشر لدفترة موقوف لحد مراجعة ربط الحسابات والعملات. التقارير للقراءة فقط.', 'Daftra import file is paused pending account and currency review. Report downloads are read-only.') + '</span> <button class="btn" id="qy-dfm">' + T('تقرير المطابقة بعد الاستيراد (CSV)', 'Post-import match report (CSV)') + '</button> '+ '<button class="btn" id="qy-dfi">' + T('تقرير الفواتير والمدفوعات والعملاء… غير المنقولة (CSV)', 'Other skipped records (CSV)') + '</button> '+ '<button class="btn" id="qy-dfx">' + T('القيود المستبعدة وأسبابها (CSV)', 'Excluded entries (CSV)') + '</button></div>';
    h += '<div style="font-size:13px;line-height:1.9">' + T('قيود في الفترة: ', 'Entries: ') + '<b>' + P.total + '</b> | ' + T('مكتملة الربط: ', 'fully mapped: ') + '<b style="color:#15803d">' + P.ready.length + '</b> | ' + T('مش داخلة في الملف (غير متوازنة أو ناقصها ربط): ', 'not in file: ') + '<b style="color:#be123c">' + P.blocked.length + '</b> | ' + T('إجمالي المدين = الدائن للجاهزة: ', 'ready totals: ') + fmt(P.tDr) + ' / ' + fmt(P.tCr) + '</div>';
    if (P.blocked.length) h += '<details><summary style="cursor:pointer">' + T('القيود اللي مش داخلة في الملف وأسبابها (' + P.blocked.length + ')', 'Blocked entries') + '</summary><div style="max-height:260px;overflow:auto;font-size:12px">' + P.blocked.slice(0, 200).map(b => esc(String(b.no)) + ' | ' + esc(b.date) + ' | ' + b.why.map(esc).join('؛ ')).join('<br>') + '</div></details>';
    if (P.ready.length) h += '<details><summary style="cursor:pointer">' + T('معاينة للمراجعة فقط، مش طلب إرسال لدفترة', 'Review preview only, not a Daftra request') + '</summary><pre dir="ltr" style="font-size:11px;background:#f8fafc;padding:8px;overflow:auto">' + esc(JSON.stringify(P.ready[0].p, null, 2)) + '</pre></details>';
    h += '<details style="margin-top:14px;border:1px solid #cbd5e1;border-radius:8px;padding:8px"><summary style="cursor:pointer;font-weight:700">' + T('اختياري: قسم قيود (Qoyod) - مش مطلوب لترحيل الملفات', 'Optional: Qoyod section - not needed for file-based migration') + '</summary><div style="font-size:12px;color:#444;margin:6px 0">' + T('الإرسال المباشر لقيود موقوف. الرسالة الحمرا «Failed to fetch» أو أي كلام عن قيود هنا ما بيأثرش على ملفات دفترة فوق.', 'Direct Qoyod sending is disabled; nothing here affects the Daftra files above.') + '</div>';
    h += box('<b>' + T('مهم قبل أي إرسال: ', 'Before sending: ') + '</b>' + T('الأداة بترسل بس بعد ما تكتب جملة التأكيد بنفسك. توثيق قيود (apidoc.qoyod.com) ما بيذكرش خيار "مسودة" لقيود اليومية، فالقيد ممكن يتسجل نهائي مباشرة، وما اتأكدتش من ده. جرّب قيد واحد على شركة تجريبية الأول. مفتاح الـ API بيتحفظ في ذاكرة الصفحة بس وبيضيع لما تقفلها.', 'Nothing is sent until you type the confirmation. Qoyod docs do not mention a draft status, so entries may be posted directly (unverified).'), '#fff3e0');
    h += box(T('الإرسال المباشر موقوف، والمتصفح مش مسموح له يتصل بقيود أصلًا (حماية الصفحة). الطريق المعتمد: نزّل «ملف استيراد CSV» تحت، وارفعه في قيود بنفسك من شاشة الاستيراد. تأكد قبلها إن أكواد الهدف في جدول الربط هي نفس أكواد حسابات قيود (ارفع دليل حسابات قيود في تبويب الترحيل علشان الأداة تطابق الأكواد).', 'Direct sending is disabled and the browser is not allowed to reach Qoyod. Download the import CSV and upload it in Qoyod yourself. Upload the Qoyod chart in the migration tab so codes can be checked.'), '#eff6ff');
    h += '<div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="qy-csv">' + T('تنزيل ملف استيراد CSV بصيغة قيود', 'Qoyod-format CSV') + '</button></div>';
    h += mapReview(P);
    const left = P.ready.filter(x => sent().indexOf(x.ek) < 0).length;
    h += '<div id="qy-locked" style="margin-top:10px;border:2px solid #be123c;border-radius:8px;padding:10px;background:#fef2f2"><b>🔒 ' + T('الإرسال المباشر إلى قيود موقوف', 'Direct sending to Qoyod is disabled') + '</b><div style="font-size:13px;line-height:1.9">' + T('قيود مفيهاش بيئة تجريبية: كل الطلبات بتتنفذ على الحسابات الحقيقية، ومفيش في التوثيق قيد مسودة أو إلغاء أو منع تكرار. علشان كده الإرسال مقفول لحد ما نتأكد من الشركة الهدف وطريقة آمنة. استخدم «تنزيل JSON» و«تنزيل CSV» والمعاينة، ورفع الملف يدويًا في قيود.', 'Qoyod has no sandbox; requests hit live books, with no documented draft, delete or duplicate protection. Sending is locked. Use the JSON/CSV downloads and import manually.') + '</div></div>';
    h += '</details>';
    return h + '</div>';
  }
  function bind() {
    const $ = id => document.getElementById(id), rr = () => { if (window.__render) window.__render(); };
    if ($('qy-ai')) $('qy-ai').onchange = e => { Q.ai = e.target.checked; rr(); };
    if ($('qy-ain')) $('qy-ain').onchange = e => { Q.aiNum = e.target.checked; Q.aiTxt = ''; rr(); };
    if ($('qy-gk')) $('qy-gk').onchange = e => { Q.gk = e.target.value.trim(); try { if (Q.gk && Q.gks) localStorage.setItem('rh_gk', Q.gk); else localStorage.removeItem('rh_gk'); } catch (er) { } };
    if ($('qy-gks')) $('qy-gks').onchange = e => { Q.gks = e.target.checked; try { if (Q.gks && Q.gk) localStorage.setItem('rh_gk', Q.gk); else localStorage.removeItem('rh_gk'); } catch (er) { } };
    if ($('qy-run')) $('qy-run').onclick = () => { Q.gk = ($('qy-gk').value || '').trim(); runAI(); };
    if ($('qy-bulk')) $('qy-bulk').onclick = () => { const B = window.__MIGB(); if (!B) return; const tl = {}; (B.T0 && B.T0.list || []).forEach(t => { tl[t.code] = 1; }); let n = 0; B.accts.forEach(a => { const ai = Q.sug[a.code]; if (ai && tl[ai] && ai !== (a.sel === 'NEW' ? null : a.sel) && a.sel !== 'SKIP') { window.__MIG.ov[a.code] = ai; n++; } }); Q.aiMsg = T('اتطبّق ' + n + ' اقتراح للذكاء.', n + ' applied.'); rr(); };
    if ($('qy-rep')) $('qy-rep').onclick = () => { const B = window.__MIGB(); if (B) dl('mapping-report.csv', finalCsv(B), 'text/csv'); };
    if ($('qy-aip')) $('qy-aip').onclick = () => { const B = window.__MIGB(); if (B) { Q.aiTxt = aiPrompt(B); rr(); } };
    if ($('qy-aia')) $('qy-aia').onclick = () => { const o = parseAi($('qy-air').value); if (!o) { Q.aiMsg = T('ما قدرتش أقرا الرد. لازم يكون JSON فيه from و to.', 'Could not parse JSON.'); } else { Q.sug = o; Q.aiMsg = T('اتقرا ' + Object.keys(o).length + ' اقتراح.', Object.keys(o).length + ' suggestions read.'); } rr(); };
    document.querySelectorAll('[data-ai]').forEach(b => b.onclick = () => { const c = b.dataset.ai; if (Q.sug[c]) window.__MIG.ov[c] = Q.sug[c]; rr(); });
    if ($('qy-tbf')) $('qy-tbf').onchange = e => { Q.tbf = +e.target.value; rr(); };
    if ($('qy-key')) $('qy-key').onchange = e => { Q.key = e.target.value.trim(); };
    if ($('qy-acc')) $('qy-acc').onclick = async () => { Q.key = ($('qy-key').value || '').trim(); if (!Q.key) { Q.log = [T('اكتب مفتاح الـ API الأول.', 'Enter the API key.')]; rr(); return; } Q.log = [T('بقرأ حسابات قيود...', 'Reading...')]; rr(); await pullAccounts(); rr(); };
    if ($('qy-ok')) $('qy-ok').oninput = e => { const v = e.target.value.trim(); const was = Q.ok === 'أوافق'; Q.ok = v; if ((v === 'أوافق') !== was) { rr(); const n = $('qy-ok'); if (n) { n.focus(); n.setSelectionRange(v.length, v.length); } } };
    if ($('qy-json')) $('qy-json').onclick = () => { const P = plan(); if (P) dl('journal-entries-dryrun.json', JSON.stringify(P.ready.map(x => x.p), null, 1), 'application/json'); };
    if ($('qy-dfx')) $('qy-dfx').onclick = () => { const P = plan(); if (!P) return; const F = daftraFile(P); dl('excluded-entries.csv', F.ex.map(r => r.map(csvq).join(',')).join('\r\n'), 'text/csv'); };
    if ($('qy-dfi')) $('qy-dfi').onclick = () => { const A = window.__MIGX && window.__MIGX.all ? window.__MIGX.all() : {}; const nm = { customers: 'عملاء', suppliers: 'موردين', items: 'أصناف', invoices: 'فواتير', payments: 'مدفوعات', treasuries: 'خزائن' }; const rows = [['النوع', 'الملف', 'رقم السطر في الملف', 'الرقم / المعرف', 'المشكلة', 'تفاصيل السجل']]; let n = 0; Object.keys(nm).forEach(k => { const R = A[k]; if (!R || !R.iss) return; const byR = {}; R.rows.forEach(r => { byR[r._r] = r; }); R.iss.forEach(x => { const r = byR[x[0]] || {}; const det = Object.keys(r).filter(q => q !== '_r' && r[q] !== '' && r[q] != null).map(q => q + '=' + r[q]).join(' ; '); rows.push([nm[k], R.file, x[0], r.no || r.code || r.id || '', x[1], det]); n++; }); }); rows.push(['الإجمالي', '', '', '', n + ' سجل ما اتنقلش - يتسجل يدوي', '']); dl('skipped-records.csv', rows.map(r => r.map(csvq).join(',')).join('\r\n'), 'text/csv'); };
    if ($('qy-dfm')) $('qy-dfm').onclick = () => { const P = plan(); if (!P) return; const F = daftraFile(P); dl('post-import-match.csv', F.mt.map(r => r.map(csvq).join(',')).join('\r\n'), 'text/csv'); };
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
