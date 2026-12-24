import { readBills, look, letter, claimSheet, rupees, nice, rateOn, STEPS } from '../src/dues.js';

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let example = true, shown = { buyers: [] };
const today = () => (example ? EXAMPLE.today : now());
const me = () => $('#me').value.trim() || '[your firm]';
const NAME = { polite: 'Write the reminder', firm: 'Write the reminder', claim: 'Write the demand' };

function draw() {
  const t = today(); const bills = readBills($('#t-bills').value, t); const out = look(bills.items, t, { udyam: $('#udyam').value || null, kind: $('#kind').value, size: $('#size').value }); shown = out;
  $('#date').textContent = nice(t); $('#example').hidden = !example; $('#rate').textContent = `${rateOn(t) * 3}%`;
  const chase = out.buyers.filter((b) => ['claim', 'firm', 'polite'].includes(b.step) || (b.step !== 'done' && b.interest) || (b.step === 'done' && b.interest));
  $('#count').innerHTML = [[rupees(out.buyers.reduce((s, b) => s + b.left, 0)), 'late'], [rupees(out.buyers.reduce((s, b) => s + b.interest, 0)), 'interest the law allows']].map(([n, l]) => `<li><strong>${n}</strong>${l}</li>`).join('');
  $('#jobs').innerHTML = chase.map((b) => { const i = out.buyers.indexOf(b); const s = STEPS[b.step]; const doubts = [...new Set(b.claim.map((r) => r.doubt).filter(Boolean))]; const guessed = b.claim.some((r) => r.guessed), old = b.claim.some((r) => r.old), paidLate = !b.late.length;
    return `<li class="job"><h3>${esc(b.buyer)}<span class="tag ${paidLate ? 'unknown' : s.tone}">${paidLate ? 'Paid late' : s.tag}</span></h3>
      <p>${paidLate ? `The late bill is paid. The law still allows ${rupees(b.interest)} in interest for the delay.` : `<strong>${rupees(b.left)}</strong> is late on ${b.late.length} bill${b.late.length === 1 ? '' : 's'}, the oldest by ${b.worst} days.${b.interest ? ` Interest so far is ${rupees(b.interest)}.` : ''} ${s.next}`}</p>
      ${doubts.map((d) => `<p class="who">${esc(d)}</p>`).join('')}${guessed ? '<p class="who">Some dates are invoice dates. Check the delivery date before you rely on the days.</p>' : ''}${old ? '<p class="who">A bill is over three years past due. Ask a lawyer about time limits first.</p>' : ''}
      <div class="row">${paidLate ? '' : `<button class="main" data-letter="${i}">${NAME[b.step]}</button>`}${b.interest && (b.step === 'claim' || paidLate) ? `<button data-sheet="${i}">Claim sheet</button>` : ''}</div></li>`; }).join('')
    || `<li class="job"><p>${bills.items.length ? 'No buyer is late today.' : 'Paste your bills to see who is late.'}</p></li>`;
  $('#rows').innerHTML = [...out.rows].sort((a, b) => a.due.localeCompare(b.due)).map((r) => `<tr><td>${esc(r.number)}<br><span style="color:var(--soft)">${esc(r.buyer)}</span></td><td>${nice(r.due)}${r.capped ? `<br><span style="color:var(--soft)">${r.agreed} days agreed, the law stops at 45</span>` : ''}</td><td style="white-space:nowrap">${r.left ? rupees(r.left) : 'Paid'}</td><td style="white-space:nowrap">${r.doubt ? 'Not counted' : r.interest ? rupees(r.interest) : 'None'}</td></tr>`).join('') || '<tr><td colspan="4">Nothing here yet.</td></tr>';
  $('#r-bills').innerHTML = bills.error ? (bills.error === 'Nothing to read yet.' ? '' : `<p class="banner fail" style="margin-top:12px">${esc(bills.error)}</p>`) : `<p class="note">${bills.items.length} bills read.</p>${bills.bad.length ? `<p class="banner unknown" style="margin-top:12px">${bills.bad.length} left out: ${bills.bad.slice(0, 5).map((b) => `line ${b.row}, ${esc(b.why)}`).join('; ')}${bills.bad.length > 5 ? '; and more' : ''}.</p>` : ''}`;
}
function open(title, text) { $('#dlg-h').textContent = title; $('#dlg textarea').value = text; $('#dlg-copy').textContent = 'Copy'; $('#dlg').showModal(); }
for (const s of ['#t-bills', '#udyam', '#kind', '#size']) $(s).addEventListener('input', draw);
$('#new').addEventListener('click', () => { example = false; for (const s of ['#t-bills', '#me', '#udyam']) $(s).value = ''; draw(); $('#me').focus(); });
$('#jobs').addEventListener('click', (e) => {
  const l = e.target.closest('[data-letter]'), s = e.target.closest('[data-sheet]');
  if (l) { const b = shown.buyers[l.dataset.letter]; open(`For ${b.buyer}`, letter(b, today(), me())); }
  if (s) { const b = shown.buyers[s.dataset.sheet]; open('Claim sheet, to paste into a spreadsheet', claimSheet(b, today(), me())); }
});
$('#dlg').addEventListener('click', async (e) => {
  if (e.target.closest('[data-close]')) $('#dlg').close();
  if (e.target.id === 'dlg-copy') { const t = $('#dlg textarea'); try { await navigator.clipboard.writeText(t.value); $('#dlg-copy').textContent = 'Copied'; } catch { t.select(); $('#dlg-copy').textContent = 'Press Ctrl+C'; } }
});
$('#me').value = EXAMPLE.me; $('#udyam').value = EXAMPLE.udyam; $('#kind').value = EXAMPLE.kind; $('#size').value = EXAMPLE.size; $('#t-bills').value = EXAMPLE.bills; draw();
