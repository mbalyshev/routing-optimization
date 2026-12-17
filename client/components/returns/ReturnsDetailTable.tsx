import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import MatchBadge from "./MatchBadge";
import { fmt, fmtDate, fmtUsd, type ReturnRow } from "@/lib/returns/model";
import { cn } from "@/lib/utils";

type SortKey = "scanDate" | "status" | "orderNum" | "shipDate" | "lag" | "units" | "cogs" | "carrier" | "site" | "state";
const PAGE = 20;

const sortValue = (r: ReturnRow, k: SortKey): string | number => {
  switch (k) {
    case "scanDate":
      return r.scanDate;
    case "status":
      return r.status;
    case "orderNum":
      return r.order?.orderNum ?? -1;
    case "shipDate":
      return r.order?.shipDate ?? "";
    case "lag":
      return r.lagDays ?? -9999;
    case "units":
      return r.units;
    case "cogs":
      return r.cogs;
    case "carrier":
      return r.order?.carrier ?? "";
    case "site":
      return r.order?.site ?? "";
    case "state":
      return r.order?.state ?? "";
  }
};

export default function ReturnsDetailTable({
  rows,
  onSelect,
  onExport,
}: {
  rows: ReturnRow[];
  onSelect: (r: ReturnRow) => void;
  onExport: () => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "scanDate", dir: -1 });
  const [page, setPage] = useState(0);

  useEffect(() => setPage(0), [rows]);

  const sorted = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => {
      const va = sortValue(a, sort.key);
      const vb = sortValue(b, sort.key);
      return (va < vb ? -1 : va > vb ? 1 : a.id - b.id) * sort.dir;
    });
    return out;
  }, [rows, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const visible = sorted.slice(page * PAGE, page * PAGE + PAGE);

  const Head = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => (
    <TableHead className={cn(right && "text-right")}>
      <button
        type="button"
        className={cn("inline-flex items-center gap-1 hover:text-foreground", right && "flex-row-reverse")}
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))}
      >
        {children}
        <Icon
          icon={sort.key === k ? (sort.dir === 1 ? "arrow-up" : "arrow-down") : "arrow-up-down"}
          className={cn("h-3 w-3", sort.key !== k && "opacity-40")}
        />
      </button>
    </TableHead>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="table" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Detail & reconciliation</CardTitle>
          <Badge variant="secondary">{fmt(rows.length)} scans</Badge>
        </div>
        <Button variant="outline" size="sm" onClick={onExport} disabled={rows.length === 0}>
          <Icon icon="download" className="mr-2 h-4 w-4" />
          Export CSV
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <Head k="scanDate">Scanned</Head>
                <TableHead>Tracking #</TableHead>
                <Head k="status">Match status</Head>
                <Head k="orderNum">Order #</Head>
                <Head k="shipDate">Shipped</Head>
                <Head k="lag" right>
                  Days
                </Head>
                <TableHead>Products</TableHead>
                <Head k="units" right>
                  Units
                </Head>
                <Head k="cogs" right>
                  Est. COGS
                </Head>
                <Head k="carrier">Carrier</Head>
                <Head k="site">Site</Head>
                <Head k="state">State</Head>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="py-10 text-center text-sm text-muted-foreground">
                    No returns match the current filters.
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => onSelect(r)}>
                    <TableCell className="whitespace-nowrap">{fmtDate(r.scanDate)}</TableCell>
                    <TableCell className="max-w-[200px] truncate font-mono text-xs" title={r.rawTracking}>
                      {r.key ?? (r.rawTracking || "—")}
                    </TableCell>
                    <TableCell>
                      <MatchBadge status={r.status} />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.order?.orderNum ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(r.order?.shipDate ?? null)}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.lagDays ?? "—"}</TableCell>
                    <TableCell className="max-w-[240px] truncate" title={r.items.map((i) => i.name).join(", ")}>
                      {r.items.length ? r.items.map((i) => i.name).join(", ") : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.units ? fmt(r.units) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.cogs ? fmtUsd(r.cogs, 2) : "—"}</TableCell>
                    <TableCell>{r.order?.carrier ?? "—"}</TableCell>
                    <TableCell>{r.order?.site ?? "—"}</TableCell>
                    <TableCell>{r.order?.state ?? "—"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Click a row to see the full order.</span>
          {pages > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(0)}>
                First
              </Button>
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Prev
              </Button>
              <span>
                Page {page + 1} of {fmt(pages)}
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
