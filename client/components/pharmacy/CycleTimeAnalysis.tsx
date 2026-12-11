import { useMemo, memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { LineChart } from "@/components/ui/line-chart";
import { PHARMACY_MAP, PHARMACY_TPS, formatNumber, formatHourShort } from "@/lib/pharmacy-utils";

type CycleSummary = {
  TRADING_PARTNER_NUM: number;
  AVG_FILL_TO_SHIP_MINS: number | null;
  MEDIAN_FILL_TO_SHIP_MINS: number | null;
  MIN_FILL_TO_SHIP_MINS: number | null;
  MAX_FILL_TO_SHIP_MINS: number | null;
  ITEM_COUNT: number;
};

type HourlyCycle = {
  TRADING_PARTNER_NUM: number;
  HOUR_OF_DAY: number;
  AVG_FILL_TO_SHIP_MINS: number | null;
  ITEM_COUNT: number;
};

type CycleTimeAnalysisProps = {
  summary: CycleSummary[];
  hourly: HourlyCycle[];
  loading: boolean;
};

function formatMinutes(mins: number | null): string {
  if (mins == null) return "—";
  if (mins < 0) return "—";
  const hours = Math.floor(mins / 60);
  const remainder = Math.round(mins % 60);
  if (hours === 0) return `${remainder}m`;
  return `${hours}h ${remainder}m`;
}

const PharmacyCycleCard = memo(function PharmacyCycleCard({
  data,
}: {
  data: CycleSummary;
}) {
  const pharmacy = PHARMACY_MAP[data.TRADING_PARTNER_NUM];
  const avg = data.AVG_FILL_TO_SHIP_MINS;
  const median = data.MEDIAN_FILL_TO_SHIP_MINS;
  const min = data.MIN_FILL_TO_SHIP_MINS;
  const max = data.MAX_FILL_TO_SHIP_MINS;

  return (
    <div className="p-4 rounded-lg border space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold">
          {pharmacy.code} — {pharmacy.name}
        </h4>
        <span className="text-xs text-muted-foreground">
          {formatNumber(data.ITEM_COUNT)} items shipped
        </span>
      </div>

      {/* Main metric */}
      <div className="flex items-baseline gap-3">
        <div>
          <p className="text-3xl font-bold tabular-nums">
            {formatMinutes(avg)}
          </p>
          <p className="text-xs text-muted-foreground">Avg Fill → Ship</p>
        </div>
        <div className="border-l pl-3">
          <p className="text-lg font-semibold tabular-nums text-muted-foreground">
            {formatMinutes(median)}
          </p>
          <p className="text-xs text-muted-foreground">Median</p>
        </div>
      </div>

      {/* Min/Max range bar */}
      {min != null && max != null && avg != null && max > 0 && (
        <div className="space-y-1 pt-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Min: {formatMinutes(min)}</span>
            <span>Max: {formatMinutes(max)}</span>
          </div>
          <div className="relative h-2 bg-muted rounded-full overflow-hidden">
            {/* Range bar */}
            <div
              className="absolute h-full rounded-full opacity-30"
              style={{
                left: `${(min / max) * 100}%`,
                width: `${((max - min) / max) * 100}%`,
                backgroundColor: pharmacy.color,
              }}
            />
            {/* Average marker */}
            <div
              className="absolute h-full w-1 rounded-full"
              style={{
                left: `${Math.min(100, (avg / max) * 100)}%`,
                backgroundColor: pharmacy.color,
              }}
            />
            {/* Median marker */}
            {median != null && (
              <div
                className="absolute h-full w-1 rounded-full opacity-50"
                style={{
                  left: `${Math.min(100, (median / max) * 100)}%`,
                  backgroundColor: pharmacy.color,
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
});

function CycleSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="p-4 rounded-lg border space-y-3">
            <Skeleton className="h-4 w-32" />
            <div className="flex items-baseline gap-3">
              <div className="space-y-1">
                <Skeleton className="h-9 w-24" />
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="space-y-1 border-l pl-3">
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-3 w-12" />
              </div>
            </div>
            <Skeleton className="h-2 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[250px] w-full" />
    </div>
  );
}

export default function CycleTimeAnalysis({
  summary,
  hourly,
  loading,
}: CycleTimeAnalysisProps) {
  // Build hourly chart data (x = hour item was filled)
  const chartData = useMemo(() => {
    const hours = [...new Set(hourly.map((h) => h.HOUR_OF_DAY))].sort((a, b) => a - b);

    return hours.map((hour) => {
      const point: Record<string, string | number> = {
        hour: formatHourShort(hour),
      };
      for (const tp of PHARMACY_TPS) {
        const match = hourly.find(
          (h) => h.TRADING_PARTNER_NUM === tp && h.HOUR_OF_DAY === hour
        );
        const code = PHARMACY_MAP[tp].code;
        if (match?.AVG_FILL_TO_SHIP_MINS != null && match.AVG_FILL_TO_SHIP_MINS >= 0) {
          point[code] = Math.round(match.AVG_FILL_TO_SHIP_MINS);
        }
      }
      return point;
    });
  }, [hourly]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="timer" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">
            Cycle Time — Fill to Ship
            <span className="text-xs font-normal text-muted-foreground ml-2">
              Clock starts at 6:30 AM local or fill time (whichever is later)
            </span>
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <CycleSkeleton />
        ) : summary.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Icon icon="clock" className="h-8 w-8 mb-2" />
            <p className="text-sm">No cycle time data available yet</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PHARMACY_TPS.map((tp) => {
                const data = summary.find((s) => s.TRADING_PARTNER_NUM === tp);
                if (!data) return null;
                return <PharmacyCycleCard key={tp} data={data} />;
              })}
            </div>

            {/* Hourly fill-to-ship trend */}
            {chartData.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-3">
                  Avg Fill → Ship Time by Fill Hour (minutes)
                </h4>
                <div className="h-[250px]">
                  <LineChart
                    data={chartData}
                    xAxisKey="hour"
                    categories={PHARMACY_TPS.map((tp) => PHARMACY_MAP[tp].code)}
                    seriesLabels={Object.fromEntries(
                      PHARMACY_TPS.map((tp) => [
                        PHARMACY_MAP[tp].code,
                        `${PHARMACY_MAP[tp].code} Fill→Ship (min)`,
                      ])
                    )}
                    colors={PHARMACY_TPS.map((tp) => PHARMACY_MAP[tp].color)}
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
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
