// Seed-only fictional handout. All strings are ASCII, so offsets are byte offsets.
export function samplePdf(pages) {
    const kids = Array.from({length: pages}, (_, i) => (i + 5) + " 0 R");
    const text = "BT /F1 14 Tf 50 740 Td (PrintByte - fictional sample handout) Tj ET\n";
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Count " + pages + " /Kids [" + kids.join(" ") + "] >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Length " + text.length + " >>\nstream\n" + text + "endstream"
    ];
    for (let i = 0; i < pages; i++) {
        objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 4 0 R >>");
    }
    let pdf = "%PDF-1.4\n";
    const offsets = ["0000000000 65535 f \n"];
    for (const [index, object] of objects.entries()) {
        offsets.push(String(pdf.length).padStart(10, "0") + " 00000 n \n");
        pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
    }
    const xref = pdf.length;
    pdf += "xref\n0 " + offsets.length + "\n" + offsets.join("");
    pdf += "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    return Buffer.from(pdf, "ascii");
}
