import writeExcelFile from "write-excel-file/browser";
import { bold, int, num, pct as pctCell, sheet, text, widths } from "@/lib/excel-cells";
import {
  ALL,
  INV_CLASSES,
  INV_LABELS,
  SITES,
  filledByLabel,
  pct,
  type AggRow,
  type InvClass,
  type Kpis,
  type MatrixRow,
  type MonthPoint,
  type ProductAgg,
  type RoutingFilters,
  type SiteRow,
  type StateRow,
} from "@/lib/routing-utils";

type Unmatched = { zip3: string; state: string | null; orders: number };
type SnapCov = { site: string; firstDate: string | null; lastDate: string | null };
type Validation = {
  counts: { routeClass: string; orders: number }[];
  samples: {
    orderNum: string;
    orderDate: string | null;
    zip5: string | null;
    state: string | null;
    pref1: string | null;
    site: string | null;
    invClass: string | null;
    excessMiles: number | null;
    prodNumber: string | null;
    prodName: string | null;
    qty: number | null;
    prefOnHand: number | null;
    lineClass: string | null;
  }[];
};

export type RoutingReportInput = {
  range: { startDate: string; endDate: string };
  filters: RoutingFilters;
  rows: AggRow[];
  kpis: Kpis;
  matrix: MatrixRow[];
  months: MonthPoint[];
  siteRows: SiteRow[];
  stateRows: StateRow[];
  productRows: ProductAgg[];
  productsCapped: boolean;
  unmatched: Unmatched[];
  snapCoverage: SnapCov[];
  priorityCount: number;
  validation: { day: string; data: Validation } | null;
};

const label = (v: string, all: string) => (v === ALL ? all : v);
const invLabel = (v: string | null) => INV_LABELS[(v ?? "Unknown") as InvClass] ?? v ?? "";

function summarySheet(i: RoutingReportInput) {
  const k = i.kpis;
  const known = k.nonOptimal - k.invCounts.Unknown;
  const data = [
    [bold("Routing Optimization — full report"), bold("")],
    [text("Generated"), text(new Date().toLocaleString("en-US"))],
    [],
    [bold("Filters applied"), bold("")],
    [text("Ship date from"), text(i.range.startDate)],
    [text("Ship date to"), text(i.range.endDate)],
    [text("Priority-1 site"), text(label(i.filters.pref1, "All sites"))],
    [text("Actual site"), text(label(i.filters.site, "All sites"))],
    [text("State"), text(label(i.filters.state, "All states"))],
    [text("Inventory reason"), text(i.filters.invClass === ALL ? "All reasons" : invLabel(i.filters.invClass))],
    [],
    [bold("Key metrics"), bold("")],
    [text("Shipped orders"), int(k.shipped)],
    [text("Optimization rate (priority-1 site)"), pctCell(pct(k.optimal, k.shipped))],
    [text("Priority 1 or 2 rate"), pctCell(pct(k.optimal + k.acceptable, k.shipped))],
    [text("Optimal orders (P1)"), int(k.optimal)],
    [text("Acceptable orders (P2)"), int(k.acceptable)],
    [text("Misrouted orders (P3/P4)"), int(k.misrouted)],
    [text("Non-optimal orders"), int(k.nonOptimal)],
    [text("True routing misses (stock was available)"), int(k.trueMisses)],
    [text("True misses % of non-optimal with known inventory"), pctCell(pct(k.trueMisses, known))],
    [text("Excess miles (straight-line)"), int(k.excessMiles)],
    [text("Excess miles per non-optimal order"), num(k.nonOptimal > 0 ? k.excessMiles / k.nonOptimal : null, "#,##0")],
    [],
    [bold("Non-optimal orders by inventory reason"), bold("")],
    ...INV_CLASSES.map((c) => [text(INV_LABELS[c]), int(k.invCounts[c])]),
    [],
    [bold("Data coverage"), bold("")],
    [text("Classified orders"), int(k.routed)],
    [text("Classified share of shipped"), pctCell(pct(k.routed, k.shipped))],
    [text("Orders with ZIP3 not in routing list"), int(k.unmatched)],
    [text("ZIP3s loaded in routing list"), int(i.priorityCount)],
    [text("Split shipments (multiple sites)"), int(k.split)],
    [text("Non-optimal orders with unknown inventory"), int(k.invCounts.Unknown)],
    ...i.snapCoverage.map((s) => [text(`Inventory snapshots — ${s.site}`), text(`${s.firstDate ?? "—"} to ${s.lastDate ?? "—"}`)]),
  ];
  return sheet("Summary", data, widths(50, 26), false);
}

function matrixSheet({ matrix }: RoutingReportInput) {
  return sheet(
    "Site matrix",
    [
      [bold("Priority-1 site ↓ / Actual site →"), ...SITES.map(bold), bold("Total"), bold("Kept at P1 %")],
      ...matrix.map((m) => [
        text(m.pref1),
        ...SITES.map((s) => int(m.cells[s] ?? 0)),
        int(m.total),
        pctCell(pct(m.cells[m.pref1] ?? 0, m.total)),
      ]),
    ],
    widths(30, 10, 10, 10, 10, 12, 14)
  );
}

