import type { ArchiveRow, MatchStatus, SourceTab } from "./archive";

export type ItemType = "RX" | "OTC" | "RX/CS";
export const ITEM_TYPES: ItemType[] = ["RX", "OTC", "RX/CS"];
export const MATCH_STATUSES: MatchStatus[] = ["Matched", "Not Found in Snowflake", "Missing Tracking #"];
export const ALL = "__all__";

/* Shape returned by the GetReturnMatches API */
export type MatchesData = {
  orders: [
    string,
    number,
    string | null,
    string | null,
    string | null,
    string,
    string,
    string | null,
    string | null,
    number | null,
    string | null,
    string | null,
    string | null,
    string | null,
    boolean | null,
  ][];
  lines: [number, number, number, number][];
  products: { id: number; num: string; name: string; type: ItemType; cost: number | null }[];
  stats: { keys: number; chunks: number; ms: number };
};

export type OrderInfo = {
  orderNum: number;
  invoice: string | null;
  orderDate: string | null;
  shipDate: string | null;
  site: string;
  carrier: string;
  state: string | null;
  zip: string | null;
  total: number | null;
  customerId: string | null;
  customerName: string | null;
  vetsourceCustomerId: string | null; // vs.ecorder.ECO_ECV_ID (home delivery)
  partnerClientId: string | null; // fulfillmentdb.fulfillment.CLIENT_EXTERNAL_ID (retail eConnect)
  autoship: boolean | null; // null = order not found in Vetsource / fulfillment systems
};

export type ReturnItem = {
  productId: number;
  num: string;
  name: string;
  type: ItemType;
  qty: number;
  amount: number;
  unitCost: number | null;
};

export type ReturnRow = {
  id: number;
  scanDate: string;
  rawTracking: string;
  key: string | null;
  source: SourceTab;
  status: MatchStatus;
  order: OrderInfo | null;
  items: ReturnItem[];
  itemType: ItemType | null;
  units: number;
  cogs: number; // estimated: qty x ePost product cost
  cogsKnown: boolean; // false when any item has no cost on file
  lagDays: number | null; // scan date - ship date (PT)
};

export type Filters = {
  start: string;
  end: string;
  source: string;
  itemType: string;
  itemResult: string;
  carrier: string;
  site: string;
  state: string;
  status: string;
  search: string;
};

const DAY = 86_400_000;
export const toUtc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY);
export const addDays = (d: string, n: number) => new Date(toUtc(d) + n * DAY).toISOString().slice(0, 10);

const TYPE_RANK: Record<ItemType, number> = { OTC: 1, RX: 2, "RX/CS": 3 };

function pickOrder(candidates: OrderInfo[], scanDate: string): OrderInfo {
  /* Same tracking number shipped more than once: take the latest shipment on/before the scan */
  const before = candidates.filter((o) => !o.shipDate || o.shipDate <= scanDate);
  const pool = before.length ? before : candidates;
  return pool.reduce((best, o) => ((o.shipDate ?? "") > (best.shipDate ?? "") ? o : best));
}

export function joinReturns(archive: ArchiveRow[], data: MatchesData | undefined): ReturnRow[] {
  const ordersByKey = new Map<string, OrderInfo[]>();
  for (const t of data?.orders ?? []) {
    const o: OrderInfo = {
      orderNum: t[1],
      invoice: t[2],
      orderDate: t[3],
      shipDate: t[4],
      site: t[5],
      carrier: t[6],
      state: t[7],
      zip: t[8],
      total: t[9],
      customerId: t[10],
      customerName: t[11],
      vetsourceCustomerId: t[12],
      partnerClientId: t[13],
      autoship: t[14],
    };
    const list = ordersByKey.get(t[0]);
    if (list) list.push(o);
    else ordersByKey.set(t[0], [o]);
  }

  const products = new Map((data?.products ?? []).map((p) => [p.id, p]));
  const linesByOrder = new Map<number, ReturnItem[]>();
  for (const [orderNum, productId, qty, amount] of data?.lines ?? []) {
    const p = products.get(productId);
    const item: ReturnItem = {
      productId,
      num: p?.num ?? String(productId),
      name: p?.name ?? `Product ${productId}`,
      type: p?.type ?? "OTC",
      qty,
      amount,
      unitCost: p?.cost ?? null,
    };
    const list = linesByOrder.get(orderNum);
    if (list) list.push(item);
    else linesByOrder.set(orderNum, [item]);
  }

  return archive.map((r) => {
    if (!r.key) {
      return { ...r, status: "Missing Tracking #", order: null, items: [], itemType: null, units: 0, cogs: 0, cogsKnown: false, lagDays: null };
    }
    const candidates = ordersByKey.get(r.key);
    if (!candidates?.length) {
      return { ...r, status: "Not Found in Snowflake", order: null, items: [], itemType: null, units: 0, cogs: 0, cogsKnown: false, lagDays: null };
    }
    const order = pickOrder(candidates, r.scanDate);
    const items = linesByOrder.get(order.orderNum) ?? [];
    const itemType = items.length
      ? items.reduce<ItemType>((t, i) => (TYPE_RANK[i.type] > TYPE_RANK[t] ? i.type : t), "OTC")
      : null;
    const units = items.reduce((s, i) => s + i.qty, 0);
    const cogs = items.reduce((s, i) => s + i.qty * (i.unitCost ?? 0), 0);
    return {
      ...r,
      status: "Matched",
      order,
      items,
      itemType,
      units,
      cogs,
      cogsKnown: items.length > 0 && items.every((i) => i.unitCost !== null),
      lagDays: order.shipDate ? daysBetween(order.shipDate, r.scanDate) : null,
    };
  });
}

export function applyFilters(rows: ReturnRow[], f: Filters): ReturnRow[] {
  const q = f.search.trim().toUpperCase().replace(/[\s-]/g, "");
  return rows.filter((r) => {
    if (r.scanDate < f.start || r.scanDate > f.end) return false;
    if (f.source !== ALL && r.source !== f.source) return false;
    if (f.status !== ALL && r.status !== f.status) return false;
    if (f.itemType !== ALL && r.itemType !== f.itemType) return false;
    if (f.carrier !== ALL && r.order?.carrier !== f.carrier) return false;
    if (f.site !== ALL && r.order?.site !== f.site) return false;
    if (f.state !== ALL && r.order?.state !== f.state) return false;
    if (q) {
      const hay = [r.key, r.rawTracking, r.order?.orderNum, r.order?.invoice, r.order?.customerName, r.order?.vetsourceCustomerId, r.order?.partnerClientId]
        .filter(Boolean)
        .join("|")
        .toUpperCase()
        .replace(/[\s-]/g, "");
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function distinctValues(rows: ReturnRow[], pick: (o: OrderInfo) => string | null): string[] {
  const s = new Set<string>();
  for (const r of rows) {
    const v = r.order ? pick(r.order) : null;
    if (v) s.add(v);
  }
  return Array.from(s).sort();
}

export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
export const fmtUsd = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits });
export const fmtPct = (n: number | null, digits = 1) => (n === null || !Number.isFinite(n) ? "—" : `${n.toFixed(digits)}%`);
export const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
export const fmtDate = (d: string | null) =>
  d
    ? new Date(toUtc(d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : "—";
