/* Shared types, constants and pivot helpers for the NLK state shipping report */

export type Metric = "orders" | "lines" | "units";

export type DailyApiRow = {
  date: string;
  group: string; // two-letter state code, or "OTHER" for every other ship-to state
  orders: number;
  lines: number;
  units: number;
};

export type StateInfo = { code: string; name: string; travel: boolean; color: string };

/* Non-travel states first, then the travel group (AR, OK) */
export const STATES: StateInfo[] = [
  { code: "AL", name: "Alabama", travel: false, color: "oklch(0.55 0.15 255)" },
  { code: "IL", name: "Illinois", travel: false, color: "oklch(0.62 0.14 200)" },
  { code: "KY", name: "Kentucky", travel: false, color: "oklch(0.6 0.12 165)" },
  { code: "LA", name: "Louisiana", travel: false, color: "oklch(0.63 0.15 140)" },
  { code: "MA", name: "Massachusetts", travel: false, color: "oklch(0.72 0.13 110)" },
  { code: "MS", name: "Mississippi", travel: false, color: "oklch(0.78 0.14 85)" },
  { code: "TN", name: "Tennessee", travel: false, color: "oklch(0.7 0.15 55)" },
  { code: "VA", name: "Virginia", travel: false, color: "oklch(0.6 0.16 300)" },
  { code: "WV", name: "West Virginia", travel: false, color: "oklch(0.55 0.08 270)" },
  { code: "AR", name: "Arkansas", travel: true, color: "oklch(0.58 0.2 25)" },
  { code: "OK", name: "Oklahoma", travel: true, color: "oklch(0.68 0.17 10)" },
];

export const STATE_BY_CODE: Record<string, StateInfo> = Object.fromEntries(
  STATES.map((s) => [s.code, s])
);
export const ALL_STATE_CODES = STATES.map((s) => s.code);
export const TRAVEL_CODES = STATES.filter((s) => s.travel).map((s) => s.code);

export const METRIC_LABELS: Record<Metric, string> = {
  orders: "Orders",
  lines: "Rx / lines",
  units: "Units",
};

/* One pivoted row: per-state values plus subtotals for the selected states */
export type PivotRow = {
  key: string; // yyyy-MM-dd or yyyy-MM
  label: string;
  values: Record<string, number>;
  travel: number;
  total: number;
  nlkAll: number; // all NLK outbound (every ship-to state)
};

/* ---------- dates (Pacific time) ---------- */

function pacificParts(d: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { y: get("year"), m: get("month"), d: get("day") };
}

export function pacificYesterday(): string {
  const { y, m, d } = pacificParts(new Date());
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export function defaultRange(): { startDate: string; endDate: string } {
  const endDate = pacificYesterday();
  return { startDate: `${endDate.slice(0, 4)}-01-01`, endDate };
}

export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  const cur = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (cur <= last && out.length < 1000) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

export function formatDayLabel(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatMonthKey(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/* ---------- pivots ---------- */

type Cell = { orders: number; lines: number; units: number };

/* date -> group -> metrics */
export function indexDaily(rows: DailyApiRow[]): Map<string, Map<string, Cell>> {
  const idx = new Map<string, Map<string, Cell>>();
  for (const r of rows) {
    let day = idx.get(r.date);
    if (!day) {
      day = new Map();
      idx.set(r.date, day);
    }
    day.set(r.group, { orders: r.orders, lines: r.lines, units: r.units });
  }
  return idx;
}

function buildRow(
  key: string,
  label: string,
  cells: Map<string, Cell> | undefined,
  states: string[],
  metric: Metric
): PivotRow {
  const values: Record<string, number> = {};
  let total = 0;
  let travel = 0;
  for (const code of states) {
    const v = cells?.get(code)?.[metric] ?? 0;
    values[code] = v;
    total += v;
    if (STATE_BY_CODE[code]?.travel) travel += v;
  }
  let nlkAll = 0;
  cells?.forEach((c) => (nlkAll += c[metric]));
  return { key, label, values, travel, total, nlkAll };
}

/* Daily rows for every calendar day in range (zero-filled) */
export function pivotDaily(
  idx: Map<string, Map<string, Cell>>,
  dates: string[],
  states: string[],
  metric: Metric
): PivotRow[] {
  return dates.map((d) => buildRow(d, formatDayLabel(d), idx.get(d), states, metric));
}

/* Monthly rows: aggregate the zero-filled daily cells by calendar month */
export function pivotMonthly(
  idx: Map<string, Map<string, Cell>>,
  dates: string[],
  states: string[],
  metric: Metric
): PivotRow[] {
  const months = new Map<string, Map<string, Cell>>();
  for (const d of dates) {
    const mk = d.slice(0, 7);
    let agg = months.get(mk);
    if (!agg) {
      agg = new Map();
      months.set(mk, agg);
    }
    idx.get(d)?.forEach((c, grp) => {
      const prev = agg!.get(grp) ?? { orders: 0, lines: 0, units: 0 };
      agg!.set(grp, {
        orders: prev.orders + c.orders,
        lines: prev.lines + c.lines,
        units: prev.units + c.units,
      });
    });
  }
  return [...months.entries()].map(([mk, cells]) =>
    buildRow(mk, formatMonthKey(mk), cells, states, metric)
  );
}

/* ---------- formatting & CSV ---------- */

export function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function fmtPct(n: number | null, digits = 1): string {
  if (n === null || !Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const text = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* Shared CSV layout for daily and monthly pivots */
export function pivotToCsv(
  rows: PivotRow[],
  states: string[],
  periodHeader: string,
  withMoM: boolean
): { header: string[]; body: (string | number)[][] } {
  const travelSelected = states.some((c) => STATE_BY_CODE[c]?.travel);
  const header = [
    periodHeader,
    ...states,
    ...(travelSelected ? ["Travel subtotal (AR+OK)"] : []),
    "Grand total",
    ...(withMoM ? ["MoM change %"] : []),
  ];
  const body = rows.map((r, i) => {
    const prev = i > 0 ? rows[i - 1].total : null;
    const mom = prev ? (((r.total - prev) / prev) * 100).toFixed(1) : "";
    return [
      r.key,
      ...states.map((c) => r.values[c] ?? 0),
      ...(travelSelected ? [r.travel] : []),
      r.total,
      ...(withMoM ? [mom] : []),
    ];
  });
  return { header, body };
}
