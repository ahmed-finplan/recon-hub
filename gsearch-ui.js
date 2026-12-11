/* gsearch-ui.js - one global search bar on every page: customers, suppliers, accounts, projects (cost centers), entries */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a, esc = s => H().esc(s), fmt = n => H().fmt(n);
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  let IDX = null, SIG = '', SEL = null;
  function index() {
    const S = window.__STMT; if (!S || !S.lines) return null; let L; try { L = S.lines(); } catch (e) { L = null; } if (!L || !L.length) return null;
    let _h = 5381; for (const l of L) { const t = l.date + '|' + l.no + '|' + l.code + '|' + l.acct + '|' + l.dr + '|' + l.cr + '|' + (l.ds || '') + '|' + (l.cc || '') + ';'; for (let i = 0; i < t.length; i++) _h = ((_h << 5) + _h + t.charCodeAt(i)) | 0; }
    const sig = L.length + '|' + _h; if (IDX && SIG === sig) return IDX; SIG = sig;
    try { window.__JST && __JST.build(); } catch (e) { }
    const ST = window.__STMTST || {}, pc = ST.pc || '1204', ps = ST.ps || '2211', acc = {}, cc = {}, en2 = {};
    L.forEach(l => { const k = l.code + ' - ' + l.acct; (acc[k] = acc[k] || []).push(l); if (l.cc) (cc[l.cc] = cc[l.cc] || []).push(l); if (l.no) (en2[l.no] = en2[l.no] || []).push(l); });
    const items = [];
    Object.keys(acc).forEach(k => { const t = String(k.split(' - ')[0]); items.push({ type: t.startsWith(pc) ? 'cust' : t.startsWith(ps) ? 'sup' : 'acct', key: k, lines: acc[k], n: norm(k) }); });
    Object.keys(cc).forEach(k => items.push({ type: 'proj', key: k, lines: cc[k], n: norm(k) }));
    Object.keys(en2).forEach(k => { const d = en2[k][0]; items.push({ type: 'entry', key: k, label: k + ' · ' + d.date + ' · ' + d.ds, lines: en2[k], n: norm(k + ' ' + d.ds + ' ' + d.date) }); });
    return IDX = items;
  }
  const TOOLS = [['guide2','📊 التحليل المالي','Financial analysis التحليل المالي'],['notes','🔎 تقارير Audit — مراجعة القيود والملاحظات','Audit reports مراجعة القيود audit'],['full:owner','👑 تقرير صاحب رأس المال','Owner report صاحب رأس المال'],['full:acct','🧮 التقرير الشامل للمحاسب','Accountant comprehensive report المحاسب'],['cmp2','⚖️ تقارير المقارنات','Comparison reports مقارنات مقارنة ميزانية سنة بسنة Daftra'],['loans','🏦 القروض — أثر القرض على التقارير','Loans قرض قروض تمويل بنك سداد فوائد DSCR'],['feas','📐 دراسة جدوى','Feasibility جدوى مشروع تمويل قرض']];
  const G = [['cust', 'العملاء', 'Customers'], ['sup', 'الموردون', 'Suppliers'], ['acct', 'الحسابات', 'Accounts'], ['proj', 'المشاريع / مراكز التكلفة', 'Projects / cost centers'], ['entry', 'القيود', 'Entries']];
  function mount() {
    if (document.getElementById('gsbar') || !document.getElementById('view')) return;
    const d = document.createElement('div'); d.id = 'gsbar'; d.style.cssText = 'padding:8px 12px;position:relative;z-index:30';
    d.innerHTML = '<input id="gs" autocomplete="off" style="width:100%;max-width:560px;padding:9px 12px;font-size:15px;border:1px solid #8aa;border-radius:8px"><div id="gsr" style="display:none;position:absolute;inset-inline-start:12px;max-width:760px;width:calc(100% - 24px);background:#fff;color:#111;border:1px solid #889;border-radius:8px;box-shadow:0 6px 24px #0004;max-height:70vh;overflow:auto;padding:8px"></div>';
    document.getElementById('view').parentNode.insertBefore(d, document.getElementById('view'));
    const inp = d.querySelector('#gs'), box = d.querySelector('#gsr');
    const ph = () => { inp.placeholder = '🔍 ' + T('بحث في كل شيء: عميل، مورد، حساب، مشروع، قيد...', 'Search everything: customer, supplier, account, project, entry...'); }; ph(); window.__gsph = ph;
    const show = html => { box.innerHTML = html; box.style.display = html ? 'block' : 'none'; };
    function results() {
      const q = norm(inp.value); SEL = null; if (q.length < 2) return show(''); const toolHits = TOOLS.filter(t => q.split(' ').every(x => norm(t[1] + ' ' + t[2]).includes(x))); const toolHtml = toolHits.length ? '<div style="margin:6px 0"><b>' + T('أدوات وتقارير', 'Tools & reports') + '</b>' + toolHits.map(t => '<div><button data-tool="' + t[0] + '" style="width:100%;text-align:start;margin:2px 0;font-weight:700">' + esc(t[1]) + '</button></div>').join('') + '</div>' : '';
      const I = index(); if (!I) return show(toolHtml + '<div>' + T('ارفع ملف قيود اليومية أولًا (أو اسحبه من دفترة) ثم ابحث.', 'Upload the journal entries file first (or pull it from Daftra), then search.') + '</div>');
      const toks = q.split(' '); const hits = I.filter(x => toks.every(t => x.n.includes(t)));
      if (!hits.length) return show(toolHtml + '<div>' + T('لا توجد نتائج لـ "' + esc(inp.value) + '". جرّب جزءًا من الاسم أو الكود.', 'No results for "' + esc(inp.value) + '". Try part of the name or the code.') + '</div>');
      window.__gsHits = hits;
      show(toolHtml + G.map(g => { const hs = hits.map((h, i) => [h, i]).filter(x => x[0].type === g[0]); if (!hs.length) return ''; return '<div style="margin:6px 0"><b>' + T(g[1], g[2]) + ' (' + hs.length + ')</b>' + hs.slice(0, 8).map(x => '<div><button data-gs="' + x[1] + '" style="width:100%;text-align:start;margin:2px 0">' + esc(x[0].label || x[0].key) + '</button></div>').join('') + (hs.length > 8 ? '<small>' + T('اكتب أكثر لتضييق النتائج', 'Type more to narrow') + '</small>' : '') + '</div>'; }).join(''));
    }
    function detail(h) {
      const L = h.lines, dr = L.reduce((t, l) => t + l.dr, 0), cr = L.reduce((t, l) => t + l.cr, 0);
      const open = (h.type === 'cust' || h.type === 'sup') ? '<button class="btn" data-go="' + h.type + '">' + T('فتح الكشف الكامل', 'Open full statement') + '</button> ' : '';
      show('<div><button data-back="1">← ' + T('رجوع', 'Back') + '</button> <b>' + esc(h.label || h.key) + '</b></div><div>' + T('مدين', 'Debit') + ': ' + fmt(dr) + ' · ' + T('دائن', 'Credit') + ': ' + fmt(cr) + ' · ' + T('الفرق', 'Net') + ': ' + fmt(dr - cr) + ' · ' + L.length + ' ' + T('حركة', 'lines') + '</div>' + open +
        '<div style="overflow:auto;max-height:46vh"><table class="t"><tr><th>' + T('التاريخ', 'Date') + '</th><th>' + T('القيد', 'Entry') + '</th><th>' + T('الحساب', 'Account') + '</th><th>' + T('البيان', 'Description') + '</th><th>' + T('مدين', 'Debit') + '</th><th>' + T('دائن', 'Credit') + '</th></tr>' + L.slice(-60).map(l => '<tr><td>' + esc(l.date) + '</td><td>' + esc(l.no) + '</td><td>' + esc(l.code + ' ' + l.acct) + '</td><td>' + esc(l.ds) + '</td><td>' + fmt(l.dr) + '</td><td>' + fmt(l.cr) + '</td></tr>').join('') + '</table></div>' + (L.length > 60 ? '<small>' + T('آخر 60 حركة', 'Last 60 lines') + '</small>' : ''));
      SEL = h;
    }
    inp.oninput = results; inp.onkeydown = e => { if (e.key === 'Escape') { inp.value = ''; show(''); inp.blur(); } }; document.addEventListener('keydown', e => { if (e.key === 'Escape' && box.style.display !== 'none') { show(''); } }); inp.onfocus = () => { if (inp.value.length >= 2 && !SEL) results(); };
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) { show(''); if (window.__RHGO) window.__RHGO(b.dataset.tool); return; }
      if (b.dataset.gs) return detail(window.__gsHits[+b.dataset.gs]);
      if (b.dataset.back) return results();
      if (b.dataset.go && SEL) { const S = window.__STMTST, hh = SEL; S.kind = hh.type === 'sup' ? 'sup' : 'cust'; S.sel = hh.key; H().S.tab = hh.type === 'sup' ? 'pins' : 'pinc'; show(''); window.__render(); window.scrollTo(0, 0); } };
    document.addEventListener('click', e => { if (e.target.isConnected && !d.contains(e.target)) box.style.display = 'none'; });
  }
  const t = setInterval(() => { if (window.__render && document.getElementById('view')) { mount(); if (document.getElementById('gsbar')) clearInterval(t); } }, 200);
  const orig = () => window.__gsph && window.__gsph(); document.addEventListener('click', () => setTimeout(orig, 50));
})();
