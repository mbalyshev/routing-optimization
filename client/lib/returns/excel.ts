import writeExcelFile, { type Row } from "write-excel-file/browser";
import type { AutoshipShare, ProductAgg, RepeatCustomer } from "./aggregate";
import { toUtc } from "./model";

/* Shared cell helpers (also used by the full-report export) */
export const bold = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#EFF7F5" });
export const text = (value: string | null | undefined) => ({ value: value ?? "", type: String });
export const int = (value: number) => ({ value, type: Number, format: "#,##0" });
export const num = (value: number | null, format = "#,##0.00") =>
  value === null || !Number.isFinite(value) ? { value: "", type: String } : { value, type: Number, format };
export const usd = (value: number) => ({ value: Math.round(value * 100) / 100, type: Number, format: "$#,##0.00" });
export const date = (value: string) => ({ value: new Date(toUtc(value)), type: Date, format: "yyyy-mm-dd" });
export const dateOrBlank = (value: string | null | undefined) =>
  value && /^\d{4}-\d{2}-\d{2}/.test(value) ? date(value) : text(value);
export const pct = (value: number | null) =>
  value === null || !Number.isFinite(value) ? { value: "", type: String } : { value: value / 100, type: Number, format: "0.0%" };

/* IDs are written as text so Excel never turns them into numbers or scientific notation */
export async function exportRepeatCustomersXlsx(
  rows: RepeatCustomer[],
  start: string,
  end: string,
  autoship: { repeat: AutoshipShare; all: AutoshipShare }
) {
  const header = [
    "Vetsource customer ID",
    "Retail partner client ID",
    "ePost customer ID",
    "Customer (ship-to)",
    "State",
    "ZIP",
    "Returned packages",
    "Orders",
    "Autoship orders",
    "Autoship % of orders",
    "Est. COGS",
    "First scan",
    "Last scan",
    "Ship-from sites",
    "Products returned",
  ].map(bold);
  const data = [
    header,
    ...rows.map((c) => [
      text(c.vetsourceId),
      text(c.partnerClientId),
      text(c.id),
      text(c.name),
      text(c.state),
      text(c.zip),
      int(c.returns),
      int(c.orders),
      int(c.autoshipOrders),
      pct(c.autoshipPct),
      usd(c.cogs),
      date(c.first),
      date(c.last),
      text(c.sites),
      text(c.products),
    ]),
  ];
  const summary = [
    [bold("Autoship share of returned orders"), bold("Autoship orders"), bold("Orders with known status"), bold("Autoship %")],
    [text("Repeat-return customers"), int(autoship.repeat.autoship), int(autoship.repeat.known), pct(autoship.repeat.pct)],
    [text("All returned orders"), int(autoship.all.autoship), int(autoship.all.known), pct(autoship.all.pct)],
    [],
    [text(`Scan dates ${start} to ${end}. Home delivery = order created from an autoship; retail = partner flagged the item as autoship.`)],
    [text("Orders not found in the Vetsource or retail fulfillment systems have unknown status and are excluded.")],
  ];
  await writeExcelFile([
    {
      data: data as Row[],
      sheet: "Repeat customers",
      columns: [18, 20, 16, 26, 7, 8, 12, 9, 12, 14, 12, 12, 12, 14, 60].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
    {
      data: summary as Row[],
      sheet: "Autoship summary",
      columns: [34, 16, 22, 12].map((width) => ({ width })),
    },
  ]).toFile(`repeat-return-customers_${start}_to_${end}.xlsx`);
}

export async function exportRepeatProductsXlsx(rows: ProductAgg[], start: string, end: string) {
  const header = ["Product", "SKU", "Item type", "Returned packages", "Units", "Est. COGS"].map(bold);
  const data = [
    header,
    ...rows.map((p) => [text(p.name), text(p.num), text(p.type), int(p.packages), int(p.units), usd(p.cogs)]),
  ];
  await writeExcelFile(data, {
    columns: [60, 14, 10, 14, 10, 12].map((width) => ({ width })),
    sheet: "Repeat products",
    stickyRowsCount: 1,
  }).toFile(`repeat-return-products_${start}_to_${end}.xlsx`);
}
