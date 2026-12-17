import ReturnsTrendTab from "@/components/returns/ReturnsTrendTab";
import { ARCHIVE_RANGE } from "@/lib/returns/archive";
import { fmtDate } from "@/lib/returns/model";

export default function ReturnsTrendPage() {
  return (
    <div className="h-full space-y-6 overflow-auto p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Returns Trend Analysis</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Return scans from the returns sheet (Full Archive, {fmtDate(ARCHIVE_RANGE.min)} – {fmtDate(ARCHIVE_RANGE.max)}),
          matched by tracking number to the original ePost order in Snowflake. Costs are estimated from ePost product cost.
        </p>
      </div>
      <ReturnsTrendTab />
    </div>
  );
}
