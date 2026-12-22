import { useCallback, useMemo, useState } from "react";
import { useApiData } from "@/hooks/useApiData";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import ReturnsFilters from "./ReturnsFilters";
import ReturnsKPIs from "./ReturnsKPIs";
import InsightsPanel from "./InsightsPanel";
import VolumeTrendCard from "./VolumeTrendCard";
import TopProductsCard from "./TopProductsCard";
import OutcomeCard from "./OutcomeCard";
import ShippingGeoCard, { useDimBreakdowns } from "./ShippingGeoCard";
import LagHistogramCard from "./LagHistogramCard";
import RepeatsCard from "./RepeatsCard";
import ReturnsDetailTable from "./ReturnsDetailTable";
import ReturnDetailDrawer from "./ReturnDetailDrawer";
import DataLineagePanel from "./DataLineagePanel";
import { ARCHIVE_KEYS, ARCHIVE_RANGE, ARCHIVE_ROWS } from "@/lib/returns/archive";
import {
  ALL,
  addDays,
  applyFilters,
  distinctValues,
  joinReturns,
  type Filters,
  type ReturnRow,
} from "@/lib/returns/model";
import { buildInsights, computeKpis, topProducts } from "@/lib/returns/aggregate";
import { downloadCsv } from "@/lib/nlk-shipping-utils";
import { exportFullReturnsReport } from "@/lib/returns/excel-full-report";
import { toast } from "sonner";

const QUERY_OPTS = { staleTime: 1_800_000, refetchOnWindowFocus: false, retry: 1 } as const;

/* Ship dates searched: up to 120 days before the first scan, through the last scan */
const MATCH_INPUT = {
  trackingKeys: ARCHIVE_KEYS,
  minShipDate: addDays(ARCHIVE_RANGE.min, -120),
  maxShipDate: ARCHIVE_RANGE.max,
};

const defaultFilters = (): Filters => {
  const end = ARCHIVE_RANGE.max;
  const start = addDays(end, -89) < ARCHIVE_RANGE.min ? ARCHIVE_RANGE.min : addDays(end, -89);
  return { start, end, source: ALL, itemType: ALL, itemResult: ALL, carrier: ALL, site: ALL, state: ALL, status: ALL, search: "" };
};

function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) return String((err as { message: unknown }).message);
  return "Request failed";
}

