/* valuation-ui.js - صفحة التقييم Valuation كاملة: DCF + مضاعفات + تقرير + شرح
   الأرقام الافتراضية من __RHANALYSIS (نفس مصدر التحليل المالي)، وكل افتراض قابل
   للتعديل. لا شيء يُرسل أو يُرحَّل: حساب محلي في المتصفح فقط. */
(function () {
  'use strict';
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  const en = () => !!(window.I18N && I18N.en && I18N.en());
  const T = (a, e) => en() ? e : a;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const fmt = n => (n === null || n === undefined || !isFinite(n)) ? '—' :
    Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const fmt2 = n => (n === null || n === undefined || !isFinite(n)) ? '—' :
    Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const term = (e, a) => '<bdi dir="ltr" style="font-weight:800;color:#14285a">' + e + '</bdi> <span style="color:#b45309;font-weight:900">←</span> <b>' + a + '</b>';
  const arw = '<span style="color:#b45309;font-weight:900"> ← </span>';
  const card = (t, b) => '<div class="card"><h4 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px">' + t + '</h4><div style="line-height:2;font-size:15px">' + b + '</div></div>';
  const acc = (title, body, open) => '<details style="border:1px solid #e3e7f0;border-radius:8px;margin:6px 0;background:#fff"' + (open ? ' open' : '') + '><summary style="cursor:pointer;padding:9px 12px;font-weight:800;color:#14285a">' + title + ' <span style="color:#b45309">▾ اضغط للشرح</span></summary><div style="padding:4px 14px 12px;line-height:2">' + body + '</div></details>';
  const flow = steps => '<div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 12px;margin:8px 0;font-weight:700">' + steps.join(arw) + '</div>';
  const ex = b => '<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px 12px;margin:8px 0"><b>مثال بالأرقام:</b> ' + b + '</div>';
  const warn = b => '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px 12px;margin:8px 0"><b>خد بالك:</b> ' + b + '</div>';
  const tbl = (head, rows) => '<div style="overflow-x:auto;margin:8px 0"><table style="width:100%;border-collapse:collapse;font-size:14px;min-width:640px"><thead><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:7px;text-align:start">' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  const td = (v, bold) => '<td style="padding:7px;border-bottom:1px solid #e3e7f0' + (bold ? ';font-weight:800;background:#f4f6fb' : '') + '">' + v + '</td>';

  function analysis() { try { return window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { return null; } }

  /* ===== DCF calc (pure, testable) =====
     FCF = EBIT×(1−tax) + D&A − Capex − ΔWorkingCapital
     EV  = Σ PV(FCF) + PV(Terminal Value) ; Equity = EV − Net Debt */
  function calc(inp) {
    const years = Math.max(1, Math.min(10, Math.round(inp.years || 5)));
    const wacc = (inp.wacc || 0) / 100, tg = (inp.tg || 0) / 100;
    if (!(wacc > tg)) return { error: 'WACC لازم يكون أكبر من نمو القيمة النهائية، وإلا القيمة النهائية تنفجر لما لا نهاية.' };
    if (!(inp.rev0 > 0)) return { error: 'اكتب إيرادات سنة الأساس أكبر من صفر.' };
    const rows = []; let prevRev = inp.rev0, pvSum = 0;
    const fcfOf = (rev, prev) => {
      const ebit = rev * inp.ebitMargin / 100;
      const nopat = ebit * (1 - inp.tax / 100);
      const da = rev * inp.daPct / 100, capex = rev * inp.capexPct / 100;
      const dwc = (rev - prev) * inp.wcPct / 100;
      return { rev, ebit, nopat, da, capex, dwc, fcf: nopat + da - capex - dwc };
    };
    for (let t = 1; t <= years; t++) {
      const rev = inp.rev0 * Math.pow(1 + inp.growth / 100, t);
      const r = fcfOf(rev, prevRev); prevRev = rev;
      r.t = t; r.df = 1 / Math.pow(1 + wacc, t - (inp.midYear ? 0.5 : 0)); r.pv = r.fcf * r.df;
      pvSum += r.pv; rows.push(r);
    }
    const next = fcfOf(prevRev * (1 + tg), prevRev);
    const tv = next.fcf / (wacc - tg);
    const pvTv = tv / Math.pow(1 + wacc, years - (inp.midYear ? 0.5 : 0));
    const ev = pvSum + pvTv;
    const equity = ev - (inp.netDebt || 0);
    return { rows, pvFcf: R2(pvSum), tv: R2(tv), pvTv: R2(pvTv), ev: R2(ev), equity: R2(equity),
      tvShare: ev ? R2(pvTv / ev * 100) : null,
      perShare: inp.shares > 0 ? R2(equity / inp.shares) : null,
      evSales: inp.rev0 ? R2(ev / inp.rev0) : null,
      evEbit: rows[0] && rows[0].ebit ? R2(ev / rows[0].ebit) : null, years };
  }

  function defaults(A) {
    const d = { rev0: 1000000, growth: 5, ebitMargin: 15, tax: 20, daPct: 3, capexPct: 3, wcPct: 10,
      years: 5, wacc: 12, tg: 2, netDebt: 0, shares: 0, midYear: 0,
      ebitda: 180000, multEbitda: 6, netIncome: 100000, pe: 10, multSales: 1, demo: 1 };
    if (A && A.rev > 0) {
      d.rev0 = R2(A.rev); d.demo = 0;
      if (A.opMargin !== null && A.opMargin !== undefined) d.ebitMargin = R2(A.opMargin);
      d.netDebt = R2((A.longL || 0) - (A.cash || 0));
      d.ebitda = R2(Math.max(0, A.opProfit || 0)); d.netIncome = R2(A.ni || 0);
    }
    try {
      const saved = JSON.parse(localStorage.getItem('rh_valuation_v1') || 'null');
      if (saved && typeof saved === 'object') Object.assign(d, saved, { demo: d.demo });
    } catch (e) {}
    return d;
  }
  let INP = null;
  function save() { try { localStorage.setItem('rh_valuation_v1', JSON.stringify(INP)); } catch (e) {} }

  function reportText(inp, r, A) {
    const L = [];
    L.push('تقرير تقييم — Valuation Report (DCF)');
    L.push('المصدر: ' + (A && A.rev > 0 ? ('قيود محمّلة ' + (A.from || '') + ' → ' + (A.to || '') + ' · ' + (A.lines || 0) + ' سطر، نفس أرقام التحليل المالي') : 'أرقام مثال يدوية (لا توجد بيانات محمّلة)'));
    L.push('');
    L.push('الافتراضات: إيرادات الأساس ' + fmt(inp.rev0) + '، نمو ' + inp.growth + '%، هامش EBIT ' + inp.ebitMargin + '%، ضريبة/زكاة فعّالة ' + inp.tax + '%، إهلاك ' + inp.daPct + '% من الإيرادات، إنفاق رأسمالي ' + inp.capexPct + '%، رأس مال عامل ' + inp.wcPct + '% من تغيّر الإيرادات، فترة توقع ' + r.years + ' سنوات، WACC ' + inp.wacc + '%، نمو نهائي ' + inp.tg + '%' + (inp.midYear ? '، خصم منتصف السنة' : '، خصم نهاية السنة') + '.');
    L.push('');
    L.push('التوقع سنة بسنة (إيرادات / EBIT / تدفق نقدي حر FCF / قيمته الحالية):');
    r.rows.forEach(x => L.push('سنة ' + x.t + ': ' + fmt(x.rev) + ' / ' + fmt(x.ebit) + ' / ' + fmt(x.fcf) + ' / ' + fmt(x.pv)));
    L.push('');
    L.push('القيمة الحالية للتدفقات المتوقعة: ' + fmt(r.pvFcf));
    L.push('القيمة النهائية Terminal Value: ' + fmt(r.tv) + ' — قيمتها الحالية: ' + fmt(r.pvTv) + ' (' + r.tvShare + '% من قيمة المنشأة)');
    L.push('قيمة المنشأة Enterprise Value: ' + fmt(r.ev));
    L.push('ناقص صافي الدين Net Debt: ' + fmt(inp.netDebt) + (inp.netDebt < 0 ? ' (سالب يعني كاش أكثر من الدين، فيُضاف)' : ''));
    L.push('قيمة حقوق الملكية Equity Value: ' + fmt(r.equity));
    if (r.perShare !== null) L.push('قيمة السهم/الحصة: ' + fmt2(r.perShare) + ' (عدد الأسهم/الحصص ' + fmt(inp.shares) + ')');
    L.push('مضاعفات ضمنية: EV/Sales = ' + r.evSales + 'x ، EV/EBIT (سنة 1) = ' + r.evEbit + 'x');
    L.push('');
    L.push('تنبيه: هذا تقدير مبني على الافتراضات أعلاه، ليس رأي تقييم معتمدًا. راجع الافتراضات (النمو، الهامش، WACC، صافي الدين) وقارن بالمضاعفات قبل أي قرار بيع/شراء/دخول شريك.');
    return L.join('\n');
  }

  const FIELDS = [
    ['rev0', 'إيرادات سنة الأساس', 'Revenue ← الإيرادات الحالية اللي هننمو منها'],
    ['growth', 'نمو الإيرادات % سنويًا', 'Growth ← الشركة بتكبر كام كل سنة'],
    ['ebitMargin', 'هامش EBIT %', 'EBIT Margin ← الربح التشغيلي قبل الفوائد والضريبة كنسبة من الإيرادات'],
    ['tax', 'ضريبة/زكاة فعّالة %', 'Tax Rate ← اللي بيتدفع فعلًا على الربح التشغيلي'],
    ['daPct', 'إهلاك واستهلاك % من الإيرادات', 'D&A ← مصروف غير نقدي بيرجع يتضاف للتدفق'],
    ['capexPct', 'إنفاق رأسمالي % من الإيرادات', 'Capex ← شراء أصول عشان الشغل يستمر ويكبر'],
    ['wcPct', 'رأس مال عامل % من تغيّر الإيرادات', 'Working Capital ← كاش بيتحبس في عملاء ومخزون ناقص موردين مع النمو'],
    ['years', 'سنوات التوقع', 'Forecast Period ← غالبًا 5 سنوات'],
    ['wacc', 'معدل الخصم WACC %', 'WACC ← متوسط تكلفة رأس المال، تمن المخاطرة والانتظار'],
    ['tg', 'النمو النهائي %', 'Terminal Growth ← نمو الشركة بعد فترة التوقع للأبد، لازم أقل من WACC'],
    ['netDebt', 'صافي الدين (دين بفائدة − كاش)', 'Net Debt ← سالب يعني كاش أكثر من الدين'],
    ['shares', 'عدد الأسهم/الحصص (اختياري)', 'Shares ← لقيمة السهم الواحد']
  ];

  function view() {
    const A = analysis();
    if (!INP) INP = defaults(A);
    const inp = INP, r = calc(inp);
    let h = '<div class="card" id="val-root"><h3>💎 التقييم Valuation — DCF ومضاعفات وتقرير وشرح</h3>' +
      '<p style="line-height:2">' + (inp.demo
        ? 'مفيش بيانات محمّلة، فالأرقام اللي تحت <b>مثال للفهم</b> — عدّلها أو حمّل بياناتك وهتتعبّى من التحليل المالي.'
        : 'الأرقام الافتراضية من قيودك المحمّلة (' + esc(A.from || '') + ' ← ' + esc(A.to || '') + '، نفس مصدر التحليل المالي)، وكل افتراض تقدر تعدّله. لو الفترة أقل من سنة، كبّر إيرادات الأساس لسنة كاملة بنفسك.') +
      '</p>' + flow(['تدفقات نقدية حرة جاية', 'نخصمها بمعدل WACC', 'قيمة المنشأة EV', 'نطرح صافي الدين', 'قيمة حقوق الملكية']) + '</div>';

    // inputs
    h += '<div class="card"><h4 style="color:#14285a">1) افتراضات DCF — غيّر أي رقم والنتيجة تتحدث</h4>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">' +
      FIELDS.map(f => '<label style="line-height:1.7"><b>' + f[1] + '</b><br><input type="number" step="any" class="val-in" data-k="' + f[0] + '" value="' + esc(inp[f[0]]) + '" style="width:100%"><br><span style="color:#64748b;font-size:13px">' + f[2] + '</span></label>').join('') +
      '<label style="line-height:1.7"><b>خصم منتصف السنة</b><br><input type="checkbox" class="val-in" data-k="midYear" ' + (inp.midYear ? 'checked' : '') + '> Mid-Year ← الكاش بييجي طول السنة مش آخرها</label>' +
      '</div><p class="noprint"><button class="b" data-sc="bear">سيناريو متحفظ</button> <button class="b" data-sc="base">سيناريو أساسي</button> <button class="b" data-sc="bull">سيناريو متفائل</button> ' +
      '<button class="b" id="val-reset">رجوع لأرقام البيانات المحمّلة</button></p></div>';

    if (r.error) {
      h += '<div class="card" style="border:2px solid #b91c1c"><h4>⚠️ مش قادر أحسب</h4><p style="line-height:2">' + esc(r.error) + '</p></div>';
    } else {
      // result bridge
      h += '<div class="card"><h4 style="color:#14285a">2) النتيجة — من التدفقات لقيمة الملكية</h4>' +
        tbl(['البند', 'القيمة', 'يعني إيه'], [
          '<tr>' + td(term('PV of Forecast FCF', 'القيمة الحالية للتدفقات المتوقعة')) + td(fmt(r.pvFcf), 1) + td(r.years + ' سنوات تدفق حر مخصوم بـWACC ' + inp.wacc + '%') + '</tr>',
          '<tr>' + td(term('PV of Terminal Value', 'القيمة الحالية للقيمة النهائية')) + td(fmt(r.pvTv), 1) + td('قيمة كل اللي بعد سنة ' + r.years + '، وهي ' + r.tvShare + '% من قيمة المنشأة' + (r.tvShare > 75 ? ' — <b style="color:#b91c1c">نسبة عالية: النتيجة حساسة جدًا لافتراضات النهاية</b>' : '')) + '</tr>',
          '<tr>' + td(term('Enterprise Value (EV)', 'قيمة المنشأة')) + td(fmt(r.ev), 1) + td('قيمة الشغل نفسه قبل الدين والكاش') + '</tr>',
          '<tr>' + td(term('Less: Net Debt', 'ناقص صافي الدين')) + td(fmt(inp.netDebt)) + td(inp.netDebt < 0 ? 'كاش أكثر من الدين، فبيتزود على القيمة' : 'الدين اللي على المنشأة يخصم من حق الملاك') + '</tr>',
          '<tr>' + td(term('Equity Value', 'قيمة حقوق الملكية')) + td(fmt(r.equity), 1) + td('اللي يستحقه الملاك/البائع في الصفقة' + (r.perShare !== null ? ' — للسهم/الحصة: <b>' + fmt2(r.perShare) + '</b>' : '')) + '</tr>',
          '<tr>' + td('مضاعفات ضمنية للمراجعة') + td('EV/Sales ' + r.evSales + 'x · EV/EBIT ' + r.evEbit + 'x') + td('قارنها بشركات نفس النشاط: لو بعيدة جدًا، افتراضاتك محتاجة مراجعة') + '</tr>'
        ]) + '</div>';
      // projection
      h += '<div class="card"><h4 style="color:#14285a">3) جدول التوقع سنة بسنة</h4>' +
        tbl(['السنة', 'الإيرادات', 'EBIT', 'بعد الضريبة NOPAT', '+ إهلاك', '− Capex', '− Δرأس مال عامل', 'FCF', 'معامل الخصم', 'القيمة الحالية'],
          r.rows.map(x => '<tr>' + td(x.t, 1) + td(fmt(x.rev)) + td(fmt(x.ebit)) + td(fmt(x.nopat)) + td(fmt(x.da)) + td(fmt(x.capex)) + td(fmt(x.dwc)) + td(fmt(x.fcf), 1) + td(fmt2(x.df)) + td(fmt(x.pv), 1) + '</tr>')) +
        '<p style="line-height:2">' + term('Free Cash Flow (FCF)', 'التدفق النقدي الحر') + ' = EBIT×(1−الضريبة) + الإهلاك − الإنفاق الرأسمالي − زيادة رأس المال العامل. ده الكاش اللي الشغل بيولّده للي موّلينه كلهم (ملاك ودائنين) قبل ما يتقسم عليهم.</p></div>';
      // sensitivity
      const wOff = [-2, -1, 0, 1, 2], gOff = [-1, -0.5, 0, 0.5, 1];
      h += '<div class="card"><h4 style="color:#14285a">4) حساسية قيمة حقوق الملكية — WACC × النمو النهائي</h4>' +
        tbl(['WACC \\ نمو نهائي'].concat(gOff.map(g => (inp.tg + g) + '%')),
          wOff.map(w => '<tr>' + td((inp.wacc + w) + '%', 1) + gOff.map(g => {
            const s = calc(Object.assign({}, inp, { wacc: inp.wacc + w, tg: inp.tg + g }));
            const base = w === 0 && g === 0;
            return td(s.error ? '—' : fmt(s.equity), base);
          }).join('') + '</tr>')) +
        '<p style="line-height:2">الخلية الغامقة هي الأساسي. اقرأ الجدول كده: لو المخاطرة أعلى (WACC أكبر) القيمة تنزل، ولو النمو النهائي أعلى القيمة تطلع. التقييم الصح <b>نطاق</b> مش رقم واحد مقدس.</p></div>';
      // report
      h += '<div class="card"><h4 style="color:#14285a">5) تقرير التقييم — جاهز للنسخ والطباعة</h4>' +
        '<pre id="val-report" style="white-space:pre-wrap;line-height:2;font-family:inherit;background:#f8fafc;border:1px solid #e3e7f0;border-radius:8px;padding:12px">' + esc(reportText(inp, r, A)) + '</pre>' +
        '<p class="noprint"><button class="b" id="val-copy">نسخ التقرير</button> <button class="b" id="val-csv">تنزيل Excel/CSV</button> <button class="b" id="val-pdf">طباعة / PDF</button></p></div>';
    }

    // multiples
    const evEbitda = R2((inp.ebitda || 0) * (inp.multEbitda || 0));
    const eqPe = R2((inp.netIncome || 0) * (inp.pe || 0));
    const evSales = R2((inp.rev0 || 0) * (inp.multSales || 0));
    h += '<div class="card"><h4 style="color:#14285a">6) التقييم بالمضاعفات — مراجعة سريعة لرقم DCF</h4>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">' +
      [['ebitda', 'EBITDA (ربح قبل فوائد وضريبة وإهلاك)'], ['multEbitda', 'مضاعف EV/EBITDA ×'], ['netIncome', 'صافي الربح'], ['pe', 'مضاعف P/E ×'], ['multSales', 'مضاعف EV/Sales ×']]
        .map(f => '<label style="line-height:1.7"><b>' + f[1] + '</b><br><input type="number" step="any" class="val-in" data-k="' + f[0] + '" value="' + esc(inp[f[0]]) + '" style="width:100%"></label>').join('') + '</div>' +
      tbl(['الطريقة', 'الحساب', 'القيمة', 'ملحوظة'], [
        '<tr>' + td(term('EV/EBITDA', 'قيمة المنشأة ÷ الربح قبل الإهلاك')) + td(fmt(inp.ebitda) + ' × ' + inp.multEbitda) + td('EV = ' + fmt(evEbitda), 1) + td('حقوق الملكية = EV − صافي الدين = ' + fmt(evEbitda - inp.netDebt)) + '</tr>',
        '<tr>' + td(term('P/E', 'السعر ÷ الربحية')) + td(fmt(inp.netIncome) + ' × ' + inp.pe) + td('حقوق ملكية = ' + fmt(eqPe), 1) + td('على صافي الربح، فالناتج للملاك مباشرة من غير طرح دين') + '</tr>',
        '<tr>' + td(term('EV/Sales', 'قيمة المنشأة ÷ الإيرادات')) + td(fmt(inp.rev0) + ' × ' + inp.multSales) + td('EV = ' + fmt(evSales), 1) + td('حقوق الملكية = ' + fmt(evSales - inp.netDebt) + ' — ينفع لو الربح سالب/متقلب') + '</tr>'
      ]) +
      '<p style="line-height:2">المضاعف الصح بييجي من شركات شبهك (نفس النشاط والحجم والنمو والمخاطرة)، مش من رقم عام. لو DCF والمضاعفات قريبين، ثقتك تزيد؛ لو بعيدين، دور على الافتراض الغلط.</p></div>';

    // explanation
    h += card('7) شرح Valuation كامل — اضغط على أي بند يفتح شرحه تحته',
      acc(term('Valuation', 'التقييم') + ' يعني إيه وليه؟', 'التقييم تقدير لقيمة شركة النهاردة عشان قرار: بيع، شراء، دخول شريك، خروج شريك، تمويل، أو نزاع. القيمة مش رقم في الميزانية؛ الميزانية بتقول اتكلفنا كام تاريخيًا، والتقييم بيقول الشغل ده يسوى كام للي هيشتريه على أساس الكاش اللي هيولّده والمخاطرة. عشان كده نفس الشركة ممكن تتقيم بأرقام مختلفة بافتراضات مختلفة، والشغل الصح يبين الافتراضات والنطاق.', true) +
      acc(term('Enterprise Value vs Equity Value', 'قيمة المنشأة مقابل قيمة حقوق الملكية'),
        flow(['قيمة المنشأة EV: الشغل كله', 'نطرح الدين ونضيف الكاش', 'قيمة حقوق الملكية: حق الملاك']) +
        'زي ما تشتري عربية عليها قسط وفيها بنزين: قيمة العربية حاجة، واللي تدفعه لصاحبها = قيمتها − القسط اللي هتتحمله. الخلط بين الاتنين أكبر غلطة في الصفقات.', true) +
      acc(term('DCF — Discounted Cash Flow', 'التدفقات النقدية المخصومة') + ' خطوة خطوة',
        flow(['توقع إيرادات وربح تشغيلي', 'حوّله لكاش حر FCF', 'اخصم كل سنة بـWACC', 'زود القيمة النهائية', 'EV ثم اطرح صافي الدين']) +
        ex('شركة هتولّد FCF = 100,000 كل سنة، وWACC = 10%. قيمة أول سنة النهاردة = 100,000 ÷ 1.10 = 90,909، والتانية = 100,000 ÷ 1.10² = 82,645. الخصم هو تمن الانتظار والمخاطرة: ريال بعد سنة أقل من ريال النهاردة.') +
        'ليه FCF مش صافي الربح؟ لأن الربح فيه إهلاك غير نقدي ومبيعات آجلة ما اتحصلتش، ولسه ما خصمناش شراء الأصول وحبس الكاش في العملاء والمخزون. المشتري بيشتري كاش جاي، مش قيود محاسبية.') +
      acc(term('WACC', 'متوسط تكلفة رأس المال المرجح') + ' بييجي منين؟',
        term('CAPM', 'نموذج تسعير الأصول الرأسمالية') + ': تكلفة الملكية = عائد خالي من المخاطرة + بيتا × علاوة مخاطرة السوق.' +
        ex('عائد خالي مخاطرة 5% + بيتا 1.2 × علاوة سوق 6% = تكلفة ملكية 12.2%. لو التمويل 70% ملكية و30% دين بتكلفة 8% بعد ضريبة 20% (=6.4%): WACC = 0.7×12.2 + 0.3×6.4 = 10.46%.') +
        'شركة صغيرة غير مدرجة مخاطرتها أعلى من شركة مدرجة كبيرة، فـWACC أعلى وقيمة أقل. ما تستخدمش WACC شركة عملاقة لشركة عائلية صغيرة.') +
      acc(term('Terminal Value', 'القيمة النهائية') + ' وليه خطيرة؟',
        'بعد سنوات التوقع الشركة ما بتموتش؛ القيمة النهائية = FCF السنة اللي بعد التوقع ÷ (WACC − النمو النهائي). النمو النهائي لازم يكون أقل من WACC وأقل من نمو الاقتصاد على المدى الطويل (غالبًا 0–3%). لو القيمة النهائية أكثر من 75% من EV، فأنت عمليًا بتقيّم افتراض مش توقعات — راجع النمو والهامش.') +
      acc('طرق التقييم التانية وامتى تستخدم كل واحدة',
        tbl(['الطريقة', 'الفكرة', 'تنفع امتى', 'عيبها'], [
          '<tr>' + td('DCF') + td('قيمة الكاش الجاي مخصوم') + td('شركة شغالة وكاشها قابل للتوقع') + td('حساس جدًا للافتراضات') + '</tr>',
          '<tr>' + td('مضاعفات السوق') + td('شركات شبهك اتباعت/متسعرة بكام ضعف ربحها') + td('فيه شركات مقارنة حقيقية') + td('مفيش شركتين زي بعض بالظبط') + '</tr>',
          '<tr>' + td(term('NAV / Book Value', 'صافي قيمة الأصول / القيمة الدفترية')) + td('أصول بالقيمة العادلة ناقص الالتزامات') + td('شركة أصولها هي القيمة (عقار، استثمار) أو تصفية') + td('بيتجاهل قدرة الشغل على توليد كاش') + '</tr>',
          '<tr>' + td(term('Dividend Discount', 'خصم التوزيعات')) + td('قيمة التوزيعات الجاية مخصومة') + td('شركة بتوزع بانتظام (بنوك، مرافق)') + td('ما ينفعش لو مفيش توزيعات') + '</tr>',
          '<tr>' + td(term('Liquidation Value', 'قيمة التصفية')) + td('بيع الأصول وسداد الالتزامات') + td('شركة خاسرة أو هتتقفل') + td('أرضية القيمة، مش قيمة شغل مستمر') + '</tr>'
        ])) +
      acc('أخطاء بتفسد التقييم',
        '• نمو عالي للأبد أو هامش بيتحسن من غير سبب' + arw + 'قيمة منفوخة.<br>• نسيان Capex ورأس المال العامل' + arw + 'FCF أكبر من الحقيقة.<br>• خلط EV بحقوق الملكية (نسيان صافي الدين).<br>• WACC قليل على شركة صغيرة خطرة.<br>• ربح سنة استثنائية يتعامل كأنه الطبيعي — طبّع الربح (شيل البنود غير المتكررة ومرتب المالك الزايد/الناقص).<br>• تجاهل خصم عدم السيولة DLOM لأسهم شركة مغلقة، أو علاوة السيطرة لو المشتري هيتحكم.' +
        warn('التقييم اللي في الصفحة دي أداة فهم وقرار أولي بافتراضاتك، مش تقرير مقيّم معتمد لجهة رسمية أو محكمة.')) +
      acc('قاموس مصطلحات التقييم — إنجليزي ← عربي',
        [['DCF', 'التدفقات النقدية المخصومة', 'قيمة الكاش الجاي بعد خصمه لليوم.'],
         ['FCF', 'التدفق النقدي الحر', 'كاش الشغل بعد الضريبة والأصول ورأس المال العامل.'],
         ['WACC', 'متوسط تكلفة رأس المال', 'معدل الخصم: تمن التمويل والمخاطرة.'],
         ['Enterprise Value', 'قيمة المنشأة', 'قيمة الشغل قبل الدين والكاش.'],
         ['Equity Value', 'قيمة حقوق الملكية', 'EV ناقص صافي الدين.'],
         ['Net Debt', 'صافي الدين', 'دين بفائدة ناقص الكاش الحر.'],
         ['Terminal Value', 'القيمة النهائية', 'قيمة ما بعد فترة التوقع.'],
         ['EBIT / EBITDA', 'ربح تشغيلي / قبل الإهلاك', 'EBIT قبل فوائد وضريبة، وEBITDA قبل الإهلاك كمان.'],
         ['Multiple', 'المضاعف', 'القيمة كنسبة من الربح أو الإيرادات.'],
         ['DLOM', 'خصم عدم السيولة', 'تخفيض لأن السهم مش بيتباع بسرعة.'],
         ['Control Premium', 'علاوة السيطرة', 'زيادة عشان المشتري هيتحكم في القرار.'],
         ['Sensitivity', 'تحليل الحساسية', 'القيمة بتتحرك إزاي لو الافتراض اتغير.']]
          .map(g => acc(term(g[0], g[1]), g[2])).join('')));
    return h;
  }

  function bind() {
    document.querySelectorAll('.val-in').forEach(el => {
      el.onchange = () => {
        const k = el.dataset.k;
        INP[k] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : (parseFloat(el.value) || 0);
        save();
        const v = document.getElementById('view'); if (v) { v.innerHTML = view(); bind(); }
      };
    });
    document.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => {
      if (b.dataset.sc === 'bear') { INP.growth = Math.max(0, INP.growth - 3); INP.ebitMargin -= 3; INP.wacc += 2; }
      if (b.dataset.sc === 'bull') { INP.growth += 3; INP.ebitMargin += 3; INP.wacc = Math.max(INP.tg + 1, INP.wacc - 2); }
      save(); const v = document.getElementById('view'); if (v) { v.innerHTML = view(); bind(); }
    });
    const rs = document.getElementById('val-reset');
    if (rs) rs.onclick = () => { try { localStorage.removeItem('rh_valuation_v1'); } catch (e) {} INP = defaults(analysis()); const v = document.getElementById('view'); if (v) { v.innerHTML = view(); bind(); } };
    const cp = document.getElementById('val-copy');
    if (cp) cp.onclick = () => { const t = document.getElementById('val-report'); if (t && navigator.clipboard) navigator.clipboard.writeText(t.textContent); cp.textContent = 'اتنسخ ✓'; };
    const cs = document.getElementById('val-csv');
    if (cs) cs.onclick = () => {
      const r = calc(INP); if (r.error) return;
      let csv = '﻿البند,القيمة\n' + FIELDS.map(f => f[1] + ',' + INP[f[0]]).join('\n') +
        '\n\nالسنة,الإيرادات,EBIT,NOPAT,إهلاك,Capex,رأس مال عامل,FCF,معامل الخصم,القيمة الحالية\n' +
        r.rows.map(x => [x.t, R2(x.rev), R2(x.ebit), R2(x.nopat), R2(x.da), R2(x.capex), R2(x.dwc), R2(x.fcf), R2(x.df), R2(x.pv)].join(',')).join('\n') +
        '\n\nقيمة المنشأة EV,' + r.ev + '\nصافي الدين,' + INP.netDebt + '\nقيمة حقوق الملكية,' + r.equity + '\n';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'valuation-dcf.csv'; a.click();
    };
    const pf = document.getElementById('val-pdf');
    if (pf) pf.onclick = () => {
      const root = document.getElementById('view'), pr = document.getElementById('printroot');
      if (!root || !pr) { window.print(); return; }
      const cl = root.cloneNode(true); cl.querySelectorAll('.noprint,button,input').forEach(e => e.remove());
      pr.innerHTML = '<div class="rp">' + cl.innerHTML + (window.__RPFOOT ? window.__RPFOOT() : '') + '</div>';
      document.body.classList.add('printing');
      const back = () => { document.body.classList.remove('printing'); pr.innerHTML = ''; };
      setTimeout(() => { try { window.print(); } catch (e) { back(); } setTimeout(back, 60000); }, 150);
    };
  }
  E.tabs.push(['valuation', '💎 التقييم Valuation']); E.views.valuation = view; E.binds.valuation = bind;
  window.__VALUATION = { calc, view, reportText };
})();
