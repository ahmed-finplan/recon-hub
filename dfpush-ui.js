/* dfpush-ui.js - Daftra to Daftra transfer inside the tool. Reads the target chart (GET), proposes mapping by rules, creates missing accounts ONLY after typed approval, pushes journals as DRAFTS (draft=1). The API key stays in memory only. */
(function () {
  'use strict';
  const E = window.EXT, H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const ACCOUNT_CREATION_ENABLED = false;
  const JOURNAL_WRITES_ENABLED = false; // Read-only review build; do not enable before approving currency mapping and pilot safety.
  const ident = v => /^[1-9][0-9]*$/.test(String(v));
  const r2 = v => Math.round(v * 100) / 100;
  const D = { sub: '', key: '', ssub: '', skey: '', src: null, ai: false, aiMsg: '', sug: {}, cats: [], accts: [], read: false, msg: '', busy: false, cre: {}, log: [], pick: {}, done: {}, incAuto: false, skipList: [], readPK: '', testPK: '' };
  let pilot = null, arm = null;
  const configStamp = P => JSON.stringify([window.__MIG?.tgt,window.__MIG?.from,window.__MIG?.to,P?.B?.accts?.map(a=>[a.code,a.sel]),queue(P).map(x=>x.id)]);
  window.__DFT = { list: [] };
  try { localStorage.removeItem('rh_dfp_done'); } catch (e) { }
  const nsub = s => String(s || '').replace(/^https?:\/\//, '').split('.')[0].toLowerCase().replace(/[^a-z0-9-]/g, '');
  const PK = () => ((D.ssub && D.skey) ? nsub(D.ssub) : 'files:' + ((window.__H.S.ds || []).map(d => d.name).join(',') || 'none')) + '>' + nsub(D.sub);
  const loadDone = () => { try { return JSON.parse(localStorage.getItem('rh_dfp2:' + PK()) || '{}'); } catch (e) { return {}; } };
  const saveDone = () => { try { localStorage.setItem('rh_dfp2:' + PK(), JSON.stringify(D.done)); } catch (e) { } };
  const holdKey = () => 'rh_dfp_review:' + PK();
  const pendingKey = () => 'rh_dfp_pending:' + PK();
  const onHold = () => { try { return !!D.holds?.[PK()] || !!localStorage.getItem(holdKey()) || !!localStorage.getItem(pendingKey()); } catch (_) { return true; } };
  const setHold = () => { (D.holds ||= Object.create(null))[PK()] = true; try { localStorage.setItem(holdKey(), '1'); } catch (_) {} };
  const box = (b, c) => '<div style="margin:8px 0;padding:9px 12px;border-radius:8px;line-height:1.9;font-size:13px;background:' + c + '">' + b + '</div>';
  const baseOf = sub => 'https://' + nsub(sub) + '.daftara.com/api2';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function api(method, path, body, co) {
    // reads retry; WRITES NEVER retry blindly: a lost answer is reported as ambiguous (amb) and the caller must reconcile against the target
    if (method !== 'GET' && !((JOURNAL_WRITES_ENABLED && method==='POST' && path==='/journals.json') || (ACCOUNT_CREATION_ENABLED && method==='POST' && path==='/journal_accounts.json'))) throw Error('Daftra writes are disabled in this build');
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
  async function readAll(path,co,prog,strict=false) {
    const out=[]; let pages=null,total=null;
    for(let pg=1;pg<=5000;pg++) {
      const x=await api('GET',path+(path.includes('?')?'&':'?')+'limit=100&page='+pg,null,co);
      if(x.st!==200||!Array.isArray(x.js?.data))return {err:'List read failed (HTTP '+x.st+')'};
      const meta=x.js.pagination, pc=Number(meta?.page_count ?? (strict?NaN:1)), ct=Number(meta?.total_results ?? NaN);
      if(!Number.isInteger(pc)||pc<0||pc>5000||(strict&&(!Number.isInteger(ct)||ct<0||Number(meta.page)!==pg))||(pages!==null&&pc!==pages)||(strict&&total!==null&&ct!==total))return {err:'Unable to verify complete list pagination'};
      pages=pc;total=Number.isInteger(ct)?ct:null;out.push(...x.js.data);
      if(prog)prog(pg,pc);
      if(pg>=pc)return total!==null&&out.length!==total?{err:'List size changed while reading'}:{out};
      await sleep(300);
    }
    return {err:'List exceeds safe pagination limit'};
  }
  async function readChart() {
    D.busy = true; D.msg = T('بقرأ الشجرة (قراءة فقط)...', 'Reading...'); rr();
    const c = await readAll('/journal_cats.json'); if (c.err) { D.busy = false; D.msg = T('فشلت قراءة المجلدات: ' + c.err + ' (401/403 = المفتاح غلط أو من غير صلاحية Manage Journal Accounts)', 'Failed: ' + c.err); rr(); return false; }
    const a = await readAll('/journal_accounts.json'); if (a.err) { D.busy = false; D.msg = T('فشلت قراءة الحسابات: ' + a.err, 'Failed: ' + a.err); rr(); return false; }
    D.cats = c.out.map(i => i.JournalCat || i).map(x => ({ id: x.id, code: String(x.code), name: x.name, parent: x.journal_cat_id }));
    D.accts = a.out.map(i => i.JournalAccount || i).map(x => ({ id: x.id, code: String(x.code), name: x.name, cat: x.journal_cat_id, type: x.type }));
    window.__DFT.list = D.accts.map(x => ({ code: x.code, name: x.name })); D.read = true; D.readPK = PK(); window.__MIG.tgt = -3;
    D.busy = false; D.msg = T('اتقرأت الشجرة: ' + D.cats.length + ' مجلد و' + D.accts.length + ' حساب.', 'Read ' + D.cats.length + ' categories, ' + D.accts.length + ' accounts.'); rr(); return true;
  }

  const SRCH = ['التاريخ', 'رقم القيد', 'بيان القيد', 'معرف الحساب', 'الحساب', 'كود الحساب', 'مدين', 'دائن', 'بيان السطر', 'مركز التكلفة', 'نسبة مركز التكلفة', 'نوع المصدر', 'رقم المصدر', 'العملة المحلية'];
  async function readSource() {
    const co = { sub: D.ssub, key: D.skey }; D.msg = T('بقرأ حسابات الشركة القديمة...', 'Reading source...'); rr();
    const a = await readAll('/journal_accounts.json', co, null, true); if (a.err) return T('الشركة القديمة: فشلت قراءة الحسابات (' + a.err + ')', 'Source accounts failed');
    const am = {}; a.out.map(i => i.JournalAccount || i).forEach(x => { am[x.id] = { code: String(x.code), name: x.name }; });
    const j = await readAll('/journals.json?sort=date&direction=asc', co, (p, c) => { D.msg = T('بقرأ قيود الشركة القديمة... صفحة ' + p + ' من ' + c, 'Reading journals'); rr(); }, true); if (j.err) return T('الشركة القديمة: فشلت قراءة القيود (' + j.err + ')', 'Source journals failed');
    window.__DFSRC = false; D.sourceListIncomplete=false; D.skipList = []; const rows = [], seen = {}; let nd = 0, nj = 0, na = 0, nbad = 0;
    j.out.map(i => i.Journal || i).forEach(x => {
      if (+x.draft === 1) { nd++; D.skipList.push([x.number || x.id, String(x.date).slice(0, 10), x.description || '', 'مسودة في الشركة القديمة']); return; } if (+x.is_automatic === 1 && !D.incAuto) { na++; D.skipList.push([x.number || x.id, String(x.date).slice(0, 10), x.description || '', 'قيد تلقائي من فاتورة أو دفعة']); return; } const lines = x.JournalTransaction || []; if (!ident(x.id) || !lines.length) { D.sourceListIncomplete=true; return; }
      let no = String(x.number || x.id); if (seen[no]) no = no + '-' + x.id; seen[no] = 1; nj++;
      lines.forEach(l => { const ac = am[l.journal_account_id]; if (!ac) { nbad++; D.sourceListIncomplete=true; return; } rows.push([String(x.date).slice(0, 10), no, x.description || '', String(l.journal_account_id), ac.name, ac.code, String(+l.debit || 0), String(+l.credit || 0), l.description || '', '', '', '', String(x.id), String(x.local_currency_code || '')]); });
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
    if (!ACCOUNT_CREATION_ENABLED || !guard()) return; D.busy = true; D.rlLeft = 3; if (!await reread()) { D.busy = false; return; }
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
  function queue(P) {
    if (!P?.B?.L || typeof P.B.inP !== 'function' || !srcOnlyApi() || !D.ssub || !D.skey) return [];
    const groups = new Map();
    for (const l of P.B.L) {
      if (!P.B.inP(l.date) || !String(l.id).startsWith('daftra-api-journals#') || !ident(l.src)) continue;
      if (!groups.has(String(l.src))) groups.set(String(l.src), { ek: 'daftra:' + l.src, id: String(l.src), no: String(l.no), date: l.date, description: ('قيد ' + l.no + (l.es ? ' - ' + l.es : '')).slice(0,250), codeSet: new Set() });
      groups.get(String(l.src)).codeSet.add(String(l.code));
    }
    return [...groups.values()];
  }
  function inspect(x, alternate) {
    const ls = Array.isArray(x.JournalTransaction) ? x.JournalTransaction : Array.isArray(alternate) ? alternate : null;
    const lines = ls && ls.map(l => ({ journal_account_id: l.journal_account_id, debit: l.debit, credit: l.credit, currency_debit: l.currency_debit, currency_credit: l.currency_credit, description: l.description, tax_id: l.tax_id, cost_center_id: l.cost_center_id, cost_center_ids: l.cost_center_ids, cost_centers: l.cost_centers }));
    const num = v => v !== null && v !== '' && (typeof v === 'number' || typeof v === 'string') && Number.isFinite(Number(v));
    const sum = field => lines && lines.every(l => num(l[field])) ? r2(lines.reduce((n, l) => n + Number(l[field]), 0)) : null;
    return { id: x.id, number: x.number, date: x.date, description: x.description, draft: x.draft, created: x.created, currency_code: x.currency_code, local_currency_code: x.local_currency_code, currency_rate: x.currency_rate, total_debit: x.total_debit, total_credit: x.total_credit, lineCount: lines ? lines.length : null, lineTotals: { debit: sum('debit'), credit: sum('credit'), currency_debit: sum('currency_debit'), currency_credit: sum('currency_credit') }, lines };
  }
  async function single(id, co) {
    if (!ident(id)) return { error: 'Numeric Daftra ID required' };
    const r = await api('GET', '/journals/' + id + '.json', null, co);
    const data = r.js && r.js.data, x = data && data.Journal;
    if (r.st !== 200 || !x || String(x.id) !== String(id)) return { error: 'Unverified journal detail (HTTP ' + r.st + ')' };
    return inspect(x, data.JournalTransaction);
  }
  async function findByNumber(no, co) {
    const hits = await readAll('/journals.json?number=' + encodeURIComponent(no), co);
    if (hits.err) return { error: 'Journal number search failed' };
    const exact = hits.out.map(row => row.Journal || row).filter(x => String(x.number).trim() === no && ident(x.id));
    return exact.length === 1 ? single(exact[0].id, co) : { error: 'Expected one exact journal number; found ' + exact.length };
  }
  const findSource = no => findByNumber(no, { sub: D.ssub, key: D.skey });
  const day = s => String(s || '').slice(0, 10);
  const hkey = (date, desc) => JSON.stringify([day(date), nrm(desc)]);
  const sameHeader = (a,b) => day(a.date)===day(b.date) && nrm(a.description)===nrm(b.description);
  const possibleDuplicate = (a,b) => day(a.date)===day(b.date) && nrm(a.description).replace(/^(?:Entry|قيد)\s+/i,'')===nrm(b.description).replace(/^(?:Entry|قيد)\s+/i,'');
  const fmtLines = (lines, d, c) => lines.map(l => JSON.stringify([String(l.journal_account_id), Number(l[d]), Number(l[c]), nrm(l.description)])).sort().join('\n');
  const mapError = (ar, en) => { throw Error(T(ar, en)); };
  const active = a => [false,0,'0'].includes(a.disabled) && (a.is_hidden == null || [false,0,'0'].includes(a.is_hidden));
  const indexOn = (xs, key) => { const m = new Map(); for (const x of xs) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
  async function mappingContext(P) {
    const read = async (path, co, kind) => { const a = await readAll(path, co, null, true); if (a.err) mapError('قراءة الدليل مش مكتملة.', 'Chart read unavailable or incomplete.'); return a.out.map(x => x[kind] || x); };
    const old = { sub: D.ssub, key: D.skey }, dest = { sub: D.sub, key: D.key };
    const source = await read('/journal_accounts.json', old, 'JournalAccount');
    const target = await read('/journal_accounts.json', dest, 'JournalAccount');
    const folders = await read('/journal_cats.json', dest, 'JournalCat');
    const site = await api('GET', '/site_info.json', null, dest);
    if (site.st !== 200 || !site.js?.data?.Site?.currency_code) mapError('ما قدرناش نتأكد من العملة الأساسية للشركة الجديدة.', 'Target base currency could not be verified.');
    if(window.__MIG?.tgt!==-3) mapError('اختار دليل دفترة الجديد قبل المراجعة.', 'The selected mapping does not use the destination Daftra chart.');
    const picks = P?.B?.accts || [];
    const sig = JSON.stringify([PK(), site.js.data.Site.currency_code, source.map(a=>[a.id,a.code,a.name,a.type]).sort(), target.map(a=>[a.id,a.code,a.name,a.type,a.disabled,a.is_hidden,a.journal_cat_id]).sort(), folders.map(a=>[a.id,a.code,a.name,a.journal_cat_id]).sort(), picks.map(a=>[a.code,a.sel]).sort()]);
    return { source, sourceIds:indexOn(source,a=>String(a.id)), sourceCodes:indexOn(source,a=>String(a.code)), targetCodes:indexOn(target,a=>String(a.code)), targetIds:indexOn(target,a=>String(a.id)), targetNames:indexOn(target,a=>nrm(a.name).toLowerCase()), folders:indexOn(folders,a=>String(a.code)), picks:indexOn(picks,a=>String(a.code)), reverse:indexOn(picks.filter(a=>!['NEW','SKIP'].includes(a.sel)),a=>String(a.sel)), base:site.js.data.Site.currency_code, sig, old, dest };
  }
  function prepare(source, item, cx) {
    if (!item || !source || source.error || (item.id && String(source.id) !== item.id) || ![0,'0'].includes(source.draft)) mapError('القيد الأصلي مش متحقق أو لسه مسودة.', 'Source journal is missing, unverified or still a draft.');
    if (!source.lines?.length) mapError('دفترة ما رجّعتش أسطر القيد الأصلي.', 'Source lines were not returned.');
    if (!item.codeSet?.size) mapError('مفيش أكواد مصدر مؤكدة للقيد.', 'No verified source account codes for this journal.');
    const map = new Map(), pairs = [], occupied = new Map();
    for (const l of source.lines) {
      if (['tax_id','cost_center_id','cost_center_ids','cost_centers'].some(k => { const v=l[k]; return Array.isArray(v) ? v.length>0 : v != null && ![false,0,'0',''].includes(v); })) mapError('القيد فيه ضريبة أو مركز تكلفة محتاج ربط منفصل.', 'Tax or cost center needs a separate accounting mapping.');
      const sid = String(l.journal_account_id); if (map.has(sid)) continue;
      const srcs = cx.sourceIds.get(sid) || [], x = srcs[0], code = String(x?.code ?? '');
      const bad = (ar,en) => mapError((code ? 'حساب '+code+': ' : '')+ar,(code ? 'Account '+code+': ' : '')+en);
      if (srcs.length !== 1 || !code || cx.sourceCodes.get(code)?.length !== 1) bad('معرّف أو كود المصدر ناقص أو مكرر.', 'Missing or duplicate source account ID/code.');
      if (!item.codeSet.has(code)) bad('ظهر حساب جديد في تفاصيل القيد بعد قراءة القائمة. اقرا المصدر تاني.', 'Detailed source account is not in the scanned journal; refresh the source.');
      const route = cx.picks.get(code) || [];
      if (cx.folders.has(code) && (!route.length || !route[0].sel || route[0].sel==='NEW')) bad('نفس الكود موجود كمجلد في الهدف، مش حساب ترحيل.', 'The same code is a destination folder, not a posting account.');
      if (route.length !== 1 || !route[0].sel || ['NEW','SKIP'].includes(route[0].sel)) bad('مفيش ربط واحد مؤكد في الدليل الجديد.', 'No unique mapped destination.');
      const tcode = String(route[0].sel), targets = cx.targetCodes.get(tcode) || [], y=targets[0];
      if (cx.folders.has(tcode)) bad('الكود المختار مجلد أو متعارض مع مجلد، مش حساب ترحيل مؤكد.', 'Selected code is a folder or conflicts with a folder.');
      if (targets.length !== 1 || cx.targetIds.get(String(y?.id))?.length !== 1 || !ident(y?.id)) bad('حساب الهدف ناقص أو الكود/المعرّف مكرر.', 'Missing or duplicate destination account code/ID.');
      if (!active(y)) bad('حساب الهدف مقفول أو حالته مش مؤكدة.', 'Destination account is disabled, hidden or its status is unknown.');
      if (!['0','1'].includes(String(x.type)) || String(x.type) !== String(y.type)) bad('طبيعة مدين/دائن مختلفة أو مش مؤكدة.', 'Debit/credit nature differs or is unverified.');
      const nm = nrm(x.name).toLowerCase(), sameName = cx.targetNames.get(nm) || [], sameCode = cx.targetCodes.get(code) || [];
      if (!nm || sameName.length !== 1 || sameName[0] !== y || (sameCode.length && (sameCode.length !== 1 || sameCode[0] !== y))) bad('الاسم والكود بيدلوا على حسابات مختلفة، أو الاسم مكرر/مش مطابق. راجع الربط.', 'Code/name disagree, or exact name is missing/ambiguous. Review mapping.');
      if ((cx.reverse.get(tcode) || []).length !== 1 || (occupied.has(String(y.id)) && occupied.get(String(y.id)) !== sid)) bad('أكتر من حساب مصدر مربوط بنفس حساب الهدف.', 'Several source accounts select the same destination.');
      occupied.set(String(y.id),sid); map.set(sid,y.id); pairs.push({sourceCode:code,targetCode:tcode,targetId:y.id});
    }
    if (new Set(pairs.map(x=>x.sourceCode)).size!==item.codeSet.size) mapError('قائمة حسابات القيد اتغيرت بعد القراءة.', 'Source journal account set changed since it was read.');
    try { return { ...window.DaftraCurrencyPreview.make({source,targetBase:cx.base,date:item.date,description:item.description,mapping:map}), pairs }; }
    catch(e) {
      const msg = e.message;
      if (/rate|currenc/i.test(msg)) mapError('عملة القيد أو العملة الأساسية أو سعر الصرف مش متحقق. ما اتعملش أي تحويل.', msg);
      if (/amount|balance|totals|debit|credit|line/i.test(msg)) mapError('أسطر القيد أو مبالغ المدين والدائن ناقصة، مش متوازنة أو مش مطابقة للأصل.', msg);
      mapError('تعذر تجهيز القيد من الأصل. مفيش إرسال.', msg);
    }
  }
  async function lookupPreview(item, cx) {
    const source = await single(item.id,cx.old);
    return prepare(source,item,cx);
  }
  async function inspectPilot(no, id, P) {
    const usable = queue(P).filter(x => x.no === no);
    const item = usable.length === 1 ? usable[0] : null;
    const source = item ? await single(item.id,{sub:D.ssub,key:D.skey}) : await findSource(no);
    const target = id ? (ident(id) ? await single(id) : await findByNumber(id,{sub:D.sub,key:D.key})) : null;
    let currencyCorrected;
    try {
      if(!item) mapError('رقم القيد مش موجود مرة واحدة في الفترة المختارة.', 'Source number is not unique inside the current filter.');
      currencyCorrected=prepare(source,item,await mappingContext(P));
    } catch(e) { currencyCorrected={blocked:e.message}; }
    return {source,target,currencyCorrected};
  }
  async function compareCharts() {
    const get = async co => {
      const cats = await readAll('/journal_cats.json', co);
      const accts = await readAll('/journal_accounts.json', co);
      if (cats.err || accts.err) throw new Error('Could not verify both account and category lists');
      return { cats: cats.out.map(x => x.JournalCat || x), accts: accts.out.map(x => x.JournalAccount || x) };
    };
    const a = await get({ sub: D.ssub, key: D.skey }), b = await get({ sub: D.sub, key: D.key });
    const key = x => nrm(x).toLowerCase();
    const pathOf = (cats, start) => {
      const path = [], seen = new Set(); let id = String(start);
      while (ident(id) && !seen.has(id)) {
        seen.add(id); const ms = cats.filter(c => String(c.id) === id);
        if (ms.length !== 1 || !ms[0].name || !ms[0].code) return null;
        path.unshift({ code: String(ms[0].code), name: ms[0].name, type: ms[0].type }); id = String(ms[0].journal_cat_id);
      }
      return id === '-1' ? path : null;
    };
    const compare = (from, to, other, allSource, tree, isCat) => {
      const counts = { matched: 0, missing: 0, ambiguous: 0, review: 0 }, rows = [], used = new Set();
      for (const x of from) {
        const code = String(x.code), explicit = !isCat && window.__MIG?.ov?.[code];
        const byCode = to.filter(y => String(y.code) === String(explicit || code));
        const byName = to.filter(y => key(y.name) === key(x.name));
        const matches = explicit ? byCode : [...new Set([...byCode, ...byName])];
        const kindConflict = other.filter(y => String(y.code) === String(explicit || code));
        const sourcePath = pathOf(a.cats, x.journal_cat_id);
        const base = { code, name: x.name, sourceType: x.type, sourcePath, approvedMapping: explicit || undefined };
        const add = (k, extra) => { counts[k]++; if (k !== 'matched' || ['510', '2214', '2215', '4204'].includes(code)) rows.push({ status: k, ...base, ...extra }); };
        if (!ident(x.id) || !x.name || !x.code || allSource.filter(y => String(y.code) === code).length !== 1 || matches.length > 1 || (matches.length === 1 && from.filter(y => String(y.code) === code || key(y.name) === key(x.name)).length > 1 && !explicit && byCode.length !== 1)) { add('ambiguous', { candidates: matches.map(y => [y.code, y.name]) }); continue; }
        if (kindConflict.length) { add('review', { reason: 'Account/category difference: verify intended ledger vs folder classification; no automatic change.', otherKind: kindConflict.map(y => [y.code, y.name]), candidates: matches.map(y => [y.code, y.name]) }); continue; }
        if (!matches.length) { add('missing', { reason: 'No match under the current mapping, code or exact name.' }); continue; }
        const y = matches[0]; const peers = from.filter(z => { const zc = String(z.code), override = !isCat && window.__MIG?.ov?.[zc]; return String(y.code) === String(override || zc) || (!override && key(y.name) === key(z.name)); });
        if (peers.length > 1) { add('ambiguous', { reason: 'Multiple source rows may share one target row', targetCode: y.code, sourceCodes: peers.map(z => z.code) }); continue; }
        used.add(String(y.id)); const targetPath = pathOf(tree, y.journal_cat_id), reasons = [];
        if (!['0', '1'].includes(String(x.type)) || String(x.type) !== String(y.type)) reasons.push('Type differs or is unavailable');
        if (!sourcePath || !targetPath || JSON.stringify(sourcePath.map(z => [z.code, key(z.name), String(z.type)])) !== JSON.stringify(targetPath.map(z => [z.code, key(z.name), String(z.type)]))) reasons.push('Ancestry differs or is unresolved; review accounting intent');
        if (key(x.name) !== key(y.name) || (!explicit && code !== String(y.code))) reasons.push('Name or code differs');
        add(reasons.length ? 'review' : 'matched', { targetCode: y.code, targetName: y.name, targetType: y.type, targetPath, reasons });
      }
      const collidingTargets = new Map();
      for (const x of from) {
        const code = String(x.code), explicit = !isCat && window.__MIG?.ov?.[code];
        const hits = to.filter(y => String(y.code) === String(explicit || code) || (!explicit && key(y.name) === key(x.name)));
        if (hits.length !== 1) continue;
        const id = String(hits[0].id); if (!collidingTargets.has(id)) collidingTargets.set(id, []); collidingTargets.get(id).push(code);
      }
      const manyToOne = [...collidingTargets].filter(([, codes]) => codes.length > 1).map(([id, sourceCodes]) => ({ targetCode: to.find(y => String(y.id) === id).code, sourceCodes }));
      return { sourceCount: from.length, targetCount: to.length, counts, issuesAndSpotChecks: rows, manyToOne, targetNotConfirmedMapped: to.filter(y => !used.has(String(y.id))).map(y => ({ code: y.code, name: y.name })) };
    };
    const all = a.cats.concat(a.accts);
    return { note: 'Read-only browser comparison. Type 0 = credit; 1 = debit. Matching alone does not establish correct accounting. Folder-vs-ledger or path differences call for review, not automatic changes.', accounts: compare(a.accts, b.accts, b.cats, all, b.cats, false), categories: compare(a.cats, b.cats, b.accts, all, b.cats, true) };
  }
  function savedMatches(x,id,v) {
    if (!x || x.error || String(x.id)!==String(id) || ![1,'1'].includes(x.draft) || !sameHeader(x,v.body.Journal) || !Array.isArray(x.lines) || x.lines.length!==v.expected.lineCount) return false;
    const w = v.expected;
    const num = n=> n!==null && n!==undefined && n!=='' && /^\d+(?:\.\d+)?$/.test(String(n));
    if (x.currency_code!==w.journalCurrency || x.local_currency_code!==w.baseCurrency || !num(x.currency_rate) || Number(x.currency_rate)!==w.rate) return false;
    if (!num(x.total_debit) || !num(x.total_credit) || Number(x.total_debit)!==w.baseDebit || Number(x.total_credit)!==w.baseCredit) return false;
    for(const l of x.lines) if (!ident(l.journal_account_id)|| !['debit','credit','currency_debit','currency_credit'].every(k=>num(l[k]))) return false;
    if (fmtLines(x.lines,'currency_debit','currency_credit')!==fmtLines(v.body.JournalTransaction,'currency_debit','currency_credit')) return false;
    const lk=(lines,cols)=>lines.map(l=>JSON.stringify([String(l.journal_account_id),...cols.map(k=>Number(l[k])),nrm(l.description)])).sort().join('\n');
    return lk(x.lines,['currency_debit','currency_credit','debit','credit'])===lk(v.baseLines,['currency_debit','currency_credit','debit','credit']);
  }
  const LG = (e, st, id, n) => D.log.push([T('قيد (مسودة)', 'journal (draft)'), e.no, st, id || '', n || '']);
  async function headers(date,co) {
    const dt=encodeURIComponent(date), r=await readAll('/journals.json?date_from='+dt+'&date_to='+dt,co,null,true);
    if (r.err) mapError('ما قدرناش نراجع قيود اليوم في الشركة الجديدة. مفيش إرسال.', 'Cannot verify destination journals for the date.');
    const out=r.out.map(x=>x.Journal||x);
    if(out.some(x=>!ident(x.id)||!x.date||typeof x.description!=='string')) mapError('بيانات قائمة القيود ناقصة. مفيش إرسال.', 'Target journal list has incomplete identity fields.');
    return out;
  }
  // Single journal POST callsite. No caller can supply a prebuilt or legacy body.
  async function postValidated(item,cx) {
    const v=await lookupPreview(item,cx);
    if (v.foreign) mapError('رفع قيد بعملة أجنبية مقفول لحد ما نتأكد إن دفترة بتطبّق السعر اليدوي.', 'Foreign-currency writes are locked until the destination manual FX setting is verified.');
    const before=await headers(item.date,cx.dest);
    if (before.some(x=>possibleDuplicate(x,v.body.Journal))) { setHold(); mapError('فيه قيد بنفس التاريخ والبيان. راجعه قبل أي محاولة تانية.', 'Existing journal has the same date and description. No new write.'); }
    let id='';
    // Independent arm token is required as well as the disabled-by-default build flag.
    if (!JOURNAL_WRITES_ENABLED || !D.tst || window.__MIG?.tgt!==-3 || arm !== cx.sig || D.skey!==cx.old.key || D.key!==cx.dest.key || D.readPK !== PK() || sameCo() || onHold()) mapError('الإرسال مقفول.', 'Sending is locked.');
    const pending = pendingKey();
    localStorage.setItem(pending, '1'); // Crash/reload must not permit a second attempt.
    const r=await api('POST','/journals.json',v.body,cx.dest);
    if (r.st>=200&&r.st<300&&ident(r.js?.id)&&!before.some(x=>String(x.id)===String(r.js.id))) {
      id=String(r.js.id); const x=await single(id,cx.dest);
      if(savedMatches(x,id,v)) return {id,verified:true,validation:v,pending};
    } else {
      try { const after=await headers(item.date,cx.dest); const hits=after.filter(x=>possibleDuplicate(x,v.body.Journal)&&!before.some(z=>String(z.id)===String(x.id))); if(hits.length===1){id=String(hits[0].id); await single(id,cx.dest);} } catch(_) {}
    }
    setHold();
    return {id,verified:false,st:r.st};
  }
  async function pushN(P, n) {
    if (D.busy || !JOURNAL_WRITES_ENABLED || !guard() || onHold()) return;
    const previous=pilot; pilot=null; D.testPK=''; arm=null;
    if (!n && (!previous || previous.pk!==PK() || previous.skey!==D.skey || previous.key!==D.key)) { D.msg=T('لازم قيد تجريبي متحقق في نفس الجلسة.', 'A verified pilot in this session is required.'); rr();return; }
    D.busy=true; D.msg=T('بنراجع الربط وأسطر القيد الأصلي...', 'Checking accounts and original journal lines...'); rr();
    let emitting=false;
    try {
      if(D.sourceListIncomplete) mapError('قراءة قائمة المصدر كانت ناقصة. مفيش رفع.', 'Source list contained incomplete journals or unknown accounts. No upload.');
      const cx=await mappingContext(P), items=queue(P);
      if(!n && (cx.sig!==previous.sig || previous.queue!==JSON.stringify(items.map(x=>x.id)) || !savedMatches(await single(previous.id,cx.dest),previous.id,previous.validation))) mapError('الدليل أو الربط أو الفترة اتغيرت. لازم مراجعة جديدة.', 'Chart, mapping or date selection changed; verification is no longer valid.');
      const todo=items.filter(x=>!D.done[x.ek]);
      if(!todo.length) mapError('مفيش قيود جديدة جاهزة للمراجعة.', 'No new journals to validate.');
      const batch=n?todo.slice(0,1):todo;
      for (const e of batch) { const v=await lookupPreview(e,cx); if(v.foreign) mapError('رفع قيد بعملة أجنبية موقوف.', 'Foreign-currency writes are locked pending target FX verification.'); }
      arm=cx.sig;
      for (const e of batch) {
        emitting=true;
        const state=await postValidated(e,cx);
        if(!state.verified) { LG(e,'مراجعة',state.id,T('النتيجة مش مؤكدة، رد دفترة: ', 'Unverified result, Daftra response: ')+state.st+T('. مفيش إعادة إرسال.', '. No retry.')); mapError('وقفت: المسودة مش متحققة. مفيش إعادة ولا رفع باقي القيود.', 'Stopped: saved draft unverified. No retry or further writes.'); }
        D.done[e.ek]={no:e.no,id:state.id,verified:1};saveDone();localStorage.removeItem(state.pending);LG(e,'تم',state.id,T('تمت مطابقة الأسطر والمبالغ والعملات بالقراءة من دفترة.', 'Saved draft readback matched lines, amounts and currencies.'));
        if(n===1) { D.testPK=PK(); pilot={stamp:configStamp(P),pk:PK(),id:state.id,validation:state.validation,skey:cx.old.key,key:cx.dest.key,sig:cx.sig,queue:JSON.stringify(items.map(x=>x.id))}; }
      }
      D.msg=T('اتأكدت من المسودة بالقراءة من دفترة.', 'Draft verified by reading it back from Daftra.');
    } catch(e) { if(emitting) setHold(); D.msg=e.message; }
    finally { arm=null;D.busy=false;rr(); }
  }
  const rr = () => { if (window.__render) window.__render(); };
  const csvq = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function dl(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function view() {
    let h = '<div class="card"><h3>' + T('نقل مباشر من شركة دفترة لشركة دفترة', 'Direct Daftra to Daftra transfer') + '</h3>';
    if (JOURNAL_WRITES_ENABLED) h += box('<b>' + T('بسيط: ', 'Simple: ') + '</b>' + T('اكتب اسم الشركة القديمة ومفتاحها، واسم الشركة الجديدة ومفتاحها، وبعدين دوس «ابدأ». الأداة بتقرا الشركتين لوحدها (من غير ملفات)، وتقترحلك الربط، وانت بتراجع وتوافق، وبعدها بتنقل القيود كمسودات.', 'Enter both companies and press Start.'), '#eff6ff');
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px">' +
      '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px"><b>' + T('١. الشركة القديمة (اللي هنقل منها)', '1. Old company') + '</b><label style="display:block">' + T('اسم الشركة (قبل .daftara.com)', 'Subdomain') + '<input id="df-ssub" dir="ltr" value="' + esc(D.ssub) + '" style="width:100%"></label><label style="display:block">' + T('مفتاح API', 'API key') + '<input id="df-skey" type="password" autocomplete="off" dir="ltr" value="' + esc(D.skey) + '" style="width:100%"></label></div>' +
      '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px"><b>' + T('٢. الشركة الجديدة (اللي هننقل ليها)', '2. New company') + '</b><label style="display:block">' + T('اسم الشركة (قبل .daftara.com)', 'Subdomain') + '<input id="df-sub" dir="ltr" value="' + esc(D.sub) + '" style="width:100%"></label><label style="display:block">' + T('مفتاح API', 'API key') + '<input id="df-key" type="password" autocomplete="off" dir="ltr" value="' + esc(D.key) + '" style="width:100%"></label></div></div>';
    if (JOURNAL_WRITES_ENABLED) h += '<div style="font-size:12px;color:#92400e;margin:6px 0">' + T('مفتاح الشركة الجديدة لازم يكون بصلاحية <b>Manage Journal Accounts</b> (علشان تتنشأ الحسابات الناقصة). المفاتيح بتفضل في الصفحة بس وبتضيع لما تقفلها. مفيش حاجة بتتكتب في الشركة القديمة أبدًا (قراءة فقط).', 'New key needs Manage Journal Accounts.') + '</div>';
    if (JOURNAL_WRITES_ENABLED) h += box(T('⚠ مرحلة التجربة: الرفع المباشر اتجرّب على بيئة تجريبية (mock) بس، ولسه ما اتجرّبش على دفترة حقيقية. جرّب على شركة تجريبية الأول، وما تشغّلوش على شركة حقيقية لحد ما نقولك.', 'Test phase: use a test company only.'), '#fef3c7') + '<label style="display:block;margin:6px 0;font-size:13px"><input type="checkbox" id="df-tst"' + (D.tst ? ' checked' : '') + '> ' + T('الشركة الجديدة دي شركة تجريبية', 'The new company is a TEST company') + '</label>';
    if (!JOURNAL_WRITES_ENABLED) h += box(T('نسخة فحص فقط. مفيش إرسال أو تعديل على دفترة.', 'Read-only review build. Nothing will be sent or changed in Daftra.'), '#eff6ff');
    h += '<button class="btn" id="df-read" style="background:#0b6e4f;color:#fff;font-size:15px"' + (D.busy ? ' disabled' : '') + '>' + T('▶ ابدأ (قراءة الشركتين فقط، مفيش كتابة)', 'Start (read only)') + '</button>';
    h += '<p><button class="btn" id="df-compare-chart"' + (D.busy ? ' disabled' : '') + '>' + T('قارن الدليلين (قراءة فقط)', 'Compare charts (read only)') + '</button></p>';
    if (D.chartDiag) {
      if (D.chartDiag.error) h += box(esc(D.chartDiag.error), '#fee2e2');
      else {
        const c = D.chartDiag.accounts.counts;
        h += box(T('الحسابات: ' + c.matched + ' مطابق، ' + c.missing + ' من غير مقابل، ' + c.ambiguous + ' ربط ملتبس، ' + c.review + ' محتاجة مراجعة.', 'Accounts: ' + c.matched + ' matched, ' + c.missing + ' missing, ' + c.ambiguous + ' ambiguous, ' + c.review + ' for review.'), '#eff6ff');
        h += '<details><summary>' + T('تفاصيل الحسابات والمجلدات', 'Account and folder details') + '</summary><pre dir="ltr" style="max-height:350px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere">' + esc(JSON.stringify(D.chartDiag, null, 2)) + '</pre></details>';
      }
    }
    if (D.msg) h += box(esc(D.msg), '#f1f5f9');
    if (D.src) h += box(T('الشركة القديمة: ' + D.src.acc + ' حساب، و' + D.src.nj + ' قيد (' + D.src.lines + ' سطر)' + (D.src.nd ? '، وقيود مسودة اتخطت: ' + D.src.nd : '') + (D.src.na ? '، منها قيود تلقائية من الفواتير والمدفوعات: ' + D.src.na : '') + (D.src.nbad ? '، سطور بحساب مجهول اتخطت: ' + D.src.nbad : '') + '.', 'Source read.'), '#ecfdf5');
    const B = window.__MIGB && window.__MIGB(), P = window.__QPLAN && window.__QPLAN();
    if (pilot && (pilot.stamp!==configStamp(P) || pilot.pk!==PK() || pilot.key!==D.key || pilot.skey!==D.skey)) { pilot=null;D.testPK=''; }
    if (!B) return h + box(T('دوس «ابدأ». (لو عندك ملفات دفتر يومية محمّلة قبل كده، تقدر تسيب خانات الشركة القديمة فاضية.)', 'Press Start.'), '#f1f5f9') + '</div>';
    if (!D.read) return h + box(T('اكتب بيانات الشركة الجديدة ودوس «ابدأ» علشان تظهر المراجعة.', 'Enter the new company.'), '#f1f5f9') + '</div>';
    const link = B.accts.filter(a => a.sel !== 'NEW' && a.sel !== 'SKIP'), nw = B.accts.filter(a => a.sel === 'NEW');
    h += '<div style="font-size:13px;line-height:1.9">' + T('حسابات المصدر: ', 'Source accounts: ') + '<b>' + B.accts.length + '</b> | ' + T('اقتراحات ربط مش متحققة: ', 'Unverified mapping suggestions: ') + '<b style="color:#15803d">' + link.length + '</b> | ' + T('محتاجة إنشاء: ', 'to create: ') + '<b style="color:#b45309">' + nw.length + '</b> | ' + T('اتنشأت: ', 'created: ') + '<b>' + Object.keys(D.cre).length + '</b></div>';
    // AI suggestions are not available in the mapping review.
    if (false) h += '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin:8px 0;font-size:13px"><b>' + T('اقتراح الذكاء الاصطناعي (اختياري)', 'AI suggestions (optional)') + '</b><div style="color:#92400e;font-size:12px">' + T('مقفول افتراضيًا. بيبعت لـ Google Gemini (المجاني) أسماء الحسابات وتصنيفها بس، من غير أي أرقام أو مبالغ، والنسخة المجانية ممكن Google تستخدم اللي بيتبعت فيها. الربط بالقواعد (نفس الاسم أو متشابه) شغال في كل الأحوال، والذكاء بيقترح بس للحسابات اللي القواعد ما لقيتلهاش مقابل، وانت اللي بتقبل.', 'Names only.') + '</div><label><input type="checkbox" id="df-ai"' + (D.ai ? ' checked' : '') + '> ' + T('شغّل الذكاء الاصطناعي', 'Enable AI') + '</label> ' + (D.ai ? '<button class="btn" id="df-airun"' + (!JOURNAL_WRITES_ENABLED || D.busy ? ' disabled' : '') + '>' + T('اقترح للحسابات الناقصة (' + nw.length + ')', 'Suggest') + '</button>' : '') + (D.aiMsg ? '<div>' + esc(D.aiMsg) + '</div>' : '') + (Object.keys(D.sug).length ? '<div style="max-height:220px;overflow:auto"><table style="width:100%;font-size:12px;border-collapse:collapse">' + B.accts.filter(x => D.sug[x.code]).map(x => { const o = D.sug[x.code]; return '<tr><td>' + esc(x.code + ' ' + x.name) + '</td><td>' + (o.to ? T('= حساب موجود ', '= existing ') + esc(o.to + ' ' + o.name) : T('ينشأ تحت ', 'create under ') + esc(o.pname)) + '</td><td><button class="btn" data-dfa="' + esc(x.code) + '">' + T('اقبل', 'Accept') + '</button></td></tr>'; }).join('') + '</table><button class="btn" id="df-aiall" style="margin-top:4px">' + T('اقبل كل الاقتراحات', 'Accept all') + '</button></div>' : '') + '</div>';
    if (link.some(a => a.conf === 'mid')) h += '<details><summary style="cursor:pointer">' + T('ربط بتشابه فقط، راجعه (' + link.filter(a => a.conf === 'mid').length + ')', 'Similar-name matches') + '</summary><div style="max-height:220px;overflow:auto;font-size:12px">' + link.filter(a => a.conf === 'mid').map(a => esc(a.code + ' ' + a.name) + ' ← ' + esc(a.sel) + ' (' + esc(a.why) + ')').join('<br>') + '</div></details>';
    const pl = createPlan(B);
    if (ACCOUNT_CREATION_ENABLED && pl.length) {
      h += '<h4>' + T('٢. حسابات هتتنشأ في الشركة الجديدة (' + pl.length + ')', '2. Accounts to create') + '</h4><div style="max-height:300px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th>' + T('حساب المصدر', 'Source') + '</th><th>' + T('الكود الجديد', 'New code') + '</th><th>' + T('المجلد الأب', 'Parent folder') + '</th><th>' + T('النوع', 'Type') + '</th></tr>' + pl.map(x => '<tr><td>' + esc(x.src + ' ' + x.name) + '</td><td dir="ltr">' + esc(x.code) + (x.shifted ? ' <small>(الكود الأصلي مستخدم)</small>' : '') + '</td><td><select data-dfp="' + esc(x.src) + '"><option value="">' + T('— اختار —', '— pick —') + '</option>' + D.cats.map(c => '<option value="' + c.id + '"' + (+x.cat === +c.id ? ' selected' : '') + '>' + esc(c.code + ' ' + c.name) + '</option>').join('') + '</select></td><td>' + (x.type ? T('مدين', 'Debit') : T('دائن', 'Credit')) + '</td></tr>').join('') + '</table></div>';
      const np = pl.filter(x => !x.cat).length; if (np) h += box(T(np + ' حساب من غير مجلد أب: اختار مجلد ليهم، وإلا مش هيتنشئوا.', 'Pick a parent'), '#fee2e2');
      h += '<div class="row" style="gap:8px;margin-top:6px"><input id="df-yes" placeholder="' + T('اكتب: نعم', 'type: yes') + '" style="width:110px"><button class="btn" id="df-create" style="background:#b45309;color:#fff"' + (!JOURNAL_WRITES_ENABLED || D.busy ? ' disabled' : '') + '>' + T('٣. إنشاء الحسابات الناقصة في دفترة', '3. Create accounts') + '</button></div>';
    } else if (ACCOUNT_CREATION_ENABLED) h += box(T('مفيش حسابات ناقصة.', 'Nothing to create.'), '#ecfdf5');
    if (P && JOURNAL_WRITES_ENABLED) {
      const es = queue(P), left = es.filter(e => !D.done[e.ek]);
      h += box(T('مرشحين للفحص حسب الفترة: ' + left.length + ' (مش معناه إنهم جاهزين للرفع).', 'Candidates in date selection: ' + left.length + ' (not yet validated).'), '#eff6ff');
      h += '<div' + (!JOURNAL_WRITES_ENABLED ? ' hidden' : '') + ' class="row" style="gap:8px;margin-top:6px;' + (!JOURNAL_WRITES_ENABLED ? 'display:none' : '') + '"><button class="btn" id="df-one"' + (!JOURNAL_WRITES_ENABLED || D.busy || onHold() || !left.length ? ' disabled' : '') + '>' + T('قيد تجريبي واحد (مسودة)', 'Push ONE test draft') + '</button><input id="df-yes2" placeholder="' + T('اكتب: نعم', 'type: yes') + '" style="width:110px"><button class="btn" id="df-all" style="background:#0b6e4f;color:#fff"' + (!JOURNAL_WRITES_ENABLED || D.busy || onHold() || !pilot || D.testPK !== PK() ? ' disabled' : '') + '>' + T('رفع كل المتبقي (' + left.length + ')', 'Push all remaining') + '</button></div>';
      if (!pilot || D.testPK !== PK()) h += '<div style="font-size:12px;color:#92400e">' + T('زر «رفع الكل» مقفول لحد ما قيد تجريبي ينجح في الجلسة دي للشركتين دول، وتراجعه في دفترة.', 'Locked until the test entry succeeds.') + '</div>';
    }
    if (D.ssub && D.skey && D.read && D.readPK === PK()) {
      h += '<h4>' + T('فحص القيد (قراءة فقط)', 'Inspect a journal (read only)') + '</h4><div class="row" style="gap:8px"><label>' + T('رقم القيد الأصلي', 'Source journal number') + ' <input id="df-inspect-no" dir="ltr" value="' + esc(D.inspectNo || '') + '"></label><label>' + T('رقم المسودة أو المعرّف الرقمي (اختياري)', 'Target draft number or numeric ID (optional)') + ' <input id="df-inspect-id" dir="ltr" value="' + esc(D.inspectId || '') + '"></label><button class="btn" id="df-inspect"' + (D.busy ? ' disabled' : '') + '>' + T('اقرأ واعرض الطلب من غير إرسال', 'Read and preview without sending') + '</button></div>';
      if (D.diag?.currencyCorrected) {
        const cc = D.diag.currencyCorrected, x = cc.expected;
        if (cc.blocked) h += box(T('القيد موقوف: ', 'Journal blocked: ') + esc(cc.blocked), '#fee2e2');
        else if (x) h += box(T('معاينة مصححة (من غير إرسال): ', 'Corrected preview (not sent): ') + '<bdi>' + esc(x.journalDebit + ' / ' + x.journalCredit + ' ' + x.journalCurrency + ' | ' + x.baseDebit + ' / ' + x.baseCredit + ' ' + x.baseCurrency + ' | ' + x.rate) + '</bdi>' + (cc.foreign ? '<br>' + T('لازم نتأكد إن الشركة الجديدة بتطبّق سعر الصرف اليدوي قبل أي تجربة.', 'Verify that the target applies the manual exchange rate before any live test.') : ''), '#eff6ff');
      }
      if (D.diag) h += '<details><summary>' + T('تفاصيل القيد والمعاينة', 'Journal and preview details') + '</summary><pre dir="ltr style="max-height:350px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere">' + esc(JSON.stringify(D.diag, null, 2)) + '</pre></details>';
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
    if ($('df-read')) $('df-read').onclick = async () => { ['sub', 'key', 'ssub', 'skey'].forEach(k => { const el = $('df-' + k); if (el) D[k] = el.value.trim(); }); if (!D.sub || !D.key) { D.msg = T('اكتب اسم الشركة الجديدة ومفتاحها.', 'Enter the new company.'); rr(); return; } if (sameCo()) { D.read = false; D.src = null; window.__DFSRC = false; D.msg = SAMEMSG(); rr(); return; } D.busy = true; D.src = null; window.__DFSRC = false; D.testPK = ''; pilot=null; D.diag = null; D.chartDiag = null; D.inspectNo = ''; D.inspectId = ''; D.cre = {}; D.read = false; D.log = []; if (D.ssub && D.skey) { const e = await readSource(); if (e) { D.busy = false; D.msg = e; rr(); return; } } else if (D.ssub || D.skey) { D.busy = false; D.msg = T('اكتب اسم الشركة القديمة ومفتاحها مع بعض، أو سيبهم فاضيين لو هتستخدم ملفات.', 'Both or none.'); rr(); return; } rr(); await sleep(400); if (await readChart()) { D.done = loadDone(); rr(); } };
    if ($('df-ai')) $('df-ai').onchange = e => { D.ai = e.target.checked; rr(); };
        const acc1 = c => { const o = D.sug[c]; if (!o) return; if (o.to) { window.__MIG.ov[c] = o.to; } else if (o.parent) { D.pick[c] = String(o.parent); } delete D.sug[c]; };
    document.querySelectorAll('[data-dfa]').forEach(b => b.onclick = () => { acc1(b.dataset.dfa); rr(); });
    if ($('df-aiall')) $('df-aiall').onclick = () => { Object.keys(D.sug).forEach(acc1); rr(); };
    document.querySelectorAll('[data-dfp]').forEach(s => s.onchange = () => { D.pick[s.dataset.dfp] = s.value; rr(); });
    if ($('df-create')) $('df-create').onclick = () => { const B = window.__MIGB(); if (!$('df-yes') || $('df-yes').value.trim() !== 'نعم') { D.msg = T('اكتب كلمة «نعم» الأول عشان توافق على إنشاء الحسابات.', 'Type yes.'); rr(); return; } createAll(B); };
    if ($('df-one')) $('df-one').onclick = async () => { if ($('df-yes2')?.value.trim() !== 'نعم') { D.msg=T('اكتب «نعم» قبل إرسال القيد التجريبي فقط.', 'Type yes before sending the single test draft.'); rr(); return; } const P = window.__QPLAN(); if (P) return await pushN(P, 1); };
    if ($('df-all')) $('df-all').onclick = async () => { if (!$('df-yes2') || $('df-yes2').value.trim() !== 'نعم') { D.msg = T('اكتب «نعم» للموافقة على رفع الباقي كمسودات.', 'Type yes.'); rr(); return; } const P = window.__QPLAN(); if (P) return await pushN(P, 0); };
    if ($('df-compare-chart')) $('df-compare-chart').onclick = async () => {
      if (D.busy) return;
      ['sub', 'key', 'ssub', 'skey'].forEach(k => { const el = $('df-' + k); if (el) D[k] = el.value.trim(); });
      if (!D.ssub || !D.skey || !D.sub || !D.key || sameCo()) { D.chartDiag = { error: sameCo() ? SAMEMSG() : T('اكتب اسم كل شركة ومفتاحها.', 'Enter both companies and their keys.') }; rr(); return; }
      D.busy = true; D.chartDiag = null; rr();
      try { D.chartDiag = await compareCharts(); }
      catch (_) { D.chartDiag = { error: T('ما قدرتش أقرأ الدليلين بالكامل. مفيش نتيجة مؤكدة.', 'Both complete charts could not be read. No verified comparison.') }; }
      finally { D.busy = false; rr(); }
    };
    if ($('df-inspect')) $('df-inspect').onclick = async () => {
      if (D.busy || D.readPK !== PK() || sameCo()) return;
      D.inspectNo = $('df-inspect-no').value.trim(); D.inspectId = $('df-inspect-id').value.trim();
      if (!D.inspectNo || (D.inspectId.length > 64)) { D.diag = { error: T('اكتب رقم القيد الأصلي ورقم المسودة لو موجود.', 'Enter the source journal number and, if available, the target draft number.') }; rr(); return; }
      D.busy = true; D.diag = null; rr();
      try { D.diag = await inspectPilot(D.inspectNo, D.inspectId, window.__QPLAN()); }
      catch (_) { D.diag = { error: T('القراءة غير مؤكدة.', 'Readback could not be verified.') }; }
      finally { D.busy = false; rr(); }
    };
    if ($('df-log')) $('df-log').onclick = () => dl('transfer-results.csv', [['العملية', 'البند', 'الحالة', 'رقم في دفترة', 'ملاحظة']].concat(D.log).map(r => r.map(csvq).join(',')).join('\r\n'), 'text/csv');
    if ($('df-state')) $('df-state').onclick = () => dl('transfer-state.json', JSON.stringify({ pair: PK(), done: D.done, created: D.cre }, null, 1), 'application/json');
  }
  window.__DFP = D;
  E.tabs.push(['dfp', '🚀 نقل مباشر إلى دفترة']); E.views.dfp = view; E.binds.dfp = bind;
})();
