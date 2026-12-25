import { readRows, readBills, mergeBills, openOf, idOf, look, letter, claimSheet, rupees, nice, rateOn, paise, day, FIRST, headingOf, setPhone } from '../src/dues.js';
import { readFile } from '../src/files.js';
import { say } from './words.js';

const $ = (s, root = document) => root.querySelector(s);
const KEY = 'dues-desk-v2';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const EMPTY = { v: 2, lang: 'en', me: '', udyam: '', kind: 'maker', size: 'micro', bills: [], promises: [] };
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '');
let canSave = true, shown = { buyers: [], rows: [] }, current = null, onSave = null, eraseArmed = false, showAll = false, lastFile = null;
let state = load();

/** Accepts only data shaped like ours, so a damaged or foreign file can't break the page. */
function tidy(s) {
  if (!s || s.v !== 2 || !Array.isArray(s.bills)) return null;
  const good = s.bills.filter((b) => b && typeof b.number === 'string' && typeof b.buyer === 'string' && isDay(b.start) && b.start >= FIRST && Number.isInteger(b.amount) && b.amount > 0 && (b.agreed === null || Number.isInteger(b.agreed)) && Array.isArray(b.payments) && b.payments.every((p) => isDay(p?.date) && Number.isInteger(p.amount) && p.amount > 0) && openOf(b) >= 0);
  if (good.length !== s.bills.length) return null; const text = (x) => (typeof x === 'string' ? x : '');
  return { ...EMPTY, lang: s.lang === 'hi' ? 'hi' : 'en', me: text(s.me), udyam: isDay(s.udyam) ? s.udyam : '', kind: ['maker', 'service', 'trader'].includes(s.kind) ? s.kind : 'maker', size: ['micro', 'small', 'medium'].includes(s.size) ? s.size : 'micro', bills: good.map((b) => ({ ...b, phone: text(b.phone), billed: isDay(b.billed) ? b.billed : b.start })), promises: (Array.isArray(s.promises) ? s.promises : []).filter((p) => p && typeof p.buyer === 'string' && isDay(p.date) && isDay(p.made)) };
}
function exampleState(lang) { return { ...EMPTY, ...EXAMPLE, lang, bills: readBills(EXAMPLE.bills, EXAMPLE.today).items, example: true }; }
function load() { let s = null; try { s = tidy(JSON.parse(localStorage.getItem(KEY))); } catch { /* storage is off or holds something else */ } return s ?? exampleState('en'); }
function save() { if (state.example) return; try { localStorage.setItem(KEY, JSON.stringify(state)); canSave = true; } catch { canSave = false; } }
const today = () => (state.example ? EXAMPLE.today : now());
const t = (k, fill) => say(state.lang, k, fill);
const own = () => { if (state.example) state = { ...structuredClone(EMPTY), lang: state.lang }; };
const me = () => state.me.trim() || '[your firm]';
const count = (n) => (n === 1 ? t('bills1') : t('billsN', { x: n }));

