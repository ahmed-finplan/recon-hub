(function (root) {
  function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function makeDemo() {
    const R = rng(7);
    const sup = ['شركة الأمل للمقاولات', 'مؤسسة النور للتوريدات', 'الصقر للحديد والصلب', 'شركة الخليج للأسمنت', 'مصنع الرياض للأخشاب', 'مؤسسة البناء الحديث'];
    const ccs = ['مشروع الرياض - برج A', 'مشروع جدة - مجمع سكني', 'المقر الرئيسي', 'مشروع الدمام - مستودعات'];
    const led = [], bank = [];
    let n = 1000;
    for (let i = 0; i < 46; i++) {
      const day = 1 + Math.floor(R() * 28), mo = 9 + Math.floor(i / 16);
      const out = R() > 0.25;
      const amt = Math.round((2000 + R() * 48000) * 100) / 100;
      const s = sup[Math.floor(R() * sup.length)], c = ccs[Math.floor(R() * ccs.length)];
      const d = '2026-' + pad(mo) + '-' + pad(day);
      const sh = Math.floor(R() * 3);
      const bd = new Date(Date.parse(d) + sh * 86400000).toISOString().slice(0, 10);
      n++;
      led.push({ date: d, no: 'JV-' + n, desc: out ? 'سداد فاتورة ' + s + ' رقم ' + (5000 + i) : 'تحصيل من عميل - دفعة ' + (i + 1), sup: out ? s : 'عملاء', cc: c, dr: out ? 0 : amt, cr: out ? amt : 0, bdate: bd, bref: 'FT' + String(26000000 + Math.floor(R() * 9000000)) });
    }
    // differences
    const L = led.map(x => Object.assign({}, x));
    const B = led.map(x => ({ date: x.bdate, desc: (x.cr ? 'TRANSFER OUT ' : 'TRANSFER IN ') + x.desc.slice(0, 18), ref: x.bref, dr: x.cr, cr: x.dr }));
    B.splice(5, 1);            // recorded in books, not in bank (outstanding cheque)
    B.splice(12, 1);
    L.splice(20, 1);           // in bank, not in books
    B.push({ date: '2026-10-31', desc: 'رسوم خدمات بنكية', ref: '', dr: 345.0, cr: 0 });
    B.push({ date: '2026-11-30', desc: 'عمولة تحويلات', ref: '', dr: 115.0, cr: 0 });
    B[8].dr = B[8].dr ? B[8].dr + 90 : B[8].dr;   // amount typo
    if (!B[8].dr) B[8].cr += 90;
    B.push(Object.assign({}, B[3]));              // duplicate in bank
    B.sort((a, b) => a.date < b.date ? -1 : 1);
    const fmt = v => v ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
    const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
    const arDig = s => String(s).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
    const bankRows = [
      ['كشف حساب بنكي', '', '', '', '', ''], ['اسم العميل: شركة المثال للمقاولات', '', '', 'رقم الحساب: SA00 0000 0000 1234', '', ''], ['الفترة من 01/09/2026 إلى 30/11/2026', '', '', '', '', ''], ['', '', '', '', '', ''],
      ['التاريخ', 'البيان', 'رقم المرجع', 'مدين', 'دائن', 'الرصيد']
    ];
    let bal = 250000;
    B.forEach((b, i) => {
      bal += (b.cr || 0) - (b.dr || 0);
      bankRows.push([i % 5 === 0 ? arDig(dm(b.date)) : dm(b.date), b.desc, b.ref, fmt(b.dr), fmt(b.cr), fmt(bal)]);
      if (i === 17) bankRows.push(['', '', '', '', '', '']);
    });
    bankRows.push(['', 'إجمالي الحركات', '', '', '', '']);
    const ledgerRows = [['دفتر الأستاذ - حساب البنك - الراجحي', '', '', '', '', '', ''], ['', '', '', '', '', '', ''], ['التاريخ', 'رقم القيد', 'البيان', 'المورد', 'مركز التكلفة', 'مدين', 'دائن']];
    L.sort((a, b) => a.date < b.date ? -1 : 1).forEach(x => ledgerRows.push([x.date, x.no, x.desc, x.sup, x.cc, x.dr || '', x.cr || '']));
    return { bankRows, ledgerRows };
  }
  root.Demo = { makeDemo };
  if (typeof module !== 'undefined') module.exports = root.Demo;
})(typeof window !== 'undefined' ? window : globalThis);
