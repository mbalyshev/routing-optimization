import { useMemo, memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { PHARMACY_MAP, PHARMACY_TPS, formatNumber } from "@/lib/pharmacy-utils";
import { BarChart } from "@/components/ui/bar-chart";

type PipelineRow = {
  TRADING_PARTNER_NUM: number;
  STATUS_NUM: number;
  STATUS_LABEL: string;
  ITEM_COUNT: number;
};

type ThroughputRow = {
  TRADING_PARTNER_NUM: number;
  FILLED_TODAY: number;
  SHIPPED_TODAY: number;
};

type PipelineStatusProps = {
  pipeline: PipelineRow[];
  throughput: ThroughputRow[];
  loading: boolean;
};

// Pipeline stages in logical flow order
const PIPELINE_ORDER = ["Open", "Open Profile", "Profiled", "Workflow", "Filled", "Shipped", "Cancelled", "Returned", "Returned (Partial)", "Request For New Rx"];

const STATUS_COLORS: Record<string, string> = {
  Open: "oklch(0.65 0.12 250)",
  "Open Profile": "oklch(0.60 0.10 260)",
  Profiled: "var(--chart-1)",
  Workflow: "var(--chart-3)",
  Filled: "var(--chart-2)",
  Shipped: "oklch(0.55 0.16 170)",
  Cancelled: "oklch(0.6 0.18 25)",
  Returned: "oklch(0.6 0.12 40)",
  "Returned (Partial)": "oklch(0.6 0.10 50)",
  "Request For New Rx": "oklch(0.6 0.14 280)",
};

/* ── Throughput cards (items filled / shipped today by datetime) ── */
const ThroughputCards = memo(function ThroughputCards({
  throughput,
}: {
  throughput: ThroughputRow[];
}) {
  const totals = throughput.reduce(
    (acc, t) => ({
      filled: acc.filled + t.FILLED_TODAY,
      shipped: acc.shipped + t.SHIPPED_TODAY,
    }),
    { filled: 0, shipped: 0 }
  );

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-muted-foreground">
        Today's Throughput
        <span className="ml-1 text-[11px] font-normal">(items processed today, any order date)</span>
      </h4>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {/* Total */}
        <div className="rounded-lg border bg-accent/30 p-3 space-y-1">
          <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wide">All Pharmacies</p>
          <div className="flex items-baseline gap-4">
            <div>
              <p className="text-xl font-bold tabular-nums">{formatNumber(totals.filled)}</p>
              <p className="text-[11px] text-muted-foreground">Filled</p>
            </div>
            <div>
              <p className="text-xl font-bold tabular-nums">{formatNumber(totals.shipped)}</p>
              <p className="text-[11px] text-muted-foreground">Shipped</p>
            </div>
          </div>
        </div>

        {PHARMACY_TPS.map((tp) => {
          const t = throughput.find((r) => r.TRADING_PARTNER_NUM === tp);
          const pharmacy = PHARMACY_MAP[tp];
          return (
            <div key={tp} className="rounded-lg border p-3 space-y-1">
              <p className="text-[11px] text-muted-foreground font-medium">{pharmacy.code} — {pharmacy.name}</p>
              <div className="flex items-baseline gap-4">
                <div>
                  <p className="text-xl font-bold tabular-nums">{formatNumber(t?.FILLED_TODAY ?? 0)}</p>
                  <p className="text-[11px] text-muted-foreground">Filled</p>
                </div>
                <div>
                  <p className="text-xl font-bold tabular-nums">{formatNumber(t?.SHIPPED_TODAY ?? 0)}</p>
                  <p className="text-[11px] text-muted-foreground">Shipped</p>
                </div>
              </div>
              {/* Fill-to-ship ratio */}
              {t && t.FILLED_TODAY > 0 && (
                <div className="pt-1">
                  <div className="flex h-2 rounded-full overflow-hidden bg-muted">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, (t.SHIPPED_TODAY / t.FILLED_TODAY) * 100)}%`,
                        backgroundColor: pharmacy.color,
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {((t.SHIPPED_TODAY / t.FILLED_TODAY) * 100).toFixed(0)}% ship rate
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});

/* ── Per-pharmacy pipeline bar ── */
const PharmacyPipeline = memo(function PharmacyPipeline({
  tp,
  items,
}: {
  tp: number;
  items: PipelineRow[];
}) {
  const pharmacy = PHARMACY_MAP[tp];
  const total = items.reduce((s, i) => s + i.ITEM_COUNT, 0);

  const sorted = [...items].sort(
    (a, b) =>
      PIPELINE_ORDER.indexOf(a.STATUS_LABEL) -
      PIPELINE_ORDER.indexOf(b.STATUS_LABEL)
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold">{pharmacy.code} — {pharmacy.name}</h4>
        <span className="text-xs text-muted-foreground">{formatNumber(total)} total items (by order date)</span>
      </div>

      {/* Stacked progress bar */}
      <div className="flex h-6 rounded-md overflow-hidden border">
        {sorted
          .filter((i) => i.STATUS_LABEL !== "Cancelled")
          .map((item) => {
            const pct = total > 0 ? (item.ITEM_COUNT / total) * 100 : 0;
            if (pct < 0.5) return null;
            return (
              <div
                key={item.STATUS_LABEL}
                className="flex items-center justify-center text-[10px] font-medium text-white transition-all"
                style={{
                  width: `${pct}%`,
                  backgroundColor: STATUS_COLORS[item.STATUS_LABEL] ?? "var(--muted)",
                  minWidth: pct > 3 ? undefined : "16px",
                }}
                title={`${item.STATUS_LABEL}: ${formatNumber(item.ITEM_COUNT)} (${pct.toFixed(1)}%)`}
              >
                {pct > 8 ? `${item.STATUS_LABEL}` : ""}
              </div>
            );
          })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {sorted.map((item) => (
          <div key={item.STATUS_LABEL} className="flex items-center gap-1.5 text-xs">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: STATUS_COLORS[item.STATUS_LABEL] ?? "var(--muted)" }}
            />
            <span className="text-muted-foreground">{item.STATUS_LABEL}:</span>
            <span className="font-semibold tabular-nums">{formatNumber(item.ITEM_COUNT)}</span>
            <span className="text-muted-foreground/60">
              ({total > 0 ? ((item.ITEM_COUNT / total) * 100).toFixed(1) : 0}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});

function PipelineSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-3 rounded-lg border space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-6 w-full" />
          <div className="flex gap-3">
            {[1, 2, 3, 4].map((j) => (
              <Skeleton key={j} className="h-3 w-20" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PipelineStatus({ pipeline, throughput, loading }: PipelineStatusProps) {
  const chartData = useMemo(() => {
    const statuses = [...new Set(pipeline.map((p) => p.STATUS_LABEL))].sort(
      (a, b) => PIPELINE_ORDER.indexOf(a) - PIPELINE_ORDER.indexOf(b)
    );

    return statuses
      .filter((s) => s !== "Cancelled")
      .map((status) => {
        const point: Record<string, string | number> = { status };
        for (const tp of PHARMACY_TPS) {
          const code = PHARMACY_MAP[tp].code;
          const match = pipeline.find(
            (p) => p.TRADING_PARTNER_NUM === tp && p.STATUS_LABEL === status
          );
          point[code] = match?.ITEM_COUNT ?? 0;
        }
        return point;
      });
  }, [pipeline]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="git-branch" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Order Pipeline & Throughput</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <PipelineSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Throughput section (filled/shipped today by datetime) */}
            {throughput.length > 0 && <ThroughputCards throughput={throughput} />}

            {/* Divider */}
            <div className="border-t pt-4">
              <h4 className="text-sm font-medium text-muted-foreground mb-3">
                Order Status Breakdown
                <span className="ml-1 text-[11px] font-normal">(today's orders by current status)</span>
              </h4>
            </div>

            {/* Bar chart comparison */}
            <div className="h-[280px]">
              <BarChart
                data={chartData}
                xAxisKey="status"
                categories={PHARMACY_TPS.map((tp) => PHARMACY_MAP[tp].code)}
                colors={PHARMACY_TPS.map((tp) => PHARMACY_MAP[tp].color)}
                showXAxis
                showYAxis
                showTooltip
                showLegend
                gridStyle="dashed"
                barRadius={4}
              />
            </div>

            {/* Per-pharmacy breakdown */}
            <div className="grid grid-cols-1 gap-6 pt-2 border-t">
              {PHARMACY_TPS.map((tp) => (
                <PharmacyPipeline
                  key={tp}
                  tp={tp}
                  items={pipeline.filter((p) => p.TRADING_PARTNER_NUM === tp)}
                />
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
