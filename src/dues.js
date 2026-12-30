// Works out what late buyers owe a small Indian supplier under sections 15 and 16 of the MSMED Act, 2006.
// All money is in whole paise. Dates are YYYY-MM-DD.

const DAY = 86400000;
// RBI Bank Rate by the day it took effect. Up to December 2025: RBI's published table. The 2026 rows: RBI's press releases of those days.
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
  if (!/^(\d+|\d{1,3}(,\d{2,3})*,\d{3})(\.\d+)?$/.test(s)) return null;
  // Excel can store 1234.5 as 1234.4999999998. Anything else with three or more decimals is not an amount.
  if (/\.\d{3,}$/.test(s)) { const n = Number(s.replace(/,/g, '')) * 100; return Math.abs(n - Math.round(n)) < 1e-4 ? Math.round(n) : null; }
  const [w, f = ''] = s.replace(/,/g, '').split('.'); return Number(w) * 100 + Number(f.padEnd(2, '0'));
}
export function rupees(p) {
  const whole = Math.round(p / 100); const s = String(Math.abs(whole)); const head = s.slice(0, -3);
  return `${whole < 0 ? '-' : ''}₹${head ? `${head.replace(/\B(?=(\d{2})+$)/g, ',')},` : ''}${s.slice(-3)}`;
}
// Day first, as in India: 24/12/2026, 24-12-26, 24-Dec-2026. Also 2026-12-24, Tally's 20261224 and Excel's day number.
export function day(v) {
  const s = String(v ?? '').trim(); let y, m, d, x;
  if (/^[3-6]\d{4}(\.\d+)?$/.test(s)) return iso(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * DAY); // how Excel stores a day
  if ((x = /^(20\d{2})(\d{2})(\d{2})$/.exec(s))) [, y, m, d] = x;
  else if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) [, y, m, d] = x;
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
  if (until <= due) return { interest: 0, left: Math.max(0, amount - payments.filter((p) => p.date <= until).reduce((s, p) => s + p.amount, 0)), days: 0, steps: [], months: [] };
  const num = (d) => Date.parse(d) / DAY; const pay = payments.map((p) => ({ on: num(p.date), amount: p.amount })).filter((p) => p.on <= num(until)).sort((a, b) => a.on - b.on);
  const RATES = BANK_RATE.map(([d, v]) => [num(d), v * 3]); let now = 0; const start = num(due), stopAt = num(until);
  let left = amount, added = 0, waiting = 0, days = 0; const steps = [], months = [];
  const take = (upTo) => { while (pay.length && pay[0].on <= upTo) left = Math.max(0, left - pay.shift().amount); };
  take(start);
  for (let n = 1, from = start; from < stopAt && left > 0; n++) {
    const end = num(addMonths(due, n)); const length = end - from; const open = left + added; let stop = from; const rates = [];
    for (let d = from + 1; d <= end && d <= stopAt && left > 0; d++) {
      // The day a payment arrives still counts for the sum that was open that morning.
      while (now + 1 < RATES.length && RATES[now + 1][0] <= d) now++;
      const r = RATES[now][1]; if (steps.at(-1)?.rate !== r) steps.push({ from: iso(d * DAY), rate: r }); if (!rates.includes(r)) rates.push(r); stop = d;
      waiting += ((left + added) * r) / 1200 / length; days++; take(d);
    }
    months.push({ from: iso((from + 1) * DAY), to: iso(stop * DAY), open: Math.round(open), rates, interest: waiting, days: stop - from });
    if (end <= stopAt || left === 0) { added += waiting; waiting = 0; }
    from = end;
  }
  return { interest: Math.round(added + waiting), left, days, steps, months };
}

