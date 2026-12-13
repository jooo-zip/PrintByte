# PrintByte shared API contract

**VERIFIED locally.** GET / serves the homepage and GET /api/health returns JSON liveness. Unknown routes return JSON 404 and malformed JSON returns 400. The authentication, orders and operations routes below share the Batch 05 application.

Use a same-origin session cookie and server-side role and ownership checks. Protect browser mutations against CSRF, including login. Provider callbacks have separate verification. Responses use JSON except 204, PDF, CSV, QR images and HTML/static assets. Errors return {"error":"human-readable message"}. Use 400 for invalid input, 401 for invalid identity/session, 403 for a forbidden role, 404 for a missing or hidden order, 409 for a duplicate or state conflict, 500 for an internal error and 503 for an unavailable dependency.

| Method / path | Role | Request / expected response |
|---|---|---|
| GET /api/health | public | existing liveness JSON (not DB/provider health) |
| POST /api/auth/register | public | name,email,password; 201 sanitized user, role forced customer |
| POST /api/auth/login | public | email,password; 200 user, regenerate session |
| POST /api/auth/logout | signed-in | 204, destroy session |
| GET /api/auth/me | signed-in | 200 sanitized user |
| GET /api/pricing | signed-in | 200 active rate list |
| POST /api/pricing/quote | customer | paperSize,colorMode,copies,bindingType,totalPages,pageMode and pageRange for custom selections; 200 rate snapshot,totalCentavos,currency |
| PUT /api/pricing/:id | owner | amountCentavos; 200 updated rate |
| GET /api/orders | signed-in | customer own, staff paid operational orders, shop owner all orders; 200 |
| POST /api/orders | customer | multipart/form-data: document (one PDF) and the same print specifications as the pricing request; 201 order with server total |
| GET /api/orders/:id/document | owning customer or eligible staff/owner | 200 inline application/pdf, private, no-store. Staff/owners require a queued, printing or ready job with matching paid payment. Hidden/missing/removed documents return 404; signed-out requests return 401. |
| GET /api/orders/:id | authorized | 200 order (no other customer's private details) |
| PUT /api/orders/:id | owning customer | same multipart fields; omit document to keep the existing file or attach a replacement while editable; 200 updated |
| DELETE /api/orders/:id | owning customer | eligible never-paid/no-attempt; 204 |
| POST /api/orders/:id/cancel | owning customer | eligible unpaid; 200 state |
| POST /api/orders/:id/payments | owning customer | Empty body. Fresh reservations require a PDF. Existing pending attempts can reconcile. 201 new checkout or 200 for the same verified active session. Both return {checkoutUrl,attemptRef,status}. Unresolved pending attempt returns 409 without a second create. Disabled provider returns 503. |
| GET /api/orders/:id/payments | authorized | 200 status/reference summary, no secrets |
| POST /api/orders/:id/payments/cancel | owning customer | Supply the active attemptRef. After provider-confirmed cancellation, return 200 with attemptRef and status. |
| POST /api/payments/webhook | provider verified | exact payload/header per verified Xendit docs; appropriate acknowledgement, no browser auth |
| GET /api/queue | staff/owner | 200 FIFO paid jobs |
| PATCH /api/orders/:id/status | staff/owner | status; 200 only legal transitions |
| GET /api/orders/:id/claim | owning customer only | 200 {code} for a paid, ready, unused claim |
| GET /api/orders/:id/qr | owning customer only | ready-claim image or safe error, text fallback via claim endpoint |
| POST /api/orders/:id/claim | staff/owner | code; 200 completed, reject wrong/reused |
| GET /api/reports/sales?date=YYYY-MM-DD | owner | 200 date,count,totalCentavos,rows |
| GET /api/reports/sales.csv?date=YYYY-MM-DD | owner | 200 CSV, appropriate headers |
| GET /api/reports/sales.xlsx?date=YYYY-MM-DD | owner | 200 XLSX attachment `printbyte-sales-YYYY-MM-DD.xlsx`, private, no-store. Uses the same paid rows and Manila date boundaries as JSON and CSV. Invalid dates return 400. |
| GET /api/users?role=staff | owner | 200 sanitized staff list |
| POST /api/users | owner | name,email,password; staff only; 201 |
| PATCH /api/users/:id | owner | Accepts only {"active":false}. Returns 200 with the deactivated staff account and clears its sessions. |

## Shared validation and response shapes

**PROPOSED implementation against the approved permissions.** IDs are positive safe integers. Validate each mutation against its allowed fields and reject unknown or privileged fields. Normalize emails and trim names. Proposed defaults for the auth batch are name length 1–100, email length at most 254, and passwords at least eight characters and at most 72 UTF-8 bytes. Preserve password whitespace. Reject a role field on public registration and always assign customer. Recheck the active account for each authenticated request. Reject expired sessions, regenerate the session at login, destroy it at logout, and invalidate sessions when disabling staff. Decide the proxy trust setting for the actual host before enabling production secure cookies.

Paper sizes are short/a4/long, colors bw/color, bindings none/soft/hard. Page mode is all or custom. Custom requests require a comma-separated pageRange of up to 8000 characters. Ranges are inclusive and must stay within totalPages without repeating any page. All-page requests omit pageRange. For older clients, pages alone replaces the selection fields and declares an all-page job. Supplying pages alongside selection fields or supplying a total price is invalid. The server derives the billable page count. Enforce integer pages 1–1000, copies 1–100 and safe-integer arithmetic. The filename comes from the selected PDF. A new order requires a nonempty document up to 5,000,000 bytes. Multer bounds parsing to one file and up to seven text fields after origin, session and customer-role checks. The application admits two uploads at once. Invalid files or forms return 400, oversized files 413, exhausted retention quota 409 and occupied upload slots 503. [Express Multer 2.5.0 reference](https://expressjs.com/en/resources/middleware/multer/) (consulted December 9, 2026). Use UTC ISO timestamps, camelCase JSON and snake_case database columns. Lists return JSON arrays. A user returns {id,name,email,role,active}. A rate returns {id,kind,paperSize,colorMode,bindingType,amountCentavos,active}. Unused rate dimensions are null.

An order returns {id,customerId,filename,hasDocument,paperSize,colorMode,totalPages,pageRange,pages,copies,bindingType,paperRateCentavos,bindingRateCentavos,totalCentavos,currency,status,paymentStatus,createdAt,updatedAt,paidAt}. Order and queue summaries return totalPages, nullable pageRange (null means All pages), and pages billed per copy. They expose boolean hasDocument and exclude PDF bytes. Only the dedicated customer claim routes display a code. Restrict private checkout links to their owning customer's checkout response. Payment summaries expose {attemptRef,status,amountCentavos,currency,source,paidAt} to the owning customer or shop owner. Staff receive only the amount/status/source necessary to work a paid order. Staff can view paid queue work; staff and shop owners can submit a customer-presented code. Neither may display the code.

### Fixtures for member tests

These examples specify future behavior. They are synthetic fixtures, not captured provider or HTTP results.

| Example | Expected contract |
|---|---|
| Quote input `{"paperSize":"a4","colorMode":"bw","pages":10,"copies":2,"bindingType":"soft"}` | 200 `{"paperRateCentavos":200,"bindingRateCentavos":2500,"totalCentavos":9000,"currency":"PHP"}` |
| Create with those fields and a PDF named `Sample.pdf` | 201 order with the snapshot above, status awaiting_payment, paymentStatus unpaid, paidAt null. Reject customerId, role, status and client-supplied price fields. |
| Foreign customer asks for order, payment, QR or claim | 404 with the common JSON error shape. Role-ineligible action uses 403. Disabled or expired identity uses 401. |
| Delete own awaiting_payment order | 204 only if it has no attempts. Edit or cancel requires no pending/paid attempt. Preserve terminal attempts when an eligible edit recalculates an order. |
| Checkout times out after reservation | Keep the single pending attempt until reconciled. Only verified terminal failure/cancellation releases it for a new attempt. Browser redirects cannot confirm payment. |
| Staff requests printing to completed via status PATCH | 409. Staff/owner may advance queued → printing → ready. The atomic claim POST alone can consume a paid ready code and complete an order. A repeated claim is rejected. |
| Owner requests daily sales | {date,count,totalCentavos,rows,seed,provider}. Each subtotal has {count,totalCentavos}. Rows have {orderId,source,amountCentavos,paidAt}. Combined figures must be labelled as including demo sales. Filter paid transactions by the half-open Asia/Manila day, with distinct CSV source labels. |

### Planned worker operations by owner

For Batch 02 login, look up the account and compare the supplied password with its stored bcrypt hash. The three DEMO_*_PASSWORD settings are only seed inputs. Sample emails and private credential handoff instructions are in [the database contract](DATABASE_SCHEMA.md#configure-fictional-demo-logins).

- **Batch 02, Zheena.** createCustomer({name,email,passwordHash}), getActiveUser({userId}) and session-store get/set/touch/destroy operations. Sessions hold a minimal identity. The service handles bcrypt and the session lifecycle; the worker queries current account status. Coordinate auth middleware with Joseph.
- **Batch 03, Joseph.** getOrder({actorId,orderId}), saveOrder({actorId,orderId?,input}) and reservePayment({actorId,orderId}). Perform eligibility and amount checks in the same transaction as the mutation. Reserve before contacting Xendit outside the transaction. Authenticate the callback and check order/attempt/ref/amount/currency before atomic paid + queued. Matching replay is idempotent. Conflicting evidence requires review.
- **Batch 04, Danica.** advanceOrder({actorId,orderId,status}), consumeClaim({actorId,orderId,code}), salesForDay({actorId,date}). Sort by paidAt then order ID. Verify active staff/owner, paid, ready, matching code and unused state together. Claim consumption clears the code and records the completion time.

These signatures describe future internal operations. The 01B handle currently accepts only initialize and counts. The coordinator must update worker, consumers, fixtures and tests together when extending it.

**Batch 03 isolated implementation.** Payment Sessions uses the local attempt reference as merchant reference and the provider session ID as provider_ref. The worker performs guarded reservation and settlement. Batch 05 mounts the orders and operations routers at /api with the shared SQLite browser session. Webhook verification requires one matching x-callback-token. GCash capture, cancellation, expiration, and trusted Business ID matching were verified in isolated sandbox tests. POST /api/orders/:id/payments/cancel accepts attemptRef and verifies ownership and provider cancellation before releasing a pending attempt. Integrated settlement and matching replay have local mocked coverage. On December 11 the deployed callback settled order 37 in Test Mode. Joseph confirmed matching replay and cancellation of a separate unfinished checkout. See [deployment evidence](PROJECT_STATUS.md). See [Batch 03 evidence](handoffs/reports/BATCH_03.md).

## Batch 05 runtime configuration

GET / serves the public homepage. GET /api/health retains its JSON liveness response. Browser resources share one cookie and require the configured APP_URL origin for mutations. The webhook checks the callback token and provider evidence independently of browser sessions.

Test checkout requires XENDIT_SECRET_KEY (development key), XENDIT_BUSINESS_ID, XENDIT_WEBHOOK_TOKEN and the two runtime settings XENDIT_GCASH_MIN_CENTAVOS and XENDIT_GCASH_MAX_CENTAVOS. Supply positive, safe whole-centavo limits confirmed for the actual one-time GCash account, with maximum at least minimum. Missing or invalid settings disable the payment service with HTTP 503. A valid quote outside the configured range is still saved; checkout rejects it before reserving a payment.
