# PrintByte Batch 03 — isolated implementation report

6 December 2026 · CS-14 · Group 9 · Joseph’s assigned work · AI-assisted implementation for human review

**VERIFIED locally.** On `feature/orders-payments`, base `e88feff55dd7fee20340e89187520751699ff3e4`, the database worker, feature router and mocked payment flow pass the isolated test suite. The public app serves the standalone Orders page. Final authenticated integration and actual Test Mode acceptance remain **BLOCKED**. This report records local evidence, not a student commit, provider receipt or deployment.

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

## Xendit Test Mode preparation and reconciliation

**BLOCKED.** No credentials were inspected and no Test Mode account, enabled channel, callback mechanism or live response has been verified. No new environment variable was introduced.

1. An authorized account holder selects **Test Mode** in the Xendit Dashboard, checks the Philippine business and enables a suitable PHP test channel. Verify its exact channel code, minimum, maximum and precision. Supply only that verified code and limits when enabling checkout. The unit-test limits and channel are fictional. [Integration setup](https://docs.xendit.co/docs/payments-integration-setup)
2. In Test Mode API keys, create a development secret with the necessary money-in create and read permissions. Store it privately as XENDIT_SECRET_KEY. Confirm the documented development prefix privately. The adapter also requires an independently trusted merchant business ID. **Approval requested before adding any merchant-ID or channel configuration variable.** [API keys](https://docs.xendit.co/docs/api-keys) · [Development key format](https://docs.xendit.co/docs/build-with-ai)
3. On an authorized HTTPS test host with persistent SQLite storage, configure the Test Mode payment-session webhook destination ending in /api/payments/webhook. Localhost alone cannot receive provider callbacks. Keep APP_URL and webhook destination under group control. Obtain the dashboard verification credential privately. General docs describe x-callback-token, while the session-specific reference declares Basic. Verify the mechanism from a redacted authorized delivery and provider support if needed. Never send the outbound secret as an inbound verifier. Keep the route disabled until a reviewed authenticator exists. [Webhook handling](https://docs.xendit.co/docs/handling-webhooks/) · [Session webhook](https://docs.xendit.co/apidocs/webhook-notification-sent-defined-webhook-url-updates-payment-session)
4. After separate authorization, bind verified settings and the real transport. Use a fictional order, confirm PHP 90 in hosted checkout, perform a test-channel success, failed try, expiry/cancel and duplicate delivery. Compare merchant reference, session, capture and queue timestamps. Save redacted evidence. Never publish private checkout links or credentials. [Create Session](https://docs.xendit.co/apidocs/create-session) · [Get Session](https://docs.xendit.co/apidocs/get-session) · [Get Payment v3, 2024-11-11](https://docs.xendit.co/apidocs/get-payment) · [Cancel Session](https://docs.xendit.co/apidocs/cancel-session)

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
