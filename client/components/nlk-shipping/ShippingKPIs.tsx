import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import { type Metric, METRIC_LABELS, STATE_BY_CODE, fmt, fmtPct } from "@/lib/nlk-shipping-utils";

type ShippingKPIsProps = {
  metric: Metric;
  total: number;
  avgPerDay: number;
  dayCount: number;
  busiestState: { code: string; value: number } | null;
  travelTotal: number;
  travelSelected: boolean;
  shareOfNlk: number | null;
};

export default function ShippingKPIs({
  metric,
  total,
  avgPerDay,
  dayCount,
  busiestState,
  travelTotal,
  travelSelected,
  shareOfNlk,
}: ShippingKPIsProps) {
  const unit = METRIC_LABELS[metric].toLowerCase();
  const items: { label: string; value: string; sub: string; icon: IconName }[] = [
    {
      label: `Total ${unit} shipped`,
      value: fmt(total),
      sub: `${fmtPct(shareOfNlk)} of all NLK outbound`,
      icon: "package-check",
    },
    {
      label: "Average per day",
      value: avgPerDay.toLocaleString("en-US", { maximumFractionDigits: 1 }),
      sub: `Across ${fmt(dayCount)} calendar days`,
      icon: "calendar-days",
    },
    {
      label: "Busiest state",
      value: busiestState ? busiestState.code : "—",
      sub: busiestState
        ? `${STATE_BY_CODE[busiestState.code]?.name} · ${fmt(busiestState.value)} ${unit}`
        : "No volume",
      icon: "trophy",
    },
    {
      label: "Travel states (AR + OK)",
      value: travelSelected ? fmt(travelTotal) : "—",
      sub: travelSelected
        ? `${fmtPct(total > 0 ? (travelTotal / total) * 100 : null)} of selected states`
        : "Not in current state filter",
      icon: "plane",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map((k) => (
        <Card key={k.label}>
          <CardContent className="space-y-1 p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">{k.label}</span>
              <Icon icon={k.icon} className="h-4 w-4" />
            </div>
            <div className="text-2xl font-semibold tabular-nums">{k.value}</div>
            <p className="truncate text-xs text-muted-foreground" title={k.sub}>
              {k.sub}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