const NAMES = {
  number: ['invoice', 'invoice no', 'invoice number', 'bill no', 'bill number', 'ref no', 'ref', 'reference number', 'reference no', 'bill ref', 'bill ref no', 'voucher no', 'vch no', 'invoice ref'],
  buyer: ['buyer', 'party', 'party name', 'party\'s name', 'customer', 'customer name', 'name of party', 'debtor', 'name', 'ledger', 'particulars'],
  accepted: ['delivered', 'delivery date', 'accepted', 'acceptance date', 'accepted on', 'delivered on'],
  date: ['invoice date', 'date', 'bill date'],
  pending: ['pending amount', 'pending', 'balance', 'outstanding', 'outstanding amount', 'closing balance'],
  amount: ['amount', 'invoice amount', 'bill amount', 'opening amount', 'total'],
  agreed: ['agreed days', 'credit days', 'terms', 'credit period', 'days agreed'],
  dueOn: ['due on', 'due date', 'overdue on'],
  phone: ['phone', 'mobile', 'whatsapp', 'contact'],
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
  if (unclosed) return { items: [], bad: [], error: 'A quote mark is opened and never closed, so the rows can\'t be told apart.' };
  return readRows(rows, today);
}
const HEADINGS = new Set([...Object.values(NAMES).flat(), 'overdue', 'overdue by days', 'by days', 'opening', 'no', 'bills receivable', 'party\'s']);
/** Whether a cell is one of the headings this tool knows, and so safe to show to someone else. */
export const headingOf = (c) => HEADINGS.has(String(c).toLowerCase().replace(/[._:]/g, ' ').replace(/\s+/g, ' ').trim());
function heads(row) {
  const h = row.map((x) => String(x).toLowerCase().replace(/[._:]/g, ' ').replace(/\s+/g, ' ').trim()), at = {}, used = new Set();
  for (const [k, names] of Object.entries(NAMES)) for (const n of names) { const i = h.findIndex((x, j) => x === n && !used.has(j)); if (i >= 0) { at[k] = i; used.add(i); break; } }
  return at;
}
const lacks = (at) => (at.number === undefined ? ['invoice number'] : []).concat(at.amount === undefined && at.pending === undefined ? ['amount'] : [], at.accepted === undefined && at.date === undefined ? ['delivery date'] : []);
const TOTAL = /^((grand|sub|party|group|net)[\s-]*)?total( amount)?s?\s*:?$|^(carried over|brought forward)$/i; // the whole cell, as a buyer may be called Total Fasteners

/**
 * Rows from a file or a paste, in the shapes Tally's reports take. Titles, blank lines and totals are passed over.
 * The column names may take two lines, and a buyer's name may stand on a line of its own above that buyer's bills.
 */
