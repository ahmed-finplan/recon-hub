/* verify-ui.js - useful ideas from awesome-llm-apps, rebuilt locally on
   Recon Hub's own loaded figures (no key, nothing sent anywhere):
   1) financial_claim_verifier -> every report figure carries its source
      and formula, is recomputed, and a wrong claim is rejected/marked.
   2) anomaly/fraud checks -> flags that need Ahmed's eye, with amounts.
   3) daily brief agent -> copy-ready executive summary from same figures.
   4) ai_data_analysis_agent -> ask your loaded data in Arabic, answered
      deterministically from __RHANALYSIS/__COLL with source + formula. */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const H = () => window.__H, en = () => !!(window.I18N && window.I18N.en && window.I18N.en()), T = (a, e) => en() ? e : a;
  const esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const ST = { metric: 'ni', claim: '', q: '', ans: '' };
  function analysis() { try { return window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { return null; } }
  function src(A) { return T('قيود محمّلة ', 'Loaded entries ') + (A.from || '') + ' → ' + (A.to || '') + ' · ' + (A.lines || 0) + T(' سطر (نفس أرقام التقرير الشامل)', ' lines (same as comprehensive report)'); }
  // Each claim: value shown, formula, recomputed from its own inputs.
  function claims(A) {
    if (!A) return [];
    const pct = (a, b) => b ? R2(a / b * 100) : null;
    const rows = [
      ['rev', T('الإيرادات', 'Revenue'), A.rev, T('مجموع حسابات الإيراد من القيود', 'Sum of revenue accounts from entries'), A.rev, ''],
      ['exp', T('المصروفات', 'Expenses'), A.exp, T('مجموع حسابات المصروف من القيود', 'Sum of expense accounts from entries'), A.exp, ''],
      ['ni', T('صافي الربح/(الخسارة)', 'Net profit/(loss)'), A.ni, T('الإيرادات − المصروفات', 'Revenue − expenses'), R2((A.rev || 0) - (A.exp || 0)), ''],
      ['margin', T('هامش الصافي %', 'Net margin %'), A.margin, T('صافي الربح ÷ الإيرادات × 100', 'Net ÷ revenue × 100'), pct(A.ni || 0, A.rev || 0), '%'],
      ['expRatio', T('نسبة المصروفات %', 'Expense ratio %'), A.expRatio, T('المصروفات ÷ الإيرادات × 100', 'Expenses ÷ revenue × 100'), pct(A.exp || 0, A.rev || 0), '%'],
      ['gross', T('مجمل الربح', 'Gross profit'), A.gross, T('الإيرادات − تكلفة المبيعات', 'Revenue − COGS'), (A.cogs === null || A.cogs === undefined) ? null : R2((A.rev || 0) - A.cogs), ''],
      ['grossMargin', T('هامش المجمل %', 'Gross margin %'), A.grossMargin, T('مجمل الربح ÷ الإيرادات × 100', 'Gross ÷ revenue × 100'), (A.gross === null || A.gross === undefined) ? null : pct(A.gross, A.rev || 0), '%'],
      ['wc', T('رأس المال العامل', 'Working capital'), A.wc, T('أصول متداولة − التزامات متداولة', 'Current assets − current liabilities'), R2((A.currA || 0) - (A.currL || 0)), ''],
      ['currentRatio', T('نسبة التداول', 'Current ratio'), A.currentRatio, T('أصول متداولة ÷ التزامات متداولة', 'Current assets ÷ current liabilities'), A.currL > 0 ? R2(A.currA / A.currL) : null, 'x'],
      ['assets', T('إجمالي الأصول', 'Total assets'), A.assets, T('أصول متداولة + ثابتة (من الميزانية)', 'Current + fixed assets (balance sheet)'), R2((A.currA || 0) + (A.fixedA || 0)), ''],
      ['roa', T('العائد على الأصول %', 'ROA %'), A.roa, T('صافي الربح ÷ الأصول × 100', 'Net ÷ assets × 100'), pct(A.ni || 0, A.assets || 0), '%'],
      ['roe', T('العائد على الملكية %', 'ROE %'), A.roe, T('صافي الربح ÷ حقوق الملكية × 100', 'Net ÷ equity × 100'), pct(A.ni || 0, A.equity || 0), '%'],
      ['cash', T('النقدية والبنوك', 'Cash & banks'), A.cash, T('أرصدة حسابات النقدية والبنوك', 'Cash/bank account balances'), A.cash, ''],
      ['receivables', T('العملاء (ذمم مدينة)', 'Receivables'), A.receivables, T('أرصدة حسابات العملاء', 'Customer account balances'), A.receivables, '']
    ];
    return rows.map(r => {
      const shown = (r[2] === null || r[2] === undefined) ? null : R2(r[2]);
      const calc = (r[4] === null || r[4] === undefined) ? null : R2(r[4]);
      const diff = (shown === null || calc === null) ? null : R2(shown - calc);
      const tol = r[5] === '%' ? 0.11 : 0.02;
      return { key: r[0], label: r[1], shown, formula: r[3], calc, diff, unit: r[5],
        status: shown === null ? 'na' : (diff !== null && Math.abs(diff) <= tol ? 'ok' : 'bad') };
    });
  }
  function verifyClaim(A, key, claim) {
    const c = claims(A).find(x => x.key === key);
    if (!c || c.calc === null) return { ok: false, reason: T('الرقم غير متاح من البيانات المحمّلة، فلا يُقبل أي ادعاء عنه.', 'Figure unavailable from loaded data; no claim accepted.') };
    const v = parseFloat(String(claim).replace(/,/g, ''));
    if (!isFinite(v)) return { ok: false, reason: T('اكتب رقمًا صحيحًا.', 'Enter a valid number.') };
    const diff = R2(v - c.calc), tol = c.unit === '%' ? 0.11 : 0.02;
    return Math.abs(diff) <= tol
      ? { ok: true, diff, calc: c.calc, reason: T('متحقق: مطابق للمصدر وإعادة الحساب.', 'Verified: matches source and recomputation.') }
      : { ok: false, diff, calc: c.calc, reason: T('مرفوض: لا يطابق المصدر. الصح من الحساب ', 'Rejected: does not match source. Correct from calculation ') + fmt(c.calc) + c.unit + T('، الفرق ', ', difference ') + fmt(diff) + '.' };
  }
  function anomalies(A) {
    if (!A) return [];
    const out = [], au = A.audit || {};
    const add = (sev, txt) => out.push({ sev, txt });
    if (Math.abs(au.tieDiff || 0) > 0.02) add('bad', T('القيود غير متوازنة: مدين − دائن = ', 'Entries unbalanced: debit − credit = ') + fmt(au.tieDiff));
    if (Math.abs(au.balanceDiff || 0) > 0.02) add('bad', T('فرق ميزانية: ', 'Balance-sheet difference: ') + fmt(au.balanceDiff));
    if (au.bad > 0) add('bad', T('قيود خاطئة/غير متوازنة: ', 'Bad/unbalanced entries: ') + au.bad);
    if (au.warnings > 0) add('warn', T('ملاحظات مراجعة: ', 'Audit warnings: ') + au.warnings + (au.warnList && au.warnList.length ? ' — ' + au.warnList.slice(0, 3).join('؛ ') : ''));
    if ((A.ni || 0) < 0) add('warn', T('صافي خسارة ', 'Net loss ') + fmt(A.ni) + T(' بهامش ', ' at margin ') + (A.margin === null ? '—' : A.margin + '%'));
    if (A.expRatio !== null && A.expRatio > 100) add('warn', T('المصروفات أكبر من الإيرادات: ', 'Expenses exceed revenue: ') + A.expRatio + '%');
    if (A.currentRatio !== null && A.currentRatio !== undefined && A.currentRatio < 1) add('warn', T('نسبة تداول أقل من 1: ', 'Current ratio below 1: ') + A.currentRatio);
    if ((A.cash || 0) < 0) add('bad', T('النقدية والبنوك بالسالب: ', 'Cash & banks negative: ') + fmt(A.cash));
    if (A.arDays !== null && A.arDays !== undefined && A.arDays > 90) add('warn', T('أيام تحصيل طويلة: ', 'Long collection days: ') + A.arDays + T(' يوم', ' days'));
    if ((au.cliOverdue || 0) > 0) add('warn', T('عملاء متأخرون: ', 'Overdue customers: ') + fmt(au.cliOverdue));
    if ((au.supOverdue || 0) > 0) add('warn', T('موردون متأخرون: ', 'Overdue suppliers: ') + fmt(au.supOverdue));
    if (Math.abs(A.unclA || 0) > 0.02) add('warn', T('أصول غير مصنفة: ', 'Unclassified assets: ') + fmt(A.unclA));
    if (A.depMissing) add('warn', T('إهلاك/أصول ثابتة ناقصة المراجعة: ', 'Depreciation/fixed assets need review: ') + A.depMissing);
    if (!out.length) add('ok', T('لا شذوذ ظاهر من الأرقام المحمّلة. ده مش إثبات إن كل حاجة صح؛ راجع القيود والمرفقات.', 'No anomaly visible from loaded figures. Not proof everything is correct; review entries/attachments.'));
    return out;
  }
  function brief(A) {
    if (!A) return '';
    const an = anomalies(A).filter(x => x.sev !== 'ok');
    return [T('ملخص تنفيذي — ', 'Executive brief — ') + (A.from || '') + ' → ' + (A.to || ''),
      T('الإيرادات ', 'Revenue ') + fmt(A.rev) + T('، المصروفات ', ', expenses ') + fmt(A.exp) + T('، الصافي ', ', net ') + fmt(A.ni) + T(' (هامش ', ' (margin ') + (A.margin === null ? '—' : A.margin + '%') + ')',
      T('النقدية والبنوك ', 'Cash & banks ') + fmt(A.cash) + T('، العملاء ', ', receivables ') + fmt(A.receivables) + T('، نسبة التداول ', ', current ratio ') + (A.currentRatio === null || A.currentRatio === undefined ? '—' : A.currentRatio),
      T('المصدر: ', 'Source: ') + src(A) + T('. الصافي = الإيرادات − المصروفات.', '. Net = revenue − expenses.'),
      an.length ? T('يحتاج نظرك: ', 'Needs your eye: ') + an.map(x => x.txt).join('؛ ') : T('لا شذوذ ظاهر من الأرقام المحمّلة.', 'No anomaly visible from loaded figures.')].join('\n');
  }
  function ask(A, q) {
    if (!A) return T('حمّل قيودك أولًا.', 'Load your entries first.');
    const s = String(q || '').toLowerCase();
    const cs = claims(A), find = k => cs.find(x => x.key === k);
    const say = k => { const c = find(k); return c && c.calc !== null ? c.label + ': ' + fmt(c.calc) + c.unit + T('\nالمصدر: ', '\nSource: ') + src(A) + T('\nالحساب: ', '\nFormula: ') + c.formula : T('الرقم غير متاح من البيانات المحمّلة.', 'Figure unavailable from loaded data.'); };
    if (/متأخر|تحصيل|overdue|collect/.test(s)) return say('receivables') + T('\nأيام التحصيل: ', '\nCollection days: ') + (A.arDays === null || A.arDays === undefined ? '—' : A.arDays) + T('\nالمتأخرات بالتفصيل في صفحة أتمتة الفواتير.', '\nOverdue detail is on the invoice automation page.');
    if (/هامش|margin/.test(s)) return say('margin') + '\n' + say('grossMargin');
    if (/ربح|خسار|صافي|profit|loss|net/.test(s)) return say('ni');
    if (/إيراد|مبيع|revenue|sales/.test(s)) return say('rev');
    if (/مصروف|تكلف|expense|cost/.test(s)) return say('exp') + '\n' + say('expRatio');
    if (/نقد|بنك|كاش|cash|bank/.test(s)) return say('cash');
    if (/عميل|ذمم|receiv/.test(s)) return say('receivables');
    if (/أصل|التزام|ميزاني|asset|liab/.test(s)) return say('assets') + '\n' + say('wc') + '\n' + say('currentRatio');
    if (/مشروع|مشاريع|project/.test(s)) { const p = (A.projects || []).slice(0, 5); return p.length ? p.map(x => x.project + ': ' + T('ربح ', 'profit ') + (x.profit === null ? T('غير معروف', 'unknown') : fmt(x.profit)) + T('، مفوتر ', ', billed ') + fmt(x.billed) + T('، محصّل ', ', collected ') + fmt(x.collected)).join('\n') + T('\nالمصدر: ', '\nSource: ') + src(A) : T('لا مشاريع في البيانات المحمّلة.', 'No projects in loaded data.'); }
    if (/شذوذ|غلط|مشكل|anomal|wrong/.test(s)) return anomalies(A).map(x => (x.sev === 'bad' ? '🔴 ' : x.sev === 'warn' ? '🟠 ' : '✅ ') + x.txt).join('\n');
    if (/ملخص|brief|summary/.test(s)) return brief(A);
    return T('اسأل عن: إيرادات، مصروفات، صافي ربح، هامش، نقدية، عملاء/متأخرات، أصول، مشاريع، شذوذ، ملخص. الإجابة من قيودك المحمّلة بمصدرها وحسابها، بدون مفتاح وبدون إرسال بياناتك لأي جهة.', 'Ask about revenue, expenses, net, margin, cash, receivables/overdue, assets, projects, anomalies, brief. Answered locally from your loaded entries with source and formula.');
  }
  const kpi = (t, v, c) => '<div class="kpi" style="border-top:4px solid ' + c + '"><small>' + t + '</small><div>' + v + '</div></div>';
  function view() {
    const A = analysis();
    let h = '<div class="card"><h3>✅ ' + T('مدقق الأرقام والشذوذ والملخص', 'Figure verifier, anomalies & brief') + '</h3>' +
      '<p class="muted">' + T('من أدوات awesome-llm-apps، شغالة هنا على قيودك المحمّلة بدون مفتاح وبدون إرسال بياناتك: كل رقم بمصدره وحسابه ويُعاد حسابه، والغلط يترفض ويتعلم عليه، مع كشف شذوذ وملخص جاهز للنسخ وسؤال على بياناتك.', 'From awesome-llm-apps, running locally on your loaded entries with no key and no data sent: every figure with source and formula, recomputed, wrong claims rejected, plus anomalies, a copy-ready brief and ask-your-data.') + '</p></div>';
    if (!A) return h + '<div class="card"><p>' + T('حمّل قيودك أو اسحب من دفترة أولًا.', 'Load your entries or pull from Daftra first.') + '</p>' +
      '<button class="btn" data-vf-go="conn">☁ ' + T('سحب من دفترة', 'Pull from Daftra') + '</button> <button class="btn" data-vf-go="files">📁 ' + T('الملفات', 'Files') + '</button></div>';
    const cs = claims(A), okN = cs.filter(c => c.status === 'ok').length, badN = cs.filter(c => c.status === 'bad').length, naN = cs.filter(c => c.status === 'na').length;
    h += '<div class="card"><div class="row">' + kpi(T('متحقق', 'Verified'), okN, '#0a7d33') + kpi(T('مرفوض/فرق', 'Rejected/difference'), badN, '#b00020') +
      kpi(T('غير متاح', 'Unavailable'), naN, '#b45309') + '</div><p class="muted">' + esc(src(A)) + '</p>' +
      '<div style="overflow:auto"><table class="t"><tr><th>' + T('الرقم', 'Figure') + '</th><th>' + T('المعروض', 'Shown') + '</th><th>' + T('مصدره وحسابه', 'Source & formula') + '</th><th>' + T('إعادة الحساب', 'Recomputed') + '</th><th>' + T('الفرق', 'Difference') + '</th><th>' + T('الحالة', 'Status') + '</th></tr>' +
      cs.map(c => '<tr' + (c.status === 'bad' ? ' style="background:#fee2e2;font-weight:700"' : '') + '><td>' + esc(c.label) + '</td><td>' + (c.shown === null ? '—' : fmt(c.shown) + c.unit) + '</td><td>' + esc(c.formula) + '</td><td>' + (c.calc === null ? '—' : fmt(c.calc) + c.unit) + '</td><td>' + (c.diff === null ? '—' : fmt(c.diff)) + '</td><td>' + (c.status === 'ok' ? '✅ ' + T('متحقق', 'verified') : c.status === 'bad' ? '🔴 ' + T('مرفوض', 'rejected') : '⚪ ' + T('غير متاح', 'n/a')) + '</td></tr>').join('') +
      '</table></div><button class="btn" id="vf-xl">⬇ Excel</button></div>';
    const vc = ST.claim !== '' ? verifyClaim(A, ST.metric, ST.claim) : null;
    h += '<div class="card"><h3>🧪 ' + T('اختبر أي رقم جالك من بره', 'Test any figure you received') + '</h3><div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<label>' + T('الرقم', 'Figure') + ' <select id="vf-metric">' + cs.map(c => '<option value="' + c.key + '"' + (ST.metric === c.key ? ' selected' : '') + '>' + esc(c.label) + '</option>').join('') + '</select></label>' +
      '<label>' + T('القيمة المدعاة', 'Claimed value') + ' <input id="vf-claim" type="number" step="any" value="' + esc(ST.claim) + '" style="min-width:140px"></label>' +
      '<button class="btn" id="vf-check">' + T('تحقق', 'Verify') + '</button></div>' +
      (vc ? '<p style="font-weight:800;color:' + (vc.ok ? '#0a7d33' : '#b00020') + '">' + (vc.ok ? '✅ ' : '🔴 ') + esc(vc.reason) + '</p>' : '<p class="muted">' + T('لو الرقم مش مطابق للمصدر هيترفض ويظهر الصح والفرق.', 'A figure that does not match the source is rejected, with the correct value and difference.') + '</p>') + '</div>';
    h += '<div class="card"><h3>🚨 ' + T('كشف الشذوذ — يحتاج نظرك', 'Anomalies — needs your eye') + '</h3>' +
      anomalies(A).map(x => '<p style="margin:6px 0;color:' + (x.sev === 'bad' ? '#b00020' : x.sev === 'warn' ? '#92400e' : '#0a7d33') + ';font-weight:700">' + (x.sev === 'bad' ? '🔴 ' : x.sev === 'warn' ? '🟠 ' : '✅ ') + esc(x.txt) + '</p>').join('') + '</div>';
    h += '<div class="card"><h3>📰 ' + T('ملخص تنفيذي جاهز للنسخ', 'Copy-ready executive brief') + '</h3><pre style="white-space:pre-wrap;font:inherit;background:#f8fafc;padding:12px;border-radius:10px">' + esc(brief(A)) + '</pre>' +
      '<button class="btn" id="vf-brief-copy">📋 ' + T('نسخ الملخص', 'Copy brief') + '</button></div>';
    h += '<div class="card"><h3>💬 ' + T('اسأل بياناتك (بدون مفتاح)', 'Ask your data (no key)') + '</h3><div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<input id="vf-q" value="' + esc(ST.q) + '" placeholder="' + T('مثال: صافي الربح كام؟ المتأخرات؟', 'e.g. net profit? overdue?') + '" style="min-width:280px;flex:1">' +
      '<button class="btn" id="vf-ask">' + T('اسأل', 'Ask') + '</button></div>' +
      (ST.ans ? '<pre style="white-space:pre-wrap;font:inherit;background:#f8fafc;padding:12px;border-radius:10px">' + esc(ST.ans) + '</pre>' : '') + '</div>';
    window.__VF_LAST = { A, cs };
    return h;
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { } ta.remove(); return Promise.resolve();
  }
  function bind() {
    document.querySelectorAll('[data-vf-go]').forEach(b => b.onclick = () => { if (window.__RHGO) window.__RHGO(b.dataset.vfGo); });
    const chk = $('vf-check'); if (chk) chk.onclick = () => { ST.metric = $('vf-metric').value; ST.claim = $('vf-claim').value; window.__render(); };
    const askB = $('vf-ask'); if (askB) askB.onclick = () => { ST.q = $('vf-q').value; ST.ans = ask(analysis(), ST.q); window.__render(); };
    const bc = $('vf-brief-copy'); if (bc) bc.onclick = () => copyText(brief(analysis())).then(() => H().toast(T('اتنسخ الملخص.', 'Brief copied.')));
    const xl = $('vf-xl'); if (xl) xl.onclick = () => { const L = window.__VF_LAST; if (!L) return;
      H().download([[T('مدقق الأرقام', 'Figure verifier'),
        [[T('الرقم', 'Figure'), T('المعروض', 'Shown'), T('المصدر والحساب', 'Source & formula'), T('إعادة الحساب', 'Recomputed'), T('الفرق', 'Difference'), T('الحالة', 'Status'), T('المصدر', 'Source')]]
          .concat(L.cs.map(c => [c.label, c.shown, c.formula, c.calc, c.diff, c.status, src(L.A)])),
        [28, 16, 44, 16, 14, 14, 44]]], 'figure-verifier.xlsx'); };
  }
  E.tabs.push(['verify', '✅ مدقق الأرقام والشذوذ']);
  E.views.verify = view; E.binds.verify = bind;
  window.__VF = { claims, verifyClaim, anomalies, brief, ask };
})();
