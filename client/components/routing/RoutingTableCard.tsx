import { useMemo, useState, type ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type Column<T> = {
  key: string;
  header: string;
  align?: "left" | "right";
  render: (row: T) => ReactNode;
};

type RoutingTableCardProps<T> = {
  title: string;
  icon: IconName;
  description?: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  pageSize?: number;
  footer?: ReactNode;
  emptyText?: string;
  onExport?: () => void;
};

/* Card + paginated table used by every detail table on the Routing Optimization tab */
export default function RoutingTableCard<T>(props: RoutingTableCardProps<T>) {
  return <TableInner key={props.rows.length} {...props} />;
}

function TableInner<T>({
  title,
  icon,
  description,
  rows,
  columns,
  rowKey,
  pageSize = 20,
  footer,
  emptyText = "No rows for the current filters.",
  onExport,
}: RoutingTableCardProps<T>) {
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const pageRows = useMemo(
    () => rows.slice(page * pageSize, (page + 1) * pageSize),
    [rows, page, pageSize]
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon icon={icon} className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">{title}</CardTitle>
          </div>
          {onExport && (
            <Button variant="outline" size="sm" onClick={onExport} disabled={rows.length === 0}>
              <Icon icon="download" className="mr-1.5 h-4 w-4" />
              CSV
            </Button>
          )}
        </div>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((c) => (
                  <TableHead
                    key={c.key}
                    className={`whitespace-nowrap ${c.align === "right" ? "text-right" : ""}`}
                  >
                    {c.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-8 text-center text-muted-foreground">
                    {emptyText}
                  </TableCell>
                </TableRow>
              ) : (
                pageRows.map((r) => (
                  <TableRow key={rowKey(r)}>
                    {columns.map((c) => (
                      <TableCell
                        key={c.key}
                        className={`whitespace-nowrap ${c.align === "right" ? "text-right tabular-nums" : ""}`}
                      >
                        {c.render(r)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
              {footer}
            </TableBody>
          </Table>
        </div>
        {rows.length > pageSize && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {page + 1} of {totalPages} ({rows.length.toLocaleString("en-US")} rows)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
