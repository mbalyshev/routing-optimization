import { Badge } from "@/components/ui/badge";
import RoutingTableCard, { type Column } from "./RoutingTableCard";
import { type ProductAgg, INV_LABELS, type InvClass, filledByLabel, fmt } from "@/lib/routing-utils";

type Props = { rows: ProductAgg[]; capped: boolean; onExport: () => void };

export default function RerouteProductsTable({ rows, capped, onExport }: Props) {
  const columns: Column<ProductAgg>[] = [
    {
      key: "prod",
      header: "Product",
      render: (r) => (
        <div className="max-w-[340px]">
          <div className="truncate font-medium" title={r.prodName ?? ""}>
            {r.prodName ?? "—"}
          </div>
          <div className="text-xs text-muted-foreground">{r.prodNumber}</div>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (r) => (
        <Badge variant={r.invClass === "Out of stock" ? "secondary" : "outline"}>
          {INV_LABELS[r.invClass as InvClass] ?? r.invClass}
        </Badge>
      ),
    },
    { key: "pref", header: "Preferred site", render: (r) => <span className="font-medium">{r.pref1}</span> },
    { key: "filled", header: "Filled by", render: (r) => filledByLabel(r.filledBy) },
    { key: "orders", header: "Rerouted orders", align: "right", render: (r) => fmt(r.orders) },
    { key: "units", header: "Units", align: "right", render: (r) => fmt(r.units) },
  ];

  return (
    <RoutingTableCard
      title="Top products driving reroutes"
      icon="package-search"
      description={`Products on orders that left their preferred site because it was out of stock or didn't carry the product. This is the stocking action list.${
        capped ? " Showing the top 400 product/site combinations." : ""
      }`}
      rows={rows}
      columns={columns}
      rowKey={(r) => `${r.prodNumber}|${r.pref1}|${r.invClass}`}
      emptyText="No out-of-stock or not-stocked reroutes for the current filters."
      onExport={onExport}
    />
  );
}
