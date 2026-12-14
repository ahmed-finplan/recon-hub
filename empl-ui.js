/* empl-ui.js - employee activity report from Daftra exports (who entered data, when, estimated active hours, later edits) */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const ST = { from: '', to: '', emp: '', block: 15, gap: 60, selEv: '', q: '', kind: '' }; window.__EMP = ST;
  const norm = s => String(s == null ? '' : s).trim();
  const sfx = h => norm(h).replace(/^.*\./, '').toLowerCase();
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const TYPES = [[/invoice/i, 'فواتير بيع'], [/purchase_?order|po\b/i, 'أوامر شراء'], [/journal|قيود/i, 'قيود يومية'], [/income/i, 'إيرادات'], [/expense/i, 'مصروفات'], [/payment/i, 'مدفوعات'], [/product/i, 'منتجات'], [/stock/i, 'حركات مخزون'], [/client/i, 'عملاء'], [/supplier/i, 'موردين'], [/treasur/i, 'خزائن وبنوك'], [/estimate|quote/i, 'عروض أسعار'], [/credit/i, 'إشعارات دائنة'], [/refund/i, 'مرتجعات']];
  const typeOf = nm => { const n = norm(nm).replace(/^daftra-/i, '').replace(/\.(csv|xlsx?)$/i, ''); const t = TYPES.find(x => x[0].test(n)); return t ? t[1] : n; };
  const RX_STAFF = [/^staff_id$/, /^(create_uid|created by|create uid|created_by|user_id|employee_id|creator|author|added_by|entered_by|invoice_user_id|user)(\/.*)?$/i, /^(الموظف|المستخدم|أنشأ بواسطة|المنشئ)$/];
  const RX_CRE = [/^(created|created_at|created_date|date_created|create_date|created on|تاريخ الإنشاء|وقت الإنشاء)$/i];
  const RX_MOD = [/^(modified|updated_at|modified_at|updated|last_modified|write_date|last updated on|last modified on|تاريخ التعديل)$/i];
  const RX_MBY = [/^(modified_by|updated_by|edited_by|approved_by|reviewed_by|last_modified_by|write_uid|last updated by|last modified by)(\/.*)?$/i];
  const findCol = (d, rxs) => { for (const rx of rxs) { let best = -1, bd = 9; d.headers.forEach((h, i) => { const t = norm(h), s = sfx(h); if (!rx.test(s) && !rx.test(t)) return; const dp = (t.match(/\./g) || []).length; if (dp < bd) { bd = dp; best = i; } }); if (best >= 0) return best; } return -1; };
  /* Parse a created/modified timestamp. Invalid calendar dates (31/02,
     month 13, 25:99) return null - they must NOT roll over silently into a
     different day. Future = more than 24h ahead (clock-skew grace); future
     events are flagged here and EXCLUDED from counts/hours in analyze(). */
  const validYMD = (y, mo, d) => { const t = new Date(Date.UTC(y, mo - 1, d)); return y >= 1900 && y <= 2100 && t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d; };
  const PD = v => {
    const p2 = n => String(n).padStart(2, '0');
    if (v instanceof Date) { if (isNaN(v)) return null; const epochMin = v.getTime() / 60000, ry = new Date((epochMin + 180) * 60000);
      return { day: ry.getUTCFullYear() + '-' + p2(ry.getUTCMonth() + 1) + '-' + p2(ry.getUTCDate()), min: epochMin + 180, hm: p2(ry.getUTCHours()) + ':' + p2(ry.getUTCMinutes()), tz: true, future: v.getTime() > Date.now() + 86400000 }; }
    if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(norm(v))) { const serial = +v; if (!(serial >= 20000 && serial <= 80000)) return null;
      const wallMs = Math.round((serial - 25569) * 86400000), ry = new Date(wallMs);
      return { day: ry.getUTCFullYear() + '-' + p2(ry.getUTCMonth() + 1) + '-' + p2(ry.getUTCDate()), min: wallMs / 60000, hm: p2(ry.getUTCHours()) + ':' + p2(ry.getUTCMinutes()), tz: false, future: wallMs > Date.now() + 86400000 + 180 * 60000 }; }
    let s = norm(v); const ap = /(\bam\b|ص(?![\u0600-\u06FF]))/i.test(s) ? 'am' : /(\bpm\b|م(?![\u0600-\u06FF]))/i.test(s) ? 'pm' : ''; s = s.replace(/\b(am|pm)\b/i, '').trim();
    const q = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/); if (q) s = q[3] + '-' + q[2].padStart(2, '0') + '-' + q[1].padStart(2, '0') + (q[4] !== undefined ? ' ' + q[4].padStart(2, '0') + ':' + q[5] + (q[6] ? ':' + q[6] : '') : '');
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(Z|[+-]\d{2}:?\d{2})?)?/); if (!m) return null; if (m[1] === '0000' || m[1] === '1970') return null;
    if (!validYMD(+m[1], +m[2], +m[3])) return null;
    const hasT = m[4] !== undefined;
    if (!hasT) return { day: m[1] + '-' + m[2] + '-' + m[3], min: null, hm: '', future: Date.UTC(+m[1], +m[2] - 1, +m[3]) > Date.now() + 86400000 };
    let Hh = +m[4]; const Mi = +m[5], Se = +(m[6] || 0);
    if (Mi > 59 || Se > 59 || Hh > 23 || (ap && (Hh < 1 || Hh > 12))) return null;
    if (ap === 'pm' && Hh < 12) Hh += 12; if (ap === 'am' && Hh === 12) Hh = 0;
    let off = null; if (m[7]) { off = m[7] === 'Z' ? 0 : (m[7][0] === '-' ? -1 : 1) * (+m[7].slice(1, 3) * 60 + +m[7].slice(-2)); if (Math.abs(off) > 14 * 60) return null; }
    /* with explicit offset: convert instant to Asia/Riyadh (+03, no DST). Without offset: wall time as written. */
    const epochMin = Date.UTC(+m[1], +m[2] - 1, +m[3], Hh, Mi) / 60000 - (off === null ? 180 : off);
    const ry = new Date((epochMin + 180) * 60000);
    const day = ry.getUTCFullYear() + '-' + p2(ry.getUTCMonth() + 1) + '-' + p2(ry.getUTCDate());
    return { day, min: epochMin + 180, hm: p2(ry.getUTCHours()) + ':' + p2(ry.getUTCMinutes()), tz: off !== null, future: epochMin * 60000 > Date.now() + 86400000 }; };
  const hh = mins => { mins = Math.max(0, Math.round(mins)); return Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0'); };
  const r1 = v => Math.round(v * 10) / 10;
  /* Sessionize one day's event minutes (Riyadh wall minutes).
     - Bulk/import: >=15 events in same minute are flagged and excluded from hours.
     - Sessions split when gap > ST.gap (default 60m).
     - Active estimate per session = max(gaps<=30 counted full + 5m start, events x ST.block minimum block),
       never above session span + block; day total capped at 12h (flagged).
     - idle = span - active (gaps with no recorded event). Span itself is NOT work time. */
  function sessionize(mins) {
    const cnt = {}; mins.forEach(v => cnt[v] = (cnt[v] || 0) + 1);
    const bulkMins = Object.keys(cnt).filter(k => cnt[k] >= 15).map(Number);
    const bulkEvents = bulkMins.reduce((t, k) => t + cnt[k], 0);
    const m = Object.keys(cnt).map(Number).filter(v => cnt[v] < 15).sort((a, b) => a - b);
    const span = mins.length ? Math.max.apply(null, mins) - Math.min.apply(null, mins) : 0;
    if (!m.length) return { act: 0, sess: 0, span, idle: span, bulk: bulkMins.length ? Math.max.apply(null, bulkMins.map(k => cnt[k])) : 0, bulkEvents, capped: false, first: '', last: '' };
    let act = 0, sess = 1, sStart = m[0], sEvents = cnt[m[0]], sGap = 5;
    const close = end => { act += Math.min(Math.max(sGap, sEvents * ST.block), (end - sStart) + ST.block); };
    for (let i = 1; i < m.length; i++) { const g = m[i] - m[i - 1]; if (g > ST.gap) { close(m[i - 1]); sess++; sStart = m[i]; sEvents = 0; sGap = 5; } else if (g <= 30) sGap += g; else sGap += 5; sEvents += cnt[m[i]]; }
    close(m[m.length - 1]);
    const capped = act > 720; act = Math.min(act, 720);
    const p = v => { const d = new Date(v * 60000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
    return { act, sess, span, idle: Math.max(0, span - act), bulk: bulkMins.length ? Math.max.apply(null, bulkMins.map(k => cnt[k])) : Math.max.apply(null, Object.values(cnt)), bulkEvents, capped, first: p(Math.min.apply(null, mins)), last: p(Math.max.apply(null, mins)) };
  }
  window.__EMPSESS = sessionize; window.__EMPPD = PD;
  /* One person, one identity: 002 / 2 / 2.0 are the same staff id, and
     'Ahmed ' / 'ahmed' the same name-key. Without this the same employee
     splits into two and days/hours double-count. */
  const canon = v => { const t = norm(v).replace(/\s+/g, ' '); if (/^\d+(\.0+)?$/.test(t)) return t.replace(/\.0+$/, '').replace(/^0+(?=\d)/, ''); return t.toLowerCase(); };
  window.__EMPCANON = canon;
  /* The same records loaded twice (same headers+rows, any file name) are one source, not
     double activity. */
  function uniqueDs() { const seen = new Set(), out = []; let dup = 0;
    (H().S.ds || []).forEach(d => { if (!d || !d.headers) { out.push(d); return; } let k = ''; try { k = d.headers.join('|') + '|' + JSON.stringify(d.rows || []); /* name excluded: a renamed copy is still the same records */ } catch (e) { }
      if (k && seen.has(k)) { dup++; return; } if (k) seen.add(k); out.push(d); });
    out.__dup = dup; return out; }

  function staffNames() {
    const map = {};
    uniqueDs().forEach(d => { if (!d || !d.headers || !/staff|employee|user|موظف|مستخدم/i.test(norm(d.name))) return; const ic = d.headers.findIndex(h => /^id$/.test(sfx(h))); if (ic < 0) return; const fn = d.headers.findIndex(h => /^first_name$/.test(sfx(h))), ln = d.headers.findIndex(h => /^last_name$/.test(sfx(h))), nm = d.headers.findIndex(h => /^(name|full_name|username)$/.test(sfx(h)) || h === 'الاسم'), em = d.headers.findIndex(h => /^email$/.test(sfx(h))); d.rows.forEach(r => { const id = canon(r[ic]); const n = ((fn >= 0 ? norm(r[fn]) : '') + ' ' + (ln >= 0 ? norm(r[ln]) : '')).trim() || (nm >= 0 ? norm(r[nm]) : '') || (em >= 0 ? norm(r[em]) : ''); if (id && n && !map[id]) map[id] = n; }); });
    return map;
  }
  function staffLast() {
    const m = {}; uniqueDs().forEach(d => { if (!d || !d.headers || !/staff|employee|user|موظف|مستخدم/i.test(norm(d.name))) return; const ic = d.headers.findIndex(h => /^id$/.test(sfx(h))), lc = d.headers.findIndex(h => /^(last_login|last_login_at|last_signin|آخر دخول)$/.test(sfx(h)) || h === 'آخر دخول'); if (ic < 0 || lc < 0) return; d.rows.forEach(r => { const id = canon(r[ic]), v = PD(r[lc]); if (id && v && !v.future) { const t = v.day + (v.hm ? ' ' + v.hm : ''); if (!m[id] || t > m[id]) m[id] = t; } }); });
    return m;
  }
  const KIND = [['دخول', /دخول|login|sign.?in|log.?in/i], ['حذف', /حذف|delete|remove|unlink/i], ['تعديل', /تعديل|edit|update|modif|تغيير|write/i], ['إضافة', /إضافة|اضافة|add|create|new|إنشاء|انشاء/i]];
  const ENT = [['عميل', /عميل|client|customer/i], ['مورد', /مورد|supplier|vendor/i], ['أمر شراء/فاتورة شراء', /أمر شراء|امر شراء|فاتورة شراء|فاتورة مشتريات|purchase/i], ['فاتورة بيع', /فاتورة|invoice/i], ['قيد يومية', /قيد|journal/i], ['مصروف', /مصروف|expense/i], ['إيراد', /إيراد|ايراد|income|revenue/i], ['دفعة/سند', /دفعة|سند|payment|receipt/i], ['منتج', /منتج|product|صنف/i], ['موظف', /موظف|staff|employee|مستخدم/i], ['حساب', /حساب|account/i]];
  const hc = (d, rx) => d.headers.findIndex(h => rx.test(norm(h)));
  const evTs = (d, v) => !v ? '-' : /\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v) : d + ' ' + v;
  const firstEv = e => { const x = (e.dl || []).filter(d => d.first); return x.length ? evTs(x[0].day, x[0].first) : '-'; };
  const lastEv = e => { const x = (e.dl || []).filter(d => d.last); return x.length ? evTs(x[x.length - 1].day, x[x.length - 1].last) : '-'; };
  function logCols(d) {
    if (!d || !d.headers || !d.rows) return null; if (ST.man && ST.man.name === d.name) return { u: ST.man.u, a: ST.man.a, ds: ST.man.ds, dt: ST.man.dt, ec: ST.man.ec }; const u = hc(d, /^(user|staff|username|employee|author|المستخدم|الموظف|اسم المستخدم|منفذ|بواسطة|المنفذ|create_uid|write_uid)/i), a = hc(d, /action|event|method|الإجراء|الاجراء|نوع الحركة|الحركة|العملية|نوع النشاط|operation/i), ds = hc(d, /description|details|body|subject|message|التفاصيل|الوصف|البيان|النشاط|المعاملة|log|سجل/i), dt = hc(d, /date|time|التاريخ|الوقت|created|التوقيت/i), ec = hc(d, /^(model|res_model|entity|object|document|module|القسم|الكيان|الشاشة|نوع المعاملة)/i);
    if (u < 0 || dt < 0 || (a < 0 && ds < 0) || findCol(d, RX_STAFF) >= 0 && !/نشاط|activity|audit|log/i.test(norm(d.name))) return null;
    const rc = hc(d, /^(id|code|no|number|reference|ref|entity_id|document_id|رقم|كود|رقم المستند|رقم القيد|المرجع)$/i), fc = hc(d, /^(field|field_name|column|الحقل|البند)$/i), oc = hc(d, /^(old|old_value|before|previous|القيمة القديمة|قبل|كان)$/i), nc = hc(d, /^(new|new_value|after|القيمة الجديدة|بعد|أصبح|اصبح)$/i), brc = hc(d, /^(branch|branch_id|الفرع)$/i);
    return { u, a, ds, dt, ec, rc, fc, oc, nc, brc };
  }
  const parseChanges = (desc, field, oldV, newV) => { const out = []; if (field || oldV || newV) out.push({ field: field || 'القيمة', before: oldV, after: newV });
    String(desc || '').split(/[;\n|]+/).forEach(part => { const m = part.match(/^\s*([^:=→>]{1,60})\s*[:=]\s*(.*?)\s*(?:→|->|=>|إلى)\s*(.*?)\s*$/); if (m && !out.some(x => x.field === m[1].trim())) out.push({ field: m[1].trim(), before: m[2].trim(), after: m[3].trim() }); });
    return out; };
  function logRecs() {
    const out = [], files = []; uniqueDs().forEach(d => { const c = logCols(d); if (!c) return; const f = { name: d.name, ty: 'سجل النشاطات', rows: d.rows.length, st: 'سجل نشاطات فعلي ✓ (المستخدم: ' + norm(d.headers[c.u]) + ' | التاريخ: ' + norm(d.headers[c.dt]) + (c.a >= 0 ? ' | الإجراء: ' + norm(d.headers[c.a]) : '') + (c.ds >= 0 ? ' | التفاصيل: ' + norm(d.headers[c.ds]) : '') + ')', used: true, badDate: 0, future: 0 }; files.push(f);
      d.rows.forEach(r => { const user = norm(r[c.u]), t = PD(r[c.dt]); if (!user) return; if (!t) { f.badDate++; return; } if (t.future) f.future++; const act = c.a >= 0 ? norm(r[c.a]) : '', desc = c.ds >= 0 ? norm(r[c.ds]) : '', txt = act + ' ' + desc; const k = KIND.find(x => x[1].test(act)) || KIND.find(x => x[1].test(txt)); const ev = c.ec >= 0 ? norm(r[c.ec]) : '', e = ENT.find(x => x[1].test(ev)) || ENT.find(x => x[1].test(act)) || ENT.find(x => x[1].test(desc)); out.push({ user, ukey: canon(user), kind: k ? k[0] : 'أخرى', ent: e ? e[0] : 'أخرى', c: t, act, desc, ref: c.rc >= 0 ? norm(r[c.rc]) : ((desc.match(/#\s*([A-Za-z0-9_-]+)/) || [])[1] || ''), branch: c.brc >= 0 ? norm(r[c.brc]) : '', changes: parseChanges(desc, c.fc >= 0 ? norm(r[c.fc]) : '', c.oc >= 0 ? norm(r[c.oc]) : '', c.nc >= 0 ? norm(r[c.nc]) : ''), source: 'سجل النشاطات', file: d.name }); }); f.st += (f.badDate ? ' | تاريخ غير صالح مستبعد: ' + f.badDate : '') + (f.future ? ' | أحداث مستقبلية مستبعدة من العدد والساعات: ' + f.future : ''); });
    return { out, files };
  }
  function logAnalyze() {
    const R = logRecs(), inR = x => (!ST.from || x.c.day >= ST.from) && (!ST.to || x.c.day <= ST.to), U = {};
    R.out.filter(inR).forEach(x => { const u = U[x.ukey || canon(x.user)] = U[x.ukey || canon(x.user)] || { name: x.user, n: 0, future: 0, kinds: {}, ents: {}, days: {}, edited: [], buy: [], logins: {}, moves: [] }; if (x.c.future) { u.future++; return; } u.moves.push(Object.assign({}, x, { day: x.c.day, hm: x.c.hm, min: x.c.min, ty: x.ent })); u.n++; u.kinds[x.kind] = (u.kinds[x.kind] || 0) + 1; const k = x.ent + '|' + x.kind; u.ents[k] = (u.ents[k] || 0) + 1; const d = u.days[x.c.day] = u.days[x.c.day] || { n: 0, mins: [] }; d.n++; if (x.c.min !== null) d.mins.push(x.c.min); if (x.kind === 'دخول' && x.c.hm && (!u.logins[x.c.day] || x.c.hm < u.logins[x.c.day])) u.logins[x.c.day] = x.c.hm; if (x.kind === 'تعديل' && /قيد/.test(x.ent)) u.edited.push({ day: x.c.day, hm: x.c.hm, txt: (x.act + ' ' + x.desc).trim() }); if (/شراء/.test(x.ent) && x.kind === 'إضافة') u.buy.push(x.c.day); });
    const list = Object.values(U).map(u => { const dl = Object.keys(u.days).sort().map(k => { const m = u.days[k].mins.slice().sort((a, b) => a - b); const f = m.length ? new Date(m[0] * 60000) : null, l = m.length ? new Date(m[m.length - 1] * 60000) : null, p = v => v ? String(v.getUTCHours()).padStart(2, '0') + ':' + String(v.getUTCMinutes()).padStart(2, '0') : ''; const sz = sessionize(m); return { day: k, n: u.days[k].n, first: p(f), last: p(l), login: u.logins[k] || '', act: sz.act, span: sz.span, sess: sz.sess, idle: sz.idle, bulkEvents: sz.bulkEvents }; }); const g = (en, kd) => u.ents[en + '|' + kd] || 0; return Object.assign(u, { dl, cust: g('عميل', 'إضافة'), sup: g('مورد', 'إضافة'), jAdd: g('قيد يومية', 'إضافة'), jEdit: g('قيد يومية', 'تعديل'), jDel: g('قيد يومية', 'حذف'), nBuy: u.buy.length, buyFrom: u.buy.slice().sort()[0] || '', buyTo: u.buy.slice().sort().pop() || '', nLogin: u.kinds['دخول'] || 0, act: dl.reduce((t, x) => t + x.act, 0) }); }).sort((a, b) => b.n - a.n);
    return { list, files: R.files, has: R.out.length > 0, total: list.reduce((t, u) => t + u.n, 0), future: list.reduce((t, u) => t + (u.future || 0), 0) };
  }
  function logReport(L) {
    let h = sec(T('٠. من سجل النشاطات (المصدر الأساسي)', '0. From the activity log (main source)'), note(T('بيعرض: كل ما سجّله سجل النشاطات في دفترة لكل موظف: دخول، إضافة، تعديل، حذف، حسب نوع المعاملة. الأرقام هنا فعلية من السجل (مش تقدير)، والساعات فقط تقديرية من فروق أوقات الحركات.', 'Activity log.')) + tbl(['الموظف', 'إجمالي الحركات', 'مرات الدخول', 'عملاء أُضيفوا', 'موردين أُضيفوا', 'قيود أُضيفت', 'قيود عُدّلت', 'قيود حُذفت', 'أوامر/فواتير شراء', 'فترة المشتريات', 'أيام النشاط', 'ساعات نشاط تقديرية (ليست حضورًا)', 'مستقبلية مستبعدة'], L.list.map(u => [esc(u.name), u.n, u.nLogin, u.cust, u.sup, u.jAdd, u.jEdit, u.jDel, u.nBuy, u.buyFrom ? esc(u.buyFrom + ' → ' + u.buyTo) : '-', u.dl.length, hh(u.act), u.future || 0])));
    const ents = Array.from(new Set(L.list.reduce((a, u) => a.concat(Object.keys(u.ents)), []))).sort();
    h += sec(T('٠ب. كل إجراء لكل موظف (النوع × الإجراء)', '0b. Every action per employee'), note(T('بيعرض: عدد كل إجراء (إضافة/تعديل/حذف/دخول) على كل نوع معاملة لكل موظف. «أخرى» = السجل لم يوضح النوع.', 'Counts.')) + tbl(['الموظف'].concat(ents.map(k => esc(k.replace('|', ' - ')))), L.list.map(u => [esc(u.name)].concat(ents.map(k => u.ents[k] || 0)))));
    const ed = []; L.list.forEach(u => u.edited.forEach(x => ed.push([esc(u.name), x.day, x.hm || '-', esc(x.txt.slice(0, 120))])));
    h += sec(T('٠ج. القيود التي تم تعديلها', '0c. Edited journal entries'), note(T('بيعرض: كل حركة «تعديل قيد» في السجل: مين عدّل ومتى والتفاصيل المكتوبة.', 'Edited entries.')) + (ed.length ? tbl(['الموظف', 'التاريخ', 'الوقت', 'التفاصيل'], ed.slice(0, 200)) : '<p style="font-size:12px">' + T('لا توجد حركات تعديل قيود في السجل المحمّل.', 'None.') + '</p>'));
    const d = []; L.list.forEach(u => u.dl.slice().reverse().slice(0, 40).forEach(x => d.push([esc(u.name), x.day, x.login || '-', x.first || '-', x.last || '-', x.n, hh(x.act)])));
    h += sec(T('٠د. يوميًا: أول دخول وأول وآخر حركة', '0d. Daily: first login, first and last action'), note(T('بيعرض: لكل موظف وكل يوم: أول دخول (لو السجل فيه حركة دخول) وأول وآخر حركة وعدد الحركات.', 'Daily.')) + tbl(['الموظف', 'التاريخ', 'أول دخول (فعلي)', 'أول حركة', 'آخر حركة', 'عدد الحركات', 'ساعات نشاط تقديرية (ليست حضورًا)'], d));
    return h;
  }
  function collect() {
    const files = [], recs = [], logins = [], names = staffNames(), last = staffLast();
    const UDS = uniqueDs();
    UDS.forEach(d => {
      if (!d || !d.headers || !d.rows) return; const sc = findCol(d, RX_STAFF), cc = findCol(d, RX_CRE), mc = findCol(d, RX_MOD), bc = findCol(d, RX_MBY);
      const ty = typeOf(d.name); const rc = d.headers.findIndex(h => /^(id|no|number|reference|ref|invoice_no|invoice_number|journal_no|entry_no|document_no|رقم|رقم الفاتورة|رقم القيد|المرجع)$/i.test(sfx(h)) || /^(رقم|المرجع)/.test(norm(h)));
      if (/login|signin|sign_in|دخول/i.test(norm(d.name)) && sc >= 0 && cc >= 0) { files.push({ name: d.name, ty: 'سجل دخول', rows: d.rows.length, st: 'سجل دخول فعلي ✓', used: true }); d.rows.forEach(r => { const sid = canon(r[sc]), c = PD(r[cc]); if (sid && c && !c.future) logins.push({ sid, c }); }); return; }
      if (sc < 0 && cc < 0) { if (/invoice|journal|income|expense|payment|product|client|supplier|stock/i.test(norm(d.name))) files.push({ name: d.name, ty, rows: d.rows.length, st: 'لا يوجد حقل موظف ولا وقت إنشاء' }); return; }
      const f = { name: d.name, ty, rows: d.rows.length, st: (sc >= 0 ? 'حقل الموظف: ' + norm(d.headers[sc]) : 'بدون حقل موظف') + ' | ' + (cc >= 0 ? 'الإنشاء: ' + norm(d.headers[cc]) : 'بدون وقت إنشاء') + (mc >= 0 ? ' | التعديل: ' + norm(d.headers[mc]) : '') + (bc >= 0 ? ' | المعدِّل: ' + norm(d.headers[bc]) : ''), used: sc >= 0 && cc >= 0, badDate: 0, future: 0 };
      files.push(f);
      if (sc < 0 || cc < 0) return;
      d.rows.forEach(r => { const sidRaw = norm(r[sc]), sid = canon(sidRaw); if (!sid || sid === '0') return; const c = PD(r[cc]); if (!c) { f.badDate++; return; } if (c.future) f.future++; const m = mc >= 0 ? PD(r[mc]) : null; const bid = bc >= 0 ? canon(r[bc]) : ''; const snap = {}; d.headers.forEach((h, i) => { const k = norm(h); if (k && !/password|token|secret|api.?key/i.test(k) && norm(r[i]) !== '') snap[k] = norm(r[i]); });
        const dc = d.headers.findIndex(h => /^(description|notes|note|name|business_name|vendor|category|بيان|البيان|الوصف|الاسم)$/i.test(sfx(h)));
        recs.push({ sid, sidRaw, ty, c, m, bid, ref: rc >= 0 ? norm(r[rc]) : '', file: d.name, snap, desc: dc >= 0 ? norm(r[dc]) : '' }); });
      f.st += (f.badDate ? ' | تاريخ إنشاء غير صالح مستبعد: ' + f.badDate : '') + (f.future ? ' | سجلات مستقبلية مستبعدة من العدد والساعات: ' + f.future : '');
    });
    return { files, recs, names, logins, last, hasLoginFile: logins.length > 0, dupFiles: UDS.__dup || 0 };
  }
  function analyze() {
    const C = collect(), nm = id => C.names[id] || ('موظف رقم ' + id), E = {};
    const inR = x => (!ST.from || x.c.day >= ST.from) && (!ST.to || x.c.day <= ST.to);
    C.recs.filter(inR).forEach(x => {
      const e = E[x.sid] = E[x.sid] || { id: x.sidRaw || x.sid, name: nm(x.sid), n: 0, types: {}, days: {}, edited: 0, editTypes: {}, reviewedByOther: 0, noTime: 0, bulk: 0, events: [], future: 0 };
      if (x.c.future) { e.future++; return; } /* future: counted separately, never in n/days/hours */
      e.n++; e.types[x.ty] = (e.types[x.ty] || 0) + 1;
      const dy = e.days[x.c.day] = e.days[x.c.day] || { n: 0, mins: [], types: {} }; dy.n++; dy.types[x.ty] = (dy.types[x.ty] || 0) + 1; if (x.c.min !== null) dy.mins.push(x.c.min); else e.noTime++;
      const edLater = !!(x.m && x.c.min !== null && x.m.min !== null && x.m.min - x.c.min > 1440); if (edLater) { e.edited++; e.editTypes[x.ty] = (e.editTypes[x.ty] || 0) + 1; } e.events.push({ user: e.name, kind: 'إضافة', day: x.c.day, hm: x.c.hm, min: x.c.min, ty: x.ty, ent: x.ty, ref: x.ref, file: x.file, desc: x.desc || '', snap: x.snap || {}, changes: [], source: 'بيانات المستند (staff_id + created)', edLater, future: false });
      if (x.m && x.m.min !== null && x.c.min !== null && x.m.min - x.c.min > 1 && !x.m.future) { const editor = x.bid ? nm(x.bid) : e.name; const host = x.bid && x.bid !== x.sid ? (E[x.bid] = E[x.bid] || { id: x.bid, name: nm(x.bid), n: 0, types: {}, days: {}, edited: 0, editTypes: {}, reviewedByOther: 0, noTime: 0, bulk: 0, events: [], future: 0 }) : e;
        host.events.push({ user: editor, kind: 'تعديل', day: x.m.day, hm: x.m.hm, min: x.m.min, ty: x.ty, ent: x.ty, ref: x.ref, file: x.file, desc: x.desc || '', snap: x.snap || {}, changes: [], source: x.bid ? 'بيانات المستند (modified + المعدِّل)' : 'بيانات المستند (modified فقط؛ المعدِّل غير مذكور في API)', edLater, future: false }); }
      if (x.bid && x.bid !== x.sid) { const r = E[x.bid] = E[x.bid] || { id: x.bid, name: nm(x.bid), n: 0, types: {}, days: {}, edited: 0, editTypes: {}, reviewedByOther: 0, noTime: 0, bulk: 0, events: [], future: 0 }; r.reviewedByOther++; }
    });
    const LG = {}; C.logins.filter(inR).forEach(x => { const k = x.sid + '|' + x.c.day; if (x.c.hm && (!LG[k] || x.c.hm < LG[k])) LG[k] = x.c.hm; });
    Object.keys(C.last).forEach(id => { if (!E[id] && Object.keys(E).length) { /* staff with a login but no recorded entries */ } });
    const list = Object.values(E).map(e => { e.lastLoginRaw = C.last[e.id] || '';
      let span = 0, act = 0, daysT = 0, sess = 0, idle = 0, bulkEvents = 0; const dl = Object.keys(e.days).sort().map(k => { const d = e.days[k], m = d.mins.slice().sort((a, b) => a - b); const sz = sessionize(m);
        if (m.length) { span += sz.span; act += sz.act; sess += sz.sess; idle += sz.idle; bulkEvents += sz.bulkEvents; daysT++; if (sz.bulkEvents) e.bulk++; }
        return { day: k, login: LG[e.id + '|' + k] || '', n: d.n, first: sz.first, last: sz.last, span: sz.span, act: sz.act, bulk: sz.bulk, bulkEvents: sz.bulkEvents, sess: sz.sess, idle: sz.idle, capped: sz.capped, types: d.types }; });
      const lastEvMin = e.events.filter(x => x.min !== null && !x.future).reduce((mx, x) => Math.max(mx, x.min), -Infinity);
      const loginPd = e.lastLoginRaw ? PD(e.lastLoginRaw) : null;
      return Object.assign(e, { lastLogin: C.last[e.id] || '', dl, span, act, sess, idle, bulkEvents, daysT, avgAct: daysT ? act / daysT : 0, avgSpan: daysT ? span / daysT : 0, lastEvMin: isFinite(lastEvMin) ? lastEvMin : null, loginAfterEvent: !!(loginPd && loginPd.min !== null && isFinite(lastEvMin) && lastEvMin > loginPd.min + 60) });
    }).sort((a, b) => b.n - a.n);
    return { C, list, total: list.reduce((t, e) => t + e.n, 0), future: list.reduce((t, e) => t + (e.future || 0), 0) };
  }
  const COL = ['#14285a', '#ff7f0e', '#0f766e', '#7c3aed', '#be123c', '#0369a1', '#4d7c0f', '#b45309'];
  const tbl = (head, rows) => '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' + head.map(x => '<th style="background:#14285a;color:#fff;padding:5px 7px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f6f8fc' : '#fff') + '">' + r.map(c => '<td style="padding:4px 7px;border-bottom:1px solid #e2e6ef">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const sec = (t, b) => '<div style="margin:14px 0"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  const note = t => '<div style="font-size:12px;color:#444;margin:4px 0 8px;line-height:1.8">' + t + '</div>';
  function spark(e) { const ds = e.dl.slice(-30), mx = Math.max.apply(null, ds.map(d => d.n).concat([1])); return '<div style="display:flex;align-items:flex-end;gap:2px;height:34px;direction:ltr">' + ds.map(d => '<div title="' + d.day + ': ' + d.n + '" style="width:6px;height:' + Math.max(2, Math.round(d.n / mx * 34)) + 'px;background:#ff7f0e;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div>').join('') + '</div>'; }
  function cards(A) {
    return '<div style="display:flex;flex-wrap:wrap;gap:10px">' + A.list.map((e, i) => { const top = Object.entries(e.types).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => esc(x[0]) + ' ' + x[1]).join(' · '); return '<div style="flex:1;min-width:230px;border:1px solid #dfe4ee;border-radius:12px;padding:10px 12px;background:#fff"><div style="display:flex;align-items:center;gap:8px"><div style="width:34px;height:34px;border-radius:50%;background:' + COL[i % COL.length] + ';color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + esc(Array.from(e.name)[0] || '?') + '</div><div><b>' + esc(e.name) + '</b><div style="font-size:11px;color:#666">' + T('رقم الموظف ', 'ID ') + esc(e.id) + (e.lastLogin ? ' · ' + T('آخر دخول ', 'last login ') + esc(e.lastLogin) : '') + '</div></div></div><div style="margin:8px 0;line-height:1.9;font-size:12px">' + T('قيود/سجلات: ', 'Records: ') + '<b>' + e.n + '</b> | ' + T('أيام نشاط: ', 'Active days: ') + '<b>' + e.daysT + '</b><br>' + T('متوسط ساعات النشاط التقديرية/يوم: ', 'Est. active hours/day: ') + '<b>' + hh(e.avgAct) + '</b><br>' + top + '</div>' + spark(e) + '</div>'; }).join('') + '</div>';
  }

  const evKey = x => [x.user, x.day, x.hm, x.kind, x.ent || x.ty, x.ref, x.desc].join('|');
  function allMovements(A, LG) {
    const out = [];
    (LG && LG.list || []).forEach(u => (u.moves || []).forEach(x => out.push(Object.assign({}, x, { user: u.name }))));
    (A.list || []).forEach(e => (e.events || []).forEach(x => { if (!LG.has) out.push(Object.assign({}, x, { user: e.name })); }));
    return out.filter(x => !x.future).sort((a, b) => ((b.min || 0) - (a.min || 0)));
  }
  function movementDetail(x) {
    if (!x) return '';
    const ch = x.changes && x.changes.length ? tbl(['الحقل', 'كان (قبل)', 'بقى (بعد)'], x.changes.map(c => [esc(c.field), esc(c.before || '—'), esc(c.after || '—')]))
      : '<div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:9px;line-height:1.9;font-size:12.5px"><b>قبل/بعد غير متاح في هذه الحركة.</b> دفترة API اللي بنسحب منه ما بيطلعش سجل النشاطات ولا القيم القديمة (جرّبنا activity_logs وreports/activity_log ورجعوا 404 على رونق)، والمستند نفسه فيه المنشئ ووقت الإنشاء ووقت آخر تعديل بس، من غير اسم المعدِّل ولا كان إيه وبقى إيه. عشان تظهر هنا: من دفترة افتح <b>التقارير ← سجل نشاطات النظام</b> وصدّره Excel/CSV وارفعه في الأداة، وساعتها كل تعديل هيظهر بحقله وقيمته قبل وبعد. اللي تحت دي قيم المستند الحالية زي ما هي مسحوبة دلوقتي، مش قيم قبل التعديل.</div>';
    const snap = x.snap && Object.keys(x.snap).length ? tbl(['الحقل', 'القيمة الحالية في المستند'], Object.entries(x.snap).slice(0, 60).map(([k, v]) => [esc(k), esc(v)])) : '';
    return '<div id="em-ev-detail" style="border:2px solid #ff7f0e;border-radius:10px;padding:12px;margin:10px 0;background:#fff"><h4 style="margin:0 0 8px;color:#14285a">🔎 تفاصيل الحركة</h4>'
      + tbl(['الموظف', 'التاريخ والوقت', 'الحركة', 'النوع', 'الكود/رقم المستند', 'الفرع', 'المصدر'], [[esc(x.user || ''), esc(x.day + ' ' + (x.hm || '')), esc(x.kind || ''), esc(x.ent || x.ty || ''), esc(x.ref || '—'), esc(x.branch || '—'), esc(x.source || x.file || '')]])
      + (x.desc ? '<div style="font-size:12.5px;line-height:1.9;margin:8px 0"><b>البيان:</b> ' + esc(x.desc) + '</div>' : '')
      + '<h5 style="margin:10px 0 6px">إيه اللي اتغيّر؟</h5>' + ch + (snap ? '<h5 style="margin:10px 0 6px">صورة المستند الحالية</h5>' + snap : '') + '</div>';
  }
  function movementsReport(A, LG, forPrint) {
    let moves = allMovements(A, LG);
    const total = moves.length;
    if (ST.emp) { const sel = (A.list || []).find(e => e.id === ST.emp); if (sel) moves = moves.filter(x => canon(x.user) === canon(sel.name)); }
    if (ST.kind) moves = moves.filter(x => x.kind === ST.kind);
    if (ST.q) { const q = ST.q.toLowerCase(); moves = moves.filter(x => [x.user, x.kind, x.ent, x.ty, x.ref, x.desc].join(' ').toLowerCase().includes(q)); }
    const shown = moves.slice(0, forPrint ? 200 : 300);
    const selEv = shown.find(x => evKey(x) === ST.selEv) || moves.find(x => evKey(x) === ST.selEv);
    const rows = shown.map(x => [esc(x.day), esc(x.hm || '-'), esc(x.user), '<b>' + esc(x.kind) + '</b>', esc(x.ent || x.ty || ''), esc(x.ref || '—'), esc(String(x.desc || x.act || '').slice(0, 90)), x.changes && x.changes.length ? esc(x.changes.map(c => c.field + ': ' + (c.before || '—') + ' ← ' + (c.after || '—')).join('؛ ').slice(0, 120)) : 'غير متاح من API', '<button type="button" class="btn" data-emev="' + esc(evKey(x)) + '">افتح الحركة</button>']);
    return sec(T('٠هـ. كل الحركات — دوس على أي حركة تفتح تفاصيلها', '0e. All movements — click any movement'),
      note(T('بيعرض كل حركة بالترتيب من الأحدث: مين عمل إيه، إمتى، على أنهي نوع وكود/رقم مستند. إجمالي الحركات في الفترة: ' + total + '، والمعروض بعد الفلاتر: ' + moves.length + (shown.length < moves.length ? ' (أحدث ' + shown.length + ' في الشاشة، والكل في Excel)' : '') + '. ساعات النشاط والجلسات في جداول الموظفين فوق/تحت، وهي تقديرية من أوقات الحركات ومش بصمة حضور.', 'All movements.'))
      + (forPrint ? '' : '<div class="row"><label>ابحث في الحركات (موظف/كود/بيان)<input id="em-q" value="' + esc(ST.q) + '" placeholder="اكتب للبحث"></label><label>نوع الحركة<select id="em-kind"><option value="">الكل</option>' + ['إضافة', 'تعديل', 'حذف', 'دخول', 'أخرى'].map(k => '<option value="' + k + '"' + (ST.kind === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label></div>')
      + movementDetail(selEv)
      + (rows.length ? tbl(['التاريخ', 'الوقت', 'الموظف', 'الحركة', 'النوع', 'الكود/الرقم', 'البيان', 'كان ← بقى', ''], rows) : '<p style="font-size:12px">لا توجد حركات مطابقة للفلاتر.</p>'));
  }
  function report(A, forPrint) {
    const co = CO(); let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('تقرير نشاط الموظفين', 'Employee activity report') + '</h1>' + (ST.from || ST.to ? '<div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(ST.from || '…') + ' → ' + esc(ST.to || '…') + '</div>' : '') + (co ? '<div style="font-size:12px;color:#555">' + T('الشركة: ', 'Company: ') + esc(co) + '</div>' : '') + '<div style="font-size:12px;color:#555">إعداد: أحمد المغازي ومحمد اللواتي</div>';
    const LG = logAnalyze(); A.LG = LG;
    if (!A.list.length && !LG.has) return h + note(T('لا توجد سجلات فيها حقل موظف ووقت إنشاء في الملفات المحمّلة. حمّل ملفات الفواتير والقيود والإيرادات والمصروفات والمنتجات من دفترة (فيها staff_id وcreated).', 'No records with staff and created time.')) + filesTbl(A) + '</div>';
    h += '<div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:10px;margin:10px 0;line-height:1.9;font-size:12.5px"><b>' + T('ماذا يثبت هذا التقرير وماذا لا يثبت: ', 'What this proves: ') + '</b>' + T('يبيّن مين سجّل كل قيد/فاتورة ومتى (من حقل الموظف ووقت الإنشاء في الملفات). الساعات تقديرية من جلسات الأحداث المسجلة، وليست بصمة حضور: الجلسة تنقطع لو الفاصل بين حدثين أكبر من الحد المضبوط، وكل حدث له حد أدنى من الدقائق (قابل للضبط أعلى الصفحة)، والفواصل حتى 30 دقيقة تُحسب كاملة، وسقف اليوم 12 ساعة. «المدى» من أول لآخر حدث مش ساعات عمل، و«الفجوات الخاملة» هي المدى ناقص النشاط التقديري. الإدخال الجماعي (15 سجلًا فأكثر في نفس الدقيقة) يُعلَّم ويُستبعد من الساعات. لو الموظف اشتغل من غير ما يسجل حاجة ما بتظهرش. «عُدّل بعد الإنشاء» معناه إن تاريخ التعديل بعد الإنشاء بأكتر من يوم؛ الملف في الغالب لا يقول مين عدّل، فبننسبه لمن أنشأ السجل إلا لو في حقل «المعدِّل».', 'Shows who created records and when.') + ' ' + (A.C.hasLoginFile ? 'وقت الدخول مأخوذ من سجل الدخول الفعلي.' : 'لم يُحمَّل سجل دخول يومي: المتاح هو «آخر دخول مسجّل» لكل موظف (آخر مرة فقط، مش كل يوم) إن وُجد في ملف الموظفين، وفي الجدول اليومي استُخدم أول تسجيل في اليوم كبديل تقديري مكتوب عليه بوضوح.') + ' ' + T('الأوقات اللي فيها منطقة زمنية (Z أو +03) بتتحول لتوقيت السعودية، واللي من غير منطقة بتتاخد زي ما هي مكتوبة؛ لو الخادم بتوقيت تاني الأوقات هتتزحزح بنفس الفرق. التواريخ غير الصالحة (زي 31/02) والأحداث المستقبلية بأكتر من يوم مستبعدة من العدد والساعات ومتعلم عليها في جدول الملفات، والملف نفسه لو اتحمل مرتين بيتحسب مرة واحدة، و002 و2 نفس الموظف.', 'Hours are estimates, not a time clock.') + '</div>';
    if (LG.has) h += logReport(LG);
    h += movementsReport(A, LG, forPrint);
    if (!A.list.length) return h + sec(T('الملفات المستخدمة', 'Files'), tbl(['الملف', 'النوع', 'عدد الصفوف', 'الحالة'], LG.files.map(f => [esc(f.name), esc(f.ty), f.rows, esc(f.st)]))) + '</div>';
    h += sec(T('الخلاصة ببساطة', 'Summary'), A.list.map(e => '<div style="font-size:12.5px;line-height:1.9">• <b>' + esc(e.name) + '</b>: ' + e.n + ' سجل في ' + e.daysT + ' يوم نشاط، ' + e.sess + ' جلسة، نشاط تقديري ' + hh(e.act) + ' (متوسط ' + hh(e.avgAct) + '/يوم)، ومدى أول–آخر حدث ' + hh(e.span) + ' منها فجوات خاملة ' + hh(e.idle) + '.' + (e.bulkEvents ? ' فيه ' + e.bulkEvents + ' سجل إدخال جماعي مستبعد من الساعات.' : '') + (e.edited ? ' و' + e.edited + ' سجل اتعدّل بعد إنشائه بأكتر من يوم (للمراجعة).' : '') + (e.future ? ' وتنبيه: ' + e.future + ' سجل بتاريخ مستقبلي مستبعد من العدد والأيام والساعات (راجع تاريخ الجهاز/الملف).' : '') + (e.loginAfterEvent ? ' <span style="color:#b45309">آخر حدث مسجّل (' + esc(lastEv(e)) + ') بعد آخر دخول مسجّل (' + esc(e.lastLogin) + '): ده بيحصل عادة لأن حقل آخر دخول في ملف الموظفين مش بيتحدث مع كل جلسة، أو الجلسة فضلت مفتوحة، أو التسجيل تم عبر API/استيراد، أو فرق توقيت الخادم — فآخر دخول هنا مش دليل إن الموظف ما اشتغلش بعدها.</span>' : '') + '</div>').join(''));
    h += sec(T('١. بطاقات الموظفين', '1. Employee cards'), note(T('بيعرض: لكل موظف عدد ما سجّله، وأيام نشاطه، ومتوسط ساعات النشاط التقديرية، وأكتر أنواع عمله، ورسم صغير لعدد السجلات يوميًا (آخر 30 يوم نشاط).', 'Cards.')) + cards(A));
    h += sec(T('٢أ. أول وآخر حدث لكل موظف (وقت أحداث مسجّلة فقط)', '2a. First and last recorded event'), note(T('بيعرض: أول وآخر وقت فيه حدث مسجّل باسم الموظف في الملفات. ده وقت أحداث في النظام، مش وقت حضور أو انصراف ولا ساعات عمل.', 'Event times only, not attendance.')) + tbl(['الموظف', 'أول حدث مسجّل', 'آخر حدث مسجّل', 'عدد الأحداث', 'أيام فيها أحداث', 'آخر دخول مسجّل للبرنامج'], A.list.map(e => [esc(e.name), esc(firstEv(e)), esc(lastEv(e)), e.n, e.daysT, esc(e.lastLogin || '—')]))) + sec(T('٢ب. ساعات النشاط التقديرية (ليست ساعات عمل ولا حضور)', '2b. Estimated system-activity hours (not hours worked or attendance)'), note(T('النشاط التقديري من جلسات الأحداث (حد أدنى ' + ST.block + ' دقيقة لكل حدث، وانقطاع الجلسة بعد فاصل أكبر من ' + ST.gap + ' دقيقة، وسقف 12 ساعة/يوم). مثال: 5 سجلات على مدى 5:31 لا تعني 5 ساعات ونصف عمل ولا 47 دقيقة فقط؛ التقدير بينهما حسب الجلسات والحد الأدنى. «المدى» أول–آخر حدث، و«الفجوات الخاملة» مدى بلا أحداث مسجلة. الحضور الفعلي يحتاج بصمة.', 'Session-based estimate. Not attendance.')) + tbl(['الموظف', 'ساعات نشاط تقديرية', 'متوسط/يوم', 'عدد الجلسات', 'المدى أول–آخر حدث', 'فجوات خاملة', 'عُدّل بعد الإنشاء', 'سجلات إدخال جماعي (مستبعدة)'], A.list.map(e => [esc(e.name), hh(e.act), hh(e.avgAct), e.sess, hh(e.span), hh(e.idle), e.edited, e.bulkEvents])));
    const tys = Array.from(new Set(A.list.reduce((a, e) => a.concat(Object.keys(e.types)), []))).sort();
    h += sec(T('٣. ما سجّله كل موظف حسب النوع', '3. Entries by type'), note(T('بيعرض: عدد السجلات التي أنشأها كل موظف في كل نوع (فواتير، قيود، مصروفات...).', 'Entries by type.')) + tbl(['الموظف'].concat(tys.map(esc)).concat(['الإجمالي']), A.list.map(e => [esc(e.name)].concat(tys.map(t => e.types[t] || 0)).concat([e.n]))));
    h += sec(T('٤. تعديلات بعد الإنشاء (للمراجعة)', '4. Edited after creation'), note(T('بيعرض: السجلات اللي اتعدّلت بعد إنشائها بأكتر من يوم. ده مؤشر لمراجعة أو تصحيح، مش دليل على خطأ. لو الملف فيه حقل «المعدِّل» بيظهر عمود «راجع لغيره».', 'Edits.')) + tbl(['الموظف (منشئ السجل)', 'سجلات عُدّلت', 'أكتر نوع اتعدّل', 'سجلات راجعها لغيره'], A.list.map(e => { const t = Object.entries(e.editTypes).sort((a, b) => b[1] - a[1])[0]; return [esc(e.name), e.edited, t ? esc(t[0]) + ' (' + t[1] + ')' : '-', e.reviewedByOther]; })));
    const sel = A.list.find(e => e.id === ST.emp) || (forPrint ? null : A.list[0]);
    const dets = forPrint ? A.list : (sel ? [sel] : []);
    dets.forEach(e => { h += sec(T('٥. التفصيل اليومي: ', '5. Daily detail: ') + esc(e.name), (forPrint ? '' : note(T('بيعرض: لكل يوم أول وآخر تسجيل وعدد السجلات والساعات التقديرية. اختر الموظف من القائمة أعلاه.', 'Daily detail.'))) + tbl(['التاريخ', A.C.hasLoginFile ? 'أول دخول (من سجل الدخول)' : 'أول تسجيل (تقدير بدل وقت الدخول)', 'آخر تسجيل', 'السجلات', 'الجلسات', 'المدى', 'نشاط تقديري', 'فجوات خاملة', 'ملاحظة'], e.dl.slice().reverse().slice(0, forPrint ? 31 : 60).map(d => [d.day, (A.C.hasLoginFile ? (d.login || '-') : (d.first || '-')), d.last || '-', d.n, d.sess, hh(d.span), hh(d.act), hh(d.idle), d.bulkEvents ? '<span style="color:#b45309">إدخال جماعي: ' + d.bulkEvents + ' سجل في نفس الدقيقة (مستبعد من الساعات)</span>' : (d.capped ? 'وصل لسقف 12 ساعة/يوم' : (d.first ? '' : T('بدون وقت', 'no time')))]))); });
    dets.forEach(e => { const evs = e.events.slice().sort((a, b) => (b.min || 0) - (a.min || 0)).slice(0, forPrint ? 60 : 100); h += sec(T('٥ب. أحداث ', '5b. Events: ') + esc(e.name) + ' (أحدث ' + evs.length + ' من ' + e.events.length + ')', note(T('كل حدث بتاريخه ووقته ونوعه ورقم المستند/القيد لو موجود في الملف، وعلّامة لو اتعدّل بعد إنشائه بأكتر من يوم أو تاريخه مستقبلي.', 'Events with document numbers.')) + tbl(['التاريخ', 'الوقت', 'النوع', 'رقم المستند/القيد', 'الملف', 'ملاحظة'], evs.map(x => [x.day, x.hm || '-', esc(x.ty), esc(x.ref || '—'), esc(x.file || ''), x.future ? '<span style="color:#b45309">تاريخ مستقبلي</span>' : (x.edLater ? 'عُدّل بعد الإنشاء' : '')]))); });
    h += sec(T('٦. الملفات المستخدمة', '6. Files used'), note(T('بيعرض: كل ملف اتفحص وهل فيه حقل الموظف ووقت الإنشاء. الملفات اللي ما فيهاش حقل موظف مش داخلة في الحساب.', 'Files.')) + filesTbl(A));
    return h + '</div>';
  }
  const filesTbl = A => A.C.files.length ? tbl(['الملف', 'النوع', 'عدد الصفوف', 'الحالة'], A.C.files.map(f => [esc(f.name), esc(f.ty), f.rows, esc(f.st) + (f.used ? ' ✓' : '')])) : '';
  function exportXlsx(A) {
    const by = ['إعداد: أحمد المغازي ومحمد اللواتي'], co = CO() ? [['الشركة: ' + CO()]] : []; const wb = XLSX.utils.book_new();
    const s = [['تقرير نشاط الموظفين'], ...(ST.from || ST.to ? [['الفترة', ST.from, ST.to]] : []), [], ['أول وآخر حدث مسجّل (أحداث النظام فقط، ليست حضورًا)'], ['الموظف', 'أول حدث مسجّل', 'آخر حدث مسجّل', 'عدد الأحداث', 'أيام فيها أحداث', 'آخر دخول مسجّل']]; A.list.forEach(e => s.push([e.name, firstEv(e), lastEv(e), e.n, e.daysT, e.lastLogin])); s.push([], ['ساعات النشاط التقديرية (ليست ساعات عمل ولا حضور)'], ['الموظف', 'ساعات نشاط تقديرية', 'متوسط/يوم', 'الجلسات', 'المدى أول–آخر حدث', 'فجوات خاملة', 'عُدّل بعد الإنشاء', 'سجلات إدخال جماعي مستبعدة', 'سجلات مستقبلية']); A.list.forEach(e => s.push([e.name, hh(e.act), hh(e.avgAct), e.sess, hh(e.span), hh(e.idle), e.edited, e.bulkEvents, e.future])); s.push([], by, ...co, ['الساعات تقديرية للنشاط في النظام من فروق أوقات الأحداث، وليست ساعات عمل ولا بصمة حضور. أول/آخر حدث وقت مسجّل فقط.']);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s), 'Summary');
    const d = [['الموظف', 'التاريخ', 'أول دخول/أول تسجيل', 'آخر تسجيل', 'السجلات', 'الجلسات', 'المدى', 'نشاط تقديري', 'فجوات خاملة', 'إدخال جماعي مستبعد']]; A.list.forEach(e => e.dl.forEach(x => d.push([e.name, x.day, x.login || x.first, x.last, x.n, x.sess, hh(x.span), hh(x.act), hh(x.idle), x.bulkEvents]))); const ev = [['الموظف', 'التاريخ', 'الوقت', 'النوع', 'رقم المستند/القيد', 'الملف', 'عُدّل بعد الإنشاء', 'مستقبلي']]; A.list.forEach(e => e.events.forEach(x => ev.push([e.name, x.day, x.hm, x.ty, x.ref, x.file, x.edLater ? 'نعم' : '', x.future ? 'نعم' : '']))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ev), 'Events'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(d), 'Daily');
    const tys = Array.from(new Set(A.list.reduce((a, e) => a.concat(Object.keys(e.types)), []))).sort(); const t = [['الموظف'].concat(tys).concat(['الإجمالي'])]; A.list.forEach(e => t.push([e.name].concat(tys.map(k => e.types[k] || 0)).concat([e.n]))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t), 'ByType');
    const LG = A.LG || logAnalyze(); if (LG.has) { const ents = Array.from(new Set(LG.list.reduce((a, u) => a.concat(Object.keys(u.ents)), []))).sort(); const l = [['الموظف', 'إجمالي', 'دخول', 'عملاء أُضيفوا', 'موردين أُضيفوا', 'قيود أُضيفت', 'قيود عُدّلت', 'قيود حُذفت', 'مشتريات', 'من', 'إلى'].concat(ents.map(k => k.replace('|', ' - ')))]; LG.list.forEach(u => l.push([u.name, u.n, u.nLogin, u.cust, u.sup, u.jAdd, u.jEdit, u.jDel, u.nBuy, u.buyFrom, u.buyTo].concat(ents.map(k => u.ents[k] || 0)))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(l), 'ActivityLog'); const ed = [['الموظف', 'التاريخ', 'الوقت', 'التفاصيل']]; LG.list.forEach(u => u.edited.forEach(x => ed.push([u.name, x.day, x.hm, x.txt]))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ed), 'EditedJournals'); const dd = [['الموظف', 'التاريخ', 'أول دخول', 'أول حركة', 'آخر حركة', 'عدد الحركات', 'ساعات نشاط تقديرية (ليست حضورًا)']]; LG.list.forEach(u => u.dl.forEach(x => dd.push([u.name, x.day, x.login, x.first, x.last, x.n, hh(x.act)]))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dd), 'LogDaily'); }
const mv = [['الموظف','التاريخ','الوقت','الحركة','النوع','الكود/الرقم','البيان','الحقل','كان (قبل)','بقى (بعد)','المصدر']]; allMovements(A, LG).forEach(x => { if (x.changes && x.changes.length) x.changes.forEach(c => mv.push([x.user,x.day,x.hm,x.kind,x.ent||x.ty,x.ref,x.desc||x.act||'',c.field,c.before,c.after,x.source||x.file||''])); else mv.push([x.user,x.day,x.hm,x.kind,x.ent||x.ty,x.ref,x.desc||x.act||'','','','',x.source||x.file||'']); }); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mv), 'Movements');
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي' };
    (window.__xlsave ? window.__xlsave(wb, 'employee-activity.xlsx') : XLSX.writeFile(wb, 'employee-activity.xlsx'));
  }
  const printNow = html => { const r = $('printroot'); r.innerHTML = html; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  let LAST = null;
  function view() {
    const A = analyze(); LAST = A;
    let h = '<div class="card"><h3>' + T('👥 تقرير نشاط الموظفين', '👥 Employee activity') + '</h3><div class="hint">' + T('يقرأ ملفات دفترة المحمّلة (فواتير، قيود، إيرادات، مصروفات، منتجات...) ويطلع لكل موظف ما سجّله ومتى والساعات التقديرية والتعديلات بعد الإنشاء. بيلاحظ فقط ولا يسجل شيئًا.', 'Reads loaded Daftra files.') + '</div>';
    h += '<div class="row"><label>' + T('من تاريخ', 'From') + '<input type="date" id="em-from" value="' + esc(ST.from) + '"></label><label>' + T('إلى تاريخ', 'To') + '<input type="date" id="em-to" value="' + esc(ST.to) + '"></label>' + (A.list.length ? '<label>' + T('الموظف (للتفصيل اليومي)', 'Employee (daily detail)') + '<select id="em-emp">' + A.list.map(e => '<option value="' + esc(e.id) + '"' + (e.id === (ST.emp || A.list[0].id) ? ' selected' : '') + '>' + esc(e.name) + '</option>').join('') + '</select></label>' : '') + '<label>' + T('حد أدنى لكل حدث (دقيقة)', 'Min minutes/event') + '<select id="em-block">' + [5, 10, 15, 30].map(v => '<option value="' + v + '"' + (ST.block === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label><label>' + T('انقطاع الجلسة بعد فاصل (دقيقة)', 'Session gap (min)') + '<select id="em-gap">' + [30, 60, 90, 120].map(v => '<option value="' + v + '"' + (ST.gap === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label></div><div class="row"><button class="btn" id="em-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="em-xl">⬇ Excel</button></div></div><div class="card" id="em-body">' + report(A, false) + '</div>';
    const LG = logAnalyze(), ff = A.C.files.concat(LG.files), ds = H().S.ds || [], md = ST.man ? ds.find(d => d.name === ST.man.name) : null;
    h = h.replace('<div class="card" id="em-body">', '<div class="card"><div style="background:#eef6ff;border:1px solid #93c5fd;border-radius:8px;padding:10px 12px;line-height:1.9;font-size:13px"><b>' + T('الأعمدة اللي لقيتها: ', 'Columns found: ') + '</b>' + (ff.length ? ff.filter(f => f.used).map(f => esc(f.name) + ' ← ' + esc(f.st)).join('<br>') || T('لا يوجد ملف فيه موظف ووقت.', 'None.') : T('لا توجد ملفات محمّلة.', 'No files.')) + '<br>' + T('يعمل مع أي برنامج محاسبي: دفترة (سجل النشاطات أو staff_id/created)، أودو (create_uid / write_uid / create_date / write_date أو سجل التدقيق)، أو أي ملف فيه مستخدم وتاريخ وإجراء.', 'Works with any system.') + '</div><details style="margin-top:8px"' + (ST.man ? ' open' : '') + '><summary style="cursor:pointer">' + T('لو ما لقيتش ملفك: اختر الأعمدة يدويًا (سجل نشاطات)', 'Pick columns manually') + '</summary><div class="row" style="margin-top:6px"><label>' + T('الملف', 'File') + '<select id="em-mf"><option value="">—</option>' + ds.filter(d => d && d.headers).map(d => '<option value="' + esc(d.name) + '"' + (md && md.name === d.name ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('') + '</select></label>' + (md ? [['u', 'عمود المستخدم/الموظف *'], ['dt', 'عمود التاريخ/الوقت *'], ['a', 'عمود الإجراء (إضافة/تعديل/حذف)'], ['ds', 'عمود التفاصيل/البيان'], ['ec', 'عمود نوع المعاملة (اختياري)']].map(f => '<label>' + T(f[1], f[0]) + '<select data-emf="' + f[0] + '"><option value="">—</option>' + md.headers.map((x, j) => '<option value="' + j + '"' + (ST.man[f[0]] === j ? ' selected' : '') + '>' + esc(norm(x) || ('عمود ' + (j + 1))) + '</option>').join('') + '</select></label>').join('') : '') + '</div></details></div><div class="card" id="em-body">');
    return h;
  }
  function bind() {
    if ($('em-mf')) $('em-mf').onchange = e => { const nm = e.target.value; ST.man = nm ? { name: nm, u: -1, dt: -1, a: -1, ds: -1, ec: -1 } : null; if (ST.man) { const d = (H().S.ds || []).find(x => x.name === nm), g = rx => d.headers.findIndex(h => rx.test(norm(h))); ST.man.u = g(/user|staff|employee|author|مستخدم|موظف|uid/i); ST.man.dt = g(/date|time|تاريخ|وقت|created/i); ST.man.a = g(/action|event|method|إجراء|الاجراء|حركة|عملية/i); ST.man.ds = g(/description|details|body|subject|تفاصيل|وصف|بيان/i); ST.man.ec = g(/model|entity|document|نوع/i); } window.__render(); };
    document.querySelectorAll('[data-emf]').forEach(sl => sl.onchange = () => { ST.man[sl.dataset.emf] = sl.value === '' ? -1 : +sl.value; window.__render(); });
    const rr = () => window.__render();
    if ($('em-from')) $('em-from').onchange = e => { ST.from = e.target.value; rr(); };
    if ($('em-to')) $('em-to').onchange = e => { ST.to = e.target.value; rr(); };
    if ($('em-emp')) $('em-emp').onchange = e => { ST.emp = e.target.value; rr(); };
    if ($('em-block')) $('em-block').onchange = e => { ST.block = +e.target.value; rr(); };
    if ($('em-gap')) $('em-gap').onchange = e => { ST.gap = +e.target.value; rr(); };
document.querySelectorAll('[data-emev]').forEach(b => b.onclick = () => { ST.selEv = b.dataset.emev; window.__render(); setTimeout(() => { const d = $('em-ev-detail'); if (d) d.scrollIntoView({ block: 'center' }); }, 50); });
    if ($('em-q')) $('em-q').onchange = e => { ST.q = e.target.value; rr(); };
    if ($('em-kind')) $('em-kind').onchange = e => { ST.kind = e.target.value; rr(); };
    if ($('em-pdf')) $('em-pdf').onclick = () => { const A = analyze(); printNow(report(A, true)); };
    if ($('em-xl')) $('em-xl').onclick = () => { const A = analyze(); A.LG = logAnalyze(); if (A.list.length || A.LG.has) exportXlsx(A); };
  }
  window.__EMPA = analyze; window.__EMPL = logAnalyze;
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['staff', T('👥 نشاط الموظفين', '👥 Employee activity')]); E.views.staff = view; E.binds.staff = bind;
})();
