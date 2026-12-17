import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import type { Kpis } from "@/lib/returns/aggregate";
import { fmt, fmtPct, fmtUsd } from "@/lib/returns/model";

export default function ReturnsKPIs({ k }: { k: Kpis }) {
  const items: { label: string; value: string; sub: string; icon: IconName; tone?: string }[] = [
    {
      label: "Returned packages",
      value: fmt(k.packages),
      sub: `Distinct tracking #s · ${fmt(k.scans)} scans in range`,
      icon: "package-open",
    },
    {
      label: "Units returned",
      value: fmt(k.units),
      sub: "From the original ePost order lines (matched packages)",
      icon: "boxes",
    },
    {
      label: "Est. COGS impact",
      value: fmtUsd(k.cogs),
      sub: `Qty × ePost product cost · cost on file for ${fmtPct(k.cogsCoverage, 0)} of packages`,
      icon: "circle-dollar-sign",
    },
    {
      label: "Snowflake match rate",
      value: fmtPct(k.matchRate),
      sub: `${fmt(k.matched)} of ${fmt(k.withKey)} tracking #s found`,
      icon: "link",
      tone: k.matchRate !== null && k.matchRate < 90 ? "text-amber-700" : undefined,
    },
    {
      label: "Avg days ship → return scan",
      value: k.avgLag === null ? "—" : k.avgLag.toFixed(1),
      sub: k.medianLag === null ? "No matched shipments" : `Median ${k.medianLag} days`,
      icon: "timer",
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
