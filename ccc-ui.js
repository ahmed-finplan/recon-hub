/* ccc-ui.js - أداة دورة تحويل النقدية Cash Conversion Cycle (CCC)
   من نفس أرقام التحليل المالي المحمّلة (__RHANALYSIS) مع إدخال يدوي وماذا-لو،
   وشرح كامل للفهم بأسهم ومصطلحات إنجليزي ← عربي. لا شيء يُرسل أو يُرحّل. */
(function () {
  'use strict';
  const en = () => !!(window.I18N && I18N.en && I18N.en());
  const H = () => window.__H || { esc: s => String(s == null ? '' : s), fmt: n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) };
  const esc = s => H().esc(s), fmt = n => H().fmt(n);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : null; };
  const term = (e, a) => '<bdi dir="ltr" style="font-weight:800;color:#14285a">' + e + '</bdi> <span style="color:#b45309;font-weight:900">←</span> <b>' + a + '</b>';
  const arw = '<span style="color:#b45309;font-weight:900"> ← </span>';
  const card = (t, b) => '<div class="card"><h4 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px">' + t + '</h4><div style="line-height:2;font-size:15px">' + b + '</div></div>';
  const acc = (title, body, open) => '<details class="ccc-item" style="border:1px solid #e3e7f0;border-radius:8px;margin:6px 0;background:#fff"' + (open ? ' open' : '') + '><summary style="cursor:pointer;padding:9px 12px;font-weight:800;color:#14285a">' + title + ' <span style="color:#b45309">▾ اضغط للشرح</span></summary><div style="padding:4px 14px 12px;line-height:2">' + body + '</div></details>';
  const ex = b => '<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px 12px;margin:8px 0"><b>مثال بالأرقام:</b> ' + b + '</div>';
  const warn = b => '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px 12px;margin:8px 0"><b>خد بالك:</b> ' + b + '</div>';
  const flow = steps => '<div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 12px;margin:8px 0;font-weight:700">' + steps.join(arw) + '</div>';

  // الحساب النقي (قابل للاختبار): المدخلات أرصدة + تدفقات فترة + أيام الفترة
  function calc(i) {
    const days = i.days > 0 ? i.days : 365;
    const dio = i.cogs > 0 && i.inv >= 0 ? R2(i.inv / i.cogs * days) : null;
    const dso = i.rev > 0 && i.ar >= 0 ? R2(i.ar / i.rev * days) : null;
    const dpoBase = i.purchases > 0 ? i.purchases : i.cogs; // الصح: المشتريات الآجلة، والبديل تكلفة المبيعات مع التنبيه
    const dpo = dpoBase > 0 && i.ap >= 0 ? R2(i.ap / dpoBase * days) : null;
    const opCycle = dio !== null && dso !== null ? R2(dio + dso) : null;
    const ccc = opCycle !== null && dpo !== null ? R2(opCycle - dpo) : null;
    const dailyCogs = i.cogs > 0 ? R2(i.cogs / days) : null;
    const dailyRev = i.rev > 0 ? R2(i.rev / days) : null;
    const dailyPur = dpoBase > 0 ? R2(dpoBase / days) : null;
    // الكاش المحبوس: مخزون + عملاء − تمويل الموردين
    const tied = R2((i.inv || 0) + (i.ar || 0) - (i.ap || 0));
    // ماذا لو: أيام مستهدفة ← كاش يتحرر (+) أو يُحتاج (−)
    const whatIf = (cur, tgt, daily) => (cur === null || tgt === null || tgt === undefined || daily === null) ? null : R2((cur - tgt) * daily);
    const freeInv = whatIf(dio, i.tDio, dailyCogs);
    const freeAr = whatIf(dso, i.tDso, dailyRev);
    const freeAp = (dpo === null || i.tDpo === null || i.tDpo === undefined || dailyPur === null) ? null : R2((i.tDpo - dpo) * dailyPur); // زيادة أيام الموردين تحرر كاش
    const freeTotal = (freeInv === null && freeAr === null && freeAp === null) ? null : R2((freeInv || 0) + (freeAr || 0) + (freeAp || 0));
    const newCcc = (i.tDio != null && i.tDso != null && i.tDpo != null) ? R2(i.tDio + i.tDso - i.tDpo) : null;
    const rate = i.rate > 0 ? i.rate : null;
    return { days, dio, dso, dpo, opCycle, ccc, dailyCogs, dailyRev, dailyPur, tied,
      invTurn: i.inv > 0 && i.cogs > 0 ? R2(i.cogs / i.inv) : null,
      arTurn: i.ar > 0 && i.rev > 0 ? R2(i.rev / i.ar) : null,
      apTurn: i.ap > 0 && dpoBase > 0 ? R2(dpoBase / i.ap) : null,
      dpoBaseIsPurchases: i.purchases > 0,
      freeInv, freeAr, freeAp, freeTotal, newCcc,
      financeSaving: freeTotal !== null && rate ? R2(freeTotal * rate / 100) : null,
      tiedCost: rate ? R2(tied * rate / 100) : null };
  }

  const ST = { manual: null, msg: '' };
  function analysis() { try { return window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { return null; } }
  function defaults() {
    const A = analysis();
    if (A && (A.rev > 0 || A.cogs > 0)) return { src: 'loaded', inv: A.inventory || 0, ar: A.receivables || 0, ap: A.payables || 0,
      rev: A.rev || 0, cogs: A.cogs || 0, purchases: 0, days: A.pDays || 365, rate: 8, from: A.from, to: A.to, lines: A.lines };
    // مثال تعليمي لما مفيش بيانات محمّلة: DIO 45 + DSO 60 − DPO 30 = CCC 75
    return { src: 'example', inv: 450000, ar: 600000, ap: 300000, rev: 3650000, cogs: 3650000, purchases: 3650000, days: 365, rate: 8 };
  }
  function inputs() { return Object.assign(defaults(), ST.manual || {}); }

  function bar(r) {
    if (r.dio === null || r.dso === null || r.dpo === null) return '';
    const total = Math.max(r.opCycle, r.dpo, 1);
    const seg = (w, c, label) => '<div style="width:' + Math.max(2, w / total * 100) + '%;background:' + c + ';color:#fff;text-align:center;padding:6px 2px;font-weight:800;font-size:13px;overflow:hidden;white-space:nowrap">' + label + '</div>';
    return '<div style="margin:10px 0"><div style="display:flex;border-radius:8px;overflow:hidden;direction:ltr">' +
      seg(r.dio, '#b45309', 'DIO ' + fmt(r.dio)) + seg(r.dso, '#14285a', 'DSO ' + fmt(r.dso)) + '</div>' +
      '<div style="display:flex;border-radius:8px;overflow:hidden;direction:ltr;margin-top:4px">' +
      seg(r.dpo, '#15803d', 'DPO ' + fmt(r.dpo)) +
      (r.ccc > 0 ? seg(r.ccc, '#c2185b', 'CCC ' + fmt(r.ccc) + ' يوم كاش محبوس') : '') + '</div>' +
      '<p style="font-size:13px;color:#475569">الشريط اللي فوق: من شراء البضاعة لحد تحصيل العميل (دورة التشغيل ' + fmt(r.opCycle) + ' يوم). اللي تحت: المورد بيستنى ' + fmt(r.dpo) + ' يوم، والفرق الوردي هو أيام حبس الكاش على حسابك.</p></div>';
  }

  function interpret(r) {
    if (r.ccc === null) return 'الأرقام ناقصة لحساب الدورة: محتاج مخزون وعملاء وموردين وإيرادات وتكلفة مبيعات لفترة واحدة.';
    if (r.ccc < 0) return 'الدورة سالبة (' + fmt(r.ccc) + ' يوم): بتقبض من العميل قبل ما تدفع للمورد، يعني الموردين بيموّلوا شغلك. ممتاز للكاش، بس راقب إن تأخير الموردين ما يقطعش التوريد أو يرفع الأسعار عليك.';
    if (r.ccc <= 30) return 'الدورة قصيرة (' + fmt(r.ccc) + ' يوم): الكاش بيرجع بسرعة، والتمويل المطلوب لرأس المال العامل محدود.';
    if (r.ccc <= 90) return 'الدورة متوسطة (' + fmt(r.ccc) + ' يوم): كل يوم تقليله من المخزون أو التحصيل بيحرر كاش فورًا (شوف «ماذا لو» تحت).';
    return 'الدورة طويلة (' + fmt(r.ccc) + ' يوم): الكاش محبوس مدة طويلة، وده غالبًا سبب ضغط السيولة حتى لو فيه ربح على الورق. ابدأ بأكبر مكوّن في الأيام.';
  }

  function view() {
    if (en()) return '<div class="card"><h3>🔄 Cash Conversion Cycle (CCC)</h3><p style="line-height:1.9">This tool page is written in Arabic with every English term followed by an arrow to its Arabic meaning. Switch the language to Arabic to use it in full.</p></div>';
    const i = inputs(), r = calc(i);
    const inp = (id, label, v) => '<label style="display:block;margin:6px 0"><b>' + label + '</b><br><input id="ccc-' + id + '" type="number" step="any" value="' + (v == null ? '' : v) + '" style="width:100%;max-width:280px;padding:8px;border:1px solid #cbd5e1;border-radius:8px"></label>';
    let h = '<div class="card"><h3>🔄 أداة دورة تحويل النقدية — ' + term('Cash Conversion Cycle (CCC)', 'دورة تحويل النقدية') + '</h3>' +
      '<p style="line-height:2">يعني إيه؟ من يوم ما تدفع للمورد لحد يوم ما تقبض من العميل، الكاش محبوس كام يوم على حسابك؟ كل ما الأيام قلّت، الكاش رجع أسرع واحتجت تمويل أقل.</p>' +
      flow(['تدفع للمورد', 'بضاعة في المخزون DIO', 'تبيع آجل', 'تحصّل من العميل DSO', 'الكاش رجع']) +
      '<p><b>المعادلة:</b> CCC = DIO + DSO − DPO &nbsp;|&nbsp; دورة التشغيل = DIO + DSO</p>' +
      (i.src === 'loaded'
        ? '<p style="color:#15803d;font-weight:700">الأرقام من بياناتك المحمّلة (' + esc(i.from || '') + ' ← ' + esc(i.to || '') + '، ' + fmt(i.lines || 0) + ' سطر، نفس أرقام التحليل المالي). عدّل أي رقم يدويًا لو عايز تجرب.</p>'
        : '<p style="color:#b45309;font-weight:700">مفيش بيانات محمّلة، فالأرقام دي مثال تعليمي. حمّل قيودك أو اكتب أرقامك مكانها.</p>') + '</div>';

    h += card('1) أرقامك — عدّل واضغط احسب',
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px">' +
      inp('inv', 'المخزون (رصيد) — Inventory', i.inv) + inp('ar', 'العملاء ذمم مدينة (رصيد) — Receivables', i.ar) +
      inp('ap', 'الموردون ذمم دائنة (رصيد) — Payables', i.ap) + inp('rev', 'الإيرادات في الفترة — Revenue', i.rev) +
      inp('cogs', 'تكلفة المبيعات في الفترة — COGS', i.cogs) + inp('purchases', 'المشتريات الآجلة في الفترة (اختياري، الصح لـDPO) — Credit Purchases', i.purchases || '') +
      inp('days', 'أيام الفترة — Period Days', i.days) + inp('rate', 'تكلفة التمويل % سنويًا (لحساب تكلفة الحبس) — Financing Rate %', i.rate) +
      '</div><button id="ccc-calc" style="background:#14285a;color:#fff;border:0;border-radius:8px;padding:10px 22px;font-weight:800;cursor:pointer">احسب الدورة</button> ' +
      '<button id="ccc-reset" style="background:#fff;color:#14285a;border:1px solid #14285a;border-radius:8px;padding:10px 18px;font-weight:800;cursor:pointer">ارجع لأرقام البيانات المحمّلة</button>' +
      (ST.msg ? '<p style="color:#15803d;font-weight:700">' + esc(ST.msg) + '</p>' : ''));

    const kpi = (t, v, sub) => '<div style="flex:1;min-width:150px;background:#f8fafc;border:1px solid #e3e7f0;border-radius:10px;padding:12px;text-align:center"><div style="font-weight:800;color:#14285a">' + t + '</div><div style="font-size:26px;font-weight:900;color:#b45309">' + v + '</div><div style="font-size:13px;color:#475569;line-height:1.7">' + sub + '</div></div>';
    h += card('2) النتيجة — اضغط على أي مكوّن تحت يفتح شرحه',
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      kpi('DIO أيام المخزون', r.dio === null ? '—' : fmt(r.dio) + ' يوم', 'مخزون ÷ تكلفة المبيعات × أيام الفترة<br>دوران المخزون ' + (r.invTurn === null ? '—' : fmt(r.invTurn) + ' مرة')) +
      kpi('DSO أيام التحصيل', r.dso === null ? '—' : fmt(r.dso) + ' يوم', 'عملاء ÷ إيرادات × أيام الفترة<br>دوران العملاء ' + (r.arTurn === null ? '—' : fmt(r.arTurn) + ' مرة')) +
      kpi('DPO أيام السداد', r.dpo === null ? '—' : fmt(r.dpo) + ' يوم', 'موردون ÷ ' + (r.dpoBaseIsPurchases ? 'مشتريات آجلة' : 'تكلفة المبيعات (بديل)') + ' × أيام الفترة<br>دوران الموردين ' + (r.apTurn === null ? '—' : fmt(r.apTurn) + ' مرة')) +
      kpi('دورة التشغيل', r.opCycle === null ? '—' : fmt(r.opCycle) + ' يوم', 'DIO + DSO<br>من الشراء للتحصيل') +
      kpi('CCC دورة تحويل النقدية', r.ccc === null ? '—' : fmt(r.ccc) + ' يوم', 'DIO + DSO − DPO<br>أيام حبس الكاش على حسابك') +
      '</div>' + bar(r) +
      '<p><b>الكاش المحبوس في الدورة:</b> مخزون ' + fmt(i.inv) + ' + عملاء ' + fmt(i.ar) + ' − موردون ' + fmt(i.ap) + ' = <b>' + fmt(r.tied) + '</b>' +
      (r.tiedCost !== null ? '، وتكلفة حبسه سنويًا عند ' + fmt(i.rate) + '% ≈ <b>' + fmt(r.tiedCost) + '</b> (ده تمن التمويل اللي شايله عشان الدورة).' : '.') + '</p>' +
      '<p><b>التفسير:</b> ' + interpret(r) + '</p>' +
      warn('الأرصدة هنا ختامية مش متوسطات، وDSO على كل الإيرادات لأن البيع الآجل مش مفصول في القيود، وDPO على تكلفة المبيعات لو ما كتبتش المشتريات الآجلة. الأرقام للقرار والمتابعة، وقارنها بنفس الطريقة كل فترة عشان الاتجاه يبقى صح.'));

    h += card('3) ماذا لو؟ — قلّل الأيام وشوف الكاش اللي هيتحرر',
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px">' +
      inp('tdio', 'هدف أيام المخزون DIO', i.tDio == null ? '' : i.tDio) +
      inp('tdso', 'هدف أيام التحصيل DSO', i.tDso == null ? '' : i.tDso) +
      inp('tdpo', 'هدف أيام السداد DPO', i.tDpo == null ? '' : i.tDpo) + '</div>' +
      '<button id="ccc-whatif" style="background:#b45309;color:#fff;border:0;border-radius:8px;padding:10px 22px;font-weight:800;cursor:pointer">احسب الكاش اللي هيتحرر</button>' +
      (r.freeTotal !== null
        ? '<p style="margin-top:10px">من المخزون: <b>' + fmt(r.freeInv || 0) + '</b> | من التحصيل: <b>' + fmt(r.freeAr || 0) + '</b> | من السداد: <b>' + fmt(r.freeAp || 0) + '</b> | <b>الإجمالي كاش يتحرر: ' + fmt(r.freeTotal) + '</b>' +
          (r.newCcc !== null ? ' | الدورة الجديدة: <b>' + fmt(r.newCcc) + ' يوم</b>' : '') +
          (r.financeSaving !== null ? ' | توفير تمويل سنوي ≈ <b>' + fmt(r.financeSaving) + '</b>' : '') + '</p>' +
          '<p style="font-size:13px;color:#475569">كل يوم تخفيض في DIO بيحرر تكلفة مبيعات يوم واحد (' + fmt(r.dailyCogs || 0) + ')، وكل يوم في DSO بيحرر إيراد يوم (' + fmt(r.dailyRev || 0) + ')، وكل يوم زيادة في DPO بيحرر مشتريات يوم (' + fmt(r.dailyPur || 0) + '). رقم سالب يعني هتحتاج كاش زيادة مش هيتحرر.</p>'
        : '<p style="font-size:13px;color:#475569">اكتب الأيام المستهدفة واضغط الزر. مثال: لو DSO من 60 لـ45، الفرق 15 يوم × إيراد اليوم = كاش يرجعلك من العملاء بدري.</p>'));

    h += card('4) الشرح الكامل — اضغط على أي بند يفتح شرحه تحته',
      acc(term('Days Inventory Outstanding (DIO)', 'أيام بقاء المخزون'),
        'البضاعة بتقعد في المخزون كام يوم قبل ما تتباع. المعادلة: المخزون ÷ تكلفة المبيعات × أيام الفترة.' +
        flow(['تشتري بضاعة', 'تقعد في المخزن DIO يوم', 'تتباع']) +
        ex('مخزون 450,000 وتكلفة مبيعات سنة 3,650,000 ← 450,000 ÷ 3,650,000 × 365 = 45 يوم. يعني البضاعة بتلف 8.11 مرة في السنة.') +
        'يقل إزاي؟ شراء على قد البيع، تصفية الراكد، تقليل أصناف بطيئة، اتفاق توريد أسرع بدل مخزون أمان كبير. وخد بالك: تقليله زيادة عن اللزوم يعمل نفاد بضاعة ومبيعات ضايعة.', true) +
      acc(term('Days Sales Outstanding (DSO)', 'أيام تحصيل العملاء'),
        'من يوم البيع الآجل لحد قبض الفلوس كام يوم. المعادلة: العملاء ÷ الإيرادات × أيام الفترة. الصح تستخدم البيع الآجل بس في المقام، والأداة بتستخدم كل الإيرادات لأن الآجل مش مفصول في القيود، فلو أغلب بيعك كاش الرقم هيبان أصغر من الحقيقي.' +
        ex('عملاء 600,000 وإيرادات سنة 3,650,000 ← 60 يوم. لو شروطك 30 يوم، فأنت بتموّل عملاءك 30 يوم زيادة على حسابك.') +
        'يقل إزاي؟ فاتورة صح من أول مرة، تذكير قبل الاستحقاق، خصم تعجيل دفع محسوب، حد ائتماني لكل عميل، ووقف توريد للمتأخر جدًا.') +
      acc(term('Days Payables Outstanding (DPO)', 'أيام سداد الموردين'),
        'بتستنى كام يوم قبل ما تدفع للمورد. المعادلة الصح: الموردون ÷ المشتريات الآجلة × أيام الفترة، ولو المشتريات مش متاحة بنستخدم تكلفة المبيعات كبديل تقريبي (اكتب المشتريات في الخانة فوق عشان الرقم يبقى أدق).' +
        ex('موردون 300,000 ومشتريات سنة 3,650,000 ← 30 يوم. المورد بيموّلك شهر من الدورة.') +
        warn('زيادة DPO بتحرر كاش، لكن التأخير عن المتفق عليه ممكن يوقف التوريد أو يلغي خصومات أو يرفع السعر. الصح: اتفق على أجل أطول رسميًا، مش تتأخر من نفسك.')) +
      acc(term('Operating Cycle', 'دورة التشغيل'),
        'DIO + DSO: من يوم ما البضاعة تدخل المخزن لحد يوم ما تقبض تمنها. دي مدة الشغل نفسه، قبل ما نحسب مساعدة الموردين.' +
        ex('مخزون 45 + تحصيل 60 = دورة تشغيل 105 يوم.')) +
      acc(term('Cash Conversion Cycle (CCC)', 'دورة تحويل النقدية'),
        'DIO + DSO − DPO: الأيام اللي الكاش محبوس فيها على حسابك أنت، لأن المورد غطى جزء من دورة التشغيل بانتظاره. اسمها تحويل نقدية لأنها بتقيس رحلة الكاش: كاش ← بضاعة ← ذمة عميل ← كاش تاني.' +
        flow(['كاش', 'بضاعة', 'بيع آجل', 'ذمة عميل', 'كاش']) +
        ex('45 + 60 − 30 = 75 يوم. يعني كل جنيه/ريال بيطلع في الشغل بيرجع بعد 75 يوم، ولازم تموّل الفترة دي من كاشك أو من تمويل.') +
        'سالبة يعني بتقبض قبل ما تدفع (زي السوبرماركت والمطاعم النقدية)، وده نموذج قوي لو الموردين راضيين بالأجل.') +
      acc('النسبة الصح حسب النشاط — مفيش رقم سحري واحد',
        'مطعم/سوبرماركت نقدي: CCC سالبة أو قريبة من صفر (مخزون أيام، تحصيل صفر، سداد 30-60). جملة وتوزيع: 30-75 يوم. صناعة: 60-120 (مواد خام وتحت تشغيل وتام). مقاولات: طويلة ومتقلبة بسبب المستخلصات والمحتجزات، وراقب أصول العقود والمحتجزات لوحدها لأنها مش في CCC الأساسي. خدمات: مخزون صفر تقريبًا، فالدورة = DSO − DPO. الحكم دايمًا: قارن بنفسك عبر الفترات وبمنافسين نفس النشاط، مش برقم عام.') +
      acc('أخطاء بتفسد حساب الدورة',
        '1) أرصدة آخر يوم بس في موسم ذروة أو ركود ← استخدم متوسطات لو متاحة. 2) DSO على كل الإيرادات وفيه بيع كاش كبير ← الرقم يصغر غلط. 3) DPO على تكلفة المبيعات وفيه مشتريات مختلفة عنها (مخزون بيزيد/ينقص) ← اكتب المشتريات الآجلة. 4) أرصدة شاملة ضريبة قيمة مضافة مقابل إيرادات/تكلفة بدونها ← الأيام تتضخم بنسبة الضريبة. 5) خلط فترات: أرصدة سنة كاملة مع إيرادات شهر. 6) تجاهل المحتجزات وأصول العقود في المقاولات. 7) الاحتفال بـDPO طويل وهو تأخير غير متفق عليه هيقطع التوريد.') +
      acc('قاموس المصطلحات — إنجليزي ← عربي',
        [term('Turnover', 'معدل الدوران') + ': البند لفّ كام مرة في الفترة (تكلفة المبيعات ÷ المخزون مثلًا)، والأيام = أيام الفترة ÷ الدوران.',
         term('Working Capital', 'رأس المال العامل') + ': أصول متداولة − التزامات متداولة، وCCC بتشرح ليه هو كبير أو صغير.',
         term('Credit Sales', 'البيع الآجل') + ': بيع بفاتورة والدفع بعد أجل، وهو المقام الصح لـDSO.',
         term('Credit Purchases', 'المشتريات الآجلة') + ': شراء بأجل من المورد، وهو المقام الصح لـDPO.',
         term('Average Balance', 'متوسط الرصيد') + ': (أول + آخر) ÷ 2، أدق من رصيد آخر يوم لوحده.',
         term('Negative CCC', 'دورة سالبة') + ': تقبض قبل ما تدفع، الموردون بيموّلوا النشاط.'].join('<br>')));

    h += card('5) تقرير الدورة — انسخه أو نزّله',
      '<button id="ccc-copy" style="background:#14285a;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-weight:800;cursor:pointer">نسخ التقرير</button> ' +
      '<button id="ccc-csv" style="background:#fff;color:#14285a;border:1px solid #14285a;border-radius:8px;padding:10px 18px;font-weight:800;cursor:pointer">تنزيل CSV</button>' +
      '<p style="font-size:13px;color:#475569">التقرير فيه المدخلات والمعادلات والنتائج والتفسير وماذا-لو، بمصدر الأرقام (بيانات محمّلة أو إدخال يدوي/مثال).</p>');
    return h;
  }

  function reportText() {
    const i = inputs(), r = calc(i);
    return ['دورة تحويل النقدية CCC — Recon Hub',
      'المصدر: ' + (i.src === 'loaded' ? 'بيانات محمّلة ' + (i.from || '') + ' إلى ' + (i.to || '') : 'إدخال يدوي/مثال تعليمي'),
      'المخزون ' + fmt(i.inv) + ' | العملاء ' + fmt(i.ar) + ' | الموردون ' + fmt(i.ap),
      'الإيرادات ' + fmt(i.rev) + ' | تكلفة المبيعات ' + fmt(i.cogs) + ' | أيام الفترة ' + fmt(i.days),
      'DIO = مخزون/تكلفة المبيعات×الأيام = ' + fmt(r.dio || 0) + ' يوم',
      'DSO = عملاء/إيرادات×الأيام = ' + fmt(r.dso || 0) + ' يوم',
      'DPO = موردون/' + (r.dpoBaseIsPurchases ? 'مشتريات آجلة' : 'تكلفة المبيعات (بديل)') + '×الأيام = ' + fmt(r.dpo || 0) + ' يوم',
      'دورة التشغيل = DIO+DSO = ' + fmt(r.opCycle || 0) + ' يوم',
      'CCC = DIO+DSO-DPO = ' + fmt(r.ccc || 0) + ' يوم',
      'الكاش المحبوس = مخزون+عملاء-موردون = ' + fmt(r.tied),
      'التفسير: ' + interpret(r),
      r.freeTotal !== null ? 'ماذا لو: كاش يتحرر ' + fmt(r.freeTotal) + ' ودورة جديدة ' + fmt(r.newCcc || 0) + ' يوم' : ''].join('\n');
  }

  function readForm() {
    const g = id => { const el = document.getElementById('ccc-' + id); return el ? num(el.value) : null; };
    return { inv: g('inv') || 0, ar: g('ar') || 0, ap: g('ap') || 0, rev: g('rev') || 0, cogs: g('cogs') || 0,
      purchases: g('purchases') || 0, days: g('days') || 365, rate: g('rate') || 0,
      tDio: g('tdio'), tDso: g('tdso'), tDpo: g('tdpo') };
  }
  function bind() {
    const rerender = () => { const host = document.getElementById('faall-ccc'); if (host && host.dataset.loaded) { host.innerHTML = view(); bind(); } else if (window.__render) window.__render(); };
    const c = document.getElementById('ccc-calc'), w = document.getElementById('ccc-whatif'), rs = document.getElementById('ccc-reset');
    if (c) c.onclick = () => { ST.manual = readForm(); ST.msg = 'اتحسبت بالأرقام اللي كتبتها.'; rerender(); };
    if (w) w.onclick = () => { ST.manual = readForm(); ST.msg = 'اتحسب ماذا-لو تحت.'; rerender(); };
    if (rs) rs.onclick = () => { ST.manual = null; ST.msg = ''; rerender(); };
    const cp = document.getElementById('ccc-copy');
    if (cp) cp.onclick = () => { const t = reportText(); if (navigator.clipboard) navigator.clipboard.writeText(t); cp.textContent = 'اتنسخ ✓'; };
    const cv = document.getElementById('ccc-csv');
    if (cv) cv.onclick = () => {
      const i = inputs(), r = calc(i);
      const rows = [['البند', 'القيمة'], ['المخزون', i.inv], ['العملاء', i.ar], ['الموردون', i.ap], ['الإيرادات', i.rev], ['تكلفة المبيعات', i.cogs], ['أيام الفترة', i.days],
        ['DIO أيام المخزون', r.dio], ['DSO أيام التحصيل', r.dso], ['DPO أيام السداد', r.dpo], ['دورة التشغيل', r.opCycle], ['CCC دورة تحويل النقدية', r.ccc], ['الكاش المحبوس', r.tied]];
      const blob = new Blob(['\ufeff' + rows.map(x => x.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ccc-report.csv'; a.click(); URL.revokeObjectURL(a.href);
    };
  }

  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  if (!E.views.ccc) E.tabs.push(['ccc', '🔄 دورة تحويل النقدية CCC']);
  E.views.ccc = view; E.binds.ccc = bind;
  window.__CCC = { calc, view, reportText };
})();
