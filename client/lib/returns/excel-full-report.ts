import writeExcelFile, { type Row, type Sheet, type FileContent } from "write-excel-file/browser";
import {
  autoshipShare,
  lagHistogram,
  repeatCustomers,
  timeSeries,
  type DimAgg,
  type Insight,
  type Kpis,
  type ProductAgg,
} from "./aggregate";
import { ALL, ITEM_TYPES, type Filters, type ReturnRow } from "./model";
import { bold, date, dateOrBlank, int, num, pct, text, usd } from "./excel";

type Dims = { carrier: DimAgg[]; site: DimAgg[]; state: DimAgg[]; zip3: DimAgg[] };

export type FullReportInput = {
  rows: ReturnRow[];
  filters: Filters;
  kpis: Kpis;
  insights: Insight[];
  products: ProductAgg[];
  dims: Dims;
};

const widths = (...w: number[]) => w.map((width) => ({ width }));
const filterLabel = (v: string, all = "All") => (v === ALL || v === "" ? all : v);
const autoshipLabel = (r: ReturnRow) =>
  r.order ? (r.order.autoship === null ? "Unknown" : r.order.autoship ? "Yes" : "No") : "";

function sheet(name: string, data: unknown[][], cols: { width: number }[], sticky = true): Sheet<FileContent> {
  return { sheet: name, data: data as Row[], columns: cols, ...(sticky ? { stickyRowsCount: 1 } : {}) };
}

function summarySheet({ rows, filters, kpis }: FullReportInput) {
  const repeatIds = new Set(repeatCustomers(rows).map((c) => c.id));
  const repeat = autoshipShare(rows.filter((r) => r.order?.customerId && repeatIds.has(r.order.customerId)));
  const all = autoshipShare(rows);
  const data = [
    [bold("Returns Trend Analysis — full report"), bold("")],
    [text("Generated"), text(new Date().toLocaleString("en-US"))],
    [],
    [bold("Filters applied"), bold("")],
    [text("Scanned from"), date(filters.start)],
    [text("Scanned to"), date(filters.end)],
    [text("Source tab"), text(filterLabel(filters.source))],
    [text("Item type"), text(filterLabel(filters.itemType))],
    [text("Item result"), text(filterLabel(filters.itemResult))],
    [text("Carrier"), text(filterLabel(filters.carrier, "All carriers"))],
    [text("Fulfillment center"), text(filterLabel(filters.site, "All sites"))],
    [text("State"), text(filterLabel(filters.state, "All states"))],
    [text("Match status"), text(filterLabel(filters.status))],
    [text("Search"), text(filters.search || "—")],
    [],
    [bold("Key metrics"), bold("")],
    [text("Return scans in range"), int(kpis.scans)],
    [text("Returned packages (distinct tracking #s)"), int(kpis.packages)],
    [text("Units returned (matched packages)"), int(kpis.units)],
    [text("Est. COGS impact"), usd(kpis.cogs)],
    [text("Cost on file for packages"), pct(kpis.cogsCoverage)],
    [text("Tracking #s matched in Snowflake"), int(kpis.matched)],
    [text("Snowflake match rate"), pct(kpis.matchRate)],
    [text("Avg days ship → return scan"), num(kpis.avgLag, "0.0")],
    [text("Median days ship → return scan"), num(kpis.medianLag, "0")],
    [],
    [bold("Autoship share"), bold("")],
    [text("All returned orders on autoship"), pct(all.pct)],
    [text("  Autoship orders / known status"), text(`${all.autoship} / ${all.known}`)],
    [text("Repeat-return customer orders on autoship"), pct(repeat.pct)],
    [text("  Autoship orders / known status"), text(`${repeat.autoship} / ${repeat.known}`)],
    [text("Orders with unknown autoship status (excluded)"), int(all.orders - all.known)],
  ];
  return sheet("Summary", data, widths(46, 26), false);
}

