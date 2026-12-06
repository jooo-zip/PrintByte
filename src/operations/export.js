import {readFile} from "node:fs";
import {promisify} from "node:util";
const read=promisify(readFile);
export function cell(value) {
    let text=String(value);
    if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
}
export async function salesCsv(report) {
    const header=await read(new URL("./sales-header.txt",import.meta.url),"utf8");
    return [header.trim(),...report.rows.map(row=>[row.orderId,row.source,row.amountCentavos,row.paidAt].map(cell).join(","))].join("\r\n")+"\r\n";
}
