import { useCallback, useMemo, useState } from "react";
import { useApiData } from "@/hooks/useApiData";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import RoutingFilters from "./RoutingFilters";
import RoutingKPIs from "./RoutingKPIs";
import SiteMatrix from "./SiteMatrix";
import RoutingTrend from "./RoutingTrend";
import SiteBreakdownTable from "./SiteBreakdownTable";
import RerouteProductsTable from "./RerouteProductsTable";
import StateRoutingTable from "./StateRoutingTable";
import RoutingCoveragePanel from "./RoutingCoveragePanel";
import RoutingValidationCard from "./RoutingValidationCard";
import RoutingSkeleton from "./RoutingSkeleton";
import { PRIORITY_PAYLOAD } from "@/lib/routing-priority";
import { exportRoutingReport } from "@/lib/routing-excel-report";
import { toast } from "sonner";
import { defaultRange, downloadCsv, pacificYesterday } from "@/lib/nlk-shipping-utils";
import {
  EMPTY_FILTERS,
  INV_LABELS,
  type InvClass,
  type RoutingFilters as Filters,
  applyFilters,
  buildMatrix,
  buildMonthly,
  buildProductRows,
  buildSiteRows,
  buildStateRows,
  computeKpis,
  filledByLabel,
} from "@/lib/routing-utils";

function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return "Request failed";
}

const QUERY_OPTS = { staleTime: 600_000, refetchOnWindowFocus: false, retry: 1 } as const;

