/*
 * ZIP3 routing priorities loaded from the routing workbook ("Main" sheet), copied verbatim
 * into client/lib/data/zip3-routing-priority.csv. Columns (after two header rows):
 *   zip prefix, lat, lng, state, miles PDX/HBG/NLK/ATL, rank PDX/HBG/NLK/ATL, priority 1..4
 * Swap this for OPS.ROUTING_PRIORITY_ZIP3 once that table exists in Snowflake.
 */
import rawCsv from "./data/zip3-routing-priority.csv?raw";

export type Zip3Priority = {
  zip3: string;
  state: string;
  p1: string;
  p2: string;
  p3: string;
  p4: string;
  miles: { PDX: number; HBG: number; NLK: number; ATL: number };
};

function parse(text: string): Zip3Priority[] {
  const out: Zip3Priority[] = [];
  const lines = text.split(/\r?\n/).slice(2);
  for (const line of lines) {
    const f = line.split(",");
    if (f.length < 16 || !/^\d+$/.test(f[0].trim())) continue;
    const zip3 = f[0].trim().padStart(3, "0");
    const [pdx, hbg, nlk, atl] = f.slice(4, 8).map(Number);
    const [p1, p2, p3, p4] = f.slice(12, 16).map((s) => s.trim());
    if (![p1, p2, p3, p4].every(Boolean) || ![pdx, hbg, nlk, atl].every(Number.isFinite)) continue;
    out.push({ zip3, state: f[3].trim(), p1, p2, p3, p4, miles: { PDX: pdx, HBG: hbg, NLK: nlk, ATL: atl } });
  }
  return out;
}

export const ZIP3_PRIORITIES: Zip3Priority[] = parse(rawCsv);

/* Compact wire format for the routing APIs: "zip3|p1|p2|p3|p4|miPdx|miHbg|miNlk|miAtl;..." */
export const PRIORITY_PAYLOAD: string = ZIP3_PRIORITIES.map((p) =>
  [p.zip3, p.p1, p.p2, p.p3, p.p4, p.miles.PDX, p.miles.HBG, p.miles.NLK, p.miles.ATL]
    .map((v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v))
    .join("|")
).join(";");
