# Submission readiness — December 11, 2026

**VERIFIED on Render.** Read-only requests to the [homepage](https://printbyte.onrender.com/), [architecture](https://printbyte.onrender.com/architecture), [comparison](https://printbyte.onrender.com/comparison.html) and [health endpoint](https://printbyte.onrender.com/api/health) each returned HTTP 200. The three page titles identified PrintByte and health reported `healthy`. Joseph confirmed initial seeding and login for customer, staff and owner. The deployed revision is `10f7f85`. See [README §13](../README.md#13-deployment-instructions-and-limitations) for the Render configuration.

**VERIFIED by Joseph on the deployment.** On December 11 at about 12:11 PM Philippine time, order 37 settled for the server-calculated PHP 90.00 through a hosted GCash checkout in Xendit Test Mode. Joseph recorded HTTP 204 for the actual callback at 12:11:19 PM, a successful matching replay and cancellation of a separate unfinished checkout. Unmatched generic notifications returned HTTP 409. Earlier HTTP 503 responses were resolved by configuring the Test Mode secret key in place of the public key. The sandbox simulated the transfer.

Staff opened the paid PDF and advanced the job from Queued to Printing to Ready. The customer retrieved the claim QR. Joseph confirmed staff camera scanning and explicit collection, rejection of claim reuse, loss of access to the collected PDF and a single PHP 90.00 payment in owner sales.

### Deployment evidence by visible content

| Capture | What it shows |
|---|---|
| [01 · PR review](evidence/deployment/01-peer-review.png) | Two approvals and merge. Local Git history confirms nine development commits in merge `10f7f85`. [PR #8](https://github.com/jooo-zip/PrintByte/pull/8) |
| [02 · Render log](evidence/deployment/02-render-deployment.png) and [03 · homepage](evidence/deployment/03-live-homepage.png) | Service-live message, health requests and rendered home screen. |
| [04 · hosted checkout](evidence/deployment/04-xendit-hosted-checkout.png), [05 · success receipt](evidence/deployment/05-xendit-payment-success.png) and [06 · simulator](evidence/deployment/06-xendit-ewallet-test-screen.png) | PHP 90.00 GCash checkout and success receipt. Capture 06 shows Xendit's eWallet test payment screen. |
| [07 · notification test](evidence/deployment/07-unmatched-webhook-sample-409.png) and [08 · callback configuration](evidence/deployment/08-webhook-configuration.png) | 07 shows an unmatched sample with HTTP 409. 08 lists configured callback destinations. The HTTP 204, matching replay and cancellation outcomes come from Joseph's manual verification. |
| [09 · paid queue entry](evidence/deployment/09-order-37-paid-and-queued.png) and [10 · staff queue](evidence/deployment/10-staff-queue-controls.png) | Order 37 is paid and Queued at PHP 90.00. The staff view shows example jobs at three stages. |
| [11 · redacted claim display](evidence/deployment/11-order-37-claim-display-redacted.png) and [12 · sales export](evidence/deployment/12-seeded-sales-export.png) | 11 shows the claim screen for order 37 with the code and QR redacted. 12 shows seeded sales rows. Joseph verified completed collection and the single provider sale separately. |

### Instructor submission checks

- **VERIFIED in the repository.** The [16-section README](../README.md) maps syllabus topics, REST operations, installation, ERD, AI assistance and each member's work to sources. The architecture and ten-criterion comparison pages are available. [Application output](test-results.txt) records 83/83 passes and [isolated comparison output](../ai-slop/pricing-results.txt) records 8/8. The [Postman collection](postman/PrintByte.postman_collection.json) contains 40 prepared requests. [Manual screenshots](postman/screenshots/) cover representative health, authentication, pricing and order CRUD checks.
- **Human submission checks.** Confirm the live URL in GitHub About and sign-up Remarks, verify the presentation slot, capture the required full-test screenshot, confirm live seed counts and resolve the nine-rate reference-table interpretation with the instructor. Historical comparison screenshots used matching viewport settings but have different image dimensions. Confirm that evidence meets the screenshot requirement.
- **Defense preparation awaiting evidence.** Verify a clean clone, start/dev/test and the demonstration on the presentation PC. Prepare slides with member names and the AI comparison, warm the host and run two timed rehearsals for a 10–15 minute presentation and 5–10 minute Q&A. Each member should demonstrate their contribution and explain the whole workflow unaided. Instructor acceptance remains outstanding. [Requirements](SYSTEM_REQUIREMENTS.md) · [Checklist](ACCEPTANCE_CHECKLIST.md)
- **NOT VERIFIED.** Durable persistence on ephemeral Render Free storage, a provider-declined payment, natural expiration on the deployed app and independent physical printing. An earlier isolated sandbox expiration is recorded below. PDF structural checks cannot guarantee malware-free files. Formal accessibility compliance and comparative performance have not been measured.

## Historical batch records

# R01 PDF submission — 2026-12-10

**Verified locally on `feature/print-workflow-revision`.** Customers can submit one PDF per order (5,000,000 bytes), retain or replace it on an eligible edit, and access their own document. The worker enforces a 100,000,000-byte retained-content quota. Schema v2 adds one private document table. Recognized v1 databases migrate without backfilling PDFs or overwriting history. Fresh active samples include fictional PDFs. Order cancellation, deletion and confirmed collection remove the bytes; cancelling checkout retains them.

The disposable-database test run passed all 72 tests with zero failures or skips. The student UI acceptance script passed; npm audit reported zero vulnerabilities. Cases include protected PDF access, the exact file-size limit, replacement rollback, quota, payment locks, retention and repeat startup after migration. Manual browser acceptance for R01 and deployed persistence remain pending. Render Free local SQLite storage is ephemeral. See [database migration](DATABASE_SCHEMA.md) and [order API contract](API_CONTRACTS.md).

# Batch 05 local integration review — 2026-12-07

**VERIFIED manually by Joseph.** The homepage, customer registration/login and order lifecycle worked locally. Staff verified all four queue filters and queued → printing → ready. The customer retrieved a code and an actual QR image. Invalid claims were rejected, a valid claim completed the job, and later code retrieval was denied. Owner staff creation/deactivation, daily sales and CSV download worked. Changing the A4 B&W rate from 200 to 300 centavos moved the reference quote from PHP 90.00 to PHP 110.00; restoring it returned PHP 90.00. Customer access to staff/owner APIs was denied and logout terminated the session.

Joseph’s dropdown and navigation corrections are preserved on `integration/batch05`. Actual integrated Xendit payment and replay, deployed HTTPS/session behavior, and peer review remain pending. [Batch 05 report](handoffs/reports/BATCH_05.md)

# Batch 03 status update — 2026-12-06

**VERIFIED manually by Joseph, provider sandbox only.** The replacement development key authenticated, PH one-time GCash was active, and a PHP 90.00 hosted payment was fully captured. Independent session/payment retrievals confirmed COMPLETED/SUCCEEDED. A separate unpaid session was successfully cancelled. An authenticated Render completion notification arrived 567 ms after capture; its sanitized log supports timing correlation only.

**R07 remains open.** Natural expiration, authenticated expiration notification, and trusted Business ID matching were verified on December 6, 2026. Essential payment corrections were implemented, and 32 of 32 automated tests passed. Actual declined payment, effective account limits, Batch 02 integration, application settlement, and integrated duplicate delivery testing remain pending. Provider sandbox tests did not create PrintByte orders or sales records.

# Status snapshot — 2026-12-05 (before package installation)
Evidence from user's terminal output, not a live repository inspection. Re-check on every new batch. Main synchronized b747ef7 (Merge PR #1), parents 1a64110 server and 99a10b5 config, 52fe960 initial. Local working tree clean. `feature/project-setup` pushed. PR review not independently evidenced. Node v24.20.0, npm 11.19.0, git 2.55.0.windows.5 per earlier output; engine 24.x. Dependencies bcryptjs 3.0.3, express-session 1.19.0, express 5.3.0, helmet 8.3.0. Built-in SQLite in-memory SELECT 1 returned result 1; removed sqlite3/sqlite, npm audit reported zero vulnerabilities at time of run, no unreviewed scripts. `npm start` launched app and logged GET /api/health; browser JSON/HTTP status not independently captured. `npm test` ran ZERO tests; not evidence of test coverage. `.env` ignored, new random secret verified true; do not disclose value. .env.example exists. src/app.js and server.js merged, health/logger/security middleware/fallback JSON per prior implementation; inspect actual code. Empty folders created locally may not exist in fresh clones (Git does not track empty dirs).

| Work | State |
|---|---|
| Requirements / project setup | core completed from conversation evidence |
| Master instruction files | proposed; not committed by this package |
| Groupmate collaborator acceptance / real review PR #1 | unverified |
| Groupmate clone/start | unverified |
| Actual schedule | workbook snapshot Waiting for draw; target Dec 9 |
| AI baseline / DB schema / seed | not implemented |
| Auth / pricing / orders / payments | not implemented |
| Queue / QR / reports / full UI | not implemented |
| Automated business and integration tests | not implemented |
| Xendit test access / Render access | unverified |
| Architecture / README / deploy / defense | pending |

Record after each merge: date, branch/commit/PR, actual author contributions, tested commands/results, evidence paths, R IDs, remaining blockers, next dependency. Keep no secrets, no invented evidence.
