import { useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { useApiData } from "@/hooks/useApiData";
import { executeApi } from "@/lib/executeApi";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import RenewalHeader from "@/components/renewals/RenewalHeader";
import RenewalKPIs from "@/components/renewals/RenewalKPIs";
import OutcomeBreakdown from "@/components/renewals/OutcomeBreakdown";
import MonthlyTrend from "@/components/renewals/MonthlyTrend";
import BreakdownTable from "@/components/renewals/BreakdownTable";
import RenewalSkeleton from "@/components/renewals/RenewalSkeleton";
import RenewalDetailTable from "@/components/renewals/RenewalDetailTable";
import {
  type DetailFilters,
  downloadDetailCsv,
  startOfYearLocal,
  todayLocal,
} from "@/lib/renewal-utils";

const PAGE_SIZE = 20;
const CHUNK_SIZE = 500; /* rows fetched per server call; paged locally */
const EXPORT_LIMIT = 10000;
const EMPTY_FILTERS: DetailFilters = {
  outcome: null,
  pharmacy: null,
  eventType: null,
  search: null,
};
const QUERY_OPTIONS = {
  staleTime: 600_000,
  refetchOnWindowFocus: false,
  retry: 1,
} as const;

function errorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

export default function RenewalsPage() {
  const [range, setRange] = useState({ startDate: startOfYearLocal(), endDate: todayLocal() });
  const [filters, setFilters] = useState<DetailFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);

  const summary = useApiData("GetRenewalSummary", range, QUERY_OPTIONS);

  const chunkOffset = Math.floor((page * PAGE_SIZE) / CHUNK_SIZE) * CHUNK_SIZE;
  const detailInputs = useMemo(
    () => ({ ...range, ...filters, offset: chunkOffset, limit: CHUNK_SIZE }),
    [range, filters, chunkOffset]
  );
  const details = useApiData("GetRenewalDetails", detailInputs, QUERY_OPTIONS);

  const pageRows = useMemo(() => {
    const start = page * PAGE_SIZE - chunkOffset;
    return (details.data?.rows ?? []).slice(start, start + PAGE_SIZE);
  }, [details.data, page, chunkOffset]);

  const handleApply = useCallback((startDate: string, endDate: string) => {
    setRange({ startDate, endDate });
    setPage(0);
  }, []);

  const handleRefresh = useCallback(() => {
    summary.refetch();
    details.refetch();
  }, [summary, details]);

  const handleFiltersChange = useCallback((next: DetailFilters) => {
    setFilters(next);
    setPage(0);
  }, []);

  const handleSelectOutcome = useCallback((outcome: string | null) => {
    setFilters((f) => ({ ...f, outcome }));
    setPage(0);
  }, []);

  const handlePharmacyClick = useCallback((pharmacy: string) => {
    setFilters((f) => ({ ...f, pharmacy }));
    setPage(0);
  }, []);

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const result = await executeApi("GetRenewalDetails", {
        ...range,
        ...filters,
        offset: 0,
        limit: EXPORT_LIMIT,
      });
      downloadDetailCsv(
        result.rows,
        `autoship-renewals_${range.startDate}_to_${range.endDate}.csv`
      );
      toast.success(`Exported ${result.rows.length.toLocaleString()} events`);
    } catch (err) {
      toast.error("Export failed: " + errorMessage(err));
    } finally {
      setExporting(false);
    }
  }, [range, filters]);

  const s = summary.data;
  const summaryRefetching = summary.fetching && !summary.loading;

  return (
    <div className="h-full overflow-auto p-6 space-y-6">
      <RenewalHeader
        startDate={range.startDate}
        endDate={range.endDate}
        fetching={summary.fetching}
        onApply={handleApply}
        onRefresh={handleRefresh}
      />

      {summary.loading ? (
        <RenewalSkeleton />
      ) : summary.isError || !s ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Icon icon="triangle-alert" className="h-10 w-10 text-destructive" />
          <p className="font-medium text-destructive">Couldn't load renewal data</p>
          <p className="max-w-md text-center text-sm text-muted-foreground">
            {summary.error ? errorMessage(summary.error) : "No data returned"}
          </p>
          <Button variant="outline" onClick={() => summary.refetch()}>
            <Icon icon="refresh-cw" className="mr-2 h-4 w-4" />
            Retry
          </Button>
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity ${summaryRefetching ? "opacity-70" : ""}`}>
          {summaryRefetching && (
            <p className="text-xs text-muted-foreground">
              Updating — this takes about 30 seconds…
            </p>
          )}
          <RenewalKPIs kpis={s.kpis} />

          <div className="grid gap-6 xl:grid-cols-2">
            <OutcomeBreakdown
              byOutcome={s.byOutcome}
              totalEvents={s.kpis.events}
              selectedOutcome={filters.outcome}
              onSelectOutcome={handleSelectOutcome}
            />
            <MonthlyTrend byMonth={s.byMonth} />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <BreakdownTable
              title="By pharmacy"
              icon="building-2"
              dimensionLabel="Pharmacy"
              rows={s.byPharmacy}
              note="Click a pharmacy to filter the event list."
              onRowClick={handlePharmacyClick}
            />
            <BreakdownTable
              title="By event type"
              icon="calendar-x"
              dimensionLabel="Event"
              rows={s.byEventType}
              note="Refills exhausted vs. prescription expired with refills left."
            />
            <BreakdownTable
              title="By species"
              icon="paw-print"
              dimensionLabel="Species"
              rows={s.bySpecies}
              maxHeight="320px"
            />
          </div>

          <BreakdownTable
            title="Top 25 products"
            icon="package"
            dimensionLabel="Product"
            rows={s.byProduct}
            note="6-count packs naturally take ~6 months before a renewal is needed again."
            maxHeight="480px"
          />
        </div>
      )}

      <RenewalDetailTable
        rows={pageRows}
        totalCount={details.data?.totalCount ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        loading={details.loading}
        fetching={details.fetching}
        error={details.isError ? errorMessage(details.error) : null}
        filters={filters}
        exporting={exporting}
        onFiltersChange={handleFiltersChange}
        onPageChange={setPage}
        onExport={handleExport}
      />
    </div>
  );
}
