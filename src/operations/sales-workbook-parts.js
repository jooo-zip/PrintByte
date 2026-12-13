// Static package metadata and styles for the single Daily Sales worksheet.
const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const packageNamespace = "http://schemas.openxmlformats.org/package/2006";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const contentTypePrefix = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export const contentTypes = `<Types xmlns="${packageNamespace}/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="${contentTypePrefix}.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="${contentTypePrefix}.styles+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${contentTypePrefix}.worksheet+xml"/>
</Types>`;

export const packageLinks = `<Relationships xmlns="${packageNamespace}/relationships">
<Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

export const workbookLinks = `<Relationships xmlns="${packageNamespace}/relationships">
<Relationship Id="rId1" Type="${relationships}/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="${relationships}/styles" Target="styles.xml"/>
</Relationships>`;

export const workbook = `<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}">
<bookViews><workbookView/></bookViews>
<sheets><sheet name="Daily Sales" sheetId="1" r:id="rId1"/></sheets>
<calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`;

// Style indices match the worksheet's style IDs. Columns are format, font, fill, border.
const formats = [
    [0, 0, 0, 0], // 0 Plain
    [0, 1, 2, 0], // 1 Title
    [0, 2, 2, 0], // 2 Navy header
    [0, 0, 3, 0], // 3 Report metadata
    [0, 3, 0, 0], [164, 0, 0, 0], // 4–5 Subtotal label and peso amount
    [0, 3, 4, 0], [164, 3, 4, 0], // 6–7 Highlighted totals
    [0, 0, 0, 1], [165, 0, 0, 1], [166, 0, 0, 1], [164, 0, 0, 1], // 8–11 Detail
    [0, 0, 3, 1], [165, 0, 3, 1], [166, 0, 3, 1], [164, 0, 3, 1] // 12–15 Alternating detail
];
const cellFormats = formats.map(([num, font, fill, border]) =>
    `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>`
).join("");

export const styles = `<styleSheet xmlns="${spreadsheet}">
<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;₱&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="mmm dd, yyyy"/><numFmt numFmtId="166" formatCode="hh:mm:ss AM/PM"/></numFmts>
<fonts count="4">
<font><sz val="11"/><color rgb="FF10263F"/><name val="Calibri"/></font>
<font><b/><sz val="19"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FF10263F"/><name val="Calibri"/></font>
</fonts>
<fills count="5">
<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
${["FF10263F", "FFEAF5F7", "FFCDEDEC"].map(rgb => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD5E3EB"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${formats.length}">${cellFormats}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
