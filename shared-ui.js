/* shared-ui.js - one data store for every tab: global upload bar, file status, routes each file to all tabs */
(function () {
  'use strict';
  const H = () => window.__H, en = () => !!(window.I18N && I18N.en && I18N.en()); const T = (a, e) => en() ? e : a;
  const loaded = []; // {name, size, state}
  const bar = document.createElement('div'); bar.id = 'databar'; const main = document.getElementById('view'); main.parentNode.insertBefore(bar, main);
  let open = true;
  const kindName = n => { const A = window.Acct, ST = window.__ACCT; const f = ST && ST.files.find(x => x.name === n); return f && f.kind ? (A.KIND_AR[f.kind] || f.kind) : ''; };
  function paint() {
    const ST = window.__ACCT, M = window.__MERGE, S = H().S;
    const nds = S && S.ds ? S.ds.length : 0;
    let h = '<details' + (open ? ' open' : '') + '><summary><b>' + T('البيانات المحمّلة', 'Loaded data') + '</b> · ' + loaded.length + ' ' + T('ملف', 'files') + '</summary>';
    h += '<div class="dz" id="gdrop">' + T('اسحب كل ملفاتك هنا (CSV / Excel / PDF) أو اضغط للاختيار. تظهر في كل التبويبات تلقائيًا.', 'Drop all your files here (CSV / Excel / PDF) or click. They appear in every tab automatically.') + '</div><input type="file" id="gfi" multiple accept=".csv,.txt,.xls,.xlsx,.xlsm,.pdf" hidden>';
    if (loaded.length) h += '<div class="chips">' + loaded.map((f, i) => '<span class="chip">' + (f.state === 'err' ? '⚠ ' : '✓ ') + H().esc(f.name) + (kindName(f.name) ? ' · ' + H().esc(kindName(f.name)) : '') + '</span>').join('') + ' <button class="btn sm" id="gclr">' + T('مسح الكل', 'Clear all') + '</button></div>';
    else h += '<div class="hint">' + T('لا توجد ملفات بعد. كل التبويبات تقرأ من هنا.', 'No files yet. Every tab reads from here.') + '</div>';
    h += '</details>';
    bar.innerHTML = '<div class="row"><button class="btn big" id="glink">🔗 ' + T('ربط بين الملفات (إلحاق / دمج)', 'Link files (append / merge)') + '</button></div>' + h; const d = bar.querySelector('details'); d.ontoggle = () => { open = d.open; };
    const dz = document.getElementById('gdrop'), fi = document.getElementById('gfi');
    const gl = document.getElementById('glink'); if (gl) gl.onclick = () => { H().S.tab = 'merge'; window.__render(); window.scrollTo(0, 0); };
    dz.onclick = () => fi.click(); fi.onchange = () => { intake([...fi.files]); fi.value = ''; };
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); intake([...e.dataTransfer.files]); };
    const c = document.getElementById('gclr'); if (c) c.onclick = () => { loaded.length = 0; const ST2 = window.__ACCT; ST2.files = []; ST2.built = null; ST2.mq = null; window.__MERGE.ds = []; H().S.ds = []; H().S.recon = null; H().S.cur = 0; paint(); window.__render(); };
  }
  async function intake(files) {
    for (const f of files) {
      if (loaded.some(x => x.name === f.name && x.size === f.size)) continue;
      const rec = { name: f.name, size: f.size, state: 'ok' }; loaded.push(rec);
      try {
        const isPdf = /\.pdf$/i.test(f.name);
        await H().loadFiles([f]);                      // bank/ledger/compare store
        if (!isPdf) { await window.__acctAdd([f]); await window.__mergeAdd([f]); } // accounting store, merge store
      } catch (e) { rec.state = 'err'; H().toast(f.name + ': ' + e.message); }
    }
    paint(); window.__render();
  }
  window.__INTAKE = { intake, loaded };
  // every existing drop zone / file input in the app routes through the same store
  const route = (e, files) => { e.preventDefault(); e.stopImmediatePropagation(); intake([...files]); };
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('.drop,.dz'); if (z && z.id !== 'gdrop' && e.dataTransfer && e.dataTransfer.files.length) route(e, e.dataTransfer.files); }, true);
  document.addEventListener('change', e => { const t = e.target; if (t && t.type === 'file' && t.id !== 'gfi' && t.files && t.files.length) { route(e, t.files); t.value = ''; } }, true);
  const orig = window.__render; window.__render = function () { orig(); if (!document.getElementById('gdrop')) paint(); else { const ch = bar.querySelector('.chips'); } };
  paint();
  const lb = document.getElementById('lang'); if (lb) lb.addEventListener('click', () => setTimeout(paint, 0));
})();
