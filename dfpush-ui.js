/* dfpush-ui.js - Daftra to Daftra transfer inside the tool. Reads the target chart (GET), proposes mapping by rules, creates missing accounts ONLY after typed approval, pushes journals as DRAFTS (draft=1). The API key stays in memory only. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const r2 = v => Math.round(v * 100) / 100;
  const D = { sub: '', key: '', cats: [], accts: [], read: false, msg: '', busy: false, cre: {}, log: [], pick: {}, done: (function () { try { return JSON.parse(localStorage.getItem('rh_dfp_done') || '{}'); } catch (e) { return {}; } })(), tested: false };
  window.__DFT = { list: [] };
  const box = (b, c) => '<div style="margin:8px 0;padding:9px 12px;border-radius:8px;line-height:1.9;font-size:13px;background:' + c + '">' + b + '</div>';
  const base = () => 'https://' + String(D.sub).replace(/^https?:\/\//, '').split('.')[0].replace(/[^a-z0-9-]/gi, '') + '.daftara.com/api2';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function api(method, path, body) {
    const h = { apikey: D.key, Accept: 'application/json' }; if (body) h['Content-Type'] = 'application/json';
    for (let i = 0; i < 4; i++) {
      let r; try { r = await fetch(base() + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' }); } catch (e) { if (i === 3) return { st: 0, js: { raw: String(e.message) } }; await sleep(2000 * (i + 1)); continue; }
      if (r.status === 429 || r.status >= 500) { if (i === 3) return { st: r.status, js: {} }; await sleep(4000 * (i + 1)); continue; }
      if (r.type === 'opaqueredirect') return { st: 302, js: {} };
      let js = {}; try { js = await r.json(); } catch (e) { }
      return { st: r.status, js };
    }
    return { st: 0, js: {} };
  }
  async function readAll(path) { const out = []; let pg = 1; for (;;) { const x = await api('GET', path + (path.indexOf('?') < 0 ? '?' : '&') + 'limit=100&page=' + pg); if (x.st !== 200) return { err: x.st + ' ' + JSON.stringify(x.js).slice(0, 160) }; (x.js.data || []).forEach(i => out.push(i)); const pc = (x.js.pagination && x.js.pagination.page_count) || 1; if (pg >= pc) break; pg++; await sleep(300); } return { out }; }
  async function readChart() {
    D.busy = true; D.msg = T('بقرأ الشجرة (قراءة فقط)...', 'Reading...'); rr();
    const c = await readAll('/journal_cats.json'); if (c.err) { D.busy = false; D.msg = T('فشلت قراءة المجلدات: ' + c.err + ' (401/403 = المفتاح غلط أو من غير صلاحية Manage Journal Accounts)', 'Failed: ' + c.err); rr(); return false; }
    const a = await readAll('/journal_accounts.json'); if (a.err) { D.busy = false; D.msg = T('فشلت قراءة الحسابات: ' + a.err, 'Failed: ' + a.err); rr(); return false; }
    D.cats = c.out.map(i => i.JournalCat || i).map(x => ({ id: x.id, code: String(x.code), name: x.name, parent: x.journal_cat_id }));
    D.accts = a.out.map(i => i.JournalAccount || i).map(x => ({ id: x.id, code: String(x.code), name: x.name, cat: x.journal_cat_id, type: x.type }));
    window.__DFT.list = D.accts.map(x => ({ code: x.code, name: x.name })); D.read = true; window.__MIG.tgt = -3;
    D.busy = false; D.msg = T('اتقرأت الشجرة: ' + D.cats.length + ' مجلد و' + D.accts.length + ' حساب.', 'Read ' + D.cats.length + ' categories, ' + D.accts.length + ' accounts.'); rr(); return true;
  }
  const used = () => { const u = {}; D.cats.forEach(c => { u[c.code] = 1; }); D.accts.forEach(c => { u[c.code] = 1; }); Object.keys(D.cre).forEach(k => { u[D.cre[k].code] = 1; }); return u; };
  const bType = a => { const f = String(a.code).charAt(0); return (f === '1' || /[5-9]/.test(f)) ? 1 : (f === '2' || f === '3' || f === '4') ? 0 : (a.dr >= a.cr ? 1 : 0); };
  function createPlan(B) {
    const u = used(), out = [];
    B.accts.filter(a => a.sel === 'NEW').forEach(a => {
      let code = /^\d+$/.test(String(a.code)) ? String(a.code) : ''; const orig = code;
      if (!code || u[code]) { let n = code ? parseInt(code, 10) : parseInt(String(a.code).replace(/\D/g, '') || '9000', 10); do { n++; } while (u[String(n)] && n < 10 ** 12); code = String(n); }
      u[code] = 1;
      // parent: nearest existing target account or folder by code prefix
      let par = null, best = 0; D.accts.forEach(x => { let k = 0; while (k < x.code.length && k < String(a.code).length && x.code[k] === String(a.code)[k]) k++; if (k > best && k >= 1) { best = k; par = x.cat; } });
      D.cats.forEach(x => { if (String(a.code).indexOf(x.code) === 0 && x.code.length >= best) { best = x.code.length; par = x.id; } });
      const ch = D.pick[a.code]; if (ch) par = +ch;
      out.push({ src: a.code, name: a.name, code, shifted: orig !== code, cat: par, type: bType(a) });
    });
    return out;
  }
  async function createAll(B) {
    const pl = createPlan(B).filter(x => x.cat); let ok = 0, bad = 0; D.busy = true;
    for (const x of pl) {
      if (D.cre[x.src]) continue; D.msg = T('بنشئ ' + x.code + ' ' + x.name + '...', 'Creating...'); rr();
      const r = await api('POST', '/journal_accounts.json', { JournalAccount: { journal_cat_id: x.cat, code: x.code, name: x.name, type: x.type } });
      if (r.st >= 200 && r.st < 300 && r.js && r.js.id) { D.cre[x.src] = { code: x.code, id: r.js.id, name: x.name }; ok++; D.log.push([T('إنشاء حساب', 'create account'), x.src + ' > ' + x.code, 'تم', r.js.id, '']); }
      else { bad++; D.log.push([T('إنشاء حساب', 'create account'), x.src + ' > ' + x.code, 'فشل', '', r.st + ' ' + JSON.stringify(r.js).slice(0, 150)]); }
      await sleep(600);
    }
    D.busy = false; D.msg = T('الإنشاء خلص: نجح ' + ok + '، فشل ' + bad + '. بعيد قراءة الشجرة للتأكد...', 'Done'); rr();
    await readChart(); Object.keys(D.cre).forEach(k => { window.__MIG.ov[k] = D.cre[k].code; }); D.msg += ' ' + T('اتطبّق الربط على الحسابات الجديدة.', ''); rr();
  }
  function entries(P) {
    const idOf = {}; D.accts.forEach(a => { idOf[a.code] = a.id; });
    return P.ready.map(x => { const j = x.p.journal_entry; const ls = j.debit_amounts.map(l => ({ c: l.account_id, d: l.amount, k: 0, ds: l.comment })).concat(j.credit_amounts.map(l => ({ c: l.account_id, d: 0, k: l.amount, ds: l.comment })));
      const miss = ls.filter(l => !idOf[String(l.c)]).map(l => l.c);
      return { ek: x.ek, no: x.no, date: j.date, desc: j.description, lines: ls, miss, body: { Journal: { date: j.date, description: j.description, draft: 1 }, JournalTransaction: ls.map(l => ({ journal_account_id: idOf[String(l.c)], currency_debit: l.d, currency_credit: l.k, description: l.ds || '' })) } }; });
  }
  async function pushOne(e) {
    const r = await api('POST', '/journals.json', e.body);
    if (r.st >= 200 && r.st < 300 && r.js && r.js.id) { D.done[e.ek] = { no: e.no, id: r.js.id }; try { localStorage.setItem('rh_dfp_done', JSON.stringify(D.done)); } catch (x) { } D.log.push([T('قيد (مسودة)', 'journal (draft)'), e.no, 'تم', r.js.id, '']); return true; }
    D.log.push([T('قيد (مسودة)', 'journal (draft)'), e.no, 'فشل', '', r.st + ' ' + JSON.stringify(r.js).slice(0, 200)]); return false;
  }
  async function pushN(P, n) {
    const es = entries(P).filter(e => !D.done[e.ek] && !e.miss.length); const todo = n ? es.slice(0, n) : es; let ok = 0, bad = 0; D.busy = true;
    for (const e of todo) { D.msg = T('بنرفع قيد ' + e.no + ' (' + (ok + bad + 1) + ' من ' + todo.length + ')', 'Pushing'); rr(); if (await pushOne(e)) ok++; else { bad++; if (n === 1 || bad >= 5) break; } await sleep(600); }
    D.busy = false; if (n === 1) D.tested = ok === 1; D.msg = T('خلص: نجح ' + ok + '، فشل ' + bad + '. كلهم مسودات، راجعهم في دفترة قبل الإصدار.', 'Done'); rr();
  }
  const rr = () => { if (window.__render) window.__render(); };
  const csvq = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function dl(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function view() {
    let h = '<div class="card"><h3>' + T('نقل مباشر: دفترة إلى دفترة', 'Direct transfer: Daftra to Daftra') + '</h3>';
    h += box(T('الخطوات: ١) اكتب اسم الشركة الجديدة والمفتاح وافتح «قراءة الشجرة» (قراءة فقط) ← ٢) راجع الربط والحسابات اللي هتتنشأ ← ٣) اكتب «نعم» عشان تنشأ الحسابات الناقصة ← ٤) قيد تجريبي واحد ← ٥) باقي القيود. كل القيود بتتسجل <b>مسودة</b> ومفيش إصدار تلقائي. المفتاح بيفضل في الصفحة بس وبيضيع لما تقفلها.', 'Steps...'), '#eff6ff');
    h += box('<b>' + T('مهم: ', 'Note: ') + '</b>' + T('مفتاح الـ API لازم يكون من الشركة <b>الجديدة</b> وبصلاحية <b>Manage Journal Accounts</b> (علشان يقرأ الحسابات وينشئ الناقص)، وأي مستخدم له صلاحية القيود. لو ظهر 401 أو 403 يبقى المفتاح غلط أو الصلاحية/الباقة ناقصة.', 'Key must be for the NEW company with Manage Journal Accounts.'), '#fff3e0');
    h += '<div class="row" style="gap:8px;align-items:end"><label>' + T('اسم شركة دفترة (اللي قبل .daftara.com)', 'Daftra subdomain') + '<input id="df-sub" dir="ltr" value="' + esc(D.sub) + '" style="min-width:200px"></label><label>' + T('مفتاح API', 'API key') + '<input id="df-key" type="password" autocomplete="off" dir="ltr" value="' + esc(D.key) + '" style="min-width:260px"></label><button class="btn" id="df-read"' + (D.busy ? ' disabled' : '') + '>' + T('١. قراءة شجرة الهدف (قراءة فقط)', '1. Read target chart') + '</button></div>';
    if (D.msg) h += box(esc(D.msg), '#f1f5f9');
    const B = window.__MIGB && window.__MIGB(), P = window.__QPLAN && window.__QPLAN();
    if (!B) return h + box(T('حمّل ملف القيود (دفتر اليومية) من الشركة القديمة الأول.', 'Load the journal file first.'), '#fee2e2') + '</div>';
    if (!D.read) return h + box(T('بعد قراءة الشجرة هتظهر مراجعة الربط.', 'After reading the chart the mapping review appears.'), '#f1f5f9') + '</div>';
    const link = B.accts.filter(a => a.sel !== 'NEW' && a.sel !== 'SKIP'), nw = B.accts.filter(a => a.sel === 'NEW');
    h += '<div style="font-size:13px;line-height:1.9">' + T('حسابات المصدر: ', 'Source accounts: ') + '<b>' + B.accts.length + '</b> | ' + T('اتربطت بحساب موجود: ', 'mapped: ') + '<b style="color:#15803d">' + link.length + '</b> | ' + T('محتاجة إنشاء: ', 'to create: ') + '<b style="color:#b45309">' + nw.length + '</b> | ' + T('اتنشأت: ', 'created: ') + '<b>' + Object.keys(D.cre).length + '</b></div>';
    h += box(T('الربط بيتم بالقواعد (نفس الاسم أو تشابه عالي). عشان تعدّل ربط أي حساب أو تستعين بالذكاء الاصطناعي (أسماء فقط، من غير أرقام)، افتح تبويب «ترحيل بين البرامج» ثم «إرسال القيود» ← قسم الاختياري ← اقتراح الذكاء. الدليل الهدف بقى هو الشجرة اللي اتقرأت من دفترة.', 'Rules map by name; edit in the migration tab.'), '#f8fafc');
    if (link.some(a => a.conf === 'mid')) h += '<details><summary style="cursor:pointer">' + T('ربط بتشابه فقط، راجعه (' + link.filter(a => a.conf === 'mid').length + ')', 'Similar-name matches') + '</summary><div style="max-height:220px;overflow:auto;font-size:12px">' + link.filter(a => a.conf === 'mid').map(a => esc(a.code + ' ' + a.name) + ' ← ' + esc(a.sel) + ' (' + esc(a.why) + ')').join('<br>') + '</div></details>';
    const pl = createPlan(B);
    if (pl.length) {
      h += '<h4>' + T('٢. حسابات هتتنشأ في الشركة الجديدة (' + pl.length + ')', '2. Accounts to create') + '</h4><div style="max-height:300px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th>' + T('حساب المصدر', 'Source') + '</th><th>' + T('الكود الجديد', 'New code') + '</th><th>' + T('المجلد الأب', 'Parent folder') + '</th><th>' + T('النوع', 'Type') + '</th></tr>' + pl.map(x => '<tr><td>' + esc(x.src + ' ' + x.name) + '</td><td dir="ltr">' + esc(x.code) + (x.shifted ? ' <small>(الكود الأصلي مستخدم)</small>' : '') + '</td><td><select data-dfp="' + esc(x.src) + '"><option value="">' + T('— اختار —', '— pick —') + '</option>' + D.cats.map(c => '<option value="' + c.id + '"' + (+x.cat === +c.id ? ' selected' : '') + '>' + esc(c.code + ' ' + c.name) + '</option>').join('') + '</select></td><td>' + (x.type ? T('مدين', 'Debit') : T('دائن', 'Credit')) + '</td></tr>').join('') + '</table></div>';
      const np = pl.filter(x => !x.cat).length; if (np) h += box(T(np + ' حساب من غير مجلد أب: اختار مجلد ليهم، وإلا مش هيتنشئوا.', 'Pick a parent'), '#fee2e2');
      h += '<div class="row" style="gap:8px;margin-top:6px"><input id="df-yes" placeholder="' + T('اكتب: نعم', 'type: yes') + '" style="width:110px"><button class="btn" id="df-create" style="background:#b45309;color:#fff"' + (D.busy ? ' disabled' : '') + '>' + T('٣. إنشاء الحسابات الناقصة في دفترة', '3. Create accounts') + '</button></div>';
    } else h += box(T('مفيش حسابات ناقصة.', 'Nothing to create.'), '#ecfdf5');
    if (P) {
      const es = entries(P), left = es.filter(e => !D.done[e.ek]), miss = es.filter(e => e.miss.length);
      h += '<h4>' + T('٤. رفع القيود كمسودات', '4. Push journals as drafts') + '</h4><div style="font-size:13px;line-height:1.9">' + T('قيود جاهزة: ', 'ready: ') + '<b>' + es.length + '</b> | ' + T('اترفعت: ', 'pushed: ') + '<b style="color:#15803d">' + es.length - left.length + '</b> | ' + T('متبقي: ', 'left: ') + '<b>' + left.length + '</b> | ' + T('ناقصها حساب في دفترة: ', 'missing account: ') + '<b style="color:#be123c">' + miss.length + '</b> | ' + T('قيود مستبعدة (غير متوازنة): ', 'excluded: ') + '<b>' + P.blocked.length + '</b></div>';
      h += '<div class="row" style="gap:8px;margin-top:6px"><button class="btn" id="df-one"' + (D.busy || !left.length ? ' disabled' : '') + '>' + T('قيد تجريبي واحد (مسودة)', 'Push ONE test draft') + '</button><input id="df-yes2" placeholder="' + T('اكتب: نعم', 'type: yes') + '" style="width:110px"><button class="btn" id="df-all" style="background:#0b6e4f;color:#fff"' + (D.busy || !D.tested && !Object.keys(D.done).length ? ' disabled' : '') + '>' + T('رفع كل المتبقي (' + left.length + ')', 'Push all remaining') + '</button></div>';
      if (!D.tested && !Object.keys(D.done).length) h += '<div style="font-size:12px;color:#92400e">' + T('زر «رفع الكل» مقفول لحد ما قيد تجريبي ينجح وتراجعه في دفترة.', 'Locked until the test entry succeeds.') + '</div>';
    }
    if (D.log.length) { h += '<h4>' + T('سجل العمليات', 'Log') + '</h4><div style="max-height:220px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">' + D.log.slice(-60).map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td style="color:' + (r[2] === 'تم' ? '#15803d' : '#be123c') + '">' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td><td>' + esc(r[4]) + '</td></tr>').join('') + '</table></div>'; }
    h += '<div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="df-log">' + T('تنزيل سجل النتائج (CSV)', 'Download results') + '</button><button class="btn" id="df-state">' + T('تنزيل ملف الحالة (للاستئناف)', 'Download state file') + '</button></div>';
    return h + '</div>';
  }
  function bind() {
    const $ = id => document.getElementById(id);
    if ($('df-sub')) $('df-sub').onchange = e => { D.sub = e.target.value.trim(); };
    if ($('df-key')) $('df-key').onchange = e => { D.key = e.target.value.trim(); };
    if ($('df-read')) $('df-read').onclick = () => { D.sub = $('df-sub').value.trim(); D.key = $('df-key').value.trim(); if (!D.sub || !D.key) { D.msg = T('اكتب اسم الشركة والمفتاح.', 'Enter both.'); rr(); return; } readChart(); };
    document.querySelectorAll('[data-dfp]').forEach(s => s.onchange = () => { D.pick[s.dataset.dfp] = s.value; rr(); });
    if ($('df-create')) $('df-create').onclick = () => { const B = window.__MIGB(); if (!$('df-yes') || $('df-yes').value.trim() !== 'نعم') { D.msg = T('اكتب كلمة «نعم» الأول عشان توافق على إنشاء الحسابات.', 'Type yes.'); rr(); return; } createAll(B); };
    if ($('df-one')) $('df-one').onclick = () => { const P = window.__QPLAN(); if (P) pushN(P, 1); };
    if ($('df-all')) $('df-all').onclick = () => { if (!$('df-yes2') || $('df-yes2').value.trim() !== 'نعم') { D.msg = T('اكتب «نعم» للموافقة على رفع الباقي كمسودات.', 'Type yes.'); rr(); return; } const P = window.__QPLAN(); if (P) pushN(P, 0); };
    if ($('df-log')) $('df-log').onclick = () => dl('transfer-results.csv', [['العملية', 'البند', 'الحالة', 'رقم في دفترة', 'ملاحظة']].concat(D.log).map(r => r.map(csvq).join(',')).join('\r\n'), 'text/csv');
    if ($('df-state')) $('df-state').onclick = () => dl('transfer-state.json', JSON.stringify({ done: D.done, created: D.cre }, null, 1), 'application/json');
  }
  window.__DFP = D;
  E.tabs.push(['dfp', '🚀 نقل مباشر إلى دفترة']); E.views.dfp = view; E.binds.dfp = bind;
})();
