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
