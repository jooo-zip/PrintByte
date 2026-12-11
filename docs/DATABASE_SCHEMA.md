# PrintByte database contract, version 3

The five original table definitions are frozen in [schema.sql](../src/db/schema.sql). R01 adds [order-documents.sql](../src/db/order-documents.sql). SQL uses snake_case, integer centavos and UTC timestamps with milliseconds. Foreign keys are enabled on the worker connection. All seven tables are STRICT. Version 3 adds [order-page-selections.sql](../src/db/order-page-selections.sql). Batch evidence and repeatable checks are in the [foundation report](handoffs/reports/BATCH_01B.md).

## Entity relationships

```mermaid
erDiagram
    users ||--o{ job_orders : places
    users |o--o{ sessions : authenticates
    job_orders ||--o{ payments : has
    job_orders ||--o| order_documents : retains
    job_orders ||--o| order_page_selections : specifies
    users {
        INTEGER id PK
        TEXT name
        TEXT email
        TEXT password_hash
        TEXT role
        INTEGER active
        TEXT created_at
    }
    job_orders {
        INTEGER id PK
        INTEGER customer_id FK
        TEXT filename
        TEXT paper_size
        TEXT color_mode
        INTEGER pages
        INTEGER copies
        TEXT binding_type
        INTEGER paper_rate_centavos
        INTEGER binding_rate_centavos
        INTEGER total_centavos
        TEXT status
        TEXT created_at
        TEXT updated_at
        TEXT paid_at
        TEXT claim_code
        TEXT claimed_at
    }
    order_documents {
        INTEGER order_id PK, FK
        BLOB contents
    }
    order_page_selections {
        INTEGER order_id PK, FK
        INTEGER total_pages
        TEXT page_range
    }
    payments {
        INTEGER id PK
        INTEGER order_id FK
        TEXT attempt_ref
        TEXT provider_ref
        TEXT status
        INTEGER amount_centavos
        TEXT currency
        TEXT source
        TEXT checkout_url
        TEXT created_at
        TEXT updated_at
        TEXT paid_at
    }
    sessions {
        TEXT sid PK
        INTEGER user_id FK
        TEXT data_json
        TEXT expires_at
    }
    pricing_rates {
        INTEGER id PK
        TEXT kind
        TEXT paper_size
        TEXT color_mode
        TEXT binding_type
        INTEGER amount_centavos
        INTEGER active
        TEXT updated_at
    }
```

An order belongs to one customer. A session may have no user. Each order may have several payment attempts, one retained document and one custom selection. The worker looks up rates by paper/color and binding and copies their amounts into the order. There is no rate ID foreign key.

| Table | Fields | Integrity rules |
|---|---|---|
| order_page_selections | order_id INTEGER PRIMARY KEY, total_pages INTEGER, page_range TEXT | One row only for a custom selection, deleted with its order. Without a row, all pages are requested and the declared total equals job_orders.pages. |
| order_documents | order_id INTEGER PRIMARY KEY, contents BLOB | One retained PDF per order, 1 to 5,000,000 bytes. The foreign key to job_orders cascades on deletion. A worker transaction checks the net retained content against 100,000,000 bytes before saving. |
| users | id, name, email, password_hash, role, active, created_at | Integer primary key, trimmed name, normalized unique email, bcrypt hashes for seeded users, customer/staff/owner role, 0/1 active flag. |
| pricing_rates | id, kind, paper_size, color_mode, binding_type, amount_centavos, active, updated_at | One row per paper/color or binding combination. Explicit NULL checks select the valid shape. Each kind has its own partial unique index, including inactive rates. |
| job_orders | id, customer_id, filename, paper_size, color_mode, pages, copies, binding_type, paper_rate_centavos, binding_rate_centavos, total_centavos, status, created_at, updated_at, paid_at, claim_code, claimed_at | Each order belongs to one customer. Insertion requires an active customer. Ownership is immutable. The filename is trimmed and 1–255 characters. Pages are 1–1000 and copies 1–100. Only ready orders retain a unique claim code. Completed orders have a consumption time. Paid orders are retained. |
| payments | id, order_id, attempt_ref, provider_ref, status, amount_centavos, currency, source, checkout_url, created_at, updated_at, paid_at | An order has many attempts. Unique attempt reference and unique non-null provider reference. A single partial index allows at most one pending or paid row per order. The amount matches the order snapshot at insertion. Immutable attempt terms and terminal evidence, restricted order deletion and a payment deletion trigger preserve history. |
| sessions | sid, user_id, data_json, expires_at | Technical table with a text primary key, optional user FK, JSON object and UTC expiry. Indexes support expiry and account invalidation. Initially empty. Batch 02 owns the store and session checks. |