function insightsSheet({ insights }: FullReportInput) {
  const tone = { warn: "Warning", info: "Info", good: "Positive" } as const;
  return sheet(
    "Insights",
    [[bold("Type"), bold("Insight"), bold("Detail")], ...insights.map((i) => [text(tone[i.tone]), text(i.title), text(i.detail)])],
    widths(10, 60, 120)
  );
}

function trendSheet({ rows, filters }: FullReportInput, grain: "day" | "week") {
  const pts = timeSeries(rows, filters.start, filters.end, grain);
  return sheet(
    grain === "day" ? "Daily trend" : "Weekly trend",
    [
      [bold(grain === "day" ? "Scan date" : "Week starting (Mon)"), bold("Return scans"), bold("Est. COGS"), bold("Not found in Snowflake")],
      ...pts.map((p) => [date(p.key), int(p.scans), usd(p.cogs), int(p.notFound)]),
    ],
    widths(20, 14, 14, 22)
  );
}

function productsSheet({ products }: FullReportInput) {
  const sorted = [...products].sort((a, b) => b.cogs - a.cogs);
  const total = sorted.reduce((s, p) => s + p.cogs, 0);
  return sheet(
    "Products",
    [
      [bold("Product"), bold("SKU"), bold("Item type"), bold("Returned packages"), bold("Units"), bold("Est. COGS"), bold("Share of COGS")],
      ...sorted.map((p) => [text(p.name), text(p.num), text(p.type), int(p.packages), int(p.units), usd(p.cogs), pct(total > 0 ? (p.cogs / total) * 100 : null)]),
    ],
    widths(60, 14, 10, 16, 10, 14, 14)
  );
}

function itemTypeSheet({ rows }: FullReportInput) {
  const total = rows.length;
  const types = [...ITEM_TYPES, null] as const;
  return sheet(
    "Item type mix",
    [
      [bold("Item type"), bold("Return scans"), bold("Share"), bold("Est. COGS"), bold("Outcome")],
      ...types.map((t) => {
        const sub = rows.filter((r) => r.itemType === t);
        return [
          text(t ?? "Unknown (no order detail)"),
          int(sub.length),
          pct(total > 0 ? (sub.length / total) * 100 : null),
          usd(sub.reduce((s, r) => s + r.cogs, 0)),
          text("Pending triage"),
        ];
      }),
    ],
    widths(28, 14, 10, 14, 16)
  );
}

function dimSheet(name: string, label: string, list: DimAgg[], hasRate: boolean) {
  const header = [bold(label), bold("Returns"), bold("Share of returns"), bold("Est. COGS")];
  if (hasRate) header.push(bold("Shipped"), bold("Returns per 1,000 shipped"));
  return sheet(
    name,
    [
      header,
      ...list.map((d) => {
        const row = [text(d.name), int(d.returns), pct(d.share), usd(d.cogs)];
        if (hasRate) row.push(d.shipped === null ? text("") : int(d.shipped), num(d.per1k));
        return row;
      }),
    ],
    widths(24, 12, 16, 14, 14, 24)
  );
}

function lagSheet({ rows }: FullReportInput) {
  const buckets = lagHistogram(rows);
  const total = buckets.reduce((s, b) => s + b.packages, 0);
  return sheet(
    "Ship to scan lag",
    [
      [bold("Days from ship to return scan"), bold("Packages"), bold("Share")],
      ...buckets.map((b) => [text(b.bucket), int(b.packages), pct(total > 0 ? (b.packages / total) * 100 : null)]),
    ],
    widths(30, 12, 10)
  );
}

