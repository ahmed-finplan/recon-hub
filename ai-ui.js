/* ai-ui.js - AI assistant chat: typed commands -> structured command -> preview -> (write) confirm. Keys stay in this browser. */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), $ = id => document.getElementById(id);
  const co = () => window.__RHCO && window.__RHCO.conn ? window.__RHCO.conn() : null;
  const GK = 'rh_gem_v1'; const cid = () => (co() || { id: '_none' }).id;
  let gs = {}; try { sessionStorage.removeItem(GK); } catch (e) { } // keys live in localStorage only (when remembered) or in memory; no sessionStorage copy
  let gl = {}; try { gl = JSON.parse(localStorage.getItem(GK) || '{}'); } catch (e) { }
  const PV = [['gemini', 'Gemini (Google)', 'https://aistudio.google.com/apikey'], ['groq', 'Groq', 'https://console.groq.com/keys'], ['openrouter', 'OpenRouter (free models)', 'https://openrouter.ai/keys'], ['mistral', 'Mistral', 'https://console.mistral.ai/api-keys'], ['openai', 'ChatGPT (OpenAI)', 'https://platform.openai.com/api-keys'], ['anthropic', 'Claude (Anthropic)', 'https://console.anthropic.com/settings/keys']];
  const kk = p => p === 'gemini' ? '_ai' : '_k|' + p;
  const legacy = p => { for (const M of [gs, gl]) { for (const k of Object.keys(M)) { if (p === 'gemini' ? (k !== '_ai' && M[k] && k.indexOf('|') < 0) : k.endsWith('|' + p)) return M[k] || ''; } } return ''; };
  const rawKey = p => gs[kk(p)] || gl[kk(p)] || legacy(p);
  const SPL = s => String(s || '').split(/[\s,;]+/).filter(Boolean), OV = {};
  const pkeys = p => SPL(rawKey(p)), pkey = p => OV[p] || pkeys(p)[0] || '';
  const setPKey = (p, k, rem) => { const K = kk(p); [gs, gl].forEach(M => Object.keys(M).forEach(k => { if (k !== K && (p === 'gemini' ? k.indexOf('|') < 0 : k.endsWith('|' + p))) delete M[k]; })); if (k) gs[K] = k; else delete gs[K]; if (rem && k) gl[K] = k; else delete gl[K]; try { localStorage.setItem(GK, JSON.stringify(gl)); } catch (e) { } };
  const gkey = () => pkey('gemini');
  let qyMem = ''; const qyGet = () => { if (qyMem) return qyMem; try { return localStorage.getItem('rh_qyk') || ''; } catch (e) { return ''; } };
  const qySet = (k, rem) => { qyMem = k || ''; try { if (rem && k) localStorage.setItem('rh_qyk', k); else localStorage.removeItem('rh_qyk'); } catch (e) { } };
  window.__QOYKEY = qyGet; window.__AIGEM = () => pkey('gemini');
  const qyBox = () => '<div style="margin:8px 0;padding:6px 8px;border:2px solid #be123c;border-radius:8px;background:#fff"><b>' + T('مفتاح قيود (Qoyod API-KEY)', 'Qoyod API-KEY') + '</b> <small>' + T('(بيستخدمه بس تبويب «إرسال القيود إلى قيود» ومش بيتبعت لغير قيود)', '(used only by the Send-to-Qoyod tab; sent only to Qoyod)') + '</small><div style="margin:3px 0"><input type="password" autocomplete="off" spellcheck="false" data-kbq="1" placeholder="' + T('الصق مفتاح قيود هنا', 'Paste the Qoyod key here') + '" value="' + esc(qyGet()) + '" style="width:100%;max-width:420px"></div></div>';
  window.__AIKEY = () => pkey('gemini') || (PV.some(x => x[0] !== 'gemini' && pkeys(x[0]).length) ? 'multi-provider' : '');
  const setKey = (k, rem) => { gs[cid()] = k; if (rem) gl[cid()] = k; else delete gl[cid()]; try { localStorage.setItem(GK, JSON.stringify(gl)); } catch (e) { } };
  const LOG = []; let pending = null, busy = false;
  const live = () => { const c = co(); return !!(c && c.activated && c.key && c.sub); };
  const say = (who, html) => { LOG.push({ who, html }); window.__render(); setTimeout(() => { const b = $('ai-log'); if (b) b.scrollTop = b.scrollHeight; }, 0); };

  // ---- command understanding: Gemini (free tier) when a key exists, otherwise simple built-in rules
  const SYS = 'You turn a user request about an accounting system into ONE JSON command. Reply with JSON only. Schemas: {"action":"get_statement","kind":"customer|supplier","name":"..."} | {"action":"add_supplier","business_name":"...","email":"","phone":""} | {"action":"add_invoice","type":"sales|purchase","customer":"customer for sales, supplier for purchase","date":"YYYY-MM-DD","items":[{"description":"...","qty":1,"unit_price":0}],"vat_percent":15} | {"action":"get_code","kind":"customer|supplier","name":"..."} | {"action":"add_customer","business_name":"...","code":"","phone":""} | {"action":"open_page","page":"customer_statement|supplier_statement|account_statement|reconciliation|sales|dashboard|financial_reports|feasibility|contracts|settings"} | {"action":"unknown","reason":"..."}. Use open_page when the user asks to make, show or open a report or screen without naming one customer or supplier (for example "make my account statement" = account_statement). Never invent amounts, names or dates that the user did not say; leave them empty instead. Arabic and English input are both allowed.';
  const HIST = [];
  const EXTRA = 'Extra actions: {"action":"find","kind":"customer|supplier","name":"..."} to search names or codes; {"action":"answer","text":"short helpful reply in the user\'s language"} for greetings, questions, or when you must ask which customer or supplier. If a customer or supplier is not found, the app offers to create it automatically with the next code, so just use get_code. The user speaks freely like to a person, in Arabic (often Egyptian) or English, with typos. Understand the intent, never require fixed phrases. For "name" copy the closest entry from the loaded list below (its name part) when one matches, otherwise the words the user said. A request for a customer or supplier code means get_code. If they ask for a code without any name, use answer to ask which one. Journal entries: {"action":"add_journal_entry","date":"YYYY-MM-DD or empty","description":"...","lines":[{"account":"account name or code as said","debit":0,"credit":0}]} when the user asks to record, post or enter an entry (قيد, سجل قيد, عهدة, تحويل). The user does NOT type exact account names: write the account of each line as the closest name from the loaded chart of accounts and people below (a bank named in words = the matching bank account; a person = their account), or the words said if none match. Infer the lines from the wording: paying, transferring or settling to someone (حوالة، تحويل، دفعت، سداد، سددت، transfer to, paid) = debit that person, credit the bank or cash; receiving money (استلمت، قبضت، حوّل لي، received) = debit the bank or cash, credit that person; both lines carry the same amount. Put a short clean description (for example: حوالة إلى محمد رياض - بنك الرياض), not the whole sentence. Fill only amounts, accounts and dates the user actually said; if something is missing, use answer to ask for exactly the missing piece in plain Arabic. Never invent amounts. ACCOUNT CODING (journal entries): the user may write in any wording, Egyptian or Gulf Arabic, English or mixed, with typos, missing hamza or dots, and arbitrary word order. First work out what happened, then pick accounts only from the loaded chart. Common meanings: دفعت/سددت/صرفت + an expense word (إيجار rent، كهرباء، مياه، انترنت، اتصالات، وقود/بنزين، صيانة، رواتب/مرتب، مواصلات، ضيافة، قرطاسية، دعاية) = debit that expense account, credit cash or the named bank; purchased an asset (جهاز، سيارة، معدات، أثاث، لابتوب، عدة) = debit the matching fixed-asset account, not an expense; شراء بضاعة/مواد = debit purchases or inventory; بيع/مبيعات/فاتورة لعميل = debit customer or cash, credit sales; سلفة/عهدة/جاري الشريك = debit or credit that person account as worded; استرداد/مرتجع = reverse the original direction. VAT: if the user says شامل الضريبة / including VAT, split the amount: net = amount/1.15, VAT = amount-net, with VAT on a separate VAT-input account (purchases) or VAT-output account (sales) from the chart; if he says بدون ضريبة or does not mention VAT, do not add VAT lines. Round to 2 decimals and make debit equal credit. If two or more chart accounts fit equally, or the payer (cash, which bank, which partner) is not stated, do NOT guess: use {"action":"answer","text":"..."} to ask one short question that lists the 2 to 3 candidate account names from the chart. Add a short "reason" field (one sentence, in the user\'s language) to every add_journal_entry saying why each account was chosen. Never post anything yourself; the user confirms every entry.';
  const sys = () => SYS + EXTRA + context();
  const GM = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3-flash-preview'];
  const why = (st, msg) => { const m = String(msg || '').slice(0, 160); return st === 400 ? T('المفتاح غير صالح أو الطلب خاطئ', 'The key is invalid or the request is wrong') + ' (400)' : st === 401 || st === 403 ? T('المفتاح مرفوض أو مقيّد (تأكد أنه مفتاح Gemini من Google AI Studio وغير مقيّد بموقع آخر)', 'The key was rejected or restricted (use a Gemini key from Google AI Studio, not restricted to another site)') + ' (' + st + ')' : st === 404 ? T('اسم النموذج غير متاح لمفتاحك', 'The model name is not available for your key') + ' (404)' : st === 503 ? T('خوادم Gemini مزدحمة الآن، حاول بعد قليل', 'Gemini is overloaded right now, try again shortly') + ' (503)' : st === 429 ? T('تجاوزت حد الاستخدام المجاني. انتظر دقيقة أو حتى الغد', 'Free usage limit reached. Wait a minute or until tomorrow') + ' (429)' : T('خطأ من Gemini', 'Gemini error') + ' (' + st + ')'; };
  async function listModels() { try { const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': gkey() } }); if (!r.ok) return []; const j = await r.json(); return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash/i.test(m.name) && !/tts|image|live|audio|omni|embed/i.test(m.name)).map(m => m.name.replace(/^models\//, '')); } catch (e) { return []; } }
  async function gemini(text) {
    const call = async model => fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gkey(), 'x-rh-direct': '1' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys() }] }, contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
    let tried = [], model = sessionStorage.getItem('rh_gem_model') || GM[0], r, last = 0;
    const order = [model].concat(GM.filter(x => x !== model));
    for (let i = 0; i < order.length; i++) { r = await call(order[i]); if (r.status === 503 || r.status === 500) { await new Promise(z => setTimeout(z, 1500)); r = await call(order[i]); } last = r.status; tried.push(order[i]); if (r.ok) { model = order[i]; break; } if (![404, 429, 500, 503].includes(r.status)) break; }
    if (!r.ok && (last === 404 || last === 503)) { const L = (await listModels()).filter(x => !tried.includes(x)).slice(0, 3); for (const m of L) { r = await call(m); last = r.status; if (r.ok) { model = m; break; } } }
    if (!r.ok) { let msg = ''; try { msg = (await r.json()).error.message; } catch (e) { } const er = new Error(why(last, msg)); er.plain = true; throw er; }
    try { sessionStorage.setItem('rh_gem_model', model); } catch (e) { }
    const j = await r.json(); const t = j.candidates && j.candidates[0] && j.candidates[0].content.parts.map(p => p.text).join(''); const mm = String(t).match(/\{[\s\S]*\}/); return JSON.parse(mm ? mm[0] : t);
  }
  const PG = { customer_statement: 'pinc', supplier_statement: 'pins', account_statement: 'acs', reconciliation: 'recon', sales: 'sales', dashboard: 'pindb', financial_reports: 'acct', feasibility: 'feas', contracts: 'pinct', settings: 'settings' };
  const PN = { customer_statement: ['كشف حساب العملاء', 'Customer statements'], supplier_statement: ['كشف حساب الموردين', 'Supplier statements'], account_statement: ['كشوف الحسابات', 'Account statements'], reconciliation: ['مطابقة الحسابات', 'Account reconciliation'], sales: ['تحليل المبيعات', 'Sales analysis'], dashboard: ['لوحة التحكم', 'Dashboard'], financial_reports: ['المحاسبة والتقارير', 'Accounting and reports'], feasibility: ['دراسة الجدوى', 'Feasibility study'], contracts: ['العقود', 'Contracts'], settings: ['الإعدادات', 'Settings'] };
  // other free-tier providers (OpenAI-compatible APIs); the model is discovered from the provider's own model list
  const OA = { groq: { base: 'https://api.groq.com/openai/v1', pref: [/gpt-oss-20b|gpt-oss-120b/, /llama-3\.3-70b/, /llama/] }, openrouter: { base: 'https://openrouter.ai/api/v1', pref: [/llama.*:free$/, /(qwen|gemma|mistral).*:free$/, /:free$/] }, mistral: { base: 'https://api.mistral.ai/v1', pref: [/mistral-small-latest/, /mistral-small/, /ministral/] }, openai: { base: 'https://api.openai.com/v1', pref: [/^gpt-4o-mini$/, /^gpt-4\.1-mini$/, /^gpt-4o$/, /^gpt-/] } };
  async function claude(text) {
    const H1 = { 'Content-Type': 'application/json', 'x-api-key': pkey('anthropic'), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: H1, body: JSON.stringify({ model: 'claude-3-5-haiku-latest', max_tokens: 1500, system: sys(), messages: [{ role: 'user', content: text }] }) });
    if (!r.ok) throw new Error(why2('anthropic', r.status));
    const t = ((await r.json()).content || []).map(c => c.text || '').join(''); const m = String(t).match(/\{[\s\S]*\}/); return JSON.parse(m ? m[0] : t);
  }
  const prefPv = () => { try { return localStorage.getItem('rh_pref_pv') || 'gemini'; } catch (e) { return 'gemini'; } };
  // ---- ONE multi-provider layer for EVERY Gemini-shaped call in the hub (invoice reader, study assistant, journal assistant, readDoc...).
  // Gemini keys rotate; if they fail or run out, the next provider (Groq / OpenRouter / Mistral / ChatGPT / Claude) answers. Vision-capable models only get images; PDFs go only to Claude.
  (function () {
    if (window.__RH_SHIM || !window.fetch) return; window.__RH_SHIM = 1;
    const F0 = window.fetch.bind(window);
    const GURL = /generativelanguage\.googleapis\.com\/v1beta\/models\/[^:?]+:generateContent/;
    const OAI = { groq: { base: 'https://api.groq.com/openai/v1', text: ['llama-3.3-70b-versatile', 'openai/gpt-oss-20b'], vision: ['meta-llama/llama-4-scout-17b-16e-instruct'] }, openrouter: { base: 'https://openrouter.ai/api/v1', text: ['meta-llama/llama-3.3-70b-instruct:free', 'qwen/qwen-2.5-72b-instruct:free'], vision: ['google/gemma-3-27b-it:free', 'meta-llama/llama-3.2-11b-vision-instruct:free'] }, mistral: { base: 'https://api.mistral.ai/v1', text: ['mistral-small-latest'], vision: ['mistral-small-latest', 'pixtral-12b-latest'] }, openai: { base: 'https://api.openai.com/v1', text: ['gpt-4o-mini'], vision: ['gpt-4o-mini'] } };
    const CLAUDE = { text: ['claude-3-5-haiku-latest', 'claude-sonnet-4-5'], vision: ['claude-sonnet-4-5', 'claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'] };
    const hdr = (o, k) => { const h = o && o.headers || {}; if (h.get) return h.get(k) || ''; for (const x in h) if (x.toLowerCase() === k.toLowerCase()) return h[x]; return ''; };
    const okResp = (text, via) => new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', index: 0 }], usageMetadata: {}, modelVersion: via }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const errResp = (st, msg) => new Response(JSON.stringify({ error: { code: st, message: msg } }), { status: st, headers: { 'Content-Type': 'application/json' } });
    function parse(b) {
      const sys = ((b.systemInstruction && b.systemInstruction.parts) || []).map(p => p.text || '').join('\n'); let img = false, pdf = false;
      const msgs = (b.contents || []).map(c => ({ role: c.role === 'model' ? 'assistant' : 'user', parts: (c.parts || []).map(p => { if (p.inlineData || p.inline_data) { const d = p.inlineData || p.inline_data, m = d.mimeType || d.mime_type || ''; if (/pdf/i.test(m)) pdf = true; else img = true; return { m, d: d.data }; } return { t: p.text || '' }; }) }));
      const gc = b.generationConfig || {}; return { sys, msgs, img, pdf, json: gc.responseMimeType === 'application/json', temp: gc.temperature == null ? 0.2 : gc.temperature, max: Math.min(gc.maxOutputTokens || 4096, 8000) };
    }
    async function callOAI(pv, key, model, P) {
      const o = OAI[pv], jsonNote = P.json ? '\nReturn ONLY one valid JSON value, no markdown.' : '';
      const messages = [{ role: 'system', content: (P.sys || '') + jsonNote }].concat(P.msgs.map(m => ({ role: m.role, content: m.parts.some(x => x.d) ? m.parts.map(x => x.d ? { type: 'image_url', image_url: { url: 'data:' + (x.m || 'image/png') + ';base64,' + x.d } } : { type: 'text', text: x.t || '' }) : m.parts.map(x => x.t || '').join('\n') })));
      const body = { model, messages, temperature: P.temp, max_tokens: P.max }; if (P.json && pv !== 'openrouter') body.response_format = { type: 'json_object' };
      const r = await F0(o.base + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
      if (!r.ok) { const e = new Error(pv + ' ' + r.status); e.st = r.status; throw e; }
      const j = await r.json(); const t = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content; if (!t) throw new Error(pv + ' empty'); return String(t);
    }
    async function callClaude(key, model, P) {
      const messages = P.msgs.map(m => ({ role: m.role, content: m.parts.map(x => x.d ? (/pdf/i.test(x.m) ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: x.d } } : { type: 'image', source: { type: 'base64', media_type: x.m || 'image/png', data: x.d } }) : { type: 'text', text: x.t || ' ' }) }));
      const r = await F0('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model, max_tokens: P.max, temperature: Math.min(1, P.temp), system: (P.sys || '') + (P.json ? '\nReturn ONLY one valid JSON value, no markdown.' : ''), messages }) });
      if (!r.ok) { const e = new Error('anthropic ' + r.status); e.st = r.status; throw e; }
      const j = await r.json(); const t = (j.content || []).map(c => c.text || '').join(''); if (!t) throw new Error('anthropic empty'); return t;
    }
    window.__RH_SHIM_TEST = { parse };
    window.fetch = async function (url, opts) {
      const u = typeof url === 'string' ? url : (url && url.url) || '';
      if (!GURL.test(u) || !opts || String(opts.method || 'GET').toUpperCase() !== 'POST') return F0(url, opts);
      if (hdr(opts, 'x-rh-direct')) { const h = Object.assign({}, opts.headers); delete h['x-rh-direct']; return F0(url, Object.assign({}, opts, { headers: h })); }
      let body; try { body = JSON.parse(opts.body); } catch (e) { return F0(url, opts); }
      let lastGem = null; const errs = [];
      const gk = pkeys('gemini');
      for (const k of gk) {
        try { const h = Object.assign({}, opts.headers, { 'x-goog-api-key': k }); const r = await F0(url, Object.assign({}, opts, { headers: h })); if (r.ok || r.status === 404) return r; lastGem = r; errs.push('gemini ' + r.status); } catch (e) { errs.push('gemini net'); }
      }
      const P = parse(body), ord = PV.slice().sort((x, y) => (y[0] === prefPv()) - (x[0] === prefPv())).map(x => x[0]).filter(x => x !== 'gemini');
      for (const pv of ord) {
        const ks = pkeys(pv); if (!ks.length) continue;
        if (pv === 'anthropic') {
          for (const k of ks) for (const m of (P.img || P.pdf) ? CLAUDE.vision : CLAUDE.text) { try { return okResp(await callClaude(k, m, P), 'anthropic:' + m); } catch (e) { errs.push('anthropic ' + (e.st || 'err')); if (e.st === 401 || e.st === 403 || e.st === 429) break; } }
          continue;
        }
        const o = OAI[pv]; if (!o || P.pdf) continue; const models = P.img ? o.vision : o.text;
        for (const k of ks) for (const m of models) { try { return okResp(await callOAI(pv, k, m, P), pv + ':' + m); } catch (e) { errs.push(pv + ' ' + (e.st || 'err')); if (e.st === 401 || e.st === 403 || e.st === 429) break; } }
      }
      if (lastGem) return lastGem;
      return errResp(401, 'No working AI key: ' + (errs.join(', ') || 'none entered'));
    };
  })();
  async function openai(pv, text) {
    const o = OA[pv], H0 = { Authorization: 'Bearer ' + pkey(pv) };
    let model = sessionStorage.getItem('rh_m_' + pv);
    if (!model) { const r = await fetch(o.base + '/models', { headers: H0 }); if (!r.ok) { const er = new Error(why2(pv, r.status)); throw er; } const ids = ((await r.json()).data || []).map(m => m.id).filter(i => !/whisper|tts|guard|embed|moderation|vision|image|audio|ocr/i.test(i)); for (const rx of o.pref) { model = ids.find(i => rx.test(i)); if (model) break; } if (!model) throw new Error(T('لا يوجد نموذج مناسب في حسابك', 'No suitable model on your account')); }
    const r = await fetch(o.base + '/chat/completions', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H0), body: JSON.stringify({ model, temperature: 0, messages: [{ role: 'system', content: sys() }, { role: 'user', content: text }], response_format: pv === 'openrouter' ? undefined : { type: 'json_object' } }) });
    if (!r.ok) { sessionStorage.removeItem('rh_m_' + pv); throw new Error(why2(pv, r.status)); }
    try { sessionStorage.setItem('rh_m_' + pv, model); } catch (e) { }
    const t = (await r.json()).choices[0].message.content; const m = String(t).match(/\{[\s\S]*\}/); return JSON.parse(m ? m[0] : t);
  }
  const why2 = (pv, st) => pv + ': ' + why(st, '');
  const run1 = (pv, t) => pv === 'gemini' ? gemini(t) : pv === 'anthropic' ? claude(t) : openai(pv, t);
  async function tryProv(pv, t) {
    const ks = pkeys(pv); let last = null;
    for (const k of ks) { OV[pv] = k; try { return await run1(pv, t); } catch (e) { last = e; } finally { delete OV[pv]; } }
    throw last || new Error(pv + ': no key');
  }
  const xrevOn = () => { try { return localStorage.getItem('rh_xrev') === '1'; } catch (e) { return false; } };
  window.__AIASK = text => askAI(text);
  async function askAI(text) {
    const errs = [], ord = PV.slice().sort((x, y) => (y[0] === prefPv()) - (x[0] === prefPv()));
    for (const [pv] of ord) {
      if (!pkey(pv)) continue;
      try {
        const res = await tryProv(pv, text);
        if (xrevOn()) {
          const second = ord.find(x => x[0] !== pv && pkey(x[0]));
          if (second) { try { const r2 = await tryProv(second[0], text + '\n\nمسودة رد من نموذج آخر (راجعها وصحّح أي خطأ فقط، وأعد نفس صيغة JSON بدون تغيير الغرض): ' + JSON.stringify(res)); if (r2 && typeof r2 === 'object' && r2.action) { r2._reviewed = second[1]; return r2; } } catch (e2) { } }
        }
        return res;
      } catch (e) { errs.push(pv + ': ' + (e instanceof SyntaxError ? T('رد غير مفهوم من الخدمة', 'Unreadable reply from the service') : e.message)); }
    }
    const er = new Error(errs.join(' | ')); throw er;
  }
  function rules(text) {
    const t = text.trim(); let m;
    if (/^(?:افتح|اعرض|open|show|make|اعمل|اعمل لي|اريد|أريد)(?:\s|$)/i.test(t) || /كشف حسابي|account statement/i.test(t)) { const k = /مبيعات|sales/i.test(t) ? 'sales' : /جدوى|feasib/i.test(t) ? 'feasibility' : /مطابق|reconcil/i.test(t) ? 'reconciliation' : /لوحة|dashboard/i.test(t) ? 'dashboard' : /عقود|contract/i.test(t) ? 'contracts' : /ميزانية|قوائم|تقارير|financial|balance sheet|income/i.test(t) ? 'financial_reports' : /مورد|supplier/i.test(t) ? 'supplier_statement' : /عميل|customer/i.test(t) && !/كشف حسابي/.test(t) ? 'customer_statement' : /كشف|statement/i.test(t) ? 'account_statement' : ''; if (k && !/(?:كشف(?: حساب)?|statement of)\s+(?:العميل|المورد|عميل|مورد|customer|supplier)\s+\S+/i.test(t)) return { action: 'open_page', page: k }; }
    if ((m = t.match(/^(customer|client|supplier|vendor)\s+code(?:\s+(?:of|for|name))?\s*(.*)$/i))) return { action: 'get_code', kind: /supplier|vendor/i.test(m[1]) ? 'supplier' : 'customer', name: m[2].trim() };
    if ((m = t.match(/(?:كود|رقم حساب|code(?: of| for)?)\s+(?:(?:ال)?(عميل|مورد)|(customer|client|supplier|vendor))(?:\s+(?:باسم|بإسم|اسمه|اسم|name|of|for))?\s*(.*)$/i))) return { action: 'get_code', kind: /مورد|supplier|vendor/i.test(m[1] || m[2]) ? 'supplier' : 'customer', name: (m[3] || '').replace(/^(?:او|أو|و|or)\s+(?:ال)?(?:مورد|عميل|supplier|customer)\s*$/i, '').trim() };
    if ((m = t.match(/^(?:add|create|new|أضف|اضف|إضافة|سجل|ادخل|أدخل)\s+(?:(?:new|a)\s+)*(?:عميل(?:ا)?|cu\w{0,3}[st]\w{0,3}mer|client)\s+(.+?)(?:\s+(?:بكود|برقم|كود|code)\s*(\S+))?$/i)) && !/^(?:كود|code)/i.test(m[1])) return { action: 'add_customer', business_name: m[1].trim(), code: (m[2] || '').trim(), phone: '' };
    if ((m = t.match(/(?:كشف(?: حساب)?|statement(?: of| for)?)\s+(?:(?:العميل|عميل|customer|client)\s+)?(?:(?:المورد|مورد|supplier|vendor)\s+)?(.+)/i))) { const sup = /مورد|المورد|supplier|vendor/i.test(t); return { action: 'get_statement', kind: sup ? 'supplier' : 'customer', name: m[1].trim() }; }
    if ((m = t.match(/(?:add|create|new)\s+(?:a\s+)?supplier\s+(.+)|(?:أضف|اضف|إضافة|سجل)\s+مورد(?:ا)?\s+(.+)/i))) return { action: 'add_supplier', business_name: (m[1] || m[2]).trim(), email: '', phone: '' };
    if ((m = t.match(/(?:^|\s)(?:كود|كوود|رقم حساب|code)\s+(?:(?:ال)?(?:عميل|مورد)\s+)?(?:(?:اسم|باسم|بإسم|name)\s+)?(.+)$/i)) && m[1].trim()) return { action: 'get_code', kind: /مورد|supplier|vendor/i.test(t) ? 'supplier' : 'customer', name: m[1].replace(/^(?:اسم|باسم|name)\s+/i, '').trim() };
    if ((m = t.match(/(?:حول|حوّل|تحويل|دفع|دفعت|سدد|سددت)\s*(?:مبلغ\s*)?([\d.,]+)\s*(?:ريال|رس|sar)?\s*من\s+(.+?)\s+(?:الى|إلى|ل|لـ)\s*(.+)$/i))) { const amt = +m[1].replace(/,/g, ''); if (amt > 0) return { action: 'add_journal_entry', date: '', description: t, lines: [{ account: m[3].trim(), debit: amt, credit: 0 }, { account: m[2].trim(), debit: 0, credit: amt }] }; }
    if (/invoice|فاتورة/i.test(t)) return { action: 'unknown', reason: 'invoice needs the Gemini key to read the details' };
    return { action: 'unknown', reason: 'not understood' };
  }
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

  function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
  const tsim = (a, b) => a === b ? 1 : ((b.includes(a) || a.includes(b)) && Math.min(a.length, b.length) >= 3 ? 0.9 : 1 - lev(a, b) / Math.max(a.length, b.length));
  function fuzzy(rows, name) {
    const q = norm(name).split(' ').filter(x => x.length > 0 && !/^(ال|عميل|مورد|باسم|اسم|customer|supplier|name)$/.test(x)); if (!q.length) return [];
    return rows.map(r => { const toks = norm(r.key).split(/[\s\-]+/).filter(Boolean); let sc = 0; q.forEach(w => { sc += Math.max.apply(null, toks.map(t => tsim(w, t)).concat([0])); }); return { r, sc: sc / q.length }; }).filter(x => x.sc >= 0.68).sort((a, b) => b.sc - a.sc).slice(0, 10).map(x => x.r);
  }
  // ---- journal entries: match accounts/people by meaning, never exact typing
  function fuzzyS(rows, name) {
    const q = norm(name).split(' ').filter(x => x.length > 0 && !/^(ال|حساب|عميل|مورد|باسم|اسم|بنك|bank|account|customer|supplier|name)$/.test(x)); const qb = norm(name).split(' ').filter(x => x.length > 0 && !/^(ال|حساب|عميل|مورد|باسم|اسم|account|customer|supplier|name)$/.test(x)); const Q = qb.length ? qb : q; if (!Q.length) return [];
    return rows.map(r => { const toks = norm(r.key).split(/[\s\-]+/).filter(Boolean); let sc = 0; Q.forEach(w => { sc += Math.max.apply(null, toks.map(t => tsim(w, t)).concat([0])); }); sc = sc / Q.length - 0.01 * Math.max(0, toks.length - Q.length - 1); return { r, sc }; }).filter(x => x.sc >= 0.7).sort((a, b) => b.sc - a.sc).slice(0, 8);
  }
  function acctPool() { const c = window.__JSTCOA && __JSTCOA(), acc = (c && c.acc) || []; let P = acc.filter(x => !x.main).map(x => ({ key: x.code + ' - ' + x.name })); if (!P.length && window.__DAFACC) { const m = window.__DAFACC(); P = Object.keys(m || {}).map(k => ({ key: m[k].code + ' - ' + m[k].name })); } return P; }
  const JOPTS = [];
  function resolveLines(cmd) {
    const pool = acctPool(); if (!pool.length || !cmd.lines) return false;
    for (let i = 0; i < cmd.lines.length; i++) {
      const l = cmd.lines[i]; if (!l || !l.account || pool.some(p => p.key === l.account)) continue;
      const hs = fuzzyS(pool, l.account);
      if (!hs.length) { say('bot', T('لم أجد في دليل حساباتك حسابًا قريبًا من "' + esc(l.account) + '". اكتب اسمًا آخر أو جزءًا منه.', 'I found no account close to "' + esc(l.account) + '" in your chart. Type another name or part of it.')); return true; }
      const top = hs[0].sc, second = hs[1] ? hs[1].sc : 0;
      if (top >= 0.8 && (!hs[1] || top - second >= 0.12)) { l.account = hs[0].r.key; continue; }
      const close = hs.filter(h => top - h.sc < 0.12).slice(0, 6);
      say('bot', T('تقصد أي حساب لـ "' + esc(l.account) + '"؟', 'Which account do you mean for "' + esc(l.account) + '"?') + '<div>' + close.map(h => { JOPTS.push({ cmd, i, key: h.r.key }); return '<button class="btn" data-act="jacc" data-i="' + (JOPTS.length - 1) + '" style="margin:3px">' + esc(h.r.key) + '</button>'; }).join('') + '</div>');
      return true;
    }
    return false;
  }
  function build2(kind) { const J = window.__JST, S = window.__STMTST; if (!J || !S) return null; const old = S.kind; S.kind = kind === 'supplier' ? 'sup' : 'cust'; try { return J.build(); } catch (e) { return null; } finally { S.kind = old; } }
  function context() { const out = []; ['customer', 'supplier'].forEach(k => { const B = build2(k); if (B && B.rows.length) out.push('Loaded ' + k + 's (' + B.rows.length + ', "code - name"): ' + B.rows.slice(0, 350).map(r => r.key).join(' | ')); }); try { const A0 = window.__ACCT, fl = ((A0 && A0.files) || []).map(f => f.name).concat(((H().S && H().S.ds) || []).map(d => d.name)); const L0 = window.__STMT && __STMT.lines ? __STMT.lines() : []; const cn = co(); const ds = L0.map(l => l.date).filter(Boolean).sort(); out.push('Program state: files loaded = ' + (fl.length ? Array.from(new Set(fl)).slice(0, 25).join(', ') : 'none') + '; journal lines = ' + L0.length + (ds.length ? ' (dates ' + ds[0] + ' to ' + ds[ds.length - 1] + ')' : '') + '; Daftra company = ' + (cn ? (cn.name || cn.sub || '?') + (live() ? ' (activated, live)' : ' (not activated, sample mode)') : 'none') + '. Pages the user can open: customer statement, supplier statement, account statement, reconciliation, sales analysis, dashboard, financial reports, contracts, settings. Use open_page or get_statement yourself when the request needs them; answer simple questions about the program state from this summary.'); } catch (e) { } const P = acctPool(); if (P.length) out.push('Chart of accounts (' + P.length + ', "code - name"): ' + P.slice(0, 500).map(r => r.key).join(' | ')); return out.length ? '\nData currently loaded in the page:\n' + out.join('\n') : '\nNo journal entries are loaded yet.'; }
  let ASK = null; const PICKS = [];
  function exactHit(rows, name) {
    const raw = String(name || ''), code = (raw.match(/\d{5,}/) || [])[0], n = norm(raw.replace(/\d{5,}/g, ' ').replace(/[|\-]/g, ' '));
    if (code) { const h = rows.filter(r => String(r.key).split(' - ')[0].trim() === code); if (h.length === 1) return h[0]; }
    if (n) { const h = rows.filter(r => norm(String(r.key).split(' - ').slice(1).join(' ').replace(/[|\-]/g, ' ')) === n); if (h.length === 1) return h[0]; }
    return null;
  }
  const OPTS = [['full', 'كشف كامل', 'Full statement'], ['30', 'آخر 30 يومًا', 'Last 30 days'], ['90', 'آخر 3 شهور', 'Last 3 months'], ['year', 'هذه السنة', 'This year'], ['cr', 'الدائن فقط (تحصيلات/دفعات مستلمة)', 'Credits only'], ['dr', 'المدين فقط', 'Debits only']];
  const pickBtn = (kind, r) => { PICKS.push({ kind, key: r.key }); const i = String(r.key).indexOf(' - '); return '<button class="btn" data-act="pick" data-i="' + (PICKS.length - 1) + '" style="margin:3px">' + esc(i > 0 ? r.key.slice(i + 3) + ' | ' + r.key.slice(0, i) : r.key) + '</button>'; };
  function statement(cmd) {
    const kind = cmd.kind === 'supplier' ? 'supplier' : 'customer';
    const B = build2(kind); if (!window.__JST) return say('bot', T('وحدة الكشوف غير جاهزة.', 'Statements module is not ready.'));
    if (!B) return say('bot', T('لا توجد قيود محمّلة. ارفع ملف القيود أو اسحبه من Daftra أولًا.', 'No journal entries loaded. Upload the entries file or pull it from Daftra first.'));
    let r = cmd.exact ? B.rows.find(x => x.key === cmd.name) : exactHit(B.rows, cmd.name);
    if (!r) {
      const hits = fuzzy(B.rows, cmd.name);
      if (!cmd.name || !hits.length) { ASK = null; return say('bot', T('لم أجد "' + esc(cmd.name) + '" بين ' + (kind === 'supplier' ? 'الموردين' : 'العملاء') + '. جرّب جزءًا من الاسم أو الكود.', 'No match for "' + esc(cmd.name) + '". Try part of the name or the code.')); }
      if (hits.length > 1) { ASK = { kind, rows: hits, opt: cmd.opt }; return say('bot', T('وجدت ' + hits.length + ' أسماء قريبة. اضغط على المطلوب (أو اكتب كوده):', 'I found ' + hits.length + ' close names. Tap the right one (or type its code):') + '<div>' + hits.map(h => pickBtn(kind, h)).join('') + '</div>'); }
      if (!cmd.exact) { ASK = { kind, rows: hits, opt: cmd.opt, yes: true }; return say('bot', T('تقصد: ', 'Did you mean: ') + '<b>' + esc(hits[0].key) + '</b> ؟<div>' + pickBtn(kind, hits[0]).replace('class="btn"', 'class="btn"') + '<button data-act="no" data-i="0" style="margin:3px">' + T('لا', 'No') + '</button></div>'); }
      r = hits[0];
    }
    ASK = null;
    if (!cmd.opt) { PICKS.push({ kind, key: r.key }); const pi = PICKS.length - 1; return say('bot', '<b>' + esc(r.key) + '</b><br>' + T('ماذا تريد أن أعرض؟', 'What would you like to see?') + '<div>' + OPTS.map(o => '<button class="btn" data-act="opt" data-i="' + pi + '" data-o="' + o[0] + '" style="margin:3px">' + T(o[1], o[2]) + '</button>').join('') + '</div>'); }
    const f = H().fmt, now = Date.now(); let L = r.lines;
    if (cmd.opt === '30' || cmd.opt === '90') L = L.filter(l => { const t = Date.parse(l.date); return isNaN(t) || now - t <= +cmd.opt * 864e5; });
    else if (cmd.opt === 'year') L = L.filter(l => { const t = Date.parse(l.date); return isNaN(t) || new Date(t).getFullYear() === new Date().getFullYear(); });
    else if (cmd.opt === 'cr') L = L.filter(l => l.cr > 0); else if (cmd.opt === 'dr') L = L.filter(l => l.dr > 0);
    const dr = L.reduce((t, l) => t + l.dr, 0), cr = L.reduce((t, l) => t + l.cr, 0), shown = L.slice(-40);
    const rows = shown.map(l => '<tr><td>' + esc(l.date) + '</td><td>' + esc(l.no) + '</td><td>' + esc(l.ds) + '</td><td>' + f(l.dr) + '</td><td>' + f(l.cr) + '</td></tr>').join('');
    const full = cmd.opt === 'full';
    say('bot', '<b>' + esc(r.key) + '</b><br>' + (full ? T('رصيد أول المدة', 'Opening') + ': ' + f(r.open) + ' · ' : '') + T('مدين', 'Debit') + ': ' + f(dr) + ' · ' + T('دائن', 'Credit') + ': ' + f(cr) + (full ? ' · <b>' + T('الرصيد', 'Closing') + ': ' + f(r.close) + '</b>' : '') + '<div style="overflow:auto;max-height:260px"><table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th></tr>' + rows + '</table></div><small>' + (L.length > 40 ? T('آخر 40 حركة من ' + L.length + '. ', 'Last 40 of ' + L.length + '. ') : '') + T('الكشف الكامل في تبويب الكشوف.', 'Full statement is in the statements tab.') + '</small>');
  }
  function getCode(cmd) {
    if (!cmd.name) return say('bot', T('اكتب اسم ' + (cmd.kind === 'supplier' ? 'المورد' : 'العميل') + ' بعد الأمر، مثال: "كود عميل باسم احمد العطار". لإضافة عميل بكود: "أضف عميل شركة المثال بكود 1203".', 'Type the ' + cmd.kind + ' name after the command, e.g. "customer code of Ahmed Alattar". To add a customer with a code: "add customer Example Co code 1203".'));
    const J = window.__JST, S = window.__STMTST; if (!J || !S) return say('bot', T('وحدة الكشوف غير جاهزة.', 'Statements module is not ready.'));
    const old = S.kind; S.kind = cmd.kind === 'supplier' ? 'sup' : 'cust'; let B; try { B = J.build(); } finally { S.kind = old; }
    if (!B) return say('bot', T('لا توجد قيود محمّلة. ارفع ملف القيود (أو ملف العملاء) أو اسحبه من Daftra أولًا.', 'No journal entries loaded. Upload the entries file (or the customers file) or pull it from Daftra first.'));
    const q = norm(cmd.name), hits = fuzzy(B.rows, cmd.name);
    if (!q || !hits.length) { const B2 = build2(cmd.kind === 'supplier' ? 'customer' : 'supplier'), h2 = B2 ? fuzzy(B2.rows, cmd.name) : []; if (h2.length) { B = B2; hits.push.apply(hits, h2); cmd.kind = cmd.kind === 'supplier' ? 'customer' : 'supplier'; } else { const codes = B.rows.map(r => parseInt(String(r.key).split(' - ')[0], 10)).filter(x => x > 0), nx = codes.length ? Math.max.apply(null, codes) + 1 : ''; say('bot', T('لم أجد "' + esc(cmd.name) + '" بين العملاء أو الموردين، فجهّزت إضافته بكود مقترح ' + nx + '. راجع المعاينة وأكّد أو عدّل الكود.', '"' + esc(cmd.name) + '" was not found among customers or suppliers, so I prepared adding it with suggested code ' + nx + '. Check the preview, then confirm or change the code.')); return preview(cmd.kind === 'supplier' ? { action: 'add_supplier', business_name: cmd.name, email: '', phone: '' } : { action: 'add_customer', business_name: cmd.name, code: String(nx) }); } }
    say('bot', '<b>' + T('الكود والاسم', 'Code and name') + '</b><table class="t"><tr><th>' + T('الكود', 'Code') + '</th><th>' + T('الاسم', 'Name') + '</th></tr>' + hits.slice(0, 10).map(h => { const i = String(h.key).indexOf(' - '); return '<tr><td>' + esc(i > 0 ? h.key.slice(0, i) : '') + '</td><td>' + esc(i > 0 ? h.key.slice(i + 3) : h.key) + '</td></tr>'; }).join('') + '</table>' + (hits.length > 10 ? '<small>' + T('أول 10 نتائج. اكتب الاسم أدق.', 'First 10 results. Be more specific.') + '</small>' : ''));
  }
  function acctTb(p, L, f) {
    const src = ((p.cmd && p.cmd.lines) || []).filter(l => l && l.account && (+l.debit > 0 || +l.credit > 0)), pool = acctPool().slice().sort((a, b) => String(a.key).localeCompare(String(b.key), 'en', { numeric: true }));
    const fa = pool.filter(x => FAre.test(x.key)), cell = (l, i) => { const ix = p.cmd.lines.indexOf(src[i]); if (!pool.length || ix < 0) return esc(l.account); const cur = l.account, has = pool.some(x => x.key === cur); return '<select data-lsel="' + ix + '" style="max-width:340px">' + (has ? '' : '<option selected>' + esc(cur) + '</option>') + (fa.length ? '<optgroup label="' + T('أصول ثابتة', 'Fixed assets') + '">' + fa.map(x => '<option' + (x.key === cur ? ' selected' : '') + ' value="' + esc(x.key) + '">' + esc(x.key) + '</option>').join('') + '</optgroup>' : '') + '<optgroup label="' + T('كل الحسابات', 'All accounts') + '">' + pool.map(x => '<option' + (x.key === cur ? ' selected' : '') + ' value="' + esc(x.key) + '">' + esc(x.key) + '</option>').join('') + '</optgroup></select>'; };
    return '<table class="t"><tr><th>' + T('الحساب (يمكن تغييره)', 'Account (can be changed)') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th></tr>' + L.map((l, i) => '<tr><td>' + cell(l, i) + '</td><td>' + (l.debit ? f(l.debit) : '') + '</td><td>' + (l.credit ? f(l.credit) : '') + '</td></tr>').join('') + '</table>';
  }
  const FAre = /أصول ثابت|اصول ثابت|معدات|سيار|آلات|الات|أجهزة|اجهزة|أثاث|اثاث|مبان|عقار|fixed asset|equipment|vehicle|machinery|furniture|computer/i;
  function human(p) {
    const b = p.body, f = H().fmt, tb = (hd, rows) => '<table class="t"><tr>' + hd.map(x => '<th>' + x + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(x => '<td>' + esc(x == null ? '' : x) + '</td>').join('') + '</tr>').join('') + '</table>';
    const kv = rows => '<table class="t">' + rows.filter(r => r[1] !== undefined && r[1] !== '').map(r => '<tr><th style="text-align:start">' + r[0] + '</th><td>' + esc(r[1]) + '</td></tr>').join('') + '</table>';
    if (b.JournalEntry) { const L = b.JournalTransaction; return '<h4>' + T('قيد يومية', 'Journal entry') + '</h4>' + kv([[T('التاريخ', 'Date'), b.JournalEntry.date], [T('البيان', 'Description'), b.JournalEntry.description]]) + acctTb(p, L, f) + '<div><b>' + T('الإجمالي', 'Total') + ':</b> ' + f(L.reduce((t, l) => t + l.debit, 0)) + ' / ' + f(L.reduce((t, l) => t + l.credit, 0)) + '</div>'; }
    if (b.Invoice || b.PurchaseInvoice) { const h0 = b.Invoice || b.PurchaseInvoice, I = b.InvoiceItem || b.PurchaseInvoiceItem; let sub = 0, vat = 0; const rows = I.map(i => { const t = i.quantity * i.unit_price, v = t * (i.tax1 || 0) / 100; sub += t; vat += v; return [i.item, i.quantity, f(i.unit_price), (i.tax1 || 0) + '%', f(t + v)]; }); return '<h4>' + (b.Invoice ? T('فاتورة مبيعات', 'Sales invoice') : T('فاتورة مشتريات', 'Purchase invoice')) + '</h4>' + kv([[b.Invoice ? T('العميل', 'Customer') : T('المورد', 'Supplier'), h0.client_name || h0.supplier_name], [T('التاريخ', 'Date'), h0.date]]) + tb([T('البند', 'Item'), T('الكمية', 'Qty'), T('السعر', 'Price'), T('الضريبة', 'VAT'), T('الإجمالي', 'Total')], rows) + '<div><b>' + T('قبل الضريبة', 'Subtotal') + ':</b> ' + f(sub) + ' · <b>' + T('الضريبة', 'VAT') + ':</b> ' + f(vat) + ' · <b>' + T('الإجمالي', 'Total') + ':</b> ' + f(sub + vat) + '</div>'; }
    if (b.Client) return '<h4>' + T('عميل جديد', 'New customer') + '</h4>' + kv([[T('الاسم', 'Name'), b.Client.business_name], [T('الكود', 'Code'), b.Client.client_number], [T('الجوال', 'Mobile'), b.Client.mobile]]);
    if (b.Supplier) return '<h4>' + T('مورد جديد', 'New supplier') + '</h4>' + kv([[T('الاسم', 'Name'), b.Supplier.business_name], [T('البريد', 'Email'), b.Supplier.email], [T('الجوال', 'Mobile'), b.Supplier.mobile]]);
    return '';
  }
  function srcBox() { const p = pending; if (!p || !p.srcs || !p.srcs.length) return ''; return '<div style="flex:0 0 290px;max-width:100%"><div class="muted"><small>' + T('الأصل المرفوع (للمطابقة):', 'Original upload (to compare):') + '</small></div>' + p.srcs.map(x => /^image\//.test(x.type) ? '<a href="' + x.url + '" target="_blank" rel="noopener"><img src="' + x.url + '" alt="" style="max-width:280px;max-height:440px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:6px"></a>' : /pdf/.test(x.type) ? '<iframe src="' + x.url + '" style="width:280px;height:400px;border:1px solid #cbd5e1;margin-bottom:6px"></iframe>' : '').join('') + '</div>'; }
  function faBox() { const p = pending; if (!p || !p.cmd || p.cmd.action !== 'add_journal_entry' || !(p.cmd._docs || []).some(d => d && d.direction === 'purchase')) return ''; return '<div style="margin:6px 0"><label><input type="checkbox" data-fa="1"' + (p.cmd._fa ? ' checked' : '') + '> ' + T('هذا أصل ثابت (سيارة، جهاز، معدات...) وليس مصروفًا: يُقيَّد في حساب أصول ثابتة ويدخل جدول الإهلاك', 'This is a fixed asset (vehicle, equipment...), not an expense: it is booked to a fixed-asset account and enters the depreciation schedule') + '</label></div>'; }
  function tickBox() { const p = pending; if (!p || !p.needTick) return ''; return '<div style="margin:6px 0;padding:6px;border:1px solid #f59e0b;border-radius:6px;background:#fffbeb"><label><input type="checkbox" data-tick="1"' + (p.ticked ? ' checked' : '') + '> ' + T('قارنت الأرقام والتواريخ بالصورة الأصلية وهي مطابقة', 'I compared the numbers and dates with the original image and they match') + '</label></div>'; }
  function preview(cmd) {
    if (cmd.action === 'add_supplier') {
      if (!cmd.business_name) return say('bot', T('ما اسم المورد؟', 'What is the supplier name?'));
      pending = { cmd, body: { Supplier: { business_name: cmd.business_name, is_offline: cmd.email ? 0 : 1, email: cmd.email || undefined, mobile: cmd.phone || undefined } }, path: '/suppliers.json' };
    } else if (cmd.action === 'add_journal_entry') {
      { const bad = (cmd.lines || []).filter(l => l && /\(اختر\)|\(choose\)/i.test(String(l.account || ''))); if (bad.length) return say('bot', '⛔ ' + T('لا يمكن المتابعة: ' + bad.length + ' سطر بدون حساب محدد (اختر). اكتب اسم الحساب من دليل حساباتك وأعد المحاولة. لن أختار حسابًا بالنيابة عنك.', bad.length + ' line(s) have no account chosen. Type the account from your chart. I will not pick one for you.')); }
      if (resolveLines(cmd)) return;
      const L = (cmd.lines || []).filter(l => l && l.account && (+l.debit > 0 || +l.credit > 0)); const D = L.reduce((t, l) => t + (+l.debit || 0), 0), C = L.reduce((t, l) => t + (+l.credit || 0), 0);
      if (L.length < 2) return say('bot', T('فهمت أنك تريد تسجيل قيد، لكن ينقصني الحسابات والمبالغ (طرف مدين وطرف دائن). اكتبها مثل: "سجل قيد عهدة محمد رياض 5000 من حساب البنك".', 'I understood you want to record an entry, but I need the accounts and amounts (a debit and a credit side). For example: "record an entry: custody Mohamed Riyad 5000 from the bank".'));
      if (Math.abs(D - C) > 0.005) return say('bot', T('القيد غير متوازن: المدين ' + D + ' والدائن ' + C + '. صحّح المبالغ.', 'The entry is not balanced: debit ' + D + ', credit ' + C + '. Please fix the amounts.'));
      pending = { cmd, body: { JournalEntry: { date: cmd.date || undefined, description: cmd.description || undefined }, JournalTransaction: L.map(l => ({ account: l.account, debit: +l.debit || 0, credit: +l.credit || 0 })) }, path: '/journal_entries.json', noSend: true };
      const AM = window.__DAFACC ? window.__DAFACC() : null, ids = AM ? Object.keys(AM) : [];
      if (live() && ids.length) {
        const nz = x => String(x || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
        const find = a => { const t = String(a), m = t.match(/^\s*(\d+)\s*-\s*(.*)$/), code = m ? m[1] : '', nm = nz(m ? m[2] : t); let id = ids.find(k => code && String(AM[k].code) === code && (!nm || nz(AM[k].name) === nm)) || ids.find(k => nz(AM[k].name) === nm) || (code ? ids.find(k => String(AM[k].code) === code) : ''); return id || ''; };
        const miss = [], tx = L.map(l => { const id = find(l.account); if (!id) miss.push(l.account); return { journal_account_id: +id || id, currency_debit: +l.debit || 0, currency_credit: +l.credit || 0, description: cmd.description || undefined }; });
        if (miss.length) pending.miss = miss; else { pending.post = { Journal: { date: cmd.date || new Date().toISOString().slice(0, 10), description: cmd.description || undefined, currency_code: 'SAR', draft: 1 }, JournalTransaction: tx }; pending.path = '/journals'; pending.noSend = false; pending.draftJ = true; }
      }
    } else if (cmd.action === 'add_customer') {
      if (!cmd.business_name) return say('bot', T('ما اسم العميل؟', 'What is the customer name?'));
      pending = { cmd, body: { Client: { business_name: cmd.business_name, client_number: cmd.code || undefined, mobile: cmd.phone || undefined } }, path: '/clients.json' };
    } else {
      const items = (cmd.items || []).filter(i => i && i.description); if (!cmd.customer || !items.length || items.some(i => !(+i.unit_price > 0))) return say('bot', T('ينقص بيانات الفاتورة (العميل أو البنود أو الأسعار). اكتبها كاملة ولن أخمّن أرقامًا.', 'The invoice is missing details (customer, items or prices). Please give them in full; I will not guess numbers.'));
      const pur = /purch|شراء|مشتر/i.test(cmd.type || ''); pending = { cmd, body: pur ? { PurchaseInvoice: { supplier_name: cmd.customer, date: cmd.date || undefined }, PurchaseInvoiceItem: items.map(i => ({ item: i.description, quantity: +i.qty || 1, unit_price: +i.unit_price, tax1: +cmd.vat_percent || 0 })) } : { Invoice: { client_name: cmd.customer, date: cmd.date || undefined }, InvoiceItem: items.map(i => ({ item: i.description, quantity: +i.qty || 1, unit_price: +i.unit_price, tax1: +cmd.vat_percent || 0 })) }, path: pur ? '/purchase_invoices.json' : '/invoices.json', noSend: true };
    }
    document.querySelectorAll('#ai-ok,#ai-no').forEach(b => b.remove());
    if (pending && cmd.action === 'add_journal_entry' && cmd.reason) say('bot', '💡 ' + esc(String(cmd.reason).slice(0, 400)));
    if (pending && cmd.action === 'add_journal_entry') { const ds = (cmd._docs || []).filter(d => d && d._src); pending.needTick = ds.length > 0; pending.ticked = false; pending.srcs = ds.map(d => d._src); }
    say('bot', '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1 1 340px;min-width:0">' + '<b>' + T('معاينة قبل الإرسال (لن يُرسل شيء قبل تأكيدك)', 'Preview before sending (nothing is sent until you confirm)') + '</b>' + human(pending) +
      (pending.miss ? '<div class="warn">' + T('لن يُرسل: لم أجد هذه الحسابات في دفترة: ' + pending.miss.map(esc).join('، ') + '. اكتبها بالاسم أو الكود كما في دليل حساباتك.', 'Not sent: these accounts were not found in Daftra: ' + pending.miss.map(esc).join(', ') + '. Type them by name or code as in your chart of accounts.') + '</div>' : pending.noSend ? '<div class="warn">' + T('إضافة العملاء والموردين تعمل. أما ترحيل القيود والفواتير إلى دفترة فلم يُربط بعد، وهذه معاينة للمراجعة فقط ولن يُرسل شيء.', 'Adding customers and suppliers works. Posting journal entries and invoices to Daftra is not wired yet, so this is a preview only and nothing will be sent.') + '</div><button class="btn" id="ai-ok">' + T('تأكيد', 'Confirm') + '</button> ' :
        '<div>' + (pending.draftJ ? T('سيُرسل إلى دفترة كقيد مسودة (draft) بالعملة SAR، وتراجعه وتعتمده من دفترة.', 'Will be sent to Daftra as a DRAFT journal (currency SAR); you review and approve it in Daftra.') : live() ? T('وضع حقيقي: سيُرسل إلى Daftra الشركة المفعّلة.', 'LIVE: will be sent to the activated company on Daftra.') : T('وضع تجريبي: لن يُرسل إلى Daftra (الشركة غير مفعّلة).', 'SAMPLE mode: will NOT be sent to Daftra (company not activated).')) + '</div><button class="btn" id="ai-ok">' + T('تأكيد وإرسال', 'Confirm and send') + '</button> ') + faBox() + tickBox() + '<div style="margin-top:6px"><b>' + T('أسجل ولا لأ؟ (اكتب: سجّل / لا)', 'Post it or not? (type: yes / no)') + '</b></div><button id="ai-no">' + T('إلغاء', 'Cancel') + '</button>' + '</div>' + srcBox() + '</div>');
  }
  async function confirmSend() { await confirmSend0(); nextQ(); }
  let SENDING = false;
  async function confirmSend0() {
    if (SENDING) return; const p = pending; if (p && p.needTick && !p.ticked) return say('bot', T('لم يُسجَّل شيء: علّم أولًا أنك قارنت الأرقام بالصورة الأصلية.', 'Nothing posted: first tick that you compared the numbers with the original image.')); pending = null; if (!p) return; document.querySelectorAll('#ai-ok,#ai-no').forEach(b => { b.disabled = true; }); if (p.cmd && p.cmd._docs) p.cmd._docs.forEach(d => d._done = true); if (p.noSend || p.miss) return say('bot', T('تم الاطلاع. لم يُرسل شيء إلى Daftra لأن إرسال الفواتير والقيود غير مفعّل بعد. أخبرني إن أردت تعديلًا.', 'Noted. Nothing was sent to Daftra because sending invoices and entries is not enabled yet. Tell me if you want a change.'));
    if (!live()) return say('bot', T('تمت المحاكاة فقط (وضع تجريبي). لم يتغير شيء في Daftra.', 'Simulated only (sample mode). Nothing changed in Daftra.'));
    const c = co(); try {
      const r = await fetch('https://' + c.sub + '.' + c.host + '/api2' + p.path, { method: 'POST', headers: { apikey: c.key, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(p.post || p.body) });
      const t = await r.text(); if (r.ok) logSent(p); if (r.ok && p.draftJ) { let id = ''; try { id = JSON.parse(t).id || ''; } catch (e) { } return say('bot', '✅ ' + T('سُجّل كمسودة في دفترة' + (id ? ' (رقم ' + id + ')' : '') + '. راجعه واعتمده من دفترة.', 'Saved as a draft in Daftra' + (id ? ' (id ' + id + ')' : '') + '. Review and approve it in Daftra.')); } say('bot', (r.ok ? '✅ ' : '❌ ') + 'Daftra ' + r.status + '<pre style="white-space:pre-wrap;direction:ltr;text-align:left">' + esc(t.slice(0, 600)) + '</pre>');
    } catch (e) { say('bot', '❌ ' + T('فشل الاتصال بـ Daftra: ', 'Could not reach Daftra: ') + esc(e.message)); }
  }
  async function run(text) {
    if (busy) return; if (pending && !ASK) { const tx = text.trim(); if (/^(نعم|ايوه|أيوه|ايوة|اه|آه|اي|تمام|سجل|سجّل|سجله|سجّله|اسجل|أسجل|اكيد|أكيد|yes|y|ok|post)$/i.test(tx)) { say('me', esc(text)); return confirmSend(); } if (/^(لا|لأ|لاء|الغاء|إلغاء|لا تسجل|no|n|cancel)$/i.test(tx)) { say('me', esc(text)); return cancelP(); } if (altMode(text)) return; }
    busy = true; pending = null; say('me', esc(text));
    if (ASK && ASK.yes && /^(نعم|ايوه|أيوه|ايوة|اه|آه|اي|تمام|yes|y|ok)$/i.test(text.trim())) { busy = false; const k1 = ASK.kind, nm = ASK.rows[0].key; ASK = null; return statement({ kind: k1, name: nm, exact: true }); } if (ASK && ASK.yes && /^(لا|لأ|no|n)$/i.test(text.trim())) { busy = false; ASK = null; return say('bot', T('تمام. اكتب الاسم أو الكود بشكل أدق.', 'OK. Type the name or code more exactly.')); } if (ASK) { const B0 = build2(ASK.kind), hit = B0 && exactHit(ASK.rows, text); if (hit) { busy = false; const k0 = ASK.kind; ASK = null; return statement({ kind: k0, name: hit.key, exact: true }); } } HIST.push(text); HIST.splice(0, HIST.length - 6); let cmd; try { cmd = PV.some(x => pkey(x[0])) ? await askAI(HIST.length > 1 ? 'Earlier messages from the user in this chat (for context only):\n' + HIST.slice(0, -1).join('\n') + '\n\nCurrent message:\n' + text : text) : rules(text); } catch (e) { say('bot', T('تعذر استخدام الذكاء الاصطناعي: ', 'AI failed: ') + esc(e.message) + T('. استخدمت الأوامر المحلية البسيطة بدلًا منه.', '. Using the simple local commands instead.')); cmd = rules(text); }
    busy = false;
    if (cmd && cmd.action === 'unknown') { const c2 = rules(text); if (c2.action !== 'unknown') cmd = c2; }
    if (cmd.action === 'open_page' && PG[cmd.page]) { H().S.tab = PG[cmd.page]; window.__render(); window.scrollTo(0, 0); H().toast(T('فتحت: ' + PN[cmd.page][0], 'Opened: ' + PN[cmd.page][1])); } else if (cmd.action === 'get_statement') statement(cmd); else if (cmd.action === 'answer' && cmd.text) say('bot', esc(cmd.text)); else if (cmd.action === 'find') getCode(Object.assign({}, cmd, { kind: cmd.kind || 'customer' })); else if (cmd.action === 'get_code') getCode(cmd); else if (cmd.action === 'add_supplier') supplierFlow(cmd); else if (cmd.action === 'add_customer' || cmd.action === 'add_invoice' || cmd.action === 'add_journal_entry') preview(cmd);
    else say('bot', '<button class="btn" data-aikey="1">🔑 ' + T('أدخل مفتاح الذكاء الاصطناعي', 'Enter the AI key') + '</button> ' + T('لم أفهم الطلب بدون مفتاح ذكاء اصطناعي (أو فشل المزوّد). أدخل المفتاح من الشريط الأصفر أعلى الصفحة لأفهم الكلام الحر. وبدونه جرّب: "كشف حساب العميل ..." أو "كود عميل باسم ..." أو "أضف عميل ... بكود ..." أو "أضف مورد ...".', 'I did not get that. Try: "statement of customer ...", "customer code of ...", "add customer ... code ..." or "add supplier ...".'));
  }

  // ---- supplier: look for an existing one (live Daftra first, then loaded data) BEFORE creating anything
  const unw = o => (o && typeof o === 'object' && !Array.isArray(o) && (o.Supplier || o.supplier)) || o;
  async function liveSuppliers(name) {
    const c = co(); if (!live()) return null; const out = []; const base = 'https://' + c.sub + '.' + c.host + '/api2/suppliers.json';
    for (let pg = 1; pg <= 15; pg++) {
      const r = await fetch(base + '?limit=100&page=' + pg + '&business_name=' + encodeURIComponent(name), { headers: { apikey: c.key, Accept: 'application/json' } }); if (!r.ok) { if (pg === 1) throw new Error('Daftra ' + r.status); break; }
      const j = await r.json(), arr = Array.isArray(j) ? j : (j.data || j.Suppliers || j.items || []); if (!arr.length) break; arr.forEach(x => { const u = unw(x); if (u) out.push(u); }); if (arr.length < 100) break;
    }
    return out.map(u => ({ key: (u.supplier_number || u.code || u.id || '') + ' - ' + (u.business_name || ((u.first_name || '') + ' ' + (u.last_name || '')).trim()), phone: u.phone1 || u.phone || u.mobile || '', email: u.email || '' }));
  }
  async function supplierExists(name) {
    let rows = null, src = '';
    try { rows = await liveSuppliers(name); if (rows) src = T('من دفترة مباشرة', 'live from Daftra'); } catch (e) { say('bot', T('تعذّر البحث المباشر في دفترة (' + esc(e.message) + '). سأبحث في البيانات المحمّلة.', 'Live search in Daftra failed (' + esc(e.message) + '). Searching the loaded data.')); }
    if (!rows) { const B = build2('supplier'); rows = B ? B.rows.map(r => ({ key: r.key })) : []; src = T('من البيانات المحمّلة', 'from loaded data'); }
    return { hits: fuzzy(rows, name).slice(0, 5).map(h => Object.assign({}, rows.find(r => r.key === h.key) || h)), src, n: rows.length };
  }
  async function supplierFlow(cmd) {
    const nm = cmd.business_name || ''; if (!nm) return preview(cmd);
    say('bot', T('أبحث عن المورد "' + esc(nm) + '" قبل الإضافة...', 'Looking for supplier "' + esc(nm) + '" before adding...'));
    const r = await supplierExists(nm);
    if (r.hits.length) return say('bot', '✅ <b>' + T('موجود', 'Already exists') + '</b> (' + r.src + '):<br>' + r.hits.map(h => esc(h.key) + (h.phone ? ' · ' + esc(h.phone) : '') + (h.email ? ' · ' + esc(h.email) : '')).join('<br>') + '<br>' + T('لن أضيف مورد مكرر. لو ده مورد مختلف اكتب اسمه كاملًا بشكل مميّز.', 'I will not add a duplicate. If it is a different supplier, type its full distinct name.'));
    say('bot', T('❌ <b>مش موجود</b> (' + r.src + '، فحصت ' + r.n + ' مورد). أضيفه؟', '❌ <b>Not found</b> (' + r.src + ', checked ' + r.n + ' suppliers). Add it?')); preview(cmd);
  }
  // ---- AI document reading: invoice / transfer receipt (photo or PDF) -> read, match, prepare a journal entry preview
  const DOCP = 'Read this accounting document (an invoice, a bank transfer receipt, or something else). Reply with ONE JSON object only: {"type":"invoice|transfer_receipt|other","direction":"purchase|sales|unknown","party":"seller or buyer or beneficiary name as written","date":"YYYY-MM-DD or empty","number":"invoice or reference number or empty","vat_number":"seller VAT/tax registration number or empty","barcode":"barcode or QR or ZATCA number if printed or empty","discount":0,"subtotal":0,"vat":0,"total":0,"currency":"SAR","bank":"bank name or empty","items":[{"description":"","qty":1,"unit_price":0}],"notes":""}. direction is purchase when the user company is the buyer (a supplier invoice), sales when the user company issued it. subtotal = the amount BEFORE VAT and AFTER any discount; discount = total discount amount (0 if none); vat = total VAT amount; total = final amount payable including VAT. Invoices may be tax invoices, simplified invoices, bookstore/library invoices with line discounts. Use numbers only for amounts, copy them exactly, never guess a missing value (use 0 or empty). The text may be Arabic or English.';
  const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
  async function prep(f) {
    if (/\.(xlsx|xls|csv)$/i.test(f.name) || /sheet|excel|csv/i.test(f.type)) { if (!window.XLSX) throw new Error(T('مكتبة Excel غير محمّلة', 'Excel library not loaded')); const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); let tx = ''; wb.SheetNames.slice(0, 3).forEach(n => { tx += '## ' + n + '\n' + XLSX.utils.sheet_to_csv(wb.Sheets[n]) + '\n'; }); return { text: tx.slice(0, 14000) }; }
    if (/pdf/i.test(f.type)) return { mime: 'application/pdf', data: await b64(f), pdf: true };
    const url = URL.createObjectURL(f), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] };
  }
  const jparse = t => { const m = String(t).match(/\{[\s\S]*\}/); return JSON.parse(m ? m[0] : t); };
  async function visionGemini(d) {
    const call = model => fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gkey() }, body: JSON.stringify({ contents: [{ role: 'user', parts: (d.text ? [{ text: DOCP + '\n\nDocument content (spreadsheet as CSV):\n' + d.text }] : [{ inline_data: { mime_type: d.mime, data: d.data } }, { text: DOCP }]) }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
    let r, last = 0; const m0 = sessionStorage.getItem('rh_gem_model'), order = (m0 ? [m0] : []).concat(GM.filter(x => x !== m0));
    for (const m of order) { r = await call(m); if (r.status === 503 || r.status === 500) { await new Promise(z => setTimeout(z, 1500)); r = await call(m); } last = r.status; if (r.ok) { try { sessionStorage.setItem('rh_gem_model', m); } catch (e) { } break; } if (![404, 429, 500, 503].includes(r.status)) break; }
    if (!r.ok) throw new Error('Gemini: ' + why(last, ''));
    const j = await r.json(); return jparse(j.candidates[0].content.parts.map(p => p.text).join(''));
  }
  async function visionGroq(d) {
    if (d.pdf) throw new Error(T('Groq لا يقرأ PDF مباشرة، صوّر الصفحة أو استخدم Gemini', 'Groq cannot read PDF directly, use a photo or Gemini'));
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pkey('groq') }, body: JSON.stringify({ model: 'meta-llama/llama-4-scout-17b-16e-instruct', temperature: 0, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: d.text ? DOCP + '\n\nDocument content (spreadsheet as CSV):\n' + d.text : [{ type: 'text', text: DOCP }, { type: 'image_url', image_url: { url: 'data:' + d.mime + ';base64,' + d.data } }] }] }) });
    if (!r.ok) throw new Error(why2('Groq', r.status)); return jparse((await r.json()).choices[0].message.content);
  }
  async function readDoc(f) {
    const d = await prep(f), errs = [];
    if (pkey('gemini')) { try { return await visionGemini(d); } catch (e) { errs.push(e.message); } }
    if (pkey('groq')) { try { return await visionGroq(d); } catch (e) { errs.push(e.message); } }
    throw new Error(errs.length ? errs.join(' | ') : T('أدخل مفتاح الذكاء الاصطناعي المجاني من الشريط الأصفر أعلى الصفحة لأقرأ المستندات', 'Add a free Gemini key above so I can read documents'));
  }
  const num = x => +String(x == null ? 0 : x).replace(/[^\d.\-]/g, '') || 0;
  const docCard = d => '<table class="t">' + [[T('النوع', 'Type'), d.type === 'invoice' ? (d.direction === 'purchase' ? T('فاتورة مشتريات', 'Purchase invoice') : d.direction === 'sales' ? T('فاتورة مبيعات', 'Sales invoice') : T('فاتورة', 'Invoice')) : d.type === 'transfer_receipt' ? T('إيصال تحويل بنكي', 'Bank transfer receipt') : T('مستند آخر', 'Other document')], [T('الطرف', 'Party'), d.party], [T('التاريخ', 'Date'), d.date], [T('الرقم', 'Number'), d.number], [T('الرقم الضريبي', 'VAT no.'), d.vat_number], [T('الباركود', 'Barcode'), d.barcode], [T('الخصم', 'Discount'), num(d.discount) ? H().fmt(num(d.discount)) : ''], [T('قبل الضريبة', 'Subtotal'), num(d.subtotal) ? H().fmt(num(d.subtotal)) : ''], [T('الضريبة', 'VAT'), num(d.vat) ? H().fmt(num(d.vat)) : ''], [T('الإجمالي', 'Total'), num(d.total) ? H().fmt(num(d.total)) : ''], [T('البنك', 'Bank'), d.bank]].filter(r => r[1]).map(r => '<tr><th style="text-align:start">' + r[0] + '</th><td>' + esc(r[1]) + '</td></tr>').join('') + '</table>';
  function acctPick(re, dig) { const c = window.__JSTCOA && __JSTCOA(), acc = (c && c.acc) || []; const a = acc.find(x => (!dig || String(x.code)[0] === dig) && re.test(x.name) && !x.main); return a ? a.code + ' - ' + a.name : ''; }
  function partyAcct(kind, name) { const B = build2(kind); if (!B || !name) return name || ''; const h = exactHit(B.rows, name) || fuzzy(B.rows, name)[0]; return h ? h.key : name; }
  function proposeEntry(inv, rc, mode) {
    const sub = num(inv.subtotal), vat = num(inv.vat), tot = num(inv.total) || sub + vat, net = sub || (tot - vat), pur = inv.direction !== 'sales', L = [], notes = [];
    if (pur) {
      const sup = partyAcct('supplier', inv.party), exp = acctPick(/مشتريات|تكلفة|مصروف|purchase|expense|cost/i, '5') || acctPick(/مشتريات|مصروف|purchase|expense/i, ''), vi = acctPick(/ضريب.*(مدخل|مشتر)|(مدخل|مشتر).*ضريب|input.*vat|vat.*input/i, '');
      L.push({ account: exp || T('حساب المشتريات/المصروف (اختر)', 'Purchases/expense account (choose)'), debit: net, credit: 0 }); if (vat > 0) L.push({ account: vi || T('ضريبة القيمة المضافة مدخلات (اختر)', 'Input VAT (choose)'), debit: vat, credit: 0 }); L.push({ account: sup, debit: 0, credit: tot });
      const nb = L.length;
      if (rc) { const bk = acctPick(new RegExp(String(rc.bank || 'zzz').replace(/[.*+?^${}()|[\]\\]/g, ''), 'i'), '1') || acctPick(/بنك|مصرف|bank/i, '1'), bka = bk || T('حساب البنك (اختر)', 'Bank account (choose)'), P = num(rc.total) || tot, df = Math.round((tot - P) * 100) / 100;
        if (Math.abs(df) < 0.01 || mode === 'part' || (!mode && df > 0)) { L.push({ account: sup, debit: P, credit: 0 }); L.push({ account: bka, debit: 0, credit: P }); }
        else if (df < 0) { L.push({ account: sup, debit: tot, credit: 0 }); L.push({ account: acctPick(/رسوم بنك|عمول|مصاريف بنك|bank (charge|fee)|commission/i, '5') || T('حساب الرسوم البنكية (اختر)', 'Bank fees account (choose)'), debit: -df, credit: 0 }); L.push({ account: bka, debit: 0, credit: P }); }
        else { L.push({ account: sup, debit: tot, credit: 0 }); L.push({ account: bka, debit: 0, credit: P }); L.push({ account: acctPick(/استقطاع|withholding/i, '2') || T('حساب ضريبة الاستقطاع (اختر)', 'Withholding tax account (choose)'), debit: 0, credit: df }); } L.slice(nb).forEach(l => { l._pay = 1; }); }
    } else {
      const cu = partyAcct('customer', inv.party), rev = acctPick(/إيراد|ايراد|مبيعات|revenue|sales/i, '4'), vo = acctPick(/ضريب.*(مخرج|مبيع)|(مخرج|مبيع).*ضريب|output.*vat|vat.*output/i, '');
      L.push({ account: cu, debit: tot, credit: 0 }); L.push({ account: rev || T('حساب الإيراد (اختر)', 'Revenue account (choose)'), debit: 0, credit: net }); if (vat > 0) L.push({ account: vo || T('ضريبة القيمة المضافة مخرجات (اختر)', 'Output VAT (choose)'), debit: 0, credit: vat });
      if (rc) { const bk = acctPick(/بنك|مصرف|bank/i, '1'); L.push({ account: bk || T('حساب البنك (اختر)', 'Bank account (choose)'), debit: tot, credit: 0 }); L.push({ account: cu, debit: 0, credit: tot }); }
    }
    return { action: 'add_journal_entry', date: (rc && rc.date) || inv.date || '', description: (pur ? T('فاتورة مشتريات ', 'Purchase invoice ') : T('فاتورة مبيعات ', 'Sales invoice ')) + (inv.number || '') + ' - ' + (inv.party || '') + (rc ? T(' + سداد بالتحويل', ' + paid by transfer') : ''), lines: L };
  }
  let POOL = [], QUEUE = [];
  window.__AIFLOW = { feed(list) {
    const docs = (list || []).filter(x => x && x.inv && x.inv.type === 'invoice' && x.inv.direction).map(x => { const v = x.inv, f = x.file; let src; try { if (f && /^image\/|pdf/i.test(f.type || '')) { f._u = f._u || URL.createObjectURL(f); src = { url: f._u, type: f.type, name: f.name }; } } catch (e) { }
      return { type: 'invoice', direction: v.direction, party: v.direction === 'sales' ? v.buyer_name : v.seller_name, date: v.date, number: v.inv_no, vat_number: v.seller_vat, subtotal: v.subtotal, discount: v.discount, vat: v.vat, total: v.total, currency: v.cur, barcode: v.barcode, _f: v.file, _src: src }; });
    if (!docs.length) return H().toast(T('لا فواتير سليمة الاتجاه لتجهيز قيود لها', 'No invoices with a known direction to prepare entries for'));
    const S = window.__S; S.tab = 'ai'; window.__render(); say('bot', T('استلمت ' + docs.length + ' فاتورة من قارئ الفواتير. سأجهّز لكل فاتورة قيدًا للمراجعة. لن يُسجَّل شيء قبل موافقتك.', 'Received ' + docs.length + ' invoice(s) from the invoice reader. An entry is prepared for each for review. Nothing is posted before your approval.'));
    POOL = POOL.filter(d => !d._done).concat(docs); processPool();
  } };
  const toks = x => norm(x).split(/[\s\-,.]+/).filter(w => w.length > 2 && !/^(شركه|مؤسسه|مورد|للتجاره|التجاريه|co|ltd|llc|est|company)$/.test(w));
  function psim(a, b) { const A = toks(a), B = toks(b); if (!A.length || !B.length) return 0; let h = 0; A.forEach(w => { if (B.some(v => v === w || tsim(w, v) >= 0.8)) h++; }); return h / A.length; }
  function pairScore(inv, rc) {
    const T0 = num(inv.total), P = num(rc.total); if (!T0 || !P) return 0; let sc = 0; const d = Math.abs(T0 - P);
    if (d < 0.01) sc += 3; else if (d / T0 <= 0.15) sc += 1;
    if (psim(inv.party, rc.party + ' ' + (rc.notes || '')) >= 0.5) sc += 1.5;
    const ref = String(inv.number || '').trim(); if (ref.length > 2 && norm((rc.number || '') + ' ' + (rc.notes || '')).includes(norm(ref))) sc += 2;
    if (inv.date && rc.date && Math.abs(new Date(inv.date) - new Date(rc.date)) <= 10 * 864e5) sc += 0.5;
    return sc;
  }

  // ---- round-3 safety guards: hard blocks before any entry is prepared
  const SENT = () => { try { return JSON.parse(localStorage.getItem('rh_sendlog') || '[]'); } catch (e) { return []; } };
  const dkey = inv => ((inv.party || '') + '|' + (inv.number || '')).replace(/\s+/g, '').toLowerCase();
  function logSent(p) { try { const d = p && p.cmd && p.cmd._docs && p.cmd._docs[0]; if (!d || !d.number) return; const L = SENT(); L.push({ k: dkey(d), t: new Date().toISOString() }); localStorage.setItem('rh_sendlog', JSON.stringify(L.slice(-300))); } catch (e) { } }
  function docIssues(inv, rc) {
    const B = [], r2 = x => Math.round(x * 100) / 100, sub = num(inv.subtotal), vat = num(inv.vat), tot = num(inv.total);
    if (inv.direction !== 'purchase' && inv.direction !== 'sales') B.push(T('لم أستطع تحديد هل هي فاتورة شراء أم بيع. لن أخمّن الاتجاه.', 'Direction (purchase or sales) is unclear. I will not guess it.'));
    if (inv.currency && !/^(SAR|SR|ريال|ر\.?س)/i.test(String(inv.currency).trim()) && !(num(inv.rate) > 0)) B.push(T('العملة ' + esc(inv.currency) + ' وليست الريال ولا يوجد سعر صرف. القيد يكون بالريال فقط.', 'Currency ' + esc(inv.currency) + ' is not SAR and no exchange rate is given. Entries are in SAR only.'));
    if (tot < 0 || /credit\s*note|إشعار دائن|اشعار دائن|مرتجع|إشعار مدين|اشعار مدين|debit\s*note/i.test((inv.notes || '') + ' ' + (inv.type || '') + ' ' + (inv.number || ''))) B.push(T('تبدو إشعارًا دائنًا/مدينًا أو مرتجعًا. لا أسجّلها تلقائيًا، سجّلها يدويًا.', 'This looks like a credit/debit note or a return. I do not post these automatically.'));
    if (!(tot > 0)) B.push(T('لم أقرأ إجمالي الفاتورة.', 'The invoice total was not read.'));
    else if (!(sub > 0) && !(vat > 0)) B.push(T('الإجمالي موجود لكن لا يوجد مبلغ قبل الضريبة ولا ضريبة. أحتاج الاثنين للتأكد.', 'Total found but no subtotal or VAT. I need both to verify.'));
    else if (Math.abs(r2(sub + vat) - r2(tot)) > 0.011) B.push(T('المبلغ قبل الضريبة ' + H().fmt(sub) + ' + الضريبة ' + H().fmt(vat) + ' = ' + H().fmt(r2(sub + vat)) + ' ولا يساوي الإجمالي ' + H().fmt(tot) + '. قد تكون قراءة خاطئة.', 'Subtotal + VAT = ' + H().fmt(r2(sub + vat)) + ' but total is ' + H().fmt(tot) + '. Probably a misread.'));
    else if (vat > 0 && sub > 0 && Math.abs(vat / sub - 0.15) > 0.012) B.push(T('نسبة الضريبة ' + (vat / sub * 100).toFixed(1) + '% وليست 15%. راجع الفاتورة (قد تكون معفاة أو بخصم أو قراءة خاطئة).', 'VAT rate is ' + (vat / sub * 100).toFixed(1) + '%, not 15%. Check the invoice.'));
    if (inv.direction === 'purchase' && vat > 0) { const vn = String(inv.vat_number || '').replace(/\D/g, ''); if (!/^3\d{13}3$/.test(vn)) B.push(T('الرقم الضريبي للمورد ' + (vn ? 'غير صحيح (' + esc(vn) + ')' : 'غير موجود') + '. المطلوب 15 رقمًا يبدأ وينتهي بـ 3. لن تُحتسب الضريبة كقابلة للاسترداد قبل اختيارك.', 'Supplier VAT number is ' + (vn ? 'invalid (' + esc(vn) + ')' : 'missing') + '. It must be 15 digits starting and ending with 3. VAT will not be treated as recoverable until you decide.')); }
    if (inv.number && SENT().some(x => x.k === dkey(inv))) B.push(T('الفاتورة ' + esc(inv.number) + ' من نفس الطرف سبق إرسالها من هذا المتصفح. خوفًا من التسجيل المزدوج لن أجهزها.', 'Invoice ' + esc(inv.number) + ' from the same party was already sent from this browser. Not preparing it again to avoid double registration.'));
    if (rc && rc._used) B.push(T('إيصال التحويل هذا سبق ربطه بفاتورة أخرى.', 'This receipt was already matched to another invoice.'));
    return B;
  }
  function showItem(it) {
    if (it.ent) { say('bot', T('قيد السداد (بتاريخ إيصال التحويل):', 'Payment entry (dated by the transfer receipt):')); preview(it.ent); if (!pending) setTimeout(nextQ, 0); return; }
    const inv = it.inv, rc = it.rc;
    { const B = docIssues(inv, rc); if (B.length) { say('bot', '⛔ <b>' + T('توقفت قبل تجهيز القيد', 'Stopped before preparing the entry') + '</b> (' + esc(inv.party || '') + ' ' + esc(inv.number || '') + ')<ul>' + B.map(x => '<li>' + x + '</li>').join('') + '</ul>' + T('صحّح الفاتورة أو ارفع صورة أوضح. لم يُجهَّز ولم يُرسل شيء.', 'Fix the invoice or upload a clearer image. Nothing was prepared or sent.')); [inv, rc].forEach(d => { if (d) d._done = true; }); return nextQ(); } }
    if (rc && !it.mode) { const T0 = num(inv.total), d0 = Math.round((T0 - num(rc.total)) * 100) / 100; if (d0 < 0 && -d0 > Math.max(25, T0 * 0.005)) { say('bot', '⛔ ' + T('إيصال التحويل أكبر من الفاتورة بمبلغ ' + H().fmt(-d0) + '، وهذا أكثر من رسوم بنكية معقولة. لن أسجّله كرسوم تلقائيًا. ارفع الإيصال الصحيح أو سجّلها يدويًا.', 'The receipt exceeds the invoice by ' + H().fmt(-d0) + ', more than a plausible bank fee. Not auto-booked as a fee. Upload the right receipt or enter it manually.')); inv._done = true; rc._done = true; return nextQ(); } }
    if (rc) {
      const Tt = num(inv.total), P = num(rc.total), df = Math.round((Tt - P) * 100) / 100;
      if (Math.abs(df) < 0.01) say('bot', T('✅ الفاتورة ' + esc(inv.number || '') + ' والتحويل متطابقان (' + H().fmt(Tt) + '). قيد واحد: مشتريات + ضريبة + مورد + سداد من البنك.', '✅ Invoice ' + esc(inv.number || '') + ' and the transfer match (' + H().fmt(Tt) + '). One entry: purchase + VAT + supplier + bank payment.'));
      else say('bot', '⚠️ ' + T('فرق ' + H().fmt(Math.abs(df)) + ' بين الفاتورة (' + H().fmt(Tt) + ') والتحويل (' + H().fmt(P) + '). ' + (df > 0 ? 'افترضت دفعة جزئية: المتبقي ' + H().fmt(df) + ' يبقى على المورد.' : 'افترضت أنه رسوم بنكية ' + H().fmt(-df) + '.') + ' لو غير كده اكتب: دفعة جزئية / رسوم بنكية / استقطاع.', 'Difference ' + H().fmt(Math.abs(df)) + ' between invoice (' + H().fmt(Tt) + ') and transfer (' + H().fmt(P) + '). Assumed ' + (df > 0 ? 'a partial payment' : 'a bank fee') + '. Type: partial / bank fee / withholding to change.'));
    } else say('bot', T('جهّزت قيد الفاتورة ' + esc(inv.number || '') + ' فقط (بدون إيصال سداد). لو عندك إيصال التحويل ارفعه وأربطه.', 'Prepared the entry for invoice ' + esc(inv.number || '') + ' only (no payment receipt). Upload the transfer receipt to link it.'));
    let e = proposeEntry(inv, rc, it.mode); e._docs = [inv, rc].filter(Boolean); e._alt = it;
    if (rc && inv.date && rc.date && inv.date !== rc.date && e.lines.some(l => l._pay)) { const e2 = Object.assign({}, e, { date: rc.date, description: e.description + T(' (قيد السداد)', ' (payment entry)'), lines: e.lines.filter(l => l._pay) }); e = Object.assign(e, { date: inv.date, description: e.description.replace(/ \+ (سداد بالتحويل|paid by transfer)/, '') + T(' (قيد الفاتورة)', ' (invoice entry)'), lines: e.lines.filter(l => !l._pay) }); QUEUE.unshift({ ent: e2 }); say('bot', T('التاريخان مختلفان: قيد الفاتورة بتاريخ ' + esc(inv.date) + '، وقيد السداد بتاريخ ' + esc(rc.date) + '. سأعرض كل قيد على حدة.', 'The dates differ: the invoice entry is dated ' + esc(inv.date) + ' and the payment entry ' + esc(rc.date) + '. Each is shown separately.')); } say('bot', T('هذا ما سأسجّله. ما كُتب فيه (اختر) لم أجد له حسابًا في دليل الحسابات المحمّل. لن يُرسل شيء قبل موافقتك.', 'This is what I would record. Anything marked (choose) had no match in the loaded chart. Nothing is sent before your approval.')); preview(e); if (!pending) { say('bot', T('تعذّر تجهيز القيد لأن حساب الطرف غير موجود في دليل الحسابات. لو هو مورد جديد اكتب: أضف مورد ' + esc(inv.party || '') + ' (سأتأكد أولًا أنه غير موجود)، ثم ارفع الملفات مرة أخرى.', 'Could not prepare the entry because the party account is not in the chart. If it is a new supplier type: add supplier ' + esc(inv.party || '') + ' (I check it does not exist first), then upload again.')); inv._done = true; if (rc) rc._done = true; setTimeout(nextQ, 0); }
  }
  function nextQ() { if (QUEUE.length && !pending) { const it = QUEUE.shift(); if (QUEUE.length) say('bot', T('التالي (متبقي بعده ' + QUEUE.length + '):', 'Next (' + QUEUE.length + ' more after):')); showItem(it); } }
  function cancelP() { QUEUE = QUEUE.filter(x => !x.ent); const p = pending; pending = null; if (p && p.cmd && p.cmd._docs) p.cmd._docs.forEach(d => d._done = true); say('bot', T('تمام، لم يُسجَّل شيء.', 'OK, nothing was posted.')); nextQ(); }
  function altMode(text) {
    const p = pending, it = p && p.cmd && p.cmd._alt; if (!it || !it.rc) return false; const t = text.trim(); let m = /استقطاع|withhold/i.test(t) ? 'wht' : /رسوم|عمولة|fee|bank charge/i.test(t) ? 'fee' : /جزئ|partial/i.test(t) ? 'part' : ''; if (!m) return false;
    it.mode = m; say('me', esc(text)); pending = null; showItem(it); return true;
  }
  async function readDocs(files) {
    if (!files.length) return; if (!sessionStorage.getItem('rh_upok')) { if (!window.confirm(T('تنبيه: الصور والملفات سترسل إلى مزوّد الذكاء الاصطناعي (Gemini أو Groq) لقراءتها. لا ترفع مستندات لا تريد مشاركتها. هل تريد المتابعة؟', 'Warning: images and files are sent to the AI provider (Gemini or Groq) to be read. Do not upload documents you do not want to share. Continue?'))) return; sessionStorage.setItem('rh_upok', '1'); }
    say('me', T('📎 رفعت ' + files.length + ' مستند', '📎 uploaded ' + files.length + ' document(s)'));
    const nd = [];
    for (const f of files) { try { say('bot', T('أقرأ: ', 'Reading: ') + esc(f.name) + '...'); const d = await readDoc(f); d._f = f.name; try { if (/^image\/|pdf/i.test(f.type)) d._src = { url: URL.createObjectURL(f), type: f.type, name: f.name }; } catch (e) { } nd.push(d); say('bot', '<b>' + esc(f.name) + '</b>' + docCard(d)); } catch (e) { say('bot', '❌ ' + esc(f.name) + ': ' + esc(e.message) + (/مفتاح|key/i.test(e.message) ? ' <button class="btn" data-aikey="1">🔑 ' + T('أدخل المفتاح', 'Enter the key') + '</button>' : '')); } }
    POOL = POOL.filter(d => !d._done).concat(nd.filter(d => d.type === 'invoice' || d.type === 'transfer_receipt'));
    if (!POOL.length) return say('bot', T('لم أجد فاتورة أو إيصال تحويل واضحًا. جرّب صورة أوضح.', 'I did not find a clear invoice or transfer receipt. Try a clearer photo.'));
    processPool();
  }
  function processPool() {
    const invs = POOL.filter(d => d.type === 'invoice'), rcs = POOL.filter(d => d.type === 'transfer_receipt');
    if (!invs.length) return say('bot', T('قرأت إيصال التحويل فقط. ارفع الفاتورة المقابلة وسأربطهما (الترتيب غير مهم).', 'I read the transfer receipt only. Upload the matching invoice and I will link them (any order).'));
    const cand = []; invs.forEach((v, i) => rcs.forEach((r, j) => { const sc = pairScore(v, r); if (sc >= 2) cand.push({ i, j, sc }); })); cand.sort((a, b) => b.sc - a.sc);
    const ui = new Set(), uj = new Set(), items = []; cand.forEach(c => { if (ui.has(c.i) || uj.has(c.j)) return; ui.add(c.i); uj.add(c.j); items.push({ inv: invs[c.i], rc: rcs[c.j] }); });
    invs.forEach((v, i) => { if (!ui.has(i)) items.push({ inv: v, rc: null }); });
    rcs.forEach((r, j) => { if (!uj.has(j)) say('bot', T('إيصال تحويل ' + H().fmt(num(r.total)) + ' إلى ' + esc(r.party || '') + ' بدون فاتورة مقابلة. بانتظار فاتورته.', 'Transfer receipt ' + H().fmt(num(r.total)) + ' to ' + esc(r.party || '') + ' has no matching invoice yet.')); });
    QUEUE = items; pending = null; nextQ();
  }
  function view() {
    const c = co(), mode = live() ? '<span style="color:#b91c1c">' + T('🔴 حقيقي: الكتابة تذهب إلى Daftra بعد تأكيدك', 'LIVE: writes go to Daftra after your confirmation') + '</span>' : '<span style="color:#475569">' + T('⚪ وضع تجريبي: لا شيء يُرسل إلى Daftra', 'SAMPLE mode: nothing is sent to Daftra') + '</span>';
    return '<div class="card"><h3>' + T('المساعد الذكي (Gemini المجاني)', 'AI assistant (free Gemini)') + '</h3><p class="muted">' + T('اكتب أمرًا بالعربي أو الإنجليزي: "كشف حساب العميل ...", "أضف مورد ...", أو فاتورة بتفاصيلها. القراءة تتم مباشرة، وكل كتابة تظهر لك معاينة وتنتظر تأكيدك. المفاتيح تبقى في متصفحك فقط. بدون مفتاح Gemini تعمل أوامر بسيطة فقط. تنبيه: مع مفتاح Gemini المجاني يُرسل النص الذي تكتبه إلى Google، فلا تكتب بيانات عملاء حقيقية دون موافقتك.', 'Type a command in Arabic or English: "statement of customer ...", "add supplier ...", or an invoice with its details. Reads run directly; every write shows a preview and waits for your confirmation. Keys stay in this browser only. Without a Gemini key only simple commands work. Note: with the free Gemini key the text you type is sent to Google, so do not type real client data unless you accept that.') + '</p><div>' + mode + (c ? ' · ' + esc(c.name || '') : '') + '</div>' +
      '<div style="margin:8px 0"><div>' + (gkey() ? '✅ ' + T('مفتاح الذكاء الاصطناعي مُدخل (من الشريط أعلى الصفحة).', 'AI key is set (from the bar at the top).') : '⚠️ ' + T('لم تُدخل مفتاح الذكاء الاصطناعي بعد.', 'No AI key yet.')) + ' <button class="btn" data-aikey="1">🔑 ' + T('كل المفاتيح', 'All keys') + '</button><br><span class="rh-qk"></span></div><details style="margin-top:6px"><summary>' + T('مزوّدون آخرون (اختياري)', 'Other providers (optional)') + '</summary>' + PV.slice(1).map(x => '<div><label>' + x[1] + ' API key <input data-pk="' + x[0] + '" type="password" autocomplete="off" value="' + esc(rawKey(x[0])) + '" style="min-width:240px"></label> <a href="' + x[2] + '" target="_blank" rel="noopener noreferrer">' + T('احصل على مفتاح مجاني', 'Get a free key') + '</a></div>').join('') + '<label><input type="checkbox" id="ai-rem"> ' + T('تذكّر المفاتيح على هذا الجهاز', 'Remember keys on this device') + '</label> <button id="ai-save">' + T('حفظ', 'Save') + '</button></details> <button id="ai-clr">' + T('مسح كل المفاتيح', 'Clear all keys') + '</button><div class="muted"><small>' + T('الترتيب: Gemini ثم Groq ثم OpenRouter ثم Mistral. أول مزوّد يعمل يُستخدم، وإن فشلوا كلهم تعمل الأوامر المحلية البسيطة. Claude وChatGPT ليس لهما API مجاني، لذلك غير مضافين.', 'Order: Gemini, then Groq, then OpenRouter, then Mistral. The first provider that works is used; if all fail the simple local commands run. Claude and ChatGPT have no free API, so they are not included.') + '</small></div></div>' +
      '<div id="ai-log" style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;max-height:420px;min-height:120px;overflow:auto;background:#fff">' + (LOG.length ? LOG.map(m => '<div style="margin:6px 0;' + (m.who === 'me' ? 'background:#eef2ff;' : 'background:#f8fafc;') + 'padding:6px 8px;border-radius:6px">' + m.html + '</div>').join('') : '<small>' + T('لا رسائل بعد.', 'No messages yet.') + '</small>') + '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px"><label class="btn" style="cursor:pointer">📎 ' + T('فاتورة / إيصال', 'Invoice / receipt') + '<input type="file" id="ai-doc" accept="image/*,application/pdf,.xlsx,.xls,.csv" multiple style="position:absolute;width:1px;height:1px;opacity:0"></label><input id="ai-in" style="flex:1" placeholder="' + T('اكتب أمرك هنا...', 'Type your command here...') + '"><button class="btn" id="ai-send">' + T('إرسال', 'Send') + '</button></div></div>';
  }
  function bind() {
    const go = () => { const v = $('ai-in').value.trim(); if (v) run(v); };
    if ($('ai-doc')) $('ai-doc').addEventListener('change', async e => { try { const fs = Array.from(e.target.files || []); e.target.value = ''; await readDocs(fs); } catch (x) { say('bot', '❌ ' + esc(x.message)); } });
    if ($('ai-send')) $('ai-send').onclick = go; if ($('ai-in')) $('ai-in').onkeydown = e => { if (e.key === 'Enter') go(); };
    if ($('ai-clr')) $('ai-clr').onclick = () => { PV.forEach(x => setPKey(x[0], '', false)); try { sessionStorage.removeItem(GK); localStorage.removeItem(GK); } catch (e) { } document.querySelectorAll('[data-pk]').forEach(i => { i.value = ''; }); H().toast(T('تم مسح المفاتيح', 'Keys cleared')); };
    if ($('ai-save')) $('ai-save').onclick = () => { document.querySelectorAll('[data-pk]').forEach(i => setPKey(i.dataset.pk, i.value.trim(), $('ai-rem').checked)); ['gemini', 'groq', 'openrouter', 'mistral'].forEach(x => sessionStorage.removeItem('rh_m_' + x)); sessionStorage.removeItem('rh_gem_model'); H().toast(T('تم الحفظ', 'Saved')); };
    const lg = $('ai-log'); if (lg) lg.onclick = e => { const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return; if (b.dataset.act === 'jacc') { const J = JOPTS[+b.dataset.i]; if (!J) return; J.cmd.lines[J.i].account = J.key; return preview(J.cmd); } if (b.dataset.act === 'no') { ASK = null; return say('bot', T('تمام. اكتب الاسم أو الكود بشكل أدق.', 'OK. Type the name or code more exactly.')); } const P = PICKS[+b.dataset.i]; if (!P) return; if (b.dataset.act === 'pick') { say('me', esc(b.textContent)); statement({ kind: P.kind, name: P.key, exact: true }); } else { say('me', esc(b.textContent)); statement({ kind: P.kind, name: P.key, exact: true, opt: b.dataset.o }); } };
    if (lg) lg.onchange = e => { const t = e.target; if (!t || !pending || !pending.cmd) return; const cmd = pending.cmd, redo = () => { const last = LOG[LOG.length - 1]; if (last && /data-lsel/.test(last.html)) LOG.pop(); preview(cmd); };
      if (t.dataset && t.dataset.lsel != null) { const l = cmd.lines[+t.dataset.lsel]; if (l) { l.account = t.value; redo(); } }
      else if (t.dataset && t.dataset.fa) { const l = cmd.lines.find(x => x && +x.debit > 0 && !/ضريب|vat|tax/i.test(x.account || '')); if (!l) return; if (t.checked) { const a = acctPick(FAre, '1'); if (!a) { t.checked = false; return say('bot', T('لم أجد حساب أصول ثابتة في دليل الحسابات. اختر الحساب من القائمة المنسدلة بنفسك.', 'No fixed-asset account found in the chart. Pick it yourself from the dropdown.')); } cmd._faPrev = l.account; l.account = a; cmd._fa = true; } else { if (cmd._faPrev) l.account = cmd._faPrev; cmd._fa = false; } redo(); }
      else if (t.dataset && t.dataset.tick) { pending.ticked = t.checked; const ok = $('ai-ok'); if (ok) ok.disabled = !t.checked; } };
    { const ok = $('ai-ok'); if (ok && pending && pending.needTick && !pending.ticked) ok.disabled = true; const tk = document.querySelector && document.querySelector('[data-tick]'); if (tk && pending) tk.checked = !!pending.ticked; }
    if ($('ai-ok')) $('ai-ok').onclick = confirmSend; if ($('ai-no')) $('ai-no').onclick = cancelP;
  }
  // ---- ONE key box for every AI feature (invoice reader, study assistant, smart assistant)
  const KB = { open: false };
  function kbHtml() {
    const has = !!window.__AIKEY(), st = has ? '<span style="color:#0b6e4f;font-weight:700">✅ ' + T('مُدخل', 'Set') + '</span>' : '<span style="color:#b45309;font-weight:700">⚠️ ' + T('غير مُدخل', 'Not set') + '</span>';
    let h = '<b>🔑 ' + T('مفتاح الذكاء الاصطناعي (مرة واحدة لكل الأدوات)', 'AI key (once, for all tools)') + '</b> ' + st + ' <button class="btn" id="kb-tg" style="padding:3px 10px">' + (KB.open ? T('إخفاء', 'Hide') : has ? T('تغيير', 'Change') : T('إدخال المفتاح', 'Enter key')) + '</button>';
    if (KB.open) h += '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;max-height:340px;overflow:auto"><div style="flex:1 1 360px"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:6px">' + PV.map(x => { const ks = pkeys(x[0]); if (!ks.length) ks.push(''); return '<div class="kb-prov" data-p="' + x[0] + '" style="margin:6px 0;padding:6px 8px;border:1px solid #fcd34d;border-radius:8px;background:#fff"><b>' + x[1] + '</b> <small><a href="' + x[2] + '" target="_blank" rel="noopener">' + T('احصل على مفتاح', 'get key') + '</a></small><div class="kb-list">' + ks.map(k => '<div style="margin:3px 0"><input type="password" autocomplete="off" spellcheck="false" data-kbp="' + x[0] + '" placeholder="' + T('الصق مفتاح ', 'Paste ') + x[1] + T('', ' key') + '" value="' + esc(k) + '" style="width:100%;max-width:420px"></div>').join('') + '</div><button class="btn" type="button" data-kbadd="' + x[0] + '" style="padding:2px 10px">+ ' + T('إضافة مفتاح آخر', 'Add another key') + '</button></div>'; }).join('') + '</div>' + qyBox() + '<label style="display:block;margin:4px 0"><input type="checkbox" id="kb-rem"> ' + T('تذكّر المفاتيح على هذا الجهاز (أدخلها مرة واحدة فقط)', 'Remember the keys on this device (enter once only)') + '</label><div style="margin:4px 0"><small>' + T('المزوّد الأساسي للمساعد الذكي:', 'Default provider for the assistant:') + '</small> <select id="kb-pref">' + PV.map(x => '<option value="' + x[0] + '"' + (prefPv() === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></div><div style="margin:4px 0"><label><input type="checkbox" id="kb-xrev"' + (xrevOn() ? ' checked' : '') + '> ' + T('مراجعة ثانية: نموذج آخر يراجع رد الأول (يلزم مفتاحان مختلفان)', 'Cross-review: a second model checks the first answer (needs two different keys)') + '</label></div><div class="muted"><small>' + T('كل الأدوات (قراءة الفواتير، دراسة الجدوى، المساعد) تستخدم كل المفاتيح: لو فشل مفتاح أو انتهى يقرأ التالي. الصور تُقرأ بالنماذج التي تدعم الصور، وملفات PDF عبر Gemini أو Claude فقط. المفاتيح تبقى في هذا المتصفح فقط.', 'Every tool (invoice reader, feasibility, assistant) uses all keys: if one fails or runs out the next one reads. Images go to vision-capable models; PDFs only via Gemini or Claude. Keys stay in this browser only.') + '</small></div><div class="muted"><small>⚠️ ' + T('لا تفعّل التذكّر على جهاز مشترك.', 'Do not remember on a shared PC.') + '</small></div><button class="btn" id="kb-save">' + T('حفظ', 'Save') + '</button> <button id="kb-del">' + T('حذف كل المفاتيح', 'Delete all keys') + '</button><div class="muted" style="margin-top:6px"><small>' + T('بدون "تذكّر" يُمسح المفتاح عند إغلاق الصفحة. تنبيه: الملفات والنصوص التي تقرؤها أدوات الذكاء تُرسل إلى Google لقراءتها.', 'Without "remember" the key is erased when the page closes. Note: files and text the AI tools read are sent to Google.') + '</small></div></div><details style="flex:1 1 300px"><summary><b>' + T('إزاي أجيب المفتاح المجاني؟', 'How to get the free key') + '</b></summary><ol style="margin:4px 0;padding-inline-start:20px"><li>' + T('افتح ', 'Open ') + '<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a> ' + T('وسجّل الدخول بحساب Google.', 'and sign in with Google.') + '</li><li>' + T('اضغط "Create API key" (إنشاء مفتاح).', 'Click "Create API key".') + '</li><li>' + T('انسخ المفتاح.', 'Copy the key.') + '</li><li>' + T('الصقه هنا واضغط "حفظ".', 'Paste it here and press Save.') + '</li></ol></details></div>';
    return h;
  }
  function kbDraw() {
    let bar = document.getElementById('ai-keybar'); if (!bar) { const ref = document.getElementById('co-bar') || document.querySelector('header'); if (!ref || !ref.parentNode) return; bar = document.createElement('div'); bar.id = 'ai-keybar'; bar.style.cssText = 'padding:6px 12px;background:#fffbeb;border-bottom:1px solid #fcd34d;font-size:13px'; ref.parentNode.insertBefore(bar, ref.nextSibling); bar.onclick = e => { const t = e.target; if (!t) return; if (t.dataset && t.dataset.kbadd) { const L = bar.querySelector('.kb-prov[data-p="' + t.dataset.kbadd + '"] .kb-list'); if (L) { const d = document.createElement('div'); d.style.cssText = 'margin:3px 0'; d.innerHTML = '<input type="password" autocomplete="off" spellcheck="false" data-kbp="' + t.dataset.kbadd + '" style="width:100%;max-width:420px">'; L.appendChild(d); d.firstChild.focus(); } return; } if (!t.id) return; if (t.id === 'kb-tg') { KB.open = !KB.open; kbDraw(); } else if (t.id === 'kb-save') { const rem = !!$('kb-rem').checked, by = {}; { const qi = bar.querySelector('[data-kbq]'); if (qi) qySet(qi.value.trim(), rem); } bar.querySelectorAll('[data-kbp]').forEach(i => { (by[i.dataset.kbp] = by[i.dataset.kbp] || []).push(...SPL(i.value)); }); PV.forEach(x => setPKey(x[0], Array.from(new Set(by[x[0]] || [])).join(','), rem)); const v = !!gkey() || PV.some(x => pkeys(x[0]).length); try { localStorage.setItem('rh_pref_pv', $('kb-pref').value); localStorage.setItem('rh_xrev', $('kb-xrev').checked ? '1' : '0'); } catch (e) { } KB.open = !v; bar._sig = ''; kbDraw(); H().toast(v ? T('تم حفظ المفاتيح. كل أدوات الذكاء ستستخدمها.', 'Keys saved. All AI tools will use them.') : T('تم حذف المفاتيح', 'Keys deleted')); try { window.dispatchEvent(new Event('aikey-changed')); } catch (e) { } if (window.__render) window.__render(); } else if (t.id === 'kb-del') { PV.forEach(x => setPKey(x[0], '', false)); KB.open = true; bar._sig = ''; kbDraw(); H().toast(T('تم حذف كل المفاتيح', 'All keys deleted')); try { window.dispatchEvent(new Event('aikey-changed')); } catch (e) { } if (window.__render) window.__render(); } }; }
    const sig = (window.__AIKEY() ? '1' : '0') + (qyGet() ? 'q' : 'n') + KB.open + (window.I18N && I18N.en && I18N.en() ? 'e' : 'a'); if (bar._sig === sig) return; bar._sig = sig; bar.innerHTML = kbHtml();
  }

  // ---- small key field inside each tool page (same shared store)
  const detect = k => /^AIza/.test(k) ? 'gemini' : /^gsk_/.test(k) ? 'groq' : /^sk-or-/.test(k) ? 'openrouter' : /^sk-ant-/.test(k) ? 'anthropic' : /^sk-/.test(k) ? 'openai' : '';
  function qkFill() { document.querySelectorAll('.rh-qk:not([data-f])').forEach(h => { h.dataset.f = '1'; h.innerHTML = '<span style="display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;margin:4px 0"><span>🔑 ' + (window.__AIKEY() ? '✅' : '⚠️') + '</span><input type="password" autocomplete="off" spellcheck="false" class="qk-in" placeholder="' + T('الصق مفتاح هنا', 'Paste a key here') + '" style="width:200px"><select class="qk-pv">' + '<option value="">' + T('(تحديد تلقائي)', '(auto-detect)') + '</option>' + PV.map(x => '<option value="' + x[0] + '">' + x[1] + '</option>').join('') + '</select><button type="button" class="btn qk-add" style="padding:2px 10px">+ ' + T('إضافة مفتاح', 'Add key') + '</button></span>'; }); }
  if (document.addEventListener) document.addEventListener('click', e => { const t = e.target && e.target.closest && e.target.closest('.qk-add'); if (!t) return; e.preventDefault(); const h = t.closest('.rh-qk'), i = h.querySelector('.qk-in'), k = SPL(i.value).join(''); if (k.length < 15) { try { H().toast(T('الصق مفتاحاً صحيحاً', 'Paste a valid key')); } catch (x) { } return; } const p = h.querySelector('.qk-pv').value || detect(k); if (!p) { try { H().toast(T('اختر المزوّد من القائمة', 'Pick the provider from the list')); } catch (x) { } return; } const cur = pkeys(p); if (cur.indexOf(k) < 0) cur.push(k); const rem = !!(gl[kk(p)] || gl._ai || localStorage.getItem('rh_qk_rem') !== '0'); setPKey(p, cur.join(','), rem); i.value = ''; try { H().toast(T('تمت إضافة المفتاح. كل الأدوات ستستخدمه.', 'Key added. All tools will use it.')); } catch (x) { } try { window.dispatchEvent(new Event('aikey-changed')); } catch (x) { } const b = document.getElementById('ai-keybar'); if (b) { b._sig = ''; kbDraw(); } if (window.__render) window.__render(); });
  try { new MutationObserver(qkFill).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) { } setTimeout(qkFill, 300);
  window.__AIKEYBOX = { open() { KB.open = true; const b = document.getElementById('ai-keybar'); if (b) b._sig = ''; kbDraw(); const bar = document.getElementById('ai-keybar'); if (bar) { window.scrollTo(0, 0); const i = $('kb-in'); if (i) i.focus(); } } };
  if (document.addEventListener) document.addEventListener('click', e => { const t = e.target && e.target.closest && e.target.closest('[data-aikey]'); if (t) { e.preventDefault(); window.__AIKEYBOX.open(); } });
  try { const hs = String(location.hash || '').replace(/^#/, ''); if (hs) { const ps = new URLSearchParams(hs); let n = 0; const al = { aikey: 'gemini', gemini: 'gemini', groq: 'groq', openrouter: 'openrouter', mistral: 'mistral', openai: 'openai', chatgpt: 'openai', claude: 'anthropic', anthropic: 'anthropic' }; Object.keys(al).forEach(q => { const v = ps.get(q); if (v) { const ks = SPL(v).filter(k => k.length > 15); if (ks.length) { const p = al[q], cur = pkeys(p); ks.forEach(k => { if (cur.indexOf(k) < 0) cur.push(k); }); setPKey(p, cur.join(','), true); n++; } } }); if (n) { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => { try { H().toast(T('تم حفظ مفاتيح الذكاء الاصطناعي في هذا المتصفح.', 'AI keys saved in this browser.')); window.dispatchEvent(new Event('aikey-changed')); } catch (e) { } }, 800); } } } catch (e) { }
  const kbSafe = () => { try { kbDraw(); } catch (e) { } }; setInterval(kbSafe, 1000); setTimeout(kbSafe, 300);
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['ai', T('🤖 المساعد الذكي', '🤖 AI assistant')]); E.views.ai = view; E.binds.ai = bind;
  if (false) E.menu.push(['ai', '🤖 المساعد الذكي', '🤖 AI assistant']);
})();