export default function RoutingOptimizationTab() {
  const [range, setRange] = useState(defaultRange);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [checkDay, setCheckDay] = useState<string | null>(pacificYesterday);
  const [exportingReport, setExportingReport] = useState(false);

  const { data, loading, fetching, isError, error, refetch } = useApiData(
    "GetRoutingSummary",
    { ...range, priorities: PRIORITY_PAYLOAD },
    QUERY_OPTS
  );

  const validation = useApiData(
    "GetRoutingValidation",
    { day: checkDay ?? "", priorities: PRIORITY_PAYLOAD },
    { ...QUERY_OPTS, enabled: !!checkDay }
  );

  const agg = useMemo(() => data?.agg ?? [], [data]);
  const filtered = useMemo(() => applyFilters(agg, filters), [agg, filters]);
  const kpis = useMemo(() => computeKpis(filtered, filters), [filtered, filters]);
  const matrix = useMemo(() => buildMatrix(filtered), [filtered]);
  const months = useMemo(() => buildMonthly(filtered, filters), [filtered, filters]);
  const siteRows = useMemo(() => buildSiteRows(filtered, filters), [filtered, filters]);
  const stateRows = useMemo(() => buildStateRows(filtered), [filtered]);
  const productRows = useMemo(() => buildProductRows(data?.products ?? [], filters), [data, filters]);
  const stateOptions = useMemo(
    () => [...new Set(agg.map((r) => r.state).filter((s): s is string => !!s))].sort(),
    [agg]
  );

  const suffix = `${range.startDate}_to_${range.endDate}`;

  const exportSites = useCallback(() => {
    downloadCsv(
      `routing-by-site_${suffix}.csv`,
      ["Priority-1 site", "Should have received", "Kept", "Optimization rate %", "Lost", "Out of stock", "Not stocked", "Stock was available", "Unknown", "Total shipped by site"],
      siteRows.map((r) => [
        r.site,
        r.demand,
        r.kept,
        r.rate === null ? "" : r.rate.toFixed(2),
        r.lost,
        r.inv["Out of stock"],
        r.inv["Not stocked"],
        r.inv["Stock available"],
        r.inv.Unknown,
        r.shippedTotal,
      ])
    );
  }, [siteRows, suffix]);

  const exportProducts = useCallback(() => {
    downloadCsv(
      `routing-reroute-products_${suffix}.csv`,
      ["Product number", "Product", "Reason", "Preferred site", "Filled by", "Rerouted orders", "Units"],
      productRows.map((r) => [
        r.prodNumber,
        r.prodName ?? "",
        INV_LABELS[r.invClass as InvClass] ?? r.invClass,
        r.pref1,
        filledByLabel(r.filledBy),
        r.orders,
        r.units,
      ])
    );
  }, [productRows, suffix]);

  const exportStates = useCallback(() => {
    downloadCsv(
      `routing-by-state_${suffix}.csv`,
      ["State", "Shipped orders", "Optimization rate %", "P1 or P2 rate %", "Usual preferred site", "Most common actual site", "Share of state %"],
      stateRows.map((r) => [
        r.state,
        r.shipped,
        r.rate === null ? "" : r.rate.toFixed(2),
        r.p12Rate === null ? "" : r.p12Rate.toFixed(2),
        r.pref1 ?? "",
        r.topSite ?? "",
        r.topSiteShare === null ? "" : r.topSiteShare.toFixed(1),
      ])
    );
  }, [stateRows, suffix]);

  const exportUnmatched = useCallback(() => {
    downloadCsv(
      `routing-unmatched-zip3_${suffix}.csv`,
      ["ZIP3", "State", "Shipped orders"],
      (data?.unmatched ?? []).map((r) => [r.zip3, r.state ?? "", r.orders])
    );
  }, [data, suffix]);

  const exportReport = useCallback(async () => {
    if (!data) return;
    setExportingReport(true);
    try {
      /* Let the spinner paint before the workbook is built */
      await new Promise((r) => setTimeout(r, 50));
      await exportRoutingReport({
        range,
        filters,
        rows: filtered,
        kpis,
        matrix,
        months,
        siteRows,
        stateRows,
        productRows,
        productsCapped: (data.products ?? []).length >= 400,
        unmatched: data.unmatched ?? [],
        snapCoverage: data.snapCoverage ?? [],
        priorityCount: data.priorityCount,
        validation: checkDay && validation.data ? { day: checkDay, data: validation.data } : null,
      });
      toast.success("Full report downloaded");
    } catch (e) {
      toast.error(`Couldn't create the Excel file: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setExportingReport(false);
    }
  }, [data, range, filters, filtered, kpis, matrix, months, siteRows, stateRows, productRows, checkDay, validation.data]);

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        Compares each order's shipping site with the priority-1 site for its ship-to ZIP3 (from the routing
        workbook). Inventory checks use the preferred site's on-hand on the order date, from daily snapshots
        that start May 20 (ATL: Jul 28). Earlier orders show as Unknown.
      </div>

      <RoutingFilters
        startDate={range.startDate}
        endDate={range.endDate}
        filters={filters}
        states={stateOptions}
        fetching={fetching}
        onApplyRange={(startDate, endDate) => setRange({ startDate, endDate })}
        onFiltersChange={setFilters}
        onRefresh={() => refetch()}
      />

      {loading ? (
        <RoutingSkeleton />
      ) : isError || !data ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Icon icon="triangle-alert" className="h-10 w-10 text-destructive" />
          <p className="font-medium text-destructive">Couldn't load routing data</p>
          <p className="max-w-md text-center text-sm text-muted-foreground">
            {error ? errorMessage(error) : "No data returned"}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            <Icon icon="refresh-cw" className="mr-2 h-4 w-4" />
            Retry
          </Button>
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity ${fetching ? "opacity-70" : ""}`}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {fetching
                ? "Updating… (about a minute)"
                : `${kpis.shipped.toLocaleString("en-US")} shipped orders match the current filters`}
            </p>
            <Button size="sm" onClick={() => void exportReport()} disabled={exportingReport || kpis.shipped === 0}>
              <Icon
                icon={exportingReport ? "loader-circle" : "file-spreadsheet"}
                className={`mr-2 h-4 w-4 ${exportingReport ? "animate-spin" : ""}`}
              />
              {exportingReport ? "Building report…" : "Export full report (Excel)"}
            </Button>
          </div>
          <RoutingKPIs k={kpis} />
          <SiteMatrix rows={matrix} />
          <RoutingTrend months={months} />
          <SiteBreakdownTable rows={siteRows} onExport={exportSites} />
          <RerouteProductsTable rows={productRows} capped={(data.products ?? []).length >= 400} onExport={exportProducts} />
          <StateRoutingTable rows={stateRows} onExport={exportStates} />
          <RoutingCoveragePanel
            k={kpis}
            unmatched={data.unmatched}
            snapCoverage={data.snapCoverage}
            priorityCount={data.priorityCount}
            onExportUnmatched={exportUnmatched}
          />
        </div>
      )}

      <RoutingValidationCard
        day={checkDay}
        data={validation.data}
        fetching={validation.fetching}
        error={validation.isError ? errorMessage(validation.error) : null}
        onRun={setCheckDay}
      />
    </div>
  );
}
