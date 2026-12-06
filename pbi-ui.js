/* pbi-ui.js - Power BI route 3: ZIP of clean CSV tables (UTF-8) + a ready Power Query M snippet. Nothing leaves the browser. */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const ST = { folder: 'C:\\PowerBI\\ReconHub' };
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // stored (no compression) zip with UTF-8 names
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0; const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    files.forEach(f => { const nm = enc.encode(f.name), data = f.data, c = crc(data); const lh = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0, 0, ...u32(c), ...u32(data.length), ...u32(data.length), ...u16(nm.length), 0, 0]); parts.push(lh, nm, data);
      cd.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 0, 0, ...u32(c), ...u32(data.length), ...u32(data.length), ...u16(nm.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), nm); off += lh.length + nm.length + data.length; });
    const cdLen = cd.reduce((a, b) => a + b.length, 0); parts.push(...cd, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cdLen), ...u32(off), 0, 0])); return new Blob(parts, { type: 'application/zip' });
  }
  const csv = aoa => '\ufeff' + aoa.map(r => r.map(v => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const safe = n => n.replace(/[\\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_');
  function tables() {
    const T0 = []; const B = window.__ACCT && window.__ACCT.built;
    if (B && window.__acctSheets) { try { window.__acctSheets().forEach(s => { const aoa = s[1]; if (aoa && aoa.length > 1) T0.push([s[0], aoa]); }); } catch (e) { } }
    const S = H().S; (S.ds || []).forEach(d => { if (d.rows && d.rows.length) T0.push(['raw_' + d.name, [d.headers].concat(d.rows)]); });
    return T0;
  }
  const mSnippet = f => 'let\n    Folder = "' + f.replace(/\\/g, '\\\\') + '",\n    Files = Folder.Files(Folder),\n    CsvOnly = Table.SelectRows(Files, each Text.EndsWith([Name], ".csv")),\n    Loaded = Table.AddColumn(CsvOnly, "Data", each Table.PromoteHeaders(Csv.Document([Content], [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]), [PromoteAllScalars=true])),\n    Result = Table.SelectColumns(Loaded, {"Name", "Data"})\nin\n    Result\n\n// To get ONE table (e.g. the trial balance), use:\n// let Src = Folder.Files("' + f.replace(/\\/g, '\\\\') + '"), Row = Src{[Name="TABLE_NAME.csv"]}[Content], T = Table.PromoteHeaders(Csv.Document(Row,[Delimiter=",", Encoding=65001]), [PromoteAllScalars=true]) in T';
  function view() {
    const tb = tables();
    let h = '<div class="card"><h3>' + T('Power BI: ملفات جاهزة (الطريق 3)', 'Power BI: ready files (route 3)') + '</h3><div class="hint">' + T('لا شيء يُرفع على الإنترنت. نزّل ملف ZIP فيه كل الجداول النظيفة CSV (UTF-8)، فُكّه في مجلد ثابت، ثم الصق كود Power Query أدناه مرة واحدة. بعد كل تحديث للبيانات نزّل الـ ZIP الجديد على نفس المجلد واضغط Refresh في Power BI.', 'Nothing is uploaded. Download a ZIP of all clean tables as UTF-8 CSV, unzip it into a fixed folder, then paste the Power Query code below once. After each data update, unzip the new ZIP into the same folder and press Refresh in Power BI.') + '</div>';
    if (!tb.length) return h + '<div class="hint">' + T('لا توجد جداول بعد. ارفع ملفاتك في شريط الملفات أعلى الصفحة.', 'No tables yet. Drop your files in the bar at the top.') + '</div></div>';
    h += '<div class="hint"><b>' + tb.length + '</b> ' + T('جدول سيُضاف:', 'tables will be included:') + ' ' + tb.map(t => esc(t[0]) + ' (' + (t[1].length - 1) + ')').join(' · ') + '</div>';
    h += '<button class="btn" id="pzip">' + T('نزّل ZIP', 'Download ZIP') + '</button></div>';
    h += '<div class="card"><h3>' + T('كود Power Query (M)', 'Power Query (M) code') + '</h3><label>' + T('مجلد الملفات على جهازك', 'Folder on your PC') + '<input id="pfold" value="' + esc(ST.folder) + '" dir="ltr" style="width:100%"></label><pre id="pm" style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;overflow:auto;font-size:12px">' + esc(mSnippet(ST.folder)) + '</pre><button class="btn" id="pcopy">' + T('نسخ الكود', 'Copy code') + '</button><div class="hint">' + T('الخطوات: Power BI Desktop ← Get Data ← Blank Query ← Advanced Editor ← الصق الكود. لم يُجرَّب على جهازك بعد.', 'Steps: Power BI Desktop > Get Data > Blank Query > Advanced Editor > paste. Not yet tested on your machine.') + '</div></div>';
    return h;
  }
  function bind() {
    const z = document.getElementById('pzip'); if (!z) return;
    z.onclick = () => { const enc = new TextEncoder(); const used = {}; const files = tables().map(t => { let n = safe(t[0]).slice(0, 60) || 'table'; if (used[n]) n += '_' + used[n]++; else used[n] = 1; return { name: n + '.csv', data: enc.encode(csv(t[1])) }; }); const a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = 'powerbi-tables.zip'; a.click(); H().toast(T('تم تجهيز الـ ZIP', 'ZIP ready')); };
    const f = document.getElementById('pfold'); f.oninput = () => { ST.folder = f.value; document.getElementById('pm').textContent = mSnippet(ST.folder); };
    document.getElementById('pcopy').onclick = () => navigator.clipboard.writeText(mSnippet(ST.folder)).then(() => H().toast(T('تم النسخ', 'Copied')));
  }
  window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  EXT.tabs.push(['pbi2', '★ Power BI: ZIP + كود M']); EXT.views.pbi2 = view; EXT.binds.pbi2 = bind;
})();
