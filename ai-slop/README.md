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
| Pricing | Preset paper and binding rates. | Owner-managed rates with a price snapshot on each order. |
| Validation | Browser checks for whole-number page and copy counts. | Browser and server checks for specifications and permitted order changes. |
| Data persistence | Settings reset on refresh. | SQLite stores orders and their price breakdown. |
| Authentication | Standalone form without sign-in. | Customer, staff, and owner accounts with role-based access. |
| Order management | Review dialog and printable order slip. | Order history and controls to edit, cancel, or delete eligible orders. |
| Payment integration | No payment step in the prototype. | Xendit Test Mode adapter. Integrated settlement has local mock coverage only. |
| Order tracking | The slip summarizes the current order. | Paid jobs enter a FIFO queue and progress through printing and collection. |
| Collection verification | No claim step in the prototype. | Ready orders have a one-time claim code and a QR image with a text fallback. |
| Business management | Rates are defined in the calculator script. | Owners manage staff and rates, view daily sales, and export CSV. |

### Instructor criteria (R08)

| Criterion | Original AI baseline | Improved PrintByte |
|---|---|---|
| Structure | One HTML page, stylesheet, and browser script. | Role-specific pages backed by Express routes and a SQLite worker. |
| Readability | Named rate tables and a single update function make the estimate traceable. | Pricing and order rules are separate from the forms that display results. |
| Validation | Numeric fields enforce whole numbers from 1 to 9,999. | Server validates paper, color, binding, pages (1–1,000), and copies (1–100). |
| Error handling | Invalid counts hide the estimate and disable review. | The API returns validation errors. Collection can show a text code when QR generation fails. |
| Security | A local calculator with no account or stored customer record. | Session, role, and ownership checks guard stored orders and management actions. |
| Accessibility | Labeled controls, keyboard focus, and a live estimate. | Labeled forms, skip links, and status text. Formal accessibility audit pending. |
| Responsiveness | All six manual phone usability checks passed. | Eight page states fit desktop, tablet, and phone widths in the Batch 07 browser checks. |
| Performance | The browser calculates the estimate locally. | The server reads current rates for quotes. Comparative timing was not measured. |
| Tests | Joseph recorded four passes and one partial result in five manual activities. | 69 automated tests passed locally. The student UI acceptance script also passed in Batch 07. |
| Documentation | The form explains its settings, sample prices, and USD estimate. | Project contracts, batch reports, and the architecture page describe the integrated workflow. |

## 7. Improved System Verification

The integrated PrintByte application passed 69 automated tests with zero failures and skips during Batch 05.

**VERIFIED locally.** Joseph tested customer orders, staff queue transitions and one-time claims, and owner rate changes, daily sales, and CSV download. Raising the A4 black-and-white rate from 200 to 300 centavos moved the reference quote from PHP 90 to PHP 110. Restoring the rate returned the quote to PHP 90. The baseline’s USD results and the integrated PHP results each use their own configured rates and binding options. [Batch 05 manual evidence](../docs/handoffs/reports/BATCH_05.md)

Batch 07 verified the PHP 90 quote in a disposable browser session, reran the 69-test suite, and checked eight page states at desktop, tablet, and phone widths. Local automated settlement tests use a mocked provider. Actual integrated Xendit sandbox settlement, deployed HTTPS verification, and formal peer review remain pending. [Batch 07 report](../docs/handoffs/reports/BATCH_07_UI_REFINEMENT.md) · [Full test output](../docs/test-results.txt)

## 8. Evidence

Original baseline source files are located in baseline/.

The copied files were verified against the original files using SHA-256 hashes. All three files matched.

**VERIFIED from the image files.** These captures show the first screen of each version: the original calculator and the Batch 07 homepage. The baseline screenshots include the device toolbar and surrounding frame. Its displayed viewport settings match the final captures; the complete PNG dimensions differ.

| Viewport | Before (PNG dimensions) | After (PNG dimensions) |
|---|---|---|
| Desktop · 1366 × 768 | [1090 × 885](evidence/AI_SLOP_BEFORE_DESKTOP.png) | [1366 × 768](evidence/AI_SLOP_AFTER_DESKTOP.png) |
| Mobile · 390 × 844 | [1095 × 882](evidence/AI_SLOP_BEFORE_MOBILE.png) | [390 × 844](evidence/AI_SLOP_AFTER_MOBILE.png) |

The after images are byte-for-byte copies of the [Batch 07 desktop](../docs/evidence/batch07-home-desktop.png) and [mobile](../docs/evidence/batch07-home-mobile.png) evidence. The homepage footer links to `/comparison.html`. It serves four PNG copies from `public/comparison-images/`. The baseline source stays outside the public directory.

**Comparison page verification, December 8, 2026.** All four served PNGs matched their evidence files byte for byte. Edge loaded all four and displayed the comparison without horizontal overflow at 1366 × 768 and 390 × 844, including the expanded instructor table. Direct HTTP requests for the three baseline source files returned 404. The existing `npm test` suite passed all 69 tests with zero failures or skips, and the student UI acceptance script passed.

## 9. Conclusion

The original AI-generated website provided a useful starting point for the printing price calculator. Through requirements analysis, development, integration, and testing, the group improved it into a more complete print shop job order and pricing system.

The improvements demonstrate the importance of human review, business requirements, validation, database management, security, and software testing when using AI-generated code.
