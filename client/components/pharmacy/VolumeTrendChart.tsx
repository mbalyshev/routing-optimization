import { memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart } from "@/components/ui/line-chart";

type VolumeTrendChartProps = {
  chartData: Record<string, string | number>[];
};

export default memo(function VolumeTrendChart({
  chartData,
}: VolumeTrendChartProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">
          Cumulative Orders by Hour
          <span className="text-xs font-normal text-muted-foreground ml-2">
            (PST)
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[320px]">
          <LineChart
            data={chartData}
            xAxisKey="hour"
            categories={["PDX", "HBG", "NLK", "PDX Avg", "HBG Avg", "NLK Avg"]}
            seriesLabels={{
              PDX: "PDX (Today)",
              HBG: "HBG (Today)",
              NLK: "NLK (Today)",
              "PDX Avg": "PDX (Avg)",
              "HBG Avg": "HBG (Avg)",
              "NLK Avg": "NLK (Avg)",
            }}
            colors={[
              "var(--chart-1)",
              "var(--chart-2)",
              "var(--chart-3)",
              "oklch(0.55 0.14 160 / 0.35)",
              "oklch(0.65 0.18 145 / 0.35)",
              "oklch(0.75 0.16 85 / 0.35)",
            ]}
            lineType="monotone"
            strokeWidth={2}
            showXAxis
            showYAxis
            showTooltip
            showLegend
            showDots={false}
            connectNulls
            gridStyle="dashed"
          />
        </div>
      </CardContent>
    </Card>
  );
});
