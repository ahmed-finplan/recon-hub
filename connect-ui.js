/* connect-ui.js - connect to the accounting program API and pull tables into the shared store. The key lives only in the input box (memory), is never stored or logged. */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const ST = { diag: [], maps: { acc: {}, tre: {} }, prog: 'daftra', sub: '', host: 'daftra.com', sel: { tb: 1, coa: 1, clients: 1, suppliers: 1, invoices: 1, payments: 1, treasuries: 1, jrep: 1, journals: 0, isr: 1, bsr: 1, products: 1, stores: 1, stock: 1, staff: 1, purchase_orders: 1, expenses: 1, incomes: 1 }, log: [], busy: false, cors: false };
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
  const log = m => { if (ST.log.length && ST.log[ST.log.length - 1].startsWith('… ')) ST.log.pop(); ST.log.push(m); const l = document.getElementById('clog'); if (l) l.textContent = ST.log.join('\n'); };
  // Convert Daftra's English flat fields to the Arabic export shapes the accounting tabs read (field names are matched loosely; unverified on real data)
  function arabize(id, rows) {
    const pk = (o, re) => { const k = Object.keys(o).find(x => re.test(x) && o[x] !== null && o[x] !== ''); return k ? o[k] : ''; };
    if (id === 'coa') { const parents = new Set(rows.map(r => String(pk(r, /parent_?(account_)?id$/i))).filter(x => x && x !== '0')); return rows.map(r => { const idv = String(pk(r, /(^|\.)id$/)); return Object.assign({ 'كود الحساب': pk(r, /(^|\.)(code|account_code)$/i), 'اسم الحساب': pk(r, /(^|\.)(name|account_name)$/i), 'نوع الحساب': /credit/i.test(String(pk(r, /(^|\.)(type|nature|account_type)$/i))) ? 'دائن' : 'مدين', 'مستوى الحساب': parents.has(idv) ? 'حساب رئيسي' : 'حساب فرعي', 'مركز التكلفة': '' }, r); }); }
    if (id === 'clients') return rows.map(r => Object.assign({ 'الكود': pk(r, /(client_number|(^|\.)code|(^|\.)number)$/i) || pk(r, /(^|\.)id$/), 'الاسم': pk(r, /business_name$|(^|\.)name$|first_name$/i), 'التصنيف': pk(r, /category/i), 'المنطقة': pk(r, /(^|\.)(state|city)$/i), 'العنوان': pk(r, /address1$|(^|\.)address$/i), 'الهاتف': pk(r, /phone1$|(^|\.)phone$/i), 'جوال': pk(r, /mobile/i), 'نوع العميل': pk(r, /type$/i), 'تفاصيل العميل الضريبية': pk(r, /tax|vat|commercial|bn_number/i), 'جهة حكومية': '' }, r));
    if (id === 'suppliers') return rows.map(r => Object.assign({ 'الكود': pk(r, /(supplier_number|(^|\.)code|(^|\.)number)$/i) || pk(r, /(^|\.)id$/), 'الاسم': pk(r, /business_name$|(^|\.)name$|first_name$/i), 'الرقم الضريبي': pk(r, /tax|vat|commercial|bn_number/i), 'تعريف التسجيل': pk(r, /registration|commercial/i) || 'سجل تجاري', 'الهاتف': pk(r, /phone1$|(^|\.)phone$/i), 'العنوان': pk(r, /address1$|(^|\.)address$/i) }, r));
    return rows;
  }
  window.__arabize = arabize; window.__toCsv = toCsv;
  async function pullTB(base, key) { // one call: level = deepest level returns every main account and account (the report is not paginated, max 3000 rows)
    const H0 = { headers: { apikey: key, Accept: 'application/json' } }, today = new Date().toISOString().slice(0, 10);
    const q = extra => base + '/reports/trial_balance_nets?date_from=2000-01-01&date_to=' + today + '&accounts_display=display_all_accounts' + extra;
    let r = await fetch(q(''), H0); if (!r.ok) { log('Trial balance: HTTP ' + r.status + (r.status === 403 ? ' (needs Accounting plugin, View all journals permission, and a key enabled for machine access)' : '')); return null; }
    let j = await r.json(), d = j.data || j; const ml = d.meta && d.meta.max_level;
    if (ml && ml > 1) { r = await fetch(q('&level=' + ml), H0); if (!r.ok) { log('Trial balance (level ' + ml + '): HTTP ' + r.status); return null; } j = await r.json(); d = j.data || j; }
    const g = (o, k) => (o && o[k] && +o[k]) || 0;
    return (d.rows || []).map(x => { const dr = g(x.after, 'debit'), cr = g(x.after, 'credit'); return { 'الاسم': x.name, 'الكود': x.code, 'نوع الحساب': x.type === 'account' ? 'حساب فرعي' : 'حساب رئيسي', 'مدين': dr, 'دائن': cr, 'مدين قبل': g(x.before, 'debit'), 'دائن قبل': g(x.before, 'credit'), 'مدين الفترة': g(x.period, 'debit'), 'دائن الفترة': g(x.period, 'credit') }; });
  }

  const stripPct = s => String(s || '').split(/\)\s*,\s*/).map(x => x.replace(/\s*\(\s*\d+(\.\d+)?\s*%\s*\)?\s*$/, '').trim()).filter(Boolean).join(' + ');
  async function pullJrep(base, hdr, gf, sleep, key) {
    const today = new Date().toISOString().slice(0, 10), addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
    let warned = false;
    const grab = async (a, b, ccq) => {
      const r = await gf(base + '/reports/journal_transactions?from_date=' + a + '&to_date=' + b + (ccq || ''), hdr);
      if (r.status === 400) { let j = {}; try { j = await r.json(); } catch (e) { } const ve = j.validation_errors || {}; if (ve.rows || /more than/i.test(String(j.message || ''))) { if (a >= b) { if (!warned) { log(T('تنبيه: يوم واحد فيه أكثر من 3000 سطر، تم تجاوزه جزئيًا', 'Warning: one day has over 3000 lines; partly skipped')); warned = true; } return []; } const m = addD(a, Math.floor(diff(a, b) / 2)); return (await grab(a, m, ccq)).concat(await grab(addD(m, 1), b, ccq)); } throw new Error('400 ' + JSON.stringify(ve).slice(0, 200)); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(), d = j.data || j, out = []; (d.currencies || []).forEach(c => (c.groups || []).forEach(g => (g.rows || []).forEach(x => out.push(x)))); await sleep(300); return out;
    };
    const all = await grab('2015-01-01', today, '');
    log(T('سطور القيود من التقرير: ', 'Journal lines from the report: ') + all.length);
    let ccRows = null, form = '&cost_center_id[]=-2';
    for (const f of ['&cost_center_id[]=-2', '&cost_center_id=-2']) { try { ccRows = await grab('2015-01-01', today, f); form = f; break; } catch (e) { log(T('مراكز التكلفة: صيغة الطلب ', 'Cost centers: request form ') + f + ' → ' + String(e.message).slice(0, 80)); } }
    const km = {}; (ccRows || []).forEach(x => { const k = [x.id, x.account_id, +x.debit || 0, +x.credit || 0].join('|'); (km[k] = km[k] || []).push(x.cost_centers || ''); });
    if (ccRows) log(T('سطور بمراكز تكلفة: ', 'Lines with cost centers: ') + ccRows.length); else log(T('تعذّر سحب مراكز التكلفة من التقرير؛ ارفع تقرير مراكز التكلفة أو استخدم الطريقة القديمة.', 'Could not pull cost centers from the report; upload the cost-center report or use the old route.'));
    return all.map(x => { const k = [x.id, x.account_id, +x.debit || 0, +x.credit || 0].join('|'), raw = km[k] && km[k].length ? km[k].shift() : ''; return { 'التاريخ': x.date, 'رقم القيد': x.number, 'بيان القيد': x.description || '', 'معرف الحساب': x.account_id, 'الحساب': x.account || '', 'كود الحساب': x.account_code || '', 'مدين': +x.debit || 0, 'دائن': +x.credit || 0, 'بيان السطر': x.description || '', 'مركز التكلفة': stripPct(raw), 'نسبة مركز التكلفة': raw, 'نوع المصدر': x.source_type || '', 'رقم المصدر': x.entity_id || '' }; });
  }
  async function pullRep(base, hdr, gf, t) {
    const today = new Date().toISOString().slice(0, 10), y0 = today.slice(0, 4) + '-01-01';
    const r = await gf(base + t.path + '?date_from=' + (t.id === 'isr' ? y0 : '2000-01-01') + '&date_to=' + today + '&accounts_display=display_accounts_with_transactions', hdr);
    if (!r.ok) { log(t.en + ': HTTP ' + r.status + (r.status === 403 || r.status === 404 ? T(' (غير متاح لهذا المفتاح أو الحساب)', ' (not available for this key or account)') : '')); return null; }
    const j = await r.json(), d = j.data || j, out = [];
    const walk = (g, a, lvl) => { out.push({ 'القسم': g.title || g.key, 'الكود': a.code || '', 'الاسم': a.name || '', 'المستوى': a.level === null || a.level === undefined ? lvl : a.level, 'القيمة': a.value === undefined ? '' : a.value }); (a.children || []).forEach(c => walk(g, c, lvl + 1)); };
    (d.groups || []).forEach(g => { (g.accounts || []).forEach(a => walk(g, a, 0)); out.push({ 'القسم': g.title || g.key, 'الكود': '', 'الاسم': g.total_title || 'الإجمالي', 'المستوى': 0, 'القيمة': g.total === undefined ? '' : (g.total && g.total.value !== undefined ? g.total.value : g.total) }); });
    if (d.net_total) out.push({ 'القسم': '', 'الكود': '', 'الاسم': d.net_total.title || 'الصافي', 'المستوى': 0, 'القيمة': d.net_total.value });
    return out;
  }
  window.__CONNSET = (sub, host, key) => { ST.sub = sub || ''; if (host) ST.host = host; ST._key = key || ''; };
  window.__DAF = { pullJrep: (...a) => pullJrep(...a), pullRep: (...a) => pullRep(...a) };
  async function pull() {
    if (window.__RHCO && !window.__RHCO.allow()) return H().toast(T('الشركة المحددة غير مفعّلة. فعّلها من الإعدادات أولًا.', 'The selected company is not activated. Activate it in Settings first.'));
    const key = document.getElementById('ckey').value.trim(), sub = ST.sub.trim().replace(/^https?:\/\//, '').replace(/\..*$/, '');
    if (!sub || !key) return H().toast(T('اكتب النطاق الفرعي ومفتاح الـ API', 'Enter the subdomain and API key'));
    ST.busy = true; ST.jrepOk = false; ST.log = []; ST.cors = false; ST.diag = []; ST.payRows = null; ST.maps = { acc: {}, tre: {} }; window.__render();
    const base = 'https://' + sub + '.' + ST.host + '/api2'; let okAny = false;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const gfetch = async (url, hdr, tries) => { tries = tries || 5; let last = null; for (let i = 0; i < tries; i++) { try { const r = await fetch(url, hdr); if (r.status !== 429 && r.status < 500) return r; last = r; } catch (e) { last = null; } if (i < tries - 1) await sleep(Math.min(1500 * Math.pow(2, i), 12000)); } if (last) return last; throw new Error('net'); };
    try {
      for (const t of DAFTRA.filter(x => ST.sel[x.id] || (x.id === 'journals' && ST.sel.jrep))) {
        if (t.id === 'journals' && ST.jrepOk) { log(T('قيود اليومية القديمة تم تخطيها لأن تقرير القيود نجح.', 'Old journals pull skipped because the journal report worked.')); continue; }
        if (t.special === 'jrep') { try { const rows = await pullJrep(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, sleep, key); if (rows && rows.length) { okAny = true; ST.jrepOk = true; await window.__INTAKE.intake([new File([toCsv(rows)], 'daftra-journals.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + rows.length + ' ' + T('سطر', 'lines')); } else log(t.en + ': ' + T('فارغ أو فشل، سأستخدم الطريقة القديمة.', 'empty or failed; using the old route.')); } catch (e) { log(t.en + ': ' + String(e.message || e).slice(0, 120) + T(' (سأستخدم الطريقة القديمة)', ' (falling back to the old route)')); if (/Failed to fetch|NetworkError|net/i.test(String(e.message))) { ST.cors = true; } } continue; }
        if (t.special === 'rep') { try { const rows = await pullRep(base, { headers: { apikey: key, Accept: 'application/json' } }, gfetch, t); if (rows && rows.length) { okAny = true; await window.__INTAKE.intake([new File([toCsv(rows)], 'daftra-' + t.id + '.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + rows.length + ' ' + T('سطر', 'lines')); } } catch (e) { log(t.en + ': ' + T('فشل الطلب', 'request failed')); } continue; }
        if (t.special === 'tb') { try { const rows = await pullTB(base, key); if (rows) { okAny = true; await window.__INTAKE.intake([new File([toCsv(rows)], 'daftra-trial-balance.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + rows.length + ' ' + T('حساب (رئيسي وفرعي)', 'accounts (main and sub)')); } } catch (e) { ST.cors = true; log(t.en + ': ' + T('المتصفح منع الطلب (CORS أو الشبكة).', 'Blocked by the browser (CORS or network).')); break; } continue; }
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
            try { const r = await fetch(base.replace(/\/api2$/, '/v2/api/entity') + '/cost_center?page=1&per_page=100', hdr); if (r.ok) { const jj = await r.json(); items(jj).forEach(x => { const f = flat(x), id = pick(f, /(^|\.)id$/), nm = pick(f, /(^|\.)name$/); if (id !== '') { ids.push(String(id)); ccn[id] = nm; } }); log(T('مراكز التكلفة من القائمة: ', 'Cost centers from the list: ') + ids.length); } else log(T('قائمة مراكز التكلفة غير متاحة بهذا المفتاح (HTTP ', 'Cost-center list not available with this key (HTTP ') + r.status + T('). سأكتشفها من القيود.', '). Discovering from journals.')); } catch (e) { log(T('قائمة مراكز التكلفة لم تُجلب. سأكتشفها من القيود.', 'Cost-center list failed. Discovering from journals.')); }
            if (!ids.length) { for (let cid = 1; cid <= 60; cid++) { try { const r = await gfetch(base + '/journals.json?limit=1&page=1&cost_center=' + cid, hdr); if (!r.ok) { log(T('الاكتشاف توقف عند الرقم ', 'Discovery stopped at id ') + cid + ' (HTTP ' + r.status + ')'); break; } const jj = await r.json(); if (items(jj).length) ids.push(String(cid)); log('… ' + T('اكتشاف مراكز التكلفة ', 'discovering cost centers ') + cid + '/60 (' + ids.length + ')'); await new Promise(r => setTimeout(r, 200)); } catch (e) { break; } } if (ST.log.length && ST.log[ST.log.length - 1].startsWith('… ')) ST.log.pop(); log(T('مراكز تكلفة مكتشفة من القيود: ', 'Cost centers discovered from journals: ') + ids.join(',') + T(' (بدون أسماء، تظهر كـ «مركز N»)', ' (no names, shown as "Center N")')); }
          }
          const failedCc = []; const pullCc = async cid => { let n = 0; for (let pg = 1; pg <= 200; pg++) { const r = await gfetch(base + '/journals.json?limit=100&page=' + pg + '&cost_center=' + cid, hdr); if (!r.ok) throw new Error('HTTP ' + r.status); const jj = await r.json(); const its = items(jj); its.forEach(x => { const J = x.Journal || x; jtag[J.id] = (jtag[J.id] ? jtag[J.id] + ' + ' : '') + (ccn[cid] || 'مركز ' + cid); n++; }); const pgi = isObj(jj) ? jj.pagination : null; if (!its.length || (pgi && +pgi.page_count && pg >= +pgi.page_count)) break; await sleep(350); } return n; };
          for (const cid of ids) { try { const n = await pullCc(cid); log((ccn[cid] || 'cost_center=' + cid) + ': ' + n + ' ' + T('قيد موسوم', 'journals tagged')); } catch (e) { failedCc.push(cid); log('cost_center=' + cid + ': ' + T('فشل الطلب، سأعيد المحاولة', 'request failed, will retry')); } await sleep(300); }
          if (failedCc.length) { log(T('إعادة محاولة ' + failedCc.length + ' مركز بعد انتظار 15 ثانية (الخادم قد يحدّ من عدد الطلبات)…', 'Retrying ' + failedCc.length + ' cost centers after a 15 s pause (the server may limit request rate)…')); await sleep(15000); const still = []; for (const cid of failedCc) { try { const n = await pullCc(cid); log((ccn[cid] || 'cost_center=' + cid) + ': ' + n + ' ' + T('قيد موسوم', 'journals tagged')); } catch (e) { still.push(cid); } await sleep(800); } if (still.length) log(T('تعذّر سحب هذه المراكز (حدّ الطلبات على الخادم): ', 'Could not pull these cost centers (server rate limit): ') + still.join(',') + T('. أعد السحب بعد دقائق أو ارفع تقرير مراكز التكلفة.', '. Pull again in a few minutes or upload the cost-center report.')); } }
        let outRows = arabize(t.id, all);
        if (t.id === 'journals' && raw.length) { outRows = []; let anyAtt = false; raw.forEach(j => { const J = j.Journal || j; const atv = (() => { const hit = o => { if (!o || typeof o !== 'object') return null; for (const k of Object.keys(o)) { if (!/attach|file|document|مرفق/i.test(k)) continue; const v = o[k]; if (Array.isArray(v)) return v.length; if (v && typeof v === 'object') return Object.keys(v).length; if (typeof v === 'number') return v; if (typeof v === 'string') return v.trim() ? v.split(',').filter(Boolean).length : 0; if (v === null || v === undefined) return 0; } return null; }; const x = hit(J); return x !== null ? x : hit(j); })(); if (atv !== null) anyAtt = true; (J.JournalTransaction || j.JournalTransaction || []).forEach(tx => { const a = ST.maps.acc[tx.journal_account_id] || {}; outRows.push({ 'التاريخ': J.date, 'رقم القيد': J.number, 'بيان القيد': J.description, 'معرف الحساب': tx.journal_account_id, 'الحساب': a.name || tx.journal_account_id, 'كود الحساب': a.code || '', 'مدين': +tx.debit || 0, 'دائن': +tx.credit || 0, 'بيان السطر': tx.description || '', 'مركز التكلفة': ccOf(tx) || ccOf(J) || jtag[J.id] || '', 'نوع المصدر': J.entity_type || '', 'رقم المصدر': J.entity_id || '', 'المرفقات': atv === null ? '' : atv }); }); }); if (!anyAtt) outRows.forEach(r => { delete r['المرفقات']; }); if (!outRows.length) outRows = all; }
        if (t.id === 'payments' && all.length) { ST.payRows = all; }
        ST.diag.push({ table: t.id, status: httpErr || (all.length ? 'OK' : 'EMPTY'), rows: all.length, outRows: outRows.length, columns: Object.keys(outRows[0] || {}).slice(0, 40), keys: lastKeys, pages: page, pageCount: pc, total });
        if (t.id === 'journals' && !outRows.length) log(T('القيود فشلت أو فارغة: سأحاول بناء حركات البنك من المدفوعات والخزائن.', 'Journals failed or empty: deriving bank lines from payments and treasuries.'));
        if (outRows.length) { okAny = true; await window.__INTAKE.intake([new File([toCsv(outRows)], 'daftra-' + t.id + '.csv', { type: 'text/csv' })]); log('✓ ' + t.en + ': ' + outRows.length + ' ' + T('صف في المخزن المشترك', 'rows added to the shared store')); }
      }
      if ((ST.sel.journals || ST.sel.jrep) && !ST.jrepOk && !ST.diag.some(d => d.table === 'journals' && d.outRows) && ST.payRows && ST.payRows.length) { const pk = (o, re) => { const k = Object.keys(o).find(x => re.test(x)); return k ? o[k] : ''; }; const bl = ST.payRows.map(r => ({ 'التاريخ': pk(r, /(^|\.)(date|payment_date)$/i), 'البيان': 'دفعة فاتورة ' + pk(r, /invoice_id$/i), 'المرجع': pk(r, /(^|\.)(no|code|id)$/i), 'مدين': +pk(r, /(^|\.)amount$/i) || 0, 'دائن': 0, 'الحساب': ST.maps.tre[pk(r, /treasury_id$/i)] || pk(r, /treasury_id$/i) || pk(r, /payment_method$/i) })); await window.__INTAKE.intake([new File([toCsv(bl)], 'daftra-bank-lines-from-payments.csv', { type: 'text/csv' })]); log('✓ ' + T('حركات بنك مشتقة من المدفوعات (قبض العملاء فقط، بدون مدفوعات الموردين): ', 'Bank lines derived from payments (customer receipts only, no supplier payments): ') + bl.length); }
    } finally { document.getElementById('ckey') && (document.getElementById('ckey').value = ''); ST.busy = false; }
    if (okAny) H().toast(T('تم السحب. افتح أي تبويب.', 'Pulled. Open any tab.')); if (okAny) H().S.tab = 'home'; window.__render();
  }
  const script = () => 'import requests, csv\nSUB = "YOURSUBDOMAIN"\nKEY = "PASTE_YOUR_KEY_HERE_ON_YOUR_OWN_PC"  # never share it\nBASE = "https://%s.' + ST.host + '/api2" % SUB\nfor name, path in [("suppliers", "/suppliers.json"), ("clients", "/clients.json"), ("invoices", "/invoices.json"), ("journal_accounts", "/journal_accounts.json"), ("treasuries", "/treasuries.json"), ("invoice_payments", "/invoice_payments.json"), ("journals", "/journals.json"), ("cost", "/cost_center/list/1.json")]:\n    rows, page = [], 1\n    while True:\n        r = requests.get(BASE + path, headers={"apikey": KEY}, params={"page": page, "limit": 100}, timeout=60)\n        r.raise_for_status()\n        j = r.json()\n        data = j.get("data") or j.get("items") or []\n        if not data: break\n        rows += data\n        if len(data) < 20: break\n        page += 1\n    if rows:\n        flat = [{k: (v if not isinstance(v, (dict, list)) else str(v)) for k, v in x.items()} for x in rows]\n        with open("daftra-%s.csv" % name, "w", newline="", encoding="utf-8-sig") as f:\n            w = csv.DictWriter(f, fieldnames=sorted({k for x in flat for k in x})); w.writeheader(); w.writerows(flat)\n    print(name, len(rows))\n';
  function view() {
    let h = '<div class="card" style="border:2px solid #b45309;background:#fff7ed"><b>⚠ ' + T('تحذير أمان: هذه صفحة عامة على الإنترنت. استخدم هنا مفتاح تجربة فقط، ويفضّل مفتاحًا للقراءة فقط وتُلغيه بعد الاختبار. للاستخدام الحقيقي استخدم السكربت المحلي على جهازك (بدون أي موقع). الصفحة لا تحتوي أي أدوات تتبع ولا سكربتات خارجية غير مكتبتين مثبتتين بالتجزئة، وسياسة أمان تمنع إرسال أي شيء لغير مواقع Daftra.', 'Security warning: this is a public web page. Use a TEST key only here, ideally read-only, and revoke it after testing. For real use run the local script on your PC (no website involved). The page has no trackers and no external scripts except two libraries pinned by hash, and a security policy blocks sending anything to sites other than Daftra.') + '</b></div><div class="card"><h3>' + T('اربط البرنامج المحاسبي واسحب كل الجداول', 'Connect your accounting program and pull everything') + '</h3>';
    h += '<div class="hint">' + T('المفتاح يبقى في الخانة فقط (في ذاكرة المتصفح)، لا يُحفظ ولا يُرسل لأي مكان غير موقع البرنامج، ويُمسح بعد السحب. لا تكتبه في أي دردشة.', 'The key stays in the box (browser memory only). It is not saved or sent anywhere except the program\'s own site, and is cleared after the pull. Never paste it in a chat.') + '</div>';
    h += '<div class="grid2"><label>' + T('البرنامج', 'Program') + '<select id="cprog"><option value="daftra">Daftra / دفترة</option><option disabled>Odoo, Qoyod, Wafeq, Zoho... (' + T('قريبًا، الآن عبر دليل الربط', 'soon; use the guides tab for now') + ')</option></select></label>';
    h += '<label>' + T('النطاق الفرعي (قبل .daftra.com)', 'Subdomain (before .daftra.com)') + '<input id="csub" value="' + esc(ST.sub) + '" dir="ltr" autocomplete="off"></label>';
    h += '<label>' + T('نطاق الخادم', 'API host') + '<select id="chost"><option value="daftra.com"' + (ST.host === 'daftra.com' ? ' selected' : '') + '>daftra.com</option><option value="daftara.com"' + (ST.host === 'daftara.com' ? ' selected' : '') + '>daftara.com (' + T('كما في الوثائق', 'as in the docs') + ')</option></select></label>';
    h += '<label>API key<input id="ckey" type="password" dir="ltr" autocomplete="off" spellcheck="false" value="' + esc(ST._key || '') + '"></label></div>';
    h += '<details><summary>' + T('مراكز التكلفة: تُكتشف تلقائيًا. (خيار متقدم: اكتب أرقامها يدويًا إن فشل الاكتشاف)', 'Cost centers are discovered automatically. (Advanced: type IDs only if discovery fails)') + '</summary><label>' + T('أرقام مراكز التكلفة (اختياري)', 'Cost-center IDs (optional)') + '<input id="ccids" dir="ltr" placeholder="8,9" style="min-width:160px"></label></details>';
    h += '<div class="hint">' + DAFTRA.map(t => '<label style="margin-inline-end:12px"><input type="checkbox" data-t="' + t.id + '"' + (ST.sel[t.id] ? ' checked' : '') + '> ' + esc(t[en() ? 'en' : 'ar']) + '</label>').join('') + '</div>';
    h += '<button class="btn" id="cgo"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? T('جارٍ السحب...', 'Pulling...') : T('اسحب الكل', 'Pull all')) + '</button>';
    if (ST.log.length) h += '<pre id="clog" style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;white-space:pre-wrap">' + esc(ST.log.join('\n')) + '</pre>';
    if (ST.diag.length) h += '<div class="hint">' + T('تقرير تشخيصي (أسماء الأعمدة وأعداد الصفوف فقط، بدون أي قيم بيانات ولا المفتاح):', 'Diagnostic (column names and row counts only; no data values, no key):') + '</div><button class="btn" id="cdiag">' + T('نسخ التقرير التشخيصي', 'Copy diagnostic') + '</button>';
    h += '</div>';
    if (ST.cors) h += '<div class="card" style="border-color:#b45309"><h3>' + T('المتصفح منع الاتصال المباشر', 'The browser blocked the direct call') + '</h3><div class="hint">' + T('هذا متوقع: كثير من البرامج لا تسمح بنداء الـ API من صفحة ويب (CORS). حلان مجانيان: (1) شغّل السكربت أدناه على جهازك وسيكتب ملفات CSV، ثم اسحبها في شريط الملفات أعلى الصفحة. (2) أعطِ المفتاح عبر رابط خزنة آمن (يرسله لك المساعد) ويسحب المساعد الجداول من الخادم ويضعها في Drive. لا تلصق المفتاح في الدردشة.', 'This is expected: many programs do not allow API calls from a web page (CORS). Two free options: (1) run the script below on your PC; it writes CSV files you then drop in the files bar at the top. (2) Give the key through a secure vault link (your assistant sends it) and the assistant pulls the tables server-side into Drive. Never paste the key in a chat.') + '</div><pre style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;overflow:auto;font-size:12px">' + esc(script()) + '</pre><button class="btn" id="ccopy">' + T('نسخ السكربت', 'Copy script') + '</button></div>';
    h += '<div class="card"><div class="hint">' + T('كل المسارات من وثائق Daftra الرسمية (ميزان المراجعة: /reports/trial_balance_nets، يحتاج إضافة المحاسبة وصلاحية عرض كل القيود ومفتاحًا مفعّلًا للوصول الآلي). لم تُجرَّب على حسابك بعد: شكل الرد لبعض الجداول مفترض، وأي جدول يفشل يظهر خطؤه برقمه في السجل.', 'All paths come from the official Daftra docs (trial balance: /reports/trial_balance_nets, needs the Accounting plugin, the View all journals permission and a key enabled for machine access). Not yet tested on your account: some response shapes are assumed, and any failing table shows its own HTTP error in the log.') + '</div></div>';
    return h;
  }
  function bind() {
    const g = id => document.getElementById(id);
    g('csub').oninput = e => { ST.sub = e.target.value; }; g('chost').onchange = e => { ST.host = e.target.value; };
    document.querySelectorAll('[data-t]').forEach(c => c.onchange = () => { ST.sel[c.dataset.t] = c.checked ? 1 : 0; });
    g('cgo').onclick = pull; const cd = g('cdiag'); if (cd) cd.onclick = () => navigator.clipboard.writeText(JSON.stringify(ST.diag, null, 1)).then(() => H().toast(T('تم النسخ', 'Copied'))); const cp = g('ccopy'); if (cp) cp.onclick = () => navigator.clipboard.writeText(script()).then(() => H().toast(T('تم النسخ', 'Copied')));
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  window.__DAFACC = () => ST.maps.acc; EXT.tabs.push(['conn', '★ ربط مباشر بالبرنامج (API)']); EXT.views.conn = view; EXT.binds.conn = bind;
})();
