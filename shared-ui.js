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
    h += '<div class="hint">' + T('ملفاتك المحمّلة تُحفظ في هذا المتصفح فقط وتبقى بعد التحديث. الاستثناء: مزايا الذكاء الاصطناعي ودفترة وقيود ترسل البيانات إلى تلك الجهات عند استخدامها، وستُحذَّر قبل الإرسال.', 'Loaded files are saved in this browser only and survive refresh. Exception: AI, Daftra and Qoyod features send data to those providers when you use them, with a warning before sending.') + '</div></details>';
    const lr = (() => { try { return (JSON.parse(localStorage.getItem('rh-last-refresh-v1') || '{}'))[cid()] || null; } catch (e) { return null; } })();
    bar.innerHTML = '<div class="row"><button class="btn big" id="grefresh" style="background:#0b6e4f;color:#fff">🔄 ' + T('تحديث البيانات من دفترة', 'Refresh data from Daftra') + '</button> <button class="btn big" id="glink">🔗 ' + T('ربط بين الملفات (إلحاق / دمج)', 'Link files (append / merge)') + '</button><span class="hint">' + T('التحديث يسحب أحدث بيانات من دفترة دلوقتي ويستبدل المحمّلة كلها مرة واحدة، من غير مسح الإعدادات أو الروابط أو المفتاح. لو فشل السحب تفضل البيانات القديمة زي ما هي.', 'Refresh replaces the loaded entries with the new ones (no old copies). Or upload the corrected file with the same name and it replaces the old one.') + '</span></div>' + h;
    if (lr) bar.querySelector('.row').insertAdjacentHTML('beforeend', '<span class="hint">' + T('آخر تحديث: ', 'Last refresh: ') + H().esc(lr.at) + ' · ' + lr.files + ' ' + T('ملف', 'files') + ' · ' + lr.rows + ' ' + T('صف', 'rows') + '</span>');
    const gr = document.getElementById('grefresh'); if (gr) gr.onclick = async () => { if (!window.__REFRESH_DATA) { H().S.tab = 'conn'; window.__render(); window.scrollTo(0, 0); return; } gr.disabled = true; gr.textContent = '⏳ ' + T('جارٍ تحديث البيانات من دفترة...', 'Refreshing from Daftra...'); try { await window.__REFRESH_DATA(); } finally { paint(); } }; const d = bar.querySelector('details'); d.ontoggle = () => { open = d.open; };
    const dz = document.getElementById('gdrop'), fi = document.getElementById('gfi');
    const gc=document.getElementById('gclean'); if(gc) gc.onclick=async()=>{ if(!confirm(T('إعادة سحب نظيفة: هتسحب من دفترة وتستبدل كل ملفات الشركة المحمّلة (بما فيها المستوردة يدويًا) ببيانات السحب فقط. الإعدادات والروابط والمفتاح زي ما هي. لو فشل السحب تفضل القديمة. أكمل؟','Clean re-pull replaces ALL loaded files incl manual imports with the pull only. Continue?')))return; window.__RH_CLEAN_PULL=1; const gr2=document.getElementById('grefresh'); if(gr2)gr2.click(); }; const gl = document.getElementById('glink'); if (gl) gl.onclick = () => { H().S.tab = 'merge'; window.__render(); window.scrollTo(0, 0); };
    dz.onclick = () => fi.click(); fi.onchange = () => { intake([...fi.files]); fi.value = ''; };
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); intake([...e.dataTransfer.files]); };
    const c = document.getElementById('gclr'); if (c) c.onclick = async () => { const owner = cid(); unload(); const n = await wipe(owner); if (n < 0 && H().toast) H().toast(T('تعذّر مسح الملفات المحفوظة من IndexedDB؛ البيانات الظاهرة أُفرغت لكن المحفوظة قد تعود بعد التحديث.', 'Could not delete saved files from IndexedDB; the view is cleared but saved files may return after refresh.')); else if (H().toast) H().toast(T('تم مسح ' + n + ' ملف محفوظ لهذه الشركة من هذا المتصفح.', 'Deleted ' + n + ' saved file(s) for this company from this browser.')); };
  }
  // ---- keep loaded files in THIS browser only (IndexedDB); nothing is uploaded anywhere
  const cid = () => { try { const a = window.__RHCO && window.__RHCO.active(); return a ? a.id : ''; } catch (e) { return ''; } };
  // Company isolation: every async load/restore/pull is stamped with the
  // company + generation it started under. Switching bumps the generation,
  // so anything still in flight from the previous company is discarded
  // instead of landing in (or being saved under) the new company.
  let gen = 0, queue = Promise.resolve(), loadedOwner = null; // z65: owner stamp of files actually in memory — header derives from this
  function unload() { gen++; loadedOwner = null; try { localStorage.removeItem('rh_loaded_owner'); } catch (e) { } if (window.Acct && window.Acct.__clearCache) window.Acct.__clearCache(); if (window.__RH_TBL) window.__RH_TBL.clear(); if (window.__RHRESETPERIOD) window.__RHRESETPERIOD(); if (window.__CONNRESET) window.__CONNRESET(); loaded.length = 0;
    const ST2 = window.__ACCT; if (ST2) { ST2.files = []; ST2.built = null; ST2.mq = null; ST2.step = {}; ST2.co = { name: '', period: '', vat: '' };
      ST2.vat = { from: '', to: '', credit: 0, corr: 0, b7: null, b7v: null, b8: 0, b8v: 0, b9: 0, b9v: 0, b2: 0, b3: 0, b4: 0, b5: 0, b10: 0, b11: 0 };
      ST2.zk = { days: 365, saudi: 100, addBack: 0, prov: 0, otherAdd: 0, otherDed: 0, priorLoss: 0 };
      ST2.dep = {}; ST2.payman = {}; ST2.extra = {}; ST2.link = {}; ST2.unclass = {}; ST2.bank = ''; ST2.bud = null; ST2.budFor = null;
      ST2.ccSel = ''; ST2.ccSelF = ''; ST2.ccSrc = ''; ST2.pj = 0; ST2.bvaG = null; }
    if (window.__MERGE) { window.__MERGE.ds = []; window.__MERGE.res = null; }
    const S = H().S; S.ds = []; S.recon = null; S.cmp = null; S.undo = []; S.f = {}; S.skip = null; S.cur = 0; paint(); window.__render(); }
  const DBN = 'rh-files', idb = () => new Promise((ok, no) => { try { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  const keep = async (f, owner) => { try { const db = await idb(), buf = await f.arrayBuffer(); await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'), q = os.getAll(); q.onsuccess = () => { (q.result || []).forEach(r => { if (r.name === f.name && r.co === owner) os.delete(r.k); }); os.put({ k: owner + '|' + f.name + '|' + f.size, co: owner, name: f.name, type: f.type, buf, ts: Date.now() }); }; t.oncomplete = t.onerror = ok; }); db.close(); } catch (e) { } };
  // Delete ONLY the given company's saved files from IndexedDB (exact co match;
  // legacy unowned files only when owner is ''). Returns count, -1 on failure:
  // callers must not claim success on -1. Serialised on the intake queue so an
  // in-flight load cannot re-save files after the wipe.
  const wipeNow = async ownerArg => { const owner = ownerArg === undefined ? cid() : ownerArg; let n = 0;
    try { const db = await idb(); await new Promise((ok, no) => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'), q = os.getAll();
      q.onsuccess = () => { (q.result || []).forEach(r => { if (r.co === owner || (owner === '' && r.co === undefined)) { os.delete(r.k); n++; } }); };
      q.onerror = () => no(q.error); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); db.close(); return n; }
    catch (e) { return -1; } };
  const wipe = ownerArg => { const run = () => wipeNow(ownerArg); queue = queue.then(run, run); return queue; };
  async function restore() { const me = cid(), g = gen; try { const db = await idb(); const all0 = await new Promise(ok => { const q = db.transaction('f').objectStore('f').getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]); });
    if (g !== gen || me !== cid()) { db.close(); return; } // switched mid-restore: discard, the new switch restores its own
    // Legacy files saved before companies existed belong to NO company (''),
    // never to whichever company happens to be selected first.
    const leg = all0.filter(r => r.co === undefined); if (leg.length) await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'); leg.forEach(r => { os.delete(r.k); r.co = ''; r.k = '|' + r.name + '|' + r.size; os.put(r); }); t.oncomplete = t.onerror = ok; });
    if (g !== gen || me !== cid()) { db.close(); return; }
    const all = all0.filter(r => (r.co === undefined ? '' : r.co) === me); db.close(); const bn = {}; all.forEach(r => { const k = sourceKey(r.name) || r.name; if (!bn[k] || (r.ts || 0) >= (bn[k].ts || 0)) bn[k] = r; }); all.length = 0; Object.keys(bn).forEach(k => all.push(bn[k])); // newest source per dataset only
    if (all.length) { await intake(all.map(r => new File([r.buf], r.name, { type: r.type })), true); if (g === gen && me === cid()) H().toast(T('استرجعت ' + all.length + ' ملف محفوظ لهذه الشركة في هذا المتصفح.', 'Restored ' + all.length + ' saved file(s) for this company.')); } } catch (e) { } }
  // One dataset = one source. A fresh pull (odoo-journals.csv) REPLACES the
  // old manual export of the same dataset (Journal Item xlsx) and vice
  // versa; cumulative TB replaces cumulative TB, year TBs stay separate.
  const sourceKey = n => { const s = String(n || '').toLowerCase();
    const m = s.match(/^(?:odoo|daftra|qoyod|zoho|wafeq|crm|generic)-([a-z-]+?)(?:-(20\d\d))?(?:-computed)?\.csv$/);
    if (m) return m[1] + (m[2] ? '-' + m[2] : '');
    if (/journal[_ ]?item|account\.move\.line/.test(s)) return 'journals';
    if (/journal[_ ]?entry|account\.move(?!\.line)/.test(s)) return 'invoices';
    if (/account\.account|chart.of.accounts|دليل/.test(s)) return 'coa';
    if (/trial.balance|ميزان/.test(s)) { const y = s.match(/(20\d\d)/); return 'trial-balance' + (y ? '-' + y[1] : ''); }
    return ''; };
  const deleteSaved = async (names, owner) => { if (!names.length) return; try { const db = await idb(); await new Promise(ok => { const t = db.transaction('f', 'readwrite'), os = t.objectStore('f'), q = os.getAll(); q.onsuccess = () => { (q.result || []).forEach(r => { if (r.co === owner && names.includes(r.name)) os.delete(r.k); }); }; t.oncomplete = t.onerror = ok; }); db.close(); } catch (e) {} };
  function dropByName(n) {
    const S = H().S, M = window.__MERGE, ST = window.__ACCT;
    for (let i = loaded.length - 1; i >= 0; i--) if (loaded[i].name === n) loaded.splice(i, 1);
    if (S && S.ds) { S.ds = S.ds.filter(d => d.name !== n && d.name.indexOf(n + ' ▸ ') !== 0); S.cur = Math.min(S.cur || 0, Math.max(0, S.ds.length - 1)); S.recon = null; }
    if (M && M.ds) { M.ds = M.ds.filter(d => d.name !== n && d.name.indexOf(n + ' / ') !== 0); M.res = null; }
    if (ST) { ST.files = (ST.files || []).filter(x => x.name !== n); ST.built = null; ST.mq = null; }
  }
  async function intakeNow(files, restoring) {
    const owner = cid(), g = gen, stale = () => g !== gen || owner !== cid();
    if (stale()) { if (!restoring && files.length && H().toast) H().toast(T('اتلغى رفع الملف لأن الشركة اتبدلت أثناء الرفع؛ ارفعه تاني في الشركة الحالية.', 'Upload cancelled because the company switched mid-upload; upload again in the current company.')); return; } // company switched
    const batch = [], recs = [];
    for (const f of files) {
      if (restoring && loaded.some(x => x.name === f.name)) continue;
      if (!restoring) { dropByName(f.name); const sk = sourceKey(f.name);
        if (sk) { const old = loaded.filter(x => x.name !== f.name && sourceKey(x.name) === sk).map(x => x.name);
          old.forEach(dropByName); if (old.length) deleteSaved(old, owner); } } // fresh pull replaces old export of same dataset
      const rec = { name: f.name, size: f.size, state: 'ok' }; loaded.push(rec); batch.push(f); recs.push(rec);
    }
    if (!batch.length) { if (!restoring && H().toast) H().toast(T('ما وصلش أي ملف للأداة (0 ملف)؛ جرّب الاختيار تاني من شريط البيانات.', 'No file reached the tool (0 files); pick again from the data bar.')); return; }
    loadedOwner = owner; try { localStorage.setItem('rh_loaded_owner', owner); } catch (e) { }
    /* One batch through each store: accounting build + render run once for
       all files instead of once per file (restore of 30 files rebuilt the
       reports 30 times). Each store already isolates per-file errors. */
    try { await H().loadFiles(batch); } catch (e) { recs.forEach(r => r.state = 'err'); if (!stale()) H().toast(e.message); }
    if (stale()) { batch.forEach(f => dropByName(f.name)); return; }
    const nonPdf = batch.filter(f => !/\.pdf$/i.test(f.name));
    if (nonPdf.length) {
      try { await window.__acctAdd(nonPdf); } catch (e) { if (!stale()) H().toast(e.message); }
      if (stale()) { batch.forEach(f => dropByName(f.name)); return; }
      const mLen = window.__MERGE ? window.__MERGE.ds.length : 0;
      try { await window.__mergeAdd(nonPdf); }
      catch (e) { // merge store has no per-file guard: roll back partial adds, isolate the bad file
        if (window.__MERGE) window.__MERGE.ds.length = mLen;
        for (const f of nonPdf) { try { await window.__mergeAdd([f]); } catch (e2) { const r = recs[batch.indexOf(f)]; if (r) r.state = 'err'; if (!stale()) H().toast(f.name + ': ' + e2.message); } }
      }
    }
    if (stale()) { batch.forEach(f => dropByName(f.name)); return; } // loaded after the switch: remove again
    if (!restoring) await Promise.all(batch.map((f, i) => recs[i].state === 'ok' ? keep(f, owner) : null));
    if (!stale()) { paint(); window.__render(); }
  }
  // Serialised: a restore/intake/pull for one company can never interleave
  // with the next company's restore.
  function intake(files, restoring) { const run = () => intakeNow(files, restoring); queue = queue.then(run, run); return queue; }
  // Atomic dataset replacement for a refresh pull: the new batch was fully
  // collected first; only then are old program datasets (incl. ones absent
  // from the new pull, e.g. deleted in Daftra) dropped and the batch loaded.
  // Settings, manual links and keys live outside this store and are untouched.
  async function replaceNow(files, prefix, clean) { const owner = cid(), keepNames = new Set(files.map(f => f.name));
    // clean re-pull: drop EVERY loaded file of this company (manual imports
    // included) so other-company/imported data cannot mix with the pull.
    const old = loaded.filter(x => (clean || x.name.startsWith(prefix + '-')) && !keepNames.has(x.name)).map(x => x.name);
    old.forEach(dropByName); if (old.length) await deleteSaved(old, owner);
    await intakeNow(files); }
  const replaceProgram = (files, prefix, clean) => { const run = () => replaceNow(files, prefix, clean); queue = queue.then(run, run); return queue; };
  window.__INTAKE = { intake, replaceProgram, loaded, sourceKey, unload, restore: () => { const run = () => restore(); queue = queue.then(run, run); return queue; }, company: cid, owner: () => loaded.length ? loadedOwner : null, gen: () => gen, wipe, wipeCompany: id => wipe(id), clearSaved: wipe };
  // every existing drop zone / file input in the app routes through the same store
  const route = (e, files) => { e.preventDefault(); e.stopImmediatePropagation(); intake([...files]); };
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('.drop,.dz'); if (z && z.id !== 'gdrop' && e.dataTransfer && e.dataTransfer.files.length) route(e, e.dataTransfer.files); }, true);
  document.addEventListener('change', e => { const t = e.target; if (t && t.type === 'file' && t.id !== 'gfi' && t.id !== 'ai-doc' && t.id !== 'ex-ph' && t.id !== 'bva-up' && t.id !== 'att-up' && t.files && t.files.length) { route(e, t.files); t.value = ''; } }, true);
  const orig = window.__render; window.__render = function () { orig(); if (!document.getElementById('gdrop')) paint(); else { const ch = bar.querySelector('.chips'); } };
  paint(); setTimeout(restore, 0);
  const lb = document.getElementById('lang'); if (lb) lb.addEventListener('click', () => setTimeout(paint, 0));
})();