Monetary columns accept 0 through 9,007,199,254,740,991. The order total must equal `(paper_rate_centavos × pages + binding_rate_centavos) × copies`. The pricing service checks the calculated total before saving. A later rate update cannot change a previously stored snapshot. The seed includes A4 black-and-white at 200 centavos, soft binding at 2500, ten pages and two copies, for 9000 centavos.

**VERIFIED data provenance.** A seed attempt has source `seed`, PHP currency, and null provider reference and checkout URL. Its paid state represents a simulated sale. Provider attempts use the payment service and worker transactions. Order 37 settled through Xendit Test Mode on Render. Joseph confirmed its PHP 90.00 appeared once in sales. [Deployment evidence](PROJECT_STATUS.md). A database constraint alone cannot authenticate a provider.

## Worker and initialization

| Public function | Behavior |
|---|---|
| `loadEnvironment()` | Load local .env if present. Existing process settings have precedence. Called before dependent startup configuration. |
| `openDatabase({ dbPath, timeoutMs } = {})` | Return a Promise of a database handle. Default path comes from DB_PATH with data/printbyte.sqlite as fallback. One worker owns one connection per handle. The server passes the database handle to the Express application and its routers. |
| `initializeDatabase(db)` or `db.execute("initialize")` | Resolve to {schemaVersion, seedStatus, counts}. seedStatus is inserted or skipped. |
| `db.execute("counts")` | Resolve to {customers, staff, owners, rates, orders, payments, simulatedPayments, sessions}. Call after initialization. |
| `db.close()` | Finish requests already queued, close the connection, and await worker exit. May be called more than once. |

Each worker message is correlated to one Promise. Each mutation consisting of multiple SQL steps must be one allowlisted worker operation with an entire transaction. Runtime callers never supply SQL. A request timeout invalidates the handle, rejects all outstanding calls and terminates the worker. Reopen and inspect the stored outcome before considering a retry. Error codes include UNKNOWN_OPERATION, WORKER_CLOSED, WORKER_FAILED, WORKER_TIMEOUT, INCOMPATIBLE_SCHEMA, PARTIAL_DATA and DEMO_CREDENTIALS.

Initialization takes a write lock before inspecting state. A fresh database gets its schema, 60 individually salted bcrypt hashes (cost 10), nine rates, 36 orders, 30 simulated attempts and schema version in one commit. An exception rolls back that transaction. Startup verifies the complete object definitions for the stored version. An exact v1 database receives the document and page-selection tables. An exact v2 database receives only the page-selection table. The worker commits the version marker with the foundation checks. Historical orders use their recorded page count as All pages. Existing PDF bytes and price snapshots are preserved. Subsequent v3 starts verify all three schema files. Unknown versions, unexpected objects and missing indexes require review. Before intentionally upgrading an existing database, stop its application and keep a recoverable backup. A recognized database with fewer than 20 accounts of any role, fewer than 30 simulated payment rows or a rate count other than nine reports the observed counts and stops. Eligible no-attempt order deletion is supported, so 36 orders is a fresh seed target, not a restart condition. Inactive accounts/rates are counted. Changes to valid existing records survive repeated runs.

