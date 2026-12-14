/* api-providers.js — any accounting program with an API, not only Daftra.
   Read-only pulls only; writes to every program stay locked in this tool.
   Keys/tokens are passed in memory from the masked field, sent only to the
   chosen program's own HTTPS origin, never logged or stored by this file.
   Official docs consulted 2026-12-11:
   - Qoyod: https://api.qoyod.com/ (REST 2.0, API-KEY header, 19 resources)
   - Odoo external API: JSON-2 /json/2 (19/20, bearer RPC key) with legacy JSON-RPC fallback,
     object.execute_kw search_read on account.move.line/account.account/...
   - Zoho Books API v3: OAuth access token (Zoho-oauthtoken), organization_id
     required, regional zohoapis host must match the account data centre.
   - Wafeq: https://docs.wafeq.com/accounting/authenticate-and-make-your-first-request
     (Authorization: Api-Key <key>, https://api.wafeq.com/v1)
   Honest status: Daftra is the tested path on Ahmed's account. The other
   providers are implemented from docs + synthetic mapping tests and still
   need a first test on a real account of that program. Browser CORS may
   block direct calls; CSV upload / local script fallback is offered. */
(function () {
  'use strict';
  const PROGS = [
    { id: 'daftra', icon: 'D', color: '#0ea5a4', ar: 'Daftra / دفترة', en: 'Daftra', statusAr: 'مجرّب على حسابك', statusEn: 'Tested on your account', base: '' },
    { id: 'qoyod', icon: 'Q', color: '#2563eb', ar: 'Qoyod / قيود', en: 'Qoyod', statusAr: 'مهيأ من الوثائق، يحتاج اختبار حساب حقيقي', statusEn: 'Prepared from docs, needs a real-account test', base: 'https://api.qoyod.com/2.0' },
    { id: 'odoo', icon: 'O', color: '#714b67', ar: 'Odoo / أودو', en: 'Odoo', statusAr: 'مهيأ من الوثائق، يحتاج اختبار حساب حقيقي', statusEn: 'Prepared from docs, needs a real-account test', base: 'https://mycompany.odoo.com' },
    { id: 'zoho', icon: 'Z', color: '#e42527', ar: 'Zoho Books', en: 'Zoho Books', statusAr: 'مهيأ من الوثائق، يحتاج OAuth واختبار حساب حقيقي', statusEn: 'Prepared from docs, needs OAuth + real-account test', base: 'https://www.zohoapis.com/books/v3' },
    { id: 'wafeq', icon: 'W', color: '#059669', ar: 'Wafeq / وافق', en: 'Wafeq', statusAr: 'مهيأ من الوثائق، يحتاج اختبار حساب حقيقي', statusEn: 'Prepared from docs, needs a real-account test', base: 'https://api.wafeq.com/v1' },
    { id: 'crm', icon: 'CRM', color: '#7c3aed', ar: 'CRM / أي نظام علاقات عملاء (REST API)', en: 'CRM (generic REST API)', statusAr: 'عام: عنوان أساسي + هيدر + مسارات قابلة للتعديل، وتهيئة دليل واختبار قبول قبل التقارير', statusEn: 'Generic: base URL + header + editable paths, chart onboarding + acceptance test before reports', base: 'https://api.example.com/v1' },
    { id: 'generic', icon: 'API', color: '#64748b', ar: 'أي برنامج محاسبي آخر (REST API عام)', en: 'Any other program (generic REST API)', statusAr: 'عام: عنوان أساسي + هيدر + مسارات قابلة للتعديل', statusEn: 'Generic: base URL + header + editable paths', base: 'https://api.example.com/v1' }
  ];
  const progOf = id => PROGS.find(x => x.id === id) || PROGS[0];
  const progBadge = (id, en) => { const p = progOf(id); const name = en ? p.en : p.ar; return '<span class="prog-badge" data-prog="' + p.id + '" style="display:inline-flex;align-items:center;gap:6px"><span aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 4px;border-radius:6px;background:' + p.color + ';color:#fff;font-weight:800;font-size:12px;line-height:1">' + p.icon + '</span><span>' + name + '</span></span>'; };
  const REPORTS = [
    ['journals','قيود اليومية','Journal lines'],['tb','ميزان المراجعة (سنين سابقة + تراكمي)','Trial balance (previous years + cumulative)'],
    ['bsr','قائمة المركز المالي / الميزانية','Balance sheet'],['isr','قائمة الدخل','Income statement'],['cashflow','قائمة التدفقات النقدية','Cash flow statement'],
    ['coa','دليل الحسابات','Chart of accounts'],['clients','العملاء','Clients'],['suppliers','الموردين','Suppliers'],
    ['clistmt','كشف حساب عميل','Client statements'],['supstmt','كشف حساب مورد','Supplier statements'],['accstmt','كشف حساب عام / شريك','Account / partner statements'],
    ['invoices','فواتير المبيعات','Sales invoices'],['payments','المدفوعات والتحصيلات','Payments / receipts'],['products','المنتجات والأصناف','Products / items'],
    ['stock','المخزون وحركاته','Stock and movements'],['stores','المخازن','Stores / warehouses'],['costcenters','مراكز التكلفة','Cost centers'],
    ['contracts','العقود والمشاريع','Contracts / projects'],['employees','الموظفين','Employees'],['payroll','الرواتب ومسيراتها','Payroll'],
    ['assets','الأصول الثابتة','Fixed assets'],['tax','الضرائب / VAT','Tax / VAT'],['taxrep','تقرير الإقرار الضريبي','Tax declaration report'],['exprep','تقرير المصروفات التفصيلي','Detailed expenses report'],['treasuries','الخزائن والبنوك','Treasuries / banks'],
    ['expenses','المصروفات وفواتير الشراء','Expenses / purchase bills'],['incomes','الإيرادات','Incomes'],['purchase_orders','أوامر الشراء','Purchase orders']
  ].map(x => ({ id: x[0], ar: x[1], en: x[2] }));
  const TABLES = REPORTS;
  /* Pull-coverage catalogue: what the tool tries per program and how.
     kind: direct = API endpoint/model, computed = built from pulled journals/
     invoices (labelled as computed, never presented as a program report),
     attempt = endpoint tried, failure logged, unavailable = no known API. */
  const COV = {
    daftra: { journals:'direct /reports/journal_transactions', tb:'direct /reports/trial_balance_nets per year', bsr:'direct /reports/balance_sheet per year', isr:'direct /reports/income_statement per year', cashflow:'attempt /reports/cash_flow', coa:'direct', clients:'direct', suppliers:'direct', clistmt:'attempt', supstmt:'attempt', accstmt:'attempt', invoices:'direct', payments:'direct', products:'direct', stock:'direct', stores:'direct', costcenters:'direct list + tagged journal lines', contracts:'attempt /contracts.json', employees:'direct /staff.json', payroll:'unavailable (no payroll API known; upload CSV)', assets:'attempt /fixed_assets.json', tax:'direct /taxes.json', taxrep:'direct /reports/tax_declaration per quarter', exprep:'direct /reports/expenses_details per year', treasuries:'direct', expenses:'direct', incomes:'direct', purchase_orders:'direct' },
    qoyod: { journals:'direct /journal_entries', tb:'computed from journals per year', bsr:'computed from journals', isr:'computed from journals', cashflow:'computed from cash/bank journal lines', coa:'direct /accounts', clients:'direct /customers', suppliers:'direct /vendors', clistmt:'computed from invoices+payments', supstmt:'computed from bills', accstmt:'computed from journals', invoices:'direct /invoices', payments:'direct /invoice_payments + /receipts', products:'direct /products', stock:'direct /inventories', stores:'unavailable (no warehouse resource known)', costcenters:'unavailable (no cost-center resource known)', contracts:'attempt /quotes', employees:'unavailable', payroll:'unavailable', assets:'unavailable', tax:'attempt /taxes + VAT from invoices', treasuries:'attempt /treasuries', expenses:'direct /simple_bills', incomes:'computed from invoices', purchase_orders:'attempt /purchase_orders', taxrep:'unavailable (no tax-declaration report endpoint known for this program; VAT is taken from pulled invoices/tax table, or upload the declaration CSV)', exprep:'unavailable (no detailed-expenses report endpoint known for this program; use pulled expenses/journals, or upload the report CSV)' },
    odoo: { journals:'direct account.move.line', tb:'computed from journals per year', bsr:'computed from journals', isr:'computed from journals', cashflow:'computed from cash/bank journal lines', coa:'direct account.account', clients:'direct res.partner', suppliers:'direct res.partner', clistmt:'computed from invoices+payments', supstmt:'computed from bills', accstmt:'computed from journals', invoices:'direct account.move', payments:'direct account.payment', products:'direct product.product', stock:'direct stock.quant', stores:'direct stock.warehouse', costcenters:'direct account.analytic.account', contracts:'direct project.project', employees:'direct hr.employee', payroll:'attempt hr.payslip', assets:'attempt account.asset', tax:'direct account.tax', treasuries:'direct account.journal', expenses:'attempt hr.expense + vendor bills in journals', incomes:'computed from invoices', purchase_orders:'direct purchase.order', taxrep:'unavailable (no tax-declaration report endpoint known for this program; VAT is taken from pulled invoices/tax table, or upload the declaration CSV)', exprep:'unavailable (no detailed-expenses report endpoint known for this program; use pulled expenses/journals, or upload the report CSV)' },
    zoho: { journals:'direct /journals', tb:'computed from journals per year', bsr:'computed from journals', isr:'computed from journals', cashflow:'computed from cash/bank journal lines', coa:'direct /chartofaccounts', clients:'direct /contacts', suppliers:'direct /contacts', clistmt:'computed from invoices+payments', supstmt:'computed from bills', accstmt:'computed from journals', invoices:'direct /invoices', payments:'direct /customerpayments', products:'direct /items', stock:'attempt /inventoryadjustments + item quantities', stores:'attempt /warehouses', costcenters:'unavailable (use projects/tags)', contracts:'direct /projects', employees:'attempt /employees', payroll:'unavailable (Zoho Payroll is a separate product)', assets:'attempt /fixedassets', tax:'direct /taxes', treasuries:'direct /bankaccounts', expenses:'direct /bills + /expenses', incomes:'computed from invoices', purchase_orders:'direct /purchaseorders', taxrep:'unavailable (no tax-declaration report endpoint known for this program; VAT is taken from pulled invoices/tax table, or upload the declaration CSV)', exprep:'unavailable (no detailed-expenses report endpoint known for this program; use pulled expenses/journals, or upload the report CSV)' },
    wafeq: { journals:'direct /journals/', tb:'computed from journals per year', bsr:'attempt /reports/balance-sheet/ then computed', isr:'attempt /reports/income-statement/ then computed', cashflow:'attempt /reports/cash-flow/ then computed', coa:'direct /accounts/', clients:'direct /contacts/', suppliers:'direct /contacts/', clistmt:'computed from invoices+payments', supstmt:'computed from bills', accstmt:'computed from journals', invoices:'direct /invoices/', payments:'direct /payments/', products:'direct /items/', stock:'attempt /inventory/', stores:'attempt /warehouses/', costcenters:'attempt /cost-centers/', contracts:'attempt /projects/', employees:'attempt /employees/', payroll:'unavailable', assets:'attempt /fixed-assets/', tax:'attempt /tax-rates/ + VAT from invoices', treasuries:'attempt /bank-accounts/', expenses:'direct /bills/', incomes:'computed from invoices', purchase_orders:'attempt /purchase-orders/', taxrep:'unavailable (no tax-declaration report endpoint known for this program; VAT is taken from pulled invoices/tax table, or upload the declaration CSV)', exprep:'unavailable (no detailed-expenses report endpoint known for this program; use pulled expenses/journals, or upload the report CSV)' },
    generic: {}
  };
  REPORTS.forEach(r => { COV.generic[r.id] = ['tb','bsr','isr','cashflow','clistmt','supstmt','accstmt'].includes(r.id) ? 'computed from pulled data (or set a custom path)' : ['taxrep','exprep'].includes(r.id) ? 'unavailable (no default path; set a custom path ' + r.id + '=/... in Settings to pull it, or upload CSV)' : 'direct custom path /' + r.id; });
  function coverageFor(prog) { return REPORTS.map(r => { const src = (COV[prog === 'crm' ? 'generic' : prog] || COV.generic)[r.id] || 'unavailable'; return Object.assign({}, r, { source: src, kind: src.split(' ')[0] }); }); }
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function flat(o, pre, out) { out = out || {}; for (const k in o) { const v = o[k], key = pre ? pre + '.' + k : k; if (isObj(v)) flat(v, key, out); else if (Array.isArray(v)) out[key] = v.length && isObj(v[0]) ? JSON.stringify(v) : v.join('; '); else out[key] = v; } return out; }
  function items(j) {
    if (Array.isArray(j)) return j; if (!isObj(j)) return [];
    for (const k of ['data', 'items', 'results', 'rows', 'records']) if (Array.isArray(j[k])) return j[k];
    for (const k in j) if (Array.isArray(j[k]) && j[k].length && isObj(j[k][0])) return j[k];
    for (const k in j) if (isObj(j[k])) { const r = items(j[k]); if (r.length) return r; }
    return [];
  }
  const pk = (o, re) => { if (!o) return ''; const k = Object.keys(o).find(x => re.test(x) && o[x] !== null && o[x] !== undefined && o[x] !== ''); return k ? o[k] : ''; };
  const num = v => { if (v === null || v === undefined || v === '') return 0; if (isObj(v)) return num(v.value ?? v.amount ?? v.balance); const n = +String(v).replace(/[,\s]/g, ''); return isNaN(n) ? 0 : n; };
  const pair = v => Array.isArray(v) ? (v[1] !== undefined ? v[1] : v[0]) : (isObj(v) ? (v.name || v.code || v.id || '') : v);
  const pairId = v => Array.isArray(v) ? v[0] : (isObj(v) ? (v.id ?? '') : '');
  const dateOf = o => String(pk(o, /(^|\.)(date|journal_date|entry_date|invoice_date|issue_date|created_at|posting_date)$/i) || '').slice(0, 10);
  const ccOf = o => { const v = pk(o, /cost_?cent|project|analytic|مشروع|مركز/i); return v === '' ? '' : String(pair(v)); };

  /* Expand journal entries with nested lines into one row per account line,
     in the same Arabic shape the reports already read for Daftra. */
  function mapJournals(rows, prog) {
    const out = [];
    (rows || []).forEach(raw => {
      const e = raw.Journal || raw.journal_entry || raw.entry || raw;
      const lines = e.lines || e.line_items || e.journal_lines || e.journal_entry_lines || e.move_lines || e.line_ids || e.entries || e.items || null;
      const push = (ln) => {
        const f = flat(ln), ef = flat(e);
        let dr = num(pk(f, /(^|\.)(debit|debit_amount|dr)$/i)), cr = num(pk(f, /(^|\.)(credit|credit_amount|cr)$/i));
        if (!dr && !cr) { const amt = num(pk(f, /(^|\.)(amount|value|balance)$/i)); const ty = String(pk(f, /(^|\.)(type|side|entry_type|dc)$/i)); if (/credit|دائن|^cr$/i.test(ty)) cr = Math.abs(amt); else if (/debit|مدين|^dr$/i.test(ty)) dr = Math.abs(amt); else if (amt < 0) cr = -amt; else dr = amt; }
        const accRaw = ln.account_id !== undefined ? ln.account_id : (ln.account !== undefined ? ln.account : pk(f, /account(_name)?$/i));
        const accName = (isObj(ln.account) ? (ln.account.name || '') : (typeof ln.account === 'string' ? ln.account : '')) || pk(f, /account\.name$|account_?name$/i) || (Array.isArray(accRaw) ? pair(accRaw) : '') || (typeof accRaw === 'string' && !/^\d+$/.test(accRaw) ? accRaw : '');
        out.push({
          'التاريخ': dateOf(f) || dateOf(ef),
          'رقم القيد': pk(ef, /(^|\.)(number|name|ref|reference|code|id)$/i),
          'بيان القيد': pk(ef, /(^|\.)(description|narration|memo|notes?)$/i),
          'معرف الحساب': pairId(accRaw) || pk(f, /account_?id$/i),
          'الحساب': String(accName || ''),
          'كود الحساب': pk(f, /account_?code$|(^|\.)code$/i),
          'مدين': dr, 'دائن': cr,
          'بيان السطر': pk(f, /(^|\.)(description|name|label|memo|notes?)$/i), 'العميل/المورد': String(pair(ln.partner_id) || pk(f, /(^|\.)partner$/i) || ''),
          'نوع الحساب': String(pk(f, /(^|\.)(account_type|acctType|account\.type)$/i) || ln.acctType || ''),
          'مركز التكلفة': ccOf(ln) || ccOf(e),
          'نوع المصدر': prog || '', 'رقم المصدر': pk(ef, /(^|\.)id$/i)
        });
      };
      if (Array.isArray(lines) && lines.length && isObj(lines[0])) lines.forEach(push); else push(e);
    });
    return out.filter(r => r['التاريخ'] || r['مدين'] || r['دائن']);
  }
  /* Trial balance per selected year + cumulative, computed from journal
     lines: opening = before Jan 1, movement = inside year, closing = after. */
  function buildTB(jrows, year) {
    const acc = {};
    (jrows || []).forEach(r => {
      const key = r['معرف الحساب'] ? 'id|' + r['معرف الحساب'] : (r['كود الحساب'] || '') + '|' + (r['الحساب'] || '') + '|' + (r['نوع الحساب'] || r.acctType || ''); // z100: same code in two charts (Odoo default + imported) must not merge
      const a = acc[key] = acc[key] || { id: r['معرف الحساب'] || '', code: r['كود الحساب'] || '', name: r['الحساب'] || String(r['معرف الحساب'] || ''), type: r['نوع الحساب'] || r.acctType || '', parent: r['الحساب الأب'] || r.Parent || r.parent || '', depth: r['عمق الحساب'] || r.Depth || r.depth || '', ob: 0, oc: 0, pd: 0, pc: 0 }; if (!a.type && (r['نوع الحساب'] || r.acctType)) a.type = r['نوع الحساب'] || r.acctType; if (!a.parent) a.parent = r['الحساب الأب'] || r.Parent || r.parent || ''; if (!a.depth) a.depth = r['عمق الحساب'] || r.Depth || r.depth || '';
      const d = String(r['التاريخ'] || ''), dr = num(r['مدين']), cr = num(r['دائن']);
      if (!year || (d >= year + '-01-01' && d <= year + '-12-31')) { a.pd += dr; a.pc += cr; }
      else if (d && d < year + '-01-01') { a.ob += dr; a.oc += cr; }
    });
    return Object.values(acc).map(a => {
      const netO = a.ob - a.oc, netC = netO + a.pd - a.pc;
      const ob = netO > 0 ? netO : 0, oc = netO < 0 ? -netO : 0, dr = netC > 0 ? netC : 0, cr = netC < 0 ? -netC : 0;
      return { 'الاسم': a.name, 'الكود': a.code, 'معرف الحساب': a.id || '', 'نوع الحساب': a.type || 'حساب فرعي', 'طبيعة الحساب': a.type || '', 'سنة الميزان': year || '', 'افتتاحي مدين': ob, 'افتتاحي دائن': oc, 'حركة مدين': a.pd, 'حركة دائن': a.pc, 'ختامي مدين': dr, 'ختامي دائن': cr, 'مدين': dr, 'دائن': cr, 'مدين قبل': ob, 'دائن قبل': oc, 'مدين الفترة': a.pd, 'دائن الفترة': a.pc, 'الحساب الأب': a.parent || '', 'عمق الحساب': a.depth || '' };
    }).filter(r => r['افتتاحي مدين'] || r['افتتاحي دائن'] || r['حركة مدين'] || r['حركة دائن'] || r['ختامي مدين'] || r['ختامي دائن']);
  }
  function mapSimple(id, rows) {
    return (rows || []).map(raw => {
      const r = flat(raw);
      const base = { 'الكود': pk(r, /(^|\.)(code|number|sku)$/i) || pk(r, /(^|\.)id$/i), 'الاسم': pk(r, /(^|\.)(name|display_name|business_name|contact_name|item_name)$/i) };
      if (id === 'coa') { const tv = String(pk(r, /(^|\.)(account_type|type|nature|classification)$/i) || ''); return Object.assign({ 'كود الحساب': base['الكود'], 'اسم الحساب': base['الاسم'], 'نوع الحساب': tv, 'طبيعة الحساب': /credit|دائن|liabilit|equity|income|revenue/i.test(tv) ? 'دائن' : 'مدين', 'مستوى الحساب': 'حساب فرعي', 'مركز التكلفة': '', 'معرف الحساب': raw.id ?? pk(r, /(^|\.)id$/i) }, r, { 'كود الحساب': base['الكود'], 'اسم الحساب': base['الاسم'], 'نوع الحساب': tv, 'معرف الحساب': raw.id ?? pk(r, /(^|\.)id$/i) }); } // nature+id preserved: Odoo 400xxx cost / 500xxx sales / 604000 equity
      if (id === 'invoices') return Object.assign({ 'رقم الفاتورة': pk(r, /(invoice_?number|(^|\.)number|(^|\.)name|(^|\.)id)$/i), 'التاريخ': dateOf(r), 'العميل': String(pair(raw.contact_id ?? raw.customer_id ?? raw.partner_id ?? pk(r, /contact_?name$|customer_?name$|partner_?name$/i)) || ''), 'قبل الضريبة': num(pk(r, /(^|\.)(amount_untaxed|untaxed|subtotal)$/i)), 'الضريبة': num(pk(r, /(^|\.)(amount_tax|tax_amount|vat_amount)$/i)), 'الإجمالي': num(pk(r, /(^|\.)(total|amount_total|grand_total|amount)$/i)), 'المدفوع': num(pk(r, /(paid|amount_paid|payment_made)$/i)), 'المتبقي': num(pk(r, /(balance|amount_residual|due_amount|outstanding)$/i)), 'الحالة': pk(r, /(^|\.)(status|state|payment_state)$/i) }, r);
      if (id === 'payments') return Object.assign({ 'التاريخ': dateOf(r), 'المبلغ': num(pk(r, /(^|\.)(amount|payment_amount|total)$/i)), 'العميل': String(pair(raw.contact_id ?? raw.customer_id ?? raw.partner_id ?? pk(r, /contact_?name$|customer_?name$/i)) || ''), 'رقم الفاتورة': pk(r, /invoice_?(id|number)$/i), 'طريقة الدفع': pk(r, /payment_?(mode|method|type)$/i) }, r);
      return Object.assign(base, r);
    });
  }
  const toCsv = rows => { const cols = []; rows.forEach(r => { for (const k in r) if (!cols.includes(k)) cols.push(k); }); const q = v => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; return '\ufeff' + [cols.map(q).join(',')].concat(rows.map(r => cols.map(c => q(r[c])).join(','))).join('\n'); };
  const cleanBase = b => String(b || '').trim().replace(/\/+$/, '');
  function headersFor(cfg) {
    const h = { Accept: 'application/json' }, key = cfg.key || '';
    if (cfg.prog === 'qoyod') h['API-KEY'] = key;
    else if (cfg.prog === 'wafeq') h.Authorization = /^Api-Key\s/i.test(key) ? key : 'Api-Key ' + key;
    else if (cfg.prog === 'zoho') h.Authorization = /^Zoho-oauthtoken\s/i.test(key) ? key : 'Zoho-oauthtoken ' + key;
    else if (cfg.prog === 'generic' || cfg.prog === 'crm') h[cfg.header || 'Authorization'] = key;
    return h;
  }
  const PATHS = {
    qoyod: { coa: '/accounts', clients: '/customers', suppliers: '/vendors', invoices: '/invoices', payments: '/invoice_payments', products: '/products', journals: '/journal_entries', stock: '/inventories', expenses: '/simple_bills', contracts: '/quotes', tax: '/taxes', treasuries: '/treasuries', purchase_orders: '/purchase_orders' },
    zoho: { coa: '/chartofaccounts', clients: '/contacts?contact_type=customer', suppliers: '/contacts?contact_type=vendor', invoices: '/invoices', payments: '/customerpayments', products: '/items', journals: '/journals', expenses: '/bills', contracts: '/projects', tax: '/taxes', treasuries: '/bankaccounts', purchase_orders: '/purchaseorders', stock: '/inventoryadjustments', stores: '/warehouses', employees: '/employees', assets: '/fixedassets' },
    wafeq: { coa: '/accounts/', clients: '/contacts/', suppliers: '/contacts/', invoices: '/invoices/', payments: '/payments/', products: '/items/', journals: '/journals/', expenses: '/bills/', bsr: '/reports/balance-sheet/', isr: '/reports/income-statement/', cashflow: '/reports/cash-flow/', stock: '/inventory/', stores: '/warehouses/', costcenters: '/cost-centers/', contracts: '/projects/', employees: '/employees/', assets: '/fixed-assets/', tax: '/tax-rates/', treasuries: '/bank-accounts/', purchase_orders: '/purchase-orders/' },
    generic: { coa: '/accounts', clients: '/customers', suppliers: '/suppliers', invoices: '/invoices', payments: '/payments', products: '/products', journals: '/journal-entries', stock: '/stock', stores: '/warehouses', costcenters: '/cost-centers', contracts: '/contracts', employees: '/employees', payroll: '/payroll', assets: '/fixed-assets', tax: '/taxes', treasuries: '/bank-accounts', expenses: '/expenses', incomes: '/incomes', purchase_orders: '/purchase-orders', bsr: '/reports/balance-sheet', isr: '/reports/income-statement', cashflow: '/reports/cash-flow', clistmt: '/reports/client-statements', supstmt: '/reports/supplier-statements', accstmt: '/reports/account-statements' }
  };
  function pathsFor(cfg) {
    const p = Object.assign({}, PATHS[cfg.prog] || PATHS.generic);
    if ((cfg.prog === 'generic' || cfg.prog === 'crm') && cfg.paths) String(cfg.paths).split(/[,;\n]+/).forEach(s => { const m = s.split('='); if (m.length >= 2) p[m[0].trim()] = m.slice(1).join('=').trim(); });
    return p;
  }
  async function getJson(url, cfg, fetchFn) {
    const r = await (fetchFn || fetch)(url, { headers: headersFor(cfg) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  async function pullRestTable(cfg, id, fetchFn, log) {
    const base = cleanBase(cfg.base || (PROGS.find(p => p.id === cfg.prog) || {}).base);
    if (!/^https:\/\//i.test(base)) throw new Error('Base URL must start with https://');
    let path = pathsFor(cfg)[id]; if (!path) return [];
    const all = []; let page = 1; const seenPages = new Set(); let capped = false;
    for (; page <= 200; page++) {
      let sep = path.includes('?') ? '&' : '?';
      let q = '';
      if (cfg.prog === 'zoho') q = sep + 'organization_id=' + encodeURIComponent(cfg.org || '') + '&page=' + page + '&per_page=200';
      else if (cfg.prog === 'wafeq') q = sep + 'page=' + page + '&page_size=100';
      else if (cfg.prog === 'qoyod') q = sep + 'page=' + page;
      else q = sep + 'page=' + page + '&limit=100';
      let j;
      try { j = await getJson(base + path + q, cfg, fetchFn); }
      catch (e) {
        if (cfg.prog === 'wafeq' && id === 'journals' && page === 1 && /HTTP 404/.test(e.message)) { path = '/journal-entries/'; log && log('Wafeq journals: /journals/ 404, trying /journal-entries/'); page = 0; continue; }
        throw e;
      }
      const its = items(j);
      if (!its.length) break;
      // A short page (<100, even 1 row) is NOT proof of the end: some servers
      // cap page size below the requested limit. Keep paging until an empty
      // page, a repeated page (server ignoring page=), or a proven end flag.
      const fp = JSON.stringify(its);
      if (seenPages.has(fp)) { log && log(cfg.prog + ' ' + id + ': توقفت الصفحات عند صفحة مكررة بعد ' + all.length + ' صف (الخادم يكرر نفس الصفحة).'); break; }
      seenPages.add(fp); all.push(...its);
      if (isObj(j) && j.page_context && j.page_context.has_more_page === false) break;
      if (isObj(j) && 'next' in j && !j.next && cfg.prog === 'wafeq') break;
      if (page === 200) capped = true;
    }
    if (capped) { all.incomplete = true; all.incompleteReason = cfg.prog + ' ' + id + ': وقف السحب عند سقف الأمان 200 صفحة (' + all.length + ' صف)؛ المصدر ناقص — التصدير والطباعة محجوبان حتى ترفع CSV أو تقسّم السحب بالتاريخ.'; log && log('⚠ ' + all.incompleteReason); }
    if (cfg.prog === 'wafeq' && (id === 'clients' || id === 'suppliers')) {
      const want = id === 'clients' ? /customer|client|عميل/i : /supplier|vendor|مورد/i;
      const f = all.filter(x => want.test(String(flat(x)['type'] || flat(x)['contact_type'] || '')));
      const out2 = f.length ? f : all; if (all.incomplete) { out2.incomplete = true; out2.incompleteReason = all.incompleteReason; } return out2;
    }
    return all;
  }
  /* Odoo JSON-RPC: authenticate then search_read per model (read-only). */
  function odooNorm(cfg) { // accept the login link Ahmed copies (…/web, …/odoo/…) and derive the database from *.odoo.com
    let base = cleanBase(cfg.base || '');
    if (base && !/^https?:\/\//i.test(base)) base = 'https://' + base;
    try { const u = new URL(base); base = u.origin; if (!cfg.org && /\.odoo\.com$/i.test(u.hostname)) cfg.org = u.hostname.replace(/\.odoo\.com$/i, ''); } catch (e) {}
    cfg.base = base; if(cfg.key) cfg.key=String(cfg.key).trim().replace(/\s+/g,''); return cfg;
  }
  const ODOO_PLAN_MSG = 'خطة Odoo أو صلاحية المستخدم لا تسمح بالوصول الخارجي API: على Odoo Online لازم خطة Custom (مش Free ولا Standard)، والمستخدم لازم يكون عنده صلاحية قراءة المحاسبة. بديل مؤقت: ارفع CSV القيود والفواتير من Odoo.';
  function odooErr(m) { return /accesserror|access denied|not allowed|forbidden|external api|api access|upgrade|custom plan/i.test(String(m || '')) ? ODOO_PLAN_MSG + ' (' + String(m).slice(0, 80) + ')' : m; }
  const ODOO_CORS_MSG = 'المتصفح منع الاتصال المباشر بـ Odoo (CORS). الحل: حط رابط وسيط Odoo بتاعك في الإعدادات (ملف odoo-proxy/cloudflare-worker.js يتنشر مجانًا على Cloudflare Workers بتاعك، قراءة فقط ومش بيخزن المفتاح)، والأداة هتستخدمه تلقائيًا. ما تستخدمش بروكسي عام مجهول مع مفتاح حقيقي.';
  function proxyNorm(cfg) { let p = cleanBase(cfg.proxy || ''); if (p && !/^https?:\/\//i.test(p)) p = 'https://' + p; cfg.proxy = p; return p; }
  async function odooCall(cfg, service, method, args, fetchFn) {
    odooNorm(cfg); const base = cleanBase(cfg.base);
    if (!/^https:\/\//i.test(base)) throw new Error('Odoo URL must start with https://');
    const doFetch = fetchFn || fetch;
    const parse = async r => { const txt = await r.text().catch(()=>''); let j=null; try{j=JSON.parse(txt);}catch(e){}
      if (!r.ok) { const em = j && (j.message || (j.error && (j.error.message || (j.error.data && j.error.data.message))) || j.name) || txt.slice(0,160);
        throw new Error((r.status === 401 || r.status === 403 ? ODOO_PLAN_MSG + ' ' : '') + '(HTTP ' + r.status + (em ? ': ' + String(em).slice(0,160) : '') + ')'); }
      if (j && j.error) throw new Error(odooErr(String((j.error.data && j.error.data.message) || j.error.message || 'Odoo error').slice(0, 200)));
      return j && Object.prototype.hasOwnProperty.call(j,'result') ? j.result : j; };
    const send = async (target, payload, headers) => {
      const proxy = proxyNorm(cfg);
      const direct = () => doFetch(target, { method:'POST', headers, body: JSON.stringify(payload) });
      const viaProxy = async () => { if (!proxy) throw new Error(ODOO_CORS_MSG);
        if (!/^https:\/\//i.test(proxy)) throw new Error('رابط وسيط Odoo لازم يبدأ بـ https://');
        let r; try { r = await doFetch(proxy, { method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'}, credentials:'omit', cache:'no-store', body: JSON.stringify({ target, payload, headers }) }); }
        catch(e){ throw new Error('الوسيط ما ردش ('+String(e.message||e).slice(0,80)+'). تأكد إن رابط الوسيط صح ومنشور.'); }
        const out = await parse(r); cfg._proxyOnly = true; cfg._viaProxy = true; return out; };
      if (cfg._proxyOnly && proxy) return viaProxy();
      try { return await parse(await direct()); }
      catch(e){ if (/Failed to fetch|NetworkError|Load failed|net/i.test(String(e.message||e))) return viaProxy(); throw e; }
    };
    // Odoo 19/20 JSON-2 first: bearer RPC-scope API key, named args, no authenticate.
    // Legacy /jsonrpc fallback for Odoo <=18, and when JSON-2 rejects the key (401/403:
    // plan/scope gating on Odoo Online) — the legacy path worked on this database before.
    if (service === 'object' && method === 'execute_kw' && args[4] === 'search_read') {
      const kw = args[6] || {};
      try { const out = await send(base + '/json/2/' + args[3] + '/search_read',
        { domain: (args[5] && args[5][0]) || [], fields: kw.fields, limit: kw.limit, offset: kw.offset || 0, order: kw.order },
        { 'Content-Type':'application/json', 'Authorization':'bearer ' + cfg.key, 'X-Odoo-Database': cfg.org });
        cfg._json2 = true; return out; }
      catch(e){ if (!/HTTP 401|HTTP 403|HTTP 404|HTTP 405/.test(String(e.message||e))) throw e; cfg._json2=false; }
    }
    if (service === 'common' && method === 'authenticate') {
      try { const rows = await send(base + '/json/2/account.account/search_read',
        { domain: [], fields: ['code','name'], limit: 1 },
        { 'Content-Type':'application/json', 'Authorization':'bearer ' + cfg.key, 'X-Odoo-Database': cfg.org });
        cfg._json2 = true; cfg._probeRows = Array.isArray(rows) ? rows.length : 0; return 1; }
      catch(e){ if (!/HTTP 401|HTTP 403|HTTP 404|HTTP 405/.test(String(e.message||e))) throw e; cfg._json2=false; }
    }
    const payload = { jsonrpc:'2.0', method:'call', id:Date.now(), params:{ service, method, args } };
    return send(base + '/jsonrpc', payload, { 'Content-Type':'application/json' });
  }
  async function pullOdooTable(cfg, id, fetchFn, uid) {
    const models = { coa: ['account.account', [], ['code', 'name', 'account_type']],
      clients: ['res.partner', [['customer_rank', '>', 0]], ['name', 'email', 'phone', 'vat']],
      suppliers: ['res.partner', [['supplier_rank', '>', 0]], ['name', 'email', 'phone', 'vat']],
      invoices: ['account.move', [['move_type', 'in', ['out_invoice', 'out_refund']]], ['name', 'invoice_date', 'partner_id', 'amount_untaxed', 'amount_tax', 'amount_total', 'amount_residual', 'payment_state', 'state', 'move_type']],
      payments: ['account.payment', [], ['date', 'amount', 'partner_id', 'payment_type', 'state']],
      products: ['product.product', [], ['default_code', 'name', 'list_price', 'standard_price']],
      stock: ['stock.quant', [], ['product_id', 'location_id', 'quantity', 'value']],
      stores: ['stock.warehouse', [], ['name', 'code']],
      costcenters: ['account.analytic.account', [], ['name', 'code']],
      contracts: ['project.project', [], ['name', 'partner_id', 'date_start', 'date']],
      employees: ['hr.employee', [], ['name', 'job_title', 'department_id']],
      payroll: ['hr.payslip', [], ['employee_id', 'date_from', 'date_to', 'net_wage', 'state']],
      assets: ['account.asset', [], ['name', 'original_value', 'book_value', 'acquisition_date', 'state']],
      tax: ['account.tax', [], ['name', 'amount', 'amount_type', 'type_tax_use']],
      treasuries: ['account.journal', [], ['name', 'code', 'type']],
      expenses: ['hr.expense', [], ['name', 'employee_id', 'date', 'total_amount', 'state']],
      purchase_orders: ['purchase.order', [], ['name', 'partner_id', 'date_order', 'amount_total', 'state']],
      journals: ['account.move.line', [['parent_state', '=', 'posted']], ['date', 'move_id', 'account_id', 'name', 'debit', 'credit', 'partner_id', 'analytic_distribution']] };
    const m = models[id]; if (!m) return [];
    const all = []; let offset = 0; const seenPages = new Set();
    for (let i = 0; i < 200; i++) {
      const rows = await odooCall(cfg, 'object', 'execute_kw', [cfg.org, uid, cfg.key, m[0], 'search_read', [m[1]], { fields: m[2], limit: 1000, offset, order: 'id' }], fetchFn);
      if (!Array.isArray(rows) || !rows.length) break;
      const fp = JSON.stringify(rows); if (seenPages.has(fp)) break; seenPages.add(fp);
      all.push(...rows); offset += rows.length; // short page is not proof of end
    }
    if (id === 'journals') return all.map(x => { const an = String(pair(x.account_id) || ''), mm = an.match(/^(\S+)\s+(.*)$/); let cc = ''; try { const d = typeof x.analytic_distribution === 'string' ? JSON.parse(x.analytic_distribution) : x.analytic_distribution; if (d && typeof d === 'object') cc = Object.keys(d).map(k => 'تحليلي ' + k + (d[k] !== 100 ? ' (' + d[k] + '%)' : '')).join(' + '); } catch (e) { cc = String(x.analytic_distribution || ''); }
      return { date: x.date, number: pair(x.move_id), description: x.name, account_id: pairId(x.account_id), account: mm ? mm[2] : an, account_code: mm ? mm[1] : '', debit: x.debit, credit: x.credit, partner: pair(x.partner_id) || '', cost_center: cc }; });
    return all;
  }
  async function test(cfg, fetchFn) {
    if (cfg.prog === 'odoo') {
      odooNorm(cfg);
      if (!cfg.base) throw new Error('اكتب رابط Odoo (مثال https://mycompany.odoo.com)');
      if (!cfg.user || !cfg.key) throw new Error('Odoo يحتاج اسم الدخول وAPI key (من Odoo: صورتك ← تفضيلاتي ← أمان الحساب ← مفتاح API جديد)');
      if (!cfg.org) throw new Error('اكتب قاعدة البيانات (في Odoo Online هي نفس اسم الشركة قبل .odoo.com)');
      const uid = await odooCall(cfg, 'common', 'authenticate', [cfg.org, cfg.user, cfg.key, {}], fetchFn);
      if (!uid) throw new Error('دخول Odoo مرفوض: تأكد من رابط Odoo وقاعدة البيانات واسم الدخول وAPI key (المفتاح ينتهي في Odoo 18+، اعمل مفتاح جديد لو قديم).');
      const probe = await odooCall(cfg, 'object', 'execute_kw', [cfg.org, uid, cfg.key, 'account.account', 'search_read', [[]], { fields: ['code', 'name'], limit: 1 }], fetchFn);
      return { ok: true, uid, rows: Array.isArray(probe) ? probe.length : 0, db: cfg.org, base: cfg.base, viaProxy: !!cfg._viaProxy };
    }
    if (cfg.prog === 'zoho' && !cfg.org) throw new Error('Zoho needs organization_id');
    const rows = await pullRestTable(cfg, 'clients', fetchFn);
    return { ok: true, rows: rows.length };
  }
  /* Computed statements from pulled journal lines (labelled computed). */
  function computedReports(jrows, invRows, expRows, coaRows) {
    const typeById = {}, typeByCodeName = {}, codeCount = {}, typeByCode = {}; (coaRows || []).forEach(r => { const c = String(r['كود الحساب'] || r.code || '').trim(), n = String(r['اسم الحساب'] || r.name || '').trim(), t = String(r['نوع الحساب'] || r.account_type || r.type || '').trim(), id = String(r['معرف الحساب'] ?? r.id ?? '').trim(); if (id && t) typeById[id] = t; if (c && n && t) typeByCodeName[c + '|' + n] = t; if (c) { codeCount[c] = (codeCount[c] || 0) + 1; if (t) typeByCode[c] = t; } }); Object.keys(codeCount).forEach(c => { if (codeCount[c] > 1) delete typeByCode[c]; }); // z100 duplicate code = ambiguous, never guess
    const tb = buildTB(jrows || [], null), out = {};
    const cls = r => { const t = String(r['نوع الحساب'] || typeById[String(r['معرف الحساب'] ?? '').trim()] || typeByCodeName[String(r['الكود'] || '').trim() + '|' + String(r['الاسم'] || '').trim()] || typeByCode[String(r['الكود'] || '').trim()] || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
      if (/^(asset_|current_assets|fixed_assets|non_current_assets|bank_and_cash|receivable|prepayments)/.test(t)) return '1';
      if (/^(liability_|current_liabilities|non_current_liabilities|payable|credit_card)/.test(t)) return '2';
      if (/^(equity|equity_unaffected|current_year_earnings)$/.test(t)) return '3';
      if (/^(income|income_other|other_income)$/.test(t)) return '4';
      if (/^(expense|expenses|expense_direct_cost|cost_of_revenue|expense_depreciation|depreciation)$/.test(t)) return '5';
      return String(r['الكود'] || '').trim().charAt(0); };
    const bal = r => num(r['ختامي مدين']) - num(r['ختامي دائن']);
    const sec = (title, rows, sign) => rows.map(r => ({ 'القسم': title, 'الاسم': r['الاسم'], 'الكود': r['الكود'], 'القيمة': sign * bal(r), 'المصدر': 'محسوب من القيود المسحوبة' }));
    const A = tb.filter(r => cls(r) === '1'), L = tb.filter(r => cls(r) === '2'), E = tb.filter(r => cls(r) === '3'), R = tb.filter(r => cls(r) === '4'), X = tb.filter(r => '56789'.includes(cls(r)));
    const sum = (rows, sign) => rows.reduce((a, r) => a + sign * bal(r), 0);
    const net = sum(R, -1) - sum(X, 1);
    out.bsr = sec('الأصول', A, 1).concat(sec('الالتزامات', L, -1), sec('حقوق الملكية', E, -1), [{ 'القسم': 'حقوق الملكية', 'الاسم': 'نتيجة الفترة (محسوبة)', 'الكود': '', 'القيمة': net, 'المصدر': 'محسوب من القيود المسحوبة' }, { 'القسم': 'الإجمالي', 'الاسم': 'إجمالي الأصول', 'الكود': '', 'القيمة': sum(A, 1), 'المصدر': 'محسوب' }, { 'القسم': 'الإجمالي', 'الاسم': 'إجمالي الالتزامات وحقوق الملكية ونتيجة الفترة', 'الكود': '', 'القيمة': sum(L, -1) + sum(E, -1) + net, 'المصدر': 'محسوب' }]);
    out.isr = sec('الإيرادات', R, -1).concat(sec('المصروفات', X, 1), [{ 'القسم': 'النتيجة', 'الاسم': 'صافي الربح / (الخسارة)', 'الكود': '', 'القيمة': net, 'المصدر': 'محسوب من القيود المسحوبة' }]);
    const cash = (jrows || []).filter(r => /بنك|خزينة|نقد|صندوق|bank|cash/i.test(r['الحساب'] || ''));
    const byM = {}; cash.forEach(r => { const m = String(r['التاريخ'] || '').slice(0, 7); if (m) byM[m] = (byM[m] || 0) + num(r['مدين']) - num(r['دائن']); });
    out.cashflow = Object.keys(byM).sort().map(m => ({ 'الشهر': m, 'صافي حركة البنك/الخزينة': byM[m], 'المصدر': 'محسوب من سطور البنك والخزينة في القيود (ليس تقرير البرنامج)' }));
    const grp = (rows, nameK) => { const g = {}; (rows || []).forEach(r => { const n = String(r[nameK] || r['الاسم'] || 'غير محدد'); const a = g[n] = g[n] || { 'الاسم': n, 'عدد المستندات': 0, 'الإجمالي': 0, 'المدفوع': 0, 'المتبقي': 0, 'المصدر': 'محسوب من الفواتير/المستندات المسحوبة' }; a['عدد المستندات']++; a['الإجمالي'] += num(r['الإجمالي']); a['المدفوع'] += num(r['المدفوع']); a['المتبقي'] += num(r['المتبقي']) || (num(r['الإجمالي']) - num(r['المدفوع'])); }); return Object.values(g); };
    out.clistmt = grp(invRows, 'العميل'); out.supstmt = grp(expRows, 'العميل');
    out.accstmt = tb.map(r => ({ 'الحساب': r['الاسم'], 'الكود': r['الكود'], 'ختامي مدين': r['ختامي مدين'], 'ختامي دائن': r['ختامي دائن'], 'المصدر': 'محسوب من القيود المسحوبة' }));
    out.incomes = out.isr.filter(r => r['القسم'] === 'الإيرادات');
    return out;
  }
  async function pullAll(cfg, sel, years, intake, log, fetchFn, onStatus) {
    const marked = {}; const mark = (id, state, rows, msg) => { marked[id] = state; try { onStatus && onStatus(id, state, rows || 0, msg || ''); } catch (e) {} };
    let uid = null, okAny = false, jrows = null; const pulled = {};
    const cov = coverageFor(cfg.prog);
    if (cfg.prog === 'odoo') { const t = await test(cfg, fetchFn); uid = t.uid; log('✓ Odoo authenticate'); }
    const computedIds = ['tb', 'bsr', 'isr', 'cashflow', 'clistmt', 'supstmt', 'accstmt'];
    const order = ['coa', 'clients', 'suppliers', 'invoices', 'payments', 'products', 'stock', 'stores', 'costcenters', 'contracts', 'employees', 'payroll', 'assets', 'tax', 'treasuries', 'expenses', 'purchase_orders', 'journals'];
    for (const id of order) {
      if (!sel[id] && !(id === 'journals' && (sel.tb || sel.bsr || sel.isr || sel.cashflow || sel.accstmt))) continue;
      const c = cov.find(x => x.id === id);
      if (c && c.kind === 'unavailable') { log('— ' + cfg.prog + ' ' + id + ': غير متاح في API هذا البرنامج (' + c.source + ')'); mark(id, 'unavailable', 0, c.source); continue; }
      try {
        const raw = cfg.prog === 'odoo' ? await pullOdooTable(cfg, id, fetchFn, uid) : await pullRestTable(cfg, id, fetchFn, log);
        if (raw && raw.incomplete) { try { window.__RH_INCOMPLETE = raw.incompleteReason || 'مصدر ناقص (سقف السحب)'; } catch (e) {} mark(id, 'incomplete', raw.length, raw.incompleteReason || 'ناقص'); }
        let rows = id === 'journals' ? mapJournals(raw, cfg.prog) : mapSimple(id, raw);
        if (id === 'journals' && pulled.coa) { const byId={}, byCodeName={}, byCode={}, codeN={}; pulled.coa.forEach(r=>{ const c=String(r['كود الحساب']||'').trim(), n=String(r['اسم الحساب']||'').trim(), idv=String(r['معرف الحساب']??r.id??'').trim(); if(idv)byId[idv]=r; if(c&&n)byCodeName[c+'|'+n]=r; if(c){codeN[c]=(codeN[c]||0)+1;byCode[c]=r;} }); Object.keys(codeN).forEach(c=>{if(codeN[c]>1)delete byCode[c];}); rows.forEach(r => { const cr=byId[String(r['معرف الحساب']??'').trim()]||byCodeName[String(r['كود الحساب']||'').trim()+'|'+String(r['الحساب']||'').trim()]||byCode[String(r['كود الحساب']||'').trim()]; if(cr){ if(!r['نوع الحساب'])r['نوع الحساب']=cr['نوع الحساب']||''; if(!r['الحساب الأب'])r['الحساب الأب']=cr['الحساب الأب']||cr.Parent||cr.parent||''; if(!r['عمق الحساب'])r['عمق الحساب']=cr['عمق الحساب']||cr.Depth||cr.depth||cr.level||''; } }); } // z100 Odoo nature by account id/code+name; duplicate code in mixed charts never guessed
        pulled[id] = rows; if (id === 'journals') jrows = rows;
        if (rows.length) { okAny = true; await intake([new File([toCsv(rows)], cfg.prog + '-' + id + '.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' ' + id + ': ' + rows.length); mark(id, 'ok', rows.length, c ? c.source : ''); }
        else { log(cfg.prog + ' ' + id + ': empty (لا بيانات)'); mark(id, 'empty', 0, c ? c.source : ''); }
      } catch (e) {
        const m = String(e.message || e);
        if (/HTTP (403|404)/.test(m)) { log('— ' + cfg.prog + ' ' + id + ': غير متاح لهذا الحساب/المفتاح (' + m.slice(0, 60) + ') — البديل CSV'); mark(id, 'unavailable', 0, m.slice(0, 120)); }
        else { log('✗ ' + cfg.prog + ' ' + id + ': فشل — ' + m.slice(0, 140) + ' — CSV/script fallback available'); mark(id, 'fail', 0, m.slice(0, 140)); }
        if (/Failed to fetch|NetworkError|net/i.test(m)) { const er = new Error('CORS'); er.cors = true; er.partial = okAny; throw er; }
      }
    }
    if (sel.tb && jrows && jrows.length) {
      let n = 0;
      for (const yr of (years || []).concat([null])) {
        const rows = buildTB(jrows, yr);
        if (rows.length) { okAny = true; n += rows.length; await intake([new File([toCsv(rows)], cfg.prog + '-trial-balance' + (yr ? '-' + yr : '') + '.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' trial balance ' + (yr || 'cumulative') + ': ' + rows.length); }
      }
      mark('tb', n ? 'computed' : 'empty', n, 'محسوب من القيود: ' + (years || []).join(', ') + ' + تراكمي');
    } else if (sel.tb) { log('Trial balance: no journal lines pulled, so it cannot be computed. Upload a trial-balance CSV.'); mark('tb', 'fail', 0, 'لا قيود مسحوبة لحسابه'); }
    /* Wafeq/generic financial reports: try endpoint first, computed fallback. */
    for (const id of ['bsr', 'isr', 'cashflow']) {
      if (!sel[id]) continue;
      const c = cov.find(x => x.id === id);
      if (((c && c.kind === 'attempt') || (cfg.prog === 'generic' && new RegExp('(^|[,;\\n])\\s*' + id + '\\s*=').test(cfg.paths || ''))) && cfg.prog !== 'odoo') {
        try { const raw = await pullRestTable(cfg, id, fetchFn, log); const rows = mapSimple(id, raw);
          if (rows.length) { okAny = true; pulled[id] = rows; await intake([new File([toCsv(rows)], cfg.prog + '-' + id + '.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' ' + id + ' report: ' + rows.length); mark(id, 'ok', rows.length, c.source); continue; }
          log(cfg.prog + ' ' + id + ' report: empty, computing from journals');
        } catch (e) { log('— ' + cfg.prog + ' ' + id + ' report: ' + String(e.message || e).slice(0, 80) + '، سأحسبه من القيود'); }
      }
    }
    const comp = computedReports(jrows || [], pulled.invoices || [], pulled.expenses || [], pulled.coa || []);
    for (const id of computedIds.concat(['incomes'])) {
      if (id === 'tb' || !sel[id] || pulled[id]) continue;
      const rows = comp[id] || [];
      if (rows.length) { okAny = true; await intake([new File([toCsv(rows)], cfg.prog + '-' + id + '-computed.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' ' + id + ': محسوب من المسحوب (' + rows.length + ' سطر)'); mark(id, 'computed', rows.length, 'محسوب داخل الأداة من القيود/الفواتير، ليس تقرير البرنامج نفسه'); }
      else { log(cfg.prog + ' ' + id + ': لا بيانات لحسابه (اسحب القيود/الفواتير أولًا)'); mark(id, 'empty', 0, 'لا بيانات لحسابه'); }
    }
    // taxrep/exprep: Daftra-only reports. For other programs say so explicitly
    // (never silence, never a fake zero); generic pulls them only via a custom path.
    for (const id of ['taxrep', 'exprep']) {
      if (!sel[id] || marked[id]) continue;
      const c = cov.find(x => x.id === id);
      const custom = cfg.prog === 'generic' && new RegExp('(^|[,;\\n])\\s*' + id + '\\s*=').test(cfg.paths || '');
      if (custom) {
        try { const raw = await pullRestTable(cfg, id, fetchFn, log); const rows = mapSimple(id, raw);
          if (rows.length) { okAny = true; pulled[id] = rows; await intake([new File([toCsv(rows)], cfg.prog + '-' + id + '.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' ' + id + ': ' + rows.length); mark(id, 'ok', rows.length, 'مسار مخصص من الإعدادات'); }
          else { log(cfg.prog + ' ' + id + ': المسار المخصص رجّع فارغًا (لا بيانات، ليس صفرًا مؤكدًا)'); mark(id, 'empty', 0, 'المسار المخصص فارغ'); }
        } catch (e) { const m2 = String(e.message || e); log('✗ ' + cfg.prog + ' ' + id + ': فشل المسار المخصص — ' + m2.slice(0, 120)); mark(id, /HTTP (403|404)/.test(m2) ? 'unavailable' : 'fail', 0, m2.slice(0, 120)); }
      } else {
        const why = (c && c.source) || 'unavailable (no known endpoint for this program)';
        log('— ' + cfg.prog + ' ' + id + ': غير متاح من API هذا البرنامج (' + why + ') — البديل: الضريبة/المصروفات من المسحوب أو رفع CSV التقرير، ولن يظهر كصفر.');
        mark(id, 'unavailable', 0, why);
      }
    }
    if (sel.tax && !pulled.tax) { const tv = (pulled.invoices || []).reduce((a, r) => a + num(r['tax_amount'] ?? r['vat_amount'] ?? r['total_tax']), 0); if (tv) { await intake([new File([toCsv([{ 'إجمالي ضريبة الفواتير المسحوبة': tv, 'المصدر': 'محسوب من فواتير المبيعات' }])], cfg.prog + '-tax-computed.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' tax: محسوب من الفواتير ' + tv); mark('tax', 'computed', 1, 'VAT من الفواتير'); } }
    // No silence: every selected report ends with an explicit status + reason.
    Object.keys(sel || {}).forEach(id => { if (sel[id] && !marked[id]) { const c = cov.find(x => x.id === id); const why = c ? c.source : 'unavailable (not a report of this program)'; log('— ' + cfg.prog + ' ' + id + ': لم يُسحب (' + why + ')'); mark(id, 'unavailable', 0, why); } });
    return okAny;
  }
  function script(cfg) {
    if (cfg.prog === 'odoo') { odooNorm(cfg); return 'import os, requests, csv, json\n# Run on YOUR PC only. Set ODOO_API_KEY in an environment variable, never share it.\nBASE = "' + cleanBase(cfg.base || 'https://mycompany.odoo.com') + '"\nDB = "' + (cfg.org || 'mycompany') + '"\nUSER = "' + (cfg.user || 'your-login') + '"\nKEY = os.environ["ODOO_API_KEY"]\ndef rpc(service, method, args):\n    r = requests.post(BASE + "/jsonrpc", json={"jsonrpc": "2.0", "method": "call", "id": 1, "params": {"service": service, "method": method, "args": args}}, timeout=60)\n    r.raise_for_status(); j = r.json()\n    if j.get("error"): raise SystemExit(str(j["error"])[:300] + " -- Odoo Online external API needs the Custom plan")\n    return j["result"]\nuid = rpc("common", "authenticate", [DB, USER, KEY, {}])\nfor name, model, domain, fields in [("coa", "account.account", [], ["code", "name", "account_type"]), ("invoices", "account.move", [["move_type", "in", ["out_invoice", "out_refund", "in_invoice", "in_refund"]]], ["name", "invoice_date", "partner_id", "amount_untaxed", "amount_tax", "amount_total", "amount_residual", "payment_state", "state", "move_type"]), ("journals", "account.move.line", [["parent_state", "=", "posted"]], ["date", "move_id", "account_id", "name", "debit", "credit", "partner_id", "analytic_distribution"])]:\n    rows, offset = [], 0\n    while True:\n        page = rpc("object", "execute_kw", [DB, uid, KEY, model, "search_read", [domain], {"fields": fields, "limit": 1000, "offset": offset, "order": "id"}])\n        if not page: break\n        rows += page; offset += len(page)\n    if rows:\n        flat = [{k: (v if not isinstance(v, (dict, list)) else json.dumps(v, ensure_ascii=False)) for k, v in x.items()} for x in rows]\n        with open("odoo-%s.csv" % name, "w", newline="", encoding="utf-8-sig") as f:\n            w = csv.DictWriter(f, fieldnames=sorted({k for x in flat for k in x})); w.writeheader(); w.writerows(flat)\n    print(name, len(rows))\n'; }
    return 'import os, requests, csv, json\n# Run on YOUR PC only. Set the key in an environment variable, never share it.\nBASE = "' + cleanBase(cfg.base || '') + '"\nKEY = os.environ["ACCOUNTING_API_KEY"]\nHEADERS = {"Accept": "application/json", "' + (cfg.prog === 'qoyod' ? 'API-KEY' : (cfg.prog === 'generic' || cfg.prog === 'crm') ? (cfg.header || 'Authorization') : 'Authorization') + '": ' + (cfg.prog === 'wafeq' ? '"Api-Key " + KEY' : cfg.prog === 'zoho' ? '"Zoho-oauthtoken " + KEY' : 'KEY') + '}\nPATHS = ' + JSON.stringify(pathsFor(cfg)) + '\nfor name, path in PATHS.items():\n    rows, page, seen = [], 1, set()\n    while page <= 200:\n        sep = "&" if "?" in path else "?"\n        r = requests.get(BASE + path + sep + "page=" + str(page), headers=HEADERS, timeout=60)\n        r.raise_for_status(); j = r.json()\n        data = j if isinstance(j, list) else (j.get("data") or j.get("items") or j.get("results") or [])\n        if not data: break\n        fp = repr(data)\n        if fp in seen: break\n        seen.add(fp); rows += data; page += 1\n    if page > 200: print(name, "WARNING: stopped at safety cap 200 pages, data may be incomplete")\n    if rows:\n        flat = [{k: (v if not isinstance(v, (dict, list)) else json.dumps(v, ensure_ascii=False)) for k, v in x.items()} for x in rows]\n        with open("' + cfg.prog + '-%s.csv" % name, "w", newline="", encoding="utf-8-sig") as f:\n            w = csv.DictWriter(f, fieldnames=sorted({k for x in flat for k in x})); w.writeheader(); w.writerows(flat)\n    print(name, len(rows))\n';
  }
  const api = { PROGS, progOf, progBadge, TABLES, REPORTS, COV, coverageFor, computedReports, pathsFor, headersFor, mapJournals, buildTB, mapSimple, pullRestTable, pullOdooTable, odooCall, odooNorm, proxyNorm, ODOO_PLAN_MSG, ODOO_CORS_MSG, test, pullAll, script, items, flat };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  window.__APIPROV = api;
})();
