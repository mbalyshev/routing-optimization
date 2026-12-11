import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import RoutingTableCard, { type Column } from "./RoutingTableCard";
import { type Kpis, fmt, fmtPct, pct } from "@/lib/routing-utils";

type Unmatched = { zip3: string; state: string | null; orders: number };
type SnapCov = { site: string; firstDate: string | null; lastDate: string | null };

type Props = {
  k: Kpis;
  unmatched: Unmatched[];
  snapCoverage: SnapCov[];
  priorityCount: number;
  onExportUnmatched: () => void;
};

export default function RoutingCoveragePanel({ k, unmatched, snapCoverage, priorityCount, onExportUnmatched }: Props) {
  const columns: Column<Unmatched>[] = [
    { key: "zip3", header: "ZIP3", render: (r) => <span className="font-mono">{r.zip3}</span> },
    { key: "state", header: "State", render: (r) => r.state ?? "—" },
    { key: "orders", header: "Shipped orders", align: "right", render: (r) => fmt(r.orders) },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Icon icon="info" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Data coverage</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <ul className="space-y-1.5">
            <li>
              <span className="font-medium">{fmt(k.shipped)}</span> shipped orders in range ·{" "}
              <span className="font-medium">{fmt(k.routed)}</span> classified (
              {fmtPct(pct(k.routed, k.shipped))})
            </li>
            <li>
              <span className="font-medium">{fmt(k.unmatched)}</span> orders with a ZIP3 not in the
              routing list ({fmt(priorityCount)} ZIP3s loaded)
            </li>
            <li>
              <span className="font-medium">{fmt(k.split)}</span> split shipments (one invoice shipped
              from more than one site), reported separately
            </li>
            <li>
              <span className="font-medium">{fmt(k.invCounts.Unknown)}</span> non-optimal orders with
              unknown inventory ({fmtPct(pct(k.invCounts.Unknown, k.nonOptimal))})
            </li>
          </ul>
          <div className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Daily inventory snapshots available</p>
            {snapCoverage.length === 0 ? (
              <p>No snapshots overlap this date range, so every inventory check is Unknown.</p>
            ) : (
              <ul className="space-y-0.5">
                {snapCoverage.map((s) => (
                  <li key={s.site}>
                    {s.site}: {s.firstDate} → {s.lastDate}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2">
              Orders placed before a site's first snapshot (May 20 for PDX/HBG/NLK, Jul 28 for ATL) can't be
              checked and show as Unknown. Miles are straight-line distances from the routing workbook.
              Preferred site skips ATL for orders placed before Sep 29, 2026.
            </p>
          </div>
        </CardContent>
      </Card>

      <RoutingTableCard
        title="ZIP3s missing from the routing list"
        icon="map-pin-off"
        rows={unmatched}
        columns={columns}
        rowKey={(r) => r.zip3}
        pageSize={10}
        emptyText="Every shipped ZIP3 matched the routing list."
        onExport={onExportUnmatched}
      />
    </div>
  );
}
