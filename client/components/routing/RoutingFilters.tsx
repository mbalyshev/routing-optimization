import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pacificYesterday } from "@/lib/nlk-shipping-utils";
import { ALL, INV_CLASSES, INV_LABELS, SITES, type RoutingFilters as Filters } from "@/lib/routing-utils";
import { cn } from "@/lib/utils";

type RoutingFiltersProps = {
  startDate: string;
  endDate: string;
  filters: Filters;
  states: string[];
  fetching: boolean;
  onApplyRange: (startDate: string, endDate: string) => void;
  onFiltersChange: (f: Filters) => void;
  onRefresh: () => void;
};

function FilterSelect({
  label,
  value,
  allLabel,
  options,
  onChange,
  width = "w-[150px]",
}: {
  label: string;
  value: string;
  allLabel: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  width?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-muted-foreground">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={cn(width, "text-sm")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function RoutingFilters({
  startDate,
  endDate,
  filters,
  states,
  fetching,
  onApplyRange,
  onFiltersChange,
  onRefresh,
}: RoutingFiltersProps) {
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const maxDate = pacificYesterday();

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

  const invalid = !draftStart || !draftEnd || draftStart > draftEnd;
  const dirty = draftStart !== startDate || draftEnd !== endDate;
  const siteOptions = SITES.map((s) => ({ value: s, label: s }));
  const set = (patch: Partial<Filters>) => onFiltersChange({ ...filters, ...patch });
  const anyFilter = Object.values(filters).some((v) => v !== ALL);

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-background p-3">
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Shipped from (PT)</label>
        <Input
          type="date"
          value={draftStart}
          max={draftEnd || maxDate}
          onChange={(e) => setDraftStart(e.target.value)}
          className="w-[150px] text-sm"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">to</label>
        <Input
          type="date"
          value={draftEnd}
          min={draftStart}
          max={maxDate}
          onChange={(e) => setDraftEnd(e.target.value)}
          className="w-[150px] text-sm"
        />
      </div>
      <Button onClick={() => onApplyRange(draftStart, draftEnd)} disabled={invalid || !dirty}>
        Apply
      </Button>

      <div className="mx-1 hidden h-9 w-px bg-border md:block" />

      <FilterSelect
        label="Preferred site (P1)"
        value={filters.pref1}
        allLabel="All sites"
        options={siteOptions}
        onChange={(v) => set({ pref1: v })}
        width="w-[130px]"
      />
      <FilterSelect
        label="Actual site"
        value={filters.site}
        allLabel="All sites"
        options={siteOptions}
        onChange={(v) => set({ site: v })}
        width="w-[130px]"
      />
      <FilterSelect
        label="State"
        value={filters.state}
        allLabel="All states"
        options={states.map((s) => ({ value: s, label: s }))}
        onChange={(v) => set({ state: v })}
        width="w-[120px]"
      />
      <FilterSelect
        label="Inventory classification"
        value={filters.invClass}
        allLabel="All classifications"
        options={INV_CLASSES.map((c) => ({ value: c, label: INV_LABELS[c] }))}
        onChange={(v) => set({ invClass: v })}
        width="w-[230px]"
      />
      {anyFilter && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9"
          onClick={() => onFiltersChange({ pref1: ALL, site: ALL, state: ALL, invClass: ALL })}
        >
          Clear
        </Button>
      )}

      <Button
        variant="outline"
        size="icon"
        className="ml-auto h-9 w-9"
        onClick={onRefresh}
        disabled={fetching}
        aria-label="Refresh"
      >
        <Icon icon="refresh-cw" className={cn("h-4 w-4", fetching && "animate-spin")} />
      </Button>
    </div>
  );
}
