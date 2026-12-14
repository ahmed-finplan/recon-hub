/* connect-ui.js - connect to the accounting program API and pull tables into the shared store. The key lives only in the input box (memory), is never stored or logged. */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const ST = { diag: [], maps: { acc: {}, tre: {} }, prog: 'daftra', sub: '', host: 'daftra.com', base: '', user: '', org: '', proxy: '', header: 'Authorization', paths: '', sel: { tb: 1, coa: 1, clients: 1, suppliers: 1, invoices: 1, payments: 1, treasuries: 1, jrep: 1, journals: 0, isr: 1, bsr: 1, products: 1, stores: 1, stock: 1, staff: 1, purchase_orders: 1, expenses: 1, incomes: 1, accstmt: 1, clistmt: 1, supstmt: 1, cashflow: 1, costcenters: 1, contracts: 1, employees: 1, payroll: 1, assets: 1, tax: 1, taxrep: 1, exprep: 1 }, log: [], busy: false, cors: false, tbYears: [2024, 2025, new Date().getFullYear()] };
  const DAFTRA = [
    { id: 'tb', ar: 'ميزان المراجعة (الأهم)', en: 'Trial balance (most important)', path: '/reports/trial_balance_nets', special: 'tb' },
    { id: 'coa', ar: 'دليل الحسابات', en: 'Chart of accounts', path: '/journal_accounts.json', paged: 'limit' },
    { id: 'clients', ar: 'العملاء', en: 'Clients', path: '/clients.json', paged: 'limit' },
    { id: 'suppliers', ar: 'الموردين', en: 'Suppliers', path: '/suppliers.json', paged: 'limit' },
    { id: 'invoices', ar: 'الفواتير', en: 'Invoices', path: '/invoices.json', paged: 'limit' },
    { id: 'payments', ar: 'مدفوعات الفواتير', en: 'Invoice payments', path: '/invoice_payments.json', paged: 'limit' },
    { id: 'treasuries', ar: 'الخزائن والبنوك', en: 'Treasuries / banks', path: '/treasuries.json', paged: 'limit' },
    { id: 'jrep', ar: 'قيود اليومية من تقرير دفترة (مع مراكز التكلفة لكل سطر، الأفضل)', en: 'Journal lines from the Daftra report (cost center per line, best)', path: '/reports/journal_transactions', special: 'jrep' },
    { id: 'journals', ar: 'قيود اليومية (الطريقة القديمة، احتياطي)', en: 'Journals (old route, fallback)', path: '/journals.json', paged: 'limit' },
    { id: 'isr', ar: 'قائمة الدخل من دفترة', en: 'Income statement (Daftra report)', path: '/reports/income_statement', special: 'rep' },
    { id: 'bsr', ar: 'قائمة المركز المالي من دفترة', en: 'Balance sheet (Daftra report)', path: '/reports/balance_sheet', special: 'rep' },
    { id: 'products', ar: 'المنتجات', en: 'Products', path: '/products.json', paged: 'limit' },
    { id: 'stores', ar: 'المخازن', en: 'Stores', path: '/stores.json', paged: 'limit' },
    { id: 'stock', ar: 'حركات المخزون', en: 'Stock transactions', path: '/stock_transactions.json', paged: 'limit' },
    { id: 'purchase_orders', ar: 'أوامر الشراء (لتحليل الموردين والمخزون)', en: 'Purchase orders (supplier and stock analysis)', path: '/purchase_orders.json', paged: 'limit' },
    { id: 'expenses', ar: 'المصروفات', en: 'Expenses', path: '/expenses.json', paged: 'limit' },
    { id: 'incomes', ar: 'الإيرادات', en: 'Incomes', path: '/incomes.json', paged: 'limit' },
    { id: 'accstmt', ar: 'كشف حساب (محاولة: شركاء/عملاء/موردين، غير مؤكد المسار)', en: 'Account statement (attempt, path unconfirmed)', path: '/reports/account_statement', special: 'try' },
    { id: 'clistmt', ar: 'كشف عميل (محاولة، غير مؤكد المسار)', en: 'Client statement (attempt, path unconfirmed)', path: '/reports/client_statement', special: 'try' },
    { id: 'supstmt', ar: 'كشف مورد (محاولة، غير مؤكد المسار)', en: 'Supplier statement (attempt, path unconfirmed)', path: '/reports/supplier_statement', special: 'try' },
    { id: 'cashflow', ar: 'قائمة التدفقات النقدية من دفترة (محاولة)', en: 'Cash flow statement (attempt)', path: '/reports/cash_flow', special: 'rep' },
    { id: 'costcenters', ar: 'مراكز التكلفة (قائمة)', en: 'Cost centers list', path: '/cost_centers.json', paged: 'limit' },
    { id: 'contracts', ar: 'العقود والمشاريع (محاولة)', en: 'Contracts / projects (attempt)', path: '/contracts.json', paged: 'limit' },
    { id: 'employees', ar: 'الموظفين', en: 'Employees', path: '/staff.json', paged: 'limit' },
    { id: 'payroll', ar: 'الرواتب (غير متاح في API دفترة المعروف)', en: 'Payroll (no known Daftra API)', special: 'unavailable' },
    { id: 'assets', ar: 'الأصول الثابتة (محاولة)', en: 'Fixed assets (attempt)', path: '/fixed_assets.json', paged: 'limit' },
    { id: 'tax', ar: 'قائمة الضرائب المعرفة', en: 'Configured taxes list', path: '/taxes.json', paged: 'limit' },
    { id: 'taxrep', ar: 'تقرير الإقرار الضريبي من دفترة (مبيعات/مشتريات/أخرى لكل ربع، المصدر الأساسي للضرايب)', en: 'Daftra Tax Declaration report (sales/purchases/others per quarter, primary tax source)', path: '/reports/tax_declaration', special: 'taxrep' },
    { id: 'exprep', ar: 'تقرير المصروفات التفصيلي من دفترة (لكل سنة)', en: 'Daftra detailed expenses report (per year)', path: '/reports/expenses_details', special: 'exprep' },
    { id: 'staff', ar: 'الموظفين (أسماء وآخر دخول، لتقرير نشاط الموظفين)', en: 'Staff (names and last login, for the activity report)', path: '/staff.json', paged: 'limit' }
  ];
  const ccOf = o => { if (!o || typeof o !== 'object') return ''; for (const k in o) if (/cost_?cent|project|مشروع/i.test(k) && o[k] !== null && o[k] !== '' && typeof o[k] !== 'object') return o[k]; for (const k in o) if (/cost_?cent/i.test(k) && o[k] && typeof o[k] === 'object') return o[k].name || o[k].code || o[k].id || ''; return ''; };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function flat(o, pre, out) { out = out || {}; for (const k in o) { const v = o[k], key = pre ? pre + '.' + k : k; if (isObj(v)) flat(v, key, out); else if (Array.isArray(v)) out[key] = v.length && isObj(v[0]) ? JSON.stringify(v) : v.join('; '); else out[key] = v; } return out; }
  function items(j) { // find the records array in a response of any shape
    if (Array.isArray(j)) return j; if (!isObj(j)) return [];
    for (const k of ['data', 'items', 'results', 'rows']) if (Array.isArray(j[k])) return j[k]; for (const k in j) if (Array.isArray(j[k])) return j[k]; for (const k in j) if (isObj(j[k])) { const r = items(j[k]); if (r.length) return r; } return [];
  }
  const toCsv = rows => { const cols = []; rows.forEach(r => { for (const k in r) if (!cols.includes(k)) cols.push(k); }); const q = v => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; return '\ufeff' + [cols.map(q).join(',')].concat(rows.map(r => cols.map(c => q(r[c])).join(','))).join('\n'); };
  ST.coverage = (() => { try { return JSON.parse(localStorage.getItem('rh-pull-coverage-v1') || '{}'); } catch (e) { return {}; } })();
  const coId = () => { try { const a = window.__RHCO && window.__RHCO.active(); return a ? a.id : ''; } catch (e) { return ''; } };
  const covKey = prog => coId() ? prog + '|' + coId() : prog; // pull status is per company, never shared
  const mark = (prog, id, state, rows, msg) => { prog = covKey(prog); ST.coverage[prog] = ST.coverage[prog] || {}; ST.coverage[prog][id] = { state, rows: rows || 0, msg: String(msg || '').slice(0, 160), at: new Date().toISOString().slice(0, 16).replace('T', ' ') }; try { localStorage.setItem('rh-pull-coverage-v1', JSON.stringify(ST.coverage)); } catch (e) {} };
  const log = m => { if (ST.log.length && ST.log[ST.log.length - 1].startsWith('… ')) ST.log.pop(); ST.log.push(m); const l = document.getElementById('clog'); if (l) l.textContent = ST.log.join('\n'); };
  // Convert Daftra's English flat fields to the Arabic export shapes the accounting tabs read (field names are matched loosely; unverified on real data)
  function arabize(id, rows) {
    const pk = (o, re) => { const k = Object.keys(o).find(x => re.test(x) && o[x] !== null && o[x] !== ''); return k ? o[k] : ''; };
    if (id === 'coa') { const parents = new Set(rows.map(r => String(pk(r, /parent_?(account_)?id$/i))).filter(x => x && x !== '0')); return rows.map(r => { const idv = String(pk(r, /(^|\.)id$/)), lvl = pk(r, /(^|\.)level$/i); return Object.assign({ 'كود الحساب': pk(r, /(^|\.)(code|account_code)$/i), 'اسم الحساب': pk(r, /(^|\.)(name|account_name)$/i), 'نوع الحساب': /credit/i.test(String(pk(r, /(^|\.)(type|nature|account_type)$/i))) ? 'دائن' : 'مدين', 'مستوى الحساب': (parents.has(idv) ? 'حساب رئيسي' : 'حساب فرعي') + (lvl !== '' ? ' (مستوى ' + lvl + ')' : ''), 'عمق الحساب': lvl, 'مركز التكلفة': '' }, r); }); }
    if (id === 'clients') return rows.map(r => Object.assign({ 'الكود': pk(r, /(client_number|(^|\.)code|(^|\.)number)$/i) || pk(r, /(^|\.)id$/), 'الاسم': pk(r, /business_name$|(^|\.)name$|first_name$/i), 'التصنيف': pk(r, /category/i), 'المنطقة': pk(r, /(^|\.)(state|city)$/i), 'العنوان': pk(r, /address1$|(^|\.)address$/i), 'الهاتف': pk(r, /phone1$|(^|\.)phone$/i), 'جوال': pk(r, /mobile/i), 'نوع العميل': pk(r, /type$/i), 'تفاصيل العميل الضريبية': pk(r, /tax|vat|commercial|bn_number/i), 'جهة حكومية': '' }, r));
    if (id === 'suppliers') return rows.map(r => Object.assign({ 'الكود': pk(r, /(supplier_number|(^|\.)code|(^|\.)number)$/i) || pk(r, /(^|\.)id$/), 'الاسم': pk(r, /business_name$|(^|\.)name$|first_name$/i), 'الرقم الضريبي': pk(r, /tax|vat|commercial|bn_number/i), 'تعريف التسجيل': pk(r, /registration|commercial/i) || 'سجل تجاري', 'الهاتف': pk(r, /phone1$|(^|\.)phone$/i), 'العنوان': pk(r, /address1$|(^|\.)address$/i) }, r));
    return rows;
  }
  window.__arabize = arabize; window.__toCsv = toCsv;
  async function daftraFetch(url, hdr) { // direct first; on CORS/network failure, Ahmed's own read-only proxy (key passes through, never stored)
    if (ST._proxyOnly && ST.proxy) return proxyFetch(url, hdr);
    try { return await fetch(url, Object.assign({ cache: 'no-store' }, hdr)); } catch (e) { if (!ST.proxy) throw e; const r = await proxyFetch(url, hdr); ST._proxyOnly = true; log(T('الاتصال المباشر بدفترة فشل (CORS/شبكة)، أكمل عبر وسيطك قراءة فقط.', 'Direct Daftra call failed (CORS/network); continuing via your read-only proxy.')); return r; } }
  async function proxyFetch(url, hdr) { const proxy = String(ST.proxy || '').trim();
    return fetch(/^https?:\/\//i.test(proxy) ? proxy : 'https://' + proxy, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit', cache: 'no-store', body: JSON.stringify({ target: url, daftra: true, apikey: (hdr && hdr.headers && hdr.headers.apikey) || '' }) }); }
  async function pullTB(base, key, year) { // year: trial balance for that year (opening=before, movement=period, closing=after); no year = cumulative to today
    const H0 = { headers: { apikey: key, Accept: 'application/json' } }, today = new Date().toISOString().slice(0, 10);
    const dFrom = year ? year + '-01-01' : '2000-01-01', dTo = year ? (String(year) === today.slice(0, 4) ? today : year + '-12-31') : today;
    const q = extra => base + '/reports/trial_balance_nets?date_from=' + dFrom + '&date_to=' + dTo + '&accounts_display=display_all_accounts' + extra;
    let r = await daftraFetch(q(''), H0); if (!r.ok) { log('Trial balance' + (year ? ' ' + year : '') + ': HTTP ' + r.status + (r.status === 403 ? ' (needs Accounting plugin, View all journals permission, and a key enabled for machine access)' : '')); return null; }
    let j = await r.json(), d = j.data || j; const ml = d.meta && d.meta.max_level;
    if (ml && ml > 1) { r = await daftraFetch(q('&level=' + ml), H0); if (!r.ok) { log('Trial balance (level ' + ml + '): HTTP ' + r.status); return null; } j = await r.json(); d = j.data || j; }
    const g = (o, k) => (o && o[k] && +o[k]) || 0;
    return (d.rows || []).map(x => { const dr = g(x.after, 'debit'), cr = g(x.after, 'credit'), ob = g(x.before, 'debit'), oc = g(x.before, 'credit'), pd = g(x.period, 'debit'), pc = g(x.period, 'credit'); return { 'الاسم': x.name, 'الكود': x.code, 'نوع الحساب': x.type === 'account' ? 'حساب فرعي' : 'حساب رئيسي', 'سنة الميزان': year || '', 'من تاريخ': dFrom, 'إلى تاريخ': dTo, 'افتتاحي مدين': ob, 'افتتاحي دائن': oc, 'حركة مدين': pd, 'حركة دائن': pc, 'ختامي مدين': dr, 'ختامي دائن': cr, 'مدين': dr, 'دائن': cr, 'مدين قبل': ob, 'دائن قبل': oc, 'مدين الفترة': pd, 'دائن الفترة': pc }; });
  }

  const stripPct = s => String(s || '').split(/\)\s*,\s*/).map(x => x.replace(/\s*\(\s*\d+(\.\d+)?\s*%\s*\)?\s*$/, '').trim()).filter(Boolean).join(' + ');
  async function pullJrep(base, hdr, gf, sleep, key) {
    const today = new Date().toISOString().slice(0, 10), addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
    const grab = async (a, b, ccq) => {
      const r = await gf(base + '/reports/journal_transactions?from_date=' + a + '&to_date=' + b + (ccq || ''), hdr);
      if (r.status === 400) { let j = {}; try { j = await r.json(); } catch (e) { } const ve = j.validation_errors || {}; if (ve.rows || /more than/i.test(String(j.message || ''))) { if (a >= b) throw new Error(T('السحب وقف: يوم تجاوز الحد، ولم يتم حفظ دفتر ناقص. التاريخ: ', 'Pull stopped: daily limit exceeded; no partial ledger saved. Date: ') + a); const m = addD(a, Math.floor(diff(a, b) / 2)); return (await grab(a, m, ccq)).concat(await grab(addD(m, 1), b, ccq)); } throw new Error('400 ' + JSON.stringify(ve).slice(0, 200)); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(), d = j.data || j, out = []; if (!Array.isArray(d.currencies)) throw new Error(T('استجابة دفتر القيود غير مكتملة.', 'Journal-report response missing currency groups.')); d.currencies.forEach(c => { if (!Array.isArray(c.groups)) throw new Error('Incomplete journal currency group'); c.groups.forEach(g => { if (!Array.isArray(g.rows)) throw new Error('Incomplete journal row group'); g.rows.forEach(x => out.push({...x, rhReportCurrency: x.currency_code || c.currency_code || c.code || c.currency?.code || (typeof c.currency === 'string' ? c.currency : '')})); }); }); await sleep(300); return out;
    };
    const all = await grab('2015-01-01', today, '');
    log(T('سطور القيود من التقرير: ', 'Journal lines from the report: ') + all.length);
    let ccRows = null, form = '&cost_center_id[]=-2';
    for (const f of ['&cost_center_id[]=-2', '&cost_center_id=-2']) { try { ccRows = await grab('2015-01-01', today, f); form = f; break; } catch (e) { log(T('مراكز التكلفة: صيغة الطلب ', 'Cost centers: request form ') + f + ' → ' + String(e.message).slice(0, 80)); } }
    const km = {}; (ccRows || []).forEach(x => { const k = [x.id, x.account_id, +x.debit || 0, +x.credit || 0].join('|'); (km[k] = km[k] || []).push(x.cost_centers || ''); });
    if (ccRows) log(T('سطور بمراكز تكلفة: ', 'Lines with cost centers: ') + ccRows.length); else log(T('تعذّر سحب مراكز التكلفة من التقرير؛ ارفع تقرير مراكز التكلفة أو استخدم الطريقة القديمة.', 'Could not pull cost centers from the report; upload the cost-center report or use the old route.'));
    return all.map(x => { const k = [x.id, x.account_id, +x.debit || 0, +x.credit || 0].join('|'), raw = km[k] && km[k].length ? km[k].shift() : ''; return { 'التاريخ': x.date, 'رقم القيد': x.number, 'بيان القيد': x.description || '', 'معرف الحساب': x.account_id, 'الحساب': x.account || '', 'كود الحساب': x.account_code || '', 'مدين': x.debit ?? '', 'دائن': x.credit ?? '', 'بيان السطر': x.description || '', 'مركز التكلفة': stripPct(raw), 'نسبة مركز التكلفة': raw, 'نوع المصدر': x.source_type || '', 'رقم المصدر': x.entity_id || '', 'عملة القيد': x.rhReportCurrency || '' }; });
  }
  async function pullRep(base, hdr, gf, t, year) {
    const today = new Date().toISOString().slice(0, 10), y0 = today.slice(0, 4) + '-01-01';
    const r = await gf(base + t.path + '?date_from=' + (year ? year + '-01-01' : (t.id === 'isr' ? y0 : '2000-01-01')) + '&date_to=' + (year && String(year) !== today.slice(0, 4) ? year + '-12-31' : today) + '&accounts_display=display_accounts_with_transactions', hdr);
    if (!r.ok) { log(t.en + ': HTTP ' + r.status + (r.status === 403 || r.status === 404 ? T(' (غير متاح لهذا المفتاح أو الحساب)', ' (not available for this key or account)') : '')); return null; }
    const j = await r.json(), d = j.data || j, out = [];
    // Daftra report value shapes vary: value may be a number, {value}, {balance},
    // or only debit/credit fields exist (value present but 0). Extract robustly;
    // credit-nature codes 2/3/4 are positive as credit-debit, others debit-credit.
    const num = v => { if (v === null || v === undefined || v === '') return NaN; if (typeof v === 'object') { for (const k of ['value', 'balance', 'amount', 'total', 'net', 'closing_balance', 'closing']) if (v[k] !== undefined) { const n = num(v[k]); if (!isNaN(n)) return n; } return NaN; } const n = +String(v).replace(/[,\s]/g, ''); return isNaN(n) ? NaN : n; };
    const valOf = (a, g) => { let v = NaN; for (const k of ['value', 'balance', 'amount', 'total_value', 'total', 'net', 'closing_balance', 'closing', 'balance_value']) { if (a[k] !== undefined) { v = num(a[k]); if (!isNaN(v) && v !== 0) break; } }
      const dr = num(a.debit !== undefined ? a.debit : a.debit_balance), cr = num(a.credit !== undefined ? a.credit : a.credit_balance);
      if ((isNaN(v) || v === 0) && (!isNaN(dr) || !isNaN(cr))) { const code = String(a.code || a.account_code || ''); const creditNature = /^[234]/.test(code) || /خصوم|التزامات|حقوق|إيراد|liab|equity|revenue|income/i.test(String((g && (g.title || g.key)) || '')); v = creditNature ? (cr || 0) - (dr || 0) : (dr || 0) - (cr || 0); }
      return isNaN(v) ? '' : v; };
    const kids = a => a.children || a.items || a.sub_accounts || a.accounts || a.rows || [];
    const walk = (g, a, lvl) => { out.push({ 'القسم': g.title || g.name || g.key || '', 'الكود': a.code || a.account_code || '', 'الاسم': a.name || a.account_name || a.title || '', 'المستوى': a.level === null || a.level === undefined ? lvl : a.level, 'القيمة': valOf(a, g), 'مدين': num(a.debit) || '', 'دائن': num(a.credit) || '', 'سنة التقرير': year || '' }); kids(a).forEach(c => walk(g, c, lvl + 1)); };
    const groups = d.groups || d.sections || d.data_groups || (Array.isArray(d.rows) ? [{ title: '', accounts: d.rows }] : []) || [];
    groups.forEach(g => { (g.accounts || g.items || g.rows || g.children || []).forEach(a => walk(g, a, 0)); const tv = valOf({ value: g.total !== undefined ? g.total : (g.total_value !== undefined ? g.total_value : g.totals) }, g); out.push({ 'القسم': g.title || g.name || g.key || '', 'الكود': '', 'الاسم': g.total_title || g.total_name || ('إجمالي ' + (g.title || g.name || '')), 'المستوى': 0, 'القيمة': tv, 'سنة التقرير': year || '' }); });
    const nt = d.net_total || d.net || d.grand_total;
    if (nt !== undefined && nt !== null) out.push({ 'القسم': '', 'الكود': '', 'الاسم': (nt && nt.title) || 'الصافي', 'المستوى': 0, 'القيمة': valOf(isObj(nt) ? nt : { value: nt }, null), 'سنة التقرير': year || '' });
    if (out.length && !out.some(x => Math.abs(+x['القيمة'] || 0) > 0.5)) log(t.en + (year ? ' ' + year : '') + ': ' + T('كل القيم صفر في رد دفترة (شكل الرد مختلف أو سنة قبل بداية النشاط)؛ المقارنة ستستخدم ميزان المراجعة بدلًا منه.', 'all values zero in the Daftra response (different shape or a pre-trading year); comparison will use the trial balance instead.'));
    return out;
  }
  window.__CONNRESET = () => { ST.log = []; ST.diag = []; ST.maps = { acc: {}, tre: {} }; ST.payRows = null; ST.jrepOk = false; ST.cors = false; };
  window.__CONNSET = (sub, host, key, cfg) => { ST.sub = sub || ''; if (host) ST.host = host; ST._key = key || ''; if (cfg) { ST.prog = cfg.prog || 'daftra'; ST.base = cfg.base || ''; ST.user = cfg.user || ''; ST.org = cfg.org || ''; ST.proxy = cfg.proxy || ''; ST.header = cfg.header || 'Authorization'; ST.paths = cfg.paths || ''; } };
  async function pullTaxRep(base, hdr, gf, years) {
    const today = new Date().toISOString().slice(0, 10), out = [];
    for (const y of years) for (let q = 1; q <= 4; q++) {
      const a = y + '-' + String((q - 1) * 3 + 1).padStart(2, '0') + '-01';
      const b = new Date(Date.UTC(+y, q * 3, 0)).toISOString().slice(0, 10);
      if (a > today) continue;
      const r = await gf(base + '/reports/tax_declaration?date_from=' + a + '&date_to=' + b + '&invoice_type=accrual&currency=-1', hdr);
      if (!r.ok) { log('Tax declaration ' + y + ' Q' + q + ': HTTP ' + r.status + (r.status === 403 ? T(' (يحتاج صلاحية عرض كل تقارير الضرائب)', ' (needs View all tax reports permission)') : '')); continue; }
      const j = await r.json(), d = j.data || j;
      const push = (sec, rows, baseK, vatK) => (rows || []).forEach(x => out.push({ 'من تاريخ': a, 'إلى تاريخ': b, 'الربع': q, 'القسم': sec, 'معرف الضريبة': x.tax_id, 'اسم الضريبة': x.tax_name || x.label || '', 'النسبة': x.tax_rate, 'المبلغ': +x[baseK] || 0, 'التعديلات': +x.edits || 0, 'الضريبة': +x[vatK] || 0, 'المصدر': 'تقرير الإقرار الضريبي من دفترة /reports/tax_declaration' }));
      push('sales', d.sales && d.sales.rows, 'sales', 'tax_due');
      push('purchases', d.purchases && d.purchases.rows, 'purchases', 'payable_tax');
      push('others', d.others && d.others.rows, 'taxable_amount', 'tax');
      if (d.totals && d.totals.net_tax !== undefined) out.push({ 'من تاريخ': a, 'إلى تاريخ': b, 'الربع': q, 'القسم': 'net', 'معرف الضريبة': '', 'اسم الضريبة': 'صافي الضريبة من دفترة', 'النسبة': '', 'المبلغ': 0, 'التعديلات': 0, 'الضريبة': +d.totals.net_tax || 0, 'المصدر': 'تقرير الإقرار الضريبي من دفترة /reports/tax_declaration' });
    }
    return out;
  }
  async function pullExpRep(base, hdr, gf, years) {
    const today = new Date().toISOString().slice(0, 10), out = [];
    for (const y of years) {
      const a = y + '-01-01', b = String(y) === today.slice(0, 4) ? today : y + '-12-31';
      if (a > today) continue;
      const r = await gf(base + '/reports/expenses_details?group_by=Category&from_date=' + a + '&to_date=' + b + '&currency=All', hdr);
      if (!r.ok) { log('Expenses details ' + y + ': HTTP ' + r.status); continue; }
      const j = await r.json();
      items(j).forEach(x => out.push(Object.assign({ 'من تاريخ': a, 'إلى تاريخ': b, 'المصدر': 'تقرير المصروفات التفصيلي من دفترة /reports/expenses_details' }, flat(x))));
    }
    return out;
  }
  async function pullTry(base, hdr, gf, t) { const today = new Date().toISOString().slice(0, 10); const r = await gf(base + t.path + '?date_from=2015-01-01&date_to=' + today, hdr); if (!r.ok) { log(t.en + ': HTTP ' + r.status + T(' (المسار غير متاح لهذا الحساب/المفتاح؛ البديل: قيد الافتتاحي من القيود أو ملف ميزان المراجعة)', ' (path unavailable for this account/key; fallback: opening entries from journal or trial-balance file)')); return null; } const j = await r.json(); const its = items(j); return its.length ? its.map(x => flat(x)) : null; }
  window.__DAF = { pullTaxRep: (...a) => pullTaxRep(...a), pullExpRep: (...a) => pullExpRep(...a), pullJrep: (...a) => pullJrep(...a), pullRep: (...a) => pullRep(...a), pullTB: (...a) => pullTB(...a), pullTry: (...a) => pullTry(...a) };
  const clearKey = () => { ST._key = ''; const k = document.getElementById('ckey'); if (k) k.value = ''; }; // ST._key feeds the rendered value=, so clearing the input alone would resurrect the key on re-render
  const rememberedKey = () => { try { const c = window.__RHCO && window.__RHCO.conn && window.__RHCO.conn(); return c && c.prog === ST.prog ? (c.key || '') : ''; } catch (e) { return ''; } }; // settings key (remembered, masked) reused in the pull form — live trial showed the field empty despite a remembered key
  const cfgNow = () => ({ prog: ST.prog, base: ST.base, user: ST.user, org: ST.org, proxy: ST.proxy, header: ST.header, paths: ST.paths, key: ((document.getElementById('ckey') || {}).value || ST._key || rememberedKey() || '').trim() });
  async function testConn() {
    const cfg = cfgNow();
    if (cfg.prog === 'daftra') return H().toast(T('اختبار دفترة من الإعدادات، أو اضغط اسحب الكل.', 'Test Daftra in Settings, or press Pull all.'));
    if (!cfg.key) { const cn = cfg.prog === 'zoho' && window.__RHCO && window.__RHCO.conn ? window.__RHCO.conn() : null;
      if (cn && (cn.zClientId || cn.zSecret || cn.zCode || cn.org)) return H().toast(T('إعدادات Zoho محفوظة (Client/Secret/Code/Organization). اضغط «تبديل كود Zoho» للحصول على Access Token ثم اختبار الاتصال.', 'Zoho settings are saved. Press Exchange Zoho code to get the access token, then Test.'));
      return H().toast(T('اكتب المفتاح أو التوكن أولًا (مخفي، لا يُحفظ هنا).', 'Enter the key/token first (masked, not stored here).')); }
    ST.log = []; window.__render();
    try { const r = await window.__APIPROV.test(cfg); log('✓ ' + cfg.prog + ' test connection OK' + (r.rows !== undefined ? ' (clients: ' + r.rows + ')' : '')); H().toast(T('✅ الاتصال سليم (قراءة فقط).', '✅ Connection works (read only).')); }
    catch (e) { ST.cors = /Failed to fetch|NetworkError|net/i.test(String(e.message)); log(cfg.prog + ' test: ' + String(e.message || e).slice(0, 320) + T(' — البديل: CSV أو السكربت المحلي.', ' — Fallback: CSV or local script.')); if (cfg.prog === 'odoo' && /خطة Odoo|CORS|Failed to fetch/i.test(String(e.message))) ST.cors = true; }
    window.__render();
  }
  const saveRefresh = (files, rows) => { try { const all = JSON.parse(localStorage.getItem('rh-last-refresh-v1') || '{}'); all[coId()] = { at: new Date().toLocaleString('ar-EG'), files, rows }; localStorage.setItem('rh-last-refresh-v1', JSON.stringify(all)); } catch (e) {} };
  async function pullGeneric() {
    if (window.__RHCO && !window.__RHCO.allow()) return H().toast(T('الشركة المحددة غير مفعّلة. فعّلها من الإعدادات أولًا.', 'The selected company is not activated. Activate it in Settings first.'));
    const cfg = cfgNow();
    if (!cfg.key) { const cn = cfg.prog === 'zoho' && window.__RHCO && window.__RHCO.conn ? window.__RHCO.conn() : null;
      if (cn && (cn.zClientId || cn.zSecret || cn.zCode || cn.org)) return H().toast(T('إعدادات Zoho محفوظة. اضغط «تبديل كود Zoho» للحصول على Access Token أولًا ثم جلب البيانات.', 'Zoho settings saved. Exchange the Zoho code for an access token first, then Pull.'));
      return H().toast(T('اكتب المفتاح أو التوكن أولًا.', 'Enter the key/token first.')); }
    ST.busy = true; ST.log = []; ST.cors = false; window.__render();
    const pullCo = coId(), stale = () => coId() !== pullCo;
    try {
      const staged = []; let stagedRows = 0;
      const ok = await window.__APIPROV.pullAll(cfg, ST.sel, ST.tbYears, f => { if (!stale()) staged.push(...f); return Promise.resolve(); }, log, null, (id, state, rows, msg) => { if (!stale()) { mark(cfg.prog, id, state, rows, msg); if (state === 'ok' || state === 'computed') stagedRows += rows || 0; } });
      if (ok && staged.length && !stale()) { await window.__INTAKE.replaceProgram(staged, cfg.prog); saveRefresh(staged.length, stagedRows); }
      if (stale()) { log(T('تغيّرت الشركة أثناء السحب: أُلغي إدخال بيانات الشركة السابقة.', 'Company changed during pull: previous company data was not loaded.')); return; }
      if (ok) { H().toast(T('تم السحب. افتح أي تبويب.', 'Pulled. Open any tab.')); H().S.tab = 'home'; }
    } catch (e) { if (e.cors) { ST.cors = true; log(T('المتصفح منع الاتصال المباشر (CORS). استخدم السكربت المحلي أو ارفع CSV.', 'Browser blocked the direct call (CORS). Use the local script or upload CSV.')); } else log(String(e.message || e)); }
    finally { clearKey(); ST.busy = false; window.__render(); }
  }
  async function pull() {
    if (ST.prog !== 'daftra') return pullGeneric();
    if (window.__RHCO && !window.__RHCO.allow()) return H().toast(T('الشركة المحددة غير مفعّلة. فعّلها من الإعدادات أولًا.', 'The selected company is not activated. Activate it in Settings first.'));
    const key = (((document.getElementById('ckey') || {}).value) || ST._key || rememberedKey() || '').trim(), sub = ST.sub.trim().replace(/^https?:\/\//, '').replace(/\..*$/, '');
    if (!sub || !key) return H().toast(T('اكتب النطاق الفرعي ومفتاح الـ API', 'Enter the subdomain and API key'));
    ST.busy = true; ST.jrepOk = false; ST.log = []; ST.cors = false; ST.diag = []; ST.payRows = null; ST.maps = { acc: {}, tre: {} }; window.__render();
    const pullCo = coId(), stale = () => coId() !== pullCo, staged = [], intakeCo = f => { if (!stale()) staged.push(...f); return Promise.resolve(); }; // collect first, replace atomically at the end: edits/deletes in Daftra show, a failed pull keeps old data
    const base = 'https://' + sub + '.' + ST.host + '/api2'; let okAny = false;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const viaDaftraProxy = async (url, hdr) => { const proxy = String(ST.proxy || '').trim(); if (!proxy) throw new Error('net');
      const r = await fetch(/^https?:\/\//i.test(proxy) ? proxy : 'https://' + proxy, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit', cache: 'no-store', body: JSON.stringify({ target: url, daftra: true, apikey: (hdr && hdr.headers && hdr.headers.apikey) || key }) });
      if (!r.ok && r.status >= 500) throw new Error('proxy HTTP ' + r.status); ST._viaProxy = true; return r; };
    const gfetch = async (url, hdr, tries) => { tries = tries || 5; let last = null;
      if (ST._proxyOnly && ST.proxy) return viaDaftraProxy(url, hdr);
      for (let i = 0; i < tries; i++) { try { const r = await daftraFetch(url, hdr); if (r.status !== 429 && r.status < 500) return r; last = r; } catch (e) { last = null; break; } if (i < tries - 1) await sleep(Math.min(1500 * Math.pow(2, i), 12000)); }
      if (last) return last;
      if (ST.proxy) { const r = await viaDaftraProxy(url, hdr); ST._proxyOnly = true; log(T('الاتصال المباشر بدفترة فشل (CORS/شبكة)، أكمل عبر وسيطك قراءة فقط.', 'Direct Daftra call failed (CORS/network); continuing via your read-only proxy.')); return r; }
      throw new Error('net'); };
    try {
      for (const t of DAFTRA.filter(x => ST.sel[x.id] || (x.id === 'journals' && ST.sel.jrep))) {
        if (stale()) { log(T('تغيّرت الشركة أثناء السحب: توقف السحب ولم تدخل بيانات الشركة السابقة.', 'Company changed during pull: stopped, previous company data not loaded.')); okAny = false; break; }
        if (t.special === 'unavailable') { log('— ' + t.en + ': غير متاح في API هذا البرنامج، ارفع CSV الرواتب.'); mark('daftra', t.id, 'unavailable', 0, 'لا API رواتب معروف في دفترة'); continue; }
        if (t.id === 'journals' && ST.jrepOk) { log(T('قيود اليومية القديمة تم تخطيها لأن تقرير القيود نجح.', 'Old journals pull skipped because the journal report worked.')); continue; }
        if (t.special === 'jrep') { try { const rows = await pullJrep(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, sleep, key); if (rows && rows.length) { okAny = true; ST.jrepOk = true; await intakeCo([new File([toCsv(rows)], 'daftra-journals.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + rows.length + ' ' + T('سطر', 'lines')); mark('daftra', 'journals', 'ok', rows.length, t.path); } else { mark('daftra', 'journals', 'fail', 0, 'تقرير القيود فارغ/فشل، جرّب الطريقة القديمة'); log(t.en + ': ' + T('فارغ أو فشل، سأستخدم الطريقة القديمة.', 'empty or failed; using the old route.')); } } catch (e) { log(t.en + ': ' + String(e.message || e).slice(0, 120) + T(' (سأستخدم الطريقة القديمة)', ' (falling back to the old route)')); if (/Failed to fetch|NetworkError|net/i.test(String(e.message))) { ST.cors = true; } } continue; }
        if (t.special === 'taxrep' || t.special === 'exprep') { try { const rows = t.special === 'taxrep' ? await pullTaxRep(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, ST.tbYears) : await pullExpRep(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, ST.tbYears); if (rows && rows.length) { okAny = true; await intakeCo([new File([toCsv(rows)], 'daftra-' + t.id + '.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + rows.length + ' ' + T('سطر', 'lines')); mark('daftra', t.id, 'ok', rows.length, t.path); } else { mark('daftra', t.id, 'unavailable', 0, t.path + ' فارغ/غير متاح'); log(t.en + ': ' + T('فارغ أو غير متاح لهذا المفتاح؛ تقرير الضرايب سيرجع للقيود.', 'empty or unavailable for this key; tax report falls back to journals.')); } } catch (e) { mark('daftra', t.id, 'fail', 0, t.path + ' فشل الطلب'); log(t.en + ': ' + T('فشل الطلب؛ البديل القيود.', 'request failed; fallback journals.')); } continue; }
        if (t.special === 'try') { try { const rows = await pullTry(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, t); if (rows && rows.length) { okAny = true; await intakeCo([new File([toCsv(rows)], 'daftra-' + t.id + '.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + rows.length + ' ' + T('سطر', 'lines')); mark('daftra', t.id, 'ok', rows.length, t.path); } else { mark('daftra', t.id, 'unavailable', 0, t.path + ' لا بيانات/غير متاح لهذا الحساب'); log(t.en + ': ' + T('لا بيانات؛ البديل قيد الافتتاحي/ملف الميزان.', 'no data; fallback opening entries/trial file.')); } } catch (e) { mark('daftra', t.id, 'unavailable', 0, t.path + ' فشل الطلب'); log(t.en + ': ' + T('فشل الطلب؛ البديل قيد الافتتاحي/ملف الميزان.', 'request failed; fallback opening entries/trial file.')); } continue; }
        if (t.special === 'rep') { for (const yr of [null].concat(ST.tbYears)) { try { const rows = await pullRep(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, t, yr); if (rows && rows.length) { okAny = true; await intakeCo([new File([toCsv(rows)], 'daftra-' + t.id + (yr ? '-' + yr : '') + '.csv', { type: 'text/csv' })]); log('✓ ' + t.en + (yr ? ' ' + yr : '') + ': ' + rows.length + ' ' + T('سطر', 'lines')); mark('daftra', t.id, 'ok', rows.length, t.path + (yr ? ' ' + yr : '')); } else mark('daftra', t.id, 'unavailable', 0, t.path + (yr ? ' ' + yr : '') + ' فارغ/غير متاح'); } catch (e) { mark('daftra', t.id, 'fail', 0, t.path + ' فشل الطلب'); log(t.en + (yr ? ' ' + yr : '') + ': ' + T('فشل الطلب', 'request failed')); } } continue; }
        if (t.special === 'tb') { let tbAny = false; for (const yr of ST.tbYears.concat([null])) { try { const rows = await pullTB(base, key, yr); if (rows && rows.length) { okAny = true; tbAny = true; await intakeCo([new File([toCsv(rows)], yr ? 'daftra-trial-balance-' + yr + '.csv' : 'daftra-trial-balance.csv', { type: 'text/csv' })]); log('✓ ' + (yr ? T('ميزان مراجعة ', 'Trial balance ') + yr + ' (' + yr + '-01-01 ← ' + yr + '-12-31): ' : t.en + ': ') + rows.length + ' ' + T('حساب (افتتاحي/حركة/ختامي)', 'accounts (opening/movement/closing)')); } else log(T('ميزان ', 'Trial balance ') + (yr || '') + ': ' + T('فارغ أو فشل؛ الافتتاحي سيؤخذ من قيد الرصيد الافتتاحي في القيود إن وُجد.', 'empty or failed; opening will come from opening entries in the journal if present.')); } catch (e) { ST.cors = true; log(t.en + ': ' + T('المتصفح منع الطلب (CORS أو الشبكة).', 'Blocked by the browser (CORS or network).')); break; } } mark('daftra', 'tb', tbAny ? 'ok' : 'fail', tbAny ? 1 : 0, 'سنين: ' + ST.tbYears.join(', ') + ' + تراكمي'); if (!tbAny) log(T('تنبيه: لم يُسحب أي ميزان؛ ارفع ملف ميزان مراجعة فيه مدين قبل/دائن قبل أو تأكد من قيود الافتتاحي.', 'Warning: no trial balance pulled; upload a trial-balance file with opening debit/credit or check opening entries.')); continue; }
        let all = [], raw = [], page = 1, lastKeys = '', httpErr = '', seen = new Set(), pc = 0, total = 0, dupStop = false;
        const idOf = x => { if (isObj(x)) { if (x.id !== undefined) return 'i' + x.id; for (const k in x) if (isObj(x[k]) && x[k].id !== undefined) return k + x[k].id; } return JSON.stringify(x); };
        const isCost = t.id === 'cost', hdr = { headers: { apikey: key, Accept: 'application/json' } };
        try {
          for (; page <= 200; page++) {
            const u = (isCost ? base.replace(/\/api2$/, '/v2/api/entity') : base) + t.path + '?page=' + page + '&' + (t.paged === 'limit' ? 'limit=100' : 'per_page=100');
            const r = await gfetch(u, hdr);
            if (!r.ok) { httpErr = 'HTTP ' + r.status; log(t.en + ': HTTP ' + r.status + (r.status === 401 || r.status === 403 ? ' (key or permission)' : r.status === 404 ? ' (path not found: ' + t.path + ')' : '')); break; }
            const jj = await r.json(); lastKeys = isObj(jj) ? Object.keys(jj).join(',') : 'array'; const its = items(jj); if (page === 1 && !its.length) log(t.en + ': ' + T('رد فارغ. مفاتيح الرد: ', 'empty response. Response keys: ') + lastKeys);
            const pg = isObj(jj) ? (jj.pagination || (isObj(jj.data) && jj.data.pagination) || jj.meta || null) : null; if (pg) { pc = +(pg.page_count || pg.pageCount || pg.last_page || pc) || pc; total = +(pg.total_results || pg.total || total) || total; }
            let fresh = 0; its.forEach(x => { const k = idOf(x); if (seen.has(k)) return; seen.add(k); fresh++; raw.push(x); all.push(flat(x)); });
            log('… ' + t.en + ': ' + T('صفحة ', 'page ') + page + (pc ? '/' + pc : '') + ' (' + all.length + (total ? '/' + total : '') + ')');
            if (!its.length) break; if (!fresh) { dupStop = true; break; } if (pc && page >= pc) break; if (total && all.length >= total) break;
            await new Promise(r => setTimeout(r, 250));
          }
        } catch (e) { ST.cors = true; log(t.en + ': ' + T('المتصفح منع الطلب (CORS أو الشبكة).', 'Blocked by the browser (CORS or network).')); break; }
        if (total && all.length !== total) log(t.en + ': ' + T('تنبيه: العدد المسحوب ', 'warning: pulled ') + all.length + T(' والإجمالي في الرد ', ' but the response total is ') + total);
        if (ST.log.length && ST.log[ST.log.length - 1].startsWith('… ')) ST.log.pop();
        if (dupStop) log(t.en + ': ' + T('توقف السحب لأن الصفحة تكررت (تم حذف المكرر).', 'stopped because a page repeated (duplicates removed).'));
        const pick = (o, re) => { const k = Object.keys(o).find(x => re.test(x)); return k ? o[k] : ''; };
        if (t.id === 'coa') all.forEach(r => { const id = pick(r, /(^|\.)id$/), nm = pick(r, /(^|\.)name$/), cd = pick(r, /(^|\.)code$/); if (id !== '') ST.maps.acc[id] = { name: nm, code: cd }; });
        if (t.id === 'treasuries') all.forEach(r => { const id = pick(r, /(^|\.)id$/), nm = pick(r, /(^|\.)name$/); if (id !== '') ST.maps.tre[id] = nm; });
        const jtag = {}; if (t.id === 'journals' && raw.length) {
          let ids = ((document.getElementById('ccids') || {}).value || '').split(/[,،\s]+/).filter(x => /^\d+$/.test(x)); const ccn = {};
          if (!ids.length) { // 1) try the cost-center list; 2) probe IDs with the journals filter
            try { const r = await daftraFetch(base.replace(/\/api2$/, '/v2/api/entity') + '/cost_center?page=1&per_page=100', hdr); if (r.ok) { const jj = await r.json(); items(jj).forEach(x => { const f = flat(x), id = pick(f, /(^|\.)id$/), nm = pick(f, /(^|\.)name$/); if (id !== '') { ids.push(String(id)); ccn[id] = nm; } }); log(T('مراكز التكلفة من القائمة: ', 'Cost centers from the list: ') + ids.length); } else log(T('قائمة مراكز التكلفة غير متاحة بهذا المفتاح (HTTP ', 'Cost-center list not available with this key (HTTP ') + r.status + T('). سأكتشفها من القيود.', '). Discovering from journals.')); } catch (e) { log(T('قائمة مراكز التكلفة لم تُجلب. سأكتشفها من القيود.', 'Cost-center list failed. Discovering from journals.')); }
            if (!ids.length) { for (let cid = 1; cid <= 60; cid++) { try { const r = await gfetch(base + '/journals.json?limit=1&page=1&cost_center=' + cid, hdr); if (!r.ok) { log(T('الاكتشاف توقف عند الرقم ', 'Discovery stopped at id ') + cid + ' (HTTP ' + r.status + ')'); break; } const jj = await r.json(); if (items(jj).length) ids.push(String(cid)); log('… ' + T('اكتشاف مراكز التكلفة ', 'discovering cost centers ') + cid + '/60 (' + ids.length + ')'); await new Promise(r => setTimeout(r, 200)); } catch (e) { break; } } if (ST.log.length && ST.log[ST.log.length - 1].startsWith('… ')) ST.log.pop(); log(T('مراكز تكلفة مكتشفة من القيود: ', 'Cost centers discovered from journals: ') + ids.join(',') + T(' (بدون أسماء، تظهر كـ «مركز N»)', ' (no names, shown as "Center N")')); }
          }
          const failedCc = []; const pullCc = async cid => { let n = 0; const seenPg = new Set(); for (let pg = 1; pg <= 200; pg++) { const r = await gfetch(base + '/journals.json?limit=100&page=' + pg + '&cost_center=' + cid, hdr); if (!r.ok) throw new Error('HTTP ' + r.status); const jj = await r.json(); const its = items(jj); const fp = JSON.stringify(its.map(x => (x.Journal || x).id)); if (its.length && seenPg.has(fp)) { log('cost_center=' + cid + ': ' + T('توقفت الصفحات عند صفحة مكررة (لا بتر عند صفحة صغيرة).', 'stopped at a repeated page (no small-page truncation).')); break; } seenPg.add(fp); its.forEach(x => { const J = x.Journal || x; jtag[J.id] = (jtag[J.id] ? jtag[J.id] + ' + ' : '') + (ccn[cid] || 'مركز ' + cid); n++; }); const pgi = isObj(jj) ? jj.pagination : null; if (!its.length || (pgi && +pgi.page_count && pg >= +pgi.page_count)) break; if (pg === 200) { try { window.__RH_INCOMPLETE = 'Daftra cost_center=' + cid + ' وقف عند سقف 200 صفحة — المصدر ناقص'; } catch (e) {} log('cost_center=' + cid + ': ' + T('تنبيه: وقف عند سقف الأمان 200 صفحة، البيانات ناقصة والتصدير محجوب.', 'warning: stopped at the 200-page safety cap, data incomplete, export blocked.')); } await sleep(350); } return n; };
          for (const cid of ids) { try { const n = await pullCc(cid); log((ccn[cid] || 'cost_center=' + cid) + ': ' + n + ' ' + T('قيد موسوم', 'journals tagged')); } catch (e) { failedCc.push(cid); log('cost_center=' + cid + ': ' + T('فشل الطلب، سأعيد المحاولة', 'request failed, will retry')); } await sleep(300); }
          if (failedCc.length) { log(T('إعادة محاولة ' + failedCc.length + ' مركز بعد انتظار 15 ثانية (الخادم قد يحدّ من عدد الطلبات)…', 'Retrying ' + failedCc.length + ' cost centers after a 15 s pause (the server may limit request rate)…')); await sleep(15000); const still = []; for (const cid of failedCc) { try { const n = await pullCc(cid); log((ccn[cid] || 'cost_center=' + cid) + ': ' + n + ' ' + T('قيد موسوم', 'journals tagged')); } catch (e) { still.push(cid); } await sleep(800); } if (still.length) log(T('تعذّر سحب هذه المراكز (حدّ الطلبات على الخادم): ', 'Could not pull these cost centers (server rate limit): ') + still.join(',') + T('. أعد السحب بعد دقائق أو ارفع تقرير مراكز التكلفة.', '. Pull again in a few minutes or upload the cost-center report.')); } }
        let outRows = arabize(t.id, all);
        if (t.id === 'journals' && raw.length) { outRows = []; let anyAtt = false; raw.forEach(j => { const J = j.Journal || j; const atv = (() => { const hit = o => { if (!o || typeof o !== 'object') return null; for (const k of Object.keys(o)) { if (!/attach|file|document|مرفق/i.test(k)) continue; const v = o[k]; if (Array.isArray(v)) return v.length; if (v && typeof v === 'object') return Object.keys(v).length; if (typeof v === 'number') return v; if (typeof v === 'string') return v.trim() ? v.split(',').filter(Boolean).length : 0; if (v === null || v === undefined) return 0; } return null; }; const x = hit(J); return x !== null ? x : hit(j); })(); if (atv !== null) anyAtt = true; (J.JournalTransaction || j.JournalTransaction || []).forEach(tx => { const a = ST.maps.acc[tx.journal_account_id] || {}; outRows.push({ 'التاريخ': J.date, 'رقم القيد': J.number, 'بيان القيد': J.description, 'معرف الحساب': tx.journal_account_id, 'الحساب': a.name || tx.journal_account_id, 'كود الحساب': a.code || '', 'مدين': +tx.debit || 0, 'دائن': +tx.credit || 0, 'بيان السطر': tx.description || '', 'مركز التكلفة': ccOf(tx) || ccOf(J) || jtag[J.id] || '', 'نوع المصدر': J.entity_type || '', 'رقم المصدر': J.entity_id || '', 'المرفقات': atv === null ? '' : atv }); }); }); if (!anyAtt) outRows.forEach(r => { delete r['المرفقات']; }); if (!outRows.length) outRows = all; }
        if (t.id === 'payments' && all.length) { ST.payRows = all; }
        mark('daftra', t.id, httpErr ? (/403|404/.test(httpErr) ? 'unavailable' : 'fail') : (outRows.length ? 'ok' : 'empty'), outRows.length, (t.path || '') + (httpErr ? ' ' + httpErr : '')); ST.diag.push({ table: t.id, status: httpErr || (all.length ? 'OK' : 'EMPTY'), rows: all.length, outRows: outRows.length, columns: Object.keys(outRows[0] || {}).slice(0, 40), keys: lastKeys, pages: page, pageCount: pc, total });
        if (t.id === 'journals' && !outRows.length) log(T('القيود فشلت أو فارغة: سأحاول بناء حركات البنك من المدفوعات والخزائن.', 'Journals failed or empty: deriving bank lines from payments and treasuries.'));
        if (outRows.length) { okAny = true; await intakeCo([new File([toCsv(outRows)], 'daftra-' + t.id + '.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + outRows.length + ' ' + T('صف في المخزن المشترك', 'rows added to the shared store')); }
      }
      if ((ST.sel.journals || ST.sel.jrep) && !ST.jrepOk && !ST.diag.some(d => d.table === 'journals' && d.outRows) && ST.payRows && ST.payRows.length) { const pk = (o, re) => { const k = Object.keys(o).find(x => re.test(x)); return k ? o[k] : ''; }; const bl = ST.payRows.map(r => ({ 'التاريخ': pk(r, /(^|\.)(date|payment_date)$/i), 'البيان': 'دفعة فاتورة ' + pk(r, /invoice_id$/i), 'المرجع': pk(r, /(^|\.)(no|code|id)$/i), 'مدين': +pk(r, /(^|\.)amount$/i) || 0, 'دائن': 0, 'الحساب': ST.maps.tre[pk(r, /treasury_id$/i)] || pk(r, /treasury_id$/i) || pk(r, /payment_method$/i) })); await intakeCo([new File([toCsv(bl)], 'daftra-bank-lines-from-payments.csv', { type: 'text/csv' })]); log('✓ ' + T('حركات بنك مشتقة من المدفوعات (قبض العملاء فقط، بدون مدفوعات الموردين): ', 'Bank lines derived from payments (customer receipts only, no supplier payments): ') + bl.length); }
    } finally { clearKey(); ST.busy = false; }
    if (okAny && staged.length && !stale()) { const rows = ST.diag.reduce((a, d) => a + (d.outRows || 0), 0); await window.__INTAKE.replaceProgram(staged, 'daftra'); saveRefresh(staged.length, rows);
      log(T('✅ تم تحديث البيانات: ', '✅ Data refreshed: ') + staged.length + T(' ملف، ', ' files, ') + rows + T(' صف، واستُبدلت البيانات القديمة كلها. الإعدادات والروابط والمفتاح زي ما هي.', ' rows; all old data replaced. Settings, links and key untouched.'));
      H().toast(T('✅ تم تحديث البيانات من دفترة: ' + staged.length + ' ملف، ' + rows + ' صف.', '✅ Refreshed from Daftra: ' + staged.length + ' files, ' + rows + ' rows.')); H().S.tab = 'home'; }
    else if (!stale()) { log(T('⚠ لم يكتمل السحب، ففضلت البيانات القديمة زي ما هي من غير استبدال جزئي.', '⚠ Pull did not complete; old data kept, no partial replacement.')); H().toast(T('⚠ التحديث ما كملش، البيانات القديمة زي ما هي. شوف سجل الربط.', '⚠ Refresh incomplete; old data kept. See the connect log.')); }
    window.__render();
  }
  const script = () => ST.prog !== 'daftra' && window.__APIPROV ? window.__APIPROV.script(cfgNow()) : 'import requests, csv\nSUB = "YOURSUBDOMAIN"\nKEY = "PASTE_YOUR_KEY_HERE_ON_YOUR_OWN_PC"  # never share it\nBASE = "https://%s.' + ST.host + '/api2" % SUB\nfor name, path in [("suppliers", "/suppliers.json"), ("clients", "/clients.json"), ("invoices", "/invoices.json"), ("journal_accounts", "/journal_accounts.json"), ("treasuries", "/treasuries.json"), ("invoice_payments", "/invoice_payments.json"), ("journals", "/journals.json"), ("cost", "/cost_center/list/1.json")]:\n    rows, page, seen = [], 1, set()\n    while page <= 200:\n        r = requests.get(BASE + path, headers={"apikey": KEY}, params={"page": page, "limit": 100}, timeout=60)\n        r.raise_for_status()\n        j = r.json()\n        data = j.get("data") or j.get("items") or []\n        if not data: break\n        fp = repr(data)\n        if fp in seen: break\n        seen.add(fp); rows += data; page += 1\n    if page > 200: print(name, "WARNING: stopped at safety cap 200 pages, data may be incomplete")\n    if rows:\n        flat = [{k: (v if not isinstance(v, (dict, list)) else str(v)) for k, v in x.items()} for x in rows]\n        with open("daftra-%s.csv" % name, "w", newline="", encoding="utf-8-sig") as f:\n            w = csv.DictWriter(f, fieldnames=sorted({k for x in flat for k in x})); w.writeheader(); w.writerows(flat)\n    print(name, len(rows))\n';
  function view() {
    let h = '<div class="card" style="border:2px solid #b45309;background:#fff7ed"><b>⚠ ' + T('تحذير أمان: هذه صفحة عامة على الإنترنت. استخدم هنا مفتاح تجربة فقط، ويفضّل مفتاحًا للقراءة فقط وتُلغيه بعد الاختبار. للاستخدام الحقيقي استخدم السكربت المحلي على جهازك (بدون أي موقع). الصفحة لا تحتوي أي أدوات تتبع ولا سكربتات خارجية غير مكتبتين مثبتتين بالتجزئة، والمفتاح يُرسل فقط لأصل البرنامج الذي اخترته.', 'Security warning: this is a public web page. Use a TEST key only here, ideally read-only, and revoke it after testing. For real use run the local script on your PC (no website involved). The page has no trackers and no external scripts except two libraries pinned by hash, and the key is sent only to the chosen program origin.') + '</b></div><div class="card"><h3>' + T('اربط البرنامج المحاسبي واسحب كل الجداول', 'Connect your accounting program and pull everything') + '</h3>';
    h += '<div class="hint">' + T('المفتاح يبقى في الخانة فقط (في ذاكرة المتصفح)، لا يُحفظ ولا يُرسل لأي مكان غير موقع البرنامج، ويُمسح بعد السحب. لا تكتبه في أي دردشة.', 'The key stays in the box (browser memory only). It is not saved or sent anywhere except the program\'s own site, and is cleared after the pull. Never paste it in a chat.') + '</div>';
    const PROGS = window.__APIPROV ? window.__APIPROV.PROGS : [{ id: 'daftra', ar: 'Daftra / دفترة', en: 'Daftra', statusAr: '', statusEn: '', base: '' }];
    const P0 = PROGS.find(x => x.id === ST.prog) || PROGS[0];
    h += '<div class="grid2"><label>' + T('البرنامج (أي برنامج عنده API)', 'Program (any program with an API)') + '<select id="cprog">' + PROGS.map(x => '<option value="' + x.id + '"' + (ST.prog === x.id ? ' selected' : '') + '>' + esc((x.icon ? x.icon + ' · ' : '') + x[en() ? 'en' : 'ar']) + '</option>').join('') + '</select></label>';
    h += '<div class="hint"><b>' + T('حالة الربط: ', 'Status: ') + esc(P0[en() ? 'statusEn' : 'statusAr']) + '</b><br>' + T('قراءة فقط، والكتابة لأي برنامج مقفولة. المفاتيح مخفية ومحلية فقط عند تفعيل التذكّر في الإعدادات. قد يمنع CORS الاتصال المباشر من المتصفح، وعندها البديل CSV أو السكربت المحلي.', 'Read only; writes to every program are locked. Keys are masked and local only when Remember is on in Settings. CORS may block direct browser calls; then use CSV or the local script.') + '</div>';
    if (ST.prog === 'daftra') {
      h += '<label>' + T('النطاق الفرعي (قبل .daftra.com)', 'Subdomain (before .daftra.com)') + '<input id="csub" value="' + esc(ST.sub) + '" dir="ltr" autocomplete="off"></label>';
      h += '<label>' + T('نطاق الخادم', 'API host') + '<select id="chost"><option value="daftra.com"' + (ST.host === 'daftra.com' ? ' selected' : '') + '>daftra.com</option><option value="daftara.com"' + (ST.host === 'daftara.com' ? ' selected' : '') + '>daftara.com (' + T('كما في الوثائق', 'as in the docs') + ')</option></select></label>';
    } else {
      h += '<label>' + (ST.prog === 'odoo' ? T('رابط Odoo (رابط الدخول)', 'Odoo URL (login link)') : T('عنوان الـ API الأساسي (Base URL)', 'API base URL')) + '<input id="cbase" value="' + esc(ST.base || P0.base || '') + '" dir="ltr" autocomplete="off" placeholder="' + (ST.prog === 'odoo' ? 'https://mycompany.odoo.com' : 'https://...') + '"></label>';
      if (ST.prog === 'odoo') h += '<div class="hint">' + T('رابط Odoo + قاعدة البيانات (تُستنتج من رابط .odoo.com لو فاضية) + اسم الدخول + API key من داخل Odoo (صورتك ← تفضيلاتي ← أمان الحساب ← مفتاح API جديد)، في متصفحك بس ومش في الشات. سحب قراءة فقط للقيود والفواتير ودليل الحسابات. Odoo Online لازم خطة Custom للـ API الخارجي، واختبار الاتصال هيقولك لو الخطة ما تسمحش.', 'Odoo URL + database (derived from an .odoo.com URL if empty) + login + API key created inside Odoo (avatar, My Profile, Account Security, New API Key), in your browser only, never in chat. Read-only pull of journals, invoices and chart of accounts. Odoo Online needs the Custom plan for the external API; the connection test will say so if the plan blocks it.') + '</div><label>' + T('اسم الدخول (Odoo login)', 'Login (Odoo login)') + '<input id="cuser" value="' + esc(ST.user) + '" dir="ltr" autocomplete="off"></label><label>' + T('قاعدة البيانات (Database)', 'Database') + '<input id="corg" value="' + esc(ST.org) + '" dir="ltr" autocomplete="off"></label><label>' + T('رابط وسيط Odoo (حل CORS، اختياري)', 'Odoo proxy URL (CORS fix, optional)') + '<input id="cproxy" value="' + esc(ST.proxy) + '" dir="ltr" autocomplete="off" placeholder="https://recon-odoo-proxy.<you>.workers.dev"></label><div class="hint">' + T('لو المباشر فشل CORS الأداة تستخدم الوسيط تلقائيًا. الوسيط بتاعك أنت (Cloudflare Workers مجاني، كوده في odoo-proxy/cloudflare-worker.js)، قراءة فقط ومش بيخزن المفتاح. ما تحطش بروكسي عام مجهول.', 'If direct fails with CORS the tool uses your proxy automatically. Your own free Cloudflare Worker (code in odoo-proxy/cloudflare-worker.js), read-only, never stores the key. Never use an unknown public proxy.') + '</div>';
      if (ST.prog === 'zoho') { const cn = (window.__RHCO && window.__RHCO.conn && window.__RHCO.conn()) || {};
        if (!ST.org && cn.org) ST.org = cn.org;
        h += '<label>Organization ID<input id="corg" value="' + esc(ST.org) + '" dir="ltr" autocomplete="off"></label>'
        + '<label>Zoho Client ID<input id="zcid" type="password" dir="ltr" autocomplete="off" spellcheck="false" value="' + esc(cn.zClientId || '') + '"></label>'
        + '<label>Zoho Client Secret<input id="zsec" type="password" dir="ltr" autocomplete="off" spellcheck="false" value="' + esc(cn.zSecret || '') + '"></label>'
        + '<label>Zoho grant code<input id="zcode" type="password" dir="ltr" autocomplete="off" spellcheck="false" value="' + esc(cn.zCode || '') + '"></label>'
        + '<label>Zoho data centre (accounts.zoho.*)<select id="zdc" dir="ltr">' + ['com','sa','eu','in','au','jp','ca'].map(d => '<option value="' + d + '"' + (((ST.base || cn.base || '').match(/zohoapis\.(\w+)/) || [])[1] === d ? ' selected' : '') + '>accounts.zoho.' + d + '</option>').join('') + '</select></label>'
        + '<button class="btn" id="zexchange" type="button">' + T('🔁 تبديل كود Zoho والحصول على Access Token', '🔁 Exchange Zoho code for access token') + '</button>'
        + '<label>' + T('رابط الوسيط (حل CORS لتبديل Zoho، اختياري)', 'Proxy URL (CORS fix for Zoho exchange, optional)') + '<input id="cproxy" value="' + esc(ST.proxy) + '" dir="ltr" autocomplete="off" placeholder="https://recon-hub-odoo-proxy.<you>.workers.dev"></label>'
        + '<div class="hint">' + T('من API Console: Self Client + grant code بنطاق ZohoBooks.fullaccess.READ. الكود لمرة واحدة: لو رابط الوسيط مكتوب، التبديل بيتم عبر الوسيط بس (مش مباشر الأول)، ولو فاضي بيتم مباشرة مرة واحدة. التوكن يتحفظ مخفيًا مع الشركة عند تفعيل التذكّر، وOrganization ID ما بيتمسحش بعد التحديث.', 'Self Client + grant code (ZohoBooks.fullaccess.READ). The code is single-use: with a proxy URL filled, exchange goes via the proxy ONLY (never direct first); empty means one direct attempt. Token stored masked with the company on Remember; Organization ID survives reload.') + '</div>'; }
      if (ST.prog === 'generic') h += '<label>' + T('اسم هيدر المفتاح', 'Key header name') + '<input id="cheader" value="' + esc(ST.header || 'Authorization') + '" dir="ltr" autocomplete="off"></label><label>' + T('مسارات مخصصة (اختياري: journals=/...,clients=/...)', 'Custom paths (optional: journals=/...,clients=/...)') + '<input id="cpaths" value="' + esc(ST.paths) + '" dir="ltr" autocomplete="off"></label>';
    }
    if (!ST._key) ST._key = rememberedKey();
    h += '<label>' + (ST.prog === 'zoho' ? 'OAuth access token' : ST.prog === 'odoo' ? T('API key من Odoo (في متصفحك بس)', 'Odoo API key (your browser only)') : 'API key') + '<input id="ckey" type="password" dir="ltr" autocomplete="off" spellcheck="false" value="' + esc(ST._key || '') + '"></label>' + (rememberedKey() ? '<div class="hint">' + T('المفتاح المحفوظ في الإعدادات لهذه الشركة مستخدم هنا (مخفي).', 'The key remembered in Settings for this company is used here (masked).') + '</div>' : '') + '</div>';
    h += '<details><summary>' + T('مراكز التكلفة: تُكتشف تلقائيًا. (خيار متقدم: اكتب أرقامها يدويًا إن فشل الاكتشاف)', 'Cost centers are discovered automatically. (Advanced: type IDs only if discovery fails)') + '</summary><label>' + T('أرقام مراكز التكلفة (اختياري)', 'Cost-center IDs (optional)') + '<input id="ccids" dir="ltr" placeholder="8,9" style="min-width:160px"></label></details>';
    h += '<div class="hint">' + (ST.prog === 'daftra' ? DAFTRA : window.__APIPROV.TABLES).map(t => '<label style="margin-inline-end:12px"><input type="checkbox" data-t="' + t.id + '"' + (ST.sel[t.id] ? ' checked' : '') + '> ' + esc(t[en() ? 'en' : 'ar']) + '</label>').join('') + '</div>';
    if (window.__APIPROV) { const cov = window.__APIPROV.coverageFor(ST.prog); const stTxt = { ok: '✅ نجح', computed: '🧮 نجح (محسوب)', fail: '✗ فشل', unavailable: '— غير متاح', empty: '○ فارغ' };
      h += '<div class="hint"><b>' + T('📋 كل التقارير اللي الأداة تسحبها من ' + P0.ar + ' وحالة آخر سحب:', '📋 All reports pulled from this program and last-pull status:') + '</b></div><div style="overflow:auto;max-height:420px"><table class="tbl"><thead><tr><th>' + T('التقرير', 'Report') + '</th><th>' + T('المصدر / المسار', 'Source / path') + '</th><th>' + T('آخر حالة', 'Last status') + '</th><th>' + T('صفوف', 'Rows') + '</th><th>' + T('ملاحظة / وقت', 'Note / time') + '</th></tr></thead><tbody>'
        + cov.map(c => { const v = (ST.coverage[covKey(ST.prog)] || {})[c.id]; const state = v ? v.state : (c.kind === 'unavailable' ? 'unavailable' : ''); return '<tr><td>' + esc(c[en() ? 'en' : 'ar']) + '</td><td dir="ltr" style="text-align:left;font-size:12px">' + esc(c.source) + '</td><td>' + (state ? stTxt[state] || state : T('لم يُسحب بعد', 'Not pulled yet')) + '</td><td>' + (v ? v.rows : '') + '</td><td style="font-size:12px">' + esc(v ? (v.msg + ' · ' + v.at) : (c.kind === 'computed' ? T('يُحسب داخل الأداة من القيود/الفواتير المسحوبة، ليس تقرير البرنامج نفسه', 'Computed in-tool from pulled journals/invoices, not the program report itself') : c.kind === 'attempt' ? T('محاولة: لو فشل يظهر السبب هنا وفي السجل', 'Attempt: failures show here and in the log') : '')) + '</td></tr>'; }).join('')
        + '</tbody></table></div><div class="hint">' + T('«محسوب» يعني الأداة بنته من القيود المسحوبة نفسها فأرقامه تطابق تقاريرك. «غير متاح» يعني لا يوجد API معروف له في هذا البرنامج أو المسار مرفوض لهذا الحساب/المفتاح، والبديل رفع CSV.', '"Computed" means built from the pulled journals themselves, so it ties to your reports. "Unavailable" means no known API for it in this program, or the path is rejected for this account/key; fallback is CSV upload.') + '</div>'; }
    h += '<div class="hint"><b>' + T('سنين ميزان المراجعة والميزانية وقائمة الدخل (السنين السابقة للافتتاحي والمقارنة):', 'Trial balance / balance sheet / income years (previous years for opening and comparison):') + '</b> ' + [2023, 2024, 2025, new Date().getFullYear()].filter((v, i, a) => a.indexOf(v) === i).map(y => '<label style="margin-inline-end:10px"><input type="checkbox" data-tby="' + y + '"' + (ST.tbYears.includes(y) ? ' checked' : '') + '> ميزان ' + y + '</label>').join('') + '<div>' + T('كل سنة تُسحب لوحدها من 1 يناير إلى 31 ديسمبر: افتتاحي (قبل) + حركة مدين/دائن + ختامي، وتُربط بالشريك والحسابات بمصدر «ميزان السنة».', 'Each year is pulled separately Jan 1 to Dec 31: opening + debit/credit movement + closing, mapped to partners/accounts with source "TB year".') + '</div></div>';
    const badge = window.__APIPROV && window.__APIPROV.progBadge ? window.__APIPROV.progBadge(ST.prog, en()) : esc(P0[en() ? 'en' : 'ar']);
    h += '<button class="btn" id="ctest">' + badge + ' — ' + T('اختبار الاتصال (قراءة فقط)', 'Test connection (read only)') + '</button> <button class="btn" id="cgo"' + (ST.busy ? ' disabled' : '') + '>' + badge + ' — ' + (ST.busy ? T('جارٍ السحب...', 'Pulling...') : T('جلب البيانات', 'Pull data')) + '</button>';
    if (ST.log.length) h += '<pre id="clog" style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;white-space:pre-wrap">' + esc(ST.log.join('\n')) + '</pre>';
    if (ST.diag.length) h += '<div class="hint">' + T('تقرير تشخيصي (أسماء الأعمدة وأعداد الصفوف فقط، بدون أي قيم بيانات ولا المفتاح):', 'Diagnostic (column names and row counts only; no data values, no key):') + '</div><button class="btn" id="cdiag">' + T('نسخ التقرير التشخيصي', 'Copy diagnostic') + '</button>';
    h += '</div>';
    if (ST.cors) h += '<div class="card" style="border-color:#b45309"><h3>' + T('المتصفح منع الاتصال المباشر', 'The browser blocked the direct call') + '</h3><div class="hint">' + T('هذا متوقع: كثير من البرامج لا تسمح بنداء الـ API من صفحة ويب (CORS). حلان مجانيان: (1) شغّل السكربت أدناه على جهازك وسيكتب ملفات CSV، ثم اسحبها في شريط الملفات أعلى الصفحة. (2) أعطِ المفتاح عبر رابط خزنة آمن (يرسله لك المساعد) ويسحب المساعد الجداول من الخادم ويضعها في Drive. لا تلصق المفتاح في الدردشة.', 'This is expected: many programs do not allow API calls from a web page (CORS). Two free options: (1) run the script below on your PC; it writes CSV files you then drop in the files bar at the top. (2) Give the key through a secure vault link (your assistant sends it) and the assistant pulls the tables server-side into Drive. Never paste the key in a chat.') + '</div><pre style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;overflow:auto;font-size:12px">' + esc(script()) + '</pre><button class="btn" id="ccopy">' + T('نسخ السكربت', 'Copy script') + '</button></div>';
    h += '<div class="card"><div class="hint">' + T('كل المسارات من وثائق Daftra الرسمية (ميزان المراجعة: /reports/trial_balance_nets، يحتاج إضافة المحاسبة وصلاحية عرض كل القيود ومفتاحًا مفعّلًا للوصول الآلي). لم تُجرَّب على حسابك بعد: شكل الرد لبعض الجداول مفترض، وأي جدول يفشل يظهر خطؤه برقمه في السجل.', 'All paths come from the official Daftra docs (trial balance: /reports/trial_balance_nets, needs the Accounting plugin, the View all journals permission and a key enabled for machine access). Not yet tested on your account: some response shapes are assumed, and any failing table shows its own HTTP error in the log.') + '</div></div>';
    return h;
  }
  function bind() {
    const g = id => document.getElementById(id);
    const cp0 = g('cprog'); if (cp0) cp0.onchange = e => { ST.prog = e.target.value; const pp = window.__APIPROV ? window.__APIPROV.PROGS.find(x => x.id === ST.prog) : null; clearKey(); ST.base = pp ? (pp.base || '') : ''; ST.user = ''; ST.org = ''; ST.proxy = ''; ST.header = 'Authorization'; ST.paths = ''; H().toast(T('تبدّل البرنامج: مُسح المفتاح ورجع عنوان الـ API لافتراضي البرنامج الجديد، حتى لا يُرسل مفتاح شركة/برنامج لبرنامج آخر. اكتب مفتاح البرنامج الجديد.', 'Program switched: key cleared and API base reset to the new program default, so one program/company key is never sent to another. Enter the new program key.')); window.__render(); };
    if (g('csub')) g('csub').oninput = e => { ST.sub = e.target.value; }; if (g('chost')) g('chost').onchange = e => { ST.host = e.target.value; };
    [['cbase','base'],['cuser','user'],['corg','org'],['cproxy','proxy'],['cheader','header'],['cpaths','paths']].forEach(x => { const el = g(x[0]); if (el) el.oninput = e => { ST[x[1]] = e.target.value; }; });
    const ct = g('ctest'); if (ct) ct.onclick = testConn;
    if (g('corg')) g('corg').addEventListener('change', e => { ST.org = e.target.value.trim(); if (ST.prog === 'zoho' && window.__RHCO && window.__RHCO.saveZoho) window.__RHCO.saveZoho({ org: ST.org }); });
    const zx = g('zexchange'); if (zx) zx.onclick = async () => {
      const cid = (g('zcid') || {}).value || '', sec = (g('zsec') || {}).value || '', code = String((g('zcode') || {}).value || '').replace(/[\s"']/g, '');
      if (g('cbase')) ST.base = g('cbase').value.trim(); if (g('cproxy')) ST.proxy = g('cproxy').value.trim(); // z69: visible fields win over stale saved state (programmatic fill fires no input event)
      const org = ((g('corg') || {}).value || ST.org || '').trim(); ST.org = org;
      const cn = (window.__RHCO && window.__RHCO.conn && window.__RHCO.conn()) || {};
      const form = code.trim() ? { grant_type: 'authorization_code', client_id: cid.trim(), client_secret: sec.trim(), code: code.trim() }
        : cn.zRefresh ? { grant_type: 'refresh_token', client_id: cid.trim(), client_secret: sec.trim(), refresh_token: cn.zRefresh } : null;
      if (!cid.trim() || !sec.trim() || !form) { H().toast(T('اكتب Client ID وClient Secret وgrant code (أو refresh token محفوظ).', 'Enter Client ID, Client Secret and grant code (or a saved refresh token).')); return; }
      if (window.__RHCO && window.__RHCO.saveZoho) window.__RHCO.saveZoho({ org, zClientId: cid.trim(), zSecret: sec.trim(), zCode: code.trim() });
      const dc = ((g('zdc') || {}).value || ((ST.base || '').match(/zohoapis\.(\w+)/) || [])[1] || 'com'); // z69: org is on books.zoho.com; .sa default caused invalid_code
      const url = 'https://accounts.zoho.' + dc + '/oauth/v2/token';
      const body = new URLSearchParams(form).toString();
      let j = null;
      // z68: the grant code is SINGLE-USE. Never try direct first and then the
      // proxy — the direct POST reaches Zoho and consumes the code even when
      // CORS hides the response, so the proxy retry dies with invalid_code.
      // Exactly ONE exchange attempt: proxy ONLY when a proxy URL is filled,
      // otherwise direct ONLY. Same rule for any single-use code flow.
      const proxyRaw = String(ST.proxy || '').trim();
      try {
        if (proxyRaw) {
          const proxy = /^https?:\/\//i.test(proxyRaw) ? proxyRaw : 'https://' + proxyRaw;
          const r = await fetch(proxy, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit', cache: 'no-store', body: JSON.stringify({ target: url, zoho: true, form }) });
          j = await r.json().catch(() => null);
          if (!r.ok || !j || !j.access_token) { const em = ((j && (j.error || j.message)) || ('HTTP ' + r.status)) + (j && j.error_description ? ' — ' + j.error_description : '') + ' [accounts.zoho.' + dc + ', z69]';
            if (/target must be|read-only proxy|origin not allowed/i.test(em)) throw new Error(T('الوسيط لسه بنسخته القديمة ومفيهوش مسار Zoho: حدّث كود Cloudflare Worker من odoo-proxy/cloudflare-worker.js واعمل Deploy، وولّد grant code جديد (الكود لمرة واحدة) واضغط التبديل تاني. (', 'Proxy worker is outdated (no Zoho route): redeploy odoo-proxy/cloudflare-worker.js, generate a NEW grant code (single-use), then exchange again. (') + em + ')');
            throw new Error(em); }
        } else {
          const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
          j = await r.json().catch(() => null);
          if (!r.ok || !j || !j.access_token) throw new Error(((j && (j.error || j.message)) || ('HTTP ' + r.status)) + (j && j.error_description ? ' — ' + j.error_description : '') + ' [accounts.zoho.' + dc + ', z69]');
        }
      } catch (e2) { H().toast(T('فشل تبديل Zoho' + (proxyRaw ? ' عبر الوسيط' : ' مباشرة') + ': ', 'Zoho exchange failed ' + (proxyRaw ? 'via proxy' : 'direct') + ': ') + e2.message + T(' — الكود لمرة واحدة، ولّد grant code جديد من API Console قبل إعادة المحاولة.', ' — the code is single-use; generate a new grant code in API Console before retrying.')); return; }
      ST._key = j.access_token;
      if (window.__RHCO && window.__RHCO.saveZoho) window.__RHCO.saveZoho({ org, zClientId: cid.trim(), zSecret: sec.trim(), zCode: '', zRefresh: j.refresh_token || cn.zRefresh || '', key: j.access_token });
      log(T('✅ Zoho: تم الحصول على Access Token (مخفي) وحفظه مع الشركة. اضغط اختبار الاتصال ثم جلب البيانات.', '✅ Zoho access token obtained (masked) and saved with the company. Press Test, then Pull.'));
      window.__render();
    };
    document.querySelectorAll('[data-t]').forEach(c => c.onchange = () => { ST.sel[c.dataset.t] = c.checked ? 1 : 0; }); document.querySelectorAll('[data-tby]').forEach(c => c.onchange = () => { const y = +c.dataset.tby; ST.tbYears = c.checked ? [...new Set(ST.tbYears.concat([y]))].sort() : ST.tbYears.filter(x => x !== y); });
    g('cgo').onclick = pull; const cd = g('cdiag'); if (cd) cd.onclick = () => navigator.clipboard.writeText(JSON.stringify(ST.diag, null, 1)).then(() => H().toast(T('تم النسخ', 'Copied'))); const cp = g('ccopy'); if (cp) cp.onclick = () => navigator.clipboard.writeText(script()).then(() => H().toast(T('تم النسخ', 'Copied')));
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  window.__REFRESH_DATA = async () => { if (ST.busy) return; if (ST.prog !== 'daftra' || !ST.sub || !(ST._key || rememberedKey())) { H().S.tab = 'conn'; window.__render(); window.scrollTo(0, 0); H().toast(T('اكتب النطاق الفرعي والمفتاح هنا مرة، وبعدها زر التحديث يشتغل على طول.', 'Enter subdomain and key here once; then the refresh button works directly.')); return; } await pull(); };
  window.__DAFACC = () => ST.maps.acc; EXT.tabs.push(['conn', '★ ربط مباشر بالبرنامج (API)']); EXT.views.conn = view; EXT.binds.conn = bind;
})();
