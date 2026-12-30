/* invaudit-ui.js - مراقبة الفواتير والعهدة والوقود Invoice / Custody / Fuel Watch
   أحمد: أداة تراجع على الفواتير وخاصة لو في عهدة زي الوقود وتاريخ التسجيل
   وتاريخ تعبئة وقود، كمراقبة كل شيء.
   بتقرأ سطور القيود المحمّلة نفسها (__STMT.lines) — نفس مصدر باقي التقارير —
   وتراجع كل قيد مصروف/مشتريات: رقم فاتورة، مرفق، تكرار، ضريبة مدخلات،
   تاريخ الفاتورة المكتوب في البيان قصاد تاريخ القيد (تأخير التسجيل)،
   تسلسل أرقام القيود قصاد تواريخها (قيد بتاريخ سابق)، مركز تكلفة، شذوذ مبلغ.
   والعهدة: رصيد كل عهدة وعمر أقدم مبلغ لسه ما اتسوّاش (FIFO) والصرف منها.
   والوقود: كل تعبئة بتاريخها ومبلغها ومصدرها (عهدة/نقد/بنك) واللترات وسعر
   اللتر والعداد والاستهلاك والأيام بين التعبئات والتكرار.
   تنبيه معلن في الصفحة: البيانات المحمّلة فيها تاريخ القيد، مش تاريخ إنشاء
   القيد في النظام ولا صورة الفاتورة نفسها؛ فتاريخ التسجيل بيتراقب بمؤشرين:
   تاريخ المستند المكتوب في البيان، وتسلسل رقم القيد قصاد تاريخه.
   لا شيء يُرسل أو يُرحّل أو يتعدل. */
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
  const dparse = s => { const t = Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z'); return isFinite(t) ? t : null; };
  const daysBetween = (a, b) => Math.round((dparse(b) - dparse(a)) / DAY);
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const norm = s => String(s || '').replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
    .toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  const FUEL_RE = /وقود|بنزين|ديزل|محروقات|تعبئه|تعبية|سولار|fuel|petrol|diesel|gasoline/;
  const CUST_RE = /عهده|عهدة|عهد |سلفه|سلفة|امانه|custody/;
  const VAT_RE = /ضريبه.*(مدخلات|مشتريات)|(مدخلات|مشتريات).*ضريبه|input vat|vat receivable/;
  const isFuel = l => FUEL_RE.test(norm((l.acct || '') + ' ' + (l.ds || '') + ' ' + (l.es || '')));
  const isCustodyAcct = l => CUST_RE.test(norm(l.acct || '')) || /^12043/.test(String(l.code || ''));
  const isVatAcct = l => VAT_RE.test(norm(l.acct || ''));
  const amt = l => R2((l.dr != null ? l.dr : (l.drc || 0) / 100) - (l.cr != null ? l.cr : (l.crc || 0) / 100));

  function extractInvNo(txt) {
    const s = norm(txt);
    const m = s.match(/(?:فاتوره|فاتورة|invoice|inv|مستند|ايصال|إيصال)\s*(?:رقم|no\.?|#|:|-)?\s*([a-z0-9][a-z0-9\-\/]{2,})/i)
      || s.match(/(?:رقم|no\.?|#)\s*[:#-]?\s*([a-z]{1,4}[-/]?\d{3,}[a-z0-9\-\/]*|\d{4,})/i);
    if (!m) return '';
    const v = m[1].replace(/[\/-]+$/, '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(v) || /^(19|20)\d{2}$/.test(v)) return ''; // تاريخ أو سنة مش رقم فاتورة
    return v;
  }
  function extractDocDate(txt, entryDate) {
    const s = norm(txt); const out = [];
    let m; const re1 = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g;
    while ((m = re1.exec(s))) out.push(m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0'));
    const re2 = /\b(\d{1,2})[\/.](\d{1,2})[\/.](20\d{2})\b/g;
    while ((m = re2.exec(s))) out.push(m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'));
    const valid = out.filter(d => dparse(d) !== null && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d && d !== entryDate);
    return valid.length ? valid.sort()[0] : '';
  }
  const extractLiters = txt => { const m = norm(txt).match(/(\d+(?:\.\d+)?)\s*(?:لتر|liter|litre|liters)/); return m ? +m[1] : null; };
  const extractOdo = txt => { const s = norm(txt); const m = s.match(/(?:عداد|odometer|odo)\D{0,12}(\d{4,7})/) || s.match(/(\d{4,7})\s*(?:كم|km)\b/); return m ? +m[1] : null; };

  // الحساب النقي القابل للاختبار: سطور قيود -> ملاحظات مراقبة + عهد + وقود
  function audit(lines, opts) {
    opts = Object.assign({ today: new Date().toISOString().slice(0, 10), lagDays: 30, staleDays: 30, minAmt: 100 }, opts || {});
    const findings = [];
    const add = (sev, cat, date, no, amount, title, detail, action) => findings.push({ sev, cat, date: date || '', no: String(no || ''), amt: R2(amount || 0), title, detail, action });
    const L = (lines || []).filter(l => l && l.date && dparse(l.date) !== null);
    const attKnown = L.some(l => l.att !== undefined && l.att !== null);
    // تجميع القيود
    const entries = {}; const order = [];
    L.forEach(l => { const k = l.ek || ((l.no || '') + '|' + l.date); if (!entries[k]) { entries[k] = []; order.push(k); } entries[k].push(l); });
    const ents = order.map(k => {
      const ls = entries[k]; const date = ls[0].date, no = ls[0].no || '';
      const txt = ls.map(x => (x.ds || '') + ' ' + (x.es || '')).join(' ');
      const expLines = ls.filter(x => /^[56]/.test(String(x.code || '')) && amt(x) > 0 && !/اقفال|إقفال|closing/i.test(norm((x.es || '') + ' ' + (x.ds || ''))));
      const expAmt = R2(expLines.reduce((t, x) => t + amt(x), 0));
      const vatAmt = R2(ls.filter(x => isVatAcct(x) && amt(x) > 0).reduce((t, x) => t + amt(x), 0));
      const creditSrc = ls.filter(x => amt(x) < 0).map(x => ({ acct: x.acct || '', code: x.code || '', v: -amt(x), custody: isCustodyAcct(x) }));
      return { k, ls, date, no, txt, expLines, expAmt, vatAmt, creditSrc,
        invNo: extractInvNo(txt), docDate: extractDocDate(txt, date),
        att: attKnown ? ls.reduce((t, x) => t + (+x.att || 0), 0) : null,
        fuel: ls.some(isFuel), custodySpend: creditSrc.some(c => c.custody) && expAmt > 0,
        ccMissing: expLines.length > 0 && expLines.every(x => !String(x.cc || '').trim()) };
    });
    const expEnts = ents.filter(e => e.expAmt > 0);
    // شذوذ مبلغ لكل حساب مصروف
    const byAcct = {};
    expEnts.forEach(e => e.expLines.forEach(x => { (byAcct[x.code] = byAcct[x.code] || []).push(amt(x)); }));
    const acctMed = {}; Object.keys(byAcct).forEach(c => { if (byAcct[c].length >= 6) acctMed[c] = median(byAcct[c]); });

    expEnts.forEach(e => {
      const lbl = T('قيد ', 'entry ') + (e.no || '—') + ' · ' + e.date;
      if (e.date > opts.today) add('high', 'date', e.date, e.no, e.expAmt, T('قيد بتاريخ مستقبلي', 'Future-dated entry'),
        lbl + T(': تاريخ القيد بعد النهاردة (' + opts.today + ').', ': entry date is after today (' + opts.today + ').'),
        T('راجع التاريخ: خطأ إدخال ولا مصروف مقدم اتسجل بدري؟', 'Check the date: typo, or a prepaid recorded early?'));
      if (e.docDate) {
        const lag = daysBetween(e.docDate, e.date);
        if (lag < 0) add('high', 'date', e.date, e.no, e.expAmt, T('تاريخ الفاتورة بعد تاريخ القيد', 'Invoice date after entry date'),
          lbl + T(': البيان فيه تاريخ مستند ' + e.docDate + ' وهو بعد تاريخ القيد بـ ' + (-lag) + ' يوم.', ': narration document date ' + e.docDate + ' is ' + (-lag) + ' days after the entry date.'),
          T('اتأكد إن التاريخ المكتوب تاريخ الفاتورة فعلًا مش تاريخ استحقاق/تسليم، وصحح تاريخ القيد لو غلط.', 'Confirm the written date is really the invoice date, not due/delivery, and fix the entry date if wrong.'));
        else if (lag > opts.lagDays) add(lag > 90 ? 'high' : 'med', 'date', e.date, e.no, e.expAmt, T('تسجيل متأخر: الفاتورة أقدم من القيد', 'Late recording: invoice older than entry'),
          lbl + T(': تاريخ المستند في البيان ' + e.docDate + ' وتاريخ القيد ' + e.date + ' — فرق ' + lag + ' يوم تأخير تسجيل.', ': document date in narration ' + e.docDate + ', entry date ' + e.date + ' — ' + lag + ' days recording lag.'),
          T('ليه اتأخرت؟ لو التأخير عبر شهر/ربع ضريبي، راجع أثره على إقرار الضريبة والفترة.', 'Why the delay? If it crossed a month/VAT quarter, check the return/period effect.'));
      }
      if (!e.invNo && e.expAmt >= opts.minAmt) add(e.expAmt >= 1000 ? 'med' : 'low', 'invoice', e.date, e.no, e.expAmt, T('مصروف من غير رقم فاتورة في البيان', 'Expense with no invoice number in narration'),
        lbl + T(': مبلغ ' + fmt(e.expAmt) + ' ومفيش رقم فاتورة/مستند مكتوب في البيان، فالمطابقة مع الأصل صعبة.', ': amount ' + fmt(e.expAmt) + ' and no invoice/document number in the narration, so tracing to source is hard.'),
        T('اكتب رقم الفاتورة واسم المورد في البيان، أو اربط المرفق.', 'Write the invoice number and supplier in the narration, or attach the document.'));
      if (attKnown && e.att === 0 && e.expAmt >= opts.minAmt) add(e.expAmt >= 1000 ? 'med' : 'low', 'invoice', e.date, e.no, e.expAmt, T('مصروف من غير مرفق', 'Expense with no attachment'),
        lbl + T(': مبلغ ' + fmt(e.expAmt) + ' وعدد المرفقات صفر في البيانات المحمّلة.', ': amount ' + fmt(e.expAmt) + ' and attachment count is zero in the loaded data.'),
        T('ارفع صورة الفاتورة على القيد، خصوصًا لو الصرف من عهدة.', 'Attach the invoice image, especially if paid from custody.'));
      if (/ضريبه/.test(norm(e.txt)) && e.vatAmt === 0 && e.expAmt >= opts.minAmt) add('med', 'invoice', e.date, e.no, e.expAmt, T('البيان بيقول ضريبة ومفيش سطر ضريبة مدخلات', 'Narration mentions VAT but no input-VAT line'),
        lbl + T(': البيان فيه كلمة ضريبة لكن القيد مفيهوش سطر ضريبة مدخلات؛ ممكن الضريبة مدفونة جوه المصروف.', ': narration mentions VAT but the entry has no input-VAT line; VAT may be buried in the expense.'),
        T('راجع الفاتورة: لو فيها ضريبة قابلة للخصم، افصلها في حساب ضريبة المدخلات.', 'Check the invoice: if deductible VAT exists, split it to input VAT.'));
      if (e.vatAmt > 0 && e.expAmt > 0) {
        const expected = R2(e.expAmt * 0.15);
        if (Math.abs(e.vatAmt - expected) > Math.max(1, expected * 0.02)) add('med', 'invoice', e.date, e.no, e.vatAmt, T('ضريبة مدخلات مش 15% من المصروف', 'Input VAT is not 15% of the expense'),
          lbl + T(': مصروف ' + fmt(e.expAmt) + ' وضريبة مدخلات ' + fmt(e.vatAmt) + '، والـ15% المتوقعة ' + fmt(expected) + ' — فرق ' + fmt(R2(e.vatAmt - expected)) + '.', ': expense ' + fmt(e.expAmt) + ', input VAT ' + fmt(e.vatAmt) + ', expected 15% = ' + fmt(expected) + ', difference ' + fmt(R2(e.vatAmt - expected)) + '.'),
          T('ممكن جزء معفي/صفري أو خطأ فصل. طابق مع الفاتورة بند بند قبل الاعتماد.', 'Part may be exempt/zero-rated, or the split is wrong. Match the invoice line by line.'));
      }
      if (e.ccMissing && e.expAmt >= 1000) add('low', 'invoice', e.date, e.no, e.expAmt, T('مصروف من غير مركز تكلفة', 'Expense with no cost center'),
        lbl + T(': مبلغ ' + fmt(e.expAmt) + ' وكل سطور المصروف من غير مركز تكلفة، فربحية المشروع هتتأثر.', ': amount ' + fmt(e.expAmt) + ' with no cost center on any expense line; project profitability is affected.'),
        T('وسم القيد بمركز التكلفة الصح.', 'Tag the entry with the right cost center.'));
      e.expLines.forEach(x => {
        const med = acctMed[x.code];
        if (med && amt(x) > Math.max(med * 5, 1000)) add('med', 'invoice', e.date, e.no, amt(x), T('مبلغ شاذ لحسابه', 'Amount outlier for its account'),
          lbl + T(': حساب ' + (x.code || '') + ' - ' + (x.acct || '') + ' مبلغ ' + fmt(amt(x)) + '، ووسيط نفس الحساب ' + fmt(med) + ' — أكتر من 5 أضعاف.', ': account ' + (x.code || '') + ' - ' + (x.acct || '') + ' amount ' + fmt(amt(x)) + ', account median ' + fmt(med) + ' — over 5x.'),
          T('راجع الفاتورة والعقد: مبلغ كبير حقيقي ولا صفر زيادة/تكرار؟', 'Check invoice/contract: genuinely large, or an extra zero/duplicate?'));
      });
      const dow = new Date(e.date + 'T00:00:00Z').getUTCDay();
      if ((e.fuel || e.custodySpend) && dow === 5) add('low', 'fuel', e.date, e.no, e.expAmt, T('صرف عهدة/وقود يوم جمعة', 'Custody/fuel spend on a Friday'),
        lbl + T(': صرف ' + fmt(e.expAmt) + ' يوم جمعة. ممكن شغل موقع حقيقي، وممكن تاريخ غلط.', ': spend ' + fmt(e.expAmt) + ' on a Friday. Could be real site work, or a wrong date.'),
        T('طابق مع تاريخ الفاتورة/التعبئة الفعلي.', 'Match against the actual invoice/fill date.'));
      if ((e.fuel || e.custodySpend) && e.expAmt >= 500 && Math.abs(e.expAmt % 500) < 0.005) add('low', 'custody', e.date, e.no, e.expAmt, T('صرف عهدة/وقود بمبلغ مدوّر', 'Round-amount custody/fuel spend'),
        lbl + T(': مبلغ ' + fmt(e.expAmt) + ' مدوّر على 500. الفواتير الحقيقية نادرًا ما تطلع مدوّرة كده.', ': amount ' + fmt(e.expAmt) + ' is round to 500. Real invoices rarely land exactly round.'),
        T('اطلب الفاتورة الأصلية وقارن المبلغ بالهللة.', 'Ask for the original invoice and compare to the halala.'));
    });

    // تكرار رقم فاتورة
    const byInv = {};
    expEnts.filter(e => e.invNo).forEach(e => (byInv[e.invNo] = byInv[e.invNo] || []).push(e));
    Object.keys(byInv).forEach(inv => {
      const g = byInv[inv]; if (g.length < 2) return;
      const tot = R2(g.reduce((t, e) => t + e.expAmt, 0));
      add('high', 'invoice', g[g.length - 1].date, g[g.length - 1].no, tot, T('رقم فاتورة متكرر في أكتر من قيد', 'Same invoice number in multiple entries'),
        T('فاتورة رقم ' + inv + ' ظهرت في ' + g.length + ' قيود (' + g.map(e => 'قيد ' + (e.no || '—') + ' ' + e.date + ' ' + fmt(e.expAmt)).join('، ') + ') بإجمالي ' + fmt(tot) + '.', 'Invoice ' + inv + ' appears in ' + g.length + ' entries (' + g.map(e => 'entry ' + (e.no || '-') + ' ' + e.date + ' ' + fmt(e.expAmt)).join(', ') + '), total ' + fmt(tot) + '.'),
        T('ممكن دفعات جزئية مشروعة، وممكن تسجيل مكرر. طابق مع كشف المورد قبل أي دفع جديد.', 'Could be legitimate part-payments or a duplicate recording. Match the supplier statement before paying again.'));
    });
    // تكرار مبلغ + بيان
    const byDup = {};
    expEnts.forEach(e => { const key = e.expAmt.toFixed(2) + '|' + norm(e.txt).replace(/[0-9]+/g, '#').slice(0, 70); (byDup[key] = byDup[key] || []).push(e); });
    Object.keys(byDup).forEach(key => {
      const g = byDup[key].slice().sort((a, b) => a.date.localeCompare(b.date)); if (g.length < 2 || g[0].expAmt < opts.minAmt) return;
      for (let i = 1; i < g.length; i++) {
        const gap = daysBetween(g[i - 1].date, g[i].date);
        if (gap <= 90 && g[i].invNo !== g[i - 1].invNo || (gap <= 7 && g[i].expAmt >= 1000)) {
          if (g[i].invNo && g[i].invNo === g[i - 1].invNo) continue; // اتغطى فوق
          add(gap <= 7 ? 'high' : 'med', 'invoice', g[i].date, g[i].no, g[i].expAmt, T('تكرار مشتبه: نفس المبلغ والبيان', 'Suspected duplicate: same amount and narration'),
            T('قيد ' + (g[i - 1].no || '—') + ' بتاريخ ' + g[i - 1].date + ' وقيد ' + (g[i].no || '—') + ' بتاريخ ' + g[i].date + ' بنفس المبلغ ' + fmt(g[i].expAmt) + ' وبيان شبه متطابق، بينهم ' + gap + ' يوم.', 'Entry ' + (g[i - 1].no || '-') + ' on ' + g[i - 1].date + ' and entry ' + (g[i].no || '-') + ' on ' + g[i].date + ' share amount ' + fmt(g[i].expAmt) + ' and near-identical narration, ' + gap + ' days apart.'),
            T('لو ده مصروف دوري ثابت (إيجار/اشتراك) تجاهله، غير كده طابق الفاتورتين.', 'Ignore if a fixed recurring cost (rent/subscription); otherwise match both invoices.'));
        }
      }
    });
    // تقسيم فواتير: نفس اليوم والحساب والبيان 3 قيود فأكثر
    const bySplit = {};
    expEnts.forEach(e => e.expLines.forEach(x => { const key = e.date + '|' + x.code + '|' + norm(x.ds || x.es).replace(/[0-9]+/g, '#').slice(0, 50); (bySplit[key] = bySplit[key] || []).push({ e, v: amt(x) }); }));
    Object.keys(bySplit).forEach(key => {
      const g = bySplit[key]; const uniq = [...new Set(g.map(x => x.e.k))];
      if (uniq.length >= 3) { const tot = R2(g.reduce((t, x) => t + x.v, 0));
        add('med', 'invoice', g[0].e.date, g[0].e.no, tot, T('قيود صغيرة متعددة نفس اليوم والحساب والبيان', 'Several small entries, same day/account/narration'),
          T(g[0].e.date + ': ' + uniq.length + ' قيود على نفس الحساب والبيان بإجمالي ' + fmt(tot) + ' (قيود ' + uniq.map(k => entries[k][0].no || '—').join('، ') + ').', g[0].e.date + ': ' + uniq.length + ' entries on the same account/narration totalling ' + fmt(tot) + '.'),
          T('ممكن فواتير منفصلة حقيقية، وممكن تقسيم فاتورة واحدة. راجع الأصول.', 'Could be genuinely separate invoices, or one invoice split. Check the originals.')); }
    });
    // تسلسل رقم القيد قصاد التاريخ: مؤشر تسجيل بتاريخ سابق
    const numbered = ents.filter(e => /^\d+$/.test(String(e.no).trim())).map(e => ({ e, n: +e.no })).sort((a, b) => a.n - b.n);
    let maxDate = '';
    numbered.forEach(({ e }) => {
      if (maxDate && daysBetween(e.date, maxDate) > 7) add('med', 'date', e.date, e.no, e.expAmt, T('قيد بتاريخ أقدم من تسلسله', 'Entry dated earlier than its sequence'),
        T('قيد ' + e.no + ' تاريخه ' + e.date + '، لكن قيود قبله في التسلسل وصلت لحد ' + maxDate + ' — يعني اتسجل متأخر وبتاريخ سابق بـ ' + daysBetween(e.date, maxDate) + ' يوم على الأقل (مؤشر من التسلسل، مش تاريخ إنشاء فعلي).', 'Entry ' + e.no + ' is dated ' + e.date + ' but earlier-numbered entries already reached ' + maxDate + ' — recorded late and backdated by at least ' + daysBetween(e.date, maxDate) + ' days (sequence indicator, not a true creation date).'),
        T('راجع سبب التأخير وأثره على الفترة والضريبة، خصوصًا لو عبر نهاية شهر.', 'Check the delay reason and period/VAT effect, especially across month-end.'));
      if (e.date > maxDate) maxDate = e.date;
    });

    // ---- العهد ----
    const custMap = {};
    L.filter(isCustodyAcct).forEach(l => {
      const key = (l.code || '') + ' - ' + (l.acct || '');
      const c = custMap[key] = custMap[key] || { key, code: l.code || '', acct: l.acct || '', adv: 0, settled: 0, moves: [], last: '' };
      const v = amt(l);
      if (v > 0) c.adv = R2(c.adv + v); else c.settled = R2(c.settled - v);
      c.moves.push({ date: l.date, no: l.no || '', v, ds: l.ds || l.es || '' });
      if (l.date > c.last) c.last = l.date;
    });
    const custodies = Object.values(custMap).map(c => {
      c.moves.sort((a, b) => a.date.localeCompare(b.date));
      c.balance = R2(c.adv - c.settled);
      // FIFO: أقدم دفعة عهدة لسه ما اتغطتش بالتسويات
      let pool = c.settled; c.oldestOpen = ''; c.openAmt = 0;
      c.moves.filter(m => m.v > 0).forEach(m => { const use = Math.min(Math.max(pool, 0), m.v); pool = R2(pool - use); const rem = R2(m.v - use); if (rem > 0.005) { if (!c.oldestOpen) c.oldestOpen = m.date; c.openAmt = R2(c.openAmt + rem); } });
      c.ageDays = c.oldestOpen ? daysBetween(c.oldestOpen, opts.today) : 0;
      return c;
    }).sort((a, b) => b.balance - a.balance);
    custodies.forEach(c => {
      if (c.balance < -0.005) add('high', 'custody', c.last, '', -c.balance, T('عهدة برصيد سالب', 'Custody with negative balance'),
        T(c.key + ': التسويات ' + fmt(c.settled) + ' أكبر من العهد المستلمة ' + fmt(c.adv) + ' برصيد سالب ' + fmt(c.balance) + '.', c.key + ': settlements ' + fmt(c.settled) + ' exceed advances ' + fmt(c.adv) + ', balance ' + fmt(c.balance) + '.'),
        T('ممكن صرف من جيب صاحب العهدة، وممكن تسوية مكررة. طابق كشف العهدة حركة حركة.', 'Could be out-of-pocket spend or a duplicate settlement. Reconcile movement by movement.'));
      else if (c.balance > 0.005 && c.ageDays > opts.staleDays) add(c.ageDays > 90 ? 'high' : 'med', 'custody', c.oldestOpen, '', c.balance, T('عهدة قديمة لسه ما اتسوّتش', 'Old unsettled custody'),
        T(c.key + ': رصيد مفتوح ' + fmt(c.balance) + '، وأقدم مبلغ لسه ما اتسوّاش من ' + c.oldestOpen + ' — عمره ' + c.ageDays + ' يوم (FIFO). آخر حركة ' + c.last + '.', c.key + ': open balance ' + fmt(c.balance) + ', oldest unsettled amount from ' + c.oldestOpen + ' — ' + c.ageDays + ' days old (FIFO). Last movement ' + c.last + '.'),
        T('اطلب كشف تسوية بالفواتير أو رد النقد، وما تصرفش عهدة جديدة قبل تسوية القديمة.', 'Request a settlement statement with invoices or cash back; no new advance before settling the old.'));
    });

    // ---- الوقود ----
    const fills = expEnts.filter(e => e.fuel).map(e => {
      const src = e.creditSrc.slice().sort((a, b) => b.v - a.v)[0];
      return { date: e.date, no: e.no, amt: e.expAmt, invNo: e.invNo, docDate: e.docDate, att: e.att,
        liters: extractLiters(e.txt), odo: extractOdo(e.txt),
        source: src ? (src.custody ? T('عهدة: ', 'Custody: ') + src.acct : src.acct) : T('غير واضح من القيد', 'unclear from entry'),
        fromCustody: !!(src && src.custody), ds: (e.expLines[0] && (e.expLines[0].ds || e.expLines[0].es)) || e.txt.slice(0, 80) };
    }).sort((a, b) => a.date.localeCompare(b.date) || String(a.no).localeCompare(String(b.no)));
    const fuelAmts = fills.map(f => f.amt); const fuelMed = median(fuelAmts);
    const ppl = fills.filter(f => f.liters > 0).map(f => f.amt / f.liters); const pplMed = median(ppl);
    fills.forEach((f, i) => {
      f.gapDays = i ? daysBetween(fills[i - 1].date, f.date) : null;
      f.ppl = f.liters > 0 ? R2(f.amt / f.liters) : null;
      f.km = (i && f.odo && fills[i - 1].odo && f.odo > fills[i - 1].odo) ? f.odo - fills[i - 1].odo : null;
      f.l100 = (f.km && f.liters > 0) ? R2(f.liters / f.km * 100) : null;
      const lbl = T('تعبئة قيد ', 'Fill entry ') + (f.no || '—') + ' · ' + f.date;
      if (f.docDate && daysBetween(f.docDate, f.date) > 7) add('med', 'fuel', f.date, f.no, f.amt, T('تعبئة وقود اتسجلت متأخر', 'Fuel fill recorded late'),
        lbl + T(': تاريخ التعبئة/الفاتورة في البيان ' + f.docDate + ' وتاريخ التسجيل (القيد) ' + f.date + ' — فرق ' + daysBetween(f.docDate, f.date) + ' يوم.', ': fill/invoice date in narration ' + f.docDate + ', recording (entry) date ' + f.date + ' — ' + daysBetween(f.docDate, f.date) + ' days apart.'),
        T('التسجيل المتأخر بيبوّظ مقارنة الاستهلاك بالفترة. سجّل التعبئة في يومها.', 'Late recording distorts period consumption. Record fills on their day.'));
      if (i && f.date === fills[i - 1].date && Math.abs(f.amt - fills[i - 1].amt) < 0.005) add('high', 'fuel', f.date, f.no, f.amt, T('تعبئتين نفس اليوم ونفس المبلغ', 'Two fills same day, same amount'),
        lbl + T(': نفس مبلغ تعبئة قيد ' + (fills[i - 1].no || '—') + ' في نفس اليوم ' + fmt(f.amt) + '.', ': same amount as fill entry ' + (fills[i - 1].no || '-') + ' on the same day, ' + fmt(f.amt) + '.'),
        T('ممكن عربيتين، وممكن تسجيل مكرر. طابق فاتورة المحطة ورقم العربية.', 'Could be two vehicles or a duplicate. Match the station invoice and vehicle.'));
      else if (i && f.date === fills[i - 1].date) add('low', 'fuel', f.date, f.no, f.amt, T('أكتر من تعبئة في نفس اليوم', 'More than one fill on the same day'),
        lbl + T(': تعبئة تانية في نفس اليوم بمبلغ ' + fmt(f.amt) + '.', ': another fill the same day, ' + fmt(f.amt) + '.'),
        T('اتأكد إنها عربيات/مشاوير مختلفة فعلًا.', 'Confirm genuinely different vehicles/trips.'));
      if (fuelMed && fills.length >= 5 && f.amt > fuelMed * 2.5) add('med', 'fuel', f.date, f.no, f.amt, T('تعبئة وقود أكبر بكتير من المعتاد', 'Fuel fill far above usual'),
        lbl + T(': مبلغ ' + fmt(f.amt) + ' ووسيط التعبئات ' + fmt(fuelMed) + ' — أكتر من ضعفين ونص.', ': amount ' + fmt(f.amt) + ', median fill ' + fmt(fuelMed) + ' — over 2.5x.'),
        T('تانك أكبر/عربية تانية/تجميع فواتير؟ طابق الفاتورة واللترات.', 'Bigger tank, another vehicle, or bundled invoices? Match invoice and liters.'));
      if (f.ppl && pplMed && Math.abs(f.ppl - pplMed) / pplMed > 0.2) add('med', 'fuel', f.date, f.no, f.amt, T('سعر لتر الوقود شاذ', 'Fuel price per liter is off'),
        lbl + T(': ' + fmt(f.amt) + ' ÷ ' + f.liters + ' لتر = ' + fmt(f.ppl) + ' للتر، ووسيط سعر اللتر ' + fmt(R2(pplMed)) + ' — فرق أكتر من 20%.', ': ' + fmt(f.amt) + ' / ' + f.liters + 'L = ' + fmt(f.ppl) + '/L, median ' + fmt(R2(pplMed)) + '/L — over 20% off.'),
        T('ممكن نوع وقود مختلف، وممكن لترات أو مبلغ مكتوب غلط. راجع الفاتورة.', 'Different fuel grade, or liters/amount written wrong. Check the invoice.'));
      if (f.l100 && (f.l100 > 25 || f.l100 < 3)) add('med', 'fuel', f.date, f.no, f.amt, T('استهلاك وقود شاذ لكل 100 كم', 'Fuel consumption per 100km is off'),
        lbl + T(': ' + f.liters + ' لتر على ' + f.km + ' كم = ' + f.l100 + ' لتر/100كم.', ': ' + f.liters + 'L over ' + f.km + 'km = ' + f.l100 + ' L/100km.'),
        T('راجع قراءة العداد واللترات: غلطة رقم واحد بتقلب الاستهلاك، والاستهلاك العالي الحقيقي علامة صيانة/تسريب/استخدام تاني.', 'Check odometer and liters: one digit flips consumption; genuinely high use signals maintenance, leak, or other use.'));
      if (!f.liters) add('low', 'fuel', f.date, f.no, f.amt, T('تعبئة وقود من غير لترات في البيان', 'Fuel fill with no liters in narration'),
        lbl + T(': مبلغ ' + fmt(f.amt) + ' ومفيش عدد لترات مكتوب، فمش هنعرف سعر اللتر ولا الاستهلاك.', ': amount ' + fmt(f.amt) + ' with no liters written, so price/liter and consumption are unknown.'),
        T('اكتب اللترات وقراءة العداد ورقم العربية في بيان كل تعبئة.', 'Write liters, odometer and vehicle in every fill narration.'));
    });

    const sevRank = { high: 0, med: 1, low: 2 };
    findings.sort((a, b) => sevRank[a.sev] - sevRank[b.sev] || b.amt - a.amt || String(b.date).localeCompare(String(a.date)));
    const gaps = fills.map(f => f.gapDays).filter(g => g !== null && g >= 0);
    const summary = {
      entries: ents.length, expEntries: expEnts.length, expTotal: R2(expEnts.reduce((t, e) => t + e.expAmt, 0)),
      attKnown, noAtt: attKnown ? expEnts.filter(e => e.att === 0 && e.expAmt >= opts.minAmt).length : null,
      noInv: expEnts.filter(e => !e.invNo && e.expAmt >= opts.minAmt).length,
      high: findings.filter(f => f.sev === 'high').length, med: findings.filter(f => f.sev === 'med').length, low: findings.filter(f => f.sev === 'low').length,
      custodyBalance: R2(custodies.reduce((t, c) => t + c.balance, 0)), custodyCount: custodies.length,
      staleCustody: custodies.filter(c => c.balance > 0.005 && c.ageDays > opts.staleDays).length,
      fuelFills: fills.length, fuelTotal: R2(fills.reduce((t, f) => t + f.amt, 0)),
      fuelFromCustody: R2(fills.filter(f => f.fromCustody).reduce((t, f) => t + f.amt, 0)),
      fuelAvgGap: gaps.length ? R2(gaps.reduce((t, g) => t + g, 0) / gaps.length) : null,
      fuelLiters: R2(fills.reduce((t, f) => t + (f.liters || 0), 0)),
      fuelPplMed: pplMed ? R2(pplMed) : null
    };
    return { findings, custodies, fills, summary, attKnown };
  }
  window.__RHINVAUDIT = { audit, extractInvNo, extractDocDate, extractLiters, extractOdo };

  function demoLines() {
    const mk = (date, no, code, acct, ds, dr, cr, att, cc) => ({ date, no, ek: 'e' + no, code, acct, ds, es: ds, dr, cr, drc: dr * 100, crc: cr * 100, cc: cc || 'مشروع أ', att });
    return [
      mk('2026-12-01', '101', '120431', 'عهدة أبو وائل', 'صرف عهدة نقدية', 5000, 0, 1), mk('2026-12-01', '101', '110102', 'بنك', 'صرف عهدة', 0, 5000, 1),
      mk('2026-12-03', '102', '610501', 'وقود ومحروقات', 'تعبئة وقود فاتورة رقم F-881 بتاريخ 2026-12-03 عدد 40 لتر عداد 120500 كم', 92, 0, 1),
      mk('2026-12-03', '102', '120431', 'عهدة أبو وائل', 'تعبئة وقود من العهدة', 0, 92, 1),
      mk('2026-12-10', '103', '610501', 'وقود ومحروقات', 'تعبئة وقود فاتورة رقم F-902 بتاريخ 2026-11-20 عدد 42 لتر عداد 121100 كم', 96.6, 0, 0),
      mk('2026-12-10', '103', '120431', 'عهدة أبو وائل', 'تعبئة وقود من العهدة', 0, 96.6, 0),
      mk('2026-12-12', '104', '510101', 'مشتريات خامات', 'فاتورة مشتريات رقم 778 شاملة الضريبة', 10000, 0, 1),
      mk('2026-12-12', '104', '120501', 'ضريبة مدخلات', 'ضريبة مدخلات فاتورة 778', 1200, 0, 1),
      mk('2026-12-12', '104', '221101', 'مورد الخامات', 'فاتورة 778', 0, 11200, 1),
      mk('2026-12-15', '105', '510101', 'مشتريات خامات', 'فاتورة مشتريات رقم 778', 10000, 0, 0),
      mk('2026-12-15', '105', '221101', 'مورد الخامات', 'فاتورة 778', 0, 10000, 0),
      mk('2026-12-20', '106', '610501', 'وقود ومحروقات', 'وقود من العهدة', 500, 0, 0),
      mk('2026-12-20', '106', '120431', 'عهدة أبو وائل', 'وقود', 0, 500, 0)
    ];
  }

  const ST = window.__INVAUDITST = window.__INVAUDITST || { cat: 'all', sev: 'all', q: '', lag: 30, stale: 30, min: 100 };
  const SEV = { high: ['🔴 عالي', '🔴 High', '#b91c1c'], med: ['🟠 متوسط', '🟠 Medium', '#b45309'], low: ['🟡 منخفض', '🟡 Low', '#a16207'] };
  const CAT = { invoice: ['🧾 فواتير', '🧾 Invoices'], custody: ['👛 عهدة', '👛 Custody'], fuel: ['⛽ وقود', '⛽ Fuel'], date: ['📅 تواريخ وتسجيل', '📅 Dates & recording'] };
  const getData = () => {
    let lines = null; try { lines = window.__STMT && window.__STMT.lines(); } catch (e) { lines = null; }
    const demo = !(lines && lines.length);
    return { demo, res: audit(demo ? demoLines() : lines, { lagDays: +ST.lag || 30, staleDays: +ST.stale || 30, minAmt: +ST.min || 0 }) };
  };

  E.views.invaudit = () => {
    const { demo, res } = getData(); const s = res.summary;
    const q = norm(ST.q);
    const shown = res.findings.filter(f => (ST.cat === 'all' || f.cat === ST.cat) && (ST.sev === 'all' || f.sev === ST.sev) &&
      (!q || norm(f.title + ' ' + f.detail + ' ' + f.no).includes(q)));
    let h = '<div class="card"><h3>🕵️ ' + T('مراقبة الفواتير والعهدة والوقود', 'Invoice, custody & fuel watch') + '</h3>' +
      '<div class="hint">' + T('مراجعة شاملة من قيودك المحمّلة نفسها: كل قيد مصروف/مشتريات يتراجع (رقم فاتورة، مرفق، تكرار، ضريبة مدخلات 15%، مركز تكلفة، مبلغ شاذ)، وتاريخ الفاتورة المكتوب في البيان يتراقب قصاد تاريخ القيد عشان يبان تأخير التسجيل، وتسلسل أرقام القيود قصاد تواريخها عشان يبان القيد المسجل متأخر بتاريخ سابق. والعهدة: رصيد كل عهدة وعمر أقدم مبلغ لسه ما اتسوّاش. والوقود: كل تعبئة بتاريخها ومبلغها ومصدرها واللترات وسعر اللتر والعداد والاستهلاك. دي ملاحظات مراجعة للتحقق، مش إثبات خطأ ولا تلاعب.', 'Full review from your loaded journals: every expense/purchase entry checked (invoice number, attachment, duplicates, 15% input VAT, cost center, amount outliers); invoice date written in the narration vs entry date to expose recording lag; entry-number sequence vs dates to expose late backdated recording. Custody: each balance and age of the oldest unsettled amount. Fuel: every fill with date, amount, source, liters, price/liter, odometer, consumption. These are review flags to verify, not proof of error or manipulation.') + '</div>' +
      '<div class="hint" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 12px">' + T('حدود البيانات بصراحة: المحمّل هنا تاريخ القيد وبيانه ومرفقاته بعددها، مش تاريخ إنشاء القيد في النظام ولا صورة الفاتورة. فلو تاريخ الفاتورة أو اللترات أو العداد مش مكتوبين في البيان، الأداة هتقول «غير مكتوب» بدل ما تخمن. اكتبهم في البيان وهتتراقب تلقائيًا.', 'Data limits, honestly: loaded data has entry date, narration and attachment count — not the system creation date or the invoice image. If invoice date, liters or odometer are not written in the narration, the tool says "not written" instead of guessing. Write them in the narration and they get watched automatically.') +
      (s.attKnown ? '' : '<br><b>' + T('المرفقات: البيانات المحمّلة مفيهاش عمود مرفقات، ففحص «من غير مرفق» واقف لحد ما تسحب/ترفع بيانات فيها المرفقات.', 'Attachments: loaded data has no attachment column, so the no-attachment check is paused until data with attachments is loaded.') + '</b>') + '</div>' +
      (demo ? '<div class="hint" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 12px">' + T('مفيش بيانات محمّلة، فالمعروض مثال تعليمي فيه أخطاء مقصودة. اسحب بياناتك أو ارفع قيودك وهتظهر مراقبتك الحقيقية.', 'No data loaded, so this is a teaching example with planted issues. Pull/upload your journals for your real watch.') + '</div>' : '') +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">' +
      [['🧾', s.expEntries, T('قيد مصروف/مشتريات اتراجع · ' + fmt(s.expTotal), 'expense entries reviewed · ' + fmt(s.expTotal))],
       ['🔴', s.high, T('ملاحظة عالية', 'high flags')], ['🟠', s.med, T('ملاحظة متوسطة', 'medium flags')],
       ['👛', fmt(s.custodyBalance), T('رصيد العهد المفتوح (' + s.custodyCount + ' عهدة، ' + s.staleCustody + ' قديمة)', 'open custody balance')],
       ['⛽', s.fuelFills + ' · ' + fmt(s.fuelTotal), T('تعبئة وقود · منها من العهدة ' + fmt(s.fuelFromCustody), 'fuel fills · from custody ' + fmt(s.fuelFromCustody))],
       ['📎', s.attKnown ? s.noAtt : '—', T('مصروف من غير مرفق · ' + s.noInv + ' من غير رقم فاتورة', 'expenses w/o attachment · ' + s.noInv + ' w/o invoice no.')]]
        .map(x => '<div style="flex:1;min-width:160px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:900;color:#14285a">' + x[0] + ' ' + x[1] + '</div><div>' + x[2] + '</div></div>').join('') + '</div>' +
      '<div class="row noprint" style="gap:8px;flex-wrap:wrap;align-items:end">' +
      '<label>' + T('تأخير تسجيل أكتر من (يوم)', 'Recording lag over (days)') + '<input id="ia-lag" type="number" min="1" value="' + esc(ST.lag) + '" style="width:80px"></label>' +
      '<label>' + T('عهدة قديمة بعد (يوم)', 'Custody stale after (days)') + '<input id="ia-stale" type="number" min="1" value="' + esc(ST.stale) + '" style="width:80px"></label>' +
      '<label>' + T('تجاهل مصروف أقل من', 'Ignore expenses under') + '<input id="ia-min" type="number" min="0" value="' + esc(ST.min) + '" style="width:90px"></label>' +
      '<label>' + T('النوع', 'Category') + '<select id="ia-cat"><option value="all">' + T('الكل', 'All') + '</option>' + Object.keys(CAT).map(c => '<option value="' + c + '"' + (ST.cat === c ? ' selected' : '') + '>' + T(CAT[c][0], CAT[c][1]) + '</option>').join('') + '</select></label>' +
      '<label>' + T('الخطورة', 'Severity') + '<select id="ia-sev"><option value="all">' + T('الكل', 'All') + '</option>' + Object.keys(SEV).map(c => '<option value="' + c + '"' + (ST.sev === c ? ' selected' : '') + '>' + T(SEV[c][0], SEV[c][1]) + '</option>').join('') + '</select></label>' +
      '<input id="ia-q" placeholder="🔍 ' + T('ابحث في الملاحظات', 'Search flags') + '" value="' + esc(ST.q) + '" style="min-width:200px">' +
      '<button class="btn" id="ia-copy">📋 ' + T('نسخ التقرير', 'Copy report') + '</button> <button class="btn" id="ia-csv">⬇ CSV</button></div></div>';

    h += '<div class="card"><h4 style="color:#14285a">🚩 ' + T('ملاحظات المراقبة', 'Watch flags') + ' (' + shown.length + (shown.length !== res.findings.length ? ' / ' + res.findings.length : '') + ')</h4>';
    if (!shown.length) h += '<p>' + T('مفيش ملاحظات مطابقة للفلتر الحالي.', 'No flags match the current filter.') + '</p>';
    else {
      h += '<div style="overflow:auto;max-height:560px"><table class="t"><thead><tr><th>' + T('الخطورة', 'Severity') + '</th><th>' + T('النوع', 'Category') + '</th><th>' + T('التاريخ / القيد', 'Date / entry') + '</th><th class="n">' + T('المبلغ', 'Amount') + '</th><th>' + T('الملاحظة ودليلها', 'Flag and its evidence') + '</th><th>' + T('تعمل إيه', 'What to do') + '</th></tr></thead><tbody>' +
        shown.slice(0, 300).map(f => '<tr><td><b style="color:' + SEV[f.sev][2] + '">' + T(SEV[f.sev][0], SEV[f.sev][1]) + '</b></td><td>' + T(CAT[f.cat][0], CAT[f.cat][1]) + '</td><td>' + esc(f.date) + (f.no ? '<br><span class="muted">' + T('قيد ', 'entry ') + esc(f.no) + '</span>' : '') + '</td><td class="n">' + (f.amt ? fmt(f.amt) : '') + '</td><td><b>' + esc(f.title) + '</b><br>' + esc(f.detail) + '</td><td>' + esc(f.action) + '</td></tr>').join('') +
        '</tbody></table></div>' + (shown.length > 300 ? '<p class="muted">' + T('معروض أول 300 ملاحظة بالأعلى خطورة ومبلغًا؛ ضيّق الفلتر أو نزّل CSV للكل.', 'Showing first 300 by severity/amount; narrow the filter or download CSV for all.') + '</p>' : '');
    }
    h += '</div>';

    h += '<div class="card"><h4 style="color:#14285a">👛 ' + T('العهد: الرصيد والعمر والتسوية', 'Custodies: balance, age, settlement') + '</h4>';
    if (!res.custodies.length) h += '<p>' + T('مفيش حسابات عهدة/سلف في القيود المحمّلة (الاسم فيه عهدة/سلفة أو الكود يبدأ 12043).', 'No custody/advance accounts in the loaded journals.') + '</p>';
    else h += '<div style="overflow:auto"><table class="t"><thead><tr><th>' + T('العهدة', 'Custody') + '</th><th class="n">' + T('استلم', 'Received') + '</th><th class="n">' + T('اتسوّى/اتصرف', 'Settled/spent') + '</th><th class="n">' + T('الرصيد المفتوح', 'Open balance') + '</th><th>' + T('أقدم مبلغ لسه مفتوح', 'Oldest open amount') + '</th><th>' + T('آخر حركة', 'Last movement') + '</th></tr></thead><tbody>' +
      res.custodies.map(c => '<tr><td><b>' + esc(c.key) + '</b><details><summary style="cursor:pointer;color:#b45309;font-weight:700">' + T('حركاتها (' + c.moves.length + ')', 'Movements (' + c.moves.length + ')') + '</summary>' +
        c.moves.slice(-60).map(m => esc(m.date) + ' ← ' + (m.v > 0 ? '+' : '') + fmt(m.v) + (m.no ? ' (' + T('قيد ', 'entry ') + esc(m.no) + ')' : '') + (m.ds ? ' · ' + esc(m.ds) : '')).join('<br>') + '</details></td>' +
        '<td class="n">' + fmt(c.adv) + '</td><td class="n">' + fmt(c.settled) + '</td><td class="n"><b style="color:' + (c.balance < -0.005 ? '#b91c1c' : c.balance > 0.005 && c.ageDays > (+ST.stale || 30) ? '#b45309' : '#14285a') + '">' + fmt(c.balance) + '</b></td>' +
        '<td>' + (c.oldestOpen ? esc(c.oldestOpen) + '<br><span class="muted">' + T('عمره ' + c.ageDays + ' يوم', c.ageDays + ' days old') + '</span>' : T('متسوّية بالكامل', 'fully settled')) + '</td><td>' + esc(c.last) + '</td></tr>').join('') +
      '</tbody></table></div>';
    h += '</div>';

    h += '<div class="card"><h4 style="color:#14285a">⛽ ' + T('الوقود: كل تعبئة بتاريخها ومصدرها واستهلاكها', 'Fuel: every fill, source and consumption') + '</h4>' +
      '<div class="hint">' + T('إجمالي الوقود ' + fmt(s.fuelTotal) + ' في ' + s.fuelFills + ' تعبئة، منها من العهدة ' + fmt(s.fuelFromCustody) + '، لترات مكتوبة ' + fmt(s.fuelLiters) + '، وسيط سعر اللتر ' + (s.fuelPplMed ? fmt(s.fuelPplMed) : T('غير متاح: اللترات مش مكتوبة', 'n/a: liters not written')) + '، متوسط الأيام بين التعبئات ' + (s.fuelAvgGap !== null ? s.fuelAvgGap : '—') + '.', 'Fuel total ' + fmt(s.fuelTotal) + ' in ' + s.fuelFills + ' fills, from custody ' + fmt(s.fuelFromCustody) + '.') + '</div>';
    if (!res.fills.length) h += '<p>' + T('مفيش تعبئات وقود في القيود المحمّلة (حساب/بيان فيه وقود/بنزين/ديزل/محروقات).', 'No fuel fills in the loaded journals.') + '</p>';
    else h += '<div style="overflow:auto;max-height:480px"><table class="t"><thead><tr><th>' + T('تاريخ التسجيل (القيد)', 'Recording date (entry)') + '</th><th>' + T('تاريخ التعبئة/الفاتورة', 'Fill/invoice date') + '</th><th class="n">' + T('المبلغ', 'Amount') + '</th><th>' + T('المصدر', 'Source') + '</th><th>' + T('رقم الفاتورة', 'Invoice no.') + '</th><th class="n">' + T('لتر', 'Liters') + '</th><th class="n">' + T('سعر اللتر', 'Price/L') + '</th><th class="n">' + T('العداد', 'Odometer') + '</th><th class="n">' + T('كم من اللي قبلها', 'Km since prev') + '</th><th class="n">' + T('لتر/100كم', 'L/100km') + '</th><th class="n">' + T('أيام من اللي قبلها', 'Days since prev') + '</th></tr></thead><tbody>' +
      res.fills.slice(-150).map(f => '<tr><td>' + esc(f.date) + (f.no ? '<br><span class="muted">' + T('قيد ', 'entry ') + esc(f.no) + '</span>' : '') + '</td><td>' + (f.docDate ? esc(f.docDate) : '<span class="muted">' + T('مش مكتوب في البيان', 'not in narration') + '</span>') + '</td><td class="n"><b>' + fmt(f.amt) + '</b></td><td>' + esc(f.source) + '</td><td>' + (f.invNo ? esc(f.invNo) : '<span class="muted">—</span>') + (f.att === 0 ? '<br><span style="color:#b45309;font-weight:700">' + T('من غير مرفق', 'no attachment') + '</span>' : '') + '</td><td class="n">' + (f.liters || '—') + '</td><td class="n">' + (f.ppl ? fmt(f.ppl) : '—') + '</td><td class="n">' + (f.odo ? fmt(f.odo) : '—') + '</td><td class="n">' + (f.km ? fmt(f.km) : '—') + '</td><td class="n">' + (f.l100 || '—') + '</td><td class="n">' + (f.gapDays !== null ? f.gapDays : '—') + '</td></tr>').join('') +
      '</tbody></table></div>';
    h += '</div>';

    h += '<div class="card"><h4 style="color:#14285a">📖 ' + T('شرح كامل: المراقبة دي بتشتغل إزاي وحالاتها', 'Full explanation: how this watch works and its cases') + '</h4>' +
      acc(term('Invoice Watch', 'مراقبة الفواتير'),
        T('كل قيد مصروف أو مشتريات بيعدي على فحوصات ثابتة، وكل ملاحظة طالعة بدليلها (قيد وتاريخ ومبلغ) وخطوة التحقق.', 'Every expense/purchase entry passes fixed checks; each flag carries its evidence (entry, date, amount) and verification step.') +
        '<div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 12px;margin:8px 0;font-weight:700">' + T('قيد مصروف', 'expense entry') + arw + T('رقم فاتورة؟ مرفق؟', 'invoice no.? attachment?') + arw + T('تكرار؟ ضريبة 15%؟', 'duplicate? VAT 15%?') + arw + T('تاريخ مستند قصاد تاريخ قيد', 'document date vs entry date') + arw + T('ملاحظة بدليلها', 'flag with evidence') + '</div>' +
        ex(T('فاتورة 778 اتسجلت قيد 104 بمبلغ 10,000 + ضريبة مدخلات 1,200 (المفروض 1,500) وبعدين اتسجلت تاني قيد 105 من غير مرفق: الأداة تطلع 3 ملاحظات: رقم فاتورة متكرر، ضريبة مش 15%، ومصروف من غير مرفق — وانت تطابق مع أصل الفاتورة وكشف المورد.', 'Invoice 778 recorded in entry 104 at 10,000 + input VAT 1,200 (should be 1,500), then again in entry 105 with no attachment: three flags — repeated invoice number, VAT not 15%, no attachment — then you match the original and supplier statement.')), true) +
      acc(term('Recording Lag', 'تأخير التسجيل') + ' + ' + term('Backdating', 'التسجيل بتاريخ سابق'),
        T('تاريخ التسجيل الحقيقي (إمتى القيد اتعمل في النظام) مش موجود في البيانات المحمّلة، فبنراقبه بمؤشرين معلنين: 1) تاريخ الفاتورة/التعبئة المكتوب في البيان قصاد تاريخ القيد: الفرق هو تأخير التسجيل. 2) تسلسل رقم القيد قصاد تاريخه: لو قيد رقمه أكبر وتاريخه أقدم بكتير من قيود قبله، يبقى اتسجل متأخر وبتاريخ سابق. المؤشرين للمراجعة مش إثبات، لأن البيان ممكن يكون فيه تاريخ استحقاق مش تاريخ فاتورة.', 'The true creation date is not in the loaded data, so two declared indicators watch it: 1) invoice/fill date written in the narration vs entry date = recording lag. 2) entry-number sequence vs date: a higher-numbered entry dated far earlier than previous ones was recorded late and backdated. Indicators for review, not proof, since a narration date may be a due date.') +
        ex(T('تعبئة بتاريخ 20/11 اتسجلت قيد 10/12: فرق 20 يوم. ولو الحد اللي اخترته 30 يوم مش هتطلع ملاحظة تأخير عامة، لكن الوقود حدّه 7 أيام لأنه استهلاك يومي.', 'A 20/11 fill recorded 10/12 is a 20-day lag. Under a 30-day general threshold no general flag, but fuel uses 7 days because it is daily consumption.'))) +
      acc(term('Custody / Imprest', 'العهدة') + ' + ' + term('FIFO', 'الأقدم يُسوّى أولًا'),
        T('العهدة نقد مع شخص يصرف ويسوّي بالفواتير. الرصيد المفتوح = استلم − اتسوّى. عمر العهدة بيتحسب FIFO: التسويات بتغطي أقدم دفعة الأول، فاللي يفضل مفتوح عمره من تاريخ دفعته. عهدة قديمة مفتوحة يعني نقد بره الشركة من غير فواتير أو رد.', 'Custody is cash with a person who spends and settles with invoices. Open balance = received − settled. Age is FIFO: settlements cover the oldest advance first, so what remains open ages from its advance date. Old open custody is cash outside the company without invoices or return.') +
        ex(T('استلم 5,000 يوم 1/12 وصرف وقود 92 + 96.6 + 500 = 688.6، الرصيد المفتوح 4,311.4 وعمره من 1/12. لو عدى حد القدم اللي اخترته تطلع ملاحظة عهدة قديمة.', 'Received 5,000 on 1/12, spent fuel 92 + 96.6 + 500 = 688.6, open balance 4,311.4 ageing from 1/12. Past your stale threshold it flags as old custody.'))) +
      acc(term('Fuel Consumption', 'استهلاك الوقود'),
        T('المراقبة الكاملة للوقود محتاجة 4 بيانات في بيان كل تعبئة: تاريخ التعبئة، رقم فاتورة المحطة، عدد اللترات، وقراءة العداد (ورقم العربية لو أكتر من عربية). بيهم يتحسب سعر اللتر = المبلغ ÷ اللترات، والمسافة = عداد النهاردة − عداد التعبئة اللي قبلها، والاستهلاك = اللترات ÷ المسافة × 100.', 'Full fuel watch needs 4 items in every fill narration: fill date, station invoice number, liters, odometer (plus vehicle if several). Then price/liter = amount/liters, distance = odometer difference, consumption = liters/distance × 100.') +
        ex(T('تعبئة 40 لتر بـ92 (2.30 للتر) عند عداد 120,500، واللي بعدها 42 لتر عند 121,100: المسافة 600 كم والاستهلاك 42 ÷ 600 × 100 = 7 لتر/100كم. لو طلع 25+ أو أقل من 3، راجع العداد واللترات الأول.', '40L for 92 (2.30/L) at odometer 120,500, next 42L at 121,100: distance 600km, consumption 42/600×100 = 7 L/100km. Above 25 or below 3, check odometer and liters first.'))) +
      acc(T('حالات كاملة: إمتى الملاحظة تبقى طبيعية ومش غلط؟', 'Complete cases: when is a flag actually normal?'),
        '<b>' + T('حالة 1 — دفعات جزئية:', 'Case 1 — part payments:') + '</b> ' + T('نفس رقم الفاتورة في قيدين ممكن يكون دفعتين على نفس الفاتورة، مش تكرار. الدليل: مجموع الدفعات = قيمة الفاتورة وكشف المورد بيأكد.', 'Same invoice number in two entries can be two payments on one invoice. Evidence: payments sum to the invoice total and the supplier statement confirms.') + '<br>' +
        '<b>' + T('حالة 2 — مصروف دوري ثابت:', 'Case 2 — fixed recurring:') + '</b> ' + T('إيجار/اشتراك بنفس المبلغ والبيان كل شهر هيطلع «تكرار مشتبه» وهو طبيعي. اتأكد إنه دوري وسيبه.', 'Rent/subscription at the same amount/narration monthly flags as suspected duplicate but is normal. Confirm it is recurring and leave it.') + '<br>' +
        '<b>' + T('حالة 3 — ضريبة مش 15%:', 'Case 3 — VAT not 15%:') + '</b> ' + T('فاتورة فيها بنود معفية أو صفرية جنب خاضعة، فالضريبة أقل من 15% من الإجمالي وده صح. المطابقة بند بند هي الحكم.', 'An invoice mixing exempt/zero-rated with taxable lines correctly has VAT below 15% of total. Line-by-line matching decides.') + '<br>' +
        '<b>' + T('حالة 4 — صرف جمعة ومبلغ مدوّر:', 'Case 4 — Friday / round amount:') + '</b> ' + T('شغل موقع يوم جمعة حقيقي، وفاتورة بمبلغ مدوّر ممكنة. دي ملاحظات منخفضة للعينة والمطابقة، مش اتهام.', 'Friday site work is real and round invoices happen. Low flags for sampling/matching, not accusations.') + '<br>' +
        '<b>' + T('حالة 5 — عهدة سالبة:', 'Case 5 — negative custody:') + '</b> ' + T('صاحب العهدة صرف من جيبه وسوّى أكتر ما استلم، فيبقى له عند الشركة. أو تسوية اتسجلت مرتين. كشف العهدة حركة حركة بيفرق بينهم.', 'The holder spent out of pocket and settled more than received, so the company owes him — or a settlement was recorded twice. Movement-by-movement reconciliation separates them.') + '<br>' +
        '<b>' + T('حالة 6 — تعبئتين نفس اليوم:', 'Case 6 — two fills same day:') + '</b> ' + T('عربيتين أو مشوار طويل حقيقي، أو نفس الفاتورة اتسجلت مرتين. رقم العربية وفاتورة المحطة في البيان بيحسموا.', 'Two vehicles or a long trip, or the same invoice twice. Vehicle and station invoice in the narration settle it.')) +
      acc(T('تعمل إيه بالنتيجة؟ ترتيب المراجعة', 'What to do: review order'),
        T('ابدأ بالأحمر (عالي): رقم فاتورة متكرر، تعبئة مكررة، عهدة سالبة، تاريخ مستقبلي. بعدين البرتقالي: تأخير تسجيل، عهدة قديمة، ضريبة مش 15%، سعر لتر/استهلاك شاذ. الأصفر للعينة وتحسين البيان والمرفقات. وكل ملاحظة اتأكدت إنها طبيعية، سيبها وعدّي — الهدف فواتير وعهدة ووقود يتراقبوا أول بأول، مش صفر ملاحظات.', 'Start red (high): repeated invoice, duplicate fill, negative custody, future date. Then orange: recording lag, old custody, VAT not 15%, price/liter or consumption off. Yellow is for sampling and improving narrations/attachments. A flag verified as normal is left and passed — the goal is invoices, custody and fuel watched continuously, not zero flags.')) +
      '</div>';
    return h;
  };
  E.binds.invaudit = () => {
    const rerender = () => { if (window.__render) window.__render(); };
    [['ia-lag', 'lag'], ['ia-stale', 'stale'], ['ia-min', 'min']].forEach(([id, k]) => { const el = document.getElementById(id); if (el) el.onchange = () => { ST[k] = el.value; rerender(); }; });
    const cat = document.getElementById('ia-cat'); if (cat) cat.onchange = () => { ST.cat = cat.value; rerender(); };
    const sev = document.getElementById('ia-sev'); if (sev) sev.onchange = () => { ST.sev = sev.value; rerender(); };
    const q = document.getElementById('ia-q'); if (q) q.oninput = () => { ST.q = q.value; const p = q.selectionStart; rerender(); const n = document.getElementById('ia-q'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (e) { } } };
    const cp = document.getElementById('ia-copy');
    if (cp) cp.onclick = () => { const { res } = getData(); const s = res.summary;
      const txt = T('مراقبة الفواتير والعهدة والوقود', 'Invoice, custody & fuel watch') + '\n' +
        T('قيود مصروف اتراجعت: ', 'Expense entries reviewed: ') + s.expEntries + ' · ' + fmt(s.expTotal) + '\n' +
        T('ملاحظات عالية/متوسطة/منخفضة: ', 'High/medium/low flags: ') + s.high + '/' + s.med + '/' + s.low + '\n' +
        T('رصيد العهد المفتوح: ', 'Open custody: ') + fmt(s.custodyBalance) + '\n' +
        T('وقود: ', 'Fuel: ') + s.fuelFills + T(' تعبئة · ', ' fills · ') + fmt(s.fuelTotal) + T(' · من العهدة ', ' · from custody ') + fmt(s.fuelFromCustody) + '\n' +
        res.findings.slice(0, 50).map(f => '- [' + T(SEV[f.sev][0], SEV[f.sev][1]) + '] ' + f.date + ' ' + (f.no ? T('قيد ', 'entry ') + f.no + ' ' : '') + f.title + ': ' + f.detail).join('\n');
      if (navigator.clipboard) navigator.clipboard.writeText(txt); if (H().toast) H().toast(T('اتنسخ التقرير', 'Report copied')); };
    const cv = document.getElementById('ia-csv');
    if (cv) cv.onclick = () => { const { res } = getData();
      const csv = 'severity,category,date,entry,amount,title,detail,action\n' + res.findings.map(f => [f.sev, f.cat, f.date, f.no, f.amt, f.title, f.detail, f.action].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'invoice-custody-fuel-watch.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  };
  E.tabs.push(['invaudit', '🕵️ مراقبة الفواتير والعهدة والوقود']);
})();
