# Batch 05 local system integration

7 December 2026 · PrintByte CS-14 · integration/batch05 · base 3afb774

## Connected workflow

One Express app serves the homepage, account, order and operations pages. Zheena's SQLite session store supplies the same cookie to all browser routes. Customer ownership and active roles are checked by the existing middleware and worker operations. Joseph's payment callback has a separate authentication path; it can settle only after token, merchant, reference, session and capture checks. Danica's QR and claim routes, queue, staff management, rates UI and Manila sales report use the same application and database. The merged worker dispatch already handles all 28 distinct business operations. No database or schema edits were necessary.

The account dashboard links customers to orders and claims, staff to the printing queue and owners to shop management. The Orders page displays order IDs for collection. Sign out through Account. Mobile browser testing exposed a button named reset that masked the form's reset method after a successful save. The button was renamed and the save-to-history flow was verified again.

## Runtime configuration

Use Node 24.x. Set APP_URL to the exact browser origin, including scheme and port. Set SESSION_SECRET to a private random value of at least 32 bytes. Production requires HTTPS and secure cookies. The Render production configuration trusts one proxy hop; verify that proxy boundary and cookies on the actual host before acceptance.

The payment service requires a development XENDIT_SECRET_KEY, independently verified XENDIT_BUSINESS_ID, XENDIT_WEBHOOK_TOKEN and both approved optional settings XENDIT_GCASH_MIN_CENTAVOS and XENDIT_GCASH_MAX_CENTAVOS. Enter the actual confirmed one-time GCash account limits as whole positive centavos. Leaving either blank disables online payment while pricing and unpaid orders remain available. Fictional limits in tests are only fixtures. The existing QR_API_URL and QR_API_TIMEOUT_MS configure the backend QR request. A failed QR still leaves the owning customer's text claim available.

## Local review

**VERIFIED at initial integration.** `npm.cmd test` exited 0 with 68 passed, 0 failed and 0 skipped. All 38 JavaScript syntax checks passed, `git diff --check HEAD` exited 0 and `npm.cmd audit --json` reported zero vulnerabilities. The secure-cookie test exercised trusted HTTPS forwarding and confirmed that HTTP forwarding did not issue a secure session cookie.

- The integrated HTTP test uses a real SQLite worker, cookie sessions and fictional users. It registers and logs in a customer, rejects cross-origin and foreign-order requests, quotes PHP 90, saves the order, initiates mocked checkout and rejects an incorrect callback token. Two matching deliveries produce one paid queue entry and one provider-labelled report row. Staff advance to ready, the customer alone retrieves the code and QR, and staff consume the claim once. Owner CSV and logout are exercised.
- The provider transports in automated tests are mocks. Actual application-linked Test Mode checkout, transaction-generated webhook settlement and replay need a separate manual acceptance run. Joseph's earlier isolated provider evidence is recorded in the Batch 03 report.
- The student UI acceptance script passed. The 19 student account, claim-validation and queue-filter unit tests passed separately. The full suite output is in [test-results.txt](../../test-results.txt).
- Real loopback Edge checks used an in-memory database and fictional accounts. The 390-pixel viewport passed customer login, quote, save, visible order history, role navigation for staff/owner and logout for all three roles. See the actual homepage captures at [1200×800](../../evidence/batch05-home-desktop.png) and [390×844](../../evidence/batch05-home-phone.png).

## Joseph’s local browser results — 7 December 2026

**VERIFIED manually by Joseph**, as reported for this review.

| Area | Observed result |
|---|---|
| Customer orders | The homepage loaded. Registration and login worked. The reference quote was PHP 90.00. Joseph created an order and verified history, editing, cancellation and deletion. |
| Staff queue | Staff login opened the printing queue. All stages, queued, printing and ready filters worked. A queued order advanced to printing and then ready. |
| Pickup | The customer retrieved the claim code and an actual QR image was generated. An invalid claim was rejected. A valid claim completed the order, and subsequent claim retrieval was denied. |
| Owner tools | The owner signed in, opened the dashboard, created and deactivated a staff account, viewed the daily sales report and downloaded the CSV. |
| Pricing | Changing A4 black-and-white from 200 to 300 centavos per page raised the reference quote to PHP 110.00. Restoring the original rate returned the quote to PHP 90.00. |
| Access control | Requests from a customer to staff and owner APIs were denied. Logout terminated the session. |

Joseph corrected the All stages option in `public/operations.html` from an empty value to `all`, which matches `filterQueue`, and corrected the navigation separator. Both edits were present at review. The new queue-filter regression reads the actual option value from that page and verifies that it returns every fixture row in order.

**VERIFIED in the final local run.** `npm.cmd test` exited 0 with 69 passed, 0 failed and 0 skipped. `node scripts/check-auth-ui.mjs` passed. The separately run student account, claim and queue test files passed all 20 tests, including the dropdown regression. These 20 are included in the 69. [Latest full test output](../../test-results.txt)

**Pending acceptance.** Actual integrated Xendit Test Mode checkout, settlement and webhook replay, deployed HTTPS/session behavior, and outstanding peer review remain open. The reported QR generation was a manual browser check. Automated payment and QR tests continue to use mocked providers.

## Manual browser review procedure

1. In a fresh PowerShell window at the repo root, set `$env:DB_PATH=':memory:'` and run `npm.cmd run dev`. The normal private configuration must supply the demo seed passwords, SESSION_SECRET and a matching local APP_URL. Leave payment limits unset during this local review. Visit the local APP_URL. Stopping the server discards this practice database.
2. Register a fictional customer, sign in and open My orders. Quote A4 B&W, 10 pages, two copies, soft binding. Expect PHP 90.00. Save a filename, check its order ID in history, edit it, and try disabled checkout. Confirm no attempt appears.
3. In separate browser profiles sign in as seeded customer01 and staff01. Use the customer's seeded paid order and the staff queue to exercise queued → printing → ready. Match the order ID. Use Collect an order as the owning customer. Present the text code to staff, complete the claim and verify a repeat fails. Opening the real QR route can contact goQR; use a fictional ready order for the approved external check.
4. In an owner session open Queue and shop management. Change a rate in the disposable database, verify an earlier saved order keeps its total, create/deactivate a fictional staff member and check a sales date and CSV. A disabled staff account should lose access on its next protected request.
5. Check narrow-screen labels and keyboard navigation. Sign out through Account and verify protected operations require a fresh session. Redact account data, codes, QR images, tokens and private checkout links from presentation evidence.
