# Batch 01B completion report

**VERIFIED locally, 2026-12-06.** PrintByte CS-14, Group 9 IV-BSIT B. Starting branch `feature/database-foundation`, clean at `c25a367fd3a6c69200962aa99a6f594e11e544ec`. The feature is implemented in the working tree. Joseph is the assigned developer. Codex generated the changes and ran the checks under Joseph's authorization. Individual human implementation, review, commit and merge are not evidenced by this report.

## Delivered files and contracts

| Files | Purpose |
|---|---|
| Modified `.env.example`, `AGENTS.md` | Approved role password names, placeholder configuration and seed-only scope. |
| Created `src/db/schema.sql` | SQLite v1 schema. Five STRICT tables, foreign keys, uniqueness, money and state constraints, indexes and history-preserving triggers. |
| Created `src/db/worker.js` | Owns the runtime connection. Checks schema compatibility, initializes atomically and queries counts. |
| Created `src/db/database.js` | Loads environment settings, creates the worker, matches responses to promises, propagates failure and drains the queue on close. |
| Created `src/db/seed.js` | Fictional users, nine rates and simulated orders/attempts. CLI entry for npm run seed. |
| Modified `src/server.js`, `src/app.js` | Initialize before listening, close the worker with the server, log method/route label/status and sanitized errors. |
| Created `test/database.test.js`, `test/seed.test.js`, `test/app.test.js` | Database and worker boundaries, transaction and seed integrity, existing HTTP behavior. |
| Modified `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md` | Implemented schema and worker interfaces, approved permissions, proposed feature operations and example JSON fixtures. |
| Created `docs/handoffs/reports/BATCH_01B.md` | Local evidence and member handoff. The coordinator reconciles PROJECT_STATUS.md after merge. |

**VERIFIED implementation.** A user owns many orders and an order owns many payment attempts. Nine pricing rows supply order snapshots. Sessions may reference a user and start empty. Only the database worker runs synchronous SQLite during normal server operation. The existing home and health handlers continue to work without requesting data. See the [field and index contract](../../DATABASE_SCHEMA.md) and [actual SQL](../../../src/db/schema.sql).

**Request flow.** `startServer()` loads environment, imports the app, opens a worker and awaits `initializeDatabase(db)` before listening. Initialization takes a write lock, inspects schema and data, seeds a fresh DB in one transaction, and returns actual counts. Errors roll back. `db.execute("counts")` asks the worker for observed totals. `db.close()` queues close after existing work and waits for exit. Timeout or worker failure rejects waiting callers. A timeout requires checking persistent state before another mutation.

