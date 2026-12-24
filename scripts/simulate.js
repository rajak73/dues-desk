// Writes made-up books in every layout the reader knows, reads them back, and compares each bill and the total to the paisa.
import { book } from './xlsx.js';
import { readFile } from '../src/files.js';
import { readRows, addDays, lastDay, look } from '../src/dues.js';
const today = '2026-12-24'; let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; const pick = (l) => l[Math.floor(rnd() * l.length)];
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const show = (d) => { const [y, m, x] = d.split('-'); return `${+x}-${M[m - 1]}-${y.slice(2)}`; }; const serial = (d) => Date.parse(d) / 86400000 + 25569;
const inr = (n) => { const [w, f] = n.toFixed(2).split('.'); const h = w.slice(0, -3); return `${h ? `${h.replace(/\B(?=(\d{2})+$)/g, ',')},` : ''}${w.slice(-3)}.${f}`; };
const NAMES = ['Shah & Sons', 'M/s Kaveri Tools', 'Northline Motors Pvt. Ltd.', 'गंगा ट्रेडर्स', 'Total Fasteners', 'A.K. Enterprises (Patna)', 'Hill View, Gaya', '"Star" Pumps', 'Ledger Craft'];
function firm(n) { const seen = new Set(), bills = []; while (bills.length < n) { const party = pick(NAMES), date = addDays(today, -Math.floor(rnd() * 700)), ref = `${pick(['', 'EF/26-27/', 'INV-'])}${1 + Math.floor(rnd() * 900)}`; const k = `${party}|${ref}`; if (seen.has(k)) continue; seen.add(k); const credit = rnd() < 0.1; bills.push({ party, date, ref, amount: Math.round(rnd() ** 3 * 5e7 + 100) / 100, due: addDays(date, pick([0, 0, 30, 45, 60])), credit }); } return bills.sort((a, b) => a.date.localeCompare(b.date)); }
const HEAD = ['Date', 'Ref. No.', "Party's Name", 'Pending Amount', 'Due on', 'Overdue by days']; const TITLE = [['Example Fasteners'], ['Bills Receivable'], ['1-Apr-26 to 24-Dec-26'], []];
const late = (b) => Math.max(0, Math.round((Date.parse(today) - Date.parse(b.due)) / 86400000)) || ''; const fmt = (b) => ({ v: b.amount, f: b.credit ? '""0.00" Cr"' : '""0.00" Dr"' }); const word = (b) => `${inr(b.amount)} ${b.credit ? 'Cr' : 'Dr'}`; const sum = (l) => l.reduce((s, b) => s + (b.credit ? -b.amount : b.amount), 0);
const csv = (rows) => new TextEncoder().encode(rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')); const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const LAYOUTS = {
  'Excel, Dr and Cr in the format': (l) => book([...TITLE, HEAD, ...l.map((b) => [serial(b.date), b.ref, b.party, fmt(b), serial(b.due), late(b)]), ['', '', '', { v: sum(l), f: '""0.00" Dr"' }]]),
  'Excel, names on two lines': (l) => book([...TITLE, ['Date', 'Ref. No.', "Party's Name", 'Opening', 'Pending', 'Due on', 'Overdue'], ['', '', '', 'Amount', 'Amount', '', 'by days'], ...l.map((b) => [show(b.date), b.ref, b.party, fmt({ ...b, amount: b.amount + 50 }), fmt(b), show(b.due), late(b)]), ['', '', '', sum(l), sum(l)]]),
  'Excel, grouped by buyer': (l) => book([...TITLE, HEAD, ...[...new Set(l.map((b) => b.party))].flatMap((p) => { const own = l.filter((b) => b.party === p); return [['', '', p], ...own.map((b) => [show(b.date), b.ref, '', fmt(b), show(b.due), late(b)]), ['', '', '', sum(own)]]; }), ['', '', 'Grand Total', sum(l)]]),
  'CSV with Dr and Cr': (l) => csv([...TITLE, HEAD, ...l.map((b) => [show(b.date), b.ref, b.party, word(b), show(b.due), late(b)])]),
  'XML': (l) => new Uint8Array(Buffer.from(`<ENVELOPE>${l.map((b) => ` <BILLFIXED>\r\n  <BILLDATE>${show(b.date)}</BILLDATE>\r\n  <BILLREF>${x(b.ref)}</BILLREF>\r\n  <BILLPARTY>${x(b.party)}</BILLPARTY>\r\n </BILLFIXED>\r\n <BILLCL>${b.credit ? '' : '-'}${b.amount.toFixed(2)}</BILLCL>\r\n <BILLDUE>${show(b.due)}</BILLDUE>\r\n <BILLOVERDUE>${late(b)}</BILLOVERDUE>`).join('\r\n')}</ENVELOPE>`, 'utf16le')),
};
let wrong = 0;
for (const [name, make] of Object.entries(LAYOUTS)) { let bills = 0, bad = 0;
  for (let i = 0; i < 40; i++) { const l = firm(5 + Math.floor(rnd() * 80)), want = l.filter((b) => !b.credit); const [rows] = await readFile('x', make(l)); const r = readRows(rows, today); bills += want.length; const got = new Map(r.items.map((b) => [`${b.buyer}|${b.number}`, b]));
    for (const b of want) { const g = got.get(`${b.party}|${b.ref}`); const days = Math.round((Date.parse(b.due) - Date.parse(b.date)) / 86400000); if (!g || g.amount !== Math.round(b.amount * 100) || g.start !== b.date || lastDay(g.start, g.agreed) !== lastDay(b.date, days || null)) bad++; }
    if (r.items.length !== want.length || r.credits !== l.length - want.length || r.bad.length) { bad++; if (bad < 3) console.log(name, r.error, r.items.length, want.length, r.bad.slice(0, 2)); } }
  wrong += bad; console.log(`${name.padEnd(34)} ${bills} bills, ${bad} wrong`); }
const big = firm(5000); let t = performance.now(); const [rows] = await readFile('x', LAYOUTS['Excel, Dr and Cr in the format'](big)); const r = readRows(rows, today); const t1 = performance.now(); look(r.items, today, { udyam: '2020-01-01', kind: 'maker', size: 'small' }); console.log(`5,000 lines: written and read in ${Math.round(t1 - t)} ms, worked out in ${Math.round(performance.now() - t1)} ms`);
process.exit(wrong ? 1 : 0);
