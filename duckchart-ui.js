/* duckchart-ui.js - DuckDB-Wasm SQL + Apache ECharts, LAZY ONLY.
   Ahmed asked for both despite their weight. Nothing from either library is
   downloaded when the tool or this page opens: ECharts loads only on its
   button, DuckDB-Wasm (several MB) only on its button. Data stays in this
   browser; only the library files come from jsDelivr (already in CSP). */
(function () {
  'use strict';
  const E = window.EXT; if (!E) return;
  const en = () => !!(window.I18N && I18N.en && I18N.en());
  const T = (a, e) => en() ? e : a;
  const H = () => window.__H || { esc: s => String(s == null ? '' : s), fmt: n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) };
  const esc = s => H().esc(s), fmt = n => H().fmt(n);
  const R2 = n => Math.round((+n || 0) * 100) / 100;
  const term = (e, a) => '<bdi dir="ltr" style="font-weight:800;color:#14285a">' + e + '</bdi> <span style="color:#b45309;font-weight:900">←</span> <b>' + a + '</b>';
  const arw = '<span style="color:#b45309;font-weight:900"> ← </span>';
  const acc = (title, body, open) => '<details style="border:1px solid #e3e7f0;border-radius:8px;margin:6px 0;background:#fff"' + (open ? ' open' : '') + '><summary style="cursor:pointer;padding:9px 12px;font-weight:800;color:#14285a">' + title + ' <span style="color:#b45309">▾ اضغط للشرح</span></summary><div style="padding:4px 14px 12px;line-height:2">' + body + '</div></details>';
  const ex = b => '<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px 12px;margin:8px 0"><b>' + T('مثال بالأرقام:', 'Worked example:') + '</b> ' + b + '</div>';

  const ECHARTS_URL = 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js';
  const DUCK_URL = 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/+esm';

  // ---- pure, testable aggregation from loaded journal lines ----
  // lines: {date, code, acct, ds, drc, crc} amounts in halalas (drc/crc).
  function monthly(lines) {
    const by = {};
    (lines || []).forEach(l => {
      const m = String(l.date || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) return;
      if (/إقفال|اقفال|closing/i.test(String(l.es || '') + ' ' + String(l.ds || ''))) return;
      const r = by[m] || (by[m] = { month: m, revenue: 0, expenses: 0, net: 0 });
      const dr = (l.drc || 0) / 100, cr = (l.crc || 0) / 100, code = String(l.code || '');
      if (/^4/.test(code)) r.revenue += cr - dr;
      else if (/^[56]/.test(code)) r.expenses += dr - cr;
    });
    return Object.values(by).sort((a, b) => a.month.localeCompare(b.month))
      .map(r => ({ month: r.month, revenue: R2(r.revenue), expenses: R2(r.expenses), net: R2(r.revenue - r.expenses) }));
  }
  function topExpenses(lines, n) {
    const by = {};
    (lines || []).forEach(l => {
      if (!/^[56]/.test(String(l.code || ''))) return;
      if (/إقفال|اقفال|closing/i.test(String(l.es || '') + ' ' + String(l.ds || ''))) return;
      const k = String(l.code) + ' - ' + (l.acct || '');
      by[k] = (by[k] || 0) + ((l.drc || 0) - (l.crc || 0)) / 100;
    });
    return Object.keys(by).map(k => ({ name: k, value: R2(by[k]) }))
      .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, n || 8);
  }
  function chartOption(rows, top) {
    return {
      title: { text: T('الإيرادات والمصروفات وصافي النتيجة شهريًا', 'Monthly revenue, expenses and net'), left: 'center' },
      tooltip: { trigger: 'axis' },
      legend: { top: 28 },
      toolbox: { feature: { saveAsImage: {}, dataZoom: {}, restore: {} } },
      xAxis: { type: 'category', data: rows.map(r => r.month) },
      yAxis: { type: 'value' },
      series: [
        { name: T('إيرادات', 'Revenue'), type: 'bar', data: rows.map(r => r.revenue) },
        { name: T('مصروفات', 'Expenses'), type: 'bar', data: rows.map(r => r.expenses) },
        { name: T('صافي', 'Net'), type: 'line', smooth: true, data: rows.map(r => r.net) }
      ],
      _top: top || []
    };
  }
  function pieOption(top) {
    return {
      title: { text: T('أكبر حسابات المصروفات', 'Top expense accounts'), left: 'center' },
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { type: 'scroll', bottom: 0 },
      series: [{ name: T('مصروفات', 'Expenses'), type: 'pie', radius: ['35%', '65%'], data: top }]
    };
  }
  const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function toCsv(lines) {
    const head = 'entry_date,code,account,description,debit,credit';
    const body = (lines || []).map(l => [
      String(l.date || '').slice(0, 10), l.code || '', l.acct || '', l.ds || l.es || '',
      R2((l.drc || 0) / 100), R2((l.crc || 0) / 100)
    ].map(csvCell).join(','));
    return head + '\n' + body.join('\n');
  }
  // Read-only guard for the SQL box: one SELECT/WITH, no file/extension/network verbs.
  function sqlGuard(sql) {
    const s = String(sql || '').trim().replace(/;+\s*$/, '');
    if (!s) return { ok: false, why: T('اكتب استعلام SELECT الأول.', 'Write a SELECT query first.') };
    if (s.indexOf(';') >= 0) return { ok: false, why: T('استعلام واحد بس، من غير فاصلة منقوطة في النص.', 'One query only, no semicolon inside.') };
    if (!/^(select|with)\b/i.test(s)) return { ok: false, why: T('المسموح SELECT أو WITH بس — دي صفحة تحليل مش تعديل بيانات.', 'Only SELECT or WITH — this page analyses, it does not change data.') };
    if (/\b(attach|copy|install|load|pragma|create|insert|update|delete|drop|alter|export|import)\b/i.test(s) ||
        /https?:|read_csv|read_parquet|read_json|st_read/i.test(s))
      return { ok: false, why: T('الاستعلام فيه أمر ملفات/شبكة/تعديل ممنوع هنا. الجدول المتاح اسمه journal_lines.', 'That query uses a file/network/write verb, blocked here. The table is journal_lines.') };
    return { ok: true, sql: s };
  }
  const PRESETS = [
    ['monthly', T('إيرادات ومصروفات كل شهر', 'Revenue & expenses by month'),
      "SELECT substr(CAST(entry_date AS VARCHAR),1,7) AS month,\n  round(sum(CASE WHEN CAST(code AS VARCHAR) LIKE '4%' THEN credit-debit ELSE 0 END),2) AS revenue,\n  round(sum(CASE WHEN CAST(code AS VARCHAR) LIKE '5%' OR CAST(code AS VARCHAR) LIKE '6%' THEN debit-credit ELSE 0 END),2) AS expenses\nFROM journal_lines GROUP BY month ORDER BY month"],
    ['top', T('أكبر 20 حساب مصروفات', 'Top 20 expense accounts'),
      "SELECT code, account, round(sum(debit-credit),2) AS total\nFROM journal_lines WHERE CAST(code AS VARCHAR) LIKE '5%' OR CAST(code AS VARCHAR) LIKE '6%'\nGROUP BY code, account ORDER BY total DESC LIMIT 20"],
    ['big', T('أكبر 20 سطر قيد', '20 largest journal lines'),
      "SELECT entry_date, code, account, description, debit, credit\nFROM journal_lines ORDER BY greatest(debit,credit) DESC LIMIT 20"]
  ];
  window.__RHDUCKCHART = { monthly, topExpenses, chartOption, pieOption, toCsv, sqlGuard, PRESETS, ECHARTS_URL, DUCK_URL };

  function demoLines() {
    const mk = (date, code, acct, ds, dr, cr) => ({ date, code, acct, ds, es: '', drc: dr * 100, crc: cr * 100, no: '', cc: '' });
    const out = [];
    [['2026-09', 180000, 42000, 38000, 25000], ['2026-10', 210000, 48000, 41000, 25000],
     ['2026-11', 165000, 39000, 36000, 25000], ['2026-12', 240000, 55000, 44000, 25000]].forEach(x => {
      out.push(mk(x[0] + '-15', '41101', 'مبيعات', 'مبيعات الشهر', 0, x[1]));
      out.push(mk(x[0] + '-16', '510101', 'تكلفة مبيعات', 'تكلفة الشهر', x[2], 0));
      out.push(mk(x[0] + '-17', '610101', 'رواتب', 'رواتب الشهر', x[3], 0));
      out.push(mk(x[0] + '-18', '610401', 'إيجار', 'إيجار الشهر', x[4], 0));
    });
    return out;
  }
  const getLines = () => { let lines = null; try { lines = window.__STMT && window.__STMT.lines(); } catch (e) { } return (lines && lines.length) ? { lines, demo: false } : { lines: demoLines(), demo: true }; };

  E.views.duckchart = () => {
    const d = getLines(), rows = monthly(d.lines), top = topExpenses(d.lines, 8);
    let h = '<div class="card"><h3>🦆📈 ' + T('SQL سريع ورسوم متقدمة — DuckDB + ECharts', 'Fast SQL & advanced charts — DuckDB + ECharts') + '</h3>' +
      '<div class="hint">' + T('المكتبتين تقال، فمش بيتحملوا مع فتح الأداة ولا مع فتح الصفحة دي. كل واحدة بتتحمل بس لما تدوس زرارها، وبعدها بتفضل جاهزة في نفس الجلسة. بياناتك بتفضل في متصفحك — اللي بييجي من الإنترنت هو ملفات المكتبة بس من jsDelivr، ومفيش بيانات بتتبعت.', 'Both libraries are heavy, so neither loads when the tool or this page opens. Each loads only when you press its button, then stays ready for the session. Your data stays in your browser — only the library files come from jsDelivr; no data is sent.') + '</div>' +
      (d.demo ? '<div class="hint" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 12px">' + T('مفيش بيانات محمّلة، فالمعروض مثال تعليمي. اسحب بياناتك وهتشتغل الرسوم والاستعلامات على قيودك الحقيقية.', 'No data loaded, so this is a teaching example. Pull your data and charts/queries will run on your real journals.') + '</div>' : '') +
      '<div style="overflow:auto"><table class="t"><thead><tr><th>' + T('الشهر', 'Month') + '</th><th>' + T('إيرادات', 'Revenue') + '</th><th>' + T('مصروفات', 'Expenses') + '</th><th>' + T('صافي', 'Net') + '</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + esc(r.month) + '</td><td class="n">' + fmt(r.revenue) + '</td><td class="n">' + fmt(r.expenses) + '</td><td class="n"><b>' + fmt(r.net) + '</b></td></tr>').join('') +
      '</tbody></table></div>' +
      '<p class="muted">' + T('أكبر المصروفات: ', 'Top expenses: ') + top.map(x => esc(x.name) + ' ← ' + fmt(x.value)).join(' · ') + '</p></div>';

    h += '<div class="card"><h4 style="color:#14285a">📈 ' + T('رسوم ECharts المتقدمة', 'Advanced ECharts charts') + '</h4>' +
      '<div class="hint">' + T('أعمدة إيرادات/مصروفات + خط صافي شهريًا، ودائرة أكبر المصروفات، مع تقريب وحفظ صورة. التحميل أول مرة بس.', 'Monthly revenue/expense bars + net line, and a top-expenses pie, with zoom and save-as-image. Downloads on first use only.') + '</div>' +
      '<div class="row noprint"><button class="btn big" id="dc-echarts">📈 ' + T('حمّل ECharts وارسم', 'Load ECharts & draw') + '</button> <span id="dc-echarts-status" class="muted"></span></div>' +
      '<div id="dc-chart1" style="width:100%;height:420px"></div><div id="dc-chart2" style="width:100%;height:420px"></div></div>';

    h += '<div class="card"><h4 style="color:#14285a">🦆 ' + T('استعلام SQL بـ DuckDB على قيودك', 'DuckDB SQL over your journals') + '</h4>' +
      '<div class="hint">' + T('أول دوسة بتحمّل محرك DuckDB-Wasm (عدة ميجا) وبتجهز جدول journal_lines من سطور قيودك المحمّلة: entry_date نص بصيغة YYYY-MM-DD وكود الحساب code نص (عشان substr و LIKE يشتغلوا)، و debit/credit أرقام. لو عايز دوال تاريخ اكتب CAST(entry_date AS DATE). الاستعلامات SELECT بس. أول مرة ممكن تاخد ثواني حسب النت، وبعدها الاستعلام سريع.', 'First press downloads the DuckDB-Wasm engine (several MB) and builds journal_lines from your loaded lines: entry_date is text YYYY-MM-DD and code is text (so substr and LIKE work); debit/credit are numbers. For date functions write CAST(entry_date AS DATE). SELECT only. First load may take seconds; queries are fast after that.') + '</div>' +
      '<div class="row noprint" style="flex-wrap:wrap;gap:6px">' + PRESETS.map(p => '<button class="btn" data-dc-preset="' + p[0] + '">' + esc(p[1]) + '</button>').join('') + '</div>' +
      '<textarea id="dc-sql" dir="ltr" rows="6" style="width:100%;box-sizing:border-box;font-family:monospace;margin-top:8px">' + esc(PRESETS[0][2]) + '</textarea>' +
      '<div class="row noprint" style="margin-top:8px"><button class="btn big" id="dc-duck">🦆 ' + T('حمّل DuckDB وشغّل الاستعلام', 'Load DuckDB & run query') + '</button> <span id="dc-duck-status" class="muted"></span></div>' +
      '<div id="dc-result" style="overflow:auto;margin-top:10px"></div></div>';

    h += '<div class="card"><h4 style="color:#14285a">📖 ' + T('شرح كامل: إيه دول وليه التحميل عند الحاجة؟', 'Full explanation: what are these and why load on demand?') + '</h4>' +
      acc(term('DuckDB-Wasm', 'قاعدة بيانات تحليلية داخل المتصفح'),
        T('محرك SQL بيشتغل جوه متصفحك على جدول قيودك، فتقدر تجمع وتصفي وترتب بملايين السطور بسرعة من غير سيرفر ومن غير ما البيانات تطلع بره جهازك.', 'A SQL engine running inside your browser over your journal table: group, filter and sort fast, with no server and no data leaving your device.') +
        '<div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 12px;margin:8px 0;font-weight:700">' + T('قيودك المحمّلة', 'your loaded journals') + arw + 'journal_lines' + arw + 'SELECT' + arw + T('نتيجة في جدول', 'result table') + '</div>' +
        ex(T('استعلام أكبر المصروفات بيجمع كل حساب مصروف ويرتبه تنازليًا، فتعرف في ثانية مين أكبر بند بياكل الربح بدل ما تلف على التقارير.', 'The top-expenses query sums every expense account and ranks it, so in a second you see what eats profit instead of hunting through reports.')), true) +
      acc(term('Apache ECharts', 'مكتبة رسوم بيانية متقدمة'),
        T('رسوم تفاعلية: تقف على أي عمود يطلع الرقم، تقرّب على فترة، وتحفظ الرسم صورة للتقرير. أقوى من الرسوم الخفيفة اللي في باقي الأداة، بس حجمها أكبر.', 'Interactive charts: hover for values, zoom a period, save as image for a report. Stronger than the light charts elsewhere, but bigger.')) +
      acc(T('حالات كاملة: إمتى التحميل يفشل أو يبطأ؟', 'Complete cases: when loading fails or is slow'),
        '<b>' + T('حالة 1 — نت ضعيف أول مرة:', 'Case 1 — weak connection first time:') + '</b> ' + T('DuckDB عدة ميجا، فأول تحميل ممكن ياخد وقت أو يفشل. الرسالة هتقولك السبب، ودوس تاني لما النت يتحسن. باقي الأداة شغال عادي لأنه ما اتحملش معاها.', 'DuckDB is several MB; first load may be slow or fail. The message says why; press again on a better connection. The rest of the tool is unaffected because it never loaded with it.') + '<br>' +
        '<b>' + T('حالة 2 — مفيش بيانات:', 'Case 2 — no data:') + '</b> ' + T('هيشتغل على المثال التعليمي المكتوب فوق، مش على أرقام حقيقية. اسحب بياناتك الأول قبل ما تعتمد على أي نتيجة.', 'It runs on the labelled teaching example, not real figures. Pull your data before relying on any result.') + '<br>' +
        '<b>' + T('حالة 3 — استعلام غلط:', 'Case 3 — bad query:') + '</b> ' + T('هيظهر خطأ DuckDB نفسه تحت الزرار، وبياناتك ما بتتغيرش لأن المسموح SELECT بس.', 'DuckDB’s own error appears under the button; your data cannot change because only SELECT is allowed.') + '<br>' +
        '<b>' + T('حالة 4 — نتيجة كبيرة:', 'Case 4 — huge result:') + '</b> ' + T('المعروض أول 200 سطر بس عشان الصفحة ما تهنجش. ضيّق الاستعلام بـ WHERE أو LIMIT.', 'Only the first 200 rows render so the page cannot freeze. Narrow with WHERE or LIMIT.')) +
      acc(T('ليه مش بيتحملوا مع الأداة؟', 'Why not load with the tool?'),
        T('لأنك اشتكيت من البطء والتهنيج: تحميل عدة ميجا مع كل فتح كان هيبطئ كل الصفحات عشان صفحة واحدة. كده التكلفة بتتدفع مرة واحدة وبس لما تطلبها بنفسك.', 'Because you complained about slowness and freezing: downloading several MB on every open would slow every page for one page. This way the cost is paid once, only when you ask.')) +
      '</div>';
    return h;
  };

  let echartsP = null, duckP = null, charts = [];
  function loadEcharts() {
    if (window.echarts) return Promise.resolve(window.echarts);
    if (!echartsP) echartsP = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = ECHARTS_URL; s.crossOrigin = 'anonymous';
      s.onload = () => window.echarts ? ok(window.echarts) : no(new Error('ECharts loaded without global'));
      s.onerror = () => { echartsP = null; no(new Error(T('فشل تحميل ECharts من jsDelivr — راجع النت ودوس تاني.', 'ECharts failed to load from jsDelivr — check connection and retry.'))); };
      document.body.appendChild(s);
    });
    return echartsP;
  }
  function loadDuck() {
    if (!duckP) duckP = (async () => {
      const duckdb = await import(DUCK_URL);
      const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
      const workerUrl = URL.createObjectURL(new Blob(['importScripts("' + bundle.mainWorker + '");'], { type: 'text/javascript' }));
      const worker = new Worker(workerUrl);
      const db = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(), worker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
      URL.revokeObjectURL(workerUrl);
      const conn = await db.connect();
      const d = getLines();
      await db.registerFileText('journal_lines.csv', toCsv(d.lines));
      await conn.query("CREATE OR REPLACE TABLE journal_lines AS SELECT * FROM read_csv('journal_lines.csv', header=true, columns={'entry_date':'VARCHAR','code':'VARCHAR','account':'VARCHAR','description':'VARCHAR','debit':'DOUBLE','credit':'DOUBLE'})");
      return { db, conn, demo: d.demo, count: d.lines.length };
    })().catch(e => { duckP = null; throw e; });
    return duckP;
  }

  E.binds.duckchart = () => {
    const eb = document.getElementById('dc-echarts');
    if (eb) eb.onclick = async () => {
      const st = document.getElementById('dc-echarts-status');
      eb.disabled = true; if (st) st.textContent = T('بيحمّل ECharts…', 'Loading ECharts…');
      try {
        const echarts = await loadEcharts();
        const d = getLines(), rows = monthly(d.lines), top = topExpenses(d.lines, 8);
        charts.forEach(c => { try { c.dispose(); } catch (e) { } }); charts = [];
        const o1 = chartOption(rows, top); delete o1._top;
        const c1 = echarts.init(document.getElementById('dc-chart1')); c1.setOption(o1); charts.push(c1);
        const c2 = echarts.init(document.getElementById('dc-chart2')); c2.setOption(pieOption(top)); charts.push(c2);
        if (st) st.textContent = '✓ ' + T('اتحمّل واترسم', 'Loaded and drawn') + (d.demo ? T(' (مثال تعليمي)', ' (teaching example)') : '');
      } catch (e) { if (st) st.textContent = '⚠ ' + (e && e.message || e); }
      eb.disabled = false;
    };
    document.querySelectorAll('[data-dc-preset]').forEach(b => b.onclick = () => {
      const p = PRESETS.find(x => x[0] === b.dataset.dcPreset), ta = document.getElementById('dc-sql');
      if (p && ta) ta.value = p[2];
    });
    const db2 = document.getElementById('dc-duck');
    if (db2) db2.onclick = async () => {
      const st = document.getElementById('dc-duck-status'), out = document.getElementById('dc-result');
      const g = sqlGuard(document.getElementById('dc-sql').value);
      if (!g.ok) { if (st) st.textContent = '⚠ ' + g.why; return; }
      db2.disabled = true; if (st) st.textContent = T('بيحمّل DuckDB وبيجهز الجدول… أول مرة ممكن تاخد ثواني', 'Loading DuckDB and building the table… first time may take seconds');
      try {
        const t0 = performance.now();
        const { conn, demo, count } = await loadDuck();
        const res = await conn.query(g.sql);
        const rows = res.toArray().map(r => r.toJSON());
        const cols = rows.length ? Object.keys(rows[0]) : [];
        const shown = rows.slice(0, 200);
        if (out) out.innerHTML = rows.length
          ? '<table class="t"><thead><tr>' + cols.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
            shown.map(r => '<tr>' + cols.map(c => '<td>' + esc(typeof r[c] === 'number' ? fmt(r[c]) : r[c]) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
            (rows.length > 200 ? '<p class="muted">' + T('معروض أول 200 من ', 'Showing first 200 of ') + rows.length + T(' سطر — ضيّق الاستعلام.', ' rows — narrow the query.') + '</p>' : '')
          : '<p>' + T('الاستعلام رجّع صفر سطر.', 'Query returned zero rows.') + '</p>';
        if (st) st.textContent = '✓ ' + rows.length + T(' سطر من ', ' rows from ') + count + T(' سطر قيود', ' journal lines') +
          (demo ? T(' (مثال تعليمي)', ' (teaching example)') : '') + ' · ' + Math.round(performance.now() - t0) + 'ms';
      } catch (e) { if (st) st.textContent = '⚠ ' + (e && e.message || e); }
      db2.disabled = false;
    };
  };
  E.tabs.push(['duckchart', '🦆📈 SQL ورسوم متقدمة']);
})();
