import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/nlk-shipping-utils";

type Issue = {
  orderNum: string;
  shipDate: string;
  issue: string;
  zipCode: string | null;
  stateCode: string | null;
};

const PAGE_SIZE = 20;

export default function DataQualityPanel({
  issues,
  issueCount,
}: {
  issues: Issue[];
  issueCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(issues.length / PAGE_SIZE));
  const pageRows = issues.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <Card>
      <CardHeader className="pb-3">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-left"
          onClick={() => setOpen((o) => !o)}
        >
          <div className="flex items-center gap-2">
            <Icon
              icon={issueCount === 0 ? "circle-check" : "triangle-alert"}
              className={`h-5 w-5 ${issueCount === 0 ? "text-emerald-600" : "text-amber-500"}`}
            />
            <CardTitle className="text-base">
              Ship-to state check: {issueCount === 0 ? "no exceptions" : `${fmt(issueCount)} NLK shipments outside the 50 states + DC`}
            </CardTitle>
          </div>
          {issueCount > 0 && (
            <Icon icon={open ? "chevron-up" : "chevron-down"} className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
        <p className="text-xs text-muted-foreground">
          Shipments with a blank, unknown, territory, military or non-US ship-to state. They're
          included in "all NLK outbound" but can't land in any of the tracked states.
        </p>
      </CardHeader>
      {open && issueCount > 0 && (
        <CardContent className="space-y-3">
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Ship date</th>
                  <th className="px-3 py-2 text-left font-medium">Order #</th>
                  <th className="px-3 py-2 text-left font-medium">Issue</th>
                  <th className="px-3 py-2 text-left font-medium">State</th>
                  <th className="px-3 py-2 text-left font-medium">Zip</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.orderNum} className="border-t">
                    <td className="px-3 py-1.5 tabular-nums">{r.shipDate}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.orderNum}</td>
                    <td className="px-3 py-1.5">{r.issue}</td>
                    <td className="px-3 py-1.5">{r.stateCode ?? "—"}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.zipCode ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {issueCount > issues.length
                ? `Showing the latest ${fmt(issues.length)} of ${fmt(issueCount)}`
                : `${fmt(issueCount)} shipments`}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>
                  Previous
                </Button>
                <span>
                  Page {page + 1} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= totalPages - 1}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
