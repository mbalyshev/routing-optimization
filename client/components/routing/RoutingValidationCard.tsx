import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, fmtPct, pct } from "@/lib/routing-utils";
import { pacificYesterday } from "@/lib/nlk-shipping-utils";

type Count = { routeClass: string; orders: number };
type Sample = {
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
};

type Props = {
  day: string | null;
  data: { counts: Count[]; samples: Sample[] } | undefined;
  fetching: boolean;
  error: string | null;
  onRun: (day: string) => void;
};

const ORDER = ["Optimal", "Acceptable", "Misrouted", "Split", "Unmatched"];

export default function RoutingValidationCard({ day, data, fetching, error, onRun }: Props) {
  const [draft, setDraft] = useState(day ?? pacificYesterday());
  useEffect(() => {
    if (day) setDraft(day);
  }, [day]);

  const counts = Object.fromEntries((data?.counts ?? []).map((c) => [c.routeClass, c.orders]));
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  const matched = total - (counts.Unmatched ?? 0);

  const byOrder = new Map<string, Sample[]>();
  for (const s of data?.samples ?? []) {
    const list = byOrder.get(s.orderNum) ?? [];
    list.push(s);
    byOrder.set(s.orderNum, list);
  }

  return (
    <Card id="routing-spot-check">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon icon="clipboard-check" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">One-day spot check</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={draft}
              max={pacificYesterday()}
              onChange={(e) => setDraft(e.target.value)}
              className="w-[150px] text-sm"
            />
            <Button size="sm" onClick={() => draft && onRun(draft)} disabled={!draft || fetching}>
              {fetching ? "Running…" : "Run check"}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Counts for a single ship day plus five sample misrouted orders with the preferred-site on-hand used
          for each line. Takes about a minute.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : !day ? (
          <p className="text-sm text-muted-foreground">Pick a day and run the check.</p>
        ) : fetching && !data ? (
          <div className="space-y-2">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : data ? (
          <div className={`space-y-4 ${fetching ? "opacity-70" : ""}`}>
            <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4 lg:grid-cols-7">
              <Stat label="Shipped orders" value={fmt(total)} />
              <Stat label="Matched priority list" value={fmt(matched)} sub={fmtPct(pct(matched, total))} />
              {ORDER.map((c) => (
                <Stat key={c} label={c} value={fmt(counts[c] ?? 0)} sub={fmtPct(pct(counts[c] ?? 0, total))} />
              ))}
            </div>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    {["Order", "Order date", "ZIP", "P1 site", "Actual", "Excess mi", "Product", "Qty", "On hand at P1", "Line result", "Order result"].map(
                      (h) => (
                        <th key={h} className="whitespace-nowrap px-2 py-1.5 text-left font-medium">
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {[...byOrder.entries()].map(([orderNum, lines]) =>
                    lines.map((l, i) => (
                      <tr key={`${orderNum}-${i}`} className={i === 0 ? "border-t" : ""}>
                        <td className="px-2 py-1.5 font-medium">{i === 0 ? orderNum : ""}</td>
                        <td className="px-2 py-1.5">{i === 0 ? l.orderDate : ""}</td>
                        <td className="px-2 py-1.5">{i === 0 ? `${l.zip5 ?? "—"} ${l.state ?? ""}` : ""}</td>
                        <td className="px-2 py-1.5">{i === 0 ? l.pref1 : ""}</td>
                        <td className="px-2 py-1.5">{i === 0 ? l.site : ""}</td>
                        <td className="px-2 py-1.5 tabular-nums">
                          {i === 0 && l.excessMiles !== null ? fmt(l.excessMiles) : ""}
                        </td>
                        <td className="max-w-[260px] truncate px-2 py-1.5" title={l.prodName ?? ""}>
                          {l.prodName ?? "—"} <span className="text-muted-foreground">{l.prodNumber}</span>
                        </td>
                        <td className="px-2 py-1.5 tabular-nums">{l.qty ?? "—"}</td>
                        <td className="px-2 py-1.5 tabular-nums">
                          {l.prefOnHand === null ? "none" : fmt(l.prefOnHand)}
                        </td>
                        <td className="px-2 py-1.5">{l.lineClass ?? "—"}</td>
                        <td className="px-2 py-1.5">{i === 0 ? l.invClass : ""}</td>
                      </tr>
                    ))
                  )}
                  {byOrder.size === 0 && (
                    <tr>
                      <td colSpan={11} className="px-2 py-4 text-center text-muted-foreground">
                        No misrouted orders that day.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border p-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
