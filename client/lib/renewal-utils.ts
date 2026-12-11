/* Shared types, constants, and helpers for the Autoship Renewals page */

export type RenewalAgg = {
  label: string;
  events: number;
  users: number;
  reapprovedEvents: number;
  reapprovedUsers: number;
  sameSkuEvents: number;
  equivalentEvents: number;
  medianDays: number | null;
  avgDays: number | null;
};

export type RenewalDetailRow = {
  userId: string | null;
  petId: string | null;
  originalRx: string;
  sku: string | null;
  product: string | null;
  pharmacy: string | null;
  species: string | null;
  eventType: string;
  outDate: string;
  requestDate: string | null;
  newRx: string | null;
  approvalDate: string | null;
  daysToApproval: number | null;
  outcome: string;
};

export type DetailFilters = {
  outcome: string | null;
  pharmacy: string | null;
  eventType: string | null;
  search: string | null;
};

/* Outcomes in priority order, with a display color for each */
export const OUTCOMES: { label: string; color: string; description: string }[] = [
  {
    label: "Re-approved, same SKU",
    color: "oklch(0.62 0.15 150)",
    description: "Vet approved a new prescription for the same SKU",
  },
  {
    label: "Re-approved, equivalent product",
    color: "oklch(0.7 0.12 180)",
    description: "Vet approved a new prescription for a different size/SKU of the same product",
  },
  {
    label: "Denied",
    color: "oklch(0.6 0.2 25)",
    description: "Renewal request was denied by the veterinarian",
  },
  {
    label: "Still pending",
    color: "oklch(0.78 0.15 80)",
    description: "Renewal order is awaiting vet approval",
  },
  {
    label: "Autoship cancelled",
    color: "oklch(0.55 0.03 250)",
    description: "Autoship was cancelled with no renewal",
  },
  {
    label: "Request sent, no response",
    color: "oklch(0.7 0.15 55)",
    description: "Renewal request found, but no approval or denial recorded",
  },
  {
    label: "No renewal request found",
    color: "oklch(0.8 0.01 250)",
    description: "No renewal order or request after the prescription ran out",
  },
];

export const OUTCOME_COLOR: Record<string, string> = Object.fromEntries(
  OUTCOMES.map((o) => [o.label, o.color])
);

export const PHARMACIES = ["PDX", "HBG", "NLK"];
export const EVENT_TYPES = ["Refills exhausted", "Expired"];

export function formatInt(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US");
}

export function formatDays(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return `${Number.isInteger(n) ? n : n.toFixed(1)}d`;
}

export function pct(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0;
}

export function formatPct(part: number, whole: number): string {
  return whole > 0 ? `${pct(part, whole).toFixed(1)}%` : "—";
}

export function todayLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function startOfYearLocal(): string {
  return `${new Date().getFullYear()}-01-01`;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "2-digit",
  });
}

/* CSV export for detail rows */
const CSV_COLUMNS: { key: keyof RenewalDetailRow; header: string }[] = [
  { key: "outDate", header: "Out Date" },
  { key: "eventType", header: "Event Type" },
  { key: "outcome", header: "Outcome" },
  { key: "userId", header: "User ID" },
  { key: "petId", header: "Pet ID" },
  { key: "species", header: "Species" },
  { key: "pharmacy", header: "Pharmacy" },
  { key: "sku", header: "SKU" },
  { key: "product", header: "Product" },
  { key: "originalRx", header: "Original Rx" },
  { key: "requestDate", header: "Request Date" },
  { key: "newRx", header: "New Rx" },
  { key: "approvalDate", header: "Approval Date" },
  { key: "daysToApproval", header: "Days to Approval" },
];

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadDetailCsv(rows: RenewalDetailRow[], filename: string) {
  const lines = [
    CSV_COLUMNS.map((c) => c.header).join(","),
    ...rows.map((r) => CSV_COLUMNS.map((c) => csvEscape(r[c.key])).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
