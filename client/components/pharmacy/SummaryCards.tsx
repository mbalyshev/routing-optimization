import { memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import {
  type PharmacySummary,
  PHARMACY_MAP,
  PHARMACY_TPS,
  formatNumber,
} from "@/lib/pharmacy-utils";
import { cn } from "@/lib/utils";

type ThroughputRow = {
  TRADING_PARTNER_NUM: number;
  FILLED_TODAY: number;
  SHIPPED_TODAY: number;
};

type SlaRow = {
  TRADING_PARTNER_NUM: number;
  SLA_ELIGIBLE: number;
  FILLED_SAME_DAY: number;
  NOT_YET_FILLED: number;
};

type SummaryCardsProps = {
  summaries: PharmacySummary[];
  combinedTotal: {
    orders: number;
    items: number;
    projectedOrders: number;
    projectedItems: number;
  };
  throughput?: ThroughputRow[];
  sla?: SlaRow[];
};

function PaceIcon({ pace }: { pace: PharmacySummary["paceIndicator"] }) {
  if (pace === "ahead")
    return <Icon icon="trending-up" className="h-4 w-4 text-emerald-600" />;
  if (pace === "behind")
    return <Icon icon="trending-down" className="h-4 w-4 text-red-500" />;
  return <Icon icon="minus" className="h-4 w-4 text-muted-foreground" />;
}

function paceBadgeVariant(
  pace: PharmacySummary["paceIndicator"]
): "default" | "secondary" | "destructive" | "outline" {
  if (pace === "ahead") return "default";
  if (pace === "behind") return "destructive";
  return "secondary";
}

function paceLabel(pace: PharmacySummary["paceIndicator"]): string {
  if (pace === "ahead") return "Ahead";
  if (pace === "behind") return "Behind";
  return "On Pace";
}

/** SLA gauge: circular progress ring + percentage */
function SlaGauge({ slaRow }: { slaRow: SlaRow }) {
  const pct = slaRow.SLA_ELIGIBLE > 0
    ? (slaRow.FILLED_SAME_DAY / slaRow.SLA_ELIGIBLE) * 100
    : 0;
  const remaining = slaRow.NOT_YET_FILLED;
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  // Color based on SLA health
  const color = pct >= 90 ? "text-emerald-600" : pct >= 70 ? "text-amber-500" : "text-red-500";
  const strokeColor = pct >= 90 ? "#059669" : pct >= 70 ? "#f59e0b" : "#ef4444";

  return (
    <div className="flex items-center gap-2">
      <div className="relative h-11 w-11 flex-shrink-0">
        <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
          <circle cx="22" cy="22" r={radius} fill="none" stroke="currentColor" strokeWidth="4" className="text-muted/40" />
          <circle
            cx="22" cy="22" r={radius} fill="none"
            stroke={strokeColor} strokeWidth="4"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        </svg>
        <span className={cn("absolute inset-0 flex items-center justify-center text-[11px] font-bold tabular-nums", color)}>
          {Math.round(pct)}%
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-[11px] text-muted-foreground leading-tight">Daily SLA</p>
        <p className="text-[10px] text-muted-foreground/70 leading-tight">
          {formatNumber(slaRow.FILLED_SAME_DAY)}/{formatNumber(slaRow.SLA_ELIGIBLE)}
          {remaining > 0 && <span className="ml-1">· {formatNumber(remaining)} pending</span>}
        </p>
      </div>
    </div>
  );
}

const PharmacyCard = memo(function PharmacyCard({
  summary,
  throughputRow,
  slaRow,
}: {
  summary: PharmacySummary;
  throughputRow?: ThroughputRow;
  slaRow?: SlaRow;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {summary.code} — {summary.name}
          </CardTitle>
          <Badge variant={paceBadgeVariant(summary.paceIndicator)} className="text-xs gap-1">
            <PaceIcon pace={summary.paceIndicator} />
            {paceLabel(summary.paceIndicator)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-2xl font-bold tabular-nums">
              {formatNumber(summary.totalOrders)}
            </p>
            <p className="text-xs text-muted-foreground">Orders</p>
          </div>
          <div>
            <p className="text-2xl font-bold tabular-nums">
              {formatNumber(summary.totalItems)}
            </p>
            <p className="text-xs text-muted-foreground">Items</p>
          </div>
        </div>

        {/* Filled / Shipped + SLA */}
        {(throughputRow || slaRow) && (
          <div className="border-t pt-2 space-y-2">
            {throughputRow && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-lg font-bold tabular-nums text-emerald-700">
                    {formatNumber(throughputRow.FILLED_TODAY)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Filled</p>
                </div>
                <div>
                  <p className="text-lg font-bold tabular-nums text-blue-700">
                    {formatNumber(throughputRow.SHIPPED_TODAY)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Shipped</p>
                </div>
              </div>
            )}
            {slaRow && <SlaGauge slaRow={slaRow} />}
          </div>
        )}

        <div className="border-t pt-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">EoD Projection</span>
            <span className="font-semibold tabular-nums">
              {formatNumber(summary.projectedOrders)} orders ·{" "}
              {formatNumber(summary.projectedItems)} items
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

const CombinedCard = memo(function CombinedCard({
  combinedTotal,
  throughput,
  sla,
}: {
  combinedTotal: SummaryCardsProps["combinedTotal"];
  throughput?: ThroughputRow[];
  sla?: SlaRow[];
}) {
  const totalFilled = throughput?.reduce((s, t) => s + t.FILLED_TODAY, 0) ?? 0;
  const totalShipped = throughput?.reduce((s, t) => s + t.SHIPPED_TODAY, 0) ?? 0;

  // Combined SLA
  const totalEligible = sla?.reduce((s, r) => s + r.SLA_ELIGIBLE, 0) ?? 0;
  const totalFilledSameDay = sla?.reduce((s, r) => s + r.FILLED_SAME_DAY, 0) ?? 0;
  const totalPending = sla?.reduce((s, r) => s + r.NOT_YET_FILLED, 0) ?? 0;
  const combinedSla: SlaRow | undefined = totalEligible > 0
    ? { TRADING_PARTNER_NUM: 0, SLA_ELIGIBLE: totalEligible, FILLED_SAME_DAY: totalFilledSameDay, NOT_YET_FILLED: totalPending }
    : undefined;

  return (
    <Card className="border-2">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          All Pharmacies
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-3xl font-bold tabular-nums">
              {formatNumber(combinedTotal.orders)}
            </p>
            <p className="text-xs text-muted-foreground">Total Orders</p>
          </div>
          <div>
            <p className="text-3xl font-bold tabular-nums">
              {formatNumber(combinedTotal.items)}
            </p>
            <p className="text-xs text-muted-foreground">Total Items</p>
          </div>
        </div>

        {/* Combined Filled / Shipped + SLA */}
        {(throughput || sla) && (
          <div className="border-t pt-2 space-y-2">
            {throughput && throughput.length > 0 && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-2xl font-bold tabular-nums text-emerald-700">
                    {formatNumber(totalFilled)}
                  </p>
                  <p className="text-xs text-muted-foreground">Filled</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums text-blue-700">
                    {formatNumber(totalShipped)}
                  </p>
                  <p className="text-xs text-muted-foreground">Shipped</p>
                </div>
              </div>
            )}
            {combinedSla && <SlaGauge slaRow={combinedSla} />}
          </div>
        )}

        <div className="border-t pt-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">EoD Projection</span>
            <span className="font-semibold tabular-nums">
              {formatNumber(combinedTotal.projectedOrders)} orders ·{" "}
              {formatNumber(combinedTotal.projectedItems)} items
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

export default function SummaryCards({
  summaries,
  combinedTotal,
  throughput,
  sla,
}: SummaryCardsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      <CombinedCard combinedTotal={combinedTotal} throughput={throughput} sla={sla} />
      {summaries.map((s) => (
        <PharmacyCard
          key={s.tp}
          summary={s}
          throughputRow={throughput?.find((t) => t.TRADING_PARTNER_NUM === s.tp)}
          slaRow={sla?.find((r) => r.TRADING_PARTNER_NUM === s.tp)}
        />
      ))}
    </div>
  );
}
