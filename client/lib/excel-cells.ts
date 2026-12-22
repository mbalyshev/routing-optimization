import type { Row, Sheet, FileContent } from "write-excel-file/browser";

/* Shared cell helpers for Excel exports (write-excel-file) */

const toUtc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

export const bold = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#EFF7F5" });
export const text = (value: string | null | undefined) => ({ value: value ?? "", type: String });
export const int = (value: number) => ({ value, type: Number, format: "#,##0" });
export const num = (value: number | null, format = "#,##0.00") =>
  value === null || !Number.isFinite(value) ? { value: "", type: String } : { value, type: Number, format };
export const usd = (value: number) => ({ value: Math.round(value * 100) / 100, type: Number, format: "$#,##0.00" });
export const date = (value: string) => ({ value: new Date(toUtc(value)), type: Date, format: "yyyy-mm-dd" });
export const dateOrBlank = (value: string | null | undefined) =>
  value && /^\d{4}-\d{2}-\d{2}/.test(value) ? date(value) : text(value);
/* value is a percentage on a 0–100 scale */
export const pct = (value: number | null) =>
  value === null || !Number.isFinite(value) ? { value: "", type: String } : { value: value / 100, type: Number, format: "0.0%" };

export const widths = (...w: number[]) => w.map((width) => ({ width }));

export function sheet(name: string, data: unknown[][], cols: { width: number }[], sticky = true): Sheet<FileContent> {
  return { sheet: name, data: data as Row[], columns: cols, ...(sticky ? { stickyRowsCount: 1 } : {}) };
}
