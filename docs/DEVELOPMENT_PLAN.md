# Development plan — centralized Codex, genuine member implementation
Target: feature-complete Dec 7, test/deploy/defend preparation Dec 8, target presentation Dec 9 (not confirmed). Dates are goals, not promises. Group assignments are proposed until members agree. Joseph coordinates shared files; Zheena remains group leader.

| Batch | Owner | Prerequisite | Gate |
|---|---|---|---|
| 00 | Joseph | existing setup | merged PR #1; peer review unverified |
| 01A | Joseph | clean main | preserve actual raw AI baseline and matched-size screenshots |
| 01B | Joseph | 01A | schema, worker, seed, shared API and UI contract tested and merged |
| 02 | Zheena | 01B | auth/roles, customer shell, genuine integration and tests |
| 03 | Joseph | 01B; auth contract; integrate after 02 | pricing, order CRUD, hosted Xendit sandbox |
| 04 | Danica | 01B and 03 payment/order state contract | queue, claim QR, reports, staff/owner screens and tests |
| 05 | all | 02–04 merged | end-to-end, security, tests, engineered UI, compare |
| 06 | all | stable 05 | live deployment, documentation, architecture, rehearsals |

## Fast execution without Codex for members
Joseph runs one bounded Codex task at a time, creates compatible starter/reference files and a full solution guide against a named main commit. For Zheena/Danica, include actual runnable code for their prerequisites, explained reference snippets/full file replacements where needed, exact manual implementation tasks (feature logic and tests), and troubleshooting. Members work in their own clones/branches and direct the implementation; Joseph may act as AI assistant at their request. They must implement meaningful changes, not merely copy a finished feature and claim it. Record who wrote/modified/tested what honestly. The instructor gives 10 individual points for the member's own working part; if only Joseph builds everything, individual scores are at risk even if commits are evenly split. Do not use fabricated/backdated commits or artificially reassign authorship.

Parallel: groupmates can check account access and run setup, draft layout/test cases, then implement within separate owned files once 01B merged. Recommended relay order 02→03→04 for beginners to minimize conflict; independent 03 pricing and 02 auth may be built in parallel if contracts frozen and Joseph controls shared integration. No one overwrites app.js, package.json, schema, shared CSS or status simultaneously. Coordinator merges shared app wiring in explicit integration PR; feature routes export routers and can be tested in isolation. Batch reports go to docs/handoffs/reports/BATCH_XX.md (distinct files); coordinator updates PROJECT_STATUS after merge. Each member syncs latest main before starting, uses own branch, stages explicit paths, gets real peer review. Preserve current app/health routes. Never require force push.

## Deadline priorities
Tonight verify schedule, Xendit test mode and Render access; use Batch 01A raw baseline before redesign. Dec 6 foundation/auth/pricing; Dec 7 checkout/queue/QR/reports; Dec 8 live tests, docs, rehearsals. If blocked, prioritize mandatory checklist, not optional animations, email or elaborate UI. Never substitute mock payments for mandatory sandbox success; report blocked and consult instructor. Final deployment proof required. No claim of guaranteed completion by date.
