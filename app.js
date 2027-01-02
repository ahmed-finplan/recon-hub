(function () {
  'use strict';
  const C = window.Core;
  const $ = id => document.getElementById(id);
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Number formatting cached: toLocaleString per cell was the single biggest
  // cost of building a large table (1500 rows x 8 cols measured ~190ms).
  const _fmtC = new Map();
  const fmt = n => { if (n === null || n === undefined || n === '') return ''; const v = Math.abs(Number(n)) < 0.005 ? 0 : Number(n); let s = _fmtC.get(v); if (s === undefined) { if (_fmtC.size > 20000) _fmtC.clear(); s = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); _fmtC.set(v, s); } return s; };
  const S = { tab: 'home', ds: [], cur: 0, undo: [], recon: null, rsub: 'matched', cmp: null, f: {} };
  const TABS = [['files', '١. الملفات وتجهيز البيانات'], ['recon', '٢. مطابقة الحسابات'], ['cmp', '٣. فروقات التقارير'], ['sup', '٤. الموردين ومراكز التكلفة'], ['dash', '٥. لوحة وتحليل مالي'], ['api', '٦. الربط (API / Power BI / Odoo / دفترة)'], ['bi', '٧. Power BI']];

  function toast(m) { const t = $('toast'); t.textContent = (window.I18N && I18N.en()) ? I18N.T(m) : m; t.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 3200); }
  function sel(id, opts, val, extra) { return '<select id="' + id + '" ' + (extra || '') + '>' + opts.map(o => { const v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>'; }
  const dsOpts = () => S.ds.map((d, i) => [i, d.name]);
  const colOpts = (d, none) => (none ? [['', '— بدون —']] : []).concat(d ? d.headers.map((h, j) => [j, h]) : []);
  // Large tables render ONE page (max 250 rows in the DOM) with a pager:
  // every row stays reachable (prev/next/show-all, table search and Excel/PDF
  // export operate on the full set via __RH_TBL), totals are always over ALL
  // rows, and printing expands to all rows. Nothing is silently cut: the
  // pager states page, row range and total count. Small tables are unchanged.
  function tbl(headers, rows, o) {
    o = o || {}; const lim = o.limit || 200;
    const ctx = { num: new Set(o.num || []), raw: new Set(o.raw || []), rowCls: o.rowCls,
      intCol: headers.map(x => /رقم|عدد|كود|^\s*#|\bno\b|number|count|\bid\b|سطر الملف/i.test(String(x || ''))) };
    const pageSize = o.noPage ? rows.length : Math.min(lim, 100);
    const paged = rows.length > pageSize;
    let id = '';
    if (paged) {
      tbl.reg = tbl.reg || new Map(); tbl.seq = (tbl.seq || 0) + 1; id = 'rht' + tbl.seq;
      if (tbl.reg.size > 60) tbl.reg.clear();
      tbl.reg.set(id, { headers, rows, o, ctx, page: 0, pageSize, filter: null, all: false, texts: null });
    }
    let h = '<div class="tbl"><table' + (paged ? ' data-rh-tbl="' + id + '"' : '') + '><thead><tr>' + headers.map(x => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>'
      + tbl.rowsHtml(headers, paged ? rows.slice(0, pageSize) : rows, ctx) + '</tbody>';
    if (o.totals) { h += '<tfoot><tr class="tot" style="font-weight:700;background:#e8edf8"><td colspan="' + Math.max(headers.length - o.totals.length, 1) + '">الإجمالي (' + rows.length + ' صف' + (paged ? '، كل الصفوف مش المعروضة بس' : '') + ')</td>' + o.totals.map(v => '<td class="n' + (typeof v === 'number' && v < 0 ? ' neg' : '') + '">' + esc(typeof v === 'number' ? fmt(v) : v) + '</td>').join('') + '</tr></tfoot>'; }
    h += '</table></div>';
    if (paged) h += tbl.pagerHtml(id, 0, Math.ceil(rows.length / pageSize), 1, pageSize, rows.length);
    if (!rows.length) h += '<div class="hint">لا توجد صفوف.</div>';
    return h;
  }
  tbl.rowsHtml = function (headers, rows, ctx) {
    const parts = [];
    for (const r of rows) {
      let s = '<tr' + (ctx.rowCls ? ' class="' + ctx.rowCls(r) + '"' : '') + '>';
      for (let j = 0; j < r.length; j++) {
        const v = r[j], isN = typeof v === 'number' || ctx.num.has(j);
        s += '<td class="' + (isN ? 'n ' : '') + (typeof v === 'number' && v < 0 ? 'neg' : '') + '">'
          + ((ctx.raw.has(j) && typeof v === 'string') ? v : esc(typeof v === 'number' ? (Number.isInteger(v) && ctx.intCol[j] ? String(v) : fmt(v)) : v)) + '</td>';
      }
      parts.push(s + '</tr>');
    }
    return parts.join('');
  };
  tbl.pagerHtml = function (id, page, pages, from, to, total) {
    return '<div class="hint rh-pager noprint" data-rh-pager="' + id + '">'
      + '<button class="btn sm" type="button" data-rh-pg="prev"' + (page <= 0 ? ' disabled' : '') + '>السابق</button> '
      + '<span data-rh-pginfo>صفحة ' + (page + 1) + ' من ' + pages + ' — صفوف ' + from + '–' + to + ' من ' + total + '</span> '
      + '<button class="btn sm" type="button" data-rh-pg="next"' + (page >= pages - 1 ? ' disabled' : '') + '>التالي</button> '
      + '<button class="btn sm" type="button" data-rh-pg="all">عرض الكل (' + total + ')</button></div>';
  };
  // Pager/search/export/print bridge for paged tables (shared-ui uses it so
  // search + Excel + PDF see the FULL filtered set, not just the page).
  window.__RH_TBL = (function () {
    const disp = e => e.filter || e.rows;
    function paint(table, e) {
      const rows = disp(e), pages = Math.max(1, Math.ceil(rows.length / e.pageSize));
      e.page = Math.min(Math.max(0, e.page), pages - 1);
      const slice = e.all ? rows : rows.slice(e.page * e.pageSize, (e.page + 1) * e.pageSize);
      const tb = table.querySelector('tbody'); if (tb) tb.innerHTML = tbl.rowsHtml(e.headers, slice, e.filter ? Object.assign({}, e.ctx, { rowCls: r => ((e.ctx.rowCls ? e.ctx.rowCls(r) : '') + ' rh-hit').trim() }) : e.ctx);
      const bar = document.querySelector('[data-rh-pager="' + table.dataset.rhTbl + '"]');
      if (bar) {
        const info = bar.querySelector('[data-rh-pginfo]');
        if (info) info.textContent = e.all ? ('كل الصفوف: ' + rows.length + ' من ' + e.rows.length)
          : ('صفحة ' + (e.page + 1) + ' من ' + pages + ' — صفوف ' + (rows.length ? e.page * e.pageSize + 1 : 0) + '–' + Math.min(rows.length, (e.page + 1) * e.pageSize) + ' من ' + rows.length + (e.filter ? ' (مطابقة للبحث، من أصل ' + e.rows.length + ')' : ''));
        bar.querySelectorAll('[data-rh-pg]').forEach(b => { b.disabled = b.dataset.rhPg === 'prev' ? e.page <= 0 : b.dataset.rhPg === 'next' ? e.page >= pages - 1 : false; if (b.dataset.rhPg === 'all') b.textContent = e.all ? 'تصفح بالصفحات' : 'عرض الكل (' + rows.length + ')'; });
      }
      return { shown: slice.length, matched: rows.length, total: e.rows.length };
    }
    const entry = table => table && table.dataset && tbl.reg ? tbl.reg.get(table.dataset.rhTbl) : null;
    document.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-rh-pg]'); if (!b || b.disabled) return;
      const bar = b.closest('[data-rh-pager]'), table = bar && document.querySelector('table[data-rh-tbl="' + bar.dataset.rhPager + '"]');
      const e = entry(table); if (!e) return;
      if (b.dataset.rhPg === 'prev') e.page--; else if (b.dataset.rhPg === 'next') e.page++; else e.all = !e.all;
      paint(table, e);
    });
    // Printing must show every row, not just the current page.
    window.addEventListener('beforeprint', () => document.querySelectorAll('table[data-rh-tbl]').forEach(t => { const e = entry(t); if (e && !e.all) { e._printAll = true; e.all = true; paint(t, e); } }));
    window.addEventListener('afterprint', () => document.querySelectorAll('table[data-rh-tbl]').forEach(t => { const e = entry(t); if (e && e._printAll) { e._printAll = false; e.all = false; paint(t, e); } }));
    return {
      isPaged: table => !!entry(table),
      clear: () => { if (tbl.reg) tbl.reg.clear(); },
      search(table, q) {
        const e = entry(table); if (!e) return null;
        q = String(q || '').trim().toLowerCase();
        if (!q) { e.filter = null; e.page = 0; return paint(table, e); }
        if (!e.texts) e.texts = e.rows.map(r => r.map(v => typeof v === 'number' ? fmt(v) + ' ' + v : String(v == null ? '' : v).replace(/<[^>]*>/g, ' ')).join(' ').toLowerCase());
        e.filter = e.rows.filter((r, i) => e.texts[i].includes(q)); e.page = 0;
        return paint(table, e);
      },
      rowsFor(table) { const e = entry(table); return e ? { headers: e.headers, rows: disp(e), totals: e.o.totals || null, totalCount: e.rows.length } : null; }
    };
  })();
  // IFRS / SOCPA wording for display and exports (internal keys keep the program's own names)
  const TERMS = [['الخصوم وحقوق الملكية', 'الالتزامات وحقوق الملكية'], ['الخصوم طويلة الأجل', 'الالتزامات غير المتداولة'], ['الخصوم غير المتداولة', 'الالتزامات غير المتداولة'], ['الخصوم المتداولة', 'الالتزامات المتداولة'], ['الأصول الثابتة (صافي)', 'الممتلكات والآلات والمعدات (صافي)'], ['الأصول الثابتة', 'الممتلكات والآلات والمعدات'], ['أصول ثابتة', 'ممتلكات وآلات ومعدات'], ['الخصوم', 'الالتزامات'], ['خصوم', 'التزامات']];
  const term = x => { if (typeof x !== 'string') return x; for (const [a, b] of TERMS) if (x.indexOf(a) >= 0) x = x.split(a).join(b); return x; };
  window.__term = term;
  function termDom(root) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const v = n.nodeValue; if (/خصوم|أصول ثابتة|الأصول الثابتة/.test(v)) { const t = term(v); if (t !== v) n.nodeValue = t; } } root.querySelectorAll('option').forEach(o => { if (/خصوم|ثابتة/.test(o.text)) o.text = term(o.text); }); }
  function download(wbSheets, filename) {
    wbSheets = wbSheets.map(([nm, aoa, wd]) => [term(nm), aoa.map(r => r.map(c => typeof c === 'string' ? term(c) : c)), wd]);
    const wb = XLSX.utils.book_new();
    const en = window.I18N && I18N.en();
    wbSheets.forEach(([name, aoa, widths]) => {
      if (en) { name = I18N.T(name); aoa = aoa.map(r => r.map(c => typeof c === 'string' ? I18N.T(c) : c)); }
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = (widths || aoa[0].map(() => 18)).map(w => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    });
    wb.Workbook = { Views: [{ RTL: true }] };
    wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, filename) : XLSX.writeFile(wb, filename));
  }

  // ------------------------------------------------------------ data loading
  function addDs(name, rows, preparsed) {
    const raw = preparsed ? rows : C.cleanRows(rows);
    if (!raw.length) { toast('الملف فاضي: ' + name); return; }
    const d = { name, raw, hdr: preparsed ? 0 : C.detectHeader(raw) };
    rebuild(d); S.ds.push(d); S.cur = S.ds.length - 1;
  }
  function rebuild(d) {
    d.headers = C.uniqueHeaders(d.raw[d.hdr] || []);
    d.rows = d.raw.slice(d.hdr + 1).filter(r => r.some(c => c !== '' && c !== null));
  }
  function setTable(d, headers, rows) { d.raw = [headers].concat(rows); d.hdr = 0; rebuild(d); }
  async function readPdf(file) {
    if (window.__RHLIB) await window.__RHLIB('pdf');
    await Core.pdfWorker();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const t = await (await doc.getPage(i)).getTextContent();
      pages.push(t.items.map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width })));
    }
    if (!pages.some(p => p.length)) throw new Error('الـ PDF صورة ممسوحة (بدون نص). لازم نسخة نصية من البنك أو Excel.');
    return C.pdfToRows(pages);
  }
  // Parse only (no shared state touched) so files can be read in parallel;
  // results are added to S.ds afterwards in the original order.
  async function parseFile(file) {
    const n = file.name, out = [];
    if (/\.pdf$/i.test(n)) { out.push([n, await readPdf(file)]); return { out, msg: 'تم قراءة PDF: ' + n }; }
    let wb; if (/\.csv$/i.test(n)) { const cbuf = new Uint8Array(await file.arrayBuffer()); let tx; try { tx = new TextDecoder('utf-8', { fatal: true }).decode(cbuf); } catch (e) { tx = new TextDecoder('windows-1256').decode(cbuf); } tx = tx.replace(/^\ufeff+/, ''); tx = tx.replace(/\\"(?![,\r\n])/g, '""'); wb = XLSX.read(tx, { type: 'string', raw: true }); wb.SheetNames.forEach(sn => { const ws = wb.Sheets[sn]; Object.keys(ws).forEach(k => { if (k[0] === '!') return; const c = ws[k]; if (c && c.t === 's' && /^-?\d+(\.\d+)?$/.test(String(c.v).trim()) && !/^-?0\d/.test(String(c.v).trim())) { c.t = 'n'; c.v = parseFloat(c.v); } }); }); } else wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', codepage: 65001 });
    wb.SheetNames.forEach(sn => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
      if (rows.some(r => r.some(c => c !== ''))) out.push([wb.SheetNames.length > 1 ? n + ' ▸ ' + sn : n, rows]);
    });
    return { out, msg: 'تم تحميل ' + n };
  }
  async function loadFile(file) {
    try { const r = await parseFile(file); r.out.forEach(([nm, rows]) => addDs(nm, rows)); toast(r.msg); }
    catch (e) { toast('تعذر قراءة ' + file.name + ': ' + e.message); }
  }
  async function loadFiles(list) {
    // Parallel read/parse (restore of 16 files was strictly sequential),
    // deterministic add order + per-file error isolation preserved.
    const results = await Promise.all([...list].map(async f => { try { return await parseFile(f); } catch (e) { return { out: [], msg: 'تعذر قراءة ' + f.name + ': ' + e.message }; } }));
    results.forEach(r => { r.out.forEach(([nm, rows]) => addDs(nm, rows)); toast(r.msg); });
    render();
  }
  function loadDemo() {
    const d = Demo.makeDemo();
    addDs('كشف البنك (تجريبي)', d.bankRows); addDs('دفتر الأستاذ (تجريبي)', d.ledgerRows);
    toast('تم تحميل بيانات تجريبية. روح تبويب المطابقة.'); render();
  }

  // ------------------------------------------------------------ tab: files / prep
  function pushUndo() { const d = S.ds[S.cur]; if (d) { S.undo.push({ i: S.cur, raw: d.raw.map(r => r.slice()), hdr: d.hdr, name: d.name }); if (S.undo.length > 20) S.undo.shift(); } }
  function viewFiles() {
    const d = S.ds[S.cur];
    let h = '<div class="card"><h3>رفع الملفات (Excel / CSV / PDF)</h3>' +
      '<div class="drop" id="drop">اسحب الملفات هنا أو اضغط للاختيار<br><span class="hint">كشف بنك، دفتر أستاذ، تقرير موردين، ميزان مراجعة... أي عدد من الملفات</span><input id="fi" type="file" multiple accept=".xlsx,.xls,.csv,.pdf,.txt" hidden></div>' +
      '<div class="row" style="margin-top:10px"><button class="b g" id="demo">جرّب بيانات تجريبية</button></div></div>';
    if (!d) return h;
    h += '<div class="card"><h3>تجهيز البيانات (Power Query)</h3><div class="row">' +
      '<label>الملف الحالي' + sel('cur', dsOpts(), S.cur) + '</label>' +
      '<label>صف العناوين (من الملف الخام)<input type="number" id="hdr" min="1" max="' + d.raw.length + '" value="' + (d.hdr + 1) + '"></label>' +
      '<button class="b l" id="rmds">حذف الملف</button><button class="b l" id="undo">تراجع</button>' +
      '<button class="b l" id="dlx">تحميل Excel</button><button class="b l" id="dlc">تحميل CSV</button></div>' +
      '<div class="hint">' + d.rows.length + ' صف × ' + d.headers.length + ' عمود. تم تنظيف الفراغات والصفوف الفارغة وتحديد صف العناوين تلقائيًا.</div>' +
      '<div class="row" style="margin-top:8px"><label>العمود' + sel('opcol', colOpts(d), S.f.opcol || 0) + '</label>' +
      '<label>العملية' + sel('op', [['num', 'تحويل إلى رقم (يدعم الأرقام العربية والأقواس)'], ['date', 'تحويل إلى تاريخ'], ['text', 'تحويل إلى نص'], ['fill', 'تعبئة للأسفل'], ['rename', 'إعادة تسمية العمود'], ['drop', 'حذف العمود'], ['has', 'إبقاء الصفوف التي تحتوي النص'], ['not', 'حذف الصفوف التي تحتوي النص'], ['filled', 'حذف الصفوف الفارغة في العمود'], ['split', 'تقسيم العمود عند الفاصل'], ['sortd', 'ترتيب تنازلي'], ['sorta', 'ترتيب تصاعدي']], S.f.op || 'num') + '</label>' +
      '<label>القيمة<input type="text" id="opval" placeholder="النص/الاسم/الفاصل"></label><button class="b" id="apply">تطبيق</button>' +
      '<button class="b l" id="dedupe">حذف المكرر</button><button class="b l" id="cleanall">تنظيف شامل</button></div>';
    h += tbl(d.headers, d.rows, { limit: 40 }) + '</div>';
    if (S.ds.length >= 2) {
      const A = S.ds[S.f.ja || 0] || S.ds[0], B = S.ds[S.f.jb !== undefined ? S.f.jb : 1] || S.ds[1];
      h += '<div class="card"><h3>ربط ودمج الملفات (Merge / Append / Group)</h3><div class="row">' +
        '<label>الأول' + sel('ja', dsOpts(), S.f.ja || 0, 'class="rj"') + '</label><label>عمود الربط' + sel('jka', colOpts(A), S.f.jka || 0) + '</label>' +
        '<label>الثاني' + sel('jb', dsOpts(), S.f.jb !== undefined ? S.f.jb : 1, 'class="rj"') + '</label><label>عمود الربط' + sel('jkb', colOpts(B), S.f.jkb || 0) + '</label>' +
        '<label>نوع الربط' + sel('jt', [['left', 'كل الأول + المطابق (Left)'], ['inner', 'المطابق فقط (Inner)'], ['full', 'الكل (Full)'], ['anti', 'غير المطابق في الأول (Anti)']], 'left') + '</label>' +
        '<button class="b" id="join">ربط</button><button class="b l" id="append">إلحاق الثاني تحت الأول</button></div>' +
        '<div class="hint">الربط يتجاهل المسافات والأصفار البادئة والفرق بين الأرقام العربية والإنجليزية. مثال: اربط تقرير مبيعات دفترة مع تقرير أودو بنفس رقم الفاتورة، أو اربط الدفاتر بقائمة الموردين لإضافة اسم المورد ومركز التكلفة.</div></div>';
      const G = S.ds[S.cur];
      h += '<div class="card"><h3>تجميع (Group By)</h3><div class="row"><label>على الملف الحالي، جمّع حسب' + sel('gk', colOpts(G), S.f.gk || 0) + '</label><label>اجمع عمود' + sel('gv', colOpts(G), S.f.gv || 0) + '</label><button class="b" id="group">تجميع</button></div></div>';
    }
    return h;
  }
  function bindFiles() {
    const dz = $('drop'), fi = $('fi');
    if (dz) {
      dz.onclick = () => fi.click(); fi.onchange = () => loadFiles(fi.files);
      dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
      dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); loadFiles(e.dataTransfer.files); };
      $('demo').onclick = loadDemo;
    }
    const d = S.ds[S.cur]; if (!d) return;
    $('cur').onchange = e => { S.cur = +e.target.value; render(); };
    $('hdr').onchange = e => { pushUndo(); d.hdr = Math.max(0, Math.min(d.raw.length - 1, (+e.target.value || 1) - 1)); rebuild(d); render(); };
    $('rmds').onclick = () => { S.ds.splice(S.cur, 1); S.cur = 0; S.recon = null; render(); };
    $('undo').onclick = () => { const u = S.undo.pop(); if (!u || !S.ds[u.i]) return toast('لا يوجد تراجع'); const x = S.ds[u.i]; x.raw = u.raw; x.hdr = u.hdr; rebuild(x); S.cur = u.i; render(); };
    $('dlx').onclick = () => download([['البيانات', [d.headers].concat(d.rows)]], d.name.replace(/[^\w\u0600-\u06FF ]+/g, '_') + '.xlsx');
    $('dlc').onclick = () => { const csv = '\ufeff' + [d.headers].concat(d.rows).map(r => r.map(v => '"' + String(v).replace(/^([=+\-@\t\r])(?![\d.,]+$)/, "'$1").replace(/"/g, '""') + '"').join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'data.csv'; a.click(); };
    $('opcol').onchange = e => S.f.opcol = +e.target.value; $('op').onchange = e => S.f.op = e.target.value;
    $('apply').onclick = () => {
      const j = +$('opcol').value, op = $('op').value, v = $('opval').value; S.f.opcol = j; S.f.op = op; pushUndo();
      let hd = d.headers.slice(), rows = d.rows.map(r => r.slice());
      if (op === 'num') rows.forEach(r => { const n = C.toNum(r[j]); r[j] = n === null ? r[j] : n; });
      else if (op === 'date') rows.forEach(r => { r[j] = C.toDate(r[j]) || r[j]; });
      else if (op === 'text') rows.forEach(r => r[j] = String(r[j]));
      else if (op === 'fill') { let last = ''; rows.forEach(r => { if (r[j] === '' || r[j] === null) r[j] = last; else last = r[j]; }); }
      else if (op === 'rename') { if (!v) return toast('اكتب الاسم الجديد'); hd[j] = v; }
      else if (op === 'drop') { hd.splice(j, 1); rows.forEach(r => r.splice(j, 1)); }
      else if (op === 'has') rows = rows.filter(r => String(r[j]).includes(v));
      else if (op === 'not') rows = rows.filter(r => !String(r[j]).includes(v));
      else if (op === 'filled') rows = rows.filter(r => r[j] !== '' && r[j] !== null);
      else if (op === 'split') { if (!v) return toast('اكتب الفاصل'); hd.splice(j + 1, 0, hd[j] + ' (2)'); rows.forEach(r => { const p = String(r[j]); const k = p.indexOf(v); r.splice(j + 1, 0, k < 0 ? '' : p.slice(k + v.length).trim()); r[j] = k < 0 ? p : p.slice(0, k).trim(); }); }
      else if (op === 'sortd' || op === 'sorta') rows.sort((a, b) => { const x = C.toNum(a[j]), y = C.toNum(b[j]); const c = (x !== null && y !== null) ? x - y : String(a[j]).localeCompare(String(b[j])); return op === 'sortd' ? -c : c; });
      setTable(d, hd, rows); render();
    };
    $('dedupe').onclick = () => { pushUndo(); const seen = new Set(), rows = d.rows.filter(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); toast('تم حذف ' + (d.rows.length - rows.length) + ' صف مكرر'); setTable(d, d.headers, rows); render(); };
    $('cleanall').onclick = () => {
      pushUndo(); const hd = d.headers.slice(), rows = d.rows.map(r => r.map(c => typeof c === 'string' ? C.normDigits(c) === c ? c : (C.toNum(c) !== null ? C.toNum(c) : C.normDigits(c)) : c));
      setTable(d, hd, rows); toast('تم توحيد الأرقام العربية'); render();
    };
    if (S.ds.length >= 2) {
      ['ja', 'jb'].forEach(id => $(id).onchange = e => { S.f[id] = +e.target.value; render(); });
      ['jka', 'jkb', 'gk', 'gv'].forEach(id => $(id).onchange = e => S.f[id] = +e.target.value);
      $('join').onclick = () => { const A = S.ds[+$('ja').value], B = S.ds[+$('jb').value]; const r = C.join(A, B, +$('jka').value, +$('jkb').value, $('jt').value); addDs('ربط: ' + A.name.slice(0, 18) + ' + ' + B.name.slice(0, 18), [r.headers].concat(r.rows), true); toast('تم الربط: ' + r.rows.length + ' صف'); render(); };
      $('append').onclick = () => {
        const A = S.ds[+$('ja').value], B = S.ds[+$('jb').value]; const hd = A.headers.concat(B.headers.filter(h => !A.headers.includes(h)));
        const rows = A.rows.map(r => hd.map(h => { const k = A.headers.indexOf(h); return k < 0 ? '' : r[k]; })).concat(B.rows.map(r => hd.map(h => { const k = B.headers.indexOf(h); return k < 0 ? '' : r[k]; })));
        addDs('إلحاق: ' + A.name.slice(0, 18) + ' + ' + B.name.slice(0, 18), [hd].concat(rows), true); render();
      };
      $('group').onclick = () => {
        const G = S.ds[S.cur], k = +$('gk').value, v = +$('gv').value, m = new Map();
        G.rows.forEach(r => { const key = String(r[k]); const o = m.get(key) || { n: 0, s: 0 }; o.n++; o.s += C.toNum(r[v]) || 0; m.set(key, o); });
        addDs('تجميع: ' + G.name.slice(0, 20), [[G.headers[k], 'العدد', 'مجموع ' + G.headers[v]]].concat([...m.entries()].map(([a, o]) => [a, o.n, C.r2(o.s)])), true); render();
      };
    }
  }

  // ------------------------------------------------------------ tab: reconcile
  const FIELDS = [['date', 'التاريخ'], ['desc', 'البيان'], ['ref', 'المرجع/رقم المستند'], ['debit', 'مدين'], ['credit', 'دائن'], ['amount', 'المبلغ (لو عمود واحد)'], ['supplier', 'المورد'], ['cc', 'مركز التكلفة']];
  function mapUI(prefix, d, bank) {
    const m = d ? C.autoMap(d.headers) : {};
    return FIELDS.filter(f => !(bank && (f[0] === 'supplier' || f[0] === 'cc'))).map(f => {
      const key = prefix + f[0]; const cur = S.f[key] !== undefined ? S.f[key] : (m[f[0]] !== undefined ? m[f[0]] : '');
      return '<label>' + f[1] + sel(key, colOpts(d, true), cur) + '</label>';
    }).join('');
  }
  function readMap(prefix, bank) { const m = {}; FIELDS.forEach(f => { const e = $(prefix + f[0]); if (e && e.value !== '') m[f[0]] = +e.value; }); return m; }
  // tab 2: simple 3-step flow. Master tables (chart of accounts, TB, clients, suppliers, invoices, payments, treasuries, cost centers) are never a bank statement or a ledger.
  const MASTER_NAME = /^daftra-(coa|clients|suppliers|invoices|payments|treasuries|trial|cost|bank-lines)/i, MASTER_HDR = /^(JournalAccount|Supplier|Client|Invoice|InvoicePayment|Treasury|CostCenter|Journal)\./;
  const isMaster = d => MASTER_NAME.test(d.name) || d.headers.some(h => MASTER_HDR.test(String(h)));
  const isTxn = d => { try { if (isMaster(d)) return false; const m = C.autoMap(d.headers); return m.date !== undefined && (m.debit !== undefined || m.credit !== undefined || m.amount !== undefined) && d.rows.length > 0; } catch (e) { return false; } };
  const txnIdx = () => S.ds.map((d, i) => i).filter(i => isTxn(S.ds[i]));
  const BANKNAME = /account[_ ]?statement|bank|بنك|راجحي|أهلي|الاهلي|الأهلي|inma|الإنماء|riyad|الرياض|كشف حساب بنك|كشف بنك/i, NOTBANK = /عميل|عملاء|customer|client|project|مشروع|مشاريع|cost|تكلفة|sales|مبيعات|pivot|piv|invoice|فاتورة/i, LEDNAME = /journal|ledger|قيود|يومية|دفتر|general/i;
  const LBL = { date: 'التاريخ', amount: 'المبلغ', debit: 'مدين', credit: 'دائن', description: 'البيان', id: 'المعرّف', number: 'الرقم', name: 'الاسم', code: 'الكود', balance: 'الرصيد' };
  const cleanLbl = h => { const t = String(h).replace(/^.*\./, ''); return LBL[t.toLowerCase()] || t; };
  const colOptsRec = (d, none) => (none ? [['', '— بدون —']] : []).concat(d ? d.headers.map((h, j) => [j, cleanLbl(h)]) : []);
  function recDefaults() {
    const t = txnIdx(); const bankC = t.filter(i => !NOTBANK.test(S.ds[i].name));
    let bi = bankC.find(i => BANKNAME.test(S.ds[i].name) && acctCol(S.ds[i]) < 0); if (bi === undefined) bi = bankC.find(i => acctCol(S.ds[i]) < 0); if (bi === undefined) bi = bankC[0];
    const ledC = t.filter(i => i !== bi).sort((x, y) => (acctCol(S.ds[y]) >= 0) - (acctCol(S.ds[x]) >= 0)); let li = ledC.find(i => LEDNAME.test(S.ds[i].name)); if (li === undefined) li = ledC[0];
    return { t, bankC, ledC, bi, li };
  }
  function acctCol(d) { if (!d) return -1; return d.headers.findIndex((h, j) => /account|حساب|treasury|خزينة/i.test(String(h)) && !/code|كود|رقم|معرف|id$/i.test(String(h)) && new Set(d.rows.slice(0, 3000).map(r => r[j])).size > 1 && new Set(d.rows.slice(0, 20000).map(r => r[j])).size < (/^(الحساب|account)$/i.test(String(h)) ? 6000 : 400)); }
  function acctVals(d, j) { const set = [...new Set(d.rows.map(r => String(r[j])).filter(Boolean))].sort(); const bank = set.filter(x => /بنك|bank|راجحي|أهلي|الاهلي|الأهلي|الإنماء|inma/i.test(x)); return bank.concat(set.filter(x => !bank.includes(x))); }
  const TYPES = { bank: ['البنك', 'كشف حساب البنك', 'حساب البنك (اكتب للبحث)', /^120[12]/, /بنك|bank|راجحي|أهلي|الاهلي|الأهلي|الإنماء|inma/i], supp: ['مورد', 'كشف حساب المورد', 'حساب المورد (اكتب اسمه للبحث)', /^2211/, null], cust: ['عميل', 'كشف حساب العميل', 'حساب العميل (اكتب اسمه للبحث)', /^12041/, null] };
  function acctByType(d, j, ty) { // ALL accounts that have journal lines; likely ones for the chosen type first
    const cj = d.headers.findIndex(h => /^(كود الحساب|code|account code)$/i.test(String(h))); const T0 = TYPES[ty]; const m = new Map();
    d.rows.forEach(r => { const nm = String(r[j] === undefined ? '' : r[j]); if (!nm) return; const cd = cj >= 0 ? String(r[cj]) : ''; if (!m.has(nm)) m.set(nm, cd); });
    const rk = (nm, cd) => { if (ty === 'bank') { if (/بنك|مصرف|bank|راجحي|أهلي|الاهلي|الأهلي|إنماء|الانماء|الرياض|inma|riyad|snb|samba|alinma/i.test(nm)) return 0; if (/^1202/.test(cd)) return 0; if (/^1201/.test(cd) || /صندوق|نقد|خزين|cash/i.test(nm)) return 1; return 2; } return (cd && T0[3].test(cd)) || (T0[4] && T0[4].test(nm)) ? 0 : 2; };
    ACCODE = {}; m.forEach((cd, nm) => { ACCODE[nm] = cd; });
    return [...m.entries()].sort((x, y) => rk(x[0], x[1]) - rk(y[0], y[1]) || String(x[1]).localeCompare(String(y[1])) || x[0].localeCompare(y[0])).map(x => x[0]);
  }
  let ACCODE = {}; const acLbl = nm => (ACCODE[nm] ? ACCODE[nm] + ' - ' : '') + nm;
  const LBL2NM = v => { v = String(v).trim(); if (v in ACCODE) return v; const hit = Object.keys(ACCODE).find(n => acLbl(n) === v); return hit === undefined ? null : hit; };
  const SUGC = {};
  function suggestAccts(Ld, lj, bank, lmU) { // score every account by daily-total overlap with the statement (either sign)
    const key = Ld.name + '|' + Ld.rows.length + '|' + bank.length; if (SUGC[key]) return SUGC[key];
    const dm = (arr, sg) => { const m = {}; arr.forEach(x => { m[x.date] = (m[x.date] || 0) + sg * x.amt; }); return m; };
    const bmap = dm(bank, 1), bks = Object.keys(bmap); let all = []; try { all = C.normalize(Ld, lmU, { debitIsIn: true }); } catch (e) { }
    const by = {}; all.forEach(x => { const nm = String(Ld.rows[x.i][lj]); (by[nm] = by[nm] || []).push(x); });
    const sc = (a, sg) => { const lm = dm(a, sg); let ok = 0; bks.forEach(k => { if (Math.abs(bmap[k] - (lm[k] || 0)) < 0.01) ok++; }); return bks.length ? ok / bks.length : 0; };
    const out = Object.entries(by).map(([nm, a]) => { const ld = new Set(a.map(x => x.date)); const ov = bks.filter(k => ld.has(k)).length; return [nm, Math.max(sc(a, 1), sc(a, -1)), ov, a.length]; }).sort((x, y) => y[1] - x[1] || y[2] - x[2]).slice(0, 3);
    return SUGC[key] = out;
  }
  function mapUI2(prefix, d, bank) {
    const m = d ? C.autoMap(d.headers) : {};
    return FIELDS.filter(f => !(bank && (f[0] === 'supplier' || f[0] === 'cc'))).map(f => { const key = prefix + f[0]; const cur = S.f[key] !== undefined ? S.f[key] : (m[f[0]] !== undefined ? m[f[0]] : ''); return '<label>' + f[1] + sel(key, colOptsRec(d, true), cur) + '</label>'; }).join('');
  }
  function viewRecon() {
    const ty = S.f.rtype || 'bank', TY = TYPES[ty]; const D = recDefaults(); const step = (n, t) => '<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><span style="background:#14285a;color:#fff;border-radius:50%;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center">' + n + '</span><b>' + t + '</b></div>';
    const candB = ty === 'bank' ? D.bankC : D.t.filter(i => acctCol(S.ds[i]) < 0); const bi = S.f.bi !== undefined && candB.includes(S.f.bi) ? S.f.bi : (ty === 'bank' ? D.bi : candB[0]);
    let h = '<div class="card"><h3>المطابقة في ٣ خطوات</h3>' + step(1, 'اختر نوع المطابقة') + '<div class="row">' + [['bank', 'كشف بنك'], ['supp', 'كشف مورد'], ['cust', 'كشف عميل']].map(x => '<button class="b' + (ty === x[0] ? ' g' : '') + '" data-rt="' + x[0] + '">' + x[1] + '</button>').join(' ') + '</div>';
    h += step(2, 'ارفع ' + TY[1] + ' (من الطرف الآخر) واختره');
    if (bi === undefined) return h + '<div class="hint" style="color:#b45309;font-size:15px">ارفع ' + TY[1] + ' (Excel أو CSV أو PDF نصي) من شريط "البيانات المحمّلة" أعلى الصفحة. لم أجد ملفًا مناسبًا بين الملفات المحمّلة، والجداول المسحوبة من البرنامج (دليل الحسابات، الموردين، المدفوعات...) ليست كشف حساب. <button class="b g" id="demo2">جرّب بيانات تجريبية</button></div></div>';
    h += '<div class="row"><label>الملف' + sel('bi', candB.map(i => [i, S.ds[i].name]), bi) + '</label></div>';
    const bmU = Object.assign({}, C.autoMap(S.ds[bi].headers)); if (bmU.debit !== undefined || bmU.credit !== undefined) delete bmU.type; FIELDS.forEach(f => { const v = S.f['b_' + f[0]]; if (v !== undefined) { if (v === '' || v === null) delete bmU[f[0]]; else bmU[f[0]] = +v; } });
    { const hd = S.ds[bi].headers, nmc = k => bmU[k] !== undefined ? '<b>' + esc(String(hd[bmU[k]])) + '</b>' : '<span style="color:#b91c1c">لم يُحدد</span>'; let np = []; try { np = C.normalize(S.ds[bi], bmU, { debitIsIn: false }); } catch (e) { }
      const dep = np.filter(x => x.amt > 0), wd = np.filter(x => x.amt < 0), sm = a => a.reduce((t, x) => t + x.amt, 0), ds = np.map(x => x.date).filter(Boolean).sort();
      h += '<div class="hint" style="background:#f1f5ff;padding:8px;border-radius:8px"><b>ما فهمته من الكشف:</b> التاريخ: ' + nmc('date') + ' | السحب/المدين: ' + nmc('debit') + ' | الإيداع/الدائن: ' + nmc('credit') + (bmU.amount !== undefined ? ' | مبلغ واحد بإشارة: ' + nmc('amount') : '') + '<br>حركات مقروءة: <b>' + np.length + '</b> من ' + S.ds[bi].rows.length + ' صفًا | إيداعات: <b>' + dep.length + '</b> بإجمالي <b>' + fmt(sm(dep)) + '</b> | سحوبات: <b>' + wd.length + '</b> بإجمالي <b>' + fmt(-sm(wd)) + '</b> | الصافي: <b>' + fmt(sm(np)) + '</b>' + (ds.length ? ' | من ' + ds[0] + ' إلى ' + ds[ds.length - 1] : '') + '</div>' +
        ((!dep.length || !wd.length) && np.length ? '<div class="hint" style="color:#b45309">⚠ لا توجد ' + (!dep.length ? 'إيداعات' : 'سحوبات') + ' في القراءة. غالبًا عمود ' + (!dep.length ? 'الإيداع/الدائن' : 'السحب/المدين') + ' لم يُقرأ. صحّحه من «إعدادات متقدمة».</div>' : '') +
        '<div class="hint">قاعدة الاتجاه: إيداع في الكشف (مال داخل) = <b>مدين</b> على حساب البنك في دفاتر Daftra. سحب في الكشف (مال خارج) = <b>دائن</b> في الدفاتر. الأداة تقارن الداخل بالداخل والخارج بالخارج بهذه القاعدة، وتعكس تلقائيًا إن كان العكس يعطي تطابقًا أفضل (وتخبرك).</div>'; }
    const li = S.f.li !== undefined && D.ledC.includes(S.f.li) ? S.f.li : D.li;
    h += step(3, 'اختر ' + TY[2] + ' من دليل الحسابات');
    if (li === undefined) return h + '<div class="hint" style="color:#b45309;font-size:15px">لا توجد قيود يومية محمّلة. افتح تبويب "ربط مباشر بالبرنامج (API)" واسحب القيود (Journals)، أو ارفع تقرير دفتر/كشف حساب البنك من البرنامج. المدفوعات والخزائن وحدها لا تكفي للمطابقة.</div></div>';
    const lj = acctCol(S.ds[li]), lv = lj >= 0 ? acctByType(S.ds[li], lj, ty) : [], laCur = S.f.la !== undefined && lv.includes(S.f.la) ? S.f.la : lv[0];
    h += '<div class="row"><label>مصدر القيود (دفتر Daftra)' + sel('li', D.ledC.map(i => [i, S.ds[i].name]), li) + '</label>' + (lj >= 0 ? '<label>' + TY[2] + '<input type="text" id="la" list="lalist" autocomplete="off" value="' + esc(acLbl(laCur)) + '" placeholder="اكتب جزءًا من الاسم أو الكود" style="min-width:240px"><datalist id="lalist">' + lv.map(x => '<option value="' + esc(acLbl(x)) + '"></option>').join('') + '</datalist></label>' : '') + '</div>';
    if (lj >= 0) { const Ld = S.ds[li], lmU = C.autoMap(Ld.headers); const cur = S.f.la !== undefined && lv.includes(S.f.la) ? S.f.la : laCur; const rowsA = Ld.rows.filter(r => String(r[lj]) === cur); let ln = []; try { ln = C.normalize(Object.assign({}, Ld, { rows: rowsA }), lmU, { debitIsIn: true }); } catch (e) { } const dd = ln.map(x => x.date).filter(Boolean).sort();
      h += '<div class="hint" style="background:#f1f5ff;padding:8px;border-radius:8px"><b>قيود الدفتر لهذا الحساب:</b> ' + esc(cur || '') + ' | صفوف: <b>' + rowsA.length + '</b> | حركات مقروءة: <b>' + ln.length + '</b>' + (dd.length ? ' | من ' + dd[0] + ' إلى ' + dd[dd.length - 1] : '') + '</div>';
      if (!ln.length) { const cnt = {}; Ld.rows.forEach(r => { const k = String(r[lj]); cnt[k] = (cnt[k] || 0) + 1; }); const top = Object.entries(cnt).sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => esc(x[0]) + ' (' + x[1] + ')').join(' ، '); h += '<div class="hint" style="color:#b91c1c;font-size:15px">⚠ لا توجد قيود مقروءة لهذا الحساب. اختر حسابًا آخر. الحسابات الأكثر حركة في القيود المحمّلة: ' + top + '</div>'; } }
    if (lj >= 0 && ty === 'bank') { let np2 = []; try { np2 = C.normalize(S.ds[bi], bmU, { debitIsIn: false }); } catch (e) { } if (np2.length) { const sg = suggestAccts(S.ds[li], lj, np2, C.autoMap(S.ds[li].headers)); if (sg.length) h += '<div class="hint" style="background:#fff7e0;padding:8px;border-radius:8px"><b>أقرب الحسابات لحركة كشفك (حسب إجماليات الأيام):</b><br>' + sg.map(x => '<button class="b" data-sg="' + esc(x[0]) + '">' + esc(acLbl(x[0])) + ' (' + Math.round(x[1] * 100) + '% أيام متطابقة، ' + x[2] + ' يوم مشترك، ' + x[3] + ' قيد)</button>').join(' ') + '</div>'; } }
    h += step(4, 'شغّل المطابقة') + '<div class="row"><button class="b g" id="run">شغّل المطابقة</button></div>';
    const bm = C.autoMap(S.ds[bi].headers), lm = C.autoMap(S.ds[li].headers); const okm = m => m.date !== undefined && (m.debit !== undefined || m.credit !== undefined || m.amount !== undefined);
    h += '<details' + (okm(bm) && okm(lm) ? '' : ' open') + '><summary>إعدادات متقدمة (الأعمدة والسماحيات)' + (okm(bm) && okm(lm) ? ' ✓ تم تحديد الأعمدة تلقائيًا' : ' ⚠ راجع الأعمدة') + '</summary><div class="grid2"><div><b>كشف البنك</b><div class="row" id="bmap">' + mapUI2('b_', S.ds[bi], true) + '</div></div><div><b>دفتر البرنامج</b><div class="row" id="lmap">' + mapUI2('l_', S.ds[li], false) + '</div></div></div>' +
      '<div class="row"><label>فرق التاريخ المسموح (أيام)<input type="number" id="td" value="' + (S.f.td !== undefined ? S.f.td : 30) + '" min="0"></label><label><input type="checkbox" id="tdn"' + (S.f.tdn ? ' checked' : '') + '> بدون حد للأيام</label><label>تسامح فروق الكسور (ريال)<input type="number" id="ta" value="' + (S.f.ta !== undefined ? S.f.ta : 0.5) + '" min="0" step="0.01"></label><label>اتجاه الأرصدة<select id="dir"><option value="in"' + (ty === 'supp' ? '' : ' selected') + '>المدين عندي = زيادة في الكشف</option><option value="out"' + (ty === 'supp' ? ' selected' : '') + '>المدين عندي = نقص في الكشف (عكس)</option></select></label></div></details>';
    h += '<div class="hint">كشف البنك: الدائن = إيداع، المدين = سحب. المطابقة تمر على مراحل: مبلغ + رقم مرجع، ثم مبلغ + تاريخ قريب، ثم فرق مبلغ بسيط (اختياري).</div></div>';
    if (S.recon) h += reconResult();
    return h;
  }
  function timingRows() { const R = S.recon, B = R.bank, L = R.led, w = (TYPES[S.f.rtype || 'bank'] || TYPES.bank)[0]; return R.res.matches.filter(m => m.timing).map(m => { const b = B[m.bank[0]], l = L[m.led[0]], lag = m.lag, bf = b.date < l.date; return [b.date, l.date, b.amt, l.je || l.ref, lag, 'فرق توقيت', (bf ? 'سجّله ' + w + ' بتاريخ ' + b.date + ' وسُجّل في دفاترنا بتاريخ ' + l.date : 'سُجّل في دفاترنا بتاريخ ' + l.date + ' وظهر عند ' + w + ' بتاريخ ' + b.date) + ' (فرق ' + lag + (lag === 1 ? ' يوم' : ' أيام') + ')، المبلغ نفسه، لا يحتاج تسوية']; }); }
  function fracRows() { const R = S.recon, B = R.bank, L = R.led, w = (TYPES[S.f.rtype || 'bank'] || TYPES.bank)[0]; return R.res.matches.filter(m => m.type === 'فرق كسور').map(m => { const b = B[m.bank[0]], l = L[m.led[0]], d = C.r2(b.amt - l.amt), lag = Math.round(Math.abs(Date.parse(b.date) - Date.parse(l.date)) / 864e5); return [b.date, l.date, b.amt, l.amt, d, l.je || l.ref, lag, 'فرق كسور', 'المبلغ عند ' + w + ' ' + fmt(b.amt) + ' وفي دفاترنا ' + fmt(l.amt) + '، الفرق ' + fmt(d) + (lag ? ' وفرق التاريخ ' + lag + ' يوم' : '') + '. يحتاج قيد تسوية بقيمة الفرق']; }); }
  function balanceCard() {
    const R = S.recon, s = R.res.summary, w = (TYPES[S.f.rtype || 'bank'] || TYPES.bank)[0], ok = x => Math.abs(x) < 0.01, tr = (a, b, c) => '<tr><td>' + a + '</td><td>' + b + '</td><td>' + (c || '') + '</td></tr>';
    const okE = ok(s.checkBank) && ok(s.checkLed);
    let h = '<div class="card"><h3>مراجعة الرصيد والإجماليات (' + w + ' مقابل دفاترنا)</h3><div class="kpis"><div class="kpi"><small>رصيد ' + w + '</small><div>' + fmt(s.bankTotal) + '</div></div><div class="kpi"><small>رصيد دفاترنا</small><div>' + fmt(s.ledTotal) + '</div></div><div class="kpi ' + (ok(s.diff) ? 'ok' : 'bad') + '"><small>الفرق الواجب تسويته</small><div>' + fmt(s.diff) + '</div></div></div>';
    h += '<div style="overflow-x:auto"><table class="t"><thead><tr><th>البند</th><th>المبلغ</th><th>ملاحظة</th></tr></thead><tbody>' +
      tr('في ' + w + ' فقط (يحتاج قيد في دفاترنا)', fmt(s.bankOnlyTotal), s.bankOnlyCount + ' حركة') + tr('في دفاترنا فقط (غير ظاهر عند ' + w + ')', fmt(-s.ledOnlyTotal), s.ledOnlyCount + ' قيد') + tr('فروق كسور (مطابقة بتسامح ' + (S.f.ta !== undefined ? S.f.ta : 0.5) + ' ريال)', fmt(s.amtDiff), s.fracCount + ' حركة، تفاصيلها في تبويب «فروق الكسور»') + tr('فرق غير مفسر', fmt(s.remaining), ok(s.remaining) ? 'لا يوجد' : 'يحتاج مراجعة') +
      '<tr><td><b>الفرق الواجب تسويته</b></td><td><b>' + fmt(s.diff) + '</b></td><td>' + (ok(s.diff) ? 'الرصيدان متطابقان' : 'مجموع البنود أعلاه') + '</td></tr></tbody></table></div>';
    h += '<div class="hint"><b>فروق التوقيت:</b> ' + s.timingCount + ' حركة بنفس المبلغ وبتاريخين مختلفين داخل النافذة المسموحة (' + (S.f.tdn ? 'بدون حد' : (S.f.td !== undefined ? S.f.td : 30) + ' يوم') + '، تُعدّل من «إعدادات متقدمة»). ليست خطأ ولا تحتاج تسوية، ومجموعها ' + fmt(s.timingBank) + '. التفسير في تبويب «فروق التوقيت».</div>';
    h += '<div style="overflow-x:auto"><table class="t"><thead><tr><th>فحص الإجماليات</th><th>مطابق تمامًا</th><th>فروق توقيت</th><th>فروق كسور</th><th>الباقي (طرف واحد)</th><th>= الإجمالي</th><th>الفحص</th></tr></thead><tbody>' +
      '<tr><td>' + w + '</td><td>' + fmt(s.exactBank) + '</td><td>' + fmt(s.timingBank) + '</td><td>' + fmt(s.fracBank) + '</td><td>' + fmt(s.bankOnlyTotal) + '</td><td>' + fmt(s.bankTotal) + '</td><td>' + (ok(s.checkBank) ? '✓' : '✗ ' + fmt(s.checkBank)) + '</td></tr>' +
      '<tr><td>دفاترنا</td><td>' + fmt(s.exactLed) + '</td><td>' + fmt(s.timingLed) + '</td><td>' + fmt(s.fracLed) + '</td><td>' + fmt(s.ledOnlyTotal) + '</td><td>' + fmt(s.ledTotal) + '</td><td>' + (ok(s.checkLed) ? '✓' : '✗ ' + fmt(s.checkLed)) + '</td></tr></tbody></table></div>' +
      '<div class="hint" style="color:' + (okE ? '#15803d' : '#b91c1c') + '">' + (okE ? '✓ الإجماليات سليمة: المطابق + فروق التوقيت + فروق الكسور + الباقي = الإجمالي في الطرفين.' : '✗ الإجماليات لا تتطابق، راجع الملفات.') + '</div></div>';
    return h;
  }
  function reconResult() {
    const R = S.recon, s = R.res.summary;
    const rate = s.bankCount ? Math.round(100 * R.res.matches.reduce((a, m) => a + m.bank.length, 0) / s.bankCount) : 0;
    let h = (S.rsub === 'daily' ? '<div class="kpis" style="display:none">' : '<div class="kpis">') +
      '<div class="kpi ok"><small>نسبة مطابقة سطور البنك</small><div>' + rate + '%</div></div>' +
      '<div class="kpi"><small>سطور مطابقة</small><div>' + s.matched + '</div></div>' +
      '<div class="kpi"><small>فروق توقيت</small><div>' + s.timingCount + '</div></div><div class="kpi"><small>فروق كسور</small><div>' + s.fracCount + ' (' + fmt(s.amtDiff) + ')</div></div>' +
      '<div class="kpi bad"><small>في البنك فقط</small><div>' + s.bankOnlyCount + ' (' + fmt(s.bankOnlyTotal) + ')</div></div>' +
      '<div class="kpi bad"><small>في الدفاتر فقط</small><div>' + s.ledOnlyCount + ' (' + fmt(s.ledOnlyTotal) + ')</div></div>' +
      '<div class="kpi"><small>الفرق بين الإجماليين</small><div>' + fmt(s.diff) + '</div></div>' +
      '<div class="kpi ' + (Math.abs(s.unexplained) < 0.01 ? 'ok' : 'bad') + '"><small>فرق غير مفسر</small><div>' + fmt(s.unexplained) + '</div></div></div>';
    h += balanceCard();
    const subs = [['full', 'الكشف كاملًا بالألوان'], ['daily', 'مقارنة الإجماليات يوميًا'], ['matched', 'تفاصيل: المطابق'], ['timing', 'فروق التوقيت'], ['frac', 'فروق الكسور'], ['bank', 'تفاصيل: في البنك فقط'], ['led', 'تفاصيل: في الدفاتر فقط'], ['dup', 'مكرر مشبوه'], ['sug', 'اقتراحات (فرق مبلغ)']];
    h += '<div class="card"><div class="sub2">' + subs.map(x => '<button data-s="' + x[0] + '" class="' + (S.rsub === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
    const B = R.bank, L = R.led;
    const bRow = b => [b.date, b.desc, b.je || b.ref, b.amt], lRow = l => [l.date, l.desc, l.je || l.ref, l.amt, l.supplier, l.cc];
    if (S.rsub === 'matched') h += tbl(['تاريخ البنك', 'بيان البنك', 'مبلغ البنك', 'تاريخ الدفتر', 'بيان الدفتر', 'رقم القيد', 'مبلغ الدفتر', 'المورد', 'مركز التكلفة', 'طريقة المطابقة'], R.res.matches.map(m => [m.bank.map(i => B[i].date).join(' + '), m.bank.map(i => B[i].desc).join(' + '), C.r2(m.bank.reduce((a, i) => a + B[i].amt, 0)), m.led.map(i => L[i].date).join(' + '), m.led.map(i => L[i].desc).join(' + '), m.led.map(i => L[i].je || L[i].ref).join(' + '), C.r2(m.led.reduce((a, i) => a + L[i].amt, 0)), m.led.map(i => L[i].supplier).join(' + '), m.led.map(i => L[i].cc).join(' + '), m.type]));
    if (S.rsub === 'timing') h += '<div class="hint">نفس المبلغ لكن التاريخ مختلف بين الطرفين (مثلًا تحويل سجّله الطرف الآخر يوم 10 ووصل عندنا يوم 11). تُصنَّف «فرق توقيت» وليست خطأ.</div>' + tbl(['تاريخ الطرف الآخر', 'تاريخ دفاترنا', 'المبلغ', 'رقم القيد', 'الفرق (أيام)', 'التصنيف', 'التفسير'], timingRows(), { num: [2] });
    if (S.rsub === 'frac') h += '<div class="hint">نفس الحركة لكن المبلغ يختلف بكسور (قروش) داخل التسامح المحدد. تُصنَّف «فرق كسور» ويظهر الفرق جنب كل حالة، ومجموعها في «مراجعة الرصيد والإجماليات»: <b>' + fmt(R.res.summary.amtDiff) + '</b>.</div>' + tbl(['تاريخ الطرف الآخر', 'تاريخ دفاترنا', 'مبلغ الطرف الآخر', 'مبلغ دفاترنا', 'الفرق', 'رقم القيد', 'فرق التاريخ (أيام)', 'التصنيف', 'التفسير'], fracRows(), { num: [2, 3, 4] });
    if (S.rsub === 'bank') h += '<div class="hint">حركات ظهرت في كشف البنك ولا يوجد لها قيد في الدفاتر (عمولات، تحويلات لم تُسجل...). تحتاج قيد.</div>' + tbl(['التاريخ', 'البيان', 'مرجع البنك / رقم السطر', 'المبلغ'], R.res.bankOnly.map(i => bRow(B[i])));
    if (S.rsub === 'led') h += '<div class="hint">قيود في الدفاتر ولم تظهر في البنك (شيكات لم تُصرف، تحويلات معلقة، أو قيد خاطئ).</div>' + tbl(['التاريخ', 'البيان', 'رقم القيد', 'المبلغ', 'المورد', 'مركز التكلفة'], R.res.ledOnly.map(i => lRow(L[i])));
    if (S.rsub === 'dup') { const db = C.dupes(B), dl = C.dupes(L); h += '<div class="hint">نفس التاريخ والمبلغ والبيان مكرر أكثر من مرة.</div>' + tbl(['المصدر', 'التاريخ', 'البيان', 'المبلغ', 'عدد التكرار'], db.map(g => ['البنك', B[g[0]].date, B[g[0]].desc, B[g[0]].amt, g.length]).concat(dl.map(g => ['الدفاتر', L[g[0]].date, L[g[0]].desc, L[g[0]].amt, g.length]))); }
    if (S.rsub === 'sug') {
      const sg = []; R.res.bankOnly.forEach(i => { R.res.ledOnly.forEach(j => { const d = Math.abs(B[i].amt - L[j].amt), dd = Math.abs((Date.parse(B[i].date) - Date.parse(L[j].date)) / 86400000); if (B[i].amt * L[j].amt > 0 && d <= Math.max(1, Math.abs(B[i].amt) * 0.05) && dd <= 10) sg.push([B[i].date, B[i].desc, B[i].amt, L[j].date, L[j].desc, L[j].amt, C.r2(B[i].amt - L[j].amt)]); }); });
      h += '<div class="hint">أسطر غير مطابقة لكنها قريبة جدًا (غالبًا خطأ إدخال في المبلغ أو تاريخ بعيد). الفرق في آخر عمود.</div>' + tbl(['تاريخ البنك', 'بيان البنك', 'مبلغ البنك', 'تاريخ الدفتر', 'بيان الدفتر', 'مبلغ الدفتر', 'الفرق'], sg);
    }
    if (S.rsub === 'full') {
      const mB = new Set(), mL = new Set(); R.res.matches.forEach(m => { m.bank.forEach(i => mB.add(i)); m.led.forEach(i => mL.add(i)); });
      const kk = x => x.date + '|' + x.amt + '|' + (x.desc || '') + '|' + (x.ref || ''), cB = {}, cL = {}; B.forEach(x => { cB[kk(x)] = (cB[kk(x)] || 0) + 1; }); L.forEach(x => { cL[kk(x)] = (cL[kk(x)] || 0) + 1; });
      const tL = new Map(), tB = new Map(); R.res.matches.forEach(m => { const lb = m.timing ? 'فرق توقيت' : m.type === 'فرق كسور' ? 'فرق كسور' : null; if (lb) { m.bank.forEach(i => tB.set(i, lb)); m.led.forEach(i => tL.set(i, lb)); } }); const stB = (x, i) => tB.has(i) ? 'مطابق (' + tB.get(i) + ')' : mB.has(i) ? 'مطابق' : cB[kk(x)] > 1 ? 'مكرر محتمل (راجع)' : 'في البنك فقط (غير موجود في الدفاتر)', inP = x => x.date >= R.brange[0] && x.date <= R.brange[1], stL = (x, i) => tL.has(i) ? 'مطابق (' + tL.get(i) + ')' : mL.has(i) ? 'مطابق' : !inP(x) ? 'خارج فترة الكشف' : cL[kk(x)] > 1 ? 'مكرر محتمل (راجع)' : 'في الدفاتر فقط (غير موجود في البنك)';
      const fl = S.f.chip || 'all', keep = st => fl === 'all' || (fl === 'm' && st.startsWith('مطابق')) || (fl === 'x' && st.startsWith('في ')) || (fl === 'd' && st === 'مكرر محتمل (راجع)');
      const rb = B.map((x, i) => [x.date, x.desc, x.je || x.ref, x.amt, stB(x, i)]).filter(r => keep(r[4])), rl = L.map((x, i) => [x.date, x.desc, x.je || x.ref, x.amt, stL(x, i)]).filter(r => keep(r[4])).filter(r => S.f.showOut || r[4] !== 'خارج فترة الكشف'), nOut = L.filter((x, i) => !mL.has(i) && !inP(x)).length;
      const cls = r => r[4].startsWith('مطابق (') ? 'stT' : r[4] === 'مطابق' ? 'stG' : r[4] === 'خارج فترة الكشف' ? 'stGr' : r[4] === 'مكرر محتمل (راجع)' ? 'stO' : 'stR', cnt = f => B.filter((x, i) => keep2(f, stB(x, i))).length; const keep2 = (f, st) => f === 'all' || (f === 'm' && st.startsWith('مطابق')) || (f === 'x' && st.startsWith('في ')) || (f === 'd' && st === 'مكرر محتمل (راجع)');
      h += '<div class="legend"><span class="lg stG">■ أخضر: مطابق</span> <span class="lg stT">■ أزرق: مطابق بفرق توقيت أو كسور (ليس خطأ)</span> <span class="lg stR">■ أحمر: غير مطابق (موجود في طرف واحد فقط)</span> <span class="lg stO">■ برتقالي: مكرر محتمل، راجع المرجع والوقت</span> <span class="lg stGr">■ رمادي: قيد خارج فترة الكشف (ليس مشكلة)</span></div>';
      if (R.dayScore < 0.2 && R.alt && R.alt.length) h += '<div class="hint" style="color:#b45309;font-size:15px">⚠ الحساب المختار (' + esc(R.acct || '') + ') لا يشبه الكشف. أقرب الحسابات: ' + R.alt.map(a => '<b>' + esc(a[0]) + '</b> (' + Math.round(a[1] * 100) + '%)').join(' ، ') + '</div>';
      h += '<div class="row"><button class="b' + (S.f.showOut ? ' g' : '') + '" id="tgOut">' + (S.f.showOut ? 'إخفاء' : 'إظهار') + ' القيود خارج فترة الكشف (' + nOut + ')</button></div>';
      h += '<div class="row">' + [['all', 'الكل'], ['m', 'المطابق'], ['x', 'غير المطابق'], ['d', 'مكرر محتمل']].map(x => '<button class="b' + (fl === x[0] ? ' g' : '') + '" data-chip="' + x[0] + '">' + x[1] + ' (' + cnt(x[0]) + ' بنك)</button>').join(' ') + '</div>';
      h += '<h3>كشف البنك (كل الحركات: ' + B.length + ')</h3>' + tbl(['التاريخ', 'البيان', 'مرجع البنك / رقم السطر', 'المبلغ', 'الحالة'], rb, { num: [3], limit: 1000, rowCls: cls });
      h += '<h3>قيود الدفتر للحساب (كل الحركات: ' + L.length + ')</h3>' + tbl(['التاريخ', 'البيان', 'رقم القيد', 'المبلغ', 'الحالة'], rl, { num: [3], limit: 1000, rowCls: cls }); }
    if (S.rsub === 'daily') { const D = dailyAgg(), bad = D.filter(r => r[9] !== 'متطابق'), nd = D.length;
      h += '<div class="kpis"><div class="kpi"><small>عدد الأيام</small><div>' + nd + '</div></div><div class="kpi ok"><small>أيام متطابقة</small><div>' + (nd - bad.length) + '</div></div><div class="kpi bad"><small>أيام فيها فرق</small><div>' + bad.length + '</div></div><div class="kpi"><small>الفرق الكلي (بنك - دفتر)</small><div>' + fmt(R.res.summary.diff) + '</div></div></div>';
      h += '<div class="hint">المقارنة اليومية تشمل قيود الدفتر داخل فترة الكشف فقط.</div><div class="hint">الحساب: <b>' + esc(R.acct || '') + '</b> | تاريخ الكشف: ' + R.brange[0] + ' إلى ' + R.brange[1] + ' | تاريخ القيود: ' + R.lrange[0] + ' إلى ' + R.lrange[1] + ' | أيام مشتركة: ' + R.overlap + (R.flip ? ' | تم عكس اتجاه المدين/الدائن تلقائيًا لأنه أعطى تطابقًا أفضل' : '') + '</div>';
      if (R.brange[0] < R.lrange[0] || R.brange[1] > R.lrange[1]) h += '<div class="hint" style="color:#b45309">⚠ فترة الكشف أوسع من فترة القيود المسحوبة. زد نطاق التاريخ عند السحب من دفترة.</div>';
      if (R.dayScore < 0.2) h += '<div class="hint" style="color:#b45309;font-size:15px">⚠ نسبة الأيام المتطابقة ' + Math.round(R.dayScore * 100) + '% فقط. غالبًا الحساب المختار غير صحيح.' + (R.alt && R.alt.length ? ' أقرب الحسابات للكشف: ' + R.alt.map(a => '<b>' + esc(a[0]) + '</b> (' + Math.round(a[1] * 100) + '% أيام متطابقة، ' + a[3] + ' قيد)').join(' ، ') : '') + '</div>';
      h += '<h3>الأيام التي فيها فرق</h3>' + tbl(['التاريخ', 'داخل بنك', 'خارج بنك', 'صافي البنك', 'داخل دفتر', 'خارج دفتر', 'صافي الدفتر', 'الفرق (بنك - دفتر)', 'عدد حركات (بنك/دفتر)', 'الحالة', 'أرقام القيود (الدفتر)', 'مرجع/سطر البنك'], bad, { num: [1, 2, 3, 4, 5, 6, 7], limit: 500, rowCls: () => 'neg' });
      h += '<div class="row"><label>تفاصيل يوم معيّن' + sel('dayq', [['', '— اختر يومًا —']].concat(bad.map(r => [r[0], r[0] + ' (' + fmt(r[7]) + ')'])), R.day || '') + '</label></div>';
      if (R.day) { const bl = B.filter(b => b.date === R.day).map(bRow), ll = L.filter(l => l.date === R.day).map(lRow); h += '<h3>كشف البنك في ' + R.day + '</h3>' + tbl(['التاريخ', 'البيان', 'مرجع البنك / رقم السطر', 'المبلغ'], bl, { num: [3] }) + '<h3>قيود الدفتر في ' + R.day + '</h3>' + tbl(['التاريخ', 'البيان', 'رقم القيد', 'المبلغ', 'المورد', 'مركز التكلفة'], ll, { num: [3] }); }
      h += '<div class="row"><button class="b g" id="xlp">تحميل ملف المشاكل (Excel: كل يوم فيه فرق)</button></div>'; }
    h += '</div><div class="row"><button class="b g" id="xl">تحميل تقرير الفروقات (Excel كامل: مطابق، فروقات، موردين، مراكز تكلفة، شهري)</button></div>';
    return h;
  }
  function bindRecon() {
    const d2 = $('demo2'); document.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { S.f.rtype = b.dataset.rt; delete S.f.bi; delete S.f.la; S.recon = null; render(); }); if (d2) { d2.onclick = loadDemo; return; }
    document.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { S.f.rtype = b.dataset.rt; delete S.f.bi; delete S.f.la; S.recon = null; render(); });
    if (!$('bi')) return;
    if ($('la')) $('la').onchange = e => { const nm = LBL2NM(e.target.value); if (nm !== null) { S.f.la = nm; render(); } else toast('اختر حسابًا من القائمة المقترحة'); };
    document.querySelectorAll('[data-sg]').forEach(b => b.onclick = () => { S.f.la = b.dataset.sg; render(); });
    ['bi', 'li'].forEach(id => $(id) && ($(id).onchange = e => { S.f[id] = +e.target.value; FIELDS.forEach(f => { delete S.f['b_' + f[0]]; delete S.f['l_' + f[0]]; }); render(); }));
    if (!$('run')) return;
    $('run').onclick = () => {
      const bd = S.ds[+$('bi').value]; let ld = S.ds[+$('li').value]; if (+$('bi').value === +$('li').value) return toast('اختر دفتر/قيود البرنامج في الجانب الثاني (غير كشف البنك).'); const lj2 = acctCol(ld); if (lj2 >= 0 && $('la')) { const lnm = LBL2NM($('la').value); if (lnm === null) return toast('اختر الحساب من القائمة المقترحة (اكتب جزءًا من اسمه).'); S.f.la = lnm; ld = Object.assign({}, ld, { rows: ld.rows.filter(r => String(r[lj2]) === S.f.la) }); } S.f.bi = +$('bi').value; S.f.li = +$('li').value;
      const bm = readMap('b_'), lm = readMap('l_'); { const at = C.autoMap(bd.headers); if (at.type !== undefined && bm.debit === undefined && bm.credit === undefined) bm.type = at.type; } S.f.td = +$('td').value; S.f.tdn = $('tdn').checked; S.f.ta = +$('ta').value;
      if (bm.date === undefined || lm.date === undefined || (bm.debit === undefined && bm.credit === undefined && bm.amount === undefined) || (lm.debit === undefined && lm.credit === undefined && lm.amount === undefined)) return toast('حدد عمود التاريخ وأعمدة المبلغ في الملفين');
      const bank = C.normalize(bd, bm, { debitIsIn: false }), led = C.normalize(ld, lm, { debitIsIn: $('dir').value === 'in' });
      { const jeI = ld.headers.indexOf('رقم القيد'); led.forEach(l => { const v = jeI >= 0 && ld.rows[l.i] ? ld.rows[l.i][jeI] : ''; l.je = String(v !== '' && v !== undefined && v !== null ? v : l.ref || ''); }); bank.forEach(b => { b.je = (b.ref ? b.ref + ' ' : '') + '(سطر ' + b.row + ')'; }); }
      S.skip = { b: bank.skipped.length, l: led.skipped.length }; if (S.skip.b || S.skip.l) toast('تنبيه: تم تجاهل ' + S.skip.b + ' سطر من البنك و' + S.skip.l + ' سطر من الدفتر (مبلغ أو تاريخ غير مقروء أو صفر).');
      try { const bc = C.balanceCheck(bd, Object.assign({}, bm, { balance: C.autoMap(bd.headers).balance }), { debitIsIn: false }); if (bc && bc.nBreaks > 0 && bc.ok / bc.checked > 0.5) { S.skip.bc = bc; toast('تنبيه: عمود الرصيد في كشف البنك لا يطابق (الرصيد السابق + الحركة) في ' + bc.nBreaks + ' سطر. أول سطر: ' + bc.breaks[0].row + '. قد يكون في الكشف سطور ناقصة.'); } } catch (e) { }
      if (bank.monthFirst || led.monthFirst) toast('تم قراءة التواريخ بصيغة شهر/يوم لأن الملف فيه تواريخ مثل 03/25/2026.');
      if (!bank.length || !led.length) return toast('ما لقيت حركات صالحة. راجع الأعمدة وصف العناوين.');
      const dm = (arr, sg) => { const m = {}; arr.forEach(x => { m[x.date] = (m[x.date] || 0) + sg * x.amt; }); return m; };
      const score = (bm, lmp) => { const ks = Object.keys(bm); let ok = 0; ks.forEach(k => { if (Math.abs(bm[k] - (lmp[k] || 0)) < 0.01) ok++; }); return ks.length ? ok / ks.length : 0; };
      const bmap = dm(bank, 1); let flip = false; const s1 = score(bmap, dm(led, 1)), s2 = score(bmap, dm(led, -1));
      if (s2 > s1) { flip = true; led.forEach(x => { x.amt = -x.amt; }); }
      const res = C.reconcile(bank, led, { tolDays: S.f.tdn ? 36500 : S.f.td, tolAmt: S.f.ta });
      const lmap = dm(led, 1), bd0 = Object.keys(bmap).sort(), ld0 = Object.keys(lmap).sort();
      const overlap = bd0.filter(k => k in lmap).length, dayScore = score(bmap, lmap);
      let alt = null;
      if (dayScore < 0.2 && lj2 >= 0 && $('la')) { const full = S.ds[+$('li').value]; alt = []; acctByType(full, lj2, 'bank').concat(acctByType(full, lj2, ty2()).filter(x => !acctByType(full, lj2, 'bank').includes(x))).slice(0, 80).forEach(nm => { const sub = Object.assign({}, full, { rows: full.rows.filter(r => String(r[lj2]) === nm) }); let a; try { a = C.normalize(sub, lm, { debitIsIn: $('dir').value === 'in' }); } catch (e) { return; } if (!a.length) return; const sc = Math.max(score(bmap, dm(a, 1)), score(bmap, dm(a, -1))); const ov = bd0.filter(k => dm(a, 1)[k] !== undefined).length; alt.push([nm, sc, ov, a.length]); }); alt.sort((x, y) => y[1] - x[1] || y[2] - x[2]); alt = alt.slice(0, 4); }
      S.recon = { bank, led, res, hasSup: lm.supplier !== undefined, hasCc: lm.cc !== undefined, flip, overlap, dayScore, brange: [bd0[0], bd0[bd0.length - 1]], lrange: [ld0[0], ld0[ld0.length - 1]], alt, acct: S.f.la, day: null }; S.rsub = 'full'; render(); toast('تمت المطابقة');
    };
    document.querySelectorAll('.sub2 button').forEach(b => b.onclick = () => { S.rsub = b.dataset.s; render(); });
    const xl = $('xl'); if (xl) xl.onclick = exportRecon;
    if ($('tgOut')) $('tgOut').onclick = () => { S.f.showOut = !S.f.showOut; render(); };
    document.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => { S.f.chip = b.dataset.chip; render(); });
    const dq = $('dayq'); if (dq) dq.onchange = e => { S.recon.day = e.target.value; render(); };
    const xp = $('xlp'); if (xp) xp.onclick = exportProblems;
  }
  function ty2() { return S.f.rtype || 'bank'; }
  function dailyAgg() {
    const R = S.recon, m = {}; const get = d => m[d] || (m[d] = { bi: 0, bo: 0, li: 0, lo: 0, bn: 0, ln: 0 });
    R.bank.forEach(b => { const o = get(b.date); if (b.amt >= 0) o.bi += b.amt; else o.bo += b.amt; o.bn++; (o.bj = o.bj || []).push(b.je || b.ref); });
    R.led.filter(l => !R.brange || (l.date >= R.brange[0] && l.date <= R.brange[1])).forEach(l => { const o = get(l.date); if (l.amt >= 0) o.li += l.amt; else o.lo += l.amt; o.ln++; (o.lj = o.lj || []).push(l.je || l.ref); });
    const uq = a => [...new Set(a || [])], cut = a => { a = uq(a); return a.slice(0, 8).join(' ، ') + (a.length > 8 ? ' …(+' + (a.length - 8) + ')' : ''); };
    const r2 = x => Math.round(x * 100) / 100;
    return Object.keys(m).sort().map(d => { const o = m[d]; const bn = o.bi + o.bo, ln = o.li + o.lo, df = r2(bn - ln); return [d, r2(o.bi), r2(o.bo), r2(bn), r2(o.li), r2(o.lo), r2(ln), df, o.bn + ' / ' + o.ln, !o.bn ? 'في البرنامج فقط' : !o.ln ? 'في البنك فقط' : Math.abs(df) < 0.01 ? 'متطابق' : 'فرق', cut(o.lj), cut(o.bj)]; });
  }
  function exportProblems() {
    const R = S.recon, D = dailyAgg().filter(r => r[9] !== 'متطابق'); const dd = [['التاريخ', 'صافي البنك', 'صافي الدفتر', 'الفرق', 'الحالة', 'عدد حركات (بنك/دفتر)', 'أرقام القيود (الدفتر)', 'مرجع/سطر البنك']].concat(D.map(r => [r[0], r[3], r[6], r[7], r[9], r[8], r[10], r[11]]));
    const lines = [['التاريخ', 'المصدر', 'البيان', 'رقم القيد / مرجع البنك', 'المبلغ']]; const set = new Set(D.map(r => r[0]));
    R.bank.filter(b => set.has(b.date)).forEach(b => lines.push([b.date, 'البنك', b.desc, b.je || b.ref, b.amt])); R.led.filter(l => set.has(l.date)).forEach(l => lines.push([l.date, 'الدفتر', l.desc, l.je || l.ref, l.amt]));
    download([['الأيام التي فيها فرق', dd, [14, 16, 16, 16, 18, 20]], ['تفاصيل الحركات لهذه الأيام', lines.sort((a, b) => String(a[0]).localeCompare(String(b[0]))), [14, 10, 40, 16, 14]], ['الملخص', [['البند', 'القيمة'], ['الحساب', R.acct || ''], ['أيام فيها فرق', D.length], ['إجمالي الفرق', R.res.summary.diff]], [24, 24]]], 'ملف-مشاكل-مطابقة-الحسابات.xlsx');
  }
  function exportRecon() {
    const R = S.recon, B = R.bank, L = R.led, s = R.res.summary;
    const sheets = [
      ['الملخص', [['البند', 'القيمة'], ['عدد حركات البنك', s.bankCount], ['عدد قيود الدفاتر', s.ledCount], ['سطور مطابقة', s.matched], ['إجمالي البنك', s.bankTotal], ['إجمالي الدفاتر', s.ledTotal], ['الفرق', s.diff], ['في البنك فقط (عدد)', s.bankOnlyCount], ['في البنك فقط (مبلغ)', s.bankOnlyTotal], ['في الدفاتر فقط (عدد)', s.ledOnlyCount], ['في الدفاتر فقط (مبلغ)', s.ledOnlyTotal], ['فرق غير مفسر', s.unexplained]], [28, 18]],
      ['المطابق', [['تاريخ البنك', 'بيان البنك', 'مبلغ البنك', 'تاريخ الدفتر', 'بيان الدفتر', 'مبلغ الدفتر', 'المورد', 'مركز التكلفة', 'طريقة المطابقة']].concat(R.res.matches.map(m => [m.bank.map(i => B[i].date).join(' + '), m.bank.map(i => B[i].desc).join(' + '), C.r2(m.bank.reduce((a, i) => a + B[i].amt, 0)), m.led.map(i => L[i].date).join(' + '), m.led.map(i => L[i].desc).join(' + '), C.r2(m.led.reduce((a, i) => a + L[i].amt, 0)), m.led.map(i => L[i].supplier).join(' + '), m.led.map(i => L[i].cc).join(' + '), m.type])), [14, 36, 14, 14, 36, 14, 24, 24, 20]],
      ['فروق التوقيت', [['تاريخ الطرف الآخر', 'تاريخ دفاترنا', 'المبلغ', 'رقم القيد', 'الفرق (أيام)', 'التصنيف', 'التفسير']].concat(timingRows()), [16, 16, 14, 16, 12, 14, 70]],
      ['فروق الكسور', [['تاريخ الطرف الآخر', 'تاريخ دفاترنا', 'مبلغ الطرف الآخر', 'مبلغ دفاترنا', 'الفرق', 'رقم القيد', 'فرق التاريخ (أيام)', 'التصنيف', 'التفسير']].concat(fracRows()), [16, 16, 16, 16, 12, 16, 14, 12, 70]],
      ['مراجعة الإجماليات', [['البند', 'الطرف الآخر', 'دفاترنا'], ['مطابق تمامًا', s.exactBank, s.exactLed], ['فروق توقيت', s.timingBank, s.timingLed], ['فروق كسور', s.fracBank, s.fracLed], ['الباقي (طرف واحد)', s.bankOnlyTotal, s.ledOnlyTotal], ['الإجمالي', s.bankTotal, s.ledTotal], ['فحص (المجموع - الإجمالي، يجب صفر)', s.checkBank, s.checkLed], ['الفرق الواجب تسويته', s.diff, ''], ['مجموع فروق الكسور (الطرف الآخر - دفاترنا)', s.amtDiff, ''], ['فرق غير مفسر', s.remaining, '']], [34, 18, 18]],
      ['في البنك فقط', [['التاريخ', 'البيان', 'المرجع', 'المبلغ']].concat(R.res.bankOnly.map(i => [B[i].date, B[i].desc, B[i].ref, B[i].amt])), [14, 40, 16, 14]],
      ['في الدفاتر فقط', [['التاريخ', 'البيان', 'المرجع', 'المبلغ', 'المورد', 'مركز التكلفة']].concat(R.res.ledOnly.map(i => [L[i].date, L[i].desc, L[i].ref, L[i].amt, L[i].supplier, L[i].cc])), [14, 40, 16, 14, 24, 24]],
      ['حسب المورد', [['المورد', 'عدد القيود', 'الإجمالي', 'المطابق', 'غير المطابق', 'عدد غير المطابق']].concat(C.groupBy(L, 'supplier', R.res.lm).map(g => [g.key, g.count, g.total, g.matched, g.unmatched, g.unmatchedCount])), [30, 12, 16, 16, 16, 14]],
      ['حسب مركز التكلفة', [['مركز التكلفة', 'عدد القيود', 'الإجمالي', 'المطابق', 'غير المطابق', 'عدد غير المطابق']].concat(C.groupBy(L, 'cc', R.res.lm).map(g => [g.key, g.count, g.total, g.matched, g.unmatched, g.unmatchedCount])), [30, 12, 16, 16, 16, 14]],
      ['مقارنة يومية', [['التاريخ', 'داخل بنك', 'خارج بنك', 'صافي البنك', 'داخل برنامج', 'خارج برنامج', 'صافي البرنامج', 'الفرق', 'عدد حركات (بنك/برنامج)', 'الحالة']].concat(dailyAgg()), [12, 14, 14, 14, 14, 14, 14, 14, 16, 16]],
      ['شهري - البنك', [['الشهر', 'داخل', 'خارج', 'الصافي', 'عدد']].concat(C.monthly(B).map(g => [g.month, g.inflow, g.outflow, g.net, g.count])), [12, 16, 16, 16, 10]]
    ];
    download(sheets, 'تقرير-مطابقة-البنك.xlsx');
  }

  // ------------------------------------------------------------ tab: compare reports
  function viewCmp() {
    if (S.ds.length < 2) return '<div class="card">حمّل تقريرين (مثلًا تقرير موردين من دفترة وتقرير من أودو أو من إكسل) لمقارنتهم.</div>';
    const a = S.f.ca || 0, b = S.f.cb !== undefined ? S.f.cb : 1, A = S.ds[a], B = S.ds[b];
    const g = (D, re) => { const k = D.headers.findIndex(h => re.test(h)); return k < 0 ? 0 : k; };
    let h = '<div class="card"><h3>مقارنة تقريرين بين برنامجين</h3><div class="row">' +
      '<label>التقرير الأول' + sel('ca', dsOpts(), a) + '</label><label>عمود المفتاح (رقم فاتورة/اسم مورد/حساب)' + sel('cka', colOpts(A), S.f.cka !== undefined ? S.f.cka : g(A, /مورد|رقم|حساب|supplier|invoice|account|name/i)) + '</label><label>عمود المبلغ' + sel('cva', colOpts(A), S.f.cva !== undefined ? S.f.cva : g(A, /مبلغ|رصيد|إجمالي|اجمالي|قيمة|amount|balance|total/i)) + '</label></div><div class="row">' +
      '<label>التقرير الثاني' + sel('cb', dsOpts(), b) + '</label><label>عمود المفتاح' + sel('ckb', colOpts(B), S.f.ckb !== undefined ? S.f.ckb : g(B, /مورد|رقم|حساب|supplier|invoice|account|name/i)) + '</label><label>عمود المبلغ' + sel('cvb', colOpts(B), S.f.cvb !== undefined ? S.f.cvb : g(B, /مبلغ|رصيد|إجمالي|اجمالي|قيمة|amount|balance|total/i)) + '</label>' +
      '<button class="b g" id="cmprun">قارن</button></div><div class="hint">المبالغ بتتجمع لكل مفتاح قبل المقارنة، فتقدر تقارن تقرير تفصيلي بتقرير ملخص.</div></div>';
    if (S.cmp) {
      const c = S.cmp, cnt = k => c.filter(x => x.status === k).length;
      h += '<div class="kpis"><div class="kpi ok"><small>متطابق</small><div>' + cnt('متطابق') + '</div></div><div class="kpi bad"><small>فرق في المبلغ</small><div>' + cnt('فرق في المبلغ') + '</div></div><div class="kpi bad"><small>في الأول فقط</small><div>' + cnt('موجود في التقرير الأول فقط') + '</div></div><div class="kpi bad"><small>في الثاني فقط</small><div>' + cnt('موجود في التقرير الثاني فقط') + '</div></div></div>';
      h += '<div class="card">' + tbl(['المفتاح', 'التقرير الأول', 'التقرير الثاني', 'الفرق', 'الحالة'], c.map(x => [x.key, x.a, x.b, x.diff, x.status]), { limit: 300 }) + '<div class="row" style="margin-top:8px"><button class="b g" id="cmpx">تحميل Excel</button></div></div>';
    }
    return h;
  }
  function bindCmp() {
    if (S.ds.length < 2) return;
    ['ca', 'cb'].forEach(id => $(id).onchange = e => { S.f[id] = +e.target.value; ['cka', 'cva', 'ckb', 'cvb'].forEach(k => delete S.f[k]); render(); });
    $('cmprun').onclick = () => {
      ['cka', 'cva', 'ckb', 'cvb'].forEach(k => S.f[k] = +$(k).value);
      S.cmp = C.compareReports(S.ds[+$('ca').value], S.ds[+$('cb').value], S.f.cka, S.f.ckb, S.f.cva, S.f.cvb); render();
    };
    const x = $('cmpx'); if (x) x.onclick = () => download([['الفروقات', [['المفتاح', 'التقرير الأول', 'التقرير الثاني', 'الفرق', 'الحالة']].concat(S.cmp.map(r => [r.key, r.a, r.b, r.diff, r.status]))]], 'فروقات-التقارير.xlsx');
  }

  // ------------------------------------------------------------ tab: suppliers & cost centers
  function bars(items, cls) {
    const mx = Math.max(1, ...items.map(i => Math.abs(i[1])));
    return items.map(i => '<div class="bar"><span class="t" title="' + esc(i[0]) + '">' + esc(i[0]) + '</span><div class="f ' + (cls || (i[1] < 0 ? 'o' : 'i')) + '" style="width:' + Math.max(2, Math.abs(i[1]) / mx * 55) + '%"></div><em>' + fmt(i[1]) + '</em></div>').join('');
  }
  function viewSup() {
    if (!S.recon) return '<div class="card">شغّل المطابقة أولًا (تبويب ٢). أعمدة المورد ومركز التكلفة تؤخذ من دفتر الأستاذ. لو الدفتر لا يحتويها، اربطه بتقرير الموردين من تبويب ١.</div>';
    const R = S.recon, L = R.led;
    let h = '';
    if (!R.hasSup && !R.hasCc) h += '<div class="card hint">دفتر الأستاذ لا يحتوي عمود مورد أو مركز تكلفة. اربطه بملف آخر (تبويب ١ ثم ربط) ثم أعد المطابقة.</div>';
    const gs = C.groupBy(L, 'supplier', R.res.lm), gc = C.groupBy(L, 'cc', R.res.lm);
    const T = (g, name) => '<div class="card"><h3>' + name + '</h3>' + tbl([name, 'عدد القيود', 'الإجمالي', 'المطابق مع البنك', 'غير المطابق', 'عدد غير المطابق'], g.map(x => [x.key, x.count, x.total, x.matched, x.unmatched, x.unmatchedCount]), { limit: 100 }) + '</div>';
    h += T(gs, 'المورد') + T(gc, 'مركز التكلفة');
    const sups = gs.slice(0, 12).map(x => x.key), ccs = gc.slice(0, 8).map(x => x.key);
    const pv = sups.map(s => [s].concat(ccs.map(c => C.r2(L.filter(l => (l.supplier || '(بدون)') === s && (l.cc || '(بدون)') === c).reduce((a, l) => a + l.amt, 0)))));
    h += '<div class="card"><h3>جدول محوري: المورد × مركز التكلفة</h3>' + tbl(['المورد'].concat(ccs), pv) + '</div>';
    return h;
  }

  // ------------------------------------------------------------ tab: dashboard
  function viewDash() {
    if (!S.recon) return '<div class="card">شغّل المطابقة أولًا لتظهر اللوحة.</div>';
    const R = S.recon, B = R.bank, L = R.led, s = R.res.summary;
    const mb = C.monthly(B), ml = C.monthly(L);
    const inflow = C.r2(B.filter(x => x.amt > 0).reduce((a, x) => a + x.amt, 0)), outflow = C.r2(B.filter(x => x.amt < 0).reduce((a, x) => a - x.amt, 0));
    const types = {}; R.res.matches.forEach(m => types[m.type] = (types[m.type] || 0) + 1);
    const top = (arr, sign) => arr.filter(x => sign * x.amt > 0).sort((a, b) => sign * (b.amt - a.amt)).slice(0, 5).map(x => [x.date + ' ' + x.desc.slice(0, 28), x.amt]);
    let h = '<div class="kpis"><div class="kpi i ok"><small>إجمالي الداخل (بنك)</small><div>' + fmt(inflow) + '</div></div><div class="kpi bad"><small>إجمالي الخارج (بنك)</small><div>' + fmt(outflow) + '</div></div><div class="kpi"><small>صافي الحركة</small><div>' + fmt(inflow - outflow) + '</div></div><div class="kpi"><small>متوسط صافي شهري</small><div>' + fmt(mb.length ? (inflow - outflow) / mb.length : 0) + '</div></div><div class="kpi bad"><small>فرق غير مفسر</small><div>' + fmt(s.unexplained) + '</div></div></div>';
    h += '<div class="grid2"><div class="card"><h3>الحركة الشهرية في البنك</h3>' + mb.map(m => '<div style="margin:8px 0"><b>' + m.month + '</b>' + bars([['داخل', m.inflow], ['خارج', -m.outflow]]) + '</div>').join('') + '</div>' +
      '<div class="card"><h3>مقارنة شهرية: البنك مقابل الدفاتر (صافي)</h3>' + tbl(['الشهر', 'صافي البنك', 'صافي الدفاتر', 'الفرق'], [...new Set(mb.concat(ml).map(x => x.month))].sort().map(m => { const a = (mb.find(x => x.month === m) || {}).net || 0, b = (ml.find(x => x.month === m) || {}).net || 0; return [m, a, b, C.r2(a - b)]; })) + '</div></div>';
    h += '<div class="grid2"><div class="card"><h3>أكبر المدفوعات للموردين (دفاتر)</h3>' + bars(C.groupBy(L.filter(x => x.amt < 0), 'supplier').slice(0, 8).map(g => [g.key, g.total])) + '</div>' +
      '<div class="card"><h3>المصروف حسب مركز التكلفة</h3>' + bars(C.groupBy(L.filter(x => x.amt < 0), 'cc').slice(0, 8).map(g => [g.key, g.total])) + '</div></div>';
    h += '<div class="grid2"><div class="card"><h3>أكبر 5 مصروفات</h3>' + bars(top(B, -1)) + '<h3 style="margin-top:12px">أكبر 5 إيرادات</h3>' + bars(top(B, 1)) + '</div>' +
      '<div class="card"><h3>جودة المطابقة</h3>' + Object.keys(types).map(k => '<div class="bar"><span class="t">' + k + '</span><div class="f" style="width:' + (types[k] / s.matched * 55) + '%"></div><em>' + types[k] + '</em></div>').join('') + '<div class="hint" style="margin-top:8px">الفرق الكلي ' + fmt(s.diff) + ' = بنك فقط ' + fmt(s.bankOnlyTotal) + ' ناقص دفاتر فقط ' + fmt(s.ledOnlyTotal) + ' ' + (Math.abs(s.unexplained) < 0.01 ? '(مفسر بالكامل)' : '(باقي ' + fmt(s.unexplained) + ' غير مفسر)') + '</div></div></div>';
    return h;
  }

  // ------------------------------------------------------------ tab: API
  function pyDaftra(sub) { return "# pip install requests pandas openpyxl\nimport requests, pandas as pd\nSUB='" + sub + "'; KEY='ضع_مفتاح_API_هنا'   # دفترة: الإعدادات > API > مفاتيح API\nBASE=f'https://{SUB}.daftra.com/api2'\nH={'apikey':KEY,'Accept':'application/json'}\ndef pull(path):\n    rows=[];p=1\n    while True:\n        r=requests.get(f'{BASE}/{path}.json',headers=H,params={'limit':100,'page':p},timeout=60); r.raise_for_status()\n        d=r.json().get('data',[])\n        if not d: break\n        rows+=d; p+=1\n        if len(d)<100: break\n    return pd.json_normalize(rows)\nwith pd.ExcelWriter('daftra_export.xlsx') as w:\n    for name,path in [('suppliers','suppliers'),('cost_centers','cost_center/list/1'),('journals','journals')]:\n        pull(path).to_excel(w,sheet_name=name,index=False)\nprint('تم: daftra_export.xlsx  (ارفعه في الأداة)')\n"; }
  function pyOdoo() { return "# Odoo External API (XML-RPC) - مكتبة بايثون القياسية فقط، لا تحتاج تثبيت\n# pip install pandas openpyxl\nimport xmlrpc.client, pandas as pd\nURL='https://your-company.odoo.com'; DB='اسم_قاعدة_البيانات'; USER='email@company.com'; KEY='مفتاح_API'   # Odoo: تفضيلاتي > الأمان > مفتاح API جديد\ncommon=xmlrpc.client.ServerProxy(URL+'/xmlrpc/2/common'); uid=common.authenticate(DB,USER,KEY,{})\nm=xmlrpc.client.ServerProxy(URL+'/xmlrpc/2/object')\ndef q(model,domain,fields,limit=0):\n    return pd.DataFrame(m.execute_kw(DB,uid,KEY,model,'search_read',[domain],{'fields':fields,'limit':limit}))\nwith pd.ExcelWriter('odoo_export.xlsx') as w:\n    q('res.partner',[['supplier_rank','>',0]],['name','vat','phone','email']).to_excel(w,sheet_name='suppliers',index=False)\n    q('account.analytic.account',[],['name','code']).to_excel(w,sheet_name='cost_centers',index=False)\n    q('account.move.line',[['parent_state','=','posted']],['date','move_name','name','ref','partner_id','account_id','debit','credit','analytic_distribution']).to_excel(w,sheet_name='journal_lines',index=False)\nprint('تم: odoo_export.xlsx')\n"; }
  function mDaftra(sub) { return 'let\n    Base = "https://' + sub + '.daftra.com/api2/",\n    Key = "ضع_مفتاح_API_هنا",\n    GetPage = (path as text, p as number) => Json.Document(Web.Contents(Base, [RelativePath = path & ".json", Query = [limit = "100", page = Number.ToText(p)], Headers = [apikey = Key, Accept = "application/json"]])),\n    Pages = List.Generate(() => [p = 1, d = GetPage("suppliers", 1)], each List.Count([d][data]) > 0, each [p = [p] + 1, d = GetPage("suppliers", [p] + 1)], each [d][data]),\n    All = List.Combine(Pages),\n    T = Table.FromList(All, Splitter.SplitByNothing(), {"Row"}),\n    Expanded = Table.ExpandRecordColumn(T, "Row", {"Supplier"}, {"Supplier"})\nin\n    Expanded'; }
  function mFile() { return 'let\n    // تقرير الفروقات الذي نزّلته من الأداة\n    Source = Excel.Workbook(File.Contents("C:\\\\Reports\\\\تقرير-مطابقة-البنك.xlsx"), null, true),\n    Matched = Source{[Item = "المطابق", Kind = "Sheet"]}[Data],\n    Promoted = Table.PromoteHeaders(Matched, [PromoteAllScalars = true])\nin\n    Promoted'; }
  function mOdoo() { return 'let\n    Body = Json.FromValue([jsonrpc = "2.0", method = "call", params = [service = "object", method = "execute_kw", args = {"DB", 2, "API_KEY", "res.partner", "search_read", {{{"supplier_rank", ">", 0}}}, [fields = {"name", "vat"}]}]]),\n    Resp = Json.Document(Web.Contents("https://your-company.odoo.com/jsonrpc", [Content = Body, Headers = [#"Content-Type" = "application/json"]])),\n    T = Table.FromList(Resp[result], Splitter.SplitByNothing(), {"Row"}),\n    Out = Table.ExpandRecordColumn(T, "Row", {"name", "vat"}, {"name", "vat"})\nin\n    Out'; }
  function viewApi() {
    return '<div class="card"><h3>ملاحظة مهمة عن الربط المباشر</h3><div class="hint">المتصفح يمنع غالبًا الاتصال المباشر بـ API أي شركة من صفحة على موقع آخر (CORS). لو الاتصال المباشر فشل، استخدم السكربت الجاهز بالأسفل: يسحب الموردين ومراكز التكلفة والقيود في ملف Excel، تسحبه هنا وتكمل. مفاتيح API تبقى في جهازك فقط ولا تُحفظ.</div></div>' +
      '<div class="grid2"><div class="card"><h3>دفترة (Daftra) - API</h3><div class="row"><label>اسم الحساب (subdomain)<input type="text" id="dsub" placeholder="mycompany"></label><label>مفتاح API<input type="password" id="dkey"></label></div><div class="row"><button class="b" data-d="suppliers">سحب الموردين</button><button class="b" data-d="cost_center/list/1">سحب مراكز التكلفة</button><button class="b" data-d="journals">سحب القيود</button></div><div class="hint">الجداول المسحوبة تظهر كملفات في تبويب ١ وتقدر تدمجها وتطابقها.</div></div>' +
      '<div class="card"><h3>أودو (Odoo) - JSON-RPC</h3><div class="row"><label>رابط Odoo<input type="text" id="ourl" placeholder="https://company.odoo.com"></label><label>قاعدة البيانات<input type="text" id="odb"></label></div><div class="row"><label>المستخدم<input type="text" id="ouser"></label><label>مفتاح API<input type="password" id="okey"></label></div><div class="row"><button class="b" data-o="res.partner">الموردين</button><button class="b" data-o="account.analytic.account">مراكز التكلفة</button><button class="b" data-o="account.move.line">قيود اليومية</button></div></div></div>' +
      '<div class="card"><h3>سكربتات جاهزة (انسخ وشغّل مرة، أو جدولها يوميًا)</h3><div class="row"><button class="b l" data-p="pyd">Python - دفترة → Excel</button><button class="b l" data-p="pyo">Python - أودو → Excel</button><button class="b l" data-p="mf">Power BI - قراءة تقرير الفروقات</button><button class="b l" data-p="md">Power BI - دفترة API</button><button class="b l" data-p="mo">Power BI - أودو JSON-RPC</button></div><pre id="code">اختر سكربت من الأزرار.</pre><div class="row"><button class="b g" id="copy">نسخ</button></div>' +
      '<div class="hint">في Power BI: الصفحة الرئيسية ← تحويل البيانات ← محرر متقدم، والصق كود M. أو افتح "تحميل تقرير الفروقات" وحمّله مباشرة في Power BI كملف Excel. الكودات تحتاج بياناتك (الاسم، المفتاح، قاعدة البيانات) وتم تجهيزها حسب توثيق دفترة وأودو الرسمي، لكن لم تُجرَّب على حساباتك.</div></div>';
  }
  async function pullDaftra(path) {
    const sub = $('dsub').value.trim().replace(/^https?:\/\//, '').replace(/\.daftra\.com.*$/, ''), key = $('dkey').value.trim();
    if (!sub || !key) return toast('اكتب اسم الحساب ومفتاح API');
    try {
      let items = [], p = 1;
      for (; p <= 30; p++) {
        const r = await fetch('https://' + sub + '.daftra.com/api2/' + path + '.json?limit=100&page=' + p, { headers: { apikey: key, Accept: 'application/json' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); const d = j.data || []; items = items.concat(d); if (d.length < 100) break;
      }
      const t = C.jsonToTable(items); addDs('دفترة: ' + path.split('/')[0], [t.headers].concat(t.rows), true); toast('تم سحب ' + items.length + ' سجل'); S.tab = 'files'; render();
    } catch (e) { toast('فشل الاتصال المباشر (غالبًا CORS). استخدم سكربت بايثون بالأسفل. ' + e.message); }
  }
  async function pullOdoo(model) {
    const url = $('ourl').value.trim().replace(/\/$/, ''), db = $('odb').value.trim(), user = $('ouser').value.trim(), key = $('okey').value.trim();
    if (!url || !db || !user || !key) return toast('اكمل بيانات أودو');
    const rpc = async (service, method, args) => { const r = await fetch(url + '/jsonrpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { service, method, args }, id: 1 }) }); const j = await r.json(); if (j.error) throw new Error(j.error.data ? j.error.data.message : 'Odoo error'); return j.result; };
    try {
      const uid = await rpc('common', 'login', [db, user, key]);
      const dom = model === 'res.partner' ? [['supplier_rank', '>', 0]] : model === 'account.move.line' ? [['parent_state', '=', 'posted']] : [];
      const rows = await rpc('object', 'execute_kw', [db, uid, key, model, 'search_read', [dom], { limit: 5000 }]);
      const flat = rows.map(r => { const o = {}; Object.keys(r).forEach(k => { const v = r[k]; o[k] = Array.isArray(v) ? (v.length === 2 && typeof v[1] === 'string' ? v[1] : JSON.stringify(v)) : (v === false ? '' : (typeof v === 'object' && v ? JSON.stringify(v) : v)); }); return o; });
      const t = C.jsonToTable(flat); addDs('أودو: ' + model, [t.headers].concat(t.rows), true); toast('تم سحب ' + rows.length + ' سجل'); S.tab = 'files'; render();
    } catch (e) { toast('فشل الاتصال المباشر (غالبًا CORS). استخدم سكربت بايثون بالأسفل. ' + e.message); }
  }
  function bindApi() {
    document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => pullDaftra(b.dataset.d));
    document.querySelectorAll('[data-o]').forEach(b => b.onclick = () => pullOdoo(b.dataset.o));
    document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const sub = ($('dsub').value.trim() || 'mycompany'); const m = { pyd: pyDaftra(sub), pyo: pyOdoo(), mf: mFile(), md: mDaftra(sub), mo: mOdoo() }; $('code').textContent = m[b.dataset.p]; });
    $('copy').onclick = () => { navigator.clipboard.writeText($('code').textContent).then(() => toast('تم النسخ')); };
  }


  // ------------------------------------------------------------ tab: Power BI
  const DAX = "// Paste into Power BI Desktop: Modeling > New measure (one by one)\nBank Total = SUM(Fact_Bank[Amount])\nBank Inflow = CALCULATE(SUM(Fact_Bank[Amount]), Fact_Bank[Amount] > 0)\nBank Outflow = -CALCULATE(SUM(Fact_Bank[Amount]), Fact_Bank[Amount] < 0)\nLedger Total = SUM(Fact_Ledger[Amount])\nDifference = [Bank Total] - [Ledger Total]\nMatched % = DIVIDE(CALCULATE(COUNTROWS(Fact_Bank), Fact_Bank[Status] = \"Matched\"), COUNTROWS(Fact_Bank))\nUnmatched Bank Amount = CALCULATE(SUM(Fact_Bank[Amount]), Fact_Bank[Status] = \"Unmatched\")\nUnmatched Ledger Amount = CALCULATE(SUM(Fact_Ledger[Amount]), Fact_Ledger[Status] = \"Unmatched\")\nSpend by Supplier = -CALCULATE(SUM(Fact_Ledger[Amount]), Fact_Ledger[Amount] < 0)\n\n// Relationships (Model view): Dim_Date[Date] 1-* Fact_Bank[Date], Dim_Date[Date] 1-* Fact_Ledger[Date],\n// Dim_Supplier[Supplier] 1-* Fact_Ledger[Supplier], Dim_CostCenter[CostCenter] 1-* Fact_Ledger[CostCenter]\n";
  const MBI = "let\n    Source = Excel.Workbook(File.Contents(\"C:\\\\Reports\\\\حزمة-التقارير.xlsx\"), null, true),\n    Fact_Bank = Source{[Item = \"Fact_Bank\", Kind = \"Sheet\"]}[Data],\n    Promoted = Table.PromoteHeaders(Fact_Bank, [PromoteAllScalars = true]),\n    Typed = Table.TransformColumnTypes(Promoted, {{\"Date\", type date}, {\"Amount\", type number}})\nin\n    Typed\n// Repeat for Fact_Ledger, Dim_Date, Dim_Supplier, Dim_CostCenter, Matches, Monthly.\n// Refresh: replace the file with a new download from the tool, then Refresh in Power BI.";
  function dimDate(recs) {
    const ds = recs.map(r => r.date).filter(Boolean).sort(); if (!ds.length) return [];
    const out = [], a = new Date(ds[0] + 'T00:00:00Z'), b = new Date(ds[ds.length - 1] + 'T00:00:00Z');
    for (let d = a; d <= b; d = new Date(d.getTime() + 86400000)) { const i = d.toISOString().slice(0, 10); out.push([i, d.getUTCFullYear(), d.getUTCMonth() + 1, d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1), i.slice(0, 7)]); }
    return out;
  }
  function exportBI() {
    const R = S.recon, B = R.bank, L = R.led, mid = {};
    R.res.matches.forEach(m => { m.bank.forEach(i => mid['b' + i] = m.id + 1); m.led.forEach(i => mid['l' + i] = m.id + 1); });
    const noT = rows => rows;
    const sheets = [
      ['Fact_Bank', [['Date', 'Description', 'Reference', 'Amount', 'Status', 'MatchID']].concat(B.map((b, i) => [b.date, b.desc, b.ref, b.amt, R.res.bm[i] >= 0 ? 'Matched' : 'Unmatched', mid['b' + i] || ''])), [12, 40, 16, 14, 12, 10]],
      ['Fact_Ledger', [['Date', 'Description', 'Reference', 'Amount', 'Supplier', 'CostCenter', 'Status', 'MatchID']].concat(L.map((l, i) => [l.date, l.desc, l.ref, l.amt, l.supplier || '(none)', l.cc || '(none)', R.res.lm[i] >= 0 ? 'Matched' : 'Unmatched', mid['l' + i] || ''])), [12, 40, 16, 14, 24, 24, 12, 10]],
      ['Matches', [['MatchID', 'Method', 'BankAmount', 'LedgerAmount']].concat(R.res.matches.map(m => [m.id + 1, m.type, C.r2(m.bank.reduce((a, i) => a + B[i].amt, 0)), C.r2(m.led.reduce((a, i) => a + L[i].amt, 0))])), [10, 24, 14, 14]],
      ['Dim_Supplier', [['Supplier', 'Entries', 'Total', 'Matched', 'Unmatched']].concat(C.groupBy(L, 'supplier', R.res.lm).map(g => [g.key === '(بدون)' ? '(none)' : g.key, g.count, g.total, g.matched, g.unmatched])), [30, 10, 14, 14, 14]],
      ['Dim_CostCenter', [['CostCenter', 'Entries', 'Total', 'Matched', 'Unmatched']].concat(C.groupBy(L, 'cc', R.res.lm).map(g => [g.key === '(بدون)' ? '(none)' : g.key, g.count, g.total, g.matched, g.unmatched])), [30, 10, 14, 14, 14]],
      ['Dim_Date', [['Date', 'Year', 'Month', 'MonthName', 'Quarter', 'YearMonth']].concat(dimDate(B.concat(L))), [12, 8, 8, 10, 8, 10]],
      ['Monthly', [['Month', 'Inflow', 'Outflow', 'Net', 'Count']].concat(C.monthly(B).map(g => [g.month, g.inflow, g.outflow, g.net, g.count])), [12, 14, 14, 14, 10]]
    ];
    const wb = XLSX.utils.book_new();
    sheets.forEach(([n, a, w]) => { const ws = XLSX.utils.aoa_to_sheet(a); ws['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, n); });
    wb.Props = { Title: ' ', Subject: ' ', Author: 'أحمد المغازي ومحمد اللواتي', LastAuthor: 'أحمد المغازي ومحمد اللواتي', Company: ' ', Application: 'Microsoft Excel' };
    (window.__xlsave ? window.__xlsave(wb, 'حزمة-التقارير.xlsx') : XLSX.writeFile(wb, 'حزمة-التقارير.xlsx'));
  }
  function viewBI() {
    return '<div class="card"><h3>حزمة Power BI</h3><div class="hint">Power BI Desktop مجاني. الأداة تجهز لك ملف Excel بجداول نظيفة جاهزة (جدول حقائق للبنك، جدول حقائق للدفاتر، المطابقات، الموردين، مراكز التكلفة، جدول تواريخ، وشهري) بأسماء إنجليزية ثابتة. تفتحه في Power BI وتبني تقارير احترافية بدون تنظيف إضافي. (ملف pbix جاهز لا يمكن توليده من المتصفح، لذلك الأداة تعطيك الجداول وقياسات DAX والعلاقات.)</div>' +
      '<div class="row" style="margin-top:10px">' + (S.recon ? '<button class="b g" id="bipack">تحميل حزمة بيانات Power BI (جداول جاهزة)</button>' : '<span class="hint">شغّل المطابقة أولًا (تبويب ٢) لتتولد الجداول.</span>') + '<button class="b l" id="bidax">تحميل قياسات DAX</button></div></div>' +
      '<div class="grid2"><div class="card"><h3>الخطوات</h3><ol class="hint"><li>حمّل حزمة البيانات (حزمة-التقارير.xlsx) واحفظها في مكان ثابت على الجهاز.</li><li>افتح Power BI Desktop ثم Get data ثم Excel workbook، واختر كل الجداول السبعة ثم Load.</li><li>من Model view اربط الجداول حسب العلاقات في ملف DAX (تاريخ، مورد، مركز تكلفة).</li><li>أنشئ القياسات من ملف DAX (Modeling ثم New measure).</li><li>ابنِ الصفحات: بطاقات (Bank Total, Difference, Matched %)، عمود شهري من Monthly، شريط للموردين ومراكز التكلفة، وجدول للبنود Unmatched.</li><li>للتحديث: نزّل حزمة جديدة بنفس الاسم فوق القديمة، ثم Refresh في Power BI.</li></ol></div>' +
      '<div class="card"><h3>كود Power Query (M)</h3><pre>' + esc(MBI) + '</pre><h3 style="margin-top:12px">قياسات DAX</h3><pre>' + esc(DAX) + '</pre></div></div>';
  }
  function bindBI() {
    const p = $('bipack'); if (p) p.onclick = exportBI;
    $('bidax').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([DAX], { type: 'text/plain' })); a.download = 'measures.dax.txt'; a.click(); };
  }

  // ------------------------------------------------------------ router
  function render() {
    const MENU = window.EXT && EXT.menu; const VIS = MENU ? MENU.map(m => [m[0], I18N.en() ? m[2] : term(m[1])]) : TABS;
    const cur = S.tab === 'full' && window.__FULLV ? 'full:' + window.__FULLV.v : S.tab === 'acct' && window.__ACCT ? 'acct:' + window.__ACCT.sub : S.tab;
    // z86 Ahmed: current page must be unmistakable in the menu on EVERY page.
    // Many pages are reached from the reports/settings grids and are not menu
    // items themselves (statements, connection, payroll...), so nothing lit
    // up and he had to hunt. Map every such page to its parent menu item.
    const RH_ALIAS = { files:'imp', cmp:'cmp2', sup:'isup', dash:'pindb', api:'settings', bi:'settings', pbi2:'settings', pbi3:'settings', conn:'settings', guides:'settings', alink:'merge', flat:'imp', fsa:'ai', settle:'full', shr:'notes', pinc:'acs', pins:'acs', jst:'acs', cclink:'projd', pincc:'projd', faguide:'explainall' };
    const visKeys = VIS.map(t => t[0]);
    const activeKey = visKeys.includes(cur) ? cur : visKeys.includes(S.tab) ? S.tab
      : (cur.indexOf('acct:') === 0 && visKeys.includes('acct')) ? 'acct'
      : (cur.indexOf('full:') === 0 && visKeys.includes('full')) ? 'full'
      : (RH_ALIAS[S.tab] && visKeys.includes(RH_ALIAS[S.tab])) ? RH_ALIAS[S.tab] : 'home';
    window.__RH_ACTIVE_KEY = activeKey;
    // Menu DOM rebuilt only when it actually changes (every keystroke-driven
    // re-render used to rebuild + rebind the whole nav).
    const tabSig = VIS.map(t => t[0] + ':' + t[1]).join('|') + '#' + activeKey + '#' + (I18N.en() ? 'en' : 'ar');
    if (render._tsig !== tabSig) { render._tsig = tabSig;
    // a group is "on" when the active item sits under it (scan backwards)
    const grpIsOn = VIS.map((t, i) => { if (t[0] !== '#') return false; for (let j = i + 1; j < VIS.length && VIS[j][0] !== '#'; j++) if (VIS[j][0] === activeKey) return true; return false; });
    const here = I18N.en() ? 'You are here' : 'أنت هنا';
    // z149: organised collapsible menu — only the group holding the current
    // page starts open; every other group opens on click, not all at once.
    const grpOf = []; let _g = -1; VIS.forEach((t, i) => { if (t[0] === '#') _g = i; grpOf[i] = _g; });
    const openSet = window.__RH_GRP_OPEN || (window.__RH_GRP_OPEN = new Set());
    VIS.forEach((t, i) => { if (t[0] === '#' && grpIsOn[i]) openSet.add(i); });
    window.__RH_MENU_GROUPS = VIS.filter(t => t[0] === '#').length;
    $('tabs').innerHTML = VIS.map((t, i) => t[0] === '#'
      ? '<button type="button" data-grp="' + i + '" aria-expanded="' + (openSet.has(i) ? 'true' : 'false') + '" class="mgrp' + (grpIsOn[i] ? ' on' : '') + (openSet.has(i) ? ' open' : '') + '"><span class="mgrp-arrow">' + (openSet.has(i) ? '▾' : '◂') + '</span> ' + t[1] + '</button>'
      : '<button data-t="' + t[0] + '" data-grp="' + grpOf[i] + '" class="' + (activeKey === t[0] ? 'on' : '') + (grpOf[i] >= 0 && !openSet.has(grpOf[i]) ? ' grp-closed' : '') + '"' + (activeKey === t[0] ? ' aria-current="page"' : '') + '>' + (activeKey === t[0] ? '<span class="rh-here">📍 ' + here + '</span>' : '') + t[1] + '</button>').join('');
    document.querySelectorAll('#tabs button.mgrp').forEach(b => b.onclick = () => { const gi = +b.dataset.grp, nowOpen = !openSet.has(gi);
      if (nowOpen) openSet.add(gi); else openSet.delete(gi);
      b.classList.toggle('open', nowOpen); b.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
      const ar = b.querySelector('.mgrp-arrow'); if (ar) ar.textContent = nowOpen ? '▾' : '◂';
      document.querySelectorAll('#tabs button[data-t][data-grp="' + gi + '"]').forEach(x => x.classList.toggle('grp-closed', !nowOpen)); });
    document.querySelectorAll('#tabs button[data-t]').forEach(b => b.onclick = () => { const d = b.dataset.t; if (d.indexOf('full:') === 0) { S.tab = 'full'; if (window.__FULLV) window.__FULLV.v = d.split(':')[1]; } else if (d.indexOf(':') > 0) { S.tab = d.split(':')[0]; if (window.__ACCT) window.__ACCT.sub = d.split(':')[1]; } else S.tab = d;
      // Paint a loading note first and yield to the browser before the heavy
      // synchronous report compute, so the click never looks frozen.
      const vw = $('view'); if (vw) vw.innerHTML = '<div class="card" style="text-align:center;padding:28px;font-size:15px">⏳ ' + (I18N.en() ? 'Loading…' : 'جارٍ التحميل…') + '</div>';
      window.scrollTo(0, 0);
      requestAnimationFrame(() => setTimeout(render, 0)); });
    // bring the lit item into view inside the menu so Ahmed sees it at once
    const onBtn = document.querySelector('#tabs button.on');
    if (onBtn && onBtn.scrollIntoView) setTimeout(() => { try { onBtn.scrollIntoView({ block: 'center' }); } catch (e) { onBtn.scrollIntoView(); } }, 0);
    }
    // Current page name in the header + browser tab (Ahmed: page name never
    // showed, only the fixed tool name). Acct sub-pages (tax/zakat, balance
    // sheet...) are not main-menu items, so label them from their sub key.
    const ACCT_SUB = { overview: 'المحاسبة والتقارير — الرئيسية والملفات', steps: 'خطوات Power Query', tb: 'تحليل ميزان المراجعة', cls: 'الميزانية وقائمة الدخل المصنفة', bs: 'الميزانية', is: 'قائمة الدخل', bva: 'الموازنة مقابل الفعلي', ratios: 'النسب والتحليل', dep: 'الإهلاك', notes: 'الإيضاحات', cust: 'العملاء', sup: 'الموردون', cc: 'تقرير مركز التكلفة', proj: 'ربحية المشاريع', sales: 'المبيعات', pay: 'مدفوعات العملاء والمشاريع', tax: 'الضريبة والزكاة', exp: 'تصدير Excel / PDF' };
    const pageLbl = (S.tab === 'acct' && window.__ACCT && ACCT_SUB[window.__ACCT.sub]) || (VIS.find(t => t[0] === cur) || VIS.find(t => t[0] === S.tab) || TABS.find(t => t[0] === S.tab) || ['', 'مطابقة وتحليل'])[1];
    const pt = $('page-title'); if (pt) pt.textContent = '📍 ' + (I18N.en() ? 'You are here: ' : 'أنت هنا: ') + pageLbl;
    document.title = pageLbl + ' - Recon Hub';
    const v = { files: viewFiles, recon: viewRecon, cmp: viewCmp, sup: viewSup, dash: viewDash, api: viewApi, bi: viewBI }[S.tab] || (window.EXT && EXT.views[S.tab]);
    document.body.classList.remove('rh-report-print-hold');
    if (window.__RH_TBL) window.__RH_TBL.clear(); // paged-table registry belongs to the outgoing page
    $('view').innerHTML = v();
    try { const c0 = window.__RHCO && window.__RHCO.conn ? window.__RHCO.conn() : null, lv = !!(c0 && c0.activated && c0.key && c0.sub), en0 = I18N.en(); $('view').insertAdjacentHTML('afterbegin', '<div class="noprint" style="margin:0 0 8px;padding:5px 10px;border-radius:6px;font-size:12px;font-weight:700;' + (lv ? 'background:#fee2e2;color:#991b1b' : 'background:#e2e8f0;color:#334155') + '">' + (lv && S.tab==='ai' ? (en0 ? 'Connected company: journals and invoices are preview only' : 'الشركة متصلة: القيود والفواتير للمعاينة فقط') : lv ? (en0 ? 'LIVE mode: writes go to the connected company after your confirmation' : '🔴 وضع حقيقي: الكتابة تذهب للشركة المتصلة بعد تأكيدك') : (en0 ? 'SAMPLE / loaded-file mode: nothing is sent anywhere' : '⚪ وضع تجريبي / ملفات محمّلة: لا شيء يُرسل لأي مكان')) + '</div>'); } catch (e) { }
    ({ files: bindFiles, recon: bindRecon, cmp: bindCmp, api: bindApi, bi: bindBI }[S.tab] || (window.EXT && EXT.binds[S.tab]) || (() => { }))();
    const lb = $('lang'); if (lb && lb.tagName !== 'SELECT') { const sel = document.createElement('select'); sel.id = 'lang'; sel.className = 'langbtn'; sel.title = 'Language / اللغة'; lb.replaceWith(sel); }
    const ls = $('lang'); if (ls && render._lsig !== I18N.lang()) { render._lsig = I18N.lang(); ls.innerHTML = I18N.LANGS.map(x => '<option value="' + x[0] + '"' + (I18N.lang() === x[0] ? ' selected' : '') + '>' + x[1] + (I18N.partial(x[0]) ? ' *' : '') + '</option>').join(''); ls.onchange = () => { localStorage.setItem('lang', ls.value); render(); }; }
    I18N.apply();
    // Terminology pass scoped to the freshly rendered view (was: whole body,
    // including nav/header, on every render).
    if (!I18N.en()) termDom($('view'));
    // Table search boxes come from shared-ui enhance() alone; app.js used to
    // inject a duplicate set that shared-ui then removed (double DOM churn).

  }
  window.__S = S; window.__render = render; window.__H = { esc, fmt, tbl, download, toast, sel, S, loadFiles };
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  (window.EXT.tabs || []).forEach(t => { if (!TABS.some(x => x[0] === t[0])) { if (/^pin/.test(t[0])) TABS.unshift(t); else TABS.push(t); } });
  const pinOrder = ['pinc', 'pins', 'pincc', 'pinct', 'pindb']; TABS.sort((x, y) => { const a = pinOrder.indexOf(x[0]), b = pinOrder.indexOf(y[0]); return (a < 0 ? 99 : a) - (b < 0 ? 99 : b); });
  render();
})();
