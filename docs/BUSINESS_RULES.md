# PrintByte business rules (project design, not instructor quotations)

## Roles and screens
Customer: public register (always customer, never select staff/owner), login/logout, pricing estimate, own job orders CRUD while eligible, test checkout and claim code when ready. Staff: sign in seeded/owner-managed account, paid queue, advance allowed statuses, verify claim code and complete, see necessary payment status. Owner: all orders/queue oversight, manage rates and staff accounts (no public elevation), daily sales report with Excel and CSV downloads. Role checks server-side plus ownership. All screens keyboard-friendly, responsive, labelled forms, clear validation/empty/loading/error/success states. No production payment or real data. Do not claim features not implemented.

## Demo rates (PHP; proposed/previously accepted demo values, not actual shop rates)
| Size | B&W | Color |
|---|---:|---:|
| Short | 2 | 5 |
| A4 | 2 | 5 |
| Long | 3 | 7 |
Binding per copy: none 0, soft 25, hard 50. Formula: (per-page rate × pages + binding fee) × copies. Example A4 B&W 10 pages × 2 copies, soft binding = PHP 90 (9000 centavos). Use integer centavos; never trust browser amount, validate enums, safe integer pages 1–1000, copies 1–100, one selected PDF with a safe display filename up to 255 characters. Reject invalid/overflow. Rates read from DB; persist snapshot in order, rate changes do not alter previously quoted orders unless an eligible edit recalculates and explicitly saves new snapshot. No extra fees or discounts without approval.

Owners enter printing and binding rates in Philippine pesos (for example, 2.50). The editor converts the decimal digits to integer centavos before sending the existing rate update.

## Workflow and invariants
Create order awaiting_payment with unpaid state. Customer can edit/delete/cancel their own unpaid order only if no active checkout, no verified payment and no other conflicting state; perform guarded transaction. Retain payment evidence (if a failed attempt exists, prefer cancel instead of physical delete or demonstrate DELETE on never-paid/no-attempt order). Never delete paid record. Payment state separate: unpaid (no attempt), pending, paid, failed, cancelled. Payment attempts retain provider references; one active attempt per order; transactionally prevent duplicate payment. Failed/cancelled attempts may retry only when provider state confirms terminal. A browser redirect is never proof. Verify provider webhook per documented Xendit product, amount/currency/ref/order identity and event state; transactionally and idempotently mark paid and enqueue exactly once. Reject unknown/mismatched events; no secret logs. Any double-payment/refund exception is a blocker/manual review, not invented automation.

Order states: awaiting_payment → queued → printing → ready → completed; alternative cancelled (eligible unpaid only). Queue sorted by verified payment time then order ID. Only staff/owner may advance one legal transition; no skipping. Ready orders have unique random opaque claim code from crypto; customer can see own code and QR. Staff or owners can type the code or scan the customer’s QR into the selected Ready order using a supported browser camera. Camera frames stay in the browser. The operator selects Complete claim to submit the code. Atomic ready+paid+unused claim check then mark completed and consumed; repeat/incorrect code fails; no public claim endpoint. QR provider gets opaque code only, never name/order details; cache with limits; fallback show text code if API fails. Do not log token or code.

## PDF submission and retention (R01)

Customers declare the total PDF pages manually. All pages is the default. For custom printing, the server counts each requested page once and rejects duplicates, overlaps, reversed ranges and pages outside the declared total. At the reference rates, pages 1-5 cost PHP 70 and pages 1-3, 5, 8-10 cost PHP 78 for two soft-bound copies. Staff check the actual PDF and enter the requested selection in the browser print dialog. Quotes need only print specifications. An order requires one PDF up to 5 MB. On eligible edits the customer may retain the current document or replace it. Legacy filename-only orders show “No PDF on file.” The customer can attach a PDF before starting a new checkout. Pending and paid jobs lock document replacement. Failed replacement preserves the previous contents and order terms.

The shop-wide 100 MB limit counts retained PDF bytes, including active fictional samples. Customers can retrieve their own documents. Staff and owners can retrieve documents for eligible paid jobs. Order cancellation, deletion and confirmed collection remove the contents. Cancelling checkout alone retains them. Basic file checks do not detect malware or count pages.

Staff and owners open a paid queue job’s PDF in a new tab and print from the browser viewer. Opening or closing the tab, reopening the document, and printing or cancelling in the dialog leave the order stage unchanged. The operator checks the physical output before marking the job ready. Collection still requires the claim code.

On localhost or HTTPS, the claim scanner requests camera permission and prefers the browser’s native QR detector. If native QR support is unavailable, PrintByte loads the bundled QR reader from its own server (`@zxing/browser` 0.2.1). Both decoders use the same preview, code validation and camera cleanup. [ZXing browser documentation](https://github.com/zxing-js/browser) (accessed 2026-12-10).

The server caches up to 16 successful goQR images for up to 60 seconds each. It checks ownership and the live claim before serving each image and evicts the image on successful collection. QR responses use `Cache-Control: private, no-store`.

## Reports
Daily sales count/total from verified paid transactions, not queued/printed/completed status, using Asia/Manila day boundaries with UTC stored timestamps. Date input valid YYYY-MM-DD; avoid double counting, label seeded demo records vs actual test provider confirmations. Owner CSV export using node:fs callback or async fs in real export flow; safe CSV escaping including spreadsheet formula prevention; avoid exposing unnecessary PII. No permanent files with sensitive data in Git. Sample seed transactions represent fictional demo data; no fabricated provider references presented as real Xendit payments.
