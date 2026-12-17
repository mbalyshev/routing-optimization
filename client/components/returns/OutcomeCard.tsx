import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { BarChart } from "@/components/ui/bar-chart";
import { ITEM_TYPES, fmt, type ReturnRow } from "@/lib/returns/model";

/*
 * itemResult (Donated / Destroyed / CS Destruction) only exists on the Triage tab.
 * Until that tab is loaded, every return is counted as "Pending triage", split by item
 * type from the original ePost order, so the chart shows the mix and is ready for outcomes.
 */
const OUTCOMES = ["Donated", "Destroyed", "CS Destruction", "Pending triage"] as const;
const COLORS = ["#6CC22E", "#0D3F35", "#B45309", "#A5B8B4"];

export default function OutcomeCard({ rows }: { rows: ReturnRow[] }) {
  const data = useMemo(() => {
    return ITEM_TYPES.map((t) => {
      const n = rows.filter((r) => r.itemType === t).length;
      return { type: t, Donated: 0, Destroyed: 0, "CS Destruction": 0, "Pending triage": n };
    });
  }, [rows]);
  const untyped = rows.filter((r) => r.status === "Matched" && !r.itemType).length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="chart-column-stacked" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Outcome by item type</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="h-[280px]">
          <BarChart
            data={data}
            xAxisKey="type"
            categories={[...OUTCOMES]}
            colors={COLORS}
            stackIds={Object.fromEntries(OUTCOMES.map((o) => [o, "s"]))}
            showXAxis
            showYAxis
            showTooltip
            showLegend
            gridStyle="dashed"
            barRadius={0}
            enableAnimation={false}
          />
        </div>
        <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
          <Icon icon="info" className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
          Outcomes come from the Triage tab, which isn't loaded yet. Item type is taken from the original order (most
          restrictive item wins).{untyped > 0 ? ` ${fmt(untyped)} matched packages had no line detail.` : ""}
        </p>
      </CardContent>
    </Card>
  );
}