function repeatCustomersSheet({ rows }: FullReportInput) {
  const list = repeatCustomers(rows);
  return sheet(
    "Repeat customers",
    [
      [
        "Vetsource customer ID", "Retail partner client ID", "ePost customer ID", "Customer (ship-to)", "State", "ZIP",
        "Returned packages", "Orders", "Autoship orders", "Autoship % of orders", "Est. COGS", "First scan", "Last scan",
        "Ship-from sites", "Products returned",
      ].map(bold),
      ...list.map((c) => [
        text(c.vetsourceId), text(c.partnerClientId), text(c.id), text(c.name), text(c.state), text(c.zip),
        int(c.returns), int(c.orders), int(c.autoshipOrders), pct(c.autoshipPct), usd(c.cogs),
        date(c.first), date(c.last), text(c.sites), text(c.products),
      ]),
    ],
    widths(18, 20, 16, 26, 7, 8, 12, 9, 12, 14, 12, 12, 12, 14, 60)
  );
}

function repeatProductsSheet({ products }: FullReportInput) {
  const list = products.filter((p) => p.packages > 1).sort((a, b) => b.packages - a.packages || b.cogs - a.cogs);
  return sheet(
    "Repeat products",
    [
      ["Product", "SKU", "Item type", "Returned packages", "Units", "Est. COGS"].map(bold),
      ...list.map((p) => [text(p.name), text(p.num), text(p.type), int(p.packages), int(p.units), usd(p.cogs)]),
    ],
    widths(60, 14, 10, 16, 10, 14)
  );
}

/* Every return scan in the current filter, one row per scan. IDs and tracking numbers stay text. */
function detailSheet({ rows }: FullReportInput) {
  return sheet(
    "Return details",
    [
      [
        "Scan date", "Source tab", "Tracking # (scanned)", "Tracking # (normalized)", "Match status", "Order #", "Invoice",
        "Order date", "Ship date (PT)", "Days ship to scan", "Fulfillment center", "Carrier", "Vetsource customer ID",
        "Retail partner client ID", "ePost customer ID", "Customer (ship-to)", "State", "ZIP", "Order total", "Autoship",
        "Item type", "Products", "SKUs", "Units", "Est. COGS",
      ].map(bold),
      ...rows.map((r) => {
        const o = r.order;
        return [
          date(r.scanDate), text(r.source), text(r.rawTracking), text(r.key), text(r.status),
          text(o ? String(o.orderNum) : ""), text(o?.invoice), dateOrBlank(o?.orderDate), dateOrBlank(o?.shipDate),
          num(r.lagDays, "0"), text(o?.site), text(o?.carrier), text(o?.vetsourceCustomerId), text(o?.partnerClientId),
          text(o?.customerId), text(o?.customerName), text(o?.state), text(o?.zip), o?.total != null ? usd(o.total) : text(""),
          text(autoshipLabel(r)), text(r.itemType), text(r.items.map((i) => i.name).join("; ")),
          text(r.items.map((i) => i.num).join("; ")), r.units ? int(r.units) : text(""), r.cogs ? usd(r.cogs) : text(""),
        ];
      }),
    ],
    widths(12, 12, 28, 24, 20, 12, 12, 12, 14, 10, 16, 10, 16, 18, 16, 26, 7, 8, 12, 10, 10, 60, 20, 8, 12)
  );
}

export async function exportFullReturnsReport(input: FullReportInput) {
  const { filters, dims } = input;
  const sheets = [
    summarySheet(input),
    insightsSheet(input),
    trendSheet(input, "week"),
    trendSheet(input, "day"),
    productsSheet(input),
    itemTypeSheet(input),
    dimSheet("By carrier", "Carrier", dims.carrier, true),
    dimSheet("By fulfillment center", "Fulfillment center", dims.site, true),
    dimSheet("By state", "State", dims.state, true),
    dimSheet("By ZIP3", "ZIP3", dims.zip3, false),
    lagSheet(input),
    repeatCustomersSheet(input),
    repeatProductsSheet(input),
    detailSheet(input),
  ];
  await writeExcelFile(sheets).toFile(`returns-trend-full-report_${filters.start}_to_${filters.end}.xlsx`);
}
