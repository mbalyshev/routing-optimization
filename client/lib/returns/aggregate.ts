import { addDays, daysBetween, toUtc, type ItemType, type ReturnRow } from "./model";

export type Kpis = {
  scans: number;
  packages: number;
  units: number;
  cogs: number;
  cogsCoverage: number | null;
  matched: number;
  withKey: number;
  matchRate: number | null;
  avgLag: number | null;
  medianLag: number | null;
};

export function computeKpis(rows: ReturnRow[]): Kpis {
  const keys = new Set<string>();
  const matchedKeys = new Set<string>();
  let units = 0;
  let cogs = 0;
  let cogsKnown = 0;
  const lags: number[] = [];
  for (const r of rows) {
    if (r.key) keys.add(r.key);
    if (r.status === "Matched") {
      matchedKeys.add(r.key as string);
      units += r.units;
      cogs += r.cogs;
      if (r.cogsKnown) cogsKnown++;
      if (r.lagDays !== null && r.lagDays >= 0) lags.push(r.lagDays);
    }
  }
  const matchedRows = rows.filter((r) => r.status === "Matched").length;
  lags.sort((a, b) => a - b);
  return {
    scans: rows.length,
    packages: keys.size,
    units,
    cogs,
    cogsCoverage: matchedRows > 0 ? (cogsKnown / matchedRows) * 100 : null,
    matched: matchedKeys.size,
    withKey: keys.size,
    matchRate: keys.size > 0 ? (matchedKeys.size / keys.size) * 100 : null,
    avgLag: lags.length ? lags.reduce((s, n) => s + n, 0) / lags.length : null,
    medianLag: lags.length ? lags[Math.floor(lags.length / 2)] : null,
  };
}

/* ---------- time series ---------- */

export type Grain = "day" | "week";
export type TimePoint = { label: string; key: string; scans: number; cogs: number; notFound: number };

const weekStart = (d: string) => {
  const dow = new Date(toUtc(d)).getUTCDay(); // 0 = Sun
  return addDays(d, -((dow + 6) % 7)); // Monday
};

