# PrintByte Batch 03 — isolated implementation report

6 December 2026 · CS-14 · Group 9 · Joseph’s assigned work · AI-assisted implementation for human review

**VERIFIED locally.** On `feature/orders-payments`, base `e88feff55dd7fee20340e89187520751699ff3e4`, the database worker, feature router and mocked payment flow pass the isolated test suite. The public app serves the standalone Orders page. Final authenticated integration and actual Test Mode acceptance remain **BLOCKED**. This report records local evidence, not a student commit, provider receipt or deployment.

## Provider sandbox follow-up — 6 December 2026

**VERIFIED manually by Joseph in Xendit Test Mode.** These observations came from sessions created outside the PrintByte application database. The earlier implementation, diagnostic and test records below retain their original scope and counts.

| Scenario | Joseph’s observation |
|---|---|
| Account and channel | The replacement development key authenticated (HTTP 200). The old key was revoked. Philippine GCash one-time payments were activated in Test Mode. |
| Successful checkout | `POST /sessions` returned 201, ACTIVE, PHP 90.00. Hosted checkout displayed PrintByte, PHP 90.00 and GCash. The eWallet simulator completed the payment. |
| Capture verification | Independent session and payment GETs both returned 200. The session was COMPLETED and the payment SUCCEEDED on GCASH. Requested and captured amounts were both PHP 90.00. The reference, business identity across responses, and payment identifiers matched. Capture timestamp: `2026-12-06T14:56:25.705Z`. Joseph verified this sandbox capture. |
| Correlated Render notification | At `2026-12-06T14:56:26.272Z` the diagnostic received a new `payment_session.completed` POST, verified the callback token, observed no Authorization header and returned 204. This was 567 ms after capture. The log contains no transaction identifier, so attribution to this specific payment remains unconfirmed. |
| Separate unpaid cancellation | Create returned 201 ACTIVE, cancel returned 200 CANCELED and subsequent retrieval returned 200 CANCELED with no payment ID. Joseph verified provider-side cancellation. |
| Separate natural expiration | Creation returned 201 ACTIVE. Retrieval returned 200 EXPIRED with no payment ID. Trusted Business ID matched. An authenticated expiration POST returned 204 at 2026-12-06T15:12:03.673Z, approximately 13.6 seconds after scheduled expiry. The sanitized log supports timing correlation only. |

**Evidence boundaries.** Earlier dashboard samples produced four completed and one expired notification. The newly observed completion is recorded separately. The diagnostic utility’s 12 local tests and PrintByte’s earlier 27- and 29-test runs are historical. PrintByte’s automated settlement, rollback and replay tests used mocked provider responses. No tests were executed again for this documentation update.

**Implementation review at `d5cf11d`.** The create/retrieve status codes, PHP 90.00 conversion from 9,000 centavos, session/payment states and full-capture calculation agree with the reported success path. The adapter restricts checkout to the configured channel, but reconciliation does not explicitly compare the retrieved payment’s channel code to GCASH. The actual checkout hostname was not supplied for comparison with the URL allowlist. The adapter exposes create and retrieval methods; the separate provider cancellation request is not implemented as an application operation. Reconciliation does recognize CANCELED with an absent payment ID and can release a matching pending attempt on resume. Business-ID consistency across provider responses is evidence of agreement; the application still requires a merchant ID established from a separately trusted account source. [Adapter](../../../src/services/xendit.js) · [Payment checks](../../../src/services/payments.js) · [Database settlement](../../../src/db/payment-operations.js)

**Implementation update - December 6, 2026.** Explicit GCASH channel validation, private XENDIT_BUSINESS_ID configuration, and provider checkout cancellation were implemented. The observed checkout-staging.xendit.co hostname is accepted by the adapter's tested allowlist.

**Automated verification.** Joseph ran npm test: 32 tests passed, zero failed, zero skipped, in 31.44 seconds. Git diff check reported no whitespace errors. Temporary diagnostic webhook URLs were removed and the Render diagnostic service was suspended.

**NOT TESTED in the integrated application.** Customer authentication, application-linked checkout and settlement, and integrated duplicate delivery remain pending. Actual declined payment remains covered by mocked testing only. Effective account limits remain unverified. R07 remains open until the required integration tests pass.

## Changed files and request flow

