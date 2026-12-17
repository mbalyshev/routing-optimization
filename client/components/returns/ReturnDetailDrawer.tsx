import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import MatchBadge from "./MatchBadge";
import { fmt, fmtDate, fmtUsd, type ReturnRow } from "@/lib/returns/model";

function Field({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? "break-all font-mono text-sm" : "text-sm"}>{value ?? "—"}</dd>
    </div>
  );
}

export default function ReturnDetailDrawer({ row, onClose }: { row: ReturnRow | null; onClose: () => void }) {
  const o = row?.order;
  return (
    <Sheet open={!!row} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {row && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                Return {o ? `· Order ${o.orderNum}` : ""}
              </SheetTitle>
              <SheetDescription>
                Scanned {fmtDate(row.scanDate)} · source: {row.source}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-6 px-4 pb-6">
              <div className="flex items-center gap-2">
                <MatchBadge status={row.status} />
                {row.itemType && <Badge variant="outline">{row.itemType}</Badge>}
              </div>

              <section className="space-y-3">
                <h3 className="text-sm font-semibold">Return scan (sheet)</h3>
                <dl className="grid grid-cols-2 gap-3">
                  <Field label="Date received" value={fmtDate(row.scanDate)} />
                  <Field label="Source tab" value={row.source} />
                  <Field label="Tracking # (as scanned)" value={row.rawTracking || "—"} mono />
                  <Field label="Tracking # (normalized)" value={row.key ?? "Unreadable"} mono />
                </dl>
              </section>

              {o ? (
                <>
                  <section className="space-y-3">
                    <h3 className="text-sm font-semibold">Original order (Snowflake · ePost)</h3>
                    <dl className="grid grid-cols-2 gap-3">
                      <Field label="Order #" value={o.orderNum} mono />
                      <Field label="Invoice" value={o.invoice} mono />
                      <Field label="Order date" value={fmtDate(o.orderDate)} />
                      <Field label="Ship date (PT)" value={fmtDate(o.shipDate)} />
                      <Field label="Days ship → return" value={row.lagDays ?? "—"} />
                      <Field label="Order total" value={o.total === null ? "—" : fmtUsd(o.total, 2)} />
                      <Field label="Fulfillment center" value={o.site} />
                      <Field label="Carrier" value={o.carrier} />
                      <Field label="Autoship order" value={o.autoship === null ? "Unknown" : o.autoship ? "Yes" : "No"} />
                      <Field label="Customer (ship-to)" value={o.customerName} />
                      <Field label="Vetsource customer ID" value={o.vetsourceCustomerId} mono />
                      <Field label="Retail partner client ID" value={o.partnerClientId} mono />
                      <Field label="ePost customer ID" value={o.customerId} mono />
                      <Field label="Ship-to state" value={o.state} />
                      <Field label="Ship-to ZIP" value={o.zip} mono />
                    </dl>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Items on the original order</h3>
                    {row.items.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No line detail found for this order.</p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Product</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                            <TableHead className="text-right">Unit cost</TableHead>
                            <TableHead className="text-right">Est. COGS</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {row.items.map((i) => (
                            <TableRow key={i.productId}>
                              <TableCell>
                                <div className="font-medium">{i.name}</div>
                                <div className="font-mono text-xs text-muted-foreground">{i.num}</div>
                              </TableCell>
                              <TableCell>{i.type}</TableCell>
                              <TableCell className="text-right tabular-nums">{fmt(i.qty)}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {i.unitCost === null ? "—" : fmtUsd(i.unitCost, 2)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {i.unitCost === null ? "—" : fmtUsd(i.qty * i.unitCost, 2)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </section>
                </>
              ) : (
                <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">
                  {row.status === "Missing Tracking #"
                    ? "The scanned value isn't a readable tracking number, so it can't be matched. Check the scanner or the receiver's notes."
                    : "No ePost shipment uses this tracking number. It may be a return label, a partner-shipped order, or a mis-scan."}
                </p>
              )}

              <p className="text-xs text-muted-foreground">
                Item result, units received, receiver notes and triage COGS will appear here once the Triage tab is loaded.
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
