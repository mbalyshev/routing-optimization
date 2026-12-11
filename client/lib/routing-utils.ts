/* Types, constants and aggregation helpers for the Routing Optimization tab */

export const SITES = ["PDX", "HBG", "NLK", "ATL"] as const;
export type Site = (typeof SITES)[number];

export const SITE_COLORS: Record<string, string> = {
  PDX: "var(--chart-1)",
  HBG: "var(--chart-2)",
  NLK: "var(--chart-3)",
  ATL: "var(--chart-4)",
};

export type RouteClass = "Optimal" | "Acceptable" | "Misrouted" | "Split" | "Unmatched";
export const INV_CLASSES = ["Stock available", "Out of stock", "Not stocked", "Unknown"] as const;
export type InvClass = (typeof INV_CLASSES)[number];

export const INV_LABELS: Record<InvClass, string> = {
  "Stock available": "Stock available at preferred site",
  "Out of stock": "Preferred site out of stock",
  "Not stocked": "Not stocked at preferred site",
  Unknown: "Unknown (no inventory data)",
};

/* Plain identifiers for chart keys (spaces break chart series) */
export const INV_KEYS: Record<InvClass, string> = {
  "Stock available": "available",
  "Out of stock": "outOfStock",
  "Not stocked": "notStocked",
  Unknown: "unknown",
};

export const INV_COLORS: Record<InvClass, string> = {
  "Stock available": "oklch(0.6 0.2 25)",
  "Out of stock": "oklch(0.75 0.15 75)",
  "Not stocked": "oklch(0.6 0.12 255)",
  Unknown: "oklch(0.75 0.01 260)",
};

export type AggRow = {
  month: string;
  pref1: string | null;
  site: string;
  state: string | null;
  routeClass: string;
  invClass: string | null;
  orders: number;
  excessMiles: number;
};

export type ProductRow = {
  pref1: string;
  site: string;
  invClass: string;
  prodNumber: string;
  prodName: string | null;
  orders: number;
  units: number;
};

export type RoutingFilters = {
  pref1: string;
  site: string;
  state: string;
  invClass: string;
};

export const ALL = "__all__";

export const EMPTY_FILTERS: RoutingFilters = { pref1: ALL, site: ALL, state: ALL, invClass: ALL };

const isRouted = (r: AggRow) =>
  r.routeClass === "Optimal" || r.routeClass === "Acceptable" || r.routeClass === "Misrouted";
const isNonOpt = (r: AggRow) => r.routeClass === "Acceptable" || r.routeClass === "Misrouted";

/* pref1 / actual site / state filters apply everywhere; the inventory filter narrows non-optimal views */
export function applyFilters(rows: AggRow[], f: RoutingFilters): AggRow[] {
  return rows.filter(
    (r) =>
      (f.pref1 === ALL || r.pref1 === f.pref1) &&
      (f.site === ALL || r.site === f.site) &&
      (f.state === ALL || r.state === f.state)
  );
}

export function matchesInv(r: AggRow, f: RoutingFilters): boolean {
  return f.invClass === ALL || r.invClass === f.invClass;
}

export type Kpis = {
  shipped: number;
  routed: number;
  optimal: number;
  acceptable: number;
  misrouted: number;
  split: number;
  unmatched: number;
  nonOptimal: number;
  trueMisses: number;
  excessMiles: number;
  invCounts: Record<InvClass, number>;
};

export function computeKpis(rows: AggRow[], f: RoutingFilters): Kpis {
  const k: Kpis = {
    shipped: 0,
    routed: 0,
    optimal: 0,
    acceptable: 0,
    misrouted: 0,
    split: 0,
    unmatched: 0,
    nonOptimal: 0,
    trueMisses: 0,
    excessMiles: 0,
    invCounts: { "Stock available": 0, "Out of stock": 0, "Not stocked": 0, Unknown: 0 },
  };
  for (const r of rows) {
    k.shipped += r.orders;
    if (r.routeClass === "Split") k.split += r.orders;
    else if (r.routeClass === "Unmatched") k.unmatched += r.orders;
    else {
      k.routed += r.orders;
      if (r.routeClass === "Optimal") k.optimal += r.orders;
      if (r.routeClass === "Acceptable") k.acceptable += r.orders;
      if (r.routeClass === "Misrouted") k.misrouted += r.orders;
    }
    if (isNonOpt(r) && matchesInv(r, f)) {
      k.nonOptimal += r.orders;
      k.excessMiles += r.excessMiles;
      const inv = (r.invClass ?? "Unknown") as InvClass;
      k.invCounts[inv] = (k.invCounts[inv] ?? 0) + r.orders;
      if (inv === "Stock available") k.trueMisses += r.orders;
    }
  }
  return k;
}

export function pct(n: number, d: number): number | null {
  return d > 0 ? (n / d) * 100 : null;
}

/* Site matrix: rows = preferred (priority-1) site, columns = actual site */
export type MatrixRow = { pref1: string; cells: Record<string, number>; total: number };

export function buildMatrix(rows: AggRow[]): MatrixRow[] {
  return SITES.map((p) => {
    const cells: Record<string, number> = { PDX: 0, HBG: 0, NLK: 0, ATL: 0 };
    let total = 0;
    for (const r of rows) {
      if (!isRouted(r) || r.pref1 !== p) continue;
      cells[r.site] = (cells[r.site] ?? 0) + r.orders;
      total += r.orders;
    }
    return { pref1: p, cells, total };
  });
}

export type MonthPoint = {
  key: string;
  label: string;
  shipped: number;
  routed: number;
  optimal: number;
  p12: number;
  inv: Record<InvClass, number>;
};

