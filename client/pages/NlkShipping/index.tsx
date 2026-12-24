import { useState, useMemo, useCallback } from "react";
import { useApiData } from "@/hooks/useApiData";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import ShippingFilters from "@/components/nlk-shipping/ShippingFilters";
import ShippingKPIs from "@/components/nlk-shipping/ShippingKPIs";
import ShippingCharts from "@/components/nlk-shipping/ShippingCharts";
import PivotTable from "@/components/nlk-shipping/PivotTable";
import StateSummaryTable, { type StateSummaryRow } from "@/components/nlk-shipping/StateSummaryTable";
import DataQualityPanel from "@/components/nlk-shipping/DataQualityPanel";
import ShippingSkeleton from "@/components/nlk-shipping/ShippingSkeleton";
import {
  type Metric,
  ALL_STATE_CODES,
  TRAVEL_CODES,
  STATE_BY_CODE,
  defaultRange,
  eachDate,
  indexDaily,
  pivotDaily,
  pivotMonthly,
  pivotToCsv,
  downloadCsv,
} from "@/lib/nlk-shipping-utils";

function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return "Request failed";
}

export default function NlkShippingPage() {
  const [range, setRange] = useState(defaultRange);
  const [selectedStates, setSelectedStates] = useState<string[]>(ALL_STATE_CODES);
  const [travelOnly, setTravelOnly] = useState(false);
  const [metric, setMetric] = useState<Metric>("orders");

  const { data, loading, fetching, isError, error, refetch } = useApiData(
    "GetNlkStateShipments",
    range,
    { staleTime: 300_000, refetchOnWindowFocus: false, retry: 1 }
  );

  const states = travelOnly ? TRAVEL_CODES : selectedStates;
  const dates = useMemo(() => eachDate(range.startDate, range.endDate), [range]);
  const idx = useMemo(() => indexDaily(data?.daily ?? []), [data]);
  const daily = useMemo(() => pivotDaily(idx, dates, states, metric), [idx, dates, states, metric]);
  const monthly = useMemo(() => pivotMonthly(idx, dates, states, metric), [idx, dates, states, metric]);

  const summary = useMemo(() => {
    const dayCount = Math.max(1, dates.length);
    const nlkAll = daily.reduce((s, r) => s + r.nlkAll, 0);
    const grandTotal = daily.reduce((s, r) => s + r.total, 0);
    const travelTotal = daily.reduce((s, r) => s + r.travel, 0);
    const make = (code: string, total: number): StateSummaryRow => ({
      code,
      total,
      avgPerDay: total / dayCount,
      shareOfSelected: grandTotal > 0 ? (total / grandTotal) * 100 : null,
      shareOfNlk: nlkAll > 0 ? (total / nlkAll) * 100 : null,
    });
    const perState = states
      .map((c) => make(c, daily.reduce((s, r) => s + (r.values[c] ?? 0), 0)))
      .sort((a, b) => b.total - a.total);
    const travelSelected = states.some((c) => STATE_BY_CODE[c]?.travel);
    const busiest = perState.find((r) => r.total > 0) ?? null;
    return {
      dayCount,
      nlkAll,
      grandTotal,
      travelTotal,
      travelSelected,
      perState,
      travel: travelSelected ? make("TRAVEL", travelTotal) : null,
      grand: make("ALL", grandTotal),
      busiest: busiest ? { code: busiest.code, value: busiest.total } : null,
    };
  }, [daily, dates.length, states]);

  const handleApplyRange = useCallback((startDate: string, endDate: string) => {
    setRange({ startDate, endDate });
  }, []);

  const exportPivot = useCallback(
    (kind: "daily" | "monthly") => {
      const rows = kind === "daily" ? daily : monthly;
      const { header, body } = pivotToCsv(
        rows,
        states.filter((c) => !STATE_BY_CODE[c]?.travel).concat(states.filter((c) => STATE_BY_CODE[c]?.travel)),
        kind === "daily" ? "Ship date (PT)" : "Month",
        kind === "monthly"
      );
      downloadCsv(`nlk-${kind}-${metric}_${range.startDate}_to_${range.endDate}.csv`, header, body);
    },
    [daily, monthly, states, metric, range]
  );

  return (
    <div className="h-full space-y-6 overflow-auto p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Shipping Analytics</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Orders shipped from Northlake to {ALL_STATE_CODES.length} states (
          {[...ALL_STATE_CODES].sort().join(", ")}), by ship-to address. Days are Pacific time.
          Arkansas and Oklahoma are grouped as travel states.
        </p>
      </div>

      <ShippingFilters
        startDate={range.startDate}
        endDate={range.endDate}
        selectedStates={selectedStates}
        travelOnly={travelOnly}
        metric={metric}
        fetching={fetching}
        onApplyRange={handleApplyRange}
        onStatesChange={setSelectedStates}
        onTravelOnlyChange={setTravelOnly}
        onMetricChange={setMetric}
        onRefresh={() => refetch()}
      />

      {loading ? (
        <ShippingSkeleton />
      ) : isError || !data ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Icon icon="triangle-alert" className="h-10 w-10 text-destructive" />
          <p className="font-medium text-destructive">Couldn't load NLK shipping data</p>
          <p className="max-w-md text-center text-sm text-muted-foreground">
            {error ? errorMessage(error) : "No data returned"}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            <Icon icon="refresh-cw" className="mr-2 h-4 w-4" />
            Retry
          </Button>
        </div>
      ) : states.length === 0 ? (
        <div className="rounded-lg border border-dashed py-16 text-center text-sm text-muted-foreground">
          Pick at least one state to see volume.
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity ${fetching ? "opacity-70" : ""}`}>
          {fetching && <p className="text-xs text-muted-foreground">Updating…</p>}

          <ShippingKPIs
            metric={metric}
            total={summary.grandTotal}
            avgPerDay={summary.grandTotal / summary.dayCount}
            dayCount={summary.dayCount}
            busiestState={summary.busiest}
            travelTotal={summary.travelTotal}
            travelSelected={summary.travelSelected}
            shareOfNlk={summary.nlkAll > 0 ? (summary.grandTotal / summary.nlkAll) * 100 : null}
          />

          <ShippingCharts daily={daily} monthly={monthly} states={states} metric={metric} />

          <StateSummaryTable
            rows={summary.perState}
            travel={summary.travel}
            grand={summary.grand}
            nlkAll={summary.nlkAll}
            metric={metric}
          />

          <PivotTable
            title="Monthly volume"
            icon="calendar-range"
            periodLabel="Month"
            rows={monthly}
            states={states}
            showMoM
            pageSize={24}
            onExport={() => exportPivot("monthly")}
          />

          <PivotTable
            title="Daily volume"
            icon="calendar-days"
            periodLabel="Day"
            rows={daily}
            states={states}
            pageSize={20}
            newestFirst
            onExport={() => exportPivot("daily")}
          />

          <DataQualityPanel issues={data.issues} issueCount={data.issueCount} />
        </div>
      )}
    </div>
  );
}
