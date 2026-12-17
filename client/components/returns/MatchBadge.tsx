import type { MatchStatus } from "@/lib/returns/archive";
import { cn } from "@/lib/utils";

const STYLES: Record<MatchStatus, string> = {
  Matched: "bg-[#EFF7F5] text-[#0D3F35] border-[#CBDAD6]",
  "Not Found in Snowflake": "bg-amber-50 text-amber-900 border-amber-200",
  "Missing Tracking #": "bg-red-50 text-red-800 border-red-200",
};

export default function MatchBadge({ status }: { status: MatchStatus }) {
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium", STYLES[status])}>
      {status}
    </span>
  );
}
