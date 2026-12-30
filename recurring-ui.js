/* recurring-ui.js - كاشف المصروفات المتكررة والاشتراكات Recurring Expenses
   فكرة مستوحاة من أدوات GitHub الحديثة (Wallos / Actual Budget / Firefly III)
   لكن التنفيذ هنا أصلي وخفيف: بيقرأ قيود المصروفات المحمّلة نفسها (__STMT.lines)
   ويكشف النمط المتكرر (نفس الحساب + مبلغ متقارب + فترة منتظمة) ويقدّر الاستحقاق
   الجاي والتكلفة الشهرية والسنوية. لا مكتبات خارجية، لا شيء يُرسل أو يُرحّل. */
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

  const DAY = 86400000;
  const dparse = s => { const t = Date.parse(String(s || '').slice(0, 10)); return isFinite(t) ? t : null; };
  const diso = t => new Date(t).toISOString().slice(0, 10);
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const normTxt = s => String(s || '').toLowerCase().replace(/[0-9٠-٩]+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 60);

  function cadence(days) {
    if (days >= 5 && days <= 9) return ['weekly', T('أسبوعي', 'Weekly'), 52];
    if (days >= 12 && days <= 17) return ['biweekly', T('كل أسبوعين', 'Every 2 weeks'), 26];
    if (days >= 25 && days <= 35) return ['monthly', T('شهري', 'Monthly'), 12];
    if (days >= 55 && days <= 70) return ['bimonthly', T('كل شهرين', 'Every 2 months'), 6];
    if (days >= 80 && days <= 100) return ['quarterly', T('ربع سنوي', 'Quarterly'), 4];
    if (days >= 165 && days <= 200) return ['semiannual', T('نصف سنوي', 'Semi-annual'), 2];
    if (days >= 330 && days <= 400) return ['annual', T('سنوي', 'Annual'), 1];
    return null;
  }

  // الحساب النقي القابل للاختبار: سطور قيود -> أنماط متكررة
  function detect(lines, todayIso) {
    const today = dparse(todayIso) || Date.now();
    const groups = {};
    (lines || []).forEach(l => {
      if (!/^[56]/.test(String(l.code || ''))) return;              // مصروفات بس
      const v = ((l.drc || 0) - (l.crc || 0)) / 100;
      if (!(v > 0)) return;
      const t = dparse(l.date); if (t === null) return;
      if (/إقفال|اقفال|closing/i.test(String(l.es || '') + ' ' + String(l.ds || ''))) return;
      const key = String(l.code) + '|' + normTxt(l.ds || l.es || l.acct);
      (groups[key] = groups[key] || []).push({ t, date: diso(t), v: R2(v), no: l.no || '', acct: (l.code || '') + ' - ' + (l.acct || ''), ds: l.ds || l.es || '', cc: l.cc || '' });
    });
    const out = [];
    Object.keys(groups).forEach(key => {
      const items = groups[key].sort((a, b) => a.t - b.t);
      if (items.length < 3) return;
      // نفس اليوم مكرر (تقسيم قيد) يندمج قبل حساب الفترة
      const byDay = {};
      items.forEach(i => { const d = byDay[i.date] || (byDay[i.date] = Object.assign({}, i, { v: 0, n: 0 })); d.v = R2(d.v + i.v); d.n++; });
      const days = Object.values(byDay).sort((a, b) => a.t - b.t);
      if (days.length < 3) return;
      const gaps = []; for (let i = 1; i < days.length; i++) gaps.push(Math.round((days[i].t - days[i - 1].t) / DAY));
      const medGap = median(gaps);
      const cad = cadence(medGap); if (!cad) return;
      const regular = gaps.filter(g => Math.abs(g - medGap) <= Math.max(4, medGap * 0.25)).length;
      const regularity = regular / gaps.length;
      if (regularity < 0.6) return;
      const amounts = days.map(d => d.v);
      const medAmt = median(amounts);
      const spread = medAmt > 0 ? (Math.max.apply(null, amounts) - Math.min.apply(null, amounts)) / medAmt : 9;
      if (spread > 0.6) return; // مبلغ بيتلخبط جامد = مش اشتراك ثابت
      const last = days[days.length - 1];
      const nextT = last.t + medGap * DAY;
      const overdueDays = Math.round((today - nextT) / DAY);
      const annual = R2(medAmt * cad[2]);
      out.push({
        key, acct: last.acct, ds: last.ds, cc: last.cc, count: days.length,
        first: days[0].date, last: last.date, medGap, cadence: cad[0], cadenceLabel: cad[1], perYear: cad[2],
        medAmt: R2(medAmt), minAmt: Math.min.apply(null, amounts), maxAmt: Math.max.apply(null, amounts),
        monthlyEq: R2(annual / 12), annual, next: diso(nextT), overdueDays,
        status: overdueDays > Math.max(5, medGap * 0.3) ? 'late' : (overdueDays >= -7 ? 'due' : 'upcoming'),
        confidence: Math.round(Math.min(100, 40 + regularity * 35 + Math.min(15, days.length * 3) + (spread <= 0.05 ? 10 : spread <= 0.2 ? 5 : 0))),
        items: days.map(d => ({ date: d.date, v: d.v, no: d.no }))
      });
    });
    return out.sort((a, b) => b.annual - a.annual);
  }
  window.__RHRECUR = { detect, cadence };

  function demoLines() {
    const mk = (date, code, acct, ds, v, no) => ({ date, code, acct, ds, es: '', drc: v * 100, crc: 0, no, cc: '' });
    return [
      mk('2026-09-01', '610401', 'إيجار', 'إيجار المكتب', 5000, 'D1'), mk('2026-10-01', '610401', 'إيجار', 'إيجار المكتب', 5000, 'D2'),
      mk('2026-11-01', '610401', 'إيجار', 'إيجار المكتب', 5000, 'D3'), mk('2026-12-01', '610401', 'إيجار', 'إيجار المكتب', 5000, 'D4'),
      mk('2026-10-15', '610305', 'اشتراكات برامج', 'اشتراك برنامج محاسبة', 299, 'D5'), mk('2026-11-15', '610305', 'اشتراكات برامج', 'اشتراك برنامج محاسبة', 299, 'D6'),
      mk('2026-12-15', '610305', 'اشتراكات برامج', 'اشتراك برنامج محاسبة', 299, 'D7'),
      mk('2026-03-10', '610402', 'تأمين', 'تأمين سنوي', 12000, 'D8'), mk('2025-03-10', '610402', 'تأمين', 'تأمين سنوي', 11500, 'D9'),
      mk('2024-03-10', '610402', 'تأمين', 'تأمين سنوي', 11000, 'D10'),
      mk('2026-12-05', '510101', 'مشتريات', 'مشتريات متفرقة', 731, 'D11'), mk('2026-12-19', '510101', 'مشتريات', 'مشتريات متفرقة', 4120, 'D12')
    ];
  }

  const CANDIDATES = [
    ['Wallos 6.2.1 (25/12/2026)', 'GPL-3.0', T('متتبع اشتراكات ومصروفات متكررة وتنبيه قبل التجديد', 'Subscription / recurring-expense tracker with renewal alerts'), T('اتاخدت الفكرة وتنفذت هنا أصلية من القيود، بدون نسخ كود GPL', 'Idea adopted, implemented originally here from journals; no GPL code copied')],
    ['Actual Budget 26.12.0 (01/12/2026)', 'MIT', T('قواعد تصنيف تلقائي وميزانية محلية أولًا', 'Auto-categorisation rules, local-first budgeting'), T('مرشح تالي: قواعد تصنيف بمعاينة قبل التطبيق', 'Next candidate: categorisation rules with preview before applying')],
    ['ezBookkeeping 2.2.0 (21/11/2026)', 'MIT', T('مالية شخصية مستضافة ذاتيًا', 'Self-hosted personal finance, recent release 21 Nov 2026'), T('تطبيق كامل بسيرفر، مش مكتبة تتركب هنا', 'Full server app, not a library to embed here')],
    ['Invoice Ninja / Akaunting', 'Elastic / BSL', T('فواتير متكررة وبوابة عميل', 'Recurring invoices, client portal'), T('الفواتير المتكررة فكرة مفيدة، الترخيص يمنع نسخ الكود', 'Recurring invoices is a useful idea; licence bars copying code')],
    ['DuckDB-Wasm', 'MIT', T('استعلام SQL سريع على ملفات كبيرة داخل المتصفح', 'Fast SQL over large files in the browser'), T('اتضاف بتحميل عند الحاجة بس في صفحة SQL ورسوم متقدمة، فمش بيبطئ فتح الأداة', 'Added load-on-demand only on the Fast SQL & charts page, so it does not slow opening the tool')],
    ['Apache ECharts 6.1', 'Apache-2.0', T('رسوم بيانية متقدمة (سداسية، خرائط حرارية، Sankey)', 'Advanced charts (gauge, heatmap, Sankey)'), T('اتضافت بتحميل عند الحاجة بس في صفحة SQL ورسوم متقدمة', 'Added load-on-demand only on the Fast SQL & charts page')],
    ['Ghostfolio / OpenBB', 'AGPL / Other', T('تتبع استثمارات وتقييم محافظ', 'Investment tracking and portfolio valuation'), T('بره نطاق محاسبة الشركات، وترخيص AGPL', 'Outside company accounting scope; AGPL licence')]
  ];

  E.views.recur = () => {
    let lines = null; try { lines = window.__STMT && window.__STMT.lines(); } catch (e) { lines = null; }
    const demo = !(lines && lines.length);
    const rows = detect(demo ? demoLines() : lines, new Date().toISOString().slice(0, 10));
    const totMonthly = R2(rows.reduce((a, r) => a + r.monthlyEq, 0));
    const totAnnual = R2(rows.reduce((a, r) => a + r.annual, 0));
    const late = rows.filter(r => r.status === 'late').length;
    let h = '<div class="card"><h3>🔁 ' + T('المصروفات المتكررة والاشتراكات', 'Recurring expenses & subscriptions') + '</h3>' +
      '<div class="hint">' + T('بيكشف من قيود المصروفات المحمّلة نفسها النمط المتكرر: نفس الحساب والبيان + مبلغ متقارب + فترة منتظمة (أسبوعي/شهري/ربع سنوي/سنوي)، ويقدّر الاستحقاق الجاي والتكلفة الشهرية والسنوية. تقدير للمتابعة، مش قيد ولا التزام مؤكد — راجع العقد أو الفاتورة قبل ما تعتمد عليه.', 'Detects recurring patterns from your loaded expense journals: same account/description + similar amount + regular interval, then estimates next due date and monthly/annual cost. An estimate for follow-up, not an entry or confirmed liability — check the contract/invoice before relying on it.') + '</div>' +
      (demo ? '<div class="hint" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 12px">' + T('مفيش بيانات محمّلة، فالمعروض مثال تعليمي. اسحب بياناتك أو ارفع ملف قيود وهتظهر أنماطك الحقيقية.', 'No data loaded, so this is a teaching example. Pull your data or upload journals to see your real patterns.') + '</div>' : '') +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">' +
      [['🔁', rows.length, T('نمط متكرر مكتشف', 'recurring patterns found')], ['📅', fmt(totMonthly), T('تكلفة شهرية مكافئة', 'monthly-equivalent cost')], ['🗓', fmt(totAnnual), T('تكلفة سنوية مكافئة', 'annual-equivalent cost')], ['⚠', late, T('فات معاده المتوقع', 'past expected date')]]
        .map(x => '<div style="flex:1;min-width:150px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:10px;text-align:center"><div style="font-size:22px;font-weight:900;color:#14285a">' + x[0] + ' ' + x[1] + '</div><div>' + x[2] + '</div></div>').join('') + '</div>';
    if (!rows.length) h += '<p>' + T('مفيش نمط متكرر واضح في القيود المحمّلة (لازم 3 مرات على الأقل بفترة منتظمة ومبلغ متقارب).', 'No clear recurring pattern in the loaded journals (needs at least 3 occurrences, regular interval, similar amount).') + '</p>';
    else {
      h += '<div style="overflow:auto"><table class="t"><thead><tr><th>' + T('البند', 'Item') + '</th><th>' + T('الفترة', 'Cadence') + '</th><th>' + T('المبلغ المعتاد', 'Usual amount') + '</th><th>' + T('مرات', 'Times') + '</th><th>' + T('آخر مرة', 'Last') + '</th><th>' + T('الاستحقاق الجاي المتوقع', 'Expected next') + '</th><th>' + T('شهري مكافئ', 'Monthly eq.') + '</th><th>' + T('سنوي مكافئ', 'Annual eq.') + '</th><th>' + T('ثقة الكشف', 'Confidence') + '</th></tr></thead><tbody>';
      rows.forEach((r, i) => {
        const badge = r.status === 'late' ? '<span style="color:#b91c1c;font-weight:800">⚠ ' + T('فات من ' + r.overdueDays + ' يوم', r.overdueDays + 'd overdue') + '</span>'
          : r.status === 'due' ? '<span style="color:#b45309;font-weight:800">⏰ ' + T('قريب', 'Due soon') + '</span>' : '<span style="color:#15803d;font-weight:800">✓ ' + T('جاي', 'Upcoming') + '</span>';
        h += '<tr><td><b>' + esc(r.ds || r.acct) + '</b><br><span class="muted">' + esc(r.acct) + (r.cc ? ' · ' + esc(r.cc) : '') + '</span><details><summary style="cursor:pointer;color:#b45309;font-weight:700">' + T('المرات اللي اتكشف منها', 'Occurrences behind it') + '</summary>' +
          r.items.map(it => esc(it.date) + ' ← ' + fmt(it.v) + (it.no ? ' (' + T('قيد ', 'entry ') + esc(it.no) + ')' : '')).join('<br>') + '</details></td>' +
          '<td>' + esc(r.cadenceLabel) + '<br><span class="muted">≈ ' + fmt(r.medGap) + ' ' + T('يوم', 'days') + '</span></td>' +
          '<td class="n">' + fmt(r.medAmt) + (r.minAmt !== r.maxAmt ? '<br><span class="muted">' + fmt(r.minAmt) + ' – ' + fmt(r.maxAmt) + '</span>' : '') + '</td>' +
          '<td class="n">' + r.count + '</td><td>' + esc(r.last) + '</td><td>' + esc(r.next) + '<br>' + badge + '</td>' +
          '<td class="n">' + fmt(r.monthlyEq) + '</td><td class="n"><b>' + fmt(r.annual) + '</b></td><td class="n">' + r.confidence + '%</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '<div class="row noprint" style="margin-top:10px"><button class="btn" id="recur-copy">📋 ' + T('نسخ التقرير', 'Copy report') + '</button> <button class="btn" id="recur-csv">⬇ CSV</button></div></div>';

    h += '<div class="card"><h4 style="color:#14285a">📖 ' + T('شرح كامل: يعني إيه مصروف متكرر وليه بيهمك؟', 'Full explanation: what is a recurring expense and why it matters') + '</h4>' +
      acc(term('Recurring Expense', 'مصروف متكرر'),
        T('مصروف بيتكرر بفترة منتظمة ومبلغ متقارب: إيجار، اشتراك برنامج، تأمين، صيانة دورية، أتعاب شهرية.', 'An expense repeating at a regular interval with a similar amount: rent, software subscription, insurance, periodic maintenance, monthly fees.') +
        '<div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 12px;margin:8px 0;font-weight:700">' + T('نفس الحساب والبيان', 'same account/description') + arw + T('مبلغ متقارب', 'similar amount') + arw + T('فترة منتظمة', 'regular interval') + arw + T('نمط متكرر', 'recurring pattern') + arw + T('استحقاق جاي متوقع', 'expected next due') + '</div>' +
        ex(T('إيجار 5,000 كل أول شهر × 12 = 60,000 سنويًا. اشتراك 299 شهري شكله صغير، لكنه 3,588 سنويًا — الرقم السنوي هو اللي بيبين الحجم الحقيقي.', 'Rent 5,000 monthly × 12 = 60,000/year. A 299 subscription looks small but is 3,588/year — the annual figure shows the real size.')), true) +
      acc(T('إزاي الكشف بيشتغل هنا؟ القاعدة كاملة', 'How detection works here — the full rule'),
        T('1) بياخد سطور المصروفات المدينة بس (حسابات 5 و6) وبيستبعد قيود الإقفال. 2) بيجمع بنفس الحساب والبيان بعد حذف الأرقام من البيان. 3) نفس اليوم المكرر بيندمج. 4) لازم 3 مرات على الأقل. 5) الفترة هي وسيط الفجوات بين المرات، ولازم تقع في نطاق معروف (أسبوعي لحد سنوي) وانتظامها 60% على الأقل. 6) تشتت المبلغ (أكبر − أصغر) ÷ الوسيط لازم ما يزيدش عن 60%، وإلا ده مش اشتراك ثابت. 7) الاستحقاق الجاي = آخر مرة + وسيط الفترة، وهو تقدير مش تاريخ عقد.', '1) Debit expense lines only (accounts 5/6), closing entries excluded. 2) Grouped by account + description with numbers stripped. 3) Same-day repeats merged. 4) At least 3 occurrences. 5) Interval = median gap, must fall in a known cadence band with ≥60% regularity. 6) Amount spread (max−min)/median must be ≤60%, else it is not a fixed subscription. 7) Next due = last + median interval — an estimate, not a contract date.')) +
      acc(T('حالات كاملة: إمتى يغلط الكشف؟', 'Complete cases: when detection can mislead'),
        '<b>' + T('حالة 1 — رواتب:', 'Case 1 — payroll:') + '</b> ' + T('الراتب الشهري هيظهر كنمط متكرر، وده صح كالتزام دوري، بس مش اشتراك تقدر تلغيه. فرّق بين التزام تشغيلي واشتراك اختياري قبل قرار الإلغاء.', 'Monthly payroll will appear as recurring — true as a periodic commitment, but not a cancellable subscription. Separate operating commitments from optional subscriptions before cancelling.') + '<br>' +
        '<b>' + T('حالة 2 — مصروف موسمي:', 'Case 2 — seasonal:') + '</b> ' + T('كهرباء الصيف أعلى من الشتاء، التشتت الكبير ممكن يخفي النمط أو يقلل الثقة. بص على المرات اللي تحت كل بند قبل الحكم.', 'Summer electricity exceeds winter; large spread can hide the pattern or lower confidence. Inspect the occurrences under each item.') + '<br>' +
        '<b>' + T('حالة 3 — بيان مختلف كل مرة:', 'Case 3 — description changes:') + '</b> ' + T('لو البيان بيتكتب بصيغ مختلفة، التجميع هيتفتت ومش هيتكشف. توحيد البيان في القيود بيخلي الكشف أدق.', 'If the description is written differently each time, grouping fragments and nothing is detected. Consistent descriptions make detection accurate.') + '<br>' +
        '<b>' + T('حالة 4 — فات معاده:', 'Case 4 — past expected date:') + '</b> ' + T('ممكن يكون اتلغى، أو اتأخر تسجيله، أو اتغيرت فترته. العلامة الحمراء دعوة للمراجعة مش إثبات التزام.', 'It may be cancelled, recorded late, or rescheduled. The red flag invites review; it does not prove a liability.') + '<br>' +
        '<b>' + T('حالة 5 — مبلغ بيزيد كل سنة:', 'Case 5 — amount rising yearly:') + '</b> ' + T('التأمين 11,000 ثم 11,500 ثم 12,000 لسه نمط سنوي، والمبلغ المعتاد هو الوسيط 11,500، فالسنوي المكافئ تقدير وسط مش آخر مبلغ.', 'Insurance 11,000 → 11,500 → 12,000 is still annual; usual amount is the 11,500 median, so annual-equivalent is a mid estimate, not the latest amount.')) +
      acc(T('تعمل إيه بالنتيجة؟', 'What to do with the result'),
        T('راجع الأكبر سنويًا الأول: هل لسه محتاجه؟ هل فيه بديل أرخص؟ هل التجديد قرب؟ وبعدين اللي فات معاده: اتلغى ولا ناقص تسجيل؟ وحط مجموع الشهري المكافئ في توقع التدفق النقدي عشان ما تتفاجئش.', 'Review the largest annual first: still needed? cheaper alternative? renewal near? Then overdue ones: cancelled or unrecorded? Put the monthly-equivalent total into your cash-flow forecast so nothing surprises you.')) +
      '</div>';

    h += '<div class="card"><h4 style="color:#14285a">🐙 ' + T('آخر أدوات GitHub اللي اتراجعت للإضافة — واتاخد إيه واتساب إيه وليه', 'Latest GitHub tools reviewed for adding — what was taken, what was left, and why') + '</h4>' +
      '<div class="hint">' + T('مراجعة 30/12/2026. القاعدة: فكرة مفيدة + خفيفة + ترخيص يسمح، من غير ما تبطئ الأداة أو تنسخ كود بترخيص مقيد.', 'Reviewed 30 Dec 2026. Rule: useful idea + lightweight + licence-safe, without slowing the tool or copying restricted-licence code.') + '</div>' +
      '<div style="overflow:auto"><table class="t"><thead><tr><th>' + T('الأداة', 'Tool') + '</th><th>' + T('الترخيص', 'Licence') + '</th><th>' + T('فكرتها', 'Idea') + '</th><th>' + T('القرار هنا', 'Decision here') + '</th></tr></thead><tbody>' +
      CANDIDATES.map(c => '<tr><td><b>' + esc(c[0]) + '</b></td><td>' + esc(c[1]) + '</td><td>' + esc(c[2]) + '</td><td>' + esc(c[3]) + '</td></tr>').join('') +
      '</tbody></table></div></div>';
    return h;
  };
  E.binds.recur = () => {
    const data = () => { let lines = null; try { lines = window.__STMT && window.__STMT.lines(); } catch (e) { } return detect(lines && lines.length ? lines : demoLines(), new Date().toISOString().slice(0, 10)); };
    const cp = document.getElementById('recur-copy');
    if (cp) cp.onclick = () => { const rows = data();
      const txt = T('المصروفات المتكررة والاشتراكات', 'Recurring expenses & subscriptions') + '\n' + rows.map(r => '- ' + (r.ds || r.acct) + ' | ' + r.cadenceLabel + ' | ' + fmt(r.medAmt) + ' | ' + T('الجاي المتوقع ', 'next expected ') + r.next + ' | ' + T('سنوي مكافئ ', 'annual eq. ') + fmt(r.annual)).join('\n');
      if (navigator.clipboard) navigator.clipboard.writeText(txt); if (H().toast) H().toast(T('اتنسخ التقرير', 'Report copied')); };
    const cv = document.getElementById('recur-csv');
    if (cv) cv.onclick = () => { const rows = data();
      const csv = 'item,account,cadence,usual_amount,times,last,next_expected,monthly_eq,annual_eq,confidence\n' + rows.map(r => [r.ds || r.acct, r.acct, r.cadence, r.medAmt, r.count, r.last, r.next, r.monthlyEq, r.annual, r.confidence].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'recurring-expenses.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  };
  E.tabs.push(['recur', '🔁 المصروفات المتكررة']);
})();
