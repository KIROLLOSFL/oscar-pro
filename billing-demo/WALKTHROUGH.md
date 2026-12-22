# 3-minute walkthrough (demo, synthetic data only)

Open `index.html` by double-clicking it (works offline, no server). A dark red bar at the top always says **DEMO DATA - synthetic, not real patients**. Every number below is on screen exactly as written; nothing is an estimate.

Six steps, about 30 seconds each. Say the quoted lines in your own words.

**Step 0 - before the audience arrives (10 s).** Click **Reset demo**. Everything goes back to the starting state: Sample mode, standard sample, as-of date 2026-12-09.

| # | Time | Click | Say (plain words) | What appears |
|---|---|---|---|---|
| 1 | 0:00 | Nothing yet. Point at the page, then click **Run audit** (button under the Data source row) | "This is made-up data. The tool reads a clinic's claims file and the Ministry's remittance advice (the RA, the payment report with rejections) and lists what will be rejected, before it is. It never writes to your billing system." | Summary starts `Findings: 22` with `Queues - staff can apply: 14; doctor: 7; info: 1` and `Stale chips - amber: 1; red: 2`. |
| 2 | 0:30 | Scroll to the **Stale chips** table. Point at rows `SYN-001`, `claim-2`, `claim-9` | "Old unpaid claims get a colour. Amber means 60 days or more, red means 80 or more. SYN-001 is red at 99 days. Its RAI date (the date after which a rejected claim can no longer be resubmitted) came from the RA file, so we do not guess it." | `SYN-001  RED 99d  RAI (from RA file) 2027-06-15`; `claim-2  AMBER 69d`; `claim-9  RED 161d`. |
| 3 | 1:00 | Click the **RA** tab under "RA + fee viewer" | "Now we line the claims up against the RA, by exact claim reference only. If a claim is not on the RA we say so instead of guessing." | `matched: 1; missing-from-RA: 15; unmatched: 0; RA-with-no-claim: 5`. `SYN-001` shows `matched`; the others show `missing-from-RA`. |
| 4 | 1:30 | Click the link **HCV badge demo (synthetic day sheet)** near the top of the page | "Same idea at the front desk: a small badge on each appointment when the health card looks wrong, with what to ask the patient." | New page, same dark red banner. Five red badges: `HIN`, `VER`, `EXP`, `VER`, `HIN`. Click **Back to the billing audit demo** to return. |
| 5 | 2:00 | Click **Paste CSV** (Data source row). In the claims box change one amount, e.g. `85.00` to `abc`. Click **Run audit**. Then replace the whole claims box with `foo,bar` and click **Run audit** again | "Clinics can paste their own export. A bad number is flagged. A file with the wrong columns is refused outright, nothing is guessed." Note the warning under each box: "Do not paste real patient identifiers. Demo only." | First run: a new finding for that row, shown as `AMT1` (invalid amount). Second run: `Rejection Nurse audit - FAIL-CLOSED`, `parse_error.code: CSV_HEADER`, `Refusing to audit.` and `Findings suppressed: 0`. |
| 6 | 2:30 | Click **Reset demo**. In **Sample** pick `10-claim coverage sample (every check once)`. Then click **Print summary** | "Ten claims, and every check the tool has fires at least once. The one-page summary is for the practice manager: dollar amounts typed in the flagged rows (illustrative only), stale claims by band, and each rejection code in plain words." | Coverage line `fires 17 of 17 engine checks`. Print view with the heading `Dollars at risk (illustrative)` and `Total flagged`. `Total flagged`: `$743.75` (not a recovery estimate) of `$782.00 loaded` (not a recovery or savings claim). For each dollar figure, say “illustrative sample figures, not a savings or recovery claim” aloud as presenter narration; that label is not printed on screen. Stale bands list Amber `DEMO-002` and Red `DEMO-001`, each with its row amount. Close it with **Close summary view**; **Reset demo** returns to the start. |

## If something goes wrong
- Page looks odd or leftover text: click **Reset demo**. It restores every box, chip, tab and result.
- Print dialog in step 6: choose "Save as PDF", Letter. The summary is one page.
- Do not paste real patient data at any point. The banner and box warnings say so.

## What this demo does not do
No upload, no sending, no write-back to a billing system, no network calls. Dollar figures are illustrative sums of the demo rows, not recoveries or fee estimates.