export default function ReturnsTrendTab() {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [selected, setSelected] = useState<ReturnRow | null>(null);
  const [exportingReport, setExportingReport] = useState(false);

  const matches = useApiData("GetReturnMatches", MATCH_INPUT, QUERY_OPTS);
  const baseline = useApiData("GetShipmentBaseline", { startDate: filters.start, endDate: filters.end }, QUERY_OPTS);

  const joined = useMemo(() => joinReturns(ARCHIVE_ROWS, matches.data), [matches.data]);
  const carriers = useMemo(() => distinctValues(joined, (o) => o.carrier), [joined]);
  const sites = useMemo(() => distinctValues(joined, (o) => o.site), [joined]);
  const states = useMemo(() => distinctValues(joined, (o) => o.state), [joined]);

  /* Item result only exists on the Triage tab; with no Triage rows loaded a specific value matches nothing */
  const filtered = useMemo(() => {
    const rows = applyFilters(joined, filters);
    return filters.itemResult === ALL ? rows : [];
  }, [joined, filters]);

  const kpis = useMemo(() => computeKpis(filtered), [filtered]);
  const products = useMemo(() => topProducts(filtered), [filtered]);
  const dims = useDimBreakdowns(filtered, baseline.data?.rows);
  const insights = useMemo(
    () =>
      buildInsights(filtered, filters.end, kpis, products, [
        { label: "Carrier", rows: dims.carrier },
        { label: "Fulfillment center", rows: dims.site },
        { label: "State", rows: dims.state },
      ]),
    [filtered, filters.end, kpis, products, dims]
  );

  const onSearch = useCallback((q: string) => setFilters((f) => ({ ...f, search: q })), []);

  const exportCsv = useCallback(() => {
    downloadCsv(
      `returns_${filters.start}_to_${filters.end}.csv`,
      [
        "Scan date", "Source tab", "Tracking # (scanned)", "Tracking # (normalized)", "Match status",
        "Order #", "Invoice", "Order date", "Ship date (PT)", "Days ship to scan", "Fulfillment center",
        "Carrier", "Vetsource customer ID", "Retail partner client ID", "ePost customer ID", "Customer (ship-to)", "State", "ZIP", "Order total", "Autoship", "Item type",
        "Products", "SKUs", "Units", "Est. COGS",
      ],
      filtered.map((r) => [
        r.scanDate,
        r.source,
        r.rawTracking,
        r.key ?? "",
        r.status,
        r.order?.orderNum ?? "",
        r.order?.invoice ?? "",
        r.order?.orderDate ?? "",
        r.order?.shipDate ?? "",
        r.lagDays ?? "",
        r.order?.site ?? "",
        r.order?.carrier ?? "",
        r.order?.vetsourceCustomerId ?? "",
        r.order?.partnerClientId ?? "",
        r.order?.customerId ?? "",
        r.order?.customerName ?? "",
        r.order?.state ?? "",
        r.order?.zip ?? "",
        r.order?.total ?? "",
        r.order ? (r.order.autoship === null ? "Unknown" : r.order.autoship ? "Yes" : "No") : "",
        r.itemType ?? "",
        r.items.map((i) => i.name).join("; "),
        r.items.map((i) => i.num).join("; "),
        r.units || "",
        r.cogs ? r.cogs.toFixed(2) : "",
      ])
    );
  }, [filtered, filters.start, filters.end]);

  const exportReport = useCallback(async () => {
    setExportingReport(true);
    try {
      /* Let the spinner paint before the workbook is built */
      await new Promise((r) => setTimeout(r, 50));
      await exportFullReturnsReport({ rows: filtered, filters, kpis, insights, products, dims });
      toast.success("Full report downloaded");
    } catch (e) {
      toast.error(`Couldn't create the Excel file: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setExportingReport(false);
    }
  }, [filtered, filters, kpis, insights, products, dims]);

  const refresh = useCallback(() => {
    void matches.refetch();
    void baseline.refetch();
  }, [matches, baseline]);

  const fetching = matches.fetching || baseline.fetching;

  return (
    <div className="space-y-6">
      <ReturnsFilters
        filters={filters}
        minDate={ARCHIVE_RANGE.min}
        maxDate={ARCHIVE_RANGE.max}
        carriers={carriers}
        sites={sites}
        states={states}
        fetching={fetching}
        onChange={setFilters}
        onReset={() => setFilters(defaultFilters())}
        onRefresh={refresh}
      />

      {matches.isError && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="flex items-start gap-2">
            <Icon icon="circle-alert" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Couldn't load order details from Snowflake: {errorMessage(matches.error)}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void matches.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {matches.loading ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Icon icon="loader-circle" className="h-4 w-4 animate-spin" />
            Matching {ARCHIVE_KEYS.length.toLocaleString("en-US")} tracking numbers to ePost orders in Snowflake…
            this can take about a minute.
          </p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-[110px]" />
            ))}
          </div>
          <Skeleton className="h-[120px]" />
          <Skeleton className="h-[320px]" />
        </div>
      ) : (
        <div className={fetching ? "space-y-6 opacity-70 transition-opacity" : "space-y-6"}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {fetching ? "Updating…" : `${filtered.length.toLocaleString("en-US")} return scans match the current filters`}
            </p>
            <Button size="sm" onClick={() => void exportReport()} disabled={exportingReport || filtered.length === 0}>
              <Icon
                icon={exportingReport ? "loader-circle" : "file-spreadsheet"}
                className={`mr-2 h-4 w-4 ${exportingReport ? "animate-spin" : ""}`}
              />
              {exportingReport ? "Building report…" : "Export full report (Excel)"}
            </Button>
          </div>
          <ReturnsKPIs k={kpis} />
          <InsightsPanel insights={insights} />
          <VolumeTrendCard rows={filtered} start={filters.start} end={filters.end} />
          <div className="grid gap-6 xl:grid-cols-2">
            <TopProductsCard products={products} />
            <OutcomeCard rows={filtered} />
          </div>
          <ShippingGeoCard dims={dims} baselineLoading={baseline.loading} />
          <div className="grid gap-6 xl:grid-cols-2">
            <LagHistogramCard rows={filtered} />
            <RepeatsCard rows={filtered} products={products} start={filters.start} end={filters.end} onSearch={onSearch} />
          </div>
          <ReturnsDetailTable rows={filtered} onSelect={setSelected} onExport={exportCsv} />
        </div>
      )}

      <DataLineagePanel stats={matches.data?.stats} />
      <ReturnDetailDrawer row={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
