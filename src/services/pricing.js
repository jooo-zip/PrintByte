import {selectPages} from "../../public/page-selection.js";

export function requireValue(ok, code, message) {
    if (!ok) throw Object.assign(new Error(message), { code, publicMessage: message });
}

export function validInteger(value, min, max) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
}

export function validateSpecs(input, order = false) {
    const legacy = input && Object.hasOwn(input, "pages");
    const fields = ["paperSize", "colorMode", "bindingType", "copies", ...(legacy ? ["pages"] : ["totalPages", "pageMode"])];
    if (!legacy && input?.pageMode === "custom") fields.push("pageRange");
    if (order) fields.push("filename");
    requireValue(input && fields.every(key => Object.hasOwn(input, key)) &&
        Object.keys(input).length === fields.length, "INVALID", "Supply exactly the requested fields.");
    requireValue(["short","a4","long"].includes(input.paperSize) && ["bw","color"].includes(input.colorMode)
        && ["none","soft","hard"].includes(input.bindingType), "INVALID", "Unknown print specification.");
    requireValue(validInteger(input.copies,1,100),
        "INVALID", "Enter 1–1000 pages and 1–100 copies as whole numbers.");
    if (order) requireValue(typeof input.filename === "string" && input.filename.trim().length > 0 &&
        [...input.filename.trim()].length <= 255 && !input.filename.includes("\0"), "INVALID", "Invalid filename.");
    const totalPages = legacy ? input.pages : input.totalPages;
    return {...input, totalPages, ...selectPages(totalPages, legacy ? "all" : input.pageMode, input.pageRange)};
}

export function price(db, input) {
    const paper = db.prepare("SELECT amount_centavos FROM pricing_rates WHERE active=1 AND paper_size=? AND color_mode=?")
        .get(input.paperSize,input.colorMode);
    const binding = db.prepare("SELECT amount_centavos FROM pricing_rates WHERE active=1 AND binding_type=?").get(input.bindingType);
    requireValue(paper && binding,"UNAVAILABLE","A requested rate is unavailable.");
    const totalCentavos = (paper.amount_centavos * input.pages + binding.amount_centavos) * input.copies;
    requireValue(Number.isSafeInteger(totalCentavos),"INVALID","Order total exceeds the supported range.");
    return {paperRateCentavos:paper.amount_centavos,bindingRateCentavos:binding.amount_centavos,totalCentavos,currency:"PHP"};
}
