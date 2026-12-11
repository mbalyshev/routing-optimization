import { TableCell, TableRow } from "@/components/ui/table";
import RoutingTableCard, { type Column } from "./RoutingTableCard";
import { type SiteRow, fmt, fmtPct, pct } from "@/lib/routing-utils";

type Props = { rows: SiteRow[]; onExport: () => void };

export default function SiteBreakdownTable({ rows, onExport }: Props) {
  const columns: Column<SiteRow>[] = [
    { key: "site", header: "Priority-1 site", render: (r) => <span className="font-medium">{r.site}</span> },
    { key: "demand", header: "Should have received", align: "right", render: (r) => fmt(r.demand) },
    { key: "kept", header: "Shipped from that demand", align: "right", render: (r) => fmt(r.kept) },
    { key: "rate", header: "Optimization rate", align: "right", render: (r) => fmtPct(r.rate) },
    { key: "lost", header: "Lost to other sites", align: "right", render: (r) => fmt(r.lost) },
    {
      key: "oos",
      header: "Out of stock",
      align: "right",
      render: (r) => fmt(r.inv["Out of stock"]),
    },
    {
      key: "ns",
      header: "Not stocked",
      align: "right",
      render: (r) => fmt(r.inv["Not stocked"]),
    },
    {
      key: "avail",
      header: "Stock was available",
      align: "right",
      render: (r) => (
        <span className="font-medium text-destructive">{fmt(r.inv["Stock available"])}</span>
      ),
    },
    { key: "unk", header: "Unknown", align: "right", render: (r) => fmt(r.inv.Unknown) },
    { key: "shipped", header: "Total shipped by site", align: "right", render: (r) => fmt(r.shippedTotal) },
  ];

  const sum = (f: (r: SiteRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const demand = sum((r) => r.demand);
  const kept = sum((r) => r.kept);

  const footer = (
    <TableRow className="bg-muted/40 font-medium">
      <TableCell>All sites</TableCell>
      <TableCell className="text-right tabular-nums">{fmt(demand)}</TableCell>
      <TableCell className="text-right tabular-nums">{fmt(kept)}</TableCell>
      <TableCell className="text-right tabular-nums">{fmtPct(pct(kept, demand))}</TableCell>
      <TableCell className="text-right tabular-nums">{fmt(sum((r) => r.lost))}</TableCell>
      <TableCell className="text-right tabular-nums">{fmt(sum((r) => r.inv["Out of stock"]))}</TableCell>
      <TableCell className="text-right tabular-nums">{fmt(sum((r) => r.inv["Not stocked"]))}</TableCell>
      <TableCell className="text-right tabular-nums text-destructive">
        {fmt(sum((r) => r.inv["Stock available"]))}
      </TableCell>
      <TableCell className="text-right tabular-nums">{fmt(sum((r) => r.inv.Unknown))}</TableCell>
      <TableCell className="text-right tabular-nums">{fmt(sum((r) => r.shippedTotal))}</TableCell>
    </TableRow>
  );

  return (
    <RoutingTableCard
      title="By preferred site"
      icon="warehouse"
      description="Demand each site should have received (it was priority 1 for the ship-to ZIP3), how much it kept, and why the rest went elsewhere. Rates here exclude splits and unmatched ZIPs."
      rows={rows}
      columns={columns}
      rowKey={(r) => r.site}
      footer={footer}
      onExport={onExport}
    />
  );
}