function words() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-h]')) el.innerHTML = t(el.dataset.h);
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang));
  $('#how').textContent = t('howText', { x: `${rateOn(today()) * 3}%` }); $('#dlg-copy').textContent = t('copy');
}
function fields() { for (const k of ['me', 'udyam', 'kind', 'size']) $(`#${k}`).value = state[k]; }
function job(b) {
  const i = shown.buyers.indexOf(b); const paidLate = !b.late.length; const on = b.claim;
  const doubts = [...new Set(on.map((r) => r.doubt).filter(Boolean))].map((d) => t(d, { x: state.udyam && nice(state.udyam) }));
  const notes = [...doubts, ...(on.some((r) => r.guessed) ? [t('guessed')] : []), ...(on.some((r) => r.termsFrom === 'due date') ? [t('terms')] : []), ...(on.some((r) => r.assumed) ? [t('assumed')] : []), ...(on.some((r) => r.old) ? [t('old')] : [])];
  const tone = paidLate ? 'unknown' : { claim: 'fail', firm: 'unknown', polite: 'unknown', held: 'pass' }[b.step];
  return `<li class="job"><h3>${esc(b.buyer)}<span class="tag ${tone}">${paidLate ? t('s_paid') : t(`s_${b.step}`)}</span></h3>
    <p>${paidLate ? t('paidLate', { x: rupees(b.interest) }) : `${t('lateOn', { a: `<strong>${rupees(b.left)}</strong>`, n: count(b.late.length), d: b.worst })}${b.interest ? ` ${t('int', { x: rupees(b.interest) })}` : ''} ${t(`n_${b.step}`, { x: b.held ? nice(b.held) : '' })}${b.broken ? ` ${t('broke', { x: b.broken })}` : ''}`}</p>
    ${notes.map((n) => `<p class="who">${n}</p>`).join('')}
    <div class="row">${paidLate ? '' : `<button class="main" data-letter="${i}">${t(b.step === 'claim' ? 'demand' : 'write')}</button><button data-promise="${i}">${t('promised')}</button><button data-pay="${i}">${t('payment')}</button>`}${b.interest && (b.step === 'claim' || paidLate) ? `<button data-sheet="${i}">${t('sheet')}</button><button data-print="${i}">${t('working')}</button>` : ''}</div></li>`;
}
function draw() {
  const d = today(); shown = look(state.bills, d, { udyam: state.udyam || null, kind: state.kind, size: state.size }, state.promises);
  words(); $('#date').textContent = nice(d); $('#example').hidden = !state.example;
  $('#udyam-ask').hidden = state.example || !state.bills.length || Boolean(state.udyam);
  $('#count').innerHTML = [[rupees(shown.buyers.reduce((s, b) => s + b.left, 0)), t('late')], [rupees(shown.buyers.reduce((s, b) => s + b.interest, 0)), t('lawful')]].map(([n, l]) => `<li><strong>${n}</strong>${l}</li>`).join('');
  const chase = shown.buyers.filter((b) => b.late.length || b.interest);
  $('#jobs').innerHTML = chase.map(job).join('') || `<li class="job"><p>${t(state.bills.length ? 'fine' : 'none')}</p></li>`;
  const lines = shown.rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r.left ? 0 : 1) - (b.r.left ? 0 : 1) || a.r.due.localeCompare(b.r.due)); const few = showAll ? lines : lines.slice(0, 50); $('#all').hidden = lines.length <= few.length; $('#all').textContent = t('showAll', { x: lines.length });
  document.querySelector('main').classList.toggle('fresh', state.example || !state.bills.length);
  $('#rows').innerHTML = few.map(({ r, i }) => `<div class="bill"><div><p><strong>${esc(r.number)}</strong></p><p class="soft">${esc(r.buyer)}</p></div>
    <div><p>${r.left ? rupees(r.left) : t('paid')}</p><p class="soft">${t('lastDay')}: ${nice(r.due)}</p><p class="soft">${t('soFar')}: ${r.doubt ? t('notCounted') : r.interest ? rupees(r.interest) : t('noInt')}</p>${r.capped ? `<p class="soft">${t('cap', { x: r.agreed })}</p>` : ''}</div><button data-edit="${i}" aria-label="${t('edit')} ${esc(r.number)}">${t('edit')}</button></div>`).join('') || `<p class="note" style="margin:0">${t('nothing')}</p>`;
  save(); if (!canSave) $('#r-data').textContent = t('notSaved');
}
function tell(el, text, bad) { el.innerHTML = text ? `<p class="banner ${bad ? 'unknown' : 'pass'}" style="margin:12px 0 0">${esc(text)}</p>` : ''; }