export function timeSeries(rows: ReturnRow[], start: string, end: string, grain: Grain): TimePoint[] {
  const bucket = (d: string) => (grain === "day" ? d : weekStart(d));
  const map = new Map<string, TimePoint>();
  for (let d = bucket(start); d <= end; d = addDays(d, grain === "day" ? 1 : 7)) {
    const label = new Date(toUtc(d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    map.set(d, { key: d, label, scans: 0, cogs: 0, notFound: 0 });
  }
  for (const r of rows) {
    const p = map.get(bucket(r.scanDate));
    if (!p) continue;
    p.scans++;
    p.cogs += r.cogs;
    if (r.status === "Not Found in Snowflake") p.notFound++;
  }
  return Array.from(map.values()).map((p) => ({ ...p, cogs: Math.round(p.cogs) }));
}

/* ---------- products ---------- */

export type ProductAgg = { id: number; num: string; name: string; type: ItemType; packages: number; units: number; cogs: number };

export function topProducts(rows: ReturnRow[]): ProductAgg[] {
  const map = new Map<number, ProductAgg>();
  for (const r of rows) {
    for (const i of r.items) {
      const p = map.get(i.productId) ?? { id: i.productId, num: i.num, name: i.name, type: i.type, packages: 0, units: 0, cogs: 0 };
      p.packages++;
      p.units += i.qty;
      p.cogs += i.qty * (i.unitCost ?? 0);
      map.set(i.productId, p);
    }
  }
  return Array.from(map.values());
}

/* ---------- breakdowns with outbound baseline ---------- */

export type BaselineRow = { site: string; car: string; st: string | null; n: number };
export type DimAgg = { name: string; returns: number; cogs: number; shipped: number | null; per1k: number | null; share: number };

export function breakdown(
  rows: ReturnRow[],
  pick: (r: ReturnRow) => string | null,
  baseline: BaselineRow[] | undefined,
  basePick: ((b: BaselineRow) => string | null) | null
): DimAgg[] {
  const matched = rows.filter((r) => r.status === "Matched");
  const map = new Map<string, { returns: number; cogs: number }>();
  for (const r of matched) {
    const k = pick(r) ?? "Unknown";
    const a = map.get(k) ?? { returns: 0, cogs: 0 };
    a.returns++;
    a.cogs += r.cogs;
    map.set(k, a);
  }
  const base = new Map<string, number>();
  if (baseline && basePick) {
    for (const b of baseline) {
      const k = basePick(b) ?? "Unknown";
      base.set(k, (base.get(k) ?? 0) + b.n);
    }
  }
  const total = matched.length;
  return Array.from(map.entries())
    .map(([name, a]) => {
      const shipped = basePick ? base.get(name) ?? null : null;
      return {
        name,
        returns: a.returns,
        cogs: a.cogs,
        shipped,
        per1k: shipped ? (a.returns / shipped) * 1000 : null,
        share: total > 0 ? (a.returns / total) * 100 : 0,
      };
    })
    .sort((x, y) => y.returns - x.returns);
}

/* ---------- lag histogram ---------- */

export const LAG_BUCKETS = ["0–7", "8–14", "15–21", "22–30", "31–45", "46–60", "61–90", "90+"] as const;
const LAG_EDGES = [7, 14, 21, 30, 45, 60, 90];

export function lagHistogram(rows: ReturnRow[]) {
  const counts = LAG_BUCKETS.map((b) => ({ bucket: b as string, packages: 0 }));
  for (const r of rows) {
    if (r.lagDays === null || r.lagDays < 0) continue;
    const idx = LAG_EDGES.findIndex((e) => r.lagDays! <= e);
    counts[idx === -1 ? counts.length - 1 : idx].packages++;
  }
  return counts;
}

/* ---------- repeats ---------- */

export type RepeatCustomer = {
  id: string; // ePost customer (payment owner) ID
  vetsourceId: string | null; // Vetsource customer ID (home delivery)
  partnerClientId: string | null; // retail partner's client ID
  name: string;
  returns: number;
  orders: number;
  autoshipOrders: number;
  knownOrders: number; // orders with a known autoship status
  autoshipPct: number | null;
  cogs: number;
  first: string;
  last: string;
  state: string | null;
  zip: string | null;
  sites: string;
  products: string;
};

export function repeatCustomers(rows: ReturnRow[]): RepeatCustomer[] {
  type Acc = Omit<RepeatCustomer, "sites" | "products" | "autoshipOrders" | "knownOrders" | "autoshipPct"> & {
    orderSet: Set<number>;
    autoshipSet: Set<number>;
    knownSet: Set<number>;
    siteSet: Set<string>;
    productSet: Set<string>;
  };
  const map = new Map<string, Acc>();
  for (const r of rows) {
    const o = r.order;
    if (!o?.customerId) continue;
    const c: Acc =
      map.get(o.customerId) ??
      {
        id: o.customerId,
        vetsourceId: null,
        partnerClientId: null,
        name: o.customerName ?? "—",
        returns: 0,
        orders: 0,
        cogs: 0,
        first: r.scanDate,
        last: r.scanDate,
        state: o.state,
        zip: o.zip,
        orderSet: new Set<number>(),
        autoshipSet: new Set<number>(),
        knownSet: new Set<number>(),
        siteSet: new Set<string>(),
        productSet: new Set<string>(),
      };
    c.returns++;
    c.orderSet.add(o.orderNum);
    if (o.autoship !== null) c.knownSet.add(o.orderNum);
    if (o.autoship) c.autoshipSet.add(o.orderNum);
    c.siteSet.add(o.site);
    for (const i of r.items) c.productSet.add(i.name);
    c.cogs += r.cogs;
    c.vetsourceId = c.vetsourceId ?? o.vetsourceCustomerId;
    c.partnerClientId = c.partnerClientId ?? o.partnerClientId;
    if (r.scanDate < c.first) c.first = r.scanDate;
    if (r.scanDate > c.last) c.last = r.scanDate;
    map.set(o.customerId, c);
  }
  return Array.from(map.values())
    .filter((c) => c.returns > 1)
    .map(({ orderSet, autoshipSet, knownSet, siteSet, productSet, ...c }) => ({
      ...c,
      orders: orderSet.size,
      autoshipOrders: autoshipSet.size,
      knownOrders: knownSet.size,
      autoshipPct: knownSet.size > 0 ? (autoshipSet.size / knownSet.size) * 100 : null,
      sites: Array.from(siteSet).sort().join(", "),
      products: Array.from(productSet).join("; "),
    }))
    .sort((a, b) => b.returns - a.returns || b.cogs - a.cogs);
}

/* Autoship share of distinct orders behind a set of returns */
export type AutoshipShare = { orders: number; known: number; autoship: number; pct: number | null };

export function autoshipShare(rows: ReturnRow[]): AutoshipShare {
  const all = new Set<number>();
  const known = new Set<number>();
  const auto = new Set<number>();
  for (const r of rows) {
    const o = r.order;
    if (!o) continue;
    all.add(o.orderNum);
    if (o.autoship !== null) known.add(o.orderNum);
    if (o.autoship) auto.add(o.orderNum);
  }
  return { orders: all.size, known: known.size, autoship: auto.size, pct: known.size > 0 ? (auto.size / known.size) * 100 : null };
}

/* ---------- automated insights ---------- */

export type Insight = { tone: "warn" | "info" | "good"; title: string; detail: string };

export function buildInsights(
  rows: ReturnRow[],
  end: string,
  kpis: Kpis,
  products: ProductAgg[],
  dims: { label: string; rows: DimAgg[] }[]
): Insight[] {
  const out: Insight[] = [];
  const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
  const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  /* Week-over-week: last 7 days vs the 7 before, and vs the trailing 4-week average */
  const inWindow = (r: ReturnRow, from: number, to: number) => {
    const d = daysBetween(r.scanDate, end);
    return d >= from && d <= to;
  };
  const thisWeek = rows.filter((r) => inWindow(r, 0, 6));
  const prevWeek = rows.filter((r) => inWindow(r, 7, 13));
  const prior4 = rows.filter((r) => inWindow(r, 7, 34)).length / 4;
  if (prevWeek.length >= 20) {
    const chg = ((thisWeek.length - prevWeek.length) / prevWeek.length) * 100;
    const cogsNow = thisWeek.reduce((s, r) => s + r.cogs, 0);
    const cogsPrev = prevWeek.reduce((s, r) => s + r.cogs, 0);
    const cogsChg = cogsPrev > 0 ? ((cogsNow - cogsPrev) / cogsPrev) * 100 : 0;
    const spike = Math.abs(chg) >= 15 || Math.abs(cogsChg) >= 20;
    out.push({
      tone: spike && chg > 0 ? "warn" : spike ? "good" : "info",
      title: `Return scans ${chg >= 0 ? "up" : "down"} ${Math.abs(chg).toFixed(0)}% week over week`,
      detail: `${fmt(thisWeek.length)} scans in the 7 days ending ${end} vs ${fmt(prevWeek.length)} the week before (4-week avg ${fmt(prior4)}). Estimated COGS ${cogsChg >= 0 ? "+" : ""}${cogsChg.toFixed(0)}% (${usd(cogsNow)}).`,
    });
  }

  /* Top 3 products by estimated COGS */
  const top = [...products].sort((a, b) => b.cogs - a.cogs).slice(0, 3);
  if (top.length) {
    const total = products.reduce((s, p) => s + p.cogs, 0);
    const share = total > 0 ? (top.reduce((s, p) => s + p.cogs, 0) / total) * 100 : 0;
    out.push({
      tone: "info",
      title: `Top 3 products drive ${share.toFixed(0)}% of estimated return COGS`,
      detail: top.map((p) => `${p.name} (${usd(p.cogs)}, ${fmt(p.packages)} pkgs)`).join(" · "),
    });
  }

  /* Disproportionate return rates (per 1,000 shipped) */
  for (const d of dims) {
    const rated = d.rows.filter((r) => r.per1k !== null && r.returns >= 25);
    if (rated.length < 2) continue;
    const totalReturns = rated.reduce((s, r) => s + r.returns, 0);
    const totalShipped = rated.reduce((s, r) => s + (r.shipped ?? 0), 0);
    const avg = totalShipped > 0 ? (totalReturns / totalShipped) * 1000 : 0;
    const worst = [...rated].sort((a, b) => (b.per1k ?? 0) - (a.per1k ?? 0))[0];
    if (avg > 0 && worst.per1k! >= avg * 1.5) {
      out.push({
        tone: "warn",
        title: `${d.label} ${worst.name} returns at ${(worst.per1k! / avg).toFixed(1)}× the average rate`,
        detail: `${worst.per1k!.toFixed(2)} returns per 1,000 shipments vs ${avg.toFixed(2)} across all ${d.label.toLowerCase()}s (${fmt(worst.returns)} returns of ${fmt(worst.shipped!)} shipped).`,
      });
    }
  }

  /* Not-found concentration */
  const notFound = rows.filter((r) => r.status === "Not Found in Snowflake");
  const missing = rows.filter((r) => r.status === "Missing Tracking #").length;
  if (kpis.withKey > 0) {
    const nfPct = 100 - (kpis.matchRate ?? 100);
    if (nfPct >= 5 || missing > 0) {
      const byDay = new Map<string, number>();
      for (const r of notFound) byDay.set(r.scanDate, (byDay.get(r.scanDate) ?? 0) + 1);
      const worstDay = Array.from(byDay.entries()).sort((a, b) => b[1] - a[1])[0];
      const nonUsps = notFound.filter((r) => r.key && !/^9[2-5]\d{20,24}$/.test(r.key)).length;
      out.push({
        tone: nfPct >= 10 ? "warn" : "info",
        title: `${fmtPctPlain(nfPct)} of tracking numbers not found in Snowflake`,
        detail: [
          `${fmt(notFound.length)} scans unmatched, ${fmt(missing)} with a missing/unreadable tracking #.`,
          worstDay ? `Busiest day: ${worstDay[0]} (${fmt(worstDay[1])}).` : "",
          notFound.length ? `${fmtPctPlain((nonUsps / notFound.length) * 100)} of unmatched are non-USPS formats — likely partner-shipped or return labels.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
    }
  }
  return out;
}

function fmtPctPlain(n: number) {
  return `${n.toFixed(1)}%`;
}
