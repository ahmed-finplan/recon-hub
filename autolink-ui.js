/* autolink-ui.js - automatic linking between uploaded reports: finds shared keys, shows links, lets the user override */
(function () {
  'use strict';
  const A = window.Acct, H = () => window.__H, esc = s => H().esc(s), $ = id => document.getElementById(id);
  const en = () => !!(window.I18N && I18N.en && I18N.en()); const T = (a, e) => en() ? e : a;
  const L = { links: null, over: {}, off: {}, ts: 0 };
  function norm(v) { let s = v === null || v === undefined ? '' : String(v).replace(/[\u200E\u200F\u00A0]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); if (/^0*\d+(\.0+)?$/.test(s)) s = s.replace(/\.0+$/, '').replace(/^0+(?=\d)/, ''); return s; }
  const rowsOf = x => x ? (x.t ? x.t.rows : x.rows || []) : [];
  function tables() {
    const B = window.__ACCT && window.__ACCT.built, out = [];
    const add = (name, rows, derive) => { if (!rows || !rows.length) return; const heads = Object.keys(rows[0]).filter(k => k !== 'posting'); let rs = rows; if (derive) { rs = rows.map(r => Object.assign({}, r, derive(r))); heads.push(...Object.keys(derive(rows[0]))); } out.push({ name, heads, rows: rs.map(r => heads.map(h => r[h])) }); };
    if (B) {
      if (B.merged) add(T('ميزان المراجعة المدمج', 'Trial balance (merged)'), B.merged.t.rows);
      add(T('مبيعات البنود', 'Sales lines'), B.sales ? B.sales.rows : null);
      add(T('كشف حساب العملاء', 'Customer statement'), rowsOf(B.stmt));
      add(T('مراكز التكلفة (المشاريع)', 'Cost centers (projects)'), rowsOf(B.cc));
      add(T('قائمة العملاء', 'Clients list'), rowsOf(B.clients), r => ({ 'حساب العميل (مشتق من الكود)': r['الكود'] ? A.custAcc(r['الكود']) : '' }));
      add(T('قائمة الموردين', 'Suppliers list'), rowsOf(B.sup), r => ({ 'حساب المورد (مشتق من الكود)': r['الكود'] ? A.supAcc(r['الكود']) : '' }));
    }
    const M = window.__MERGE; if (M) M.ds.forEach(d => { if (!out.some(t => t.name === d.name)) out.push({ name: d.name, heads: d.heads, rows: d.rows }); });
    return out;
  }
  function colInfo(t, j) {
    const set = new Set(); let n = 0, dec = 0, tot = 0;
    t.rows.forEach(r => { const v = r[j]; if (v === '' || v === null || v === undefined) return; tot++; if (typeof v === 'number' && !Number.isInteger(v)) dec++; const s = norm(v); if (s) { set.add(s); n++; } });
    return { set, n, dec, tot, uniq: set.size / Math.max(1, n) };
  }
  const nameSim = (a, b) => { const x = String(a).toLowerCase().replace(/[^a-z\u0600-\u06ff]/g, ''), y = String(b).toLowerCase().replace(/[^a-z\u0600-\u06ff]/g, ''); if (!x || !y) return 0; if (x === y) return 1; return (x.includes(y) || y.includes(x)) ? 0.7 : 0; };
  const ROLES = [['inv', /فاتور|invoice/i], ['cust', /عميل|customer|client/i], ['supp', /مورد|supplier|vendor/i], ['proj', /مشروع|project|مركز|cost/i], ['acct', /حساب|account/i], ['code', /كود|code/i], ['name', /اسم|name/i], ['je', /قيد|journal/i]];
  const roleOf = h => { const r = ROLES.filter(x => x[1].test(h)).map(x => x[0]); return r; };
  const isCounter = h => /^(index|#|م|id|المعرف)$/i.test(String(h).trim());
  function discover() {
    const tb = tables(); const infos = tb.map(t => t.heads.map((h, j) => colInfo(t, j)));
    const cand = [];
    for (let a = 0; a < tb.length; a++) for (let b = a + 1; b < tb.length; b++) {
      const found = [];
      tb[a].heads.forEach((ha, ja) => { const ia = infos[a][ja]; if (isCounter(ha) || ia.set.size < 3 || ia.dec > ia.tot * 0.3) return;
        tb[b].heads.forEach((hb, jb) => { const ib = infos[b][jb]; if (isCounter(hb) || ib.set.size < 3 || ib.dec > ib.tot * 0.3) return;
          let inter = 0; const [s, l] = ia.set.size <= ib.set.size ? [ia.set, ib.set] : [ib.set, ia.set]; s.forEach(v => { if (l.has(v)) inter++; });
          if (inter < 3) return; const cont = inter / s.size; if (cont < 0.5) return;
          if (/^\d{4}-\d{2}-\d{2}$/.test([...s][0] || '')) return;
          const ra = roleOf(ha), rb = roleOf(hb); const shared = ra.filter(x => rb.includes(x)).length; const spec = ra.filter(x => rb.includes(x) && x !== 'code' && x !== 'name').length; const ent = t => t.heads.some(h => /عميل|customer|client/i.test(h)) ? 'c' : t.heads.some(h => /مورد|supplier|vendor/i.test(h)) ? 's' : ''; if (!spec && ent(tb[a]) && ent(tb[b]) && ent(tb[a]) !== ent(tb[b])) return; if (!shared && s.size < 8) return;
          const smallInt = x => [...x.set].every(v => /^\d{1,4}$/.test(v));
          if (smallInt(ia) && smallInt(ib) && !shared) return;
          if (ra.length && rb.length && !shared && !(ra.includes('acct') && rb.includes('code')) && !(ra.includes('code') && rb.includes('acct'))) { if (cont < 0.95) return; }
          const score = cont * 0.55 + nameSim(ha, hb) * 0.1 + Math.min(ia.uniq, ib.uniq) * 0.15 + (shared ? 0.2 : 0);
          found.push({ a, b, ja, jb, ha, hb, inter, cont, score, ua: ia.set.size, ub: ib.set.size });
        }); });
      found.sort((x, y) => y.score - x.score); const usedA = new Set(), usedB = new Set(); let n = 0;
      found.forEach(f => { if (n >= 2 || usedA.has(f.ja) || usedB.has(f.jb)) return; usedA.add(f.ja); usedB.add(f.jb); n++; cand.push(f); });
    }
    cand.sort((x, y) => y.score - x.score); for (let i = cand.length - 1; i >= 0; i--) if (cand[i].score < 0.6) cand.splice(i, 1);
    return { tb, tables: tb, links: cand };
  }
  const conf = s => s >= 0.75 ? ['high', T('عالية', 'High')] : s >= 0.55 ? ['med', T('متوسطة', 'Medium')] : ['low', T('منخفضة', 'Low')];
  function getLinks() { if (!L.links) L.links = discover(); return L.links; }
  function joinLeft(ta, ka, tb, kb) {
    const idx = new Map(); tb.rows.forEach(r => { const k = norm(r[kb]); if (k) (idx.get(k) || idx.set(k, []).get(k)).push(r); });
    const emp = Array(tb.heads.length).fill(''); const rows = [];
    ta.rows.forEach(r => { const hit = idx.get(norm(r[ka])); if (hit) hit.forEach(h => rows.push(r.concat(h))); else rows.push(r.concat(emp)); });
    return { name: ta.name + ' ⟕ ' + tb.name, heads: ta.heads.concat(tb.heads.map(h => ta.heads.includes(h) ? h + '.2' : h)), rows };
  }
  function view() {
    const B = window.__ACCT && window.__ACCT.built; const D = getLinks(); const tb = D.tables || D.tb;
    let h = '<div class="card"><h3>' + T('الربط التلقائي بين الملفات', 'Automatic linking between files') + '</h3><div class="hint">' + T('الأداة تقارن قيم كل الأعمدة في كل الجداول المرفوعة (العملاء، الحسابات، الفواتير، المشاريع، القيود...) وتقترح مفاتيح الربط تلقائيًا بدون أي إعداد. ما يظهر هنا اقتراح مبني على تطابق القيم الفعلي. غيّر العمود أو أوقف أي ربط تراه خطأ.', 'The tool compares the values of every column in every uploaded table (clients, accounts, invoices, projects, journals...) and proposes join keys automatically. Each proposal is based on actual value overlap. Change the column or switch off any link you think is wrong.') + '</div><div style="margin-top:8px"><button class="btn" id="alr">' + T('إعادة الفحص', 'Rescan') + '</button></div></div>';
    if (tb.length < 2) return h + '<div class="card">' + T('ارفع ملفين على الأقل من تبويب المحاسبة أو دمج الملفات.', 'Upload at least two files in the Accounting or Merge tab.') + '</div>';
    h += '<div class="card"><h3>' + T('الجداول المقروءة', 'Tables read') + '</h3>' + tb.map(t => '<span class="chip">' + esc(t.name) + ' (' + t.rows.length + ')</span> ').join('') + '</div>';
    if (!D.links.length) return h + '<div class="card">' + T('لم أجد أعمدة مشتركة بتطابق كافٍ. استخدم تبويب دمج الملفات لاختيار المفاتيح يدويًا.', 'No columns with enough shared values were found. Use the Merge tab to pick keys manually.') + '</div>';
    h += '<div class="card"><h3>' + T('الروابط المكتشفة', 'Detected links') + ' (' + D.links.length + ')</h3><div class="tbl"><table><thead><tr><th>' + T('الجدول الأول', 'Table A') + '</th><th>' + T('عمود الربط', 'Key A') + '</th><th>' + T('الجدول الثاني', 'Table B') + '</th><th>' + T('عمود الربط', 'Key B') + '</th><th>' + T('قيم مشتركة', 'Shared') + '</th><th>' + T('الثقة', 'Confidence') + '</th><th>' + T('استخدام', 'Use') + '</th><th></th></tr></thead><tbody>';
    D.links.forEach((l, i) => {
      const o = L.over[i] || {}; const ja = o.ja !== undefined ? o.ja : l.ja, jb = o.jb !== undefined ? o.jb : l.jb; const c = conf(l.score);
      const opts = (t, sel) => t.heads.map((x, k) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
      h += '<tr><td>' + esc(tb[l.a].name) + '</td><td><select data-al="' + i + ':a">' + opts(tb[l.a], ja) + '</select></td><td>' + esc(tb[l.b].name) + '</td><td><select data-al="' + i + ':b">' + opts(tb[l.b], jb) + '</select></td><td class="n">' + l.inter + ' / ' + Math.min(l.ua, l.ub) + ' (' + Math.round(l.cont * 100) + '%)</td><td class="c-' + c[0] + '">' + c[1] + '</td><td><input type="checkbox" data-alu="' + i + '"' + (L.off[i] ? '' : ' checked') + '></td><td><button class="btn sm" data-alj="' + i + '">' + T('ضمّه في صفحة الدمج', 'Send to Merge') + '</button></td></tr>';
    });
    h += '</tbody></table></div><div style="margin-top:8px"><button class="btn" id="alx">' + T('تحميل قائمة الروابط (Excel)', 'Download link list (Excel)') + '</button></div></div>';
    h += '<div class="card"><h3>' + T('خريطة الربط', 'Link map') + '</h3><div class="hint">' + D.links.filter((l, i) => !L.off[i]).map(l => esc(tb[l.a].name) + '.' + esc(tb[l.a].heads[l.ja]) + '  ⟷  ' + esc(tb[l.b].name) + '.' + esc(tb[l.b].heads[l.jb])).join('<br>') + '</div></div>';
    return h;
  }
  function bind() {
    const D = getLinks(); const tb = D.tb;
    const r = $('alr'); if (r) r.onclick = () => { L.links = null; L.over = {}; L.off = {}; window.__render(); };
    document.querySelectorAll('select[data-al]').forEach(s => s.onchange = () => { const [i, side] = s.dataset.al.split(':'); const o = L.over[i] = L.over[i] || {}; o[side === 'a' ? 'ja' : 'jb'] = +s.value; const l = D.links[+i]; if (side === 'a') l.ja = +s.value; else l.jb = +s.value; window.__render(); });
    document.querySelectorAll('input[data-alu]').forEach(c => c.onchange = () => { L.off[c.dataset.alu] = !c.checked; window.__render(); });
    document.querySelectorAll('button[data-alj]').forEach(b => b.onclick = () => { const l = D.links[+b.dataset.alj]; const j = joinLeft(tb[l.a], l.ja, tb[l.b], l.jb); const M = window.__MERGE; M.ds.push({ name: j.name, aoa: [j.heads].concat(j.rows), hr: 0, heads: j.heads, rows: j.rows }); H().toast(T('أضيف الجدول المدمج إلى صفحة الدمج', 'Joined table added to the Merge page')); });
    const x = $('alx'); if (x) x.onclick = () => H().download([[T('الروابط', 'Links'), [[T('الجدول الأول', 'Table A'), T('العمود', 'Key A'), T('الجدول الثاني', 'Table B'), T('العمود', 'Key B'), T('قيم مشتركة', 'Shared'), T('نسبة التطابق', 'Overlap %'), T('مستخدم', 'Used')]].concat(D.links.map((l, i) => [tb[l.a].name, tb[l.a].heads[l.ja], tb[l.b].name, tb[l.b].heads[l.jb], l.inter, Math.round(l.cont * 100), L.off[i] ? 'no' : 'yes']))]], 'auto-links.xlsx');
  }
    window.__AUTOLINK = { discover, tables };
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['alink', '★ الربط التلقائي بين الملفات']); EXT.views.alink = view; EXT.binds.alink = bind;
})();
