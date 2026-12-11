import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { SITES, type MatrixRow, fmt, fmtPct, pct } from "@/lib/routing-utils";
import { cn } from "@/lib/utils";

export default function SiteMatrix({ rows }: { rows: MatrixRow[] }) {
  const colTotals = SITES.map((s) => rows.reduce((sum, r) => sum + (r.cells[s] ?? 0), 0));
  const grand = rows.reduce((sum, r) => sum + r.total, 0);
  const diagonal = rows.reduce((sum, r) => sum + (r.cells[r.pref1] ?? 0), 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="grid-3x3" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Preferred vs actual site</CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">
          Rows are the priority-1 site for the ship-to ZIP3, columns are where the order shipped. The
          shaded diagonal is optimized volume ({fmtPct(pct(diagonal, grand))}). Splits and unmatched ZIPs
          are excluded.
        </p>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th className="px-3 py-2 text-left font-medium">Preferred ↓ / Actual →</th>
              {SITES.map((s) => (
                <th key={s} className="px-3 py-2 text-right font-medium">
                  {s}
                </th>
              ))}
              <th className="px-3 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.pref1} className="border-b last:border-0">
                <td className="px-3 py-2 font-medium">{r.pref1}</td>
                {SITES.map((s) => {
                  const n = r.cells[s] ?? 0;
                  const isDiag = s === r.pref1;
                  return (
                    <td
                      key={s}
                      className={cn(
                        "px-3 py-2 text-right tabular-nums",
                        isDiag && "bg-primary/10 font-semibold"
                      )}
                    >
                      <div>{fmt(n)}</div>
                      <div className="text-xs text-muted-foreground">{fmtPct(pct(n, r.total))}</div>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right font-medium tabular-nums">{fmt(r.total)}</td>
              </tr>
            ))}
            <tr className="border-t bg-muted/40 font-medium">
              <td className="px-3 py-2">Shipped from</td>
              {colTotals.map((n, i) => (
                <td key={SITES[i]} className="px-3 py-2 text-right tabular-nums">
                  {fmt(n)}
                </td>
              ))}
              <td className="px-3 py-2 text-right tabular-nums">{fmt(grand)}</td>
            </tr>
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