export function readRows(rows, today) {
  if (!rows.length) return { items: [], bad: [], error: 'Nothing to read yet.' };
  const near = rows.slice(0, 30); let maps = near.map(heads), deep = 0; let top = maps.findIndex((m) => !lacks(m).length && m.buyer !== undefined);
  if (top < 0) { const two = near.map((r, i) => heads(Array.from({ length: Math.max(r.length, rows[i + 1]?.length ?? 0) }, (_, j) => `${r[j] ?? ''} ${rows[i + 1]?.[j] ?? ''}`))); const t = two.findIndex((m) => !lacks(m).length && m.buyer !== undefined); if (t >= 0) { maps = two; top = t; deep = 1; } }
  if (top < 0) top = maps.findIndex((m) => !lacks(m).length);
  if (top < 0) { const best = maps.reduce((a, m, i) => (lacks(m).length < lacks(maps[a]).length ? i : a), 0); return { items: [], bad: [], error: `The columns need names. Missing: ${[...(maps[best].buyer === undefined ? ['buyer'] : []), ...lacks(maps[best])].join(', ')}.` }; }
  const at = maps[top]; const width = Math.max(rows[top].length, deep ? rows[top + 1].length : 0); const items = [], bad = []; let credits = 0;
  const cell = (r, k) => (at[k] === undefined ? '' : String(r[at[k]] ?? '').trim()); const moneyOf = (r) => cell(r, at.pending !== undefined ? 'pending' : 'amount');
  // One buyer's own report names the buyer in a title. In a grouped report the name stands above the bills.
  let over = near.slice(0, top).map((r) => /^(?:ledger|party|customer)\s*:\s*(.+)$/i.exec(r.filter(Boolean).join(' ').trim())?.[1]).find(Boolean) ?? ''; let head = null;
  const endHead = () => { const own = head?.money ? items.filter((b) => key(b.buyer) === key(head.name)).reduce((x, b) => x + b.amount, 0) : 0; // a line that only adds up the bills above it is no news
    if (head?.money && !head.used && own !== head.money) bad.push({ row: head.row, why: `an amount for ${head.name} with no invoice number` }); head = null; };
  const body = rows.slice(top + 1 + deep); const signs = body.filter((r) => cell(r, 'number') && moneyOf(r)).map(moneyOf);
  // Tally can write money owed to you as minus. That is safe to turn round only when no line says otherwise.
  const flip = signs.length > 0 && signs.every((m) => /^-\s*[\d.,]+$/.test(m));
  body.forEach((r, i) => {
    const row = top + deep + i + 2; const no = (why) => bad.push({ row, why }); const full = r.map((c) => String(c ?? '').trim()).filter(Boolean); if (!full.length) return undefined;
    if (!cell(r, 'number') && !day(cell(r, 'date')) && !day(cell(r, 'accepted'))) {
      if (full.some((c) => TOTAL.test(c)) || full.every((c) => /^(amount|opening|pending|by days|days|name|on)$/i.test(c)) || full.every((c) => /^[-\d.,\s]*(cr|dr)?\.?$/i.test(c))) return undefined;
      endHead(); over = full.find((c) => /\p{L}/u.test(c) && paise(c) === null) ?? over; head = { row, name: over, money: paise(moneyOf(r).replace(/^-/, '')) || 0, used: false }; return undefined; }
    const get = (k) => (k === 'buyer' ? cell(r, 'buyer') || over : cell(r, k)); if (head && !cell(r, 'buyer')) head.used = true;
    if (TOTAL.test(get('number'))) return undefined;
    if (r.length > width) return no('too many columns. Put amounts with commas in quotes');
    const money = flip ? moneyOf(r).replace(/^-\s*/, '') : moneyOf(r);
    if (/^\(.*\)$|^-|\bcr\.?$/i.test(money)) { credits++; return undefined; }
    const accepted = get('accepted') ? day(get('accepted')) : null, date = get('date') ? day(get('date')) : null, amount = paise(money);
    if (!get('number')) return no('no invoice number'); if (!get('buyer')) return no('no buyer. In Tally, export Bills Receivable, which names each buyer');
    if ((get('accepted') && !accepted) || (get('date') && !date) || (!accepted && !date)) return no('date not understood');
    if (amount === 0) return undefined; if (!amount) return no('amount not understood');
    const start = accepted ?? date; if (start > today) return no('date is in the future'); if (start < FIRST) return no(`older than ${nice(FIRST)}, before the rate table starts`);
    const t = get('agreed'); const x = /^(?:net\s*)?(\d{1,3})\s*(?:days?)?$/i.exec(t); if (t && !x) return no('agreed days not understood');
    const dueOn = get('dueOn') ? day(get('dueOn')) : null; if (get('dueOn') && !dueOn) return no('due date not understood');
    // Tally writes the bill date itself as the due date when no credit period was entered.
    const gap = dueOn && date ? daysBetween(date, dueOn) : 0; const agreed = x ? Number(x[1]) : gap > 0 ? gap : null;
    const paid = at.pending === undefined && get('paid') ? (/^[0.]+$/.test(get('paid')) ? 0 : paise(get('paid'))) : 0; if (paid === null) return no('paid amount not understood');
    const paidOn = get('paidOn') ? day(get('paidOn')) : null; if (paid && (!paidOn || paidOn > today)) return no('payment needs its date'); if (paid > amount) return no('paid more than the bill');
    items.push({ number: get('number'), buyer: get('buyer'), billed: date ?? accepted, start, guessed: !accepted, amount, agreed, termsFrom: x ? 'typed' : gap > 0 ? 'due date' : '', pendingOnly: at.pending !== undefined, payments: paid ? [{ date: paidOn, amount: paid }] : [], phone: get('phone').replace(/[^\d+]/g, ''), row });
    return undefined;
  });
  endHead();
  // The same invoice on several lines is one bill with several payments, but only if the rest of the line agrees.
  const merged = [], found = new Map();
  for (const b of items) { const same = found.get(idOf(b));
    if (!same) { merged.push(b); found.set(idOf(b), b); } else if (same.amount === b.amount && same.start === b.start && same.agreed === b.agreed && b.payments.length && same.payments.length && same.payments.concat(b.payments).reduce((s, p) => s + p.amount, 0) <= b.amount) same.payments.push(...b.payments); else bad.push({ row: b.row, why: `invoice ${b.number} is already on line ${same.row}` }); }
  return { items: merged, bad, credits, error: '', has: at };
}

