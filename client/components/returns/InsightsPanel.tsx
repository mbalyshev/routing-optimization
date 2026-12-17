import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import type { Insight } from "@/lib/returns/aggregate";
import { cn } from "@/lib/utils";

const TONE: Record<Insight["tone"], { icon: IconName; cls: string }> = {
  warn: { icon: "triangle-alert", cls: "border-amber-200 bg-amber-50 text-amber-900" },
  info: { icon: "info", cls: "border-border bg-muted/40 text-foreground" },
  good: { icon: "trending-down", cls: "border-emerald-200 bg-emerald-50 text-emerald-900" },
};

export default function InsightsPanel({ insights }: { insights: Insight[] }) {
  return (
    <div className="rounded-lg border bg-background p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon icon="sparkles" className="h-5 w-5 text-muted-foreground" />
        <h2 className="text-base font-semibold">Key trends & anomalies</h2>
        <span className="text-xs text-muted-foreground">Calculated from the filtered data</span>
      </div>
      {insights.length === 0 ? (
        <p className="text-sm text-muted-foreground">Not enough data in this range to call out trends.</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {insights.map((i) => (
            <div key={i.title} className={cn("flex gap-3 rounded-md border p-3", TONE[i.tone].cls)}>
              <Icon icon={TONE[i.tone].icon} className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-0.5">
                <p className="text-sm font-medium">{i.title}</p>
                <p className="text-xs opacity-80">{i.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
