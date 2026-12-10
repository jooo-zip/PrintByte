import {samplePdf} from "../src/db/sample-pdf.js";

// Browser-equivalent multipart form for local HTTP tests.
export function orderForm(specs, file = new Blob([samplePdf(1)], {type:"application/pdf"}), filename = "Example.pdf") {
    const form = new FormData();
    for (const [key,value] of Object.entries(specs)) form.append(key,String(value));
    if (file) form.append("document",file,filename);
    return form;
}
