import ExcelJS from "exceljs";
import { parseCsv } from "./csv";

export type Format = "csv" | "xlsx";
export const formatOf = (v: string | null): Format => (v === "xlsx" ? "xlsx" : "csv");

/** A cell a spreadsheet would run as a formula gets a leading apostrophe (CSV only; xlsx cells are typed text). */
const safe = (v: unknown) => {
  const x = String(v ?? "");
  return /^[=+\-@\t\r]/.test(x) ? "'" + x : x;
};

/** A download of rows as CSV (UTF-8 with BOM, opens in Excel) or as a real .xlsx workbook. */
export async function tableResponse(name: string, header: string[], rows: (string | number)[][], format: Format, sheet = "Sheet1") {
  const day = new Date().toISOString().slice(0, 10);
  if (format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    wb.creator = "A+ Academy";
    const ws = wb.addWorksheet(sheet.slice(0, 31));
    ws.addRow(header);
    ws.getRow(1).font = { bold: true };
    for (const r of rows) ws.addRow(r);
    ws.columns.forEach((c, i) => {
      const w = Math.max(header[i]?.length ?? 8, ...rows.slice(0, 300).map((r) => String(r[i] ?? "").length));
      c.width = Math.min(48, Math.max(8, w + 2));
    });
    ws.views = [{ state: "frozen", ySplit: 1 }];
    const buf = await wb.xlsx.writeBuffer();
    return new Response(new Uint8Array(buf as ArrayBuffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}-${day}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }
  const cell = (v: unknown) => '"' + safe(v).replace(/"/g, '""') + '"';
  const body = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

const pad = (n: number) => String(n).padStart(2, "0");

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((x) => x.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("error" in v) return "";
  }
  return String(v);
}

/** Reads the first sheet of an .xlsx, or a .csv file, into rows of text. */
export async function readTable(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (name.endsWith(".xlsx") || isZip) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const out: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let i = 1; i <= ws.columnCount; i++) cells.push(cellText(row.getCell(i).value).trim());
      if (cells.some((c) => c !== "")) out.push(cells);
    });
    return out;
  }
  return parseCsv(buf.toString("utf8")).map((r) => r.map((c) => c.trim()));
}
