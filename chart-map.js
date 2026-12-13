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
  const PROGRAMS = { daftra: 'دفترة', odoo: 'Odoo', qoyod: 'قيود', wafeq: 'وافق', zoho: 'Zoho Books', quickbooks: 'QuickBooks', xero: 'Xero', sap: 'SAP', generic: 'برنامج آخر / ملف عام' };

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
    if (!t || /^(مدين|دائن|رئيسي|فرعي|debit|credit|main|sub|posting|header|group)$/.test(t)) return null; // Daftra nature: not a class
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
    ['إيرادات المبيعات', /^(إيرادات?|مبيعات)(\s|$)|sales revenue|service revenue/i, 0.85],
    ['الأصول المتداولة', /ضريبة.*مدخلات|مدخلات.*ضريبة|input vat|vat (receivable|recoverable)/i, 0.92],
    ['الخصوم المتداولة', /ضريبة.*مخرجات|مخرجات.*ضريبة|output vat|vat payable/i, 0.92],
  ];
  function nameCat(name) { const n = S(name); for (const [cat, re, conf] of NAME_RULES) if (re.test(n)) return { cat, conf }; return null; }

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
    if (saved[k] && CATS.includes(saved[k])) return { cat: saved[k], l1: L1_OF[saved[k]], confidence: 1, src: 'saved', reason: 'ربط معتمد محفوظ لهذه الشركة', needsReview: false };
    if (saved[S(a.name)] && CATS.includes(saved[S(a.name)])) return { cat: saved[S(a.name)], l1: L1_OF[saved[S(a.name)]], confidence: 1, src: 'saved', reason: 'ربط معتمد محفوظ بالاسم', needsReview: false };
    const tc = typeCat(a.type, a.name);
    if (tc) return { cat: tc, l1: L1_OF[tc], confidence: 0.97, src: 'type', reason: 'طبيعة الحساب من الدليل: ' + S(a.type), needsReview: false };
    const nc = nameCat(a.name), cc = codeCat(a.code, opts.program || 'generic', a.name);
    if (nc && (!cc || L1_OF[nc.cat] !== L1_OF[cc.cat] || nc.conf >= 0.9)) return { cat: nc.cat, l1: L1_OF[nc.cat], confidence: nc.conf, src: 'name', reason: 'جوهر الاسم: ' + S(a.name), needsReview: nc.conf < 0.85 };
    if (cc) return { cat: cc.cat, l1: L1_OF[cc.cat], confidence: cc.conf, src: 'code', reason: 'مخطط أكواد ' + (PROGRAMS[opts.program] || 'البرنامج') + ': ' + S(a.code), needsReview: cc.conf < 0.75 || /غير مصنفة/.test(cc.cat) };
    if (nc) return { cat: nc.cat, l1: L1_OF[nc.cat], confidence: nc.conf, src: 'name', reason: 'جوهر الاسم: ' + S(a.name), needsReview: true };
    return { cat: null, l1: null, confidence: 0, src: 'none', reason: 'لا طبيعة ولا اسم واضح ولا مخطط كود معروف', needsReview: true };
  }

  // accounts: [{code,name,type,debit,credit}] -> mapping + gate
  function buildMapping(accounts, opts) {
    opts = opts || {};
    const det = opts.detection || detectProgram(opts);
    const rows = (accounts || []).map(a => {
      const c = classify(a, { program: det.program, savedMap: opts.savedMap });
      const debit = +a.debit || 0, credit = +a.credit || 0;
      return { code: S(a.code), name: S(a.name), type: S(a.type), debit, credit, net: debit - credit, cat: c.cat, l1: c.l1, confidence: c.confidence, src: c.src, reason: c.reason, status: !c.cat ? 'unclassified' : c.needsReview ? 'review' : 'auto' };
    });
    const totD = rows.reduce((s, r) => s + r.debit, 0), totC = rows.reduce((s, r) => s + r.credit, 0);
    const uncl = rows.filter(r => r.status === 'unclassified'), review = rows.filter(r => r.status === 'review');
    const unclAmt = uncl.reduce((s, r) => s + Math.abs(r.net), 0), reviewAmt = review.reduce((s, r) => s + Math.abs(r.net), 0);
    const totalAmt = rows.reduce((s, r) => s + Math.abs(r.net), 0);
    const gate = gateCheck({ debit: totD, credit: totC, unclassified: uncl, unclassifiedAmt: unclAmt, review, reviewAmt, totalAmt });
    return { detection: det, rows, totals: { debit: totD, credit: totC, diff: totD - totC }, counts: { all: rows.length, auto: rows.filter(r => r.status === 'auto').length, review: review.length, unclassified: uncl.length }, completeness: totalAmt ? Math.round((1 - unclAmt / totalAmt) * 1000) / 10 : 100, gate };
  }
  function gateCheck(g) {
    const warnings = [], blockers = [];
    if (Math.abs(g.debit - g.credit) > 0.01) blockers.push('الميزان غير متوازن: مدين ' + g.debit.toFixed(2) + ' ≠ دائن ' + g.credit.toFixed(2) + ' (فرق ' + (g.debit - g.credit).toFixed(2) + '). لا تعتمد التقارير قبل معرفة سبب الفرق.');
    if (g.unclassified && g.unclassified.length) warnings.push('⚠️ ' + g.unclassified.length + ' حساب غير مصنف بمبلغ ' + Math.round(g.unclassifiedAmt) + ': ' + g.unclassified.slice(0, 6).map(r => (r.code + ' ' + r.name).trim()).join('، ') + '. التقارير تظهره في «أخرى/غير مصنفة» ولا تحذفه، لكن لا تعتمدها نهائيًا قبل تصنيفه.');
    if (g.review && g.review.length) warnings.push(g.review.length + ' حساب بثقة منخفضة يحتاج مراجعة قبل الاعتماد (مبلغ ' + Math.round(g.reviewAmt) + ').');
    return { ok: !blockers.length && !(g.unclassified && g.unclassified.length), blockers, warnings };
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
  function approvedMap(approvals) { const out = {}; Object.keys(approvals || {}).forEach(k => { if (CATS.includes(approvals[k])) out[k] = approvals[k]; }); return out; }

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

  const api = { CATS, L1_OF, PROGRAMS, detectProgram, typeCat, nameCat, codeCat, classify, buildMapping, gateCheck, aiPrompt, parseAiSuggestions, approvedMap, loadSaved, saveSaved, STORE_KEY };
  root.ChartMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
