function invalid(message) {
    throw Object.assign(new Error(message), { code: "INVALID", publicMessage: message });
}

export function selectPages(totalPages, pageMode, pageRange) {
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 1000)
        invalid("Enter a total PDF page count from 1 to 1000.");
    if (pageMode === "all" && pageRange === undefined) return { pages: totalPages, pageRange: null };
    if (pageMode !== "custom" || typeof pageRange !== "string" || pageRange.length > 8000)
        invalid("Choose All pages or enter a custom page selection.");
    const selected = new Set(), ranges = [];
    for (const part of pageRange.split(",")) {
        const match = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(part.trim());
        if (!match) invalid("Enter page numbers or ranges separated by commas, such as 1-3, 5.");
        const first = Number(match[1]), last = Number(match[2] ?? match[1]);
        if (first < 1 || last < first || last > totalPages)
            invalid("Each range must run from a lower to a higher page within the PDF.");
        for (let page = first; page <= last; page++) {
            if (selected.has(page)) invalid("A page appears more than once in the selection.");
            selected.add(page);
        }
        ranges.push(first === last ? String(first) : first + "-" + last);
    }
    return { pages: selected.size, pageRange: ranges.join(", ") };
}

export function printDetails(order) {
    const selection = order.pageRange ? "Custom pages: " + order.pageRange : "All pages";
    return "Declared PDF pages: " + order.totalPages + " · " + selection + " · Pages to print per copy: " +
        order.pages + " · " + order.paperSize.toUpperCase() + " · " + (order.colorMode === "bw" ? "Black and white" : "Color") +
        " · Copies: " + order.copies + " · " + (order.bindingType === "none" ? "Unbound" : order.bindingType + " binding");
}
