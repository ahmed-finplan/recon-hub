/* Draft payload builder. No network, persistence or writes. */
(function (root) {
  'use strict';
  const SCALE = 100000000n;
  const stop = reason => { throw new Error(reason); };
  const minor = (x, label) => {
    const v = String(x ?? '');
    if (!/^\d{1,15}(?:\.\d{1,8})?$/.test(v)) stop('Invalid or unsupported ' + label);
    const [i, f = ''] = v.split('.'); return BigInt(i) * SCALE + BigInt(f.padEnd(8, '0'));
  };
  const decimal = (v, label) => {
    const s = (v / SCALE) + '.' + String(v % SCALE).padStart(8, '0');
    const n = Number(s);
    if (minor(String(n), label) !== v) stop('Cannot serialize ' + label + ' exactly');
    return n;
  };
  const rate = (x, label) => { const n = minor(x, label); if (!n) stop('Zero ' + label); return n; };
  const supported = new Set(Intl.supportedValuesOf('currency'));
  const currency = (x, label) => { if (typeof x !== 'string' || !supported.has(x)) stop('Missing, invalid or unsupported ' + label); return x; };
  const positiveId = x => /^[1-9]\d*$/.test(String(x)) && Number.isSafeInteger(Number(x));
  function make({ source, targetBase, date, description, mapping }) {
    if (!source || source.error) stop('Source detail unavailable');
    const jc = currency(source.currency_code, 'journal currency');
    const sc = currency(source.local_currency_code, 'source base currency');
    const tc = currency(targetBase, 'target base currency');
    const sr = rate(source.currency_rate, 'source exchange rate');
    if (jc === sc && sr !== SCALE) stop('Source base-currency journal must have rate 1');
    // A source exchange rate is the wrong currency pair when the target base differs.
    // No destination FX policy/source is approved. Keep this case blocked even if
    // the journal happens to be denominated in the destination base currency.
    if (sc !== tc) stop('Company base currencies differ; no approved conversion policy or verified target rate');
    if (String(source.date).slice(0,10) !== date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof description !== 'string' || !description.trim()) stop('Source journal identity or date does not match');
    if (!Array.isArray(source.lines) || source.lines.length < 2) stop('Source line details are missing or incomplete');
    const precision = new Intl.NumberFormat('en', { style: 'currency', currency: sc }).resolvedOptions().maximumFractionDigits;
    const minorUnit = SCALE / (10n ** BigInt(precision));
    const plausibleBase = (journal, base) => {
      const diff = journal * sr - base * SCALE;
      return (diff < 0n ? -diff : diff) * 2n <= minorUnit * SCALE;
    };
    const amounts = { debit: 0n, credit: 0n, baseDebit: 0n, baseCredit: 0n };
    const baseLines = [];
    const rows = source.lines.map(l => {
      if (!positiveId(l.journal_account_id)) stop('Missing or invalid source account ID');
      const id = mapping.get(String(l.journal_account_id));
      if (!positiveId(id)) stop('A source account has no unique valid target account');
      const d = minor(l.currency_debit, 'journal debit'), c = minor(l.currency_credit, 'journal credit');
      const bd = minor(l.debit, 'base debit'), bc = minor(l.credit, 'base credit');
      if ((d === 0n) === (c === 0n) || (d && bc) || (c && bd)) stop('A line has no journal amount, both sides, or inconsistent debit/credit signs');
      if (jc === sc && (d !== bd || c !== bc)) stop('Base and journal amounts differ at rate 1');
      if (jc !== sc && (!plausibleBase(d, bd) || !plausibleBase(c, bc))) stop('Source base amounts disagree with journal amounts and exchange rate');
      amounts.debit += d; amounts.credit += c; amounts.baseDebit += bd; amounts.baseCredit += bc;
      const row = { journal_account_id: Number(id), currency_debit: decimal(d, 'debit'), currency_credit: decimal(c, 'credit'), description: typeof l.description === 'string' ? l.description : '' };
      baseLines.push({...row,debit:decimal(bd,'base debit'),credit:decimal(bc,'base credit')});
      return row;
    });
    if (amounts.debit <= 0n || amounts.debit !== amounts.credit || amounts.baseDebit <= 0n || amounts.baseDebit !== amounts.baseCredit) stop('Source journal totals do not balance');
    if (minor(source.total_debit, 'source base debit total') !== amounts.baseDebit || minor(source.total_credit, 'source base credit total') !== amounts.baseCredit) stop('Source header totals do not match its lines');
    const header = { date, description, currency_code: jc, draft: 1 };
    if (jc !== tc) header.manual_currency_rate = decimal(sr, 'exchange rate');
    return { baseLines, body: { Journal: header, JournalTransaction: rows }, expected: { journalCurrency: jc, baseCurrency: tc, rate: decimal(sr,'exchange rate'), journalDebit: decimal(amounts.debit,'journal debit total'), journalCredit: decimal(amounts.credit,'journal credit total'), baseDebit: decimal(amounts.baseDebit,'base debit total'), baseCredit: decimal(amounts.baseCredit,'base credit total'), lineCount: rows.length }, foreign: jc !== tc };
  }
  root.DaftraCurrencyPreview = Object.freeze({ make });
})(globalThis);
