import { memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  type RenewalAgg,
  formatInt,
  formatDays,
  pct,
} from "@/lib/renewal-utils";

type BreakdownTableProps = {
  title: string;
  icon: IconName;
  dimensionLabel: string;
  rows: RenewalAgg[];
  note?: string;
  maxHeight?: string;
  onRowClick?: (label: string) => void;
};

const BreakdownRow = memo(function BreakdownRow({
  row,
  onRowClick,
}: {
  row: RenewalAgg;
  onRowClick?: (label: string) => void;
}) {
  const rate = pct(row.reapprovedEvents, row.events);
  return (
    <TableRow
      className={onRowClick ? "cursor-pointer" : undefined}
      onClick={onRowClick ? () => onRowClick(row.label) : undefined}
    >
      <TableCell className="max-w-[280px] truncate text-sm font-medium" title={row.label}>
        {row.label}
      </TableCell>
      <TableCell className="text-right tabular-nums text-sm">{formatInt(row.events)}</TableCell>
      <TableCell className="text-right tabular-nums text-sm">{formatInt(row.users)}</TableCell>
      <TableCell className="text-right tabular-nums text-sm">
        {formatInt(row.reapprovedEvents)}
      </TableCell>
      <TableCell className="text-right text-sm">
        <div className="flex items-center justify-end gap-2">
          <div className="hidden h-1.5 w-14 rounded-full bg-muted sm:block">
            <div
              className="h-1.5 rounded-full bg-primary"
              style={{ width: `${rate}%` }}
            />
          </div>
          <span className="w-12 tabular-nums">{rate.toFixed(1)}%</span>
        </div>
      </TableCell>
      <TableCell className="text-right tabular-nums text-sm">
        {formatDays(row.medianDays)}
      </TableCell>
    </TableRow>
  );
});

export default function BreakdownTable({
  title,
  icon,
  dimensionLabel,
  rows,
  note,
  maxHeight,
  onRowClick,
}: BreakdownTableProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon={icon} className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardHeader>
      <CardContent>
        <div className="overflow-auto rounded-lg border" style={{ maxHeight }}>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="text-xs">{dimensionLabel}</TableHead>
                <TableHead className="text-xs text-right">Events</TableHead>
                <TableHead className="text-xs text-right">Users</TableHead>
                <TableHead className="text-xs text-right">Re-approved</TableHead>
                <TableHead className="text-xs text-right">Rate</TableHead>
                <TableHead className="text-xs text-right">Median</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                    No data
                  </TableCell>
                </TableRow>
              ) : (
                rows.slice(0, 50).map((r) => (
                  <BreakdownRow key={r.label} row={r} onRowClick={onRowClick} />
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
