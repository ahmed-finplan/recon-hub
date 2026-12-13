/* guide-ui.js - built-in financial-analysis methodology + tool guide page (offline, one tool) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const SEC = [
    ['method', 'منهجية التحليل المالي', 'إزاي بنحلل صح: (1) مراجع حسابات: مطابقة القيود، التوازن مدين=دائن، التكرارات، القيود بلا مرفقات، الإقفال والافتتاحي، الفصل بين الفترات. (2) محاسب قانوني: التصنيف حسب دليل الحسابات، الضريبة، الإهلاك بالأعمار المعتمدة، الاعتراف بالإيراد والتكلفة في فترتهما. (3) مدير مالي: السيولة، الربحية، دوران العملاء والمخزون، التدفق النقدي، ربحية كل مشروع وعقد. (4) برمجي: مصدر واحد للأرقام لكل التقارير، ربط العميل ومركز التكلفة والعقد والشريك والحساب، فلاتر قابلة للبحث، واختبارات قبول برقم متوقع قبل الاعتماد. القاعدة: أهم حاجة الأداة تكون صح — أي رقم لازم يقدر يرجع لقيوده.'],
    ['reports', 'التقارير الثلاثة من مصدر واحد', 'تقرير صاحب رأس المال: خلاصة بالكلام العادي (ربح/خسارة، مين مدين لمين، إيه اللي محتاج قرار). تقرير المحاسب الشامل: قوائم ومراكز تكلفة وعقود وشركاء وإهلاك بالتفصيل. مراجعة القيود والملاحظات (Audit): تكرارات، قيود شاذة، إهلاك ناقص، عهد ومقدم ومستحق، مع الخلاصة. التلاتة من نفس القيود ونفس الفلتر، فأرقامهم لازم تتطابق: إيرادات ومصروفات وربح وأصول والتزامات وحقوق ملكية وختامي الشركاء والإهلاك غير المسجل.'],
    ['period', 'فلتر الفترة صح', 'اختر من 2025-01-01 إلى 2025-12-31: قائمة الدخل لحركة 2025 فقط، والمركز المالي = افتتاحي ما قبل الفترة + حركة 2025 = ختامي، والشركاء افتتاحي وحركة وختامي، والإهلاك متوقع ومسجل عن شهور الفترة، والعقود ومراكز التكلفة عن الفترة. قيود 2026 لا تدخل. كتابة السنة في حقل التاريخ لا تفرّغ التقرير.'],
    ['linking', 'الربط: عميل ↔ مركز تكلفة ↔ عقد ↔ شريك ↔ حساب', 'لو مركز التكلفة مكتوب في قيد التكلفة لكن فاتورة المبيعات مربوطة بالعميل فقط بدون مركز تكلفة أو عقد في دفترة: اربطهم يدويًا من صفحة الإعدادات والمفاتيح (قسم ربط العميل ومركز التكلفة والعقد)، اكتب الاسم واختر من القائمة القابلة للبحث، وستنسب التقارير إيراد العميل لمركز التكلفة والعقد. الاقتراحات بتشابه الأسماء تظهر للتأكيد ولا تُطبق وحدها. مراكز التكلفة غير المربوطة تظهر بعددها كتحذير.'],
    ['filters', 'الفلاتر القابلة للبحث', 'كل قائمة منسدلة (عقد، مركز تكلفة، عميل، حساب، شريك، مشروع، إعدادات) فيها خانة بحث: اضغط تفتح القائمة، اكتب جزء من الاسم يظهر المطابق، الأسهم تعمل، وزر ✕ يمسح البحث والاختيار. البحث العربي متسامح مع التشكيل وة/ه وي/ى وإ/ا.'],
    ['settings', 'الإعدادات ومفاتيح الذكاء الاصطناعي في صفحة واحدة', 'صفحة واحدة فيها: مزوّد الذكاء الاصطناعي ومفاتيحه (Gemini/Groq/OpenRouter/Mistral/OpenAI/Claude)، نطاق دفترة ومفتاحه لكل شركة، مفتاح قيود، الشركات، اللغة، العملة، الفترة الافتراضية، أعمار الإهلاك وحد الرسملة، ربط العميل ومركز التكلفة والعقد، ومسح المفاتيح والبيانات وتصدير/استيراد الإعدادات بدون مفاتيح. المفاتيح مخفية افتراضيًا مع إظهار/إخفاء ومسح لكل مفتاح، وتُحفظ محليًا فقط. أسئلة الذكاء المفتوحة والمراجعة الثانية موقوفة افتراضيًا. الذكاء الاصطناعي الخارجي يعمل بمفتاحك أنت: النصوص والملفات التي تطلب قراءتها تُرسل إلى المزوّد الذي اخترته، ومفتاح من رابط (#) يبقى في الذاكرة فقط ما لم تختر «تذكّر» بنفسك. أما الكتابة إلى دفترة فموقوفة في هذه النسخة (لا قيود ولا فواتير، لا كمسودة ولا غيرها): السحب من دفترة للقراءة، والمعاينة والتصدير للمراجعة، والتسجيل الفعلي يتم بنفسك داخل دفترة. وقيود: ملف CSV للرفع اليدوي فقط، والإرسال المباشر موقوف.'],
    ['dep', 'الإهلاك', 'قسط ثابت من شهر الشراء، يتوقف عند وصول المجمع للتكلفة. الأعمار: سيارات وهواتف 5، حاسب وطابعات 4، أثاث ومعدات 10، مباني 33، أراضي وأعمال تحت التنفيذ لا تُهلك. الكشف يميز التليفون والطابعات والبنود الرأسمالية، ولا يعتبر الصيانة أو فاتورة التليفون أصلًا. الشهر المسجل جزئيًا يظهر بفرقه، وقيد إهلاك التليفون لا يقع على السيارة: المطابقة بالحساب والاسم. القيد المقترح يطابق الجدول ويقترح الفرق الناقص فقط.'],
    ['partners', 'جاري الشركاء', 'كل شريك له بطاقة بسيطة: افتتاحي، أضاف (إيداع نقدي)، سحب (سحب نقدي)، مصروفات دفعها، توزيعات أرباح، ختامي وملاحظة، والتفاصيل مطوية تحتها وقابلة للبحث. الحركة مصنفة من بيان القيد والحساب المقابل: إيداع نقدي، سحب نقدي، مصروف دفعه الشريك، توزيع أرباح، تقفيل عهدة/عميل، رأس مال غير مسدد. قيود الإقفال والرصيد الافتتاحي مستبعدة من مجاميع الحركة وتظهر صافيها في المطابقة بس (افتتاحي + حركة حقيقية + صافي مستبعد = ختامي)، فمش بتنفخ المدين والدائن. تنبيه ازدواج لو إقفال وافتتاحي بنفس المبلغ ونفس الجانب. حسابات الموردين والعملاء العادية مش بتظهر في تنبيه الشركاء.'],
    ['ratios', 'النسب المالية', 'نسبة التداول = الأصول المتداولة ÷ الالتزامات المتداولة (أعلى من 1 يعني تغطية قصيرة الأجل). النسبة السريعة = (الأصول المتداولة − المخزون) ÷ الالتزامات المتداولة. هامش صافي الربح = صافي الربح ÷ الإيرادات. العائد على الأصول = صافي الربح ÷ إجمالي الأصول. العائد على حقوق الملكية = صافي الربح ÷ حقوق الملكية. الالتزامات/الأصول = إجمالي الالتزامات ÷ إجمالي الأصول (لا تُحسب لو الأصول سالبة أو صفر). أيام تحصيل العملاء = العملاء ÷ الإيرادات × 365. النسبة وحدها لا تكفي: قارنها بالفترة السابقة وبطبيعة النشاط وارجع للقيود.'],
    ['tools', 'شرح كل أداة', 'التقرير الشامل: قوائم ومراكز تكلفة وشركاء وإهلاك وخلاصة صاحب المال. تقرير المصروفات: تحليل ملون ولوحة. الملاحظات: تكرارات وقيود شاذة. المتابعة: إهلاك شهري ومقدم ومستحق وعهد وشركاء متأخرين. العقود: قيمة العقد والمفوتر والتكلفة والربح ونسبة الإنجاز بالربط. لوحة التحكم: ربحية المشاريع. العملاء والموردون: أرصدة وأعمار ديون. المخزون: رصيد ودوران وراكد. كشوف الحسابات والمطابقة وربط الملفات. الاستيراد العام وقراءة الفواتير ودراسة الجدوى والمساعد الذكي. الربط مع دفترة وقيود من الإعدادات. كل أداة أرقامها من نفس القيود المحمّلة والفلتر المختار.'],
    ['accept', 'قبول واعتماد الأرقام', 'قبل ما تعتمد أي تقرير: طابق مدين = دائن، راجع التحذيرات (غير مصنف، غير مربوط، مكرر، إهلاك ناقص)، تأكد أن فلتر الفترة هو المطلوب، وقارن أرقام صاحب المال والمحاسب والمراجعة — لازم تتطابق. جرّب ببيانات معلومة النتيجة أولًا. الأداة لا تنشر ولا ترسل شيئًا وحدها. الكتابة إلى دفترة موقوفة في هذه النسخة فلا يُرسل إليها شيء أصلًا؛ والذكاء الاصطناعي الخارجي لا يعمل إلا بمفتاحك وبطلبك، ويرسل للمزوّد ما تطلب قراءته فقط.']
  ];
  const fmt = n => H().fmt(n);
  const num = v => v === null || v === undefined ? T('غير متاح', 'n/a') : fmt(v);
  const pc = v => v === null || v === undefined ? T('غير متاح', 'n/a') : v + '%';
  function autoAnalysis() {
    let A = null; try { A = window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { A = null; }
    if (!A) return '<div class="card" style="border:2px dashed #b45309"><h3>📊 ' + T('التحليل المالي من تقاريرك', 'Financial analysis from your reports') + '</h3>' +
      '<p style="line-height:1.9">' + T('حمّل بياناتك أو اسحب من دفترة وسيظهر التحليل تلقائيًا هنا من نفس أرقام التقرير الشامل، بدون إدخال يدوي.', 'Load your data or pull from Daftra and the analysis appears here automatically.') + '</p>' +
      '<button class="b g" data-guide-go="conn">🔌 ' + T('سحب من دفترة (API)', 'Pull from Daftra (API)') + '</button> <button class="b" data-guide-go="files">📁 ' + T('الملفات المحمّلة', 'Loaded files') + '</button></div>';
    let inv = null; try { inv = window.__INVANALYSIS && window.__INVANALYSIS(); } catch (e) { inv = null; }
    const X = []; // export rows
    const yl = A.yearList || [], Y = A.years || {};
    const sel = window.__GAYEARS || {};
    let y2 = Y[sel.y2] ? sel.y2 : yl[yl.length - 1], y1 = Y[sel.y1] && sel.y1 !== y2 ? sel.y1 : yl.filter(y => y !== y2).pop();
    const Y1 = y1 ? Y[y1] : null, Y2 = y2 ? Y[y2] : null;
    const yLab = o => o ? o.y + (o.partial ? ' (' + T('حتى تاريخه', 'year to date') + '، ' + o.months + ' ' + T('شهر', 'months') + ')' : '') : '';
    const tbl = (head, rows) => '<div style="overflow-x:auto;margin:6px 0 14px"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:520px"><thead><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:7px;text-align:start;white-space:nowrap">' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:6px 7px;border-bottom:1px solid #e3e7f0;vertical-align:top">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    const sec = (t, b) => '<h4 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:18px 0 6px">' + t + '</h4>' + b;
    const bd = v => '<bdi dir="ltr">' + v + '</bdi>';
    const chg = (a, b) => { if (a === null || a === undefined || b === null || b === undefined) return ['—', '—']; const d = Math.round((b - a) * 100) / 100; const p = a !== 0 ? Math.round(d / Math.abs(a) * 1000) / 10 : null;
      return [bd((d > 0 ? '+' : '') + fmt(d)), p === null ? '—' : bd((p > 0 ? '+' : '') + p + '%')]; };
    const upDown = (a, b, goodUp, what) => { if (a === null || b === null || a === undefined || b === undefined) return T('لا توجد مقارنة كافية.', 'No comparison available.');
      const d = b - a; if (Math.abs(d) < 0.005) return what + T(' ثابت تقريبًا بين السنتين.', ' broadly flat.');
      const good = (d > 0) === goodUp; return what + (d > 0 ? T(' ارتفع', ' rose') : T(' انخفض', ' fell')) + (good ? T('، وده اتجاه إيجابي.', ', a positive direction.') : T('، وده اتجاه يحتاج انتباه.', ', needs attention.')); };
    // comparison table: rows [label, v1, v2, isPct, interp]
    const cmpTbl = (title, rows) => { X.push([title]); X.push([T('البند', 'Item'), yLab(Y1), yLab(Y2), T('الفرق', 'Difference'), T('نسبة التغير', 'Change %'), T('التفسير', 'Interpretation')]);
      const body = rows.map(r => { const c = Y1 ? chg(r[1], r[2]) : ['—', '—']; const f = v => v === null || v === undefined ? T('غير متاح', 'n/a') : bd(r[3] ? v + '%' : fmt(v));
        X.push([r[0], r[1], r[2], Y1 && r[1] != null && r[2] != null ? Math.round((r[2] - r[1]) * 100) / 100 : '', Y1 && r[1] ? Math.round((r[2] - r[1]) / Math.abs(r[1]) * 1000) / 10 + '%' : '', r[4] || '']);
        return ['<b>' + r[0] + '</b>', Y1 ? f(r[1]) : '—', f(r[2]), c[0], c[1], r[4] || '']; });
      return sec(title, tbl([T('البند', 'Item'), Y1 ? yLab(Y1) : '—', yLab(Y2), T('الفرق', 'Difference'), T('نسبة التغير', 'Change %'), T('التفسير', 'Interpretation')], body)); };
    const G = { s: [T('قوي', 'Strong'), '#0b6e4f'], m: [T('متوسط', 'Moderate'), '#b45309'], w: [T('ضعيف', 'Weak'), '#c2185b'], n: [T('غير متاح', 'n/a'), '#7f7f7f'] };
    const badge = g => '<span style="background:' + g[1] + ';color:#fff;border-radius:10px;padding:1px 9px;font-size:11px;white-space:nowrap">' + g[0] + '</span>';
    const grade = (v, hi, mid, invert) => v === null || v === undefined ? G.n : invert ? (v <= hi ? G.s : v <= mid ? G.m : G.w) : (v >= hi ? G.s : v >= mid ? G.m : G.w);
    // ratio rows [name, value, display, benchmark, grade, interpretation]
    const ratioTbl = (title, rows) => { X.push([title]); X.push([T('النسبة', 'Ratio'), T('القيمة', 'Value'), T('المعيار', 'Benchmark'), T('التقييم', 'Grade'), T('التفسير', 'Interpretation')]);
      rows.forEach(r => X.push([r[0], r[1], r[3], r[4][0], r[5]]));
      return sec(title, tbl([T('النسبة', 'Ratio'), T('القيمة', 'Value'), T('المعيار/المقارنة', 'Benchmark'), T('التقييم', 'Grade'), T('التفسير', 'Interpretation')],
        rows.map(r => ['<b>' + r[0] + '</b>', r[1] === null || r[1] === undefined ? T('غير متاح', 'n/a') : bd(r[2]), r[3], badge(r[4]), r[5]]))); };
    const naWhy = T('غير محسوبة لعدم اكتمال البيانات أو التصنيف، فلا حكم عليها.', 'Not computed: data/classification incomplete.');
    const card = (t, v, c, sub) => '<div style="flex:1;min-width:150px;background:' + c + ';color:#fff;border-radius:10px;padding:12px 14px"><div style="font-size:12px;opacity:.92">' + t + '</div><div style="font-size:20px;font-weight:700">' + bd(v) + '</div>' + (sub ? '<div style="font-size:11px;opacity:.92">' + sub + '</div>' : '') + '</div>';
    let h = '<div class="card" id="ga-root"><h3>📊 ' + T('التحليل المالي من تقاريرك (تلقائي)', 'Financial analysis from your reports (automatic)') + '</h3>' +
      '<p class="muted">' + T('من نفس قيود وفترة التقرير الشامل: ', 'Same entries and period as the comprehensive report: ') + bd(esc(A.from) + ' → ' + esc(A.to)) + ' · ' + A.lines + ' ' + T('سطر. الأرقام مطابقة للتقرير الشامل. المقارنة السنوية من كل القيود المحمّلة، والمركز المالي ختامي كل سنة.', 'lines. Figures match the comprehensive report. Year comparison uses all loaded entries; balance sheet is each year-end closing.') + '</p>';
    if (yl.length > 1) h += '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><label><b>' + T('سنة المقارنة', 'Comparison year') + '</b> <select id="ga-y1">' + yl.filter(y => y !== y2).map(y => '<option value="' + y + '"' + (y === y1 ? ' selected' : '') + '>' + yLab(Y[y]) + '</option>').join('') + '</select></label>' +
      '<label><b>' + T('السنة الحالية', 'Current year') + '</b> <select id="ga-y2">' + yl.map(y => '<option value="' + y + '"' + (y === y2 ? ' selected' : '') + '>' + yLab(Y[y]) + '</option>').join('') + '</select></label>' +
      '<button class="b" id="ga-xls">⬇ Excel</button><button class="b" id="ga-pdf">🖨 PDF / ' + T('طباعة', 'Print') + '</button></div>' +
      (Y2 && Y2.partial ? '<p style="color:#b45309;line-height:1.8">⚠ ' + T('سنة ' + Y2.y + ' جزئية حتى ' + Y2.lastDate + ' (' + Y2.months + ' شهر من القيود المحمّلة)، فمقارنتها بسنة كاملة ليست على نفس الأساس ولا تُعمَّم على السنة كلها.', 'Year ' + Y2.y + ' is partial; comparison is not like-for-like and is not annualised.') + '</p>' : '');
    // performance summary
    // Qualification gates (root rule): unclassified current/non-current balances block every
    // liquidity verdict; ROA/ROE/turnover grades are annual only for an actual ~1-year period,
    // otherwise the figure is labelled period/non-annualized with no annual grade.
    const liqBlocked = Math.abs(A.unclL || 0) > 0.01 || Math.abs(A.unclA || 0) > 0.01;
    const curR = liqBlocked ? null : A.currentRatio, quickR = liqBlocked ? null : A.quickRatio, cashR = liqBlocked ? null : A.cashRatio;
    const liqWhy = T('غير متاح: فيه خصوم/أصول غير مصنفة متداول/غير متداول (خصوم ' + fmt(A.unclL || 0) + '، أصول ' + fmt(A.unclA || 0) + ') فلا حكم سيولة حتى يكتمل التصنيف.', 'Unavailable: unclassified current/non-current balances block any liquidity verdict.');
    const pDays = (A.from && A.to && /^\d{4}-\d{2}-\d{2}$/.test(A.from) && /^\d{4}-\d{2}-\d{2}$/.test(A.to)) ? Math.round((Date.parse(A.to) - Date.parse(A.from)) / 86400000) + 1 : null;
    const annual = pDays !== null && pDays >= 350 && pDays <= 366 && !(Y2 && Y2.partial);
    const perLab = pDays ? T('فترة ' + pDays + ' يوم، غير محوّلة لسنوي (not annualized) ولا درجة سنوية', pDays + '-day period, not annualized, no annual grade') : T('فترة غير مثبتة الأيام، غير محوّلة لسنوي ولا درجة سنوية', 'period length unproven, not annualized, no annual grade');
    const arDays = pDays ? A.arDays : null; // actual-period basis from the report; unknown period => unavailable, never assume 365
    const liqG = liqBlocked ? G.n : grade(curR, 2, 1), profG = A.ni < 0 ? G.w : grade(A.margin, 15, 5), debtG = A.equity <= 0 ? G.w : grade(A.liabAssets, 40, 65, true);
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' +
      card(T('الإيرادات', 'Revenue'), fmt(A.rev), '#2ca02c', Y1 && Y2 ? T('مقابل', 'vs') + ' ' + (Y1.rev === null || Y1.rev === undefined ? T('غير متاح', 'n/a') : fmt(Y1.rev)) + ' ' + T('في', 'in') + ' ' + Y1.y : '') +
      card((A.opProfit||0) >= 0 ? T('الربح من التشغيل', 'Operating profit') : T('الخسارة من التشغيل', 'Operating loss'), fmt(A.opProfit||0), (A.opProfit||0) >= 0 ? '#0b6e4f' : '#c2185b', Math.abs(A.otherNet||0)<0.005 ? T('= الصافي (مفيش أخرى)', '= net (no other)') : T('أخرى صافي', 'other net') + ' ' + fmt(A.otherNet)) +
      card(A.ni >= 0 ? T('صافي الربح', 'Net profit') : T('صافي الخسارة', 'Net loss'), fmt(A.ni), A.ni >= 0 ? '#0b6e4f' : '#c2185b', T('الهامش', 'margin') + ' ' + pc(A.margin)) +
      card(T('إجمالي الأصول', 'Total assets'), fmt(A.assets), '#1f77b4', T('الالتزامات', 'liabilities') + ' ' + fmt(A.liab)) +
      card(T('حقوق الملكية', 'Equity'), fmt(A.equity), '#14285a', T('شاملة نتيجة الفترة', 'incl. period result')) + '</div>';
    h += sec(T('خلاصة تفسير الأداء', 'Performance summary'), '<ul style="line-height:2;margin:0;padding-inline-start:20px">' +
      '<li>' + T('الربحية', 'Profitability') + ' ' + badge(profG) + ' — ' + (A.ni >= 0 ? T('الشركة رابحة بهامش ' + pc(A.margin) + ' من الإيرادات.', 'Profitable at a ' + pc(A.margin) + ' margin.') : T('الشركة خسرانة ' + fmt(-A.ni) + '، والمصروفات ' + pc(A.expRatio) + ' من الإيرادات.', 'Loss-making; expenses are ' + pc(A.expRatio) + ' of revenue.')) + '</li>' +
      '<li>' + T('السيولة', 'Liquidity') + ' ' + badge(liqG) + ' — ' + (curR === null || curR === undefined ? (liqBlocked ? liqWhy : naWhy) : T('نسبة التداول ' + curR + '، أي الأصول المتداولة تغطي الالتزامات المتداولة ' + curR + ' مرة.', 'Current ratio ' + A.currentRatio + '.')) + '</li>' +
      '<li>' + T('المديونية', 'Leverage') + ' ' + badge(debtG) + ' — ' + (A.equity <= 0 ? T('حقوق الملكية سالبة أو صفر، وده خطر مالي يحتاج معالجة قبل أي توسع.', 'Equity is zero/negative: a financial risk.') : T('الالتزامات ' + pc(A.liabAssets) + ' من الأصول، والباقي ممول من حقوق الملكية.', 'Liabilities fund ' + pc(A.liabAssets) + ' of assets.')) + '</li>' +
      (Y1 && Y2 ? '<li>' + T('الاتجاه', 'Trend') + ': ' + upDown(Y1.rev, Y2.rev, true, T('الإيراد', 'Revenue')) + ' ' + upDown(Y1.ni, Y2.ni, true, T('صافي النتيجة', 'Net result')) + (Y2.partial ? ' ' + T('(مع مراعاة أن ' + Y2.y + ' جزئية)', '(noting ' + Y2.y + ' is partial)') : '') + '</li>' : '') + '</ul>');
    if (Y2) {
      h += cmpTbl(T('قائمة الدخل والهامش — مقارنة السنوات', 'Income statement — year comparison'), [
        [T('الإيرادات', 'Revenue'), Y1 && Y1.rev, Y2.rev, 0, upDown(Y1 && Y1.rev, Y2.rev, true, T('الإيراد', 'Revenue'))],
        [T('المصروفات', 'Expenses'), Y1 && Y1.exp, Y2.exp, 0, upDown(Y1 && Y1.exp, Y2.exp, false, T('المصروف', 'Expenses'))],
        [(Y2.opProfit||0) >= 0 ? T('الربح من التشغيل', 'Operating profit') : T('الخسارة من التشغيل', 'Operating loss'), Y1 && Y1.opProfit, Y2.opProfit, 0, upDown(Y1 && Y1.opProfit, Y2.opProfit, true, T('نتيجة التشغيل', 'Operating result'))],
        [T('إيرادات أخرى', 'Other income'), Y1 && Y1.otherRev, Y2.otherRev, 0, upDown(Y1 && Y1.otherRev, Y2.otherRev, true, T('الإيرادات الأخرى', 'Other income'))],
        [T('مصروفات أخرى', 'Other expenses'), Y1 && Y1.otherExp, Y2.otherExp, 0, upDown(Y1 && Y1.otherExp, Y2.otherExp, false, T('المصروفات الأخرى', 'Other expenses'))],
        [Y2.ni >= 0 ? T('صافي الربح', 'Net profit') : T('صافي الخسارة', 'Net loss'), Y1 && Y1.ni, Y2.ni, 0, upDown(Y1 && Y1.ni, Y2.ni, true, T('صافي النتيجة', 'Net result'))],
        [T('هامش صافي الربح', 'Net margin'), Y1 && Y1.margin, Y2.margin, 1, T('كل 100 إيراد يتبقى منها ' + (Y2.margin === null ? '—' : Y2.margin) + ' صافي ربح.', 'Net kept per 100 of revenue.')],
        [T('المصروفات / الإيرادات', 'Expenses / revenue'), Y1 && Y1.expRatio, Y2.expRatio, 1, Y2.expRatio !== null && Y2.expRatio > 100 ? T('المصروفات أكبر من الإيرادات: خسارة تشغيلية.', 'Expenses exceed revenue.') : T('نسبة المصروف من كل إيراد؛ الأقل أفضل.', 'Lower is better.')]
      ]);
      [Y1, Y2].forEach(Y => { if (Y && Y.naReason) h += '<p style="color:#b45309;line-height:1.8">⚠ ' + esc(Y.naReason) + '</p>'; else if (Y && Y.src && /ميزان|قائمة دخل|Trial|Income statement/.test(Y.src)) h += '<p class="muted" style="line-height:1.8">' + T('مصدر قائمة دخل ', 'Income source ') + Y.y + ': ' + esc(Y.src) + T(' لأن قيود الإيرادات/المصروفات بتاريخ السنة غير موجودة في السحب (القيود تراكمية أو بتاريخ سنة لاحقة).', ' because dated entries for that year are absent from the pull.') + '</p>'; });
      h += cmpTbl(T('المركز المالي الختامي — مقارنة السنوات', 'Balance sheet closing — year comparison'), [
        [T('إجمالي الأصول', 'Total assets'), Y1 && Y1.assets, Y2.assets, 0, upDown(Y1 && Y1.assets, Y2.assets, true, T('الأصول', 'Assets'))],
        [T('إجمالي الالتزامات', 'Total liabilities'), Y1 && Y1.liab, Y2.liab, 0, upDown(Y1 && Y1.liab, Y2.liab, false, T('الالتزامات', 'Liabilities'))],
        [T('حقوق الملكية شاملة النتائج', 'Equity incl. results'), Y1 && Y1.equity, Y2.equity, 0, upDown(Y1 && Y1.equity, Y2.equity, true, T('حقوق الملكية', 'Equity'))],
        [T('الالتزامات / الأصول', 'Liabilities / assets'), Y1 && Y1.liabAssets, Y2.liabAssets, 1, T('نسبة تمويل الأصول بالديون؛ الأقل أأمن.', 'Share of assets funded by debt; lower is safer.')]
      ]);
    }
    h += sec(T('تفصيل المركز المالي الحالي', 'Current position detail'), tbl([T('البند', 'Item'), T('القيمة', 'Value'), T('التفسير', 'Interpretation')], [
      [T('الأصول المتداولة', 'Current assets'), bd(fmt(A.currA)), T('تتحول لنقدية خلال سنة: نقدية وعملاء ومخزون ومقدم.', 'Convertible to cash within a year.')],
      [T('الأصول الثابتة/غير المتداولة', 'Fixed assets'), bd(fmt(A.fixedA)), T('سيارات ومعدات ومباني بعد مجمع الإهلاك.', 'Fixed assets net of depreciation.')],
      [T('النقدية والبنك', 'Cash and bank'), bd(fmt(A.cash)), A.cash < 0 ? T('سالب: سحب على المكشوف أو خطأ تصنيف، راجع القيود.', 'Negative: overdraft or misclassification.') : T('المتاح فورًا للسداد.', 'Immediately available.')],
      [T('العملاء (ذمم مدينة)', 'Receivables'), bd(fmt(A.receivables)), T('مستحق من العملاء لم يُحصَّل بعد.', 'Owed by clients, not yet collected.')],
      [T('المخزون بالدفتر', 'Inventory (ledger)'), bd(fmt(A.inventory)), T('قيمة المخزون في القيود؛ قارنها بتحليل المخزون الفعلي.', 'Ledger inventory value.')],
      [T('رأس المال العامل', 'Working capital'), bd(fmt(A.wc)), A.wc >= 0 ? T('موجب: المتداول يغطي الالتزامات القصيرة.', 'Positive: covers short-term liabilities.') : T('سالب: عجز سيولة قصير الأجل.', 'Negative: short-term liquidity gap.')],
      [T('الالتزامات المتداولة', 'Current liabilities'), bd(fmt(A.currL)), T('مستحقة خلال سنة: موردون وضريبة ومستحقات.', 'Due within a year.')],
      [T('الالتزامات طويلة الأجل', 'Long-term liabilities'), bd(fmt(A.longL)), T('قروض وتمويل طويل الأجل.', 'Long-term loans/financing.')]
    ]));
    if (Math.abs(A.unclA) > 0.01 || Math.abs(A.unclL) > 0.01) h += '<p style="color:#b45309;line-height:1.8">⚠ ' + T('فيه أرصدة مش مصنفة متداول/غير متداول (أصول ' + fmt(A.unclA) + '، التزامات ' + fmt(A.unclL) + ')، فنسب السيولة غير محسوبة لحد ما التصنيف يكتمل في دليل الحسابات.', 'Unclassified balances exist, so liquidity ratios are not computed.') + '</p>';
    h += ratioTbl(T('نسب السيولة', 'Liquidity ratios'), [
      [T('نسبة التداول', 'Current ratio'), curR, curR, T('أعلى من 2 قوي، 1–2 متوسط، أقل من 1 ضعيف', '>2 strong, 1–2 moderate, <1 weak'), liqG, curR === null || curR === undefined ? (liqBlocked ? liqWhy : naWhy) : curR >= 1 ? T('الأصول المتداولة تغطي الالتزامات المتداولة.', 'Current assets cover current liabilities.') : T('الأصول المتداولة لا تكفي لسداد الالتزامات القصيرة.', 'Current assets do not cover short-term liabilities.')],
      [T('النسبة السريعة', 'Quick ratio'), quickR, quickR, T('أعلى من 1 قوي', '>1 strong'), liqBlocked ? G.n : grade(quickR, 1, 0.7), quickR === null || quickR === undefined ? (liqBlocked ? liqWhy : naWhy) : T('السيولة بدون الاعتماد على بيع المخزون.', 'Liquidity without relying on inventory sales.')],
      [T('نسبة النقدية', 'Cash ratio'), cashR, cashR, T('أعلى من 0.5 مريح', '>0.5 comfortable'), liqBlocked ? G.n : grade(cashR, 0.5, 0.2), cashR === null || cashR === undefined ? (liqBlocked ? liqWhy : naWhy) : T('النقدية الجاهزة مقابل الالتزامات القصيرة.', 'Ready cash vs short-term liabilities.')]
    ]);
    h += ratioTbl(T('نسب المديونية', 'Leverage ratios'), [
      [T('الالتزامات / الأصول', 'Liabilities / assets'), A.liabAssets, pc(A.liabAssets), T('أقل من 40% قوي، 40–65% متوسط، أعلى ضعيف', '<40% strong'), debtG, A.liabAssets === null ? naWhy : T('كل 100 أصول ممولة بـ' + A.liabAssets + ' التزامات.', 'Debt-funded share of assets.')],
      [T('الالتزامات / حقوق الملكية', 'Debt / equity'), A.debtEquity, A.debtEquity, T('أقل من 1 أأمن', '<1 safer'), A.equity <= 0 ? G.w : grade(A.debtEquity, 0.7, 1.5, true), A.equity <= 0 ? T('حقوق الملكية سالبة: النسبة لا تُفسَّر، والوضع خطر.', 'Negative equity: ratio not meaningful.') : T('مقابل كل 1 حقوق ملكية يوجد ' + A.debtEquity + ' التزامات.', 'Liabilities per 1 of equity.')]
    ]);
    h += ratioTbl(T('نسب الربحية', 'Profitability ratios'), [
      [T('هامش صافي الربح', 'Net margin'), A.margin, pc(A.margin), T('أعلى من 15% قوي، 5–15% متوسط', '>15% strong'), profG, A.margin === null ? naWhy : A.margin < 0 ? T('خسارة: المصروفات تتجاوز الإيرادات.', 'Loss: expenses exceed revenue.') : T('الصافي المتبقي من كل إيراد.', 'Net kept from revenue.')],
      [T('هامش مجمل الربح', 'Gross margin'), A.grossMargin, pc(A.grossMargin), T('حسب النشاط', 'Industry-dependent'), grade(A.grossMargin, 30, 15), A.grossMargin === null ? T('غير متاح: لا توجد تكلفة مبيعات مصنفة في القيود.', 'No classified COGS in entries.') : T('بعد تكلفة المبيعات وقبل المصروفات الإدارية.', 'After COGS, before overheads.')],
      [T('العائد على الأصول ROA', 'ROA') + (annual ? '' : ' (' + perLab + ')'), A.roa, pc(A.roa), annual ? T('أعلى من 10% قوي (سنوي)', '>10% strong (annual)') : perLab, annual ? grade(A.roa, 10, 3) : G.n, A.roa === null ? naWhy : T('ربح كل 100 مستثمرة في الأصول' + (annual ? '.' : ' عن ' + perLab + '.'), 'Profit per 100 of assets.')],
      [T('العائد على حقوق الملكية ROE', 'ROE') + (annual ? '' : ' (' + perLab + ')'), A.roe, pc(A.roe), annual ? T('أعلى من 15% قوي (سنوي)', '>15% strong (annual)') : perLab, (A.equity <= 0 || !annual) ? G.n : grade(A.roe, 15, 5), A.equity <= 0 ? T('غير قابل للتفسير مع حقوق ملكية سالبة.', 'Not meaningful with negative equity.') : T('عائد أصحاب رأس المال على أموالهم.', 'Owners return on their capital.')]
    ]);
    h += ratioTbl(T('نسب الكفاءة والدوران', 'Efficiency ratios'), [
      [T('دوران الأصول', 'Asset turnover') + (annual ? '' : ' (' + perLab + ')'), A.assetTurn, A.assetTurn, annual ? T('أعلى من 1 قوي (سنوي)', '>1 strong (annual)') : perLab, annual ? grade(A.assetTurn, 1, 0.5) : G.n, A.assetTurn === null ? naWhy : T('كل 1 أصول يولّد ' + A.assetTurn + ' إيراد في الفترة.', 'Revenue generated per 1 of assets.')],
      [T('أيام تحصيل العملاء', 'Receivables days') + (pDays ? ' (' + T('على فترة فعلية ' + pDays + ' يوم', 'actual ' + pDays + '-day period') + ')' : ''), arDays, arDays === null || arDays === undefined ? null : arDays + ' ' + T('يوم', 'days'), T('أقل من 45 يوم قوي، حتى 90 متوسط', '<45 days strong'), grade(arDays, 45, 90, true), arDays === null || arDays === undefined ? T('غير متاح: أيام الفترة الفعلية غير مثبتة من فلتر التقرير، فلا نفترض 365.', 'Unavailable: actual period days unproven; 365 is not assumed.') : arDays > 90 ? T('التحصيل بطيء: فلوس محبوسة عند العملاء.', 'Slow collection: cash trapped with clients.') : T('متوسط مدة انتظار تحصيل الفواتير.', 'Average collection wait.')],
      [T('دوران المخزون', 'Inventory turnover'), A.invTurn, A.invTurn === null ? null : A.invTurn + (A.invDays ? ' (' + A.invDays + ' ' + T('يوم', 'days') + ')' : ''), T('أعلى من 6 قوي، 3–6 متوسط', '>6 strong'), grade(A.invTurn, 6, 3), A.invTurn === null ? T('غير متاح: يحتاج تكلفة مبيعات ومخزون دفتري موجب.', 'Needs COGS and positive inventory.') : T('عدد مرات بيع المخزون في الفترة؛ الأعلى أسرع.', 'Times inventory sold; higher is faster.')]
    ]);
    if (Y1 && Y2) h += cmpTbl(T('مقارنة النسب بين السنتين', 'Ratio comparison'), [
      [T('هامش صافي الربح', 'Net margin'), Y1.margin, Y2.margin, 1, upDown(Y1.margin, Y2.margin, true, T('الهامش', 'Margin'))],
      [T('العائد على الأصول ROA', 'ROA'), Y1.roa, Y2.roa, 1, upDown(Y1.roa, Y2.roa, true, 'ROA')],
      [T('العائد على حقوق الملكية ROE', 'ROE'), Y1.roe, Y2.roe, 1, upDown(Y1.roe, Y2.roe, true, 'ROE')],
      [T('الالتزامات / الأصول', 'Liabilities / assets'), Y1.liabAssets, Y2.liabAssets, 1, upDown(Y1.liabAssets, Y2.liabAssets, false, T('المديونية', 'Leverage'))]
    ]);
    // cost centers comparison
    const ccNames = [...new Set([].concat(Y1 ? Y1.cc.map(c => c.name) : [], Y2 ? Y2.cc.map(c => c.name) : [], (A.ccList || []).map(c => c.name)))];
    if (ccNames.length) { const get = (o, n) => o ? (o.cc.find(c => c.name === n) || { rev: 0, cost: 0, profit: 0 }) : null;
      const rows = ccNames.map(n => { const a = get(Y1, n), b = get(Y2, n) || (A.ccList || []).find(c => c.name === n) || { rev: 0, cost: 0, profit: 0 };
        return [n, a, b]; }).sort((p, q) => q[2].profit - p[2].profit).slice(0, 15);
      X.push([T('مراكز التكلفة', 'Cost centers')]); X.push([T('المركز', 'Center'), yLab(Y1) + ' ' + T('ربح', 'profit'), yLab(Y2) + ' ' + T('ربح', 'profit'), T('إيراد', 'Revenue'), T('تكلفة', 'Cost'), T('التفسير', 'Interpretation')]);
      h += sec(T('مراكز التكلفة — ربحية ومقارنة', 'Cost centers — profitability and comparison'), tbl(
        [T('مركز التكلفة', 'Cost center'), (Y1 ? yLab(Y1) : '—') + ' ' + T('ربح', 'profit'), yLab(Y2) + ' ' + T('ربح', 'profit'), T('الفرق', 'Difference'), T('إيراد ' + (Y2 ? Y2.y : ''), 'Revenue'), T('تكلفة ' + (Y2 ? Y2.y : ''), 'Cost'), T('التفسير', 'Interpretation')],
        rows.map(r => { const c = r[1] ? chg(r[1].profit, r[2].profit) : ['—', '—'];
          const interp = r[2].rev === 0 && r[2].cost > 0 ? T('تكلفة بدون إيراد مسجل: راجع الربط أو الفوترة.', 'Cost with no recorded revenue.') : r[2].profit < 0 ? T('خاسر في السنة الحالية.', 'Loss-making this year.') : T('رابح؛ هامشه ' + (r[2].rev ? Math.round(r[2].profit / r[2].rev * 1000) / 10 + '%' : '—') + '.', 'Profitable.');
          X.push([r[0], r[1] ? r[1].profit : '', r[2].profit, r[2].rev, r[2].cost, interp]);
          const mx = Math.max(...rows.map(q => Math.abs(q[2].profit)), 1);
          return ['<b>' + esc(r[0]) + '</b><div style="background:#eef1f6;border-radius:3px;margin-top:3px"><div style="height:7px;width:' + Math.max(1, Math.abs(r[2].profit) / mx * 100) + '%;background:' + (r[2].profit >= 0 ? '#0b6e4f' : '#c2185b') + ';border-radius:3px"></div></div>',
            r[1] ? bd(fmt(r[1].profit)) : '—', bd(fmt(r[2].profit)), c[0], bd(fmt(r[2].rev)), bd(fmt(r[2].cost)), interp]; })));
    }
    if ((A.projects || []).length) { const pp = A.projects, ppc = v => v === null || v === undefined ? '—' : bd(v.toFixed(1) + '%');
      X.push([T('ربحية المشاريع والعقود', 'Project and contract profitability')]);
      X.push([T('المشروع / العقد', 'Project'), T('العميل', 'Client'), T('قيمة العقد', 'Contract'), T('الفوترة', 'Billed'), T('الإيداعات', 'Deposits'), T('المصروف عليه', 'Spent'), T('الربح', 'Profit'), T('هامش الربح %', 'Margin %'), T('المتبقي من العقد', 'Remaining'), T('الإنجاز %', 'Progress %')]);
      pp.forEach(r => X.push([r.project, r.client || '', r.contract === null ? T('غير مسجلة', 'Not recorded') : r.contract, r.billed, r.collected, r.cost, r.profit, r.margin, r.remaining, r.progress]));
      h += sec(T('ربحية المشاريع والعقود', 'Project and contract profitability'), tbl(
        [T('المشروع / العقد', 'Project / contract'), T('العميل', 'Client'), T('قيمة العقد (بدون ضريبة)', 'Contract (ex-VAT)'), T('الفوترة / الإيراد', 'Billed'), T('الإيداعات / التحصيلات', 'Deposits'), T('المصروف عليه', 'Spent'), T('الربح', 'Profit'), T('هامش الربح %', 'Margin %'), T('المتبقي من العقد', 'Remaining'), T('نسبة الإنجاز / الصرف', 'Progress / spend')],
        pp.map(r => ['<b>' + esc(r.project) + '</b>', esc(r.client || '-'), r.contract === null ? '<span style="color:#b45309">' + T('غير مسجلة', 'Not recorded') + '</span>' : bd(fmt(r.contract)), bd(fmt(r.billed)), r.collected === null ? '—' : bd(fmt(r.collected)), bd(fmt(r.cost)), bd(fmt(r.profit)), ppc(r.margin), r.remaining === null ? '—' : bd(fmt(r.remaining)), (r.progress === null ? '—' : ppc(r.progress)) + ' / ' + ppc(r.spendPct)]))) +
        '<p style="font-size:12px;color:#555;line-height:1.9">' + T('نفس أرقام قسم ربحية المشاريع والعقود في التقرير الشامل: الربح = الفوترة − المصروف عليه، والهامش = الربح ÷ الفوترة، والمتبقي = قيمة العقد − الفوترة. قيمة العقد «غير مسجلة» تُضاف من صفحة العقود ولا تُخترع.', 'Same numbers as the comprehensive report project-profitability section. Unrecorded contract values are added on the contracts page, never invented.') + '</p>'; }
    if (A.months.length > 1) { const ms = A.months.slice(-12), mx = Math.max(...ms.map(m => Math.abs(m.ni)), 1);
      h += sec(T('الاتجاه الشهري (صافي النتيجة)', 'Monthly trend (net)'), ms.map(m => '<div style="display:flex;align-items:center;gap:8px;margin:3px 0;font-size:12px"><div style="width:70px">' + bd(m.m) + '</div><div style="flex:1;background:#eef1f6;border-radius:4px"><div style="height:15px;width:' + Math.max(1, Math.abs(m.ni) / mx * 100) + '%;background:' + (m.ni >= 0 ? '#2ca02c' : '#c2185b') + ';border-radius:4px"></div></div><div style="width:170px;text-align:end">' + bd(fmt(m.ni)) + ' · ' + T('إيراد', 'rev') + ' ' + bd(fmt(m.rev)) + '</div></div>').join('') +
        tbl([T('الشهر', 'Month'), T('الإيرادات', 'Revenue'), T('المصروفات', 'Expenses'), T('الصافي', 'Net')], ms.map(m => [bd(m.m), bd(fmt(m.rev)), bd(fmt(m.exp)), bd(fmt(m.ni))]))); }
    // inventory / partners / audit tables
    const invRows = [];
    if (inv && (inv.topItem || inv.topSupplier || inv.turn !== null && inv.turn !== undefined)) {
      invRows.push([T('قيمة المخزون', 'Inventory value'), bd(fmt(inv.total)), '']);
      if (inv.turn !== null && inv.turn !== undefined) invRows.push([T('دوران المخزون', 'Turnover'), bd(inv.turn + (inv.days ? ' (' + inv.days + ' ' + T('يوم', 'days') + ')' : '')), badge(grade(inv.turn, 6, 3))]);
      if (inv.topItem) invRows.push([T('أعلى صنف', 'Top item'), '<b>' + esc(inv.topItem.name) + '</b> ' + bd(fmt(inv.topItem.sales)), '']);
      if (inv.topSupplier) invRows.push([T('أكثر مورد اشترينا منه', 'Top supplier'), '<b>' + esc(inv.topSupplier.name) + '</b> ' + bd(fmt(inv.topSupplier.amt)), inv.topSupplier.share ? bd(inv.topSupplier.share + '%') : '']);
      if (inv.dead) invRows.push([T('مخزون راكد', 'Dead stock'), bd(fmt(inv.dead)), inv.dead > 0 ? badge(G.w) : badge(G.s)]);
    } else invRows.push([T('المخزون', 'Inventory'), T('لا توجد بيانات منتجات/حركات محمّلة؛ المخزون الدفتري ' + fmt(A.inventory) + '.', 'No product/movement data loaded.'), '']);
    h += sec(T('المخزون', 'Inventory'), tbl([T('البند', 'Item'), T('القيمة', 'Value'), T('التقييم', 'Grade')], invRows));
    if (A.partners.length) h += sec(T('جاري الشركاء', 'Partners'), tbl([T('الشريك', 'Partner'), T('الرصيد الختامي', 'Closing'), T('التفسير', 'Interpretation')],
      A.partners.map(p => ['<b>' + esc(p.name) + '</b>', bd(fmt(p.close)), p.close < 0 ? T('مدين للشركة (سحب/رأس مال غير مسدد): يحتاج تسوية.', 'Owes the company; needs settlement.') : T('دائن: له مستحق عند الشركة.', 'Company owes this partner.')])
        .concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + bd(fmt(A.partnerTotal)) + '</b>', '']])));
    h += sec(T('ملخص Audit والإهلاك', 'Audit and depreciation summary'), tbl([T('البند', 'Item'), T('القيمة', 'Value'), T('التفسير', 'Interpretation')], [
      [T('بنود تحتاج مراجعة', 'Items to review'), bd(A.audit.bad), A.audit.bad ? T('افتح تقارير Audit للتفاصيل قبل الاعتماد.', 'Open Audit reports before relying.') : T('لا بنود مراجعة ظاهرة.', 'None flagged.')],
      [T('تحذيرات بيانات', 'Data warnings'), bd(A.audit.warnings), ''],
      [T('فرق توازن المركز المالي', 'Balance difference'), bd(fmt(A.audit.balanceDiff)), Math.abs(A.audit.balanceDiff) < 0.01 ? T('متوازن.', 'Balanced.') : T('فرق يحتاج مراجعة اكتمال وتصنيف.', 'Investigate completeness/classification.')],
      [T('إهلاك غير مسجل', 'Unrecorded depreciation'), A.depMissing === null ? T('غير متاح', 'n/a') : bd(fmt(A.depMissing)), A.depMissing > 0 ? T('مصروف ناقص يضخم الربح الظاهر.', 'Missing expense overstates profit.') : T('لا إهلاك ناقص ظاهر.', 'None apparent.')],
      [T('عملاء متأخرون', 'Overdue clients'), bd(fmt(A.audit.cliOverdue)), ''],
      [T('موردون متأخرون', 'Overdue suppliers'), bd(fmt(A.audit.supOverdue)), '']
    ]));
    h += '<button class="b" data-guide-go="full:owner">👑 ' + T('تقرير صاحب رأس المال', 'Owner report') + '</button> <button class="b" data-guide-go="notes">🔎 ' + T('تقارير Audit', 'Audit reports') + '</button> <button class="b" data-guide-go="inv">📦 ' + T('تحليل المخزون', 'Inventory analysis') + '</button></div>';
    window.__GAEXPORT = X;
    return h;
  }
  function view() {
    let A = null; try { A = window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { A = null; }
    const pre = A ? { ca: A.currA, inv: A.inventory, cl: A.currL, rev: A.rev, ni: A.ni, ta: A.assets, tl: A.liab, eq: A.equity, ar: A.receivables, uncl: A.unclL || 0, days: (A.from && A.to) ? Math.round((Date.parse(A.to) - Date.parse(A.from)) / 86400000) + 1 : '' } : {};
    let h = autoAnalysis();
    h += '<div class="card"><h3>📚 ' + T('دليل التحليل المالي وشرح الأدوات', 'Financial analysis & tool guide') + '</h3>' +
      '<p class="muted">' + T('كل حاجة في أداة واحدة: تقارير صاحب المال والمحاسب والمراجعة، الإعدادات والمفاتيح، الربط، الفلاتر القابلة للبحث، وهذا الدليل. يعمل بدون إنترنت داخل الملف نفسه.', 'Everything in one tool, offline.') + '</p>' +
      '<input type="search" id="guide-q" placeholder="🔍 ' + T('ابحث في الدليل… (إهلاك، ربط، شركاء، نسب)', 'Search the guide…') + '" style="min-width:280px"> ' +
      SEC.map(x => '<a href="#guide-' + x[0] + '" data-guide-link="' + x[0] + '" style="margin:2px;display:inline-block">' + esc(x[1]) + '</a>').join('') + '</div>';
    h += '<div class="card"><h4>🧮 ' + T('حاسبة النسب (ثانوية، مملوءة من بياناتك)', 'Ratio calculator (secondary, prefilled from your data)') + '</h4><div class="row">' +
      [['ca', 'الأصول المتداولة'], ['inv', 'المخزون'], ['cl', 'الالتزامات المتداولة'], ['uncl', 'خصوم غير مصنفة متداول/غير متداول'], ['rev', 'الإيرادات'], ['ni', 'صافي الربح'], ['ta', 'إجمالي الأصول'], ['tl', 'إجمالي الالتزامات'], ['eq', 'حقوق الملكية'], ['ar', 'العملاء'], ['days', 'أيام الفترة الفعلية']] 
        .map(x => '<label>' + x[1] + '<input type="number" id="gr-' + x[0] + '" value="' + (pre[x[0]] === undefined ? '' : pre[x[0]]) + '" style="width:130px"></label>').join('') +
      '</div><button class="b g" id="gr-go">' + T('احسب', 'Calculate') + '</button><div id="gr-out" style="margin-top:8px;line-height:1.9"></div></div>';
    h += SEC.map(x => '<div class="card guide-sec" id="guide-' + x[0] + '" data-guide-text="' + esc(x[1] + ' ' + x[2]) + '"><h4>' + esc(x[1]) + '</h4><p style="line-height:1.95">' + esc(x[2]) + '</p></div>').join('');
    return h;
  }
  function bind() {
    const q = document.getElementById('guide-q'), norm = window.__RHNORM || (s => String(s || '').toLowerCase());
    if (q) q.oninput = () => { const v = norm(q.value); document.querySelectorAll('.guide-sec').forEach(el => { el.style.display = !v || norm(el.dataset.guideText).indexOf(v) >= 0 ? '' : 'none'; }); };
    document.querySelectorAll('[data-guide-link]').forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById('guide-' + a.dataset.guideLink); if (el) el.scrollIntoView({ behavior: 'smooth' }); });
    const gy1=document.getElementById('ga-y1'), gy2=document.getElementById('ga-y2');
    const setY=()=>{window.__GAYEARS={y1:gy1?gy1.value:'',y2:gy2?gy2.value:''}; if(window.__render)window.__render();};
    if(gy1)gy1.onchange=setY; if(gy2)gy2.onchange=setY;
    const gx=document.getElementById('ga-xls'); if(gx)gx.onclick=()=>{const rows=window.__GAEXPORT||[];const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^([=+\-@\t\r])(?![\d.,%]+$)/,"'$1").replace(/"/g,'""')+'"').join(',')).join('\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='financial-analysis.csv';a.click();};
    const gp=document.getElementById('ga-pdf'); if(gp)gp.onclick=()=>{const root=document.getElementById('ga-root'),pr=document.getElementById('printroot');
      if(!root||!pr){window.print();return;} pr.innerHTML='<div class="rp">'+root.innerHTML+'</div>';document.body.classList.add('printing');
      const back=()=>{document.body.classList.remove('printing');window.removeEventListener('afterprint',back);};window.addEventListener('afterprint',back);
      setTimeout(()=>{try{window.print();}catch(e){back();} setTimeout(back,60000);},150);};
    document.querySelectorAll('[data-guide-go]').forEach(b => b.onclick = () => { if (window.__RHGO) window.__RHGO(b.dataset.guideGo); else if (window.__S) { window.__S.tab = b.dataset.guideGo.split(':')[0]; window.__render(); } });
    const go = document.getElementById('gr-go');
    if (go) go.onclick = () => { const v = id => { const e = document.getElementById('gr-' + id); return e ? +e.value || 0 : 0; };
      const r = (a, b, pct) => b ? (pct ? (a / b * 100).toFixed(1) + '%' : (a / b).toFixed(2)) : 'غير محسوب (المقام صفر)';
      const liqB = Math.abs(v('uncl')) > 0.005, days = v('days'), ann = days >= 350 && days <= 366;
      const per = ann ? ' (سنوي)' : ' (فترة ' + (days || 'غير مدخلة') + ' يوم، غير محوّلة لسنوي ولا درجة سنوية)';
      document.getElementById('gr-out').innerHTML =
        (liqB ? 'نسب السيولة: <b>غير متاحة</b> — فيه خصوم غير مصنفة متداول/غير متداول (' + v('uncl') + ') فلا حكم سيولة حتى يكتمل التصنيف' : 'نسبة التداول: <b>' + r(v('ca'), v('cl')) + '</b> | النسبة السريعة: <b>' + r(v('ca') - v('inv'), v('cl')) + '</b>') + ' | هامش صافي الربح: <b>' + r(v('ni'), v('rev'), 1) + '</b><br>' +
        'العائد على الأصول' + per + ': <b>' + r(v('ni'), v('ta'), 1) + '</b> | العائد على حقوق الملكية' + per + ': <b>' + r(v('ni'), v('eq'), 1) + '</b> | الالتزامات/الأصول: <b>' + (v('ta') > 0 ? r(v('tl'), v('ta'), 1) : 'غير محسوب (الأصول ≤ صفر)') + '</b><br>' +
        'أيام تحصيل العملاء: <b>' + (days && v('rev') ? Math.round(v('ar') / v('rev') * days) + ' يوم (على فترة فعلية ' + days + ' يوم)' : 'غير متاحة — اكتب أيام الفترة الفعلية، لا نفترض 365') + '</b>'; };
  }
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['guide2', T('📚 دليل التحليل وشرح الأدوات', '📚 Analysis & tool guide')]); E.views.guide2 = view; E.binds.guide2 = bind;
  window.__GUIDE = { sections: SEC.map(x => x[0]), autoAnalysis };
})();
