import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readFile, readTallyXml, decode } from '../src/files.js';
import { readRows, readBills, mergeBills, openOf, look, letter, interest, day } from '../src/dues.js';

const today = '2026-12-24'; const ok = { udyam: '2020-08-01', kind: 'maker', size: 'small' }; const enc = (s) => new TextEncoder().encode(s);
// A small zip writer, enough to make a real .xlsx for these tests.
function zip(files, store = false) {
  const parts = [], list = []; let at = 0;
  for (const [name, body] of Object.entries(files)) { const n = Buffer.from(name), raw = Buffer.from(body), data = store ? raw : deflateRawSync(raw); const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(store ? 0 : 8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(h, n, data); list.push(c, n); at += 30 + n.length + data.length; }
  const dir = Buffer.concat(list), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16); return new Uint8Array(Buffer.concat([...parts, dir, e]));
}
const TALLY = { 'xl/sharedStrings.xml': '<sst><si><t>Example Fasteners</t></si><si><t>Bills Receivable</t></si><si><t>Date</t></si><si><t>Ref. No.</t></si><si><t>Party\'s Name</t></si><si><t>Pending Amount</t></si><si><t>Due on</t></si><si><t>Overdue by days</t></si><si><r><t>Shah &amp; </t></r><r><t>Sons</t></r></si><si><t>Total</t></si></sst>',
  'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row><row r="4"><c r="A4" t="s"><v>2</v></c><c r="B4" t="s"><v>3</v></c><c r="C4" t="s"><v>4</v></c><c r="D4" t="s"><v>5</v></c><c r="E4" t="s"><v>6</v></c><c r="F4" t="s"><v>7</v></c></row>
  <row r="5"><c r="A5" s="3"><v>46235</v></c><c r="B5" t="inlineStr"><is><t>EF-1</t></is></c><c r="C5" t="s"><v>8</v></c><c r="D5"><v>1234.5000000001</v></c><c r="E5"><v>46265</v></c><c r="F5"><v>100</v></c></row><row r="6"><c r="A6" t="str"><v>1-Aug-26</v></c><c r="B6"><v>17</v></c><c r="C6" t="s"><v>8</v></c><c r="D6"><v>500</v></c><c r="E6" t="str"><v>1-Aug-26</v></c></row><row r="7"><c r="A7"/><c r="C7" t="s"><v>9</v></c><c r="D7"><v>1734.5</v></c></row></sheetData></worksheet>` };

test('an Excel file laid out like Tally\'s report', async () => {
  for (const store of [false, true]) { const [rows] = await readFile('b.xlsx', zip(TALLY, store)); const r = readRows(rows, today); assert.equal(r.error, ''); assert.deepEqual(r.bad, []);
    assert.deepEqual(r.items.map((b) => [b.number, b.buyer, b.start, b.amount, b.agreed, b.pendingOnly]), [['EF-1', 'Shah & Sons', '2026-08-01', 123450, 30, true], ['17', 'Shah & Sons', '2026-08-01', 50000, null, true]]); }
});
test('Tally XML: owed money is negative, an advance is left out and counted', () => {
  const x = (d, n, p, c, due) => `<BILLFIXED><BILLDATE>${d}</BILLDATE><BILLREF>${n}</BILLREF><BILLPARTY>${p}</BILLPARTY></BILLFIXED><BILLCL>${c}</BILLCL><BILLDUE>${due}</BILLDUE><BILLOVERDUE>5</BILLOVERDUE>`;
  const [rows] = readTallyXml(`<ENVELOPE>${x('1-Aug-26', '7', 'A &amp; B', '-1500.00', '15-Sep-26')}${x('2-Aug-26', '8', 'C', '900.00', '2-Aug-26')}</ENVELOPE>`); const r = readRows(rows, today);
  assert.deepEqual(r.items.map((b) => [b.buyer, b.amount, b.agreed]), [['A & B', 150000, 45]]); assert.equal(r.credits, 1); assert.throws(() => readTallyXml('<ENVELOPE></ENVELOPE>'), /No bills/);
});
test('files in other shapes say what to do', async () => {
  await assert.rejects(readFile('a.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), /save it as \.xlsx/); await assert.rejects(readFile('a.pdf', enc('%PDF-1.7')), /as Excel/); await assert.rejects(readFile('a.xlsx', enc('PK broken')), /damaged/); await assert.rejects(readFile('a.xml', enc('<ENVELOPE><X/></ENVELOPE>')), /not a Bills Receivable/);
  assert.equal(decode(new Uint8Array(Buffer.from('\ufeffa,b', 'utf16le'))), 'a,b'); assert.equal(decode(new Uint8Array(Buffer.from('<EN', 'utf16le'))), '<EN');
  assert.deepEqual((await readFile('a.csv', enc('a,b\n1,"2,3"')))[0], [['a', 'b'], ['1', '2,3']]);
});
test('Excel day numbers and Tally day codes', () => { assert.equal(day('46380'), '2026-12-24'); assert.equal(day('46380.75'), '2026-12-24'); assert.equal(day('20261224'), '2026-12-24'); assert.equal(day('1234'), null); });
test('Dr is money owed, Cr is not', () => { const r = readBills('Date,Ref. No.,Party\'s Name,Pending Amount,Due on\n1-Aug-26,1,A,"1,200.00 Dr",1-Sep-26\n1-Aug-26,2,A,300.00 Cr,1-Sep-26', today); assert.deepEqual([r.items.length, r.credits, r.items[0].amount], [1, 1, 120000]); });

const list = (rows, t = today) => readBills(`Date,Ref. No.,Party's Name,Pending Amount,Due on\n${rows}`, t).items;
test('next week\'s list shows part payments, full payments and new bills', () => {
  const a = mergeBills([], list('1-Aug-26,1,A,1000,1-Sep-26\n1-Aug-26,2,B Ltd.,500,1-Sep-26\n1-Aug-26,3,C,70,1-Sep-26'), { today: '2026-12-17' }); assert.equal(a.added, 3);
  const b = mergeBills(a.bills, list('1-Aug-26,1,A,400,1-Sep-26\n1-Aug-26,2,b,500,1-Sep-26\n1-Dec-26,4,A,90,1-Jan-27'), { full: true, today }); assert.deepEqual([b.added, b.paid, b.changed], [1, 2, 0]);
  const by = Object.fromEntries(b.bills.map((x) => [x.number, x])); assert.equal(openOf(by[1]), 40000); assert.equal(openOf(by[3]), 0); assert.ok(by[3].payments[0].assumed); assert.equal(openOf(a.bills[2]), 7000);
  assert.equal(mergeBills(a.bills, list('1-Aug-26,1,A,1000,1-Sep-26'), { today }).paid, 0);
});
test('the same list twice changes nothing', () => { const f = list('1-Aug-26,1,A,1000,1-Sep-26'); const a = mergeBills([], f, { today }); const b = mergeBills(a.bills, f, { full: true, today }); assert.deepEqual(b.bills, a.bills); assert.deepEqual([b.added, b.paid, b.changed], [0, 0, 0]); });
test('a promise ahead gives time, a broken one hardens the next letter', () => {
  const f = list('1-Dec-26,1,A,1000,16-Dec-26'); const step = (p) => look(f, today, ok, p).buyers[0]; assert.equal(step([]).step, 'polite');
  assert.equal(step([{ buyer: 'A', date: '2026-12-28', made: today }]).step, 'held'); const b = step([{ buyer: 'a', date: '2026-12-20', made: '2026-12-17' }]); assert.deepEqual([b.step, b.broken], ['firm', 1]); assert.match(letter(b, today), /you would pay by 20 Dec 2026/); assert.match(letter(b, today, 'X', 'hi'), /20 Dec 2026 तक/);
  assert.equal(step([{ buyer: 'A', date: '2026-12-10', made: '2026-12-01' }]).broken, 0);
});
test('the Hindi letters carry the same figures and keep the law out when it may not apply', () => {
  const f = list('1-Aug-26,1,A,100000,1-Sep-26'); const g = look(f, today, ok).buyers[0], n = look(f, today, { ...ok, kind: 'trader' }).buyers[0]; const nums = (s) => s.match(/Rs \d[\d,]*\d/g).sort();
  assert.deepEqual(nums(letter(g, today)), nums(letter(g, today, '[your firm]', 'hi'))); assert.match(letter(g, today, 'x', 'hi'), /धारा 16[\s\S]*धारा 18/); assert.ok(!/धारा|MSMED/.test(letter(n, today, 'x', 'hi')));
});
test('the month table adds up to the interest and its sums carry forward', () => {
  const i = interest({ amount: 10000000, due: '2026-08-31', until: today, payments: [{ date: '2026-10-10', amount: 2500000 }] }); assert.ok(Math.abs(i.months.reduce((s, m) => s + m.interest, 0) - i.interest) <= 1); assert.equal(i.months.reduce((s, m) => s + m.days, 0), i.days); assert.equal(i.months[0].open, 10000000);
  assert.ok(Math.abs(i.months[1].open - 10000000 - i.months[0].interest) <= 1); assert.equal(i.months.at(-1).to, today); assert.deepEqual(i.months.find((m) => m.rates.length > 1).rates, [16.5, 17.25]);
});
