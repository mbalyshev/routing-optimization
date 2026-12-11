import { useState, useMemo, memo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { BarChart } from "@/components/ui/bar-chart";
import { PHARMACY_MAP, PHARMACY_TPS, formatNumber } from "@/lib/pharmacy-utils";
import { cn } from "@/lib/utils";
import type { IconName } from "lucide-react/dynamic";

type QAUser = {
  TRADING_PARTNER_NUM: number;
  ROLE: string;
  USER_NAME: string;
  INITIALS: string | null;
  CHECK_COUNT: number;
};

type QASummary = {
  TRADING_PARTNER_NUM: number;
  PRECHECK_COUNT: number;
  QA_COUNT: number;
  PACK_COUNT: number;
};

type QAMetricsProps = {
  users: QAUser[];
  summary: QASummary[];
  loading: boolean;
};

type RoleFilter = "all" | "Precheck" | "QA" | "Pack";

const ROLE_COLORS: Record<string, string> = {
  Precheck: "var(--chart-1)",
  QA: "var(--chart-2)",
  Pack: "var(--chart-3)",
};

const ROLE_ICONS: Record<string, IconName> = {
  Precheck: "shield-check",
  QA: "clipboard-check",
  Pack: "package",
};

const QAUserRow = memo(function QAUserRow({
  user,
  rank,
  showPharmacy,
  showRole,
}: {
  user: QAUser;
  rank: number;
  showPharmacy: boolean;
  showRole: boolean;
}) {
  const pharmacy = PHARMACY_MAP[user.TRADING_PARTNER_NUM];
  return (
    <TableRow>
      <TableCell className="text-xs text-muted-foreground w-10 text-center tabular-nums">
        {rank}
      </TableCell>
      <TableCell className="text-sm font-medium">{user.USER_NAME}</TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {user.INITIALS ?? "—"}
      </TableCell>
      {showRole && (
        <TableCell>
          <Badge variant="outline" className="text-xs gap-1">
            <Icon icon={ROLE_ICONS[user.ROLE] ?? "user"} className="h-3 w-3" />
            {user.ROLE}
          </Badge>
        </TableCell>
      )}
      {showPharmacy && (
        <TableCell>
          <Badge variant="outline" className="text-xs">
            {pharmacy?.code ?? user.TRADING_PARTNER_NUM}
          </Badge>
        </TableCell>
      )}
      <TableCell className="text-right tabular-nums font-semibold text-sm">
        {formatNumber(user.CHECK_COUNT)}
      </TableCell>
    </TableRow>
  );
});

function QASkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="p-4 rounded-lg border space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[250px] w-full" />
    </div>
  );
}

