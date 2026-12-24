// Works out what late buyers owe a small Indian supplier under sections 15 and 16 of the MSMED Act, 2006.
// All money is in whole paise. Dates are YYYY-MM-DD.

const DAY = 86400000;
// RBI Bank Rate by the day it took effect. Up to December 2025: RBI's published table. The 2026 rows: news of RBI's decisions.
export const BANK_RATE = [
  ['2019-02-07', 6.5], ['2019-04-04', 6.25], ['2019-06-06', 6], ['2019-08-07', 5.65], ['2019-10-04', 5.4], ['2020-03-27', 4.65], ['2020-05-22', 4.25],
  ['2022-05-04', 4.65], ['2022-06-08', 5.15], ['2022-08-05', 5.65], ['2022-09-30', 6.15], ['2022-12-07', 6.5], ['2023-02-08', 6.75],
  ['2025-02-07', 6.5], ['2025-04-09', 6.25], ['2025-06-06', 5.75], ['2025-12-05', 5.5], ['2026-10-07', 5.75], ['2026-12-04', 6.25],
];
export const RATES_CHECKED = '2026-12-24';
export const FIRST = BANK_RATE[0][0];

const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d, n) => iso(Date.parse(d) + n * DAY);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const nice = (d) => { const [y, m, x] = d.split('-'); return `${+x} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
export function addMonths(d, n) { const [y, m, x] = d.split('-').map(Number); const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); return iso(Date.UTC(y, m - 1 + n, Math.min(x, last))); }
export const rateOn = (d) => { let r = null; for (const [from, v] of BANK_RATE) if (from <= d) r = v; return r; };

// Indian amounts: 1,25,000.50, Rs 500, ₹500/-. Null when unsure.
export function paise(v) {
  const s = String(v ?? '').trim().replace(/^(₹|rs\.?|inr)\s*/i, '').replace(/\s*(\/-|dr\.?)$/i, '').trim();
  if (!/^(\d+|\d{1,3}(,\d{2,3})*,\d{3})(\.\d{1,2})?$/.test(s)) return null;
  const [w, f = ''] = s.replace(/,/g, '').split('.'); return Number(w) * 100 + Number(f.padEnd(2, '0'));
}
export function rupees(p) {
  const whole = Math.round(p / 100); const s = String(Math.abs(whole)); const head = s.slice(0, -3);
  return `${whole < 0 ? '-' : ''}Rs ${head ? `${head.replace(/\B(?=(\d{2})+$)/g, ',')},` : ''}${s.slice(-3)}`;
}
// Day first, as in India: 24/12/2026, 24-12-26, 24-Dec-2026, or 2026-12-24.
export function day(v) {
  const s = String(v ?? '').trim(); let y, m, d, x;
  if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) [, y, m, d] = x;
  else if ((x = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s))) [, d, m, y] = x;
  else if ((x = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s,-]+(\d{2}|\d{4})$/i.exec(s))) { [, d, m, y] = x; m = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m.toLowerCase()) / 3 + 1; if (!Number.isInteger(m) || m < 1) return null; }
  else return null;
  if (String(y).length === 2) y = `20${y}`;
  const t = new Date(Date.UTC(+y, m - 1, +d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? iso(t) : null;
}

/** Last day to pay. The written term counts only up to 45 days. With none in writing it is 15 days. */
export const lastDay = (accepted, agreed) => addDays(accepted, agreed === null ? 15 : Math.min(agreed, 45));

/**
 * Compound interest with monthly rests at three times the Bank Rate, day by day, using the rate in force on each day.
 * Months are counted from the last day to pay. A part month earns simple interest. Payments reduce the bill first.
 */
export function interest({ amount, due, until, payments = [] }) {
  if (until <= due) return { interest: 0, left: Math.max(0, amount - payments.filter((p) => p.date <= until).reduce((s, p) => s + p.amount, 0)), days: 0, steps: [] };
  const pay = [...payments].filter((p) => p.date <= until).sort((a, b) => a.date.localeCompare(b.date));
  let left = amount, added = 0, waiting = 0, days = 0; const steps = [];
  const take = (upTo) => { while (pay.length && pay[0].date <= upTo) left = Math.max(0, left - pay.shift().amount); };
  take(due);
  for (let n = 1, from = due; from < until && left > 0; n++) {
    const end = addMonths(due, n); const length = daysBetween(from, end);
    for (let i = 1; i <= length && left > 0; i++) {
      const d = addDays(from, i); if (d > until) break;
      // The day a payment arrives still counts for the sum that was open that morning.
      const r = rateOn(d) * 3; const last = steps.at(-1); if (!last || last.rate !== r) steps.push({ from: d, rate: r });
      waiting += ((left + added) * r) / 1200 / length; days++; take(d);
    }
    if (end <= until || left === 0) { added += waiting; waiting = 0; }
    from = end;
  }
  return { interest: Math.round(added + waiting), left, days, steps };
}

const NAMES = {
  number: ['invoice', 'invoice no', 'invoice number', 'bill no', 'bill number', 'ref no', 'ref', 'voucher no'],
  buyer: ['buyer', 'party', 'party name', 'party\'s name', 'customer', 'name'],
  accepted: ['delivered', 'delivery date', 'accepted', 'acceptance date', 'accepted on', 'delivered on'],
  date: ['invoice date', 'date', 'bill date'],
  amount: ['amount', 'invoice amount', 'bill amount', 'total'],
  agreed: ['agreed days', 'credit days', 'terms', 'credit period', 'days agreed'],
  paid: ['paid', 'paid amount', 'received', 'amount received'],
  paidOn: ['paid on', 'payment date', 'received on', 'date paid'],
};
export function splitRows(text) {
  const src = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const first = src.split('\n').find((l) => l.trim()) ?? ''; const sep = first.includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  const endRow = () => { row.push(cell.trim()); cell = ''; if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) { const c = src[i];
    if (quoted) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === sep) { row.push(cell.trim()); cell = ''; } else if (c === '\n') endRow(); else cell += c; }
  endRow(); return { rows, unclosed: quoted };
}
export function readBills(text, today) {
  const { rows, unclosed } = splitRows(text);
  if (!rows.length) return { items: [], bad: [], error: 'Nothing to read yet.' };
  if (unclosed) return { items: [], bad: [], error: 'A quote mark is opened and never closed, so the rows can\'t be told apart.' };
  const h = rows[0].map((x) => x.toLowerCase().replace(/[._:]/g, ' ').replace(/\s+/g, ' ').trim()), at = {}, used = new Set();
  for (const [k, names] of Object.entries(NAMES)) for (const n of names) { const i = h.findIndex((x, j) => x === n && !used.has(j)); if (i >= 0) { at[k] = i; used.add(i); break; } }
  const missing = [['number', 'invoice number'], ['buyer', 'buyer'], ['amount', 'amount']].filter(([k]) => at[k] === undefined).map(([, n]) => n);
  if (at.accepted === undefined && at.date === undefined) missing.push('delivery date');
  if (missing.length) return { items: [], bad: [], error: `The first line must name the columns. Missing: ${missing.join(', ')}.` };
  const items = [], bad = [];
  rows.slice(1).forEach((r, i) => {
    const get = (k) => (at[k] === undefined ? '' : r[at[k]] ?? ''); const no = (why) => bad.push({ row: i + 2, why, short: r.length < rows[0].length });
    if (r.length > rows[0].length) return no('too many columns. Put amounts with commas in quotes');
    const accepted = get('accepted') ? day(get('accepted')) : null, date = get('date') ? day(get('date')) : null, amount = paise(get('amount'));
    if (!get('number')) return no('no invoice number'); if (!get('buyer')) return no('no buyer');
    if ((get('accepted') && !accepted) || (get('date') && !date) || (!accepted && !date)) return no('date not understood');
    if (!amount) return no('amount not understood');
    const start = accepted ?? date; if (start > today) return no('date is in the future'); if (start < FIRST) return no(`older than ${nice(FIRST)}, before the rate table starts`);
    const t = get('agreed'); const x = /^(?:net\s*)?(\d{1,3})\s*(?:days?)?$/i.exec(t); if (t && !x) return no('agreed days not understood');
    const paid = get('paid') ? (/^[0.]+$/.test(get('paid')) ? 0 : paise(get('paid'))) : 0; if (paid === null) return no('paid amount not understood');
    const paidOn = get('paidOn') ? day(get('paidOn')) : null; if (paid && (!paidOn || paidOn > today)) return no('payment needs its date'); if (paid > amount) return no('paid more than the bill');
    items.push({ number: get('number'), buyer: get('buyer'), start, guessed: !accepted, amount, agreed: x ? Number(x[1]) : null, payments: paid ? [{ date: paidOn, amount: paid }] : [], row: i + 2 });
  });
  // The same invoice on several lines is one bill with several payments, but only if the rest of the line agrees.
  const merged = [];
  for (const b of items) { const same = merged.find((m) => m.number.toUpperCase() === b.number.toUpperCase() && key(m.buyer) === key(b.buyer));
    if (!same) merged.push(b); else if (same.amount === b.amount && same.start === b.start && same.agreed === b.agreed && b.payments.length && same.payments.length && same.payments.concat(b.payments).reduce((s, p) => s + p.amount, 0) <= b.amount) same.payments.push(...b.payments); else bad.push({ row: b.row, why: `invoice ${b.number} is already on line ${same.row}` }); }
  return { items: merged, bad, error: '', has: at };
}
export const key = (n) => n.toLowerCase().replace(/[.,]/g, ' ').replace(/\b(m\/s|pvt|private|ltd|limited|llp)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();

/** profile: { udyam: date or null, kind: 'maker' | 'service' | 'trader', size: 'micro' | 'small' | 'medium' } */
export function covered(bill, profile) {
  if (profile.size === 'medium') return 'Medium firms can\'t claim under this law.';
  if (profile.kind === 'trader') return 'Traders are usually refused under this law.';
  if (!profile.udyam) return 'Add your Udyam date to know whether this bill is covered.';
  if (bill.start < profile.udyam) return `Supplied before your Udyam date of ${nice(profile.udyam)}, so it may be refused.`;
  return '';
}

export function look(bills, today, profile) {
  const rows = bills.map((b) => { const due = lastDay(b.start, b.agreed); const i = interest({ amount: b.amount, due, until: today, payments: b.payments }); const doubt = covered(b, profile);
    return { ...b, due, late: Math.max(0, daysBetween(due, today)), left: i.left, interest: i.interest, steps: i.steps, doubt, capped: (b.agreed ?? 0) > 45, old: addMonths(due, 36) <= today }; });
  const buyers = new Map();
  for (const r of rows) { const k = key(r.buyer); const g = buyers.get(k) ?? { buyer: r.buyer, bills: [] }; g.bills.push(r); buyers.set(k, g); }
  const list = [...buyers.values()].map((g) => { const late = g.bills.filter((r) => r.late && r.left).sort((a, b) => b.late - a.late); const all = g.bills.filter((r) => r.late && (r.left || r.interest));
    const worst = late[0]?.late ?? 0;
    return { ...g, late, claim: all, left: late.reduce((s, r) => s + r.left, 0), interest: all.filter((r) => !r.doubt).reduce((s, r) => s + r.interest, 0), worst, step: worst > 45 ? 'claim' : worst > 15 ? 'firm' : worst > 0 ? 'polite' : g.bills.some((r) => r.left) ? 'wait' : 'done' }; });
  const order = { claim: 0, firm: 1, polite: 2, wait: 3, done: 4 };
  return { rows, buyers: list.sort((a, b) => order[a.step] - order[b.step] || b.left - a.left || a.buyer.localeCompare(b.buyer)) };
}

export const STEPS = {
  claim: { tag: 'Over 45 days late', tone: 'fail', next: 'Send the written demand. If they still don\'t pay, take the claim sheet to the government\'s MSME dispute portal.' },
  firm: { tag: 'Firm reminder', tone: 'unknown', next: 'Ask for a payment date in writing, and mention the interest.' },
  polite: { tag: 'Polite reminder', tone: 'unknown', next: 'Send a short reminder. It may only be an oversight.' },
  wait: { tag: 'Not due yet', tone: 'pass', next: '' }, done: { tag: 'Paid', tone: 'pass', next: '' },
};
const billLine = (r) => `Invoice ${r.number}: ${rupees(r.left)}, due on ${nice(r.due)}, ${r.late} day${r.late === 1 ? '' : 's'} late`;
export function letter(g, today, me = '[your firm]') {
  if (!g.late.length) return ''; const many = g.late.length > 1; const sure = g.interest > 0; const list = g.late.map(billLine).join('\n');
  if (g.step === 'polite') return `Hello,\n\nA short reminder that ${many ? 'these bills are' : 'this bill is'} now past the due date:\n\n${list}\n\nCould you tell us when the payment will reach us? If you have already paid, please share the reference.\n\nThank you,\n${me}`;
  if (g.step === 'firm') return `Hello,\n\nWe have not received payment for ${many ? 'these bills' : 'this bill'}:\n\n${list}\n\nTotal: ${rupees(g.left)}. Please reply with the date on which you will pay.${sure ? ' We are a registered small enterprise, so late payment carries interest under the MSMED Act, 2006.' : ''}\n\nThank you,\n${me}`;
  return `To: ${g.buyer}\nDate: ${nice(today)}\n\nSubject: Demand for overdue payment of ${rupees(g.left)}\n\nWe supplied you under the bills below, and they remain unpaid:\n\n${list}\n\n${sure ? `As a registered micro or small enterprise, we are entitled to interest under section 16 of the MSMED Act, 2006, compounded monthly at three times the Bank Rate of the Reserve Bank. Up to today this comes to ${rupees(g.interest)}, and it grows each day.\n\nPlease pay ${rupees(g.left + g.interest)} within 15 days of this letter. If not, we may refer the matter to the Micro and Small Enterprises Facilitation Council under section 18 of the Act.` : 'Please pay the full amount within 15 days of this letter, or tell us in writing if you dispute any part of it.'}\n\n${me}`;
}
export function claimSheet(g, today, me = '[your firm]') {
  const rows = g.claim.filter((r) => !r.doubt); if (!rows.length) return ''; const cut = (n) => (n / 100).toFixed(2);
  const out = [['Supplier', me], ['Buyer', g.buyer], ['Worked out up to', nice(today)], [], ['Invoice', 'Delivered or accepted', 'Agreed days', 'Last day to pay', 'Days late', 'Bill (Rs)', 'Paid (Rs)', 'Still open (Rs)', 'Interest (Rs)', 'Yearly rate used'],
    ...rows.map((r) => [r.number, `${nice(r.start)}${r.guessed ? ' (invoice date, check)' : ''}`, r.agreed ?? 'none in writing', nice(r.due), r.late, cut(r.amount), cut(r.payments.reduce((s, p) => s + p.amount, 0)), cut(r.left), cut(r.interest), r.steps.map((s) => `${s.rate}% from ${nice(s.from)}`).join('; ')]),
    ['Total', '', '', '', '', '', '', cut(rows.reduce((s, r) => s + r.left, 0)), cut(rows.reduce((s, r) => s + r.interest, 0)), '']];
  // A cell that starts like a formula is made plain text, so a buyer's name can't run anything in a spreadsheet.
  const cell = (v) => { let s = String(v); if (/^[=+\-@\t]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return out.map((r) => r.map(cell).join(',')).join('\n');
}
