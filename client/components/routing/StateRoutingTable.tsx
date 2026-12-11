import RoutingTableCard, { type Column } from "./RoutingTableCard";
import { type StateRow, fmt, fmtPct } from "@/lib/routing-utils";

type Props = { rows: StateRow[]; onExport: () => void };

export default function StateRoutingTable({ rows, onExport }: Props) {
  const columns: Column<StateRow>[] = [
    { key: "state", header: "State", render: (r) => <span className="font-medium">{r.state}</span> },
    { key: "shipped", header: "Shipped orders", align: "right", render: (r) => fmt(r.shipped) },
    { key: "rate", header: "Optimization rate", align: "right", render: (r) => fmtPct(r.rate) },
    { key: "p12", header: "P1 or P2 rate", align: "right", render: (r) => fmtPct(r.p12Rate) },
    { key: "pref", header: "Usual preferred site", render: (r) => r.pref1 ?? "—" },
    {
      key: "top",
      header: "Most common actual site",
      render: (r) =>
        r.topSite ? (
          <span>
            <span className="font-medium">{r.topSite}</span>
            <span className="ml-1 text-xs text-muted-foreground">({fmtPct(r.topSiteShare, 0)})</span>
          </span>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <RoutingTableCard
      title="By ship-to state"
      icon="map"
      description="Optimization rate is optimal orders over all shipped orders to the state."
      rows={rows}
      columns={columns}
      rowKey={(r) => r.state}
      onExport={onExport}
    />
  );
}
