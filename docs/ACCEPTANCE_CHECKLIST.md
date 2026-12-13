# Final acceptance and evidence checklist
See the [December 11 submission readiness report](PROJECT_STATUS.md) for deployed results and remaining human checks. The boxes below track the full instructor criteria and the dated Batch 05 snapshot. Use R IDs in SYSTEM_REQUIREMENTS. Mark status VERIFIED / BLOCKED / NOT TESTED with actual command/path/date. Do not use a generated expected result as proof.

- [ ] R01: clean clone on presentation PC, Node 24, npm start and npm run dev work; required scripts and env defaults; deployment URL verified.
- [ ] R02: seed twice without duplication or reset; live counts >=20 each role, >=20 main tables; password hashes, fictional data, logins documented. Show actual count query output. Pricing reference table issue resolved with instructor.
- [ ] R03: all syllabus topics mapped to actual files/functions and explained (including Node callback API, then/catch/finally, async worker, throw and try/catch/finally, fs/path and HTTP DELETE). No disconnected demo code.
- [ ] R04: all meaningful business functions positive/negative/boundary, async resolve/reject; API fetch test port success/400/404 and role/ownership/state failures, external mock success/failure; full npm test nonzero count, no failing tests; output and screenshot real.
- [ ] R05: resource endpoints called by UI, validate every POST/PUT/PATCH; JSON/statuses/error format; manual REST client tests; actual endpoint table.
- [ ] R06: goQR live QR, timeout/non-200/429 mocked, safe cache/fallback, no PII, provider docs/terms checked. Browser loading/error states and actual live proof.
- [ ] R07: hosted Xendit TEST checkout, valid provider webhook confirmation, reject forged/mismatched/duplicate callbacks, no client price trust; success/failure/cancel recorded, real sandbox evidence and mocks; no real money.
- [ ] R08: raw first prompt/output preserved before improvements, desktop and phone equal dimensions, tests of both versions actual outcomes, ten-row comparison in README/slides, Compare page or architecture section. Raw never deployed publicly.
- [ ] R09: live /architecture and docs/architecture.html; all real layers/connectors, pipeline, two numbered flows, statuses, legend/not-built note, light/dark/phone.
- [ ] R10: own feature branches/PRs/review and meaningful personal work, contributor list, secret scan, no .env/data/node_modules committed. No fabricated attribution.
- [ ] R11: README 16 sections exactly in order, accurate screenshots, actual logins/ERD/counts/API/docs, AI disclosure and actual contributor roles.
- [ ] R12: live new customer registration/login, estimate/order/payment/queue/ready/claim/complete; existing customer/staff/owner; invalid/edit/delete eligible order; reports; local start/dev/test; live URL README/About/Remarks; warm host; two timed rehearsals, each presents and answers whole system unaided.
- [ ] R13/R14: verify rubric and AI tool permission, no real data/money/keys; prepare group and individual evidence; no promised grade.

## Minimum functional scenarios

### Batch 05 local evidence — 7 December 2026

Checked items below record **Joseph’s manual browser results**. The full instructor requirements above retain their independent gates.

- [x] R05/R12 local customer workflow: homepage, registration, login, PHP 90.00 quote, create, history, edit, cancel and delete.
- [x] R05/R12 local operations: staff sign-in, all four queue filters, queued → printing → ready, invalid claim rejection, valid completion and denial of further claim retrieval.
- [x] R06 local provider check: the owning customer retrieved the text claim and an actual QR image was generated.
- [x] R05/R12 local owner workflow: sign-in and dashboard, staff creation/deactivation, A4 B&W rate change and restoration (PHP 110.00 then PHP 90.00), daily report and CSV download.
- [x] R05 local access controls: customer denied staff and owner API access; logout ended the session.
- [ ] R07 actual application-linked sandbox checkout, verified settlement and matching webhook replay.
- [ ] R01/R12 deployed HTTPS/session behavior and deployed end-to-end acceptance.
- [ ] R10 outstanding peer review.

[Batch 05 observations and regression evidence](handoffs/reports/BATCH_05.md) · [Latest full test output](test-results.txt)

### Cross-batch scenarios
Customer registration rejects duplicate email/invalid password and role elevation. Wrong login/unauthenticated/foreign order denied. Pricing all sizes/color/binding, minimum/max, fractional/zero/out-of-range input; example 9000 centavos. CRUD only owner of eligible order; DELETE never paid. Concurrent checkout prevented; callback spoof and mismatched amount/currency/ref rejected; replay safe. Queue FIFO ties deterministic; invalid transition rejected; claim wrong/reused denied, ready-only atomic. Daily sales correct Manila midnight boundary, only verified paid and no duplication; CSV escaped. Responsive forms and role navigation, no broken placeholder controls. Test secret/cookie/redirection/CSRF decisions. Seed does not erase new users/orders. Health is liveness only.

### R09 post-defense acceptance

- [x] Local tests compare owner-only Excel, JSON and CSV reporting on one controlled database, including Manila date boundaries, formulas and empty results.
- [ ] Joseph checks the report and downloads for the same Manila date, then opens the workbook in Excel and verifies filter, frozen headers, amounts and totals.
- [ ] Joseph checks camera positioning, detection feedback, cancellation and explicit claim confirmation with a physical device.

[R09 verification and handoff](handoffs/reports/R09_POST_DEFENSE.md)
