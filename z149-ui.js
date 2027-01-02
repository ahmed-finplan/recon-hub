/* z149-ui.js — Ahmed 2027-01-02: organised collapsible menu like accounting
   programs (icon group, items underneath, not all open at once); study &
   explanation group holding standards/taxes/IFRS/SOCPA/FMVA/updates;
   financial analysis in 4 items; accounting reports most-important first
   with كل التقارير inside; audit tools with the main report first.
   No z148 tool/page is removed: the menu is rebuilt from the existing
   entries and any leftover entry is appended, never dropped. */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = d => { if (window.__RHGO) window.__RHGO(d); else if (window.__S) { window.__S.tab = d; window.__render(); } };
  const btns = list => '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">' + list.map(x =>
    '<button type="button" class="btn" data-z149go="' + x[0] + '" style="padding:12px 16px;font-weight:900">' + x[1] + '</button>').join('') + '</div>';
  const bind = root => (root || document).querySelectorAll('[data-z149go]').forEach(b => b.onclick = () => go(b.dataset.z149go));
  const acc = (title, body) => '<details style="border:1px solid #dbe3f0;border-radius:12px;padding:12px 16px;margin:10px 0;background:#fff"><summary style="font-weight:900;cursor:pointer;font-size:17px;color:#14285a">' + title + '</summary><div style="line-height:2;margin-top:8px">' + body + '</div></details>';

  /* ---------------- آخر التحديثات: IFRS + SOCPA حتى 2027 ----------------
     Official sources only (IFRS Foundation / SOCPA), explanation in our
     own words, no protected standard text reproduced. */
  const UPD = [
    ['IFRS 18', 'Presentation and Disclosure in Financial Statements — العرض والإفصاح في القوائم المالية', 'يحل محل IAS 1. مصروفات وإيرادات قائمة الربح أو الخسارة تتقسم 5 فئات: تشغيل Operating، استثمار Investing، تمويل Financing، ضرائب دخل Income Taxes، عمليات متوقفة Discontinued Operations. ومجموعان فرعيان إجباريان: الربح التشغيلي Operating Profit، والربح قبل التمويل وضرائب الدخل. ومقاييس أداء الإدارة Management Performance Measures (MPMs) لازم تتفصح وتتطابق مع أقرب مجموع في المعيار. مثال: إيراد 1,000,000 − مصروفات تشغيل 700,000 = ربح تشغيلي 300,000؛ + دخل استثمار 20,000 = 320,000 قبل التمويل والضريبة؛ − فوائد 50,000 − ضريبة 40,000 = صافي 230,000. Excel: الربح التشغيلي =SUM(إيراد التشغيل)-SUM(مصروفات التشغيل) في خلية لوحده، وMPM زي EBITDA يتطابق: EBITDA 380,000 − إهلاك 80,000 = ربح تشغيلي 300,000. تنبيه سعودي: عرض الزكاة داخل فئة ضرائب الدخل لسه مشروع تعديل (ديسمبر 2026)، مش قاعدة نهائية.', '1/1/2027', 'SOCPA اعتمدته 26/12/2024، والسريان في السعودية للفترات اللي تبدأ 1/1/2027 أو بعده', 'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-18-presentation-and-disclosure-in-financial-statements/'],
    ['IFRS 19', 'Subsidiaries without Public Accountability: Disclosures — الشركات التابعة دون مساءلة عامة: الإفصاحات', 'شركة تابعة مؤهلة (مفيش عليها مساءلة عامة، وأمها بتطبق IFRS كامل في قوائم موحدة متاحة للجمهور) تطبق الاعتراف والقياس الكامل في IFRS، لكن بإفصاحات مخفضة. تعديلات أغسطس 2025 حدّثته ليعكس المعايير الصادرة حتى مايو 2024 ومنها IFRS 18. مثال: تابعة أصولها 50 مليون تقيس المخزون والعملاء زي IFRS الكامل بالظبط، الفرق بس إن إيضاحاتها أقصر. مفيش قيد مختلف؛ الفرق إفصاح بس.', '1/1/2027', 'SOCPA اعتمدت المعيار 26/12/2024 وتعديلات المواءمة 24/12/2025', 'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-19-subsidiaries-without-public-accountability-disclosures/'],
    ['IFRS 9 + IFRS 7', 'Classification and Measurement amendments — تعديلات تصنيف وقياس الأدوات المالية', 'توضيح إمتى الالتزام المالي اللي بيتسدد إلكترونيًا يتشال من الدفاتر قبل تاريخ التسوية بشروط محددة، واختبار SPPI للأصول ذات الشروط الاحتمالية والخصائص المرتبطة بـESG، وإفصاحات أوسع عن أدوات حقوق الملكية المصنفة FVOCI. مثال: دفعت مورد 100,000 بتحويل إلكتروني يوم 30/12 ووصل حسابه 2/1؛ بشروط التعديل ممكن تستبعد الالتزام يوم ما البنك خصم فعليًا ومفيش رجوع. القيد: من ح/ الموردين 100,000 إلى ح/ البنك 100,000 بتاريخ الاستبعاد الصح، مش بتاريخ ما كتبت التحويل.', '1/1/2026', 'SOCPA اعتمدتها وأُعلن 22/10/2024', 'https://socpa.org.sa/Socpa/Media-Center/News/2024/3867.aspx?lang=en-us'],
    ['Annual Improvements Vol. 11', 'Annual Improvements to IFRS Accounting Standards — التحسينات السنوية المجلد 11', 'تعديلات ضيقة توضيحية: IFRS 1 محاسبة التحوط للمطبق لأول مرة، IFRS 7 ربح/خسارة الاستبعاد وإفصاحات مخاطر الائتمان، IFRS 9 سعر المعاملة واستبعاد التزامات الإيجار، IFRS 10 تحديد الوكيل الفعلي De Facto Agent، IAS 7 طريقة التكلفة Cost Method. مثال IAS 7: تدفقات شركة تابعة اتشترت بطريقة التكلفة بتتصنف حسب طبيعتها مش كلها استثمار. Excel: راجع كل تعديل في ورقة لوحده وعلّم اللي يمس شركتك بس.', '1/1/2026', 'SOCPA ذكرت إن طبعتها المعتمدة كما في 1/1/2025 تضمنت تعديلات IASB الصادرة 2024؛ لا تاريخ اعتماد منفصل منشور لهذا المجلد', 'https://www.ifrs.org/projects/completed-projects/2024/annual-improvements-vol-11/'],
    ['IAS 21', 'Lack of Exchangeability — عدم قابلية الصرف', 'منهج موحد: العملة قابلة للصرف ولا لا؟ لو لا، إزاي تقدّر سعر الصرف اللي تستخدمه وإيه الإفصاح. مثال: عندك مستحق بعملة أجنبية 10,000 ومفيش سوق صرف رسمي شغال؛ تقدّر السعر من معاملات قابلة للملاحظة وتفصح عن الحكم والمخاطر. القيد فرق عملة: من ح/ فروق عملة إلى ح/ المستحق لو السعر المقدر نزل قيمة الأصل.', '1/1/2025', 'لا إعلان اعتماد SOCPA منفصل بتاريخ محدد منشور؛ لا يُنسب تاريخ دون مصدر', 'https://www.ifrs.org/issued-standards/list-of-standards/ias-21-the-effects-of-changes-in-foreign-exchange-rates/'],
    ['IFRS 9 + IFRS 7 (PPA)', 'Nature-dependent Electricity Contracts — عقود الكهرباء المعتمدة على الطبيعة', 'توضيح اختبار الاستخدام الذاتي Own-Use لعقود شراء كهرباء كميتها بتتغير حسب الطقس، والسماح بتعيين مبلغ اسمي متغير كبند متحوط له، وإفصاحات IFRS 7 عن أثر العقود. مثال: مصنع بيشتري كهرباء من مزرعة رياح حسب الإنتاج؛ لو بيستهلكها فعلًا في تشغيله ممكن يفضل العقد خارج المشتقات بشروط التعديل بدل ما يتقاس بالقيمة العادلة كل فترة.', '1/1/2026', 'SOCPA اعتمدتها وأُعلن 20/7/2025', 'https://www.ifrs.org/news-and-events/news/2024/12/iasb-updates-accounting-standards-nature-dependent-electricity-contracts/'],
    ['IFRS for SMEs 3rd ed.', 'IFRS for SMEs Accounting Standard, Third Edition — معيار المنشآت الصغيرة والمتوسطة، الإصدار الثالث', 'تحديث شامل بيقرب المعيار من IFRS الكامل مع الحفاظ على التبسيط: القسم 2 المفاهيم، 9 التوحيد، 11 الأدوات المالية، 19 تجميع الأعمال والشهرة، 23 الإيراد من العقود مع العملاء. مثال قسم 23: شركة صغيرة باعت بضاعة مع تركيب؛ الإيراد يتوزع على البضاعة والتركيب حسب سعر بيع كل واحد لوحده، زي منطق IFRS 15 بس مبسط. Excel: جدول توزيع سعر المعاملة = الإجمالي × (سعر كل التزام ÷ مجموع الأسعار).', '1/1/2027', 'SOCPA اعتمدته 24/12/2025 مع تطبيق مبكر مسموح ومراعاة تعديلات وثيقة الاعتماد السعودية', 'https://www.ifrs.org/news-and-events/news/2025/02/iasb-issues-major-update-smes-accounting-standard/'],
    ['IAS 21 (Hyperinflation)', 'Translation to a Hyperinflationary Presentation Currency — الترجمة إلى عملة عرض ذات تضخم جامح', 'قواعد ترجمة القوائم من عملة وظيفية غير جامحة التضخم لعملة عرض جامحة التضخم والحالة العكسية، مع إفصاحات وتعديلات تابعة في IAS 29 وIFRS 19. مثال: شركة عملتها الوظيفية ريال وبتعرض بعملة بلد تضخمه جامح؛ النتائج تترجم بمنهج التعديل بدل أسعار تاريخية مشوهة.', '1/1/2027', 'SOCPA اعتمدتها 24/12/2025 مع تطبيق مبكر مسموح', 'https://www.ifrs.org/news-and-events/news/2025/11/iasb-issues-amendments-ias-21/'],
    ['IAS 28', 'Fair Value Option — خيار القيمة العادلة للاستثمارات في الشركات الزميلة والمشروعات المشتركة', 'توضيح مين يحق له يختار القيمة العادلة بدل طريقة حقوق الملكية Equity Method بما يتوافق مع IFRS 18: المنشآت اللي نشاطها الرئيسي الاستثمار في أنواع معينة من الأصول. مثال: صندوق استثمار عنده حصة 25% في شركة؛ لو نشاطه الرئيسي الاستثمار يقدر يقيسها بالقيمة العادلة من خلال الربح أو الخسارة بدل ما يلتقط حصته من أرباحها سطر بسطر.', 'عند أول تطبيق IFRS 18 (عمليًا 1/1/2027)', 'SOCPA اعتمدتها وأُعلن 7/9/2026', 'https://socpa.org.sa/Socpa/Media-Center/News/2026/6600.aspx?lang=en-us'],
    ['IAS 37 (مشروع)', 'Provisions — Targeted Improvements — تحسينات مستهدفة للمخصصات (لم تصدر نهائيًا)', 'لسه مشروع: في ديسمبر 2026 قرر IASB إتمام تعديلات تحسّن متى يُعترف بالمخصص، والتكاليف الداخلة في قياسه، ومعدل الخصم، مع متطلبات خاصة بالرسوم Levies. الإصدار متوقع الربع الثاني 2027 والسريان المقترح 1/1/2029. ما تطبقش حاجة منه دلوقتي؛ اشتغل بـIAS 37 الحالي: مخصص بس لما فيه التزام حالي واحتمال خروج موارد وتقدير موثوق.', 'متوقع 1/1/2029 — لم يصدر نهائيًا', 'لا اعتماد؛ مفيش معيار نهائي بعد', 'https://www.ifrs.org/projects/work-plan/provisions/'],
    ['IFRS 20', 'Regulatory Assets and Regulatory Liabilities — الأصول والالتزامات التنظيمية', 'معيار جديد للمنشآت الخاضعة لنوع محدد من تنظيم الأسعار، بيحل محل IFRS 14، صدر مايو 2026 لكنه مش ساري في 2027. مثال: شركة مرافق سعرها محدد من منظم؛ فروق التوقيت بين التكلفة المسموحة والإيراد المحصل بتتسجل أصل أو التزام تنظيمي. لا تطبيق قبل سريانه.', '1/1/2029', 'لا اعتماد SOCPA ظاهر حتى تاريخ الإعداد', 'https://www.ifrs.org/news-and-events/news/2026/05/iasb-issues-ifrs-20/']
  ];
  function updatesView() {
    let h = '<div class="card" style="line-height:2"><h3>🆕 آخر التحديثات — IFRS وSOCPA حتى 2027</h3>' +
      '<p>دي أحدث تحديثات المعايير المحاسبية من مصادر رسمية بس: <b>IFRS Foundation</b> و<b>SOCPA</b> الهيئة السعودية للمراجعين والمحاسبين. الشرح بأسلوبنا وبأمثلة، والنص الرسمي الكامل عند المصدر في رابط كل تحديث — اضغط أي معيار يفتح شرحه الكامل بحالاته وExcel وقيوده ومكانه في القوائم.</p>' +
      btns([['standards', '📚 كل المعايير — اضغط أي معيار'], ['socpa', '🇸🇦 SOCPA — آخر تحديث في السعودية'], ['ifrsall', '🌍 IFRS وIAS — كل المعايير والحالات'], ['saudtax', '🧾 الضرائب السعودية كاملة']]) +
      '<p><b>الخلاصة بسرعة:</b> ساري 2026: تعديلات IFRS 9/7، التحسينات السنوية مجلد 11، عقود الكهرباء. ساري 2027: IFRS 18 وIFRS 19 وIFRS for SMEs الإصدار الثالث وترجمة IAS 21 وتعديل IAS 28. مش ساري 2027: IAS 37 المستهدف وIFRS 20 (2029). وعرض الزكاة تحت IFRS 18 لسه مشروع تعديل، ما تثبتوش كقاعدة نهائية.</p></div>';
    UPD.forEach(u => {
      const _m = u[0].match(/^(IFRS|IAS) \d+/); const stdKey = _m && _m[0] !== 'IFRS 20' ? _m[0] : ''; // IFRS 20 not in standards list yet (2029)
      h += acc('🆕 ' + esc(u[0]) + ' — ' + esc(u[1]) + ' <span style="color:#b45309">| سريان: ' + esc(u[3]) + '</span>',
        '<p>' + esc(u[2]) + '</p><p><b>تاريخ السريان:</b> ' + esc(u[3]) + ' (للفترات السنوية اللي تبدأ في التاريخ ده أو بعده، والتطبيق المبكر مسموح ما لم يُذكر خلافه).<br><b>اعتماد SOCPA:</b> ' + esc(u[4]) + '.<br><b>المصدر الرسمي:</b> <a href="' + esc(u[5]) + '" target="_blank" rel="noopener">' + esc(u[5]) + '</a></p>' +
        (stdKey ? '<button type="button" class="btn" data-z149std="' + esc(stdKey) + '" style="padding:10px 16px;font-weight:900">📚 افتح شرح ' + esc(stdKey) + ' الكامل بحالاته</button>' : ''));
    });
    return h;
  }
  function updatesBind() {
    bind(document);
    document.querySelectorAll('[data-z149std]').forEach(b => b.onclick = () => {
      try { localStorage.setItem('rh_std_open', b.dataset.z149std); } catch (e) {}
      go('ifrsall');
    });
  }

  /* ---------------- FMVA: النمذجة والتقييم المالي ---------------- */
  function fmvaView() {
    let h = '<div class="card" style="line-height:2"><h3>🎯 FMVA — Financial Modeling &amp; Valuation Analyst — النمذجة والتقييم المالي</h3>' +
      '<p>الـFMVA شهادة في بناء النماذج المالية والتقييم على Excel. هنا الشرح كامل بأسلوبنا وبأمثلة بالأرقام، وكل جزء مربوط بأداة موجودة فعلًا في Recon Hub تضغطها وتطبق. دي مش نسخة من منهج أي جهة؛ دي خريطة مذاكرة وتطبيق.</p>' +
      btns([['guide2', '📊 التحليل المالي بأرقامك — اضغط أي نسبة'], ['valuation', '💎 التقييم Valuation — DCF ومضاعفات'], ['ccc', '🔄 دورة تحويل النقدية CCC'], ['tvm', '⏳ PV وFV وNPV والخصم الضمني'], ['training', '📝 صفحات التدريب والأسئلة'], ['faguide', '📖 شرح التحليل المالي كامل']]) + '</div>';
    h += acc('1) القوائم الثلاث وربطها — Three-Statement Model',
      '<p>قائمة الدخل Income Statement بتقول كسبت كام، الميزانية Balance Sheet بتقول عندك إيه وعليك إيه، والتدفقات Cash Flow بتقول الكاش دخل وخرج منين. الربط: صافي الربح من قائمة الدخل يروح حقوق الملكية في الميزانية، والإهلاك مصروف غير نقدي يرجع يضاف في التدفقات، وشراء أصل يظهر أصل في الميزانية وخروج كاش استثماري.</p>' +
      '<p><b>مثال كامل:</b> مبيعات 1,000,000، تكلفة 600,000، مصروفات 200,000 منها إهلاك 50,000، فائدة 20,000، ضريبة 27,000. صافي الربح = 1,000,000 − 600,000 − 200,000 − 20,000 − 27,000 = 153,000. الكاش التشغيلي يبدأ 153,000 + إهلاك 50,000 = 203,000 قبل تغير العملاء والمخزون والموردين. لو العملاء زادوا 80,000 والمخزون زاد 40,000 والموردين زادوا 30,000: كاش تشغيلي = 203,000 − 80,000 − 40,000 + 30,000 = 113,000.</p>' +
      '<p><b>Excel خلية خلية:</b> صافي الربح <code>=B2-B3-B4-B5-B6</code>، الكاش التشغيلي <code>=صافي_الربح+الإهلاك-زيادة_العملاء-زيادة_المخزون+زيادة_الموردين</code>. وميزانية لازم توازن: أصول = التزامات + حقوق ملكية، وفحصها <code>=IF(ROUND(الأصول-الالتزامات-حقوق_الملكية,2)=0,"متوازنة","فيه غلطة")</code>.</p>');
    h += acc('2) بناء النموذج على Excel — Modeling Best Practices',
      '<p>قواعد النموذج النضيف: مدخلات Inputs في مكان واحد بلون مميز، حسابات Calculations من غير أرقام مكتوبة جوه المعادلات، مخرجات Outputs لوحدها، وكل افتراض Assumption له مصدر وتاريخ. مثال: نمو المبيعات 10% يتحط في خلية افتراض واحدة، ومبيعات السنة الجاية <code>=مبيعات_السنة_دي*(1+نمو)</code>، فتغيير الافتراض يغير النموذج كله. الغلطة القاتلة: تكتب 1.10 جوه عشرين معادلة وتنسى واحدة.</p>' +
      '<p><b>حالة:</b> مبيعات 1,000,000 ونمو 10% وهامش إجمالي 40%: مبيعات جاية 1,100,000 وربح إجمالي 440,000. لو النمو بقى 5% بس: 1,050,000 وربح 420,000. الفرق 20,000 من افتراض واحد — عشان كده الافتراضات تتكتب وتتشرح.</p>');
    h += acc('3) التقييم بالتدفقات المخصومة — DCF Valuation',
      '<p>قيمة الشركة Enterprise Value هي القيمة الحالية لتدفقاتها الحرة المستقبلية Free Cash Flow مخصومة بتكلفة رأس المال WACC، زائد قيمة نهائية Terminal Value. التدفق الحر = EBIT×(1−ضريبة) + إهلاك − مصروفات رأسمالية Capex − زيادة رأس المال العامل.</p>' +
      '<p><b>مثال كامل:</b> تدفق حر 121,000 كل سنة 5 سنين ومعدل خصم 10%: القيمة الحالية = 121,000 × معامل القسط 3.7908 = 458,685. Excel: <code>=PV(10%,5,-121000)</code> أو <code>=NPV(10%,B2:B6)</code> لو التدفقات في B2:B6. وبعدين قيمة حقوق الملكية = قيمة الشركة − صافي الدين (ديون − كاش). لو صافي الدين 100,000: حقوق الملكية 358,685، ولو الأسهم 10,000 سهم: السهم 35.87.</p>' +
      '<p><b>إمتى ما تستخدمهاش لوحدها؟</b> لو التدفقات متقلبة جدًا أو الشركة خسرانة ولسه بتبني، DCF بيبقى حساس لأي افتراض؛ قارنه بالمضاعفات وبقيمة الأصول. افتح صفحة التقييم وطبق بأرقامك.</p>');
    h += acc('4) المضاعفات — Trading Comparables / Multiples',
      '<p>EV/EBITDA يعني قيمة الشركة كام ضعف ربحها التشغيلي قبل الإهلاك، وP/E سعر السهم على ربحيته. مثال: EBITDA 300,000 ومضاعف شركات مشابهة 8 مرات: قيمة الشركة 2,400,000. لو صافي الدين 400,000: حقوق الملكية 2,000,000. Excel: <code>=EBITDA*المضاعف-صافي_الدين</code>.</p>' +
      '<p><b>الغلطة الشائعة:</b> تقارن بشركات مختلفة في النمو والمخاطر والحجم من غير تعديل، أو تستخدم ربح سنة استثنائية. طبّع الربح الأول: شيل البنود غير المتكررة وراتب مالك أعلى من السوق وإيجار طرف ذي علاقة.</p>');
    h += acc('5) الحساسية والسيناريوهات — Sensitivity &amp; Scenarios',
      '<p>جدول الحساسية بيوريك القيمة بتتغير إزاي لو الافتراض اتغير. مثال: قيمة شركة 2,400,000 عند مضاعف 8؛ عند 6 تبقى 1,800,000 وعند 10 تبقى 3,000,000. Excel: Data ← What-If Analysis ← Data Table، أو معادلات مباشرة <code>=$EBITDA*مضاعف_الصف</code> وتسحبها. والسيناريوهات: متشائم وأساسي ومتفائل، كل واحد بافتراضاته مكتوبة، مش رقم واحد وخلاص.</p>');
    h += acc('6) النسب والتحليل — Ratio Analysis',
      '<p>السيولة Liquidity: النسبة الحالية = أصول متداولة ÷ التزامات متداولة. الربحية Profitability: هامش صافي = صافي ربح ÷ مبيعات. الرفع Leverage: دين ÷ حقوق ملكية. مثال: أصول متداولة 920,000 والتزامات متداولة 580,000: النسبة الحالية 1.59. Excel: <code>=920000/580000</code>. اضغط أي نسبة في صفحة التحليل المالي يفتح شرحها الكامل: ليه البسط فوق والمقام تحت، وإمتى النسبة تخدعك.</p>');
    h += acc('7) خطة مذاكرة عملية — إزاي تذاكرها هنا',
      '<p>بالترتيب: أولًا القوائم الثلاث وربطها بمثال فوق، ثانيًا النسب من صفحة التحليل، ثالثًا PV/FV/NPV من صفحة القيمة الزمنية، رابعًا DCF والمضاعفات من صفحة التقييم بأرقام شركة حقيقية محملة، خامسًا الحساسية بتغيير افتراض واحد كل مرة وتسجيل أثره. كل خطوة: اقرأ الشرح، طبّق على Excel بإيدك، وبعدين جاوب أسئلة التدريب. المشاهدة لوحدها مش مهارة؛ التطبيق بالأرقام هو المهارة.</p>');
    return h;
  }

  E.views.updates = updatesView; E.binds.updates = updatesBind;
  E.views.fmva = fmvaView; E.binds.fmva = () => bind(document);
  E.tabs.push(['updates', '🆕 آخر التحديثات IFRS وSOCPA']);
  E.tabs.push(['fmva', '🎯 FMVA النمذجة والتقييم']);

  /* ---------------- organised menu (no entry dropped) ---------------- */
  const old = Array.isArray(E.menu) ? E.menu : [];
  const byKey = {};
  old.forEach(m => { if (m[0] !== '#' && !byKey[m[0]]) byKey[m[0]] = m; });
  const item = (key, ar, en2) => byKey[key] ? [key, ar || byKey[key][1], en2 || byKey[key][2]] : [key, ar, en2];
  const G = (ar, en2, items) => [['#', ar, en2]].concat(items);
  const menu = [].concat(
    G('🏠 نظرة عامة', '🏠 Overview', [
      item('home'), item('pindb'), item('full:owner'), item('full:acct')]),
    G('📒 المحاسبة والتقارير', '📒 Accounting & reports', [
      item('acct:cls', '📊 الميزانية وقائمة الدخل — أهم تقرير', '📊 Balance sheet & income — main report'),
      item('acct:bs'), item('acct:is'), item('acct:tb'), item('cfs'), item('expr'),
      item('full'), item('cmp2'), item('acct:tax'),
      item('reports', '📑 كل التقارير', '📑 All reports'),
      item('acct', '📒 كل تقارير المحاسبة', '📒 All accounting reports')]),
    G('📊 التحليل المالي', '📊 Financial analysis', [
      item('guide2', '📊 النسب والقوائم — التحليل المالي', '📊 Ratios & statements — financial analysis'),
      item('valuation', '💎 التقييم Valuation', '💎 Valuation'),
      item('ccc', '🔄 دورة تحويل النقدية CCC', '🔄 Cash conversion cycle CCC'),
      item('explainall', '📖 شرح التحليل وكل الأدوات — صفحة واحدة', '📖 Analysis & all tools explained — one page')]),
    G('🔎 أدوات المراجعة', '🔎 Audit tools', [
      item('notes', '🔎 تقرير المراجعة والملاحظات — أهم تقرير مراجعة', '🔎 Audit & review notes — main audit report'),
      item('fu'), item('invaudit'), item('verify'), item('integ'), item('tbc'), item('recon'),
      item('suggest129'), item('custody129'), item('auto'), item('recur'), item('duckchart'),
      item('export129'), item('lossb'), item('assum'), item('sales'), item('inv'), item('isup')]),
    G('🎓 المذاكرة والشرح', '🎓 Study & explanation', [
      item('standards', '📚 المعايير — اضغط أي معيار', '📚 Standards — click any standard'),
      item('ifrsall', '🌍 IFRS وIAS — كل المعايير والحالات والمواد', '🌍 IFRS & IAS — all standards, cases & articles'),
      item('socpa', '🇸🇦 SOCPA — آخر تحديث في السعودية', '🇸🇦 SOCPA — latest Saudi update'),
      item('saudtax', '🧾 الضرائب السعودية كاملة — اضغط أي ضريبة', '🧾 Saudi taxes — click any tax'),
      item('updates', '🆕 آخر التحديثات — IFRS وSOCPA حتى 2027', '🆕 Latest updates — IFRS & SOCPA to 2027'),
      item('fmva', '🎯 FMVA — النمذجة والتقييم المالي', '🎯 FMVA — financial modeling & valuation'),
      item('learn', '🎓 مذاكرة وتعليم — كل التعليم هنا', '🎓 Study & education — all learning here'),
      item('training', '📝 صفحات التدريب والأسئلة', '📝 Training pages & questions'),
      item('ifrs16', '🏢 IFRS 16 الإيجار — كل الحالات', '🏢 IFRS 16 Leases — all cases'),
      item('tvm', '⏳ PV وFV وNPV والخصم الضمني', '⏳ PV, FV, NPV & implicit rate')]),
    G('📈 المشاريع والعقود', '📈 Projects & contracts', [
      item('projd'), item('pinct'), item('coll'), item('acs')]),
    G('👥 الموظفون والموارد البشرية HR', '👥 Employees & HR', [
      item('hr'), item('payroll'), item('staff')]),
    G('🛠️ الأدوات', '🛠️ Tools', [
      item('ai'), item('imp'), item('invread'), item('feas'), item('fs'),
      item('loans'), item('merge'), item('mig'), item('dfp'), item('qyd')]),
    G('⚙️ الإعدادات', '⚙️ Settings', [
      item('div'), item('dep'), item('act'), item('guide'), item('settings')])
  );
  // guarantee: every pre-existing entry survives, even if not placed above
  const placed = new Set(menu.map(m => m[0]));
  const leftover = old.filter(m => m[0] !== '#' && !placed.has(m[0]));
  if (leftover.length) menu.push(['#', '🧩 أدوات أخرى', '🧩 More tools'], ...leftover);
  E.menu = menu;
  window.__RH_Z149 = { menuCount: menu.length, groups: menu.filter(m => m[0] === '#').length, updates: UPD.length, leftover: leftover.length };
})();
