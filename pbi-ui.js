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

  // ---- direct connection from Power BI to the program (key stays inside his own Power BI)
  const EP = [['suppliers.json', 'suppliers', 'الموردين', 'limit'], ['journals.json', 'journals', 'قيود اليومية', 'limit'], ['cost_center/list/1.json', 'cost_centers', 'مراكز التكلفة', 'per_page']];
  const mDaftra = (ep) => 'let\n    // Power BI parameters (Home > Manage Parameters): Subdomain, ApiKey. Host: daftra.com (docs say daftara.com: try it if you get an error)\n    Host = "daftra.com",\n    Base = "https://" & Subdomain & "." & Host & "/api2",\n    GetPage = (p as number) =>\n        let R = Json.Document(Web.Contents(Base, [RelativePath = "' + ep[0] + '", Query = [page = Text.From(p), ' + ep[3] + ' = "100"], Headers = [apikey = ApiKey, Accept = "application/json"]]))\n        in Record.FieldOrDefault(R, "data", {}),\n    Pages = List.Generate(() => [p = 1, d = GetPage(1)], each List.Count([d]) > 0, each [p = [p] + 1, d = GetPage([p] + 1)], each [d]),\n    Rows = List.Combine(Pages),\n    Result = Table.FromRecords(Rows, null, MissingField.UseNull)\nin\n    Result';
  const mOdoo = (model) => 'let\n    // Parameters: OdooUrl (e.g. https://mycompany.odoo.com), OdooDb, OdooUser, OdooKey (API key from your Odoo user > Account Security)\n    Call = (service as text, method as text, args as list) => Json.Document(Web.Contents(OdooUrl, [RelativePath = "jsonrpc", Headers = [#"Content-Type" = "application/json"], Content = Json.FromValue([jsonrpc = "2.0", method = "call", params = [service = service, method = method, args = args], id = 1])]))[result],\n    Uid = Call("common", "login", {OdooDb, OdooUser, OdooKey}),\n    Rows = Call("object", "execute_kw", {OdooDb, Uid, OdooKey, "' + model + '", "search_read", {{}}, [limit = 5000]}),\n    Result = Table.FromRecords(Rows, null, MissingField.UseNull)\nin\n    Result';
  const guide = () => T(
    '١. Power BI Desktop ← Home ← Transform data ← Manage Parameters ← New: Subdomain (Text) و ApiKey (Text).\n٢. New Source ← Blank Query ← Advanced Editor ← الصق كود الجدول ← Done. كرر لكل جدول.\n٣. إذا ظهرت نافذة Credentials اختر Anonymous (المفتاح في الترويسة).\n٤. Close & Apply. التحديث: Refresh.\n٥. تنبيه أمان: Power BI لا يقبل مفتاح ترويسة apikey من نافذة بيانات الاعتماد، فالمفتاح يُحفظ كقيمة بارامتر داخل ملف pbix على جهازك، ومن يحصل على الملف يرى المفتاح. لا تشارك الملف ولا تنشره، امسح قيمة ApiKey قبل أي مشاركة، واستخدم مفتاح قراءة فقط وبدّله بعد الاختبار. التحديث التلقائي في Power BI Service (تخزين آمن للمفتاح) لم يُتحقق منه.',
    '1. Power BI Desktop > Home > Transform data > Manage Parameters > New: Subdomain (Text) and ApiKey (Text).\n2. New Source > Blank Query > Advanced Editor > paste the table code > Done. Repeat per table.\n3. If a Credentials box appears choose Anonymous (the key is in the header).\n4. Close & Apply. Update with Refresh.\n5. Security: Power BI cannot take an apikey header from its own credential box, so the key is stored as a parameter value inside the pbix file on your PC, and anyone who gets the file sees it. Do not share or publish the file, clear the ApiKey value before any sharing, use a read-only key and rotate it after testing. Scheduled refresh in the Power BI Service (secure key storage) is NOT verified.');
  function viewDirect() {
    const pre = c => '<pre style="direction:ltr;text-align:left;background:#0f1b3d;color:#e8ecf7;padding:10px;border-radius:8px;overflow:auto;font-size:12px">' + esc(c) + '</pre>';
    let h = '<div class="card"><h3>' + T('Power BI مباشرة من البرنامج (بدون تنزيل ملفات)', 'Power BI straight from the program (no file downloads)') + '</h3><div class="hint" style="white-space:pre-line">' + esc(guide()) + '</div><div class="hint"><b>' + T('الحالة:', 'Status:') + '</b> ' + T('مسارات Daftra (الموردين، القيود، مراكز التكلفة) وترويسة apikey وlimit/page من الوثائق الرسمية. شكل الرد (الحقل data) لم يُختبر على حسابك: إن كانت الأعمدة داخل كائن متداخل افتح العمود ووسّعه. كود Odoo من معرفة عامة بواجهة JSON-RPC ولم يُجرَّب.', 'Daftra paths (suppliers, journals, cost centers), the apikey header and limit/page come from the official docs. The response shape (the data field) is untested on your account: if columns sit inside a nested record, expand that column. The Odoo code is from general knowledge of its JSON-RPC and is untested.') + '</div></div>';
    EP.forEach(e => { h += '<div class="card"><h3>Daftra: ' + esc(e[2]) + '</h3>' + pre(mDaftra(e)) + '<button class="btn" data-cp="d' + e[1] + '">' + T('نسخ', 'Copy') + '</button></div>'; });
    h += '<div class="card"><h3>Odoo: ' + T('جدول القيود (account.move.line)', 'Journal items (account.move.line)') + '</h3>' + pre(mOdoo('account.move.line')) + '<button class="btn" data-cp="odoo">' + T('نسخ', 'Copy') + '</button></div>';
    return h;
  }
  function bindDirect() { document.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => { const k = b.dataset.cp; const c = k === 'odoo' ? mOdoo('account.move.line') : mDaftra(EP.find(e => 'd' + e[1] === k)); navigator.clipboard.writeText(c).then(() => H().toast(T('تم النسخ', 'Copied'))); }); }
  EXT.tabs.push(['pbi3', '★ Power BI مباشر من البرنامج (M)']); EXT.views.pbi3 = viewDirect; EXT.binds.pbi3 = bindDirect;
})();
