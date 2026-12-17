import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { autoshipShare, repeatCustomers, type ProductAgg } from "@/lib/returns/aggregate";
import { exportRepeatCustomersXlsx, exportRepeatProductsXlsx } from "@/lib/returns/excel";
import { fmt, fmtDate, fmtPct, fmtUsd, type ReturnRow } from "@/lib/returns/model";

const PAGE = 10;

export default function RepeatsCard({
  rows,
  products,
  start,
  end,
  onSearch,
}: {
  rows: ReturnRow[];
  products: ProductAgg[];
  start: string;
  end: string;
  onSearch: (q: string) => void;
}) {
  const [view, setView] = useState<"customers" | "products">("customers");
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const customers = useMemo(() => repeatCustomers(rows), [rows]);
  const autoship = useMemo(() => {
    const repeatIds = new Set(customers.map((c) => c.id));
    return {
      repeat: autoshipShare(rows.filter((r) => r.order?.customerId && repeatIds.has(r.order.customerId))),
      all: autoshipShare(rows),
    };
  }, [rows, customers]);
  const repeatProducts = useMemo(
    () => products.filter((p) => p.packages > 1).sort((a, b) => b.packages - a.packages || b.cogs - a.cogs),
    [products]
  );
  const total = view === "customers" ? customers.length : repeatProducts.length;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const from = page * PAGE;

  const exportExcel = async () => {
    setExporting(true);
    try {
      if (view === "customers") await exportRepeatCustomersXlsx(customers, start, end, autoship);
      else await exportRepeatProductsXlsx(repeatProducts, start, end);
    } catch (e) {
      toast.error(`Couldn't create the Excel file: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="repeat" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Repeat returns</CardTitle>
          <Badge variant="secondary">{fmt(total)}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Tabs
            value={view}
            onValueChange={(v) => {
              setView(v as "customers" | "products");
              setPage(0);
            }}
          >
            <TabsList>
              <TabsTrigger value="customers" className="text-xs">
                Customers
              </TabsTrigger>
              <TabsTrigger value="products" className="text-xs">
                Products
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" onClick={exportExcel} disabled={exporting || total === 0}>
            <Icon icon={exporting ? "loader-circle" : "file-spreadsheet"} className={`mr-2 h-4 w-4 ${exporting ? "animate-spin" : ""}`} />
            Export Excel
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {view === "customers" && (
          <div className="grid grid-cols-3 gap-3 rounded-md border bg-[#EFF7F5] p-3">
            <div>
              <div className="text-xs text-muted-foreground">Repeat-return orders on autoship</div>
              <div className="text-xl font-semibold tabular-nums text-[#0D3F35]">{fmtPct(autoship.repeat.pct)}</div>
              <div className="text-xs text-muted-foreground">
                {fmt(autoship.repeat.autoship)} of {fmt(autoship.repeat.known)} orders
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">All returned orders on autoship</div>
              <div className="text-xl font-semibold tabular-nums text-[#0D3F35]">{fmtPct(autoship.all.pct)}</div>
              <div className="text-xs text-muted-foreground">
                {fmt(autoship.all.autoship)} of {fmt(autoship.all.known)} orders
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Difference</div>
              <div className="text-xl font-semibold tabular-nums text-[#0D3F35]">
                {autoship.repeat.pct === null || autoship.all.pct === null
                  ? "—"
                  : `${autoship.repeat.pct - autoship.all.pct >= 0 ? "+" : ""}${(autoship.repeat.pct - autoship.all.pct).toFixed(1)} pts`}
              </div>
              <div className="text-xs text-muted-foreground">
                {fmt(autoship.all.orders - autoship.all.known)} orders with unknown status excluded
              </div>
            </div>
          </div>
        )}
        {view === "customers" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vetsource ID</TableHead>
                <TableHead>Customer (ship-to)</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="text-right">Returned pkgs</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Autoship</TableHead>
                <TableHead className="text-right">Est. COGS</TableHead>
                <TableHead>Last scan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.slice(from, from + PAGE).map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => onSearch(c.name)}>
                  <TableCell className="font-mono text-xs">
                    {c.vetsourceId ?? (
                      <span className="text-muted-foreground" title={c.partnerClientId ? `Retail partner client ID ${c.partnerClientId}` : "No Vetsource customer on file"}>
                        {c.partnerClientId ? `Partner ${c.partnerClientId}` : "—"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.state ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(c.returns)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(c.orders)}</TableCell>
                  <TableCell
                    className="whitespace-nowrap text-right tabular-nums"
                    title={`${c.autoshipOrders} of ${c.knownOrders} orders with known status are autoship`}
                  >
                    {c.autoshipPct === null ? "—" : `${fmtPct(c.autoshipPct, 0)} (${c.autoshipOrders}/${c.knownOrders})`}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{fmtUsd(c.cogs)}</TableCell>
                  <TableCell>{fmtDate(c.last)}</TableCell>
                </TableRow>
              ))}
              {customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                    No customer returned more than one package in this range.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Returned pkgs</TableHead>
                <TableHead className="text-right">Units</TableHead>
                <TableHead className="text-right">Est. COGS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {repeatProducts.slice(from, from + PAGE).map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="font-mono text-xs">{p.num}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{p.type}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(p.packages)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(p.units)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtUsd(p.cogs)}</TableCell>
                </TableRow>
              ))}
              {repeatProducts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    No product appears in more than one returned package.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {view === "customers"
              ? "Click a customer to filter the detail table. Retail partner orders show the partner's client ID instead."
              : "Products in 2+ returned packages."}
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
