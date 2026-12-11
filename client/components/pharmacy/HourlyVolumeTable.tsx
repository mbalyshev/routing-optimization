import { memo } from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableFooter,
} from "@/components/ui/table";
import {
  type HourlyTableRow,
  type PharmacySummary,
  PHARMACY_TPS,
  PHARMACY_MAP,
  formatNumber,
  formatHourLocal,
} from "@/lib/pharmacy-utils";
import { cn } from "@/lib/utils";

type HourlyVolumeTableProps = {
  rows: HourlyTableRow[];
  summaries: PharmacySummary[];
};

/**
 * Renders per-pharmacy cells for a single row.
 * Each pharmacy group: LocalTime | Total | Gain
 */
function PharmacyCells({
  row,
  metric,
}: {
  row: HourlyTableRow;
  metric: "orders" | "items";
}) {
  return (
    <>
      {PHARMACY_TPS.map((tp) => {
        const d = row.pharmacies[tp];
        const cumulative =
          metric === "orders" ? d?.cumulativeOrders : d?.cumulativeItems;
        const gain = metric === "orders" ? d?.gainOrders : d?.gainItems;
        const { utcOffset, tz } = PHARMACY_MAP[tp];
        const localTimeLabel = formatHourLocal(row.utcHour, utcOffset);

        if (!d || (cumulative === 0 && row.isFuture)) {
          return [
            <TableCell
              key={`${tp}-${metric}-t`}
              className="text-center text-muted-foreground/40 text-xs whitespace-nowrap"
            >
              {localTimeLabel}
            </TableCell>,
            <TableCell
              key={`${tp}-${metric}-v`}
              colSpan={2}
              className="text-center text-muted-foreground/30 text-xs"
            >
              —
            </TableCell>,
          ];
        }

        return [
          <TableCell
            key={`${tp}-${metric}-t`}
            className={cn(
              "text-xs whitespace-nowrap tabular-nums",
              row.isCurrent
                ? "font-semibold"
                : "text-muted-foreground"
            )}
          >
            {localTimeLabel}
          </TableCell>,
          <TableCell
            key={`${tp}-${metric}-c`}
            className="text-right tabular-nums text-xs"
          >
            {formatNumber(cumulative ?? 0)}
          </TableCell>,
          <TableCell
            key={`${tp}-${metric}-g`}
            className="text-right tabular-nums text-xs text-muted-foreground"
          >
            {gain && gain > 0 ? `+${formatNumber(gain)}` : "—"}
          </TableCell>,
        ];
      })}
    </>
  );
}

const VolumeRow = memo(function VolumeRow({ row }: { row: HourlyTableRow }) {
  return (
    <TableRow
      className={cn(
        row.isCurrent && "bg-accent/60 font-medium",
        row.isFuture && "text-muted-foreground/40"
      )}
    >
      <PharmacyCells row={row} metric="orders" />
      <PharmacyCells row={row} metric="items" />
    </TableRow>
  );
});

export default function HourlyVolumeTable({
  rows,
  summaries,
}: HourlyVolumeTableProps) {
  return (
    <div className="rounded-lg border overflow-hidden overflow-x-auto">
      <Table>
        <TableHeader>
          {/* Top-level: Orders / Items */}
          <TableRow className="bg-muted/50">
            <TableHead
              colSpan={9}
              className="text-center border-r text-xs font-semibold"
            >
              Orders
            </TableHead>
            <TableHead
              colSpan={9}
              className="text-center text-xs font-semibold"
            >
              Items
            </TableHead>
          </TableRow>
          {/* Sub-headers: per-pharmacy with timezone */}
          <TableRow className="bg-muted/30">
            {(["orders", "items"] as const).map((metric) =>
              PHARMACY_TPS.map((tp) => {
                const { code, tz } = PHARMACY_MAP[tp];
                return [
                  <TableHead
                    key={`${tp}-${metric}-tz`}
                    className={cn(
                      "text-xs whitespace-nowrap text-muted-foreground",
                      tp === 604 && metric === "orders" ? "" : "border-l"
                    )}
                  >
                    {tz}
                  </TableHead>,
                  <TableHead
                    key={`${tp}-${metric}-h`}
                    className="text-right text-xs whitespace-nowrap"
                  >
                    {code}
                  </TableHead>,
                  <TableHead
                    key={`${tp}-${metric}-g`}
                    className="text-right text-xs text-muted-foreground"
                  >
                    Gain
                  </TableHead>,
                ];
              })
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <VolumeRow key={row.utcHour} row={row} />
          ))}
        </TableBody>
        <TableFooter>
          <TableRow className="font-semibold bg-muted/60">
            {/* EoD Projection row — Orders */}
            {PHARMACY_TPS.map((tp) => {
              const s = summaries.find((x) => x.tp === tp);
              return [
                <TableCell
                  key={`${tp}-eod-o-label`}
                  className="text-xs font-semibold whitespace-nowrap"
                >
                  EoD
                </TableCell>,
                <TableCell
                  key={`${tp}-eod-o`}
                  className="text-right tabular-nums text-xs"
                >
                  {s ? formatNumber(s.projectedOrders) : "—"}
                </TableCell>,
                <TableCell
                  key={`${tp}-eod-og`}
                  className="text-right text-xs text-muted-foreground"
                >
                  —
                </TableCell>,
              ];
            })}
            {/* EoD Projection row — Items */}
            {PHARMACY_TPS.map((tp) => {
              const s = summaries.find((x) => x.tp === tp);
              return [
                <TableCell
                  key={`${tp}-eod-i-label`}
                  className="text-xs font-semibold whitespace-nowrap"
                >
                  EoD
                </TableCell>,
                <TableCell
                  key={`${tp}-eod-i`}
                  className="text-right tabular-nums text-xs"
                >
                  {s ? formatNumber(s.projectedItems) : "—"}
                </TableCell>,
                <TableCell
                  key={`${tp}-eod-ig`}
                  className="text-right text-xs text-muted-foreground"
                >
                  —
                </TableCell>,
              ];
            })}
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
