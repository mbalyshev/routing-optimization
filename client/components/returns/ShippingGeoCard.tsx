import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { breakdown, type BaselineRow, type DimAgg } from "@/lib/returns/aggregate";
import { fmt, fmtPct, fmtUsd, type ReturnRow } from "@/lib/returns/model";

type Dim = "carrier" | "site" | "state" | "zip3";
const PAGE = 10;

const DIMS: Record<Dim, { label: string; pick: (r: ReturnRow) => string | null; base: ((b: BaselineRow) => string | null) | null }> = {
  carrier: { label: "Carrier", pick: (r) => r.order?.carrier ?? null, base: (b) => b.car },
  site: { label: "Fulfillment center", pick: (r) => r.order?.site ?? null, base: (b) => b.site },
  state: { label: "State", pick: (r) => r.order?.state ?? null, base: (b) => b.st },
  zip3: { label: "ZIP3", pick: (r) => (r.order?.zip ? r.order.zip.slice(0, 3) : null), base: null },
};

export function useDimBreakdowns(rows: ReturnRow[], baseline: BaselineRow[] | undefined) {
  return useMemo(
    () => ({
      carrier: breakdown(rows, DIMS.carrier.pick, baseline, DIMS.carrier.base),
      site: breakdown(rows, DIMS.site.pick, baseline, DIMS.site.base),
      state: breakdown(rows, DIMS.state.pick, baseline, DIMS.state.base),
      zip3: breakdown(rows, DIMS.zip3.pick, undefined, null),
    }),
    [rows, baseline]
  );
}

export default function ShippingGeoCard({
  dims,
  baselineLoading,
}: {
  dims: Record<Dim, DimAgg[]>;
  baselineLoading: boolean;
}) {
  const [dim, setDim] = useState<Dim>("carrier");
  const [page, setPage] = useState(0);
  const list = dims[dim];
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const visible = list.slice(page * PAGE, page * PAGE + PAGE);
  const hasRate = DIMS[dim].base !== null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="map" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Shipping & geographic trends</CardTitle>
        </div>
        <Tabs
          value={dim}
          onValueChange={(v) => {
            setDim(v as Dim);
            setPage(0);
          }}
        >
          <TabsList>
            {(Object.keys(DIMS) as Dim[]).map((d) => (
              <TabsTrigger key={d} value={d} className="text-xs">
                {DIMS[d].label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="space-y-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{DIMS[dim].label}</TableHead>
              <TableHead className="text-right">Returns</TableHead>
              <TableHead className="text-right">Share</TableHead>
              <TableHead className="text-right">Est. COGS</TableHead>
              {hasRate && <TableHead className="text-right">Shipped (same dates)</TableHead>}
              {hasRate && <TableHead className="text-right">Returns / 1,000 shipped</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  No matched returns in this range.
                </TableCell>
              </TableRow>
            ) : (
              visible.map((r) => (
                <TableRow key={r.name}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(r.returns)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtPct(r.share)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtUsd(r.cogs)}</TableCell>
                  {hasRate && (
                    <TableCell className="text-right tabular-nums">
                      {baselineLoading ? "…" : r.shipped === null ? "—" : fmt(r.shipped)}
                    </TableCell>
                  )}
                  {hasRate && (
                    <TableCell className="text-right tabular-nums">
                      {baselineLoading ? "…" : r.per1k === null ? "—" : r.per1k.toFixed(2)}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Matched returns only. Return rate compares returns scanned in the range with packages shipped in the same date
            range.
          </span>
          {pages > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Prev
              </Button>
              <span>
                {page + 1} / {pages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
