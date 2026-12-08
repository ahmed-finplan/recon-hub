/* shared-ui.js - one data store for every tab: global upload bar, file status, routes each file to all tabs */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()); const T = (a, e) => en() ? e : a;
  const loaded = []; // {name, size, state}
  const bar = document.createElement('div'); bar.id = 'databar'; const main = document.getElementById('view'); main.parentNode.insertBefore(bar, main);
  let open = true;
  const kindName = n => { const dd = (H().S.ds || []).find(x => x.name === n); const ak = window.__arKind && dd ? window.__arKind(dd.name, dd.headers) : ''; if (ak) return ak; const A = window.Acct, ST = window.__ACCT; const f = ST && ST.files.find(x => x.name === n); return f && f.kind ? (A.KIND_AR[f.kind] || f.kind) : ''; };
  function paint() {
    const ST = window.__ACCT, M = window.__MERGE, S = H().S;
    const nds = S && S.ds ? S.ds.length : 0;
    let h = '<details' + (open ? ' open' : '') + '><summary><b>' + T('البيانات المحمّلة', 'Loaded data') + '</b> · ' + loaded.length + ' ' + T('ملف', 'files') + '</summary>';
    h += '<div class="dz" id="gdrop">' + T('اسحب كل ملفاتك هنا (CSV / Excel / PDF) أو اضغط للاختيار. تظهر في كل التبويبات تلقائيًا.', 'Drop all your files here (CSV / Excel / PDF) or click. They appear in every tab automatically.') + '</div><input type="file" id="gfi" multiple accept=".csv,.txt,.xls,.xlsx,.xlsm,.pdf" hidden>';
    if (loaded.length) h += '<div class="chips">' + loaded.map((f, i) => '<span class="chip">' + (f.state === 'err' ? '⚠ ' : '✓ ') + H().esc(f.name) + (kindName(f.name) ? ' · ' + H().esc(kindName(f.name)) : '') + '</span>').join('') + ' <button class="btn sm" id="gclr">' + T('مسح كل البيانات المحفوظة', 'Clear all saved data') + '</button></div>';
    else h += '<div class="hint">' + T('لا توجد ملفات بعد. كل التبويبات تقرأ من هنا.', 'No files yet. Every tab reads from here.') + '</div>';
    h += '<div class="hint">' + T('ملفاتك تُحفظ في هذا المتصفح فقط وتبقى بعد التحديث، ولا تُرفع إلى أي مكان.', 'Your files are saved in this browser only and survive refresh. Nothing is uploaded anywhere.') + '</div></details>';
    bar.innerHTML = '<div class="row"><button class="btn big" id="grefresh" style="background:#0b6e4f;color:#fff">🔄 ' + T('تحديث البيانات من دفترة', 'Refresh data from Daftra') + '</button> <button class="btn big" id="glink">🔗 ' + T('ربط بين الملفات (إلحاق / دمج)', 'Link files (append / merge)') + '</button><span class="hint">' + T('التحديث يستبدل القيود المحمّلة بالجديدة (بدون نسخ قديمة). أو ارفع الملف المعدّل بنفس الاسم وسيحلّ محل القديم.', 'Refresh replaces the loaded entries with the new ones (no old copies). Or upload the corrected file with the same name and it replaces the old one.') + '</span></div>' + h;
    const gr = document.getElementById('grefresh'); if (gr) gr.onclick = () => { H().S.tab = 'conn'; window.__render(); window.scrollTo(0, 0); }; const d = bar.querySelector('details'); d.ontoggle = () => { open = d.open; };
    const dz = document.getElementById('gdrop'), fi = document.getElementById('gfi');
    const gl = document.getElementById('glink'); if (gl) gl.onclick = () => { H().S.tab = 'merge'; window.__render(); window.scrollTo(0, 0); };
    dz.onclick = () => fi.click(); fi.onchange = () => { intake([...fi.files]); fi.value = ''; };
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); intake([...e.dataTransfer.files]); };
    const c = document.getElementById('gclr'); if (c) c.onclick = () => { wipe(); unload(); };
  }
  // ---- keep loaded files in THIS browser only (IndexedDB); nothing is uploaded anywhere
  const cid = () => { try { const a = window.__RHCO && window.__RHCO.active(); return a ? a.id : ''; } catch (e) { return ''; } };
  function unload() { loaded.length = 0; const ST2 = window.__ACCT; ST2.files = []; ST2.built = null; ST2.mq = null; window.__MERGE.ds = []; H().S.ds = []; H().S.recon = null; H().S.cur = 0; paint(); window.__render(); }
  const DBN = 'rh-files', idb = () => new Promise((ok, no) => { try { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  const keep = async f => { try { const db = await idb(), buf = await f.arrayBuffer(); await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'), q = os.getAll(); q.onsuccess = () => { (q.result || []).forEach(r => { if (r.name === f.name && (r.co === undefined || r.co === cid())) os.delete(r.k); }); os.put({ k: cid() + '|' + f.name + '|' + f.size, co: cid(), name: f.name, type: f.type, buf, ts: Date.now() }); }; t.oncomplete = t.onerror = ok; }); db.close(); } catch (e) { } };
  const wipe = async () => { try { const db = await idb(); await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'), q = os.getAll(); q.onsuccess = () => { (q.result || []).forEach(r => { if (r.co === undefined || r.co === cid()) os.delete(r.k); }); }; t.oncomplete = t.onerror = ok; }); db.close(); } catch (e) { } };
  async function restore() { try { const db = await idb(); const all0 = await new Promise(ok => { const q = db.transaction('f').objectStore('f').getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]); }); const me = cid(), leg = all0.filter(r => r.co === undefined); if (leg.length) await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'); leg.forEach(r => { os.delete(r.k); r.co = me; r.k = me + '|' + r.name + '|' + r.size; os.put(r); }); t.oncomplete = t.onerror = ok; }); const all = all0.filter(r => r.co === me); db.close(); const bn = {}; all.forEach(r => { if (!bn[r.name] || (r.ts || 0) >= (bn[r.name].ts || 0)) bn[r.name] = r; }); all.length = 0; Object.keys(bn).forEach(k => all.push(bn[k])); if (all.length) { await intake(all.map(r => new File([r.buf], r.name, { type: r.type })), true); H().toast(T('استرجعت ' + all.length + ' ملف محفوظ في هذا المتصفح.', 'Restored ' + all.length + ' file(s) saved in this browser.')); } } catch (e) { } }
  function dropByName(n) {
    const S = H().S, M = window.__MERGE, ST = window.__ACCT;
    for (let i = loaded.length - 1; i >= 0; i--) if (loaded[i].name === n) loaded.splice(i, 1);
    if (S && S.ds) { S.ds = S.ds.filter(d => d.name !== n && d.name.indexOf(n + ' ▸ ') !== 0); S.cur = Math.min(S.cur || 0, Math.max(0, S.ds.length - 1)); S.recon = null; }
    if (M && M.ds) { M.ds = M.ds.filter(d => d.name !== n && d.name.indexOf(n + ' / ') !== 0); M.res = null; }
    if (ST) { ST.files = (ST.files || []).filter(x => x.name !== n); ST.built = null; ST.mq = null; }
  }
  async function intake(files, restoring) {
    for (const f of files) {
      if (restoring && loaded.some(x => x.name === f.name)) continue;
      if (!restoring) dropByName(f.name); // a re-loaded or re-pulled file REPLACES the old copy (no stale or double data)
      const rec = { name: f.name, size: f.size, state: 'ok' }; loaded.push(rec);
      try {
        const isPdf = /\.pdf$/i.test(f.name);
        await H().loadFiles([f]);                      // bank/ledger/compare store
        if (!isPdf) { await window.__acctAdd([f]); await window.__mergeAdd([f]); } // accounting store, merge store
      } catch (e) { rec.state = 'err'; H().toast(f.name + ': ' + e.message); }
      if (rec.state === 'ok' && !restoring) await keep(f);
    }
    paint(); window.__render();
  }
  window.__INTAKE = { intake, loaded, unload, restore: () => restore() };
  // every existing drop zone / file input in the app routes through the same store
  const route = (e, files) => { e.preventDefault(); e.stopImmediatePropagation(); intake([...files]); };
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('.drop,.dz'); if (z && z.id !== 'gdrop' && e.dataTransfer && e.dataTransfer.files.length) route(e, e.dataTransfer.files); }, true);
  document.addEventListener('change', e => { const t = e.target; if (t && t.type === 'file' && t.id !== 'gfi' && t.id !== 'ai-doc' && t.id !== 'ex-ph' && t.id !== 'bva-up' && t.id !== 'att-up' && t.files && t.files.length) { route(e, t.files); t.value = ''; } }, true);
  const orig = window.__render; window.__render = function () { orig(); if (!document.getElementById('gdrop')) paint(); else { const ch = bar.querySelector('.chips'); } };
  paint(); setTimeout(restore, 400);
  const lb = document.getElementById('lang'); if (lb) lb.addEventListener('click', () => setTimeout(paint, 0));
})();

// ===== every table in every report: search box + Excel button =====
(function () {
  const H = () => window.__H; const view = document.getElementById('view'); if (!view) return; let busy = false, timer = null, n = 0;
  function enhance() {
    if (busy) return; busy = true;
    try {
      view.querySelectorAll('table').forEach(t => {
        if (t.dataset.flt || t.closest('[data-noflt]')) return; const rows = t.querySelectorAll('tbody tr'); if (rows.length < 3) return; t.dataset.flt = '1';
        const bar = document.createElement('div'); bar.className = 'row tbar'; bar.dataset.noflt = '1'; const id = 'tf' + (++n);
        bar.innerHTML = '<input id="' + id + '" placeholder="' + (window.I18N && I18N.en() ? '🔍 Search this table (name, number...)' : '🔍 بحث في هذا الجدول (اسم، رقم...)') + '" style="min-width:200px;flex:1"><button class="btn sm" type="button">⬇ Excel</button><span class="hint"></span>';
        [t.previousElementSibling, t.parentElement && t.parentElement.previousElementSibling].forEach(x => { if (x && x.classList && x.classList.contains('tsearch')) x.remove(); });
        t.parentNode.insertBefore(bar, t);
        const inp = bar.querySelector('input'), cnt = bar.querySelector('span');
        const run = () => { const q = inp.value.trim().toLowerCase(); let v = 0; t.querySelectorAll('tbody tr').forEach(r => { const ok = !q || r.innerText.toLowerCase().includes(q); r.style.display = ok ? '' : 'none'; if (ok) v++; }); cnt.textContent = q ? v + ' / ' + rows.length : ''; };
        inp.oninput = run;
        bar.querySelector('button').onclick = () => { const head = [...t.querySelectorAll('thead th')].map(x => x.innerText.trim()); const body = [...t.querySelectorAll('tbody tr')].filter(r => r.style.display !== 'none').map(r => [...r.children].map(c => { const s = c.innerText.trim(), x = s.replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(x) ? parseFloat(x) : s; })); const h2 = view.querySelector('h3,h4'); const nm = ((h2 && h2.innerText) || 'تقرير').replace(/[\\/:*?\[\]]/g, ' ').slice(0, 28); H().download([[nm || 'تقرير', [head].concat(body), head.map(() => 18)]], nm.trim() + '.xlsx'); };
      });
    } finally { busy = false; }
  }
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(enhance, 150); }).observe(view, { childList: true, subtree: true });
  setTimeout(enhance, 500);
  (function () { let t0 = null; window.addEventListener('beforeprint', () => { t0 = document.title; document.title = 'تقرير'; }); window.addEventListener('afterprint', () => { if (t0 !== null) document.title = t0; t0 = null; }); })();
  // save an xlsx with neutral file properties (the library writes its own name into docProps/app.xml)
  // native Excel charts injected into the saved workbook (free, no extra library): charts read their ranges from the sheet, so they stay linked
  function __xlcharts(z, sheetPath, charts) {
    const enc = s => new TextEncoder().encode(s), X = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const get = p => { const i = z.FullPaths.findIndex(q => q.replace(/^Root Entry\//, '') === p); return i < 0 ? null : new TextDecoder().decode(new Uint8Array(z.FileIndex[i].content)); };
    const put = (p, s) => { const i = z.FullPaths.findIndex(q => q.replace(/^Root Entry\//, '') === p); if (i >= 0) { z.FileIndex[i].content = enc(s); z.FileIndex[i].size = enc(s).length; } else XLSX.CFB.utils.cfb_add(z, p, enc(s)); };
    const COL = ['1F4E79', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '264478', '9E480E', '636363', '997300'];
    const cache = (arr, str) => '<c:' + (str ? 'str' : 'num') + 'Cache>' + (str ? '' : '<c:formatCode>General</c:formatCode>') + '<c:ptCount val="' + arr.length + '"/>' + arr.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + X(v) + '</c:v></c:pt>').join('') + '</c:' + (str ? 'str' : 'num') + 'Cache>';
    const chartXml = c => {
      const ser = '<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>' + X(c.name || '') + '</c:v></c:tx>' + (c.type === 'pie' ? c.cats.map((_, i) => '<c:dPt><c:idx val="' + i + '"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="' + COL[i % COL.length] + '"/></a:solidFill></c:spPr></c:dPt>').join('') : '<c:spPr><a:solidFill><a:srgbClr val="' + COL[0] + '"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>') + (c.type === 'pie' ? '<c:dLbls><c:numFmt formatCode="0.0%" sourceLinked="0"/><c:spPr><a:noFill/></c:spPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/></c:dLbls>' : '') + '<c:cat><c:strRef><c:f>' + X(c.cat) + '</c:f>' + cache(c.cats, true) + '</c:strRef></c:cat><c:val><c:numRef><c:f>' + X(c.val) + '</c:f>' + cache(c.vals, false) + '</c:numRef></c:val></c:ser>';
      const plot = c.type === 'pie' ? '<c:pieChart><c:varyColors val="1"/>' + ser + '<c:firstSliceAng val="0"/></c:pieChart>' : '<c:barChart><c:barDir val="' + (c.type === 'bar' ? 'bar' : 'col') + '"/><c:grouping val="clustered"/><c:varyColors val="0"/>' + ser + '<c:gapWidth val="80"/><c:axId val="111"/><c:axId val="222"/></c:barChart><c:catAx><c:axId val="111"/><c:scaling><c:orientation val="' + (c.type === 'bar' ? 'maxMin' : 'minMax') + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + (c.type === 'bar' ? 'l' : 'b') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx><c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="' + (c.type === 'bar' ? 't' : 'l') + '"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="ar-SA" sz="1400" b="1"/><a:t>' + X(c.title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>' + plot + '</c:plotArea>' + (c.type === 'pie' ? '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>' : '') + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
    };
    let ct = get('[Content_Types].xml'), dr = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart">', drr = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    charts.forEach((c, i) => {
      const n = i + 1; put('xl/charts/chart' + n + '.xml', chartXml(c));
      ct = ct.replace('</Types>', '<Override PartName="/xl/charts/chart' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>');
      drr += '<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + n + '.xml"/>';
      const a = c.anchor; dr += '<xdr:twoCellAnchor><xdr:from><xdr:col>' + a[0] + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + a[1] + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>' + a[2] + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + a[3] + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (n + 1) + '" name="Chart ' + n + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rId' + n + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    });
    put('xl/drawings/drawing1.xml', dr + '</xdr:wsDr>'); put('xl/drawings/_rels/drawing1.xml.rels', drr + '</Relationships>');
    ct = ct.replace('</Types>', '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>'); put('[Content_Types].xml', ct);
    const rp = sheetPath.replace('worksheets/', 'worksheets/_rels/') + '.rels', old = get(rp), rel = '<Relationship Id="rIdDr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>';
    put(rp, old ? old.replace('</Relationships>', rel + '</Relationships>') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rel + '</Relationships>');
    let sh = get(sheetPath); if (!/xmlns:r=/.test(sh)) sh = sh.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    put(sheetPath, sh.replace('</worksheet>', '<drawing r:id="rIdDr1"/></worksheet>'));
  }
  window.__xlsave = function (wb, name, charts) {
    // every sheet of every workbook carries the same two lines at the bottom: prepared-by and the active company
    try { const by = 'إعداد: أحمد المغازي ومحمد اللواتي', co = (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; (wb.SheetNames || []).forEach(n => { const ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return; const has = Object.keys(ws).some(k => k[0] !== '!' && ws[k] && typeof ws[k].v === 'string' && ws[k].v.indexOf('إعداد: أحمد المغازي') === 0); if (has) return; const add = [[], [by]]; if (co) add.push(['الشركة: ' + co]); XLSX.utils.sheet_add_aoa(ws, add, { origin: -1 }); }); } catch (e) { }
    let out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
    try { const z = XLSX.CFB.read(new Uint8Array(out), { type: 'array' }), i = z.FullPaths.findIndex(p => /docProps\/app\.xml$/.test(p)); if (i >= 0) { const f = z.FileIndex[i], s = new TextDecoder().decode(new Uint8Array(f.content)).replace(/<Application>[^<]*<\/Application>/, '<Application>Microsoft Excel</Application>').replace(/<AppVersion>[^<]*<\/AppVersion>/, '<AppVersion>16.0300</AppVersion>'); f.content = new TextEncoder().encode(s); f.size = f.content.length; if (charts && charts.length) { try { __xlcharts(z, 'xl/worksheets/sheet1.xml', charts); } catch (e2) { console.warn('charts skipped'); } } out = XLSX.CFB.write(z, { fileType: 'zip', type: 'array' }); } } catch (e) { }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 3000);
  };
})();

// ===== phone screens: a visible hint above any table wider than the screen =====
(function () {
  const view = document.getElementById('view'); if (!view) return; let timer = null, busy = false;
  function hints() {
    if (busy) return; busy = true;
    try {
      const small = window.innerWidth <= 700; const en = window.I18N && I18N.en && I18N.en();
      view.querySelectorAll('.scrollhint').forEach(h => { const t = h.nextElementSibling; if (!small || !t || t.scrollWidth <= t.clientWidth + 4) h.remove(); });
      if (!small) return;
      view.querySelectorAll('.tbl,.card,.rp,.fs,.vatbox').forEach(el => {
        if (!el.querySelector('table') || el.scrollWidth <= el.clientWidth + 4) return; const ox = getComputedStyle(el).overflowX; if (ox !== 'auto' && ox !== 'scroll') return;
        const p = el.previousElementSibling; if (p && p.classList.contains('scrollhint')) return;
        const d = document.createElement('div'); d.className = 'scrollhint'; d.dataset.noflt = '1'; d.textContent = en ? '↔ This table is wider than the screen: swipe sideways to see the other columns.' : '↔ الجدول أعرض من الشاشة: اسحب يمينًا ويسارًا عشان تشوف باقي الأعمدة.'; el.parentNode.insertBefore(d, el);
      });
    } finally { busy = false; }
  }
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(hints, 300); }).observe(view, { childList: true, subtree: true });
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(hints, 300); }); setTimeout(hints, 800);
})();
