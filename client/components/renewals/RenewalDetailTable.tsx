import { memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import DetailFiltersBar from "@/components/renewals/DetailFiltersBar";
import {
  type DetailFilters,
  type RenewalDetailRow,
  OUTCOME_COLOR,
  formatInt,
} from "@/lib/renewal-utils";

type RenewalDetailTableProps = {
  rows: RenewalDetailRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  loading: boolean;
  fetching: boolean;
  error: string | null;
  filters: DetailFilters;
  exporting: boolean;
  onFiltersChange: (next: DetailFilters) => void;
  onPageChange: (page: number) => void;
  onExport: () => void;
};

const COLS = [
  "Ran out",
  "Type",
  "Outcome",
  "User",
  "Pet",
  "Pharmacy",
  "Product",
  "Original Rx",
  "New Rx",
  "Approved",
  "Days",
];

const DetailRow = memo(function DetailRow({ row }: { row: RenewalDetailRow }) {
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-xs tabular-nums">{row.outDate}</TableCell>
      <TableCell className="whitespace-nowrap text-xs">{row.eventType}</TableCell>
      <TableCell className="whitespace-nowrap text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: OUTCOME_COLOR[row.outcome] ?? "var(--muted-foreground)" }}
          />
          {row.outcome}
        </span>
      </TableCell>
      <TableCell className="text-xs tabular-nums">{row.userId ?? "—"}</TableCell>
      <TableCell className="text-xs tabular-nums">{row.petId ?? "—"}</TableCell>
      <TableCell className="text-xs">{row.pharmacy ?? "—"}</TableCell>
      <TableCell className="max-w-[260px] truncate text-xs" title={row.product ?? ""}>
        <div className="truncate">{row.product ?? "—"}</div>
        <div className="text-[11px] text-muted-foreground">{row.sku}</div>
      </TableCell>
      <TableCell className="text-xs tabular-nums">{row.originalRx}</TableCell>
      <TableCell className="text-xs tabular-nums">{row.newRx ?? "—"}</TableCell>
      <TableCell className="whitespace-nowrap text-xs tabular-nums">
        {row.approvalDate ?? "—"}
      </TableCell>
      <TableCell className="text-right text-xs tabular-nums">
        {row.daysToApproval ?? "—"}
      </TableCell>
    </TableRow>
  );
});

export default function RenewalDetailTable({
  rows,
  totalCount,
  page,
  pageSize,
  loading,
  fetching,
  error,
  filters,
  exporting,
  onFiltersChange,
  onPageChange,
  onExport,
}: RenewalDetailTableProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const start = totalCount === 0 ? 0 : page * pageSize + 1;
  const end = Math.min(totalCount, (page + 1) * pageSize);

  return (
    <Card>
      <CardHeader className="pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon icon="list" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Renewal events</CardTitle>
            {fetching && !loading && (
              <span className="text-xs text-muted-foreground">Updating…</span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onExport}
            disabled={exporting || totalCount === 0}
          >
            <Icon
              icon={exporting ? "loader-circle" : "download"}
              className={`mr-1.5 h-4 w-4 ${exporting ? "animate-spin" : ""}`}
            />
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        </div>
        <DetailFiltersBar filters={filters} onChange={onFiltersChange} />
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            <Icon icon="triangle-alert" className="h-4 w-4" />
            {error}
          </div>
        ) : (
          <div
            className={`overflow-x-auto rounded-lg border transition-opacity ${
              fetching && !loading ? "opacity-70" : ""
            }`}
          >
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  {COLS.map((c) => (
                    <TableHead
                      key={c}
                      className={`whitespace-nowrap text-xs ${c === "Days" ? "text-right" : ""}`}
                    >
                      {c}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={COLS.length}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={COLS.length}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      No events match these filters
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((r, i) => <DetailRow key={`${r.originalRx}-${r.outDate}-${i}`} row={r} />)
                )}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {loading
              ? "Loading…"
              : `Showing ${formatInt(start)}–${formatInt(end)} of ${formatInt(totalCount)} events`}
            {totalCount > 10000 && " · CSV export includes the first 10,000"}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={page === 0 || loading}
            >
              Previous
            </Button>
            <span className="tabular-nums">
              Page {formatInt(page + 1)} of {formatInt(totalPages)}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages - 1 || loading}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
