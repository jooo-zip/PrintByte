# 1. PrintByte — Print Shop Job Order and Pricing System

[Live PrintByte application](https://printbyte.onrender.com/) · [GitHub repository](https://github.com/jooo-zip/PrintByte) ELEC 3 · Group 9 · Case Study 14 · IV-BSIT B. PrintByte manages a print job from a customer’s PDF and price estimate through paid printing and one-time collection.

## 2. Problem, objectives and users

A campus print shop needs to agree on which pages to print, calculate a consistent price and hand the finished job to the right customer. Customers upload and track their own jobs. Staff see the paid queue in payment order and verify collection. Owners also maintain staff accounts and rates and reconcile daily sales.

## 3. Features and screenshots

- **Order and price.** Declare the PDF’s page count, choose all pages or ranges, and select paper, color, copies and binding. The server rejects overlaps and counts selected pages per copy. At seeded A4 black-and-white rates, two soft-bound copies of pages 1–3, 5 and 8–10 cost **₱78.00**: seven pages × ₱2 plus ₱25 binding, twice.
- **Protected printing.** Eligible unpaid orders can be edited, retaining or replacing the PDF. Pending and paid jobs lock edits. Staff open an eligible paid PDF in a new tab, set the requested range in the browser print dialog, inspect output and advance the job manually.
- **Collection and management.** A camera guide helps staff position the QR code. A scan or typed code fills the Ready job’s claim field for explicit confirmation. Owners edit peso rates and manage staff.
- **Daily Sales Report.** Select a Manila date and choose **View Sales**. The dashboard shows paid transactions, totals and separate subtotals for seeded and Xendit Test Mode payments. Choose **Download Excel** for a formatted workbook with formulas. CSV remains available through the owner-only sales API.

![PrintByte homepage on desktop during Batch 07](docs/evidence/batch07-home-desktop.png)

Historical Batch 07 interface captures. [Phone view](docs/evidence/batch07-home-mobile.png) · [Screen checks and limitations](docs/handoffs/reports/BATCH_07_UI_REFINEMENT.md)

## 4. Technology stack

Node.js 24.x, ES modules, Express 5 and built-in `node:sqlite`. A worker thread owns the SQLite connection. The browser uses HTML, CSS and vanilla JavaScript. bcryptjs hashes passwords, express-session manages sessions, Helmet supplies HTTP headers, Multer parses multipart uploads, and locally served ZXing provides fallback QR decoding. Tests use Node’s test runner and strict assertions. [Package scripts](package.json) · [Locked dependencies](package-lock.json)

## 5. Architecture and workflows

One origin serves the pages and REST API. The browser sends a session cookie. Express identifies the active account, checks mutation origin and permissions, and calls worker operations using parameterized SQL. The backend handles provider traffic. Open `/architecture` on the running app for the expandable component diagram, status legend and two workflows. [Standalone architecture page](docs/architecture.html)

```mermaid
flowchart TD
    A["1. Customer selects pages and uploads PDF"] --> B["Worker validates ranges and snapshots price"]
    B --> C["Reserve attempt and open Xendit hosted test checkout"]
    C --> D["Authenticate callback and retrieve provider evidence"]
    D --> E["Matching capture: atomically mark paid and enqueue"]
    E --> F["2. Staff opens protected PDF and marks Printing"]
    F --> G["Verify output and mark Ready"]
    G --> H["Customer presents QR or code; staff confirms claim"]
    H --> I["Consume once, complete order and remove PDF"]
```

## 6. Node.js and JavaScript syllabus map

| Topic | Source and defense example |
|---|---|
| Variables, types and operators | `src/services/pricing.js` → `price`: numeric centavos, arithmetic and a safe-integer check before returning the total. |
| Conditions and loops | `public/page-selection.js` → `selectPages`: branch on all/custom, walk ranges, reject duplicates with a Set. |
| Arrays, objects, strings and their methods | `src/services/pricing.js` → `validateSpecs` checks field arrays with `every` and `Object.hasOwn`. The range parser uses `split`, `trim` and `join`. |
| Functions, parameters, returns and arrows | `src/operations/export.js` → `cell` returns escaped CSV cells. `salesCsv` maps payment rows to lines. |
| Callbacks and Node callback APIs | `src/operations/export.js` wraps callback-based `node:fs.readFile` with `promisify` to read the sales CSV header. |
| Promises and chaining | `public/owner-pricing.js` → `savePesoRate` validates, submits, handles rejection and restores controls through `.then().catch().finally()`. |
| Async/await and error handling | `src/routes/order-upload.js` → `saveUpload` awaits multipart parsing and the worker write. Its `finally` releases the upload slot even after rejection. |
| Synchronous, asynchronous, blocking and nonblocking execution | `src/db/worker.js` runs synchronous SQLite statements on its worker thread. `src/db/database.js` → `openDatabase` correlates requests and resolves or rejects the caller’s Promise. |
| ES modules and CommonJS awareness | `package.json` declares `"type":"module"`. `src/server.js` uses `import` and named exports. CommonJS uses `require` and `module.exports`; application modules use ESM. |
| npm, packages and built-ins | `package.json` defines scripts; `package-lock.json` pins the dependency tree. `src/db/database.js` uses `node:path`, async filesystem calls and `node:worker_threads`. |
| HTTP, REST and CRUD | `src/routes/orders.js` → `ordersRouter` exposes POST, GET, PUT and DELETE for eligible orders. `src/db/order-operations.js` applies ownership and state rules. |
| Express middleware | `src/app.js` → `createApp` installs Helmet, JSON parsing, static serving and error handling. `src/middleware/auth.js` supplies `sameOrigin`, `requireUser` and `allowRoles`. |
| Automated testing | `test/integration.test.js` uses an in-memory DB, HTTP requests, real app sessions and mocked providers through collection and sales. |
| Git and GitHub collaboration | Git history records feature branches, integration and merge commits for PRs #1–7. ziinigang and danieclarence approved [PR #8](https://github.com/jooo-zip/PrintByte/pull/8). Its nine commits merged into main at `10f7f85`. [Integration handoff](docs/handoffs/reports/BATCH_05.md) |

## 7. REST API

All paths below start with `/api`. Use the session cookie jar and an `Origin` matching `APP_URL` for browser mutations. The webhook uses separate provider authentication. **Visible order** means the owning customer, staff for paid orders, or the owner. PDF, queue and claim routes impose the narrower checks shown below. Responses are JSON unless specified.

Example **spec**: `{"paperSize":"a4","colorMode":"bw","bindingType":"soft","totalPages":10,"pageMode":"custom","pageRange":"1-3,5,8-10","copies":2}`. For all pages set `pageMode` to `all` and omit `pageRange`. A multipart order uses these as individual text fields. Attach one local PDF as the file part `document`.

| Method and path | Who | Purpose / request example | Expected success |
|---|---|---|---|
| GET /health | Public | Check process liveness | 200 JSON |
| POST /auth/register | Public | Create customer with name, email, password | 201 sanitized account |
| POST /auth/login | Public | Sign in with email, password | 200 account and session cookie |
| GET /auth/me | Signed in | Read active identity | 200 account |
| POST /auth/logout | Signed in | End session, empty body | 204 |
| GET /pricing | Signed in | List active rates | 200 array |
| POST /pricing/quote | Customer | Price the JSON spec | 200, e.g. `totalCentavos: 7800` |
| PUT /pricing/:id | Owner | Save rate, e.g. `{"amountCentavos":250}` | 200 updated rate |
| GET /orders | Signed in | List orders within visibility scope | 200 array |
| POST /orders | Customer | Create with multipart spec and PDF | 201 order |
| GET /orders/:id | Visible order | Inspect specs, snapshot and payment status | 200 order |
| PUT /orders/:id | Owning customer | Edit eligible unpaid order with multipart spec; optionally replace PDF | 200 order |
| DELETE /orders/:id | Owning customer | Delete eligible order with no attempts | 204 |
| POST /orders/:id/cancel | Owning customer | Cancel eligible unpaid order, empty body | 200 cancelled order |
| GET /orders/:id/document | Owning customer or eligible staff/owner | Read retained PDF; operators require paid queued, printing or ready job | 200 inline PDF, private/no-store |
| GET /orders/:id/payments | Visible order | Read payment attempts; staff receive a limited summary | 200 array |
| POST /orders/:id/payments | Owning customer | Start/resume Test Mode checkout, empty body | 201 new or 200 resumed, hosted URL and attempt reference |
| POST /orders/:id/payments/cancel | Owning customer | Cancel active unpaid checkout with `attemptRef` | 200 confirmed cancellation |
| POST /payments/webhook | Authenticated provider | Completion/expiry event with merchant, session and attempt references plus callback-token header | 204 after verification |
| GET /queue | Staff/owner | List active paid jobs in FIFO order | 200 array |
| PATCH /orders/:id/status | Staff/owner | Advance one stage with `{"status":"printing"}` or `{"status":"ready"}` | 200 id and stage |
| GET /orders/:id/claim | Owning customer | Obtain unused code for paid Ready job | 200 code |
| GET /orders/:id/qr | Owning customer | Retrieve QR for same live claim | 200 PNG |
| POST /orders/:id/claim | Staff/owner | Submit customer-presented `code` | 200 completed order status |
| GET /users?role=staff | Owner | List staff accounts | 200 array |
| POST /users | Owner | Create staff with name, email, password | 201 sanitized account |
| PATCH /users/:id | Owner | Deactivate staff with `{"active":false}` | 200 account |
| GET /reports/sales?date=YYYY-MM-DD | Owner | Manila-day totals and payment provenance | 200 report |
| GET /reports/sales.csv?date=YYYY-MM-DD | Owner | Download that day’s payment rows | 200 CSV |
| GET /reports/sales.xlsx?date=YYYY-MM-DD | Owner | Download that day’s formatted Excel report | 200 XLSX |

Common failures include 400 invalid input, 401 missing session, 403 forbidden role/origin, 404 hidden or missing record, 409 state conflict, 413 oversized PDF and 503 unavailable service. The 40 Postman examples cover 29 distinct method/path pairs. The committed manual evidence is representative, not a run of every example. [API contracts](docs/API_CONTRACTS.md) · [Importable collection](docs/postman/PrintByte.postman_collection.json) · [Manual screenshots](docs/postman/screenshots/)

## 8. External integrations and security

**Xendit Test Mode.** The backend reserves one attempt against the stored PHP price, then creates or resumes a hosted GCash Payment Session. The callback checks a single token, trusted business ID, references, currency and amount. It independently retrieves session/payment status and validates captures before transactional settlement. Matching replay is idempotent. The browser redirect is informational. Missing test configuration disables checkout. Local integrated verification uses mocked providers; earlier isolated sandbox observations are recorded separately. On December 11, the deployed service settled order 37 for PHP 90.00 through hosted GCash in Xendit Test Mode. Joseph confirmed matching replay and unfinished checkout cancellation. No real money moved. [Adapter](src/services/xendit.js) · [Payment checks](src/services/payments.js) · [Sandbox evidence](docs/handoffs/reports/BATCH_03.md)

**QR and camera.** The backend sends only an opaque claim code to goQR. It bounds response size and timeout, caches up to 16 successful images for 60 seconds, rechecks the live claim and evicts after collection. A text code remains available on failure. Scanning on localhost or HTTPS requires camera permission. The browser prefers native QR detection and can load ZXing locally. Frames stay in the browser. Scanning fills one input; explicit confirmation consumes the claim. [goQR integration](src/operations/qr.js) · [Browser scanner](public/claim-scanner.js)

**Sessions and files.** Login rotates the session ID. SQLite stores sessions, passwords use bcrypt, and the HTTP-only cookie uses SameSite=Lax and Secure in production. Active roles, order ownership and payment state are checked server-side. PDF admission checks filename, MIME type, PDF signature and end marker, with a 5,000,000-byte file limit and 100,000,000-byte retained quota. These checks do not scan for malware or count pages. Paid/pending orders lock replacement. Collection, order cancellation and deletion release document storage. Cancelling checkout retains the PDF.

## 9. Local installation and execution

Use Node 24.x and npm. In PowerShell, from the repository root:

```powershell
npm.cmd ci
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Set the private configuration described below, including a fresh DB path for a disposable demo. Then run `npm.cmd start` and open the configured origin (example: `http://localhost:3000`). Startup migrates recognized schemas or initializes and seeds an empty DB. The existing prestart script runs `npm install`. For watch mode use `npm.cmd run dev`; for explicit idempotent initialization use `npm.cmd run seed`. The Postman collection defaults to port 3100: change its local `baseUrl` to match your running origin.

## 10. Environment variables

Use the tracked template for names and public placeholders. Keep private values in the local environment or hosting settings. [Configuration example](.env.example)

| Name | Use |
|---|---|
| NODE_ENV | Development locally; production enables secure-cookie settings. |
| PORT | Listener port; fallback 3000. |
| APP_URL | Exact browser origin, including port locally and HTTPS on the host. |
| DB_PATH | SQLite file location; default under `data/`. |
| SESSION_SECRET | Independent random signing secret, at least 32 bytes. |
| DEMO_CUSTOMER_PASSWORD | Private password for newly seeded customers. |
| DEMO_STAFF_PASSWORD | Separate private password for newly seeded staff. |
| DEMO_OWNER_PASSWORD | Separate private password for newly seeded owners. |
| XENDIT_SECRET_KEY | Development key for Test Mode only. |
| XENDIT_BUSINESS_ID | Trusted test merchant identifier. |
| XENDIT_WEBHOOK_TOKEN | Private callback verification token. |
| XENDIT_GCASH_MIN_CENTAVOS | Confirmed test account minimum, positive safe integer. |
| XENDIT_GCASH_MAX_CENTAVOS | Confirmed maximum, at least the minimum. Both limits are needed to enable checkout. |
| QR_API_URL | Allowlisted goQR image endpoint; the code supplies its default. |
| QR_API_TIMEOUT_MS | 1–30,000 ms; template 5,000, code fallback 3,000. |
| APP_TIMEZONE | Request-log timezone, default Asia/Manila. Sales always use Manila day boundaries. |

The server also checks the host-provided `RENDER` marker before trusting one proxy hop in production. Fresh seed passwords must be distinct, at least 12 characters, at most 72 UTF-8 bytes and pass placeholder/strength checks.

## 11. Database, ERD and demonstration accounts

Schema v3 has seven STRICT tables. Fresh seed counts are **60 users** (20 per role), **9 rates**, **36 orders**, **30 seeded payment attempts**, **30 PDF documents**, **0 custom selections** and **0 sessions**. Each order stores rates and total at save time. The migration treats historical orders as all pages using their recorded counts. It preserves historical prices, payments and existing PDFs. [ERD, keys, constraints and migration rules](docs/DATABASE_SCHEMA.md#entity-relationships)

Fictional demo logins are `customer01@example.invalid`, `staff01@example.invalid` and `owner01@example.invalid`, using their role’s privately configured seed password. Each role has accounts numbered 01–20. Reopening a populated database preserves its existing password hashes.

## 12. Automated and manual testing evidence

| Scope | Command or evidence | Recorded result |
|---|---|---|
| Application, pre-R09 | `npm test` | 83/83 passed, zero skipped. Includes custom-page upload through mocked settlement, collection, history and sales. |
| Isolated comparison | `node --test ai-slop/compare-pricing.mjs` | 8/8 passed: four original browser cases and four improved-system cases. |
| Student UI / dependency audit | `node scripts/check-auth-ui.mjs`, `npm audit` | Student checks passed; zero vulnerabilities reported in the recorded R05 audit. This is a dated dependency result. |
| Manual API checks | Postman screenshots | Health, authentication, pricing and order CRUD. 40 requests prepared. Manual Postman evidence covers representative requests. |

[Application output](docs/test-results.txt) · [Comparison output](ai-slop/pricing-results.txt) · [Manual evidence](docs/postman/screenshots/) · [Acceptance checklist](docs/ACCEPTANCE_CHECKLIST.md)

## 13. Deployment instructions and limitations

**Deployed December 11, 2026.** Render Free Web Service, Singapore, runs commit `10f7f85` on Node.js 24.20.0. Build with `npm ci` and start with `APP_URL="$RENDER_EXTERNAL_URL" npm start`. Auto-deploy is disabled. Render checks `/api/health`. Initial startup seeded the demonstration records. [Health](https://printbyte.onrender.com/api/health) · [Architecture](https://printbyte.onrender.com/architecture) · [AI comparison](https://printbyte.onrender.com/comparison.html)

Joseph verified all three roles on HTTPS. Staff opened the paid PDF and moved order 37 through Printing and Ready. The customer retrieved the QR, staff scanned and confirmed collection, and subsequent claim and PDF access were denied. Owner sales counted PHP 90.00 once. [Deployment evidence and submission checklist](docs/PROJECT_STATUS.md)

Free Render web services use ephemeral local storage. A restart, spin-down or redeploy can discard SQLite records, sessions and PDFs. Initialization seeds a newly empty database; it cannot reconstruct lost orders. Use disposable fictional data for that configuration. [Render free-service limitations](https://render.com/docs/free) · [Deployment handoff](docs/handoffs/BATCH_06_DEPLOYMENT.md)

## 14. AI Slop before-and-after comparison

The preserved single-prompt calculator produces a USD estimate and printable slip. PrintByte adds authenticated PDF jobs, PHP pricing, payment reconciliation, a paid queue and one-time collection. At each version’s own rates, ten A4 monochrome pages × two copies cost USD 2 unbound in the baseline and PHP 40 unbound in PrintByte. The baseline spiral-bound example costs USD 6; PrintByte’s soft-bound example costs PHP 90. The comparison records all ten instructor criteria and the original manual results. Historical Batch 07 screenshots use matching viewport settings; the before PNGs include browser chrome and have different image dimensions. Open `/comparison.html` from the homepage footer. [Prompt, before/after screenshots and comparison table](ai-slop/README.md) · [Comparison page](public/comparison.html)

| Instructor criterion | Original calculator | Improved application |
|---|---|---|
| Code structure | One page and browser script | Role pages, API routers and SQLite worker |
| Readability | Named rate tables and update function | Separate pricing, order and payment rules |
| Validation | Browser number constraints | Server-side quantity, range and ownership checks |
| Error handling | Invalid input disables review | API errors, QR text fallback and recoverable edits |
| Security | Standalone form | Protected routes, sessions and document access |
| Accessibility | Labels, focus and live estimate | Labels, skip links and status messages; formal audit pending |
| Responsiveness | Historical phone checks | Documented desktop, tablet and phone checks |
| Performance | In-browser calculation | Worker-backed lookup; no comparative benchmark |
| Tests | Four isolated automated cases and historical manual results | Four comparison cases and the separate 83-test application suite |
| Documentation | Form instructions and USD estimate | API contract, ERD, workflows and evidence |

## 15. AI assistance disclosure

The original calculator is preserved as the unreviewed AI baseline. Project records also disclose AI-assisted reference code, implementation and test guidance, and documentation work. This README and the architecture/ERD revisions were AI-assisted. Group members should verify attribution and explain their own work during defense. [Baseline record](ai-slop/README.md) · [Danica’s disclosure](docs/08_COMPLETION_REPORT.md)

## 16. Group members and documented contributions

| Member | Evidence in this repository |
|---|---|
| Zheena Collene Velarde Molano | Batch 02 authentication and customer account interface, including the SQLite session store. Commit `353cdbd` (Git author `zinigang`). |
| Joseph Ramos Molina Jr. | Database foundation, order/payment integration, browser printing, page selection, QR scanner integration, pricing revisions and testing evidence. Examples include `cb80a05`, `87c4f40`, `3617234`, `97e272e` and `d04dffa`. |
| Danica Aballe Cabuay | Integrated the operations reference and worker tests, implemented FIFO-preserving queue filtering and claim-format validation, and documented her tests. Commits `3e51628`, `edab9aa`, `6314dbc` and `e2b0e64`. |

Peer review and deployed acceptance are recorded. Presentation-PC checks and timed rehearsals still need evidence. Instructor confirmation is still needed on applying the per-table record target to the nine pricing reference rows. [Integration handoff](docs/handoffs/reports/BATCH_05.md) · [Member report](docs/08_COMPLETION_REPORT.md)
