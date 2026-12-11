import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import {
  type RenewalAgg,
  formatInt,
  formatDays,
  formatPct,
} from "@/lib/renewal-utils";

type KpiItem = {
  label: string;
  value: string;
  sub: string;
  icon: IconName;
  accent?: boolean;
};

export default function RenewalKPIs({ kpis }: { kpis: RenewalAgg }) {
  const items: KpiItem[] = [
    {
      label: "Renewal Events",
      value: formatInt(kpis.events),
      sub: "Rx ran out of refills or expired",
      icon: "pill",
    },
    {
      label: "Customers Affected",
      value: formatInt(kpis.users),
      sub: "Distinct users",
      icon: "users",
    },
    {
      label: "Re-approved",
      value: formatInt(kpis.reapprovedEvents),
      sub: `${formatInt(kpis.reapprovedUsers)} users · ${formatInt(kpis.equivalentEvents)} equivalent`,
      icon: "circle-check",
    },
    {
      label: "Re-approval Rate",
      value: formatPct(kpis.reapprovedEvents, kpis.events),
      sub: `${formatPct(kpis.reapprovedUsers, kpis.users)} of users`,
      icon: "percent",
      accent: true,
    },
    {
      label: "Median Days to Approval",
      value: formatDays(kpis.medianDays),
      sub: "Ran out → new Rx approved",
      icon: "timer",
    },
    {
      label: "Average Days to Approval",
      value: formatDays(kpis.avgDays),
      sub: "Skewed by long gaps",
      icon: "hourglass",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <Card key={item.label}>
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">{item.label}</span>
              <Icon icon={item.icon} className="h-4 w-4" />
            </div>
            <div
              className={`text-2xl font-semibold tabular-nums ${
                item.accent ? "text-primary" : ""
              }`}
            >
              {item.value}
            </div>
            <p className="text-xs text-muted-foreground truncate" title={item.sub}>
              {item.sub}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
