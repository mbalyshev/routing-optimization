import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { repeatCustomers, type ProductAgg } from "@/lib/returns/aggregate";
import { fmt, fmtDate, fmtUsd, type ReturnRow } from "@/lib/returns/model";

const PAGE = 10;

export default function RepeatsCard({
  rows,
  products,
  onSearch,
}: {
  rows: ReturnRow[];
  products: ProductAgg[];
  onSearch: (q: string) => void;
}) {
  const [view, setView] = useState<"customers" | "products">("customers");
  const [page, setPage] = useState(0);
  const customers = useMemo(() => repeatCustomers(rows), [rows]);
  const repeatProducts = useMemo(
    () => products.filter((p) => p.packages > 1).sort((a, b) => b.packages - a.packages || b.cogs - a.cogs),
    [products]
  );
  const total = view === "customers" ? customers.length : repeatProducts.length;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const from = page * PAGE;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="repeat" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Repeat returns</CardTitle>
          <Badge variant="secondary">{fmt(total)}</Badge>
        </div>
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
      </CardHeader>
      <CardContent className="space-y-2">
        {view === "customers" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer (ship-to)</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="text-right">Returned pkgs</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Est. COGS</TableHead>
                <TableHead>Last scan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.slice(from, from + PAGE).map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => onSearch(c.name)}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.state ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(c.returns)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(c.orders)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtUsd(c.cogs)}</TableCell>
                  <TableCell>{fmtDate(c.last)}</TableCell>
                </TableRow>
              ))}
              {customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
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
          <span>{view === "customers" ? "Click a customer to filter the detail table." : "Products in 2+ returned packages."}</span>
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
