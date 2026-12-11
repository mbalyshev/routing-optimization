import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import {
  type RenewalAgg,
  OUTCOMES,
  formatInt,
  formatDays,
  pct,
} from "@/lib/renewal-utils";

type OutcomeBreakdownProps = {
  byOutcome: RenewalAgg[];
  totalEvents: number;
  selectedOutcome: string | null;
  onSelectOutcome: (outcome: string | null) => void;
};

export default function OutcomeBreakdown({
  byOutcome,
  totalEvents,
  selectedOutcome,
  onSelectOutcome,
}: OutcomeBreakdownProps) {
  const rows = useMemo(
    () =>
      OUTCOMES.map((o) => {
        const match = byOutcome.find((r) => r.label === o.label);
        return {
          ...o,
          events: match?.events ?? 0,
          users: match?.users ?? 0,
          medianDays: match?.medianDays ?? null,
        };
      }),
    [byOutcome]
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="git-fork" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">What happened after the Rx ran out</CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">
          Click an outcome to filter the event list below.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Stacked share bar */}
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
          {rows.map((r) =>
            r.events > 0 ? (
              <div
                key={r.label}
                style={{ width: `${pct(r.events, totalEvents)}%`, background: r.color }}
                title={`${r.label}: ${pct(r.events, totalEvents).toFixed(1)}%`}
              />
            ) : null
          )}
        </div>

        <div className="divide-y rounded-lg border">
          {rows.map((r) => {
            const share = pct(r.events, totalEvents);
            const active = selectedOutcome === r.label;
            return (
              <button
                key={r.label}
                type="button"
                onClick={() => onSelectOutcome(active ? null : r.label)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 ${
                  active ? "bg-muted" : ""
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: r.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{r.label}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {r.description}
                  </div>
                </div>
                <div className="hidden w-32 sm:block">
                  <div className="h-1.5 w-full rounded-full bg-muted">
                    <div
                      className="h-1.5 rounded-full"
                      style={{ width: `${share}%`, background: r.color }}
                    />
                  </div>
                </div>
                <div className="w-24 text-right">
                  <div className="text-sm font-semibold tabular-nums">
                    {formatInt(r.events)}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {share.toFixed(1)}%
                  </div>
                </div>
                <div className="hidden w-24 text-right md:block">
                  <div className="text-sm tabular-nums">{formatInt(r.users)}</div>
                  <div className="text-xs text-muted-foreground">users</div>
                </div>
                <div className="hidden w-20 text-right md:block">
                  <div className="text-sm tabular-nums">{formatDays(r.medianDays)}</div>
                  <div className="text-xs text-muted-foreground">median</div>
                </div>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