// ===== every table in every report: search box + Excel button =====
(function () {
  const H = () => window.__H; const view = document.getElementById('view'); if (!view) return; let busy = false, timer = null, n = 0;
  // Never enable for the review build. A separate synthetic fixture copy tests the future path.
  const VERIFIED_REPORT_TABLE_EXPORTS = true;
  const tableScope = t => t.closest('[data-report-export-scope]');
  const canExport = t => t.isConnected && (!t.closest('[data-review-export-hold]') || (VERIFIED_REPORT_TABLE_EXPORTS && !!tableScope(t)));
  const headerRows = t => t.tHead ? [...t.tHead.rows] : [...t.rows].filter(r=>r.cells.length && [...r.cells].every(c=>c.tagName==='TH'));
  const dataRows = t => { const headers=new Set(headerRows(t)); return [...t.rows].filter(r=>!headers.has(r)); };
  // Rows that belong in an export/PDF: every row matching the table search
  // (all pages of a paged table, not just the visible page), minus zero rows
  // the user chose to hide. Flag-based, no getComputedStyle layout thrash.
  const visibleRows = t => dataRows(t).filter(r => !r.hidden && !r.dataset.rhsearch && !r.dataset.rhzero);
  const stripTags = v => typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : v;
  // Full filtered data behind a paged tbl() table (app.js __RH_TBL), with the
  // same zero-row hiding the DOM tables get. null for ordinary tables.
  const pagedData = t => {
    const d = window.__RH_TBL && window.__RH_TBL.rowsFor(t); if (!d) return null;
    const showZero = window.__RHZERO && window.__RHZERO.show && window.__RHZERO.show();
    const rows = showZero ? d.rows.slice() : d.rows.filter(r => !(window.__RHZERO && window.__RHZERO.isZeroRow(r.map(v => typeof v === 'number' ? String(v) : stripTags(String(v == null ? '' : v))), d.headers)));
    if (d.totals) { const label = 'الإجمالي (' + d.totalCount + ' صف، كل الصفوف مش المعروضة بس)'; const pad = Math.max(d.headers.length - d.totals.length, 1); const tr = [label]; for (let i = 1; i < pad; i++) tr.push(''); rows.push(tr.concat(d.totals)); }
    return { headers: d.headers, rows };
  };
  const displayedText = c => {
    const copy=c.cloneNode(true);
    const selector='input[data-dref]:not([type=hidden]):not([type=password])';
    const fields=[...c.querySelectorAll(selector)];
    copy.querySelectorAll(selector).forEach((n,i)=>{const f=fields[i];n.replaceWith(document.createTextNode(f.value));});
    copy.querySelectorAll('details,script,style,[hidden],[role=dialog]').forEach(n=>n.remove());
    copy.querySelectorAll('br').forEach(br=>br.replaceWith('\n'));
    return copy.textContent.trim();
  };
  const tableHeading = t => {
    const ctx=t.closest('[data-report-section],.card'); if(!ctx) return '';
    const headings=[...ctx.querySelectorAll('h2,h3,h4')].filter(h=>!h.closest('table,details,[hidden]') && (h.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING));
    return headings.at(-1)?.textContent.trim() || '';
  };
  const tableContext = t => {
    const scope=tableScope(t), card=t.closest('.card'), en=!!window.I18N?.en?.();
    const context=card?.hasAttribute('data-table-accounting-context') ? view : card;
    const dates=scope?.dataset.reportExportScope || context?.querySelector('#coPeriod')?.value.trim();
    const company=scope?.dataset.reportExportCompany || context?.querySelector('#coName')?.value.trim();
    const search=t.previousElementSibling?.querySelector('input')?.value.trim();
    return [
      [scope?(en?'Report period: ':'فترة التقرير: '):(en?'Trial balance period (entered label, not a date filter): ':'فترة ميزان المراجعة (بيان مدخل، مش فلتر تاريخ): '),dates],
      [en?'Company: ':'الشركة: ',company],
      [en?'Table search: ':'بحث في الجدول: ',search]
    ].filter(([,value])=>value);
  };
  function tablePdf(t) {
    if (!canExport(t) || document.getElementById('rh-table-print')) return;
    const en=!!window.I18N?.en?.(), root=document.createElement('article');
    root.id='rh-table-print'; root.dir=en?'ltr':'rtl';
    const append=(tag,text,into=root)=>{const x=document.createElement(tag);x.textContent=text;into.append(x);return x;};
    append('h1',tableHeading(t) || (en?'Report table':'جدول التقرير'));
    for(const [label,value] of tableContext(t)){const p=append('p',label);const b=append('bdi',value,p); b.dir='auto';}
    const table=append('table',''); const heads=headerRows(t);
    const head=append('thead','',table), body=append('tbody','',table);
    const fill=(rows,into,tag)=>rows.forEach(r=>{const out=append('tr','',into);[...r.cells].forEach(c=>{const x=append(tag,displayedText(c),out);x.colSpan=c.colSpan;x.rowSpan=c.rowSpan;if (/^-?[\d,.]+%?$/.test(x.textContent)) {x.style.direction='ltr';x.style.textAlign=en?'left':'right';}});});
    const fillData=(rows,into,tag)=>rows.forEach(r=>{const out=append('tr','',into);r.forEach(v=>{const x=append(tag,typeof v==='number'?H().fmt(v):stripTags(String(v==null?'':v)),out);if (/^-?[\d,.]+%?$/.test(x.textContent)) {x.style.direction='ltr';x.style.textAlign=en?'left':'right';}});});
    fill(heads,head,'th');
    const pd=pagedData(t); // paged table: PDF gets ALL filtered rows, not the page
    if (pd) fillData(pd.rows,body,'td'); else fill(visibleRows(t),body,'td');
    const foot=append('p',(en?'Prepared: ':'تاريخ الإعداد: ')+new Date().toLocaleDateString(en?'en-GB':'ar-SA-u-ca-gregory')); foot.className='rh-print-foot';
    document.body.append(root); document.body.classList.add('rh-print-single-table');
    const cleanup=()=>{document.body.classList.remove('rh-print-single-table');root.remove();window.removeEventListener('afterprint',cleanup);};
    window.addEventListener('afterprint',cleanup,{once:true});
    requestAnimationFrame(()=>{if(!canExport(t)){cleanup();return;}try{window.print();}catch(e){cleanup();}});
  }
  // Generic paging for large tables NOT built by tbl() (other report files
  // emit thousands of <tr>): one page visible, search/export/print still see
  // every row. State per table; row search text cached once (the old search
  // read innerText of every row on every keystroke = forced layout each time).
  const tState = new WeakMap(), PAGE = 100;
  function applyView(t, st) {
    const rows = st.rows, q = st.q;
    let matched = 0; const matchIdx = [];
    for (let i = 0; i < rows.length; i++) { const ok = !q || st.texts[i].includes(q); if (ok) { matched++; matchIdx.push(i); } if (ok) delete rows[i].dataset.rhsearch; else rows[i].dataset.rhsearch = '1'; rows[i].classList.toggle('rh-hit', !!q && ok); }
    const pages = Math.max(1, Math.ceil(matched / PAGE));
    st.page = Math.min(Math.max(0, st.page), pages - 1);
    const inPage = new Set(st.all ? matchIdx : matchIdx.slice(st.page * PAGE, (st.page + 1) * PAGE));
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], show = inPage.has(i) && !r.dataset.rhzero;
      r.style.display = show ? '' : 'none';
      if (inPage.has(i)) delete r.dataset.rhpage; else if (!r.dataset.rhsearch) r.dataset.rhpage = '1'; else delete r.dataset.rhpage;
    }
    if (st.pager) {
      const info = st.pager.querySelector('[data-rh-pginfo]');
      if (info) info.textContent = st.all ? ('كل الصفوف: ' + matched + ' من ' + rows.length)
        : ('صفحة ' + (st.page + 1) + ' من ' + pages + ' — صفوف ' + (matched ? st.page * PAGE + 1 : 0) + '–' + Math.min(matched, (st.page + 1) * PAGE) + ' من ' + matched + (q ? ' (مطابقة للبحث، من أصل ' + rows.length + ')' : ''));
      st.pager.querySelectorAll('[data-rh-pg]').forEach(b => { b.disabled = b.dataset.rhPg === 'prev' ? st.page <= 0 : b.dataset.rhPg === 'next' ? st.page >= pages - 1 : false; if (b.dataset.rhPg === 'all') b.textContent = st.all ? 'تصفح بالصفحات' : 'عرض الكل (' + matched + ')'; });
    }
    return matched;
  }
  function enhance() {
    if (busy) return; busy = true;
    try {
      view.querySelectorAll('table').forEach(t => {
        if (t.dataset.flt || t.closest('[data-noflt]')) return; const rows = dataRows(t); if (rows.length < 3 && !tableScope(t)) return; t.dataset.flt = '1';
        const exportHold = !canExport(t), addPdf = !exportHold;
        const bar = document.createElement('div'); bar.className = 'row tbar'; bar.dataset.noflt = '1'; const id = 'tf' + (++n);
        bar.innerHTML = '<input id="' + id + '" placeholder="' + (window.I18N && I18N.en() ? '🔍 Search this table (name, number...)' : '🔍 بحث في هذا الجدول (اسم، رقم...)') + '" style="min-width:200px;flex:1">' + (exportHold ? '' : '<button class="btn sm" type="button" data-table-excel>⬇ Excel</button>') + (addPdf ? '<button class="btn sm" type="button" data-table-pdf>' + (window.I18N?.en?.() ? 'Table PDF' : 'PDF للجدول') + '</button>' : '') + '<span class="hint"></span>';
        t.parentNode.insertBefore(bar, t);
        const inp = bar.querySelector('input'), cnt = bar.querySelector('span');
        const isTblPaged = !!(window.__RH_TBL && window.__RH_TBL.isPaged(t));
        const st = { rows: rows.filter(r => !(r.closest && r.closest('tfoot'))), texts: null, q: '', page: 0, all: false, pager: null };
        tState.set(t, st);
        if (!isTblPaged && st.rows.length > PAGE && !t.hasAttribute('data-nopage')) {
          const pager = document.createElement('div'); pager.className = 'hint rh-pager noprint'; pager.dataset.noflt = '1';
          pager.innerHTML = '<button class="btn sm" type="button" data-rh-pg="prev">السابق</button> <span data-rh-pginfo></span> <button class="btn sm" type="button" data-rh-pg="next">التالي</button> <button class="btn sm" type="button" data-rh-pg="all">عرض الكل</button>';
          t.parentNode.insertBefore(pager, t.nextSibling); st.pager = pager;
          pager.querySelectorAll('[data-rh-pg]').forEach(b => b.onclick = () => { if (b.dataset.rhPg === 'prev') st.page--; else if (b.dataset.rhPg === 'next') st.page++; else st.all = !st.all; applyView(t, st); });
          st.texts = st.rows.map(r => r.textContent.toLowerCase());
          applyView(t, st);
        }
        const run = () => {
          const q = inp.value.trim().toLowerCase();
          if (isTblPaged) { const r = window.__RH_TBL.search(t, q); cnt.textContent = q && r ? r.matched + ' / ' + r.total : ''; return; }
          if (!st.texts) st.texts = st.rows.map(r => r.textContent.toLowerCase());
          st.q = q; st.page = 0;
          const matched = applyView(t, st);
          cnt.textContent = q ? matched + ' / ' + st.rows.length : '';
        };
        let _dt; inp.oninput = () => { clearTimeout(_dt); _dt = setTimeout(run, 180); };
        const pdfButton = bar.querySelector('[data-table-pdf]'); if(pdfButton) pdfButton.onclick=()=>tablePdf(t);
        const exportButton = bar.querySelector('[data-table-excel]');
        if (exportButton) exportButton.onclick = () => { if (!canExport(t)) return; const head = headerRows(t).flatMap(r=>[...r.cells].map(displayedText)); const pd = pagedData(t); const body = pd ? pd.rows.map(r => r.map(v => typeof v === 'number' ? v : stripTags(String(v == null ? '' : v)))) : visibleRows(t).map(r => [...r.children].map(c => { const s = displayedText(c), x = s.replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(x) && !/^-?0\d/.test(x) ? parseFloat(x) : s; })); const ctx = tableContext(t); const nm = (tableHeading(t) || 'تقرير').replace(/[\\/:*?\[\]]/g, ' ').slice(0, 28); const sheets=[[nm || 'تقرير', [head].concat(body), head.map(() => 18)]]; if(ctx.length) { const title=window.I18N?.en?.()?'Export details':'تفاصيل التصدير'; sheets.push([nm===title ? title+' 2' : title,[[tableHeading(t)||nm],...ctx.map(([label,value])=>[label,value])],[54,46]]); } H().download(sheets, nm.trim() + '.xlsx'); };
      });
    } finally { busy = false; }
  }
  // Only react when a table/row actually arrived, not on every DOM mutation.
  const hasTable = nodes => { for (const nd of nodes) { if (nd.nodeType !== 1) continue; if (nd.tagName === 'TABLE' || nd.tagName === 'TR' || nd.tagName === 'TBODY' || (nd.querySelector && nd.querySelector('table'))) return true; } return false; };
  new MutationObserver(muts => { if (!muts.some(m => hasTable(m.addedNodes))) return; clearTimeout(timer); timer = setTimeout(enhance, 100); }).observe(view, { childList: true, subtree: true });
  // Printing a generically-paged table shows every matching row.
  window.addEventListener('beforeprint', () => view.querySelectorAll('table').forEach(t => { const st = tState.get(t); if (st && st.pager && !st.all) { st._printAll = true; st.all = true; applyView(t, st); } }));
  window.addEventListener('afterprint', () => view.querySelectorAll('table').forEach(t => { const st = tState.get(t); if (st && st._printAll) { st._printAll = false; st.all = false; applyView(t, st); } }));
  setTimeout(enhance, 500);
  (function () { let t0 = null; window.addEventListener('beforeprint', () => { t0 = document.title; const pt=document.getElementById('page-title'); document.title = (pt && pt.textContent.trim()) || 'تقرير';
    if (!document.body.classList.contains('printing') && !document.getElementById('rh-print-dochead')) { const co=document.getElementById('coName')?.value.trim(), per=document.getElementById('coPeriod')?.value.trim(), vat=document.getElementById('coVat')?.value.trim();
      const head=document.createElement('div'); head.id='rh-print-dochead'; head.dir=document.documentElement.dir||'rtl';
      const h=document.createElement('h1'); h.textContent=(pt && pt.textContent.trim())||'تقرير'; head.append(h);
      const meta=[co&&('المنشأة: '+co),per&&('الفترة: '+per),vat&&('الرقم الضريبي: '+vat),'تاريخ الإعداد: '+new Date().toLocaleDateString('ar-SA-u-ca-gregory'),'العملة: الريال السعودي'].filter(Boolean);
      const p=document.createElement('p'); p.textContent=meta.join('  ·  '); head.append(p); document.body.prepend(head); } });
    window.addEventListener('afterprint', () => { if (t0 !== null) document.title = t0; t0 = null; document.getElementById('rh-print-dochead')?.remove(); }); })();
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
  function workbookPrintLayout(z, wb) {
    const dec=new TextDecoder(), enc=new TextEncoder(), parser=new DOMParser(), serializer=new XMLSerializer();
    const read = name => {const i=z.FullPaths.findIndex(p=>p.replace(/^Root Entry\//,'')===name);if(i<0)throw Error('Missing workbook part'); return [z.FileIndex[i],parser.parseFromString(dec.decode(new Uint8Array(z.FileIndex[i].content)),'application/xml')];};
    const save = (f,doc)=>{f.content=enc.encode(serializer.serializeToString(doc)); f.size=f.content.length;};
    const make=(doc,tag,attrs={})=>{const e=doc.createElementNS(doc.documentElement.namespaceURI,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));return e;};
    const child=(root,tag)=>[...root.children].find(e=>e.localName===tag);
    const [styles,sd]=read('xl/styles.xml'), sx=child(sd.documentElement,'cellXfs'), styleCache=new Map();
    const bold=child(sd.documentElement,'fonts'), boldId=bold.children.length, font=bold.firstElementChild.cloneNode(true);font.prepend(make(sd,'b'));bold.append(font);bold.setAttribute('count',bold.children.length);
    const borders=child(sd.documentElement,'borders'), borderId=borders.children.length, divider=make(sd,'border');
    for(const side of ['left','right','top','bottom','diagonal']){const e=make(sd,side,side==='left'||side==='right'?{style:'hair'}:{});if(e.hasAttribute('style'))e.append(make(sd,'color',{rgb:'FFD5DCE5'}));divider.append(e);}borders.append(divider);borders.setAttribute('count',borders.children.length);
    const xf=(id,kind,grid=false)=>{const key=id+':'+kind+':'+grid;if(!styleCache.has(key)){const base=sx.children[id].cloneNode(true);base.setAttribute('applyAlignment',1);if(kind==='bold'){base.setAttribute('fontId',boldId);base.setAttribute('applyFont',1);}if(grid){base.setAttribute('borderId',borderId);base.setAttribute('applyBorder',1);}const prior=child(base,'alignment');if(prior)prior.remove();base.prepend(make(sd,'alignment',{wrapText:kind==='grid'?0:1,vertical:'center',...(grid?{horizontal:'center'}:{})}));styleCache.set(key,sx.children.length);sx.append(base);}return styleCache.get(key);};
    const [workbook,wd]=read('xl/workbook.xml'), wr=wd.documentElement;
    let names=child(wr,'definedNames'); if(!names){names=make(wd,'definedNames');const after=child(wr,'sheets');after.after(names);}
    const design={IncomeStatement:[2,'C'],BalanceSheet:[2,'B'],Projects:[1,'G'],Partners:[1,'G'],Custodies:[1,'G'],Data:[1,'L'],PartnersSummary:[6,'K'],CashMovements:[6,'G'],ResultSources:[4,'E'],UnconfirmedClosing:[4,'D']};
    const captions={CashMovements:[1,3,4],ResultSources:[1],UnconfirmedClosing:[1,2],ReviewNotes:[1,2,3,4,5,6],PartnersSummary:[5]};
    const wrapColumns={PartnersSummary:{A:21,K:23},Data:{D:33,E:39,F:25},Projects:{A:33}};
    wb.SheetNames.forEach((name,i)=>{
      const [f,doc]=read('xl/worksheets/sheet'+(i+1)+'.xml'), root=doc.documentElement;
      let pr=child(root,'sheetPr');if(!pr){pr=make(doc,'sheetPr');root.prepend(pr);}const setup=child(pr,'pageSetUpPr')||pr.appendChild(make(doc,'pageSetUpPr'));setup.setAttribute('fitToPage',1);
      const margins=child(root,'pageMargins'); if(margins)margins.remove();const prev=child(root,'pageSetup');if(prev)prev.remove();
      const before=[...root.children].find(e=>['headerFooter','rowBreaks','colBreaks','customProperties','cellWatches','ignoredErrors','smartTags','drawing','legacyDrawing','legacyDrawingHF','picture','oleObjects','controls','webPublishItems','tableParts','extLst'].includes(e.localName));
      root.insertBefore(make(doc,'pageMargins',{left:.28,right:.28,top:.35,bottom:.35,header:.15,footer:.15}),before||null);
      root.insertBefore(make(doc,'pageSetup',{paperSize:8,orientation:'landscape',fitToWidth:1,fitToHeight:0}),before||null);
      const [head,last]=design[name]||[0,'A'];
      if(head){const def=make(wd,'definedName',{name:'_xlnm.Print_Titles',localSheetId:i});def.textContent="'"+name+"'!$"+head+':$'+head;names.append(def);}
      const rows=child(root,'sheetData');let merged;
      for(const r of rows.children){const n=Number(r.getAttribute('r')), title=(captions[name]||[]).includes(n), header=n===head;
        const value=wb.Sheets[name]['A'+n]?.v;const total=/^(?:الإجمالي|Total)$/.test(String(value||''));
        const wrap=wrapColumns[name], candidates=wrap&&n>head?[...r.children].filter(c=>{const ref=c.getAttribute('r');return wrap[ref.replace(/\d+$/,'')]&&typeof wb.Sheets[name][ref]?.v==='string';}):[];
        const grid=['Data','PartnersSummary','ResultSources'].includes(name)&&n>=head&&r.children.length>1;
        if(!title&&!header&&!total&&!candidates.length&&!grid)continue;
        const count=candidates.map(c=>{const ref=c.getAttribute('r'), chars=wrap[ref.replace(/\d+$/,'')];return String(wb.Sheets[name][ref].v).split('\n').reduce((a,l)=>a+Math.max(1,Math.ceil(l.length/(chars*.66))),0);});
        const height=title?35:header?49:total?25:Math.min(390,Math.max(18,Math.max(0,...count)*17+4));r.setAttribute('ht',height);r.setAttribute('customHeight',1);
        if(title&&last!=='A'&&r.children.length===1){if(!merged){merged=child(root,'mergeCells');if(!merged){merged=make(doc,'mergeCells');const ref=child(root,'autoFilter')||rows;ref.after(merged);}}merged.append(make(doc,'mergeCell',{ref:'A'+n+':'+last+n}));}
        for(const c of (title||header||total||grid?r.children:candidates)){c.setAttribute('s',xf(Number(c.getAttribute('s')||0),header||total?'bold':title||candidates.includes(c)?'wrap':'grid',grid));}
      }
      if(merged)merged.setAttribute('count',merged.children.length);
      save(f,doc);
    });
    sx.setAttribute('count',sx.children.length);save(styles,sd); save(workbook,wd);
  }
  window.__xlsave = function (wb, name, charts, options) {
    // every sheet of every workbook carries the same two lines at the bottom: prepared-by and the active company
    try { const by = 'إعداد: أحمد المغازي ومحمد اللواتي', co = (window.__RHCO && window.__RHCO.name && window.__RHCO.name()) || ''; (wb.SheetNames || []).forEach(n => { const ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return; const has = Object.keys(ws).some(k => k[0] !== '!' && ws[k] && typeof ws[k].v === 'string' && ws[k].v.indexOf('إعداد: أحمد المغازي') === 0); if (has) return; const add = [[], [by]]; if (co) add.push(['الشركة: ' + co]); XLSX.utils.sheet_add_aoa(ws, add, { origin: -1 }); }); } catch (e) { }
    let out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
    try { const z = XLSX.CFB.read(new Uint8Array(out), { type: 'array' }), i = z.FullPaths.findIndex(p => /docProps\/app\.xml$/.test(p)); if (i >= 0) { const f = z.FileIndex[i], s = new TextDecoder().decode(new Uint8Array(f.content)).replace(/<Application>[^<]*<\/Application>/, '<Application>Microsoft Excel</Application>').replace(/<AppVersion>[^<]*<\/AppVersion>/, '<AppVersion>16.0300</AppVersion>'); f.content = new TextEncoder().encode(s); f.size = f.content.length; if (options?.fitPrintWidth) workbookPrintLayout(z, wb); if (charts && charts.length) { try { __xlcharts(z, 'xl/worksheets/sheet1.xml', charts); } catch (e2) { console.warn('charts skipped'); } } out = XLSX.CFB.write(z, { fileType: 'zip', type: 'array' }); } } catch (e) { }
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
      if (!small) { view.querySelectorAll('.scrollhint').forEach(h => h.remove()); return; }
      view.querySelectorAll('.scrollhint').forEach(h => { const t = h.nextElementSibling; if (!t || t.scrollWidth <= t.clientWidth + 4) h.remove(); });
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

/* rh-date-guard: typing a year in a native date input must not commit a partial year (0002) and re-render/steal focus.
   Incomplete or out-of-range dates are held at capture phase; only complete 2000-2100 dates reach handlers. */
(function(){const ok=v=>{if(!v)return true;const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);if(!m)return false;const y=+m[1];return y>=2000&&y<=2100;};
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{const t=e.target;if(t&&t.type==='date'&&!ok(t.value)){t.setAttribute('aria-invalid','true');e.stopImmediatePropagation();}else if(t&&t.type==='date'){t.removeAttribute('aria-invalid');}},true));})();

