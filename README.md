# Dues desk

Shows a small Indian supplier which buyers are late, how much interest the law allows, and the next letter to send.

> **Not checked by a lawyer or an accountant.** Show the figures to one of them before you send a demand or file a claim.

Status: first version, 24 December 2026.

## Use it

Open `dist/dues-desk.html` in a browser. Paste your bills from Tally or a spreadsheet. It needs no server and no account. What you type stays in that browser and is gone when you close the page.

## What it does

- Finds the last legal day to pay: 15 days after the buyer accepts the goods, or the days agreed in writing, never more than 45.
- Works out interest at three times the RBI Bank Rate, compounded monthly, using the rate in force on each day.
- Handles part payments, and bills that were paid late.
- Ranks buyers, then drafts a polite reminder, a firm one or a written demand. The 15 and 45 day steps between them are this tool's own choice.
- Makes a claim sheet with the working for each bill.
- Leaves out interest for bills the law may not cover: traders, medium firms, and goods supplied before the Udyam registration.

## What it does not do

- It does not send anything or file a claim. New claims go through the government's MSME dispute portal.
- It does not decide a dispute about quality, or whether a claim is too old. It marks bills over three years past due.
- It takes one delivery date for each bill.

## What still needs a check

- The law doesn't say which Bank Rate applies when the rate changes during a delay. This tool uses the rate of each day. A council or court may do it another way.
- Payments are taken off the bill before the interest, which gives the lower claim.
- Bank Rates up to December 2025 come from RBI's published table. The October and December 2026 rates come from news of RBI's decisions. Add a line to `BANK_RATE` in `src/dues.js` when RBI changes it.

## Work on it

`npm test` runs 20 checks. `npm run build` makes the single page again. There are no dependencies.

Sources: [the MSMED Act, 2006](https://dcmsme.gov.in/old/MSMED2006.pdf) and [RBI's rate table](https://rbi.org.in/Scripts/PublicationsView.aspx?id=23865).