| Files | Change and responsibility |
|---|---|
| `src/services/pricing.js` | New. Validate exact input fields and supported dimensions. Read the two active SQLite rates and calculate the centavo total. |
| `src/db/order-operations.js` | New. Resolve the active actor, restrict reads by role, update a rate as owner, save snapshots and apply edit/cancel/delete rules. Danica can reuse updateRate for her UI. |
| `src/db/database.js`, `src/db/worker.js` | Modified. Carry arguments to named operations on the existing single connection. Preserve initialize, counts and close. |
| `src/db/feature-operations.js`, `src/db/payment-operations.js` | New. Dispatch allowlisted operations inside transactions. Reserve attempts, attach sessions, project authorized summaries and settle payment plus order together. |
| `src/services/xendit.js`, `src/services/payments.js` | New. Build Payment Sessions requests using injected transport, check evidence and coordinate two short database transactions around the network call. |
| `src/routes/orders.js` | New. Factory for pricing, order, payment and webhook routes. Requires injected browser authentication and same-origin middleware. Defaults to disabled provider operations. |
| `public/orders.html`, `public/orders.css`, `public/orders.js` | New. Responsive filename/specification form, quotation, history, eligible actions, payment status and resume. Form waits for a successful authorized list request. |
| `test/batch03.test.js` | New. Disposable worker databases, HTTP test app, fake authenticated identities and mock Xendit transport. |
| `docs/API_CONTRACTS.md`, `docs/handoffs/reports/BATCH_03.md` | Revised resume contract and new evidence/handoff report. |

The browser supplies the filename and specifications. The route obtains the actor from server middleware. The worker reads current rates and stores the resulting order snapshot. Checkout reads this stored total. Printing and binding use integer centavos. The Xendit adapter converts to PHP only when constructing or checking provider data.

## Verification

| Check | Observed result |
|---|---|
| `npm.cmd test` | Exit 0. 27 passed, 0 failed, 0 skipped. Includes 14 unchanged foundation tests and 13 Batch 03 tests. |
| `node --check` for every JS file under src, public and test | 17 files, exit 0. |
| `npm.cmd audit --json` | First attempt could not reach the registry, exit 1. Authorized registry retry returned exit 0 and zero reported vulnerabilities. |
| `git diff --check HEAD` | Exit 0. |
| Runtime and dependencies | Node v24.20.0, npm 11.19.0. npm ls returned 0 with Express 5.3.0, express-session 1.19.0, Helmet 8.3.0 and bcryptjs 3.0.3. |

**VERIFIED — pricing and orders.** All 18 combinations, both ends of the pages/copies ranges, invalid inputs, inactive rates and unsafe totals exercised. A4 B&W, 10 pages, soft binding, two copies produced 9,000 centavos. Updating the paper rate from 200 to 300 left the saved total at 9,000. Explicit eligible edit recalculated 11,000. Foreign customer reads/writes were hidden. A disabled customer was rejected. A never-attempted order could be deleted. An order with a cancelled attempt retained the original 9,000 payment record after editing the order to 13,500.

**VERIFIED — mocked payments.** Real SQLite worker and local HTTP, fictional channel and injected provider responses. Create returned 201 and resume returned 200 with one provider create. An edit racing a reservation was rejected. Zero and unsupported amounts produced no attempt. Timeout and upstream error preserved a single reservation. Verified mock expiration and cancellation released it. Invalid credentials, wrong merchant/session/amount/currency, insufficient capture and unsafe hosted URL failed closed. A forced SQLite trigger failure during queue entry rolled settlement back. Two matching completion notifications produced one paid order with the capture timestamp. No test contacted a financial provider.

**VERIFIED — delivery boundary.** The actual app served all three Orders assets with HTTP 200 and returned 404 for the unmounted orders API and webhook. **NOT TESTED** browser interaction, actual login/session/CSRF integration, hosted persistence, and Xendit Test Mode transactions.

## Manual verification and sequential merge

1. From the project root on Node 24, run `node --test test/batch03.test.js` for focused tests, then `npm test`. These fixtures create and remove their own temporary databases. They require no keys.
2. With the existing local development server running, open `/orders.html`. Before integration expect an unavailable message and disabled form. Check labels, keyboard navigation and narrow-screen layout manually.
3. After Zheena’s reviewed Batch 02 merge, reconcile the two shared worker files. Keep both modules’ argument formats, operation names and error handling. Her user/session operations and this batch’s operations must use the same database handle. Resolve API contract changes by feature section.
4. Coordinate app/server mounting with Zheena. Reuse one SQLite-backed session middleware instance, supply `identify: requireUser(db)` (sets req.user) and `sameOrigin: sameOrigin(appOrigin)` to ordersRouter, and mount at /api before the 404 handler. Keep the webhook outside browser login and CSRF checks. Preserve disabled real settlement. Add one customer dashboard link. No shared dashboard, CSS, app.js or server.js changes were made here.
5. Repeat quote, create, edit, cancel, delete, checkout unavailable, logout and cross-customer checks with real fictional-account sessions. Verify staff and owner projections and same-origin rejection. Enter the PHP 90 example and compare preview, saved amount and payment summary. Record actual results before final acceptance.

