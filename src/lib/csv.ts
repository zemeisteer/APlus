/** RFC 4180 CSV parser: quoted fields, "" escapes, newlines inside quotes, ; or , separators, BOM. */
export function parseCsv(text: string): string[][] {
  let s = text.replace(/^﻿/, "");
  const firstLine = s.slice(0, s.search(/\r?\n|$/));
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f); rows.push(row); row = []; f = "";
    } else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  s = "";
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const x = String(v);
    return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
