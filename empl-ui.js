/* empl-ui.js - employee activity report from Daftra exports (who entered data, when, estimated active hours, later edits) */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n), $ = id => document.getElementById(id);
  const ST = { from: '', to: '', emp: '' }; window.__EMP = ST;
  const norm = s => String(s == null ? '' : s).trim();
  const sfx = h => norm(h).replace(/^.*\./, '').toLowerCase();
  const CO = () => { try { return (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; } catch (e) { return ''; } };
  const TYPES = [[/invoice/i, 'فواتير بيع'], [/purchase_?order|po\b/i, 'أوامر شراء'], [/journal|قيود/i, 'قيود يومية'], [/income/i, 'إيرادات'], [/expense/i, 'مصروفات'], [/payment/i, 'مدفوعات'], [/product/i, 'منتجات'], [/stock/i, 'حركات مخزون'], [/client/i, 'عملاء'], [/supplier/i, 'موردين'], [/treasur/i, 'خزائن وبنوك'], [/estimate|quote/i, 'عروض أسعار'], [/credit/i, 'إشعارات دائنة'], [/refund/i, 'مرتجعات']];
  const typeOf = nm => { const n = norm(nm).replace(/^daftra-/i, '').replace(/\.(csv|xlsx?)$/i, ''); const t = TYPES.find(x => x[0].test(n)); return t ? t[1] : n; };
  const RX_STAFF = [/^staff_id$/, /^(created_by|user_id|employee_id|creator|author|added_by|entered_by)$/, /^(الموظف|المستخدم|أنشأ بواسطة|المنشئ)$/];
  const RX_CRE = [/^(created|created_at|created_date|date_created|تاريخ الإنشاء|وقت الإنشاء)$/];
  const RX_MOD = [/^(modified|updated_at|modified_at|updated|last_modified|تاريخ التعديل)$/];
  const RX_MBY = [/^(modified_by|updated_by|edited_by|approved_by|reviewed_by|last_modified_by)$/];
  const findCol = (d, rxs) => { for (const rx of rxs) { let best = -1, bd = 9; d.headers.forEach((h, i) => { const t = norm(h), s = sfx(h); if (!rx.test(s) && !rx.test(t)) return; const dp = (t.match(/\./g) || []).length; if (dp < bd) { bd = dp; best = i; } }); if (best >= 0) return best; } return -1; };
  const PD = v => { const s = norm(v); const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/); if (!m) return null; if (m[1] === '0000' || m[1] === '1970') return null; const hasT = m[4] !== undefined; return { day: m[1] + '-' + m[2] + '-' + m[3], min: hasT ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : null, hm: hasT ? m[4] + ':' + m[5] : '' }; };
  const hh = mins => { mins = Math.max(0, Math.round(mins)); return Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0'); };
  const r1 = v => Math.round(v * 10) / 10;

  function staffNames() {
    const map = {};
    (H().S.ds || []).forEach(d => { if (!d || !d.headers || !/staff|employee|user|موظف|مستخدم/i.test(norm(d.name))) return; const ic = d.headers.findIndex(h => /^id$/.test(sfx(h))); if (ic < 0) return; const fn = d.headers.findIndex(h => /^first_name$/.test(sfx(h))), ln = d.headers.findIndex(h => /^last_name$/.test(sfx(h))), nm = d.headers.findIndex(h => /^(name|full_name|username)$/.test(sfx(h)) || h === 'الاسم'), em = d.headers.findIndex(h => /^email$/.test(sfx(h))); d.rows.forEach(r => { const id = norm(r[ic]); const n = ((fn >= 0 ? norm(r[fn]) : '') + ' ' + (ln >= 0 ? norm(r[ln]) : '')).trim() || (nm >= 0 ? norm(r[nm]) : '') || (em >= 0 ? norm(r[em]) : ''); if (id && n) map[id] = n; }); });
    return map;
  }
  function staffLast() {
    const m = {}; (H().S.ds || []).forEach(d => { if (!d || !d.headers || !/staff|employee|user|موظف|مستخدم/i.test(norm(d.name))) return; const ic = d.headers.findIndex(h => /^id$/.test(sfx(h))), lc = d.headers.findIndex(h => /^(last_login|last_login_at|last_signin|آخر دخول)$/.test(sfx(h)) || h === 'آخر دخول'); if (ic < 0 || lc < 0) return; d.rows.forEach(r => { const id = norm(r[ic]), v = PD(r[lc]); if (id && v) m[id] = v.day + (v.hm ? ' ' + v.hm : ''); }); });
    return m;
  }
  function collect() {
    const files = [], recs = [], logins = [], names = staffNames(), last = staffLast();
    (H().S.ds || []).forEach(d => {
      if (!d || !d.headers || !d.rows) return; const sc = findCol(d, RX_STAFF), cc = findCol(d, RX_CRE), mc = findCol(d, RX_MOD), bc = findCol(d, RX_MBY);
      const ty = typeOf(d.name);
      if (/login|signin|sign_in|دخول/i.test(norm(d.name)) && sc >= 0 && cc >= 0) { files.push({ name: d.name, ty: 'سجل دخول', rows: d.rows.length, st: 'سجل دخول فعلي ✓', used: true }); d.rows.forEach(r => { const sid = norm(r[sc]), c = PD(r[cc]); if (sid && c) logins.push({ sid, c }); }); return; }
      if (sc < 0 && cc < 0) { if (/invoice|journal|income|expense|payment|product|client|supplier|stock/i.test(norm(d.name))) files.push({ name: d.name, ty, rows: d.rows.length, st: 'لا يوجد حقل موظف ولا وقت إنشاء' }); return; }
      files.push({ name: d.name, ty, rows: d.rows.length, st: (sc >= 0 ? 'حقل الموظف: ' + norm(d.headers[sc]) : 'بدون حقل موظف') + ' | ' + (cc >= 0 ? 'الإنشاء: ' + norm(d.headers[cc]) : 'بدون وقت إنشاء') + (mc >= 0 ? ' | التعديل: ' + norm(d.headers[mc]) : '') + (bc >= 0 ? ' | المعدِّل: ' + norm(d.headers[bc]) : ''), used: sc >= 0 && cc >= 0 });
      if (sc < 0 || cc < 0) return;
      d.rows.forEach(r => { const sid = norm(r[sc]); if (!sid || sid === '0') return; const c = PD(r[cc]); if (!c) return; const m = mc >= 0 ? PD(r[mc]) : null; const bid = bc >= 0 ? norm(r[bc]) : ''; recs.push({ sid, ty, c, m, bid }); });
    });
    return { files, recs, names, logins, last, hasLoginFile: logins.length > 0 };
  }
  function analyze() {
    const C = collect(), nm = id => C.names[id] || ('موظف رقم ' + id), E = {};
    const inR = x => (!ST.from || x.c.day >= ST.from) && (!ST.to || x.c.day <= ST.to);
    C.recs.filter(inR).forEach(x => {
      const e = E[x.sid] = E[x.sid] || { id: x.sid, name: nm(x.sid), n: 0, types: {}, days: {}, edited: 0, editTypes: {}, reviewedByOther: 0, noTime: 0, bulk: 0 };
      e.n++; e.types[x.ty] = (e.types[x.ty] || 0) + 1;
      const dy = e.days[x.c.day] = e.days[x.c.day] || { n: 0, mins: [], types: {} }; dy.n++; dy.types[x.ty] = (dy.types[x.ty] || 0) + 1; if (x.c.min !== null) dy.mins.push(x.c.min); else e.noTime++;
      if (x.m && x.c.min !== null && x.m.min !== null && x.m.min - x.c.min > 1440) { e.edited++; e.editTypes[x.ty] = (e.editTypes[x.ty] || 0) + 1; }
      if (x.bid && x.bid !== x.sid) { const r = E[x.bid] = E[x.bid] || { id: x.bid, name: nm(x.bid), n: 0, types: {}, days: {}, edited: 0, editTypes: {}, reviewedByOther: 0, noTime: 0, bulk: 0 }; r.reviewedByOther++; }
    });
    const LG = {}; C.logins.filter(inR).forEach(x => { const k = x.sid + '|' + x.c.day; if (x.c.hm && (!LG[k] || x.c.hm < LG[k])) LG[k] = x.c.hm; });
    Object.keys(C.last).forEach(id => { if (!E[id] && Object.keys(E).length) { /* staff with a login but no recorded entries */ } });
    const list = Object.values(E).map(e => {
      let span = 0, act = 0, daysT = 0; const dl = Object.keys(e.days).sort().map(k => { const d = e.days[k], m = d.mins.slice().sort((a, b) => a - b); let sp = 0, ac = 0, first = '', last = '', bulk = 0;
        if (m.length) { sp = m[m.length - 1] - m[0]; ac = 5; for (let i = 1; i < m.length; i++) { const g = m[i] - m[i - 1]; ac += g <= 30 ? g : 5; } const cnt = {}; m.forEach(v => cnt[v] = (cnt[v] || 0) + 1); bulk = Math.max.apply(null, Object.values(cnt)); const f = new Date(m[0] * 60000), l = new Date(m[m.length - 1] * 60000); first = String(f.getUTCHours()).padStart(2, '0') + ':' + String(f.getUTCMinutes()).padStart(2, '0'); last = String(l.getUTCHours()).padStart(2, '0') + ':' + String(l.getUTCMinutes()).padStart(2, '0'); span += sp; act += ac; daysT++; if (bulk >= 15) e.bulk++; }
        return { day: k, login: LG[e.id + '|' + k] || '', n: d.n, first, last, span: sp, act: ac, bulk, types: d.types }; });
      return Object.assign(e, { lastLogin: C.last[e.id] || '', dl, span, act, daysT, avgAct: daysT ? act / daysT : 0 });
    }).sort((a, b) => b.n - a.n);
    return { C, list, total: list.reduce((t, e) => t + e.n, 0) };
  }
  const COL = ['#14285a', '#ff7f0e', '#0f766e', '#7c3aed', '#be123c', '#0369a1', '#4d7c0f', '#b45309'];
  const tbl = (head, rows) => '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' + head.map(x => '<th style="background:#14285a;color:#fff;padding:5px 7px;text-align:start;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f6f8fc' : '#fff') + '">' + r.map(c => '<td style="padding:4px 7px;border-bottom:1px solid #e2e6ef">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const sec = (t, b) => '<div style="margin:14px 0"><h3 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:0 0 8px">' + t + '</h3>' + b + '</div>';
  const note = t => '<div style="font-size:12px;color:#444;margin:4px 0 8px;line-height:1.8">' + t + '</div>';
  function spark(e) { const ds = e.dl.slice(-30), mx = Math.max.apply(null, ds.map(d => d.n).concat([1])); return '<div style="display:flex;align-items:flex-end;gap:2px;height:34px;direction:ltr">' + ds.map(d => '<div title="' + d.day + ': ' + d.n + '" style="width:6px;height:' + Math.max(2, Math.round(d.n / mx * 34)) + 'px;background:#ff7f0e;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div>').join('') + '</div>'; }
  function cards(A) {
    return '<div style="display:flex;flex-wrap:wrap;gap:10px">' + A.list.map((e, i) => { const top = Object.entries(e.types).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => esc(x[0]) + ' ' + x[1]).join(' · '); return '<div style="flex:1;min-width:230px;border:1px solid #dfe4ee;border-radius:12px;padding:10px 12px;background:#fff"><div style="display:flex;align-items:center;gap:8px"><div style="width:34px;height:34px;border-radius:50%;background:' + COL[i % COL.length] + ';color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact">' + esc(Array.from(e.name)[0] || '?') + '</div><div><b>' + esc(e.name) + '</b><div style="font-size:11px;color:#666">' + T('رقم الموظف ', 'ID ') + esc(e.id) + (e.lastLogin ? ' · ' + T('آخر دخول ', 'last login ') + esc(e.lastLogin) : '') + '</div></div></div><div style="margin:8px 0;line-height:1.9;font-size:12px">' + T('قيود/سجلات: ', 'Records: ') + '<b>' + e.n + '</b> | ' + T('أيام نشاط: ', 'Active days: ') + '<b>' + e.daysT + '</b><br>' + T('متوسط ساعات النشاط التقديرية/يوم: ', 'Est. active hours/day: ') + '<b>' + hh(e.avgAct) + '</b><br>' + top + '</div>' + spark(e) + '</div>'; }).join('') + '</div>';
  }
  function report(A, forPrint) {
    const co = CO(); let h = '<div class="rp" style="font-family:Tahoma,Arial,sans-serif"><h1 style="color:#14285a;margin:0">' + T('تقرير نشاط الموظفين', 'Employee activity report') + '</h1>' + (ST.from || ST.to ? '<div style="font-size:12px;color:#555">' + T('الفترة: ', 'Period: ') + esc(ST.from || '…') + ' → ' + esc(ST.to || '…') + '</div>' : '') + (co ? '<div style="font-size:12px;color:#555">' + T('الشركة: ', 'Company: ') + esc(co) + '</div>' : '') + '<div style="font-size:12px;color:#555">إعداد: أحمد المغازي ومحمد اللواتي</div>';
    if (!A.list.length) return h + note(T('لا توجد سجلات فيها حقل موظف ووقت إنشاء في الملفات المحمّلة. حمّل ملفات الفواتير والقيود والإيرادات والمصروفات والمنتجات من دفترة (فيها staff_id وcreated).', 'No records with staff and created time.')) + filesTbl(A) + '</div>';
    h += '<div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:10px;margin:10px 0;line-height:1.9;font-size:12.5px"><b>' + T('ماذا يثبت هذا التقرير وماذا لا يثبت: ', 'What this proves: ') + '</b>' + T('يبيّن مين سجّل كل قيد/فاتورة ومتى (من حقل الموظف ووقت الإنشاء في الملفات). الساعات تقديرية من فروق الأوقات بين السجلات، وليست بصمة حضور: لو الموظف اشتغل ساعات من غير ما يسجل حاجة ما بتظهرش، وأي استيراد جماعي بيظهر كأنه نشاط لحظي. «عُدّل بعد الإنشاء» معناه إن تاريخ التعديل بعد الإنشاء بأكتر من يوم؛ الملف في الغالب لا يقول مين عدّل، فبننسبه لمن أنشأ السجل إلا لو في حقل «المعدِّل».', 'Shows who created records and when.') + ' ' + (A.C.hasLoginFile ? 'وقت الدخول مأخوذ من سجل الدخول الفعلي.' : 'لم يُحمَّل سجل دخول يومي: المتاح هو «آخر دخول مسجّل» لكل موظف (آخر مرة فقط، مش كل يوم) إن وُجد في ملف الموظفين، وفي الجدول اليومي استُخدم أول تسجيل في اليوم كبديل تقديري مكتوب عليه بوضوح.') + ' ' + T('وقت الملفات بتوقيت الخادم وقد يختلف عن توقيت السعودية.', 'Hours are estimates, not a time clock.') + '</div>';
    h += sec(T('١. بطاقات الموظفين', '1. Employee cards'), note(T('بيعرض: لكل موظف عدد ما سجّله، وأيام نشاطه، ومتوسط ساعات النشاط التقديرية، وأكتر أنواع عمله، ورسم صغير لعدد السجلات يوميًا (آخر 30 يوم نشاط).', 'Cards.')) + cards(A));
    h += sec(T('٢. ملخص لكل موظف', '2. Summary per employee'), note(T('الساعات التقديرية = مجموع الفواصل بين سجلات اليوم لو الفاصل 30 دقيقة أو أقل (+5 دقائق لكل بداية). «المدى» = من أول سجل لآخر سجل في اليوم، وهو الحد الأقصى المحتمل.', 'Est. hours = sum of gaps up to 30 min.')) + tbl(['الموظف', 'عدد السجلات', 'أيام النشاط', 'إجمالي ساعات تقديرية', 'متوسط ساعات/يوم', 'إجمالي المدى', 'عُدّل بعد الإنشاء', 'أيام فيها إدخال جماعي', 'آخر دخول مسجّل للبرنامج'], A.list.map(e => [esc(e.name), e.n, e.daysT, hh(e.act), hh(e.avgAct), hh(e.span), e.edited, e.bulk, esc(e.lastLogin || '—')])));
    const tys = Array.from(new Set(A.list.reduce((a, e) => a.concat(Object.keys(e.types)), []))).sort();
    h += sec(T('٣. ما سجّله كل موظف حسب النوع', '3. Entries by type'), note(T('بيعرض: عدد السجلات التي أنشأها كل موظف في كل نوع (فواتير، قيود، مصروفات...).', 'Entries by type.')) + tbl(['الموظف'].concat(tys.map(esc)).concat(['الإجمالي']), A.list.map(e => [esc(e.name)].concat(tys.map(t => e.types[t] || 0)).concat([e.n]))));
    h += sec(T('٤. تعديلات بعد الإنشاء (للمراجعة)', '4. Edited after creation'), note(T('بيعرض: السجلات اللي اتعدّلت بعد إنشائها بأكتر من يوم. ده مؤشر لمراجعة أو تصحيح، مش دليل على خطأ. لو الملف فيه حقل «المعدِّل» بيظهر عمود «راجع لغيره».', 'Edits.')) + tbl(['الموظف (منشئ السجل)', 'سجلات عُدّلت', 'أكتر نوع اتعدّل', 'سجلات راجعها لغيره'], A.list.map(e => { const t = Object.entries(e.editTypes).sort((a, b) => b[1] - a[1])[0]; return [esc(e.name), e.edited, t ? esc(t[0]) + ' (' + t[1] + ')' : '-', e.reviewedByOther]; })));
    const sel = A.list.find(e => e.id === ST.emp) || (forPrint ? null : A.list[0]);
    const dets = forPrint ? A.list : (sel ? [sel] : []);
    dets.forEach(e => { h += sec(T('٥. التفصيل اليومي: ', '5. Daily detail: ') + esc(e.name), (forPrint ? '' : note(T('بيعرض: لكل يوم أول وآخر تسجيل وعدد السجلات والساعات التقديرية. اختر الموظف من القائمة أعلاه.', 'Daily detail.'))) + tbl(['التاريخ', A.C.hasLoginFile ? 'أول دخول (من سجل الدخول)' : 'أول تسجيل (تقدير بدل وقت الدخول)', 'آخر تسجيل', 'عدد السجلات', 'المدى', 'ساعات تقديرية', 'ملاحظة'], e.dl.slice().reverse().slice(0, forPrint ? 31 : 60).map(d => [d.day, (A.C.hasLoginFile ? (d.login || '-') : (d.first || '-')), d.last || '-', d.n, hh(d.span), hh(d.act), d.bulk >= 15 ? '<span style="color:#b45309">' + T('إدخال جماعي (' + d.bulk + ' سجل في نفس الدقيقة)', 'bulk') + '</span>' : (d.first ? '' : T('بدون وقت', 'no time'))]))); });
    h += sec(T('٦. الملفات المستخدمة', '6. Files used'), note(T('بيعرض: كل ملف اتفحص وهل فيه حقل الموظف ووقت الإنشاء. الملفات اللي ما فيهاش حقل موظف مش داخلة في الحساب.', 'Files.')) + filesTbl(A));
    return h + '</div>';
  }
  const filesTbl = A => A.C.files.length ? tbl(['الملف', 'النوع', 'عدد الصفوف', 'الحالة'], A.C.files.map(f => [esc(f.name), esc(f.ty), f.rows, esc(f.st) + (f.used ? ' ✓' : '')])) : '';
  function exportXlsx(A) {
    const by = ['إعداد: أحمد المغازي ومحمد اللواتي'], co = CO() ? [['الشركة: ' + CO()]] : []; const wb = XLSX.utils.book_new();
    const s = [['تقرير نشاط الموظفين'], ...(ST.from || ST.to ? [['الفترة', ST.from, ST.to]] : []), [], ['الموظف', 'عدد السجلات', 'أيام النشاط', 'ساعات تقديرية', 'متوسط ساعات/يوم', 'المدى', 'عُدّل بعد الإنشاء', 'أيام إدخال جماعي', 'آخر دخول مسجّل']]; A.list.forEach(e => s.push([e.name, e.n, e.daysT, hh(e.act), hh(e.avgAct), hh(e.span), e.edited, e.bulk, e.lastLogin])); s.push([], by, ...co, ['الساعات تقديرية من فروق أوقات السجلات وليست بصمة حضور.']);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s), 'Summary');
    const d = [['الموظف', 'التاريخ', 'أول دخول/أول تسجيل', 'آخر تسجيل', 'عدد السجلات', 'المدى', 'ساعات تقديرية']]; A.list.forEach(e => e.dl.forEach(x => d.push([e.name, x.day, x.login || x.first, x.last, x.n, hh(x.span), hh(x.act)]))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(d), 'Daily');
    const tys = Array.from(new Set(A.list.reduce((a, e) => a.concat(Object.keys(e.types)), []))).sort(); const t = [['الموظف'].concat(tys).concat(['الإجمالي'])]; A.list.forEach(e => t.push([e.name].concat(tys.map(k => e.types[k] || 0)).concat([e.n]))); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t), 'ByType');
    wb.Workbook = { Views: [{ RTL: true }] }; wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي' };
    (window.__xlsave ? window.__xlsave(wb, 'employee-activity.xlsx') : XLSX.writeFile(wb, 'employee-activity.xlsx'));
  }
  const printNow = html => { const r = $('printroot'); r.innerHTML = html; const t0 = document.title; document.title = T('تقرير', 'Report'); document.body.classList.add('printing'); const back = () => { document.title = t0; window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); setTimeout(() => window.print(), 150); };
  let LAST = null;
  function view() {
    const A = analyze(); LAST = A;
    let h = '<div class="card"><h3>' + T('👥 تقرير نشاط الموظفين', '👥 Employee activity') + '</h3><div class="hint">' + T('يقرأ ملفات دفترة المحمّلة (فواتير، قيود، إيرادات، مصروفات، منتجات...) ويطلع لكل موظف ما سجّله ومتى والساعات التقديرية والتعديلات بعد الإنشاء. بيلاحظ فقط ولا يسجل شيئًا.', 'Reads loaded Daftra files.') + '</div>';
    h += '<div class="row"><label>' + T('من تاريخ', 'From') + '<input type="date" id="em-from" value="' + esc(ST.from) + '"></label><label>' + T('إلى تاريخ', 'To') + '<input type="date" id="em-to" value="' + esc(ST.to) + '"></label>' + (A.list.length ? '<label>' + T('الموظف (للتفصيل اليومي)', 'Employee (daily detail)') + '<select id="em-emp">' + A.list.map(e => '<option value="' + esc(e.id) + '"' + (e.id === (ST.emp || A.list[0].id) ? ' selected' : '') + '>' + esc(e.name) + '</option>').join('') + '</select></label>' : '') + '</div><div class="row"><button class="btn" id="em-pdf">🖨 ' + T('PDF / طباعة', 'PDF / Print') + '</button> <button class="btn" id="em-xl">⬇ Excel</button></div></div><div class="card" id="em-body">' + report(A, false) + '</div>';
    return h;
  }
  function bind() {
    const rr = () => window.__render();
    if ($('em-from')) $('em-from').onchange = e => { ST.from = e.target.value; rr(); };
    if ($('em-to')) $('em-to').onchange = e => { ST.to = e.target.value; rr(); };
    if ($('em-emp')) $('em-emp').onchange = e => { ST.emp = e.target.value; rr(); };
    if ($('em-pdf')) $('em-pdf').onclick = () => { const A = analyze(); printNow(report(A, true)); };
    if ($('em-xl')) $('em-xl').onclick = () => { const A = analyze(); if (A.list.length) exportXlsx(A); };
  }
  window.__EMPA = analyze;
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['staff', T('👥 نشاط الموظفين', '👥 Employee activity')]); E.views.staff = view; E.binds.staff = bind;
})();
