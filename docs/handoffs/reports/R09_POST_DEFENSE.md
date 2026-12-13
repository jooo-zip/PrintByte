# R09 post-defense revisions

The panel recommended an owner-friendly Daily Sales Report, a formatted Excel download and a QR camera viewfinder. The dashboard, Excel download and CSV API use the same owner-authorized Manila-day query. Changing the date clears the previous display and Excel link. The Excel worksheet contains numeric peso amounts, Philippine dates and times, a filterable payment table, frozen headers, source subtotals and a grand total. The QR frame guides placement while the decoder still reads the camera preview. Collection requires explicit confirmation.

**VERIFIED locally.** `node --test test/operations.test.js test/claim-scanner.test.js` passed 13/13. `npm test` passed 84/84, zero failures or skips. The controlled sales fixture compared JSON, CSV and XLSX using the same database and date and found matching payment rows and totals. A historical CSV represents its earlier database state. A Render reset can change the records available today. The historical CSV referenced in the brief was unavailable for direct comparison.

**Original R09 dependency audit.** [ExcelJS 4.4.0](https://github.com/exceljs/exceljs/tree/v4.4.0) produced eight npm audit findings, six moderate and two high, in the `glob`, `unzipper` and `uuid` dependency paths.

**R09.2-A dependency revision.** ExcelJS and its transitive dependencies were removed. [fflate 0.8.4](https://github.com/101arrowz/fflate) packages the worksheet as a ZIP archive. The exporter writes a single SpreadsheetML sheet and uses authoritative report values for [cached formula results](https://learn.microsoft.com/en-us/office/open-xml/spreadsheet/working-with-formulas), alongside the formulas themselves. References checked December 13, 2026.

**R09.2-A verification.** `node --test test/operations.test.js` passed 8/8 and `npm test` passed 84/84 with no failures or skips. Both `npm audit` and `npm audit --omit=dev` exited 0 with zero vulnerabilities. Desktop Excel 16.0 opened a fictional workbook read-only and confirmed payment counts, subtotals, the grand total, filters and frozen headers.

**VERIFIED in headless Chrome.** A disposable localhost fixture passed at 1366 px and 390 px. Checks covered page overflow, the centered square guide, preview hiding, Manila time, synchronized download dates, empty results and a stale response arriving after a date change.

**Manual acceptance pending.** Review the workbook in Excel and verify positioning, successful scanning, cancellation and manual entry on a physical camera using disposable fixtures.