Fresh seed counts are 20 accounts per role, nine rates, 36 orders, 30 payment attempts (24 paid), zero sessions, 30 documents and zero custom selections. Fresh active sample jobs receive small fictional PDFs with one page per declared page. Completed samples have no contents. Successful collection or order cancellation deletes the document in the same transaction and preserves history. Checkout cancellation retains it. The quota counts live PDF bytes, not database file size or copies previously downloaded. Render Free local storage, including SQLite and PDFs, is ephemeral across restart, redeploy or spin-down. Use fictional documents. [Render storage limitations](https://render.com/docs/free)

## Configure fictional demo logins

Fresh sample generation needs three distinct, test-only passwords. Each of the 20 accounts in a role uses its role's configured password. Every account receives a new bcrypt salt at cost 10. Choose each password independently in a password manager; 24 random alphanumeric characters work with both local dotenv files and Render. Validation requires at least 12 characters, at most 72 UTF-8 bytes, distinct role values and no outer whitespace, controls, single-character repetitions or recognized placeholders. An invalid value rolls back initialization. The error names the variable without printing its value.

| Designated fictional login | Private value to use |
|---|---|
| `customer01@example.invalid` | `DEMO_CUSTOMER_PASSWORD` |
| `staff01@example.invalid` | `DEMO_STAFF_PASSWORD` |
| `owner01@example.invalid` | `DEMO_OWNER_PASSWORD` |

**Local setup**

1. In the PrintByte root, create a local configuration only if needed: `if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }`.
2. Open the local `.env` privately in your editor. Add or update one assignment for each of the three keys in the table. Paste the corresponding generated password after the equals sign. Keep the passwords in your team's private password manager. Reserve `SESSION_SECRET` for session security and generate its value separately.
3. For a fresh demo only, set `DB_PATH` to a new file path, then run `npm.cmd run seed` from the root. Expect `inserted` and the approved counts. An existing initialized v1 database returns `skipped`, even if these keys are absent or changed. Its existing passwords continue to apply. There is no password migration or reset.
4. For a panel demonstration, privately share the designated email and the saved password for its role with the intended tester. Keep the session secret and the environment file with the operator. The login screen was pending at Batch 01B. Batch 01B verifies credentials with bcrypt against the stored hashes.

**Render setup for the fictional demo service**

1. In the Render Dashboard, select the PrintByte service, open **Environment**, then under **Environment Variables** choose **Edit** if shown.
2. Choose **Add variable** for each of the three keys above. Set each value from the private password-manager entry for this environment. Configure the independent session secret separately. Use environment-specific values.
3. Choose **Save only** to prepare the settings. They take effect at the next authorized deploy. Keep the three keys available on a host where a new empty SQLite database may be created after disk loss. Changing values on a service with an existing populated database leaves its stored account hashes intact. Render configuration and hosted logins were not exercised in this batch. [Render environment-variable settings, checked 2026-12-06](https://render.com/docs/configure-environment-variables)

**Implemented workflow.** The session store enforces expiry, deactivation clears staff sessions, and middleware checks account activity. Worker transactions guard order edits and one-time collection. Sales use half-open Manila day boundaries converted to UTC and separate seed from provider-confirmed totals. For example, the Manila day 2026-12-06 runs from 2026-12-05T16:00:00.000Z inclusive to 2026-12-06T16:00:00.000Z exclusive. The API contract specifies role visibility and fixtures.

**BLOCKED for instructor confirmation.** The pricing reference model contains the six approved paper/color combinations and three binding types. Confirm whether the 20-record rubric applies to this reference table.

Technical references checked 2026-12-06 for Node v24.20.0, SQLite partial indexes and the Express 5 API. [Node SQLite](https://nodejs.org/download/release/v24.20.0/docs/api/sqlite.html) · [Node worker threads](https://nodejs.org/download/release/v24.20.0/docs/api/worker_threads.html) · [SQLite partial indexes](https://www.sqlite.org/partialindex.html) · [Express 5](https://expressjs.com/en/5x/api/)
