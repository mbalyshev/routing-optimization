import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LineChart } from "@/components/ui/line-chart";
import { BarChart } from "@/components/ui/bar-chart";
import { INV_CLASSES, INV_COLORS, INV_KEYS, INV_LABELS, type MonthPoint } from "@/lib/routing-utils";

export default function RoutingTrend({ months }: { months: MonthPoint[] }) {
  const rateData = useMemo(
    () =>
      months.map((m) => ({
        month: m.label,
        optimal: m.shipped > 0 ? Math.round((m.optimal / m.shipped) * 1000) / 10 : 0,
        p12: m.shipped > 0 ? Math.round((m.p12 / m.shipped) * 1000) / 10 : 0,
      })),
    [months]
  );

  const invData = useMemo(
    () =>
      months.map((m) => {
        const point: Record<string, string | number> = { month: m.label };
        for (const c of INV_CLASSES) point[INV_KEYS[c]] = m.inv[c];
        return point;
      }),
    [months]
  );

  const invKeys = INV_CLASSES.map((c) => INV_KEYS[c]);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Icon icon="chart-line" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Optimization rate by month (%)</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-[300px]">
            <LineChart
              data={rateData}
              xAxisKey="month"
              categories={["optimal", "p12"]}
              seriesLabels={{ optimal: "Priority 1", p12: "Priority 1 or 2" }}
              colors={["var(--chart-1)", "var(--chart-2)"]}
              showXAxis
              showYAxis
              showTooltip
              showLegend
              gridStyle="dashed"
              lineType="monotone"
              strokeWidth={2}
              showDots
              enableAnimation={false}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Icon icon="chart-column-stacked" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Non-optimal orders by inventory reason</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-[300px]">
            <BarChart
              data={invData}
              xAxisKey="month"
              categories={invKeys}
              seriesLabels={Object.fromEntries(INV_CLASSES.map((c) => [INV_KEYS[c], INV_LABELS[c]]))}
              colors={INV_CLASSES.map((c) => INV_COLORS[c])}
              stackIds={Object.fromEntries(invKeys.map((k) => [k, "s"]))}
              showXAxis
              showYAxis
              showTooltip
              showLegend
              gridStyle="dashed"
              barRadius={0}
              enableAnimation={false}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
