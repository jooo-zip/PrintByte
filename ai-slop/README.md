# PrintByte - AI Slop Comparison

## 1. Purpose

This activity compares the original AI-generated website with the improved PrintByte application developed by Group 9.

The purpose is to demonstrate how the group reviewed, tested, and improved an initial AI-generated output to meet the actual case study requirements.

## 2. Original AI Prompt

Create a simple web-based print shop order form and price calculator in HTML, CSS and JavaScript for paper size, color, pages, copies and binding.

## 3. Original AI Output

The original AI-generated website contains:

- HTML-based printing order form
- Interactive pricing calculator
- Paper size and color selection
- Pages and copies controls
- Binding options
- Order review dialog
- Printable order slip
- Responsive interface

The original source files are preserved in the baseline directory without modifications.

## 4. Baseline Testing

Testing date: December 7, 2026

Testing method: Manual browser-based functional testing.

| Test | Expected Result | Actual Result | Status |
|---|---|---|---|
| Basic pricing | USD 2.00 | USD 2.00 | Passed |
| Pricing with binding | USD 6.00 | USD 6.00 | Passed |
| Invalid input handling | Invalid values prevented or corrected | All four scenarios passed | Passed |
| Order submission and persistence | Review and persistent order records | Print preview worked, but settings reset after refresh and no order history was available | Partial |
| Mobile usability | Usable at 390 x 844 | All six manual usability checks passed | Passed |

### Summary

- Passed: 4
- Partially passed: 1
- Testing activities: 5

Results are based on actual manual testing performed by Joseph.

### Isolated automated comparison — December 11, 2026

**VERIFIED locally.** Four baseline cases and four final-system cases passed, with zero failures or skips. The harness loads the preserved baseline HTML and JavaScript in headless Edge using a temporary copy and drives its number fields. For PrintByte it sends quote operations through the real SQLite worker with seeded rates in memory.

| A4 black-and-white scenario | Original calculator (USD) | PrintByte (PHP) |
|---|---|---|
| Ten pages, two copies, no binding | $2.00 at $0.10/page | ₱40.00 at ₱2.00/page |
| Same quantities, bound | $6.00 with spiral at $2.00/copy | ₱90.00 with soft binding at ₱25.00/copy |
| Custom pages 1–3, 5, 8–10 | Form accepts a page count only | Seven pages per copy, ₱78.00 with soft binding |
| Invalid and boundary inputs | Blank, zero, fractional and over-limit quantities hid the total and disabled review. Limits 1 and 9,999 were accepted. | The server rejected invalid quantities and overlapping ranges. Limits of 1–1,000 pages and 1–100 copies were accepted. |

Each amount uses that version’s configured currency, paper rate and binding option. Run the comparison from the repository root with Node 24 and Microsoft Edge, or set `PRINTBYTE_BROWSER` to a compatible Chromium executable. The filename keeps these eight cases outside the application’s default test discovery.

```sh
node --test --test-reporter=tap --test-reporter-destination=ai-slop/pricing-results.txt ai-slop/compare-pricing.mjs
```

[Comparison harness](compare-pricing.mjs) · [Recorded TAP output](pricing-results.txt)

## 5. Identified Limitations

The original AI output correctly performs basic pricing calculations and provides a responsive interface. However, it does not fully satisfy the broader PrintByte case study requirements.

Observed limitations include:

- Uses USD instead of Philippine pesos.
- Uses different printing rates and binding categories.
- Uses Letter and Legal paper size categories.
- Does not retain order specifications after refreshing.
- Does not provide order history in the tested interface.
- Does not demonstrate authentication, payment processing, printing queue management, or QR claim verification.

These limitations are evaluated relative to the final project requirements rather than treated as calculation errors.

## 6. Before-and-After Comparison

| Criteria | Original AI Baseline | Improved PrintByte |
|---|---|---|
| Currency | USD, calculated in cents. | Philippine pesos, calculated in centavos. |
| Pricing | Preset paper and binding rates. | Owners enter rates in pesos. The server stores integer centavos and saves a price snapshot with each order. |
| Validation | Browser checks for whole-number page and copy counts. | Customers declare the PDF page count and choose all pages or custom ranges. The server rejects overlaps and out-of-bounds pages and prices the selected pages per copy. |
| Data persistence | Settings reset on refresh. | SQLite stores orders and their price breakdown. |
| Authentication | Standalone form without sign-in. | Customer, staff, and owner accounts with role-based access. |
| Order management | Review dialog and printable order slip. | Customers upload a PDF and can retrieve it through a protected route. Staff and owners open eligible paid PDFs and enter the requested pages in the browser print dialog. |
| Payment integration | No payment step in the prototype. | Local tests mock settlement. On Render, order 37 settled for PHP 90.00 through hosted GCash in Xendit Test Mode. |
| Order tracking | The slip summarizes the current order. | Paid jobs enter a FIFO queue and progress through printing and collection. |
| Collection verification | No claim step in the prototype. | Staff can scan a Ready order’s QR using native detection or the locally served ZXing fallback, or enter the code manually. Completing the claim requires confirmation. |
| Business management | Rates are defined in the calculator script. | Owners manage staff and rates, view daily sales, and export CSV. |

### Instructor criteria (R08)

