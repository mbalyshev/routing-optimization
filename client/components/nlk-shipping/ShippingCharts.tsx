import { useMemo, useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LineChart } from "@/components/ui/line-chart";
import { BarChart } from "@/components/ui/bar-chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type PivotRow, type Metric, METRIC_LABELS, STATE_BY_CODE } from "@/lib/nlk-shipping-utils";

const TOTAL = "__total__";

type ShippingChartsProps = {
  daily: PivotRow[];
  monthly: PivotRow[];
  states: string[];
  metric: Metric;
};

export default function ShippingCharts({ daily, monthly, states, metric }: ShippingChartsProps) {
  const [series, setSeries] = useState<string>(TOTAL);
  useEffect(() => {
    if (series !== TOTAL && !states.includes(series)) setSeries(TOTAL);
  }, [states, series]);

  const lineColor = series === TOTAL ? "var(--chart-1)" : STATE_BY_CODE[series]?.color;
  const lineData = useMemo(
    () =>
      daily.map((r) => ({
        day: r.label,
        value: series === TOTAL ? r.total : (r.values[series] ?? 0),
      })),
    [daily, series]
  );

  /* State codes are plain identifiers, safe as chart keys */
  const barData = useMemo(
    () =>
      monthly.map((r) => {
        const point: Record<string, string | number> = { month: r.label };
        for (const c of states) point[c] = r.values[c] ?? 0;
        return point;
      }),
    [monthly, states]
  );

  const seriesLabel = series === TOTAL ? "All selected states" : STATE_BY_CODE[series]?.name;

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon icon="chart-line" className="h-5 w-5 text-muted-foreground" />
              <CardTitle className="text-base">Daily {METRIC_LABELS[metric].toLowerCase()}</CardTitle>
            </div>
            <Select value={series} onValueChange={setSeries}>
              <SelectTrigger className="w-[190px] text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TOTAL}>All selected states</SelectItem>
                {states.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c} · {STATE_BY_CODE[c]?.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-[300px]">
            <LineChart
              data={lineData}
              xAxisKey="day"
              categories={["value"]}
              seriesLabels={{ value: seriesLabel ?? "Volume" }}
              colors={[lineColor ?? "var(--chart-1)"]}
              showXAxis
              showYAxis
              showTooltip
              gridStyle="dashed"
              lineType="monotone"
              strokeWidth={2}
              showDots={false}
              enableAnimation={false}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Icon icon="chart-column-stacked" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Monthly {METRIC_LABELS[metric].toLowerCase()} by state</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-[300px]">
            <BarChart
              data={barData}
              xAxisKey="month"
              categories={states}
              colors={states.map((c) => STATE_BY_CODE[c]?.color ?? "var(--chart-1)")}
              stackIds={Object.fromEntries(states.map((c) => [c, "s"]))}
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