function take(read, full) {
  if (read.error) return tell($('#r-bills'), read.error, true);
  own(); const m = mergeBills(state.bills, read.items, { full, today: today() }); state.bills = m.bills;
  const bad = read.bad.length ? ` ${t('leftOut', { n: read.bad.length, x: `${read.bad.slice(0, 4).map((b) => `${t('row')} ${b.row}, ${b.why}`).join('; ')}.` })}` : '';
  fields(); draw(); tell($('#r-bills'), `${t('report', { a: m.added, p: m.paid, c: m.changed })}${read.credits ? ` ${t('credits', { x: read.credits })}` : ''}${bad}`, read.bad.length); return undefined;
}
async function takeFile(file) {
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('This file is over 20 MB. Export a shorter period.');
    const sheets = await readFile(file.name, new Uint8Array(await file.arrayBuffer())); const read = sheets.map((rows) => readRows(rows, now())); lastFile = { name: file.name, sheets, read }; take(read.find((r) => !r.error) ?? read[0] ?? { error: 'The file is empty.' }, $('#full').checked);
  } catch (e) { lastFile = { name: file.name, sheets: [], read: [], error: e.message }; tell($('#r-bills'), e.message, true); }
}

/** What went into the reader and what came out, with every name, number and amount left out. */
function trouble() {
  const shape = (c) => (c === '' ? 'blank' : headingOf(c) ? `"${c}"` : day(c) ? 'date' : /^-?[\d.,]+$/.test(c) ? 'number' : /^-?[\d.,]+\s*(dr|cr)\.?$/i.test(c) ? `number ${c.slice(-2)}` : 'text');
  const plainWhy = (w) => w.replace(/^an amount for .* with/, 'an amount for a buyer with').replace(/^invoice .* (is|has|appears|comes)/, 'invoice X $1'); const f = lastFile;
  return [`Dues desk 0.3, ${now()}, language ${state.lang}`, `Saved: ${state.example ? 'example' : `${state.bills.length} bills, ${shown.buyers.length} buyers`}, ${canSave ? 'saving works' : 'saving is blocked'}`, `Screen: ${window.innerWidth} wide`, `Browser: ${navigator.userAgent}`, '',
    ...(f ? [`File: ${/\.\w{1,5}$/.exec(f.name)?.[0] ?? 'no ending'}, ${f.sheets.length} sheets${f.error ? `, stopped: ${f.error}` : ''}`, ...f.sheets.slice(0, 3).flatMap((rows, i) => [`Sheet ${i + 1}: ${rows.length} lines, ${f.read[i].items.length} bills, ${f.read[i].credits ?? 0} credits, ${f.read[i].bad.length} left out${f.read[i].error ? `, ${f.read[i].error}` : ''}`, ...rows.slice(0, 12).map((r, n) => `  ${n + 1}: ${r.map((c) => shape(String(c))).join(' | ') || 'blank'}`), ...f.read[i].bad.slice(0, 10).map((b) => `  left out, line ${b.row}: ${plainWhy(b.why)}`)])] : ['No file added since the page was opened.'])].join('\n');
}
function showLetter(lang) {
  const b = shown.buyers[current], named = Boolean(state.me.trim()); $('#dlg textarea').value = letter(b, today(), me(), lang);
  for (const x of document.querySelectorAll('[data-letter-lang]')) x.setAttribute('aria-pressed', String(x.dataset.letterLang === lang));
  $('#dlg-copy').disabled = $('#dlg-send').disabled = !named; $('#dlg-need').hidden = named; // a letter must not go out signed "[your firm]"
}
function openText(title, sheet) {
  $('#dlg-h').textContent = title; $('#dlg-lang').hidden = $('#dlg-send').hidden = sheet; $('#dlg-copy').textContent = t('copy');
  if (sheet) { $('#dlg-copy').disabled = false; $('#dlg-need').hidden = true; }
  $('#dlg').showModal();
}
const field = (label, input) => `<label>${label}${input}</label>`;
function ask(title, html, done) { $('#ask-h').textContent = title; $('#ask-body').innerHTML = html; $('#ask-r').textContent = ''; onSave = done; $('#ask').showModal(); }
const got = (k) => $(`#ask [data-k="${k}"]`)?.value.trim() ?? '';
const saved = (id) => state.bills.find((b) => idOf(b) === id);
const goTo = (input) => { input.scrollIntoView({ block: 'center' }); input.focus({ preventScroll: true }); };