| Criterion | Original AI baseline | Improved PrintByte |
|---|---|---|
| Code structure | One HTML page, stylesheet, and browser script. | Role-specific pages backed by Express routes and a SQLite worker. |
| Readability | Named rate tables and a single update function make the estimate traceable. | Pricing and order rules are separate from the forms that display results. |
| Validation | Numeric fields enforce whole numbers from 1 to 9,999. | Server validates paper, color, binding, pages (1–1,000), and copies (1–100). |
| Error handling | Invalid counts hide the estimate and disable review. | The API returns validation errors. Collection can show a text code when QR generation fails. |
| Security | A local calculator with no account or stored customer record. | Session, role, and ownership checks guard stored orders and management actions. |
| Accessibility | Labeled controls, keyboard focus, and a live estimate. | Labeled forms, skip links, and status text. Formal accessibility audit pending. |
| Responsiveness | All six manual phone usability checks passed. | Eight page states fit desktop, tablet, and phone widths in the Batch 07 browser checks. |
| Performance | The browser calculates the estimate locally. | The server reads current rates for quotes. Comparative timing was not measured. |
| Tests | Four automated baseline cases passed. Joseph recorded four passes and one partial result in five historical manual activities. | 83 application tests passed locally. Representative manual Postman evidence covers health, authentication, pricing and order CRUD. |
| Documentation | The form explains its settings, sample prices, and USD estimate. | Project contracts, batch reports, and the architecture page describe the integrated workflow. |

## 7. Improved System Verification

The R06-A application run passed 83/83 tests with zero failures or skips using disposable databases and mocked providers. Representative manual Postman testing has committed screenshots for health, authentication, pricing and order CRUD. [Application evidence](../docs/test-results.txt) · [Postman collection and screenshots](../docs/postman/)

The integrated PrintByte application passed 69 automated tests with zero failures and skips during Batch 05.

**VERIFIED locally.** Joseph tested customer orders, staff queue transitions and one-time claims, and owner rate changes, daily sales, and CSV download. Raising the A4 black-and-white rate from 200 to 300 centavos moved the reference quote from PHP 90 to PHP 110. Restoring the rate returned the quote to PHP 90. The baseline’s USD results and the integrated PHP results each use their own configured rates and binding options. [Batch 05 manual evidence](../docs/handoffs/reports/BATCH_05.md)

Batch 07 verified the PHP 90 quote in a disposable browser session, reran the 69-test suite, and checked eight page states at desktop, tablet, and phone widths. Local automated settlement tests use a mocked provider. Actual integrated Xendit sandbox settlement, deployed HTTPS verification, and formal peer review were pending at Batch 07. [Batch 07 report](../docs/handoffs/reports/BATCH_07_UI_REFINEMENT.md) · [Full test output](../docs/test-results.txt)

## 8. Evidence

Original baseline source files are located in baseline/.

The copied files were verified against the original files using SHA-256 hashes. All three files matched.

**VERIFIED from the image files.** These historical Batch 07 comparison artifacts show the first screen of each version: the original calculator and the Batch 07 homepage. The baseline screenshots include the device toolbar and surrounding frame. Its displayed viewport settings match the final captures; the complete PNG dimensions differ.

| Viewport | Before (PNG dimensions) | After (PNG dimensions) |
|---|---|---|
| Desktop · 1366 × 768 | [1090 × 885](evidence/AI_SLOP_BEFORE_DESKTOP.png) | [1366 × 768](evidence/AI_SLOP_AFTER_DESKTOP.png) |
| Mobile · 390 × 844 | [1095 × 882](evidence/AI_SLOP_BEFORE_MOBILE.png) | [390 × 844](evidence/AI_SLOP_AFTER_MOBILE.png) |

The after images are byte-for-byte copies of the [Batch 07 desktop](../docs/evidence/batch07-home-desktop.png) and [mobile](../docs/evidence/batch07-home-mobile.png) evidence. The homepage footer links to `/comparison.html`. It serves four PNG copies from `public/comparison-images/`. The baseline source stays outside the public directory.

**Comparison page verification, December 8, 2026.** All four served PNGs matched their evidence files byte for byte. Edge loaded all four and displayed the comparison without horizontal overflow at 1366 × 768 and 390 × 844, including the expanded instructor table. Direct HTTP requests for the three baseline source files returned 404. The existing `npm test` suite passed all 69 tests with zero failures or skips, and the student UI acceptance script passed.

## 9. Conclusion

**R06-A verification, December 11, 2026.** Edge loaded all four historical comparison figures at 1366px and 390px widths. The expanded table showed all ten criteria and the page had no horizontal overflow. The served PNGs matched the stored evidence byte for byte. Each original baseline source URL under `/ai-slop/baseline/` returned HTTP 404. Both were pending at R06-A. On December 11, the reviewed revision ran on Render and settled a Test Mode payment. Joseph confirmed replay, cancellation and QR collection. [Deployment evidence](../docs/PROJECT_STATUS.md)

The original AI-generated website provided a useful starting point for the printing price calculator. Through requirements analysis, development, integration, and testing, the group improved it into a more complete print shop job order and pricing system.

The improvements demonstrate the importance of human review, business requirements, validation, database management, security, and software testing when using AI-generated code.
