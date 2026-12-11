import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { BarChart } from "@/components/ui/bar-chart";
import {
  type RenewalAgg,
  formatMonthLabel,
  formatInt,
  formatDays,
  formatPct,
} from "@/lib/renewal-utils";

export default function MonthlyTrend({ byMonth }: { byMonth: RenewalAgg[] }) {
  const chartData = useMemo(
    () =>
      byMonth.map((m) => ({
        month: formatMonthLabel(m.label),
        reapproved: m.reapprovedEvents,
        notReapproved: m.events - m.reapprovedEvents,
      })),
    [byMonth]
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="calendar-range" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">By month the Rx ran out</CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">
          Recent months look lower because many renewals haven't had time to be
          approved yet.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {byMonth.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No data</p>
        ) : (
          <>
            <div className="h-[260px]">
              <BarChart
                data={chartData}
                xAxisKey="month"
                categories={["reapproved", "notReapproved"]}
                seriesLabels={{ reapproved: "Re-approved", notReapproved: "Not re-approved" }}
                colors={["oklch(0.62 0.15 150)", "oklch(0.85 0.01 250)"]}
                stackIds={{ reapproved: "s", notReapproved: "s" }}
                showXAxis
                showYAxis
                showTooltip
                showLegend
                gridStyle="dashed"
                barRadius={0}
                enableAnimation={false}
              />
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/30 text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">Month</th>
                    {byMonth.map((m) => (
                      <th key={m.label} className="px-2 py-1.5 text-right font-medium">
                        {formatMonthLabel(m.label)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  <tr className="border-t">
                    <td className="px-2 py-1.5 font-medium">Events</td>
                    {byMonth.map((m) => (
                      <td key={m.label} className="px-2 py-1.5 text-right">
                        {formatInt(m.events)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t">
                    <td className="px-2 py-1.5 font-medium">Re-approval %</td>
                    {byMonth.map((m) => (
                      <td key={m.label} className="px-2 py-1.5 text-right">
                        {formatPct(m.reapprovedEvents, m.events)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t">
                    <td className="px-2 py-1.5 font-medium">Median days</td>
                    {byMonth.map((m) => (
                      <td key={m.label} className="px-2 py-1.5 text-right">
                        {formatDays(m.medianDays)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
