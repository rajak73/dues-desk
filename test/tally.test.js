import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from '../src/files.js';
import { readBills, readRows, mergeBills, idOf } from '../src/dues.js';
import { splitRows } from '../src/dues.js';
import { book } from '../scripts/xlsx.js';

// Layouts Tally's reports are known to take. Every firm and bill here is made up.
const today = '2026-12-24'; const enc = (s) => new TextEncoder().encode(s); const read = (t) => readBills(t, today); const short = (r) => r.items.map((b) => [b.buyer, b.number, b.amount / 100]);
test('a credit kept only in the cell format is not counted as money owed', async () => {
  const [rows] = await readFile('b.xlsx', book([['Date', 'Ref. No.', "Party's Name", 'Pending Amount', 'Due on'], ['1-Aug-26', 'A1', 'Shah', { v: 1200.5, f: '""0.00" Dr"' }, '1-Sep-26'], ['2-Aug-26', 'Adv', 'Shah', { v: 900, f: '""0.00" Cr"' }, '2-Aug-26'], ['3-Aug-26', 'A2', 'Shah', { v: -70, f: '0.00" Dr";0.00" Cr"' }, '3-Aug-26'], ['4-Aug-26', 'A3', 'Shah', { v: 80, f: '#,##0.00' }, '4-Aug-26']]));
  const r = readRows(rows, today); assert.deepEqual(short(r), [['Shah', 'A1', 1200.5], ['Shah', 'A3', 80]]); assert.equal(r.credits, 2); assert.deepEqual(r.bad, []);
});
test('column names on two lines', () => { const r = read("Example Fasteners\nBills Receivable\n\nDate,Ref.,Party's,Opening,Pending,Due on,Overdue\n,No.,Name,Amount,Amount,,by days\n1-Aug-26,A1,Shah,500,300,1-Sep-26,114\n,,,500,300,,"); assert.equal(r.error, ''); assert.deepEqual(short(r), [['Shah', 'A1', 300]]); assert.deepEqual(r.bad, []); });
test('a buyer named above the bills', () => {
  const r = read("Date,Ref. No.,Party's Name,Pending Amount,Due on\n,,Shah Traders,,\n1-Aug-26,1,,300,1-Sep-26\n2-Aug-26,2,,40,1-Sep-26\n,,,340,\n,,Kaveri Tools,900,\n5-Aug-26,9,,900,1-Sep-26\n,,Grand Total,1240,"); assert.deepEqual(short(r), [['Shah Traders', '1', 300], ['Shah Traders', '2', 40], ['Kaveri Tools', '9', 900]]); assert.deepEqual(r.bad, []);
  const one = read('Example Fasteners\nLedger: Shah Traders\nDate,Ref. No.,Pending Amount,Due on\n1-Aug-26,1,300,1-Sep-26'); assert.deepEqual(short(one), [['Shah Traders', '1', 300]]);
});
test('money with no bill number is named, never dropped in silence', () => { const r = read("Date,Ref. No.,Party's Name,Pending Amount,Due on\n,,Shah,5000,\n1-Aug-26,1,Beta,300,1-Sep-26"); assert.equal(r.items.length, 1); assert.match(r.bad[0].why, /amount for Shah with no invoice number/); assert.match(read('Date,Ref. No.,Pending Amount,Due on\n1-Aug-26,1,300,1-Sep-26').bad[0].why, /names each buyer/); });
test('a buyer\'s own subtotal is not reported as missing money', () => { const r = read("Date,Ref. No.,Party's Name,Pending Amount,Due on\n1-Aug-26,1,Shah,300,1-Sep-26\n2-Aug-26,2,Shah,40,1-Sep-26\n,,Shah,340,"); assert.equal(r.items.length, 2); assert.deepEqual(r.bad, []); });
test('an all-minus list is turned round, a mixed one is not', () => { const h = "Date,Ref. No.,Party's Name,Pending Amount,Due on\n"; assert.deepEqual(short(read(`${h}1-Aug-26,1,A,-300,1-Sep-26\n1-Aug-26,2,A,-40,1-Sep-26`)), [['A', '1', 300], ['A', '2', 40]]); const m = read(`${h}1-Aug-26,1,A,300,1-Sep-26\n1-Aug-26,2,A,-40,1-Sep-26`); assert.equal(m.items.length, 1); assert.equal(m.credits, 1); });
test('the same number in two financial years is two bills', () => {
  const r = read("Date,Ref. No.,Party's Name,Pending Amount,Due on\n31-Mar-26,1,A,300,31-Mar-26\n1-Apr-26,1,A,300,1-Apr-26"); assert.equal(r.items.length, 2); assert.deepEqual(r.bad, []); const saved = r.items.map((b) => ({ ...b })); saved[0].start = '2026-04-02'; // the person corrected the delivery day
  assert.equal(mergeBills(saved, r.items, { full: true, today }).added, 0); assert.notEqual(idOf(r.items[0]), idOf(r.items[1]));
});
test('a report saved as a web page, and XML with characters XML forbids', async () => {
  const [h] = await readFile('b.html', enc("<html><body><table><tr><td><b>Date</b></td><td>Ref. No.</td><td>Party's Name</td><td>Pending Amount</td><td>Due on</td></tr><tr><td>1-Aug-26</td><td>1</td><td>Shah &amp;&nbsp;Sons</td><td>1,200.00</td><td>1-Sep-26</td></tr></table></body></html>")); assert.deepEqual(short(readRows(h, today)), [['Shah & Sons', '1', 1200]]);
  const [x] = await readFile('b.xml', new Uint8Array(Buffer.from('<ENVELOPE><BILLFIXED><BILLDATE>28-Jan-26</BILLDATE><BILLREF>&#4; EF-1</BILLREF><BILLPARTY>Shah</BILLPARTY></BILLFIXED><BILLCL>-1469.00</BILLCL><BILLDUE>28-Jan-26</BILLDUE><BILLOVERDUE>66</BILLOVERDUE></ENVELOPE>', 'utf16le'))); assert.deepEqual(short(readRows(x, today)), [['Shah', 'EF-1', 1469]]);
});