// Bill numbers start again every April, so the same number in another financial year is another bill.
const yearOf = (d) => Number(d.slice(0, 4)) - (d.slice(5, 7) < '04' ? 1 : 0);
export const idOf = (b) => `${key(b.buyer)}|${b.number.trim().toUpperCase()}|${yearOf(b.billed ?? b.start)}`;
const paidSoFar = (b) => b.payments.reduce((s, p) => s + p.amount, 0);
export const openOf = (b) => b.amount - paidSoFar(b);

/**
 * Adds a new list to the saved one. A smaller pending amount means that a payment came in since the last list.
 * full: the new list holds every unpaid bill, so a saved bill that is gone from it has been paid.
 * The real payment day isn't in the list, so it is marked as assumed until the person corrects it.
 */
export function mergeBills(saved, fresh, { full = false, today }) {
  const bills = saved.map((b) => ({ ...b, payments: [...b.payments] })); const by = new Map(bills.map((b) => [idOf(b), b])); const out = { added: 0, paid: 0, changed: 0 }; const seen = new Set();
  for (const f of fresh) { const id = idOf(f); seen.add(id); const old = by.get(id);
    if (!old) { bills.push({ ...f }); out.added++; continue; }
    if (f.phone && !old.phone) old.phone = f.phone;
    if (f.pendingOnly) { const less = openOf(old) - f.amount; if (less > 0) { old.payments.push({ date: today, amount: less, assumed: true }); out.paid++; } else if (less < 0) { old.amount += -less; out.changed++; } }
    else if (old.amount !== f.amount || old.start !== f.start || old.agreed !== f.agreed || paidSoFar(old) !== paidSoFar(f)) { Object.assign(old, f); out.changed++; } }
  if (full) for (const b of bills) if (!seen.has(idOf(b)) && openOf(b) > 0) { b.payments.push({ date: today, amount: openOf(b), assumed: true }); out.paid++; }
  return { bills, ...out };
}
/** Saves a phone number on every bill of one buyer. */
export function setPhone(bills, buyer, phone) {
  const k = key(buyer), p = phone.replace(/[^\d+]/g, '');
  for (const b of bills) if (key(b.buyer) === k) b.phone = p;
}
export const key = (n) => n.toLowerCase().replace(/[.,]/g, ' ').replace(/\b(m\/s|pvt|private|ltd|limited|llp)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Why the law may not cover a bill, as the key of the page's words for it, or '' when it does.
 * profile: { udyam: date or null, kind: 'maker' | 'service' | 'trader', size: 'micro' | 'small' | 'medium' }
 */
export function covered(bill, profile) {
  if (profile.size === 'medium') return 'd_medium';
  if (profile.kind === 'trader') return 'd_trader';
  if (!profile.udyam) return 'd_udyam';
  if (bill.start < profile.udyam) return 'd_before';
  return '';
}

/** promises: [{ buyer, date, made }], where date is the day the buyer said they would pay. */
export function look(bills, today, profile, promises = []) {
  const rows = bills.map((b) => { const due = lastDay(b.start, b.agreed); const i = interest({ amount: b.amount, due, until: today, payments: b.payments }); const doubt = covered(b, profile);
    return { ...b, due, late: Math.max(0, daysBetween(due, today)), left: i.left, interest: i.interest, steps: i.steps, months: i.months, doubt, assumed: b.payments.some((p) => p.assumed), capped: (b.agreed ?? 0) > 45, old: addMonths(due, 36) <= today }; });
  const buyers = new Map();
  for (const r of rows) { const k = key(r.buyer); const g = buyers.get(k) ?? { buyer: r.buyer, bills: [] }; g.bills.push(r); buyers.set(k, g); }
  const list = [...buyers.values()].map((g) => { const late = g.bills.filter((r) => r.late && r.left).sort((a, b) => b.late - a.late); const all = g.bills.filter((r) => r.late && (r.left || r.interest));
    const worst = late[0]?.late ?? 0; const said = promises.filter((p) => key(p.buyer) === key(g.buyer)).sort((a, b) => a.made.localeCompare(b.made)); const last = said.at(-1) ?? null;
    // A promise is broken if money was still late the day after it. One that lies ahead gives the buyer until then.
    const broken = late.length ? said.filter((p) => p.date < today && late.some((r) => r.due < p.date)).length : 0; const held = last && last.date >= today && late.length ? last.date : null;
    return { ...g, late, promise: last, broken, held, phone: g.bills.find((r) => r.phone)?.phone ?? '', claim: all, left: late.reduce((s, r) => s + r.left, 0), interest: all.filter((r) => !r.doubt).reduce((s, r) => s + r.interest, 0), worst, step: held ? 'held' : worst > 45 ? 'claim' : worst > 15 || broken ? 'firm' : worst > 0 ? 'polite' : g.bills.some((r) => r.left) ? 'wait' : 'done' }; });
  const order = { claim: 0, firm: 1, polite: 2, held: 3, wait: 4, done: 5 };
  return { rows, buyers: list.sort((a, b) => order[a.step] - order[b.step] || b.left - a.left || a.buyer.localeCompare(b.buyer)) };
}

const billLine = (r) => `Invoice ${r.number}: ${rupees(r.left)}, due on ${nice(r.due)}, ${r.late} day${r.late === 1 ? '' : 's'} late`;
const billLineHi = (r) => `बिल ${r.number}: ${rupees(r.left)}, भुगतान की तारीख ${nice(r.due)}, ${r.late} दिन की देरी`;
export function letter(g, today, me = '[your firm]', lang = 'en') {
  if (!g.late.length) return ''; const sure = g.interest > 0; const total = rupees(g.left); if (lang === 'hi') return letterHi(g, today, me, sure, total);
  const many = g.late.length > 1; const list = g.late.map(billLine).join('\n'); const said = g.broken && g.promise ? `You told us that you would pay by ${nice(g.promise.date)}, and the payment has not reached us.\n\n` : '';
  if (g.step === 'polite' || g.step === 'held') return `Hello,\n\nA short reminder that ${many ? 'these bills are' : 'this bill is'} now past the due date:\n\n${list}\n\nCould you tell us when the payment will reach us? If you have already paid, please share the reference.\n\nThank you,\n${me}`;
  if (g.step === 'firm') return `Hello,\n\nWe have not received payment for ${many ? 'these bills' : 'this bill'}:\n\n${list}\n\n${said}Total: ${total}. Please reply with the date on which you will pay.${sure ? ' We are a registered micro or small enterprise, so late payment carries interest under the MSMED Act, 2006.' : ''}\n\nThank you,\n${me}`;
  return `To: ${g.buyer}\nDate: ${nice(today)}\n\nSubject: Demand for overdue payment of ${total}\n\nWe supplied you under the bills below, and they remain unpaid:\n\n${list}\n\n${said}${sure ? `As a registered micro or small enterprise, we are entitled to interest under section 16 of the MSMED Act, 2006, compounded monthly at three times the Bank Rate of the Reserve Bank. Up to today this comes to ${rupees(g.interest)}, and it grows each day.\n\nPlease pay ${rupees(g.left + g.interest)} within 15 days of this letter. If not, we may refer the matter to the Micro and Small Enterprises Facilitation Council under section 18 of the Act.` : 'Please pay the full amount within 15 days of this letter, or tell us in writing if you dispute any part of it.'}\n\n${me}`;
}
function letterHi(g, today, me, sure, total) {
  const list = g.late.map(billLineHi).join('\n'); const said = g.broken && g.promise ? `आपने ${nice(g.promise.date)} तक भुगतान करने की बात कही थी, पर भुगतान हमें अभी तक नहीं मिला है।\n\n` : '';
  if (g.step === 'polite' || g.step === 'held') return `नमस्ते,\n\nयाद दिलाना था कि नीचे दिए बिल के भुगतान की तारीख निकल चुकी है:\n\n${list}\n\nकृपया बताएं कि भुगतान कब तक मिलेगा। अगर आप भुगतान कर चुके हैं, तो उसका रेफरेंस नंबर भेज दें।\n\nधन्यवाद,\n${me}`;
  if (g.step === 'firm') return `नमस्ते,\n\nहमें नीचे दिए बिल का भुगतान अभी तक नहीं मिला है:\n\n${list}\n\n${said}कुल बकाया: ${total}। कृपया लिखकर बताएं कि आप किस तारीख को भुगतान करेंगे।${sure ? ' हम एक पंजीकृत सूक्ष्म या लघु उद्यम हैं, इसलिए देरी पर MSMED अधिनियम, 2006 के तहत ब्याज लगता है।' : ''}\n\nधन्यवाद,\n${me}`;
  return `सेवा में: ${g.buyer}\nतारीख: ${nice(today)}\n\nविषय: ${total} के बकाया भुगतान की मांग\n\nहमने नीचे दिए बिल के तहत आपको माल या सेवा दी थी, और इनका भुगतान अभी बाकी है:\n\n${list}\n\n${said}${sure ? `एक पंजीकृत सूक्ष्म या लघु उद्यम के रूप में हम MSMED अधिनियम, 2006 की धारा 16 के तहत ब्याज के हकदार हैं। यह ब्याज रिज़र्व बैंक की बैंक दर के तीन गुना पर, हर महीने चक्रवृद्धि होकर लगता है। आज तक यह ${rupees(g.interest)} है और हर दिन बढ़ रहा है।\n\nकृपया इस पत्र के 15 दिन के भीतर ${rupees(g.left + g.interest)} का भुगतान करें। ऐसा न होने पर हम अधिनियम की धारा 18 के तहत मामला सूक्ष्म और लघु उद्यम सुविधा परिषद के पास ले जा सकते हैं।` : 'कृपया इस पत्र के 15 दिन के भीतर पूरा भुगतान करें, या किसी हिस्से पर आपत्ति हो तो लिखकर बताएं।'}\n\n${me}`;
}
export function claimSheet(g, today, me = '[your firm]') {
  const rows = g.claim.filter((r) => !r.doubt); if (!rows.length) return ''; const cut = (n) => (n / 100).toFixed(2);
  const out = [['Supplier', me], ['Buyer', g.buyer], ['Worked out up to', nice(today)], [], ['Invoice', 'Delivered or accepted', 'Agreed days', 'Last day to pay', 'Days late', 'Bill (Rs)', 'Paid (Rs)', 'Still open (Rs)', 'Interest (Rs)', 'Yearly rate used'],
    ...rows.map((r) => [r.number, `${nice(r.start)}${r.guessed ? ' (invoice date, check)' : ''}`, r.agreed ?? 'none in writing', nice(r.due), r.late, cut(r.amount), `${cut(paidSoFar(r))}${r.assumed ? ' (payment day assumed, check)' : ''}`, cut(r.left), cut(r.interest), r.steps.map((s) => `${s.rate}% from ${nice(s.from)}`).join('; ')]),
    ['Total', '', '', '', '', '', '', cut(rows.reduce((s, r) => s + r.left, 0)), cut(rows.reduce((s, r) => s + r.interest, 0)), '']];
  // A cell that starts like a formula is made plain text, so a buyer's name can't run anything in a spreadsheet.
  const cell = (v) => { let s = String(v); if (/^[=+\-@\t]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return out.map((r) => r.map(cell).join(',')).join('\n');
}
