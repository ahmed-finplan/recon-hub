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
    ['عهدة / مقدم / مستحق', 'عهدة بدون تسوية من فترة طويلة، أو تأمين مقدم لم يُحمّل، أو مستحق قديم بدون حركة.', 'اطلب كشف تسوية، وحمّل المقدم على فترته، واعكس أو سدّد المستحق لو لم يعد التزامًا.'],
    ['عميل / مورد متأخر', 'عميل عليه فاتورة عدّت مدة السداد المتفق عليها بدون تحصيل.', 'تابع التحصيل أو السداد، وراجع مخصص ديون مشكوك فيها للعملاء القدام.'],
    ['ضريبة قيمة مضافة', 'فاتورة إيراد ضريبتها أقل من نسبة الضريبة المطبقة على أساسها الخاضع.', 'راجع نسبة الضريبة والفاتورة الضريبية؛ صحح القيد قبل الإقرار.'],
    ['مركز تكلفة / بيان / مرفق ناقص', 'مصروف مشروع بدون مركز تكلفة أو بيان أو مرفق.', 'أضف مركز التكلفة والبيان والمرفق عشان ربحية المشروع والمراجعة تبقى مظبوطة.'],
    ['مبلغ كبير دائري', 'مصروف كبير بمبلغ دائري بالضبط بدون تفصيل.', 'اطلب المستند والتفصيل؛ المبالغ الدائرية الكبيرة محتاجة دليل أقوى.'],
    ['إقفال / افتتاحي مكرر', 'قيد إقفال ورصيد افتتاحي بنفس المبلغ في اليوم اللي بعده.', 'تأكد إن الافتتاحي مش مكرر فوق الإقفال؛ الحركة الحقيقية لازم تنفصل عن الترحيل.'],
    ['عميل مكرر', 'نفس العميل متكون مرتين بأكواد مختلفة تحت نفس الأب، فالرصيد متقسم بينهم.', 'افتح «فين بالظبط» في الملحوظة الحقيقية، شوف قيود كل كود، وادمج المكرر في الأصلي واقفله.'],
    ['دليل الحسابات', 'حساب عميل محطوط تحت مجموعة الموردين، أو نفس الكود مستخدم باسمين مختلفين.', 'انقل الحساب للمجموعة الصحيحة، واعمل قيد تصحيح بالرصيد لو الحساب عليه حركة.'],
    ['رصيد سالب / مبلغ صغير', 'بنك رصيده عكس طبيعته، أو سطور بمبالغ أصغر من دقة العرض.', 'راجع إشارة الرصيد والقيود العكسية، والمبالغ الصغيرة راجع مصدرها وتقريبها.']
  ];
  const MKEY = 'rh_audit_manual_v1'; const coKey = b => { const id = (window.__RHCO && window.__RHCO.active() && window.__RHCO.active().id) || ''; return id ? b + ':' + id : b; };
  let auType = ''; // selected finding type filter ('' = الكل)
  const manual = () => { try { const a = JSON.parse(localStorage.getItem(coKey(MKEY)) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const saveManual = a => { try { localStorage.setItem(coKey(MKEY), JSON.stringify(a)); } catch (e) { } };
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
    if (ds) { const ic = ds.headers.findIndex(h => /^(كود الحساب|code|account code)$/i.test(String(h).trim())), inm = ds.headers.findIndex(h => /^(اسم الحساب|account name)$/i.test(String(h).trim())), ity = ds.headers.findIndex(h => /^(نوع الحساب|type|account_type)$/i.test(String(h).trim()));
      return { src: 'دليل الحسابات المحمّل', hasCoa: true, list: ds.rows.map(r => ({ code: String(r[ic] || '').trim(), name: String(r[inm] || '').trim(), type: ity >= 0 ? String(r[ity] || '').trim() : '' })).filter(a => a.code || a.name).map(a => ({ ...a, bal: r2(bal[a.code] || 0), moves: move[a.code] || 0 })) }; }
    const seen = {}; ((D && D.L) || []).forEach(l => { seen[String(l.code || '') + '|' + l.acct] = { code: String(l.code || ''), name: l.acct, type: l.acctType || '', bal: r2(bal[String(l.code || '')] || 0), moves: move[String(l.code || '')] || 0 }; });
    return { src: 'الحسابات الظاهرة في القيود (لا يوجد ملف دليل حسابات محمّل)', list: Object.values(seen) };
  }
  const GROUP = { '1': 'أصول', '2': 'التزامات', '3': 'حقوق ملكية', '4': 'إيرادات', '5': 'مصروفات', '6': 'مصروفات' };
  function expectedGroup(name, code) {
    const n = String(name || ''), c = String(code || '');
    // Counterparties first: a supplier/client company name may contain سيارات/معدات
    // (e.g. شركة ألفا كار لتأجير السيارات 2211085) — it is a payable/receivable, never an asset.
    if (/^2211|^221/.test(c)) return ['2', 'التزامات — موردون (طرف مقابل، الاسم لا يغير المجموعة)', 'عالية'];
    if (/^1204/.test(c)) return ['1', 'أصول — عملاء (طرف مقابل، الاسم لا يغير المجموعة)', 'عالية'];
    // Operating-expense context beats asset nouns: maintenance, rental, licences, fuel...
    if (/صيانة|إصلاح|اصلاح|تأجير|ايجار|إيجار|تجديد\s*(رخص|استمار)|رخص|لوحات|محروقات|وقود|تأمين|maintenance|repair|rental|licen[cs]e/i.test(n)) return ['5', 'مصروفات تشغيلية (صيانة/تأجير/رخص ليست أصلًا)', 'عالية'];
    if (/جاري\s+(الشريك|الشركاء)|رأس\s*المال|راس\s*المال|أرباح\s+(مبقاة|محتجزة|مرحلة)|احتياطي|capital|retained/i.test(n)) return ['3', 'حقوق ملكية (جاري الشريك ممكن 33/34 أو 1212)', 'عالية'];
    if (/عملاء|عميل|ذمم مدينة|مدينون|receivable|customer/i.test(n) && !/مورد/.test(n)) return ['1', 'أصول — عملاء', 'عالية'];
    if (/مورد|supplier|vendor/i.test(n)) return ['2', 'التزامات — موردون', 'عالية'];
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
    const parentKey = code => { const c = String(code || ''), ap = actualParent(c); if (ap) return ap;
      if (/^12041/.test(c)) return '12041'; if (/^1204/.test(c)) return '1204';
      if (/^2211/.test(c)) return '2211'; if (/^1212/.test(c)) return '1212';
      const imp = implicitParent(c); return imp ? imp.split(' ')[0] : (c.length >= 2 ? c.slice(0, 1) : c); };
    const parentLab = code => { const ap = actualParent(code);
      return ap ? ap + ' ' + (nameByCode[ap] || '') + T(' (أب فعلي من الدليل)', ' (actual parent from chart)')
        : (implicitParent(code) || (parentKey(code) + ' ' + (GROUP[String(code)[0]] || ''))) + T(' (أب ضمني من الكود، لا سطر أب في الدليل)', ' (implicit parent from code)'); };
    Object.values(names).forEach(group => {
      const byCode = {}; group.forEach(a => { if (a.code && !byCode[a.code]) byCode[a.code] = a; });
      const allAccts = Object.values(byCode); if (allAccts.length < 2) return;
      const byParent = {}; allAccts.forEach(a => (byParent[parentKey(a.code)] = byParent[parentKey(a.code)] || []).push(a));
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
      const exp = natureKnown ? null : expectedGroup(a.name, a.code), first = String(a.code || '')[0];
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
      if (hasCoa && a.code.length >= 4 && ![...codeSet].some(c => c !== a.code && a.code.startsWith(c))) {
        const par = implicitParent(a.code);
        if (par && /^[1-6]\d+$/.test(a.code)) implicit.push({ a, par }); else orphans.push(a);
      }
      if (hasCoa && a.moves > 0 && list.some(b => b.code !== a.code && b.code.startsWith(a.code)))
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
    // duplicates: identical whole entries on same date (recurring monthly amounts on other dates are NOT flagged)
    const sig = es => es.map(l => [l.code, Math.round((l.dr || 0) * 100), Math.round((l.cr || 0) * 100), String(l.cc || '').trim()].join(':')).sort().join(','); // cost center is part of identity: same amounts on different projects are not duplicates
    const sigG = {}; Object.keys(byEnt).forEach(k => { const es = byEnt[k]; const key = es[0].date + '|' + sig(es); (sigG[key] = sigG[key] || []).push(es); });
    const dupSmall = [];
    Object.values(sigG).filter(g => g.length > 1).forEach(g => {
      const amt = g[0].reduce((t, l) => t + (l.dr || 0), 0), srcs = [...new Set(g.flatMap(es => es.map(l => l.src)).filter(Boolean))];
      const sameSrc = srcs.length === 1 && g.every(es => es.some(l => l.src === srcs[0]));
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
    try { (window.__DEPCHK(D).items || []).forEach(x => push('أصل / إهلاك', x.lvl === 'bad' ? 'high' : 'med', x.t, x.d, x.a, x.n, T('راجع الأصل وقيد الإهلاك المقترح في قسم الإهلاك.', 'Review asset and proposed depreciation entry.'))); } catch (e) { }
    // partner debit balances + unclassified جاري (whole word only; التجارية never matches)
    Object.values(D.partners || {}).forEach(p => { if (p.close < -1000) push('جاري شريك', 'med', T('جاري شريك رصيده مدين', 'Partner current account debit balance'),
      p.code + ' - ' + p.name, p.close, T('الشريك مدين للشركة بـ' + fmt(-p.close) + ' (رأس مال غير مسدد أو سحوبات فوق إيداعاته)', 'Partner owes the company'),
      T('اتفق على سداد أو إعادة تصنيف موثقة.', 'Agree repayment or documented reclassification.')); });
    const jari = {}; L.forEach(l => { if (/(^|[\s\-:()\/])(ال)?جاري(?=$|[\s\-:()\/])/.test(l.acct || '') && !/شريك|شركاء/.test(l.acct || '') && !/^(2211|12041|1204|221)/.test(String(l.code || ''))) jari[l.code + ' - ' + l.acct] = 1; });
    Object.keys(jari).forEach(k => push('جاري شريك', 'low', T('حساب فيه «جاري» ولم يُصنف شريكًا', 'Jari account not classified as partner'), k, 0,
      T('كلمة جاري كاملة بدون شريك', 'Whole word jari without partner'), T('راجع دليل الحسابات: هل هو جاري شريك فعلًا؟', 'Check chart of accounts.')));
    // custody / prepaid / accrued / overdue from follow-up engine
    try { const F = window.__FU && window.__FU.data(); if (F) {
      const fuG = {}; (F.rows || []).filter(x => x.bad).forEach(x => (fuG[x.type] = fuG[x.type] || []).push(x));
      Object.keys(fuG).forEach(t => { const g = fuG[t].slice().sort((a, b) => Math.abs(b.bal) - Math.abs(a.bal));
        push(t, 'med', t + ': ' + g.length + T(' حساب يحتاج متابعة', ' accounts to follow up'),
          g.slice(0, 5).map(x => x.acct + ' (' + fmt(Math.abs(x.bal)) + ')').join('، ') + (g.length > 5 ? ' +' + (g.length - 5) : ''),
          g.reduce((a, x) => a + Math.abs(x.bal), 0), g[0].nt, T('سوِّ العهدة / حمّل المقدم / راجع المستحق، الأكبر أولًا.', 'Settle largest first.')); });
      [['مورد متأخر', F.sup, T('جدول السداد أو اتفق مع المورد، الأكبر أولًا.', 'Schedule payment, largest first.')],
       ['عميل متأخر', F.cli, T('تابع التحصيل وراجع المخصص، الأكبر أولًا.', 'Chase collection, largest first.')]].forEach(([t, arr, act]) => {
        const g = (arr || []).filter(x => x.odA > 0.005).sort((a, b) => b.odA - a.odA); if (!g.length) return;
        push(t, 'med', t + ': ' + g.length + T(' حساب', ' accounts'),
          g.slice(0, 5).map(x => x.k + ' (' + fmt(x.odA) + ')').join('، ') + (g.length > 5 ? ' +' + (g.length - 5) : ''),
          g.reduce((a, x) => a + x.odA, 0), g[0].nt, act); });
    } } catch (e) { }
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
    try { chartNotes(D, push); } catch (e) { }
    // every note shows entry number(s): fill from composing lines of the account code in detail
    out.forEach(n => { if (n.entryRefs && n.entryRefs.length) return;
      const codeSet = new Set(L.map(l => String(l.code || '')));
      const codes = [...String(n.detail || '').matchAll(/\b\d{3,}\b/g)].map(m => m[0]).filter(c => codeSet.has(c));
      const lines = L.filter(l => codes.includes(String(l.code || ''))).sort((a, b) => Math.abs(net(b)) - Math.abs(net(a)));
      n.entryRefs = lines.slice(0, 8).map(l => ({ no: String(l.no || ('سطر ' + l.row)), date: l.date || '', year: String(l.date || '').slice(0, 4), key: l.reportKey || l.ek || (String(l.date || '').slice(0, 4) + '|' + (l.no || ('سطر ' + l.row))) })); n.entries = n.entryRefs.map(e => e.no); });
    out.sort((a, b) => SEV[b.sev][2] - SEV[a.sev][2] || b.amt - a.amt);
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
  window.__AUDIT = { notes: () => { const D = window.__EXPDATA && window.__EXPDATA(); return D ? auditNotes(D) : []; }, summary, examples: EXAMPLES, manual, addManual, html: t => { const D = window.__EXPDATA && window.__EXPDATA(); return D ? auditReport(D, t || '') : ''; } };
})();
