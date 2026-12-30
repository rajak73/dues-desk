import test from 'node:test';
import assert from 'node:assert/strict';
import { paise, rupees, day, addMonths, lastDay, rateOn, interest, readBills, look, letter, claimSheet, covered, key, setPhone } from '../src/dues.js';
import { EXAMPLE } from '../scripts/example.js';

const today = '2026-12-24'; const ok = { udyam: '2020-08-01', kind: 'maker', size: 'small' };
const read = (rows) => { const r = readBills(`Invoice,Buyer,Delivered,Amount,Agreed days,Paid,Paid on\n${rows}`, today); assert.equal(r.error, ''); assert.deepEqual(r.bad, []); return r.items; };
const near = (a, b, d = 1) => assert.ok(Math.abs(a - b) <= d, `${a} is not near ${b}`);

test('Indian amounts in and out', () => {
  assert.equal(paise('1,25,000.50'), 12500050); assert.equal(paise('₹ 500/-'), 50000); assert.equal(paise('Rs. 1,000'), 100000); assert.equal(paise('INR 12'), 1200);
  for (const x of ['1,25', '12.345', 'abc', '-5', '']) assert.equal(paise(x), null, x);
  assert.equal(rupees(12500050), '₹1,25,001'); assert.equal(rupees(100000000), '₹10,00,000'); assert.equal(rupees(99900), '₹999'); assert.equal(rupees(1234567800), '₹1,23,45,678');
});
test('dates are day first', () => {
  assert.equal(day('5/12/2026'), '2026-12-05'); assert.equal(day('24-Dec-26'), '2026-12-24'); assert.equal(day('24 December 2026'), '2026-12-24'); assert.equal(day('2026-02-28'), '2026-02-28');
  for (const x of ['12/24/2026', '31/4/2026', '24-Foo-26', '1-anf-26']) assert.equal(day(x), null, x);
});
test('months end where the calendar ends', () => { assert.equal(addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(addMonths('2026-01-31', 2), '2026-03-31'); assert.equal(addMonths('2026-11-30', 3), '2027-02-28'); });
test('15 days with nothing in writing, and never more than 45', () => {
  assert.equal(lastDay('2026-01-01', null), '2026-01-16'); assert.equal(lastDay('2026-01-01', 30), '2026-01-31'); assert.equal(lastDay('2026-01-01', 45), '2026-02-15'); assert.equal(lastDay('2026-01-01', 90), '2026-02-15'); assert.equal(lastDay('2026-01-01', 0), '2026-01-01');
});
test('the bank rate on the day it changes and the day before', () => {
  assert.equal(rateOn('2025-02-06'), 6.75); assert.equal(rateOn('2025-02-07'), 6.5); assert.equal(rateOn('2026-10-06'), 5.5); assert.equal(rateOn('2026-12-04'), 6.25); assert.equal(rateOn('2019-01-01'), null);
});
test('whole months at one rate match the compound formula', () => {
  // 20.25% a year for 12 months, all inside the 6.75% period.
  const i = interest({ amount: 100000000, due: '2023-06-01', until: '2024-06-01' }); near(i.interest, Math.round(100000000 * ((1 + 0.2025 / 12) ** 12 - 1)), 2); assert.equal(i.days, 366); assert.deepEqual(i.steps, [{ from: '2023-06-02', rate: 20.25 }]);
});
test('a part month is simple interest by the day', () => { near(interest({ amount: 100000000, due: '2023-06-01', until: '2023-06-11' }).interest, 100000000 * 0.2025 / 12 * 10 / 30); });
test('a rate change in the middle of a month splits that month', () => {
  // 17 Nov to 17 Dec 2026 has 30 days: 16 up to 3 Dec at 17.25%, then 14 at 18.75%.
  near(interest({ amount: 100000000, due: '2026-11-17', until: '2026-12-17' }).interest, 100000000 / 12 * (0.1725 * 16 + 0.1875 * 14) / 30);
});
test('nothing is owed on the last day, and one day is owed on the next', () => {
  assert.equal(interest({ amount: 100000, due: '2026-01-16', until: '2026-01-16' }).interest, 0); assert.equal(interest({ amount: 100000, due: '2026-01-16', until: '2026-01-17' }).days, 1);
});
test('a part payment lowers the bill from the next day', () => {
  const i = interest({ amount: 100000000, due: '2023-06-01', until: '2023-07-01', payments: [{ date: '2023-06-16', amount: 50000000 }] });
  near(i.interest, 100000000 * 0.2025 / 12 * 15 / 30 + 50000000 * 0.2025 / 12 * 15 / 30); assert.equal(i.left, 50000000);
});
test('full payment stops the interest, and an early one leaves none', () => {
  const p = { amount: 100000000, due: '2023-06-01', payments: [{ date: '2023-06-11', amount: 100000000 }] };
  const a = interest({ ...p, until: '2023-06-11' }), b = interest({ ...p, until: '2026-01-01' }); assert.equal(a.interest, b.interest); assert.ok(a.interest > 0); assert.equal(b.days, 10);
  assert.deepEqual(interest({ ...p, due: '2023-07-01', until: '2026-01-01' }).interest, 0);
});
test('interest never falls as time passes', () => { let last = 0; for (let d = '2026-08-31', n = 0; n < 115; n++) { d = new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10); const v = interest({ amount: 12345600, due: '2026-08-31', until: d }).interest; assert.ok(v > last, d); last = v; } });
test('reads a bill with a part payment on two lines, and refuses a true repeat', () => {
  const [b] = read('7,Shah Traders,1/6/2026,"1,00,000",30,40000,1/8/2026\n7,Shah Traders,1/6/2026,"1,00,000",30,10000,1/9/2026'); assert.equal(b.payments.length, 2);
  const r = readBills('Invoice,Buyer,Date,Amount\n7,A,1/6/2026,100\n7,A,1/6/2026,100', today); assert.equal(r.items.length, 1); assert.match(r.bad[0].why, /already on line 2/); assert.ok(r.items[0].guessed);
});
test('rows that would give a wrong sum are left out with a reason', () => {
  const r = readBills('Invoice,Buyer,Delivered,Amount,Agreed days,Paid,Paid on\n1,A,1/6/2026,1,00,000,30,,\n2,A,1/1/2027,100,,,\n3,A,1/6/2026,100,soon,,\n4,A,1/6/2026,100,,50,\n5,A,1/6/2026,100,,500,1/7/2026\n6,A,1/1/2018,100,,,', today);
  assert.equal(r.items.length, 0); assert.deepEqual(r.bad.map((b) => b.why.slice(0, 12)), ['too many col', 'date is in t', 'agreed days ', 'payment need', 'paid more th', 'older than 7']);
  assert.match(readBills('a,b\n1,2', today).error, /Missing: buyer, invoice number, amount, delivery date/);
});
test('who the law covers', () => {
  const b = { start: '2026-01-01' }; const why = (p) => covered(b, { ...ok, ...p });
  assert.deepEqual([why({}), why({ size: 'medium' }), why({ kind: 'trader' }), why({ udyam: null }), why({ udyam: '2026-01-02' }), why({ udyam: '2026-01-01' })],
    ['', 'd_medium', 'd_trader', 'd_udyam', 'd_before', '']);
});
test('buyers are ranked by how late, then by money, and names join up', () => {
  const r = look(read('1,Shah Traders Pvt. Ltd.,1/12/2026,90000,,,\n2,Alpha,1/8/2026,1000,,,\n3,Beta,1/8/2026,5000,,,\n4,M/s Shah Traders,20/12/2026,100,,,\n5,Gamma,15/11/2026,700,,,'), today, ok);
  assert.deepEqual(r.buyers.map((b) => [b.buyer, b.step]), [['Beta', 'claim'], ['Alpha', 'claim'], ['Gamma', 'firm'], ['Shah Traders Pvt. Ltd.', 'polite']]); assert.equal(r.buyers[3].late.length, 1); assert.equal(key('Shah Traders Pvt. Ltd.'), 'shah traders');
});
test('the demand names the law only when the bill is covered', () => {
  const bills = read('1,Alpha,1/8/2026,100000,60,,'); const a = look(bills, today, ok); assert.ok(a.rows[0].capped); assert.match(letter(a.buyers[0], today), /section 16[\s\S]*section 18/);
  const b = look(bills, today, { ...ok, kind: 'trader' }); assert.equal(b.buyers[0].interest, 0); assert.ok(!/MSMED|section/.test(letter(b.buyers[0], today))); assert.equal(claimSheet(b.buyers[0], today), '');
});
test('a bill paid late still carries its interest in the claim', () => {
  const g = look(read('1,Alpha,1/6/2026,100000,30,100000,1/10/2026'), today, ok).buyers[0]; assert.equal(g.step, 'done'); assert.ok(g.interest > 0); assert.match(claimSheet(g, today), /100000\.00,100000\.00,0\.00/);
});
test('the claim sheet adds up and can\'t run a formula', () => {
  const g = look(read('1,"=HYPERLINK(1,2)",1/8/2026,100000,,,\n2,"=HYPERLINK(1,2)",1/9/2026,50000,,,'), today, ok).buyers[0]; const s = claimSheet(g, today); assert.match(s, /"'=HYPERLINK\(1,2\)"/);
  const n = s.split('\n').filter((l) => /^[12],/.test(l)).map((l) => Number(/,(\d+\.\d\d),[^,]*$/.exec(l)[1])); assert.equal(Number(/^Total.*,(\d+\.\d\d),$/m.exec(s)[1]).toFixed(2), (n[0] + n[1]).toFixed(2));
});
test('bills three years past due are marked for a time limit check', () => { const r = look(read('1,A,1/10/2023,100,,,\n2,A,1/1/2024,100,,,'), today, ok).rows; assert.deepEqual(r.map((x) => x.old), [true, false]); });
test('a phone given for any buyer is saved on that buyer\'s bills only', () => {
  const bills = readBills(EXAMPLE.bills, EXAMPLE.today).items; const second = look(bills, EXAMPLE.today, ok).buyers[1].buyer;
  setPhone(bills, second, '98765 43210');
  for (const b of bills) assert.equal(b.phone, key(b.buyer) === key(second) ? '9876543210' : '', b.number);
});
