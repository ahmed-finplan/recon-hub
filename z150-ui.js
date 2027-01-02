/* z150-ui.js — Ahmed 2027-01-02: صفحة المذاكرة والشرح كتاب يذاكر منه.
   Every point: English name/formula first, arrow, then Arabic explanation.
   Content parts: z150-a.js (financial analysis 2024/2025 + cash flows +
   training), z150-b.js (WACC/IRR/PV/FV/NPV + contracting IFRS 15),
   z150-c.js (IAS 16 + leasehold improvements + chart of accounts why).
   No z149 tool/page removed; book pages join the study group. */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = d => { if (window.__RHGO) window.__RHGO(d); else if (window.__S) { window.__S.tab = d; window.__render(); } window.scrollTo(0, 0); };
  const btns = list => '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">' + list.map(x =>
    '<button type="button" class="btn" data-z150go="' + x[0] + '" style="padding:12px 16px;font-weight:900">' + x[1] + '</button>').join('') + '</div>';
  const bind = root => (root || document).querySelectorAll('[data-z150go]').forEach(b => b.onclick = () => go(b.dataset.z150go));
  const A = () => window.__Z150A || {}, B = () => window.__Z150B || {}, C = () => window.__Z150C || {};
  const D = () => window.__Z150D || {}, F = () => window.__Z150F || {}, G = () => window.__Z150E || {};
  const XL = {
    folder: 'https://drive.google.com/drive/folders/1ttc-kCp5rmeuhlONxH2-jeAYxaVpshPh',
    bookfa: 'https://docs.google.com/spreadsheets/d/1mGVEgWvakc4a2Rfk8rC0IsqraczhX4oP/edit?usp=drivesdk&rtpof=true&sd=true',
    bookcf: 'https://docs.google.com/spreadsheets/d/1sluOaJ4vsE6_aCwAeXXcW4Vtv-lJcOav/edit?usp=drivesdk&rtpof=true&sd=true',
    booktvm: 'https://docs.google.com/spreadsheets/d/1FxXb620jgnVhhOwohZ0cjn49ygRS7WRh/edit?usp=drivesdk&rtpof=true&sd=true',
    booklease: 'https://docs.google.com/spreadsheets/d/1SuddL_a3OicUhfhNnYopCBJI82TerU5w/edit?usp=drivesdk&rtpof=true&sd=true',
    bookcontract: 'https://docs.google.com/spreadsheets/d/1cHByhnFkCoQaLG9g91YYeE9LC0rV08Ez/edit?usp=drivesdk&rtpof=true&sd=true',
    bookassets: 'https://docs.google.com/spreadsheets/d/12EnOJsluovnor5ZgAj3jndrK21K4kxMa/edit?usp=drivesdk&rtpof=true&sd=true',
    bookrealestate: 'https://docs.google.com/spreadsheets/d/16Be5wU_HH_AJliFeOIO_8VY5QFpAl7_-/edit?usp=drivesdk&rtpof=true&sd=true',
    booktrain: 'https://docs.google.com/spreadsheets/d/1dgevILvOse-6e_K_Knby2pQ0Pj0Nzl_3/edit?usp=drivesdk&rtpof=true&sd=true',
    bookrestaurant: 'https://docs.google.com/spreadsheets/d/1RMNmZNuIKtRRekc_8smwBq14VYlwn-Z6/edit?usp=drivesdk&rtpof=true&sd=true'
  };
  XL.bookchart = XL.booktrain; XL.bookglossary = XL.booktrain; XL.bookequipment = XL.bookcontract;
  const xlBtn = k => XL[k] ? '<p><a class="btn" href="' + XL[k] + '" target="_blank" rel="noopener" style="display:inline-block;padding:12px 18px;font-weight:900;text-decoration:none">📗 Excel — افتح المثال يتحل خطوة خطوة وحل عليه</a> <a href="' + XL.folder + '" target="_blank" rel="noopener">📁 كل ملفات Excel على Drive</a></p>' : '';
  const seq = steps => '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:10px 0">' + steps.map(x => '<span style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;padding:6px 10px;font-weight:800">' + x + '</span>').join('<span style="color:#b45309;font-weight:900">←</span>') + '</div>';
  const SEQ = {
    bookrestaurant: seq(['Supplier Invoice ← فاتورة مورد: طماطم ودجاج', 'Journal Entry ← قيد: مدين مخزون مواد خام + VAT مدخلات / دائن مورد', 'Inventory ← مخزون في الميزانية', 'Recipe ← وصفة: كمية × سعر كل مكون', 'COGS ← تكلفة مبيعات عند البيع', 'Income Statement ← قائمة دخل', 'Balance Sheet ← مخزون آخر أقل']),
    bookcontract: seq(['Tender ← كراسة شروط', 'Contract ← عقد', 'Advance ← مقدم التزام', 'Costs ← تكاليف مشروع', 'Progress ← نسبة إنجاز', 'Mustakhlas ← مستخلص ومحتجزات', 'Revenue ← إيراد', 'Statements ← قوائم']),
    bookrealestate: seq(['Land ← أرض', 'Development Costs ← تكاليف تطوير', 'Off-Plan Sale ← بيع على الخارطة', 'Advance ← دفعات التزام', 'Progress ← نسبة إنجاز', 'Revenue ← إيراد', 'Handover ← تسليم', 'Statements ← قوائم']),
    booklease: seq(['Contract ← عقد إيجار', 'PV ← قيمة حالية للدفعات', 'ROU Asset ← أصل حق استخدام', 'Lease Liability ← التزام إيجار', 'PMT ← دفعة تتقسم فائدة وأصل', 'Carrying Amount ← قيمة دفترية', 'Statements ← قوائم'])
  };
  const GLOSS = '<p><b>مصطلحات الصفحة:</b> كل كلمة بالإنجليزية وترجمتها ومتى نسجل فيها موجودة في <button type="button" class="btn" data-z150go="bookglossary">📖 Glossary ← المصطلحات</button> والدليل في <button type="button" class="btn" data-z150go="bookchart">📒 Chart of Accounts ← الدليل المحاسبي</button></p>';
  const missing = name => '<div class="card" style="line-height:2"><h3>' + esc(name) + '</h3><p>الصفحة دي لسه بتتحمل. اعمل تحديث للصفحة، ولو فضلت كده ابعت screenshot.</p></div>';
  const page = (title, html, links, key) => () =>
    '<div class="card" style="line-height:2"><h3>' + title + '</h3>' +
    '<p>ده كتاب المذاكرة والشرح: كل نقطة اسمها ومعادلتها بالإنجليزية أولًا، وبعدين سهم ← وشرحها بالعربية كامل بأمثلة وحالات وExcel خلية خلية. مش سطر وخلاص. الأهم ملف Excel المرتبط: افتحه وشوف المثال يتحل إزاي ولماذا نقول كذا، وحل عليه بنفسك.</p>' +
    (SEQ[key] || '') + xlBtn(key) + GLOSS + btns(links) + '</div>' + (html() || missing(title));

  const BOOK_LINKS = [
    ['bookfa', '📊 التحليل المالي — ميزان كامل 2024 و2025 وكل نسبة'],
    ['bookcf', '💵 التدفقات النقدية — شرح كامل وحالات شركات'],
    ['booktrain', '📝 التدريب والحالات — أمثلة محلولة وتدريبات تحلها'],
    ['booktvm', '⏳ WACC وIRR وPV/FV/NPV — معادلة وExcel خلية خلية'],
    ['bookcontract', '🏗️ المقاولات IFRS 15 — من كراسة الشروط للتسليم'],
    ['bookassets', '🏭 الأصول الثابتة IAS 16 وتحسينات المباني والإيجار'],
    ['bookchart', '📒 الدليل المحاسبي — ليه الحساب اسمه كده ومكانه فين'],
    ['booklease', '🏢 الإيجار PMT والمعدل الضمني والقيمة الدفترية والعادلة'],
    ['bookrealestate', '🏙️ Real Estate ← التطوير العقاري والبيع على الخارطة'],
    ['bookrestaurant', '🍗 Restaurant Costing ← تكاليف مطاعم وRecipe الدجاجة'],
    ['bookequipment', '🚜 معدة/عربية في الموقع — إهلاك ولا إيجار للمشروع؟'],
    ['bookglossary', '📖 Glossary ← المصطلحات بالإنجليزي وترجمتها ومتى نسجل']
  ];
  function bookView() {
    return '<div class="card" style="line-height:2"><h3>📖 كتاب المذاكرة والشرح — ذاكر منه نقطة نقطة</h3>' +
      '<p>كل نقطة كاملة: <b>English Name / Formula</b> ← شرح بالعربية، ليه البسط فوق والمقام تحت، ليه <b>Average</b> ← المتوسط، ليه رصيد أول وآخر، أمثلة وحالات بالأرقام، قيود ومكانها في القوائم، وExcel بمراجع خلايا جاهزة للصق.</p>' +
      btns(BOOK_LINKS) + xlBtn('bookfa') +
      '<h4>المعايير والضرائب والتحديثات</h4>' +
      btns([['standards', '📚 المعايير — اضغط أي معيار يفتح شرحه الكامل'],
        ['ifrsall', '🌍 IFRS وIAS — 42 معيارًا بحالاتها وموادها وExcel'],
        ['socpa', '🇸🇦 SOCPA — آخر تحديث في السعودية'],
        ['saudtax', '🧾 الضرائب السعودية — 8 ضرائب بحالاتها وExcel'],
        ['updates', '🆕 آخر التحديثات — IFRS وSOCPA حتى 2027'],
        ['fmva', '🎯 FMVA — النمذجة والتقييم المالي'],
        ['ifrs16', '🏢 IFRS 16 الإيجار — كل الحالات'],
        ['tvm', '⏳ PV وFV وNPV والخصم الضمني — أداة وحاسبة'],
        ['training', '📝 صفحات التدريب والأسئلة'],
        ['guide2', '📊 التحليل المالي بأرقام شركتك — اضغط أي نسبة'],
        ['valuation', '💎 التقييم Valuation بأرقامك'],
        ['ccc', '🔄 دورة تحويل النقدية CCC بأرقامك'],
        ['cfs', '💵 قائمة التدفقات النقدية بأرقامك']]) +
      '<p><b>ترتيب مذاكرة مقترح:</b> التحليل المالي من الميزان الكامل، بعدين التدفقات، بعدين WACC وIRR وPV/FV/NPV، بعدين المقاولات من كراسة الشروط للتسليم، بعدين الأصول الثابتة وتحسينات المباني، وارجع للدليل المحاسبي كل ما تقف عند اسم حساب. وحل التدريبات بإيدك على Excel؛ المشاهدة لوحدها مش مهارة.</p></div>';
  }

  E.views.book = bookView; E.binds.book = () => bind(document);
  E.views.bookfa = page('📊 Financial Analysis ← التحليل المالي — ميزان كامل 2024 و2025', () => A().fa,
    [['book', '📖 كتاب المذاكرة'], ['bookcf', '💵 التدفقات النقدية'], ['booktrain', '📝 التدريب والحالات'], ['guide2', '📊 التحليل بأرقام شركتك']], 'bookfa');
  E.views.bookcf = page('💵 Statement of Cash Flows ← قائمة التدفقات النقدية — شرح كامل وحالات', () => A().cf,
    [['book', '📖 كتاب المذاكرة'], ['bookfa', '📊 التحليل المالي'], ['booktrain', '📝 التدريب والحالات'], ['cfs', '💵 التدفقات بأرقام شركتك']], 'bookcf');
  E.views.booktrain = page('📝 Training & Cases ← التدريب والحالات — محلول وتدريبات تحلها', () => A().train,
    [['book', '📖 كتاب المذاكرة'], ['training', '📝 أسئلة التدريب'], ['bookfa', '📊 التحليل المالي'], ['bookcf', '💵 التدفقات النقدية']], 'booktrain');
  E.views.booktvm = page('⏳ WACC / IRR / PV / FV / NPV ← تكلفة رأس المال والعائد والقيمة الزمنية', () => B().tvm,
    [['book', '📖 كتاب المذاكرة'], ['tvm', '⏳ حاسبة PV/FV/NPV والخصم الضمني'], ['valuation', '💎 التقييم بأرقامك'], ['fmva', '🎯 FMVA']], 'booktvm');
  E.views.bookcontract = page('🏗️ Construction Contracts (IFRS 15) ← عقود المقاولات — من كراسة الشروط للتسليم', () => (B().contract || '') + (G().contract2 || ''),
    [['book', '📖 كتاب المذاكرة'], ['ifrsall', '🌍 شرح IFRS 15 الكامل'], ['bookchart', '📒 الدليل المحاسبي'], ['coll', '🧾 التحصيل والمستخلصات']], 'bookcontract');
  E.views.bookassets = page('🏭 Property, Plant and Equipment (IAS 16) ← الأصول الثابتة وتحسينات المباني', () => C().assets,
    [['book', '📖 كتاب المذاكرة'], ['ifrs16', '🏢 IFRS 16 الإيجار — كل الحالات'], ['ifrsall', '🌍 شرح IAS 16 الكامل'], ['bookchart', '📒 الدليل المحاسبي']], 'bookassets');
  E.views.bookchart = page('📒 Chart of Accounts ← الدليل المحاسبي — ليه الاسم وليه المكان', () => C().chart,
    [['book', '📖 كتاب المذاكرة'], ['bookcontract', '🏗️ المقاولات'], ['bookassets', '🏭 الأصول الثابتة'], ['standards', '📚 المعايير']], 'bookchart');
  E.views.booklease = page('🏢 Leases: PMT / Implicit Rate / Carrying Amount / Fair Value ← الإيجار والدفعة والمعدل الضمني والقيمة الدفترية والعادلة', () => G().lease,
    [['book', '📖 كتاب المذاكرة'], ['ifrs16', '🏢 IFRS 16 كل الحالات'], ['booktvm', '⏳ WACC وIRR وPV'], ['bookglossary', '📖 المصطلحات']], 'booklease');
  E.views.bookrealestate = page('🏙️ Real Estate Development ← التطوير العقاري — بيع على الخارطة وتسليم', () => D().realestate,
    [['book', '📖 كتاب المذاكرة'], ['bookcontract', '🏗️ المقاولات'], ['bookglossary', '📖 المصطلحات']], 'bookrealestate');
  E.views.bookrestaurant = page('🍗 Restaurant Costing / Recipe ← تكاليف مطاعم — من شراء الدجاجة والطماطم لتكلفة الوجبة والمخزون', () => F().restaurant,
    [['book', '📖 كتاب المذاكرة'], ['bookchart', '📒 الدليل المحاسبي'], ['bookglossary', '📖 المصطلحات']], 'bookrestaurant');
  E.views.bookequipment = page('🚜 Site Equipment / Vehicle ← معدة أو عربية في الموقع — إهلاك على المشروع ولا إيجار داخلي؟', () => F().equipment,
    [['book', '📖 كتاب المذاكرة'], ['bookcontract', '🏗️ المقاولات'], ['bookassets', '🏭 الأصول الثابتة']], 'bookequipment');
  E.views.bookglossary = page('📖 Glossary ← المصطلحات — الكلمة بالإنجليزي وترجمتها ومتى نسجل فيها', () => D().glossary,
    [['book', '📖 كتاب المذاكرة'], ['bookchart', '📒 الدليل المحاسبي']], 'bookglossary');
  ['bookfa', 'bookcf', 'booktrain', 'booktvm', 'bookcontract', 'bookassets', 'bookchart', 'booklease', 'bookrealestate', 'bookrestaurant', 'bookequipment', 'bookglossary']
    .forEach(k => { E.binds[k] = () => bind(document); });
  E.tabs.push(['book', '📖 كتاب المذاكرة والشرح']);
  BOOK_LINKS.forEach(x => E.tabs.push([x[0], x[1]]));

  /* Join the z149 study group; nothing removed, menu stays organised. */
  if (Array.isArray(E.menu)) {
    const keys = new Set(E.menu.map(m => m[0]));
    const add = [
      ['book', '📖 كتاب المذاكرة والشرح — كل نقطة كاملة', '📖 Study book — every point complete'],
      ['bookfa', '📊 التحليل المالي — ميزان كامل 2024 و2025', '📊 Financial analysis — full 2024/2025 trial balance'],
      ['bookcf', '💵 التدفقات النقدية — شرح كامل وحالات شركات', '💵 Cash flows — full explanation & company cases'],
      ['booktrain', '📝 التدريب والحالات — محلول وتدريبات', '📝 Training & cases — solved examples & exercises'],
      ['booktvm', '⏳ WACC وIRR وPV/FV/NPV — Excel خلية خلية', '⏳ WACC, IRR, PV/FV/NPV — Excel cell by cell'],
      ['bookcontract', '🏗️ المقاولات IFRS 15 — من الكراسة للتسليم', '🏗️ Construction IFRS 15 — tender to handover'],
      ['bookassets', '🏭 الأصول الثابتة IAS 16 وتحسينات المباني', '🏭 Fixed assets IAS 16 & leasehold improvements'],
      ['bookchart', '📒 الدليل المحاسبي — ليه الاسم والمكان', '📒 Chart of accounts — why name & place'],
      ['booklease', '🏢 الإيجار PMT والمعدل الضمني', '🏢 Leases PMT & implicit rate'],
      ['bookrealestate', '🏙️ التطوير العقاري — بيع على الخارطة', '🏙️ Real estate development — off-plan'],
      ['bookrestaurant', '🍗 تكاليف مطاعم — Recipe الدجاجة', '🍗 Restaurant costing — chicken recipe'],
      ['bookequipment', '🚜 معدة في الموقع — إهلاك ولا إيجار؟', '🚜 Site equipment — depreciation or rental?'],
      ['bookglossary', '📖 المصطلحات — إنجليزي وترجمة ومتى نسجل', '📖 Glossary — term, translation, when to record']
    ].filter(x => !keys.has(x[0]));
    const learnIdx = E.menu.findIndex(m => m[0] === 'learn');
    if (learnIdx >= 0) E.menu.splice(learnIdx, 0, ...add);
    else E.menu.push(['#', '🎓 المذاكرة والشرح', '🎓 Study & explanation'], ...add);
  }
  window.__RH_Z150 = {
    pages: ['book', 'bookfa', 'bookcf', 'booktrain', 'booktvm', 'bookcontract', 'bookassets', 'bookchart', 'booklease', 'bookrealestate', 'bookrestaurant', 'bookequipment', 'bookglossary'],
    parts: { a: Object.keys(A()), b: Object.keys(B()), c: Object.keys(C()), d: Object.keys(D()), e: Object.keys(G()), f: Object.keys(F()) }, excel: XL,
    menuCount: Array.isArray(E.menu) ? E.menu.length : 0
  };
})();