/* rh-pw-toggle: show/hide for API-key (password) inputs */
(function(){const add=()=>document.querySelectorAll('input[type=password]:not([data-rhpw])').forEach(i=>{i.dataset.rhpw='1';const b=document.createElement('button');b.type='button';b.textContent='👁';b.title='إظهار/إخفاء المفتاح';b.style.cssText='margin-inline-start:4px;padding:2px 8px;cursor:pointer';b.onclick=()=>{i.type=i.type==='password'?'text':'password';};i.insertAdjacentElement('afterend',b);});
let _t=null;const kick=()=>{clearTimeout(_t);_t=setTimeout(add,30);};try{new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('input[type=password]')||n.querySelector?.('input[type=password]')))))kick();}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){} setTimeout(add,300);})();

/* rh-combobox: ONE unified field for every long dropdown — click or type and the
   matching list appears immediately below the input (no separate search box +
   select side by side). Arabic tolerant (diacritics, ة/ه, ي/ى, إ/ا), keyboard
   arrows + Enter + Escape, clear ✕. The native select stays hidden as the value
   holder so existing change handlers keep working unchanged. */
(function(){const norm=s=>String(s||'').toLowerCase().replace(/[\u064b-\u0652\u0640]/g,'').replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim();
window.__RHNORM=norm;
const enhance=()=>document.querySelectorAll('select:not([data-rhsearch]):not([data-nosearch])').forEach(sel=>{
 if(sel.options.length<4&&!sel.hasAttribute('data-searchable')){sel.dataset.rhsearch='skip';return;}
 sel.dataset.rhsearch='1';
 const wrap=document.createElement('span');wrap.className='rh-combo';
 const inp=document.createElement('input');inp.type='text';inp.className='rh-combo-inp';inp.placeholder='🔍 اختر أو اكتب للبحث…';inp.setAttribute('aria-label','اختر أو اكتب للبحث');inp.autocomplete='off';
 const clr=document.createElement('button');clr.type='button';clr.className='rh-combo-clr';clr.textContent='✕';clr.title='مسح الاختيار';
 const list=document.createElement('div');list.className='rh-combo-list';list.style.display='none';
 sel.parentNode.insertBefore(wrap,sel);wrap.appendChild(inp);wrap.appendChild(clr);wrap.appendChild(list);wrap.appendChild(sel);
 sel.style.display='none';sel.setAttribute('aria-hidden','true');sel.tabIndex=-1;
 let hi=-1,shown=[];
 const selText=()=>{const o=sel.options[sel.selectedIndex];return o&&o.value?o.textContent.trim():'';};
 const sync=()=>{inp.value=selText();};
 const close=()=>{list.style.display='none';hi=-1;};
 const pick=o=>{sel.value=o.value;sync();close();sel.dispatchEvent(new Event('change',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));};
 const render=()=>{const q=norm(inp.value===selText()?'':inp.value);
  shown=Array.from(sel.options).filter(o=>o.value&&(!q||norm(o.textContent+' '+o.value).indexOf(q)>=0));
  list.innerHTML=shown.length?shown.slice(0,200).map((o,i)=>'<div class="rh-combo-opt'+(i===hi?' hi':'')+'" data-i="'+i+'">'+o.textContent.replace(/</g,'&lt;')+'</div>').join(''):'<div class="rh-combo-opt none">لا توجد نتائج مطابقة</div>';
  list.style.display='block';
  list.querySelectorAll('.rh-combo-opt[data-i]').forEach(el=>{el.onmousedown=e=>{e.preventDefault();pick(shown[+el.dataset.i]);};});};
 inp.addEventListener('focus',()=>{inp.select();render();});
 inp.addEventListener('click',render);
 inp.addEventListener('input',()=>{hi=-1;render();});
 inp.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.style.display==='none')render();hi=Math.max(0,Math.min(shown.length-1,hi+(e.key==='ArrowDown'?1:-1)));render();const el=list.querySelector('.rh-combo-opt.hi');if(el)el.scrollIntoView({block:'nearest'});}
  else if(e.key==='Enter'){if(hi>=0&&shown[hi]){e.preventDefault();pick(shown[hi]);}else if(shown.length===1){e.preventDefault();pick(shown[0]);}}
  else if(e.key==='Escape'){close();sync();}});
 inp.addEventListener('blur',()=>setTimeout(()=>{close();sync();},150));
 clr.onclick=()=>{sel.selectedIndex=0;inp.value='';close();sel.dispatchEvent(new Event('change',{bubbles:true}));inp.focus();render();};
 sel.addEventListener('change',()=>{if(document.activeElement!==inp)sync();});
 sync();});
