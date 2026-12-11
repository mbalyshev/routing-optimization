import { useMemo, useState, memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart } from "@/components/ui/bar-chart";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { PHARMACY_MAP, PHARMACY_TPS, formatNumber } from "@/lib/pharmacy-utils";
import { cn } from "@/lib/utils";

type DailyRow = {
  ORDER_DAY: string;
  DAY_LABEL: string;
  TRADING_PARTNER_NUM: number;
  TOTAL_ORDERS: number;
  TOTAL_ITEMS: number;
};

type WeeklyTrendProps = {
  daily: DailyRow[];
  loading: boolean;
};

type MetricMode = "orders" | "items";

const METRIC_TOGGLE: { label: string; value: MetricMode }[] = [
  { label: "Orders", value: "orders" },
  { label: "Items", value: "items" },
];

const TrendTableRow = memo(function TrendTableRow({
  day,
  data,
  metric,
  prevDayData,
}: {
  day: string;
  data: DailyRow[];
  metric: MetricMode;
  prevDayData: DailyRow[];
}) {
  const total = data.reduce(
    (s, d) => s + (metric === "orders" ? d.TOTAL_ORDERS : d.TOTAL_ITEMS),
    0
  );
  const prevTotal = prevDayData.reduce(
    (s, d) => s + (metric === "orders" ? d.TOTAL_ORDERS : d.TOTAL_ITEMS),
    0
  );
  const dayLabel = data[0]?.DAY_LABEL ?? day;
  const change = prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : 0;

  return (
    <TableRow>
      <TableCell className="text-sm font-medium whitespace-nowrap">{dayLabel}</TableCell>
      {PHARMACY_TPS.map((tp) => {
        const match = data.find((d) => d.TRADING_PARTNER_NUM === tp);
        const val = match
          ? metric === "orders"
            ? match.TOTAL_ORDERS
            : match.TOTAL_ITEMS
          : 0;
        return (
          <TableCell key={tp} className="text-right tabular-nums text-sm">
            {formatNumber(val)}
          </TableCell>
        );
      })}
      <TableCell className="text-right tabular-nums font-semibold text-sm">
        {formatNumber(total)}
      </TableCell>
      <TableCell
        className={cn(
          "text-right tabular-nums text-sm",
          change > 0 && "text-emerald-600",
          change < 0 && "text-red-500"
        )}
      >
        {prevTotal > 0 ? `${change > 0 ? "+" : ""}${change.toFixed(1)}%` : "—"}
      </TableCell>
    </TableRow>
  );
});

function TrendSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-[300px] w-full" />
      <div className="space-y-2">
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}

export default function WeeklyTrend({ daily, loading }: WeeklyTrendProps) {
  const [metric, setMetric] = useState<MetricMode>("orders");

  const chartData = useMemo(() => {
    const days = [...new Set(daily.map((d) => d.ORDER_DAY))].sort();
    return days.map((day) => {
      const dayRows = daily.filter((d) => d.ORDER_DAY === day);
      const label = dayRows[0]?.DAY_LABEL ?? day;
      const point: Record<string, string | number> = { day: label };
      for (const tp of PHARMACY_TPS) {
        const code = PHARMACY_MAP[tp].code;
        const match = dayRows.find((d) => d.TRADING_PARTNER_NUM === tp);
        point[code] = match
          ? metric === "orders"
            ? match.TOTAL_ORDERS
            : match.TOTAL_ITEMS
          : 0;
      }
      return point;
    });
  }, [daily, metric]);

  const sortedDays = useMemo(() => {
    return [...new Set(daily.map((d) => d.ORDER_DAY))].sort();
  }, [daily]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Icon icon="calendar-days" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">7-Day Volume Trend</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            {METRIC_TOGGLE.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setMetric(opt.value)}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-medium transition-colors",
                  metric === opt.value
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <TrendSkeleton />
        ) : daily.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Icon icon="calendar-x" className="h-8 w-8 mb-2" />
            <p className="text-sm">No trend data available</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Stacked bar chart */}
            <div className="h-[300px]">
              <BarChart
                data={chartData}
                xAxisKey="day"
                categories={PHARMACY_TPS.map((tp) => PHARMACY_MAP[tp].code)}
                colors={PHARMACY_TPS.map((tp) => PHARMACY_MAP[tp].color)}
                stackIds={Object.fromEntries(
                  PHARMACY_TPS.map((tp) => [PHARMACY_MAP[tp].code, "stack"])
                )}
                showXAxis
                showYAxis
                showTooltip
                showLegend
                gridStyle="dashed"
                barRadius={4}
              />
            </div>

            {/* Table */}
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="text-xs">Day</TableHead>
                    {PHARMACY_TPS.map((tp) => (
                      <TableHead key={tp} className="text-xs text-right">
                        {PHARMACY_MAP[tp].code}
                      </TableHead>
                    ))}
                    <TableHead className="text-xs text-right font-semibold">Total</TableHead>
                    <TableHead className="text-xs text-right">vs Prev</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedDays.map((day, idx) => (
                    <TrendTableRow
                      key={day}
                      day={day}
                      data={daily.filter((d) => d.ORDER_DAY === day)}
                      metric={metric}
                      prevDayData={
                        idx > 0
                          ? daily.filter((d) => d.ORDER_DAY === sortedDays[idx - 1])
                          : []
                      }
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
