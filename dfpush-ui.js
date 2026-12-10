/* dfpush-ui.js - Daftra to Daftra transfer inside the tool. Reads the target chart (GET), proposes mapping by rules, creates missing accounts ONLY after typed approval, pushes journals as DRAFTS (draft=1). The API key stays in memory only. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const r2 = v => Math.round(v * 100) / 100;
  const D = { sub: '', key: '', ssub: '', skey: '', src: null, ai: false, aiMsg: '', sug: {}, cats: [], accts: [], read: false, msg: '', busy: false, cre: {}, log: [], pick: {}, done: {}, incAuto: false, skipList: [], readPK: '', testPK: '' };
  window.__DFT = { list: [] };
  try { localStorage.removeItem('rh_dfp_done'); } catch (e) { }
  const nsub = s => String(s || '').replace(/^https?:\/\//, '').split('.')[0].toLowerCase().replace(/[^a-z0-9-]/g, '');
  const PK = () => ((D.ssub && D.skey) ? nsub(D.ssub) : 'files:' + ((window.__H.S.ds || []).map(d => d.name).join(',') || 'none')) + '>' + nsub(D.sub);
  const loadDone = () => { try { return JSON.parse(localStorage.getItem('rh_dfp2:' + PK()) || '{}'); } catch (e) { return {}; } };
  const saveDone = () => { try { localStorage.setItem('rh_dfp2:' + PK(), JSON.stringify(D.done)); } catch (e) { } };
  const box = (b, c) => '<div style="margin:8px 0;padding:9px 12px;border-radius:8px;line-height:1.9;font-size:13px;background:' + c + '">' + b + '</div>';
  const baseOf = sub => 'https://' + String(sub).replace(/^https?:\/\//, '').split('.')[0].replace(/[^a-z0-9-]/gi, '') + '.daftara.com/api2';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function api(method, path, body, co) {
    // reads retry; WRITES NEVER retry blindly: a lost answer is reported as ambiguous (amb) and the caller must reconcile against the target
    co = co || { sub: D.sub, key: D.key }; const h = { apikey: co.key, Accept: 'application/json' }; if (body) h['Content-Type'] = 'application/json'; const isW = method !== 'GET';
    for (let i = 0; i < (isW ? 1 : 4); i++) {
      let r; const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 60000);
      try { r = await fetch(baseOf(co.sub) + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, redirect: 'manual', signal: ac.signal }); } catch (e) { clearTimeout(tm); if (isW || i === 3) return { st: 0, js: { raw: String(e.message) }, amb: isW }; await sleep(2000 * (i + 1)); continue; }
      clearTimeout(tm);
      if (r.status === 429 || r.status >= 500) { if (isW) return { st: r.status, js: {}, amb: true, rl: r.status === 429 }; if (i === 3) return { st: r.status, js: {} }; await sleep(4000 * (i + 1)); continue; }
      if (r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400)) return { st: 302, js: {} };
      let js = null; try { js = await r.json(); } catch (e) { js = null; }
      if (isW && js === null) return { st: r.status, js: {}, amb: true };
      return { st: r.status, js: js || {} };
    }
    return { st: 0, js: {}, amb: isW };
  }
  async function readAll(path, co, prog) { const out = []; let pg = 1; for (;;) { const x = await api('GET', path + (path.indexOf('?') < 0 ? '?' : '&') + 'limit=100&page=' + pg, null, co); if (x.st !== 200) return { err: x.st + ' ' + JSON.stringify(x.js).slice(0, 160) }; (x.js.data || []).forEach(i => out.push(i)); const pc = (x.js.pagination && x.js.pagination.page_count) || 1; if (prog) prog(pg, pc); if (pg >= pc) break; pg++; await sleep(300); } return { out }; }
  async function readChart() {
    D.busy = true; D.msg = T('بقرأ الشجرة (قراءة فقط)...', 'Reading...'); rr();
    const c = await readAll('/journal_cats.json'); if (c.err) { D.busy = false; D.msg = T('فشلت قراءة المجلدات: ' + c.err + ' (401/403 = المفتاح غلط أو من غير صلاحية Manage Journal Accounts)', 'Failed: ' + c.err); rr(); return false; }
    const a = await readAll('/journal_accounts.json'); if (a.err) { D.busy = false; D.msg = T('فشلت قراءة الحسابات: ' + a.err, 'Failed: ' + a.err); rr(); return false; }
    D.cats = c.out.map(i => i.JournalCat || i).map(x => ({ id: x.id, code: String(x.code), name: x.name, parent: x.journal_cat_id }));
    D.accts = a.out.map(i => i.JournalAccount || i).map(x => ({ id: x.id, code: String(x.code), name: x.name, cat: x.journal_cat_id, type: x.type }));
    window.__DFT.list = D.accts.map(x => ({ code: x.code, name: x.name })); D.read = true; D.readPK = PK(); window.__MIG.tgt = -3;
    D.busy = false; D.msg = T('اتقرأت الشجرة: ' + D.cats.length + ' مجلد و' + D.accts.length + ' حساب.', 'Read ' + D.cats.length + ' categories, ' + D.accts.length + ' accounts.'); rr(); return true;
  }

  const SRCH = ['التاريخ', 'رقم القيد', 'بيان القيد', 'معرف الحساب', 'الحساب', 'كود الحساب', 'مدين', 'دائن', 'بيان السطر', 'مركز التكلفة', 'نسبة مركز التكلفة', 'نوع المصدر', 'رقم المصدر'];
  async function readSource() {
    const co = { sub: D.ssub, key: D.skey }; D.msg = T('بقرأ حسابات الشركة القديمة...', 'Reading source...'); rr();
    const a = await readAll('/journal_accounts.json', co); if (a.err) return T('الشركة القديمة: فشلت قراءة الحسابات (' + a.err + ')', 'Source accounts failed');
    const am = {}; a.out.map(i => i.JournalAccount || i).forEach(x => { am[x.id] = { code: String(x.code), name: x.name }; });
    const j = await readAll('/journals.json?sort=date&direction=asc', co, (p, c) => { D.msg = T('بقرأ قيود الشركة القديمة... صفحة ' + p + ' من ' + c, 'Reading journals'); rr(); }); if (j.err) return T('الشركة القديمة: فشلت قراءة القيود (' + j.err + ')', 'Source journals failed');
    window.__DFSRC = false; D.skipList = []; const rows = [], seen = {}; let nd = 0, nj = 0, na = 0, nbad = 0;
    j.out.map(i => i.Journal || i).forEach(x => {
      if (+x.draft === 1) { nd++; D.skipList.push([x.number || x.id, String(x.date).slice(0, 10), x.description || '', 'مسودة في الشركة القديمة']); return; } if (+x.is_automatic === 1 && !D.incAuto) { na++; D.skipList.push([x.number || x.id, String(x.date).slice(0, 10), x.description || '', 'قيد تلقائي من فاتورة أو دفعة']); return; } const lines = x.JournalTransaction || []; if (!lines.length) return;
      let no = String(x.number || x.id); if (seen[no]) no = no + '-' + x.id; seen[no] = 1; nj++;
      lines.forEach(l => { const ac = am[l.journal_account_id]; if (!ac) { nbad++; return; } rows.push([String(x.date).slice(0, 10), no, x.description || '', String(l.journal_account_id), ac.name, ac.code, String(+l.debit || 0), String(+l.credit || 0), l.description || '', '', '', '', String(x.id)]); });
    });
    const S = window.__H.S; S.ds = (S.ds || []).filter(d => d.name !== 'daftra-api-journals'); S.ds.push({ name: 'daftra-api-journals', headers: SRCH, rows });
    D.src = { acc: Object.keys(am).length, nj, nd, na, nbad, lines: rows.length }; window.__DFSRC = true; return '';
  }
  function parseJ(t) { const m = String(t || '').match(/\[[\s\S]*\]/); if (!m) return null; try { const a = JSON.parse(m[0]); return Array.isArray(a) ? a : null; } catch (e) { return null; } }
  async function runAI(B) {
    const X = window.__QAIX; if (!X || !X.gk()) { D.aiMsg = T('الصق مفتاح Gemini في شريط 🔑 فوق الأول.', 'Enter the Gemini key first.'); rr(); return; }
    const nw = B.accts.filter(a => a.sel === 'NEW'); if (!nw.length) { D.aiMsg = T('مفيش حسابات محتاجة اقتراح.', 'Nothing to suggest.'); rr(); return; }
    D.busy = true; D.aiMsg = T('الذكاء بيقرأ الأسماء...', 'Running...'); rr();
    try {
      const model = await X.model(); if (!model) throw new Error('no model');
      const tg = D.accts.map(t => t.code + ' | ' + t.name).join('\n'), fl = D.cats.map(c => c.code + ' | ' + c.name).join('\n'), sug = {};
      for (let i = 0; i < nw.length; i += 40) {
        const part = nw.slice(i, i + 40), src = part.map(a => a.code + ' | ' + a.name + ' | ' + a.cls).join('\n');
        const txt = 'You are an accountant. For each SOURCE account decide: (1) "to": the code of an equivalent existing TARGET account (same meaning; Arabic/English variants allowed) or null; (2) if null, "parent": the code of the best TARGET FOLDER to create it under, or null. Use only codes that appear in the lists. Answer JSON only: [{"from":"<source code>","to":"<code or null>","parent":"<folder code or null>"}]\n\nSOURCE (code | name | class):\n' + src + '\n\nTARGET ACCOUNTS (code | name):\n' + tg + '\n\nTARGET FOLDERS (code | name):\n' + fl;
        const r = await fetch(X.GB + '/models/' + model + ':generateContent', { method: 'POST', headers: { 'x-goog-api-key': X.gk(), 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: txt }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }) });
        if (!r.ok) throw new Error('HTTP ' + r.status + (r.status === 429 ? ' (حد الاستخدام المجاني، جرّب بعد دقيقة)' : ''));
        const jj = await r.json(), tx = (((jj.candidates || [])[0] || {}).content || {}).parts, arr = parseJ((tx || []).map(p => p.text || '').join('')); if (!arr) throw new Error('رد غير مقروء');
        arr.forEach(o => { if (o && o.from != null) sug[String(o.from)] = { to: o.to == null ? null : String(o.to), parent: o.parent == null ? null : String(o.parent) }; });
        if (i + 40 < nw.length) await sleep(4500);
      }
      // local validation: AI is untrusted
      const tcode = {}; D.accts.forEach(t => { tcode[t.code] = t; }); const fcode = {}; D.cats.forEach(c => { fcode[c.code] = c; }); let rej = 0; const ok = {};
      nw.forEach(a => { const o = sug[a.code]; if (!o) return; const exp = bType(a);
        if (o.to) { const t = tcode[o.to]; if (t && (t.type === undefined || t.type === null || +t.type === exp)) ok[a.code] = { to: o.to, name: t.name }; else rej++; }
        else if (o.parent) { const f = fcode[o.parent]; if (f) ok[a.code] = { parent: f.id, pname: f.code + ' ' + f.name }; else rej++; } });
      D.sug = ok; D.aiMsg = T('الذكاء (' + model + ') قدّم ' + Object.keys(ok).length + ' اقتراح صالح' + (rej ? ' ورفضت الأداة ' + rej + ' اقتراح (كود مش موجود أو نوع مدين/دائن مختلف)' : '') + '. راجعهم قبل القبول.', 'AI done');
    } catch (e) { D.aiMsg = T('فشل الذكاء: ' + e.message, 'AI failed: ' + e.message); }
    D.busy = false; rr();
  }
  const used = () => { const u = {}; D.cats.forEach(c => { u[c.code] = 1; }); D.accts.forEach(c => { u[c.code] = 1; }); Object.keys(D.cre).forEach(k => { u[D.cre[k].code] = 1; }); return u; };
  const bType = a => { const nm = String(a.name || ''); if (/مردودات المشتريات|مردود مشتريات|خصم مكتسب|خصومات مكتسبة|purchase return|discount received|مجمع|accumulated/i.test(nm)) return 0; if (/مردودات المبيعات|مردود مبيعات|خصم مسموح|خصومات مسموح|sales return|discount allowed/i.test(nm)) return 1; const f = String(a.code).charAt(0); return (f === '1' || /[5-9]/.test(f)) ? 1 : (f === '2' || f === '3' || f === '4') ? 0 : (a.dr >= a.cr ? 1 : 0); };
  const NAT = [['accdep', /مجمع|اهلاك|إهلاك|استهلاك|accumulated|depreciation/i], ['fixed', /اثاث|أثاث|معدات|اجهزة|أجهزة|سيارات|مركبات|مباني|مبانى|عقار|اراضي|أراضي|كمبيوتر|حاسب|ثلاج|تلفزيون|تكييف|furniture|equipment|vehicle|building|computer|fixed asset|اصول ثابتة|أصول ثابتة|laptop|fridge|refrigerator|\bTV\b/i], ['cash', /نقد|بنك|صندوق|خزينة|bank|cash/i], ['recv', /عملاء|مدينون|ذمم مدينة|receivable|customers/i], ['pay', /موردين|دائنون|ذمم دائنة|payable|suppliers|مستحق|مستحقات|accrued/i], ['vat', /ضريب|vat|tax/i], ['equity', /رأس المال|راس المال|جاري الشركاء|الشركاء|equity|capital|أرباح محتجزة/i], ['rev', /ايراد|إيراد|مبيعات|revenue|sales|income/i], ['exp', /مصروف|مصاريف|تكلفة|expense|cost/i], ['inv', /مخزون|inventory|stock/i]];
  const natOf = nm => { const t = String(nm || ''); if (/مستحق|accrued/i.test(t) && /ايراد|إيراد|revenue|income/i.test(t)) return 'recv'; for (const x of NAT) if (x[1].test(t)) return x[0]; return ''; };
  function createPlan(B) {
    const u = used(), out = [];
    B.accts.filter(a => a.sel === 'NEW').forEach(a => {
      let code = /^\d+$/.test(String(a.code)) ? String(a.code) : ''; const orig = code;
      if (!code || u[code]) { let n = code ? parseInt(code, 10) : parseInt(String(a.code).replace(/\D/g, '') || '9000', 10); do { n++; } while (u[String(n)] && n < 10 ** 12); code = String(n); }
      u[code] = 1;
      // parent folder by NATURE (name/type), code prefix only breaks ties; never an accumulated-depreciation folder for a normal asset
      const an = natOf(a.name), cn = id => { const c = D.cats.find(z => z.id === id); return c ? natOf(c.name) : ''; };
      const okF = (fid, fname) => { const fn = fname !== undefined ? natOf(fname) : cn(fid); if (an === 'accdep') return fn === 'accdep'; if (fn === 'accdep') return false; if (an && fn && an !== fn) return false; return true; };
      let par = null, best = 0;
      D.accts.forEach(x => { if (!okF(x.cat)) return; let k = 0; while (k < x.code.length && k < String(a.code).length && x.code[k] === String(a.code)[k]) k++; if (k > best && k >= 1) { best = k; par = x.cat; } });
      D.cats.forEach(x => { if (!okF(x.id, x.name)) return; if (String(a.code).indexOf(x.code) === 0 && x.code.length >= best) { best = x.code.length; par = x.id; } });
      if (par && an !== 'accdep' && !an && cn(par) === '' && false) par = par;
      const ch = D.pick[a.code]; if (ch) par = +ch;
      out.push({ src: a.code, name: a.name, code, shifted: orig !== code, cat: par, type: bType(a) });
    });
    return out;
  }
  const RLW = () => (window.__RLWAIT != null ? window.__RLWAIT : 65000);
  const nrm = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  const wkey = (date, desc, td) => String(date).slice(0, 10) + '|' + nrm(desc) + '|' + r2(td).toFixed(2);
  const lkey = ls => ls.map(l => String(l.a) + ':' + r2(+l.d || 0).toFixed(2) + ':' + r2(+l.k || 0).toFixed(2)).sort().join(';');
  const fkey = (date, desc, ls) => wkey(date, desc, ls.reduce((t, l) => t + (+l.d || 0), 0)) + '|' + lkey(ls);
  const srcOnlyApi = () => { if (!(D.ssub && D.skey)) return true; if (!window.__DFSRC) return false; try { const L = window.__STMT.lines() || []; return L.length > 0 && L.every(l => String(l.id).indexOf('daftra-api-journals#') === 0); } catch (e) { return false; } };
  const sameCo = () => !!(D.ssub && nsub(D.ssub) && nsub(D.ssub) === nsub(D.sub)) || !!(D.skey && D.key && D.skey === D.key);
  const SAMEMSG = () => T('وقفت: الشركة القديمة والجديدة نفس الشركة (' + nsub(D.sub) + ' أو نفس المفتاح). غيّر واحدة منهم. مفيش قراءة ولا كتابة.', 'Stopped: source and target are the same company.');
  const guard = () => { if (sameCo()) { D.msg = SAMEMSG(); rr(); return false; } if (!srcOnlyApi()) { D.msg = T('وقفت: القيود اللي في الطابور مش كلها من الشركة القديمة المقروءة بالمفتاح. مفيش كتابة. دوس «ابدأ» تاني.', 'Stopped: queue is not purely the API-read source.'); rr(); return false; } if (!D.tst) { D.msg = T('الرفع المباشر في مرحلة التجربة: علّم على «الشركة الجديدة دي شركة تجريبية» الأول.', 'Tick: test company only.'); rr(); return false; } if (!D.read || D.readPK !== PK()) { D.msg = T('بيانات الشركتين اتغيرت من آخر قراءة. دوس «ابدأ» تاني قبل أي كتابة.', 'Press Start again.'); rr(); return false; } return true; };
  const reread = async () => { const ok = await readChart(); D.busy = true; return ok; };
  async function createAll(B) {
    if (!guard()) return; D.busy = true; D.rlLeft = 3; if (!await reread()) { D.busy = false; return; }
    const pl = createPlan(B).filter(x => x.cat); let ok = 0, bad = 0, stop = false;
    for (const x of pl) {
      if (stop) break; if (D.cre[x.src]) continue; D.msg = T('بنشئ ' + x.code + ' ' + x.name + '...', 'Creating...'); rr();
      const ex = D.accts.find(a => a.code === x.code), exc = D.cats.find(c => c.code === x.code), L = (st, n) => D.log.push([T('إنشاء حساب', 'create account'), x.src + ' > ' + x.code, st, '', n || '']);
      if (exc) { bad++; L('فشل', T('الكود مستخدم لمجلد في الشركة الجديدة، ما اتنشأش', 'code used by a folder')); continue; }
      if (ex) { if (nrm(ex.name) === nrm(x.name)) { D.cre[x.src] = { code: x.code, id: ex.id, name: x.name, reused: 1 }; ok++; L('تم', T('موجود أصلًا بنفس الاسم، ما اتكرّرش', 'already exists, reused')); } else { bad++; L('فشل', T('الكود موجود باسم تاني (' + ex.name + ')، ما اتنشأش', 'code taken by another name')); } continue; }
      const body = { JournalAccount: { journal_cat_id: x.cat, code: x.code, name: x.name, type: x.type } };
      let r = await api('POST', '/journal_accounts.json', body), done = false;
      for (let t = 0; t < 4 && !done; t++) {
        if (r.st >= 200 && r.st < 300 && r.js && r.js.id) { D.cre[x.src] = { code: x.code, id: r.js.id, name: x.name }; D.accts.push({ id: r.js.id, code: x.code, name: x.name, cat: x.cat, type: x.type }); ok++; L('تم', ''); done = true; break; }
        if (!r.amb) { bad++; L('فشل', r.st + ' ' + JSON.stringify(r.js).slice(0, 150)); done = true; break; }
        // ambiguous: look at the target before deciding anything
        if (!await reread()) { bad++; stop = true; L('فشل', T('رد ضاع وما قدرتش أراجع الشركة الجديدة، وقفت', 'lost answer, cannot verify')); done = true; break; }
        const f = D.accts.find(a => a.code === x.code);
        if (f && nrm(f.name) === nrm(x.name)) { D.cre[x.src] = { code: x.code, id: f.id, name: x.name, reused: 1 }; ok++; L('تم', T('الرد ضاع لكن الحساب اتسجل فعلًا، اتأكدت من الشجرة، ما اتكرّرش', 'answer lost; account verified in target')); done = true; break; }
        if (f || D.cats.some(c => c.code === x.code)) { bad++; stop = true; L('فشل', T('الكود ظهر بشكل غير متوقع، وقفت', 'unexpected code state')); done = true; break; }
        // verified absent. Only a 429 (too many requests = not processed) may be retried, after a wait and a second check
        if (r.rl && D.rlLeft > 0) { D.rlLeft--; D.msg = T('دفترة طلبت إبطاء (429). هستنى ' + Math.round(RLW() / 1000) + ' ثانية وأتأكد تاني قبل ما أكمل...', 'Rate limited; waiting'); rr(); L('انتظار', T('429: انتظار ' + Math.round(RLW() / 1000) + ' ثانية ثم مراجعة قبل إعادة المحاولة', '429 wait')); await sleep(RLW()); if (!await reread()) { bad++; stop = true; L('فشل', T('بعد الانتظار ما قدرتش أراجع الشجرة، وقفت', 'cannot verify after wait')); done = true; break; }
          const f2 = D.accts.find(a => a.code === x.code); if (f2 && nrm(f2.name) === nrm(x.name)) { D.cre[x.src] = { code: x.code, id: f2.id, name: x.name, reused: 1 }; ok++; L('تم', T('اتسجل فعلًا، ما اتكرّرش', 'verified')); done = true; break; }
          if (f2 || D.cats.some(c => c.code === x.code)) { bad++; stop = true; L('فشل', T('الكود ظهر بشكل غير متوقع، وقفت', 'unexpected')); done = true; break; }
          r = await api('POST', '/journal_accounts.json', body); continue; }
        bad++; stop = true; L('فشل', T('الرد ضاع والحساب مش موجود. وقفت ومش هعيد الإرسال لوحدي', 'lost answer; stopped')); done = true;
      }
      await sleep(600);
    }
    D.busy = false; D.msg = T('الإنشاء خلص: نجح ' + ok + '، فشل ' + bad + (stop ? ' (وقفت بدري لسبب مكتوب في السجل)' : '') + '. بعيد قراءة الشجرة للتأكد...', 'Done'); rr();
    await readChart(); Object.keys(D.cre).forEach(k => { window.__MIG.ov[k] = D.cre[k].code; }); D.msg += ' ' + T('اتطبّق الربط على الحسابات الجديدة.', ''); rr();
  }
  function entries(P) {
    const idOf = {}; D.accts.forEach(a => { idOf[a.code] = a.id; });
    return P.ready.map(x => { const j = x.p.journal_entry; const ls = j.debit_amounts.map(l => ({ c: l.account_id, d: l.amount, k: 0, ds: l.comment })).concat(j.credit_amounts.map(l => ({ c: l.account_id, d: 0, k: l.amount, ds: l.comment })));
      const miss = ls.filter(l => !idOf[String(l.c)]).map(l => l.c);
      return { ek: x.ek, no: x.no, date: j.date, desc: j.description, fk: fkey(j.date, j.description, ls.map(l => ({ a: idOf[String(l.c)], d: l.d, k: l.k }))), wk: wkey(j.date, j.description, ls.reduce((t, l) => t + l.d, 0)), td: ls.reduce((t, l) => t + l.d, 0), lines: ls, miss, body: { Journal: { date: j.date, description: j.description, draft: 1 }, JournalTransaction: ls.map(l => ({ journal_account_id: idOf[String(l.c)], currency_debit: l.d, currency_credit: l.k, description: l.ds || '' })) } }; });
  }
  async function targetIndex() {
    const t = await readAll('/journals.json?sort=date&direction=asc', { sub: D.sub, key: D.key }); if (t.err) return { err: t.err };
    const ix = {}, wk = {}, byId = {}; let nolines = 0;
    t.out.forEach(i => { const x = i.Journal || i; const tl = x.JournalTransaction || i.JournalTransaction || [];
      const ls = tl.map(l => ({ a: l.journal_account_id, d: +l.currency_debit || +l.debit || 0, k: +l.currency_credit || +l.credit || 0 }));
      const td = ls.length ? ls.reduce((a, l) => a + l.d, 0) : (+x.total_debit || 0); const w = wkey(x.date, x.description, td); wk[w] = (wk[w] || 0) + 1;
      if (!ls.length) { nolines++; byId[x.id] = { td, fk: '' }; return; }
      const f = fkey(x.date, x.description, ls); (ix[f] = ix[f] || []).push(x.id); byId[x.id] = { td, fk: f }; });
    return { ix, wk, byId, nolines };
  }
  const LG = (e, st, id, n) => D.log.push([T('قيد (مسودة)', 'journal (draft)'), e.no, st, id || '', n || '']);
  // returns 'ok' | 'fail' | 'stop'
  async function pushOne(e, known) {
    const body = e.body; let r = await api('POST', '/journals.json', body);
    if (r.st >= 200 && r.st < 300 && r.js && r.js.id) { D.done[e.ek] = { no: e.no, id: r.js.id }; saveDone(); known[e.fk] = (known[e.fk] || []).concat([r.js.id]); LG(e, 'تم', r.js.id); return 'ok'; }
    if (!r.amb) { LG(e, 'فشل', '', r.st + ' ' + JSON.stringify(r.js).slice(0, 200)); return 'fail'; }
    const ti = await targetIndex(); if (ti.err) { LG(e, 'فشل', '', T('الرد ضاع وما قدرتش أراجع الشركة الجديدة، وقفت. راجع يدويًا قبل أي إعادة', 'lost answer; cannot verify')); return 'stop'; }
    if (ti.nolines) { LG(e, 'فشل', '', T('الرد ضاع، ودفترة مش راجعة تفاصيل أسطر القيود فمش قادر أتأكد بدقة. وقفت، راجع يدويًا', 'lost answer; target does not return lines, cannot verify')); return 'stop'; }
    const kn = known[e.fk] || [], nw = (ti.ix[e.fk] || []).filter(id => kn.indexOf(id) < 0);
    if (nw.length === 1) { D.done[e.ek] = { no: e.no, id: nw[0], reconciled: 1 }; saveDone(); known[e.fk] = kn.concat(nw); LG(e, 'تم', nw[0], T('الرد ضاع لكن القيد اتسجل فعلًا، اتأكدت من الشركة الجديدة (نفس التاريخ والبيان وكل الأسطر)، ما اتكرّرش', 'answer lost; journal verified in target')); return 'ok'; }
    if (nw.length > 1) { LG(e, 'فشل', '', T('لقيت أكتر من قيد جديد بنفس البيانات، وقفت. راجع يدويًا', 'multiple matches')); return 'stop'; }
    if (r.rl && D.rlLeft > 0) { D.rlLeft--; LG(e, 'انتظار', '', T('429: انتظار ثم مراجعة قبل إعادة المحاولة', '429 wait')); await sleep(RLW()); const t2 = await targetIndex(); if (t2.err || t2.nolines) { LG(e, 'فشل', '', T('بعد الانتظار ما قدرتش أراجع، وقفت', 'cannot verify')); return 'stop'; }
      const n2 = (t2.ix[e.fk] || []).filter(id => kn.indexOf(id) < 0); if (n2.length === 1) { D.done[e.ek] = { no: e.no, id: n2[0], reconciled: 1 }; saveDone(); known[e.fk] = kn.concat(n2); LG(e, 'تم', n2[0], T('اتسجل فعلًا، ما اتكرّرش', 'verified')); return 'ok'; } if (n2.length > 1) { LG(e, 'فشل', '', T('أكتر من قيد، وقفت', 'multiple')); return 'stop'; }
      return await pushOne(e, known); }
    LG(e, 'فشل', '', T('الرد ضاع والقيد مش موجود في الشركة الجديدة. وقفت ومش هعيد الإرسال لوحدي، قرر إنت', 'lost answer, not found; stopped, no auto-resend')); return 'stop';
  }
  async function tieOut(P) {
    const ti = await targetIndex(); const es = entries(P).filter(e => !e.miss.length);
    const exp = es.reduce((t, e) => t + e.td, 0), ds = es.filter(e => D.done[e.ek]);
    if (ti.err) { D.tie = box(T('تعذّرت مراجعة الشركة الجديدة (' + ti.err + ')، راجع يدويًا.', 'Tie-out failed'), '#fee2e2'); return; }
    let found = 0, sum = 0, bad = [], un = 0; ds.forEach(e => { const b = ti.byId[D.done[e.ek].id]; if (!b) { bad.push(e.no); return; } if (!b.fk) { un++; found++; sum += b.td; return; } if (b.fk !== e.fk) { bad.push(e.no); return; } found++; sum += b.td; });
    const miss = es.length - ds.length, ok = !bad.length && !miss && !un && Math.abs(sum - exp) < 0.005 && found === es.length;
    D.tie = box(T('مراجعة التطابق: المفروض ' + es.length + ' قيد بإجمالي مدين ' + r2(exp).toLocaleString('en-US') + '. اتأكد في الشركة الجديدة: ' + found + ' قيد بإجمالي ' + r2(sum).toLocaleString('en-US') + '. لسه ما اترفعش: ' + miss + (bad.length ? '. قيود مش مطابقة أو مش موجودة: ' + bad.join('، ') : '') + (un ? '. ' + un + ' قيد دفترة ما رجعتش أسطره فمش متأكد من تفاصيلهم' : '') + (ok ? '. مطابق ✔' : '. مش مطابق، راجع قبل ما تكمل.'), 'Tie-out'), ok ? '#ecfdf5' : '#fef3c7');
  }
  async function pushN(P, n) {
    if (!guard()) return; D.busy = true; D.rlLeft = 3; D.tie = ''; D.msg = T('بقرا القيود الموجودة في الشركة الجديدة قبل الرفع (علشان ما يتكررش قيد)...', 'Reading target journals...'); rr();
    const ti = await targetIndex(); if (ti.err) { D.busy = false; D.msg = T('ما قدرتش أقرا قيود الشركة الجديدة (' + ti.err + '). مفيش رفع.', 'Cannot read target journals; nothing pushed.'); rr(); return; }
    const known = {}; Object.keys(ti.ix).forEach(k => { known[k] = ti.ix[k].slice(); }); const avail = {}; Object.keys(ti.ix).forEach(k => { avail[k] = ti.ix[k].slice(); });
    let es = entries(P).filter(e => !D.done[e.ek] && !e.miss.length), skip = 0, rev = 0, near = 0;
    es = es.filter(e => {
      const m = avail[e.fk];
      if (m && m.length) { const id = m.shift(); D.done[e.ek] = { no: e.no, id, existing: 1 }; LG(e, 'تم', id, T('موجود أصلًا في الشركة الجديدة (نفس التاريخ والبيان وكل الأسطر بالحسابات والمبالغ)، اتخطى', 'already in target, skipped')); skip++; return false; }
      if (ti.nolines && ti.wk[e.wk]) { LG(e, 'مراجعة', '', T('فيه قيد بنفس التاريخ والبيان والإجمالي في الشركة الجديدة ودفترة مش راجعة أسطره، مش هتخطاه ولا هرفعه. راجعه إنت', 'needs review')); rev++; return false; }
      if (ti.wk[e.wk]) { near++; LG(e, 'ملاحظة', '', T('فيه قيد بنفس التاريخ والبيان والإجمالي لكن بأسطر تانية، فاتعامل كقيد مختلف واترفع. راجع', 'same key, different lines: treated as distinct')); }
      return true; }); saveDone();
    const todo = n ? es.slice(0, n) : es; let ok = 0, bad = 0;
    for (const e of todo) { D.msg = T('بنرفع قيد ' + e.no + ' (' + (ok + bad + 1) + ' من ' + todo.length + ')', 'Pushing'); rr(); const r = await pushOne(e, known); if (r === 'ok') ok++; else { bad++; if (r === 'stop' || n === 1 || bad >= 5) break; } await sleep(600); }
    if (n === 1 && ok === 1) D.testPK = PK(); await tieOut(P); D.busy = false;
    D.msg = T('خلص: نجح ' + ok + '، فشل ' + bad + (skip ? '، متخطى لأنه موجود أصلًا: ' + skip : '') + (rev ? '، محتاج مراجعتك: ' + rev : '') + (near ? '، شبيه بقيد موجود لكن أسطره مختلفة: ' + near : '') + '. كلهم مسودات، راجعهم في دفترة قبل الإصدار.', 'Done'); rr();
  }
  const rr = () => { if (window.__render) window.__render(); };
  const csvq = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function dl(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function view() {
    let h = '<div class="card"><h3>' + T('نقل مباشر من شركة دفترة لشركة دفترة', 'Direct Daftra to Daftra transfer') + '</h3>';
    h += box('<b>' + T('بسيط: ', 'Simple: ') + '</b>' + T('اكتب اسم الشركة القديمة ومفتاحها، واسم الشركة الجديدة ومفتاحها، وبعدين دوس «ابدأ». الأداة بتقرا الشركتين لوحدها (من غير ملفات)، وتقترحلك الربط، وانت بتراجع وتوافق، وبعدها بتنقل القيود كمسودات.', 'Enter both companies and press Start.'), '#eff6ff');
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px">' +
      '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px"><b>' + T('١. الشركة القديمة (اللي هنقل منها)', '1. Old company') + '</b><label style="display:block">' + T('اسم الشركة (قبل .daftara.com)', 'Subdomain') + '<input id="df-ssub" dir="ltr" value="' + esc(D.ssub) + '" style="width:100%"></label><label style="display:block">' + T('مفتاح API', 'API key') + '<input id="df-skey" type="password" autocomplete="off" dir="ltr" value="' + esc(D.skey) + '" style="width:100%"></label></div>' +
      '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px"><b>' + T('٢. الشركة الجديدة (اللي هننقل ليها)', '2. New company') + '</b><label style="display:block">' + T('اسم الشركة (قبل .daftara.com)', 'Subdomain') + '<input id="df-sub" dir="ltr" value="' + esc(D.sub) + '" style="width:100%"></label><label style="display:block">' + T('مفتاح API', 'API key') + '<input id="df-key" type="password" autocomplete="off" dir="ltr" value="' + esc(D.key) + '" style="width:100%"></label></div></div>';
    h += '<div style="font-size:12px;color:#92400e;margin:6px 0">' + T('مفتاح الشركة الجديدة لازم يكون بصلاحية <b>Manage Journal Accounts</b> (علشان تتنشأ الحسابات الناقصة). المفاتيح بتفضل في الصفحة بس وبتضيع لما تقفلها. مفيش حاجة بتتكتب في الشركة القديمة أبدًا (قراءة فقط).', 'New key needs Manage Journal Accounts.') + '</div>';
    h += box(T('⚠ مرحلة التجربة: الرفع المباشر اتجرّب على بيئة تجريبية (mock) بس، ولسه ما اتجرّبش على دفترة حقيقية. جرّب على شركة تجريبية الأول، وما تشغّلوش على شركة حقيقية لحد ما نقولك.', 'Test phase: use a test company only.'), '#fef3c7') + '<label style="display:block;margin:6px 0;font-size:13px"><input type="checkbox" id="df-tst"' + (D.tst ? ' checked' : '') + '> ' + T('الشركة الجديدة دي شركة تجريبية', 'The new company is a TEST company') + '</label>';
    h += '<button class="btn" id="df-read" style="background:#0b6e4f;color:#fff;font-size:15px"' + (D.busy ? ' disabled' : '') + '>' + T('▶ ابدأ (قراءة الشركتين فقط، مفيش كتابة)', 'Start (read only)') + '</button>';
    if (D.msg) h += box(esc(D.msg), '#f1f5f9');
    if (D.src) h += box(T('الشركة القديمة: ' + D.src.acc + ' حساب، و' + D.src.nj + ' قيد (' + D.src.lines + ' سطر)' + (D.src.nd ? '، وقيود مسودة اتخطت: ' + D.src.nd : '') + (D.src.na ? '، منها قيود تلقائية من الفواتير والمدفوعات: ' + D.src.na : '') + (D.src.nbad ? '، سطور بحساب مجهول اتخطت: ' + D.src.nbad : '') + '.', 'Source read.'), '#ecfdf5');
    const B = window.__MIGB && window.__MIGB(), P = window.__QPLAN && window.__QPLAN();
    if (!B) return h + box(T('دوس «ابدأ». (لو عندك ملفات دفتر يومية محمّلة قبل كده، تقدر تسيب خانات الشركة القديمة فاضية.)', 'Press Start.'), '#f1f5f9') + '</div>';
    if (!D.read) return h + box(T('اكتب بيانات الشركة الجديدة ودوس «ابدأ» علشان تظهر المراجعة.', 'Enter the new company.'), '#f1f5f9') + '</div>';
    const link = B.accts.filter(a => a.sel !== 'NEW' && a.sel !== 'SKIP'), nw = B.accts.filter(a => a.sel === 'NEW');
    h += '<div style="font-size:13px;line-height:1.9">' + T('حسابات المصدر: ', 'Source accounts: ') + '<b>' + B.accts.length + '</b> | ' + T('اتربطت بحساب موجود: ', 'mapped: ') + '<b style="color:#15803d">' + link.length + '</b> | ' + T('محتاجة إنشاء: ', 'to create: ') + '<b style="color:#b45309">' + nw.length + '</b> | ' + T('اتنشأت: ', 'created: ') + '<b>' + Object.keys(D.cre).length + '</b></div>';
    h += '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin:8px 0;font-size:13px"><b>' + T('اقتراح الذكاء الاصطناعي (اختياري)', 'AI suggestions (optional)') + '</b><div style="color:#92400e;font-size:12px">' + T('مقفول افتراضيًا. بيبعت لـ Google Gemini (المجاني) أسماء الحسابات وتصنيفها بس، من غير أي أرقام أو مبالغ، والنسخة المجانية ممكن Google تستخدم اللي بيتبعت فيها. الربط بالقواعد (نفس الاسم أو متشابه) شغال في كل الأحوال، والذكاء بيقترح بس للحسابات اللي القواعد ما لقيتلهاش مقابل، وانت اللي بتقبل.', 'Names only.') + '</div><label><input type="checkbox" id="df-ai"' + (D.ai ? ' checked' : '') + '> ' + T('شغّل الذكاء الاصطناعي', 'Enable AI') + '</label> ' + (D.ai ? '<button class="btn" id="df-airun"' + (D.busy ? ' disabled' : '') + '>' + T('اقترح للحسابات الناقصة (' + nw.length + ')', 'Suggest') + '</button>' : '') + (D.aiMsg ? '<div>' + esc(D.aiMsg) + '</div>' : '') + (Object.keys(D.sug).length ? '<div style="max-height:220px;overflow:auto"><table style="width:100%;font-size:12px;border-collapse:collapse">' + B.accts.filter(x => D.sug[x.code]).map(x => { const o = D.sug[x.code]; return '<tr><td>' + esc(x.code + ' ' + x.name) + '</td><td>' + (o.to ? T('= حساب موجود ', '= existing ') + esc(o.to + ' ' + o.name) : T('ينشأ تحت ', 'create under ') + esc(o.pname)) + '</td><td><button class="btn" data-dfa="' + esc(x.code) + '">' + T('اقبل', 'Accept') + '</button></td></tr>'; }).join('') + '</table><button class="btn" id="df-aiall" style="margin-top:4px">' + T('اقبل كل الاقتراحات', 'Accept all') + '</button></div>' : '') + '</div>';
    if (link.some(a => a.conf === 'mid')) h += '<details><summary style="cursor:pointer">' + T('ربط بتشابه فقط، راجعه (' + link.filter(a => a.conf === 'mid').length + ')', 'Similar-name matches') + '</summary><div style="max-height:220px;overflow:auto;font-size:12px">' + link.filter(a => a.conf === 'mid').map(a => esc(a.code + ' ' + a.name) + ' ← ' + esc(a.sel) + ' (' + esc(a.why) + ')').join('<br>') + '</div></details>';
    const pl = createPlan(B);
    if (pl.length) {
      h += '<h4>' + T('٢. حسابات هتتنشأ في الشركة الجديدة (' + pl.length + ')', '2. Accounts to create') + '</h4><div style="max-height:300px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th>' + T('حساب المصدر', 'Source') + '</th><th>' + T('الكود الجديد', 'New code') + '</th><th>' + T('المجلد الأب', 'Parent folder') + '</th><th>' + T('النوع', 'Type') + '</th></tr>' + pl.map(x => '<tr><td>' + esc(x.src + ' ' + x.name) + '</td><td dir="ltr">' + esc(x.code) + (x.shifted ? ' <small>(الكود الأصلي مستخدم)</small>' : '') + '</td><td><select data-dfp="' + esc(x.src) + '"><option value="">' + T('— اختار —', '— pick —') + '</option>' + D.cats.map(c => '<option value="' + c.id + '"' + (+x.cat === +c.id ? ' selected' : '') + '>' + esc(c.code + ' ' + c.name) + '</option>').join('') + '</select></td><td>' + (x.type ? T('مدين', 'Debit') : T('دائن', 'Credit')) + '</td></tr>').join('') + '</table></div>';
      const np = pl.filter(x => !x.cat).length; if (np) h += box(T(np + ' حساب من غير مجلد أب: اختار مجلد ليهم، وإلا مش هيتنشئوا.', 'Pick a parent'), '#fee2e2');
      h += '<div class="row" style="gap:8px;margin-top:6px"><input id="df-yes" placeholder="' + T('اكتب: نعم', 'type: yes') + '" style="width:110px"><button class="btn" id="df-create" style="background:#b45309;color:#fff"' + (D.busy ? ' disabled' : '') + '>' + T('٣. إنشاء الحسابات الناقصة في دفترة', '3. Create accounts') + '</button></div>';
    } else h += box(T('مفيش حسابات ناقصة.', 'Nothing to create.'), '#ecfdf5');
    if (P) {
      const blk = { unm: 0, unb: 0, oth: 0 }; P.blocked.forEach(b => { const w = b.why.join(' '); if (/NEW|مقابل|مستبعد|مش موجود/.test(w)) blk.unm++; else if (/مش متوازن/.test(w)) blk.unb++; else blk.oth++; });
      const es = entries(P), left = es.filter(e => !D.done[e.ek]), miss = es.filter(e => e.miss.length);
      h += '<h4>' + T('٤. رفع القيود كمسودات', '4. Push journals as drafts') + '</h4><div style="font-size:13px;line-height:1.9">' + T('قيود جاهزة: ', 'ready: ') + '<b>' + es.length + '</b> | ' + T('اترفعت: ', 'pushed: ') + '<b style="color:#15803d">' + (es.length - left.length) + '</b> | ' + T('متبقي: ', 'left: ') + '<b>' + left.length + '</b> | ' + T('ناقصها حساب في دفترة: ', 'missing account: ') + '<b style="color:#be123c">' + miss.length + '</b> | ' + T('قيود مش جاهزة: ', 'not ready: ') + '<b>' + P.blocked.length + '</b> (' + T('منها ناقصها حساب لسه هيتنشأ أو مش مربوط: ', 'unmapped: ') + blk.unm + T('، غير متوازنة فعلًا: ', ', unbalanced: ') + blk.unb + T('، أسباب تانية: ', ', other: ') + blk.oth + ')</div>';
      h += '<div class="row" style="gap:8px;margin-top:6px"><button class="btn" id="df-one"' + (D.busy || !left.length ? ' disabled' : '') + '>' + T('قيد تجريبي واحد (مسودة)', 'Push ONE test draft') + '</button><input id="df-yes2" placeholder="' + T('اكتب: نعم', 'type: yes') + '" style="width:110px"><button class="btn" id="df-all" style="background:#0b6e4f;color:#fff"' + (D.busy || D.testPK !== PK() ? ' disabled' : '') + '>' + T('رفع كل المتبقي (' + left.length + ')', 'Push all remaining') + '</button></div>';
      if (D.testPK !== PK()) h += '<div style="font-size:12px;color:#92400e">' + T('زر «رفع الكل» مقفول لحد ما قيد تجريبي ينجح في الجلسة دي للشركتين دول، وتراجعه في دفترة.', 'Locked until the test entry succeeds.') + '</div>';
    }
    if (D.tie) h += D.tie;
    if (D.log.length) { h += '<h4>' + T('سجل العمليات', 'Log') + '</h4><div style="max-height:220px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">' + D.log.slice(-60).map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td style="color:' + (r[2] === 'تم' ? '#15803d' : '#be123c') + '">' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td><td>' + esc(r[4]) + '</td></tr>').join('') + '</table></div>'; }
    h += '<div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="df-log">' + T('تنزيل سجل النتائج (CSV)', 'Download results') + '</button><button class="btn" id="df-state">' + T('تنزيل ملف الحالة (للاستئناف)', 'Download state file') + '</button></div>';
    return h + '</div>';
  }
  function bind() {
    const $ = id => document.getElementById(id);
    [['df-sub', 'sub'], ['df-key', 'key'], ['df-ssub', 'ssub'], ['df-skey', 'skey']].forEach(x => { if ($(x[0])) $(x[0]).onchange = e => { D[x[1]] = e.target.value.trim(); }; });
    if ($('df-tst')) $('df-tst').onchange = () => { D.tst = $('df-tst').checked; };
    if ($('df-read')) $('df-read').onclick = async () => { ['sub', 'key', 'ssub', 'skey'].forEach(k => { const el = $('df-' + k); if (el) D[k] = el.value.trim(); }); if (!D.sub || !D.key) { D.msg = T('اكتب اسم الشركة الجديدة ومفتاحها.', 'Enter the new company.'); rr(); return; } if (sameCo()) { D.read = false; D.src = null; window.__DFSRC = false; D.msg = SAMEMSG(); rr(); return; } D.busy = true; D.src = null; window.__DFSRC = false; D.testPK = ''; D.cre = {}; D.read = false; D.log = []; if (D.ssub && D.skey) { const e = await readSource(); if (e) { D.busy = false; D.msg = e; rr(); return; } } else if (D.ssub || D.skey) { D.busy = false; D.msg = T('اكتب اسم الشركة القديمة ومفتاحها مع بعض، أو سيبهم فاضيين لو هتستخدم ملفات.', 'Both or none.'); rr(); return; } rr(); await sleep(400); if (await readChart()) { D.done = loadDone(); rr(); } };
    if ($('df-ai')) $('df-ai').onchange = e => { D.ai = e.target.checked; rr(); };
    if ($('df-airun')) $('df-airun').onclick = () => { const B = window.__MIGB(); if (B) runAI(B); };
    const acc1 = c => { const o = D.sug[c]; if (!o) return; if (o.to) { window.__MIG.ov[c] = o.to; } else if (o.parent) { D.pick[c] = String(o.parent); } delete D.sug[c]; };
    document.querySelectorAll('[data-dfa]').forEach(b => b.onclick = () => { acc1(b.dataset.dfa); rr(); });
    if ($('df-aiall')) $('df-aiall').onclick = () => { Object.keys(D.sug).forEach(acc1); rr(); };
    document.querySelectorAll('[data-dfp]').forEach(s => s.onchange = () => { D.pick[s.dataset.dfp] = s.value; rr(); });
    if ($('df-create')) $('df-create').onclick = () => { const B = window.__MIGB(); if (!$('df-yes') || $('df-yes').value.trim() !== 'نعم') { D.msg = T('اكتب كلمة «نعم» الأول عشان توافق على إنشاء الحسابات.', 'Type yes.'); rr(); return; } createAll(B); };
    if ($('df-one')) $('df-one').onclick = () => { const P = window.__QPLAN(); if (P) pushN(P, 1); };
    if ($('df-all')) $('df-all').onclick = () => { if (!$('df-yes2') || $('df-yes2').value.trim() !== 'نعم') { D.msg = T('اكتب «نعم» للموافقة على رفع الباقي كمسودات.', 'Type yes.'); rr(); return; } const P = window.__QPLAN(); if (P) pushN(P, 0); };
    if ($('df-log')) $('df-log').onclick = () => dl('transfer-results.csv', [['العملية', 'البند', 'الحالة', 'رقم في دفترة', 'ملاحظة']].concat(D.log).map(r => r.map(csvq).join(',')).join('\r\n'), 'text/csv');
    if ($('df-state')) $('df-state').onclick = () => dl('transfer-state.json', JSON.stringify({ pair: PK(), done: D.done, created: D.cre }, null, 1), 'application/json');
  }
  window.__DFP = D;
  E.tabs.push(['dfp', '🚀 نقل مباشر إلى دفترة']); E.views.dfp = view; E.binds.dfp = bind;
})();
