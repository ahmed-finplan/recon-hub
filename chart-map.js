/* chart-map.js - universal chart-of-accounts onboarding layer.
   Any program, any chart: detect program/format, classify by saved map > explicit
   account nature/type > strong name > program code scheme, with confidence+reason
   per account. Ambiguous accounts go to review (AI may SUGGEST, never apply);
   approved mapping is saved per company; balance/completeness gate runs before
   reports with a clear warning instead of a silently wrong figure.
   Pure logic works in browser (window.ChartMap) and node (module.exports). */
(function (root) {
  'use strict';
  const S = v => v === null || v === undefined ? '' : String(v).trim();
  const norm = s => S(s).toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\s-]+/g, '_');
  const CATS = ['الأصول الثابتة', 'الأصول المتداولة', 'أصول أخرى/غير مصنفة', 'الخصوم طويلة الأجل', 'الخصوم المتداولة', 'خصوم أخرى/غير مصنفة', 'حقوق الملكية', 'إيرادات المبيعات', 'إيرادات أخرى', 'إيرادات أخرى/غير مصنفة', 'تكلفة المبيعات', 'مصروفات إدارية وعمومية', 'مصروفات الإهلاك', 'مصروفات أخرى', 'مصروفات تشغيلية', 'مصروفات بيعية وتسويقية', 'مصروفات أخرى/غير مصنفة'];
  const L1_OF = { 'الأصول الثابتة': 'الأصول', 'الأصول المتداولة': 'الأصول', 'أصول أخرى/غير مصنفة': 'الأصول', 'الخصوم طويلة الأجل': 'الخصوم', 'الخصوم المتداولة': 'الخصوم', 'خصوم أخرى/غير مصنفة': 'الخصوم', 'حقوق الملكية': 'حقوق الملكية', 'إيرادات المبيعات': 'الإيرادات', 'إيرادات أخرى': 'الإيرادات', 'إيرادات أخرى/غير مصنفة': 'الإيرادات', 'تكلفة المبيعات': 'المصروفات', 'مصروفات إدارية وعمومية': 'المصروفات', 'مصروفات الإهلاك': 'المصروفات', 'مصروفات أخرى': 'المصروفات', 'مصروفات تشغيلية': 'المصروفات', 'مصروفات بيعية وتسويقية': 'المصروفات', 'مصروفات أخرى/غير مصنفة': 'المصروفات' };
  const PROGRAMS = { daftra: 'دفترة', odoo: 'Odoo', qoyod: 'قيود', wafeq: 'وافق', zoho: 'Zoho Books', quickbooks: 'QuickBooks', xero: 'Xero', sap: 'SAP', crm: 'CRM / نظام علاقات عملاء', generic: 'أي برنامج آخر / ملف عام' };

  // ---- explicit account nature/type across programs (beats any code scheme) ----
  const TYPE_MAP = [
    [/^(asset_cash|bank_and_cash|bank|cash|asset_receivable|accounts_receivable|receivable|asset_current|current_assets?|other_current_assets?|asset_prepayments|prepayments?|inventory|stock|vat_input|input_vat)$/, 'الأصول المتداولة'],
    [/^(asset_fixed|fixed_assets?|asset_non_current|non_current_assets?|other_non_current_assets?|property_plant|intangible|goodwill)$/, 'الأصول الثابتة'],
    [/^(liability_current|current_liabilities|other_current_liabilities|liability_payable|accounts_payable|payable|liability_credit_card|credit_card|vat_output|output_vat)$/, 'الخصوم المتداولة'],
    [/^(liability_non_current|non_current_liabilities|other_non_current_liabilities|long_term_liabilities|long_term_debt)$/, 'الخصوم طويلة الأجل'],
    [/^(equity|equity_unaffected|current_year_earnings|retained_earnings|capital|drawings|owner_equity)$/, 'حقوق الملكية'],
    [/^(income|revenue|sales|operating_revenue)$/, 'إيرادات المبيعات'],
    [/^(income_other|other_income|non_operating_income)$/, 'إيرادات أخرى'],
    [/^(expense_direct_cost|cost_of_revenue|cost_of_goods_sold|cogs|direct_costs?)$/, 'تكلفة المبيعات'],
    [/^(expense_depreciation|depreciation|amortisation|amortization)$/, 'مصروفات الإهلاك'],
    [/^(expense|expenses|operating_expense|overhead)$/, 'مصروفات إدارية وعمومية'],
    // Xero type codes
    [/^(bank|currliab|current|prepayment|inventory)$/, null], // resolved below (currliab is liability)
  ];
  function typeCat(type, name) {
    const t = norm(type), n = S(name);
    if (!t || t === 'off_balance' || /^(مدين|دائن|رئيسي|فرعي|debit|credit|main|sub|posting|header|group)$/.test(t)) return null; // off-balance: review, never in BS/IS by guess // Daftra nature: not a class
    if (t === 'currliab' || t === 'liability') return 'الخصوم المتداولة';
    if (t === 'termlia' || t === 'noncurrliab') return 'الخصوم طويلة الأجل';
    if (t === 'fixed' || t === 'noncurrent') return 'الأصول الثابتة';
    if (t === 'equity') return 'حقوق الملكية';
    if (t === 'revenue') return 'إيرادات المبيعات';
    if (t === 'otherincome') return 'إيرادات أخرى';
    if (t === 'directcosts') return 'تكلفة المبيعات';
    if (t === 'overheads' || t === 'expense') return 'مصروفات إدارية وعمومية';
    for (const [re, cat] of TYPE_MAP) if (cat && re.test(t)) {
      if (cat === 'مصروفات إدارية وعمومية' && /commission|advertising|marketing|تسويق|عمولات تطبيقات/i.test(n)) return 'مصروفات بيعية وتسويقية';
      if (cat === 'مصروفات إدارية وعمومية' && /raw material|consumables|goods for resale|مواد خام/i.test(n)) return 'تكلفة المبيعات';
      return cat;
    }
    // free-text type labels (QuickBooks/Zoho/Wafeq Arabic+English)
    const tt = S(type);
    if (/أصول متداولة|current assets/i.test(tt)) return 'الأصول المتداولة';
    if (/أصول ثابتة|fixed assets|non.?current assets/i.test(tt)) return 'الأصول الثابتة';
    if (/خصوم متداولة|التزامات متداولة|current liabilities/i.test(tt)) return 'الخصوم المتداولة';
    if (/خصوم طويلة|التزامات طويلة|long.?term liabilities/i.test(tt)) return 'الخصوم طويلة الأجل';
    if (/حقوق الملكية|equity/i.test(tt)) return 'حقوق الملكية';
    if (/تكلفة المبيعات|cost of goods/i.test(tt)) return 'تكلفة المبيعات';
    if (/^إيرادات?$|^income$|^revenue$/i.test(tt)) return 'إيرادات المبيعات';
    if (/^مصروفات?$|^expenses?$/i.test(tt)) return 'مصروفات إدارية وعمومية';
    return null;
  }

  // ---- strong name signals (substance beats a foreign code scheme) ----
  const NAME_RULES = [
    ['تكلفة المبيعات', /cost of (goods|sales|revenue)|cogs|تكلفة (المبيعات|البضاعة|البضائع|المبيع)/i, 0.92],
    ['مصروفات الإهلاك', /^(?!.*(مجمع|accumulated)).*(مصروف|مصاريف)?\s*(إهلاك|اهلاك|استهلاك)|depreciation expense/i, 0.9],
    ['الأصول الثابتة', /مجمع\s*(ال)?(إهلاك|اهلاك)|accumulated depreciation/i, 0.95],
    ['حقوق الملكية', /رأس المال|أرباح مرحلة|أرباح مبقاة|احتياطي|جاري الشريك|retained earnings|share capital|owner'?s equity/i, 0.92],
    ['إيرادات أخرى', /إيرادات أخرى|other income/i, 0.9], // z58: 4201 high-confidence other income; gross substance in acct.js
    ['إيرادات المبيعات', /^(إيرادات?|مبيعات)(\s|$)|sales revenue|service revenue/i, 0.85],
    ['الأصول المتداولة', /ضريبة.*(مدخلات|مستردة|مدينة)|مدخلات.*ضريبة|input vat|vat (receivable|recoverable)/i, 0.92],
    ['الخصوم المتداولة', /ضريبة.*(مخرجات|مستحقة|دائنة)|مخرجات.*ضريبة|output vat|vat payable/i, 0.92],
    ['الأصول المتداولة', /^(عميل|عملاء|مخزون|بضاعة)$/i, 0.9],
    ['الخصوم المتداولة', /^(مورد|موردون|دائنون)$/i, 0.9],
    ['مصروفات إدارية وعمومية', /^(إيجار|ايجار|رواتب|أجور|اجور)$/i, 0.88],
    ['مصروفات بيعية وتسويقية', /^(تسويق|دعاية وإعلان|إعلان)$/i, 0.88],
    ['الأصول المتداولة', /^(cash|bank|petty cash|accounts receivable|trade receivables?|inventory|stock|prepaid.*|النقدية|الصندوق|البنك|عملاء|مدينون|مخزون|مصروفات مدفوعة مقدمًا)$/i, 0.9],
    ['الخصوم المتداولة', /^(accounts payable|trade payables?|accrued.*|موردون|دائنون|مصروفات مستحقة)$/i, 0.9],
    ['الأصول الثابتة', /^(equipment|furniture|vehicles?|buildings?|land|معدات|أثاث|سيارات|مباني|أراضي)$/i, 0.9],
    ['الأصول الثابتة', /(معدات|أثاث|اثاث|سيارات|مركبات|آلات|مباني|أراضي|اراضي)/i, 0.9], // z58: 1501 معدات under prefix 15 -> PPE high-confidence
  ];
  function nameCat(name) { const n = S(name); if (/مصروف|إيجار|ايجار|صيانة/.test(n) && !/مجمع|متراكم|إهلاك|اهلاك/.test(n) && !/^(إيجار|ايجار)$/.test(n)) return null; for (const [cat, re, conf] of NAME_RULES) if (re.test(n)) return { cat, conf }; return null; }

  // ---- program code schemes (only when nature+name do not decide) ----
  function codeCat(code, program, name) {
    const c = S(code).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632));
    if (!/^\d/.test(c)) return null;
    const d1 = c[0], d2 = c.slice(0, 2);
    if (program === 'odoo') { // Odoo default: 4 cost/other income, 5 income, 6 expenses/equity — low trust without nature
      if (d1 === '1') return { cat: 'أصول أخرى/غير مصنفة', conf: 0.55 };
      if (d1 === '2') return { cat: 'خصوم أخرى/غير مصنفة', conf: 0.55 };
      if (d1 === '4') return { cat: 'تكلفة المبيعات', conf: 0.5 };
      if (d1 === '5') return { cat: 'إيرادات المبيعات', conf: 0.55 };
      if (d1 === '6') return { cat: 'مصروفات أخرى/غير مصنفة', conf: 0.45 };
      return null;
    }
    if (program === 'qoyod') { // Qoyod chart differs from Daftra: 1 assets, 2 liabilities, 3 equity, 4 revenue, 5 expenses
      const nm = S(name);
      if (d1 === '1') return { cat: /أثاث|معدات|سيارات|مباني|أراضي|مجمع/.test(nm) ? 'الأصول الثابتة' : 'الأصول المتداولة', conf: 0.82 };
      if (d1 === '2') return { cat: /طويل|قرض.*طويل/.test(nm) ? 'الخصوم طويلة الأجل' : 'الخصوم المتداولة', conf: 0.82 };
      if (d1 === '3') return { cat: 'حقوق الملكية', conf: 0.85 };
      if (d1 === '4') return { cat: /أخرى|فوائد|خصم مكتسب/.test(nm) ? 'إيرادات أخرى' : 'إيرادات المبيعات', conf: 0.82 };
      if (d1 === '5') return { cat: /تكلفة/.test(nm) ? 'تكلفة المبيعات' : /إهلاك|اهلاك/.test(nm) ? 'مصروفات الإهلاك' : /تسويق|بيع/.test(nm) ? 'مصروفات بيعية وتسويقية' : 'مصروفات إدارية وعمومية', conf: 0.82 };
      return null;
    }
    if (program === 'sap') return null; // SAP GL ranges are company-defined: never guess from code
    // Daftra / Qoyod / Wafeq / Zoho-SA / generic Saudi scheme
    const known = { 11: 'الأصول الثابتة', 12: 'الأصول المتداولة', 21: 'الخصوم المتداولة', 22: 'الخصوم طويلة الأجل', 41: 'إيرادات المبيعات', 42: 'إيرادات أخرى', 51: 'تكلفة المبيعات', 52: 'مصروفات إدارية وعمومية', 53: 'مصروفات الإهلاك', 54: 'مصروفات أخرى', 55: 'مصروفات تشغيلية', 56: 'مصروفات بيعية وتسويقية' }[d2];
    if (known) return { cat: known, conf: program === 'generic' ? 0.7 : 0.85 };
    if (d1 === '1') return { cat: 'أصول أخرى/غير مصنفة', conf: 0.6 };
    if (d1 === '2') return { cat: 'خصوم أخرى/غير مصنفة', conf: 0.6 };
    if (d1 === '3') return { cat: 'حقوق الملكية', conf: 0.8 };
    if (d1 === '4') return { cat: 'إيرادات أخرى/غير مصنفة', conf: 0.6 };
    if (/^[5-9]/.test(d1)) return { cat: 'مصروفات أخرى/غير مصنفة', conf: 0.6 };
    return null;
  }

  // ---- detect program + format from headers/rows/filename (evidence, not a guess) ----
  function detectProgram(input) {
    input = input || {};
    const headers = (input.headers || []).map(S), rows = input.rows || [], fname = S(input.fname).toLowerCase();
    const H = headers.join('|'), sample = rows.slice(0, 30).map(r => Object.values(r || {}).map(S).join('|')).join('||');
    const ev = [];
    const hit = (prog, conf, why) => { ev.push(why); return { program: prog, programAr: PROGRAMS[prog], confidence: conf, evidence: ev }; };
    if (/account_type|move_type|analytic_distribution|partner_id|account\.move|account\.account/i.test(H + sample + fname)) return hit('odoo', 0.97, 'أعمدة Odoo (account_type/move_type)');
    if (/(^|\|)(code|account code)(\||$)/i.test(H) && /account name/i.test(H) && /(^|\|)(type|account_type)(\||$)/i.test(H) && /cost of revenue|current assets|current liabilities|bank and cash/i.test(sample)) return hit('odoo', 0.95, 'دليل Odoo: Code/Account Name/Type بقيم طبيعة Odoo');
    if (/journalaccount|daftra|دفترة/i.test(H + fname)) return hit('daftra', 0.97, 'بصمة دفترة (JournalAccount)');
    if (/كود الحساب/.test(H) && /مستوى الحساب/.test(H) && /مركز التكلفة/.test(H)) return hit('daftra', 0.85, 'دليل عربي بمستوى ومركز تكلفة (دفترة غالبًا)');
    if (/qoyod|قيود/i.test(fname) || /رقم القيد/.test(H) && /الحساب/.test(H) && /qoyod/i.test(sample)) return hit('qoyod', 0.9, 'بصمة قيود');
    if (/wafeq|وافق/i.test(H + fname)) return hit('wafeq', 0.95, 'بصمة وافق');
    if (/zoho/i.test(H + fname + sample)) return hit('zoho', 0.95, 'بصمة Zoho');
    if (/quickbooks|intuit/i.test(H + fname) || /accounts receivable \(a\/r\)|accounts payable \(a\/p\)/i.test(sample)) return hit('quickbooks', 0.9, 'بصمة QuickBooks');
    if (/xero/i.test(H + fname) || /\b(CURRLIAB|DIRECTCOSTS|OTHERINCOME)\b/.test(sample)) return hit('xero', 0.92, 'بصمة Xero');
    if (/\bSAP\b|g\/l account|company code/i.test(H + fname)) return hit('sap', 0.9, 'بصمة SAP');
    if (input.progHint && PROGRAMS[input.progHint]) return hit(input.progHint, 0.8, 'برنامج الشركة المختار في الإعدادات');
    return hit('generic', 0.4, 'لا بصمة برنامج واضحة: تصنيف بالطبيعة والاسم ثم الكود العام');
  }

  const keyOf = a => S(a.code) || S(a.name);
  function classify(a, opts) {
    opts = opts || {}; const saved = opts.savedMap || {};
    const k = keyOf(a);
    const sv = saved[k + '|' + S(a.name)] || (opts.ambiguousCode ? null : saved[k]) || saved[S(a.name)]; const svCat = typeof sv === 'string' ? sv : (sv && sv.cat);
    if (svCat && CATS.includes(svCat)) return { cat: svCat, l1: L1_OF[svCat], targetCode: (sv && sv.targetCode) || '', confidence: 1, src: 'saved', reason: 'ربط معتمد محفوظ لهذه الشركة', needsReview: false };
    const tc = typeCat(a.type, a.name);
    if (tc) return { cat: tc, l1: L1_OF[tc], confidence: 0.97, src: 'type', reason: 'طبيعة الحساب من الدليل: ' + S(a.type), needsReview: false };
    const nc = nameCat(a.name), cc = codeCat(a.code, opts.program || 'generic', a.name);
    if (nc && cc && nc.cat === cc.cat) return { cat: nc.cat, l1: L1_OF[nc.cat], confidence: 0.92, src: 'name+code', reason: 'الاسم والكود متفقان: ' + S(a.name) + ' / ' + S(a.code), needsReview: false };
    if (nc && (!cc || L1_OF[nc.cat] !== L1_OF[cc.cat] || nc.conf >= 0.9)) return { cat: nc.cat, l1: L1_OF[nc.cat], confidence: nc.conf, src: 'name', reason: 'جوهر الاسم: ' + S(a.name), needsReview: nc.conf < 0.85 };
    if (cc) return { cat: cc.cat, l1: L1_OF[cc.cat], confidence: cc.conf, src: 'code', reason: 'مخطط أكواد ' + (PROGRAMS[opts.program] || 'البرنامج') + ': ' + S(a.code), needsReview: cc.conf < 0.75 || /غير مصنفة/.test(cc.cat) };
    if (nc) return { cat: nc.cat, l1: L1_OF[nc.cat], confidence: nc.conf, src: 'name', reason: 'جوهر الاسم: ' + S(a.name), needsReview: true };
    return { cat: null, l1: null, confidence: 0, src: 'none', reason: 'لا طبيعة ولا اسم واضح ولا مخطط كود معروف', needsReview: true };
  }

  // accounts: [{code,name,type,debit,credit}] -> mapping + gate
  function buildMapping(accounts, opts) {
    opts = opts || {};
    const det = opts.detection || detectProgram(opts);
    const codeN = {}; (accounts || []).forEach(a => { const c0 = S(a.code); if (c0) codeN[c0] = (codeN[c0] || 0) + 1; }); const rows = (accounts || []).map(a => {
      const c = classify(a, { program: det.program, savedMap: opts.savedMap, ambiguousCode: codeN[S(a.code)] > 1 });
      const debit = +a.debit || 0, credit = +a.credit || 0;
      return { code: S(a.code), name: S(a.name), type: S(a.type), debit, credit, net: debit - credit, cat: c.cat, l1: c.l1, targetCode: c.targetCode || suggestTargetCode(c.cat, a.code), confidence: c.confidence, src: c.src, reason: c.reason, status: !c.cat ? 'unclassified' : c.needsReview ? 'review' : 'auto' };
    });
    const totD = rows.reduce((s, r) => s + r.debit, 0), totC = rows.reduce((s, r) => s + r.credit, 0);
    const uncl = rows.filter(r => r.status === 'unclassified'), review = rows.filter(r => r.status === 'review');
    const unclAmt = uncl.reduce((s, r) => s + Math.abs(r.net), 0), reviewAmt = review.reduce((s, r) => s + Math.abs(r.net), 0);
    const totalAmt = rows.reduce((s, r) => s + Math.abs(r.net), 0);
    const gate = gateCheck({ debit: totD, credit: totC, unclassified: uncl, unclassifiedAmt: unclAmt, review, reviewAmt, totalAmt });
    const contra = rows.filter(r => /مجمع\s*(ال)?(إهلاك|اهلاك)|accumulated depreciation/i.test(r.name) && r.net < 0).reduce((s, r) => s - r.net, 0); // z58 contra-asset credit
    return { detection: det, rows, totals: { debit: totD, credit: totC, diff: totD - totC, contra, debitNet: totD - contra, creditNet: totC - contra }, counts: { all: rows.length, auto: rows.filter(r => r.status === 'auto').length, review: review.length, unclassified: uncl.length }, completeness: totalAmt ? Math.round((1 - unclAmt / totalAmt) * 1000) / 10 : 100, gate };
  }
  function gateCheck(g) {
    // STRICT acceptance gate: a wrong report must not be approved/exported silently.
    const warnings = [], blockers = [];
    if (Math.abs(g.debit - g.credit) > 0.01) blockers.push('الميزان غير متوازن: مدين ' + g.debit.toFixed(2) + ' ≠ دائن ' + g.credit.toFixed(2) + ' (فرق ' + (g.debit - g.credit).toFixed(2) + '). التصدير والاعتماد موقوفان قبل معرفة سبب الفرق.');
    if (g.unclassified && g.unclassified.length) blockers.push(g.unclassified.length + ' حساب غير مصنف بمبلغ ' + Math.round(g.unclassifiedAmt) + ': ' + g.unclassified.slice(0, 6).map(r => (r.code + ' ' + r.name).trim()).join('، ') + '. صنّفه (يدويًا أو باقتراح AI ثم اعتمادك) قبل اعتماد التقارير أو تصديرها.');
    const material = Math.max(1000, (g.totalAmt || 0) * 0.005);
    if (g.review && g.review.length && g.reviewAmt > material) blockers.push(g.review.length + ' حساب بثقة منخفضة بمبلغ مؤثر ' + Math.round(g.reviewAmt) + ' يحتاج مراجعة واعتماد قبل التقارير.');
    else if (g.review && g.review.length) warnings.push(g.review.length + ' حساب بثقة منخفضة يحتاج مراجعة قبل الاعتماد (مبلغ ' + Math.round(g.reviewAmt) + ').');
    return { ok: !blockers.length, blockers, warnings };
  }
  // Full AI error review (suggest-only): gate failures + ambiguous + abnormal signs.
  function aiReviewPrompt(mapping) {
    const amb = mapping.rows.filter(r => r.status !== 'auto').slice(0, 60);
    return 'أنت مراجع محاسبي سعودي صارم. راجع تهيئة دليل برنامج ' + mapping.detection.programAr + ' قبل اعتماد التقارير. ' +
      'مدين ' + mapping.totals.debit + ' دائن ' + mapping.totals.credit + ' فرق ' + mapping.totals.diff + '. عوائق البوابة: ' + (mapping.gate.blockers.join(' | ') || 'لا عوائق') + '.\n' +
      'صنّف الغامض فقط إلى تصنيف واحد من: ' + CATS.join('، ') + '. لا تخترع حسابات ولا أرقامًا، ولو الفرق سببه بيانات ناقصة قل ذلك في why.\n' +
      'أعد JSON فقط {"action":"chart_map","suggestions":[{"code":"...","name":"...","cat":"...","why":"سبب قصير"}]}.\n' +
      amb.map(r => '- كود ' + (r.code || 'بدون') + ' | اسم ' + r.name + ' | طبيعة ' + (r.type || 'غير مذكورة') + ' | صافي ' + r.net + ' | حالة ' + r.status).join('\n');
  }

  // ---- AI suggestion for ambiguous only: prompt + strict parse, never auto-apply ----
  function aiPrompt(mapping) {
    const amb = mapping.rows.filter(r => r.status !== 'auto').slice(0, 60);
    return 'أنت محاسب سعودي. صنّف الحسابات الغامضة التالية من دليل برنامج ' + mapping.detection.programAr + ' إلى تصنيف واحد فقط من القائمة: ' + CATS.join('، ') + '.\n' +
      'أعد JSON فقط بالشكل {"action":"chart_map","suggestions":[{"code":"...","name":"...","cat":"...","why":"سبب قصير"}]} ولا تخترع حسابات ولا تصنيفات خارج القائمة.\n' +
      amb.map(r => '- كود ' + (r.code || 'بدون') + ' | اسم ' + r.name + ' | طبيعة ' + (r.type || 'غير مذكورة') + ' | صافي ' + r.net).join('\n');
  }
  function parseAiSuggestions(res, mapping) {
    const list = res && Array.isArray(res.suggestions) ? res.suggestions : [];
    const byKey = {}; mapping.rows.forEach(r => { byKey[keyOf(r)] = r; byKey[r.name] = r; });
    return list.filter(s => s && CATS.includes(s.cat) && (byKey[S(s.code)] || byKey[S(s.name)])).map(s => {
      const r = byKey[S(s.code)] || byKey[S(s.name)];
      return { code: r.code, name: r.name, cat: s.cat, why: S(s.why).slice(0, 160), status: 'ai-suggested', needsApproval: true };
    });
  }
  // approvals: {key: cat} chosen by Ahmed in review -> saved map (only valid cats)
  function approvedMap(approvals) { const out = {}; Object.keys(approvals || {}).forEach(k => { const v = approvals[k]; const cat = typeof v === 'string' ? v : (v && v.cat); if (CATS.includes(cat)) out[k] = (v && v.targetCode) ? { cat, targetCode: S(v.targetCode) } : cat; }); return out; }
  // ---- wizard: read the source program chart, propose code mapping Ahmed can edit, preview, approve ----
  const TARGET_PREFIX = { 'الأصول الثابتة': '11', 'الأصول المتداولة': '12', 'أصول أخرى/غير مصنفة': '12', 'الخصوم المتداولة': '21', 'الخصوم طويلة الأجل': '22', 'خصوم أخرى/غير مصنفة': '21', 'حقوق الملكية': '31', 'إيرادات المبيعات': '41', 'إيرادات أخرى': '42', 'إيرادات أخرى/غير مصنفة': '42', 'تكلفة المبيعات': '51', 'مصروفات إدارية وعمومية': '52', 'مصروفات الإهلاك': '53', 'مصروفات أخرى': '54', 'مصروفات تشغيلية': '55', 'مصروفات بيعية وتسويقية': '56', 'مصروفات أخرى/غير مصنفة': '54' };
  function suggestTargetCode(cat, code) { const pre = TARGET_PREFIX[cat]; if (!pre) return ''; const c = S(code); return c.startsWith(pre) ? c : pre + (c.replace(/^\d{1,2}/, '') || '0001'); }
  function previewTotals(rows) { const by = {}; (rows || []).forEach(r => { const k = r.cat || 'غير مصنف'; const o = by[k] || (by[k] = { cat: k, n: 0, debit: 0, credit: 0, net: 0 }); o.n++; o.debit += +r.debit || 0; o.credit += +r.credit || 0; o.net += (+r.debit || 0) - (+r.credit || 0); }); return Object.values(by).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)); }
  function buildWizard(accounts, opts) {
    const m = buildMapping(accounts, opts);
    return { steps: [
      { n: 1, title: 'قراءة دليل البرنامج', detail: m.detection.programAr + ' — ' + m.counts.all + ' حساب (ثقة التعرف ' + Math.round(m.detection.confidence * 100) + '%: ' + m.detection.evidence.join('، ') + ')' },
      { n: 2, title: 'ربط الأكواد والتصنيف', detail: 'تلقائي ' + m.counts.auto + '، مراجعة ' + m.counts.review + '، غير مصنف ' + m.counts.unclassified + ' — عدّل التصنيف والكود المستهدف زي ما عايز' },
      { n: 3, title: 'معاينة الأثر', detail: 'إجماليات كل تصنيف قبل الاعتماد، ومدين = دائن ' + m.totals.debit.toFixed(2) },
      { n: 4, title: 'اعتماد وحفظ ربط الشركة', detail: 'الربط المعتمد يتحفظ لهذه الشركة ويتطبق على التقارير وكل سحب/رفع بعد كده' }
    ], mapping: m, preview: previewTotals(m.rows) };
  }

  // ---- per-company saved mapping (browser localStorage; injectable for tests) ----
  const STORE_KEY = 'rh_chartmap_v1';
  function loadSaved(storage, companyId) {
    try { const all = JSON.parse((storage || root.localStorage).getItem(STORE_KEY) || '{}'); return all[companyId || 'default'] || null; } catch (e) { return null; }
  }
  function saveSaved(storage, companyId, program, map) {
    try {
      const st = storage || root.localStorage; const all = JSON.parse(st.getItem(STORE_KEY) || '{}');
      all[companyId || 'default'] = { program: program || 'generic', map: approvedMap(map), savedAt: new Date().toISOString() };
      st.setItem(STORE_KEY, JSON.stringify(all)); return true;
    } catch (e) { return false; }
  }


  // ---- acceptance test for ANY accounting API (Daftra/Zoho/CRM/...): same gate, no program-specific trust ----
  function acceptanceTest(input) {
    input = input || {}; const checks = [];
    const add = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail || '' });
    const coa = input.coa || [], journals = input.journals || [], invoices = input.invoices || [];
    add('دليل الحسابات موجود', coa.length > 0, coa.length + ' حساب');
    const dup = {}; coa.forEach(a => { const k = S(a.code); if (k) dup[k] = (dup[k] || 0) + 1; });
    const dups = Object.keys(dup).filter(k => dup[k] > 1);
    add('لا أكواد مكررة في الدليل', !dups.length, dups.length ? 'مكرر: ' + dups.slice(0, 5).join('، ') : '');
    const byEntry = {}; journals.forEach(l => { const k = S(l.no || l.entry || l['رقم القيد']) || '?'; const o = byEntry[k] || (byEntry[k] = { d: 0, c: 0 }); o.d += +l.debit || +l['مدين'] || 0; o.c += +l.credit || +l['دائن'] || 0; });
    const badEntries = Object.keys(byEntry).filter(k => Math.abs(byEntry[k].d - byEntry[k].c) > 0.01);
    add('كل قيد متوازن مدين = دائن', (journals.length > 0 || input.journalsOptional) && !badEntries.length, journals.length ? (badEntries.length ? 'قيود غير متوازنة: ' + badEntries.slice(0, 5).join('، ') : Object.keys(byEntry).length + ' قيد متوازن') : 'لا قيود مسحوبة: التقارير المحسوبة غير متاحة، ارفع CSV القيود');
    const m = input.mapping || (coa.length ? buildMapping(coa, input) : null);
    add('تصنيف الدليل مكتمل ومتوازن', !!(m && m.gate.ok), m ? ('اكتمال ' + m.completeness + '%، غير مصنف ' + m.counts.unclassified + '، مراجعة ' + m.counts.review) : 'لا دليل لفحصه');
    const badInv = invoices.filter(v => { const u = +v.untaxed || +v['قبل الضريبة'] || 0, t = +v.tax || +v['الضريبة'] || 0, tot = +v.total || +v['الإجمالي'] || 0; return tot && Math.abs(u + t - tot) > 0.02; });
    add('فواتير متسقة (قبل الضريبة + الضريبة = الإجمالي)', !badInv.length, invoices.length ? (badInv.length ? badInv.length + ' فاتورة غير متسقة' : invoices.length + ' فاتورة متسقة') : 'لا فواتير مسحوبة (اختياري)');
    return { ok: checks.every(c => c.ok), checks };
  }
  const api = { acceptanceTest, buildWizard, previewTotals, suggestTargetCode, TARGET_PREFIX, CATS, L1_OF, PROGRAMS, detectProgram, typeCat, nameCat, codeCat, classify, buildMapping, gateCheck, aiPrompt, aiReviewPrompt, parseAiSuggestions, approvedMap, loadSaved, saveSaved, STORE_KEY };
  root.ChartMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
