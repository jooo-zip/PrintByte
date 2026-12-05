# Proposed API contract — approve/freeze in Batch 01B
These are intended resource routes, not existing endpoints except /api/health. Final route names, JSON fields and actual examples must match implementation and README. Use same-origin session cookie; role and record ownership server-side; CSRF protection for state-changing browser requests (verify same-origin and/or token; webhook exception with provider verification). All responses JSON except 204, CSV, QR binary, HTML/static. Error format {"error":"human-readable message"}; no stack/secret. Common 400 invalid, 401 unauthenticated, 403 forbidden, 404 missing or hidden record, 409 invalid state/conflict, 500 generic, 503 external unavailable. Validate POST/PUT and PATCH. Paginate/bound lists if needed.

| Method / path | Role | Body / response (proposed) |
|---|---|---|
| GET /api/health | public | existing liveness JSON (not DB/provider health) |
| POST /api/auth/register | public | name,email,password; 201 sanitized user, role forced customer |
| POST /api/auth/login | public | email,password; 200 user, regenerate session |
| POST /api/auth/logout | signed-in | 204, destroy session |
| GET /api/auth/me | signed-in | 200 sanitized user |
| GET /api/pricing | signed-in | 200 active rate list |
| POST /api/pricing/quote | customer | paperSize,colorMode,pages,copies,bindingType; 200 rate snapshot,totalCentavos,currency |
| PUT /api/pricing/:id | owner | amountCentavos; 200 updated rate |
| GET /api/orders | signed-in | customer own, staff/owner authorized list; 200 |
| POST /api/orders | customer | filename,paperSize,colorMode,pages,copies,bindingType; 201 order with server total |
| GET /api/orders/:id | authorized | 200 order (no other customer's private details) |
| PUT /api/orders/:id | owning customer | same input, eligible state; 200 updated |
| DELETE /api/orders/:id | owning customer | eligible never-paid/no-attempt; 204 |
| POST /api/orders/:id/cancel | owning customer | eligible unpaid; 200 state |
| POST /api/orders/:id/payments | owning customer | no client amount; 201 checkoutUrl,attemptRef,status |
| GET /api/orders/:id/payments | authorized | 200 status/reference summary, no secrets |
| POST /api/payments/webhook | provider verified | exact payload/header per verified Xendit docs; appropriate acknowledgement, no browser auth |
| GET /api/queue | staff/owner | 200 FIFO paid jobs |
| PATCH /api/orders/:id/status | staff/owner | status; 200 only legal transitions |
| GET /api/orders/:id/claim | owner customer / authorized staff | 200 ready paid code metadata (limit access) |
| GET /api/orders/:id/qr | owning customer / authorized staff | image from cached backend goQR response or safe error, text fallback via claim endpoint |
| POST /api/orders/:id/claim | staff/owner | code; 200 completed, reject wrong/reused |
| GET /api/reports/sales?date=YYYY-MM-DD | owner | 200 date,count,totalCentavos,rows |
| GET /api/reports/sales.csv?date=YYYY-MM-DD | owner | 200 CSV, appropriate headers |
| GET /api/users?role=staff | owner | 200 sanitized staff list |
| POST /api/users | owner | name,email,password; staff only; 201 |
| PATCH /api/users/:id | owner | active/name as allowed; 200; no arbitrary elevation |

Order enum values: short/a4/long; bw/color; none/soft/hard; awaiting_payment/queued/printing/ready/completed/cancelled. Payment state pending/paid/failed/cancelled; unpaid if no attempts. UTC timestamps ISO8601. API property names camelCase, DB snake_case. Central validation and exact response shapes to be frozen with actual contract fixtures before member work. Payment provider contract intentionally NOT invented; verify product/version, webhook authentication, lifecycle, retry/idempotency, hosted URL and test methods in official docs first. No client amount accepted. Session config and code security in AGENTS.md. Update frontend consumers/tests when contract changes, only through coordinator.
