/* api-providers.js — any accounting program with an API, not only Daftra.
   Read-only pulls only; writes to every program stay locked in this tool.
   Keys/tokens are passed in memory from the masked field, sent only to the
   chosen program's own HTTPS origin, never logged or stored by this file.
   Official docs consulted 2026-12-11:
   - Qoyod: https://api.qoyod.com/ (REST 2.0, API-KEY header, 19 resources)
   - Odoo external API: JSON-RPC /jsonrpc, common.authenticate +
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
    { id: 'daftra', ar: 'Daftra / دفترة', en: 'Daftra', statusAr: 'مجرّب على حسابك', statusEn: 'Tested on your account', base: '' },
    { id: 'qoyod', ar: 'Qoyod / قيود', en: 'Qoyod', statusAr: 'مهيأ من الوثائق، يحتاج اختبار حساب حقيقي', statusEn: 'Prepared from docs, needs a real-account test', base: 'https://api.qoyod.com/2.0' },
    { id: 'odoo', ar: 'Odoo / أودو', en: 'Odoo', statusAr: 'مهيأ من الوثائق، يحتاج اختبار حساب حقيقي', statusEn: 'Prepared from docs, needs a real-account test', base: 'https://mycompany.odoo.com' },
    { id: 'zoho', ar: 'Zoho Books', en: 'Zoho Books', statusAr: 'مهيأ من الوثائق، يحتاج OAuth واختبار حساب حقيقي', statusEn: 'Prepared from docs, needs OAuth + real-account test', base: 'https://www.zohoapis.sa/books/v3' },
    { id: 'wafeq', ar: 'Wafeq / وافق', en: 'Wafeq', statusAr: 'مهيأ من الوثائق، يحتاج اختبار حساب حقيقي', statusEn: 'Prepared from docs, needs a real-account test', base: 'https://api.wafeq.com/v1' },
    { id: 'generic', ar: 'أي برنامج آخر (REST API عام)', en: 'Any other program (generic REST API)', statusAr: 'عام: عنوان أساسي + هيدر + مسارات قابلة للتعديل', statusEn: 'Generic: base URL + header + editable paths', base: 'https://api.example.com/v1' }
  ];
  const TABLES = [
    { id: 'journals', ar: 'قيود اليومية (سطر لكل حساب)', en: 'Journal lines' },
    { id: 'tb', ar: 'ميزان مراجعة محسوب من القيود (سنين سابقة + تراكمي)', en: 'Trial balance computed from journals' },
    { id: 'coa', ar: 'دليل الحسابات', en: 'Chart of accounts' },
    { id: 'clients', ar: 'العملاء', en: 'Clients' },
    { id: 'suppliers', ar: 'الموردين', en: 'Suppliers' },
    { id: 'invoices', ar: 'الفواتير', en: 'Invoices' },
    { id: 'payments', ar: 'المدفوعات والتحصيلات', en: 'Payments / receipts' },
    { id: 'products', ar: 'المنتجات والأصناف', en: 'Products / items' }
  ];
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
          'بيان السطر': pk(f, /(^|\.)(description|name|label|memo|notes?)$/i),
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
      const key = (r['كود الحساب'] || '') + '|' + (r['الحساب'] || r['معرف الحساب'] || '');
      const a = acc[key] = acc[key] || { code: r['كود الحساب'] || '', name: r['الحساب'] || String(r['معرف الحساب'] || ''), ob: 0, oc: 0, pd: 0, pc: 0 };
      const d = String(r['التاريخ'] || ''), dr = num(r['مدين']), cr = num(r['دائن']);
      if (!year || (d >= year + '-01-01' && d <= year + '-12-31')) { a.pd += dr; a.pc += cr; }
      else if (d && d < year + '-01-01') { a.ob += dr; a.oc += cr; }
    });
    return Object.values(acc).map(a => {
      const netO = a.ob - a.oc, netC = netO + a.pd - a.pc;
      const ob = netO > 0 ? netO : 0, oc = netO < 0 ? -netO : 0, dr = netC > 0 ? netC : 0, cr = netC < 0 ? -netC : 0;
      return { 'الاسم': a.name, 'الكود': a.code, 'نوع الحساب': 'حساب فرعي', 'سنة الميزان': year || '', 'افتتاحي مدين': ob, 'افتتاحي دائن': oc, 'حركة مدين': a.pd, 'حركة دائن': a.pc, 'ختامي مدين': dr, 'ختامي دائن': cr, 'مدين': dr, 'دائن': cr, 'مدين قبل': ob, 'دائن قبل': oc, 'مدين الفترة': a.pd, 'دائن الفترة': a.pc };
    }).filter(r => r['افتتاحي مدين'] || r['افتتاحي دائن'] || r['حركة مدين'] || r['حركة دائن'] || r['ختامي مدين'] || r['ختامي دائن']);
  }
  function mapSimple(id, rows) {
    return (rows || []).map(raw => {
      const r = flat(raw);
      const base = { 'الكود': pk(r, /(^|\.)(code|number|sku)$/i) || pk(r, /(^|\.)id$/i), 'الاسم': pk(r, /(^|\.)(name|display_name|business_name|contact_name|item_name)$/i) };
      if (id === 'coa') return Object.assign({ 'كود الحساب': base['الكود'], 'اسم الحساب': base['الاسم'], 'نوع الحساب': /credit|دائن/i.test(String(pk(r, /(^|\.)(type|nature|account_type|classification)$/i))) ? 'دائن' : 'مدين', 'مستوى الحساب': 'حساب فرعي', 'مركز التكلفة': '' }, r);
      if (id === 'invoices') return Object.assign({ 'رقم الفاتورة': pk(r, /(invoice_?number|(^|\.)number|(^|\.)name|(^|\.)id)$/i), 'التاريخ': dateOf(r), 'العميل': String(pair(raw.contact_id ?? raw.customer_id ?? raw.partner_id ?? pk(r, /contact_?name$|customer_?name$|partner_?name$/i)) || ''), 'الإجمالي': num(pk(r, /(^|\.)(total|amount_total|grand_total|amount)$/i)), 'المدفوع': num(pk(r, /(paid|amount_paid|payment_made)$/i)), 'المتبقي': num(pk(r, /(balance|amount_residual|due_amount|outstanding)$/i)), 'الحالة': pk(r, /(^|\.)(status|state|payment_state)$/i) }, r);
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
    else if (cfg.prog === 'generic') h[cfg.header || 'Authorization'] = key;
    return h;
  }
  const PATHS = {
    qoyod: { coa: '/accounts', clients: '/customers', suppliers: '/vendors', invoices: '/invoices', payments: '/invoice_payments', products: '/products', journals: '/journal_entries' },
    zoho: { coa: '/chartofaccounts', clients: '/contacts?contact_type=customer', suppliers: '/contacts?contact_type=vendor', invoices: '/invoices', payments: '/customerpayments', products: '/items', journals: '/journals' },
    wafeq: { coa: '/accounts/', clients: '/contacts/', suppliers: '/contacts/', invoices: '/invoices/', payments: '/payments/', products: '/items/', journals: '/journals/' },
    generic: { coa: '/accounts', clients: '/customers', suppliers: '/suppliers', invoices: '/invoices', payments: '/payments', products: '/products', journals: '/journal-entries' }
  };
  function pathsFor(cfg) {
    const p = Object.assign({}, PATHS[cfg.prog] || PATHS.generic);
    if (cfg.prog === 'generic' && cfg.paths) String(cfg.paths).split(/[,;\n]+/).forEach(s => { const m = s.split('='); if (m.length >= 2 && p[m[0].trim()] !== undefined) p[m[0].trim()] = m.slice(1).join('=').trim(); });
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
    const all = []; let page = 1;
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
      const its = items(j); all.push(...its);
      const more = isObj(j) && ((j.page_context && j.page_context.has_more_page) || (j.next && page < 200));
      if (!its.length || its.length < 2 || (!more && its.length < 100 && cfg.prog !== 'zoho')) break;
      if (cfg.prog === 'zoho' && !more) break;
    }
    if (cfg.prog === 'wafeq' && (id === 'clients' || id === 'suppliers')) {
      const want = id === 'clients' ? /customer|client|عميل/i : /supplier|vendor|مورد/i;
      const f = all.filter(x => want.test(String(flat(x)['type'] || flat(x)['contact_type'] || '')));
      return f.length ? f : all;
    }
    return all;
  }
  /* Odoo JSON-RPC: authenticate then search_read per model (read-only). */
  async function odooCall(cfg, service, method, args, fetchFn) {
    const base = cleanBase(cfg.base);
    if (!/^https:\/\//i.test(base)) throw new Error('Odoo URL must start with https://');
    const r = await (fetchFn || fetch)(base + '/jsonrpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', id: Date.now(), params: { service, method, args } }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j.error) throw new Error(String((j.error.data && j.error.data.message) || j.error.message || 'Odoo error').slice(0, 160));
    return j.result;
  }
  async function pullOdooTable(cfg, id, fetchFn, uid) {
    const models = { coa: ['account.account', [], ['code', 'name', 'account_type']],
      clients: ['res.partner', [['customer_rank', '>', 0]], ['name', 'email', 'phone', 'vat']],
      suppliers: ['res.partner', [['supplier_rank', '>', 0]], ['name', 'email', 'phone', 'vat']],
      invoices: ['account.move', [['move_type', 'in', ['out_invoice', 'out_refund']]], ['name', 'invoice_date', 'partner_id', 'amount_total', 'amount_residual', 'payment_state', 'state']],
      payments: ['account.payment', [], ['date', 'amount', 'partner_id', 'payment_type', 'state']],
      products: ['product.product', [], ['default_code', 'name', 'list_price', 'standard_price']],
      journals: ['account.move.line', [['parent_state', '=', 'posted']], ['date', 'move_id', 'account_id', 'name', 'debit', 'credit', 'partner_id', 'analytic_distribution']] };
    const m = models[id]; if (!m) return [];
    const all = []; let offset = 0;
    for (let i = 0; i < 200; i++) {
      const rows = await odooCall(cfg, 'object', 'execute_kw', [cfg.org, uid, cfg.key, m[0], 'search_read', [m[1]], { fields: m[2], limit: 1000, offset, order: 'id' }], fetchFn);
      if (!Array.isArray(rows) || !rows.length) break;
      all.push(...rows); offset += rows.length; if (rows.length < 1000) break;
    }
    if (id === 'journals') return all.map(x => ({ date: x.date, number: pair(x.move_id), description: x.name, account_id: pairId(x.account_id), account: pair(x.account_id), debit: x.debit, credit: x.credit, cost_center: x.analytic_distribution ? JSON.stringify(x.analytic_distribution) : '' }));
    return all;
  }
  async function test(cfg, fetchFn) {
    if (cfg.prog === 'odoo') {
      if (!cfg.org || !cfg.user || !cfg.key) throw new Error('Odoo needs database, username and API key/password');
      const uid = await odooCall(cfg, 'common', 'authenticate', [cfg.org, cfg.user, cfg.key, {}], fetchFn);
      if (!uid) throw new Error('Odoo authentication failed (database/username/key)');
      return { ok: true, uid };
    }
    if (cfg.prog === 'zoho' && !cfg.org) throw new Error('Zoho needs organization_id');
    const rows = await pullRestTable(cfg, 'clients', fetchFn);
    return { ok: true, rows: rows.length };
  }
  async function pullAll(cfg, sel, years, intake, log, fetchFn) {
    let uid = null, okAny = false, jrows = null;
    if (cfg.prog === 'odoo') { const t = await test(cfg, fetchFn); uid = t.uid; log('✓ Odoo authenticate'); }
    const order = ['coa', 'clients', 'suppliers', 'invoices', 'payments', 'products', 'journals'];
    for (const id of order) {
      if (!sel[id] && !(id === 'journals' && sel.tb)) continue;
      try {
        const raw = cfg.prog === 'odoo' ? await pullOdooTable(cfg, id, fetchFn, uid) : await pullRestTable(cfg, id, fetchFn, log);
        const rows = id === 'journals' ? mapJournals(raw, cfg.prog) : mapSimple(id, raw);
        if (id === 'journals') jrows = rows;
        if (rows.length) { okAny = true; await intake([new File([toCsv(rows)], cfg.prog + '-' + id + '.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' ' + id + ': ' + rows.length); }
        else log(cfg.prog + ' ' + id + ': empty');
      } catch (e) { log(cfg.prog + ' ' + id + ': ' + String(e.message || e).slice(0, 140) + ' — CSV/script fallback available'); if (/Failed to fetch|NetworkError|net/i.test(String(e.message))) { const er = new Error('CORS'); er.cors = true; er.partial = okAny; throw er; } }
    }
    if (sel.tb && jrows && jrows.length) {
      for (const yr of (years || []).concat([null])) {
        const rows = buildTB(jrows, yr);
        if (rows.length) { okAny = true; await intake([new File([toCsv(rows)], cfg.prog + '-trial-balance' + (yr ? '-' + yr : '') + '.csv', { type: 'text/csv' })]); log('✓ ' + cfg.prog + ' trial balance ' + (yr || 'cumulative') + ': ' + rows.length); }
      }
    } else if (sel.tb) log('Trial balance: no journal lines pulled, so it cannot be computed. Upload a trial-balance CSV.');
    return okAny;
  }
  function script(cfg) {
    return 'import os, requests, csv, json\n# Run on YOUR PC only. Set the key in an environment variable, never share it.\nBASE = "' + cleanBase(cfg.base || '') + '"\nKEY = os.environ["ACCOUNTING_API_KEY"]\nHEADERS = {"Accept": "application/json", "' + (cfg.prog === 'qoyod' ? 'API-KEY' : cfg.prog === 'generic' ? (cfg.header || 'Authorization') : 'Authorization') + '": ' + (cfg.prog === 'wafeq' ? '"Api-Key " + KEY' : cfg.prog === 'zoho' ? '"Zoho-oauthtoken " + KEY' : 'KEY') + '}\nPATHS = ' + JSON.stringify(pathsFor(cfg)) + '\nfor name, path in PATHS.items():\n    rows, page = [], 1\n    while page <= 200:\n        sep = "&" if "?" in path else "?"\n        r = requests.get(BASE + path + sep + "page=" + str(page), headers=HEADERS, timeout=60)\n        r.raise_for_status(); j = r.json()\n        data = j if isinstance(j, list) else (j.get("data") or j.get("items") or j.get("results") or [])\n        if not data: break\n        rows += data; page += 1\n        if len(data) < 2: break\n    if rows:\n        flat = [{k: (v if not isinstance(v, (dict, list)) else json.dumps(v, ensure_ascii=False)) for k, v in x.items()} for x in rows]\n        with open("' + cfg.prog + '-%s.csv" % name, "w", newline="", encoding="utf-8-sig") as f:\n            w = csv.DictWriter(f, fieldnames=sorted({k for x in flat for k in x})); w.writeheader(); w.writerows(flat)\n    print(name, len(rows))\n';
  }
  const api = { PROGS, TABLES, pathsFor, headersFor, mapJournals, buildTB, mapSimple, pullRestTable, pullOdooTable, odooCall, test, pullAll, script, items, flat };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  window.__APIPROV = api;
})();
