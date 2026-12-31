import "server-only";
import { strToU8, zipSync } from "fflate";

/**
 * Minimal, dependency-light .xlsx writer (Office Open XML zipped with fflate).
 * Strings are written as inline strings, so cell text is never evaluated as a formula.
 */

export type CellStyle = "default" | "title" | "header" | "text" | "money" | "boldText" | "boldMoney" | "groupText" | "groupMoney" | "note" | "date";
export type Cell = string | number | null | undefined | { v: string | number; s: CellStyle };
export type SheetSpec = {
  name: string;
  rows: Cell[][];
  widths?: number[];
  /** Rows kept visible while scrolling (frozen from the top). */
  freezeRows?: number;
  /** Columns kept visible while scrolling sideways. */
  freezeCols?: number;
  /** Ranges like "A1:L1". */
  merges?: string[];
  /** Default style per column index, used when a cell has no explicit style. */
  columnStyles?: Record<number, CellStyle>;
};

const STYLE_INDEX: Record<CellStyle, number> = { default: 0, title: 1, header: 2, text: 3, money: 4, boldText: 5, boldMoney: 6, groupText: 7, groupMoney: 8, note: 9, date: 10 };

const BRAND = "FFBF3A2B";
const BRAND_SOFT = "FFFBEAE6";
const INK = "FF2D2422";
const MUTED = "FF78716C";

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd\-mm\-yyyy"/></numFmts>
<fonts count="5">
<font><sz val="11"/><color rgb="${INK}"/><name val="Calibri"/></font>
<font><b/><sz val="13"/><color rgb="${BRAND}"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="${INK}"/><name val="Calibri"/></font>
<font><i/><sz val="10"/><color rgb="${MUTED}"/><name val="Calibri"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="${BRAND}"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="${BRAND_SOFT}"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="${INK}"/></top><bottom style="double"><color rgb="${INK}"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="11">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="3" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** A "YYYY-MM-DD" day as a real Excel date, so the column sorts and filters by date. */
export function dateCell(day: string | null | undefined): Cell {
  return day ? { v: Date.parse(`${day.slice(0, 10)}T00:00:00Z`) / 86400000 + 25569, s: "date" } : null;
}

/** Escape XML text and drop characters that are illegal in XML 1.0. */
function esc(s: string) {
  return s
    .replace(/[^\u0009\u000A\u000D -퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function colName(i: number) {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Excel sheet names: max 31 chars, none of : \ / ? * [ ] */
function sheetName(name: string) {
  return name.replace(/[:\\/?*[\]]/g, " ").slice(0, 31).trim() || "Sheet1";
}

function sheetXml(spec: SheetSpec) {
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  out.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">');
  if (spec.freezeRows || spec.freezeCols) {
    const rows = spec.freezeRows ?? 0;
    const cols = spec.freezeCols ?? 0;
    const top = `${colName(cols)}${rows + 1}`;
    const pane = rows && cols ? "bottomRight" : rows ? "bottomLeft" : "topRight";
    out.push(
      `<sheetViews><sheetView workbookViewId="0"><pane${cols ? ` xSplit="${cols}"` : ""}${rows ? ` ySplit="${rows}"` : ""} topLeftCell="${top}" activePane="${pane}" state="frozen"/><selection pane="${pane}" activeCell="${top}" sqref="${top}"/></sheetView></sheetViews>`,
    );
  }
  if (spec.widths?.length) {
    out.push("<cols>");
    spec.widths.forEach((w, i) => out.push(`<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`));
    out.push("</cols>");
  }
  out.push("<sheetData>");
  spec.rows.forEach((row, r) => {
    out.push(`<row r="${r + 1}">`);
    row.forEach((cell, c) => {
      if (cell === null || cell === undefined || cell === "") return;
      const ref = `${colName(c)}${r + 1}`;
      const v = typeof cell === "object" ? cell.v : cell;
      const style = typeof cell === "object" ? cell.s : (spec.columnStyles?.[c] ?? "default");
      const s = STYLE_INDEX[style] ? ` s="${STYLE_INDEX[style]}"` : "";
      if (typeof v === "number" && Number.isFinite(v)) out.push(`<c r="${ref}"${s}><v>${v}</v></c>`);
      else out.push(`<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`);
    });
    out.push("</row>");
  });
  out.push("</sheetData>");
  if (spec.merges?.length) {
    out.push(`<mergeCells count="${spec.merges.length}">${spec.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`);
  }
  out.push('<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>');
  out.push("</worksheet>");
  return out.join("");
}

/** Builds a workbook (one sheet or several, in order) and returns the .xlsx bytes. */
export function buildXlsx(specs: SheetSpec | SheetSpec[], meta: { creator?: string; title?: string } = {}): Buffer {
  const sheets = Array.isArray(specs) ? specs : [specs];
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const names: string[] = [];
  for (const sh of sheets) {
    const base = sheetName(sh.name);
    let n = base;
    for (let k = 2; names.includes(n); k++) n = `${base.slice(0, 28)} ${k}`;
    names.push(n);
  }
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
    ),
    "docProps/core.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(meta.title ?? names[0]!)}</dc:title><dc:creator>${esc(meta.creator ?? "")}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(STYLES),
  };
  sheets.forEach((sh, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sh))));
  return Buffer.from(zipSync(files, { level: 6 }));
}