export function buildMonthly(rows: AggRow[], f: RoutingFilters): MonthPoint[] {
  const m = new Map<string, MonthPoint>();
  for (const r of rows) {
    let p = m.get(r.month);
    if (!p) {
      p = {
        key: r.month,
        label: formatMonthKey(r.month),
        shipped: 0,
        routed: 0,
        optimal: 0,
        p12: 0,
        inv: { "Stock available": 0, "Out of stock": 0, "Not stocked": 0, Unknown: 0 },
      };
      m.set(r.month, p);
    }
    p.shipped += r.orders;
    if (!isRouted(r)) continue;
    p.routed += r.orders;
    if (r.routeClass === "Optimal") p.optimal += r.orders;
    if (r.routeClass !== "Misrouted") p.p12 += r.orders;
    if (isNonOpt(r) && matchesInv(r, f)) {
      const inv = (r.invClass ?? "Unknown") as InvClass;
      p.inv[inv] += r.orders;
    }
  }
  return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export type SiteRow = {
  site: string;
  demand: number;
  kept: number;
  rate: number | null;
  lost: number;
  inv: Record<InvClass, number>;
  shippedTotal: number;
};

export function buildSiteRows(rows: AggRow[], f: RoutingFilters): SiteRow[] {
  return SITES.map((s) => {
    const row: SiteRow = {
      site: s,
      demand: 0,
      kept: 0,
      rate: null,
      lost: 0,
      inv: { "Stock available": 0, "Out of stock": 0, "Not stocked": 0, Unknown: 0 },
      shippedTotal: 0,
    };
    for (const r of rows) {
      if (!isRouted(r)) continue;
      if (r.site === s) row.shippedTotal += r.orders;
      if (r.pref1 !== s) continue;
      row.demand += r.orders;
      if (r.routeClass === "Optimal") row.kept += r.orders;
      else if (matchesInv(r, f)) {
        row.lost += r.orders;
        const inv = (r.invClass ?? "Unknown") as InvClass;
        row.inv[inv] += r.orders;
      }
    }
    row.rate = pct(row.kept, row.demand);
    return row;
  });
}

export type StateRow = {
  state: string;
  shipped: number;
  routed: number;
  optimal: number;
  rate: number | null;
  p12Rate: number | null;
  topSite: string | null;
  topSiteShare: number | null;
  pref1: string | null;
};

export function buildStateRows(rows: AggRow[]): StateRow[] {
  const m = new Map<
    string,
    { shipped: number; routed: number; optimal: number; p12: number; sites: Record<string, number>; prefs: Record<string, number> }
  >();
  for (const r of rows) {
    const key = r.state ?? "Unknown";
    let s = m.get(key);
    if (!s) {
      s = { shipped: 0, routed: 0, optimal: 0, p12: 0, sites: {}, prefs: {} };
      m.set(key, s);
    }
    s.shipped += r.orders;
    s.sites[r.site] = (s.sites[r.site] ?? 0) + r.orders;
    if (isRouted(r)) {
      s.routed += r.orders;
      if (r.routeClass === "Optimal") s.optimal += r.orders;
      if (r.routeClass !== "Misrouted") s.p12 += r.orders;
      if (r.pref1) s.prefs[r.pref1] = (s.prefs[r.pref1] ?? 0) + r.orders;
    }
  }
  const top = (rec: Record<string, number>) => {
    let best: string | null = null;
    let n = 0;
    for (const [k, v] of Object.entries(rec)) if (v > n) [best, n] = [k, v];
    return { best, n };
  };
  return [...m.entries()]
    .map(([state, s]) => {
      const t = top(s.sites);
      return {
        state,
        shipped: s.shipped,
        routed: s.routed,
        optimal: s.optimal,
        rate: pct(s.optimal, s.shipped),
        p12Rate: pct(s.p12, s.shipped),
        topSite: t.best,
        topSiteShare: pct(t.n, s.shipped),
        pref1: top(s.prefs).best,
      };
    })
    .sort((a, b) => b.shipped - a.shipped);
}

export type ProductAgg = {
  prodNumber: string;
  prodName: string | null;
  pref1: string;
  invClass: string;
  orders: number;
  units: number;
  filledBy: Record<string, number>;
};

/* Collapse product rows across actual sites so each product+preferred site+reason is one row */
export function buildProductRows(rows: ProductRow[], f: RoutingFilters): ProductAgg[] {
  const m = new Map<string, ProductAgg>();
  for (const r of rows) {
    if (f.pref1 !== ALL && r.pref1 !== f.pref1) continue;
    if (f.site !== ALL && r.site !== f.site) continue;
    if (f.invClass !== ALL && r.invClass !== f.invClass) continue;
    const key = `${r.prodNumber}|${r.pref1}|${r.invClass}`;
    let p = m.get(key);
    if (!p) {
      p = { prodNumber: r.prodNumber, prodName: r.prodName, pref1: r.pref1, invClass: r.invClass, orders: 0, units: 0, filledBy: {} };
      m.set(key, p);
    }
    p.orders += r.orders;
    p.units += r.units;
    p.filledBy[r.site] = (p.filledBy[r.site] ?? 0) + r.orders;
  }
  return [...m.values()].sort((a, b) => b.orders - a.orders);
}

export function filledByLabel(rec: Record<string, number>): string {
  return Object.entries(rec)
    .sort((a, b) => b[1] - a[1])
    .map(([s, n]) => `${s} (${fmt(n)})`)
    .join(", ");
}

/* ---------- formatting ---------- */

export function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function fmtPct(n: number | null, digits = 1): string {
  if (n === null || !Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

export function fmtCompact(n: number): string {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function formatMonthKey(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
