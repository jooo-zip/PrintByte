# Batch 07 — PrintByte UI refinement

**VERIFIED locally, December 8, 2026.** Work started from a clean `feature/ui-refinement` at `0bdcd04`. The existing System Architecture page is available at `/architecture`. The starting homepage lacked a link, so its main navigation now includes one.

## Interface changes

- The homepage uses the poster’s navy and cyan, an original pixel-printer logo, and the official tagline. It lists supported paper and binding choices, explains pricing per copy, and links to the current server quote. It identifies checkout as an educational Test Mode flow.
- Account forms retain their field labels, validation, sign-out, and role-specific links. Customers see the server-calculated quote alongside the specification form. Editing specifications clears the estimate. History cards show the job stage, payment status, and eligible actions.
- Staff queue cards show filenames, print specifications, payment source, Manila payment time, and stage. The collection screen explains how to present a QR image or text code.
- The owner dashboard links directly to the queue, staff accounts, pricing, and sales. Rate fields show whole centavos with a peso preview. The daily report labels seeded demonstrations and Xendit Test Mode payments separately.

## Verification

| Local check | Result |
| --- | --- |
| `npm.cmd test` on Node 24.20.0 | 69 passed, 0 failed, 0 skipped, exit 0. [Full output](../../test-results.txt) |
| `node scripts/check-auth-ui.mjs` | Passed, exit 0 |
| `node --test test/auth-student.test.js test/claim-validation.test.js test/queue-filter.test.js` | 20 passed, 0 failed. These are included in the 69. |
| `node --check public/orders.js` and `node --check public/operations.js` | Both exited 0 |
| `npm.cmd audit --omit=dev` | 0 reported vulnerabilities, exit 0 |
| `git diff --check HEAD` | Passed |

**VERIFIED in headless Edge.** Used the actual local application with an in-memory SQLite database and disposable fictional credentials. Checked the homepage, signed-out account, customer overview, orders, collection, staff queue, owner dashboard, and populated sales report at 1366 × 768, 768 × 1024, and 390 × 844. All eight states fit the viewport horizontally. The browser reported zero uncaught JavaScript exceptions.

The architecture link opened the existing page. A customer received a ₱90.00 quote for two soft-bound copies of ten A4 black-and-white pages and saved the order. A ready sample order displayed its text claim code when a local QR fixture returned an error. Staff saw the expected stages under each of the four queue filters. An owner saw 300 centavos preview as ₱3.00 and opened a dated report with separate payment sources and a CSV link. Only the public homepage was captured. [Desktop screenshot](../../evidence/batch07-home-desktop.png) · [Mobile screenshot](../../evidence/batch07-home-mobile.png)

## Files

| Change | Files |
| --- | --- |
| Updated page markup | `public/index.html`, `public/account.html`, `public/orders.html`, `public/operations.html` |
| Updated page styles | `public/account.css`, `public/orders.css`, `public/operations.css` |
| Updated browser presentation logic | `public/orders.js`, `public/operations.js` |
| Added shared styles and artwork | `public/printbyte.css`, `public/printbyte.svg`, `public/press.svg` |
| Updated test evidence | `docs/test-results.txt` |
| Added evidence and handoff | `docs/evidence/batch07-home-desktop.png`, `docs/evidence/batch07-home-mobile.png`, `docs/handoffs/reports/BATCH_07_UI_REFINEMENT.md` |

**NOT TESTED in this batch.** Actual integrated Xendit sandbox checkout and settlement, deployed HTTPS sessions, and physical-device behavior remain unverified here. Formal peer review is pending.
