import writeExcelFile from "write-excel-file/browser";
import type { ProductAgg, RepeatCustomer } from "./aggregate";
import { toUtc } from "./model";

const bold = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#EFF7F5" });
const text = (value: string | null | undefined) => ({ value: value ?? "", type: String });
const int = (value: number) => ({ value, type: Number, format: "#,##0" });
const usd = (value: number) => ({ value: Math.round(value * 100) / 100, type: Number, format: "$#,##0.00" });
const date = (value: string) => ({ value: new Date(toUtc(value)), type: Date, format: "yyyy-mm-dd" });

/* IDs are written as text so Excel never turns them into numbers or scientific notation */
export async function exportRepeatCustomersXlsx(rows: RepeatCustomer[], start: string, end: string) {
  const header = [
    "Vetsource customer ID",
    "Retail partner client ID",
    "ePost customer ID",
    "Customer (ship-to)",
    "State",
    "ZIP",
    "Returned packages",
    "Orders",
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
      usd(c.cogs),
      date(c.first),
      date(c.last),
      text(c.sites),
      text(c.products),
    ]),
  ];
  await writeExcelFile(data, {
    columns: [18, 20, 16, 26, 7, 8, 12, 9, 12, 12, 12, 14, 60].map((width) => ({ width })),
    sheet: "Repeat customers",
    stickyRowsCount: 1,
  }).toFile(`repeat-return-customers_${start}_to_${end}.xlsx`);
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
