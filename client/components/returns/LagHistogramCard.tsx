import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { BarChart } from "@/components/ui/bar-chart";
import { lagHistogram } from "@/lib/returns/aggregate";
import { fmt, type ReturnRow } from "@/lib/returns/model";

export default function LagHistogramCard({ rows }: { rows: ReturnRow[] }) {
  const data = useMemo(() => lagHistogram(rows), [rows]);
  const negative = rows.filter((r) => r.lagDays !== null && r.lagDays < 0).length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="hourglass" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Days from ship date to return scan</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="h-[280px]">
          <BarChart
            data={data}
            xAxisKey="bucket"
            categories={["packages"]}
            seriesLabels={{ packages: "Packages" }}
            colors={["#27594F"]}
            showXAxis
            showYAxis
            showTooltip
            gridStyle="dashed"
            barRadius={4}
            enableAnimation={false}
          />
        </div>
        {negative > 0 && (
          <p className="text-xs text-muted-foreground">
            {fmt(negative)} packages were scanned before their recorded ship date and are left out.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
