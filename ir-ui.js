(() => {
'use strict';
const CREDIT = 'إعداد: أحمد المغازي ومحمد اللواتي';
const DUMMY = (() => { const f = function () { }; const p = new Proxy(f, { get: (t, k) => k === 'children' ? [] : k === Symbol.toPrimitive ? () => '' : p, set: () => true, apply: () => p }); return p; })();
const $ = id => document.getElementById('ir-' + id) || DUMMY;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const toast = m => { try { if (window.__H && __H.toast) return __H.toast(m); } catch (e) { } try { console.log(m); } catch (e) { } };
const AD = '٠١٢٣٤٥٦٧٨٩', PD = '۰۱۲۳۴۵۶۷۸۹';
const latin = s => String(s == null ? '' : s).replace(/[٠-٩]/g, c => AD.indexOf(c)).replace(/[۰-۹]/g, c => PD.indexOf(c)).replace(/٫/g, '.').replace(/٬/g, ',');
const num = x => { if (typeof x === 'number') return isFinite(x) ? x : 0; let s = latin(x).replace(/[^\d.,\-]/g, ''); if (!s) return 0; if (/,\d{1,2}$/.test(s) && !/\./.test(s)) s = s.replace(',', '.'); s = s.replace(/,/g, ''); const v = parseFloat(s); return isFinite(v) ? v : 0; };
const r2 = x => Math.round(x * 100) / 100;
const fmt = x => (x || x === 0) && x !== '' ? Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const normS = s => latin(s).toLowerCase().replace(/[\s\-_\/\\.]+/g, '').replace(/^0+/, '');
const vatOk = v => /^3\d{13}3$/.test(latin(v).replace(/\s/g, ''));
const TYPES = { invoice: 'فاتورة', credit_note: 'إشعار دائن/مرتجع', debit_note: 'إشعار مدين', receipt: 'إيصال', bank_statement: 'كشف بنك', other: 'مستند آخر' };
const DIRS = { purchase: 'مشتريات', sales: 'مبيعات' };
const TERMS = { cash: 'كاش', credit: 'آجل' };
const METH = { cash: 'نقداً', bank_transfer: 'تحويل بنكي', card: 'بطاقة/مدى', cheque: 'شيك', online: 'دفع إلكتروني' };
const FLD = { seller_name: 'اسم المورد', seller_vat: 'الرقم الضريبي للمورد', seller_no: 'رقم المورد', buyer_name: 'اسم العميل', buyer_vat: 'الرقم الضريبي للعميل', inv_no: 'رقم الفاتورة', date: 'التاريخ', due_date: 'تاريخ الاستحقاق', subtotal: 'المبلغ قبل الضريبة', vat: 'الضريبة', total: 'الإجمالي', terms: 'شروط الدفع', method: 'طريقة الدفع', items: 'البنود' };

/* ---------- storage ---------- */
const SS = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { } };
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };
const getKey = () => { let k = window.__IR_KEY || window.__AIKEY || ''; try { if (typeof k === 'function') k = k(); } catch (e) { k = ''; } return String(k || ''); };
const idb = (() => {
  let db; const open = () => db ? Promise.resolve(db) : new Promise((ok, no) => { try { const q = indexedDB.open('ir_results', 1); q.onupgradeneeded = () => q.result.createObjectStore('r'); q.onsuccess = () => { db = q.result; ok(db); }; q.onerror = () => no(q.error); } catch (e) { no(e); } });
  const tx = async (m, f) => { try { const d = await open(); return await new Promise((ok, no) => { const t = d.transaction('r', m), r = f(t.objectStore('r')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); } catch (e) { return null; } };
  return { get: k => tx('readonly', s => s.get(k)), put: (k, v) => tx('readwrite', s => s.put(v, k)), clear: () => tx('readwrite', s => s.clear()) };
})();

/* ---------- state ---------- */
const S = { files: [], running: false, paused: false, last: 0, msg: '', me: LS('ir_me') || '', gap: 5, sub: 'sum' };
const fkey = f => f.name + '|' + f.size + '|' + f.lastModified;
const kindOf = f => { const n = f.name.toLowerCase(), t = f.type || ''; if (/\.pdf$/.test(n) || /pdf/.test(t)) return 'pdf'; if (/\.(xlsx|xls|csv)$/.test(n) || /sheet|excel|csv/.test(t)) return 'sheet'; return 'image'; };

/* ---------- ZATCA QR ---------- */
function zatca(b64) {
  try {
    const bin = atob(String(b64).trim()), u = Uint8Array.from(bin, c => c.charCodeAt(0)); let i = 0; const o = {};
    while (i < u.length) { const t = u[i++], l = u[i++]; if (l === undefined || i + l > u.length) break; o[t] = new TextDecoder('utf-8').decode(u.slice(i, i + l)); i += l; }
    if (!o[1] || !o[2]) return null;
    return { seller: o[1], vat: o[2], ts: o[3] || '', total: num(o[4]), vatamt: num(o[5]) };
  } catch (e) { return null; }
}
function qrInfo(raw, page) { const z = /^[A-Za-z0-9+\/=\s]{20,}$/.test(raw) ? zatca(raw) : null; return { raw, page, zatca: z }; }
function scanCanvas(cv, page, out) {
  const seen = new Set(out.map(q => q.raw));
  let id; try { id = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height); } catch (e) { return false; }
  try { const c = window.jsQR && jsQR(id.data, id.width, id.height, { inversionAttempts: 'attemptBoth' }); if (c && c.data) { if (!seen.has(c.data)) out.push(qrInfo(c.data, page)); return true; } } catch (e) { }
  return false;
}
async function detectorScan(cv, page, out) {
  if (!('BarcodeDetector' in window)) return;
  try { const bd = new BarcodeDetector(); const res = await bd.detect(cv); res.forEach(r => { if (r.rawValue && !out.some(q => q.raw === r.rawValue)) out.push(qrInfo(r.rawValue, page)); }); } catch (e) { }
}
async function pdfLocal(f) {
  const info = { pages: 0, text: [], qr: [], err: '' };
  try {
    await Core.pdfWorker();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    info.pages = doc.numPages;
    for (let p = 1; p <= doc.numPages; p++) {
      const pg = await doc.getPage(p);
      try { const tc = await pg.getTextContent(); info.text[p] = tc.items.map(i => i.str).join(' '); } catch (e) { info.text[p] = ''; }
      if (p <= 40) {
        for (const sc of [2, 3.5]) {
          const vp = pg.getViewport({ scale: sc }), cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
          try { await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; } catch (e) { break; }
          const found = scanCanvas(cv, p, info.qr); await detectorScan(cv, p, info.qr);
          if (found || info.qr.some(q => q.page === p)) break;
          if (cv.width * cv.height > 9e6) break;
        }
      }
    }
  } catch (e) { info.err = String(e && e.message || e); }
  return info;
}
function loadImg(f) { return new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('img')); i.src = u; }); }
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
async function imgPrep(f) {
  const out = { qr: [], b64: null, mime: 'image/jpeg', err: '' };
  try {
    const im = await loadImg(f);
    const k = Math.min(1, 2200 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    scanCanvas(cv, 1, out.qr); await detectorScan(cv, 1, out.qr);
    if (!out.qr.length) { const big = Math.min(3, 3600 / Math.max(im.width, im.height)); if (big > k * 1.2) { const c2 = document.createElement('canvas'); c2.width = Math.round(im.width * big); c2.height = Math.round(im.height * big); c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height); scanCanvas(c2, 1, out.qr); } }
    const k2 = Math.min(1, 1800 / Math.max(im.width, im.height)), c3 = document.createElement('canvas'); c3.width = Math.round(im.width * k2); c3.height = Math.round(im.height * k2); c3.getContext('2d').drawImage(im, 0, 0, c3.width, c3.height);
    out.b64 = c3.toDataURL('image/jpeg', 0.88).split(',')[1];
  } catch (e) { out.err = 'decode'; }
  if (!out.b64) { out.b64 = await b64(f); out.mime = f.type || (/\.heic$/i.test(f.name) ? 'image/heic' : 'image/jpeg'); }
  return out;
}

