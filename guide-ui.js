/* guide-ui.js - built-in financial-analysis methodology + tool guide page (offline, one tool) */
(function () {
  'use strict';
  const H = () => window.__H, esc = s => H().esc(s), en = () => !!(window.I18N && I18N.en && I18N.en()), T = (a, e) => en() ? e : a;
  const SEC = [
    ['method', 'منهجية التحليل المالي', 'إزاي بنحلل صح: (1) مراجع حسابات: مطابقة القيود، التوازن مدين=دائن، التكرارات، القيود بلا مرفقات، الإقفال والافتتاحي، الفصل بين الفترات. (2) محاسب قانوني: التصنيف حسب دليل الحسابات، الضريبة، الإهلاك بالأعمار المعتمدة، الاعتراف بالإيراد والتكلفة في فترتهما. (3) مدير مالي: السيولة، الربحية، دوران العملاء والمخزون، التدفق النقدي، ربحية كل مشروع وعقد. (4) برمجي: مصدر واحد للأرقام لكل التقارير، ربط العميل ومركز التكلفة والعقد والشريك والحساب، فلاتر قابلة للبحث، واختبارات قبول برقم متوقع قبل الاعتماد. القاعدة: أهم حاجة الأداة تكون صح — أي رقم لازم يقدر يرجع لقيوده.'],
    ['reports', 'التقارير الثلاثة من مصدر واحد', 'تقرير صاحب رأس المال: خلاصة بالكلام العادي (ربح/خسارة، مين مدين لمين، إيه اللي محتاج قرار). تقرير المحاسب الشامل: قوائم ومراكز تكلفة وعقود وشركاء وإهلاك بالتفصيل. مراجعة القيود والملاحظات (Audit): تكرارات، قيود شاذة، إهلاك ناقص، عهد ومقدم ومستحق، مع الخلاصة. التلاتة من نفس القيود ونفس الفلتر، فأرقامهم لازم تتطابق: إيرادات ومصروفات وربح وأصول والتزامات وحقوق ملكية وختامي الشركاء والإهلاك غير المسجل.'],
    ['period', 'فلتر الفترة صح', 'اختر من 2025-01-01 إلى 2025-12-31: قائمة الدخل لحركة 2025 فقط، والمركز المالي = افتتاحي ما قبل الفترة + حركة 2025 = ختامي، والشركاء افتتاحي وحركة وختامي، والإهلاك متوقع ومسجل عن شهور الفترة، والعقود ومراكز التكلفة عن الفترة. قيود 2026 لا تدخل. كتابة السنة في حقل التاريخ لا تفرّغ التقرير.'],
    ['linking', 'الربط: عميل ↔ مركز تكلفة ↔ عقد ↔ شريك ↔ حساب', 'لو مركز التكلفة مكتوب في قيد التكلفة لكن فاتورة المبيعات مربوطة بالعميل فقط بدون مركز تكلفة أو عقد في دفترة: اربطهم يدويًا من صفحة الإعدادات والمفاتيح (قسم ربط العميل ومركز التكلفة والعقد)، اكتب الاسم واختر من القائمة القابلة للبحث، وستنسب التقارير إيراد العميل لمركز التكلفة والعقد. الاقتراحات بتشابه الأسماء تظهر للتأكيد ولا تُطبق وحدها. مراكز التكلفة غير المربوطة تظهر بعددها كتحذير.'],
    ['filters', 'الفلاتر القابلة للبحث', 'كل قائمة منسدلة (عقد، مركز تكلفة، عميل، حساب، شريك، مشروع، إعدادات) فيها خانة بحث: اضغط تفتح القائمة، اكتب جزء من الاسم يظهر المطابق، الأسهم تعمل، وزر ✕ يمسح البحث والاختيار. البحث العربي متسامح مع التشكيل وة/ه وي/ى وإ/ا.'],
    ['settings', 'الإعدادات ومفاتيح الذكاء الاصطناعي في صفحة واحدة', 'صفحة واحدة فيها: مزوّد الذكاء الاصطناعي ومفاتيحه (Gemini/Groq/OpenRouter/Mistral/OpenAI/Claude)، نطاق دفترة ومفتاحه لكل شركة، مفتاح قيود، الشركات، اللغة، العملة، الفترة الافتراضية، أعمار الإهلاك وحد الرسملة، ربط العميل ومركز التكلفة والعقد، ومسح المفاتيح والبيانات وتصدير/استيراد الإعدادات بدون مفاتيح. المفاتيح مخفية افتراضيًا مع إظهار/إخفاء ومسح لكل مفتاح، وتُحفظ محليًا فقط. أسئلة الذكاء المفتوحة والمراجعة الثانية موقوفة افتراضيًا. الذكاء الاصطناعي الخارجي يعمل بمفتاحك أنت: النصوص والملفات التي تطلب قراءتها تُرسل إلى المزوّد الذي اخترته، ومفتاح من رابط (#) يبقى في الذاكرة فقط ما لم تختر «تذكّر» بنفسك. أما الكتابة إلى دفترة فموقوفة في هذه النسخة (لا قيود ولا فواتير، لا كمسودة ولا غيرها): السحب من دفترة للقراءة، والمعاينة والتصدير للمراجعة، والتسجيل الفعلي يتم بنفسك داخل دفترة. وقيود: ملف CSV للرفع اليدوي فقط، والإرسال المباشر موقوف.'],
    ['dep', 'الإهلاك', 'قسط ثابت من شهر الشراء، يتوقف عند وصول المجمع للتكلفة. الأعمار: سيارات وهواتف 5، حاسب وطابعات 4، أثاث ومعدات 10، مباني 33، أراضي وأعمال تحت التنفيذ لا تُهلك. الكشف يميز التليفون والطابعات والبنود الرأسمالية، ولا يعتبر الصيانة أو فاتورة التليفون أصلًا. الشهر المسجل جزئيًا يظهر بفرقه، وقيد إهلاك التليفون لا يقع على السيارة: المطابقة بالحساب والاسم. القيد المقترح يطابق الجدول ويقترح الفرق الناقص فقط.'],
    ['partners', 'جاري الشركاء', 'كل شريك له بطاقة بسيطة: افتتاحي، أضاف (إيداع نقدي)، سحب (سحب نقدي)، مصروفات دفعها، توزيعات أرباح، ختامي وملاحظة، والتفاصيل مطوية تحتها وقابلة للبحث. الحركة مصنفة من بيان القيد والحساب المقابل: إيداع نقدي، سحب نقدي، مصروف دفعه الشريك، توزيع أرباح، تقفيل عهدة/عميل، رأس مال غير مسدد. قيود الإقفال والرصيد الافتتاحي مستبعدة من مجاميع الحركة وتظهر صافيها في المطابقة بس (افتتاحي + حركة حقيقية + صافي مستبعد = ختامي)، فمش بتنفخ المدين والدائن. تنبيه ازدواج لو إقفال وافتتاحي بنفس المبلغ ونفس الجانب. حسابات الموردين والعملاء العادية مش بتظهر في تنبيه الشركاء.'],
    ['ratios', 'النسب المالية', 'نسبة التداول = الأصول المتداولة ÷ الالتزامات المتداولة (أعلى من 1 يعني تغطية قصيرة الأجل). النسبة السريعة = (الأصول المتداولة − المخزون) ÷ الالتزامات المتداولة. هامش صافي الربح = صافي الربح ÷ الإيرادات. العائد على الأصول = صافي الربح ÷ إجمالي الأصول. العائد على حقوق الملكية = صافي الربح ÷ حقوق الملكية. الالتزامات/الأصول = إجمالي الالتزامات ÷ إجمالي الأصول (لا تُحسب لو الأصول سالبة أو صفر). أيام تحصيل العملاء = العملاء ÷ الإيرادات × 365. النسبة وحدها لا تكفي: قارنها بالفترة السابقة وبطبيعة النشاط وارجع للقيود.'],
    ['tools', 'شرح كل أداة', 'التقرير الشامل: قوائم ومراكز تكلفة وشركاء وإهلاك وخلاصة صاحب المال. تقرير المصروفات: تحليل ملون ولوحة. الملاحظات: تكرارات وقيود شاذة. المتابعة: إهلاك شهري ومقدم ومستحق وعهد وشركاء متأخرين. العقود: قيمة العقد والمفوتر والتكلفة والربح ونسبة الإنجاز بالربط. لوحة التحكم: ربحية المشاريع. العملاء والموردون: أرصدة وأعمار ديون. المخزون: رصيد ودوران وراكد. كشوف الحسابات والمطابقة وربط الملفات. الاستيراد العام وقراءة الفواتير والمساعد الذكي. الجدوى أداتان: مبسطة بقوالب جاهزة، وتفصيلية؛ الاتنين شغالين وروابطهم زي ما هي لحد ما يتحدد أيهما المعتمدة رسميًا. الربط مع دفترة وقيود من الإعدادات. كل أداة أرقامها من نفس القيود المحمّلة والفلتر المختار.'],
    ['accept', 'قبول واعتماد الأرقام', 'قبل ما تعتمد أي تقرير: طابق مدين = دائن، راجع التحذيرات (غير مصنف، غير مربوط، مكرر، إهلاك ناقص)، تأكد أن فلتر الفترة هو المطلوب، وقارن أرقام صاحب المال والمحاسب والمراجعة — لازم تتطابق. جرّب ببيانات معلومة النتيجة أولًا. الأداة لا تنشر ولا ترسل شيئًا وحدها. الكتابة إلى دفترة موقوفة في هذه النسخة فلا يُرسل إليها شيء أصلًا؛ والذكاء الاصطناعي الخارجي لا يعمل إلا بمفتاحك وبطلبك، ويرسل للمزوّد ما تطلب قراءته فقط.']
  ];
  // English guide sections: the English page must not fall back to Arabic
  // guide text (menu = page = print, one language per page).
  const SEC_EN = {
    method: ['Financial analysis methodology', 'How we analyse properly: (1) Auditor: entry matching, debit = credit balance, duplicates, entries without attachments, closing and opening, period separation. (2) Chartered accountant: classification per the chart of accounts, tax, depreciation at approved lives, revenue and cost recognised in their period. (3) Finance manager: liquidity, profitability, receivables and inventory turnover, cash flow, profit per project and contract. (4) Software: one source of numbers for every report, client/cost-center/contract/partner/account linking, searchable filters, and acceptance tests with expected figures before reliance. The rule: the tool must be right first — every figure must trace back to its entries.'],
    reports: ['The three reports from one source', 'Owner report: a plain-language summary (profit/loss, who owes whom, what needs a decision). Accountant comprehensive report: statements, cost centers, contracts, partners and depreciation in detail. Entry review and notes (Audit): duplicates, unusual entries, missing depreciation, custodies, prepayments and accruals, with a summary. All three come from the same entries and the same filter, so their figures must agree: revenue, expenses, profit, assets, liabilities, equity, partner closings and unrecorded depreciation.'],
    period: ['The period filter, done right', 'Pick 2025-01-01 to 2025-12-31: the income statement covers 2025 movement only, the balance sheet is opening before the period plus 2025 movement equals closing, partners show opening, movement and closing, depreciation is expected vs recorded for the period months, and contracts and cost centers cover the period. 2026 entries do not enter. Typing the year in the date field does not empty the report.'],
    linking: ['Linking: client, cost center, contract, partner, account', 'If the cost center is on the cost entry but the sales invoice is linked to the client only, with no cost center or contract in Daftra: link them manually on the settings and keys page (client / cost center / contract linking section), type the name and pick from the searchable list, and the reports will attribute the client revenue to that cost center and contract. Name-similarity suggestions are shown for confirmation and never applied on their own. Unlinked cost centers appear with their count as a warning.'],
    filters: ['Searchable filters', 'Every dropdown (contract, cost center, client, account, partner, project, settings) has a search box: click to open the list, type part of the name to see matches, arrow keys work, and the clear button removes the search and the selection. Arabic search tolerates diacritics and letter variants.'],
    settings: ['Settings and AI keys on one page', 'One page holds: the AI provider and its keys, the Daftra subdomain and key per company, the Qoyod key, companies, language, currency, default period, depreciation lives and capitalisation threshold, client/cost-center/contract linking, and clearing keys and data plus settings export/import without keys. Keys are hidden by default with show/hide and clear per key, and are stored locally only. Open AI questions and second review are off by default. External AI runs on your own key: texts and files you ask it to read are sent to the provider you chose, and a key from a link stays in memory only unless you choose to remember it. Writing to Daftra is disabled in this version (no entries or invoices, draft or otherwise): Daftra pull is read-only, preview and export are for review, and actual posting is done by you inside Daftra. Qoyod: a CSV file for manual upload only; direct sending is disabled.'],
    dep: ['Depreciation', 'Straight line from the purchase month, stopping when accumulated depreciation reaches cost. Lives: cars and phones 5, computers and printers 4, furniture and equipment 10, buildings 33; land and work in progress are not depreciated. The statement distinguishes phones, printers and capital items, and does not treat maintenance or a phone bill as an asset. A partly recorded month shows its difference, and a phone depreciation entry does not land on the car: matching is by account and name. The proposed entry matches the table and proposes only the missing difference.'],
    partners: ['Partner current accounts', 'Each partner has a simple card: opening, added (cash deposit), withdrawn (cash withdrawal), expenses they paid, profit distributions, closing and a note, with searchable detail folded underneath. Movement is classified from the entry description and the counterpart account: cash deposit, cash withdrawal, expense paid by the partner, profit distribution, custody/client settlement, unpaid capital. Closing and opening-balance entries are excluded from movement.'],
    ratios: ['Financial ratios', 'Current ratio = current assets / current liabilities (above 1 means short-term cover). Quick ratio = (current assets - inventory) / current liabilities. Net margin = net profit / revenue. Return on assets and return on equity are annual only for an actual full-year period; otherwise they are labelled period, not annualised, with no annual grade. Liquidity ratios are not computed while current/non-current classification is incomplete. Receivables days use the actual period days; 365 is never assumed.'],
    tools: ['What each tool does', 'Comprehensive report: statements, cost centers, partners, depreciation and the owner summary. Expenses report: coloured analysis and dashboard. Notes: duplicates and unusual entries. Follow-up: monthly depreciation, prepayments, accruals, custodies and overdue partners. Contracts: contract value, billed, cost, profit and completion by linking. Dashboard: project profitability. Customers and suppliers: balances and ageing. Inventory: balance, turnover and dead stock. Account statements, reconciliation and file linking. General import, invoice reading and the AI assistant. Feasibility comes in two tools: simplified with ready templates, and detailed; both work and their links stay as they are until the officially approved one is chosen. Daftra and Qoyod connection from settings. Every tool takes its figures from the same loaded entries and the chosen filter.'],
    accept: ['Accepting and relying on the figures', 'Before relying on any report: check debit = credit, review the warnings (unclassified, unlinked, duplicates, missing depreciation), confirm the period filter is the one you want, and compare the owner, accountant and audit figures — they must agree. Try data with a known result first. The tool publishes and sends nothing on its own. Writing to Daftra is disabled in this version, so nothing is sent to it at all; external AI runs only on your key and at your request, sending the provider only what you ask it to read.']
  };
  const fmt = n => H().fmt(n);
  const num = v => v === null || v === undefined ? T('غير متاح', 'n/a') : fmt(v);
  const pc = v => v === null || v === undefined ? T('غير متاح', 'n/a') : v + '%';
  function autoAnalysis() {
    let A = null; try { A = window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { A = null; }
    if (!A) { window.__GAEXPORT = []; return '<div class="card" style="border:2px dashed #b45309"><h3>📊 ' + T('التحليل المالي', 'Financial analysis') + '</h3>' +
      '<p style="line-height:1.9">' + T('حمّل بياناتك أو اسحب من دفترة وسيظهر التحليل تلقائيًا هنا من نفس أرقام التقرير الشامل، بدون إدخال يدوي.', 'Load your data or pull from Daftra and the analysis appears here automatically.') + '</p>' +
      '<button class="b g" data-guide-go="conn">🔌 ' + T('سحب من دفترة', 'Pull from Daftra') + '</button> <button class="b" data-guide-go="files">📁 ' + T('الملفات المحمّلة', 'Loaded files') + '</button></div>'; }
    let inv = null; try { inv = window.__INVANALYSIS && window.__INVANALYSIS(); } catch (e) { inv = null; }
    const X = []; // export rows: EVERY section/table on the page, same titles, same totals
    const plain = v => String(v === null || v === undefined ? '' : v).replace(/<[^>]*>/g, '');
    const yl = A.yearList || [], Y = A.years || {};
    const sel = window.__GAYEARS || {};
    let y2 = Y[sel.y2] ? sel.y2 : yl[yl.length - 1], y1 = Y[sel.y1] && sel.y1 !== y2 ? sel.y1 : yl.filter(y => y !== y2).pop();
    const Y1 = y1 ? Y[y1] : null, Y2 = y2 ? Y[y2] : null;
    const yLab = o => o ? o.y + (o.partial ? ' (' + T('حتى تاريخه', 'year to date') + T('، ', ', ') + o.months + ' ' + T('شهر', 'months') + ')' : '') : '';
    const tbl = (head, rows) => '<div style="overflow-x:auto;margin:6px 0 14px"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:520px"><thead><tr>' + head.map(h => '<th style="background:#14285a;color:#fff;padding:7px;text-align:start;white-space:nowrap">' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map((r, i) => '<tr style="background:' + (i % 2 ? '#f4f6fb' : '#fff') + '">' + r.map(c => '<td style="padding:6px 7px;border-bottom:1px solid #e3e7f0;vertical-align:top">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    const sec = (t, b) => '<h4 style="color:#14285a;border-inline-start:5px solid #ff7f0e;padding-inline-start:8px;margin:18px 0 6px">' + t + '</h4>' + b;
    const bd = v => '<bdi dir="ltr">' + v + '</bdi>';
    const chg = (a, b) => { if (a === null || a === undefined || b === null || b === undefined) return ['—', '—']; const d = Math.round((b - a) * 100) / 100; const p = a !== 0 ? Math.round(d / Math.abs(a) * 1000) / 10 : null;
      return [bd((d > 0 ? '+' : '') + fmt(d)), p === null ? '—' : bd((p > 0 ? '+' : '') + p + '%')]; };
    const upDown = (a, b, goodUp, what) => { if (a === null || b === null || a === undefined || b === undefined) return T('لا توجد مقارنة كافية.', 'No comparison available.');
      const d = b - a; if (Math.abs(d) < 0.005) return what + T(' ثابت تقريبًا بين السنتين.', ' broadly flat.');
      const good = (d > 0) === goodUp; return what + (d > 0 ? T(' ارتفع', ' rose') : T(' انخفض', ' fell')) + (good ? T('، وده اتجاه إيجابي.', ', a positive direction.') : T('، وده اتجاه يحتاج انتباه.', ', needs attention.')); };
    // comparison table: rows [label, v1, v2, isPct, interp]
    const cmpTbl = (title, rows) => { X.push([title]); X.push([T('البند', 'Item'), Y1 ? yLab(Y1) : '—', yLab(Y2), T('الفرق', 'Difference'), T('نسبة التغير', 'Change %'), T('التفسير', 'Interpretation')]);
      const body = rows.map(r => { const c = Y1 ? chg(r[1], r[2]) : ['—', '—']; const f = v => v === null || v === undefined ? T('غير متاح', 'n/a') : bd(r[3] ? v + '%' : fmt(v));
        const xv = v => v === null || v === undefined ? T('غير متاح', 'n/a') : v;
        X.push([r[0], Y1 ? xv(r[1]) : '—', xv(r[2]), Y1 && r[1] != null && r[2] != null ? Math.round((r[2] - r[1]) * 100) / 100 : '—', Y1 && r[1] != null && r[2] != null && r[1] !== 0 ? Math.round((r[2] - r[1]) / Math.abs(r[1]) * 1000) / 10 + '%' : '—', r[4] || '']);
        return ['<b>' + r[0] + '</b>', Y1 ? f(r[1]) : '—', f(r[2]), c[0], c[1], r[4] || '']; });
      return sec(title, tbl([T('البند', 'Item'), Y1 ? yLab(Y1) : '—', yLab(Y2), T('الفرق', 'Difference'), T('نسبة التغير', 'Change %'), T('التفسير', 'Interpretation')], body)); };
    const G = { s: [T('قوي', 'Strong'), '#0b6e4f'], m: [T('متوسط', 'Moderate'), '#b45309'], w: [T('ضعيف', 'Weak'), '#c2185b'], n: [T('غير متاح', 'n/a'), '#7f7f7f'] };
    const badge = g => '<span style="background:' + g[1] + ';color:#fff;border-radius:10px;padding:1px 9px;font-size:11px;white-space:nowrap">' + g[0] + '</span>';
    const grade = (v, hi, mid, invert) => v === null || v === undefined ? G.n : invert ? (v <= hi ? G.s : v <= mid ? G.m : G.w) : (v >= hi ? G.s : v >= mid ? G.m : G.w);
    // ratio rows [name, value, display, benchmark, grade, interpretation]
    const ratioTbl = (title, rows) => { X.push([title]); X.push([T('النسبة', 'Ratio'), T('القيمة', 'Value'), T('المعيار/المقارنة', 'Benchmark'), T('التقييم', 'Grade'), T('التفسير', 'Interpretation')]);
      rows.forEach(r => X.push([r[0], r[1] === null || r[1] === undefined ? T('غير متاح', 'n/a') : plain(r[2]), r[3], r[4][0], r[5]]));
      return sec(title, tbl([T('النسبة', 'Ratio'), T('القيمة', 'Value'), T('المعيار/المقارنة', 'Benchmark'), T('التقييم', 'Grade'), T('التفسير', 'Interpretation')],
        rows.map(r => ['<b>' + r[0] + '</b>', r[1] === null || r[1] === undefined ? T('غير متاح', 'n/a') : bd(r[2]), r[3], badge(r[4]), r[5]]))); };
    const naWhy = T('غير محسوبة لعدم اكتمال البيانات أو التصنيف، فلا حكم عليها.', 'Not computed: data/classification incomplete.');
    const card = (t, v, c, sub) => '<div style="flex:1;min-width:150px;background:' + c + ';color:#fff;border-radius:10px;padding:12px 14px"><div style="font-size:12px;opacity:.92">' + t + '</div><div style="font-size:20px;font-weight:700">' + bd(v) + '</div>' + (sub ? '<div style="font-size:11px;opacity:.92">' + sub + '</div>' : '') + '</div>';
    // Canonical name everywhere: menu = page title = print title = CSV title.
    X.push([T('📊 التحليل المالي', '📊 Financial analysis')]);
    X.push([T('الفترة', 'Period'), A.from + ' → ' + A.to, T('عدد السطور', 'Lines'), A.lines]);
    let h = '<div class="card" id="ga-root"><h3>📊 ' + T('التحليل المالي', 'Financial analysis') + '</h3>' +
      '<p class="muted">' + T('التحليل المالي من تقاريرك (تلقائي)، من نفس قيود وفترة التقرير الشامل: ', 'Financial analysis from your reports (automatic), same entries and period as the comprehensive report: ') + bd(esc(A.from) + ' → ' + esc(A.to)) + ' · ' + A.lines + ' ' + T('سطر. الأرقام مطابقة للتقرير الشامل. المقارنة السنوية من كل القيود المحمّلة، والمركز المالي ختامي كل سنة.', 'lines. Figures match the comprehensive report. Year comparison uses all loaded entries; balance sheet is each year-end closing.') + '</p>';
    // Export/print buttons always show, even with a single year loaded.
    h += '<div class="row noprint" style="gap:8px;flex-wrap:wrap;align-items:center">' +
      (yl.length > 1 ? '<label><b>' + T('سنة المقارنة', 'Comparison year') + '</b> <select id="ga-y1">' + yl.filter(y => y !== y2).map(y => '<option value="' + y + '"' + (y === y1 ? ' selected' : '') + '>' + yLab(Y[y]) + '</option>').join('') + '</select></label>' +
      '<label><b>' + T('السنة الحالية', 'Current year') + '</b> <select id="ga-y2">' + yl.map(y => '<option value="' + y + '"' + (y === y2 ? ' selected' : '') + '>' + yLab(Y[y]) + '</option>').join('') + '</select></label>' : '') +
      '<button class="b" id="ga-xls">⬇ ' + T('تنزيل CSV (كل الجداول)', 'Download CSV (all tables)') + '</button><button class="b" id="ga-pdf">🖨 ' + T('طباعة / PDF', 'Print / PDF') + '</button></div>' +
      (Y2 && Y2.partial ? '<p style="color:#b45309;line-height:1.8">⚠ ' + T('سنة ' + Y2.y + ' جزئية حتى ' + Y2.lastDate + ' (' + Y2.months + ' شهر من القيود المحمّلة)، فمقارنتها بسنة كاملة ليست على نفس الأساس ولا تُعمَّم على السنة كلها.', 'Year ' + Y2.y + ' is partial; comparison is not like-for-like and is not annualised.') + '</p>' : '');
    if (Y2 && Y2.partial) X.push([T('تنبيه', 'Note'), T('سنة ' + Y2.y + ' جزئية حتى ' + Y2.lastDate + ' (' + Y2.months + ' شهر)، فالمقارنة ليست على نفس الأساس ولا تُعمَّم.', 'Year ' + Y2.y + ' is partial to ' + Y2.lastDate + ' (' + Y2.months + ' months); comparison is not like-for-like and is not annualised.')]);
    // performance summary
    // Qualification gates (root rule): unclassified current/non-current balances block every
    // liquidity verdict; ROA/ROE/turnover grades are annual only for an actual ~1-year period,
    // otherwise the figure is labelled period/non-annualized with no annual grade.
    const liqBlocked = Math.abs(A.unclL || 0) > 0.01 || Math.abs(A.unclA || 0) > 0.01;
    const curR = liqBlocked ? null : A.currentRatio, quickR = liqBlocked ? null : A.quickRatio, cashR = liqBlocked ? null : A.cashRatio;
    const liqWhy = T('غير متاح: فيه خصوم/أصول غير مصنفة متداول/غير متداول (خصوم ' + fmt(A.unclL || 0) + '، أصول ' + fmt(A.unclA || 0) + ') فلا حكم سيولة حتى يكتمل التصنيف.', 'Unavailable: unclassified current/non-current balances block any liquidity verdict.');
    const pDays = (A.from && A.to && /^\d{4}-\d{2}-\d{2}$/.test(A.from) && /^\d{4}-\d{2}-\d{2}$/.test(A.to)) ? Math.round((Date.parse(A.to) - Date.parse(A.from)) / 86400000) + 1 : null;
    const annual = pDays !== null && pDays >= 350 && pDays <= 366 && !(Y2 && Y2.partial);
    const perLab = pDays ? T('فترة ' + pDays + ' يوم، غير محوّلة لسنوي ولا درجة سنوية', pDays + '-day period, not annualized, no annual grade') : T('فترة غير مثبتة الأيام، غير محوّلة لسنوي ولا درجة سنوية', 'period length unproven, not annualized, no annual grade');
    const arDays = pDays ? A.arDays : null; // actual-period basis from the report; unknown period => unavailable, never assume 365
    const liqG = liqBlocked ? G.n : grade(curR, 2, 1), profG = A.ni < 0 ? G.w : grade(A.margin, 15, 5), debtG = A.equity <= 0 ? G.w : grade(A.liabAssets, 40, 65, true);
    const cards = [
      [T('الإيرادات', 'Revenue'), A.rev, '#2ca02c', Y1 && Y2 ? T('مقابل', 'vs') + ' ' + (Y1.rev === null || Y1.rev === undefined ? T('غير متاح', 'n/a') : fmt(Y1.rev)) + ' ' + T('في', 'in') + ' ' + Y1.y : ''],
      [(A.opProfit || 0) >= 0 ? T('الربح من التشغيل', 'Operating profit') : T('الخسارة من التشغيل', 'Operating loss'), A.opProfit || 0, (A.opProfit || 0) >= 0 ? '#0b6e4f' : '#c2185b', Math.abs(A.otherNet || 0) < 0.005 ? T('= الصافي (مفيش أخرى)', '= net (no other)') : T('أخرى صافي', 'other net') + ' ' + fmt(A.otherNet)],
      [A.ni >= 0 ? T('صافي الربح', 'Net profit') : T('صافي الخسارة', 'Net loss'), A.ni, A.ni >= 0 ? '#0b6e4f' : '#c2185b', T('الهامش', 'margin') + ' ' + pc(A.margin)],
      [T('إجمالي الأصول', 'Total assets'), A.assets, '#1f77b4', T('الالتزامات', 'liabilities') + ' ' + fmt(A.liab)],
      [T('حقوق الملكية', 'Equity'), A.equity, '#14285a', T('شاملة نتيجة الفترة', 'incl. period result')]];
    X.push([T('ملخص الأرقام', 'Headline figures')]); X.push([T('البند', 'Item'), T('القيمة', 'Value'), T('ملحوظة', 'Note')]);
    cards.forEach(c => X.push([c[0], c[1], c[3]]));
    h += sec(T('ملخص الأرقام', 'Headline figures'), '') + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">' + cards.map(c => card(c[0], fmt(c[1]), c[2], c[3])).join('') + '</div>';
    const bullets = [
      [T('الربحية', 'Profitability'), profG, A.ni >= 0 ? T('الشركة رابحة بهامش ' + pc(A.margin) + ' من الإيرادات.', 'Profitable at a ' + pc(A.margin) + ' margin.') : T('الشركة خسرانة ' + fmt(-A.ni) + '، والمصروفات ' + pc(A.expRatio) + ' من الإيرادات.', 'Loss-making; expenses are ' + pc(A.expRatio) + ' of revenue.')],
      [T('السيولة', 'Liquidity'), liqG, curR === null || curR === undefined ? (liqBlocked ? liqWhy : naWhy) : T('نسبة التداول ' + curR + '، أي الأصول المتداولة تغطي الالتزامات المتداولة ' + curR + ' مرة.', 'Current ratio ' + A.currentRatio + ': current assets cover current liabilities ' + A.currentRatio + ' times.')],
      [T('المديونية', 'Leverage'), debtG, A.equity <= 0 ? T('حقوق الملكية سالبة أو صفر، وده خطر مالي يحتاج معالجة قبل أي توسع.', 'Equity is zero/negative: a financial risk to fix before any expansion.') : T('الالتزامات ' + pc(A.liabAssets) + ' من الأصول، والباقي ممول من حقوق الملكية.', 'Liabilities fund ' + pc(A.liabAssets) + ' of assets; the rest is equity-funded.')]];
    if (Y1 && Y2) bullets.push([T('الاتجاه', 'Trend'), null, upDown(Y1.rev, Y2.rev, true, T('الإيراد', 'Revenue')) + ' ' + upDown(Y1.ni, Y2.ni, true, T('صافي النتيجة', 'Net result')) + (Y2.partial ? ' ' + T('(مع مراعاة أن ' + Y2.y + ' جزئية)', '(noting ' + Y2.y + ' is partial)') : '')]);
    X.push([T('خلاصة تفسير الأداء', 'Performance summary')]); X.push([T('المحور', 'Area'), T('التقييم', 'Grade'), T('التفسير', 'Interpretation')]);
    bullets.forEach(b => X.push([b[0], b[1] ? b[1][0] : '', b[2]]));
    h += sec(T('خلاصة تفسير الأداء', 'Performance summary'), '<ul style="line-height:2;margin:0;padding-inline-start:20px">' +
      bullets.map(b => '<li>' + b[0] + (b[1] ? ' ' + badge(b[1]) : '') + ' — ' + b[2] + '</li>').join('') + '</ul>');
    if (Y2) {
      h += cmpTbl(T('قائمة الدخل والهامش — مقارنة السنوات', 'Income statement — year comparison'), [
        [T('الإيرادات', 'Revenue'), Y1 && Y1.rev, Y2.rev, 0, upDown(Y1 && Y1.rev, Y2.rev, true, T('الإيراد', 'Revenue'))],
        [T('المصروفات', 'Expenses'), Y1 && Y1.exp, Y2.exp, 0, upDown(Y1 && Y1.exp, Y2.exp, false, T('المصروف', 'Expenses'))],
        [(Y2.opProfit||0) >= 0 ? T('الربح من التشغيل', 'Operating profit') : T('الخسارة من التشغيل', 'Operating loss'), Y1 && Y1.opProfit, Y2.opProfit, 0, upDown(Y1 && Y1.opProfit, Y2.opProfit, true, T('نتيجة التشغيل', 'Operating result'))],
        [T('إيرادات أخرى', 'Other income'), Y1 && Y1.otherRev, Y2.otherRev, 0, upDown(Y1 && Y1.otherRev, Y2.otherRev, true, T('الإيرادات الأخرى', 'Other income'))],
        [T('مصروفات أخرى', 'Other expenses'), Y1 && Y1.otherExp, Y2.otherExp, 0, upDown(Y1 && Y1.otherExp, Y2.otherExp, false, T('المصروفات الأخرى', 'Other expenses'))],
        [Y2.ni >= 0 ? T('صافي الربح', 'Net profit') : T('صافي الخسارة', 'Net loss'), Y1 && Y1.ni, Y2.ni, 0, upDown(Y1 && Y1.ni, Y2.ni, true, T('صافي النتيجة', 'Net result'))],
        [T('هامش صافي الربح', 'Net margin'), Y1 && Y1.margin, Y2.margin, 1, T('كل 100 إيراد يتبقى منها ' + (Y2.margin === null ? '—' : Y2.margin) + ' صافي ربح.', 'Net kept per 100 of revenue.')],
        [T('المصروفات / الإيرادات', 'Expenses / revenue'), Y1 && Y1.expRatio, Y2.expRatio, 1, Y2.expRatio !== null && Y2.expRatio > 100 ? T('المصروفات أكبر من الإيرادات: خسارة تشغيلية.', 'Expenses exceed revenue.') : T('نسبة المصروف من كل إيراد؛ الأقل أفضل.', 'Lower is better.')]
      ]);
      [Y1, Y2].forEach(Y => { if (Y && Y.naReason) { X.push([T('تنبيه', 'Note'), Y.naReason]); h += '<p style="color:#b45309;line-height:1.8">⚠ ' + esc(Y.naReason) + '</p>'; } else if (Y && Y.src && /ميزان|قائمة دخل|Trial|Income statement/.test(Y.src)) { X.push([T('مصدر قائمة دخل ', 'Income source ') + Y.y, Y.src]); h += '<p class="muted" style="line-height:1.8">' + T('مصدر قائمة دخل ', 'Income source ') + Y.y + ': ' + esc(Y.src) + T(' لأن قيود الإيرادات/المصروفات بتاريخ السنة غير موجودة في السحب (القيود تراكمية أو بتاريخ سنة لاحقة).', ' because dated entries for that year are absent from the pull.') + '</p>'; } });
      h += cmpTbl(T('المركز المالي الختامي — مقارنة السنوات', 'Balance sheet closing — year comparison'), [
        [T('إجمالي الأصول', 'Total assets'), Y1 && Y1.assets, Y2.assets, 0, upDown(Y1 && Y1.assets, Y2.assets, true, T('الأصول', 'Assets'))],
        [T('منها: مجمع الإهلاك (يُخصم من الأصول الثابتة، إيضاح ٧)', 'Of which: accumulated depreciation (deducted, note 7)'), Y1 && Y1.accDep, Y2.accDep, 0, T('الأصول الثابتة في صلب الميزانية بالصافي؛ التكلفة والمجمع في الإيضاحات (IAS 16).', 'PPE net on the face; cost and accumulated depreciation in notes (IAS 16).')],
        [T('إجمالي الالتزامات', 'Total liabilities'), Y1 && Y1.liab, Y2.liab, 0, upDown(Y1 && Y1.liab, Y2.liab, false, T('الالتزامات', 'Liabilities'))],
        [T('حقوق الملكية شاملة النتائج', 'Equity incl. results'), Y1 && Y1.equity, Y2.equity, 0, upDown(Y1 && Y1.equity, Y2.equity, true, T('حقوق الملكية', 'Equity'))],
        [T('الالتزامات / الأصول', 'Liabilities / assets'), Y1 && Y1.liabAssets, Y2.liabAssets, 1, T('نسبة تمويل الأصول بالديون؛ الأقل أأمن.', 'Share of assets funded by debt; lower is safer.')]
      ]);
    }
    const posRows = [
      [T('الأصول المتداولة', 'Current assets'), A.currA, T('تتحول لنقدية خلال سنة: نقدية وعملاء ومخزون ومقدم.', 'Convertible to cash within a year.')],
      [T('الأصول الثابتة/غير المتداولة', 'Fixed assets'), A.fixedA, T('سيارات ومعدات ومباني بعد مجمع الإهلاك.', 'Fixed assets net of depreciation.')]];
    if (Math.abs(A.unclA || 0) > 0.01) posRows.push([T('أصول غير مصنفة متداول/غير متداول', 'Unclassified assets (current/non-current)'), A.unclA, T('تصنيفها ناقص في دليل الحسابات، فلا حكم سيولة.', 'Classification incomplete, so no liquidity verdict.')]);
    posRows.push(
      [T('إجمالي الأصول', 'Total assets'), A.assets, T('متداولة + ثابتة + غير مصنفة.', 'Current + fixed + unclassified.')],
      [T('النقدية والبنك', 'Cash and bank'), A.cash, A.cash < 0 ? T('سالب: سحب على المكشوف أو خطأ تصنيف، راجع القيود.', 'Negative: overdraft or misclassification.') : T('المتاح فورًا للسداد.', 'Immediately available.')],
      [T('العملاء (ذمم مدينة)', 'Receivables'), A.receivables, T('مستحق من العملاء لم يُحصَّل بعد.', 'Owed by clients, not yet collected.')],
      [T('المخزون بالدفتر', 'Inventory (ledger)'), A.inventory, T('قيمة المخزون في القيود؛ قارنها بتحليل المخزون الفعلي.', 'Ledger inventory value.')],
      [T('رأس المال العامل', 'Working capital'), A.wc, A.wc >= 0 ? T('موجب: المتداول يغطي الالتزامات القصيرة.', 'Positive: covers short-term liabilities.') : T('سالب: عجز سيولة قصير الأجل.', 'Negative: short-term liquidity gap.')],
      [T('الالتزامات المتداولة', 'Current liabilities'), A.currL, T('مستحقة خلال سنة: موردون وضريبة ومستحقات.', 'Due within a year.')],
      [T('الالتزامات طويلة الأجل', 'Long-term liabilities'), A.longL, T('قروض وتمويل طويل الأجل.', 'Long-term loans/financing.')]);
    if (Math.abs(A.unclL || 0) > 0.01) posRows.push([T('التزامات غير مصنفة متداول/غير متداول', 'Unclassified liabilities (current/non-current)'), A.unclL, T('تصنيفها ناقص في دليل الحسابات، فلا حكم سيولة.', 'Classification incomplete, so no liquidity verdict.')]);
    posRows.push(
      [T('إجمالي الالتزامات', 'Total liabilities'), A.liab, T('متداولة + طويلة الأجل + غير مصنفة.', 'Current + long-term + unclassified.')],
      [T('حقوق الملكية شاملة نتيجة الفترة', 'Equity incl. period result'), A.equity, T('الأصول − الالتزامات.', 'Assets − liabilities.')]);
    X.push([T('تفصيل المركز المالي الحالي', 'Current position detail')]); X.push([T('البند', 'Item'), T('القيمة', 'Value'), T('التفسير', 'Interpretation')]);
    posRows.forEach(r => X.push([r[0], r[1], r[2]]));
    h += sec(T('تفصيل المركز المالي الحالي', 'Current position detail'), tbl([T('البند', 'Item'), T('القيمة', 'Value'), T('التفسير', 'Interpretation')],
      posRows.map(r => [/^إجمالي|^Total/.test(r[0]) ? '<b>' + r[0] + '</b>' : r[0], bd(fmt(r[1])), r[2]])));
    if (Math.abs(A.unclA) > 0.01 || Math.abs(A.unclL) > 0.01) { const w = T('فيه أرصدة مش مصنفة متداول/غير متداول (أصول ' + fmt(A.unclA) + '، التزامات ' + fmt(A.unclL) + ')، فنسب السيولة غير محسوبة لحد ما التصنيف يكتمل في دليل الحسابات.', 'Unclassified balances exist (assets ' + fmt(A.unclA) + ', liabilities ' + fmt(A.unclL) + '), so liquidity ratios are not computed until classification is complete.');
      X.push([T('تنبيه', 'Note'), w]); h += '<p style="color:#b45309;line-height:1.8">⚠ ' + w + '</p>'; }
    h += ratioTbl(T('نسب السيولة', 'Liquidity ratios'), [
      [T('نسبة التداول', 'Current ratio'), curR, curR, T('أعلى من 2 قوي، 1–2 متوسط، أقل من 1 ضعيف', '>2 strong, 1–2 moderate, <1 weak'), liqG, curR === null || curR === undefined ? (liqBlocked ? liqWhy : naWhy) : curR >= 1 ? T('الأصول المتداولة تغطي الالتزامات المتداولة.', 'Current assets cover current liabilities.') : T('الأصول المتداولة لا تكفي لسداد الالتزامات القصيرة.', 'Current assets do not cover short-term liabilities.')],
      [T('النسبة السريعة', 'Quick ratio'), quickR, quickR, T('أعلى من 1 قوي', '>1 strong'), liqBlocked ? G.n : grade(quickR, 1, 0.7), quickR === null || quickR === undefined ? (liqBlocked ? liqWhy : naWhy) : T('السيولة بدون الاعتماد على بيع المخزون.', 'Liquidity without relying on inventory sales.')],
      [T('نسبة النقدية', 'Cash ratio'), cashR, cashR, T('أعلى من 0.5 مريح', '>0.5 comfortable'), liqBlocked ? G.n : grade(cashR, 0.5, 0.2), cashR === null || cashR === undefined ? (liqBlocked ? liqWhy : naWhy) : T('النقدية الجاهزة مقابل الالتزامات القصيرة.', 'Ready cash vs short-term liabilities.')]
    ]);
    h += ratioTbl(T('نسب المديونية', 'Leverage ratios'), [
      [T('الالتزامات / الأصول', 'Liabilities / assets'), A.liabAssets, pc(A.liabAssets), T('أقل من 40% قوي، 40–65% متوسط، أعلى ضعيف', '<40% strong'), debtG, A.liabAssets === null ? naWhy : T('كل 100 أصول ممولة بـ' + A.liabAssets + ' التزامات.', 'Debt-funded share of assets.')],
      [T('الالتزامات / حقوق الملكية', 'Debt / equity'), A.debtEquity, A.debtEquity, T('أقل من 1 أأمن', '<1 safer'), A.equity <= 0 ? G.w : grade(A.debtEquity, 0.7, 1.5, true), A.equity <= 0 ? T('حقوق الملكية سالبة: النسبة لا تُفسَّر، والوضع خطر.', 'Negative equity: ratio not meaningful.') : T('مقابل كل 1 حقوق ملكية يوجد ' + A.debtEquity + ' التزامات.', 'Liabilities per 1 of equity.')]
    ]);
    h += ratioTbl(T('نسب الربحية', 'Profitability ratios'), [
      [T('هامش صافي الربح', 'Net margin'), A.margin, pc(A.margin), T('أعلى من 15% قوي، 5–15% متوسط', '>15% strong'), profG, A.margin === null ? naWhy : A.margin < 0 ? T('خسارة: المصروفات تتجاوز الإيرادات.', 'Loss: expenses exceed revenue.') : T('الصافي المتبقي من كل إيراد.', 'Net kept from revenue.')],
      [T('هامش مجمل الربح', 'Gross margin'), A.grossMargin, pc(A.grossMargin), T('حسب النشاط', 'Industry-dependent'), grade(A.grossMargin, 30, 15), A.grossMargin === null ? T('غير متاح: لا توجد تكلفة مبيعات مصنفة في القيود.', 'No classified COGS in entries.') : T('بعد تكلفة المبيعات وقبل المصروفات الإدارية.', 'After COGS, before overheads.')],
      [T('العائد على الأصول', 'Return on assets (ROA)') + (annual ? '' : ' (' + perLab + ')'), A.roa, pc(A.roa), annual ? T('أعلى من 10% قوي (سنوي)', '>10% strong (annual)') : perLab, annual ? grade(A.roa, 10, 3) : G.n, A.roa === null ? naWhy : T('ربح كل 100 مستثمرة في الأصول' + (annual ? '.' : ' عن ' + perLab + '.'), 'Profit per 100 of assets.')],
      [T('العائد على حقوق الملكية', 'Return on equity (ROE)') + (annual ? '' : ' (' + perLab + ')'), A.roe, pc(A.roe), annual ? T('أعلى من 15% قوي (سنوي)', '>15% strong (annual)') : perLab, (A.equity <= 0 || !annual) ? G.n : grade(A.roe, 15, 5), A.equity <= 0 ? T('غير قابل للتفسير مع حقوق ملكية سالبة.', 'Not meaningful with negative equity.') : T('عائد أصحاب رأس المال على أموالهم.', 'Owners return on their capital.')]
    ]);
    h += ratioTbl(T('نسب الكفاءة والدوران', 'Efficiency ratios'), [
      [T('دوران الأصول', 'Asset turnover') + (annual ? '' : ' (' + perLab + ')'), A.assetTurn, A.assetTurn, annual ? T('أعلى من 1 قوي (سنوي)', '>1 strong (annual)') : perLab, annual ? grade(A.assetTurn, 1, 0.5) : G.n, A.assetTurn === null ? naWhy : T('كل 1 أصول يولّد ' + A.assetTurn + ' إيراد في الفترة.', 'Revenue generated per 1 of assets.')],
      [T('أيام تحصيل العملاء', 'Receivables days') + (pDays ? ' (' + T('على فترة فعلية ' + pDays + ' يوم', 'actual ' + pDays + '-day period') + ')' : ''), arDays, arDays === null || arDays === undefined ? null : arDays + ' ' + T('يوم', 'days'), T('أقل من 45 يوم قوي، حتى 90 متوسط', '<45 days strong'), grade(arDays, 45, 90, true), arDays === null || arDays === undefined ? T('غير متاح: أيام الفترة الفعلية غير مثبتة من فلتر التقرير، فلا نفترض 365.', 'Unavailable: actual period days unproven; 365 is not assumed.') : arDays > 90 ? T('التحصيل بطيء: فلوس محبوسة عند العملاء.', 'Slow collection: cash trapped with clients.') : T('متوسط مدة انتظار تحصيل الفواتير.', 'Average collection wait.')],
      [T('دوران المخزون', 'Inventory turnover'), A.invTurn, A.invTurn === null ? null : A.invTurn + (A.invDays ? ' (' + A.invDays + ' ' + T('يوم', 'days') + ')' : ''), T('أعلى من 6 قوي، 3–6 متوسط', '>6 strong'), grade(A.invTurn, 6, 3), A.invTurn === null ? T('غير متاح: يحتاج تكلفة مبيعات ومخزون دفتري موجب.', 'Needs COGS and positive inventory.') : T('عدد مرات بيع المخزون في الفترة؛ الأعلى أسرع.', 'Times inventory sold; higher is faster.')]
    ]);
    if (Y1 && Y2) h += cmpTbl(T('مقارنة النسب بين السنتين', 'Ratio comparison'), [
      [T('هامش صافي الربح', 'Net margin'), Y1.margin, Y2.margin, 1, upDown(Y1.margin, Y2.margin, true, T('الهامش', 'Margin'))],
      [T('العائد على الأصول', 'Return on assets (ROA)'), Y1.roa, Y2.roa, 1, upDown(Y1.roa, Y2.roa, true, T('العائد على الأصول', 'ROA'))],
      [T('العائد على حقوق الملكية', 'Return on equity (ROE)'), Y1.roe, Y2.roe, 1, upDown(Y1.roe, Y2.roe, true, T('العائد على حقوق الملكية', 'ROE'))],
      [T('الالتزامات / الأصول', 'Liabilities / assets'), Y1.liabAssets, Y2.liabAssets, 1, upDown(Y1.liabAssets, Y2.liabAssets, false, T('المديونية', 'Leverage'))]
    ]);
    // cost centers comparison: ALL centers incl. unallocated; absent prior year = — never fake 0.
    // Completeness gate: unallocated revenue/cost share + implausible margin => recorded
    // profit is NOT presented as real profit.
    const ccNames = [...new Set([].concat(Y1 ? Y1.cc.map(c => c.name) : [], Y2 ? Y2.cc.map(c => c.name) : [], (A.ccList || []).map(c => c.name)))];
    if (ccNames.length) { const get = (o, n) => o ? (o.cc.find(c => c.name === n) || null) : null;
      const NOCCN = T('بدون مركز تكلفة', 'No cost center');
      const chk2 = (Y2 && Y2.ccCheck) || null, chk1 = (Y1 && Y1.ccCheck) || null;
      const incomplete = !!(chk2 && ((chk2.unallocCostPct !== null && chk2.unallocCostPct > 10) || (chk2.unallocRevPct !== null && chk2.unallocRevPct > 10)));
      const rows = ccNames.map(n => { const a = get(Y1, n), b = get(Y2, n) || (A.ccList || []).find(c => c.name === n) || null;
        return [n, a, b || { rev: 0, cost: 0, profit: 0 }, !!b]; }).sort((p, q) => (p[0] === NOCCN) - (q[0] === NOCCN) || q[2].profit - p[2].profit);
      const ccHead = [T('مركز التكلفة', 'Cost center'), (Y1 ? yLab(Y1) : '—') + ' ' + T('ربح مسجل', 'recorded profit'), yLab(Y2) + ' ' + T('ربح مسجل', 'recorded profit'), T('الفرق', 'Difference'), T('إيراد ' + (Y2 ? Y2.y : ''), 'Revenue ' + (Y2 ? Y2.y : '')), T('تكلفة ' + (Y2 ? Y2.y : ''), 'Cost ' + (Y2 ? Y2.y : '')), T('التفسير', 'Interpretation')];
      X.push([T('مراكز التكلفة — ربحية ومقارنة', 'Cost centers — profitability and comparison')]); X.push(ccHead);
      const warnTxt = chk2 ? T('فحص الاكتمال ' + Y2.y + ': إيراد بدون مركز ' + fmt(chk2.unallocRev) + (chk2.unallocRevPct !== null ? ' (' + chk2.unallocRevPct + '% من إيراد السنة)' : '') + '، وتكلفة بدون مركز ' + fmt(chk2.unallocCost) + (chk2.unallocCostPct !== null ? ' (' + chk2.unallocCostPct + '% من مصروفات السنة)' : '') + '. إجمالي المراكز + بدون مركز يطابق قائمة الدخل (فرق إيراد ' + fmt(chk2.tieRev) + '، فرق تكلفة ' + fmt(chk2.tieCost) + ').' + (incomplete ? ' ⚠ التوزيع ناقص: ربح كل مركز هنا «ربح مسجل على المركز» قبل التكاليف غير الموزعة، مش ربح حقيقي للمشروع، والهامش العالي علامة تكلفة ناقصة مش نجاح.' : '') + (chk2.approxSplit ? ' مراكز مشتركة في سحب قديم بلا نسب محفوظة وُزعت بالتساوي تقريبًا؛ اسحب القيود تاني عشان النسب الأصلية تدخل.' : '') + (chk2.reclassN ? ' أعيد تصنيف ' + chk2.reclassN + ' سطر تكلفة بمبلغ ' + fmt(chk2.reclassAmt) + ' لمركزه الصحيح بدليل من بيان القيد نفسه أو قاعدة موثقة (زي أفنان فاتورة 124 الموسومة وطن وبيانها التربية الإسلامية، وفينيل إبراهيم فهد بلا مركز)؛ الوسم الأصلي محفوظ في السطر والإجمالي ما اتغيرش.' : ''), 'Completeness check: unallocated revenue/cost shown; center profit is recorded profit before unallocated costs, not real project profit.') : '';
      if (warnTxt) X.push([T('تنبيه اكتمال', 'Completeness note'), warnTxt]);
      const mx = Math.max(...rows.map(q => Math.abs(q[2].profit)), 1);
      const body = rows.map(r => { const c = r[1] && r[3] ? chg(r[1].profit, r[2].profit) : ['—', '—'];
        const margin = r[2].rev > 0.01 ? r[2].profit / r[2].rev * 100 : null;
        const interp = r[0] === NOCCN ? T('⚠ غير موزع: إيراد وتكلفة بلا مركز، وده اللي ناقص من ربحية المراكز فوق.', 'Unallocated: missing from center profitability above.')
          : r[2].rev > 0.01 && r[2].cost <= 0.01 ? T('⚠ إيراد بلا تكلفة مسجلة على المركز: الهامش 100% وهمي، التكلفة غالبًا بدون مركز أو على مركز تاني. مش ربح حقيقي.', 'Revenue with no recorded center cost: 100% margin is not real profit.')
          : margin !== null && margin >= 50 ? T('⚠ هامش مسجل ' + (Math.round(margin * 10) / 10) + '% غير معقول لمقاولات/توريد وتركيب: التكلفة المسجلة على المركز ناقصة غالبًا (باقيها بدون مركز). ما يتقدمش كربح حقيقي لحد ما التكلفة تتربط.', 'Implausible recorded margin: center cost is incomplete, not real profit.')
          : r[2].rev === 0 && r[2].cost > 0 ? T('تكلفة بدون إيراد مسجل على المركز: راجع الربط أو الفوترة، أو الإيراد بدون مركز.', 'Cost with no recorded center revenue.')
          : r[2].profit < 0 ? T('خسارة مسجلة على المركز في السنة الحالية' + (incomplete ? ' (قبل غير الموزع).' : '.'), 'Recorded loss this year.')
          : T((incomplete ? 'ربح مسجل على المركز قبل غير الموزع؛ هامشه المسجل ' : 'رابح؛ هامشه ') + (margin !== null ? Math.round(margin * 10) / 10 + '%' : '—') + '.', 'Recorded profit before unallocated costs.');
        X.push([r[0], r[1] ? r[1].profit : '—', r[3] ? r[2].profit : '—', r[1] && r[3] ? Math.round((r[2].profit - r[1].profit) * 100) / 100 : '—', r[3] ? r[2].rev : '—', r[3] ? r[2].cost : '—', interp]);
        return ['<b>' + esc(r[0]) + '</b><div style="background:#eef1f6;border-radius:3px;margin-top:3px"><div style="height:7px;width:' + Math.max(1, Math.abs(r[2].profit) / mx * 100) + '%;background:' + (r[0] === NOCCN ? '#b45309' : r[2].profit >= 0 ? '#0b6e4f' : '#c2185b') + ';border-radius:3px"></div></div>',
          r[1] ? bd(fmt(r[1].profit)) : '—', r[3] ? bd(fmt(r[2].profit)) : '—', c[0], r[3] ? bd(fmt(r[2].rev)) : '—', r[3] ? bd(fmt(r[2].cost)) : '—', interp]; });
      const ccTot = [rows.reduce((a, r) => a + (r[1] ? r[1].profit : 0), 0), rows.reduce((a, r) => a + (r[3] ? r[2].profit : 0), 0), rows.reduce((a, r) => a + (r[3] ? r[2].rev : 0), 0), rows.reduce((a, r) => a + (r[3] ? r[2].cost : 0), 0)];
      X.push([T('إجمالي المراكز + بدون مركز (= قائمة الدخل)', 'Centers + unallocated (= income statement)'), Y1 ? Math.round(ccTot[0] * 100) / 100 : '—', Math.round(ccTot[1] * 100) / 100, Y1 ? Math.round((ccTot[1] - ccTot[0]) * 100) / 100 : '—', Math.round(ccTot[2] * 100) / 100, Math.round(ccTot[3] * 100) / 100, warnTxt]);
      body.push(['<b>' + T('إجمالي المراكز + بدون مركز (= قائمة الدخل)', 'Centers + unallocated (= income statement)') + '</b>', Y1 ? '<b>' + bd(fmt(ccTot[0])) + '</b>' : '—', '<b>' + bd(fmt(ccTot[1])) + '</b>', Y1 ? '<b>' + bd(fmt(ccTot[1] - ccTot[0])) + '</b>' : '—', '<b>' + bd(fmt(ccTot[2])) + '</b>', '<b>' + bd(fmt(ccTot[3])) + '</b>', '']);
      h += sec(T('مراكز التكلفة — ربحية ومقارنة', 'Cost centers — profitability and comparison'),
        (warnTxt ? '<p style="color:#b45309;line-height:1.9;font-size:13px">⚠ ' + esc(warnTxt) + '</p>' : '') +
        (Y1 && chk1 ? '<p class="muted" style="line-height:1.9;font-size:12px">' + esc(T('سنة المقارنة ' + Y1.y + ': إيراد بدون مركز ' + fmt(chk1.unallocRev) + (chk1.unallocRevPct !== null ? ' (' + chk1.unallocRevPct + '%)' : '') + ' وتكلفة بدون مركز ' + fmt(chk1.unallocCost) + (chk1.unallocCostPct !== null ? ' (' + chk1.unallocCostPct + '%)' : '') + '؛ مركز مش موجود في ' + Y1.y + ' بيظهر «—» مش صفر.', 'Prior year unallocated shown; absent center = —, not zero.')) + '</p>' : '') +
        tbl(ccHead, body));
    }
    if ((A.projects || []).length) { const pp = A.projects, ppc = v => v === null || v === undefined ? '—' : bd(v.toFixed(1) + '%');
      const ppHead = [T('المشروع / العقد', 'Project / contract'), T('العميل', 'Client'), T('قيمة العقد (بدون ضريبة)', 'Contract (ex-VAT)'), T('الفوترة / الإيراد', 'Billed / revenue'), T('الإيداعات / التحصيلات', 'Deposits / collections'), T('المصروف عليه', 'Spent'), T('الربح', 'Profit'), T('هامش الربح %', 'Margin %'), T('المتبقي من العقد', 'Remaining'), T('نسبة الإنجاز %', 'Progress %'), T('نسبة الصرف %', 'Spend %')];
      X.push([T('ربحية المشاريع والعقود', 'Project and contract profitability')]); X.push(ppHead);
      pp.forEach(r => X.push([r.project, r.client || '—', r.contract === null ? T('غير مسجلة', 'Not recorded') : r.contract, r.billed, r.collected === null ? '—' : r.collected, r.cost, r.profit, r.margin === null ? '—' : Math.round(r.margin * 10) / 10 + '%', r.remaining === null ? '—' : r.remaining, r.progress === null ? '—' : Math.round(r.progress * 10) / 10 + '%', r.spendPct === null || r.spendPct === undefined ? '—' : Math.round(r.spendPct * 10) / 10 + '%']));
      const sum = f => Math.round(pp.reduce((a, r) => a + (f(r) || 0), 0) * 100) / 100;
      const ppTot = [sum(r => r.contract), sum(r => r.billed), sum(r => r.collected), sum(r => r.cost), sum(r => r.profit), sum(r => r.remaining)];
      const ppMargin = ppTot[1] ? Math.round(ppTot[4] / ppTot[1] * 1000) / 10 + '%' : '—';
      X.push([T('إجمالي المشاريع والعقود المعروضة', 'Total of projects shown'), '', ppTot[0], ppTot[1], ppTot[2], ppTot[3], ppTot[4], ppMargin, ppTot[5], '', '']);
      const body = pp.map(r => ['<b>' + esc(r.project) + '</b>' + (r.warn ? '<div style="font-size:11px;color:#b45309">⚠ ' + esc(r.warn) + '</div>' : ''), esc(r.client || '—'), r.contract === null ? '<span style="color:#b45309">' + T('غير مسجلة', 'Not recorded') + '</span>' : bd(fmt(r.contract)), bd(fmt(r.billed)), r.collected === null ? '—' : bd(fmt(r.collected)), bd(fmt(r.cost)), bd(fmt(r.profit)), ppc(r.margin), r.remaining === null ? '—' : bd(fmt(r.remaining)), ppc(r.progress), ppc(r.spendPct)]);
      body.push(['<b>' + T('إجمالي المشاريع والعقود المعروضة', 'Total of projects shown') + '</b>', '', '<b>' + bd(fmt(ppTot[0])) + '</b>', '<b>' + bd(fmt(ppTot[1])) + '</b>', '<b>' + bd(fmt(ppTot[2])) + '</b>', '<b>' + bd(fmt(ppTot[3])) + '</b>', '<b>' + bd(fmt(ppTot[4])) + '</b>', '<b>' + bd(ppMargin) + '</b>', '<b>' + bd(fmt(ppTot[5])) + '</b>', '', '']);
      h += sec(T('ربحية المشاريع والعقود', 'Project and contract profitability'), tbl(ppHead, body)) +
        '<p style="font-size:12px;color:#555;line-height:1.9">' + T('نفس أرقام قسم ربحية المشاريع والعقود في التقرير الشامل: الربح = الفوترة − المصروف عليه، والهامش = الربح ÷ الفوترة، والمتبقي = قيمة العقد − الفوترة. قيمة العقد «غير مسجلة» تُضاف من صفحة العقود ولا تُخترع، ولا تدخل إجمالي قيمة العقود.', 'Same numbers as the comprehensive report project-profitability section: profit = billed − spent, margin = profit / billed, remaining = contract − billed. Unrecorded contract values are added on the contracts page, never invented, and are excluded from the contract total.') + '</p>'; }
    if (A.months.length > 1) { const ms = A.months, mx = Math.max(...ms.map(m => Math.abs(m.ni)), 1);
      const mHead = [T('الشهر', 'Month'), T('الإيرادات', 'Revenue'), T('المصروفات', 'Expenses'), T('الصافي', 'Net')];
      const mTot = [ms.reduce((a, m) => a + m.rev, 0), ms.reduce((a, m) => a + m.exp, 0), ms.reduce((a, m) => a + m.ni, 0)];
      X.push([T('الاتجاه الشهري (صافي النتيجة)', 'Monthly trend (net)')]); X.push(mHead);
      ms.forEach(m => X.push([m.m, m.rev, m.exp, m.ni]));
      X.push([T('إجمالي الشهور المعروضة', 'Total of months shown'), Math.round(mTot[0] * 100) / 100, Math.round(mTot[1] * 100) / 100, Math.round(mTot[2] * 100) / 100]);
      h += sec(T('الاتجاه الشهري (صافي النتيجة)', 'Monthly trend (net)'), ms.map(m => '<div style="display:flex;align-items:center;gap:8px;margin:3px 0;font-size:12px"><div style="width:70px">' + bd(m.m) + '</div><div style="flex:1;background:#eef1f6;border-radius:4px"><div style="height:15px;width:' + Math.max(1, Math.abs(m.ni) / mx * 100) + '%;background:' + (m.ni >= 0 ? '#2ca02c' : '#c2185b') + ';border-radius:4px"></div></div><div style="width:170px;text-align:end">' + bd(fmt(m.ni)) + ' · ' + T('إيراد', 'rev') + ' ' + bd(fmt(m.rev)) + '</div></div>').join('') +
        tbl(mHead, ms.map(m => [bd(m.m), bd(fmt(m.rev)), bd(fmt(m.exp)), bd(fmt(m.ni))]).concat([['<b>' + T('إجمالي الشهور المعروضة', 'Total of months shown') + '</b>', '<b>' + bd(fmt(mTot[0])) + '</b>', '<b>' + bd(fmt(mTot[1])) + '</b>', '<b>' + bd(fmt(mTot[2])) + '</b>']]))); }
    // inventory / partners / audit tables: export rows are the page rows
    const invRows = [];
    if (inv && (inv.topItem || inv.topSupplier || inv.turn !== null && inv.turn !== undefined)) {
      invRows.push([T('قيمة المخزون', 'Inventory value'), inv.total, '']);
      if (inv.turn !== null && inv.turn !== undefined) invRows.push([T('دوران المخزون', 'Turnover'), inv.turn + (inv.days ? ' (' + inv.days + ' ' + T('يوم', 'days') + ')' : ''), grade(inv.turn, 6, 3)[0]]);
      if (inv.topItem) invRows.push([T('أعلى صنف', 'Top item'), inv.topItem.name + ' ' + fmt(inv.topItem.sales), '']);
      if (inv.topSupplier) invRows.push([T('أكثر مورد اشترينا منه', 'Top supplier'), inv.topSupplier.name + ' ' + fmt(inv.topSupplier.amt), inv.topSupplier.share ? inv.topSupplier.share + '%' : '']);
      if (inv.dead) invRows.push([T('مخزون راكد', 'Dead stock'), inv.dead, inv.dead > 0 ? G.w[0] : G.s[0]]);
    } else invRows.push([T('المخزون', 'Inventory'), T('لا توجد بيانات منتجات/حركات محمّلة؛ المخزون الدفتري ' + fmt(A.inventory) + '.', 'No product/movement data loaded; ledger inventory ' + fmt(A.inventory) + '.'), '']);
    X.push([T('المخزون', 'Inventory')]); X.push([T('البند', 'Item'), T('القيمة', 'Value'), T('التقييم', 'Grade')]);
    invRows.forEach(r => X.push(r));
    h += sec(T('المخزون', 'Inventory'), tbl([T('البند', 'Item'), T('القيمة', 'Value'), T('التقييم', 'Grade')],
      invRows.map(r => [r[0], typeof r[1] === 'number' ? bd(fmt(r[1])) : esc(r[1]), r[2] ? badge([r[2], r[2] === G.w[0] ? G.w[1] : r[2] === G.s[0] ? G.s[1] : '#7f7f7f']) : ''])));
    if (A.partners.length) {
      X.push([T('جاري الشركاء', 'Partners')]); X.push([T('الشريك', 'Partner'), T('الرصيد الختامي', 'Closing'), T('التفسير', 'Interpretation')]);
      A.partners.forEach(pp2 => X.push([pp2.name, pp2.close, pp2.close < 0 ? T('مدين للشركة (سحب/رأس مال غير مسدد): يحتاج تسوية.', 'Owes the company; needs settlement.') : T('دائن: له مستحق عند الشركة.', 'Company owes this partner.')]));
      X.push([T('الإجمالي', 'Total'), A.partnerTotal, '']);
      h += sec(T('جاري الشركاء', 'Partners'), tbl([T('الشريك', 'Partner'), T('الرصيد الختامي', 'Closing'), T('التفسير', 'Interpretation')],
        A.partners.map(pp2 => ['<b>' + esc(pp2.name) + '</b>', bd(fmt(pp2.close)), pp2.close < 0 ? T('مدين للشركة (سحب/رأس مال غير مسدد): يحتاج تسوية.', 'Owes the company; needs settlement.') : T('دائن: له مستحق عند الشركة.', 'Company owes this partner.')])
          .concat([['<b>' + T('الإجمالي', 'Total') + '</b>', '<b>' + bd(fmt(A.partnerTotal)) + '</b>', '']])));
    }
    const auditRows = [
      [T('بنود تحتاج مراجعة', 'Items to review'), A.audit.bad, A.audit.bad ? T('افتح تقارير Audit للتفاصيل قبل الاعتماد.', 'Open Audit reports before relying.') : T('لا بنود مراجعة ظاهرة.', 'None flagged.')],
      [T('تحذيرات بيانات', 'Data warnings'), A.audit.warnings, ''],
      [T('فرق توازن المركز المالي', 'Balance difference'), A.audit.balanceDiff, Math.abs(A.audit.balanceDiff) < 0.01 ? T('متوازن.', 'Balanced.') : T('فرق يحتاج مراجعة اكتمال وتصنيف.', 'Investigate completeness/classification.'), 1],
      [T('إهلاك غير مسجل', 'Unrecorded depreciation'), A.depMissing === null ? T('غير متاح', 'n/a') : A.depMissing, A.depMissing > 0 ? T('مصروف ناقص يضخم الربح الظاهر.', 'Missing expense overstates profit.') : T('لا إهلاك ناقص ظاهر.', 'None apparent.'), 1],
      [T('عملاء متأخرون', 'Overdue clients'), A.audit.cliOverdue, '', 1],
      [T('موردون متأخرون', 'Overdue suppliers'), A.audit.supOverdue, '', 1]];
    X.push([T('ملخص Audit والإهلاك', 'Audit and depreciation summary')]); X.push([T('البند', 'Item'), T('القيمة', 'Value'), T('التفسير', 'Interpretation')]);
    auditRows.forEach(r => X.push([r[0], r[1], r[2]]));
    h += sec(T('ملخص Audit والإهلاك', 'Audit and depreciation summary'), tbl([T('البند', 'Item'), T('القيمة', 'Value'), T('التفسير', 'Interpretation')],
      auditRows.map(r => [r[0], r[3] && typeof r[1] === 'number' ? bd(fmt(r[1])) : bd(r[1]), r[2]])));
    h += '<button class="b" data-guide-go="full:owner">👑 ' + T('تقرير صاحب رأس المال', 'Owner report') + '</button> <button class="b" data-guide-go="notes">🔎 ' + T('تقارير Audit', 'Audit reports') + '</button> <button class="b" data-guide-go="inv">📦 ' + T('تحليل المخزون', 'Inventory analysis') + '</button></div>';
    window.__GAEXPORT = X;
    return h;
  }
  function view() {
    let A = null; try { A = window.__RHANALYSIS && window.__RHANALYSIS(); } catch (e) { A = null; }
    const pre = A ? { ca: A.currA, inv: A.inventory, cl: A.currL, rev: A.rev, ni: A.ni, ta: A.assets, tl: A.liab, eq: A.equity, ar: A.receivables, uncl: A.unclL || 0, days: (A.from && A.to) ? Math.round((Date.parse(A.to) - Date.parse(A.from)) / 86400000) + 1 : '' } : {};
    let h = autoAnalysis();
    h += '<div class="card"><h3>📚 ' + T('دليل التحليل المالي وشرح الأدوات', 'Financial analysis & tool guide') + '</h3>' +
      '<p class="muted">' + T('كل حاجة في أداة واحدة: تقارير صاحب المال والمحاسب والمراجعة، الإعدادات والمفاتيح، الربط، الفلاتر القابلة للبحث، وهذا الدليل. يعمل بدون إنترنت داخل الملف نفسه.', 'Everything in one tool, offline.') + '</p>' +
      '<input type="search" id="guide-q" placeholder="🔍 ' + T('ابحث في الدليل… (إهلاك، ربط، شركاء، نسب)', 'Search the guide…') + '" style="min-width:280px"> ' +
      SEC.map(x => '<a href="#guide-' + x[0] + '" data-guide-link="' + x[0] + '" style="margin:2px;display:inline-block">' + esc(en() && SEC_EN[x[0]] ? SEC_EN[x[0]][0] : x[1]) + '</a>').join('') + '</div>';
    h += '<div class="card"><h4>🧮 ' + T('حاسبة النسب (ثانوية، مملوءة من بياناتك)', 'Ratio calculator (secondary, prefilled from your data)') + '</h4><div class="row">' +
      [['ca', 'الأصول المتداولة', 'Current assets'], ['inv', 'المخزون', 'Inventory'], ['cl', 'الالتزامات المتداولة', 'Current liabilities'], ['uncl', 'خصوم غير مصنفة متداول/غير متداول', 'Unclassified liabilities'], ['rev', 'الإيرادات', 'Revenue'], ['ni', 'صافي الربح', 'Net profit'], ['ta', 'إجمالي الأصول', 'Total assets'], ['tl', 'إجمالي الالتزامات', 'Total liabilities'], ['eq', 'حقوق الملكية', 'Equity'], ['ar', 'العملاء', 'Receivables'], ['days', 'أيام الفترة الفعلية', 'Actual period days']]
        .map(x => '<label>' + T(x[1], x[2]) + '<input type="number" id="gr-' + x[0] + '" value="' + (pre[x[0]] === undefined ? '' : pre[x[0]]) + '" style="width:130px"></label>').join('') +
      '</div><button class="b g" id="gr-go">' + T('احسب', 'Calculate') + '</button><div id="gr-out" style="margin-top:8px;line-height:1.9"></div></div>';
    h += SEC.map(x => { const t = en() && SEC_EN[x[0]] ? SEC_EN[x[0]] : [x[1], x[2]]; return '<div class="card guide-sec" id="guide-' + x[0] + '" data-guide-text="' + esc(t[0] + ' ' + t[1]) + '"><h4>' + esc(t[0]) + '</h4><p style="line-height:1.95">' + esc(t[1]) + '</p></div>'; }).join('');
    return h;
  }
  function bind() {
    const q = document.getElementById('guide-q'), norm = window.__RHNORM || (s => String(s || '').toLowerCase());
    if (q) q.oninput = () => { const v = norm(q.value); document.querySelectorAll('.guide-sec').forEach(el => { el.style.display = !v || norm(el.dataset.guideText).indexOf(v) >= 0 ? '' : 'none'; }); };
    document.querySelectorAll('[data-guide-link]').forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById('guide-' + a.dataset.guideLink); if (el) el.scrollIntoView({ behavior: 'smooth' }); });
    const gy1=document.getElementById('ga-y1'), gy2=document.getElementById('ga-y2');
    const setY=()=>{window.__GAYEARS={y1:gy1?gy1.value:'',y2:gy2?gy2.value:''}; if(window.__render)window.__render();};
    if(gy1)gy1.onchange=setY; if(gy2)gy2.onchange=setY;
    const gx=document.getElementById('ga-xls'); if(gx)gx.onclick=()=>{const rows=window.__GAEXPORT||[];const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^([=+\-@\t\r])(?![\d.,%]+$)/,"'$1").replace(/"/g,'""')+'"').join(',')).join('\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='financial-analysis.csv';a.click();};
    const gp=document.getElementById('ga-pdf'); if(gp)gp.onclick=()=>{const root=document.getElementById('ga-root'),pr=document.getElementById('printroot');
      if(!root||!pr){window.print();return;} const cl=root.cloneNode(true);cl.querySelectorAll('.noprint,button,select').forEach(e=>e.remove());pr.innerHTML='<div class="rp">'+cl.innerHTML+(window.__RPFOOT?window.__RPFOOT():'')+'</div>';document.body.classList.add('printing');
      const back=()=>{document.body.classList.remove('printing');window.removeEventListener('afterprint',back);};window.addEventListener('afterprint',back);
      setTimeout(()=>{try{window.print();}catch(e){back();} setTimeout(back,60000);},150);};
    document.querySelectorAll('[data-guide-go]').forEach(b => b.onclick = () => { if (window.__RHGO) window.__RHGO(b.dataset.guideGo); else if (window.__S) { window.__S.tab = b.dataset.guideGo.split(':')[0]; window.__render(); } });
    const go = document.getElementById('gr-go');
    if (go) go.onclick = () => { const v = id => { const e = document.getElementById('gr-' + id); return e ? +e.value || 0 : 0; };
      const r = (a, b, pct) => b ? (pct ? (a / b * 100).toFixed(1) + '%' : (a / b).toFixed(2)) : T('غير محسوب (المقام صفر)', 'not computed (zero denominator)');
      const liqB = Math.abs(v('uncl')) > 0.005, days = v('days'), ann = days >= 350 && days <= 366;
      const per = ann ? T(' (سنوي)', ' (annual)') : T(' (فترة ' + (days || 'غير مدخلة') + ' يوم، غير محوّلة لسنوي ولا درجة سنوية)', ' (' + (days || 'unentered') + '-day period, not annualised, no annual grade)');
      document.getElementById('gr-out').innerHTML =
        (liqB ? T('نسب السيولة: <b>غير متاحة</b> — فيه خصوم غير مصنفة متداول/غير متداول (' + v('uncl') + ') فلا حكم سيولة حتى يكتمل التصنيف', 'Liquidity ratios: <b>unavailable</b> — unclassified current/non-current liabilities (' + v('uncl') + ') block any liquidity verdict') : T('نسبة التداول: <b>' + r(v('ca'), v('cl')) + '</b> | النسبة السريعة: <b>' + r(v('ca') - v('inv'), v('cl')) + '</b>', 'Current ratio: <b>' + r(v('ca'), v('cl')) + '</b> | Quick ratio: <b>' + r(v('ca') - v('inv'), v('cl')) + '</b>')) + T(' | هامش صافي الربح: <b>', ' | Net margin: <b>') + r(v('ni'), v('rev'), 1) + '</b><br>' +
        T('العائد على الأصول', 'Return on assets') + per + ': <b>' + r(v('ni'), v('ta'), 1) + '</b> | ' + T('العائد على حقوق الملكية', 'Return on equity') + per + ': <b>' + r(v('ni'), v('eq'), 1) + '</b> | ' + T('الالتزامات/الأصول', 'Liabilities/assets') + ': <b>' + (v('ta') > 0 ? r(v('tl'), v('ta'), 1) : T('غير محسوب (الأصول ≤ صفر)', 'not computed (assets ≤ zero)')) + '</b><br>' +
        T('أيام تحصيل العملاء: <b>', 'Receivables days: <b>') + (days && v('rev') ? Math.round(v('ar') / v('rev') * days) + T(' يوم (على فترة فعلية ' + days + ' يوم)', ' days (actual ' + days + '-day period)') : T('غير متاحة — اكتب أيام الفترة الفعلية، لا نفترض 365', 'unavailable — enter the actual period days; 365 is not assumed')) + '</b>'; };
  }
  const E = window.EXT = window.EXT || { tabs: [], views: {}, binds: {} };
  E.tabs.push(['guide2', '📊 التحليل المالي']); E.views.guide2 = view; E.binds.guide2 = bind;
  window.__GUIDE = { sections: SEC.map(x => x[0]), autoAnalysis };
})();