const DO = {
  letter(i) { current = i; showLetter(state.lang); openText(shown.buyers[i].buyer, false); },
  sheet(i) { $('#dlg textarea').value = claimSheet(shown.buyers[i], today(), me()); openText(t('sheet'), true); },
  promise(i) { const b = shown.buyers[i]; ask(b.buyer, field(t('when'), `<input type="date" data-k="date" min="${today()}">`) + field(t('phone'), `<input data-k="phone" inputmode="tel" value="${esc(b.phone)}">`), () => { const d = got('date'); if (!isDay(d) || d < today()) return false; state.promises.push({ buyer: b.buyer, date: d, made: today() }); setPhone(state.bills, b.buyer, got('phone')); return true; }); },
  pay(i) { const b = shown.buyers[i]; const open = b.bills.filter((r) => r.left); ask(b.buyer, field(t('which'), `<select data-k="id">${open.map((r) => `<option value="${esc(idOf(r))}">${esc(r.number)}, ${rupees(r.left)}</option>`).join('')}</select>`) + field(t('howMuch'), '<input data-k="amount" inputmode="decimal">') + field(t('day'), `<input type="date" data-k="date" value="${today()}" max="${today()}">`), () => { const bill = saved(got('id')), a = paise(got('amount')), d = got('date'); if (!a || a > openOf(bill) || !isDay(d) || d > today()) return false; bill.payments.push({ date: d, amount: a }); bill.payments.sort((x, y) => x.date.localeCompare(y.date)); return true; }); },
  edit(i) { const r = shown.rows[i]; const bill = saved(idOf(r)), last = bill.payments.at(-1); ask(`${r.number}, ${r.buyer}`, field(t('delivered'), `<input type="date" data-k="start" value="${bill.start}" max="${today()}">`) + field(t('agreed'), `<input data-k="agreed" inputmode="numeric" value="${bill.agreed ?? ''}">`) + (last ? field(t('payDay'), `<input type="date" data-k="pay" value="${last.date}" max="${today()}">`) : '') + field(t('phone'), `<input data-k="phone" inputmode="tel" value="${esc(bill.phone)}">`), () => {
    const s = got('start'), a = got('agreed'), p = got('pay'); if (!isDay(s) || s > today() || s < FIRST || !/^\d{0,3}$/.test(a) || (last && (!isDay(p) || p > today()))) return false;
    bill.billed ??= bill.start; bill.start = s; bill.guessed = false; if ((a === '' ? null : Number(a)) !== bill.agreed) bill.agreed = a === '' ? null : Number(a); bill.termsFrom = 'typed';
    if (last) { last.date = p; delete last.assumed; bill.payments.sort((x, y) => x.date.localeCompare(y.date)); } setPhone(state.bills, r.buyer, got('phone')); return true; }); },
  print(i) { $('#paper').innerHTML = paper(shown.buyers[i]); window.print(); },
};

