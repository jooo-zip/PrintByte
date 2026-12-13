import { promisify } from "node:util";
import { strToU8, zip } from "fflate";
import { contentTypes, packageLinks, workbook, workbookLinks, styles } from "./sales-workbook-parts.js";

const pack = promisify(zip);
const sources = { seed: "Seeded demonstration", provider: "Xendit Test Mode" };
const manila = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});

function manilaSerial(timestamp) {
    const parts = Object.fromEntries(manila.formatToParts(new Date(timestamp)).map(({type, value}) => [type, value]));
    const local = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
    // Excel's 1900 date system has no timezone and places the Unix epoch at day 25569.
    return local / 86400000 + 25569;
}

function escapeXml(value) {
    return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function row(number, values, styleIds = [], height) {
    const cells = values.map((value, index) => {
        const ref = "ABCDE"[index] + number;
        const style = styleIds[index] ?? 0;
        const prefix = `<c r="${ref}" s="${style}"`;
        if (typeof value === "string") {
            return `${prefix} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
        }
        if (value === null) return `${prefix}/>`;
        const content = typeof value === "number"
            ? `<v>${value}</v>`
            : `<f>${escapeXml(value.formula)}</f><v>${value.result}</v>`;
        return `${prefix}>${content}</c>`;
    }).join("");
    const size = height ? ` ht="${height}" customHeight="1"` : "";
    return `<row r="${number}"${size}>${cells}</row>`;
}

const formula = (expression, result) => ({formula: expression, result});

export async function salesWorkbook(report) {
    const first = 12;
    const last = Math.max(first, first + report.rows.length - 1);
    const amounts = `E${first}:E${last}`;
    const sourceRange = `D${first}:D${last}`;
    const rows = [
        row(1, ["PRINTBYTE"], [1], 28),
        row(2, ["Daily Sales Report"], [2], 21),
        row(3, [`Report date  ${report.date}  ·  Philippine time (Asia/Manila)`], [3], 21),
        row(4, ["Seeded and Xendit Test Mode payments are demonstration data."], [3], 21),
        row(6, ["Sales summary", "Paid transactions", "Amount"], [2, 2, 2])
    ];

    for (const [number, source] of [[7, "seed"], [8, "provider"]]) {
        const subtotal = report[source];
        rows.push(row(number, [
            sources[source],
            formula(`COUNTIF(${sourceRange},A${number})`, subtotal.count),
            formula(`ROUND(SUMIF(${sourceRange},A${number},${amounts}),2)`, subtotal.totalCentavos / 100)
        ], [4, 0, 5]));
    }
    rows.push(row(9, [
        "Total recorded sales", formula(`COUNT(A${first}:A${last})`, report.count),
        formula(`ROUND(SUM(${amounts}),2)`, report.totalCentavos / 100)
    ], [6, 6, 7]));

    rows.push(row(11, ["Order Number", "Payment Date", "Payment Time", "Payment Source", "Amount"], [2, 2, 2, 2, 2]));
    for (const [index, payment] of report.rows.entries()) {
        const timestamp = manilaSerial(payment.paidAt);
        const detailStyles = index % 2 ? [12, 13, 14, 12, 15] : [8, 9, 10, 8, 11];
        rows.push(row(first + index, [
            payment.orderId, timestamp, timestamp, sources[payment.source], payment.amountCentavos / 100
        ], detailStyles));
    }

    const merges = ["A1:E1", "A2:E2", "A3:E3", "A4:E4"];
    if (!report.rows.length) {
        rows.push(row(13, ["No paid transactions for this date."]));
        merges.push("A13:E13");
    }
    rows.push(row(last + (report.rows.length ? 1 : 2), [
        "Grand total", null, null, null, formula("C9", report.totalCentavos / 100)
    ], [6, 6, 6, 6, 7]));

    const worksheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="11" topLeftCell="A12" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A12" sqref="A12"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="16"/>
<cols>${[24, 21, 20, 28, 19].map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>
<sheetData>${rows.join("")}</sheetData>
<autoFilter ref="A11:E${last}"/>
<mergeCells count="${merges.length}">${merges.map(ref => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>
</worksheet>`;

    const parts = {
        "[Content_Types].xml": contentTypes,
        "_rels/.rels": packageLinks,
        "xl/workbook.xml": workbook,
        "xl/_rels/workbook.xml.rels": workbookLinks,
        "xl/styles.xml": styles,
        "xl/worksheets/sheet1.xml": worksheet
    };
    const entries = Object.fromEntries(Object.entries(parts).map(([path, xml]) =>
        [path, strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml)]));
    return Buffer.from(await pack(entries, {level: 3}));
}
