# Dues desk

Shows a small Indian supplier which buyers are late, how much interest the law allows, and the next letter to send.

> **Not checked by a lawyer or an accountant.** Show the figures to one of them before you send a demand or file a claim.

Status: third version, 24 December 2026. No supplier has tried it yet.

## Use it

Open [the live page](https://rajak73.github.io/dues-desk/), or `dist/dues-desk.html` from a clone, in a browser, in English or Hindi. It needs no server and no account.

1. In Tally, open Bills Receivable and export it as Excel or XML. CSV, HTML or a paste works too.
2. Pick that file in the page. Next week, pick the new export: the page spots what was paid.
3. Fill in your Udyam date, so that it knows which bills the law covers.

The page can't send your bills anywhere: its own security rule blocks every connection. Bills are saved only in that browser on that device. Clearing the browser erases them, so save a backup file.

## What it does

- Finds the last legal day to pay: 15 days after the buyer accepts the goods, or the days agreed in writing, never more than 45.
- Works out interest at three times the RBI Bank Rate, compounded monthly, using the rate in force on each day.
- Records payments, and the dates buyers promise. An open promise pauses the chasing. A broken one makes the next letter firmer.
- Ranks buyers, then drafts a polite reminder, a firm one or a written demand in English or Hindi. The 15 and 45 day steps between them are this tool's own choice.
- Makes a claim sheet, and prints the interest month by month.
- Copies a problem report that shows the shape of your file, with no names, bill numbers or amounts.
- Leaves out interest for bills the law may not cover: traders, medium firms, and goods supplied before the Udyam registration.

## What it does not do

- It does not send anything or file a claim. New claims go through the government's MSME dispute portal.
- It does not decide a dispute about quality, or whether a claim is too old. It marks bills over three years past due.
- It takes one delivery date for each bill.
- It does not read PDF files, old .xls files or files with a password.

## What still needs a check

- The law doesn't say which Bank Rate applies when the rate changes during a delay. This tool uses the rate of each day. A council or court may do it another way.
- Payments are taken off the bill before the interest, which gives the lower claim.
- The reader knows five layouts: a flat list, names on two lines, bills grouped by buyer, CSV and Tally's XML. They follow [Tally's help](https://help.tallysolutions.com/docs/te9rel66/Reports/MIS_Reports/display_receivables.htm) and what other public Tally tools read. No file from a real firm has been tried.
- Tally's Excel files can keep "Cr" for an advance [only in the cell's format](https://learn.microsoft.com/en-us/answers/questions/4842292/filter-debit-or-credit-in-excel-of-data-exported-f). The page reads that, so an advance is not counted as money owed.
- Tally's list holds the bill date and the amount still pending. Check the delivery date, and enter earlier part payments if you want interest on them.
- When a payment is spotted from a new list, its day is assumed to be the day you added the list. Correct it before a claim.
- The Hindi has not been read by a lawyer or an editor.
- The rate table is `BANK_RATE` in `src/dues.js`. Add a line when RBI changes the Bank Rate.

## Work on it

`npm test` runs the checks. `npm run simulate` writes 200 made-up books in the five layouts and compares every bill to the paisa. `npm run build` makes the single page again. There are no dependencies.

## Sources

- [The MSMED Act, 2006](https://dcmsme.gov.in/old/MSMED2006.pdf), sections 2(b) and 15 to 18.
- [The 2026 amendment](https://egazette.gov.in/WriteReadData/2026/275448.pdf). It adds rules for public companies and disputes, and leaves the 45 days and the interest as they were.
- [RBI's rate table](https://rbi.org.in/Scripts/PublicationsView.aspx?id=23865) up to December 2025, then RBI's press releases of [7 October 2026](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=63742) and [4 December 2026](https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64117).
