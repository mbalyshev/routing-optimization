import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ProductAgg } from "@/lib/returns/aggregate";
import { fmt, fmtUsd } from "@/lib/returns/model";

type Metric = "packages" | "cogs";

export default function TopProductsCard({ products }: { products: ProductAgg[] }) {
  const [metric, setMetric] = useState<Metric>("packages");
  const top = useMemo(() => [...products].sort((a, b) => b[metric] - a[metric]).slice(0, 10), [products, metric]);
  const max = top[0]?.[metric] ?? 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="chart-bar" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Top returned products</CardTitle>
        </div>
        <ToggleGroup type="single" size="sm" variant="outline" value={metric} onValueChange={(v) => v && setMetric(v as Metric)}>
          <ToggleGroupItem value="packages" className="px-3 text-xs">
            By count
          </ToggleGroupItem>
          <ToggleGroupItem value="cogs" className="px-3 text-xs">
            By COGS
          </ToggleGroupItem>
        </ToggleGroup>
      </CardHeader>
      <CardContent>
        {top.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No matched products in this range.</p>
        ) : (
          <ol className="space-y-2.5">
            {top.map((p, i) => {
              const v = p[metric];
              const width = max > 0 ? Math.max(2, (v / max) * 100) : 0;
              return (
                <li key={p.id} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                      <span className="truncate" title={`${p.name} · ${p.num}`}>
                        {p.name}
                      </span>
                      <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
                        {p.type}
                      </Badge>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      <span className="font-semibold text-foreground">{metric === "packages" ? fmt(v) : fmtUsd(v)}</span>
                      {" · "}
                      {metric === "packages" ? fmtUsd(p.cogs) : `${fmt(p.packages)} pkgs`}
                    </span>
                  </div>
                  <div className="ml-7 h-2 rounded-full bg-muted">
                    <div className="h-2 rounded-full bg-[#27594F]" style={{ width: `${width}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