function paper(g) {
  const list = g.claim.filter((r) => !r.doubt); const n = (v) => (v / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `<h1>Interest working: ${esc(g.buyer)}</h1><p>Supplier: ${esc(me())}. Worked out up to ${nice(today())}. Amounts in rupees.</p><p>Section 16 of the MSMED Act, 2006: compound interest with monthly rests at three times the Bank Rate notified by the Reserve Bank. Each day uses the rate in force on that day. Payments reduce the bill first.</p>
  ${list.map((r) => `<h2>Invoice ${esc(r.number)}, bill ${n(r.amount)}</h2><p>${r.guessed ? 'Invoice date (delivery date to be confirmed)' : 'Delivered or accepted'}: ${nice(r.start)}. Days agreed in writing: ${r.agreed ?? 'none'}. Last day to pay: ${nice(r.due)}.${r.payments.length ? ` Payments: ${r.payments.map((p) => `${n(p.amount)} on ${nice(p.date)}${p.assumed ? ' (day assumed)' : ''}`).join(', ')}.` : ''}</p>
    <table><tr><th>From</th><th>To</th><th>Days</th><th>Sum at the start</th><th>Yearly rate</th><th>Interest</th></tr>${r.months.map((m) => `<tr><td>${nice(m.from)}</td><td>${nice(m.to)}</td><td>${m.days}</td><td>${n(m.open)}</td><td>${m.rates.map((x) => `${x}%`).join(', then ')}</td><td>${n(m.interest)}</td></tr>`).join('')}<tr><th colspan="5">Interest on this bill</th><th>${n(r.interest)}</th></tr></table>`).join('')}
  <h2>Total</h2><p>Still open: ${n(list.reduce((s, r) => s + r.left, 0))}. Interest: ${n(list.reduce((s, r) => s + r.interest, 0))}. A working paper, not checked by a lawyer or an accountant.</p>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id !== 'erase' && eraseArmed) { eraseArmed = false; $('#erase').textContent = t('erase'); }
  for (const k of Object.keys(DO)) if (b.dataset[k] !== undefined) { DO[k](Number(b.dataset[k])); return; }
  if (b.dataset.lang) { state.lang = b.dataset.lang; draw(); } else if (b.dataset.letterLang) showLetter(b.dataset.letterLang);
  else if (b.dataset.close !== undefined) b.closest('dialog').close();
  else if (b.dataset.focus) { b.closest('dialog')?.close(); goTo($(`#${b.dataset.focus}`)); }
  else if (b.id === 'new') { own(); fields(); draw(); } else if (b.id === 'pick') $('#file').click(); else if (b.id === 'restore') $('#backup-file').click();
  else if (b.id === 'all') { showAll = true; draw(); } else if (b.id === 'copy-report') { $('#dlg textarea').value = trouble(); openText(t('trouble'), true); }
  else if (b.id === 'add-rows') take(readBills($('#t-bills').value, now()), $('#full').checked);
  else if (b.id === 'erase') { if (!eraseArmed) { eraseArmed = true; b.textContent = t('sure'); return; } eraseArmed = false; state = { ...structuredClone(EMPTY), lang: state.lang }; try { localStorage.removeItem(KEY); } catch { /* storage is off */ } fields(); draw(); $('#r-data').textContent = t('reset'); }
  else if (b.id === 'backup') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' })); a.download = `dues-desk-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  else if (b.id === 'dlg-copy') { const x = $('#dlg textarea'); x.select(); (navigator.clipboard?.writeText(x.value) ?? Promise.reject()).then(() => { b.textContent = t('copied'); }, () => { b.textContent = 'Ctrl+C'; }); }
  else if (b.id === 'dlg-send') { const p = shown.buyers[current].phone.replace(/\D/g, ''); window.open(`https://wa.me/${p.length === 10 ? `91${p}` : p}?text=${encodeURIComponent($('#dlg textarea').value)}`, '_blank', 'noopener'); }
});
$('#ask form').addEventListener('submit', (e) => { e.preventDefault(); if (onSave() === false) { $('#ask-r').textContent = t('check'); return; } $('#ask').close(); draw(); });
for (const k of ['me', 'udyam', 'kind', 'size']) $(`#${k}`).addEventListener('input', (e) => { state[k] = e.target.value; draw(); });
$('#file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) await takeFile(f); e.target.value = ''; });
$('#backup-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; let s = null; try { s = tidy(JSON.parse(await f.text())); } catch { /* not JSON */ } if (s) { state = s; fields(); draw(); } $('#r-data').textContent = t(s ? 'restored' : 'badBackup'); e.target.value = ''; });
fields(); draw();