let _t=null;const kick=()=>{clearTimeout(_t);_t=setTimeout(enhance,30);};try{new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.tagName==='SELECT'||n.querySelector?.('select')))))kick();}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){} setTimeout(enhance,300);})();

/* rh-zero-hide: Ahmed — أي حساب في صفر مش يظهر في التقرير.
   Zero-balance/zero-amount account rows hidden by default in ALL report tables;
   toggle «إظهار الحسابات الصفرية» (off by default, remembered) reveals them.
   Totals/closing rows always kept for reconciliation; totals themselves unchanged
   (computed before display). Hidden count shown on the toggle. */
(function(){
 const parseNum=s=>{s=String(s==null?'':s).trim().replace(/,/g,'').replace(/%$/,'');let neg=false;
   if(/^\(.*\)$/.test(s)){neg=true;s=s.slice(1,-1);} if(/^-/.test(s)){neg=true;s=s.slice(1);} if(/-$/.test(s)){neg=true;s=s.slice(0,-1);}
   if(!/^\d+(\.\d+)?$/.test(s))return null; const v=parseFloat(s); return neg?-v:v;};
 const CODEHDR=/كود|code|رقم القيد|رقم المستند|العدد|عدد|^\s*#\s*$|\bid\b|سطر/i;
 const KEEP=/إجمالي|ختامي|total|closing/i;
 function isZeroRow(texts,headers){
   const label=texts.join(' ');
   if(KEEP.test(label))return false;
   let nums=0;
   for(let j=0;j<texts.length;j++){
     if(headers&&headers[j]&&CODEHDR.test(headers[j]))continue;
     const v=parseNum(texts[j]); if(v===null)continue;
     nums++; if(Math.abs(v)>=0.005)return false;
   }
   return nums>0;
 }
 let show=false; try{show=localStorage.getItem('rh-show-zero')==='1';}catch(e){}
 let hiddenCount=0, applying=false;
 const verdict=new WeakMap(); // row -> isZero (row text is static after render)
 function apply(force){
   if(applying)return; applying=true;
   try{
     hiddenCount=0;
     const view=document.getElementById('view'); if(!view)return;
     view.querySelectorAll('table:not([data-nozero])').forEach(t=>{
       let headers=null, headSet=null;
       [...t.rows].forEach(r=>{
         if(r.cells.length&&[...r.cells].every(c=>c.tagName==='TH'))return;
         let zero=verdict.get(r);
         if(zero===undefined){
           if(r.querySelector('input,select,textarea')){verdict.set(r,false);return;}
           if(!headers){const headRows=t.tHead?[...t.tHead.rows]:[];headers=headRows.length?[...headRows[headRows.length-1].cells].map(c=>c.textContent.trim()):[];}
           zero=isZeroRow([...r.cells].map(c=>c.textContent),headers);
           verdict.set(r,zero);
         }
         if(zero&&!show){r.dataset.rhzero='1';r.style.display='none';hiddenCount++;}
         else if(r.dataset.rhzero){delete r.dataset.rhzero;if(r.style.display==='none'&&!r.dataset.rhpage&&!r.dataset.rhsearch)r.style.display='';}
       });
     });
     const lbl=document.getElementById('rh-zero-lbl');
     if(lbl)lbl.textContent=(window.I18N&&I18N.en&&I18N.en()?'Show zero accounts':'إظهار الحسابات الصفرية')+(hiddenCount?' (مخفي '+hiddenCount+')':'');
     const cb=document.getElementById('rh-zero-cb'); if(cb)cb.checked=show;
   }finally{applying=false;}
 }
 function ensureToggle(){
   if(document.getElementById('rh-zero-wrap'))return;
   const header=document.querySelector('header'); if(!header)return;
   const wrap=document.createElement('label'); wrap.id='rh-zero-wrap';
   wrap.style.cssText='display:inline-flex;gap:5px;align-items:center;font-size:13px;margin-inline-start:10px;cursor:pointer;color:#fff';
   wrap.innerHTML='<input type="checkbox" id="rh-zero-cb"> <span id="rh-zero-lbl">إظهار الحسابات الصفرية</span>';
   header.appendChild(wrap);
   wrap.querySelector('input').onchange=e=>{show=e.target.checked;try{localStorage.setItem('rh-show-zero',show?'1':'0');}catch(x){}apply(true);};
 }
 window.__RHZERO={isZeroRow,parseNum,apply:()=>{ensureToggle();apply();},hidden:()=>hiddenCount,show:()=>show,setShow:v=>{show=!!v;apply(true);}};
 let timer=null;
 const kick=()=>{clearTimeout(timer);timer=setTimeout(()=>{ensureToggle();apply();},120);};
 const hasTable=nodes=>{for(const nd of nodes){if(nd.nodeType!==1)continue;if(nd.tagName==='TABLE'||nd.tagName==='TR'||nd.tagName==='TBODY'||(nd.querySelector&&nd.querySelector('table')))return true;}return false;};
 try{new MutationObserver(muts=>{if(muts.some(m=>hasTable(m.addedNodes)))kick();}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}
 setTimeout(()=>{ensureToggle();apply();},400);
})();