**VERIFIED final credential correction.** Fresh seeds read DEMO_CUSTOMER_PASSWORD, DEMO_STAFF_PASSWORD and DEMO_OWNER_PASSWORD. Each fictional account gets its own bcrypt salt at cost 10. SESSION_SECRET is dedicated to session security. A recognized populated database skips credential validation and seeding. Pre-correction accounts retain their original stored hashes and existing logins. [Local and Render configuration, designated panel emails and private handoff](../../DATABASE_SCHEMA.md#configure-fictional-demo-logins)

The final correction touched `.env.example`, `AGENTS.md`, `src/db/seed.js`, `src/db/worker.js`, all three existing test files, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`, and this report. The schema, database wrapper, routes, and server startup code received no correction edits.

## Counts and local test evidence

| Fresh disposable DB | Observed |
|---|---:|
| Customers / staff / owners | 20 / 20 / 20 |
| Paper and binding reference rates | 6 + 3 |
| Job orders | 36 |
| Payment attempts | 30, all source=seed |
| Simulated paid / terminal unsuccessful attempts | 24 / 6 |
| Orders with zero attempts | 6 |
| Sessions / provider-originated attempts | 0 / 0 |

The 9000-centavo A4 example was read from the seeded DB. Tests verified all 60 account hashes against the configured role credentials, checked 60 distinct salts and bcrypt cost 10, checked each joined order and payment, queried foreign-key violations, and checked all nine exact rates. The CLI run with valid credentials reported inserted. Reopening without credentials reported skipped with identical counts and identical database file bytes. Tests also preserved edited rows and a previously assigned password hash.

| Actual command or check | Result |
|---|---|
| `node -v`, `npm.cmd -v`, `npm.cmd --offline --logs-max=0 ls --depth=0` | Exit 0. Node v24.20.0, npm 11.19.0, Express 5.3.0, bcryptjs 3.0.3, express-session 1.19.0, Helmet 8.3.0. |
| `node --check <file>` for every JS file under src and test | Eight files passed, exit 0. |
| `node --test test/seed.test.js` on corrected source | Exit 0. All 5 focused seed tests passed, including rejected credentials, fresh seeds across session-key rotation, and reuse of populated databases. |
| `npm.cmd test` on corrected source | Exit 0. 14 tests, 14 passed, 0 failed, 0 skipped, 0 cancelled. Duration 41,010.316 ms. Includes the Express loopback test. |
| `npm run seed` in a disposable copy with an isolated DB_PATH | Missing fresh credentials gave the expected exit 1 and named the missing key. With three generated role passwords and no session secret, insertion exited 0. With all three removed, the populated database skipped seeding, exit 0. |
| `npm start` and `npm run dev` via npm CLI in a disposable copy | Earlier 01B smoke, before the credential correction. Each served GET /api/health with HTTP 200. Start executed the mandated prestart install offline in the copy and reported inserted. Dev reported skipped. The smoke harness stopped the disposable processes and exited 0. |
| `npm.cmd audit --json --fetch-retries=0 --logs-max=0` on correction | Exit 0. Registry audit reported zero known vulnerabilities. |
| `git diff --check HEAD`, review of changed paths and index | Tracked diff passed. New files were also checked separately. No staging, commits, branch changes or deployment. |

The tests include lower/upper bounds, invalid enums, incomplete nullable keys, foreign keys, SQL-bound literal text, amount mismatches, retained terminal history and competing pending/paid attempts. A SQLite authorizer deliberately rejects a late seed insertion in an isolated test and confirms rollback removed earlier schema and data. Two workers racing against one temporary file produce one insert and one skip. A deliberately held write lock exercises request timeout and rejection of all outstanding work. Tests check incomplete data and unknown schemas remain intact. The HTTP test covers 200/400/404 JSON, Helmet, environment load ordering, safe request/error logs, and repeatable shutdown. These are foundation tests. Business authorization, provider confirmation and browser workflows require separate evidence in future batches.

## Repeat the checks on Windows

Use a fresh PowerShell 7 terminal in the repository root with Node 24 and installed dependencies.

```powershell
node --version
npm.cmd --version
npm.cmd ls --depth=0
foreach ($file in (rg --files src test -g '*.js')) {
    node --check $file
    if ($LASTEXITCODE -ne 0) { throw "Syntax check failed for $file" }
}
node --test test/database.test.js test/seed.test.js test/app.test.js
npm.cmd test
npm.cmd audit --json --fetch-retries=0 --logs-max=0
git diff --check HEAD
git status --short --branch --untracked-files=all
```

For CLI verification, use a new directory unique to this terminal. These environment settings expire when the terminal closes.

```powershell
$batch01bDir = Join-Path ([IO.Path]::GetTempPath()) ('printbyte-01b-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $batch01bDir | Out-Null
$env:DB_PATH = Join-Path $batch01bDir 'verify.sqlite'
foreach ($role in 'CUSTOMER','STAFF','OWNER') {
    $value = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
    [Environment]::SetEnvironmentVariable("DEMO_${role}_PASSWORD", $value, 'Process')
}
npm.cmd run seed
npm.cmd run seed
```

For a disposable startup check in that terminal, copy only application source, dependencies and package metadata. Use an available port.

```powershell
Copy-Item -LiteralPath src,node_modules,package.json,package-lock.json -Destination $batch01bDir -Recurse
Set-Location -LiteralPath $batch01bDir
Set-Content -LiteralPath .env -Value 'PORT=32179'
$env:PORT = '32179'
$env:npm_config_offline = 'true'
$env:npm_config_audit = 'false'
npm.cmd start
```

In a second terminal run `Invoke-RestMethod 'http://127.0.0.1:32179/api/health'`. Stop the server with Ctrl+C, run `npm.cmd run dev` in the first terminal, and repeat the health request. Both should return healthy. This manual example reuses the seeded temporary database. The recorded startup smoke used a fresh DB and automatically selected ports. A DEMO_CREDENTIALS error identifies the role setting that needs attention during fresh initialization. Production startup also requires the separate private session secret. PARTIAL_DATA or INCOMPATIBLE_SCHEMA calls for inspection of the selected DB_PATH and an appropriate migration or recovery decision. Never delete a project DB to make these commands pass.

## Suggested human commit groups

Run only after Joseph reviews the corresponding diff and tests. These commands are suggestions and have not been executed.

```powershell
git add -- .env.example src/db/schema.sql src/db/worker.js src/db/database.js src/db/seed.js test/database.test.js test/seed.test.js
```

Suggested purpose: implement and test the SQLite worker, constraints and repeatable seed.

```powershell
git add -- src/server.js src/app.js test/app.test.js
```

Suggested purpose: initialize before serving and verify safe logging and shutdown.

```powershell
git add -- AGENTS.md docs/DATABASE_SCHEMA.md docs/API_CONTRACTS.md docs/handoffs/reports/BATCH_01B.md
```

Suggested purpose: record the verified foundation and downstream contracts. Inspect each staged group before making its commit under the actual contributor's account.

## Defense questions

| Question | Answer |
|---|---|
| Why put SQLite in a worker? | DatabaseSync blocks its calling thread. One worker keeps that work off the Express event loop. A message ID matches each reply to the waiting caller. |
| What happens if seed fails after some inserts? | Schema creation, sample writes and schema version share one transaction. The rollback test forces a late write failure and observes zero surviving schema objects. |
| Why have two price uniqueness indexes? | Paper and binding rows use different identifying fields. Each index covers only its own kind. Explicit shape checks prevent missing fields from slipping through SQLite's treatment of NULL. |
| How does an order retain the quoted price? | It stores both unit rates and its computed total as integer centavos. The schema checks the formula. An edit must explicitly save a new eligible snapshot. |
| Can a payment timeout release an order for another checkout? | The contract keeps the original attempt pending until reconciled. The index counts pending and paid together. Verified Batch 03 logic must establish the outcome. |
| Did the team collect 24 Xendit payments? | The 24 paid samples are fictional seed rows. There are zero provider rows and no Xendit integration in this batch. |
| Why is the sessions table empty? | Session persistence has a defined schema. Batch 02 will create sessions on actual login and enforce expiry, active accounts and server-side roles. |

## Readiness and handoff

**VERIFIED:** The local foundation is ready for Joseph's review and a real peer PR. **BLOCKED for the normal Batch 02 handoff:** a human-reviewed merge and its resulting main commit are still needed. Share that actual hash with both members. After merge, Joseph updates PROJECT_STATUS.md with the verified run and the actual review/merge record.

**Zheena, Batch 02.** In a clone at that main commit, configure the three private role passwords and separate session secret, run the disposable seed check and full tests, then follow the users/sessions fields and auth fixtures. Build and test actual registration, normalized emails, login/logout, expiry, disabled-account rejection, customer-only public registration and role navigation on her branch. Use app.locals.db through named operations. Joseph supplies the runnable reference and step-by-step guide against the real merge. Zheena implements, explains and tests her own changes.

**Danica, Batch 04.** Use the same schema and fictitious data to draft tests for paid FIFO ordering, Manila midnight, claim visibility and code reuse. Operations implementation also depends on Batch 03's merged order/payment state contract. Only the owning customer displays a ready code/QR. Staff and owners verify a presented code and only the atomic claim operation completes the order. Separate simulated and provider sales in reports. Joseph supplies the compatible reference and guide; Danica owns her actual implementation and test evidence. Neither member requires Codex access.

**BLOCKED / NOT TESTED:** Instructor interpretation of nine reference rows remains pending. Batch 01A provenance, screenshots and comparison results remain open. This batch did not alter the baseline. Live DB counts, hosting persistence, account/session enforcement, Xendit, goQR, daily reports and deployed smoke checks are unverified. No screenshot, human contribution, provider confirmation or PR approval is claimed.
