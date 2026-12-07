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
| Currency | USD | Philippine pesos |
| Pricing | Preset rates | Owner-managed rates |
| Validation | Basic input validation | Client-side and server-side validation |
| Data persistence | Settings reset after refresh | SQLite database |
| Authentication | Not demonstrated | Customer, staff, and owner accounts |
| Order management | Review and printable slip | Create, edit, cancel, and delete orders |
| Payment integration | Not demonstrated | Xendit Test Mode integration |
| Order tracking | Not demonstrated | FIFO queue and status transitions |
| Collection verification | Not demonstrated | One-time claim code and QR generation |
| Business management | Not demonstrated | Staff management, pricing, sales reports, and CSV export |

## 7. Improved System Verification

The integrated PrintByte application passed 69 automated tests with zero failures and skips during Batch 05.

Manual functional testing was also completed for customer, staff, and owner workflows.

Actual integrated Xendit sandbox settlement and deployed HTTPS verification remain pending at the time of writing.

## 8. Evidence

Original baseline source files are located in baseline/.

The copied files were verified against the original files using SHA-256 hashes. All three files matched.

Before-and-after desktop and mobile screenshots will be included in the evidence directory.

Final UI screenshots remain pending until Batch 07 is completed.

## 9. Conclusion

The original AI-generated website provided a useful starting point for the printing price calculator. Through requirements analysis, development, integration, and testing, the group improved it into a more complete print shop job order and pricing system.

The improvements demonstrate the importance of human review, business requirements, validation, database management, security, and software testing when using AI-generated code.
