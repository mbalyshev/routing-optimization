import { memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { type Metric, METRIC_LABELS, STATE_BY_CODE, fmt, fmtPct } from "@/lib/nlk-shipping-utils";

export type StateSummaryRow = {
  code: string;
  total: number;
  avgPerDay: number;
  shareOfSelected: number | null;
  shareOfNlk: number | null;
};

type StateSummaryTableProps = {
  rows: StateSummaryRow[];
  travel: StateSummaryRow | null;
  grand: StateSummaryRow;
  nlkAll: number;
  metric: Metric;
};

const SummaryRow = memo(function SummaryRow({
  row,
  label,
  strong,
  muted,
}: {
  row: StateSummaryRow;
  label: React.ReactNode;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <tr className={`border-t ${strong ? "font-semibold" : ""} ${muted ? "bg-muted/40" : ""}`}>
      <td className="px-3 py-2">{label}</td>
      <td className="px-3 py-2 text-right tabular-nums">{fmt(row.total)}</td>
      <td className="px-3 py-2 text-right tabular-nums">
        {row.avgPerDay.toLocaleString("en-US", { maximumFractionDigits: 1 })}
      </td>
      <td className="px-3 py-2 text-right">
        <div className="flex items-center justify-end gap-2">
          <div className="hidden h-1.5 w-16 rounded-full bg-muted sm:block">
            <div
              className="h-1.5 rounded-full bg-primary"
              style={{ width: `${Math.min(100, row.shareOfSelected ?? 0)}%` }}
            />
          </div>
          <span className="w-14 tabular-nums">{fmtPct(row.shareOfSelected)}</span>
        </div>
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{fmtPct(row.shareOfNlk, 2)}</td>
    </tr>
  );
});

export default function StateSummaryTable({
  rows,
  travel,
  grand,
  nlkAll,
  metric,
}: StateSummaryTableProps) {
  const unit = METRIC_LABELS[metric];
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="map" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">State summary</CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">
          All NLK outbound in this range (every ship-to state): {fmt(nlkAll)}{" "}
          {unit.toLowerCase()}.
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">State</th>
                <th className="px-3 py-2 text-right font-medium">Total {unit.toLowerCase()}</th>
                <th className="px-3 py-2 text-right font-medium">Avg / day</th>
                <th className="px-3 py-2 text-right font-medium">Share of selected</th>
                <th className="px-3 py-2 text-right font-medium">Share of all NLK</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const info = STATE_BY_CODE[r.code];
                return (
                  <SummaryRow
                    key={r.code}
                    row={r}
                    label={
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: info?.color }} />
                        <span className="w-7 font-medium">{r.code}</span>
                        <span className="text-muted-foreground">{info?.name}</span>
                        {info?.travel && (
                          <span className="rounded bg-muted px-1.5 text-[10px] uppercase text-muted-foreground">
                            Travel
                          </span>
                        )}
                      </span>
                    }
                  />
                );
              })}
              {travel && (
                <SummaryRow row={travel} label="Travel states (AR + OK)" strong muted />
              )}
              <SummaryRow row={grand} label="All selected states" strong />
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
