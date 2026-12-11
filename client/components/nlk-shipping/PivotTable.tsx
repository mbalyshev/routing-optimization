import { memo, useMemo, useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import { type PivotRow, STATE_BY_CODE, fmt } from "@/lib/nlk-shipping-utils";
import { cn } from "@/lib/utils";

type PivotTableProps = {
  title: string;
  icon: IconName;
  periodLabel: string;
  rows: PivotRow[];
  states: string[];
  showMoM?: boolean;
  pageSize?: number;
  newestFirst?: boolean;
  onExport: () => void;
};

function momPct(cur: number, prev: number | undefined): number | null {
  if (prev === undefined || prev === 0) return null;
  return ((cur - prev) / prev) * 100;
}

const Row = memo(function Row({
  row,
  states,
  travelSelected,
  showMoM,
  prevTotal,
}: {
  row: PivotRow;
  states: string[];
  travelSelected: boolean;
  showMoM: boolean;
  prevTotal: number | undefined;
}) {
  const mom = showMoM ? momPct(row.total, prevTotal) : null;
  const zero = row.total === 0;
  return (
    <tr className={cn("border-t", zero && "text-muted-foreground")}>
      <td className="sticky left-0 whitespace-nowrap bg-background px-3 py-1.5 font-medium">
        {row.label}
      </td>
      {states.map((c) => (
        <td key={c} className="px-3 py-1.5 text-right tabular-nums">
          {fmt(row.values[c] ?? 0)}
        </td>
      ))}
      {travelSelected && (
        <td className="bg-muted/40 px-3 py-1.5 text-right tabular-nums">{fmt(row.travel)}</td>
      )}
      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{fmt(row.total)}</td>
      {showMoM && (
        <td
          className={cn(
            "px-3 py-1.5 text-right tabular-nums",
            mom !== null && mom > 0 && "text-emerald-600",
            mom !== null && mom < 0 && "text-red-500"
          )}
        >
          {mom === null ? "—" : `${mom > 0 ? "+" : ""}${mom.toFixed(1)}%`}
        </td>
      )}
    </tr>
  );
});

export default function PivotTable({
  title,
  icon,
  periodLabel,
  rows,
  states,
  showMoM = false,
  pageSize = 20,
  newestFirst = false,
  onExport,
}: PivotTableProps) {
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [rows.length]);

  const travelSelected = states.some((c) => STATE_BY_CODE[c]?.travel);
  const travelCodes = states.filter((c) => STATE_BY_CODE[c]?.travel);
  const otherCodes = states.filter((c) => !STATE_BY_CODE[c]?.travel);
  const ordered = [...otherCodes, ...travelCodes];

  /* Keep chronological index for MoM, then optionally display newest first */
  const indexed = useMemo(() => {
    const withPrev = rows.map((r, i) => ({ row: r, prevTotal: i > 0 ? rows[i - 1].total : undefined }));
    return newestFirst ? withPrev.reverse() : withPrev;
  }, [rows, newestFirst]);

  const totalPages = Math.max(1, Math.ceil(indexed.length / pageSize));
  const pageRows = indexed.slice(page * pageSize, (page + 1) * pageSize);

  const totals = useMemo(() => {
    const values: Record<string, number> = {};
    let travel = 0;
    let total = 0;
    for (const r of rows) {
      for (const c of states) values[c] = (values[c] ?? 0) + (r.values[c] ?? 0);
      travel += r.travel;
      total += r.total;
    }
    return { values, travel, total };
  }, [rows, states]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon icon={icon} className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">{title}</CardTitle>
          </div>
          <Button variant="outline" size="sm" onClick={onExport} disabled={rows.length === 0}>
            <Icon icon="download" className="mr-1.5 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs text-muted-foreground">
              <tr>
                <th className="sticky left-0 bg-muted px-3 py-2 text-left font-medium">
                  {periodLabel}
                </th>
                {ordered.map((c) => (
                  <th
                    key={c}
                    className={cn(
                      "px-3 py-2 text-right font-medium",
                      STATE_BY_CODE[c]?.travel && "text-foreground"
                    )}
                    title={STATE_BY_CODE[c]?.name}
                  >
                    {c}
                  </th>
                ))}
                {travelSelected && (
                  <th className="bg-muted/60 px-3 py-2 text-right font-medium text-foreground">
                    Travel
                  </th>
                )}
                <th className="px-3 py-2 text-right font-semibold text-foreground">Total</th>
                {showMoM && <th className="px-3 py-2 text-right font-medium">MoM</th>}
              </tr>
            </thead>
            <tbody>
              {pageRows.map(({ row, prevTotal }) => (
                <Row
                  key={row.key}
                  row={row}
                  states={ordered}
                  travelSelected={travelSelected}
                  showMoM={showMoM}
                  prevTotal={prevTotal}
                />
              ))}
            </tbody>
            <tfoot className="border-t-2 bg-muted/30 font-semibold">
              <tr>
                <td className="sticky left-0 bg-muted px-3 py-2">Range total</td>
                {ordered.map((c) => (
                  <td key={c} className="px-3 py-2 text-right tabular-nums">
                    {fmt(totals.values[c] ?? 0)}
                  </td>
                ))}
                {travelSelected && (
                  <td className="bg-muted/60 px-3 py-2 text-right tabular-nums">
                    {fmt(totals.travel)}
                  </td>
                )}
                <td className="px-3 py-2 text-right tabular-nums">{fmt(totals.total)}</td>
                {showMoM && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {fmt(indexed.length)} {periodLabel.toLowerCase()}s · newest first
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                Previous
              </Button>
              <span className="tabular-nums">
                Page {page + 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
