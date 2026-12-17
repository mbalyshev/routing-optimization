import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LineChart } from "@/components/ui/line-chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { timeSeries, type Grain } from "@/lib/returns/aggregate";
import type { ReturnRow } from "@/lib/returns/model";

export default function VolumeTrendCard({ rows, start, end }: { rows: ReturnRow[]; start: string; end: string }) {
  const [grain, setGrain] = useState<Grain>("week");
  const data = useMemo(() => timeSeries(rows, start, end, grain), [rows, start, end, grain]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="chart-line" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Return volume over time</CardTitle>
        </div>
        <ToggleGroup type="single" size="sm" variant="outline" value={grain} onValueChange={(v) => v && setGrain(v as Grain)}>
          <ToggleGroupItem value="day" className="px-3 text-xs">
            Daily
          </ToggleGroupItem>
          <ToggleGroupItem value="week" className="px-3 text-xs">
            Weekly
          </ToggleGroupItem>
        </ToggleGroup>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Return scans (and how many weren't found in Snowflake)</p>
          <div className="h-[260px]">
            <LineChart
              data={data}
              xAxisKey="label"
              categories={["scans", "notFound"]}
              seriesLabels={{ scans: "Return scans", notFound: "Not found in Snowflake" }}
              colors={["#27594F", "#D97706"]}
              showXAxis
              showYAxis
              showTooltip
              showLegend
              gridStyle="dashed"
              lineType="monotone"
              strokeWidth={2}
              showDots={grain === "week"}
              enableAnimation={false}
            />
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Estimated COGS impact ($)</p>
          <div className="h-[260px]">
            <LineChart
              data={data}
              xAxisKey="label"
              categories={["cogs"]}
              seriesLabels={{ cogs: "Est. COGS ($)" }}
              colors={["#6CC22E"]}
              showXAxis
              showYAxis
              showTooltip
              showLegend
              gridStyle="dashed"
              lineType="monotone"
              strokeWidth={2}
              showDots={grain === "week"}
              enableAnimation={false}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