function monthlySheet({ months }: RoutingReportInput) {
  return sheet(
    "Monthly trend",
    [
      [
        bold("Month"), bold("Shipped"), bold("Classified"), bold("Optimal"), bold("Optimization rate"), bold("P1 or P2 rate"),
        ...INV_CLASSES.map((c) => bold(`Non-optimal: ${c}`)),
      ],
      ...months.map((m) => [
        text(m.label), int(m.shipped), int(m.routed), int(m.optimal), pctCell(pct(m.optimal, m.shipped)), pctCell(pct(m.p12, m.shipped)),
        ...INV_CLASSES.map((c) => int(m.inv[c])),
      ]),
    ],
    widths(12, 12, 12, 12, 16, 14, 26, 26, 26, 22)
  );
}

function sitesSheet({ siteRows }: RoutingReportInput) {
  return sheet(
    "By site",
    [
      [
        "Priority-1 site", "Should have received", "Kept", "Optimization rate", "Lost", "Out of stock", "Not stocked",
        "Stock was available", "Unknown", "Total shipped by site",
      ].map(bold),
      ...siteRows.map((r) => [
        text(r.site), int(r.demand), int(r.kept), pctCell(r.rate), int(r.lost), int(r.inv["Out of stock"]),
        int(r.inv["Not stocked"]), int(r.inv["Stock available"]), int(r.inv.Unknown), int(r.shippedTotal),
      ]),
    ],
    widths(16, 20, 12, 16, 12, 14, 12, 18, 12, 20)
  );
}

function productsSheet({ productRows, productsCapped }: RoutingReportInput) {
  const data: unknown[][] = [
    ["Product number", "Product", "Reason", "Preferred site", "Filled by", "Rerouted orders", "Units"].map(bold),
    ...productRows.map((r) => [
      text(r.prodNumber), text(r.prodName), text(invLabel(r.invClass)), text(r.pref1), text(filledByLabel(r.filledBy)),
      int(r.orders), int(r.units),
    ]),
  ];
  if (productsCapped) data.push([], [text("Note: limited to the top 400 product/site/reason combinations returned by Snowflake.")]);
  return sheet("Rerouted products", data, widths(16, 60, 34, 14, 30, 16, 10));
}

function statesSheet({ stateRows }: RoutingReportInput) {
  return sheet(
    "By state",
    [
      ["State", "Shipped orders", "Classified", "Optimal", "Optimization rate", "P1 or P2 rate", "Usual preferred site", "Most common actual site", "Share of state"].map(bold),
      ...stateRows.map((r) => [
        text(r.state), int(r.shipped), int(r.routed), int(r.optimal), pctCell(r.rate), pctCell(r.p12Rate),
        text(r.pref1), text(r.topSite), pctCell(r.topSiteShare),
      ]),
    ],
    widths(10, 16, 12, 12, 16, 14, 20, 22, 14)
  );
}

function unmatchedSheet({ unmatched }: RoutingReportInput) {
  return sheet(
    "Missing ZIP3s",
    [[bold("ZIP3"), bold("State"), bold("Shipped orders")], ...unmatched.map((r) => [text(r.zip3), text(r.state), int(r.orders)])],
    widths(10, 10, 16)
  );
}

/* Every aggregated row behind the page (month × preferred site × actual site × state × class × reason) */
function detailSheet({ rows }: RoutingReportInput) {
  return sheet(
    "Routing detail",
    [
      ["Month", "Priority-1 site", "Actual site", "State", "Route class", "Inventory reason", "Orders", "Excess miles"].map(bold),
      ...[...rows]
        .sort((a, b) => a.month.localeCompare(b.month) || b.orders - a.orders)
        .map((r) => [
          text(r.month), text(r.pref1), text(r.site), text(r.state), text(r.routeClass),
          text(r.invClass ? invLabel(r.invClass) : ""), int(r.orders), int(Math.round(r.excessMiles)),
        ]),
    ],
    widths(10, 16, 12, 8, 14, 34, 10, 14)
  );
}

function validationSheet(v: NonNullable<RoutingReportInput["validation"]>) {
  const total = v.data.counts.reduce((s, c) => s + c.orders, 0);
  return sheet(
    "Spot check",
    [
      [bold(`One-day spot check — ${v.day}`), bold("Orders"), bold("Share")],
      ...v.data.counts.map((c) => [text(c.routeClass), int(c.orders), pctCell(pct(c.orders, total))]),
      [text("Total shipped"), int(total), text("")],
      [],
      ["Order", "Order date", "ZIP", "State", "P1 site", "Actual site", "Excess miles", "Product #", "Product", "Qty", "On hand at P1", "Line result", "Order result"].map(bold),
      ...v.data.samples.map((s) => [
        text(s.orderNum), text(s.orderDate), text(s.zip5), text(s.state), text(s.pref1), text(s.site), num(s.excessMiles, "#,##0"),
        text(s.prodNumber), text(s.prodName), num(s.qty, "0"), s.prefOnHand === null ? text("none") : int(s.prefOnHand),
        text(s.lineClass), text(s.invClass),
      ]),
    ],
    widths(34, 12, 10, 8, 10, 12, 12, 14, 50, 8, 14, 16, 16),
    false
  );
}

export async function exportRoutingReport(input: RoutingReportInput) {
  const sheets = [
    summarySheet(input),
    matrixSheet(input),
    monthlySheet(input),
    sitesSheet(input),
    productsSheet(input),
    statesSheet(input),
    unmatchedSheet(input),
    detailSheet(input),
  ];
  if (input.validation) sheets.push(validationSheet(input.validation));
  await writeExcelFile(sheets).toFile(`routing-optimization-full-report_${input.range.startDate}_to_${input.range.endDate}.xlsx`);
}