/* ---------- AI ---------- */
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash'];
const PROMPT = (pages, me, name) => `You are an expert accounting data-entry clerk. Read the attached document (file name: "${name}"${pages ? ', ' + pages + ' pages' : ''}). It may be in Arabic, English or both, a scan or a photo. It can be a sales or purchase invoice (including fuel stations, contractors, materials such as sand and gravel, restaurants, etc.), a credit note, a receipt, or a bank statement. One file may contain SEVERAL invoices (list each one separately with its page range).
${me ? 'The user\'s own company is: ' + me + '. Use it to decide direction: if the user company is the buyer, direction="purchase"; if the user company is the seller, direction="sales".' : 'The user\'s own company is unknown. Use direction="unknown" unless the document makes it obvious.'}
NEVER refuse and NEVER say the file is unreadable. Always return your best extraction. When unsure, still give your best guess, list the field in "low_confidence", and add a note with the page number.
Return ONLY JSON, no markdown, in exactly this shape:
{"documents":[{"doc_type":"invoice|credit_note|debit_note|receipt|bank_statement|other","direction":"purchase|sales|unknown","page_from":1,"page_to":1,
"seller_name":"","seller_vat":"","seller_no":"","buyer_name":"","buyer_vat":"","invoice_no":"","date":"YYYY-MM-DD","due_date":"YYYY-MM-DD or empty",
"subtotal":0,"discount":0,"vat":0,"total":0,"currency":"SAR","payment_terms":"cash|credit|unknown","payment_method":"cash|bank_transfer|card|cheque|online|unknown","barcode_text":"",
"items":[{"description":"","qty":0,"unit":"","unit_price":0,"amount_before_vat":0,"vat":0,"total":0,"page":1}],
"low_confidence":["seller_name","date"],"notes":[{"page":1,"field":"","note":""}],
"bank_name":"","account_no":"","period":"","transactions":[{"date":"YYYY-MM-DD","description":"","reference":"","debit":0,"credit":0,"balance":0,"page":1}]}]}
Rules:
- seller = the party that issued the invoice. buyer = the customer. seller_vat/buyer_vat are Saudi VAT numbers (15 digits, start and end with 3) if printed. seller_no = the supplier/vendor/customer code or account number printed on the invoice, if any (otherwise empty).
- subtotal = amount before VAT (after any discount). vat = VAT amount. total = amount after VAT. Numbers must be plain numbers with a dot decimal, no thousands separator and no currency text. Convert Arabic-Indic digits to Western digits. If the date is Hijri, convert to Gregorian when you can and add a note.
- items: EVERY line item with its description exactly as printed (keep Arabic as Arabic), e.g. sand, gravel, materials; for a fuel station invoice list the fuel type, liters (qty), price per liter and amounts. Do not merge lines.
- payment_terms: "cash" if the invoice says cash or was paid immediately, "credit" if it is on account / due later, else "unknown". payment_method as printed (cash, bank transfer, card/mada, cheque, online).
- The document may be crooked, faint, handwritten, mixed Arabic/English or contain typos: still read every line. If prices are printed VAT-inclusive (شامل الضريبة), compute subtotal = total/1.15 and vat = total - subtotal, and say so in notes. If subtotal + vat does not equal total, keep the printed numbers and add a note naming the difference. VAT rate is 15% unless the document prints another rate; zero-rated or exempt lines get vat 0.
- If a QR code or barcode is visible, put any readable number under it in barcode_text.
- notes: add one for each unclear, cut-off, handwritten, stamped-over, or inconsistent value, with the exact page number and the field name.
- For a bank statement fill doc_type="bank_statement" with all transactions (debit = money out, credit = money in) and leave invoice fields empty.
- Missing values: "" for text and 0 for numbers.`;
async function throttle() { const gap = Math.max(window.__IR_FAST ? 0 : 1, num(S.gap) || 5) * 1000, w = S.last + (window.__IR_FAST ? 50 : gap) - Date.now(); if (w > 0) await sleep(w); S.last = Date.now(); }
const dayDead = () => { try { return JSON.parse(SS('ir_dead') || '[]'); } catch (e) { return []; } };
const markDead = m => { const d = dayDead(); if (!d.includes(m)) d.push(m); SS('ir_dead', JSON.stringify(d)); };
let modelList = null;
async function listModels() { if (modelList) return modelList; try { const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': getKey() } }); if (r.ok) { const j = await r.json(); modelList = (j.models || []).map(m => m.name.replace('models/', '')).filter(n => /flash/.test(n) && !/image|tts|live|audio|thinking|exp|robotics|computer|embedding/i.test(n)); } } catch (e) { } return modelList || (modelList = []); }
class Fatal extends Error { }
class DayLimit extends Error { }
function repairJson(s) {
  const m = String(s).match(/\{[\s\S]*/); if (!m) throw new Error('no json'); s = m[0];
  try { return JSON.parse(s); } catch (e) { }
  const st = []; let inS = false, es = false, best = -1, bestC = '';
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (inS) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') inS = false; continue; } if (c === '"') inS = true; else if (c === '{') st.push('}'); else if (c === '[') st.push(']'); else if (c === '}' || c === ']') { st.pop(); best = i; bestC = st.slice().reverse().join(''); } }
  if (best < 0) throw new Error('bad json');
  return JSON.parse(s.slice(0, best + 1) + bestC);
}
async function callAI(parts, setMsg) {
  if (!getKey()) throw new Fatal('no key');
  let order = MODELS.slice(); const pref = SS('ir_model'); if (pref) order = [pref, ...order.filter(x => x !== pref)];
  let extraDone = false;
  for (let round = 0; round < 3; round++) {
    for (const model of order) {
      if (dayDead().includes(model)) continue;
      for (let att = 0; att < 4; att++) {
        await throttle();
        let r; try { r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': getKey() }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: 32000 } }) }); } catch (e) { await sleep(window.__IR_FAST ? 10 : 3000); continue; }
        if (r.ok) { SS('ir_model', model); const j = await r.json(); const c = j.candidates && j.candidates[0]; if (!c || !c.content) { if (att < 1) continue; throw new Error('empty'); } return { text: c.content.parts.map(p => p.text || '').join(''), cut: c.finishReason === 'MAX_TOKENS' }; }
        let body = ''; try { body = await r.text(); } catch (e) { }
        if (r.status === 401 || r.status === 403 || (r.status === 400 && /API key|API_KEY/i.test(body))) throw new Fatal('badkey');
        if (r.status === 404) break;
        if (r.status === 429) {
          if (/PerDay|per day|daily/i.test(body)) { markDead(model); break; }
          let d = 20; const m = body.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/); if (m) d = Math.ceil(+m[1]) + 2; d = Math.min(90, Math.max(10, d)); if (window.__IR_FAST) d = 2;
          for (let s = d; s > 0; s--) { if (S.paused) throw new Fatal('paused'); S.msg = 'وصلنا لحد الاستخدام المجاني في الدقيقة. نكمل بعد ' + s + ' ثانية تلقائياً...'; showMsg(); await sleep(1000); } S.msg = ''; showMsg(); continue;
        }
        if (r.status >= 500) { await sleep(window.__IR_FAST ? 10 : 2500 * (att + 1)); continue; }
        if (r.status === 400) throw new Error('http400');
        break;
      }
    }
    if (order.every(m => dayDead().includes(m))) throw new DayLimit('day');
    if (!extraDone) { extraDone = true; const av = await listModels(); const extra = av.filter(m => !order.includes(m)).slice(0, 4); if (extra.length) order = order.concat(extra); }
  }
  throw new Error('failed');
}

/* ---------- normalize / validate ---------- */
let uid = 0;
function normDate(d) {
  d = latin(d).trim(); if (!d) return ''; let m;
  if ((m = d.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  if ((m = d.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/))) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return d;
}
const dateValid = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); if (!m) return false; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return t.getUTCMonth() === +m[2] - 1 && +m[1] > 1990 && +m[1] < 2100; };
function mkInv(file, d) {
  const pf = Math.max(1, parseInt(d.page_from) || 1), pt = Math.max(pf, parseInt(d.page_to) || pf);
  const low = new Set((Array.isArray(d.low_confidence) ? d.low_confidence : []).map(x => String(x).replace(/^(supplier|party)_/, 'seller_').replace(/^invoice_no$/, 'inv_no').replace(/^subtotal.*/, 'subtotal').replace(/^payment_terms$/, 'terms').replace(/^payment_method$/, 'method')));
  const items = (Array.isArray(d.items) ? d.items : []).map(i => ({ desc: String(i.description || i.desc || ''), qty: num(i.qty), unit: String(i.unit || ''), price: num(i.unit_price), net: num(i.amount_before_vat), vat: num(i.vat), total: num(i.total), page: parseInt(i.page) || pf }));
  items.forEach(i => { if (!i.total && (i.net || i.vat)) i.total = r2(i.net + i.vat); if (!i.net && i.total && i.vat) i.net = r2(i.total - i.vat); });
  const t = String(d.payment_terms || '').toLowerCase(), m = String(d.payment_method || '').toLowerCase();
  let _sub = num(d.subtotal), _vat = num(d.vat), _tot = num(d.total), _disc = num(d.discount);
  // deterministic completion only when exactly the missing piece can be derived; flag derived fields as unconfirmed
  if (_tot > 0 && !_sub && !_vat) { _sub = r2(_tot / 1.15); _vat = r2(_tot - _sub); low.add('subtotal'); low.add('vat'); }
  else if (_tot > 0 && _sub > 0 && !_vat && _tot - (_sub - _disc) > 0.005) { _vat = r2(_tot - (_sub - _disc)); low.add('vat'); }
  else if (_tot > 0 && !_sub && _vat > 0) { _sub = r2(_tot - _vat + _disc); low.add('subtotal'); }
  return {
    id: ++uid, file: file.name, pf, pt, type: TYPES[d.doc_type] ? d.doc_type : 'other', direction: ['purchase', 'sales'].includes(d.direction) ? d.direction : '',
    seller_name: String(d.seller_name || ''), seller_vat: latin(d.seller_vat || '').replace(/\s/g, ''), seller_no: String(d.seller_no || ''), buyer_name: String(d.buyer_name || ''), buyer_vat: latin(d.buyer_vat || '').replace(/\s/g, ''),
    inv_no: latin(d.invoice_no || d.inv_no || '').trim(), date: normDate(d.date), due_date: normDate(d.due_date || d.due || ''), subtotal: _sub, discount: _disc, vat: _vat, total: _tot, cur: String(d.currency || 'SAR'),
    terms: TERMS[t] || '', method: METH[m] || (m && m !== 'unknown' ? String(d.payment_method) : ''), barcode: String(d.barcode_text || ''), items, low,
    notes: (Array.isArray(d.notes) ? d.notes : []).filter(n => n && n.note).map(n => ({ page: parseInt(n.page) || pf, field: String(n.field || ''), note: String(n.note) })),
    bank: { name: String(d.bank_name || ''), acct: String(d.account_no || ''), period: String(d.period || ''), tx: (Array.isArray(d.transactions) ? d.transactions : []).map(x => ({ date: normDate(x.date), desc: String(x.description || ''), ref: String(x.reference || ''), debit: num(x.debit), credit: num(x.credit), bal: x.balance === '' || x.balance == null ? '' : num(x.balance), page: parseInt(x.page) || pf })) },
    source: 'ai', qr: [], checks: []
  };
}
function attachQr(invs, qrs) {
  qrs.forEach(q => { const t = invs.find(i => q.page >= i.pf && q.page <= i.pt && i.type !== 'bank_statement') || (invs.length === 1 ? invs[0] : null); if (t) t.qr.push(q); });
  invs.forEach(i => { if (!i.barcode && i.qr.length) { const z = i.qr.find(q => q.zatca); i.barcode = z ? 'ZATCA QR' : i.qr[0].raw.slice(0, 60); } });
}
function localParse(file, loc) {
  const t = latin(loc.text ? loc.text.join(' ') : '');
  const inv = mkInv(file, { doc_type: 'invoice', page_from: 1, page_to: Math.max(1, loc.pages || 1) });
  inv.source = 'local';
  const z = (loc.qr.find(q => q.zatca) || {}).zatca; let m;
  if (z) { inv.seller_name = z.seller; inv.seller_vat = z.vat; inv.total = z.total; inv.vat = z.vatamt; inv.subtotal = r2(z.total - z.vatamt); inv.date = normDate(z.ts.slice(0, 10)); }
  if (!inv.seller_vat && (m = t.match(/3\d{13}3/))) inv.seller_vat = m[0];
  if ((m = t.match(/(?:رقم الفاتورة|Invoice\s*(?:No|Number|#)\.?)[\s:#]*([A-Za-z0-9\-\/]{2,})/i))) inv.inv_no = m[1];
  if (!inv.date && (m = t.match(/\b(\d{4}[-\/]\d{1,2}[-\/]\d{1,2}|\d{1,2}[-\/]\d{1,2}[-\/]\d{4})\b/))) inv.date = normDate(m[1]);
  if (!inv.total && (m = t.match(/(?:الإجمالي|الاجمالي|المجموع|Total(?: Amount)?(?: Due)?)[^\d]{0,30}([\d,]+\.\d{1,2})/i))) inv.total = num(m[1]);
  ['seller_name', 'seller_vat', 'inv_no', 'date', 'subtotal', 'vat', 'total'].forEach(k => inv.low.add(k));
  return inv;
}

function validate(inv) {
  const c = [], P = inv.pf === inv.pt ? String(inv.pf) : inv.pf + '-' + inv.pt, add = (sev, field, note, page) => c.push({ sev, field, note, page: page || P });
  if (inv.type === 'bank_statement') { inv.checks = []; inv.notes.forEach(n => c.push({ sev: 'w', field: n.field, note: n.note, page: n.page })); inv.checks = c; return; }
  if (inv.source === 'local') add('w', '', 'قراءة محدودة بدون الذكاء الاصطناعي. راجع كل الخانات وأعد المحاولة لاحقاً.');
  if (inv.seller_vat && !vatOk(inv.seller_vat)) add('e', 'seller_vat', 'الرقم الضريبي للمورد غير صالح (لازم ١٥ رقم ويبدأ وينتهي بـ ٣): ' + inv.seller_vat);
  if (!inv.seller_vat && inv.vat > 0) add('w', 'seller_vat', 'فاتورة فيها ضريبة بدون رقم ضريبي للمورد.');
  if (inv.buyer_vat && !vatOk(inv.buyer_vat)) add('e', 'buyer_vat', 'الرقم الضريبي للعميل غير صالح: ' + inv.buyer_vat);
  if (!inv.seller_name) add('w', 'seller_name', 'اسم المورد غير واضح.');
  if (!inv.inv_no) add('w', 'inv_no', 'رقم الفاتورة غير موجود أو غير واضح.');
  if (!inv.date) add('w', 'date', 'التاريخ غير موجود أو غير واضح.'); else if (!dateValid(inv.date)) add('e', 'date', 'تاريخ غير صالح: ' + inv.date); else if (inv.date > new Date().toISOString().slice(0, 10)) add('w', 'date', 'تاريخ في المستقبل: ' + inv.date);
  if (inv.due_date && !dateValid(inv.due_date)) add('e', 'due_date', 'تاريخ استحقاق غير صالح: ' + inv.due_date);
  if (!inv.total) add('e', 'total', 'الإجمالي غير موجود.');
  const sub = inv.subtotal, vat = inv.vat, tot = inv.total, disc = inv.discount;
  if (tot && (sub || vat)) { const d1 = Math.abs(sub + vat - tot), d2 = Math.abs(sub - disc + vat - tot); if (Math.min(d1, d2) > 0.05) add('e', 'total', 'قبل الضريبة (' + fmt(sub) + ') + الضريبة (' + fmt(vat) + ') لا يساوي الإجمالي (' + fmt(tot) + '). الفرق ' + fmt(r2(d1))); }
  const its = inv.items.filter(i => i.net); if (its.length && sub) { const s = r2(its.reduce((a, i) => a + i.net, 0)); if (Math.abs(s - sub) > Math.max(1, sub * 0.005) && Math.abs(s - disc - sub) > Math.max(1, sub * 0.005)) add('w', 'items', 'مجموع البنود (' + fmt(s) + ') يختلف عن المبلغ قبل الضريبة (' + fmt(sub) + ').'); }
  if (!inv.items.length) add('w', 'items', 'لم أستطع استخراج بنود لهذه الفاتورة.');
  if (sub > 0 && vat > 0) { const bases = [sub, sub - disc].filter(x => x > 0); if (!bases.some(b => Math.abs(vat / b - 0.15) <= 0.006)) { const eff = disc > 0 && sub - disc > 0 ? sub - disc : sub; add('i', 'vat', 'نسبة الضريبة ' + (vat / eff * 100).toFixed(1) + '٪ وليست ١٥٪ (قد يكون فيها بنود معفاة).'); } } else if (sub > 0 && !vat) add('i', 'vat', 'الفاتورة بدون ضريبة.');
  let qrBad = false;
  inv.qr.forEach(q => {
    const z = q.zatca, pg = String(q.page); if (!z) { add('i', '', 'تمت قراءة باركود/QR لكنه ليس بصيغة هيئة الزكاة: ' + q.raw.slice(0, 40), pg); return; }
    if (z.total && tot && Math.abs(z.total - tot) > 0.05) { qrBad = true; add('e', 'total', 'إجمالي الـQR (' + fmt(z.total) + ') يختلف عن المطبوع (' + fmt(tot) + ').', pg); }
    if (z.vatamt && Math.abs(z.vatamt - vat) > 0.05) { qrBad = true; add('e', 'vat', 'ضريبة الـQR (' + fmt(z.vatamt) + ') تختلف عن المطبوعة (' + fmt(vat) + ').', pg); }
    if (z.vat && inv.seller_vat && normS(z.vat) !== normS(inv.seller_vat)) { qrBad = true; add('e', 'seller_vat', 'الرقم الضريبي في الـQR (' + z.vat + ') يختلف عن المقروء (' + inv.seller_vat + ').', pg); }
    if (z.ts && inv.date && z.ts.slice(0, 10) !== inv.date) add('w', 'date', 'تاريخ الـQR (' + z.ts.slice(0, 10) + ') يختلف عن المقروء (' + inv.date + ').', pg);
  });
  const zq = inv.qr.find(q => q.zatca); if (zq && !qrBad && inv.source !== 'local') add('i', '', 'تمت مطابقة الإجماليات مع QR هيئة الزكاة.', String(zq.page));
  if (inv.source !== 'local') inv.low.forEach(f => { if (FLD[f]) add('w', f, 'قراءة غير مؤكدة: ' + FLD[f] + '.'); });
  inv.notes.forEach(n => add('w', n.field, n.note, String(n.page)));
  inv.checks = c;
}
function dupPass() {
  const seen = new Map(); S.files.forEach(f => (f.invs || []).forEach(i => { i.checks = i.checks.filter(x => !x.dup); }));
  S.files.forEach(f => (f.invs || []).forEach(i => {
    if (i.type === 'bank_statement') return; const ks = [];
    if (i.seller_vat && i.inv_no) ks.push('a|' + normS(i.seller_vat) + '|' + normS(i.inv_no)); else if (i.inv_no && i.seller_name) ks.push('b|' + normS(i.seller_name) + '|' + normS(i.inv_no));
    if (i.date && i.total && i.seller_name) ks.push('c|' + i.date + '|' + i.total + '|' + normS(i.seller_name));
    for (const k of ks) { if (seen.has(k)) { const o = seen.get(k); i.checks.push({ sev: 'e', field: 'inv_no', dup: 1, note: 'فاتورة مكررة: نفس الفاتورة موجودة في الملف ' + o.file + ' (صفحة ' + o.pf + ')', page: String(i.pf) }); break; } }
    ks.forEach(k => { if (!seen.has(k)) seen.set(k, i); });
  }));
}
const allInvs = () => S.files.flatMap(f => f.invs || []);
const sevOf = i => i.checks.some(x => x.sev === 'e') ? 'e' : i.checks.some(x => x.sev === 'w') ? 'w' : 'ok';

/* ---------- processing ---------- */
async function processFile(F) {
  const f = F.f, kind = kindOf(f), me = (S.me || '').trim(); let loc = { pages: 0, text: [], qr: [] }, parts;
  F.invs = []; F.st = 'run'; F.msg = 'جارٍ التحليل...'; renderFiles();
  if (kind === 'pdf') { loc = await pdfLocal(f); parts = [{ inline_data: { mime_type: 'application/pdf', data: await b64(f) } }, { text: PROMPT(loc.pages, me, f.name) }]; }
  else if (kind === 'image') { const im = await imgPrep(f); loc.qr = im.qr; parts = [{ inline_data: { mime_type: im.mime, data: im.b64 } }, { text: PROMPT(1, me, f.name) }]; }
  else { let tx = ''; try { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); wb.SheetNames.slice(0, 4).forEach(n => { tx += '## ' + n + '\n' + XLSX.utils.sheet_to_csv(wb.Sheets[n]) + '\n'; }); } catch (e) { tx = ''; } parts = [{ text: PROMPT(0, me, f.name) + '\n\nSpreadsheet content (CSV):\n' + tx.slice(0, 120000) }]; }
  const ck = F.key + '|' + me; const cached = await idb.get(ck); let docs = null, cut = false, aiErr = '';
  if (cached && cached.docs) { docs = cached.docs; cut = cached.cut; }
  else {
    try {
      const res = await callAI(parts); cut = res.cut;
      const j = repairJson(res.text); docs = Array.isArray(j) ? j : (j.documents || j.invoices || []); if (!Array.isArray(docs) || !docs.length) throw new Error('empty docs');
      await idb.put(ck, { docs, cut });
    } catch (e) { if (e instanceof Fatal || e instanceof DayLimit) throw e; aiErr = String(e && e.message || e); docs = null; }
  }
  if (docs) {
    F.invs = docs.map(d => mkInv(f, d)); attachQr(F.invs, loc.qr);
    if (cut) F.invs.forEach(i => i.notes.push({ page: i.pf, field: '', note: 'الملف كبير وقد تكون القراءة ناقصة في آخره. راجع الصفحات الأخيرة.' }));
    F.st = 'ok'; F.msg = F.invs.length + (F.invs.length > 1 ? ' مستندات' : ' مستند') + (cached ? ' (محفوظة)' : '');
  } else {
    const inv = localParse(f, loc); inv.notes.push({ page: 1, field: '', note: 'تعذّرت القراءة الذكية لهذا الملف' + (aiErr ? '' : '') + '. هذه قراءة محدودة من الـQR والنص، أعد المحاولة.' }); if (loc.err) inv.notes.push({ page: 1, field: '', note: 'مشكلة في فتح الملف: ' + loc.err });
    attachQr([inv], loc.qr); F.invs = [inv]; F.st = 'warn'; F.msg = 'قراءة محدودة، أعد المحاولة';
  }
  F.invs.forEach(validate);
}
async function run() {
  await needQr();
  if (S.running) return; if (!getKey()) { S.msg = 'أدخل مفتاح الذكاء الاصطناعي المجاني أولاً (الشريط الأصفر أعلى الصفحة).'; ui(); toast(S.msg); if (window.__AIKEYBOX) window.__AIKEYBOX.open(); return; }
  if (!LS('ir_ok') && !window.__IR_FAST) { if (!confirm('تنبيه: الملفات التي ترفعها تُرسل إلى مزوّد (أو مزوّدي) الذكاء الاصطناعي الذين أدخلت مفاتيحهم (مثل Google أو Groq أو OpenAI أو Anthropic) لقراءتها. تأكد أنك مخوّل بذلك. هل تريد المتابعة؟')) { S.msg = 'تم الإلغاء: لم تبدأ القراءة لأنك لم توافق على إرسال الملفات إلى مزوّد الذكاء الاصطناعي. اضغط «ابدأ القراءة» وأكّد للمتابعة.'; ui(); toast(S.msg); return; } LS('ir_ok', '1'); }
  S.running = true; S.paused = false; S.msg = ''; ui();
  try {
    for (const F of S.files) {
      if (S.paused) break; if (F.st !== 'wait') continue;
      try { await processFile(F); } catch (e) {
        if (e instanceof DayLimit) { F.st = 'wait'; F.msg = ''; S.msg = 'انتهى الحد اليومي المجاني للقراءة. النتائج محفوظة. ارفع نفس الملفات لاحقاً (غداً مثلاً) وسيكمل من حيث توقف.'; S.paused = true; break; }
        if (e instanceof Fatal) { F.st = 'wait'; F.msg = ''; S.msg = e.message === 'badkey' ? 'المفتاح غير صالح. تأكد منه وأعد المحاولة.' : e.message === 'no key' ? 'أدخل مفتاح الذكاء الاصطناعي المجاني أولاً (الشريط الأصفر أعلى الصفحة).' : 'تم الإيقاف المؤقت.'; S.paused = true; break; }
        const inv = localParse(F.f, { pages: 0, text: [], qr: [] }); inv.notes.push({ page: 1, field: '', note: 'خطأ أثناء القراءة: ' + (e && e.message) }); validate(inv); F.invs = [inv]; F.st = 'err'; F.msg = 'خطأ غير متوقع';
      }
      dupPass(); renderAll(); renderFiles();
    }
  } finally { S.running = false; dupPass(); renderAll(); renderFiles(); }
  if (!S.paused) { const rem = S.files.filter(f => f.st !== 'ok').length; S.msg = rem ? 'اكتملت القراءة. ' + rem + ' ملف بقراءة محدودة، اضغط إعادة المحاولة.' : 'اكتملت قراءة كل الملفات.'; ui(); }
}

/* ---------- UI ---------- */
function showMsg() { $('progmsg').textContent = S.msg || ''; }
window.addEventListener('aikey-changed', () => { try { if (getKey() && /مفتاح|key/i.test(String(S.msg || ''))) { S.msg = ''; } ui(); } catch (e) { } });
function ui() {
  const n = S.files.length, done = S.files.filter(f => f.st === 'ok' || f.st === 'warn' || f.st === 'err').length;
  $('prog').hidden = !n; $('barfill').style.width = n ? Math.round(done * 100 / n) + '%' : '0';
  $('progtxt').textContent = n ? 'تمت معالجة ' + done + ' من ' + n + ' ملف' + (S.running ? ' (جارٍ العمل...)' : '') : '';
  $('start').disabled = S.running || !S.files.some(f => f.st === 'wait'); $('pause').disabled = !S.running; $('clear').disabled = S.running || !n;
  $('retry').disabled = S.running || !S.files.some(f => f.st === 'warn' || f.st === 'err'); showMsg();
}
const STL = { wait: ['في الانتظار', 'wait'], run: ['جارٍ القراءة', 'run'], ok: ['تمت', 'ok'], warn: ['قراءة محدودة', 'warn'], err: ['خطأ', 'err'] };
function renderFiles() { $('flist').innerHTML = S.files.map(F => '<div><span class="ir-st ir-' + STL[F.st][1] + '">' + STL[F.st][0] + '</span><span><bdi>' + esc(F.f.name) + '</bdi></span><span class="ir-hint">' + esc(F.msg || '') + '</span></div>').join(''); ui(); }
function addFiles(list) {
  const have = new Set(S.files.map(F => F.key)); let add = 0;
  [...list].forEach(f => { const k = fkey(f); if (have.has(k)) return; have.add(k); S.files.push({ f, key: k, st: 'wait', msg: '', invs: [] }); add++; });
  if (add) toast('تمت إضافة ' + add + ' ملف'); renderFiles();
}
const SUMCOLS = [['م', null], ['الملف', 'file'], ['صفحة', 'page'], ['النوع', 'type'], ['الاتجاه', 'dir'], ['اسم المورد', 'seller_name'], ['الرقم الضريبي للمورد', 'seller_vat'], ['رقم المورد', 'seller_no'], ['اسم العميل', 'buyer_name'], ['الرقم الضريبي للعميل', 'buyer_vat'], ['رقم الفاتورة', 'inv_no'], ['التاريخ', 'date'], ['تاريخ الاستحقاق', 'due_date'], ['قبل الضريبة', 'subtotal'], ['الضريبة', 'vat'], ['الإجمالي', 'total'], ['شروط الدفع', 'terms'], ['طريقة الدفع', 'method'], ['QR/باركود', 'barcode'], ['الحالة', 'status']];
const NUMF = new Set(['subtotal', 'vat', 'total']);
const isLow = (i, k) => i.low.has(k) || i.checks.some(x => x.field === k && x.sev !== 'i');
const stText = i => { const s = sevOf(i); return s === 'e' ? '<span class="ir-sev-e">خطأ</span>' : s === 'w' ? '<span class="ir-sev-w">مراجعة</span>' : '<span class="ir-st ir-ok">سليمة</span>'; };
function renderSummary() {
  const rows = allInvs().filter(i => i.type !== 'bank_statement');
  $('tab-sum').innerHTML = '<table class="ir-t" data-sr="1" data-noflt="1"><thead><tr>' + SUMCOLS.map(c => '<th>' + c[0] + '</th>').join('') + '</tr></thead><tbody>' + rows.map((i, n) => {
    const s = sevOf(i);
    return '<tr data-id="' + i.id + '" class="' + (s === 'e' ? 'ir-bad' : s === 'w' ? 'ir-warn' : '') + '">' + SUMCOLS.map(([h, k]) => {
      if (k === null) return '<td>' + (n + 1) + '</td>'; if (k === 'file') return '<td title="' + esc(i.file) + '"><bdi>' + esc(i.file) + '</bdi></td>'; if (k === 'page') return '<td>' + (i.pf === i.pt ? i.pf : i.pf + '-' + i.pt) + '</td>';
      if (k === 'type') return '<td>' + TYPES[i.type] + '</td>'; if (k === 'dir') return '<td>' + (DIRS[i.direction] || '') + '</td>'; if (k === 'barcode') return '<td>' + esc(i.barcode) + '</td>';
      if (k === 'status') return '<td class="ir-stc">' + stText(i) + '</td>';
      const v = NUMF.has(k) ? (i[k] ? fmt(i[k]) : '') : i[k];
      return '<td class="' + (isLow(i, k) ? 'ir-low ' : '') + (NUMF.has(k) ? 'ir-n' : '') + '"><input dir="auto" class="ir-w-' + k + '" data-k="' + k + '" value="' + esc(v) + '"></td>';
    }).join('') + '</tr>';
  }).join('') + '</tbody></table>';
}
function renderItems() {
  const rows = []; allInvs().forEach(i => i.items.forEach((it, n) => rows.push([i, it, n])));
  $('tab-items').innerHTML = '<table class="ir-t" data-sr="1" data-noflt="1"><thead><tr>' + ['الملف', 'صفحة', 'رقم الفاتورة', 'المورد', 'م', 'البند', 'الكمية', 'الوحدة', 'سعر الوحدة', 'قبل الضريبة', 'الضريبة', 'الإجمالي'].map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(([i, t, n]) => '<tr><td><bdi>' + esc(i.file) + '</bdi></td><td>' + t.page + '</td><td>' + esc(i.inv_no) + '</td><td>' + esc(i.seller_name) + '</td><td>' + (n + 1) + '</td><td style="white-space:normal">' + esc(t.desc) + '</td><td class="ir-n">' + (t.qty || '') + '</td><td>' + esc(t.unit) + '</td><td class="ir-n">' + fmt(t.price) + '</td><td class="ir-n">' + fmt(t.net) + '</td><td class="ir-n">' + fmt(t.vat) + '</td><td class="ir-n">' + fmt(t.total) + '</td></tr>').join('') + '</tbody></table>';
}
const SEVN = { e: ['خطأ', 'ir-sev-e'], w: ['تنبيه', 'ir-sev-w'], i: ['ملاحظة', 'ir-sev-i'] };
function issueRows() { const o = []; allInvs().forEach(i => i.checks.forEach(c => o.push({ i, c }))); const rank = { e: 0, w: 1, i: 2 }; return o.sort((a, b) => rank[a.c.sev] - rank[b.c.sev]); }
function renderIssues() { const rows = issueRows(); $('tab-issues').innerHTML = '<table class="ir-t" data-sr="1" data-noflt="1"><thead><tr>' + ['الأهمية', 'الملف', 'الصفحة', 'رقم الفاتورة', 'الخانة', 'الملاحظة'].map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(({ i, c }) => '<tr><td class="' + SEVN[c.sev][1] + '">' + SEVN[c.sev][0] + '</td><td><bdi>' + esc(i.file) + '</bdi></td><td>' + esc(c.page) + '</td><td>' + esc(i.inv_no) + '</td><td>' + esc(FLD[c.field] || '') + '</td><td style="white-space:normal">' + esc(c.note) + '</td></tr>').join('') + '</tbody></table>'; }
const bankRows = () => { const o = []; allInvs().filter(i => i.type === 'bank_statement').forEach(i => i.bank.tx.forEach(t => o.push([i, t]))); return o; };
function renderBank() { const rows = bankRows(); $('tab-bank').innerHTML = rows.length ? '<table class="ir-t" data-sr="1" data-noflt="1"><thead><tr>' + ['الملف', 'صفحة', 'التاريخ', 'البيان', 'المرجع', 'مدين (خروج)', 'دائن (دخول)', 'الرصيد'].map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(([i, t]) => '<tr><td><bdi>' + esc(i.file) + '</bdi></td><td>' + t.page + '</td><td>' + esc(t.date) + '</td><td style="white-space:normal">' + esc(t.desc) + '</td><td>' + esc(t.ref) + '</td><td class="ir-n">' + fmt(t.debit) + '</td><td class="ir-n">' + fmt(t.credit) + '</td><td class="ir-n">' + fmt(t.bal) + '</td></tr>').join('') + '</tbody></table>' : '<div class="ir-hint" style="padding:12px">لا يوجد كشف بنك في هذه الدفعة.</div>'; }
function renderStats() {
  const v = allInvs().filter(i => i.type !== 'bank_statement'), e = v.filter(i => sevOf(i) === 'e').length, w = v.filter(i => sevOf(i) === 'w').length, sg = i => i.type === 'credit_note' ? -1 : 1, tot = r2(v.reduce((a, i) => a + sg(i) * i.total, 0)), vt = r2(v.reduce((a, i) => a + sg(i) * i.vat, 0)), b = allInvs().filter(i => i.type === 'bank_statement').length;
  $('stats').innerHTML = [['فواتير ومستندات', v.length], ['سليمة', v.length - e - w], ['تحتاج مراجعة', w], ['فيها أخطاء', e], ['إجمالي المبالغ', fmt(tot)], ['إجمالي الضريبة', fmt(vt)], ['كشوف بنك', b]].map(([a, x]) => '<div class="ir-stat">' + a + '<b>' + x + '</b></div>').join('');
}
function renderAll() { const has = allInvs().length; $('c-res').hidden = !has; if (!has) return; renderStats(); renderSummary(); renderItems(); renderIssues(); renderBank(); ui(); }

/* ---------- Excel ---------- */
function loadLib(url, integrity, test) { return new Promise((ok, no) => { if (test()) return ok(); const sc = document.createElement('script'); sc.src = url; sc.integrity = integrity; sc.crossOrigin = 'anonymous'; sc.onload = () => ok(); sc.onerror = () => no(new Error('lib')); document.head.appendChild(sc); }); }
const needQr = () => loadLib('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx', () => window.jsQR).catch(() => { });
const needXl = () => loadLib('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', 'sha384-Pqp51FUN2/qzfxZxBCtF0stpc9ONI6MYZpVqmo8m20SoaQCzf+arZvACkLkirlPz', () => window.ExcelJS);
async function buildXlsx() {
  await needXl();
  const invs = allInvs();
  const wb = new ExcelJS.Workbook(); wb.creator = CREDIT; wb.lastModifiedBy = CREDIT; wb.created = new Date();
  const toDate = s => dateValid(s) ? new Date(s + 'T00:00:00Z') : s;
  const NAVY = 'FF14285A', YEL = 'FFFFF3B0', RED = 'FFFDE8E6', ORG = 'FFFFF6E0';
  function sheet(name, cols, rows) {
    const ws = wb.addWorksheet(name, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
    ws.columns = cols.map(c => ({ header: c.h, key: c.k, width: c.w || 14, style: c.fmt ? { numFmt: c.fmt } : {} }));
    const hr = ws.getRow(1); hr.height = 24; hr.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Arial' }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
    rows.forEach(r => { const row = ws.addRow(r.v); row.eachCell({ includeEmpty: true }, (c, ci) => { const col = cols[ci - 1] || {}; c.font = { name: 'Arial', size: 10 }; c.alignment = { vertical: 'top', horizontal: 'right', wrapText: !!col.wrap }; c.border = { bottom: { style: 'hair', color: { argb: 'FFB8C2DC' } } }; if (r.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: r.fill } }; if (r.low && col.k && r.low.includes(col.k)) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: YEL } }; }); });
    if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    ws.addRow([]); const fr = ws.addRow([CREDIT]); fr.getCell(1).font = { italic: true, bold: true, color: { argb: 'FF5A6A90' }, name: 'Arial' };
    return ws;
  }
  const v = invs.filter(i => i.type !== 'bank_statement');
  const sumCols = [{ h: 'م', k: 'n', w: 6 }, { h: 'الملف', k: 'file', w: 28 }, { h: 'الصفحات', k: 'pg', w: 11 }, { h: 'النوع', k: 'type', w: 14 }, { h: 'الاتجاه', k: 'dir', w: 10 }, { h: 'اسم المورد', k: 'seller_name', w: 28 }, { h: 'الرقم الضريبي للمورد', k: 'seller_vat', w: 19 }, { h: 'رقم المورد', k: 'seller_no', w: 12 }, { h: 'اسم العميل', k: 'buyer_name', w: 24 }, { h: 'الرقم الضريبي للعميل', k: 'buyer_vat', w: 19 }, { h: 'رقم الفاتورة', k: 'inv_no', w: 16 }, { h: 'التاريخ', k: 'date', w: 12, fmt: 'yyyy-mm-dd' }, { h: 'المبلغ قبل الضريبة', k: 'subtotal', w: 16, fmt: '#,##0.00' }, { h: 'الضريبة', k: 'vat', w: 13, fmt: '#,##0.00' }, { h: 'المبلغ بعد الضريبة', k: 'total', w: 16, fmt: '#,##0.00' }, { h: 'تاريخ الاستحقاق', k: 'due_date', w: 13, fmt: 'yyyy-mm-dd' }, { h: 'العملة', k: 'cur', w: 8 }, { h: 'شروط الدفع', k: 'terms', w: 11 }, { h: 'طريقة الدفع', k: 'method', w: 14 }, { h: 'QR/باركود', k: 'barcode', w: 16 }, { h: 'الحالة', k: 'st', w: 10 }, { h: 'ملاحظات', k: 'notes', w: 60, wrap: true }];
  sheet('ملخص الفواتير', sumCols, v.map((i, n) => { const s = sevOf(i); return { v: [n + 1, i.file, i.pf === i.pt ? i.pf : i.pf + '-' + i.pt, TYPES[i.type], DIRS[i.direction] || '', i.seller_name, i.seller_vat, i.seller_no, i.buyer_name, i.buyer_vat, i.inv_no, toDate(i.date), i.subtotal || null, i.vat || null, i.total || null, i.due_date ? toDate(i.due_date) : null, i.cur, i.terms, i.method, i.barcode, s === 'e' ? 'خطأ' : s === 'w' ? 'مراجعة' : 'سليمة', i.checks.filter(c => c.sev !== 'i').map(c => 'ص' + c.page + ': ' + c.note).join(' | ')], fill: s === 'e' ? RED : s === 'w' ? ORG : null, low: [...i.low, ...i.checks.filter(c => c.sev !== 'i').map(c => c.field)].filter(k => k && k !== 'items') }; }));
  const rowsI = []; v.forEach(i => i.items.forEach((t, n) => rowsI.push({ v: [i.file, t.page, i.inv_no, toDate(i.date), i.seller_name, i.seller_vat, n + 1, t.desc, t.qty || null, t.unit, t.price || null, t.net || null, t.vat || null, t.total || null] })));
  sheet('البنود', [{ h: 'الملف', k: 'f', w: 28 }, { h: 'الصفحة', k: 'p', w: 8 }, { h: 'رقم الفاتورة', k: 'no', w: 16 }, { h: 'التاريخ', k: 'd', w: 12, fmt: 'yyyy-mm-dd' }, { h: 'المورد', k: 's', w: 26 }, { h: 'الرقم الضريبي للمورد', k: 'sv', w: 19 }, { h: 'م', k: 'n', w: 5 }, { h: 'البند', k: 'desc', w: 40, wrap: true }, { h: 'الكمية', k: 'q', w: 10, fmt: '#,##0.###' }, { h: 'الوحدة', k: 'u', w: 9 }, { h: 'سعر الوحدة', k: 'pr', w: 13, fmt: '#,##0.00' }, { h: 'قبل الضريبة', k: 'net', w: 14, fmt: '#,##0.00' }, { h: 'الضريبة', k: 'vat', w: 12, fmt: '#,##0.00' }, { h: 'الإجمالي', k: 'tot', w: 14, fmt: '#,##0.00' }], rowsI);
  const IS = { e: 'خطأ', w: 'تنبيه', i: 'ملاحظة' };
  sheet('الملاحظات والمراجعة', [{ h: 'الأهمية', k: 's', w: 9 }, { h: 'الملف', k: 'f', w: 30 }, { h: 'الصفحة', k: 'p', w: 9 }, { h: 'رقم الفاتورة', k: 'n', w: 16 }, { h: 'الخانة', k: 'fl', w: 20 }, { h: 'الملاحظة', k: 'nt', w: 90, wrap: true }], issueRows().map(({ i, c }) => ({ v: [IS[c.sev], i.file, c.page, i.inv_no, FLD[c.field] || '', c.note], fill: c.sev === 'e' ? RED : c.sev === 'w' ? ORG : null })));
  const br = bankRows(); if (br.length) sheet('كشف البنك', [{ h: 'الملف', k: 'f', w: 28 }, { h: 'الصفحة', k: 'p', w: 8 }, { h: 'البنك', k: 'b', w: 16 }, { h: 'التاريخ', k: 'd', w: 12, fmt: 'yyyy-mm-dd' }, { h: 'البيان', k: 'ds', w: 50, wrap: true }, { h: 'المرجع', k: 'r', w: 16 }, { h: 'مدين (خروج)', k: 'db', w: 14, fmt: '#,##0.00' }, { h: 'دائن (دخول)', k: 'cr', w: 14, fmt: '#,##0.00' }, { h: 'الرصيد', k: 'bl', w: 14, fmt: '#,##0.00' }], br.map(([i, t]) => ({ v: [i.file, t.page, i.bank.name, toDate(t.date), t.desc, t.ref, t.debit || null, t.credit || null, t.bal === '' ? null : t.bal] })));
  return wb.xlsx.writeBuffer();
}
async function exportXlsx() {
  if (!allInvs().length) return toast('لا توجد نتائج للتصدير');
  const buf = await buildXlsx(), blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'الفواتير-' + new Date().toISOString().slice(0, 10) + '.xlsx'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('تم تجهيز ملف Excel');
}

/* ---------- wiring (bound each time the tab is drawn) ---------- */
function bind() {
  const drop = $('drop'), fi = $('file');
  $('gap').value = S.gap; $('me').value = S.me || '';
  $('gap').onchange = () => { S.gap = num($('gap').value) || 5; };
  $('me').onchange = () => { S.me = $('me').value.trim(); LS('ir_me', S.me); };
  drop.onclick = () => fi.click();
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fi.click(); };
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('ir-over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('ir-over'); }));
  drop.addEventListener('drop', e => { e.stopPropagation(); addFiles(e.dataTransfer.files); });
  $('start').onclick = run;
  $('pause').onclick = () => { S.paused = true; S.msg = 'سيتوقف بعد الملف الحالي...'; showMsg(); };
  $('retry').onclick = () => { S.files.forEach(F => { if (F.st === 'warn' || F.st === 'err') { F.st = 'wait'; F.invs = []; } }); S.msg = ''; renderFiles(); dupPass(); renderAll(); run(); };
  $('clear').onclick = () => { if (!confirm('مسح كل الملفات والنتائج من الشاشة؟')) return; S.files = []; S.msg = ''; renderFiles(); renderAll(); };
  $('export').onclick = () => exportXlsx().catch(e => toast('تعذّر التصدير: ' + e.message));
  $('tojrn').onclick = () => { if (!window.__AIFLOW) return toast('المساعد الذكي غير محمّل'); window.__AIFLOW.feed(S.files.flatMap(F => (F.invs || []).map(inv => ({ inv, file: F.f })))); };
  const showSub = t => { S.sub = t; [...$('tabs').children].forEach(x => x.classList.toggle('ir-on', x.dataset.t === t)); ['sum', 'items', 'issues', 'bank'].forEach(x => { $('tab-' + x).hidden = x !== t; }); };
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) showSub(b.dataset.t); };
  $('tab-sum').addEventListener('change', onEdit);
  renderFiles(); renderAll(); showSub(S.sub);
}
function onEdit(e) {
  const inp = e.target.closest('input[data-k]'); if (!inp) return; const tr = inp.closest('tr'), inv = allInvs().find(i => i.id === +tr.dataset.id), k = inp.dataset.k; if (!inv) return;
  const raw = inp.value.trim(); inv[k] = NUMF.has(k) ? num(raw) : (k === 'date' || k === 'due_date') ? normDate(raw) : /vat/.test(k) ? latin(raw).replace(/\s/g, '') : raw;
  if (NUMF.has(k)) inp.value = inv[k] ? fmt(inv[k]) : ''; else inp.value = inv[k];
  inv.low.delete(k); validate(inv); dupPass(); const s = sevOf(inv); tr.className = s === 'e' ? 'ir-bad' : s === 'w' ? 'ir-warn' : ''; tr.querySelector('.ir-stc').innerHTML = stText(inv);
  tr.querySelectorAll('td').forEach(td => { const i2 = td.querySelector('input'); if (i2) td.classList.toggle('ir-low', isLow(inv, i2.dataset.k)); });
  renderStats(); renderIssues(); renderItems();
}
// the hub watches every file input; take ours first so it is not rerouted
window.addEventListener('change', e => { const t = e.target; if (t && t.id === 'ir-file') { e.stopPropagation(); if (t.files && t.files.length) addFiles(t.files); t.value = ''; } }, true);
const VIEW = () => `<div class="ir-root" data-noflt="1">
<div class="ir-card"><h3>قراءة الفواتير وتحليلها</h3>
<div class="ir-hint">ارفع الفواتير (PDF أو صور) وخذ جدولاً جاهزاً في Excel. تستخدم القراءة الذكية مفتاح الذكاء الاصطناعي المجاني. <button class="ir-btn" data-aikey="1">🔑 كل المفاتيح</button><br><span class="rh-qk"></span></div>
<details><summary>إعدادات اختيارية</summary>
<div class="ir-row"><label>اسم شركتك أو رقمها الضريبي (لتحديد مبيعات/مشتريات):</label><input id="ir-me" type="text" placeholder="اختياري"></div>
<div class="ir-row"><label>الفاصل بين كل طلبين (ثانية):</label><input id="ir-gap" type="number" min="1" max="60" value="5" style="width:80px"><span class="ir-hint">زوّده لو ظهرت رسائل حد الاستخدام.</span></div></details>
<div id="ir-drop" class="ir-drop" tabindex="0"><div class="ir-big">اسحب الفواتير هنا أو اضغط للاختيار</div><div class="ir-hint">PDF وصور (JPG/PNG) وكشف الحساب البنكي (PDF أو Excel). من ٣٠ إلى ١٠٠ ملف وأكثر دفعة واحدة. ملف PDF واحد ممكن يحتوي أكثر من فاتورة.</div></div>
<input id="ir-file" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xlsx,.xls,.csv,image/*,application/pdf" hidden>
<div class="ir-row"><button id="ir-start" class="ir-btn ir-pri" disabled>ابدأ القراءة</button><button id="ir-pause" class="ir-btn" disabled>إيقاف مؤقت</button><button id="ir-retry" class="ir-btn" disabled>إعادة المحاولة للمتعثر</button><button id="ir-clear" class="ir-btn" disabled>مسح الكل</button></div>
<div id="ir-prog" class="ir-prog" hidden><div class="ir-bar"><i id="ir-barfill"></i></div><div id="ir-progtxt" class="ir-hint"></div><div id="ir-progmsg" class="ir-msg"></div></div>
<div id="ir-flist" class="ir-flist"></div></div>
<div class="ir-card" id="ir-c-res" hidden><h3>نتائج قراءة الفواتير</h3>
<div id="ir-stats" class="ir-stats"></div>
<div class="ir-row"><button id="ir-export" class="ir-btn ir-pri">تصدير إلى Excel</button> <button id="ir-tojrn" class="ir-btn">🧾 جهّز قيود للمراجعة (لن يُسجَّل شيء)</button><span class="ir-hint">أربع شيتات: ملخص الفواتير، البنود، الملاحظات، كشف البنك.</span></div>
<nav id="ir-tabs" class="ir-tabs"><button data-t="sum" class="ir-on">ملخص الفواتير</button><button data-t="items">البنود</button><button data-t="issues">الملاحظات والمراجعة</button><button data-t="bank">كشف البنك</button></nav>
<div id="ir-tab-sum" class="ir-tw"></div><div id="ir-tab-items" class="ir-tw" hidden></div><div id="ir-tab-issues" class="ir-tw" hidden></div><div id="ir-tab-bank" class="ir-tw" hidden></div>
<div class="ir-hint">الخانات المظلّلة بالأصفر قراءتها غير مؤكدة. يمكنك تعديل أي خانة في الملخص وتتحدث الفحوصات مباشرة. هذه المرحلة تحليل فقط، لا يتم ترحيل أي شيء.</div></div></div>`;
const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
E.tabs.push(['invread', 'قراءة الفواتير']); E.views.invread = VIEW; E.binds.invread = bind;
if (E.menu && !E.menu.some(m => m[0] === 'invread')) E.menu.push(['invread', '🧾 قراءة الفواتير', '🧾 Invoice reader']);
window.__IR = { S, mkInv, validate, zatca, repairJson, vatOk, run, buildXlsx, exportXlsx, addFiles };
})();