export default function QAMetrics({ users, summary, loading }: QAMetricsProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [pharmacyFilter, setPharmacyFilter] = useState<"all" | number>("all");

  const filtered = useMemo(() => {
    let list = users;
    if (roleFilter !== "all") {
      list = list.filter((u) => u.ROLE === roleFilter);
    }
    if (pharmacyFilter !== "all") {
      list = list.filter((u) => u.TRADING_PARTNER_NUM === pharmacyFilter);
    }
    // Sort by count desc
    return [...list].sort((a, b) => b.CHECK_COUNT - a.CHECK_COUNT);
  }, [users, roleFilter, pharmacyFilter]);

  const showRole = roleFilter === "all";
  const showPharmacy = pharmacyFilter === "all";

  // Summary chart data
  const chartData = useMemo(() => {
    return PHARMACY_TPS.map((tp) => {
      const s = summary.find((x) => x.TRADING_PARTNER_NUM === tp);
      return {
        pharmacy: PHARMACY_MAP[tp].code,
        Precheck: s?.PRECHECK_COUNT ?? 0,
        QA: s?.QA_COUNT ?? 0,
        Pack: s?.PACK_COUNT ?? 0,
      };
    });
  }, [summary]);

  // Totals across pharmacies
  const totals = useMemo(() => {
    return {
      precheck: summary.reduce((s, x) => s + x.PRECHECK_COUNT, 0),
      qa: summary.reduce((s, x) => s + x.QA_COUNT, 0),
      pack: summary.reduce((s, x) => s + x.PACK_COUNT, 0),
    };
  }, [summary]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon icon="shield-check" className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">QA & Workflow Metrics</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <QASkeleton />
        ) : summary.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Icon icon="shield-check" className="h-8 w-8 mb-2" />
            <p className="text-sm">No QA data available</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary stat cards */}
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 rounded-lg border bg-muted/20">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Icon icon="shield-check" className="h-3 w-3" />
                  Prechecked
                </p>
                <p className="text-2xl font-bold tabular-nums mt-1">
                  {formatNumber(totals.precheck)}
                </p>
              </div>
              <div className="p-4 rounded-lg border bg-muted/20">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Icon icon="clipboard-check" className="h-3 w-3" />
                  QA Checked
                </p>
                <p className="text-2xl font-bold tabular-nums mt-1">
                  {formatNumber(totals.qa)}
                </p>
              </div>
              <div className="p-4 rounded-lg border bg-muted/20">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Icon icon="package" className="h-3 w-3" />
                  Packed
                </p>
                <p className="text-2xl font-bold tabular-nums mt-1">
                  {formatNumber(totals.pack)}
                </p>
              </div>
            </div>

            {/* Grouped bar chart */}
            <div className="h-[250px]">
              <BarChart
                data={chartData}
                xAxisKey="pharmacy"
                categories={["Precheck", "QA", "Pack"]}
                colors={[ROLE_COLORS.Precheck, ROLE_COLORS.QA, ROLE_COLORS.Pack]}
                showXAxis
                showYAxis
                showTooltip
                showLegend
                gridStyle="dashed"
                barRadius={4}
              />
            </div>

            {/* Filters and user table */}
            <div className="border-t pt-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3">
                <h4 className="text-sm font-medium">Individual Performance</h4>
                <div className="flex items-center gap-3">
                  {/* Role filter */}
                  <div className="flex items-center gap-1">
                    {(["all", "Precheck", "QA", "Pack"] as RoleFilter[]).map((role) => (
                      <button
                        key={role}
                        onClick={() => setRoleFilter(role)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                          roleFilter === role
                            ? "bg-foreground text-background"
                            : "bg-muted text-muted-foreground hover:bg-muted/80"
                        )}
                      >
                        {role === "all" ? "All Roles" : role}
                      </button>
                    ))}
                  </div>
                  {/* Pharmacy filter */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPharmacyFilter("all")}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                        pharmacyFilter === "all"
                          ? "bg-foreground text-background"
                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                      )}
                    >
                      All
                    </button>
                    {PHARMACY_TPS.map((tp) => (
                      <button
                        key={tp}
                        onClick={() => setPharmacyFilter(tp)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                          pharmacyFilter === tp
                            ? "bg-foreground text-background"
                            : "bg-muted text-muted-foreground hover:bg-muted/80"
                        )}
                      >
                        {PHARMACY_MAP[tp].code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No users found for the selected filters
                </div>
              ) : (
                <div className="max-h-[400px] overflow-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="text-xs text-center w-10">#</TableHead>
                        <TableHead className="text-xs">Name</TableHead>
                        <TableHead className="text-xs">Initials</TableHead>
                        {showRole && <TableHead className="text-xs">Role</TableHead>}
                        {showPharmacy && <TableHead className="text-xs">Pharmacy</TableHead>}
                        <TableHead className="text-xs text-right">Items</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((user, idx) => (
                        <QAUserRow
                          key={`${user.TRADING_PARTNER_NUM}-${user.ROLE}-${user.INITIALS ?? user.USER_NAME}`}
                          user={user}
                          rank={idx + 1}
                          showPharmacy={showPharmacy}
                          showRole={showRole}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
