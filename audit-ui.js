/* audit-ui.js - unified Audit report over exp-ui notes: خلاصة Audit, grouped findings
   with evidence + recommended action, example notes per type, and manual notes
   (per entry / whole report) saved in this browser only and exported. */
(function () {
  'use strict';
  const E = window.EXT; if (!E || !E.views || !E.views.notes) return;
  const H = () => window.__H, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const r2 = v => Math.round((+v || 0) * 100) / 100, net = l => (l.dr || 0) - (l.cr || 0);
  const SEV = { high: ['عالية', '#c2185b', 3], med: ['متوسطة', '#ff7f0e', 2], low: ['منخفضة', '#7f7f7f', 1] };
  // Illustrative examples ONLY: no entry numbers, account codes, invoice numbers
  // or amounts copied from any company — they must never look like real findings.
  const EXAMPLES = [
    ['تكرار محتمل', 'نفس فاتورة مورد اتسجلت في قيدين بنفس التاريخ والمرجع.', 'قارن المستند الأصلي؛ لو عملية واحدة احذف القيد المكرر وسيب واحد بس.'],
    ['قيد غير متوازن', 'قيد مدينه أكبر من دائنه بفرق واضح.', 'راجع سطور القيد والمستند؛ الفرق لازم يتصحح قبل إقفال الفترة.'],
    ['حساب غير مصنف', 'سطر حسابه مش داخل مجموعة معروفة (أصول/التزامات/ملكية/إيراد/مصروف).', 'صحح مجموعة الحساب في دليل الحسابات عشان يدخل التقارير في مكانه.'],
    ['أصل مسجل كمصروف / إهلاك', 'شراء أصل ثابت اتسجل مصروف، أو أصل ثابت بدون قيد إهلاك.', 'انقل الشراء للأصول الثابتة وسجّل الإهلاك على عمره؛ الرواتب والأجور والتكلفة مش أصول.'],
    ['جاري شريك', 'جاري شريك رصيده مدين، يعني الشريك مدين للشركة.', 'اتفق على سداد أو إعادة تصنيف موثقة؛ راجع قيود التوزيعات والمصروفات اللي دفعها الشريك.'],
    ['أطراف ذات علاقة', 'سحوبات شريك متكررة وكبيرة، أو الشريك دفع فواتير الشركة، أو الشركة دفعت بنودًا شخصية للشريك.', 'حلّل ليه الجاري اتحرك، طابق البنك والمستندات، وثّق طبيعة كل حركة، وافصح وفق IAS 24 عن العلاقة والمعاملات والرصيد وشروطه.'],
    ['عهدة / مقدم / مستحق', 'عهدة بدون تسوية من فترة طويلة، أو تأمين مقدم لم يُحمّل، أو مستحق قديم بدون حركة.', 'اطلب كشف تسوية، وحمّل المقدم على فترته، واعكس أو سدّد المستحق لو لم يعد التزامًا.'],
    ['عميل / مورد متأخر', 'عميل عليه فاتورة عدّت مدة السداد المتفق عليها بدون تحصيل.', 'تابع التحصيل أو السداد، وراجع مخصص ديون مشكوك فيها للعملاء القدام.'],
    ['دفعة مقدمة من عميل قديمة', 'عميل دفع دفعة مقدمة اتسجلت في حسابه وعدّت شهور بدون ما تتطبق على فواتير أو تتحرك.', 'اعرضها التزام عقد/دفعات مقدمة من عملاء مش إيراد ولا خصم من الذمم، وطبّقها على الفواتير عند التسليم أو ردّها لو لم يتم التنفيذ.'],
    ['ضريبة قيمة مضافة', 'فاتورة إيراد ضريبتها أقل من نسبة الضريبة المطبقة على أساسها الخاضع.', 'راجع نسبة الضريبة والفاتورة الضريبية؛ صحح القيد قبل الإقرار.'],
    ['مركز تكلفة / بيان / مرفق ناقص', 'مصروف مشروع بدون مركز تكلفة أو بيان أو مرفق.', 'أضف مركز التكلفة والبيان والمرفق عشان ربحية المشروع والمراجعة تبقى مظبوطة.'],
    ['مبلغ كبير دائري', 'مصروف كبير بمبلغ دائري بالضبط بدون تفصيل.', 'اطلب المستند والتفصيل؛ المبالغ الدائرية الكبيرة محتاجة دليل أقوى.'],
    ['إقفال / افتتاحي مكرر', 'قيد إقفال ورصيد افتتاحي بنفس المبلغ في اليوم اللي بعده.', 'تأكد إن الافتتاحي مش مكرر فوق الإقفال؛ الحركة الحقيقية لازم تنفصل عن الترحيل.'],
    ['عميل مكرر', 'نفس العميل متكون مرتين بأكواد مختلفة تحت نفس الأب، فالرصيد متقسم بينهم.', 'افتح «فين بالظبط» في الملحوظة الحقيقية، شوف قيود كل كود، وادمج المكرر في الأصلي واقفله.'],
    ['دليل الحسابات', 'حساب عميل محطوط تحت مجموعة الموردين، أو نفس الكود مستخدم باسمين مختلفين.', 'انقل الحساب للمجموعة الصحيحة، واعمل قيد تصحيح بالرصيد لو الحساب عليه حركة.'],
    ['مصروف مستحق قديم / استحقاق مفقود', 'مستحق عدى عليه شهور بدون سداد أو عكس، أو إيجار شهري ناقص شهر في النص.', 'سدد أو اعكس المستحق لو لم يعد التزامًا، وسجل استحقاق الشهر الناقص بقيد تقديري.'],
    ['مصروف مقدم لم يُحمّل', 'تأمين أو إيجار مقدم رصيده ثابت شهور بدون تحميل على المصروف.', 'حمّل الجزء المنقضي من المدة على المصروف، والمنتهي كله يتحمل مرة واحدة.'],
    ['بطاقة ائتمان / قروض وتسهيلات', 'كارت بدون سداد ومطابقة، أو قرض شغال بدون قيد فوائد/تكلفة تمويل.', 'طابق كشف البنك، سجل الفوائد والرسوم، ثم السداد.'],
    ['مطابقة كشف البنك', 'مصاريف بنكية متكررة كل شهر بنفس القيمة، وكلها ظاهرة في كشف البنك المرفوع.', 'المطابقة للكشف صحيحة ومش تكرار؛ راجع بس الحركات غير المطابقة بين الكشف والدفاتر.'],
    ['دفعة مكررة محتملة / قيود عطلات', 'دفعتان لنفس المورد بنفس المبلغ في أيام متقاربة، أو قيد كبير بتاريخ جمعة.', 'طابق كشف البنك والمورد واسترد المكرر، وراجع عينة من مستندات قيود العطلات.'],
    ['رصيد سالب / مبلغ صغير', 'بنك رصيده عكس طبيعته، أو سطور بمبالغ أصغر من دقة العرض.', 'راجع إشارة الرصيد والقيود العكسية، والمبالغ الصغيرة راجع مصدرها وتقريبها.']
  ];
  const MKEY = 'rh_audit_manual_v1'; const coKey = b => { const id = (window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || ''; return id ? b + ':' + id : b; };
  let auType = ''; // selected finding type filter ('' = الكل)
  const manual = () => { try { const a = JSON.parse(localStorage.getItem(coKey(MKEY)) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const saveManual = a => { try { localStorage.setItem(coKey(MKEY), JSON.stringify(a)); } catch (e) { push('تغطية الفحص','high',T('فحص الإهلاك لم يكتمل','Audit check did not complete'),'',0,T('حدث خطأ أثناء الفحص فالملاحظات ناقصة، والتقرير مش نظيف.','Check failed; report is incomplete.'),T('أعد تحميل البيانات وراجع.','Reload data and review.')); } };
  function addManual(scope, entry, text) {
    text = String(text || '').trim(); if (!text) return null;
    const a = manual(), n = { id: 'm' + Date.now() + Math.floor(Math.random() * 1e4), scope: scope === 'entry' ? 'entry' : 'report', entry: String(entry || '').trim(), text, created: new Date().toISOString().slice(0, 10) };
    a.push(n); saveManual(a); return n;
  }

  // ---- chart of accounts audit: is each account in the right place? ----
  function chartAccounts(D) {
    const ds = ((window.__H && window.__H.S && window.__H.S.ds) || []).find(d => d.headers && (d.headers.includes('كود الحساب') || d.headers.some(h => /^(code|account code)$/i.test(String(h).trim()))) && (d.headers.includes('اسم الحساب') || d.headers.some(h => /^account name$/i.test(String(h).trim()))) && !d.headers.includes('مدين') && !d.headers.includes('دائن'));
    const bal = {}; [...((D && D.opnAll) || []), ...((D && D.L) || [])].forEach(l => { const k = String(l.code || ''); bal[k] = (bal[k] || 0) + net(l); });
    const move = {}; ((D && D.L) || []).forEach(l => { move[String(l.code || '')] = (move[String(l.code || '')] || 0) + 1; });
    if (ds) { const ic = ds.headers.findIndex(h => /^(كود الحساب|code|account code)$/i.test(String(h).trim())), inm = ds.headers.findIndex(h => /^(اسم الحساب|account name)$/i.test(String(h).trim())), ity = ds.headers.findIndex(h => /^(نوع الحساب|type|account_type)$/i.test(String(h).trim())), ipar = ds.headers.findIndex(h => /^(الحساب الأب|parent code|parent account)$/i.test(String(h).trim()));
      const seenC = {}; // z61: dedupe identical code+name (chart loaded twice) — duplicate rows spawned duplicate classification notes for 1111/1121/1131/1144
      const list = ds.rows.map(r => ({ code: String(r[ic] || '').trim(), name: String(r[inm] || '').trim(), type: ity >= 0 ? String(r[ity] || '').trim() : '', parent: ipar >= 0 ? String(r[ipar] || '').trim() : '' })).filter(a => (a.code || a.name) && !(seenC[a.code + '|' + a.name] && (seenC[a.code + '|' + a.name] = 1)) && (seenC[a.code + '|' + a.name] = 1)).map(a => ({ ...a, bal: r2(bal[a.code] || 0), moves: move[a.code] || 0 }));
      return { src: 'دليل الحسابات المحمّل', hasCoa: true, list }; }
    const seen = {}; ((D && D.L) || []).forEach(l => { seen[String(l.code || '') + '|' + l.acct] = { code: String(l.code || ''), name: l.acct, type: l.acctType || '', bal: r2(bal[String(l.code || '')] || 0), moves: move[String(l.code || '')] || 0 }; });
    return { src: 'الحسابات الظاهرة في القيود (لا يوجد ملف دليل حسابات محمّل)', list: Object.values(seen) };
  }
  const GROUP = { '1': 'أصول', '2': 'التزامات', '3': 'حقوق ملكية', '4': 'إيرادات', '5': 'مصروفات', '6': 'مصروفات' };
  function expectedGroup(name, code) {
    const n = String(name || ''), c = String(code || '');
    // Counterparties first: a supplier/client company name may contain سيارات/معدات
    // (e.g. شركة ألفا كار لتأجير السيارات 2211085) — it is a payable/receivable, never an asset.
    if (/^2211|^221/.test(c)) return ['2', 'التزامات — موردون (طرف مقابل، الاسم لا يغير المجموعة)', 'عالية'];
    if (/دفعات?\s*مقدمة\s*من\s*(ال)?عملاء|مقدمات?\s*(من\s*)?(ال)?عملاء|التزام\s*عقد|contract\s*liability|customer\s*advance/i.test(n)) return ['2', 'التزامات — دفعات مقدمة من عملاء (التزام عقد IFRS 15)', 'عالية'];
    if (/^1204/.test(c)) return ['1', 'أصول — عملاء (طرف مقابل، الاسم لا يغير المجموعة)', 'عالية'];
    // z61 substance first: prepaid/deferred/accrued/provision/advance names are
    // balance-sheet accounts even when they contain إيجار/تأمين/مورد/إيرادات.
    if (/مقدم|prepaid/i.test(n) && !/من\s*(ال)?عملاء/.test(n)) return ['1', 'أصول — مدفوع مقدمًا/دفعات مقدمة', 'عالية'];
    if (/مؤجلة|مؤجل|deferred/i.test(n)) return ['2', 'التزامات — إيرادات مؤجلة/التزام عقد', 'عالية'];
    if (/مخصص|provision/i.test(n) && !/مصروف/.test(n)) return ['2', 'التزامات — مخصصات', 'عالية'];
    if (/مستحق|accrued/i.test(n) && /^2/.test(c)) return ['2', 'التزامات — مستحقات', 'عالية'];
    if (/مستحق|accrued/i.test(n)) return null; // expense-side accrued (5205 رواتب مستحقة) is legitimate by substance
    // Operating-expense context beats asset nouns: maintenance, rental, licences, fuel...
    if (/صيانة|إصلاح|اصلاح|تأجير|ايجار|إيجار|تجديد\s*(رخص|استمار)|رخص|لوحات|محروقات|وقود|تأمين|maintenance|repair|rental|licen[cs]e/i.test(n)) return ['5', 'مصروفات تشغيلية (صيانة/تأجير/رخص ليست أصلًا)', 'عالية'];
    if (/جاري\s+(الشريك|الشركاء)|رأس\s*المال|راس\s*المال|أرباح\s+(مبقاة|محتجزة|مرحلة)|احتياطي|capital|retained/i.test(n)) return ['3', 'حقوق ملكية (جاري الشريك ممكن 33/34 أو 1212)', 'عالية'];
    if (/عملاء|عميل|ذمم مدينة|مدينون|receivable|customer/i.test(n) && !/مورد/.test(n)) return ['1', 'أصول — عملاء', 'عالية'];
    if (/مورد|supplier|vendor/i.test(n)) return ['2', 'التزامات — موردون', 'عالية'];
    if (/قرض|قروض|تسهيلات|بطاقة\s*ائتمان|كارت\s*ائتمان|credit\s*card|loan|facility/i.test(n) && !/مصروف|فوائد|فائدة/.test(n)) return ['2', 'التزامات — قروض/تسهيلات/بطاقة ائتمان (كلمة بنكي لا تجعلها أصلًا)', 'عالية'];
    if (/مصروف|مصاريف|عمولات?|رسوم/.test(n) && /بنكي|بنك|bank/i.test(n)) return ['5', 'مصروفات بنكية (ليست أصلًا رغم كلمة بنك)', 'عالية'];
    if (/رواتب|أجور|اجور|مصروف|مصاريف|إيجار|ايجار/.test(n) && /مستحق|accrued/i.test(n)) return null; // ambiguous: accrued liability (2) or expense (5) by substance, never a high wrong-group flag from the name alone
    if (/مقدم|prepaid/i.test(n)) return ['1', 'أصول — مصروفات مدفوعة مقدمًا', 'عالية'];
    if (/بنك|مصرف|نقد|صندوق|خزين|bank|cash/i.test(n)) return ['1', 'أصول — نقد وبنوك', 'عالية'];
    if (/مخزون|inventory/i.test(n)) return ['1', 'أصول — مخزون', 'عالية'];
    // Asset only for an actual asset account name, not a company name (شركة/مؤسسة ...)
    if (/أصول ثابتة|سيار|معدات|أثاث|مباني|أراضي|fixed asset/i.test(n) && !/مصروف|إهلاك|شركة|مؤسسة|موسسة/.test(n)) return ['1', 'أصول ثابتة', 'متوسطة'];
    if (/مجمع\s+إهلاك|accumulated/i.test(n)) return ['1', 'أصول — مجمع إهلاك (حساب مقابل دائن)', 'عالية'];
    if (/ضريبة.*(مستحق|دائن)|مستحق|قروض|قرض|دائنون|payable|accrued|loan/i.test(n)) return ['2', 'التزامات', 'متوسطة'];
    if (/مردودات|مرتجع|خصم مسموح|sales return/i.test(n)) return ['4', 'إيرادات — حساب مقابل مدين بطبيعته (مردودات/خصم)', 'عالية'];
    if (/ضريبة.*(مدفوع|مدخلات|مشتريات)|vat.*(input|paid)/i.test(n)) return ['1', 'أصول — ضريبة قيمة مضافة مدفوعة/مدخلات (مدينة بطبيعتها)', 'عالية'];
    if (/إيراد|مبيعات|revenue|sales/i.test(n) && !/تكلفة/.test(n)) return ['4', 'إيرادات', 'عالية'];
    if (/مصروف|مصاريف|تكلفة|إهلاك|رواتب|أجور|expense|cost|depreciation/i.test(n)) return ['5', 'مصروفات', 'عالية'];
    return null;
  }
  const IMPLICIT_PARENT = [['12041','1204 عملاء'],['12043','1204 عهد ومقدمات'],['1204','1204 عملاء/عهد'],['1201','1201 نقدية وبنوك'],['1202','1202 بنوك'],['1212','1212 جاري شركاء'],['13','13 أصول ثابتة'],['11','11 أصول'],['2211','2211 موردون'],['215','215 ضريبة مستحقة'],['21','21 التزامات متداولة'],['31','31 رأس المال'],['33','33 جاري شركاء'],['34','34 جاري شركاء'],['41','41 إيرادات'],['51','51 تكلفة'],['52','52 مصروفات تشغيل'],['55','55 مصروفات إدارية'],['56','56 مصروفات'],['1','1 أصول'],['2','2 التزامات'],['3','3 حقوق ملكية'],['4','4 إيرادات'],['5','5 مصروفات'],['6','6 مصروفات']];
  const implicitParent = code => { const hit = IMPLICIT_PARENT.find(p => String(code).startsWith(p[0]) && String(code).length > p[0].length); return hit ? hit[1] : null; };
  function chartNotes(D, push) {
    const { src, list, hasCoa } = chartAccounts(D), codes = {};
    list.forEach(a => { (codes[a.code] = codes[a.code] || []).push(a); });
    Object.keys(codes).filter(c => c && new Set(codes[c].map(a => a.name)).size > 1).forEach(c =>
      push('دليل الحسابات', 'high', T('كود مكرر بأسماء مختلفة', 'Duplicate code, different names'), c + ': ' + codes[c].map(a => a.name).join(' / '), codes[c][0].bal,
        T('نفس الكود مستخدم لأكثر من حساب في ' + src, 'Same code used for several accounts'), T('وحّد الكود لحساب واحد وانقل الباقي لأكواد جديدة.', 'Keep one account per code.')));
    // Duplicate client/account: ONE grouped note per normalized name, showing exactly
    // where: both codes, balance per code, and every composing entry (no/date/amount/desc).
    const normName = x => String(x || '').replace(/[\u064B-\u0652]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/^(شركه|شركة|مؤسسه|مؤسسة|موسسه)\s+/, '').replace(/[^\w\u0600-\u06FF]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    const allLines = [...((D && D.opnAll) || []), ...((D && D.L) || [])];
    const names = {}; list.forEach(a => { const k = normName(a.name); if (k) (names[k] = names[k] || []).push(a); });
    // Parent/type key: same name under DIFFERENT parents (e.g. مصروف تسويق تحت بيعي
    // وكود تاني تحت إداري، أو عميل ومورد بنفس الاسم) is legitimate, NOT a duplicate.
    const nameByCode = {}; list.forEach(a => { if (a.code && !nameByCode[a.code]) nameByCode[a.code] = a.name; });
    const actualParent = code => { const c = String(code || ''); let best = '';
      Object.keys(nameByCode).forEach(k => { if (k !== c && c.startsWith(k) && k.length > best.length) best = k; });
      return best; };
    const parentKey = (code, acct) => { if (acct && acct.parent) return String(acct.parent); const c = String(code || ''), ap = actualParent(c); if (ap) return ap; // z61: chart parent column wins; prefix alone made siblings (611/6110) parent/child
      if (/^12041/.test(c)) return '12041'; if (/^1204/.test(c)) return '1204';
      if (/^2211/.test(c)) return '2211'; if (/^1212/.test(c)) return '1212';
      const imp = implicitParent(c); return imp ? imp.split(' ')[0] : (c.length >= 2 ? c.slice(0, 1) : c); };
    const parentLab = code => { const ap = actualParent(code);
      return ap ? ap + ' ' + (nameByCode[ap] || '') + T(' (أب فعلي من الدليل)', ' (actual parent from chart)')
        : (implicitParent(code) || (parentKey(code) + ' ' + (GROUP[String(code)[0]] || ''))) + T(' (أب ضمني من الكود، لا سطر أب في الدليل)', ' (implicit parent from code)'); };
    Object.values(names).forEach(group => {
      const byCode = {}; group.forEach(a => { if (a.code && !byCode[a.code]) byCode[a.code] = a; });
      const allAccts = Object.values(byCode); if (allAccts.length < 2) return;
      const byParent = {}; allAccts.forEach(a => (byParent[parentKey(a.code, a)] = byParent[parentKey(a.code, a)] || []).push(a));
      Object.values(byParent).filter(g => g.length >= 2).forEach(accts => {
      const otherParent = allAccts.filter(a => parentKey(a.code) !== parentKey(accts[0].code));
      const isClient = accts.some(a => /^1204/.test(a.code));
      const isSupplier = accts.some(a => /^2211/.test(a.code));
      const kindAr = isClient ? 'العميل' : isSupplier ? 'المورد' : 'الحساب';
      const dispName = accts[0].name;
      let totalEntries = 0; const entryNos = [], textParts = [];
      const blocks = accts.map(a => {
        const lines = allLines.filter(l => String(l.code || '') === a.code).slice().sort((x, y) => String(x.date).localeCompare(String(y.date)));
        totalEntries += lines.length;
        lines.forEach(l => { entryNos.push({ no: String(l.no || ('سطر ' + l.row)), date: l.date || '', year: String(l.date || '').slice(0, 4), key: l.reportKey || l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('سطر ' + l.row))) });
          textParts.push(a.code + ' | قيد ' + (l.no || ('سطر ' + l.row)) + ' | ' + (l.date || '') + ' | مدين ' + fmt(l.dr || 0) + ' | دائن ' + fmt(l.cr || 0) + ' | ' + (l.ds || l.es || '')); });
        const rows = lines.length ? lines.map(l => '<tr><td><b>🧾 ' + esc(l.no || ('سطر ' + l.row)) + '</b></td><td>' + esc(l.date || '-') + '</td><td>' + fmt(l.dr || 0) + '</td><td>' + fmt(l.cr || 0) + '</td><td>' + esc(l.ds || l.es || '-') + '</td></tr>').join('')
          : '<tr><td colspan="5">' + T('لا قيود محملة على الكود ده في الفترة دي — الحساب موجود في الدليل بس.', 'No loaded entries on this code.') + '</td></tr>';
        return '<div style="margin:6px 0"><b>' + esc(a.code) + ' - ' + esc(a.name) + '</b> · ' + T('الأب: ', 'Parent: ') + esc(parentLab(a.code)) + ' · ' + T('الرصيد', 'Balance') + ' <b>' + fmt(a.bal) + '</b> · ' + lines.length + ' ' + T('سطر قيد', 'entry lines') +
          '<table style="width:100%;margin-top:4px"><thead><tr><th>' + T('رقم القيد', 'Entry no.') + '</th><th>' + T('التاريخ', 'Date') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th><th>' + T('الوصف', 'Description') + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      }).join('');
      push(isClient ? 'عميل مكرر' : isSupplier ? 'مورد مكرر' : 'حساب مكرر', 'med',
        isClient ? T('عميل متكون مرتين بأكواد مختلفة', 'Customer created twice with different codes')
          : isSupplier ? T('مورد متكون مرتين بأكواد مختلفة', 'Supplier created twice with different codes')
          : T('حساب مكرر: نفس الاسم ونفس الأب بأكواد مختلفة', 'Duplicate account: same name and parent, different codes'),
        dispName + ': ' + accts.map(a => a.code + ' (' + T('الأب', 'parent') + ' ' + parentLab(a.code) + '، ' + T('رصيد', 'balance') + ' ' + fmt(a.bal) + ')').join('، '),
        accts.reduce((t, a) => t + Math.abs(a.bal), 0),
        T('نفس ' + kindAr + ' متسجل على ' + accts.length + ' أكواد (' + accts.map(a => a.code).join('، ') + ') وكلهم تحت نفس الأب (' + parentLab(accts[0].code) + ')، فده تكرار حقيقي والرصيد متقسم بينهم والتقارير بتتلخبط.' + (otherParent.length ? ' وفي نفس الاسم تحت أب مختلف (' + otherParent.map(a => a.code + ' ← ' + parentLab(a.code)).join('، ') + ') وده مش محسوب تكرار، غالبًا مشروع زي إداري وبيعي.' : '') + ' افتح «فين بالظبط» تحت عشان تشوف كل قيد مكون كل كود برقمه وتاريخه.', 'Same name and same parent on several codes; same name under a different parent is not counted.'),
        T('ادمجهم: سيب الكود الأصلي، وانقل رصيد وقيود الكود المكرر ليه بقيد تصحيح، واقفل الكود المكرر في البرنامج عشان ما يتكونش تاني.', 'Merge into the original code and close the duplicate.'),
        entryNos,
        { html: '<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:700;color:#14285a">📍 ' + T('فين بالظبط؟ كل القيود المكونة لكل كود', 'Exactly where? Every composing entry per code') + ' (' + totalEntries + ' ' + T('سطر', 'lines') + ')</summary>' + blocks + '</details>',
          text: textParts.join(' || ') });
      });
    });
    const codeSet = new Set(list.map(a => a.code)), implicit = [], orphans = [];
    list.forEach(a => {
      const natT = String(a.type || '').trim().toLowerCase().replace(/[\s-]+/g, '_'); const natureKnown = /^(asset_|liability_|equity|income|expense|current_assets|fixed_assets|current_liabilities|non_current_liabilities|cost_of_revenue|other_income|depreciation|prepayments|bank_and_cash|receivable|payable|credit_card|expenses|current_year_earnings)/.test(natT); // Odoo nature is source truth: 400xxx cost / 500xxx sales / 604000 equity are NOT wrong-group
      const typeGroup = /أصول/.test(a.type || '') ? '1' : /التزامات|خصوم/.test(a.type || '') ? '2' : /حقوق/.test(a.type || '') ? '3' : /إيرادات/.test(a.type || '') ? '4' : /تكلفة|مصروفات/.test(a.type || '') ? '5' : null; // z61: Arabic chart types are explicit nature
      const exp = (natureKnown || (typeGroup && typeGroup === String(a.code || '')[0]) || (typeGroup === '5' && String(a.code || '')[0] === '6')) ? null : expectedGroup(a.name, a.code), first = String(a.code || '')[0];
      const partnerOk = /جاري\s+(الشريك|الشركاء)/.test(a.name) && (/^1212/.test(a.code) || /^[34]/.test(a.code));
      if (exp && first && exp[0] !== first && !(exp[0] === '5' && first === '6') && !partnerOk) {
        const sug = exp[0] + String(a.code).slice(1);
        const entry = Math.abs(a.bal) > 0.005 ? T(' قيد تصحيح مقترح بالرصيد ' + fmt(Math.abs(a.bal)) + ': مدين الحساب الصحيح (' + sug + ' - ' + a.name + ') / دائن الحساب الحالي (' + a.code + ') لو الرصيد مدين، والعكس لو دائن.', ' Proposed correction entry for the balance.') : '';
        push('دليل الحسابات', exp[2] === 'عالية' ? 'high' : 'med', T('حساب في مجموعة غلط', 'Account in wrong group'), a.code + ' - ' + a.name, a.bal,
          T('الاسم يدل على ' + exp[1] + ' لكن الكود في مجموعة ' + (GROUP[first] || first) + '، ثقة ' + exp[2] + (a.moves ? '، وعليه ' + a.moves + ' سطر حركة في القيود — تابع حركة القيد قبل التصحيح: لو الطرف المقابل مصروف/إيراد تشغيلي فالحساب غالبًا في مكانه الصحيح.' : ''), 'Name implies another group; follow entry movement before correcting'),
          T('الكود/المجموعة المقترحة: ' + sug + ' (' + exp[1] + ').' + entry, 'Suggested code/group with correction entry.'));
      }
      if (/^2211/.test(a.code) && /عميل|عملاء/.test(a.name)) push('دليل الحسابات', 'high', T('عميل تحت أكواد الموردين', 'Customer under supplier codes'), a.code + ' - ' + a.name, a.bal, T('2211 مجموعة موردين', '2211 is suppliers'), T('انقله لأكواد العملاء 12041 بقيد تصحيح بالرصيد.', 'Move to customer codes.'));
      if (/^12041/.test(a.code) && /مورد/.test(a.name)) push('دليل الحسابات', 'high', T('مورد تحت أكواد العملاء', 'Supplier under customer codes'), a.code + ' - ' + a.name, a.bal, T('12041 مجموعة عملاء', '12041 is customers'), T('انقله لأكواد الموردين 2211 بقيد تصحيح بالرصيد.', 'Move to supplier codes.'));
      if (hasCoa && a.code.length >= 4 && !(a.parent && codeSet.has(String(a.parent))) && ![...codeSet].some(c => c !== a.code && a.code.startsWith(c))) {
        const par = implicitParent(a.code);
        if (par && /^[1-6]\d+$/.test(a.code)) implicit.push({ a, par }); else orphans.push(a);
      }
      if (hasCoa && a.moves > 0 && list.some(b => b.code !== a.code && (b.parent ? String(b.parent) === a.code : b.code.startsWith(a.code)))) // z61: actual children only — 6110 is sibling of 611 (parent 61), not its child
        push('دليل الحسابات', 'low', T('ترحيل على حساب أب له حسابات فرعية', 'Posting to parent account with children'), a.code + ' - ' + a.name, a.bal,
          T('عليه ' + a.moves + ' سطر قيد وله حسابات فرعية تحته', 'Has postings and child accounts'), T('رحّل على الحساب الفرعي المناسب بس.', 'Post to child accounts only.'));
    });
    if (implicit.length) push('دليل الحسابات', 'low', T('حسابات أبها ضمني من الكود — مش غلطة', 'Accounts with implicit parent from code — not an error'),
      implicit.length + T(' حساب، مثال: ', ' accounts, e.g. ') + implicit.slice(0, 6).map(x => x.a.code + ' - ' + x.a.name + ' ← أبوه ' + x.par).join('، '),
      implicit.reduce((t, x) => t + Math.abs(x.a.bal), 0),
      T('ملف الدليل المحمّل مفيهوش سطر للحساب الأب نفسه، بس بادئة الكود بتقول مجموعته: حساب العميل تحت مجموعة العملاء، والمورد تحت مجموعة الموردين، والنقدية تحت مجموعة النقدية. دي مش غلطة في الحساب ولا في رصيده، والتقارير بتجمعه في مجموعته صح.', 'Parent row missing from chart file, but code prefix gives the group; not an error.'),
      T('مش مطلوب إجراء. لو عايز الدليل يبقى شجرة كاملة في البرنامج، ضيف سطور الآباء (1204، 2211...) في دفترة، وده شكلي بس.', 'No action needed; adding parent rows is cosmetic.'));
    if (orphans.length) push('دليل الحسابات', 'med', T('أكواد يتيمة فعلًا بدون مجموعة معروفة', 'Truly orphan codes with no known group'),
      orphans.length + T(' حساب: ', ' accounts: ') + orphans.slice(0, 8).map(a => a.code + ' - ' + a.name).join('، '),
      orphans.reduce((t, a) => t + Math.abs(a.bal), 0),
      T('الكود مش بيبدأ بمجموعة معروفة (1 أصول، 2 التزامات، 3 ملكية، 4 إيراد، 5/6 مصروف) أو شكله غير متسق، فالتجميع ممكن يضيعه.', 'Code has no known group prefix.'),
      T('صحح الكود في الدليل لمجموعته الصحيحة.', 'Fix the code to its correct group.'));
    const inactive = list.filter(a => !a.moves && Math.abs(a.bal) < 0.005);
    if (hasCoa && inactive.length && (D.L || []).length) push('دليل الحسابات', 'low', T('حسابات بلا حركة ورصيدها صفر', 'Inactive zero accounts'),
      inactive.length + T(' حساب: ', ' accounts: ') + inactive.slice(0, 8).map(a => a.code + ' - ' + a.name).join('، '), 0,
      T('من ' + src + ' ولا حركة لها في القيود المحملة', 'No movement in loaded journal'), T('راجعها: اقفل غير المستخدم أو سيبه لو مخطط له.', 'Close unused accounts or keep if planned.'));
    return { src, count: list.length };
  }
  // ---- chartered-accountant level review rules (z59) ----
  // Per-account ageing with evidence entries, age in days, severity and a proposed
  // adjusting entry. Thresholds are deliberately conservative: legitimate prepaid
  // within its period, supplier/customer within terms, contra-asset depreciation
  // and same-name-different-parent accounts are never flagged here.
  function auditPro(D, push, entryRef) {
    const L = (D && D.L) || [], ALL = [...((D && D.opnAll) || []), ...L].filter(l => l.date);
    if (!ALL.length) return;
    const asOf = (D && (D.asOf || D.to)) || ALL.map(l => l.date).sort().slice(-1)[0];
    const day = s => { const t = Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? null : t / 86400000; };
    const age = s => { const a = day(s), b = day(asOf); return (a == null || b == null) ? null : Math.round(b - a); };
    const accts = {};
    ALL.forEach(l => { const k = String(l.code || '') + ' - ' + (l.acct || ''); const o = accts[k] = accts[k] || { k, code: String(l.code || ''), acct: l.acct || '', bal: 0, lines: [] }; o.bal += net(l); o.lines.push(l); });
    Object.values(accts).forEach(o => o.lines.sort((a, b) => String(a.date).localeCompare(String(b.date))));
    const refs = (o, n) => o.lines.slice(-(n || 8)).map(entryRef);
    const lastMove = o => o.lines.length ? o.lines[o.lines.length - 1].date : '';
    const lastSide = (o, side) => { const x = o.lines.filter(l => (side === 'dr' ? l.dr : l.cr) > 0.005); return x.length ? x[x.length - 1].date : ''; };
    // FIFO open items: oldest unmatched amount on the balance side
    function fifo(o, side) { // side 'cr': credits opened, debits settle; 'dr': reverse. Chronological: a settlement only closes items opened on/before its date (z62: Dec payment must not hide Nov card charge)
      const open = []; let excess = 0;
      o.lines.forEach(l => { const openAmt = (side === 'cr' ? l.cr : l.dr) || 0, settleAmt = (side === 'cr' ? l.dr : l.cr) || 0;
        let st = settleAmt + excess; excess = 0;
        for (const it of open) { if (st <= 0.005) break; const t = Math.min(it.a, st); it.a = r2(it.a - t); st -= t; }
        excess = r2(st);
        if (openAmt > 0.005) { const t = Math.min(openAmt, excess); excess = r2(excess - t); if (openAmt - t > 0.005) open.push({ d: l.date, a: r2(openAmt - t), l }); } });
      return { open: open.filter(x => x.a > 0.005), excess: r2(excess) };
    }
    const sevAge = (a, med, high) => a >= high ? 'high' : a >= med ? 'med' : null;
    const ageTxt = (from, a) => T('العمر ' + a + ' يوم (من ' + from + ' إلى نهاية الفترة ' + asOf + ')', 'Age ' + a + ' days (from ' + from + ' to period end ' + asOf + ')');
    const isSup = o => /^2211/.test(o.code) || (/مورد|supplier|vendor/i.test(o.acct) && !/مصروف/.test(o.acct));
    const isCli = o => /^12041/.test(o.code) || (/عملاء|عميل|customer|receivable/i.test(o.acct) && !/مورد/.test(o.acct));
    const isPrepaid = o => /^1/.test(o.code) && /مقدم|prepaid|مدفوع\s*مقدما/i.test(o.acct) && !/مورد|عميل|تكلفة|مصروف|ضمان/.test(o.acct); // z64: 513 تكلفة خدمات مقدمة is COGS, not prepaid asset
    const isAccrued = o => (/مستحق|accrued/i.test(o.acct) && /^2/.test(o.code) && !/ضريب|vat/i.test(o.acct));
    const isCustody = o => /عهدة|عهد(?![\u0600-\u06FF])|custody/i.test(o.acct);
    const isAdvance = o => /سلف|مقدمات\s*(موظفين|عاملين)|دفعات\s*مقدمة\s*(للموردين|موردين)|employee advance/i.test(o.acct);
    const isVat = o => /ضريب|vat/i.test(o.acct);
    const isCard = o => /بطاقة\s*ائتمان|كارت\s*ائتمان|credit\s*card/i.test(o.acct);
    const isLoan = o => /قرض|قروض|تسهيلات|تمويل|مرابحة|loan|facility/i.test(o.acct) && /^2/.test(o.code);
    const isInv = o => /مخزون|inventory/i.test(o.acct);
    const isCash = o => /صندوق|خزينة|نقدية|cash/i.test(o.acct) && !/بنك/.test(o.acct);
    const isAccDep = o => /مجمع\s*إهلاك|إهلاك\s*متراكم|accumulated\s*depre/i.test(o.acct);
    const isFixed = o => /أصول ثابتة|معدات|أثاث|سيارات|آلات|مباني|أراضي|fixed asset|equipment/i.test(o.acct) && !/مصروف|إهلاك|صيانة|إيجار/.test(o.acct) && /^1/.test(o.code);

    Object.values(accts).forEach(o => {
      const bal = r2(o.bal), lm = lastMove(o), lmAge = age(lm);
      // 1) accrued expenses aged / untreated
      if (isAccrued(o) && bal < -0.005) { const f = fifo(o, 'cr'), old = f.open[0], a = old ? age(old.d) : lmAge;
        const sev = a != null ? sevAge(a, 61, 181) : null;
        if (sev) push('مصروف مستحق قديم', sev, T('مصروف مستحق لم يُعالج من فترة طويلة', 'Accrued expense untreated for a long period'), o.k, -bal,
          ageTxt(old ? old.d : lm, a) + T('، رصيد مستحق ', ', accrued balance ') + fmt(-bal) + T(' بدون سداد/عكس يغطيه. المستحق اللي عدى عليه أكتر من شهرين بدون معالجة غالبًا اتسدد من حساب تاني أو لم يعد التزامًا، فبيضخم الالتزامات والمصروفات.', ' with no covering payment/reversal.'),
          T('راجع المستند: لو اتسدد اعكس القيد (من ح/ ' + o.acct + ' ' + fmt(-bal) + ' إلى ح/ البنك/المصروف)، ولو لم يعد التزامًا اعكسه على المصروف (من ح/ ' + o.acct + ' إلى ح/ المصروف الأصلي)، ولو لسه مستحق وثّق تاريخ السداد المتوقع.', 'Pay, reverse against the original expense, or document expected payment date.'), refs(o)); }
      // 2) prepaid not amortised / expired
      if (isPrepaid(o) && bal > 0.005) { const lastCr = lastSide(o, 'cr'), ref = lastCr || o.lines[0].date, a = age(ref);
        const sev = a != null ? sevAge(a, 61, 366) : null;
        if (sev && (a >= 366 || !lastCr || age(lastCr) >= 61)) push('مصروف مقدم لم يُحمّل', a >= 366 ? 'high' : 'med',
          T(a >= 366 ? 'مصروف مقدم منتهي وما زال في الدفاتر' : 'مصروف مقدم لم يُحمّل على الفترة', 'Prepaid expense not amortised / expired'), o.k, bal,
          ageTxt(ref, a) + T('، رصيد مقدم ', ', prepaid balance ') + fmt(bal) + (lastCr ? T(' وآخر تحميل بتاريخ ' + lastCr, ', last amortisation ' + lastCr) : T(' ولم يُحمّل أي جزء منه على المصروف', ' with no amortisation recorded')) + T('. المقدم اللي ما بيتحركش بيخفي مصروف الفترة ويضخم الأصول.', '.'),
          T('حمّل الجزء المستهلك: من ح/ المصروف (إيجار/تأمين/اشتراك) إلى ح/ ' + o.acct + ' بقيمة الجزء المنقضي من المدة، ولو انتهت المدة كلها حمّل الرصيد كله ' + fmt(bal) + '.', 'Amortise the expired portion: Dr expense / Cr prepaid.'), refs(o)); }
      // 3) supplier aged beyond terms + old debit supplier
      if (isSup(o)) { const f = fifo(o, 'cr'), old = f.open[0];
        if (bal < -0.005 && old) { const a = age(old.d), sev = a != null ? sevAge(a, 91, 181) : null;
          if (sev) push('مورد متأخر', sev, T('مورد عدى عليه أكثر من 90 يوم بدون سداد', 'Supplier unpaid beyond 90 days'), o.k, f.open.reduce((t, x) => t + x.a, 0),
            ageTxt(old.d, a) + T('، أقدم مبلغ مفتوح ', ', oldest open amount ') + fmt(old.a) + T(' من قيد ', ' from entry ') + (old.l.no || '') + T('، وإجمالي المستحق ', ', total payable ') + fmt(-bal) + T('. التأخير الطويل خطر على التوريد وممكن يكون فاتورة مكررة أو نزاع غير موثق.', '.'),
            T('طابق كشف حساب المورد، وجدول السداد أو وثّق النزاع؛ لو الفاتورة مكررة اعكسها (من ح/ المورد إلى ح/ المصروف/المخزون).', 'Reconcile supplier statement; schedule payment or document dispute.'), f.open.slice(0, 8).map(x => entryRef(x.l))); }
        if (bal > 0.005) { const fd = fifo(o, 'dr'), od = fd.open[0], a = od ? age(od.d) : null, sev = a != null ? sevAge(a, 91, 181) : null;
          if (sev) push('مورد مدين قديم', sev, T('دفعة مقدمة لمورد لم تُقفل بفاتورة', 'Supplier advance not cleared by invoice'), o.k, bal,
            ageTxt(od.d, a) + T('، رصيد مدين ', ', debit balance ') + fmt(bal) + T(' يعني دفعنا قبل الاستلام ولسه مفيش فاتورة تقفله. ممكن بضاعة لم تصل أو دفعة مكررة.', ' paid before delivery with no invoice to clear it.'),
            T('اطلب الفاتورة/إثبات الاستلام واقفلها (من ح/ مخزون/مصروف إلى ح/ المورد)، أو استرد الدفعة لو لم يتم التوريد.', 'Obtain invoice/goods receipt or recover the advance.'), fd.open.slice(0, 8).map(x => entryRef(x.l))); } }
      // 4) customer receivables aged
      if (isCli(o) && bal > 0.005) { const f = fifo(o, 'dr'), old = f.open[0], a = old ? age(old.d) : null, sev = a != null ? sevAge(a, 91, 181) : null;
        if (sev) push('عميل متأخر', sev, T('عميل متأخر أكثر من 90 يوم', 'Customer overdue beyond 90 days'), o.k, f.open.reduce((t, x) => t + x.a, 0),
          ageTxt(old.d, a) + T('، أقدم مبلغ مفتوح ', ', oldest open amount ') + fmt(old.a) + T(' من قيد ', ' from entry ') + (old.l.no || '') + T('، وإجمالي المستحق على العميل ', ', total receivable ') + fmt(bal) + T('. التأخير الطويل يستدعي مخصص ديون مشكوك فيها.', '.'),
          T('تابع التحصيل وطابق كشف العميل، واعمل مخصص عند الحاجة: من ح/ مصروف ديون مشكوك فيها إلى ح/ مخصص ديون مشكوك فيها.', 'Chase collection; provide for doubtful debts if needed.'), f.open.slice(0, 8).map(x => entryRef(x.l))); }
      // 4b) customer advance (credit balance) aged / not applied to invoices (z60, Ahmed)
      // Mirror of supplier-debit: client paid an advance recorded in the client
      // account and nothing moved/applied against it for a period.
      if (isCli(o) && bal < -0.005) { const f = fifo(o, 'cr'), old = f.open[0], a = old ? age(old.d) : null, sev = a != null ? sevAge(a, 61, 181) : null;
        if (sev) { const separate = /^2/.test(o.code) && /دفعات?\s*مقدمة|مقدمات?\s*(من\s*)?(ال)?عملاء|التزام\s*عقد|contract\s*liability|customer\s*advance/i.test(o.acct);
          push('دفعة مقدمة من عميل قديمة', sev, T('دفعة مقدمة من عميل لم تُطبق على فواتير من فترة طويلة', 'Customer advance not applied to invoices for a long period'), o.k, -bal,
            ageTxt(old.d, a) + T('، أقدم دفعة مفتوحة ', ', oldest open advance ') + fmt(old.a) + T(' من قيد ', ' from entry ') + (old.l.no || '') + T(' بتاريخ ' + old.d + '، وإجمالي الرصيد الدائن ', ' dated ' + old.d + ', total credit balance ') + fmt(-bal) + T(' بدون حركة/تطبيق على فواتير يغطيه. الدفعة المقدمة الراكدة التزام عقد (IFRS 15) مش إيراد: لو اتعرف بيها إيراد بدري الربح مبالغ فيه، ولو الشغل اتسلم ولسه ما اتطبقتش فالإيراد والذمم ناقصين، وممكن تكون دفعة مكررة أو مستحقة الرد للعميل.', ' with no application against invoices covering it. A stale advance is a contract liability (IFRS 15), not revenue.'),
            T((separate ? 'العرض سليم في حساب دفعات مقدمة/التزام عقد منفصل. ' : 'العرض محتاج تصحيح: الدفعة مسجلة جوه حساب العميل (ذمم مدينة) فبتقلل الذمم بدل ما تظهر التزامًا — انقلها: من ح/ ' + o.acct + ' ' + fmt(-bal) + ' إلى ح/ دفعات مقدمة من عملاء (التزام عقد) ' + fmt(-bal) + '. ')
              + 'وبعدين طبّقها على الفواتير عند التسليم/الإصدار: من ح/ دفعات مقدمة من عملاء إلى ح/ العميل (أو الإيراد وضريبة المخرجات)، أو ردّها للعميل لو لم يتم التنفيذ: من ح/ دفعات مقدمة من عملاء إلى ح/ البنك، ووثّق اتفاق العميل.',
              (separate ? 'Presentation in a separate advances/contract-liability account is correct. ' : 'Reclassify out of receivables: Dr customer / Cr customer advances (contract liability). ') + 'Then apply to invoices on delivery, or refund if not performed.'), f.open.slice(0, 8).map(x => entryRef(x.l))); } }
      // 5) stale custody / advances
      if ((isCustody(o) || isAdvance(o)) && bal > 0.005) { const lastCr = lastSide(o, 'cr'), ref = lastCr || o.lines[0].date, a = age(ref), sev = a != null ? sevAge(a, 61, 181) : null;
        if (sev) push(isCustody(o) ? 'عهدة' : 'سلف ومقدمات قديمة', sev, T(isCustody(o) ? 'عهدة بدون تسوية من فترة طويلة' : 'سلفة/مقدمة قديمة بدون تسوية', 'Stale custody/advance'), o.k, bal,
          ageTxt(ref, a) + T('، رصيد ', ', balance ') + fmt(bal) + (lastCr ? T(' وآخر تسوية ' + lastCr, ', last settlement ' + lastCr) : T(' ولا توجد أي تسوية مسجلة', ' with no settlement recorded')) + '.',
          T('اطلب كشف التسوية والمستندات، وسوِّها: من ح/ المصروف/البنك إلى ح/ ' + o.acct + '، أو خصمها من الراتب/المستحقات لو لم تُسوَّ.', 'Request settlement statement and clear it.'), refs(o)); }
      // 6) VAT unsettled old
      if (isVat(o) && Math.abs(bal) > 0.005 && /مستحق|مستردة|payable|receivable/i.test(o.acct)) { const a = lmAge, sev = a != null ? sevAge(a, 101, 181) : null;
        if (sev) push('ضريبة قيمة مضافة', sev, T(bal < 0 ? 'ضريبة مستحقة قديمة لم تُسدد' : 'ضريبة مستردة قديمة لم تُسوَّ', 'Old unsettled VAT balance'), o.k, bal,
          ageTxt(lm, a) + T('، رصيد ', ', balance ') + fmt(Math.abs(bal)) + T(' وآخر حركة ' + lm + '. ربع ضريبي كامل عدى بدون تسوية/سداد، فالإقرار أو السداد غالبًا ناقص.', ', last movement ' + lm + '.'),
          T(bal < 0 ? 'راجع إقرار الربع وسدد: من ح/ ضريبة مستحقة إلى ح/ البنك، مع غرامات التأخير إن وجدت.' : 'طابق الإقرارات واطلب الاسترداد أو رحّله للربع التالي بقيد تسوية موثق.', 'Reconcile VAT returns and settle.'), refs(o)); }
      // 7) credit card / facility unreconciled
      if (isCard(o) && bal < -0.005) { const lastDr = lastSide(o, 'dr'), ref = lastDr || o.lines[0].date, a = age(ref), sev = a != null ? sevAge(a, 46, 91) : null;
        if (sev) push('بطاقة ائتمان / تسهيلات', sev, T('بطاقة ائتمان بدون سداد/مطابقة', 'Credit card unpaid/unreconciled'), o.k, -bal,
          ageTxt(ref, a) + T('، رصيد مستحق ', ', balance due ') + fmt(-bal) + T(' وآخر سداد ' + (lastDr || 'لا يوجد') + '. الكارت لازم يتطابق مع كشف البنك شهريًا وإلا الفوائد والرسوم بتضيع.', ', last payment ' + (lastDr || 'none') + '.'),
          T('طابق كشف البنك، وسجل الفوائد/الرسوم (من ح/ مصاريف بنكية إلى ح/ البطاقة) ثم السداد (من ح/ البطاقة إلى ح/ البنك).', 'Reconcile card statement; record charges then payment.'), refs(o)); }
      // 8) inventory stale (negative handled by balance rule)
      if (isInv(o) && bal > 0.005 && lmAge != null && lmAge >= 181)
        push('مخزون راكد', lmAge >= 366 ? 'high' : 'med', T('مخزون بدون حركة من فترة طويلة', 'Inventory with no movement for a long period'), o.k, bal,
          ageTxt(lm, lmAge) + T('، رصيد مخزون ', ', inventory balance ') + fmt(bal) + T(' وآخر حركة ' + lm + '. الركود الطويل يعني بضاعة تالفة/منتهية أو جرد غير محدث، وقيمتها ممكن تكون مبالغ فيها.', ', last movement ' + lm + '.'),
          T('اعمل جرد فعلي وقارن بالدفاتر، واعمل مخصص هبوط قيمة عند الحاجة: من ح/ مصروف هبوط مخزون إلى ح/ مخصص هبوط مخزون.', 'Physical count; provide for obsolescence if needed.'), refs(o));
      // 9) dormant large cash
      if (isCash(o) && bal > 10000 && lmAge != null && lmAge >= 91)
        push('نقدية راكدة', 'low', T('نقدية كبيرة بدون حركة', 'Large dormant cash balance'), o.k, bal,
          ageTxt(lm, lmAge) + T('، رصيد نقدية ', ', cash balance ') + fmt(bal) + T(' وآخر حركة ' + lm + '. نقدية كبيرة راكدة خطر رقابي وممكن تكون غير موجودة فعليًا.', ', last movement ' + lm + '.'),
          T('اعمل جرد مفاجئ للخزينة وطابق بالدفاتر، وحوّل الفائض للبنك.', 'Surprise cash count; bank the surplus.'), refs(o));
      // 10) partner current old debit (age detail beyond generic note)
      if (/جاري\s*(الشريك|الشركاء)/.test(o.acct) && bal > 1000 && lmAge != null && lmAge >= 181)
        push('جاري شريك', 'high', T('جاري شريك مدين قديم بدون حركة', 'Old partner debit with no movement'), o.k, bal,
          ageTxt(lm, lmAge) + T('، الشريك مدين بـ', ', partner owes ') + fmt(bal) + T(' وآخر حركة ' + lm + '. سحوبات قديمة بدون سداد بتأكل رأس المال.', ', last movement ' + lm + '.'),
          T('اتفق على سداد مجدول أو إعادة تصنيف موثقة كقرض/توزيعات، ووثّق قرار الشركاء.', 'Agree scheduled repayment or documented reclassification.'), refs(o));
    });
    // 10b) related parties / partner current analysis (z60, Ahmed): why did جاري الشريك move?
    // Per partner: totals, count, largest entries, withdrawals vs capital/profit,
    // partner paying company costs, company paying partner personal items, round
    // amounts, undocumented lines, year-end spikes, growing debit. A normal
    // documented capital contribution alone is NOT flagged. IAS 24 disclosure.
    const isPartner = o => /جاري\s*(الشريك|الشركاء)|أطراف\s*ذات\s*علاقة|طرف\s*ذو\s*علاقة|شركة\s*شقيقة|partner\s*current|related\s*part/i.test(o.acct);
    const byEntP = {}; ALL.forEach(l => { const k = l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('r' + l.row))); (byEntP[k] = byEntP[k] || []).push(l); });
    const capitalTot = Object.values(accts).filter(o => /رأس\s*(ال)?مال|راس\s*(ال)?مال|capital/i.test(o.acct) && !/جاري/.test(o.acct)).reduce((t, o) => t + Math.max(0, -o.bal), 0);
    const profitTot = -Object.values(accts).filter(o => /^[456]/.test(o.code)).reduce((t, o) => t + o.bal, 0);
    Object.values(accts).filter(isPartner).forEach(o => {
      const drT = o.lines.reduce((t, l) => t + (l.dr || 0), 0), crT = o.lines.reduce((t, l) => t + (l.cr || 0), 0);
      if (drT + crT <= 0.005) return;
      const bal = r2(o.bal), largest = o.lines.slice().sort((a, b) => Math.max(b.dr || 0, b.cr || 0) - Math.max(a.dr || 0, a.cr || 0)).slice(0, 3);
      const noDs = o.lines.filter(l => !String(l.ds || '').trim() && !String(l.es || '').trim());
      const roundL = o.lines.filter(l => { const a = Math.max(l.dr || 0, l.cr || 0); return a >= 10000 && Math.abs(a % 5000) < 0.01; });
      const decDr = o.lines.filter(l => String(l.date).slice(5, 7) === '12').reduce((t, l) => t + (l.dr || 0), 0);
      let partnerPays = 0, companyPaysPersonal = 0; const ppRefs = [], cpRefs = [];
      o.lines.forEach(l => { const es = byEntP[l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('r' + l.row)))] || [];
        const others = es.filter(x => x !== l);
        if ((l.cr || 0) > 0.005 && others.some(x => /^[56]/.test(String(x.code || '')) || isSup({ code: String(x.code || ''), acct: x.acct || '' }))) { partnerPays += l.cr; ppRefs.push(l); }
        if ((l.dr || 0) > 0.005 && others.some(x => /شخصي|منزل|بيت\s*الشريك|سيارة\s*الشريك|مدرسة\s*أولاد|personal/i.test(String(x.acct || '') + ' ' + String(x.ds || '') + ' ' + String(x.es || '')))) { companyPaysPersonal += l.dr; cpRefs.push(l); } });
      const flags = [];
      if (bal > 1000) flags.push(T('رصيد مدين متنامي/قائم ' + fmt(bal) + ' (الشريك مدين للشركة)', 'debit balance ' + fmt(bal)));
      if (o.lines.length >= 8) flags.push(T('حركة متكررة ' + o.lines.length + ' سطر', 'frequent movements ' + o.lines.length));
      if (largest.length && Math.max(largest[0].dr || 0, largest[0].cr || 0) >= 50000) flags.push(T('حركة كبيرة واحدة ' + fmt(Math.max(largest[0].dr || 0, largest[0].cr || 0)), 'single large movement'));
      if (partnerPays > 0.005) flags.push(T('الشريك دفع مصروفات/فواتير الشركة بـ' + fmt(partnerPays) + ' (' + ppRefs.length + ' قيد)', 'partner paid company costs ' + fmt(partnerPays)));
      if (companyPaysPersonal > 0.005) flags.push(T('الشركة دفعت بنودًا شخصية للشريك بـ' + fmt(companyPaysPersonal), 'company paid partner personal items ' + fmt(companyPaysPersonal)));
      if (noDs.length >= 2) flags.push(T(noDs.length + ' سطر بدون بيان/توثيق', noDs.length + ' undocumented lines'));
      if (roundL.length >= 2) flags.push(T(roundL.length + ' حركة بمبالغ دائرية كبيرة', roundL.length + ' large round amounts'));
      if (drT > 0.005 && decDr / drT >= 0.4 && decDr >= 10000) flags.push(T('طفرة سحوبات آخر السنة (ديسمبر ' + fmt(decDr) + ' = ' + Math.round(decDr / drT * 100) + '% من السحوبات)', 'year-end withdrawal spike'));
      const ratioCap = capitalTot > 0.005 ? drT / capitalTot : null, ratioProfit = profitTot > 0.005 ? drT / profitTot : null;
      if (ratioCap != null && ratioCap >= 0.5 && drT >= 10000) flags.push(T('السحوبات ' + Math.round(ratioCap * 100) + '% من رأس المال', 'withdrawals vs capital'));
      if (ratioProfit != null && ratioProfit >= 1 && drT >= 10000) flags.push(T('السحوبات أكبر من ربح الفترة (' + Math.round(ratioProfit * 100) + '%)', 'withdrawals exceed period profit'));
      if (!flags.length) return; // normal documented contribution/movement: no false positive
      const sev = (bal > 1000 && (ratioCap == null || bal >= capitalTot * 0.25)) || companyPaysPersonal > 0.005 ? 'high' : 'med';
      push('أطراف ذات علاقة', sev, T('حركة جاري شريك/طرف ذو علاقة تستحق التحليل — ليه اتحرك؟', 'Related-party / partner current movements need analysis'), o.k, Math.max(drT, Math.abs(bal)),
        T('إجمالي مدين (سحوبات/تحميلات) ' + fmt(drT) + '، إجمالي دائن (إيداعات/تمويل) ' + fmt(crT) + '، الصافي ' + fmt(bal) + (bal > 0 ? ' مدين' : bal < 0 ? ' دائن' : '') + '، عدد الحركات ' + o.lines.length + '، آخر حركة ' + lastMove(o) + '. '
          + 'أكبر الحركات: ' + largest.map(l => T('قيد ', 'entry ') + (l.no || '') + ' | ' + l.date + ' | ' + ((l.dr || 0) > 0 ? T('مدين ', 'Dr ') + fmt(l.dr) : T('دائن ', 'Cr ') + fmt(l.cr))).join('، ') + '. '
          + (capitalTot > 0.005 ? T('رأس المال ' + fmt(capitalTot) + ' والسحوبات ' + Math.round((ratioCap || 0) * 100) + '% منه. ', 'Capital ' + fmt(capitalTot) + '. ') : '')
          + (profitTot > 0.005 ? T('ربح الفترة التقريبي ' + fmt(profitTot) + ' والسحوبات ' + Math.round((ratioProfit || 0) * 100) + '% منه. ', 'Period profit ' + fmt(profitTot) + '. ') : '')
          + T('مؤشرات التركيز: ', 'Focus indicators: ') + flags.join('؛ ') + T('. معاملات الأطراف ذات العلاقة خطر مراجعة معروف: ممكن تكون تمويلًا مشروعًا أو سحوبات/مصروفات شخصية مخلوطة بالشركة، ولازم تتفهم وتتوثق قبل الإقفال.', '. Related-party transactions are a known audit risk and must be understood and documented.')),
        T('اطلب كشف جاري الشريك وطابقه مع البنك والمستندات، ووثّق طبيعة كل حركة كبيرة (تمويل/سحب/توزيع/مصروف دفع نيابة). البنود الشخصية تُحمّل على الجاري أو تُسترد، ومصروفات الشركة اللي دفعها الشريك تُسدد له أو تُقاص بقرار موثق، واتفق على سداد الرصيد المدين أو إعادة تصنيفه قرضًا/توزيعات. وافصح في الإيضاحات وفق IAS 24: طبيعة العلاقة، قيمة المعاملات، الرصيد القائم وشروطه وأي مخصص/ضمانات.',
          'Reconcile partner statement to bank/documents; document each large movement; charge personal items to current account or recover; agree debit repayment/reclassification; disclose per IAS 24 (relationship, transactions, outstanding balance and terms).'),
        [...largest, ...ppRefs, ...cpRefs, ...noDs].slice(0, 10).map(entryRef));
    });
    // 11) missing recurring accrual (rent/salaries/utilities pattern with a gap month)
    const recurRe = /إيجار|رواتب|أجور|كهرباء|مياه|اتصالات|هاتف|إنترنت|انترنت|تأمين|rent|salaries|wages|electric|water|telecom|insurance/i;
    const monthAdd = (m, n) => { const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n; return (y + Math.floor(mo / 12)) + '-' + String((mo % 12) + 1).padStart(2, '0'); };
    Object.values(accts).filter(o => /^[56]/.test(o.code) && recurRe.test(o.acct) && !/مستحق|مقدم/.test(o.acct)).forEach(o => {
      const byM = {}; o.lines.forEach(l => { const m = String(l.date).slice(0, 7); byM[m] = (byM[m] || 0) + net(l); });
      const months = Object.keys(byM).filter(m => byM[m] > 0.005).sort(); if (months.length < 3) return;
      const vals = months.map(m => byM[m]).sort((a, b) => a - b), med = vals[Math.floor(vals.length / 2)];
      const gaps = []; for (let m = months[0]; m <= months[months.length - 1]; m = monthAdd(m, 1)) if (!byM[m] || byM[m] <= 0.005) gaps.push(m);
      const asM = String(asOf).slice(0, 7);
      if (months.length >= 4 && months[months.length - 1] < asM && monthAdd(months[months.length - 1], 1) <= asM) gaps.push(monthAdd(months[months.length - 1], 1) + T(' (أحدث شهر)', ' (latest month)'));
      if (gaps.length) push('استحقاق مفقود', 'med', T('مصروف متكرر ناقص شهر — استحقاق محتمل غير مسجل', 'Recurring expense missing a month — possible unrecorded accrual'), o.k, med * gaps.length,
        T('المصروف بيتسجل شهريًا (' + months.length + ' شهر، وسيط الشهر ' + fmt(med) + ') لكن مفيش قيد في: ' + gaps.join('، ') + '. غالبًا المصروف حصل ولم يُستحق، فربح الشهر مبالغ فيه.', 'Monthly expense with gap month(s): ' + gaps.join(', ') + '.'),
        T('سجل الاستحقاق التقديري: من ح/ ' + o.acct + ' ' + fmt(med) + ' إلى ح/ مصروفات مستحقة ' + fmt(med) + ' لكل شهر ناقص، واعكسه عند السداد الفعلي.', 'Record estimated accrual per missing month.'), refs(o, 6));
    });
    // 12) loan/facility interest not recorded
    const loanBal = Object.values(accts).filter(o => isLoan(o) && o.bal < -0.005);
    const finCost = L.filter(l => /فوائد|فائدة|تكلفة تمويل|مصاريف تمويل|عمولات تسهيلات|interest|finance cost/i.test(l.acct || '')).reduce((t, l) => t + Math.max(0, net(l)), 0);
    const spanDays = ALL.length ? age(ALL.map(l => l.date).sort()[0]) : 0;
    if (loanBal.length && finCost <= 0.005 && spanDays >= 90) loanBal.forEach(o =>
      push('قروض / تسهيلات', 'med', T('قرض/تسهيلات بدون تكلفة تمويل مسجلة', 'Loan/facility with no finance cost recorded'), o.k, -o.bal,
        T('رصيد القرض/التسهيلات ', 'Loan balance ') + fmt(-o.bal) + T(' والفترة ', ', period ') + spanDays + T(' يوم بدون أي قيد فوائد/تكلفة تمويل. الفائدة المستحقة غالبًا غير مسجلة فالربح والالتزامات ناقصين.', ' days with no interest entry.'),
        T('اطلب كشف البنك وسجل الفائدة المستحقة: من ح/ تكلفة تمويل إلى ح/ فوائد مستحقة/القرض، وطابق رصيد القرض مع البنك.', 'Obtain bank statement; accrue interest and reconcile.'), refs(o)));
    // 13) depreciation: accumulated > cost; expense without accumulated movement (and reverse); gap month
    const fixCost = Object.values(accts).filter(isFixed).reduce((t, o) => t + Math.max(0, o.bal), 0);
    const accDep = Object.values(accts).filter(isAccDep), accBal = accDep.reduce((t, o) => t + Math.max(0, -o.bal), 0);
    if (fixCost > 0.005 && accBal > fixCost + 0.01) push('أصل / إهلاك', 'high', T('مجمع الإهلاك أكبر من تكلفة الأصول', 'Accumulated depreciation exceeds asset cost'),
      accDep.map(o => o.k).join('، '), accBal - fixCost,
      T('مجمع الإهلاك ', 'Accumulated depreciation ') + fmt(accBal) + T(' أكبر من تكلفة الأصول الثابتة ', ' exceeds fixed asset cost ') + fmt(fixCost) + T(' بفرق ', ' by ') + fmt(accBal - fixCost) + T('. مستحيل محاسبيًا: إهلاك زائد أو أصل مستبعد لم يُستبعد مجمعه.', '.'),
      T('راجع سجل الأصول: اعكس الإهلاك الزائد (من ح/ مجمع الإهلاك إلى ح/ مصروف الإهلاك) أو استبعد مجمع الأصل المباع.', 'Reverse excess depreciation or derecognise disposed asset.'), accDep.flatMap(o => refs(o, 4)));
    const depExp = L.filter(l => (/مصروف.*إهلاك|إهلاك.*مصروف|depreciation expense/i.test(l.acct || '') || /^إهلاك\s/.test(String(l.acct || '').trim())) && !/مجمع|متراكم/.test(l.acct || ''));
    const depExpTot = depExp.reduce((t, l) => t + net(l), 0);
    const accMove = L.filter(l => isAccDep({ acct: l.acct })).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0);
    if (depExpTot > 0.005 && Math.abs(accMove) <= 0.005) push('أصل / إهلاك', 'med', T('مصروف إهلاك بدون حركة في مجمع الإهلاك', 'Depreciation expense with no accumulated movement'),
      depExp[0].code + ' - ' + depExp[0].acct, depExpTot,
      T('مصروف الإهلاك في الفترة ', 'Depreciation expense ') + fmt(depExpTot) + T(' لكن مجمع الإهلاك لم يتحرك. الطرف الدائن راح فين؟ غالبًا اتسجل على حساب غلط.', ' but accumulated depreciation did not move.'),
      T('صحح الطرف الدائن: من ح/ مصروف الإهلاك إلى ح/ مجمع الإهلاك، واعكس القيد الغلط.', 'Correct credit side to accumulated depreciation.'), depExp.slice(0, 8).map(entryRef));
    if (accMove > 0.005 && depExpTot <= 0.005 && fixCost > 0.005) push('أصل / إهلاك', 'low', T('مجمع الإهلاك زاد بدون مصروف إهلاك', 'Accumulated depreciation increased with no expense'),
      accDep.map(o => o.k).join('، '), accMove,
      T('مجمع الإهلاك زاد ', 'Accumulated increased ') + fmt(accMove) + T(' في الفترة بدون مصروف إهلاك مقابل. ممكن يكون رصيد افتتاحي/تصحيح مشروع أو مصروف اتسجل في حساب تاني.', ' with no matching expense.'),
      T('تأكد إنه افتتاحي/تصحيح موثق، وإلا سجل: من ح/ مصروف الإهلاك إلى ح/ مجمع الإهلاك.', 'Verify it is opening/correction, else record expense.'), accDep.flatMap(o => refs(o, 4)));
    const depMonths = [...new Set(depExp.map(l => String(l.date).slice(0, 7)))].sort();
    if (depMonths.length >= 3) { const gaps = []; const have = new Set(depMonths);
      for (let m = depMonths[0]; m <= depMonths[depMonths.length - 1]; m = monthAdd(m, 1)) if (!have.has(m)) gaps.push(m);
      if (gaps.length) push('أصل / إهلاك', 'med', T('إهلاك ناقص شهر', 'Depreciation missing a month'), depExp[0].code + ' - ' + depExp[0].acct, depExpTot / depMonths.length * gaps.length,
        T('الإهلاك بيتسجل شهريًا (' + depMonths.length + ' شهر) لكن ناقص: ' + gaps.join('، ') + '. ربح الشهر الناقص مبالغ فيه.', 'Monthly depreciation missing: ' + gaps.join(', ') + '.'),
        T('سجل إهلاك الشهر الناقص: من ح/ مصروف الإهلاك إلى ح/ مجمع الإهلاك بقيمة الشهر المعتادة.', 'Record missing month depreciation.'), depExp.slice(0, 6).map(entryRef)); }
    // 14) duplicate payments to same supplier (same amount within 3 days, different entries)
    const pays = {};
    L.filter(l => (l.dr || 0) >= 1000 && isSup({ code: String(l.code || ''), acct: l.acct || '' })).forEach(l => { const k = l.code + '|' + Math.round(l.dr * 100); (pays[k] = pays[k] || []).push(l); });
    Object.values(pays).forEach(g => { g.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      for (let i = 1; i < g.length; i++) { const d1 = day(g[i - 1].date), d2 = day(g[i].date);
        if (d1 != null && d2 != null && d2 - d1 <= 3 && String(g[i].no) !== String(g[i - 1].no)) {
          push('دفعة مكررة محتملة', 'med', T('دفعتان لنفس المورد بنفس المبلغ في أيام متقاربة', 'Two payments to same supplier, same amount, days apart'),
            g[i].code + ' - ' + g[i].acct, g[i].dr,
            T('دفعة ', 'Payment ') + fmt(g[i].dr) + T(' بتاريخ ' + g[i - 1].date + ' (قيد ' + (g[i - 1].no || '') + ') وتاني بتاريخ ' + g[i].date + ' (قيد ' + (g[i].no || '') + '). ممكن تكون دفعة مكررة بالغلط.', ' repeated within days.'),
            T('طابق كشف البنك والمورد؛ لو مكررة استردها أو اعكسها (من ح/ المورد إلى ح/ البنك) ووثّق.', 'Reconcile bank/supplier; recover if duplicated.'), [entryRef(g[i - 1]), entryRef(g[i])]); break; } } });
    // 15) Friday postings (Saudi weekend) — grouped, low, large only
    const byEnt = {}; L.forEach(l => { const k = l.ek || l.no || ('r' + l.row); (byEnt[k] = byEnt[k] || []).push(l); });
    const fri = Object.values(byEnt).filter(es => { const d = new Date(String(es[0].date).slice(0, 10) + 'T00:00:00Z'); return !isNaN(d) && d.getUTCDay() === 5 && es.reduce((t, l) => t + (l.dr || 0), 0) >= 10000; });
    if (fri.length) push('قيود عطلات', 'low', T('قيود كبيرة بتاريخ يوم جمعة: ' + fri.length + ' قيد', 'Large Friday-dated entries'),
      fri.slice(0, 5).map(es => T('قيد ', 'Entry ') + (es[0].no || '') + ' | ' + es[0].date).join('، ') + (fri.length > 5 ? ' +' + (fri.length - 5) : ''),
      fri.reduce((t, es) => t + es.reduce((a, l) => a + (l.dr || 0), 0), 0),
      T('قيود بمبالغ كبيرة مؤرخة بيوم الجمعة (عطلة). ممكن تكون ترحيل متأخر مشروع، لكن التاريخ غير المعتاد يستحق عينة مراجعة.', 'Large entries dated Friday (weekend).'),
      T('راجع عينة من المستندات وتأكد إن تاريخ القيد هو تاريخ العملية فعلًا.', 'Sample-check source documents and dates.'), fri.slice(0, 10).map(es => entryRef(es[0])));
    // 16) z61 period-end review (chartered-accountant style): balances still
    // open at period end are findings even when the last movement is recent —
    // a partial settlement/payment must not hide the aged residual (FIFO).
    const _push0 = push; let _pe = 0; push = (...a) => { _pe++; _push0(...a); }; // as-of note only if period-end findings exist (clean data stays clean)
    const openOldest = (o, side) => { const f = fifo(o, side); return f.open.length ? { ...f.open[0], age: age(f.open[0].d) } : null; };
    Object.values(accts).forEach(o => {
      const bal = r2(o.bal), nm = o.acct || '';
      // accrued / GOSI / zakat provision unpaid at period end
      if (bal < -0.005 && (/مستحق|accrued/i.test(nm) && /^2/.test(o.code) && !/ضريب|vat/i.test(nm) || /تأمينات اجتماعية مستحقة|gosi/i.test(nm) || /مخصص الزكاة|زكاة مستحقة/i.test(nm))) {
        const op = openOldest(o, 'cr');
        if (op && (op.age >= 25 || String(op.d).slice(0, 7) < String(asOf).slice(0, 7)))
          push('مستحقات غير مسددة', op.age >= 60 ? 'high' : 'med', T('مصروف مستحق غير مسدد في نهاية الفترة', 'Accrued expense unpaid at period end'), o.k, -bal,
            T('الرصيد الدائن ' + fmt(-bal) + ' وأقدم جزء مفتوح ' + fmt(op.a) + ' من ' + op.d + ' — ' + ageTxt(op.d, op.age) + '. الاستحقاق اتسجل لكن السداد/المعالجة لسه ما حصلتش.', 'Credit balance ' + fmt(-bal) + ', oldest open ' + fmt(op.a) + ' from ' + op.d + '.'),
            T('طابق مع كشف الجهة/كشف الرواتب وسدد أو وثّق سبب التأخير، وتأكد إن مصروف الفترة اللي بعدها مش مكرر عند السداد.', 'Reconcile and pay or document delay; avoid double expense on payment.'), refs(o));
      }
      // prepaid incomplete amortisation / schedule verification
      if (bal > 0.005 && isPrepaid(o)) {
        const paid = o.lines.reduce((t, l) => t + (l.dr || 0), 0), amort = o.lines.reduce((t, l) => t + (l.cr || 0), 0);
        const first = o.lines.find(l => (l.dr || 0) > 0.005), a1 = first ? age(first.date) : 0;
        if (paid > 0.005 && amort < paid * 0.5 && a1 >= 60)
          push('مدفوع مقدمًا', 'med', T('مدفوع مقدمًا إطفاؤه ناقص', 'Prepaid with incomplete amortisation'), o.k, bal,
            T('اتدفع ' + fmt(paid) + ' من ' + (first ? first.date : '') + ' (' + ageTxt(first ? first.date : '', a1) + ') واتطفى منه ' + fmt(amort) + ' بس، والباقي ' + fmt(bal) + '. غالبًا إطفاء شهور فاتت ما اتسجلش فالمصروف ناقص والربح مضخّم.', 'Paid ' + fmt(paid) + ', amortised only ' + fmt(amort) + ', balance ' + fmt(bal) + '.'),
            T('احسب الإطفاء المستحق لحد ' + asOf + ' من العقد/الوثيقة وسجله: من ح/ المصروف إلى ح/ ' + nm + '، واعمل جدول إطفاء شهري.', 'Record amortisation due to ' + asOf + ' per contract; set monthly schedule.'), refs(o));
        else if (bal > 0.005)
          push('مدفوع مقدمًا', 'low', T('رصيد مدفوع مقدمًا قائم — تحقق من جدول الإطفاء', 'Prepaid balance outstanding — verify amortisation schedule'), o.k, bal,
            T('الرصيد ' + fmt(bal) + ' (مدفوع ' + fmt(paid) + '، مطفى ' + fmt(amort) + ') في نهاية الفترة ' + asOf + '.', 'Balance ' + fmt(bal) + ' at period end.'),
            T('طابق مع العقد وتأكد إن الجزء الخاص بالفترة اتحمّل مصروف وإن الباقي يخص فترات جاية فعلًا.', 'Agree to contract; confirm current-period portion expensed.'), refs(o));
      }
      // supplier advance residual aged (FIFO oldest, partial settlement does not hide it)
      if (bal > 0.005 && /دفعات\s*مقدمة\s*(للموردين|موردين)|supplier advance/i.test(nm)) {
        const op = openOldest(o, 'dr');
        if (op && op.age >= 60) push('مورد مدين قديم', op.age >= 180 ? 'high' : 'med', T('دفعة مقدمة لمورد باقية قديمة بدون فاتورة', 'Aged supplier advance residual without invoice'), o.k, bal,
          T('الباقي المدين ' + fmt(bal) + ' وأقدم جزء مفتوح ' + fmt(op.a) + ' من ' + op.d + ' — ' + ageTxt(op.d, op.age) + '، حتى لو حصل تسوية جزئية بعد كده.', 'Residual ' + fmt(bal) + ', oldest open from ' + op.d + '.'),
          T('اطلب الفاتورة/التسليم أو استرد الباقي، ولو المورد تعثر اعمل مخصص اضمحلال.', 'Obtain invoice/delivery or refund; provide if doubtful.'), refs(o));
      }
      // credit card unpaid at period end (FIFO open charge)
      if (bal < -0.005 && /بطاقة\s*ائتمان|credit\s*card/i.test(nm)) {
        const op = openOldest(o, 'cr');
        if (op && op.age >= 10) push('بطاقة ائتمان', op.age >= 45 ? 'high' : 'med', T('بطاقة ائتمان غير مسددة/غير مطابقة في نهاية الفترة', 'Credit card unpaid/unreconciled at period end'), o.k, -bal,
          T('الرصيد الدائن ' + fmt(-bal) + ' وأقدم حركة مفتوحة ' + fmt(op.a) + ' من ' + op.d + ' — ' + ageTxt(op.d, op.age) + '. دورة سابقة اتسددت لكن الحركة دي لسه مفتوحة.', 'Balance ' + fmt(-bal) + ', oldest open charge from ' + op.d + '.'),
          T('طابق كشف البطاقة سطر سطر، سدد المستحق قبل الفوائد، وسجل أي رسوم/فوائد غير مسجلة.', 'Reconcile card statement line by line and pay.'), refs(o));
      }
      // facilities outstanding with no interest accrued on that facility
      if (bal < -0.005 && /تسهيلات|سحب على المكشوف|facility|overdraft/i.test(nm)) {
        const first = o.lines.find(l => (l.cr || 0) > 0.005), a1 = first ? age(first.date) : 0;
        const entKeys = new Set(o.lines.map(l => l.ek || (String(l.date).slice(0, 4) + '|' + (l.no || ''))));
        const intOnFac = ALL.filter(l => entKeys.has(l.ek || (String(l.date).slice(0, 4) + '|' + (l.no || ''))) && /فوائد|فائدة|تكلفة تمويل|interest/i.test(l.acct || '')).length;
        if (a1 >= 60 && !intOnFac) push('قروض / تسهيلات', 'med', T('تسهيلات قائمة بدون فوائد مستحقة مسجلة عليها', 'Facilities outstanding with no interest accrued'), o.k, -bal,
          T('اتسحبت من ' + (first ? first.date : '') + ' (' + ageTxt(first ? first.date : '', a1) + ') والباقي ' + fmt(-bal) + ' بعد سداد جزئي، ومفيش قيد فوائد مرتبط بالتسهيلات دي (الرسوم لوحدها مش فوائد).', 'Drawn ' + (first ? first.date : '') + ', balance ' + fmt(-bal) + ', no interest entry.'),
          T('اطلب كشف التسهيلات من البنك وسجل الفائدة المستحقة لحد ' + asOf + ': من ح/ تكلفة تمويل إلى ح/ فوائد مستحقة، وطابق الرصيد.', 'Obtain facility statement; accrue interest to period end.'), refs(o));
      }
      // long-term loan: current portion not reclassified
      if (bal < -0.005 && /قروض.*طويلة|long.?term.*loan/i.test(nm)) {
        const paidInst = o.lines.reduce((t, l) => t + (l.dr || 0), 0);
        const hasCurrent = Object.values(accts).some(x => /الجزء المتداول.*قروض|قروض.*قصيرة|current portion/i.test(x.acct || '') && Math.abs(x.bal) > 0.005);
        if (paidInst > 0.005 && !hasCurrent) push('قروض / تسهيلات', 'med', T('قرض طويل الأجل بدون إعادة تصنيف الجزء المتداول', 'Long-term loan with no current portion reclassified'), o.k, -bal,
          T('رصيد القرض ' + fmt(-bal) + ' واتسددت أقساط ' + fmt(paidInst) + ' في الفترة، لكن مفيش حساب «الجزء المتداول من القروض» برصيد. أقساط السنة الجاية التزام متداول (IAS 1) وغيابها بيحسّن السيولة شكليًا.', 'Loan ' + fmt(-bal) + ', instalments paid ' + fmt(paidInst) + ', no current portion.'),
          T('من جدول السداد، حوّل أقساط الـ12 شهر الجاية: من ح/ ' + nm + ' إلى ح/ الجزء المتداول من القروض طويلة الأجل.', 'Reclassify next-12-month instalments to current liabilities (IAS 1).'), refs(o));
      }
      // partner drawings outstanding vs partner current
      if (bal > 0.005 && /مسحوبات.*شركاء|drawings/i.test(nm)) {
        const pc = Object.values(accts).filter(x => /جاري\s*(الشريك|الشركاء)/.test(x.acct || '')).reduce((t, x) => t + Math.max(0, -x.bal), 0);
        push('أطراف ذات علاقة', 'med', T('مسحوبات شركاء قائمة في نهاية الفترة', 'Partner drawings outstanding at period end'), o.k, bal,
          T('المسحوبات المدينة ' + fmt(bal) + ' مقابل جاري شركاء دائن ' + fmt(pc) + '. المسحوبات مش مصروف ولا توزيع معتمد لحد ما الشركاء يقروها، وبتقلل حقوق الملكية فعليًا.', 'Drawings ' + fmt(bal) + ' vs partner current credit ' + fmt(pc) + '.'),
          T('وثّق قرار الشركاء: تتقفل في الجاري/الأرباح الموزعة أو تتسدد نقدًا، وافصح عنها كطرف ذي علاقة (IAS 24).', 'Document partner decision; close to current/distribution or repay; IAS 24.'), refs(o));
      }
      // inventory period-end verification
      if (bal > 0.005 && /مخزون|inventory/i.test(nm) && !/مخصص|هبوط/.test(nm))
        push('مخزون', 'low', T('مخزون قائم في نهاية الفترة — جرد وتقييم', 'Inventory on hand at period end — count and valuation'), o.k, bal,
          T('رصيد المخزون ' + fmt(bal) + ' في ' + asOf + ' وآخر حركة ' + lastMove(o) + '. المخزون الراكد أو التالف بيضخّم الأصول والربح لو ما اتعملش هبوط.', 'Inventory ' + fmt(bal) + ' at period end.'),
          T('اعمل جرد فعلي وطابقه، وراجع صافي القيمة القابلة للتحقق (IAS 2) وسجل هبوط المخزون الراكد/التالف.', 'Physical count; NRV review (IAS 2); write down obsolete stock.'), refs(o));
      // deferred revenue / contract liability outstanding
      if (bal < -0.005 && /إيرادات مؤجلة|التزامات عقود|deferred revenue|contract liabilit/i.test(nm))
        push('إيراد مؤجل', 'med', T('إيراد مؤجل/التزام عقد قائم في نهاية الفترة', 'Deferred revenue / contract liability outstanding'), o.k, -bal,
          T('الرصيد الدائن ' + fmt(-bal) + ' في ' + asOf + ': فلوس اتقبضت أو اتفوترت ولسه ما اتقدمتش الخدمة/البضاعة، فمش إيراد الفترة (IFRS 15).', 'Credit balance ' + fmt(-bal) + ' not yet earned (IFRS 15).'),
          T('طابق مع العقود وجدول الاعتراف بالإيراد، واعترف بس بالجزء المنفذ، وافصح عن التزام العقد.', 'Agree to contracts and recognition schedule; recognise only performed part.'), refs(o));
      // estimated provisions (EOS / warranty)
      if (bal < -0.005 && /مخصص.*(نهاية الخدمة|ضمان|منافع)|end.of.service|warranty provision/i.test(nm))
        push('مخصصات تقديرية', 'low', T('مخصص تقديري قائم — راجع أساس التقدير', 'Estimated provision outstanding — review basis'), o.k, -bal,
          T('رصيد المخصص ' + fmt(-bal) + ' في نهاية الفترة. المخصصات تقديرات: لو الأساس قديم أو المطالبات الفعلية مختلفة، الربح والالتزام غلط.', 'Provision ' + fmt(-bal) + '.'),
          T('راجع دراسة/حساب المخصص (IAS 19 لنهاية الخدمة، IAS 37 للضمان) وحدّثه ببيانات الفترة.', 'Review provision calculation and update.'), refs(o));
    });
    // depreciation per class without asset cost
    Object.values(accts).filter(o => /مجمع\s*إهلاك|accumulated depreciation/i.test(o.acct || '') && o.bal < -0.005).forEach(o => {
      const cls = (o.acct || '').replace(/مجمع\s*إهلاك\s*/g, '').trim();
      const cost = Object.values(accts).filter(x => x !== o && /^1/.test(x.code) && !/مجمع|مصروف/.test(x.acct || '') && cls && (x.acct || '').includes(cls.split(' ')[0]) && x.bal > 0.005).reduce((t, x) => t + x.bal, 0);
      if (cost <= 0.005) push('أصل / إهلاك', 'high', T('إهلاك بدون تكلفة أصل في نفس الفئة', 'Depreciation with no asset cost in class'), o.k, -o.bal,
        T('مجمع إهلاك «' + cls + '» رصيده ' + fmt(-o.bal) + ' لكن مفيش حساب تكلفة أصل بنفس الفئة برصيد مدين في القيود. يا الأصل مش مسجل، يا الإهلاك اترحل على فئة غلط، يا الأصل اتباع ومجمعه ما اتقفلش.', 'Accumulated depreciation ' + fmt(-o.bal) + ' with no matching asset cost.'),
        T('طابق سجل الأصول الثابتة فئة فئة: سجل الأصل الناقص أو صحح فئة الإهلاك أو اقفل مجمع الأصل المستبعد.', 'Reconcile fixed-asset register by class.'), refs(o));
    });
    // VAT net receivable carried forward after settlement
    const vatNet = Object.values(accts).filter(o => /ضريبة قيمة مضافة|vat/i.test(o.acct || '')).reduce((t, o) => t + o.bal, 0);
    if (vatNet > 0.005) push('ضريبة قيمة مضافة', 'low', T('ضريبة قيمة مضافة مستردة مرحلة لنهاية الفترة', 'VAT receivable carried forward at period end'), T('حسابات ضريبة القيمة المضافة', 'VAT accounts'), vatNet,
      T('صافي حسابات الضريبة مدين ' + fmt(vatNet) + ' في ' + asOf + ' (تسوية سابقة + مدخلات بعدها). ده رصيد مستحق الاسترداد أو الترحيل للفترة الجاية، مش مصروف.', 'Net VAT debit ' + fmt(vatNet) + ' carried forward.'),
      T('رحّله في إقرار الفترة الجاية كرصيد دائن مرحل أو اطلب استرداده، وطابقه مع تقرير الضريبة.', 'Carry forward in next return or claim refund; reconcile.'), []);
    // z62 year-end closing readiness (Ahmed): depreciation tie-out per class, bad debts,
    // inventory count adjustments, rent prepaid/accrued, closing checklist.
    { const CT='إقفال السنة — جاهزية الإقفال';
      const classes={};
      Object.values(accts).forEach(o=>{ const isAcc=/مجمع\s*إهلاك|accumulated depreciation/i.test(o.acct||'');
        const isCost=/^1/.test(o.code)&&/معدات|أثاث|سيارات|آلات|مباني|أجهزة|أصول ثابتة|equipment|furniture|vehicle|building/i.test(o.acct||'')&&!/مجمع|مصروف|إهلاك/.test(o.acct||'');
        if(!isAcc&&!isCost) return;
        const cls=(o.acct||'').replace(/مجمع\s*إهلاك\s*/g,'').trim().split(/\s+/).slice(-1)[0]||o.acct;
        const c=classes[cls]=classes[cls]||{cls,cost:0,acc:0,charge:0,refs:[]};
        if(isAcc){c.acc+=Math.max(0,-o.bal);c.charge+=o.lines.reduce((t,l)=>t+(l.cr||0)-(l.dr||0),0);} else c.cost+=Math.max(0,o.bal);
        c.refs.push(...refs(o,2)); });
      Object.values(classes).forEach(c=>{ const netB=r2(c.cost-c.acc);
        if(c.cost>0.005&&c.acc<=0.005) push(CT,'high',T('أصل ثابت بدون إهلاك — جدول الإهلاك لا يطابق الميزانية','Fixed asset with no depreciation — schedule does not tie to balance sheet'),c.cls,c.cost,
          T('تكلفة '+fmt(c.cost)+'، مجمع إهلاك 0، صافي '+fmt(netB)+'، مصروف الفترة 0. وفق IAS 16 لازم الإهلاك يتوزع على العمر الإنتاجي ويظهر في جدول الأصول: تكلفة ومجمع وصافي ومصروف الفترة لكل فئة.','Cost '+fmt(c.cost)+', accumulated 0, net '+fmt(netB)+'. IAS 16.'),
          T('سجل إهلاك الفترة: من ح/ مصروف إهلاك '+c.cls+' إلى ح/ مجمع إهلاك '+c.cls+'، وطابق جدول الإهلاك مع الميزانية فئة فئة قبل الإقفال.','Record period depreciation and tie schedule to balance sheet by class.'),c.refs);
        else if(c.cost>0.005&&c.acc>c.cost+0.01) push(CT,'high',T('مجمع الإهلاك أكبر من التكلفة في فئة أصول','Accumulated depreciation exceeds cost in asset class'),c.cls,c.acc-c.cost,
          T('تكلفة '+fmt(c.cost)+'، مجمع '+fmt(c.acc)+'، صافي سالب '+fmt(netB)+'.','Cost '+fmt(c.cost)+', accumulated '+fmt(c.acc)+'.'),
          T('اعكس الإهلاك الزائد أو استبعد مجمع الأصل المباع، وطابق الجدول مع الميزانية.','Reverse excess or derecognise disposed asset.'),c.refs);
        else if(c.cost<=0.005&&c.acc>0.005) push(CT,'high',T('إهلاك بدون أصل في فئة','Depreciation without asset in class'),c.cls,c.acc,
          T('مجمع إهلاك '+fmt(c.acc)+' بدون تكلفة أصل مقابلة.','Accumulated '+fmt(c.acc)+' with no cost.'),
          T('سجل الأصل الناقص أو صحح الفئة أو اقفل مجمع المستبعد.','Record missing asset or correct class.'),c.refs); });
      // bad debts > 1 year
      Object.values(accts).filter(o=>isCli(o)&&o.bal>0.005).forEach(o=>{ const f=fifo(o,'dr'),old=f.open[0];
        if(old&&age(old.d)>365) push(CT,'high',T('عميل متأخر أكثر من سنة — ديون مشكوك فيها/معدومة','Receivable aged over one year — doubtful/bad debt'),o.k,f.open.filter(x=>age(x.d)>365).reduce((t,x)=>t+x.a,0),
          T('أقدم مبلغ مفتوح '+fmt(old.a)+' من '+old.d+' ('+ageTxt(old.d,age(old.d))+') وإجمالي المستحق '+fmt(o.bal)+'. عدى سنة بدون تحصيل.','Oldest open '+fmt(old.a)+' from '+old.d+'.'),
          T('كوّن مخصص ديون مشكوك فيها: من ح/ مصروف مخصص ديون إلى ح/ مخصص ديون مشكوك فيها، ولو استنفدت وسائل التحصيل وثّق الإعدام: من ح/ المخصص إلى ح/ العميل (IFRS 9).','Provide for doubtful debt; write off only with documented collection efforts (IFRS 9).'),f.open.slice(0,6).map(x=>entryRef(x.l))); });
      // inventory: negative / stale / no count adjustment
      const invAccts=Object.values(accts).filter(o=>isInv(o)&&!/مخصص|هبوط/.test(o.acct||''));
      const hasCountAdj=ALL.some(l=>/تسوية جرد|تسويات جردية|جرد|inventory adjustment|stock count/i.test(String(l.ds||'')+' '+String(l.es||'')+' '+(l.acct||'')));
      invAccts.forEach(o=>{ if(o.bal<-0.005) push(CT,'high',T('مخزون سالب','Negative inventory'),o.k,-o.bal,
          T('رصيد المخزون دائن '+fmt(-o.bal)+' يعني بيع/صرف بدون رصيد كافٍ أو تسوية جردية ناقصة.','Inventory credit balance '+fmt(-o.bal)+'.'),
          T('اعمل جرد فعلي وسجل التسوية الجردية: من ح/ المخزون إلى ح/ تكلفة البضاعة المباعة (أو العكس) حسب نتيجة الجرد (IAS 2).','Physical count and record count adjustment (IAS 2).'),refs(o));
        else if(o.bal>0.005&&age(lastMove(o))>180) push(CT,'med',T('مخزون راكد بدون حركة — تسوية جردية مطلوبة','Stale inventory — count adjustment needed'),o.k,o.bal,
          T('رصيد '+fmt(o.bal)+' وآخر حركة '+lastMove(o)+' ('+ageTxt(lastMove(o),age(lastMove(o)))+').','Balance '+fmt(o.bal)+', last movement '+lastMove(o)+'.'),
          T('جرد فعلي وتقييم صافي القيمة القابلة للتحقق، وسجل هبوط/تسوية جردية للراكد والتالف (IAS 2).','Count, NRV review, write down obsolete (IAS 2).'),refs(o)); });
      if(invAccts.some(o=>Math.abs(o.bal)>0.005)&&!hasCountAdj) push(CT,'med',T('لا توجد تسوية جردية مسجلة في الفترة','No inventory count adjustment recorded in period'),
        invAccts.map(o=>o.k).join('، '),invAccts.reduce((t,o)=>t+Math.max(0,o.bal),0),
        T('في رصيد مخزون قائم لكن مفيش قيد تسوية جردية/جرد في القيود المحملة، ففرق الجرد ممكن يكون غير مسجل.','Inventory balance with no count adjustment entry.'),
        T('اعمل جرد نهاية السنة وطابق الفعلي بالدفتري وسجل الفرق تسوية جردية قبل الإقفال.','Year-end count; record difference before closing.'),invAccts.flatMap(o=>refs(o,2)));
      // rent prepaid/accrued at year end
      Object.values(accts).filter(o=>/إيجار/.test(o.acct||'')&&(/مقدم/.test(o.acct||'')&&o.bal>0.005||/مستحق/.test(o.acct||'')&&o.bal<-0.005)).forEach(o=>
        push(CT,'med',T('إيجار مقدم/مستحق قائم في نهاية السنة','Rent prepaid/accrued outstanding at year end'),o.k,Math.abs(o.bal),
          T('رصيد '+fmt(Math.abs(o.bal))+' في '+asOf+'. لازم الجزء الخاص بالسنة يتحمل مصروف والباقي يفضل مقدم/مستحق بس.','Balance '+fmt(Math.abs(o.bal))+' at '+asOf+'.'),
          T('راجع عقد الإيجار: حمّل المستهلك (من ح/ مصروف إيجار إلى ح/ إيجار مقدم) أو استحق غير المسدد (من ح/ مصروف إيجار إلى ح/ إيجار مستحق).','Amortise prepaid or accrue unpaid rent per contract.'),refs(o)));
      // closing checklist summary
      const openItems=[];
      const cnt=(re,side)=>Object.values(accts).filter(o=>re.test(o.acct||'')&&(side==='cr'?o.bal<-0.005:o.bal>0.005)).length;
      [['مستحقات',Object.values(accts).filter(o=>/مستحق|accrued/i.test(o.acct||'')&&!/ضريب|vat/i.test(o.acct||'')&&o.bal<-0.005).length],['مدفوعات مقدمة',cnt(/مقدم|prepaid/i,'dr')],
       ['مخصصات زكاة/GOSI/نهاية خدمة',cnt(/مخصص الزكاة|تأمينات اجتماعية مستحقة|مخصص.*نهاية الخدمة/i,'cr')],
       ['ضريبة قيمة مضافة غير مسواة',Object.values(accts).filter(o=>isVat(o)&&Math.abs(o.bal)>0.005).length],
       ['جاري شركاء/أطراف ذات علاقة',Object.values(accts).filter(o=>/جاري\s*(الشريك|الشركاء)|مسحوبات.*شركاء/.test(o.acct||'')&&o.bal>0.005).length],
       ['مخزون بدون تسوية جردية',invAccts.length&&!hasCountAdj?invAccts.length:0]
      ].forEach(x=>{if(x[1])openItems.push(x[0]+': '+x[1]);});
      if(openItems.length>=2) push(CT,openItems.length>=4?'high':'med',T('قائمة إقفال السنة — بنود مفتوحة قبل الإقفال','Year-end closing checklist — open items before closing'),
        openItems.join(' · '),0,
        T('قبل إقفال السنة راجع: الاستحقاقات، المقدمات، المخصصات (زكاة وتأمينات ونهاية خدمة)، تسوية ضريبة القيمة المضافة، جاري الشركاء والأطراف ذات العلاقة، التكرارات، الإهلاك، والتسوية الجردية. البنود المفتوحة في بياناتك: '+openItems.join('، ')+'.','Closing checklist open items: '+openItems.join(', ')+'.'),
        T('اقفل كل بند بقيد موثق أو إفصاح، وبعدين أعد تشغيل Audit لحد ما القائمة تفضى أو تتبرر.','Close each item with documented entry/disclosure, rerun Audit.'),[]);
    }
    push = _push0;
    if (_pe > 0) push('نطاق المراجعة', 'low', T('تاريخ نهاية فترة المراجعة (as-of): ' + asOf, 'Audit as-of date: ' + asOf), asOf, 0,
      T('الأعمار محسوبة حتى ' + ((D && D.to) ? 'نهاية الفترة المختارة ' : 'أحدث تاريخ قيد محمّل ') + asOf + '. الأرصدة المفتوحة في التاريخ ده هي موضوع ملاحظات نهاية الفترة.', 'Ages computed to ' + asOf + '.'),
      T('لو الفترة لسه مفتوحة، حدّث القيود لنهايتها وأعد المراجعة قبل الاعتماد.', 'Refresh journals to period end before relying.'));
  }

  // ---- z63 bank-statement reconciliation (Ahmed): bank charges recur legitimately;
  // matched to an uploaded statement they are correct, not duplicates. ----
  const isBankChargeAcct = n => /مصاريف بنكية|مصروفات بنكية|عمولات بنكية|رسوم بنكية|bank (charges|fees|commission)/i.test(String(n||''));
  const isBankAcct = n => /بنك|مصرف|bank/i.test(String(n||'')) && !isBankChargeAcct(n) && !/قرض|قروض|تسهيلات|بطاق|ائتمان|loan|facility|credit card/i.test(String(n||''));
  function bankRecon(D) {
    const dsAll = ((window.__H && window.__H.S && window.__H.S.ds) || []).filter(d => d && d.headers && d.rows);
    const num = v => { if (typeof v === 'number') return v; const t = String(v == null ? '' : v).replace(/[,\s]/g, '').replace(/[()]/g, m => m === '(' ? '-' : ''); const n = parseFloat(t); return isNaN(n) ? 0 : n; };
    const pdate = v => { const t = String(v == null ? '' : v).trim(); let m = t.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2,'0') + '-' + m[3].padStart(2,'0');
      m = t.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/); if (m) return m[3] + '-' + m[2].padStart(2,'0') + '-' + m[1].padStart(2,'0'); return ''; };
    const col = (d, re) => d.headers.findIndex(h => re.test(String(h).trim()));
    let best = null;
    dsAll.forEach(d => {
      const iDate = col(d, /^(التاريخ|date|transaction date|تاريخ العملية|تاريخ الحركة)$/i), iDesc = col(d, /^(البيان|الوصف|description|details|narration|بيان الحركة)$/i);
      const iDr = col(d, /^(مدين|سحب|debit|withdrawal|مسحوبات)$/i), iCr = col(d, /^(دائن|إيداع|ايداع|credit|deposit|إيداعات)$/i);
      const iAmt = col(d, /^(المبلغ|amount|قيمة الحركة)$/i), iBal = col(d, /^(الرصيد|balance|الرصيد بعد الحركة|running balance)$/i);
      const isJournal = col(d, /^(كود الحساب|account code|code)$/i) >= 0 || col(d, /^(رقم القيد|journal no\.?|entry no\.?)$/i) >= 0;
      const nameBank = /bank|statement|كشف.*بنك|بنك|راجحي|أهلي|الاهلي|إنماء|الإنماء|riyad|الرياض/i.test(d.name || '');
      if (isJournal || iDate < 0 || (iDr < 0 && iCr < 0 && iAmt < 0)) return;
      if (!nameBank && iBal < 0) return; // statement needs bank name or balance column
      const lines = d.rows.map((r, i) => { const date = pdate(r[iDate]); if (!date) return null;
        let amt = 0; if (iDr >= 0 || iCr >= 0) amt = r2(num(iCr >= 0 ? r[iCr] : 0) - num(iDr >= 0 ? r[iDr] : 0)); else amt = r2(num(r[iAmt]));
        if (!amt) return null; return { i, date, desc: iDesc >= 0 ? String(r[iDesc] || '') : '', amt, bal: iBal >= 0 ? num(r[iBal]) : null }; }).filter(Boolean);
      if (lines.length && (!best || (nameBank && !best.nameBank) || lines.length > best.lines.length)) best = { name: d.name, nameBank, lines };
    });
    if (!best) { // PDF fallback: rows already text-extracted; scan date + amounts
      const pdfDs = dsAll.find(d => /\.pdf$/i.test(d.name || '') || /bank|كشف.*بنك/i.test(d.name || ''));
      if (pdfDs) { const lines = [];
        pdfDs.rows.forEach((r, i) => { const cells = (Array.isArray(r) ? r : [r]).map(x => String(x == null ? '' : x));
          const date = cells.map(pdate).find(Boolean); if (!date) return;
          const nums = cells.map(c => /^-?[\d,]+\.\d{2}$/.test(c.trim()) ? num(c) : null).filter(x => x !== null);
          if (nums.length) lines.push({ i, date, desc: cells.join(' '), amt: r2(nums[0]), bal: nums.length > 1 ? nums[nums.length - 1] : null }); });
        if (lines.length) best = { name: pdfDs.name, nameBank: true, lines, pdf: true };
        else return { found: false, parseError: pdfDs.name };
      }
    }
    if (!best) return { found: false };
    const L = (D && D.L) || [], ALL = [...((D && D.opnAll) || []), ...L];
    const book = L.filter(l => isBankAcct(l.acct)).map(l => ({ l, date: l.date, amt: r2(net(l)), desc: String(l.ds || l.es || l.acct || '') })).filter(x => x.amt && x.date);
    const dayN = d => { const t = Date.parse(String(d || '') + 'T00:00:00Z'); return isNaN(t) ? null : t / 86400000; };
    const toks = t => new Set(String(t || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 2));
    const usedB = new Set(), usedK = new Set(), matches = [];
    const cand = [];
    best.lines.forEach((s, si) => book.forEach((b, bi) => { if (Math.abs(s.amt - b.amt) > 0.01) return;
      const dd = Math.abs((dayN(s.date) || 0) - (dayN(b.date) || 0)); if (dd > 5) return;
      const st = toks(s.desc), bt = toks(b.desc + ' ' + (b.l.acct || '')); let ov = 0; st.forEach(w => { if (bt.has(w)) ov++; });
      cand.push({ si, bi, dd, score: ov * 10 - dd }); }));
    cand.sort((a, b) => b.score - a.score || a.dd - b.dd).forEach(c => { if (usedB.has(c.si) || usedK.has(c.bi)) return; usedB.add(c.si); usedK.add(c.bi); matches.push(c); });
    const entKey = l => l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('r' + l.row)));
    const matchedBookLines = new Set(matches.map(c => book[c.bi].l));
    const chargeEntries = {}, matchedChargeEntries = new Set(), unmatchedChargeEntries = [];
    const byEnt = {}; L.forEach(l => { (byEnt[entKey(l)] = byEnt[entKey(l)] || []).push(l); });
    const usedStmtCharge = new Set(matches.map(c => c.si));
    Object.entries(byEnt).forEach(([k, es]) => { if (!es.some(l => isBankChargeAcct(l.acct))) return; chargeEntries[k] = es;
      const bankLegMatched = es.some(l => matchedBookLines.has(l));
      const chargeAmt = es.filter(l => isBankChargeAcct(l.acct)).reduce((t, l) => t + Math.max(0, net(l)), 0);
      let stmtCharge = false;
      if (!bankLegMatched) { const si = best.lines.findIndex((s, i) => !usedStmtCharge.has(i) && Math.abs(Math.abs(s.amt) - chargeAmt) <= 0.01 && Math.abs((dayN(s.date) || 0) - (dayN(es[0].date) || 0)) <= 5 && /مصاريف|رسوم|عمولة|charge|fee|commission/i.test(s.desc));
        if (si >= 0) { stmtCharge = true; usedStmtCharge.add(si); } }
      if (bankLegMatched || stmtCharge) matchedChargeEntries.add(k); else unmatchedChargeEntries.push(es); });
    const stmtBalance = (() => { const withBal = best.lines.filter(x => x.bal !== null && x.bal !== undefined); return withBal.length ? r2(withBal[withBal.length - 1].bal) : r2(best.lines.reduce((t, x) => t + x.amt, 0)); })();
    return { found: true, name: best.name, lines: best.lines, book, matches,
      unmatchedStmt: best.lines.filter((s, si) => !usedB.has(si)), unmatchedBook: book.filter((b, bi) => !usedK.has(bi)),
      matchedChargeEntries, unmatchedChargeEntries, chargeEntries,
      stmtBalance, bookBalance: r2(ALL.filter(l => isBankAcct(l.acct)).reduce((t, l) => t + net(l), 0)) };
  }
  function auditNotes(D) {
    const L = (D && D.L) || [], out = [];
    const entryRef = l => ({ no: String(l.no || ('سطر ' + l.row)), date: l.date || '', year: String(l.date || '').slice(0, 4), key: l.reportKey || l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('سطر ' + l.row))) });
    const push = (type, sev, title, detail, amt, evidence, action, entries, extra) => { const seenK = new Set(), ents = [];
      (entries || []).forEach(x => { const e = x && typeof x === 'object' ? x : { no: String(x == null ? '' : x).trim(), date: '', year: '', key: 'no|' + String(x == null ? '' : x).trim() };
        if (!e.no || seenK.has(e.key)) return; seenK.add(e.key); ents.push(e); });
      out.push({ type, sev, title, detail, amt: r2(Math.abs(amt || 0)), evidence: evidence || '', action: action || '', entries: ents.map(e => e.no), entryRefs: ents, extra: (extra && extra.html) || '', detailText: (extra && extra.text) || '' }); };
    const byEnt = {}; L.forEach(l => { const k = l.ek || l.no || ('r' + l.row); (byEnt[k] = byEnt[k] || []).push(l); });
    const entLab = es => T('قيد ', 'Entry ') + (es[0].no || ('سطر ' + es[0].row)) + ' | ' + es[0].date;
    const entNos = (...groups) => groups.flatMap(es => es.map(entryRef));
    const BR = bankRecon(D); // z63
    const entKey0 = es => es[0].ek || (String(es[0].date || '').slice(0, 4) + '|' + (es[0].no || ('r' + es[0].row)));
    const isChargeEnt = es => es.some(l => isBankChargeAcct(l.acct));
    const chargeMatched = es => BR.found && BR.matchedChargeEntries.has(entKey0(es));
    const normDesc = es => es.map(l => String(l.ds || l.es || '')).join(' ').trim().toLowerCase().replace(/\s+/g, ' ');
    if (BR.parseError) push('مطابقة كشف البنك', 'low', T('تعذر قراءة كشف البنك المرفوع', 'Bank statement could not be read'), BR.parseError, 0,
      T('الملف PDF/كشف بنك لكن لم تُستخرج منه حركات بتاريخ ومبلغ. غالبًا PDF صورة ممسوحة بدون نص.', 'No dated amount lines extracted; likely a scanned PDF.'),
      T('ارفع كشف البنك Excel أو CSV، أو PDF نصي من البنك، عشان تتم المطابقة وتتشال ملاحظات تكرار المصاريف البنكية المطابقة.', 'Upload Excel/CSV or text PDF statement.'));
    if (BR.found) { const diff = r2(BR.stmtBalance - BR.bookBalance);
      push('مطابقة كشف البنك', (BR.unmatchedStmt.length || BR.unmatchedBook.length) ? 'med' : 'low',
        T('مطابقة كشف البنك: ' + BR.matches.length + ' حركة مطابقة من ' + BR.lines.length, 'Bank reconciliation: ' + BR.matches.length + ' of ' + BR.lines.length + ' matched'), BR.name, Math.abs(diff),
        T('رصيد الكشف ' + fmt(BR.stmtBalance) + '، رصيد البنك في الدفاتر ' + fmt(BR.bookBalance) + '، الفرق ' + fmt(diff) + '. مطابقة ' + BR.matches.length + ' حركة، في الكشف فقط ' + BR.unmatchedStmt.length + ' (' + fmt(BR.unmatchedStmt.reduce((t, x) => t + x.amt, 0)) + ')، في الدفاتر فقط ' + BR.unmatchedBook.length + ' (' + fmt(BR.unmatchedBook.reduce((t, x) => t + x.amt, 0)) + '). المصاريف البنكية المطابقة للكشف صحيحة ولا تُعد تكرارًا.', 'Statement vs book balance and matched/unmatched counts. Matched bank charges are not duplicates.'),
        T('سجّل حركات الكشف غير المسجلة في الدفاتر، وتابع حركات الدفاتر غير الظاهرة في الكشف (شيكات/تحويلات بالطريق أو أخطاء).', 'Record unrecorded statement lines; follow up book-only lines.'));
      if (BR.unmatchedStmt.length) push('مطابقة كشف البنك', 'med', T('حركات في كشف البنك غير مسجلة في الدفاتر: ' + BR.unmatchedStmt.length, 'Statement lines not in books'),
        BR.unmatchedStmt.slice(0, 6).map(x => x.date + ' | ' + fmt(x.amt) + ' | ' + String(x.desc).slice(0, 50)).join('، '), BR.unmatchedStmt.reduce((t, x) => t + Math.abs(x.amt), 0),
        T('حركات ظهرت في الكشف ومفيش قيد بنك مقابل لها بنفس المبلغ والتاريخ القريب. غالبًا مصاريف/فوائد بنكية أو تحويلات لم تُسجل.', 'Statement lines with no matching book bank entry.'),
        T('سجّل كل حركة بقيدها الصحيح (مصاريف بنكية/إيراد/تحويل) بتاريخ الكشف.', 'Record each line with correct entry.'));
      if (BR.unmatchedBook.length) push('مطابقة كشف البنك', 'med', T('حركات بنك في الدفاتر غير ظاهرة في الكشف: ' + BR.unmatchedBook.length, 'Book bank lines not in statement'),
        BR.unmatchedBook.slice(0, 6).map(x => x.date + ' | قيد ' + (x.l.no || '') + ' | ' + fmt(x.amt)).join('، '), BR.unmatchedBook.reduce((t, x) => t + Math.abs(x.amt), 0),
        T('قيود بنك مسجلة ومفيش حركة كشف مقابلة. ممكن شيك/تحويل بالطريق، أو قيد مكرر/غلط، أو كشف فترة مختلفة.', 'Book bank entries with no statement line.'),
        T('تأكد إنها بالطريق وظهرت في كشف الفترة اللي بعدها، وإلا اعكس المكرر/الغلط.', 'Confirm in-transit or reverse duplicate/error.'),
        BR.unmatchedBook.slice(0, 10).map(x => entryRef(x.l)));
      if (BR.unmatchedChargeEntries.length) push('مطابقة كشف البنك', 'med', T('مصاريف بنكية غير مطابقة لكشف البنك: ' + BR.unmatchedChargeEntries.length + ' قيد', 'Bank charges unmatched to statement'),
        BR.unmatchedChargeEntries.slice(0, 6).map(es => entLab(es)).join('، '), BR.unmatchedChargeEntries.reduce((t, es) => t + es.filter(l => isBankChargeAcct(l.acct)).reduce((a, l) => a + Math.max(0, net(l)), 0), 0),
        T('قيود مصاريف بنكية مفيش حركة كشف تقابلها بالمبلغ والتاريخ. دي اللي تستحق المراجعة، مش المصاريف المطابقة.', 'Bank-charge entries with no matching statement line.'),
        T('راجع كشف البنك: لو الرسوم مش موجودة في الكشف اعكس القيد، ولو موجودة بتاريخ/مبلغ مختلف صحح القيد.', 'Reverse if not in statement; correct date/amount if different.'),
        entNos(...BR.unmatchedChargeEntries.slice(0, 10)));
    }
    // duplicates: identical whole entries on same date (recurring monthly amounts on other dates are NOT flagged)
    const sig = es => es.map(l => [l.acctId || l.code, String(l.acct || '').trim(), String(l.partner || '').trim(), Math.round((l.dr || 0) * 100), Math.round((l.cr || 0) * 100), String(l.cc || '').trim()].join(':')).sort().join(','); // z100 partner/account identity: different parties are not duplicates // cost center is part of identity: same amounts on different projects are not duplicates
    const sigG = {}; Object.keys(byEnt).forEach(k => { const es = byEnt[k]; const key = es[0].date + '|' + sig(es); (sigG[key] = sigG[key] || []).push(es); });
    const dupSmall = []; const dupEntKeys = new Set(); Object.values(sigG).filter(g=>g.length>1).forEach(g=>g.forEach(es=>dupEntKeys.add(String(es[0].date)+'|'+String(es[0].no))));
    Object.values(sigG).filter(g => g.length > 1).forEach(g => {
      if (g.every(isChargeEnt)) { // z63: recurring bank charges are legitimate
        if (g.every(chargeMatched)) return; // matched to statement = correct, not duplicate
        if (new Set(g.map(normDesc)).size > 1) return; // same date+amount but different description: not duplicate evidence
      }
      const amt = g[0].reduce((t, l) => t + (l.dr || 0), 0), genericSrc = v => /^(manual|misc|journal|payment|invoice|bill|receipt|posted|draft|قيد|دفعة|فاتورة|-|—)$/i.test(String(v || '').trim()), srcs = [...new Set(g.flatMap(es => es.map(l => l.src)).filter(v => v && !genericSrc(v)))];
      const sameSrc = srcs.length === 1 && g.every(es => es.some(l => l.src === srcs[0]));
      const descs = [...new Set(g.map(normDesc).filter(Boolean))]; if (!sameSrc && descs.length > 1) return; // distinct narrations/references = distinct transactions evidence
      if (!sameSrc && amt < 1000) { dupSmall.push({ g, amt }); return; }
      push('تكرار محتمل', sameSrc ? 'high' : 'med', T('قيود متطابقة بالكامل في نفس التاريخ', 'Identical entries on same date'),
        g.map(entLab).join(' + '), amt * (g.length - 1),
        T('نفس الحسابات والمبالغ سطر بسطر' + (sameSrc ? ' ونفس المرجع ' + srcs[0] : ' بدون مرجع موحد — ممكن تكون عمليات متكررة مشروعة بنفس القيمة'), 'Same accounts/amounts line by line'),
        T('قارن المستند الأصلي؛ لو عملية واحدة احذف المكرر.', 'Compare source document; delete the duplicate if one transaction.'), entNos(...g));
    });
    if (dupSmall.length) push('تكرار محتمل', 'low', T('قيود صغيرة متطابقة في نفس التاريخ — غالبًا متكررة مشروعة', 'Small identical same-date entries — usually legitimate repeats'),
      dupSmall.length + T(' مجموعة، مثال: ', ' groups, e.g. ') + dupSmall.slice(0, 4).map(x => x.g.map(entLab).join(' + ') + ' (' + fmt(x.amt) + ')').join('، '),
      dupSmall.reduce((t, x) => t + x.amt * (x.g.length - 1), 0),
      T('مبالغ صغيرة متطابقة بدون نفس المرجع، زي رسوم بنكية أو دفعات متكررة بنفس القيمة في نفس اليوم. مش دليل تكرار لوحدها.', 'Small identical amounts without shared reference, e.g. bank fees.'),
      T('راجع عينة واحدة بس لو شاكك؛ الباقي سيبه.', 'Spot-check one sample only.'), entNos(...dupSmall.slice(0, 10).flatMap(x => x.g)));
    // z62 duplicate detection (Ahmed): same counterparty+amount same date / short window,
    // same invoice/document number in different entries, duplicate lines. Legitimate
    // recurring monthly payments (different months) and documented splits are NOT flagged.
    { const splitDoc = l => /دفعة جزئية|دفعات جزئية|قسط|أقساط|جزء من|partial|installment|split payment/i.test(String(l.ds||'')+' '+String(l.es||''));
      const entKey = l => l.ek || l.no || ('r'+l.row);
      const dayN = d => { const t=Date.parse(String(d||'')+'T00:00:00Z'); return isNaN(t)?null:t/86400000; };
      const revDup = T('طابق كشف البنك وكشف الطرف والمستند الأصلي؛ لو عملية واحدة اعكس القيد المكرر بالكامل (قيد عكسي بنفس المبلغ والحسابات) واسترد الدفعة الزائدة، ووثّق سبب التكرار.', 'Reconcile bank/counterparty statement and source document; if one transaction, reverse the duplicate entry in full and recover the excess payment.');
      // (a) supplier payment / customer receipt: same account+amount, same date (high) or <=7 days (med)
      const cp = {};
      L.forEach(l => { const sup = /مورد|supplier/i.test(l.acct||'') && (l.dr||0) >= 100, cli = /عملاء|عميل|customer/i.test(l.acct||'') && (l.cr||0) >= 100;
        if ((!sup && !cli) || splitDoc(l)) return; const amt = sup ? l.dr : l.cr;
        const k = (sup?'sup':'cli')+'|'+(l.acctId||l.code)+'|'+String(l.acct||'').trim()+'|'+String(l.partner||'').trim()+'|'+Math.round(amt*100); (cp[k]=cp[k]||[]).push(l); });
      Object.values(cp).forEach(g => { g.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
        for (let i=1;i<g.length;i++){ const a=g[i-1],b=g[i]; if (entKey(a)===entKey(b)) continue;
          const dd = (dayN(b.date)!=null && dayN(a.date)!=null) ? dayN(b.date)-dayN(a.date) : 99;
          if (dd<0||dd>7) continue; const amt=Math.max(a.dr||0,a.cr||0);
          const srcA=String(a.src||'').trim(), srcB=String(b.src||'').trim(), descA=String(a.ds||a.es||'').trim().toLowerCase(), descB=String(b.ds||b.es||'').trim().toLowerCase();
          if (srcA && srcB && srcA!==srcB) continue; // different documents
          if (dd>0 && !(srcA && srcA===srcB) && !(descA && descA===descB)) continue; // z100 near-date same amount alone is weak evidence
          push('تكرار محتمل', dd===0?'high':'med', T(dd===0?'نفس الطرف اتدفع/اتحصل مرتين بنفس المبلغ في نفس التاريخ':'نفس الطرف والمبلغ في أيام متقاربة — تكرار محتمل','Same counterparty and amount '+(dd===0?'twice on same date':'within days')),
            a.code+' - '+a.acct, amt,
            T('قيد '+(a.no||'')+' بتاريخ '+a.date+' بمبلغ '+fmt(amt)+' وقيد '+(b.no||'')+' بتاريخ '+b.date+' بنفس المبلغ على نفس الحساب. ممكن تكون دفعة/تحصيل مكرر أو تحويل اتسجل مرتين.', 'Entry '+(a.no||'')+' '+a.date+' and entry '+(b.no||'')+' '+b.date+', same amount/account.'),
            revDup, [entryRef(a),entryRef(b)]); break; } });
      // (b) same invoice/document number in different entries
      const invRe = /(?:فاتورة|invoice|inv|sinv|pinv|مستند|document)\s*(?:رقم|no\.?|#|:)?\s*([A-Za-z]{0,4}[-/]?\d{2,})/gi;
      const invG = {};
      L.forEach(l => { const txt=String(l.ds||'')+' '+String(l.es||'')+' '+(l.src&&/^\d+$/.test(l.src)?'':''); let m; invRe.lastIndex=0;
        while ((m=invRe.exec(txt))) { const num=m[1].toUpperCase().replace(/^0+(?=\d)/,''); const k=num; (invG[k]=invG[k]||[]).push(l); } });
      const entLines={}; L.forEach(l=>{const k=entKey(l); (entLines[k]=entLines[k]||[]).push(l);});
      Object.keys(invG).forEach(num => { const g=invG[num], ents=[...new Map(g.map(l=>[entKey(l),l])).values()];
        if (ents.length<2) return;
        const dates=[...new Set(ents.map(l=>l.date))], amt=Math.max(...g.map(l=>Math.max(l.dr||0,l.cr||0)));
        const kindOf=l=>{const es=entLines[entKey(l)]||[l]; const hasBank=es.some(x=>/بنك|مصرف|صندوق|نقد|bank|cash/i.test(x.acct||'')), hasPL=es.some(x=>/^[456]/.test(String(x.code||''))||/إيراد|مبيعات|مصروف|تكلفة|revenue|sales|expense|cost/i.test(x.acct||'')); return hasBank&&!hasPL?'payment':hasPL?'invoice':'other';};
        const kinds=[...new Set(ents.map(kindOf))]; if (kinds.includes('payment') && kinds.includes('invoice') && kinds.length===2) return; // invoice entry + its payment entry is the normal cycle
        const partners=[...new Set(g.map(l=>String(l.partner||'').trim()).filter(Boolean))]; if (partners.length>1) return;
        push('تكرار محتمل', dates.length===1?'high':'med', T('نفس رقم الفاتورة/المستند مسجل في أكثر من قيد','Same invoice/document number in multiple entries'),
          T('فاتورة/مستند ','Invoice/document ')+num, amt,
          T('رقم '+num+' ظهر في قيود: '+ents.map(l=>(l.no||'')+' بتاريخ '+l.date).join('، ')+'. نفس الفاتورة ممكن تكون اتسجلت مرتين فالمصروف/الإيراد والضريبة مضخمين.', 'Number '+num+' in entries: '+ents.map(l=>(l.no||'')+' '+l.date).join(', ')+'.'),
          revDup, ents.slice(0,6).map(entryRef)); });
      // (c) duplicate journal lines: same account+amount+date in different entries (not whole-entry dup already above)
      const lineG = {};
      L.forEach(l => { const amt=Math.max(l.dr||0,l.cr||0); if (amt<1000||splitDoc(l)||/بنك|مصرف|صندوق|نقدية|bank|cash/i.test(l.acct||'')) return; // bank/cash leg shared across projects is not a duplicate line
        const k=[l.date,l.acctId||l.code,String(l.acct||'').trim(),String(l.partner||'').trim(),String(l.ds||l.es||'').trim().toLowerCase(),Math.round((l.dr||0)*100),Math.round((l.cr||0)*100),String(l.cc||'').trim()].join('|'); (lineG[k]=lineG[k]||[]).push(l); });
      Object.values(lineG).forEach(g => { const ents=[...new Map(g.map(l=>[entKey(l),l])).values()]; if (ents.length<2) return; if (ents.every(l=>dupEntKeys.has(String(l.date)+'|'+String(l.no)))) return; // already whole-entry duplicate note
        const a=ents[0], amt=Math.max(a.dr||0,a.cr||0);
        push('تكرار محتمل','med', T('سطر قيد مكرر: نفس الحساب والمبلغ والتاريخ','Duplicate journal line: same account, amount and date'),
          a.code+' - '+a.acct, amt,
          T('نفس السطر ظهر في قيود: '+ents.map(l=>(l.no||'')+' بتاريخ '+l.date).join('، ')+' بمبلغ '+fmt(amt)+'. لو مش دفعتين منفصلتين موثقتين فده تكرار.', 'Same line in entries: '+ents.map(l=>(l.no||'')+' '+l.date).join(', ')+'.'),
          revDup, ents.slice(0,6).map(entryRef)); });
      // (d) duplicate invoice numbers inside sales/purchase datasets
      ((window.__H&&window.__H.S&&window.__H.S.ds)||[]).forEach(d => { if (!d.headers||!d.rows) return;
        const ii=d.headers.findIndex(h=>/^(رقم الفاتورة|invoice (no|number)|invoice_no|فاتورة)$/i.test(String(h).trim())); if(ii<0) return;
        const ia=d.headers.findIndex(h=>/مبلغ|إجمالي|total|amount/i.test(String(h)));
        const ip=d.headers.findIndex(h=>/عميل|مورد|customer|supplier|partner/i.test(String(h))), idt=d.headers.findIndex(h=>/تاريخ|date/i.test(String(h)));
        const seen={}; d.rows.forEach((r,i)=>{ const num=String(r[ii]??'').trim(); if(!num) return; const key=num+'|'+(ip>=0?String(r[ip]??'').trim():'')+'|'+(idt>=0?String(r[idt]??'').trim():'')+'|'+(ia>=0?String(r[ia]??'').trim():''); (seen[key]=seen[key]||[]).push({r,i,num}); });
        Object.keys(seen).filter(n=>seen[n].length>1).slice(0,20).forEach(key=>{ const g=seen[key], num=g[0].num;
          push('تكرار محتمل','high', T('رقم فاتورة مكرر في بيانات المبيعات/المشتريات','Duplicate invoice number in sales/purchase data'),
            d.name+' · '+T('فاتورة ','invoice ')+num, ia>=0?Math.abs(parseFloat(String(g[0].r[ia]).replace(/,/g,''))||0):0,
            T('الرقم '+num+' متكرر '+g.length+' مرات في '+d.name+' (صفوف '+g.map(x=>x.i+1).join('، ')+').', 'Number '+num+' repeated '+g.length+' times in '+d.name+'.'),
            revDup, []); }); });
    }
    // unbalanced + missing description + closing/opening duplication
    const closeOpen = [];
    Object.values(byEnt).forEach(es => {
      const dr = es.reduce((t, l) => t + (l.dr || 0), 0), cr = es.reduce((t, l) => t + (l.cr || 0), 0);
      if (Math.abs(dr - cr) > 0.01) push('قيد غير متوازن', 'high', T('قيد غير متوازن', 'Unbalanced entry'), entLab(es), dr - cr,
        T('مدين ' + fmt(dr) + ' مقابل دائن ' + fmt(cr), 'Debit vs credit differ'), T('صحح سطور القيد قبل الإقفال.', 'Fix entry lines before closing.'), entNos(es));
      const txt = es.map(l => String(l.es || '') + ' ' + String(l.ds || '')).join(' ');
      if (/قيد\s+(ال)?إقفال|إقفال\s+(السنة|نهاية)|الرصيد الافتتاحي|قيد افتتاحي/i.test(txt)) closeOpen.push({ es, amt: r2(dr), txt });
    });
    for (let i = 0; i < closeOpen.length; i++) for (let j = i + 1; j < closeOpen.length; j++) {
      const a = closeOpen[i], b = closeOpen[j];
      if (a.amt > 0 && Math.abs(a.amt - b.amt) < 0.01 && /إقفال/.test(a.txt + b.txt) && /افتتاحي/.test(a.txt + b.txt))
        push('إقفال / افتتاحي مكرر', 'med', T('إقفال ورصيد افتتاحي بنفس المبلغ', 'Closing and opening with same amount'),
          entLab(a.es) + ' + ' + entLab(b.es), a.amt, T('نفس المبلغ ' + fmt(a.amt) + ' في قيدي إقفال وافتتاحي', 'Same amount in closing/opening entries'),
          T('تأكد إن الافتتاحي مش مكرر فوق الإقفال في الحركة.', 'Ensure opening is not double-counted over closing.'), entNos(a.es, b.es));
    }
    // unclassified
    const uncl = {}; L.filter(l => !/^[1-6]/.test(String(l.code || ''))).forEach(l => { const k = (l.code || 'بدون كود') + ' - ' + l.acct; uncl[k] = (uncl[k] || 0) + Math.abs(net(l)); });
    Object.keys(uncl).forEach(k => push('حساب غير مصنف', 'med', T('حساب غير مصنف من الكود', 'Unclassified account code'), k, uncl[k],
      T('الكود لا يبدأ بـ1-6', 'Code does not start 1-6'), T('صحح كود الحساب في الدليل.', 'Fix account code in chart.')));
    // depreciation / asset findings from exp-ui engine
    try { (window.__DEPCHK(D).items || []).filter(x => !/أكبر من تكلفة|exceeds asset cost/.test(x.t || '')).forEach(x => push('أصل / إهلاك', x.lvl === 'bad' ? 'high' : 'med', x.t, x.d, x.a, x.n, T('راجع الأصل وقيد الإهلاك المقترح في قسم الإهلاك.', 'Review asset and proposed depreciation entry.'))); } catch (e) { push('تغطية الفحص','high',T('قواعد التدقيق الإضافية لم تكتمل','Audit check did not complete'),'',0,T('حدث خطأ أثناء الفحص فالملاحظات ناقصة، والتقرير مش نظيف.','Check failed; report is incomplete.'),T('أعد تحميل البيانات وراجع.','Reload data and review.')); }
    // partner debit balances + unclassified جاري (whole word only; التجارية never matches)
    // z73: unpaid capital proven by entry evidence (Dr partner / Cr capital,
    // narration غير مسدد) is named as such and excluded from the zakat base;
    // without that evidence the debit stays an open question (withdrawals?).
    let unpaidEv = []; try { unpaidEv = (window.Acct && Acct.detectUnpaidCapital ? Acct.detectUnpaidCapital(L) : { evidence: [] }).evidence || []; } catch (e) { unpaidEv = []; }
    Object.values(D.partners || {}).forEach(p => { if (p.close < -1000) { const ev = unpaidEv.filter(e => String(e.code) === String(p.code) || e.acct === p.name);
      if (ev.length) push('جاري شريك', 'med', T('رأس مال غير مسدد مثبت بقيد', 'Unpaid capital proven by entry'),
        p.code + ' - ' + p.name, p.close, T('الشريك مدين للشركة بـ' + fmt(-p.close) + ' وهو رأس مال مسجل في حقوق الملكية ولم يُدفع فعليًا — دليل: ' + ev.map(e => 'قيد ' + (e.no || '؟') + ' بتاريخ ' + (e.date || '؟') + ' بمبلغ ' + fmt(e.remaining)).join('؛ ') + '. خُصم من مصادر الأموال الداخلية في ورقة الزكاة فلا يدخل الوعاء، وعرض الميزانية كما هو في دفترة بدون تغيير.', 'Partner owes the company unpaid capital proven by entry ' + ev.map(e => (e.no || '?') + ' ' + (e.date || '')).join('; ') + '; excluded from the zakat base.'),
        T('حصّل رأس المال أو وثّق جدول سداده بقرار شركاء، وافصح عنه في الإيضاحات (IAS 24).', 'Collect the capital or document a repayment schedule; disclose per IAS 24.'));
      else push('جاري شريك', 'med', T('جاري شريك رصيده مدين', 'Partner current account debit balance'),
        p.code + ' - ' + p.name, p.close, T('الشريك مدين للشركة بـ' + fmt(-p.close) + ' (رأس مال غير مسدد أو سحوبات فوق إيداعاته)', 'Partner owes the company'),
        T('اتفق على سداد أو إعادة تصنيف موثقة.', 'Agree repayment or documented reclassification.')); } });
    const jari = {}; L.forEach(l => { if (/(^|[\s\-:()\/])(ال)?جاري(?=$|[\s\-:()\/])/.test(l.acct || '') && !/شريك|شركاء|بنك|مصرف/.test(l.acct || '') && !/^(2211|12041|1204|221)/.test(String(l.code || ''))) jari[l.code + ' - ' + l.acct] = 1; }); // z61: بنك الراجحي - حساب جاري is a bank current account, not partner
    Object.keys(jari).forEach(k => push('جاري شريك', 'low', T('حساب فيه «جاري» ولم يُصنف شريكًا', 'Jari account not classified as partner'), k, 0,
      T('كلمة جاري كاملة بدون شريك', 'Whole word jari without partner'), T('راجع دليل الحسابات: هل هو جاري شريك فعلًا؟', 'Check chart of accounts.')));
    try { auditPro(D, push, entryRef); } catch (e) { push('تغطية الفحص','high',T('فحص لم يكتمل','Audit check did not complete'),'',0,T('حدث خطأ أثناء الفحص فالملاحظات ناقصة، والتقرير مش نظيف.','Check failed; report is incomplete.'),T('أعد تحميل البيانات وراجع.','Reload data and review.')); }
    // VAT ratio per entry (Saudi 15%; inclusive-price ratio 15/115 also accepted)
    const vatBad = [];
    Object.values(byEnt).forEach(es => {
      const vat = es.filter(l => /ضريب|vat/i.test(l.acct || '')).reduce((t, l) => t + Math.abs(net(l)), 0); if (vat <= 0) return;
      const base = es.filter(l => /^4/.test(l.code)).reduce((t, l) => t + (l.cr || 0) - (l.dr || 0), 0) || es.filter(l => /^[56]/.test(l.code)).reduce((t, l) => t + net(l), 0);
      if (base <= 100) return; const ratio = vat / base;
      if (Math.abs(ratio - 0.15) > 0.02 && Math.abs(ratio - 15 / 115) > 0.02) vatBad.push({ es, vat, base, ratio });
    });
    if (vatBad.length) push('ضريبة قيمة مضافة', 'med', T('نسبة ضريبة غير معتادة في ' + vatBad.length + ' قيد', 'Unusual VAT ratio in entries'),
      vatBad.slice(0, 5).map(x => entLab(x.es) + ' ' + (x.ratio * 100).toFixed(1) + '%').join('، ') + (vatBad.length > 5 ? ' +' + (vatBad.length - 5) : ''),
      vatBad.reduce((t, x) => t + x.vat, 0),
      T('الضريبة مش 15% من الأساس الخاضع. ممكن يكون في جزء معفي/صفري أو خصم أو أساس القيد مخلوط، فمش غلطة مؤكدة.', 'VAT not 15% of base; may include exempt/zero-rated parts.'),
      T('راجع الفواتير الضريبية دي وصحح قبل الإقرار لو النسبة غلط فعلًا.', 'Check these tax invoices before filing.'), entNos(...vatBad.slice(0, 20).map(x => x.es)));
    // missing cost center (only when the ledger actually uses cost centers) / description / attachment
    const usesCC = L.some(l => l.cc), noCC = L.filter(l => /^[56]/.test(l.code) && !l.cc && net(l) > 0);
    if (usesCC && noCC.length) push('مركز تكلفة ناقص', 'low', T('مصروفات بدون مركز تكلفة', 'Expenses without cost center'),
      noCC.length + T(' سطر', ' lines'), noCC.reduce((t, l) => t + net(l), 0),
      T('أكبرها: ' + noCC.slice().sort((a, b) => net(b) - net(a)).slice(0, 3).map(l => l.acct + ' ' + fmt(net(l))).join('، '), 'Largest listed'),
      T('أضف مركز التكلفة أو اربط العميل/العقد بالمركز.', 'Add cost center or link client/contract.'), entNos(noCC.slice(0,20)));
    const noDs = Object.values(byEnt).filter(es => !es.some(l => String(l.ds || '').trim() || String(l.es || '').trim()));
    if (noDs.length) push('بيان ناقص', 'low', T('قيود بدون بيان', 'Entries without narration'), noDs.length + T(' قيد: ', ' entries: ') + noDs.slice(0, 5).map(entLab).join('، '),
      noDs.reduce((t, es) => t + es.reduce((a, l) => a + (l.dr || 0), 0), 0), T('لا بيان على أي سطر', 'No narration on any line'), T('أضف بيانًا يشرح العملية ومستندها.', 'Add narration explaining transaction.'), entNos(...noDs.slice(0,20)));
    try { const A = window.__ATTCHK && window.__ATTCHK(D); if (A && A.mode !== 'none' && A.rows.length) push('مرفق ناقص', 'low', T('قيود بلا مرفقات', 'Entries without attachments'),
      A.rows.length + T(' قيد: ', ' entries: ') + A.rows.slice(0, 5).map(r => r.no + ' | ' + (r.date || '')).join('، ') + (A.rows.length > 5 ? ' +' + (A.rows.length - 5) : ''), A.rows.reduce((t, r) => t + (r.amt || 0), 0), T('من عمود المرفقات/قائمة القيود المرفقة', 'From attachments column/list'), T('ارفع المستندات المؤيدة أو وثّق سبب عدم وجودها.', 'Attach supporting documents.'),
      A.rows.slice(0, 20).map(r => { const l = L.find(x => String(x.no || ('سطر ' + x.row)) === String(r.no) && String(x.date || '') === String(r.date || '')); return l ? entryRef(l) : { no: String(r.no), date: r.date || '', year: String(r.date || '').slice(0, 4), key: String(r.date || '').slice(0, 4) + '|' + r.no }; })); } catch (e) { }
    // large round amounts (operating expenses only; assets/partners/closing excluded)
    const roundL = L.filter(l => /^[56]/.test(l.code) && net(l) >= 50000 && Math.abs(net(l) % 10000) < 0.01 && !/إقفال|افتتاحي/.test(String(l.es || '') + String(l.ds || '')));
    if (roundL.length) push('مبلغ كبير دائري', 'low', T('مبالغ مصروفات كبيرة دائرية: ' + roundL.length + ' سطر', 'Large round expense amounts'),
      roundL.slice(0, 5).map(l => entLab([l]) + ' | ' + l.acct + ' ' + fmt(net(l))).join('، ') + (roundL.length > 5 ? ' +' + (roundL.length - 5) : ''),
      roundL.reduce((t, l) => t + net(l), 0), T('مبالغ بالضبط على عشرات الآلاف، ممكن تكون عقود/إيجارات مشروعة.', 'Exact round amounts; may be legitimate contracts/rent.'),
      T('اطلب مستند أكبرها بس وتأكد من التفصيل.', 'Request document for the largest only.'), entNos(roundL.slice(0, 20)));
    // negative balances by account nature (cumulative incl. pre-period)
    const bal = {}; [...(D.opnAll || []), ...L].forEach(l => { const k = l.code + ' - ' + l.acct; bal[k] = bal[k] || { code: String(l.code || ''), acct: l.acct, v: 0, lines: [] }; bal[k].v += net(l); bal[k].lines.push(l); });
    const balEntries = o => o.lines.slice().sort((a, b) => Math.abs(net(b)) - Math.abs(net(a))).slice(0, 8).map(entryRef);
    const negSoft = [];
    Object.values(bal).forEach(o => {
      if (/مجمع|متراكم|accum|allowance|مخصص.*(ديون|مشكوك|إهلاك|اهلاك)|إهلاك.*(متراكم|مجمع)|depreciation.*(accum|allowance)|مردودات|مرتجع|خصم مسموح|ضريبة.*(مدفوع|مدخلات|مشتريات|مستردة)|vat (receivable|recoverable)/i.test(o.acct) || /شريك|عهد/.test(o.acct)) return; // natural contra: accumulated depreciation/amortisation, allowance, مردودات مبيعات مدينة، ضريبة مدفوعة/مستردة مدينة — credit/debit balance is their normal side
      const debitNature = /^[156]/.test(o.code), creditNature = /^[234]/.test(o.code);
      if (!((debitNature && o.v < -0.01) || (creditNature && o.v > 0.01))) return;
      const hard = /بنك|مصرف|نقد|صندوق|خزين|مخزون|bank|cash|inventory/i.test(o.acct) || /^120[12]/.test(o.code);
      if (hard) push('رصيد سالب', 'med', T('رصيد عكس طبيعة الحساب', 'Balance against account nature'), o.code + ' - ' + o.acct, o.v,
        T('الرصيد ' + fmt(o.v) + (debitNature ? ' دائن وحسابه مدين بطبيعته — نقدية/مخزون بالسالب مش طبيعي' : ' مدين وحسابه دائن بطبيعته'), 'Balance sign against nature'),
        T('راجع القيود العكسية أو إعادة التصنيف. أرقام القيود المكونة للرصيد (الأكبر أولًا) في عمود رقم القيد.', 'Review reversals; composing entries listed.'), balEntries(o));
      else negSoft.push(o);
    });
    if (negSoft.length) push('رصيد سالب', 'low', T('أرصدة عكس الطبيعة — غالبًا دفعات مقدمة مشروعة: ' + negSoft.length + ' حساب', 'Against-nature balances — usually legitimate advances'),
      negSoft.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5).map(o => o.code + ' - ' + o.acct + ' (' + fmt(o.v) + ')').join('، ') + (negSoft.length > 5 ? ' +' + (negSoft.length - 5) : ''),
      negSoft.reduce((t, o) => t + Math.abs(o.v), 0),
      T('مورد مدين يعني دفعة مقدمة للمورد، وعميل دائن يعني دفعة مقدمة من العميل، ومصروف دائن يعني عكس/تسوية. دي حالات مشروعة غالبًا ومش غلطة لوحدها.', 'Supplier debit = advance paid; customer credit = advance received.'),
      T('راجع أكبرها بس وتأكد إنها دفعة مقدمة فعلًا وهتتقفل بفاتورة. أرقام قيود أكبر الحسابات في عمود رقم القيد.', 'Check the largest only.'), [...new Set(negSoft.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5).flatMap(balEntries))]);
    // tiny amounts
    const tiny = L.filter(l => { const a = Math.max(l.dr || 0, l.cr || 0); return a > 0 && a < 0.005; });
    if (tiny.length) push('مبالغ صغيرة', 'low', T('سطور بمبالغ أصغر من دقة العرض', 'Sub-cent lines'), tiny.length + T(' سطر', ' lines'),
      tiny.reduce((t, l) => t + Math.max(l.dr || 0, l.cr || 0), 0), T('تتقرب لصفر في العرض ومحفوظة في الحساب', 'Rounds to zero on display, kept in totals'),
      T('راجع مصدرها وتقريب النظام المصدر.', 'Check source rounding.'));
    try { chartNotes(D, push); } catch (e) { push('تغطية الفحص','high',T('فحص دليل الحسابات لم يكتمل','Chart check did not complete'),'',0,T('حدث خطأ أثناء الفحص فالملاحظات ناقصة، والتقرير مش نظيف.','Check failed; report is incomplete.'),T('أعد تحميل البيانات وراجع.','Reload data and review.')); }
    // every note shows entry number(s): fill from composing lines of the account code in detail
    out.forEach(n => { if (n.entryRefs && n.entryRefs.length) return;
      const codeSet = new Set(L.map(l => String(l.code || '')));
      const codes = [...String(n.detail || '').matchAll(/\b\d{3,}\b/g)].map(m => m[0]).filter(c => codeSet.has(c));
      const lines = L.filter(l => codes.includes(String(l.code || ''))).sort((a, b) => Math.abs(net(b)) - Math.abs(net(a)));
      n.entryRefs = lines.slice(0, 8).map(l => ({ no: String(l.no || ('سطر ' + l.row)), date: l.date || '', year: String(l.date || '').slice(0, 4), key: l.reportKey || l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('سطر ' + l.row))) })); n.entries = n.entryRefs.map(e => e.no); });
    out.sort((a, b) => SEV[b.sev][2] - SEV[a.sev][2] || b.amt - a.amt);
    // z64 dedupe overlapping notes: one primary note per account+amount+concept;
    // closing checklist/section references it instead of repeating it.
    { const seen = new Map(), kept = [];
      const codeOf = n => { const m = String(n.detail || '').match(/\b(\d{3,6})\b/); return m ? m[1] : ''; };
      const concept = n => /قائمة إقفال السنة/.test(n.title) ? '' : /مورد مدين|دفعة مقدمة لمورد|دفعات مقدمة للموردين/.test(n.type + n.title + n.detail) ? 'sup-advance'
        : /إهلاك/.test(n.type + n.title) && /بدون تكلفة|بدون أصل|من غير تكلفة/.test(n.title + n.evidence) ? 'dep-no-asset'
        : /مسحوبات/.test(n.type + n.title + n.detail) ? 'partner-drawings'
        : /مخزون/.test(n.type + n.title + n.detail) && /جرد|راكد|قائم/.test(n.title) ? 'inventory'
        : /إيجار مقدم|مدفوع مقدمًا/.test(n.type + n.title + n.detail) ? 'prepaid-' + codeOf(n)
        : /مستحق|GOSI|تأمينات اجتماعية|زكاة/.test(n.type + n.title + n.detail) ? 'accrued-' + codeOf(n)
        : '';
      const rank = n => (/أطراف ذات علاقة/.test(n.type) ? 0 : /إقفال السنة/.test(n.type) ? 2 : 1);
      out.slice().sort((a, b) => rank(a) - rank(b)).forEach(n => { const c = concept(n);
        const k = c ? c + '|' + (c === 'dep-no-asset' || c === 'inventory' ? '' : codeOf(n)) + '|' + Math.round(n.amt * 100) : 'exact|' + n.type + '|' + n.title + '|' + n.detail + '|' + Math.round(n.amt * 100);
        if (c && seen.has(k)) { const primary = seen.get(k); if (!/مذكورة أيضًا في/.test(primary.evidence)) primary.evidence += T(' (مذكورة أيضًا في: ' + n.type + ' — ملاحظة واحدة أساسية هنا، والقائمة تشير إليها بدون تكرار.)', ' (Also referenced in: ' + n.type + '.)'); return; }
        if (!c && seen.has(k)) return;
        seen.set(k, n); kept.push(n); });
      out.length = 0; out.push(...kept); }
    return out;
  }
  const summary = notes => {
    const bySev = { high: 0, med: 0, low: 0 }, byType = {}; let exposure = 0;
    notes.forEach(n => { bySev[n.sev]++; byType[n.type] = (byType[n.type] || 0) + 1; exposure += n.amt; });
    return { bySev, byType, exposure: r2(exposure), top: notes.slice(0, 5) };
  };
  const card = (t, v, c) => '<div style="border:1px solid #e2e8f0;border-top:4px solid ' + c + ';border-radius:8px;padding:8px 12px;min-width:130px"><div style="font-size:12px;color:#555">' + t + '</div><b style="font-size:17px">' + v + '</b></div>';
  function manualHtml() {
    const a = manual();
    return '<h3 style="color:#14285a">✍️ ' + T('ملاحظاتي اليدوية', 'My manual notes') + ' (' + a.length + ')</h3>' +
      (a.length ? '<div class="audit-scroll"><table class="audit-tbl"><thead><tr><th>' + T('النطاق', 'Scope') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('الملاحظة', 'Note') + '</th><th>' + T('التاريخ', 'Date') + '</th><th></th></tr></thead><tbody>' +
        a.map(n => '<tr><td>' + (n.scope === 'entry' ? T('قيد', 'Entry') : T('التقرير كله', 'Whole report')) + '</td><td>' + esc(n.entry || '-') + '</td><td>' + esc(n.text) + '</td><td>' + esc(n.created) + '</td><td><button class="btn audit-man-del" data-id="' + esc(n.id) + '">🗑</button></td></tr>').join('') + '</tbody></table></div>'
        : '<p style="color:#555">' + T('لا ملاحظات يدوية بعد. اكتب ملاحظة تحت وستُحفظ في متصفحك وتظهر في التصدير.', 'No manual notes yet.') + '</p>');
  }
  function examplesHtml() {
    return '<details style="border:2px dashed #b58900;border-radius:10px;padding:10px 14px;margin:14px 0;background:#fffbe6">' +
      '<summary style="cursor:pointer;font-weight:800;color:#7a5c00">💡 ' + T('أمثلة توضيحية — مش من بياناتك', 'Illustrative examples — not from your data') + '</summary>' +
      '<p style="color:#7a5c00;font-weight:700">' + T('دي أمثلة تعليمية بس عشان تفهم كل نوع ملاحظة وتعمل إيه. مش ملاحظات على شركتك، ومش محسوبة في عدد الملاحظات الحقيقية فوق، ومفيهاش أرقام قيود أو أكواد حسابات من بياناتك. ملاحظات شركتك الحقيقية هي اللي فوق بس، بأرقام قيودها الفعلية.', 'Teaching examples only. Not findings on your company, not counted in the real findings above, and with no entry numbers or account codes from your data.') + '</p>' +
      '<div class="audit-scroll"><table class="audit-tbl"><thead><tr><th>' + T('النوع', 'Type') + '</th><th>' + T('مثال توضيحي', 'Illustrative example') + '</th><th>' + T('تعمل إيه', 'What to do') + '</th></tr></thead><tbody>' +
      EXAMPLES.map(x => '<tr><td><b>' + esc(x[0]) + '</b></td><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td></tr>').join('') + '</tbody></table></div></details>';
  }
  const entryCell = n => ((n.entryRefs && n.entryRefs.length) || (n.entries && n.entries.length))
    ? (n.entryRefs && n.entryRefs.length ? n.entryRefs : n.entries).slice(0, 6).map(e => { const o = e && typeof e === 'object' ? e : { no: e, year: '', key: 'no|' + e };
        return '<button type="button" class="btn audit-entry-link" data-entry="' + esc(o.no) + '" data-ekey="' + esc(o.key || '') + '" data-year="' + esc(o.year || '') + '" title="' + T('افتح سطور القيد (بنفس السنة والمصدر)', 'Open entry lines (same year/source)') + '" style="padding:1px 8px;font-weight:700">🧾 ' + esc(o.no) + (o.year ? ' · ' + esc(o.year) : '') + '</button>'; }).join(' ') + ((n.entryRefs || n.entries).length > 6 ? ' <span style="font-size:11px;color:#555">+' + ((n.entryRefs || n.entries).length - 6) + ' ' + T('قيد آخر', 'more') + '</span>' : '')
    : '<span style="color:#888">—</span>';
  function auditReport(D, onlyType) {
    const allNotes = auditNotes(D);
    const notes = onlyType ? allNotes.filter(n => n.type === onlyType) : allNotes, S = summary(notes);
    let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">🔎 ' + T('تقرير Audit — خلاصة الملاحظات', 'Audit report — findings summary') + '</h1>' +
      '<div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(D.from) + ' → ' + esc(D.to) + ' · ' + T('تنبيهات للمراجعة وليست أخطاء مؤكدة', 'Review flags, not confirmed errors') + (onlyType ? ' · <b>' + T('بند واحد بس: ', 'Single section: ') + esc(onlyType) + ' (' + notes.length + ')</b>' : '') + '</div>';
    if (!onlyType) { // الملاحظات فوق: اضغط النوع يفلتر ويمرر لقسمه
      const byT = {}; allNotes.forEach(n => { (byT[n.type] = byT[n.type] || []).push(n); });
      const types = Object.keys(byT).sort((a, b) => Math.max(...byT[b].map(n => SEV[n.sev][2])) - Math.max(...byT[a].map(n => SEV[n.sev][2])) || byT[b].length - byT[a].length);
      const btn = (t, label, count, color) => '<button type="button" class="btn audit-type-btn" data-type="' + esc(t) + '" style="border:2px solid ' + color + ';border-radius:20px;padding:6px 14px;font-weight:700;background:' + (auType === t ? color : '#fff') + ';color:' + (auType === t ? '#fff' : '#14285a') + '">' + esc(label) + ' <span style="background:#14285a;color:#fff;border-radius:12px;padding:0 8px">' + count + '</span></button>';
      h += '<style>@media print{.au-noprint{display:none!important}}</style>' +
        '<div id="au-nav" class="au-noprint" style="position:sticky;top:0;z-index:6;background:#fff;border:2px solid #14285a;border-radius:12px;padding:10px;margin:10px 0;box-shadow:0 2px 10px rgba(20,40,90,.15)">' +
        '<div style="font-weight:800;color:#14285a;margin-bottom:8px">📌 ' + T('ملاحظات شركتك الحقيقية: اضغط أي نوع يجيبلك البند ده بس', 'Your company real findings: tap a type to jump to that section only') + ' · <span id="au-visible">' + allNotes.length + '</span>/' + allNotes.length + '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' + btn('', T('الكل', 'All'), allNotes.length, '#14285a') +
        types.map(t => btn(t, t, byT[t].length, SEV[byT[t].slice().sort((a, b) => SEV[b.sev][2] - SEV[a.sev][2])[0].sev][1])).join('') + '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><input type="search" class="audit-search" placeholder="' + T('ابحث في الملاحظات: نوع أو حساب أو رقم قيد...', 'Search findings...') + '" style="flex:1;min-width:200px;padding:8px">' +
        '<button type="button" class="btn audit-pdf-all" style="font-weight:800">🖨 ' + T('PDF التقرير كله', 'PDF whole report') + '</button></div></div>';
    }
    h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' +
      card(T('إجمالي الملاحظات', 'Total findings'), notes.length, '#14285a') +
      card(T('عالية', 'High'), S.bySev.high, SEV.high[1]) + card(T('متوسطة', 'Medium'), S.bySev.med, SEV.med[1]) + card(T('منخفضة', 'Low'), S.bySev.low, SEV.low[1]) +
      card(T('مبلغ معرض تقريبي', 'Approx. amount at risk'), fmt(S.exposure), '#d62728') + '</div>';
    h += '<div style="font-size:12px;color:#555">' + T('المبلغ المعرض مجموع مبالغ الملاحظات وقد يتداخل بين الأنواع، فهو مؤشر أولوية مش رقم خسارة.', 'Exposure may overlap between types; it is a priority indicator.') + '</div>';

    if (!onlyType) { const totDr = (D.L || []).reduce((t, l) => t + (l.dr || 0), 0), mat = r2(totDr * 0.01);
      const risk = (S.bySev.high >= 3 || (mat > 0 && S.exposure > mat * 5)) ? ['عالية', '#c2185b'] : (S.bySev.high >= 1 || S.bySev.med >= 5 || (mat > 0 && S.exposure > mat)) ? ['متوسطة', '#ff7f0e'] : ['منخفضة', '#0b6e4f'];
      const recs = [...new Set(S.top.map(n => n.action))].slice(0, 5);
      h += '<div style="border:2px solid ' + risk[1] + ';border-radius:10px;padding:10px 14px;margin:10px 0;line-height:1.9"><b>🧭 ' + T('الرأي التنفيذي للمراجعة', 'Executive Audit opinion') + '</b><br>' +
        T('تقييم المخاطر: ', 'Risk rating: ') + '<b style="color:' + risk[1] + '">' + risk[0] + '</b> · ' +
        T('الأهمية النسبية التقريبية (1% من إجمالي مدين الفترة): ', 'Approx. materiality (1% of period debits): ') + '<b>' + fmt(mat) + '</b> · ' +
        T('المبلغ المعرض ', 'Exposure ') + fmt(S.exposure) + (mat > 0 ? ' (' + (S.exposure / mat).toFixed(1) + '× ' + T('الأهمية النسبية', 'materiality') + ')' : '') + '<br>' +
        (notes.length ? T('الخلاصة: في ' + notes.length + ' ملاحظة، أهمها ' + S.top.map(n => n.title).slice(0, 3).join('، ') + '. ابدأ بالعالية الخطورة قبل اعتماد الفترة.', 'Start with high-severity findings before approving the period.')
          : T('الخلاصة: لا ملاحظات جوهرية في الفحوص الآلية للفترة المحملة.', 'No material findings in automated checks.')) +
        (recs.length ? '<br><b>' + T('توصيات مرتبة بالأولوية:', 'Prioritised recommendations:') + '</b><ol style="margin:4px 0">' + recs.map(r => '<li>' + esc(r) + '</li>').join('') + '</ol>' : '') + '</div>'; }
    if (!onlyType && S.top.length) h += '<h3 style="color:#14285a">' + T('أهم 5 ملاحظات', 'Top 5 findings') + '</h3><ol style="line-height:1.9">' +
      S.top.map(n => '<li><b style="color:' + SEV[n.sev][1] + '">' + esc(n.title) + '</b> · ' + T('رقم القيد: ', 'Entry no.: ') + entryCell(n) + ' — ' + esc(n.detail) + ' · ' + fmt(n.amt) + '<br><span style="font-size:12px;color:#444">' + esc(n.evidence) + ' ← ' + esc(n.action) + '</span></li>').join('') + '</ol>';
    else if (!onlyType) h += '<p style="color:#0b6e4f;font-weight:700">' + T('لا ملاحظات Audit في الفترة المحمّلة. نظيف في الفحوص الآلية، وده مش بديل عن مراجعتك.', 'No Audit findings in loaded period.') + '</p>';
    const groups = {}; notes.forEach(n => (groups[n.type] = groups[n.type] || []).push(n));
    Object.keys(groups).forEach(t => {
      h += '<section class="audit-group" data-type="' + esc(t) + '"><h3 style="color:#14285a;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + esc(t) + ' (' + groups[t].length + ')' +
        '<button type="button" class="btn audit-pdf-type au-noprint" data-type="' + esc(t) + '" style="font-size:12px;padding:3px 12px">🖨 ' + T('PDF البند ده بس', 'PDF this section only') + '</button></h3><div class="audit-scroll"><table class="audit-tbl"><thead><tr><th>' + T('الملاحظة', 'Finding') + '</th><th>' + T('الخطورة', 'Severity') + '</th><th>' + T('رقم القيد', 'Entry no.') + '</th><th>' + T('القيد / الحساب', 'Entry / account') + '</th><th>' + T('المبلغ', 'Amount') + '</th><th>' + T('الدليل', 'Evidence') + '</th><th>' + T('الإجراء المقترح', 'Recommended action') + '</th></tr></thead><tbody>' +
        groups[t].map(n => '<tr class="audit-row" data-type="' + esc(t) + '"><td><b style="color:' + SEV[n.sev][1] + '">' + esc(n.title) + '</b></td><td>' + SEV[n.sev][0] + '</td><td>' + entryCell(n) + '</td><td>' + esc(n.detail) + (n.extra || '') + '</td><td>' + fmt(n.amt) + '</td><td>' + esc(n.evidence) + '</td><td>' + esc(n.action) + '</td></tr>').join('') + '</tbody></table></div></section>';
    });
    h += (onlyType ? '' : manualHtml() + examplesHtml()) + '</div>';
    return h;
  }
  function auditXl(D) {
    if (typeof XLSX === 'undefined') { H().toast(T('Excel غير متاح الآن', 'Excel unavailable')); return; }
    const notes = auditNotes(D), S = summary(notes);
    const rows = [['تقرير Audit — خلاصة الملاحظات'], ['من', D.from, 'إلى', D.to], ['إجمالي', notes.length, 'عالية', S.bySev.high, 'متوسطة', S.bySev.med, 'منخفضة', S.bySev.low, 'مبلغ معرض تقريبي', S.exposure], [],
      ['النوع', 'الملاحظة', 'الخطورة', 'رقم القيد', 'القيد / الحساب', 'المبلغ', 'الدليل', 'الإجراء المقترح']];
    notes.forEach(n => rows.push([n.type, n.title, SEV[n.sev][0], (n.entries || []).join('، ') + ((n.entryRefs || []).some(e => e.year) ? ' (' + [...new Set(n.entryRefs.map(e => e.year).filter(Boolean))].join('، ') + ')' : ''), n.detail + (n.detailText ? ' || ' + n.detailText : ''), n.amt, n.evidence, n.action]));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Audit');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['أمثلة توضيحية — مش من بياناتك (تعليمية بس، مش محسوبة في ملاحظات الشركة)'], ['النوع', 'مثال توضيحي', 'تعمل إيه'], ...EXAMPLES]), 'Examples');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['النطاق', 'رقم القيد', 'الملاحظة', 'التاريخ'], ...manual().map(n => [n.scope === 'entry' ? 'قيد' : 'التقرير كله', n.entry, n.text, n.created])]), 'Manual notes');
    wb.Workbook = { Views: [{ RTL: true }] };
    (window.__xlsave ? window.__xlsave(wb, 'audit-report.xlsx') : XLSX.writeFile(wb, 'audit-report.xlsx'));
  }
  const origView = E.views.notes, origBind = E.binds.notes;
  E.views.notes = function () {
    const D = window.__EXPDATA && window.__EXPDATA();
    if (!D) return origView();
    const entOpts = [...new Map((D.L || []).filter(l => l.no).map(l => [l.reportKey || l.ek || (String(l.date || '').slice(0, 4) + '|' + l.no), l])).values()].slice(0, 2000)
      .map(l => '<option value="' + esc(l.no) + '">' + esc(l.no) + ' · ' + esc(l.date || '') + ' · ' + esc(String(l.ds || l.es || l.acct || '').slice(0, 60)) + '</option>').join('');
    const ctl = '<div class="card" data-noflt="1"><h3>🔎 ' + T('تقرير Audit', 'Audit report') + '</h3>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="au-pdf">🖨 PDF / ' + T('طباعة Audit', 'Print Audit') + '</button><button class="btn" id="au-xl">⬇ Excel Audit</button>' +
      '<input type="search" id="au-q" placeholder="' + T('ابحث في ملاحظات Audit: اكتب النوع أو الحساب...', 'Filter Audit findings...') + '" style="flex:1;min-width:220px;padding:8px"></div>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><select id="au-scope"><option value="report">' + T('ملاحظة على التقرير كله', 'Note on whole report') + '</option><option value="entry">' + T('ملاحظة على قيد', 'Note on an entry') + '</option></select>' +
      '<input id="au-entry" list="au-entries" placeholder="' + T('رقم القيد: اكتب وابحث واختر...', 'Entry no.: type to search...') + '" style="min-width:200px;padding:8px"><datalist id="au-entries">' + entOpts + '</datalist>' +
      '<input id="au-text" placeholder="' + T('اكتب ملاحظتك اليدوية هنا...', 'Write your manual note...') + '" style="flex:1;min-width:240px;padding:8px">' +
      '<button class="btn" id="au-add">➕ ' + T('أضف ملاحظة', 'Add note') + '</button></div>' +
      '<div class="hint">' + T('الملاحظات اليدوية تُحفظ في متصفحك بس وتظهر في تقرير Audit وتصدير Excel وPDF.', 'Manual notes stay in your browser and export with the report.') + '</div></div>';
    return ctl + '<div class="card" id="au-body">' + auditReport(D) + '</div>' + origView();
  };
  E.binds.notes = function () {
    if (origBind) origBind();
    const D = () => window.__EXPDATA && window.__EXPDATA();
    const p = document.getElementById('au-pdf'); if (p) p.onclick = () => { const d = D(); if (!d) return; const r = document.getElementById('printroot'); if (r) { r.innerHTML = auditReport(d); document.body.classList.add('printing'); setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 50); } };
    const x = document.getElementById('au-xl'); if (x) x.onclick = () => { const d = D(); if (d) auditXl(d); };
    const printAu = type => { const d = D(); if (!d) return; const r = document.getElementById('printroot'); if (r) { r.innerHTML = auditReport(d, type || ''); document.body.classList.add('printing'); setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 50); } };
    document.querySelectorAll('.audit-pdf-all').forEach(b => b.onclick = () => printAu(''));
    document.querySelectorAll('.audit-pdf-type').forEach(b => b.onclick = () => printAu(b.dataset.type));
    const applyAu = () => {
      const inp = document.querySelector('.audit-search'), v = inp ? inp.value.trim() : '';
      let vis = 0;
      document.querySelectorAll('#au-body .audit-row').forEach(r => { const show = (!auType || r.dataset.type === auType) && (!v || r.textContent.includes(v)); r.style.display = show ? '' : 'none'; if (show) vis++; });
      document.querySelectorAll('#au-body .audit-group').forEach(g => { g.style.display = [...g.querySelectorAll('.audit-row')].some(r => r.style.display !== 'none') ? '' : 'none'; });
      const vc = document.getElementById('au-visible'); if (vc) vc.textContent = vis;
      document.querySelectorAll('.audit-type-btn').forEach(b => { const on = (b.dataset.type || '') === auType; b.style.background = on ? '#14285a' : '#fff'; b.style.color = on ? '#fff' : '#14285a'; });
    };
    document.querySelectorAll('.audit-type-btn').forEach(b => b.onclick = () => {
      auType = b.dataset.type || ''; applyAu();
      const sec = auType ? [...document.querySelectorAll('#au-body .audit-group')].find(g => g.dataset.type === auType) : document.getElementById('au-nav');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const syncQ = src => { document.querySelectorAll('.audit-search, #au-q').forEach(i => { if (i !== src) i.value = src.value; }); applyAu(); };
    document.querySelectorAll('.audit-search').forEach(i => i.oninput = () => syncQ(i));
    const q = document.getElementById('au-q'); if (q) q.oninput = () => syncQ(q);
    applyAu();
    const add = document.getElementById('au-add'); if (add) add.onclick = () => {
      const n = addManual((document.getElementById('au-scope') || {}).value, (document.getElementById('au-entry') || {}).value, (document.getElementById('au-text') || {}).value);
      if (n) { H().toast(T('اتحفظت ملاحظتك', 'Note saved')); window.__render(); } else H().toast(T('اكتب نص الملاحظة الأول', 'Write the note first'));
    };
    const entIn = document.getElementById('au-entry');
    if (entIn) entIn.oninput = () => { const sc = document.getElementById('au-scope'); if (sc && entIn.value.trim()) sc.value = 'entry'; };
    document.querySelectorAll('.audit-entry-link').forEach(b => b.onclick = () => {
      const d = D(); if (!d) return; const no = b.dataset.entry, ekey = b.dataset.ekey || '', yr = b.dataset.year || '';
      const lines = (d.L || []).filter(l => ekey && !ekey.startsWith('no|')
        ? (l.reportKey || l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('سطر ' + l.row)))) === ekey
        : String(l.no || ('سطر ' + l.row)) === String(no) && (!yr || String(l.date || '').slice(0, 4) === yr));
      let ov = document.getElementById('au-entry-ov'); if (ov) ov.remove();
      ov = document.createElement('div'); ov.id = 'au-entry-ov';
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(10,20,50,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px';
      const dr = lines.reduce((t, l) => t + (l.dr || 0), 0), cr = lines.reduce((t, l) => t + (l.cr || 0), 0);
      ov.innerHTML = '<div style="background:#fff;color:#111;border-radius:12px;max-width:860px;width:100%;max-height:88vh;overflow:auto;padding:16px;font-family:Tahoma,Arial,sans-serif" dir="' + (en() ? 'ltr' : 'rtl') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;color:#14285a">🧾 ' + T('رقم القيد', 'Entry no.') + ': ' + esc(no) + (lines[0] ? ' · ' + esc(lines[0].date || '') : '') + '</h3>' +
        '<button class="btn" id="au-entry-close">✖ ' + T('إغلاق', 'Close') + '</button></div>' +
        (lines.length ? '<table style="width:100%;margin-top:10px"><thead><tr><th>' + T('الحساب', 'Account') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th><th>' + T('مركز التكلفة', 'Cost center') + '</th><th>' + T('البيان', 'Narration') + '</th></tr></thead><tbody>' +
          lines.map(l => '<tr><td>' + esc((l.code ? l.code + ' - ' : '') + (l.acct || '')) + '</td><td>' + fmt(l.dr || 0) + '</td><td>' + fmt(l.cr || 0) + '</td><td>' + esc(l.cc || '-') + '</td><td>' + esc(l.ds || l.es || '-') + '</td></tr>').join('') +
          '</tbody><tfoot><tr><th>' + T('الإجمالي', 'Total') + '</th><th>' + fmt(dr) + '</th><th>' + fmt(cr) + '</th><th colspan="2">' + (Math.abs(dr - cr) < 0.01 ? '✔ ' + T('متوازن', 'Balanced') : '⚠ ' + T('فرق', 'Difference') + ' ' + fmt(Math.abs(dr - cr))) + '</th></tr></tfoot></table>'
          : '<p>' + T('سطور القيد ده مش في الفترة المحملة حاليًا.', 'Entry lines are not in the loaded period.') + '</p>') + '</div>';
      document.body.appendChild(ov);
      const close = () => ov.remove();
      document.getElementById('au-entry-close').onclick = close;
      ov.onclick = e => { if (e.target === ov) close(); };
    });
    document.querySelectorAll('.audit-man-del').forEach(b => b.onclick = () => { saveManual(manual().filter(n => n.id !== b.dataset.id)); window.__render(); });
  };
  window.__AUDIT = { bankRecon: () => { const D = window.__EXPDATA && window.__EXPDATA(); return D ? bankRecon(D) : { found: false }; }, notes: () => { const D = window.__EXPDATA && window.__EXPDATA(); return D ? auditNotes(D) : []; }, summary, examples: EXAMPLES, manual, addManual, html: t => { const D = window.__EXPDATA && window.__EXPDATA(); return D ? auditReport(D, t || '') : ''; } };
})();