## Callback authentication update — 6 December 2026

**VERIFIED locally** on feature/orders-payments at 6f75bfcb644880e90fbd399f7db90ac87fe302ea plus the unstaged update. The earlier 27-test table records the original implementation. The updated suite ran 29 tests, all passed, none skipped (npm.cmd test, exit 0). All 17 JavaScript syntax checks passed. npm.cmd audit --json reported zero vulnerabilities and git diff --check HEAD passed. The diagnostic utility's 12 tests are separate from these counts.

**External diagnostic evidence supplied by Joseph.** Separate Render Free service, repository jooo-zip/printbyte-webhook-diagnostic, commit 7378bb8. Joseph reports 12 diagnostic tests passed, followed by these successful Xendit Test Mode dashboard deliveries. This update did not access the dashboard or reproduce a delivery.

| Event | Deliveries | Method | Callback token present / verified | Authorization present | Response |
|---|---:|---|---|---|---:|
| payment_session.completed | 4 | POST | yes / yes | no | 204 |
| payment_session.expired | 1 | POST | yes / yes | no | 204 |

The earlier Cloudflare health endpoint was reachable, but Xendit rejected the webhook URL. Cause unknown. The Render diagnostic is suspended according to Joseph. Removal of its callback destinations remains **unconfirmed**. General webhook guidance describes x-callback-token; the session webhook API reference displays Basic. The observed dashboard deliveries used the callback token. Authentication on transaction-generated deliveries remains **NOT TESTED**. [Webhook handling](https://docs.xendit.co/docs/handling-webhooks/) · [Session webhook specification](https://docs.xendit.co/apidocs/webhook-notification-sent-defined-webhook-url-updates-payment-session)

**Local implementation and mocked evidence.** src/routes/orders.js passes Node's headersDistinct into src/services/payments.js. The service requires exactly one callback-token value and compares fixed-size SHA-256 digests with timingSafeEqual. Authorization alone grants no access. The existing XENDIT_WEBHOOK_TOKEN is the intended source when a reviewed composition step supplies webhookToken. Current startup supplies neither a provider nor a token to a mounted route. No token logging, environment change, schema change or new dependency. test/batch03.test.js now exercises the actual verifier with fictional tokens, including duplicate physical headers. Authenticated dummy events with no matching merchant attempt return 404 in the isolated router and preserve pending/unpaid state. A matching event settles in tests only after the mocked session and full capture checks succeed.

## Joseph's sandbox verification procedure — proposed, requires separate authorization

1. In Test Mode webhook settings inspect both Completed and Expired destinations. Remove obsolete diagnostic URLs, including any old tunnel entry if present. Confirm the saved destinations and record a redacted timestamp. Suspension alone cannot confirm cleanup. Rotate any credential previously exposed in IDE context before testing. Keep the callback verifier separate from the outbound API key.
2. Confirm the PH Test Mode business ID independently in merchant settings or with Xendit. Record that it matches the intended account. Approve a trusted configuration source for merchant ID and the one-time channel/amount limits before wiring them. No additional environment name is adopted by this update. Verify the API key is a development key with only the permissions needed to create Payment Sessions and read the session/payment. Use HTTPS Basic with the secret as username and empty password. A development prefix alone does not verify account access. On permission errors stop and inspect Test Mode permissions. [Key management](https://docs.xendit.co/docs/api-keys) · [Test key format](https://docs.xendit.co/docs/build-with-ai) · [REST authentication](https://docs.xendit.co/apidocs)
3. Confirm hosted one-time **GCASH** is enabled on that account and that the test wallet supports the desired scenarios. Published PH/PHP limits are PHP 1 through 100,000 (100 through 10,000,000 centavos). Confirm effective account bounds, accepted precision and official sandbox success/failure controls before enabling that channel. If unavailable, leave checkout disabled. Keep below-minimum/above-maximum order previews valid and reject checkout before reservation. [GCash channel specification](https://docs.xendit.co/docs/gcash)
4. After approval, use a controlled Test Mode host, persistent disposable database, and an HTTPS observation endpoint that cannot settle. Reserve one fictional PHP 90 order. POST /sessions with its unique attempt_ref as reference_id, PAY, PAYMENT_LINK, PH/PHP, amount 90, AUTOMATIC capture, DISABLED saving and allowed_payment_channels containing GCASH. Verify 201, ACTIVE, expected merchant/reference, exact amount, stored session ID and approved HTTPS hosted link. A failure with uncertain creation leaves the reservation pending. Confirm the customer sees PHP 90.00. [Create Session](https://docs.xendit.co/apidocs/create-session)
5. Use the account's documented sandbox flow on separate attempts for success, unsuccessful try, and expiry/cancellation. Record actual delivery method, event, verification flags and response without header values, private URLs or personal data. Redirects do not settle. A failed try inside ACTIVE leaves the original attempt pending; resume the same session. Confirm EXPIRED/CANCELED and absence of a captured payment before releasing it. If a scenario is unavailable, record NOT TESTED. [Get Session](https://docs.xendit.co/apidocs/get-session) · [Cancel Session](https://docs.xendit.co/apidocs/cancel-session)
6. For the successful attempt, authenticate its transaction-generated callback and independently GET /sessions/{session_id}. Match merchant, merchant reference, session ID, terminal status, PHP amount and local order snapshot. Use the payment ID from the retrieved session to GET /v3/payments/{payment_id} with api-version 2024-11-11. Verify payment ID, business ID, request amount, PHP, SUCCEEDED, distinct captures and full captured sum. Use the final capture timestamp in UTC. Compare evidence without writing a paid state during this observation run. Any discrepancy stays pending for review. [Get Payment](https://docs.xendit.co/apidocs/get-payment)
7. Only after this evidence and the Batch 02 session/ownership integration pass review, authorize an isolated end-to-end settlement run. Use a fresh order and verify the atomic pending → paid and awaiting_payment → queued writes with the same paidAt. Request redelivery and verify the existing row counts and timestamp. Re-run rollback, ownership, active-session resume and mismatch regressions. Hand Danica the verified queue/provenance contract after the sequential merge. R07 remains open until actual sandbox evidence and human review.

Official references above reviewed 6 December 2026. No Xendit API call or account inspection was performed for this update.

**Uncertain outcomes.** Look up the stored attempt reference and its order. With a known session ID, the owner’s resume request requeries it. ACTIVE returns the same verified session link. Verified EXPIRED or CANCELED with no payment ID releases the attempt. COMPLETED awaits authenticated settlement. With a missing session ID, a verified matching callback can attach the ID and settle. In Test Mode the operator can trace the merchant reference in the dashboard, compare the merchant, session, amount and status and request redelivery. Escalate ambiguous references or conflicting captures to the account holder/provider. Preserve pending until conclusive evidence exists. No manual SQL reset, blind create retry or browser-return settlement.

## Danica’s downstream contract

**Ready for independent package preparation.** Use the approved schema, seed fixtures, contract and isolated tests. End-to-end acceptance awaits merged authentication and real Test Mode evidence.

| Consumer | Fields and rule |
|---|---|
| Queue | Read paid queued orders by job_orders.paid_at ascending, then id ascending. Verified completion updates payments.status to paid and job_orders.status to queued with the same UTC timestamp. |
| Fulfillment | Staff/owner advance queued → printing → ready. Only the owning customer may view a ready code. Atomic staff/owner claim checks paid, ready and unused before completion. Batch 04 owns these operations. |
| Reports | Use paid payment rows, order_id, amount_centavos, currency, paid_at and source. Treat seed as simulated and provider as provider-origin attempts. Only paid contributes. Report separate source counts and subtotals and label any combined figure. |
| Day boundary fixture | Manila 2026-12-06 covers UTC timestamps from 2026-12-05T16:00:00.000Z inclusive to 2026-12-06T16:00:00.000Z exclusive. Use integer centavos for totals. |
| Reusable evidence | The 01B seed includes paid queue stages and terminal attempts. The Batch 03 settlement fixture creates a 9,000-centavo provider-labelled row strictly inside a disposable mocked test. It supplies no real receipt. |

## Suggested human commit groups and defense notes

Review pricing/order worker operations first, then payment reservation/adapter/settlement, then customer routes and page, followed by test evidence and contracts. Commit under the actual contributor’s account after review. No branch or history operations were performed.

- **Why store a snapshot?** A later price change must preserve the amount agreed for an existing order. Checkout reads the saved amount.
- **What prevents two charges after a timeout?** The worker commits a pending attempt before making the request. The unique index blocks another active attempt, and an unknown result stays pending.
- **Why verify both session and capture?** The session identifies the checkout and merchant reference. The payment record supplies the actual captured amount, currency and capture time.
- **Why update the order and payment together?** If queuing fails, rolling back both writes leaves one pending payment that can be reconciled. A verified replay can then succeed once.
- **What remains for defense?** Human review, merged authentication and CSRF testing, browser checks, real Test Mode verification, persistent deployment evidence and the members’ genuine individual contributions.
