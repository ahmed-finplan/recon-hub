/* ai-ui.js - AI assistant chat: typed commands -> structured command -> preview -> (write) confirm. Keys stay in this browser. */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), $ = id => document.getElementById(id);
  const co = () => window.__RHCO && window.__RHCO.conn ? window.__RHCO.conn() : null;
  const GK = 'rh_gem_v1'; const cid = () => (co() || { id: '_none' }).id;
  let gs = {}; try { gs = JSON.parse(sessionStorage.getItem(GK) || '{}'); } catch (e) { }
  let gl = {}; try { gl = JSON.parse(localStorage.getItem(GK) || '{}'); } catch (e) { }
  const gkey = () => gs[cid()] || gl[cid()] || '';
  const setKey = (k, rem) => { gs[cid()] = k; try { sessionStorage.setItem(GK, JSON.stringify(gs)); } catch (e) { } if (rem) gl[cid()] = k; else delete gl[cid()]; try { localStorage.setItem(GK, JSON.stringify(gl)); } catch (e) { } };
  const LOG = []; let pending = null, busy = false;
  const live = () => { const c = co(); return !!(c && c.activated && c.key && c.sub); };
  const say = (who, html) => { LOG.push({ who, html }); window.__render(); setTimeout(() => { const b = $('ai-log'); if (b) b.scrollTop = b.scrollHeight; }, 0); };

  // ---- command understanding: Gemini (free tier) when a key exists, otherwise simple built-in rules
  const SYS = 'You turn a user request about an accounting system into ONE JSON command. Reply with JSON only. Schemas: {"action":"get_statement","kind":"customer|supplier","name":"..."} | {"action":"add_supplier","business_name":"...","email":"","phone":""} | {"action":"add_invoice","customer":"...","date":"YYYY-MM-DD","items":[{"description":"...","qty":1,"unit_price":0}],"vat_percent":15} | {"action":"unknown","reason":"..."}. Never invent amounts, names or dates that the user did not say; leave them empty instead. Arabic and English input are both allowed.';
  async function gemini(text) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gkey() }, body: JSON.stringify({ systemInstruction: { parts: [{ text: SYS }] }, contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
    if (!r.ok) throw new Error('Gemini ' + r.status);
    const j = await r.json(); const t = j.candidates && j.candidates[0] && j.candidates[0].content.parts.map(p => p.text).join(''); return JSON.parse(t);
  }
  function rules(text) {
    const t = text.trim(); let m;
    if ((m = t.match(/(?:كشف(?: حساب)?|statement(?: of| for)?)\s+(?:(?:العميل|عميل|customer|client)\s+)?(?:(?:المورد|مورد|supplier|vendor)\s+)?(.+)/i))) { const sup = /مورد|المورد|supplier|vendor/i.test(t); return { action: 'get_statement', kind: sup ? 'supplier' : 'customer', name: m[1].trim() }; }
    if ((m = t.match(/(?:add|create|new)\s+(?:a\s+)?supplier\s+(.+)|(?:أضف|اضف|إضافة|سجل)\s+مورد(?:ا)?\s+(.+)/i))) return { action: 'add_supplier', business_name: (m[1] || m[2]).trim(), email: '', phone: '' };
    if (/invoice|فاتورة/i.test(t)) return { action: 'unknown', reason: 'invoice needs the Gemini key to read the details' };
    return { action: 'unknown', reason: 'not understood' };
  }
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

  function statement(cmd) {
    const J = window.__JST, S = window.__STMTST; if (!J || !S) return say('bot', T('وحدة الكشوف غير جاهزة.', 'Statements module is not ready.'));
    const old = S.kind; S.kind = cmd.kind === 'supplier' ? 'sup' : 'cust'; let B; try { B = J.build(); } finally { S.kind = old; }
    if (!B) return say('bot', T('لا توجد قيود محمّلة. ارفع ملف القيود أو اسحبه من Daftra أولًا.', 'No journal entries loaded. Upload the entries file or pull it from Daftra first.'));
    const q = norm(cmd.name), hits = B.rows.filter(r => norm(r.key).includes(q));
    if (!q || !hits.length) return say('bot', T('لم أجد "' + esc(cmd.name) + '" بين ' + (cmd.kind === 'supplier' ? 'الموردين.' : 'العملاء.'), 'No match for "' + esc(cmd.name) + '" among ' + (cmd.kind === 'supplier' ? 'suppliers.' : 'customers.')));
    if (hits.length > 1) return say('bot', T('أكثر من نتيجة، اكتب الاسم أدق: ', 'More than one match, be more specific: ') + hits.slice(0, 6).map(h => esc(h.key)).join(' | '));
    const r = hits[0], f = H().fmt;
    const rows = r.lines.slice(-15).map(l => '<tr><td>' + esc(l.date) + '</td><td>' + esc(l.no) + '</td><td>' + esc(l.ds) + '</td><td>' + f(l.dr) + '</td><td>' + f(l.cr) + '</td></tr>').join('');
    say('bot', '<b>' + esc(r.key) + '</b><br>' + T('رصيد أول المدة', 'Opening') + ': ' + f(r.open) + ' · ' + T('مدين', 'Debit') + ': ' + f(r.dr) + ' · ' + T('دائن', 'Credit') + ': ' + f(r.cr) + ' · <b>' + T('الرصيد', 'Closing') + ': ' + f(r.close) + '</b><div style="overflow:auto;max-height:240px"><table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th></tr>' + rows + '</table></div><small>' + T('آخر 15 حركة. الكشف الكامل في تبويب الكشوف.', 'Last 15 lines. The full statement is on the Statements tab.') + '</small>');
  }
  function preview(cmd) {
    if (cmd.action === 'add_supplier') {
      if (!cmd.business_name) return say('bot', T('ما اسم المورد؟', 'What is the supplier name?'));
      pending = { cmd, body: { Supplier: { business_name: cmd.business_name, is_offline: cmd.email ? 0 : 1, email: cmd.email || undefined, mobile: cmd.phone || undefined } }, path: '/suppliers.json' };
    } else {
      const items = (cmd.items || []).filter(i => i && i.description); if (!cmd.customer || !items.length || items.some(i => !(+i.unit_price > 0))) return say('bot', T('ينقص بيانات الفاتورة (العميل أو البنود أو الأسعار). اكتبها كاملة ولن أخمّن أرقامًا.', 'The invoice is missing details (customer, items or prices). Please give them in full; I will not guess numbers.'));
      pending = { cmd, body: { Invoice: { client_name: cmd.customer, date: cmd.date || undefined }, InvoiceItem: items.map(i => ({ item: i.description, quantity: +i.qty || 1, unit_price: +i.unit_price, tax1: +cmd.vat_percent || 0 })) }, path: '/invoices.json', noSend: true };
    }
    say('bot', '<b>' + T('معاينة قبل الإرسال (لن يُرسل شيء قبل تأكيدك)', 'Preview before sending (nothing is sent until you confirm)') + '</b><pre style="white-space:pre-wrap;direction:ltr;text-align:left">' + esc(JSON.stringify(pending.body, null, 2)) + '</pre>' +
      (pending.noSend ? '<div class="warn">' + T('إرسال الفواتير غير مفعّل بعد: أسماء حقول الفاتورة لم تُختبر على حساب Daftra تجريبي. هذه معاينة فقط.', 'Sending invoices is not enabled yet: the invoice field names are not tested on a Daftra test account. Preview only.') + '</div>' :
        '<div>' + (live() ? T('وضع حقيقي: سيُرسل إلى Daftra الشركة المفعّلة.', 'LIVE: will be sent to the activated company on Daftra.') : T('وضع تجريبي: لن يُرسل إلى Daftra (الشركة غير مفعّلة).', 'SAMPLE mode: will NOT be sent to Daftra (company not activated).')) + '</div><button class="btn" id="ai-ok">' + T('تأكيد وإرسال', 'Confirm and send') + '</button> ') + '<button id="ai-no">' + T('إلغاء', 'Cancel') + '</button>');
  }
  async function confirmSend() {
    const p = pending; pending = null; if (!p || p.noSend) return;
    if (!live()) return say('bot', T('تمت المحاكاة فقط (وضع تجريبي). لم يتغير شيء في Daftra.', 'Simulated only (sample mode). Nothing changed in Daftra.'));
    const c = co(); try {
      const r = await fetch('https://' + c.sub + '.' + c.host + '/api2' + p.path, { method: 'POST', headers: { apikey: c.key, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(p.body) });
      const t = await r.text(); say('bot', (r.ok ? '✅ ' : '❌ ') + 'Daftra ' + r.status + '<pre style="white-space:pre-wrap;direction:ltr;text-align:left">' + esc(t.slice(0, 600)) + '</pre>');
    } catch (e) { say('bot', '❌ ' + T('فشل الاتصال بـ Daftra: ', 'Could not reach Daftra: ') + esc(e.message)); }
  }
  async function run(text) {
    if (busy) return; busy = true; pending = null; say('me', esc(text));
    let cmd; try { cmd = gkey() ? await gemini(text) : rules(text); } catch (e) { say('bot', T('تعذر استخدام Gemini (' + esc(e.message) + '). جرّبت القواعد البسيطة.', 'Gemini failed (' + esc(e.message) + '). Using simple rules.')); cmd = rules(text); }
    busy = false;
    if (cmd.action === 'get_statement') statement(cmd); else if (cmd.action === 'add_supplier' || cmd.action === 'add_invoice') preview(cmd);
    else say('bot', T('لم أفهم الطلب. جرّب: "كشف حساب العميل ..." أو "أضف مورد ...".', 'I did not get that. Try: "statement of customer ..." or "add supplier ...".'));
  }
  function view() {
    const c = co(), mode = live() ? '<span style="color:#b91c1c">' + T('🔴 حقيقي: الكتابة تذهب إلى Daftra بعد تأكيدك', 'LIVE: writes go to Daftra after your confirmation') + '</span>' : '<span style="color:#475569">' + T('⚪ وضع تجريبي: لا شيء يُرسل إلى Daftra', 'SAMPLE mode: nothing is sent to Daftra') + '</span>';
    return '<div class="card"><h3>' + T('المساعد الذكي (Gemini المجاني)', 'AI assistant (free Gemini)') + '</h3><p class="muted">' + T('اكتب أمرًا بالعربي أو الإنجليزي: "كشف حساب العميل ...", "أضف مورد ...", أو فاتورة بتفاصيلها. القراءة تتم مباشرة، وكل كتابة تظهر لك معاينة وتنتظر تأكيدك. المفاتيح تبقى في متصفحك فقط. بدون مفتاح Gemini تعمل أوامر بسيطة فقط. تنبيه: مع مفتاح Gemini المجاني يُرسل النص الذي تكتبه إلى Google، فلا تكتب بيانات عملاء حقيقية دون موافقتك.', 'Type a command in Arabic or English: "statement of customer ...", "add supplier ...", or an invoice with its details. Reads run directly; every write shows a preview and waits for your confirmation. Keys stay in this browser only. Without a Gemini key only simple commands work. Note: with the free Gemini key the text you type is sent to Google, so do not type real client data unless you accept that.') + '</p><div>' + mode + (c ? ' · ' + esc(c.name || '') : '') + '</div>' +
      '<div style="margin:8px 0"><label>Gemini API key <input id="ai-key" type="password" autocomplete="off" value="' + esc(gkey()) + '" style="min-width:260px"></label> <label><input type="checkbox" id="ai-rem"' + (gl[cid()] ? ' checked' : '') + '> ' + T('تذكّر على هذا الجهاز', 'Remember on this device') + '</label> <button id="ai-save">' + T('حفظ', 'Save') + '</button></div>' +
      '<div id="ai-log" style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;max-height:420px;min-height:120px;overflow:auto;background:#fff">' + (LOG.length ? LOG.map(m => '<div style="margin:6px 0;' + (m.who === 'me' ? 'background:#eef2ff;' : 'background:#f8fafc;') + 'padding:6px 8px;border-radius:6px">' + m.html + '</div>').join('') : '<small>' + T('لا رسائل بعد.', 'No messages yet.') + '</small>') + '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px"><input id="ai-in" style="flex:1" placeholder="' + T('اكتب أمرك هنا...', 'Type your command here...') + '"><button class="btn" id="ai-send">' + T('إرسال', 'Send') + '</button></div></div>';
  }
  function bind() {
    const go = () => { const v = $('ai-in').value.trim(); if (v) run(v); };
    if ($('ai-send')) $('ai-send').onclick = go; if ($('ai-in')) $('ai-in').onkeydown = e => { if (e.key === 'Enter') go(); };
    if ($('ai-save')) $('ai-save').onclick = () => { setKey($('ai-key').value.trim(), $('ai-rem').checked); H().toast(T('تم الحفظ', 'Saved')); };
    if ($('ai-ok')) $('ai-ok').onclick = confirmSend; if ($('ai-no')) $('ai-no').onclick = () => { pending = null; say('bot', T('أُلغي. لم يُرسل شيء.', 'Cancelled. Nothing was sent.')); };
  }
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['ai', T('🤖 المساعد الذكي', '🤖 AI assistant')]); E.views.ai = view; E.binds.ai = bind;
  if (E.menu) E.menu.push(['ai', '🤖 المساعد الذكي', '🤖 AI assistant']);
})();
