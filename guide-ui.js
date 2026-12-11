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
      '<p style="line-height:1.9">' + T('حمّل بياناتك أو اسحب من دفترة وسيظهر التحليل تلقائيًا هنا من نفس أرقام التقرير الشامل، بدون إدخال يدوي.', 'Load your data or pull from Daftra and the analysis appears here automatically, from the comprehensive report figures.') + '</p>' +
      '<button class="b g" data-guide-go="conn">🔌 ' + T('سحب من دفترة (API)', 'Pull from Daftra (API)') + '</button> <button class="b" data-guide-go="files">📁 ' + T('الملفات المحمّلة', 'Loaded files') + '</button></div>';
    let inv = null; try { inv = window.__INVANALYSIS && window.__INVANALYSIS(); } catch (e) { inv = null; }
    const card = (t, v, c) => '<div style="flex:1;min-width:150px;background:' + c + ';color:#fff;border-radius:10px;padding:12px 14px"><div style="font-size:12px;opacity:.9">' + t + '</div><div style="font-size:20px;font-weight:700"><bdi dir="ltr">' + v + '</bdi></div></div>';
    const tbl = (head, rows) => '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:6px;text-align:start">' + h + '</th>').join('') + '</tr>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:5px 6px;border-bottom:1px solid #e3e7f0">' + c + '</td>').join('') + '</tr>').join('') + '</table></div>';
    let h = '<div class="card"><h3>📊 ' + T('التحليل المالي من تقاريرك (تلقائي)', 'Financial analysis from your reports (automatic)') + '</h3>' +
      '<p class="muted">' + T('من نفس قيود وفترة التقرير الشامل: ', 'Same entries and period as the comprehensive report: ') + '<bdi dir="ltr">' + esc(A.from) + ' → ' + esc(A.to) + '</bdi> · ' + A.lines + ' ' + T('سطر. الأرقام مطابقة للتقرير الشامل.', 'lines. Figures match the comprehensive report.') + '</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' +
      card(T('الإيرادات', 'Revenue'), fmt(A.rev), '#2ca02c') + card(T('المصروفات', 'Expenses'), fmt(A.exp), '#d62728') +
      card(A.ni >= 0 ? T('صافي الربح', 'Net profit') : T('صافي الخسارة', 'Net loss'), fmt(A.ni), A.ni >= 0 ? '#0b6e4f' : '#c2185b') +
      card(T('هامش صافي الربح', 'Net margin'), pc(A.margin), '#9467bd') +
      card(T('إجمالي الأصول', 'Total assets'), fmt(A.assets), '#1f77b4') + card(T('إجمالي الالتزامات', 'Total liabilities'), fmt(A.liab), '#7f7f7f') +
      card(T('حقوق الملكية شاملة نتيجة الفترة', 'Equity incl. period result'), fmt(A.equity), '#14285a') + '</div>';
    h += '<h4>' + T('المركز المالي والنسب', 'Position and ratios') + '</h4>' + tbl([T('البند', 'Item'), T('القيمة', 'Value')], [
      [T('الأصول المتداولة', 'Current assets'), fmt(A.currA)], [T('الأصول الثابتة/غير المتداولة', 'Fixed/non-current assets'), fmt(A.fixedA)],
      [T('النقدية والبنك', 'Cash and bank'), fmt(A.cash)], [T('العملاء (ذمم مدينة)', 'Receivables'), fmt(A.receivables)], [T('المخزون بالدفتر', 'Inventory (ledger)'), fmt(A.inventory)],
      [T('الالتزامات المتداولة', 'Current liabilities'), fmt(A.currL)], [T('الالتزامات طويلة الأجل', 'Long-term liabilities'), fmt(A.longL)],
      [T('نسبة التداول', 'Current ratio'), num(A.currentRatio)], [T('النسبة السريعة', 'Quick ratio'), num(A.quickRatio)],
      [T('الالتزامات / الأصول', 'Liabilities / assets'), pc(A.liabAssets)], [T('العائد على الأصول ROA', 'ROA'), pc(A.roa)], [T('العائد على حقوق الملكية ROE', 'ROE'), pc(A.roe)],
      [T('المصروفات / الإيرادات', 'Expenses / revenue'), pc(A.expRatio)], [T('أيام تحصيل العملاء', 'Receivables days'), A.arDays === null ? num(null) : A.arDays + ' ' + T('يوم', 'days')],
      [T('دوران المخزون (تكلفة المبيعات ÷ المخزون)', 'Inventory turnover'), A.invTurn === null ? num(null) : A.invTurn + (A.invDays ? ' · ' + A.invDays + ' ' + T('يوم', 'days') : '')]
    ]);
    if (Math.abs(A.unclA) > 0.01 || Math.abs(A.unclL) > 0.01) h += '<p style="color:#b45309;line-height:1.8">⚠ ' + T('فيه أرصدة مش مصنفة متداول/غير متداول (أصول ' + fmt(A.unclA) + '، التزامات ' + fmt(A.unclL) + ')، فنسب التداول والسريعة غير محسوبة لحد ما التصنيف يكتمل في دليل الحسابات.', 'Some balances are not classified current/non-current, so current/quick ratios are not computed.') + '</p>';
    if (A.months.length > 1) h += '<h4>' + T('مقارنة الشهور (إيرادات ومصروفات وصافي)', 'Monthly comparison') + '</h4>' + tbl([T('الشهر', 'Month'), T('الإيرادات', 'Revenue'), T('المصروفات', 'Expenses'), T('الصافي', 'Net')], A.months.slice(-12).map(m => ['<bdi dir="ltr">' + m.m + '</bdi>', fmt(m.rev), fmt(m.exp), fmt(m.ni)]));
    h += '<h4>' + T('مراكز التكلفة والشركاء والإهلاك والمراجعة', 'Cost centers, partners, depreciation, audit') + '</h4><ul style="line-height:1.95">';
    if (A.ccTop) h += '<li>' + T('أعلى مركز تكلفة ربحًا: ', 'Top cost center: ') + '<b>' + esc(A.ccTop.name) + '</b> · ' + T('إيراد', 'revenue') + ' ' + fmt(A.ccTop.rev) + ' · ' + T('تكلفة', 'cost') + ' ' + fmt(A.ccTop.cost) + ' · ' + T('ربح', 'profit') + ' ' + fmt(A.ccTop.profit) + '</li>';
    if (A.ccBot && A.ccTop && A.ccBot.name !== A.ccTop.name) h += '<li>' + T('أقل مركز تكلفة (أعلى خسارة): ', 'Bottom cost center: ') + '<b>' + esc(A.ccBot.name) + '</b> · ' + T('إيراد', 'revenue') + ' ' + fmt(A.ccBot.rev) + ' · ' + T('تكلفة', 'cost') + ' ' + fmt(A.ccBot.cost) + ' · ' + T('نتيجة', 'result') + ' ' + fmt(A.ccBot.profit) + '</li>';
    if (A.partners.length) h += '<li>' + T('جاري الشركاء (ختامي): ', 'Partners closing: ') + A.partners.map(p => esc(p.name) + ' ' + fmt(p.close)).join('، ') + ' · ' + T('الإجمالي', 'total') + ' ' + fmt(A.partnerTotal) + '</li>';
    if (A.depMissing !== null) h += '<li>' + T('إهلاك غير مسجل حتى نهاية الفترة: ', 'Unrecorded depreciation: ') + '<b>' + fmt(A.depMissing) + '</b></li>';
    h += '<li>' + T('ملاحظات Audit: بنود تحتاج مراجعة ', 'Audit flags: items to review ') + '<b>' + A.audit.bad + '</b> · ' + T('تحذيرات بيانات', 'data warnings') + ' ' + A.audit.warnings + ' · ' + T('فرق توازن المركز المالي', 'balance difference') + ' ' + fmt(A.audit.balanceDiff) + ' · ' + T('عملاء متأخرون', 'overdue clients') + ' ' + fmt(A.audit.cliOverdue) + ' · ' + T('موردون متأخرون', 'overdue suppliers') + ' ' + fmt(A.audit.supOverdue) + '</li>';
    if (inv && (inv.topItem || inv.topSupplier || inv.turn !== null)) h += '<li>' + T('المخزون: قيمة', 'Inventory: value') + ' ' + fmt(inv.total) + (inv.turn !== null && inv.turn !== undefined ? ' · ' + T('دوران', 'turnover') + ' ' + inv.turn + (inv.days ? ' (' + inv.days + ' ' + T('يوم', 'days') + ')' : '') : '') +
      (inv.topItem ? ' · ' + T('أعلى صنف', 'top item') + ': <b>' + esc(inv.topItem.name) + '</b> (' + fmt(inv.topItem.sales) + ')' : '') +
      (inv.topSupplier ? ' · ' + T('أكثر مورد اشترينا منه', 'top supplier') + ': <b>' + esc(inv.topSupplier.name) + '</b> (' + fmt(inv.topSupplier.amt) + ')' : '') + '</li>';
    h += '</ul><button class="b" data-guide-go="full:owner">👑 ' + T('تقرير صاحب رأس المال', 'Owner report') + '</button> <button class="b" data-guide-go="notes">🔎 ' + T('تقارير Audit', 'Audit reports') + '</button> <button class="b" data-guide-go="inv">📦 ' + T('تحليل المخزون', 'Inventory analysis') + '</button></div>';
    return h;
  }
  function view() {
    let A = null; try { A = window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { A = null; }
    const pre = A ? { ca: A.currA, inv: A.inventory, cl: A.currL, rev: A.rev, ni: A.ni, ta: A.assets, tl: A.liab, eq: A.equity, ar: A.receivables } : {};
    let h = autoAnalysis();
    h += '<div class="card"><h3>📚 ' + T('دليل التحليل المالي وشرح الأدوات', 'Financial analysis & tool guide') + '</h3>' +
      '<p class="muted">' + T('كل حاجة في أداة واحدة: تقارير صاحب المال والمحاسب والمراجعة، الإعدادات والمفاتيح، الربط، الفلاتر القابلة للبحث، وهذا الدليل. يعمل بدون إنترنت داخل الملف نفسه.', 'Everything in one tool, offline.') + '</p>' +
      '<input type="search" id="guide-q" placeholder="🔍 ' + T('ابحث في الدليل… (إهلاك، ربط، شركاء، نسب)', 'Search the guide…') + '" style="min-width:280px"> ' +
      SEC.map(x => '<a href="#guide-' + x[0] + '" data-guide-link="' + x[0] + '" style="margin:2px;display:inline-block">' + esc(x[1]) + '</a>').join('') + '</div>';
    h += '<div class="card"><h4>🧮 ' + T('حاسبة النسب (ثانوية، مملوءة من بياناتك)', 'Ratio calculator (secondary, prefilled from your data)') + '</h4><div class="row">' +
      [['ca', 'الأصول المتداولة'], ['inv', 'المخزون'], ['cl', 'الالتزامات المتداولة'], ['rev', 'الإيرادات'], ['ni', 'صافي الربح'], ['ta', 'إجمالي الأصول'], ['tl', 'إجمالي الالتزامات'], ['eq', 'حقوق الملكية'], ['ar', 'العملاء']]
        .map(x => '<label>' + x[1] + '<input type="number" id="gr-' + x[0] + '" value="' + (pre[x[0]] === undefined ? '' : pre[x[0]]) + '" style="width:130px"></label>').join('') +
      '</div><button class="b g" id="gr-go">' + T('احسب', 'Calculate') + '</button><div id="gr-out" style="margin-top:8px;line-height:1.9"></div></div>';
    h += SEC.map(x => '<div class="card guide-sec" id="guide-' + x[0] + '" data-guide-text="' + esc(x[1] + ' ' + x[2]) + '"><h4>' + esc(x[1]) + '</h4><p style="line-height:1.95">' + esc(x[2]) + '</p></div>').join('');
    return h;
  }
  function bind() {
    const q = document.getElementById('guide-q'), norm = window.__RHNORM || (s => String(s || '').toLowerCase());
    if (q) q.oninput = () => { const v = norm(q.value); document.querySelectorAll('.guide-sec').forEach(el => { el.style.display = !v || norm(el.dataset.guideText).indexOf(v) >= 0 ? '' : 'none'; }); };
    document.querySelectorAll('[data-guide-link]').forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById('guide-' + a.dataset.guideLink); if (el) el.scrollIntoView({ behavior: 'smooth' }); });
    document.querySelectorAll('[data-guide-go]').forEach(b => b.onclick = () => { if (window.__RHGO) window.__RHGO(b.dataset.guideGo); else if (window.__S) { window.__S.tab = b.dataset.guideGo.split(':')[0]; window.__render(); } });
    const go = document.getElementById('gr-go');
    if (go) go.onclick = () => { const v = id => { const e = document.getElementById('gr-' + id); return e ? +e.value || 0 : 0; };
      const r = (a, b, pct) => b ? (pct ? (a / b * 100).toFixed(1) + '%' : (a / b).toFixed(2)) : 'غير محسوب (المقام صفر)';
      document.getElementById('gr-out').innerHTML =
        'نسبة التداول: <b>' + r(v('ca'), v('cl')) + '</b> | النسبة السريعة: <b>' + r(v('ca') - v('inv'), v('cl')) + '</b> | هامش صافي الربح: <b>' + r(v('ni'), v('rev'), 1) + '</b><br>' +
        'العائد على الأصول: <b>' + r(v('ni'), v('ta'), 1) + '</b> | العائد على حقوق الملكية: <b>' + r(v('ni'), v('eq'), 1) + '</b> | الالتزامات/الأصول: <b>' + (v('ta') > 0 ? r(v('tl'), v('ta'), 1) : 'غير محسوب (الأصول ≤ صفر)') + '</b><br>' +
        'أيام تحصيل العملاء: <b>' + (v('rev') ? Math.round(v('ar') / v('rev') * 365) + ' يوم' : 'غير محسوب') + '</b>'; };
  }
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['guide2', T('📚 دليل التحليل وشرح الأدوات', '📚 Analysis & tool guide')]); E.views.guide2 = view; E.binds.guide2 = bind;
  window.__GUIDE = { sections: SEC.map(x => x[0]), autoAnalysis };
})();
