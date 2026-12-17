/*
 * Returns archive loaded from the "Full Archive" tab of the returns Google Sheet
 * (exported 2026-12-17, copied verbatim to client/lib/data/returns-full-archive.csv).
 * Columns used: A = Date Rec'd (M/D/YYYY), B = tracking num. Everything is read as text.
 *
 * Tracking-number normalization (used both for de-duplication and for the Snowflake join):
 *   - trim, uppercase, drop spaces/dashes
 *   - USPS IMpb scan "420" + ZIP5 (+4) + 22/26-digit number -> strip the prefix
 *   - FedEx 34-digit barcode (96...) -> last 12 digits are the tracking number
 *   - anything that isn't 8-40 letters/digits afterwards is treated as unreadable
 */
import rawCsv from "../data/returns-full-archive.csv?raw";

export type MatchStatus = "Matched" | "Not Found in Snowflake" | "Missing Tracking #";
export type SourceTab = "Full Archive" | "Triage";

export type ArchiveRow = {
  id: number;
  scanDate: string; // YYYY-MM-DD
  rawTracking: string;
  key: string | null; // normalized tracking number, null when missing/unreadable
  source: SourceTab;
};

const KEY_RE = /^[A-Z0-9]{8,40}$/;

export function normalizeTracking(raw: string): string | null {
  let s = (raw ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
  if (!s) return null;
  if (/^420\d{5}(\d{4})?9\d{21,25}$/.test(s)) {
    s = s.replace(/^420\d{5}(\d{4})?(?=9)/, "");
  }
  if (/^96\d{32}$/.test(s)) s = s.slice(-12);
  return KEY_RE.test(s) ? s : null;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function toIsoDate(mdY: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(mdY.trim());
  if (!m) return null;
  return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

function parseArchive(text: string) {
  const rows: ArchiveRow[] = [];
  let badDates = 0;
  let duplicates = 0;
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const [dateCell = "", trackCell = ""] = parseCsvLine(line);
    const scanDate = toIsoDate(dateCell);
    if (!scanDate) {
      badDates++;
      continue;
    }
    const rawTracking = trackCell.trim();
    const key = normalizeTracking(rawTracking);
    if (key) {
      const dedupe = `${key}|${scanDate}`;
      if (seen.has(dedupe)) {
        duplicates++;
        continue;
      }
      seen.add(dedupe);
    }
    rows.push({ id: rows.length, scanDate, rawTracking, key, source: "Full Archive" });
  }
  return { rows, badDates, duplicates };
}

const parsed = parseArchive(rawCsv);

export const ARCHIVE_ROWS: ArchiveRow[] = parsed.rows;
export const ARCHIVE_QUALITY = {
  rowsLoaded: parsed.rows.length,
  badDates: parsed.badDates,
  duplicates: parsed.duplicates,
  missingTracking: parsed.rows.filter((r) => !r.key).length,
};

export const ARCHIVE_RANGE = parsed.rows.reduce(
  (acc, r) => ({
    min: !acc.min || r.scanDate < acc.min ? r.scanDate : acc.min,
    max: !acc.max || r.scanDate > acc.max ? r.scanDate : acc.max,
  }),
  { min: "", max: "" }
);

/* Every distinct tracking key in the archive — the full set is looked up in Snowflake once */
export const ARCHIVE_KEYS: string[] = Array.from(
  new Set(parsed.rows.map((r) => r.key).filter((k): k is string => !!k))
);
