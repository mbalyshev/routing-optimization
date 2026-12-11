import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import { type Kpis, fmt, fmtCompact, fmtPct, pct } from "@/lib/routing-utils";

export default function RoutingKPIs({ k }: { k: Kpis }) {
  const known = k.nonOptimal - k.invCounts.Unknown;
  const items: { label: string; value: string; sub: string; icon: IconName; tone?: string }[] = [
    {
      label: "Optimization rate",
      value: fmtPct(pct(k.optimal, k.shipped)),
      sub: `${fmt(k.optimal)} of ${fmt(k.shipped)} orders from priority-1 site`,
      icon: "target",
    },
    {
      label: "Priority 1 or 2 rate",
      value: fmtPct(pct(k.optimal + k.acceptable, k.shipped)),
      sub: `${fmt(k.acceptable)} orders from priority-2 site`,
      icon: "circle-check",
    },
    {
      label: "Non-optimal orders",
      value: fmt(k.nonOptimal),
      sub: `${fmt(k.misrouted)} misrouted (P3/P4) · ${fmt(k.acceptable)} acceptable`,
      icon: "shuffle",
    },
    {
      label: "True routing misses",
      value: fmt(k.trueMisses),
      sub: `Stock was available · ${fmtPct(pct(k.trueMisses, known))} of non-optimal with known inventory`,
      icon: "circle-alert",
      tone: "text-destructive",
    },
    {
      label: "Excess miles",
      value: fmtCompact(k.excessMiles),
      sub: `Straight-line vs priority-1 site · ${
        k.nonOptimal > 0 ? Math.round(k.excessMiles / k.nonOptimal).toLocaleString("en-US") : "—"
      } mi per order`,
      icon: "route",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {items.map((it) => (
        <Card key={it.label}>
          <CardContent className="space-y-1 p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">{it.label}</span>
              <Icon icon={it.icon} className="h-4 w-4" />
            </div>
            <div className={`text-2xl font-semibold tabular-nums ${it.tone ?? ""}`}>{it.value}</div>
            <p className="line-clamp-2 text-xs text-muted-foreground" title={it.sub}>
              {it.sub}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
