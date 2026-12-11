import { useState, useMemo, memo } from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { PHARMACY_MAP, PHARMACY_TPS, formatNumber } from "@/lib/pharmacy-utils";

export type FillerRow = {
  TRADING_PARTNER_NUM: number;
  FILLER_NAME: string;
  INITIALS: string | null;
  FILL_COUNT: number;
};

type FillerVolumesProps = {
  fillers: FillerRow[];
  loading: boolean;
};

const FILTER_OPTIONS = [
  { label: "All", value: "all" as const },
  ...PHARMACY_TPS.map((tp) => ({
    label: PHARMACY_MAP[tp].code,
    value: tp,
  })),
];

type FilterValue = "all" | number;

const FillerTableRow = memo(function FillerTableRow({
  filler,
  rank,
  showPharmacy,
}: {
  filler: FillerRow;
  rank: number;
  showPharmacy: boolean;
}) {
  const pharmacy = PHARMACY_MAP[filler.TRADING_PARTNER_NUM];
  return (
    <TableRow>
      <TableCell className="text-xs text-muted-foreground w-10 text-center tabular-nums">
        {rank}
      </TableCell>
      <TableCell className="text-sm font-medium">
        {filler.FILLER_NAME}
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {filler.INITIALS ?? "—"}
      </TableCell>
      {showPharmacy && (
        <TableCell>
          <Badge variant="outline" className="text-xs">
            {pharmacy?.code ?? filler.TRADING_PARTNER_NUM}
          </Badge>
        </TableCell>
      )}
      <TableCell className="text-right tabular-nums font-semibold text-sm">
        {formatNumber(filler.FILL_COUNT)}
      </TableCell>
    </TableRow>
  );
});

function FillerSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 w-6" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-16 ml-auto" />
        </div>
      ))}
    </div>
  );
}

export default function FillerVolumes({
  fillers,
  loading,
}: FillerVolumesProps) {
  const [activeFilter, setActiveFilter] = useState<FilterValue>("all");

  const filtered = useMemo(() => {
    if (activeFilter === "all") return fillers;
    return fillers.filter((f) => f.TRADING_PARTNER_NUM === activeFilter);
  }, [fillers, activeFilter]);

  const showPharmacy = activeFilter === "all";

  // Per-pharmacy stats for the header
  const pharmacyStats = useMemo(() => {
    return PHARMACY_TPS.map((tp) => {
      const tpFillers = fillers.filter((f) => f.TRADING_PARTNER_NUM === tp);
      const totalFills = tpFillers.reduce((s, f) => s + f.FILL_COUNT, 0);
      return {
        tp,
        code: PHARMACY_MAP[tp].code,
        fillerCount: tpFillers.length,
        totalFills,
      };
    });
  }, [fillers]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Icon icon="users" className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Individual Filler Volumes</CardTitle>
            {!loading && (
              <span className="text-xs text-muted-foreground">
                {filtered.length} filler{filtered.length !== 1 ? "s" : ""} ·{" "}
                {formatNumber(filtered.reduce((s, f) => s + f.FILL_COUNT, 0))} total fills
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={String(opt.value)}
                onClick={() => setActiveFilter(opt.value)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  activeFilter === opt.value
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {opt.label}
                {opt.value !== "all" && !loading && (
                  <span className="ml-1 opacity-60">
                    ({pharmacyStats.find((s) => s.tp === opt.value)?.fillerCount ?? 0})
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <FillerSkeleton />
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Icon icon="inbox" className="h-8 w-8 mb-2" />
            <p className="text-sm">No filler data available</p>
          </div>
        ) : (
          <div className="max-h-[500px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead className="text-xs text-center w-10">#</TableHead>
                  <TableHead className="text-xs">Name</TableHead>
                  <TableHead className="text-xs">Initials</TableHead>
                  {showPharmacy && (
                    <TableHead className="text-xs">Pharmacy</TableHead>
                  )}
                  <TableHead className="text-xs text-right">Items Filled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((filler, idx) => (
                  <FillerTableRow
                    key={`${filler.TRADING_PARTNER_NUM}-${filler.INITIALS ?? filler.FILLER_NAME}`}
                    filler={filler}
                    rank={idx + 1}
                    showPharmacy={showPharmacy}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
