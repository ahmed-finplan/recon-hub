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
    const c = document.getElementById('gclr'); if (c) c.onclick = () => { wipe(); loaded.length = 0; const ST2 = window.__ACCT; ST2.files = []; ST2.built = null; ST2.mq = null; window.__MERGE.ds = []; H().S.ds = []; H().S.recon = null; H().S.cur = 0; paint(); window.__render(); };
  }
  // ---- keep loaded files in THIS browser only (IndexedDB); nothing is uploaded anywhere
  const DBN = 'rh-files', idb = () => new Promise((ok, no) => { try { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  const keep = async f => { try { const db = await idb(), buf = await f.arrayBuffer(); await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'), q = os.getAll(); q.onsuccess = () => { (q.result || []).forEach(r => { if (r.name === f.name) os.delete(r.k); }); os.put({ k: f.name + '|' + f.size, name: f.name, type: f.type, buf, ts: Date.now() }); }; t.oncomplete = t.onerror = ok; }); db.close(); } catch (e) { } };
  const wipe = async () => { try { const db = await idb(); await new Promise(ok => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').clear(); t.oncomplete = t.onerror = ok; }); db.close(); } catch (e) { } };
  async function restore() { try { const db = await idb(); const all = await new Promise(ok => { const q = db.transaction('f').objectStore('f').getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]); }); db.close(); const bn = {}; all.forEach(r => { if (!bn[r.name] || (r.ts || 0) >= (bn[r.name].ts || 0)) bn[r.name] = r; }); all.length = 0; Object.keys(bn).forEach(k => all.push(bn[k])); if (all.length) { await intake(all.map(r => new File([r.buf], r.name, { type: r.type })), true); H().toast(T('استرجعت ' + all.length + ' ملف محفوظ في هذا المتصفح.', 'Restored ' + all.length + ' file(s) saved in this browser.')); } } catch (e) { } }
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
  window.__INTAKE = { intake, loaded };
  // every existing drop zone / file input in the app routes through the same store
  const route = (e, files) => { e.preventDefault(); e.stopImmediatePropagation(); intake([...files]); };
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('.drop,.dz'); if (z && z.id !== 'gdrop' && e.dataTransfer && e.dataTransfer.files.length) route(e, e.dataTransfer.files); }, true);
  document.addEventListener('change', e => { const t = e.target; if (t && t.type === 'file' && t.id !== 'gfi' && t.id !== 'ai-doc' && t.id !== 'ex-ph' && t.files && t.files.length) { route(e, t.files); t.value = ''; } }, true);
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
  window.__xlsave = function (wb, name) {
    let out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
    try { const z = XLSX.CFB.read(new Uint8Array(out), { type: 'array' }), i = z.FullPaths.findIndex(p => /docProps\/app\.xml$/.test(p)); if (i >= 0) { const f = z.FileIndex[i], s = new TextDecoder().decode(new Uint8Array(f.content)).replace(/<Application>[^<]*<\/Application>/, '<Application>Microsoft Excel</Application>').replace(/<AppVersion>[^<]*<\/AppVersion>/, '<AppVersion>16.0300</AppVersion>'); f.content = new TextEncoder().encode(s); f.size = f.content.length; out = XLSX.CFB.write(z, { fileType: 'zip', type: 'array' }); } } catch (e) { }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 3000);
  };
})();
